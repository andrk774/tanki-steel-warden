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
            public Vector3 p;public float control;public int owner=-1;[System.NonSerialized] public LineRenderer ring;
            public int Tick(bool friendly,bool enemy,float dt)
            {
                if(friendly!=enemy)
                {
                    control=Mathf.MoveTowards(control,friendly?1:-1,dt/8);
                    if(control>=1)owner=0;else if(control<=-1)owner=1;
                    else if(owner==0 && control<=0 || owner==1 && control>=0)owner=-1;
                }
                return friendly&&enemy?-1:owner;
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
            if(!objectiveMaterial)objectiveMaterial=new Material(Shader.Find("Sprites/Default"));
            var desired=new[]{new Vector3(-28,3,-5),new Vector3(0,3,0),new Vector3(28,0,-5)};
            for(int i=0;i<3;i++)
            {
                if(!NavMesh.SamplePosition(desired[i],out var hit,16,NavMesh.AllAreas))throw new System.InvalidOperationException("Capture point outside navigation");
                var route=new NavMeshPath();if(!NavMesh.CalculatePath(spawnPoints[0],hit.position,NavMesh.AllAreas,route)||route.status!=NavMeshPathStatus.PathComplete)throw new System.InvalidOperationException("Capture point disconnected");
                var point=new ControlPoint{p=hit.position};var go=new GameObject("Control point "+(char)('A'+i));go.transform.SetParent(transform);point.ring=go.AddComponent<LineRenderer>();
                point.ring.sharedMaterial=objectiveMaterial;point.ring.positionCount=65;point.ring.startWidth=point.ring.endWidth=.14f;
                for(int n=0;n<65;n++)
                {
                    float angle=n*Mathf.PI/32;Vector3 p=point.p+new Vector3(Mathf.Cos(angle)*8,0,Mathf.Sin(angle)*8);
                    if(Physics.Raycast(p+Vector3.up*5,Vector3.down,out var floor,10,1<<WorldLayer))p=floor.point;
                    point.ring.SetPosition(n,p+Vector3.up*.15f);
                }
                controlPoints.Add(point);
            }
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
                bool friendly=!playerTank.dead && Vector3.Distance(playerTank.transform.position,point.p)<8;
                bool enemy=false;
                foreach(var bot in bots.Where(b=>!b.dead && Vector3.Distance(b.transform.position,point.p)<8)){if(bot.team==0)friendly=true;else enemy=true;}
                if(friendly && playerTank.module && Vector3.Distance(playerTank.transform.position,point.p)<8)playerTank.module.Reveal();
                int awarded=point.Tick(friendly,enemy,Time.deltaTime);
                if(awarded>=0)teamScores[awarded]=Mathf.Min(100,teamScores[awarded]+Time.deltaTime);
                point.ring.startColor=point.ring.endColor=point.owner==0?Color.cyan:point.owner==1?new Color(1,.25f,.12f):Color.gray;
            }
            CheckTeamResult();
        }
        void TeamHUD()
        {
            if(!TeamMode)return;
            if(playerTank.dead && !networkActive)
            {
                var pending=respawns.FirstOrDefault(r=>r.tank==playerTank);
                Text("Возрождение через "+Mathf.CeilToInt(pending==null?0:pending.at-Time.time)+" с",550,700,650,45);
            }
            for(int i=0;i<controlPoints.Count;i++)
            {
                var point=controlPoints[i];var p=cameraRig.WorldToScreenPoint(point.p+Vector3.up*3);
                if(p.z<=0)continue;
                Text(((char)('A'+i))+"  "+Mathf.RoundToInt(Mathf.Abs(point.control)*100)+"%",p.x/Screen.width*1600-55,(1-p.y/Screen.height)*900,150,32,smallStyle);
            }
        }
    }
}
