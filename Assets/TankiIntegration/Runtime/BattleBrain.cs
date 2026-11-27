using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed class BattleBrain : MonoBehaviour
    {
        BattleTank tank,enemy;float nextDecision,nextReaction;Vector3 lastPosition;int flank;
        readonly NavMeshPath path=new NavMeshPath();
        float stuckFor,recoveryUntil,coverUntil;
        bool assigned;
        public Vector3 Destination {get;private set;}
        public int Recoveries {get;private set;}
        public string Tactic {get;private set;}="Approach";
        void Awake(){tank=GetComponent<BattleTank>();lastPosition=Destination=transform.position;}
        public void Think(float dt)
        {
            // Spawn order is stable; Unity instance IDs do not guarantee alternating roles.
            if(!assigned){flank=tank.battle.bots.IndexOf(tank)%2==0?1:-1;assigned=true;}
            if(recoveryUntil>Time.time && !tank.agent.pathPending && tank.agent.remainingDistance<1.5f)
            {recoveryUntil=0;nextDecision=0;lastPosition=transform.position;}
            if(!enemy || enemy.dead || enemy.module && enemy.module.Invisible)enemy=tank.battle.FindEnemy(tank);
            else if(Time.time>nextDecision)
            {
                var candidate=tank.battle.FindEnemy(tank);
                if(candidate && candidate!=enemy && (candidate.Target-tank.Target).sqrMagnitude<(enemy.Target-tank.Target).sqrMagnitude*.55f)enemy=candidate;
            }
            if(!enemy){if(tank.agent.isOnNavMesh && (tank.battle.Mission==2 || tank.battle.Mission==6)){Destination=tank.battle.Mission==6?tank.battle.TeamDestination(tank):tank.battle.spawnPoints[0];tank.agent.SetDestination(Destination);}return;}
            float distance=Vector3.Distance(tank.Target,enemy.Target);
            bool sight=tank.battle.CanSee(tank,enemy);
            if(Time.time>nextReaction)
            {
                nextReaction=Time.time+new[]{.45f,.25f,.12f}[tank.battle.Difficulty];
                // Novices react slowly and have a small, stable aiming error.
                float error=tank.battle.Difficulty==0?.65f:tank.battle.Difficulty==1?.25f:0;
                tank.aimPoint=enemy.Target+enemy.transform.right*Mathf.Sin(Time.time*1.7f+flank)*error;
                if(tank.battle.Difficulty==2 && ConceptSeries.WeaponBase(tank.weaponName)=="Twins")
                    tank.aimPoint+=Vector3.ClampMagnitude(enemy.agent.velocity*distance/55,3);
            }
            if(Time.time>nextDecision && Time.time>recoveryUntil)
            {
                float interval=tank.battle.Difficulty==0?1.5f:tank.battle.Difficulty==1?1.2f:.7f;
                nextDecision=Time.time+interval;
                bool wantsMove=tank.agent.hasPath && !tank.agent.pathPending && tank.agent.remainingDistance>3;
                stuckFor=wantsMove && (transform.position-lastPosition).sqrMagnitude<.16f?stuckFor+interval:0;
                lastPosition=transform.position;
                if(stuckFor>=2.4f && Recover())return;
                bool cover=Time.time<coverUntil || tank.health<tank.maxHealth*.4f && tank.nextShot-Time.time>.65f;
                float preferred=ConceptSeries.WeaponBase(tank.weaponName)=="Firebird"?9:ConceptSeries.WeaponBase(tank.weaponName)=="Railgun"?37:20;
                Vector3 destination=enemy.transform.position;
                float best=float.NegativeInfinity;
                bool flankRole=ConceptSeries.WeaponBase(tank.weaponName)=="Twins" || ConceptSeries.WeaponBase(tank.weaponName)=="M65 Vulcan";
                for(int i=0;i<8;i++)
                {
                    float angle=(i*45+flank*30)*Mathf.Deg2Rad;
                    Vector3 candidate=enemy.transform.position+new Vector3(Mathf.Sin(angle),0,Mathf.Cos(angle))*preferred;
                    if(!NavMesh.SamplePosition(candidate,out var sample,5,NavMesh.AllAreas) || Mathf.Abs(sample.position.y-enemy.transform.position.y)>8)continue;
                    if(!NavMesh.CalculatePath(transform.position,sample.position,NavMesh.AllAreas,path) || path.status!=NavMeshPathStatus.PathComplete)continue;
                    bool occupied=false;
                    foreach(var other in tank.battle.bots)
                    {
                        if(other==tank || other.dead)continue;
                        var brain=other.GetComponent<BattleBrain>();
                        if((other.transform.position-sample.position).sqrMagnitude<25 || other.team==tank.team && brain && (brain.Destination-sample.position).sqrMagnitude<25){occupied=true;break;}
                    }
                    if(occupied)continue;
                    bool clear=!Physics.Linecast(sample.position+Vector3.up*1.5f,enemy.Target,1<<SandboxBattle.WorldLayer);
                    float travel=0;var corners=path.corners;for(int c=1;c<corners.Length;c++)travel+=Vector3.Distance(corners[c-1],corners[c]);
                    float score=(cover?!clear:clear)?30:0;
                    score-=travel*.25f;
                    if(flankRole && !cover)score+=Vector3.Dot((sample.position-enemy.transform.position).normalized,enemy.transform.right)*flank*12;
                    if(score>best){best=score;destination=sample.position;}
                }
                if(cover && Time.time>=coverUntil && best>float.NegativeInfinity)coverUntil=Time.time+2.5f;
                // Only hold a firing lane when already in a useful range; never stop at a wall.
                if(sight && !cover && !flankRole && distance>preferred*.6f && distance<preferred*1.2f)destination=transform.position;
                Tactic=cover?"Cover":flankRole?"Flank":ConceptSeries.WeaponBase(tank.weaponName)=="Railgun"?"Support":"Assault";
                if(tank.battle.Mission==2 && !cover)
                {
                    Vector3 zone=tank.battle.spawnPoints[0];
                    if(Vector3.Distance(transform.position,zone)>13)
                    {
                        Vector3 objective=zone+new Vector3(tank.team==0?-5:5,0,flank*5);
                        if(NavMesh.SamplePosition(objective,out var point,4,NavMesh.AllAreas) && NavMesh.CalculatePath(transform.position,point.position,NavMesh.AllAreas,path) && path.status==NavMeshPathStatus.PathComplete)
                        {destination=point.position;Tactic=tank.team==0?"Guard":"Capture";}
                    }
                    else if(tank.team==0){destination=transform.position;Tactic="Guard";}
                }
                if(tank.battle.Mission==6 && !cover)
                {destination=tank.battle.TeamDestination(tank);Tactic="Capture";}
                tank.agent.stoppingDistance=1;Destination=destination;tank.agent.SetDestination(destination);
            }
            Vector3 velocity=tank.agent.desiredVelocity;velocity.y=0;
            if(velocity.sqrMagnitude>.1f)transform.rotation=Quaternion.RotateTowards(transform.rotation,Quaternion.LookRotation(velocity),90*dt/Mathf.Sqrt(tank.Mass));
            if(sight && distance<tank.Range)tank.TryFire();
        }
        bool Recover()
        {
            flank=-flank;stuckFor=0;
            for(int i=0;i<6;i++)
            {
                Vector3 direction=Quaternion.Euler(0,flank*(90+i*35),0)*transform.forward;
                if(!NavMesh.SamplePosition(transform.position+direction*7,out var hit,2,NavMesh.AllAreas))continue;
                if(!NavMesh.CalculatePath(transform.position,hit.position,NavMesh.AllAreas,path) || path.status!=NavMeshPathStatus.PathComplete)continue;
                if(Vector3.Distance(transform.position,hit.position)<3)continue;
                bool occupied=false;
                foreach(var other in tank.battle.bots)if(other!=tank && !other.dead && Vector3.Distance(other.transform.position,hit.position)<5){occupied=true;break;}
                if(occupied || (!tank.battle.playerTank.dead && Vector3.Distance(tank.battle.playerTank.transform.position,hit.position)<5))continue;
                var corners=path.corners;float travel=0;
                for(int c=1;c<corners.Length;c++)travel+=Vector3.Distance(corners[c-1],corners[c]);
                // Reject long detours masquerading as a nearby escape point.
                if(travel>18)continue;
                tank.agent.ResetPath();Destination=hit.position;tank.agent.SetDestination(Destination);
                recoveryUntil=Time.time+Mathf.Clamp(travel/Mathf.Max(1,tank.agent.speed)*1.8f+1,2.5f,7);nextDecision=recoveryUntil;
                Recoveries++;
                Tactic="Unstuck";return true;
            }
            tank.agent.ResetPath();nextDecision=Time.time+.5f;return false;
        }
    }
}
