using UnityEngine;
using Piece=TankiIntegration.TitanForge.Piece;
using Parts=TankiIntegration.FieldArt.Parts;

namespace TankiIntegration
{
    static class Forge38
    {
        internal static void Ring(Parts a,float radius,float y,Color c,int count,float thickness=.09f)
        {
            for(int i=0;i<count;i++){
                float yaw=i*360f/count;
                var radial=Quaternion.Euler(0,yaw,0)*Vector3.forward;
                a.Box(radial*radius+Vector3.up*y,new Vector3(5.3f*radius/count,thickness,thickness),c,yaw);
            }
        }
        internal static Transform PieceAt(Transform parent,Piece piece,Vector3 at)
        {
            var t=new GameObject(piece.ToString()).transform;
            t.SetParent(parent,false);t.localPosition=at;
            t.gameObject.AddComponent<MeshFilter>().sharedMesh=TitanForge.Cast(piece);
            t.gameObject.AddComponent<MeshRenderer>().sharedMaterial=TitanRig.Alloy;
            return t;
        }
    }
    public sealed partial class SandboxBattle
    {
        readonly Transform[] goals38=new Transform[3];
        void InstallRebirth38(CupFrame state)
        {
            if(state.sport==0)return;
            for(int i=0;i<3;i++){
                var a=new Parts();
                Color c=i==0?Pigment(0x36bdff,.88f):i==1?Pigment(0xff3444,.9f):Pigment(0xffcf45,.97f);
                if(state.sport==1){
                    if(i==2){
                        a.Lathe(Vector3.down*.68f,.1f,.51f,.67f,8,c,FieldArt.Steel);
                        a.Lathe(Vector3.zero,.51f,.1f,.68f,8,c,FieldArt.Steel);
                        Forge38.Ring(a,.55f,0,FieldArt.Ice,10);
                    }else{
                        Forge38.Ring(a,3,.13f,c,18,.22f);
                        for(int d=-1;d<=1;d+=2){
                            a.Box(new Vector3(0,3,d*3),new Vector3(.21f,6,.21f),c);
                            a.Box(new Vector3(0,6,d*2.48f),new Vector3(.21f,.23f,1.22f),c);
                        }
                    }
                }else if(state.sport==2){
                    Forge38.Ring(a,7.92f,.12f,c,36,.22f);
                    for(int j=0;j<8;j++)
                        a.Box(Quaternion.Euler(0,j*45,0)*new Vector3(0,.6f,7.86f),new Vector3(.26f,1.2f,.26f),c);
                }else{
                    if(i==2)break;
                    a.Lathe(Vector3.zero,0,.51f,.57f,5,c,c);
                    Forge38.Ring(a,.78f,.63f,FieldArt.Amber,8,.15f);
                }
                goals38[i]=a.Build(transform,"Arena objective");
                if(state.sport==1&&i<2)goals38[i].position=state.flags[i].home;
                if(state.sport==2)goals38[i].position=state.zone;
            }
        }
        void TickRebirth38()
        {
            if(cup.sport==1 && cup.ball!=null){
                var ball=goals38[2];var id=cup.ball.bearer;
                ball.position=(!string.IsNullOrEmpty(id)&&peers.TryGetValue(id,out var b)&&b?
                    b.Target+Vector3.up*2.4f:cup.ball.pos+Vector3.up*1.3f)+Vector3.up*(.17f*Mathf.Sin(elapsedWeather*4));
                ball.rotation=Quaternion.Euler(25,elapsedWeather*92,12);
            }else if(cup.sport==2){
                for(int j=0;j<3;j++){
                    var g=goals38[j].gameObject;bool on=j==(cup.owner<0?2:cup.owner);
                    if(g.activeSelf!=on)g.SetActive(on);
                }
            }else if(cup.sport==3&&cup.champions!=null){
                for(int j=0;j<2;j++){
                    var g=goals38[j];var id=cup.champions[j];
                    if(!string.IsNullOrEmpty(id)&&peers.TryGetValue(id,out var b)&&b&&!b.dead){
                        if(!g.gameObject.activeSelf)g.gameObject.SetActive(true);
                        g.position=b.Target+Vector3.up*2.4f;
                        g.rotation=Quaternion.Euler(0,elapsedWeather*74,0);
                    }else if(g.gameObject.activeSelf)g.gameObject.SetActive(false);
                }
            }
        }
        static void SyncGear38(BattleTank tank,NetworkPlayer p)
        {
            bool on=p.barrier>0||p.pulse>0||p.jet||p.combatDrone>0;
            if(!tank.TryGetComponent<Skylight38>(out var v)){
                if(!on)return;
                v=tank.gameObject.AddComponent<Skylight38>();
            }
            v.UpdateState(p);
        }
        static void Landmarks38(Parts a,Vector3 origin,int sector,Color deck,Color trim)
        {
            // Silhouettes beyond the play boundary. No extra colliders or draw calls.
            for(int side=-1;side<=1;side+=2)for(int j=-1;j<=1;j++){
                var p=origin+new Vector3(j*39,-4,side*(58+4*(j+1)));
                if(sector==1){
                    for(int k=-1;k<=1;k+=2){
                        a.Box(p+new Vector3(k*7,10,0),new Vector3(1,21,2),deck,0,k*9);
                        a.Box(p+new Vector3(k*5,23,0),new Vector3(1,4,1),trim);
                    }
                    a.Box(p+Vector3.up*21,new Vector3(33,2,2),FieldArt.Steel);
                    a.Box(p+new Vector3(j*9,19,0),new Vector3(4,2,3),trim);
                    a.Box(p+new Vector3(j*9,15,0),new Vector3(.18f,8,.18f),FieldArt.Ink);
                    a.Box(p+new Vector3(j*9,10,0),new Vector3(8,3,3),deck);
                }else if(sector==2){
                    for(int i=0;i<4;i++){
                        a.Lathe(p+Vector3.up*i*5,13-i*2,11-i*2,5,8,deck,Pigment(0x693f31));
                        a.Lathe(p+Vector3.up*(i*5+4),11.6f-i*2,11.2f-i*2,.4f,8,Pigment(0xd8a65c),deck);
                    }
                    a.Box(p+Vector3.up*22,new Vector3(12,1,2),FieldArt.Steel,0,j*19);
                    a.Lathe(p+Vector3.up*20,.6f,.6f,8,6,trim,FieldArt.Ink);
                }else{
                    a.Lathe(p,3,1,20,8,deck,FieldArt.Steel);
                    a.Lathe(p+Vector3.up*20,1,9,3,12,deck,trim);
                    a.Lathe(p+Vector3.up*23,.45f,.2f,4,6,trim,trim);
                    for(int i=0;i<16;i++){
                        float angle=i*22.5f;
                        var v=Quaternion.Euler(0,0,angle)*Vector3.up;
                        a.Box(p+Vector3.up*30+v*15,new Vector3(5.4f,.42f,.62f),i%4==0?trim:deck,0,angle);
                    }
                }
            }
        }
    }
    // Created on first activation only. Reuse meshes across casts and respawns.
    sealed class Skylight38:MonoBehaviour
    {
        Transform shield,emp,jet,drone;
        static void Toggle(Transform t,bool on){if(t&&t.gameObject.activeSelf!=on)t.gameObject.SetActive(on);}
        internal void UpdateState(SandboxBattle.NetworkPlayer p)
        {
            if(p.barrier>0&&!shield){
                var a=new Parts();
                for(int j=0;j<3;j++)Forge38.Ring(a,2.65f-j*j*.19f,.27f+j*1.23f,FieldArt.Ice,15);
                shield=a.Build(transform,"Barrier");
            }
            if(p.pulse>0&&!emp){
                var a=new Parts();Forge38.Ring(a,1,.58f,new Color(.8f,.34f,1,1),24,.03f);
                emp=a.Build(transform,"EMP");
            }
            if(p.jet&&!jet){
                var a=new Parts();
                for(int side=-1;side<=1;side+=2)
                    a.Lathe(new Vector3(1.1f*side,-1.43f,-.9f),0,.34f,1.85f,6,FieldArt.Ice,FieldArt.Amber);
                jet=a.Build(transform,"Jump jets");
            }
            if(p.combatDrone>0&&!drone)drone=Forge38.PieceAt(transform,Piece.Drone,new Vector3(1.5f,3.8f,-1));
            Toggle(shield,p.barrier>0);Toggle(emp,p.pulse>0);Toggle(jet,p.jet);Toggle(drone,p.combatDrone>0);
            if(p.pulse>0){float r=Mathf.Max(.4f,18*(1-p.pulse/.8f));emp.localScale=new Vector3(r,1,r);}
            enabled=p.combatDrone>0||p.barrier>0;
        }
        void LateUpdate(){
            float t=Time.time;
            if(shield)shield.localRotation=Quaternion.Euler(0,t*45,0);
            if(drone)drone.localPosition=new Vector3(1.6f+.3f*Mathf.Sin(t*2),3.8f+.18f*Mathf.Sin(t*3),-1);
        }
    }
}

namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
        Transform turntable38,exhibit38,head38,probe38;
        void InspectionPad38(){
            var a=new Parts();
            Forge38.Ring(a,4.26f,1.16f,FieldArt.Ice,64,.045f);
            for(int i=0;i<48;i++){
                float angle=i*7.5f;
                a.Box(Quaternion.Euler(0,angle,0)*new Vector3(0,1.155f,4.63f),
                    new Vector3(.075f,.05f,i%4==0?.51f:.22f),i%4==0?FieldArt.Amber:FieldArt.Steel,angle);
            }
            turntable38=a.Build(transform,"Calibration dial");
        }
        void Exhibit38(string value){
            if(exhibit38){exhibit38.gameObject.SetActive(false);Destroy(exhibit38.gameObject);exhibit38=null;}
            if(preview)preview.SetActive(value=="loadout");
            if(value=="loadout")return;
            bool walker=value=="walker";
            exhibit38=new GameObject("Titan display").transform;
            exhibit38.SetParent(model,false);
            exhibit38.localScale=Vector3.one*1.48f;
            Forge38.PieceAt(exhibit38,walker?Piece.Walker:Piece.HeavyFar,Vector3.zero);
            if(!walker)Forge38.PieceAt(exhibit38,Piece.Heavy,Vector3.zero);
            else for(int s=-1;s<=1;s+=2){
                var foot=new Vector3(s*1.015f,0,-.12f+s*.14f);
                var knee=new Vector3(s,.67f,-.71f+s*.07f);
                Forge38.PieceAt(exhibit38,Piece.Foot,foot);
                TitanRig.Link(Forge38.PieceAt(exhibit38,Piece.Thigh,Vector3.zero),new Vector3(s*.97f,1.17f,-.13f),knee);
                TitanRig.Link(Forge38.PieceAt(exhibit38,Piece.Shin,Vector3.zero),knee,foot+Vector3.up*.2f);
            }
            head38=Forge38.PieceAt(exhibit38,walker?Piece.Crown:Piece.TurretFar,Vector3.up*1.5f);
            if(walker){
                var a=new Parts();
                a.Box(new Vector3(0,.5f,1.89f),new Vector3(.23f,.23f,2.51f),FieldArt.Steel);
                a.Box(new Vector3(0,.5f,1.25f),new Vector3(.42f,.42f,.89f),FieldArt.Ink);
                a.Box(new Vector3(0,.5f,2.91f),new Vector3(.32f,.32f,.32f),FieldArt.Amber);
                a.Build(head38,"Coil gun");
            }
            var style=(draft??WardenStyle.Active).ForParts(info.chosenHull.Name,info.chosenTurret.Name);
            var block=new MaterialPropertyBlock();
            foreach(var r in exhibit38.GetComponentsInChildren<MeshRenderer>()){
                bool top=r.transform==head38;
                if((top?style.tower:style.body)<1)continue;
                block.Clear();style.Apply(r,top,block);r.SetPropertyBlock(block);
            }
            probe38=Forge38.PieceAt(exhibit38,Piece.Drone,Vector3.zero);
        }
        void TickExhibit38(){
            if(turntable38)turntable38.localRotation=Quaternion.Euler(0,Time.unscaledTime*4,0);
            if(!exhibit38)return;
            if(!inspect){Exhibit38("loadout");return;}
            float t=Time.unscaledTime;
            head38.localRotation=Quaternion.Euler(0,Mathf.Sin(.7f*t)*18,0);
            probe38.localPosition=new Vector3(1.77f,2.7f+.16f*Mathf.Sin(t*2),-.91f);
        }
    }
}
