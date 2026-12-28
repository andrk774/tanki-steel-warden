using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        public bool TeamMode=>Mission==5 || Mission==6;
        [System.Serializable] public class ControlPoint
        {
            public Vector3 p;public float control,vacant;public int owner=-1;[System.NonSerialized] public LineRenderer ring,arc;
            [System.NonSerialized] public int arcSteps=-1;
            public int blue,red;
            [System.NonSerialized] public bool underAttack;
            [System.NonSerialized] bool inContest;
            [System.NonSerialized] float signalUntil;
            public bool ContestPulse(float now)
            {
                bool active=blue>0 && red>0;
                if(active&&!inContest)signalUntil=now+1.5f;
                inContest=active;
                return active&&now<signalUntil;
            }
            public int Tick(bool friendly,bool enemy,float dt)=>Tick(friendly?1:0,enemy?1:0,dt);
            public int Tick(int friendly,int enemy,float dt)
            {
                blue=friendly;red=enemy;
                bool abandoned=friendly+enemy==0 && owner==-1 && control!=0;
                vacant=abandoned?vacant+dt:0;
                if(vacant>6)control=Mathf.MoveTowards(control,0,Mathf.Min(dt,vacant-6)/12);
                if(friendly!=enemy)
                {
                    control=Mathf.MoveTowards(control,friendly>enemy?1:-1,Mathf.Min(2,Mathf.Abs(friendly-enemy))*dt/8);
                    if(control>=1)owner=0;else if(control<=-1)owner=1;
                    else if(owner==0 && control<=0 || owner==1 && control>=0)owner=-1;
                }
                return friendly>0&&enemy>0?-1:owner;
            }
        }
        public readonly List<ControlPoint> controlPoints=new List<ControlPoint>();
        public readonly float[] teamScores=new float[2];
        class Respawn {public BattleTank tank;public float at;}
        readonly List<Respawn> respawns=new List<Respawn>();Material objectiveMaterial;
        void SetupTeams()
        {
            teamScores[0]=teamScores[1]=0;respawns.Clear();
            foreach(var point in controlPoints)if(point.ring)Destroy(point.ring.gameObject);controlPoints.Clear();
            if(Mission!=6)return;
            string scene=UnityEngine.SceneManagement.SceneManager.GetActiveScene().name;
            var centre=new Vector3(0,3,0);
            var desired=Frontiers.Index(scene)>=0?Frontiers.Points(Frontiers.Index(scene)):scene=="FoundryBattle"?new[]{new Vector3(-30,0,12),centre,new Vector3(30,0,12)}:
                scene=="QuarryBattle"?new[]{new Vector3(-24,0,-18),centre,new Vector3(24,0,14)}:
                new[]{new Vector3(-24,3,10),centre,new Vector3(30,0,-8)};
            for(int i=0;i<3;i++)
            {
                if(!NavMesh.SamplePosition(desired[i],out var hit,16,NavMesh.AllAreas))throw new System.InvalidOperationException("Capture point outside navigation");
                var route=new NavMeshPath();if(!NavMesh.CalculatePath(spawnPoints[0],hit.position,NavMesh.AllAreas,route)||route.status!=NavMeshPathStatus.PathComplete)throw new System.InvalidOperationException("Capture point disconnected");
                CreatePoint(hit.position,i);
            }
        }
        void CreatePoint(Vector3 position,int i)
        {
                if(!objectiveMaterial)objectiveMaterial=new Material(Shader.Find("Sprites/Default"));
                var point=new ControlPoint{p=position};var go=new GameObject("Control point "+(char)('A'+i));go.transform.SetParent(transform);point.ring=go.AddComponent<LineRenderer>();
                point.ring.sharedMaterial=objectiveMaterial;point.ring.positionCount=65;point.ring.startWidth=point.ring.endWidth=.14f;
                var arc=new GameObject("Capture progress");
                arc.transform.SetParent(go.transform,false);
                point.arc=arc.AddComponent<LineRenderer>();
                point.arc.sharedMaterial=objectiveMaterial;
                point.arc.startWidth=point.arc.endWidth=.34f;
                point.arc.positionCount=0;
                PositionRing(point,position);
                controlPoints.Add(point);
        }
        static void PositionRing(ControlPoint point,Vector3 position)
        {
                point.p=position;point.arcSteps=-1;
                for(int n=0;n<65;n++)
                {
                    float angle=n*Mathf.PI/32;Vector3 p=point.p+new Vector3(Mathf.Cos(angle)*8,0,Mathf.Sin(angle)*8);
                    if(Physics.Raycast(p+Vector3.up*5,Vector3.down,out var floor,10,1<<WorldLayer))p=floor.point;
                    point.ring.SetPosition(n,p+Vector3.up*.15f);
                }
        }
        static void DrawControlRing(ControlPoint point,Color tint,bool contested)
        {
            if(!point.ring||!point.arc)return;
            var outline=contested?new Color(1,.76f,.25f):new Color(.7f,.82f,.88f,.7f);
            point.ring.startColor=point.ring.endColor=outline;
            point.ring.startWidth=point.ring.endWidth=contested?.26f:.13f;
            point.arc.startColor=point.arc.endColor=tint;
            int count=Mathf.RoundToInt(Mathf.Clamp01(Mathf.Abs(point.control))*64);
            if(count==point.arcSteps)return;
            point.arcSteps=count;
            point.arc.positionCount=count==0?0:count+1;
            // Reuse the terrain-projected ring. Grow clockwise from north.
            for(int n=0;n<point.arc.positionCount;n++)
                point.arc.SetPosition(n,point.ring.GetPosition((80-n)%64)+Vector3.up*.16f);
        }
        static bool OnPoint(BattleTank tank,ControlPoint point)
        {
            return !tank.dead && Vector3.Distance(tank.transform.position,point.p)<8 &&
                !Physics.Linecast(tank.transform.position+Vector3.up,point.p+Vector3.up,1<<WorldLayer);
        }
        public Vector3 TeamDestination(BattleTank tank)
        {
            if(Mission!=6 || controlPoints.Count==0)return tank.transform.position;
            int index=Mathf.Max(0,bots.IndexOf(tank));
            var target=controlPoints.Select((p,i)=>new {p,score=(p.owner==tank.team?35:0)+Vector3.Distance(tank.transform.position,p.p)+(i==index%3?-18:0)})
                .OrderBy(v=>v.score).First().p;
            return target.p;
        }
        bool TeamDeath(BattleTank tank)
        {
            if(!TeamMode)return false;
            if(tank.team==1)kills++;
            if(Mission==5)teamScores[1-tank.team]++;
            respawns.Add(new Respawn{tank=tank,at=Time.time+5});
            CheckTeamResult();return true;
        }
        void CheckTeamResult()
        {
            int goal=Mission==5?10:100;
            if(teamScores[0]>=goal || teamScores[1]>=goal)FinishTeams("Достигнут лимит очков");
        }
        public static int TeamWinner(float friendly,float enemy)=>Mathf.FloorToInt(friendly)==Mathf.FloorToInt(enemy)?-1:friendly>enemy?0:1;
        void FinishTeams(string reason){int winner=TeamWinner(teamScores[0],teamScores[1]);Finish(winner==0,winner<0?reason+". Равный счёт.":reason,winner<0);}
        void AdvanceTeams()
        {
            for(int i=respawns.Count-1;i>=0;i--)
            {
                var pending=respawns[i];if(Time.time<pending.at)continue;
                var old=pending.tank;bool isPlayer=old.player;int index=bots.IndexOf(old);
                var spawn=SafeSpawn(spawnPoints[old.team==0?0:1]+Vector3.right*(index%3)*7);
                var fresh=CreateTank(isPlayer,old.hullName,old.weaponName,isPlayer?GameInfoSaver.instance.chosenSkin:null,old.maxHealth,old.maxShield,old.speed,spawn);
                fresh.team=old.team;fresh.spawnProtectionUntil=Time.time+2;
                if(isPlayer)
                {
                    fresh.module=fresh.gameObject.AddComponent<BattleModule>();fresh.module.Initialize(fresh);fresh.module.InheritCooldown(old.module);playerTank=fresh;
                    UpdateCamera(true);
                }
                else bots[index]=fresh;
                Destroy(old.gameObject);respawns.RemoveAt(i);
            }
            if(Mission!=6)return;
            foreach(var point in controlPoints)
            {
                bool present=OnPoint(playerTank,point);
                int friendly=present?1:0,enemy=0;
                foreach(var bot in bots)if(OnPoint(bot,point)){if(bot.team==0)friendly++;else enemy++;}
                if(present && playerTank.module)playerTank.module.Reveal();
                int awarded=point.Tick(friendly,enemy,Time.deltaTime);
                if(awarded>=0)teamScores[awarded]=Mathf.Min(100,teamScores[awarded]+Time.deltaTime);
            }
            CheckTeamResult();
        }
        void TeamHUD()
        {
            if(!TeamMode && controlPoints.Count==0)return;
            if(playerTank.dead && !networkActive)
            {
                var pending=respawns.FirstOrDefault(r=>r.tank==playerTank);
                Text("Возрождение через "+Mathf.CeilToInt(pending==null?0:pending.at-Time.time)+" с",550,700,650,45);
            }
            Vector2 previous=Vector2.zero;
            for(int i=0;i<controlPoints.Count;i++)
            {
                var point=controlPoints[i];var p=cameraRig.WorldToScreenPoint(point.p+Vector3.up*3);
                int side=playerTank.team;
                bool danger=point.owner==side && (side==0?point.red:point.blue)>0;
                if(danger&&!point.underAttack&&!watching)effects.PointAlarm();
                point.underAttack=danger;
                Color tint=Mathf.Abs(point.control)<.001f?Color.gray:(point.control>0)==(side==0)?Color.cyan:new Color(1,.38f,.16f);
                bool contested=point.blue>0 && point.red>0;
                if(point.ContestPulse(Time.time))PointSignal(point,i);
                DrawControlRing(point,tint,contested);
                if(contested)tint=new Color(1,.76f,.25f);
                float left=657+i*98;
                Paint(new Rect(left,94,91,49),danger?new Color(.6f,.14f,.04f,.96f):new Color(.02f,.04f,.065f,.93f));
                Paint(new Rect(left+5,132,81,5),Color.gray);
                Paint(new Rect(left+5,132,81*Mathf.Abs(point.control),5),tint);
                string label=((char)(65+i)).ToString();
                if(contested)label+=" "+(side==0?point.blue:point.red)+"v"+(side==0?point.red:point.blue);
                else if(danger)label+=" !";
                else label+=(point.vacant>=6&&point.control!=0?" ↓ ":"  ")+Mathf.RoundToInt(Mathf.Abs(point.control)*100)+"%";
                Text(label,left+7,97,88,32,smallStyle);
                Vector3 delta=Quaternion.Euler(0,-playerTank.transform.eulerAngles.y,0)*(point.p-playerTank.transform.position);
                Vector2 d=Vector2.ClampMagnitude(new Vector2(delta.x,-delta.z)*1.1f,77);
                if(i>0 && Mathf.Abs(previous.x-d.x)<22 && Mathf.Abs(previous.y-d.y)<22)
                    d.x=previous.x+(previous.x>53?-23:previous.x< -53?23:d.x>=previous.x?23:-23);
                previous=d;
                Paint(new Rect(1463+d.x,186+d.y,22,22),tint);
                Text(((char)(65+i)).ToString(),1467+d.x,184+d.y,24,27,smallStyle);
                float x=p.x/Screen.width*1600-55,y=(1-p.y/Screen.height)*900;
                if(p.z<=0 || y<165 || y>665 || x<0 || x>1470 || x>1240&&y<305 || warming&&y<250)continue;
                if(focusHud&&!watching)continue;
                Paint(new Rect(x-33,y,135,32),new Color(.02f,.04f,.065f,.94f));
                ObjectiveIcon40(x-17,y+16,point.owner==side,Color.white);
                Text(((char)('A'+i))+"  "+Mathf.RoundToInt(Mathf.Abs(point.control)*100)+"%",x,y,115,32,smallStyle);
            }
        }
    }
}
