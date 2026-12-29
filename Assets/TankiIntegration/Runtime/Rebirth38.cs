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
        public static Vector2 PassEdge(Vector3 p,float right,out string arrow)
        {
            if(p.z<=0||p.x<=.065f||p.x>=.935f){
                bool left=p.z<=0?right<0:p.x<.5f;
                arrow=left?"◀":"▶";
                return new Vector2(left?118:1482,p.z<=0?440:Mathf.Clamp((1-p.y)*900,290,610));
            }
            arrow=p.y>=.70f?"▲":"▼";
            return new Vector2(Mathf.Clamp(p.x*1600,390,1210),p.y>=.70f?269:720);
        }

        readonly Transform[] goals38=new Transform[3];
        readonly Transform[] previews40=new Transform[2];
        bool alarm40;
        void InstallRebirth38(CupFrame state)
        {
            alarm40=false;
            if(state.caravan){
                for(int i=0;i<2;i++){
                    var preview=new Parts();
                    Forge38.Ring(preview,7.92f,.19f,i==0?FieldArt.Ice:FieldArt.Steel,18,.15f);
                    previews40[i]=preview.Build(transform,"Caravan destination");
                    previews40[i].gameObject.SetActive(false);
                }
            }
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
                if(cup.underAttack&&!alarm40&&!watching&&!warming&&!networkFinished)effects.PointAlarm();
                alarm40=cup.underAttack;
                for(int j=0;j<3;j++){
                    goals38[j].position=cup.zone;
                    var g=goals38[j].gameObject;bool on=cup.moveIn<=0&&j==(cup.owner<0?2:cup.owner);
                    if(g.activeSelf!=on)g.SetActive(on);
                }
                if(cup.caravan)for(int i=0;i<2;i++){
                    var marker=previews40[i];
                    if(!marker)continue;
                    marker.position=i==0?cup.nextZone:cup.alternateZone;
                    bool show=cup.moveIn>0&&(i==0||marker.position!=Vector3.zero);
                    if(marker.gameObject.activeSelf!=show)marker.gameObject.SetActive(show);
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
        void ObjectiveIcon40(float x,float y,bool shield,Color ink)
        {
            var p=new Vector2(x,y);
            if(shield){
                Stroke(p+new Vector2(-8,-8),p+new Vector2(8,-8),3,ink);
                for(int i=-1;i<=1;i+=2){
                    var corner=p+new Vector2(i*7,3);
                    Stroke(p+new Vector2(i*8,-8),corner,3,ink);
                    Stroke(corner,p+new Vector2(0,9),3,ink);
                }
            }else{
                Stroke(p+new Vector2(0,9),p+new Vector2(0,-8),3,ink);
                for(int i=-1;i<=1;i+=2)Stroke(p+new Vector2(0,-8),p+new Vector2(i*8,0),3,ink);
            }
        }
        void DrawObjective40()
        {
            if(!cameraRig||(!watching&&playerTank.dead))return;
            if(cup.sport==0 && cup.operation==0 && cup.flags!=null && cup.flags.Length==2)
            {
                // Dropped flags have a public reset timer. Never infer a hidden carrier's position.
                int side=playerTank.team==1?1:0;
                int row=0;
                for(int n=0;n<2;n++)
                {
                    var flag=cup.flags[side^n];
                    if(flag==null || flag.reset<=0 || !string.IsNullOrEmpty(flag.bearer))continue;
                    float y=148+row++*37;
                    HudPanel(new Rect(665,y,395,34),n==0?Coral:Amber);
                    string name=n==0?WardenText("Наш флаг","Own flag"):WardenText("Чужой флаг","Enemy flag");
                    Text(name+WardenText(" · возврат через "," · returns in ")+Mathf.CeilToInt(flag.reset)+WardenText(" с"," s"),679,y+2,370,30,smallStyle);
                }
            }
            // Use the same recipient as the server. No interpolation across a lost sightline.
            if(!watching&&!string.IsNullOrEmpty(cup.passTo)&&peers.TryGetValue(cup.passTo,out var mate)
                &&mate&&!mate.dead&&mate.team==playerTank.team){
                var p=cameraRig.WorldToViewportPoint(mate.Target+Vector3.up*1.6f);
                float range=Vector3.ProjectOnPlane(mate.transform.position-playerTank.transform.position,Vector3.up).magnitude;
                if(range<=24 && p.z>0&&p.x>.065f&&p.x<.935f&&p.y>.16f&&p.y<.70f){
                    var anchor=new Vector2(p.x*1600,(1-p.y)*900);
                    var last=anchor+new Vector2(-45,0);
                    for(int i=1;i<=12;i++){
                        float angle=Mathf.PI*i/12;
                        var next=anchor-new Vector2(45*Mathf.Cos(angle),21*Mathf.Sin(angle));
                        Stroke(last,next,8,new Color(.02f,.04f,.06f,.94f));
                        Stroke(last,next,4,Mint);last=next;
                    }
                    HudPanel(new Rect(anchor.x-78,anchor.y-60,156,36),Mint);
                    Text(WardenText("ПАС · ","PASS · ")+Mathf.RoundToInt(range)+WardenText(" м"," m"),anchor.x-60,anchor.y-58,144,32,smallStyle);
                }else if(range<=24){
                    var local=cameraRig.transform.InverseTransformDirection(mate.Target-playerTank.transform.position);
                    Vector2 at=PassEdge(p,local.x,out string arrow);
                    HudPanel(new Rect(at.x-77,at.y-18,154,36),Mint);
                    Text(arrow+WardenText(" ПАС "," PASS ")+Mathf.RoundToInt(range)+WardenText(" м"," m"),
                        at.x-65,at.y-16,142,32,smallStyle);
                }
            }
            if(cup.sport!=2)return;
            bool blue=watching||playerTank.team==0;
            int allies=blue?cup.blueInside:cup.redInside,enemies=blue?cup.redInside:cup.blueInside;
            float fraction=Mathf.Clamp(cup.progress,-1,1)*(blue?-1:1);
            bool defend=cup.owner==(blue?0:1);
            bool moving=cup.caravan&&cup.moveIn>0;
            if(cup.caravan&&cup.station!=null&&cup.station.live){
                var post=cup.station;
                string code=(post.pos.x<0?"W":"E")+(post.pos.z<0?"S":"N");
                string eta=post.wait>0?Mathf.CeilToInt(post.wait)+" s":"+35%";
                Text(WardenText("РЕМОНТ ","REPAIR ")+code+"   "+eta,650,145,300,30,smallStyle);
                var pin=FlankScreen(post.pos+Vector3.up*2.8f);
                if(pin.z>0&&pin.y>190&&pin.y<780&&((Vector2)pin-HudPointer).sqrMagnitude>2500){
                    Paint(new Rect(pin.x-14,pin.y-4,28,8),Mint);
                    Paint(new Rect(pin.x-4,pin.y-14,8,28),Mint);
                }
            }
            string phase=moving?WardenText("Следующая зона","Next zone")+" "+(cup.stage+1)+"   "+Mathf.CeilToInt(cup.moveIn)+" s":
                cup.zoneBlock=="wall"?WardenText("Нет видимости","Sight blocked"):
                cup.zoneBlock=="height"?WardenText("Другой ярус","Wrong level"):
                cup.zoneBlock=="air"?WardenText("Приземлитесь","Land first"):
                cup.contested?(cup.caravan?WardenText("Уберите врага","Clear enemies"):WardenText("Нужен перевес","Need majority")):
                allies>0&&enemies>0&&!cup.caravan?(allies>enemies?WardenText("Наш перевес","Our majority"):WardenText("Их перевес","Enemy majority")):
                allies+enemies==0&&cup.owner<0?WardenText("Точка свободна","Unoccupied"):
                cup.underAttack?WardenText("Точка под атакой","Under attack"):
                defend?WardenText("Оборона","Defend"):
                fraction<0?WardenText("Снять контроль","Neutralize"):WardenText("Закрепиться","Capture");
            HudPanel(new Rect(665,96,411,62),cup.contested?Amber:cup.underAttack?Coral:Mint);
            ObjectiveIcon40(686,118,defend&&!moving,Color.white);
            Text(phase,705,101,263,33,smallStyle);
            if(moving){
                for(int i=0;i<2;i++){
                    var dest=i==0?cup.nextZone:cup.alternateZone;
                    if(i==1&&dest==Vector3.zero)continue;
                    var local=cameraRig.transform.InverseTransformDirection(dest-playerTank.transform.position);
                    string arrow=Mathf.Abs(local.x)>Mathf.Abs(local.z)?(local.x>0?"→":"←"):(local.z>0?"↑":"↓");
                    Text((i==0?WardenText("Цель ","Goal "):WardenText("Запас ","Alt "))+arrow+" "+Mathf.RoundToInt(local.magnitude)+" m",682+i*205,128,190,27,smallStyle);
                }
                return;
            }
            // A single defender stalls Caravan even at 2 vs 1. Counts and capture state are independent.
            Text(allies.ToString(),966,100,37,33,commandStyle);
            Text(":",1003,100,17,33,commandStyle);
            Text(enemies.ToString(),1020,100,37,33,commandStyle);
            Paint(new Rect(967,132,35,3),Mint);
            Paint(new Rect(1021,132,35,3),Coral);
            // The left half drains hostile control. The right half fills for our team.
            Paint(new Rect(682,140,184,8),Color.gray);
            Paint(new Rect(872,140,184,8),Color.gray);
            Paint(new Rect(682,140,184*Mathf.Clamp01(1+fraction),8),FieldArt.Amber);
            Paint(new Rect(872,140,184*Mathf.Clamp01(fraction),8),Mint);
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
