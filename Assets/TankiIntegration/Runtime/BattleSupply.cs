using System.Collections.Generic;
using System.Linq;
using UnityEngine;
namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        [System.Serializable] public class SupplyPacket {public string id;public int kind,module,amount;public float x,y,z;public bool falling;}
        sealed class SupplyVisual {public Transform root,canopy;public Vector3 target;public TextMesh label;}
        readonly Dictionary<string,SupplyVisual> supplies=new Dictionary<string,SupplyVisual>();
        readonly Material[] supplyMaterials=new Material[4];Material supplyTrim;
        string lastSupplyId,supplyNotice="";float supplyNoticeUntil;
        static readonly string[] SupplyNames={"КРИСТАЛЛЫ","ЗАРЯД МОДУЛЯ","ЧЕРТЕЖИ","ДРОН ЩИТА"};
        Transform SupplyPart(Transform parent,PrimitiveType primitive,Vector3 position,Vector3 scale,Material mat)
        {
            var go=GameObject.CreatePrimitive(primitive);go.transform.SetParent(parent,false);go.transform.localPosition=position;go.transform.localScale=scale;
            go.GetComponent<Collider>().enabled=false;Destroy(go.GetComponent<Collider>());go.GetComponent<Renderer>().sharedMaterial=mat;return go.transform;
        }
        SupplyVisual CreateSupply(SupplyPacket d)
        {
            if(!supplyTrim){supplyTrim=new Material(Shader.Find("Standard"));supplyTrim.color=new Color(.12f,.16f,.19f);}
            if(!supplyMaterials[d.kind]){var m=new Material(Shader.Find("Standard"));m.color=d.kind==3?Color.green:d.kind==0?Color.cyan:d.kind==1?new Color(1,.65f,.08f):new Color(.65f,.3f,1);m.EnableKeyword("_EMISSION");m.SetColor("_EmissionColor",m.color*.3f);supplyMaterials[d.kind]=m;}
            var root=new GameObject("Battle supply "+d.id).transform;root.SetParent(transform);var color=supplyMaterials[d.kind];
            FieldArt.Pod(root,d.kind);
            var canopy=new GameObject("Parachute").transform;canopy.SetParent(root,false);
            var chute=new FieldArt.Parts();
            var fabric=color.color;fabric.a=0;
            chute.Lathe(Vector3.up*3.82f,2.08f,1.68f,.59f,16,fabric,FieldArt.Steel);
            chute.Lathe(Vector3.up*4.41f,1.68f,.45f,.48f,16,fabric,FieldArt.Steel);
            chute.Build(canopy,"Alternating parachute gores");
            for(int i=0;i<4;i++){float a=i*Mathf.PI/2+Mathf.PI/4;Vector3 end=new Vector3(Mathf.Cos(a)*1.7f,3.9f,Mathf.Sin(a)*1.7f),start=new Vector3(Mathf.Cos(a)*.87f,1.4f,Mathf.Sin(a)*.87f);var rope=SupplyPart(canopy,PrimitiveType.Cylinder,(start+end)*.5f,new Vector3(.025f,Vector3.Distance(start,end)*.5f,.025f),supplyTrim);rope.up=end-start;}
            var text=new GameObject("Supply label");text.transform.SetParent(root,false);text.transform.localPosition=new Vector3(0,2,0);var label=text.AddComponent<TextMesh>();label.font=Resources.GetBuiltinResource<Font>("Arial.ttf");label.GetComponent<Renderer>().sharedMaterial=label.font.material;label.text=GameLanguage.Tr(SupplyNames[d.kind]);label.fontSize=36;label.characterSize=.09f;label.anchor=TextAnchor.MiddleCenter;label.color=Color.white;
            root.position=new Vector3(d.x,d.y,d.z);return new SupplyVisual{root=root,canopy=canopy,label=label,target=root.position};
        }
        void SyncSupplies(NetworkPacket packet)
        {
            var drops=packet.drops??new SupplyPacket[0];
            foreach(var id in supplies.Keys.Where(id=>!drops.Any(d=>d.id==id)).ToArray()){Destroy(supplies[id].root.gameObject);supplies.Remove(id);}
            foreach(var d in drops){if(d.kind<0||d.kind>3)continue;if(!supplies.TryGetValue(d.id,out var v)){v=CreateSupply(d);supplies.Add(d.id,v);}v.target=new Vector3(d.x,d.y,d.z);v.canopy.gameObject.SetActive(d.falling);}
            var got=packet.lastDrop;
            if(got!=null&&!string.IsNullOrEmpty(got.id)&&got.id!=lastSupplyId){lastSupplyId=got.id;supplyNotice=got.kind==3?WardenText("Дрон щита • 12 с","Shield drone • 12 s"):got.kind==0?"+"+got.amount+" кристаллов":got.kind==1?"Модуль готов: "+BattleModule.Names[Mathf.Clamp(got.module,0,16)]:"+"+got.amount+" чертежа: "+BattleModule.Names[Mathf.Clamp(got.module,0,16)];supplyNoticeUntil=Time.unscaledTime+4;effects.Impact(playerTank.Target);effects.Hit(playerTank.Target,true);}
        }
        readonly Dictionary<string,Transform> shieldDrones=new Dictionary<string,Transform>();
        Transform MakeShieldDrone(){
            var art=new FieldArt.Parts();
            var glow=new Color(.12f,1,.41f,.85f);
            art.Lathe(Vector3.zero,.27f,.36f,.24f,8,FieldArt.Steel,FieldArt.Ink);
            art.Lathe(Vector3.up*.24f,.28f,.2f,.09f,8,glow,glow);
            for(int i=0;i<4;i++){
                var p=Quaternion.Euler(0,45+i*90,0)*Vector3.forward*.56f;
                art.Box(p*.5f+Vector3.up*.14f,new Vector3(.09f,.1f,.55f),FieldArt.Steel,45+i*90);
                art.Lathe(p,.19f,.23f,.11f,12,glow,glow);
                art.Lathe(p+Vector3.up*.11f,.23f,.2f,.12f,12,FieldArt.Ink,FieldArt.Steel);
            }
            return art.Build(transform,"Shield drone");
        }
        void SyncShieldDrones(NetworkPacket packet){
            foreach(var drone in shieldDrones.Values)drone.gameObject.SetActive(false);
            foreach(var p in packet.players){
                if(p.droneSeconds<=0||p.hp<=0||!peers.ContainsKey(p.id))continue;
                if(!shieldDrones.TryGetValue(p.id,out var drone))shieldDrones[p.id]=drone=MakeShieldDrone();
                drone.gameObject.SetActive(true);
            }
            foreach(var id in shieldDrones.Keys.Where(k=>!peers.ContainsKey(k)).ToArray()){
                Destroy(shieldDrones[id].gameObject);shieldDrones.Remove(id);
            }
        }
        void AnimateSupplies()
        {
            foreach(var pair in shieldDrones){
                if(!pair.Value.gameObject.activeSelf||!peers.TryGetValue(pair.Key,out var tank)||!tank)continue;
                var drone=pair.Value;
                drone.position=tank.Target+Vector3.up*(2.15f+.12f*Mathf.Sin(Time.time*4))+tank.transform.right*1.3f-tank.transform.forward*.96f;
                drone.rotation=Quaternion.Euler(0,Time.time*100,0);
            }
            var camera=Camera.main;foreach(var v in supplies.Values){v.root.position=Vector3.Lerp(v.root.position,v.target,1-Mathf.Exp(-18*Time.unscaledDeltaTime));if(camera)v.label.transform.rotation=camera.transform.rotation;
                if(v.canopy.gameObject.activeSelf){
                    float t=Time.time*2.3f+v.target.x;
                    v.canopy.localRotation=Quaternion.Euler(6*Mathf.Cos(t*.7f),0,10*Mathf.Sin(t));
                    v.canopy.localRotation=Quaternion.Slerp(Quaternion.identity,v.canopy.localRotation,PilotControls.Motion);
                }}
        }
        void DrawSupplyLabels()
        {
            var camera=Camera.main;if(!camera||networkFinished)return;
            if(networkId!=null&&targets.TryGetValue(networkId,out var local)&&local.droneSeconds>0&&local.hp>0){
                Paint(new Rect(30,222,274,35),new Color(.01f,.13f,.11f,.88f));
                Text(WardenText("ДРОН ЩИТА  ","SHIELD DRONE  ")+Mathf.CeilToInt(local.droneSeconds)+WardenText(" с"," s"),40,224,262,30,smallStyle);
            }
            foreach(var v in supplies.Values){v.label.gameObject.SetActive(false);var p=camera.WorldToScreenPoint(v.root.position+Vector3.up*2);if(p.z<=0||p.z>70)continue;
                float x=p.x/Screen.width*1600,y=(1-p.y/Screen.height)*900;if(x<100||x>1500||y<160||y>720)continue;
                Paint(new Rect(x-100,y-14,200,28),new Color(.025f,.07f,.09f,.85f));Text(v.label.text,x-96,y-14,192,28,smallStyle);
            }
        }
        void DestroySupplies(){foreach(var m in supplyMaterials)if(m)Destroy(m);if(supplyTrim)Destroy(supplyTrim);}
    }
}
