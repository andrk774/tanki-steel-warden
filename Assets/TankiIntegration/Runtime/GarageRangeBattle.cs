using UnityEngine;

namespace TankiIntegration
{
    public sealed class RangeTrace
    {
        public readonly int[] hits=new int[3];
        public float first=-1;
        public void Hit(float metres,float time){
            if(first<0)first=time;
            hits[metres<12?0:metres<25?1:2]++;
        }
        // Deterministic bench, without crew, modules or player inputs. Same
        // suspension spring and mass response as BattleChassis at 120 Hz.
        public static float Settle(string hull){
            var pitch=new RideSpring();
            float f=19/Mathf.Sqrt(BattleMotion.Mass(hull)),v=0,x=0;
            const float dt=1f/120;
            int flat=0,last=0;
            for(int frame=1;frame<=960;frame++){
                v=Mathf.Min(9,v+dt*4);x+=dt*v;
                float slope=x<12?0:x<12.45f?4:x<17?0:x<25?-7:0;
                pitch.Step(slope,f,dt);
                if(x<25)continue;
                if(flat==0)last=flat=frame;
                if(Mathf.Abs(pitch.Position)>.15f||Mathf.Abs(pitch.Velocity)>1)last=frame;
                if(frame-last>=24)return (last+1-flat)*dt;
            }
            return -1;
        }
    }
    public sealed partial class SandboxBattle
    {
        bool InRange=>trial!=null&&trial.range;
        readonly Vector3[] targetPads=new Vector3[RangeRules.TargetCount];
        readonly float[] resetAt=new float[RangeRules.TargetCount];

        RangeTrace measurement;
        void StartRange()
        {
            measurement=new RangeTrace();
            remaining=RangeRules.Duration;
            // Apply an in-memory snapshot to this tank only. No loadout action or profile write.
            playerTank.module.NetworkState(trial.second?trial.slotsB:trial.slotsA,
                new float[RangeRules.ActiveCount],new float[RangeRules.ActiveCount]);
            for(int i=0;i<RangeRules.TargetCount;i++)
            {
                var pad=TargetPad(i);
                targetPads[i]=pad;
                var dummy=CreateTank(false,i==0?"Hunter":"Titan","Smoky",null,i==0?140:240,0,0,pad);
                dummy.enabled=false; // Keep hit colliders and armour, omit AI driving and firing.
                dummy.agent.isStopped=true;
                dummy.transform.rotation=Quaternion.LookRotation(Vector3.ProjectOnPlane(playerTank.Target-dummy.Target,Vector3.up));
                bots.Add(dummy);
            }
        }

        Vector3 TargetPad(int index)
        {
            // Prefer a short clear line of fire, including for close-range weapons.
            var root=playerTank.transform;
            float side=index==0?-1:1;
            Vector3 pad=spawnPoints[1];
            for(int attempt=0;attempt<6;attempt++)
            {
                float angle=side*(16+attempt*9);
                var forward=Quaternion.AngleAxis(angle,Vector3.up)*root.forward;
                pad=SafeSpawn(root.position+forward*(index==0?11:19));
                if(!Physics.Linecast(playerTank.Target,pad+Vector3.up*1.4f,1<<WorldLayer,QueryTriggerInteraction.Ignore))break;
            }
            return pad;
        }

        void MeasureRange()
        {
            if((!lab.Used && remaining<=0)||playerTank.dead){ReturnToGarage();return;}
            if(relay.Active){TickRelay();if(leaving)return;}
            for(int i=0;i<RangeRules.TargetCount;i++)
            {
                var dummy=bots[i];
                if(!dummy.dead){LabTargetFire(dummy);continue;}
                if(resetAt[i]==0)resetAt[i]=elapsed+1f;
                if(elapsed<resetAt[i])continue;
                var pad=SafeSpawn(targetPads[i]);
                dummy.transform.position=pad;
                dummy.agent.enabled=true;dummy.agent.isStopped=true;
                dummy.health=dummy.maxHealth;
                dummy.GetComponent<Collider>().enabled=true;
                dummy.dead=false;resetAt[i]=0;
                dummy.nextShot=Time.time+1.5f;
            }
        }

        void RecordRange()
        {
            if(lab.Used){Debug.Log("RANGE_LAB: NO_SCORE");return;}
            string score=hits+" / "+kills+"   ·   "+Mathf.CeilToInt(Mathf.Min(elapsed,RangeRules.Duration))+WardenText(" с"," s");
            if(!relay.Active){
                if(trial.second)trial.traceB=measurement;else trial.traceA=measurement;
            }
            if(trial.second)trial.resultB=score;
            else trial.resultA=score;
        }

        void RangeHud()
        {
            if(relay.Active)return;
            HudPanel(new Rect(24,122,550,114),Mint);
            Text((trial.second?"B":"A")+"   "+trial.Hull+" / "+trial.Gun,40,128,512,30,smallStyle);
            Text(WardenText("Попадания / цели","Hits / targets")+"   "+hits+" / "+kills,40,162,512,30,smallStyle);
            Text(lab.Used?WardenText("Свободный заезд · без зачёта A/B","Free drive · no A/B score"):WardenText("Пауза · сменить комплект или в ангар","Pause · switch kit or return to garage"),40,196,512,30,smallStyle);
        }
    }
}
