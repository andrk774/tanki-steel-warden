using UnityEngine;
namespace TankiIntegration
{
 public sealed class WardenTracks : MonoBehaviour
 {
  public Transform[] shoes,wheels;
  public float halfLength=1.6f,radius=.43f,centerHeight=.54f;
  public bool left;
  float beltSpeed,tensionBias,ripple;
  BeltRipple returnRun;
  Vector3 previousCorrection;
  float travel,pendingDistance,nextPoseAt,sag,slackSpeed;
  Vector3 rest;
  Quaternion alignment;
  bool mounted;
  Camera view;
  float bend;
  Vector3[] wheelRest;
  RideSpring[] springs;
  float[] offsets;
  bool followingTerrain;
  Transform[] arms;
  float wheelRadius=.335f;
  internal void AttachArms(Transform[] levers,float radiusMetres)
  {
   arms=levers;
   wheelRadius=radiusMetres;
  }
  // A telescopic arm connects each moving axle to a fixed chassis pin.
  internal static void AlignArm(Transform arm,float offset)
  {
   Vector3 axis=new Vector3(0,.21f-offset,.24f);
   arm.localRotation=Quaternion.LookRotation(axis);
   arm.localScale=new Vector3(1,1,axis.magnitude);
  }
  void Bind()
  {
   if(wheelRest==null)
   {
    wheelRest=new Vector3[wheels.Length];
    springs=new RideSpring[wheels.Length];
    offsets=new float[wheels.Length];
    for(int i=0;i<wheels.Length;i++)wheelRest[i]=wheels[i].localPosition;
    // Some prefabs store the outer caps as siblings of their road wheels.
    for(int i=transform.childCount-1;i>=0;i--)
    {
     var cap=transform.GetChild(i);
     if(cap.name!="Wheel hub")continue;
     foreach(var wheel in wheels)if(Mathf.Abs(wheel.localPosition.z-cap.localPosition.z)<.01f)
     {cap.SetParent(wheel,true);break;}
    }
   }
  }
  // End wheels already follow the two chassis corner springs. Probe the interior
  // axles against the same plane so pitch and lift are not counted twice.
  internal void Follow(Transform root,Quaternion slope,float heave,float rear,float front,
                       float frequency,float dt,bool sample,float fallback,float landingImpact=0)
  {
   Bind();
   float scale=Mathf.Max(.001f,transform.lossyScale.y);
   float lateral=root.InverseTransformPoint(transform.position).x;
   float longitudinalScale=transform.lossyScale.z;
   float rise=0;
   for(int i=1;i<wheels.Length-1;i++)
   {
    float u=wheelRest[i].z/halfLength;
    float target=fallback*RunningGear.Bend(u);
    if(sample)
    {
     var local=new Vector3(lateral,0,wheelRest[i].z*longitudinalScale);
     var start=root.TransformPoint(local)+Vector3.up*2;
     target=-.06f;
     if(Physics.Raycast(start,Vector3.down,out var hit,4.5f,1<<SandboxBattle.WorldLayer,QueryTriggerInteraction.Ignore)
        && hit.normal.y>=.65f && Mathf.Abs(hit.point.y-root.position.y)<=1.4f)
     {
      float baseline=heave+(slope*local).y+Mathf.Lerp(rear,front,(u+1)*.5f);
      target=Mathf.Clamp(hit.point.y-root.position.y-baseline,-.06f,.10f);
     }
    }
    float value=Mathf.Clamp(springs[i].Step(target,frequency,dt)/scale,-.075f,.12f);
    if(Mathf.Abs(value-offsets[i])<.0004f && followingTerrain)continue;
    rise=Mathf.Max(rise,value-offsets[i]);
    offsets[i]=value;
    dirty=true;
   }
   float oldRipple=ripple;
   if(!reduced && sample && PilotControls.Motion>0 && !PilotControls.Busy){
    float bump=Mathf.Clamp01((rise/Mathf.Max(dt,.001f)-.16f)*.85f);
    ripple=returnRun.Step(Mathf.Max(landingImpact,bump*Mathf.Clamp01(PilotControls.Motion)),dt);
   }else{ripple=0;returnRun=default;}
   if(Mathf.Abs(ripple-oldRipple)>.0001f || (ripple==0 && oldRipple!=0))dirty=true;
   followingTerrain=true;
  }
  public void Flex(float metres)
  {
   Bind();
   float offset=metres/Mathf.Max(.001f,transform.lossyScale.y);
   if(!followingTerrain && offset==bend)return;
   followingTerrain=false;
   bend=offset;
   for(int i=0;i<wheels.Length;i++)
    offsets[i]=bend*RunningGear.Bend(wheelRest[i].z/halfLength);
   dirty=true;
  }
  bool dirty;
  public void ResetFlex()
  {
   tensionBias=beltSpeed=pendingDistance=nextPoseAt=slackSpeed=0;sag=0;
   returnRun=default;ripple=0;
   Flex(0);
   System.Array.Clear(springs,0,springs.Length);
   dirty=false;Pose();
  }
  public void SetSuspension(float pitch,float roll,float blend,float lift=0,float tilt=0,float bodyStroke=0)
  {
   if(!mounted){rest=transform.localPosition;alignment=transform.localRotation;mounted=true;}
   // Let the chassis pitch under load without pushing its front shoes through the road.
   var correction=Quaternion.Inverse(Quaternion.Euler(pitch,0,roll));
   transform.localRotation=Quaternion.Slerp(transform.localRotation,correction*Quaternion.Euler(tilt,0,0)*alignment,blend);
   // Counter the landing stroke immediately. Only smooth the original axle motion.
   var baseline=transform.localPosition-previousCorrection;
   previousCorrection=bodyStroke==0 ? Vector3.zero : transform.parent.InverseTransformVector(Vector3.down*bodyStroke);
   transform.localPosition=Vector3.Lerp(baseline,correction*(rest+Vector3.up*(lift/Mathf.Max(.001f,transform.parent.lossyScale.y))),blend)+previousCorrection;
  }
  public float Perimeter=>4*halfLength+2*Mathf.PI*radius;
  Transform proxy;
  bool reduced;
  // A single low-poly return loop replaces the individual link renderers.
  internal void Distant(bool value){
   if(shoes==null||shoes.Length==0||reduced==value)return;
   if(!proxy){
    var part=new FieldArt.Parts();
    for(int sign=-1;sign<=1;sign+=2){
     part.Box(Vector3.up*(centerHeight+sign*radius),new Vector3(.76f,.11f,halfLength*2),FieldArt.Ink);
     for(int k=0;k<6;k++){
      // End caps are constructed below as four-sided strips.
      float b=k*Mathf.PI/6,c=(k+1)*Mathf.PI/6;
      var first=new Vector3(0,centerHeight+radius*Mathf.Cos(b),sign*(halfLength+radius*Mathf.Sin(b)));
      var last=new Vector3(0,centerHeight+radius*Mathf.Cos(c),sign*(halfLength+radius*Mathf.Sin(c)));
      var right=Vector3.right*.38f*sign;
      part.Face(first-right,last-right,last+right,first+right,FieldArt.Ink);
     }
    }
    part.Box(Vector3.up*centerHeight,new Vector3(.66f,radius*1.75f,halfLength*2+.25f),FieldArt.Ink);
    proxy=part.Build(transform,"Distance belt");
   }
   reduced=value;proxy.gameObject.SetActive(value);
   if(wheels!=null)foreach(var wheel in wheels)if(wheel)wheel.gameObject.SetActive(!value);
   if(arms!=null)foreach(var lever in arms)if(lever)lever.gameObject.SetActive(!value);
   if(beltRenderer)beltRenderer.enabled=!value;
   else foreach(var link in shoes)if(link)link.gameObject.SetActive(!value);
   if(!value){dirty=true;nextPoseAt=0;Pose();}
  }
  public void Move(float distance)
  {
   if(reduced){travel=Mathf.Repeat(travel+distance,Perimeter);pendingDistance+=distance;return;}
   float dt=Mathf.Max(.001f,Time.deltaTime);
   // Acceleration loads one end of the return run. Braking reverses it.
   float speed=distance/dt;
   float bias=Mathf.Clamp((speed-beltSpeed)/dt*.012f,-.55f,.55f);
   beltSpeed=speed;
   float oldBias=tensionBias;
   tensionBias=Mathf.Lerp(oldBias,bias,1-Mathf.Exp(-12*dt));
   if(Mathf.Abs(tensionBias-oldBias)>.001f)dirty=true;
   float targetSag=Application.isPlaying?.042f-.029f*Mathf.Clamp01(Mathf.Abs(distance)/(dt*10)):0;
   if(Mathf.Abs(sag-targetSag)>.0002f||Mathf.Abs(slackSpeed)>.001f){
    sag=Mathf.SmoothDamp(sag,targetSag,ref slackSpeed,.14f,1,dt);
    dirty=true;
   }
   if(!dirty&&Mathf.Abs(distance)<.000001f&&Mathf.Abs(pendingDistance)<.000001f)return;
   travel=Mathf.Repeat(travel+distance,Perimeter);pendingDistance+=distance;
   // Keep physical travel exact; only reduce cosmetic work on the low preset.
   if(Application.isPlaying&&Time.time<nextPoseAt)return;
   if(!view)view=Camera.main;
   float distanceSquared=view?(view.transform.position-transform.position).sqrMagnitude:0;
   nextPoseAt=Time.time+(distanceSquared>65*65?.125f:distanceSquared>35*35||BrowserGraphics.Level==0?.05f:PilotControls.Busy||PilotControls.Lean?.032f:0);
   distance=pendingDistance;pendingDistance=0;dirty=false;Pose();
   float spin=RunningGear.Degrees(distance,wheelRadius);
   if(wheels!=null)for(int i=0;i<wheels.Length;i++){
    var wheel=wheels[i];if(!wheel)continue;
    float ratio=1;
    if(followingTerrain&&offsets!=null&&i>0&&i+1<wheels.Length){
     float dz=wheelRest[i+1].z-wheelRest[i-1].z;
     float grade=Mathf.Abs(dz)>.001f?(offsets[i+1]-offsets[i-1])/dz:0;
     ratio=Mathf.Min(1.06f,Mathf.Sqrt(1+grade*grade));
    }
    wheel.Rotate(arms==null?Vector3.down:Vector3.right,spin*ratio,Space.Self);
   }
  }
  // Compact track for mobile combat. Keep the suspension and per-link poses.
  Mesh ribbon;
  Vector3[] points29, normals29;
  MeshRenderer beltRenderer;
  static Material shoeSteel;
  static readonly int[] sides29={4,5,6,7, 0,3,2,1, 0,1,5,4, 3,7,6,2, 0,4,7,3, 1,2,6,5};
  static readonly Vector3[] axes29={Vector3.up,Vector3.down,Vector3.left,Vector3.right,Vector3.back,Vector3.forward};
  Vector3[] corners29;
  readonly Vector3[] posed29=new Vector3[8];
  public void Pack29(){
   if(ribbon||shoes==null||shoes.Length<8||shoes.Length>128)return;
   if(!shoeSteel){
    var shader=Resources.Load<Shader>("Steel35Tread");
    if(!shader||!shader.isSupported)return;
    shoeSteel=new Material(shader){hideFlags=HideFlags.DontSave};
   }
   int count=shoes.Length;
   var obj=new GameObject("Continuous tread",typeof(MeshFilter),typeof(MeshRenderer));
   obj.layer=gameObject.layer;obj.transform.SetParent(transform,false);
   beltRenderer=obj.GetComponent<MeshRenderer>();
   beltRenderer.sharedMaterial=shoeSteel;
   beltRenderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
   ribbon=new Mesh{name="Mobile drive links"};ribbon.MarkDynamic();
   float z=Perimeter/count*.48f;
   corners29=new[]{new Vector3(-.365f,-.047f,-z),new Vector3(-.365f,-.047f,z),new Vector3(.365f,-.047f,z),new Vector3(.365f,-.047f,-z),
    new Vector3(-.365f,.047f,-z),new Vector3(-.365f,.047f,z),new Vector3(.365f,.047f,z),new Vector3(.365f,.047f,-z)};
   points29=new Vector3[count*24];normals29=new Vector3[count*24];
   var treadUV=new Vector2[count*24];
   var colours=new Color32[count*24];var idx=new int[count*36];
   for(int j=0;j<count*6;j++){
    int k=j*4,t=j*6;
    idx[t]=k;idx[t+1]=k+1;idx[t+2]=k+2;idx[t+3]=k;idx[t+4]=k+2;idx[t+5]=k+3;
    treadUV[k]=Vector2.zero;treadUV[k+1]=Vector2.up;
    treadUV[k+2]=Vector2.one;treadUV[k+3]=Vector2.right;
    byte v=(byte)((j%6==0?131:j%6<2?57:94)+j/6%3*6);
    for(int h=0;h<4;h++)colours[k+h]=new Color32(v,(byte)(v+2),(byte)(v+4),0);
   }
   ribbon.vertices=points29;ribbon.colors32=colours;ribbon.uv=treadUV;ribbon.triangles=idx;
   ribbon.bounds=new Bounds(Vector3.up*centerHeight,new Vector3(1,2*radius+1,2*(halfLength+radius)+.6f));
   obj.GetComponent<MeshFilter>().sharedMesh=ribbon;
   foreach(var shoe in shoes)if(shoe)shoe.gameObject.SetActive(false);
   Pose();
  }
  void WriteLink(int i,Vector3 p,Quaternion q){
   // Three faces share each corner. Keep separate UVs and flat normals.
   for(int c=0;c<8;c++)posed29[c]=p+q*corners29[c];
   for(int side=0;side<6;side++){
    Vector3 normal=q*axes29[side];
    for(int k=0;k<4;k++){
     int f=4*side+k,j=i*24+f;
     points29[j]=posed29[sides29[f]];normals29[j]=normal;
    }
   }
  }
  void OnDestroy(){if(ribbon)Destroy(ribbon);}
  public void Pose()
  {
   if(shoes==null)return;
   if(offsets!=null)
    for(int i=0;i<wheels.Length;i++)
    {
     wheels[i].localPosition=wheelRest[i]+Vector3.up*offsets[i];
     if(arms==null)continue;
     var pos=arms[i].localPosition;
     pos.y=wheels[i].localPosition.y;
     arms[i].localPosition=pos;
     AlignArm(arms[i],offsets[i]);
    }
   if(reduced)return;
   for(int i=0;i<shoes.Length;i++){
    float s=Mathf.Repeat(i*Perimeter/shoes.Length+travel,Perimeter),y,z,dy,dz;
    if(s<2*halfLength){z=-halfLength+s;
     float uTop=z/halfLength, arch=1-uTop*uTop;
     float load=1+tensionBias*uTop;
     float drop=sag*load+ripple;
     y=radius-drop*arch*arch;
     dy=arch*(4*uTop*drop-sag*tensionBias*arch)/halfLength;dz=1;}
    else if((s-=2*halfLength)<Mathf.PI*radius){float a=s/radius;z=halfLength+radius*Mathf.Sin(a);y=radius*Mathf.Cos(a);dy=-Mathf.Sin(a);dz=Mathf.Cos(a);}
    else if((s-=Mathf.PI*radius)<2*halfLength){z=halfLength-s;y=-radius;dy=0;dz=-1;}
    else {s-=2*halfLength;float a=s/radius;z=-halfLength-radius*Mathf.Sin(a);y=-radius*Mathf.Cos(a);dy=Mathf.Sin(a);dz=-Mathf.Cos(a);}
    if(y<0 && Mathf.Abs(z)<halfLength)
    {
     float u=z/halfLength;
     if(followingTerrain)
     {
      y+=RunningGear.Profile(offsets,u,out float gradient);
      dy+=dz*gradient/halfLength;
     }
     else
     {
      y+=bend*RunningGear.Bend(u);
      dy+=dz*bend*RunningGear.Slope(u)/halfLength;
     }
    }
    var local=new Vector3(0,centerHeight+y,z);
    var turn=Quaternion.Euler(Mathf.Atan2(-dy,dz)*Mathf.Rad2Deg,0,0);
    if(ribbon)WriteLink(i,local,turn);
    else {shoes[i].localPosition=local;shoes[i].localRotation=turn;}
   }
   if(ribbon){ribbon.vertices=points29;ribbon.normals=normals29;}
  }
 }
}
