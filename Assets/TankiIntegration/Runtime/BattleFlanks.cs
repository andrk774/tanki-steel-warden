using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        [System.Serializable] public class FlankPath
        {
            public Vector3 origin,gate,ring,fire,carrier;
            public bool side;
        }
        [System.Serializable] public class FlankResult
        {
            public float seconds,exposed;
            public bool visible,side,done,returning,passed,tagged;
            public float back,meet;
            public Vector3 sentry;
        }
        FlankPath[] flanks;
        FlankResult flankResult;
        bool flankMoving;
        float flankRequestUntil;

        static bool Leg(Vector3 from,Vector3 end,out Vector3 to)
        {
            to=from;
            if(!NavMesh.SamplePosition(end,out var hit,1.5f,NavMesh.AllAreas) ||
               NavMesh.Raycast(from,hit.position,out _,NavMesh.AllAreas))return false;
            var drift=hit.position-end;
            if(drift.x*drift.x+drift.z*drift.z>.04f)return false;
            to=hit.position;
            return true;
        }
        // Both stations flank the same carrier. If a gate or the approach to the
        // carrier is blocked, mirror, rotate or shorten the entire exercise.
        FlankPath[] FindFlanks()
        {
            var body=playerTank.transform;
            if(!NavMesh.SamplePosition(body.position,out var start,2,NavMesh.AllAreas))return null;
            var origin=start.position;
            foreach(int n in new[]{9,6})
            foreach(int turn in new[]{0,1,-1,2,-2,3,-3,4}){
                var heading=Quaternion.Euler(0,body.eulerAngles.y+45*turn,0);
                var forward=heading*Vector3.forward*n;
                var end=origin+forward*2;
                if(!Leg(origin,origin+forward,out var gate)||!Leg(gate,end,out var fire))continue;
                foreach(int mirror in new[]{-1,1}){
                    var lateral=heading*Vector3.right*mirror;
                    if(!Leg(origin,origin+forward*.5f+lateral*(1.35f*n),out var bend)||
                       !Leg(bend,end+lateral*4.5f,out var ring)||
                       !Leg(fire,end+lateral*2.25f,out var carrier)||
                       !Leg(ring,carrier,out var other)||Mathf.Abs(other.y-carrier.y)>1)continue;
                    return new[]{
                        new FlankPath{origin=origin,gate=gate,ring=fire,fire=fire,carrier=carrier},
                        new FlankPath{origin=origin,gate=bend,ring=ring,fire=fire,carrier=carrier,side=true}
                    };
                }
            }
            return null;
        }
        public static bool InGate(Vector3 at,Vector3 goal)
        {
            Vector3 v=at-goal;
            return Mathf.Abs(v.y)<2 && v.x*v.x+v.z*v.z<=9;
        }
        // Two virtual houses break the sentry's sight without adding colliders to the arena.
        static Vector3 House(FlankPath path,int k){
            return (path.gate+path.fire)*.5f-(path.fire-path.origin).normalized*(k*3.6f);
        }
        static bool Sheltered(Vector3 at,FlankPath path){
            Vector3 ray=at-path.fire;ray.y=0;
            for(int k=0;k<2;k++){
                Vector3 d=House(path,k)-path.fire;d.y=0;
                float t=Vector3.Dot(d,ray)/Mathf.Max(.001f,ray.sqrMagnitude);
                if(t>0&&t<1&&(d-ray*t).sqrMagnitude<2.25f)return true;
            }
            return false;
        }
        // The sentry can sweep the side lane. The houses screen its gate.
        static bool FlankSight(Vector3 at,FlankPath path)
        {
            Vector3 v=at-path.origin,lane=path.fire-path.origin;
            lane.y=0;
            float distance=lane.magnitude;
            lane.Normalize();
            float along=Vector3.Dot(v,lane);
            return along>=0 && along<=distance+3 && (path.side?!Sheltered(at,path):Mathf.Abs(v.x*lane.z-v.z*lane.x)<=3)
                && !Physics.Linecast(path.fire+Vector3.up,at+Vector3.up,1<<WorldLayer);
        }
        void UpdateFlanks()
        {
            Vector3 at=playerTank.transform.position;
            var path=flanks[0];
            Vector3 delta=at-path.origin;
            if(delta.x*delta.x+delta.z*delta.z>.25f)flankMoving=true;
            if(flankMoving){
                flankResult.seconds+=Time.deltaTime;
                flankResult.visible=FlankSight(at,path);
                if(flankResult.visible)flankResult.exposed+=Time.deltaTime;
            }
            var result=flankResult;
            if(result.returning){
                result.back+=Time.deltaTime;
                float ratio=result.back*6/Mathf.Max(.1f,Vector3.Distance(path.origin,path.gate));
                result.sentry=Vector3.Lerp(path.origin,path.gate,Mathf.Min(result.meet,ratio));
                if(Vector3.Distance(at,result.sentry)<2.5f)result.tagged=true;
                if(InGate(at,path.gate))result.passed=true;
                if(result.passed && InGate(at,path.origin)){
                    TrainingCheckpoint(3);result.done=true;flankResult=result;
                }
                return;
            }
            if(flanks.Length==2){
                foreach(var route in flanks)
                    if(InGate(at,route.gate)){
                        flanks=new[]{route};
                        flankResult.side=route.side;
                        return;
                    }
            }else if(InGate(at,path.ring)){
                result.returning=true;
                result.sentry=path.origin;
                float eta=Vector3.Distance(path.ring,path.gate)/Mathf.Max(1,playerTank.speed);
                result.meet=Vector3.Distance(path.origin,path.gate)/6<=eta?1:.58f;
            }
        }
        string FlankTimes(FlankResult result)
        {
            string unit=WardenText(" с"," s");
            return WardenText("На виду ","Exposed ")+result.exposed.ToString("0.0")+unit+
                (result.done?WardenText(" · Встреча "," · Met at "):WardenText(" · Заезд "," · Run "))+result.seconds.ToString("0.0")+unit;
        }
        Vector3 FlankScreen(Vector3 at)
        {
            var p=cameraRig.WorldToViewportPoint(at);
            return new Vector3(p.x*1600,(1-p.y)*900,p.z);
        }
        // Skip even long segments passing over the actual movable sight.
        void FlankLine(Vector3 a,Vector3 b,Color tint)
        {
            if(a.z<=1||b.z<=1||a.y<278||b.y<278||a.y>815||b.y>815)return;
            Vector2 v=b-a,relative=HudPointer-(Vector2)a;
            float t=Mathf.Clamp01(Vector2.Dot(relative,v)/Mathf.Max(.001f,v.sqrMagnitude));
            if((relative-v*t).sqrMagnitude<34*34)return;
            Stroke(a,b,8,new Color(.01f,.04f,.08f,.78f));
            Stroke(a,b,4,tint);
        }
        // Project the two training houses between the routes. As with the
        // flag and interceptor these are training markers, never live colliders.
        void ShelterOutline(FlankPath path){
            Vector3 along=(path.fire-path.origin).normalized;
            for(int k=0;k<2;k++){
                var foot=House(path,k);
                var top=foot+Vector3.up*3;
                Vector3 a=FlankScreen(foot-along*1.5f),b=FlankScreen(foot+along*1.5f),
                    c=FlankScreen(top+along*1.5f),d=FlankScreen(top-along*1.5f),e=FlankScreen(top+Vector3.up);
                FlankLine(a,b,Mint);FlankLine(b,c,Mint);FlankLine(c,e,Mint);FlankLine(e,d,Mint);FlankLine(d,a,Mint);
            }
        }
        void DrawCarrier(FlankPath path)
        {
            // A projected ally and flag mark the waiting runner. The simulation
            // uses a beacon rather than spawning a tank that can block the lane.
            var p=FlankScreen(path.carrier+Vector3.up*2);
            if(p.z<1||p.x<35||p.x>1565||p.y<315||p.y>770||
                (HudPointer-(Vector2)p).sqrMagnitude<80*80)return;
            Paint(new Rect(p.x-22,p.y-32,46,57),new Color(.01f,.04f,.08f,.88f));
            Paint(new Rect(p.x-6,p.y-26,3,30),Mint);
            Paint(new Rect(p.x-3,p.y-26,17,11),Mint);
            Paint(new Rect(p.x-8,p.y+3,16,15),Mint);
            for(int i=-1;i<=1;i+=2)Paint(new Rect(p.x-2+i*13,p.y+2,4,17),Mint);
        }
        void RenderFlanks()
        {
            flankRequestUntil=0;
            bool fork=flanks.Length==2;
            var first=flanks[0];
            bool home=flankResult?.returning==true;
            Text(home?WardenText("ФЛАГ ВЗЯТ   /   ДОМОЙ","FLAG TAKEN   /   RETURN"):WardenText("ПРИКРОЙ НОСИТЕЛЯ","COVER THE CARRIER"),453,164,480,35);
            if(Command(new Rect(951,165,289,46),WardenText("К УРОКУ","BACK TO LESSON"))){
                if(networkActive)ArenaSend("{\"type\":\"repeat-step\",\"step\":-1}");
                else TrainingCheckpoint(3);
                return;
            }
            if(flankResult!=null){
                Paint(new Rect(455,202,8,19),flankResult.visible?Coral:Mint);
                string status=flankResult.visible?WardenText("Под огнём","Under fire"):WardenText("Вне огня","Clear");
                Text(status+" · "+FlankTimes(flankResult),472,197,475,32,smallStyle);
            }
            if(Event.current.type!=EventType.Repaint)return;
            if(!home)DrawCarrier(first);
            else {
                var bot=FlankScreen(flankResult.sentry+Vector3.up*1.6f);
                if(bot.z>0&&bot.y>300&&bot.y<780&&((Vector2)bot-HudPointer).sqrMagnitude>4000){
                    Paint(new Rect(bot.x-17,bot.y-10,34,20),Coral);
                    Paint(new Rect(bot.x-5,bot.y-24,10,22),Coral);
                }
            }
            for(int i=0;i<flanks.Length;i++){
                var path=flanks[i];
                Vector3 goal=home?(flankResult.passed?path.origin:path.gate):fork?path.gate:path.ring;
                if(path.side)ShelterOutline(path);
                Vector3 delta=goal-playerTank.transform.position;
                var heading=Quaternion.Euler(0,-cameraRig.transform.eulerAngles.y,0)*delta;
                string arrow=Mathf.Abs(heading.x)>Mathf.Abs(heading.z)*.45f?
                    (heading.x>0?"→":"←"):(heading.z>0?"↑":"↓");
                string target=home?(flankResult.passed?WardenText("НА БАЗУ","BASE"):WardenText("К ВОРОТАМ","GATE")):fork?(path.side?WardenText("B · ОБХОД","B · FLANK"):WardenText("A · ПОД ОГНЁМ","A · UNDER FIRE")):
                    WardenText("К НОСИТЕЛЮ","TO CARRIER");
                Color tint=fork&&!path.side?Amber:Mint;
                Paint(new Rect(455+390*i,238,8,20),tint);
                Text(target+"  "+arrow+"  "+Mathf.RoundToInt(delta.magnitude)+WardenText(" м"," m"),472+390*i,231,376,38,smallStyle);
                Vector3 ScreenPoint(float angle)=>FlankScreen(goal+new Vector3(3*Mathf.Cos(angle),.16f,3*Mathf.Sin(angle)));
                var prev=ScreenPoint(0);
                for(int n=1;n<=32;n++){
                    var next=ScreenPoint(n*Mathf.PI/16);
                    FlankLine(prev,next,tint);
                    prev=next;
                }
            }
        }
    }
}
