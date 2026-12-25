using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        bool flankView;
        float followUntil;

        public static string FlagOrder(bool carrier,bool defend,bool escort,bool english)
        {
            if(defend)return english?"RECOVER FLAG":"ВЕРНИ ФЛАГ";
            if(carrier)return english?"BRING FLAG HOME":"ВЕЗИ ФЛАГ";
            if(escort)return english?"COVER CARRIER":"ПРИКРОЙ СВОЕГО";
            return english?"CAPTURE FLAG":"ЗАХВАТИ ФЛАГ";
        }

        void ChangeView(bool survey)
        {
            if(!CanSurvey(watching,Running,networkFinished))return;
            flankView=survey;
            followUntil=survey?0:Time.unscaledTime+.5f;
        }

        void SurveyMarks()
        {
            if(!CanSurvey(watching,Running,networkFinished))return;
            if(!flankView){
                if(Time.unscaledTime>=followUntil)return;
                var tank=observerTarget?observerTarget:playerTank;
                if(!tank||tank.dead)return;
                var screen=cameraRig.WorldToViewportPoint(tank.Target);
                if(screen.z<=0)return;
                var at=new Vector2(screen.x*1600,(1-screen.y)*900);
                for(int s=-1;s<=1;s+=2){
                    var tip=at+Vector2.right*(s*69);
                    Stroke(tip,tip+new Vector2(s*19,15),6,Amber);
                    Stroke(tip,tip+new Vector2(s*19,-15),6,Amber);
                }
                return;
            }
            for(int i=0;i<2;i++){
                var pos=cup?.flags!=null&&cup.flags.Length==2?cup.flags[i].home:spawnPoints[i];
                var p=cameraRig.WorldToViewportPoint(pos);
                if(p.z<=0)continue;
                var c=new Vector2(Mathf.Clamp(p.x*1600,46,1554),Mathf.Clamp((1-p.y)*900,151,790));
                var ink=i==0?Mint:Coral;
                Paint(new Rect(c.x-23,c.y-23,46,46),new Color(.02f,.04f,.06f,.94f));
                for(int k=0;k<4;k++){
                    float a=(k+(i==0?.5f:0))*Mathf.PI*.5f;
                    Stroke(c+new Vector2(Mathf.Cos(a),Mathf.Sin(a))*24,c+new Vector2(-Mathf.Sin(a),Mathf.Cos(a))*24,4,ink);
                }
                Text(i==0?"1":"2",c.x-6,c.y-14,20,30,smallStyle);
            }
        }

        // Only a dedicated observer may switch to a map-wide camera, even while a player is dead.
        public static bool CanSurvey(bool observer, bool playing, bool finished)
            => observer && playing && !finished;

        void SurveyCamera()
        {
            Vector3 start=spawnPoints[0], end=spawnPoints[1];
            Vector3 centre=(start+end)*.5f;
            var forward=Vector3.ProjectOnPlane(end-start,Vector3.up);
            float extent=Mathf.Clamp(forward.magnitude*.54f,38,76)/Mathf.Min(1,Mathf.Max(.45f,cameraRig.aspect));
            float height=extent/Mathf.Tan(cameraRig.fieldOfView*.5f*Mathf.Deg2Rad);
            if(forward.sqrMagnitude<.01f)forward=Vector3.forward;
            cameraRig.transform.position=centre+Vector3.up*Mathf.Min(height,124)-forward.normalized*16;
            cameraRig.transform.LookAt(centre);
        }

        void Stroke(Vector2 a,Vector2 b,float width,Color color)
        {
            var old=GUI.matrix;
            var v=b-a;
            GUIUtility.RotateAroundPivot(Mathf.Atan2(v.y,v.x)*Mathf.Rad2Deg,a);
            Paint(new Rect(a.x,a.y-width*.5f,v.magnitude,width),color);
            GUI.matrix=old;
        }

        void PointSignal(ControlPoint point,int id)
        {
            if(!Running||watching||warming||playerTank.dead||networkFinished)return;
            Vector3 local=cameraRig.transform.InverseTransformDirection(point.p-playerTank.transform.position);
            Vector2 dir=new Vector2(local.x,-local.z).normalized;
            if(dir.sqrMagnitude<.01f)dir=Vector2.up;
            // Keep the radar, controls and central reticle clear. Offset coincident bearings by point.
            var c=new Vector2(800,450)+dir/Mathf.Max(Mathf.Abs(dir.x)/715,Mathf.Abs(dir.y)/218);
            c+=new Vector2(-dir.y,dir.x)*((id-1)*56);
            var m=GUI.matrix;
            GUIUtility.RotateAroundPivot(45,c);
            Paint(new Rect(c.x-18,c.y-18,36,36),Amber);
            Paint(new Rect(c.x-15,c.y-15,30,30),new Color(.04f,.07f,.1f));
            GUI.matrix=m;
            Text(((char)('A'+id)).ToString(),c.x-8,c.y-16,28,32,smallStyle);
            var nose=c+dir*39;
            Vector2 wing=new Vector2(-dir.y,dir.x)*10;
            Stroke(nose-dir*11+wing,nose,5,Amber);
            Stroke(nose-dir*11-wing,nose,5,Amber);
        }

        public static bool FlagAway(CupFlag flag)
            => !string.IsNullOrEmpty(flag.bearer)||flag.reset>0;

        void HomeBadge(bool blocked)
        {
            Vector2 o=new Vector2(698,120);
            var ink=new Color(.015f,.031f,.045f);
            Paint(new Rect(o.x-21,o.y-19,42,38),ink);
            Color tint=blocked?Coral:Mint;
            Stroke(o+new Vector2(-14,0),o+new Vector2(0,-12),4,tint);
            Stroke(o+new Vector2(0,-12),o+new Vector2(14,0),4,tint);
            Paint(new Rect(o.x-10,o.y,20,12),tint);
            if(blocked){
                Stroke(o+new Vector2(-15,15),o+new Vector2(15,-15),8,ink);
                Stroke(o+new Vector2(-15,15),o+new Vector2(15,-15),4,Color.white);
            }else{
                Paint(new Rect(o.x-3,o.y+4,6,8),ink);
            }
        }

        string TerrainAdvice()
        {
            switch(frontier){
                case 10:return WardenText("Тормози до мокрых рельсов.","Brake before the wet rails.");
                case 11:return WardenText("Выровняй корпус перед мостом.","Straighten the hull before the bridge.");
                case 12:return WardenText("Разгоняйся по твёрдому центру.","Accelerate on the firm central route.");
                default:return WardenText("Можно двигаться и стрелять. Урон отключён.","Drive and fire freely. Damage disabled.");
            }
        }
    }
}
