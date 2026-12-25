using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        [System.Serializable] public class FlankPath { public Vector3 gate,ring; }
        FlankPath[] flanks;
        float flankRequestUntil;

        static bool Leg(Vector3 from,Vector3 offset,out Vector3 to)
        {
            to=from;
            if(!NavMesh.SamplePosition(from+offset,out var hit,1.5f,NavMesh.AllAreas) ||
               NavMesh.Raycast(from,hit.position,out _,NavMesh.AllAreas))return false;
            to=hit.position;
            return true;
        }
        FlankPath[] FindFlanks()
        {
            var body=playerTank.transform;
            if(!NavMesh.SamplePosition(body.position,out var start,2,NavMesh.AllAreas))return null;
            foreach(int length in new[]{9,6})
            foreach(int turn in new[]{0,1,-1,2,-2,3,-3,4}){
                var forward=Quaternion.Euler(0,body.eulerAngles.y+45*turn,0)*Vector3.forward*length;
                var routes=new FlankPath[2];
                for(int i=0;i<2;i++){
                    var offset=Quaternion.Euler(0,i==0?-45:45,0)*forward;
                    if(!Leg(start.position,offset,out var gate)||!Leg(gate,forward,out var ring))break;
                    routes[i]=new FlankPath{gate=gate,ring=ring};
                }
                if(routes[1]!=null)return routes;
            }
            return null;
        }
        public static bool InGate(Vector3 at,Vector3 goal)
        {
            Vector3 v=at-goal;
            return Mathf.Abs(v.y)<2 && v.x*v.x+v.z*v.z<=9;
        }
        void UpdateFlanks()
        {
            Vector3 at=playerTank.transform.position;
            if(flanks.Length==2){
                foreach(var path in flanks)
                    if(InGate(at,path.gate)){flanks=new[]{path};return;}
            }else if(InGate(at,flanks[0].ring))TrainingCheckpoint(3);
        }
        void RenderFlanks()
        {
            flankRequestUntil=0;
            bool fork=flanks.Length==2;
            Text(fork?WardenText("ВЫБЕРИ ОДИН ПРОЕЗД","CHOOSE A GATE"):
                WardenText("ВЪЕДЬ В КОЛЬЦО","REACH THE RING"),460,166,490,40);
            if(Command(new Rect(951,165,289,46),WardenText("К УРОКУ","BACK TO LESSON"))){
                if(networkActive)ArenaSend("{\"type\":\"repeat-step\",\"step\":-1}");
                else TrainingCheckpoint(3);
                flankRequestUntil=0;
                return;
            }
            for(int i=0;i<flanks.Length;i++){
                Vector3 goal=fork?flanks[i].gate:flanks[i].ring;
                Vector3 delta=goal-playerTank.transform.position;
                var heading=Quaternion.Euler(0,-cameraRig.transform.eulerAngles.y,0)*delta;
                string arrow=Mathf.Abs(heading.x)>Mathf.Abs(heading.z)*.45f?
                    (heading.x>0?"→":"←"):(heading.z>0?"↑":"↓");
                string target=fork?(i==0?"A":"B"):WardenText("ФИНИШ","FINISH");
                Text(target+"  "+arrow+"  "+Mathf.RoundToInt(delta.magnitude)+" м",460+350*i,217,320,38);
                if(Event.current.type!=EventType.Repaint)continue;
                Vector3 ScreenPoint(float angle){
                    var p=cameraRig.WorldToViewportPoint(goal+new Vector3(3*Mathf.Cos(angle),.16f,3*Mathf.Sin(angle)));
                    return new Vector3(p.x*1600,(1-p.y)*900,p.z);
                }
                var prev=ScreenPoint(0);
                for(int n=1;n<=32;n++){
                    var next=ScreenPoint(n*Mathf.PI/16);
                    if(prev.z>1&&next.z>1 && prev.y>278 && next.y>278){
                        Stroke(prev,next,9,new Color(.01f,.04f,.08f,.78f));
                        Stroke(prev,next,5,i==0?Mint:Amber);
                    }
                    prev=next;
                }
            }
        }
    }
}
