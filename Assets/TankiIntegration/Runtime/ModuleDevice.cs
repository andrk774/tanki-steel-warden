using UnityEngine;
namespace TankiIntegration
{
 public sealed class ModuleDevice:MonoBehaviour
 {
  BattleTank owner;int kind;float expires,next,power;Material material;LineRenderer beam;
  public static void Spawn(BattleTank tank,int kind,float power){var go=new GameObject("Module device "+kind);go.transform.position=tank.transform.position-tank.transform.forward*3;var device=go.AddComponent<ModuleDevice>();device.owner=tank;device.kind=kind;device.power=power;device.Initialize();}
  // A single vertex-coloured mesh leaves the imported mine and shared turret materials untouched.
  internal static void FitTrim(Transform root,int id,bool local,float height)
  {
   const string label="Module livery";
   var old=root.Find(label);
   if(old){old.gameObject.SetActive(false);Destroy(old.gameObject);}
   if(!local||id<0||id>=BattleModule.Names.Length)return;
   var style=WardenStyle.Active;
   int skin=style.ModuleSkin(id);
   if(skin==0)return;
   var art=new FieldArt.Parts();
   Color plate=style.ModuleColor(id),light=style.ModuleAccent(id);
   plate.a=.05f;light.a=.85f;
   int fins=4+(skin-1)%3*2;
   float radius=id==12?.72f:.79f;
   for(int i=0;i<fins;i++){
    float yaw=i*360f/fins;
    var axis=Quaternion.Euler(0,yaw,0)*Vector3.forward;
    var center=axis*radius+Vector3.up*height;
    float span=2.8f/fins;
    art.Box(center,new Vector3(span,.15f,.18f),plate,yaw);
    art.Box(center+axis*.044f+Vector3.up*.05f,new Vector3(span*.7f,.075f,.13f),light,yaw);
   }
   art.Build(root,label);
  }
  void Initialize(){expires=Time.time+(kind==12?15:25)*power;material=new Material(Shader.Find("Standard"));material.color=kind==14?Color.cyan:kind==12?new Color(.7f,.4f,.15f):Color.gray;bool local=owner.battle.OwnsModules(owner);
   var style=WardenStyle.Active;
   bool skinned=local&&style.ModuleSkin(kind)>0;
   if(skinned)material.color=style.ModuleColor(kind);
   material.EnableKeyword("_EMISSION");material.SetColor("_EmissionColor",(skinned?style.ModuleAccent(kind):material.color)*.3f);
   FitTrim(transform,kind,local,.32f);
   Part(PrimitiveType.Cylinder,new Vector3(0,.25f,0),new Vector3(1.3f,.25f,1.3f));if(kind==12){Part(PrimitiveType.Cube,new Vector3(0,1,0),new Vector3(.9f,.6f,.9f));Part(PrimitiveType.Cube,new Vector3(0,1,.7f),new Vector3(.2f,.2f,1.3f));}if(kind==14)for(int i=0;i<6;i++)Part(PrimitiveType.Cube,new Vector3(Mathf.Sin(i)*.5f,.7f,Mathf.Cos(i)*.5f),new Vector3(.15f,1,.15f));beam=gameObject.AddComponent<LineRenderer>();beam.sharedMaterial=material;beam.startWidth=beam.endWidth=.08f;beam.positionCount=2;beam.enabled=false;}
  void Part(PrimitiveType type,Vector3 pos,Vector3 scale){var g=GameObject.CreatePrimitive(type);g.transform.SetParent(transform,false);g.transform.localPosition=pos;g.transform.localScale=scale;Destroy(g.GetComponent<Collider>());g.GetComponent<Renderer>().sharedMaterial=material;}
  void Update(){if(!owner||!owner.battle){Destroy(gameObject);return;}if(!owner.battle.Running){expires+=Time.deltaTime;next+=Time.deltaTime;return;}if(Time.time>expires){Destroy(gameObject);return;}beam.enabled=Time.time<next-.8f;if(Time.time<next)return;
   BattleTank target=null;float best=kind==12?30:4;
   foreach(var enemy in owner.battle.bots){if(enemy.dead||enemy.team==owner.team)continue;float d=Vector3.Distance(enemy.transform.position,transform.position);if(d<best&&!Physics.Linecast(transform.position+Vector3.up,enemy.Target,1<<SandboxBattle.WorldLayer)){best=d;target=enemy;}}
   if(!target)return;
   if(kind==8){owner.battle.MineExplosion(owner,transform.position+Vector3.up,power);Destroy(gameObject);}
   else if(kind==14){foreach(var enemy in owner.battle.bots)if(!enemy.dead&&enemy.team!=owner.team&&Vector3.Distance(enemy.transform.position,transform.position)<7)enemy.slowUntil=Time.time+5*power;Destroy(gameObject);}
   else{next=Time.time+1;transform.rotation=Quaternion.LookRotation(Vector3.ProjectOnPlane(target.transform.position-transform.position,Vector3.up));target.TakeDamage(18*power,owner);beam.SetPosition(0,transform.position+Vector3.up);beam.SetPosition(1,target.Target);beam.enabled=true;}
  }
  void OnDestroy(){if(material)Destroy(material);}
 }
}
