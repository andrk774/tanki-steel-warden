using UnityEngine;
namespace TankiIntegration
{
 public sealed class WardenTracks : MonoBehaviour
 {
  public Transform[] shoes,wheels;
  public float halfLength=1.6f,radius=.43f,centerHeight=.54f;
  public bool left;
  float travel,pendingDistance,nextPoseAt;
  Vector3 rest;
  Quaternion alignment;
  bool mounted;
  Camera view;
  public void SetSuspension(float pitch,float roll,float blend,float lift=0,float tilt=0)
  {
   if(!mounted){rest=transform.localPosition;alignment=transform.localRotation;mounted=true;}
   // Let the chassis pitch under load without pushing its front shoes through the road.
   var correction=Quaternion.Inverse(Quaternion.Euler(pitch,0,roll));
   transform.localRotation=Quaternion.Slerp(transform.localRotation,correction*Quaternion.Euler(tilt,0,0)*alignment,blend);
   transform.localPosition=Vector3.Lerp(transform.localPosition,correction*(rest+Vector3.up*(lift/Mathf.Max(.001f,transform.parent.lossyScale.y))),blend);
  }
  public float Perimeter=>4*halfLength+2*Mathf.PI*radius;
  public void Move(float distance)
  {
   if(Mathf.Abs(distance)<.000001f&&Mathf.Abs(pendingDistance)<.000001f)return;
   travel=Mathf.Repeat(travel+distance,Perimeter);pendingDistance+=distance;
   // Keep physical travel exact; only reduce cosmetic work on the low preset.
   if(Application.isPlaying&&Time.time<nextPoseAt)return;
   if(!view)view=Camera.main;
   float distanceSquared=view?(view.transform.position-transform.position).sqrMagnitude:0;
   nextPoseAt=Time.time+(distanceSquared>65*65?.2f:distanceSquared>35*35||BrowserGraphics.Level==0?.05f:0);distance=pendingDistance;pendingDistance=0;Pose();
   if(wheels!=null)foreach(var wheel in wheels)if(wheel)wheel.Rotate(Vector3.up,-distance/.335f*Mathf.Rad2Deg,Space.Self);
  }
  public void Pose()
  {
   if(shoes==null)return;
   for(int i=0;i<shoes.Length;i++){
    float s=Mathf.Repeat(i*Perimeter/shoes.Length+travel,Perimeter),y,z,dy,dz;
    if(s<2*halfLength){z=-halfLength+s;y=radius;dy=0;dz=1;}
    else if((s-=2*halfLength)<Mathf.PI*radius){float a=s/radius;z=halfLength+radius*Mathf.Sin(a);y=radius*Mathf.Cos(a);dy=-Mathf.Sin(a);dz=Mathf.Cos(a);}
    else if((s-=Mathf.PI*radius)<2*halfLength){z=halfLength-s;y=-radius;dy=0;dz=-1;}
    else {s-=2*halfLength;float a=s/radius;z=-halfLength-radius*Mathf.Sin(a);y=-radius*Mathf.Cos(a);dy=Mathf.Sin(a);dz=-Mathf.Cos(a);}
    shoes[i].localPosition=new Vector3(0,centerHeight+y,z);shoes[i].localRotation=Quaternion.Euler(Mathf.Atan2(-dy,dz)*Mathf.Rad2Deg,0,0);
   }
  }
 }
}
