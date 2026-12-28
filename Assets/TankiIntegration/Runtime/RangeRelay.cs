using UnityEngine;
using UnityEngine.AI;
using RelayStep=TankiIntegration.RangeRelayRules.Phase;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        readonly RangeRelayRules relay=new RangeRelayRules();
        static readonly Rect RelayButton=new Rect(300,248,274,60);
        static readonly Rect RelayRetry=new Rect(300,320,274,58);
        Vector3 relayStart,relayTurn,relayTakeoff,relayEnd;
        Transform relayMarker;
        float relayFlight,relayUntil;
        string relayHint;
        Vector3 RelayTarget=>relay.Leg==1?relayTurn:relayStart;
        internal bool RelayWaiting => relay.Step==RelayStep.Handoff || relay.Step==RelayStep.Finished;
        bool RelayGrounded=>playerTank.agent.enabled && playerTank.agent.isOnNavMesh;
        bool RelayInPad=>RelayGrounded && Vector3.Distance(playerTank.transform.position,RelayTarget)<=RangeRelayRules.Radius;

        void RelayMessage(string ru,string en)
        {
            relayHint=WardenText(ru,en);
            relayUntil=Time.unscaledTime+2;
        }

        // The ring is a visual target, never a new collider. Only use a clear, level lane.
        bool RelayLane(Vector3 from,Vector3 to)
        {
            if(Mathf.Abs(to.y-from.y)>.35f || NavMesh.Raycast(from,to,out _,NavMesh.AllAreas))return false;
            var delta=to-from;
            foreach(var target in targetPads)
                if(Vector3.Distance(target,from+Vector3.ProjectOnPlane(delta,Vector3.up).normalized*
                    Mathf.Clamp(Vector3.Dot(target-from,delta.normalized),0,delta.magnitude))<6.05f)return false;
            var center=from+Vector3.up*2.1f;
            var size=new Vector3(1.62f,1.65f,2.3f);
            var facing=Quaternion.LookRotation(Vector3.ProjectOnPlane(delta,Vector3.up));
            return !Physics.CheckBox(center,size,facing,1<<WorldLayer,QueryTriggerInteraction.Ignore)
                && !Physics.BoxCast(center,size,delta.normalized,facing,delta.magnitude,1<<WorldLayer,QueryTriggerInteraction.Ignore);
        }

        // Use the very same landing, clearance and slope checks in route selection and play.
        // A clear end pad alone does not mean the two intermediate jumps are possible.
        bool CheckHop(Vector3 start,Vector3 dir,out Vector3 end)
        {
            dir=Vector3.ProjectOnPlane(dir,Vector3.up).normalized;
            return LabLanding(start+dir*5,.75f,out end,Quaternion.LookRotation(dir))
                && RelayLane(start,end);
        }

        bool RelayCourse(Vector3 start,Vector3 dir,int hops,out Vector3 turn)
        {
            turn=start;
            dir=Vector3.ProjectOnPlane(dir,Vector3.up).normalized;
            for(int leg=0;leg<2;leg++)
            {
                var point=leg==0?start:turn;
                if(leg==1)dir=Vector3.ProjectOnPlane(start-turn,Vector3.up).normalized;
                for(int i=1;i<=hops;i++){
                    if(!CheckHop(point,dir,out var next))return false;
                    if(Vector3.ProjectOnPlane(next-point,Vector3.up).sqrMagnitude<24.5f)return false;
                    if(Vector3.Distance(leg==0?start:turn,next-dir*(5*i))>.32f)return false;
                    point=next;
                }
                if(leg==0)turn=point;
                else if(Vector3.Distance(start,point)>.35f)return false;
            }
            return true;
        }

        void BeginRelay()
        {
            if(!LabCanMove || !Running || developerJump || !RelayGrounded || LabGhost || LabFlight || lab.Has(LabOption.ReturnFire))
            {
                RelayMessage("Нужен обычный режим без ответного огня","Land and disable ghost drive and return fire");
                return;
            }
            var hull=playerTank.transform;
            if(LabLanding(hull.position,1,out var origin))
            {
                for(int hops=3;hops>=1;hops--)
                for(int i=0;i<24;i++)
                {
                    var dir=Quaternion.Euler(0,(i%2==0?1:-1)*((i+1)/2)*15,0)*hull.forward;
                    if(!RelayCourse(origin,dir,hops,out var pad))continue;
                    relayStart=origin;relayTurn=pad;
                    if(!relayMarker)
                    {
                        var art=new FieldArt.Parts();
                        Forge38.Ring(art,RangeRelayRules.Radius,.15f,Amber,24,.2f);
                        Forge38.Ring(art,1.2f,.15f,Mint,12,.12f);
                        for(int j=-1;j<=1;j+=2)
                        {
                            art.Box(new Vector3(j*2.7f,1,0),new Vector3(.13f,2,.13f),Mint);
                            art.Box(new Vector3(j*3,1.8f,0),new Vector3(.65f,.39f,.09f),Amber);
                        }
                        relayMarker=art.Build(transform,"Relay landing ring");
                    }
                    relayMarker.rotation=Quaternion.LookRotation(pad-origin);
                    relayMarker.gameObject.SetActive(true);
                    MarkLabUsed();
                    relay.Start();
                    FaceRelayTarget();
                    Debug.Log("RANGE_RELAY: START");
                    relayUntil=0;
                    return;
                }
            }
            RelayMessage("Переедьте на ровную открытую площадку","Move to a clear, flat area");
        }

        bool PlaceRelayTank(Vector3 point)
        {
            var hull=playerTank.transform;
            var agent=playerTank.agent;
            if(!agent.enabled){hull.position=point;agent.enabled=true;}
            if(!agent.isOnNavMesh || !agent.Warp(point))return false;
            playerTank.ResetDeveloperMotion();
            return true;
        }

        void FaceRelayTarget()
        {
            relayMarker.position=RelayTarget;
            playerTank.ResetDeveloperMotion();
            var hull=playerTank.transform;
            hull.rotation=Quaternion.LookRotation(Vector3.ProjectOnPlane(RelayTarget-hull.position,Vector3.up));
            UpdateCamera(true);
        }

        void RetryRelay()
        {
            if(!LabCanMove || !Running || !RelayGrounded || !relay.Active)return;
            if(!LabLanding(relayStart,1,out var safe) || !PlaceRelayTank(safe))
            {
                RelayMessage("Старт занят","Start occupied");
                return;
            }
            relay.Start();
            FaceRelayTarget();
            Debug.Log("RANGE_RELAY: RETRY");
            relayUntil=0;
        }

        void RelayAction()
        {
            if(!LabCanMove || !Running || !RelayGrounded)return;
            if(relay.Step==RelayStep.Handoff)
            {
                if(relay.Pass(RelayInPad)){FaceRelayTarget();relayUntil=0;Debug.Log("RANGE_RELAY: RETURN");}
                else RelayMessage("Вернитесь в кольцо для передачи","Return to the ring to pass");
                return;
            }
            if(relay.Step!=RelayStep.Approach)return;
            var hull=playerTank.transform;
            relayTakeoff=hull.position;
            if(!CheckHop(relayTakeoff,hull.forward,out relayEnd))
            {
                RelayMessage("Путь занят · смените направление","Blocked jump · turn to a clear lane");
                return;
            }
            if(!relay.Launch())return;
            Debug.Log("RANGE_RELAY: JUMP");
            relayFlight=relayUntil=0;
            playerTank.ResetDeveloperMotion();
            playerTank.agent.enabled=false;
        }

        void TickRelay()
        {
            if(!LabAllowed || !relay.Active || !Running)return;
            if(AdminProfileSync.InputFocused && Input.GetKeyDown(KeyCode.J) && !LabKeyTaken("J"))RelayAction();
            var dt=Time.deltaTime;
            var before=relay.Step;
            relay.Tick(dt,RelayGrounded,Vector3.Distance(playerTank.transform.position,RelayTarget));
            if(before==RelayStep.Settle && RelayWaiting)
            {
                playerTank.ResetDeveloperMotion();
                Debug.Log(relay.Step==RelayStep.Handoff?"RANGE_RELAY: PASS":"RANGE_RELAY: FINISH");
            }
            if(before==RelayStep.Jump)
            {
                relayFlight=Mathf.Min(1,relayFlight+dt/.82f);
                float t=relayFlight;
                playerTank.transform.position=Vector3.Lerp(relayTakeoff,relayEnd,t)+Vector3.up*(6*t*(1-t));
                if(t<1)return;
                bool clear=LabLanding(relayEnd,.6f,out var safe) && PlaceRelayTank(safe);
                if(!clear)
                {
                    playerTank.agent.enabled=false;
                    if(!PlaceRelayTank(relayTakeoff)){ReturnToGarage();return;}
                }
                relay.Land(clear && RelayInPad);
                Debug.Log(relay.Step==RelayStep.Settle?"RANGE_RELAY: RING":"RANGE_RELAY: LAND");
                if(relay.Step==RelayStep.Approach)RelayMessage("Вне кольца · повторите прыжок","Missed the ring · jump again");
            }
            if(before==RelayStep.Settle && relay.Step==RelayStep.Approach)
                RelayMessage("Удержите танк внутри кольца","Hold the tank inside the ring");
        }

        void RelayHud()
        {
            if(!relay.Active)
            {
                if(Command(RelayButton,WardenText("ПАРКУР · БЕЗ A/B","RELAY · NO A/B")))BeginRelay();
                if(Time.unscaledTime<relayUntil && !LabFlight)Text(relayHint,26,326,555,44,smallStyle);
                return;
            }
            var step=relay.Step;
            bool busy=step==RelayStep.Jump || step==RelayStep.Settle;
            bool finished=step==RelayStep.Finished,pass=step==RelayStep.Handoff;
            var local=playerTank.transform.InverseTransformPoint(RelayTarget);
            string arrow=Mathf.Abs(local.x)>Mathf.Abs(local.z)?(local.x>0?"→":"←"):(local.z>0?"↑":"↓");
            string heading=WardenText("ЭСТАФЕТА · ПИЛОТ ","RELAY · DRIVER ")+relay.Leg+" / 2    "+relay.TimeTaken.ToString("0.00")+WardenText(" с"," s");
            string goal=finished?WardenText("Финиш! Время двух этапов","Finish! Both legs complete"):
                pass?WardenText("Передайте управление второму пилоту","Hand the controls to driver two"):
                step==RelayStep.Settle?WardenText("Удерживайте танк в кольце","Hold inside the ring"):
                arrow+"   "+local.magnitude.ToString("0.0")+WardenText(" м до кольца · прыжок на 5 м"," m to ring · jump travels 5 m");
            HudPanel(new Rect(24,122,550,114),pass||finished?Amber:Mint);
            Text(heading,40,128,520,30,smallStyle);
            Text(Time.unscaledTime<relayUntil?relayHint:goal,40,161,520,30,smallStyle);
            if(step==RelayStep.Settle)Gauge(new Rect(40,205,515,11),relay.Hold/RangeRelayRules.HoldSeconds,Mint);
            else Text(finished?WardenText("Этапы  ","Splits  ")+relay.FirstSplit.ToString("0.00")+" + "+(relay.TimeTaken-relay.FirstSplit).ToString("0.00"):
                pass?WardenText("Время остановлено · финиш на старте","Clock stopped · return to start"):
                WardenText("Вдвоём по очереди · посадка в кольцо","Take turns · land inside the ring"),40,195,520,30,smallStyle);
            if(!busy && Command(LabButton,WardenText("ВЫЙТИ","EXIT"))){relay.Stop();relayMarker.gameObject.SetActive(false);relayUntil=0;return;}
            if(!busy && !finished && Command(RelayButton,(pass?WardenText("ПРИНЯТЬ","TAKE OVER"):WardenText("ПРЫЖОК","JUMP"))+
                (LabKeyTaken("J")?"":"   ·   J"),true))RelayAction();
            if(!busy && Command(finished?RelayButton:RelayRetry,WardenText("ПОВТОРИТЬ","RETRY"),finished))RetryRelay();
        }
    }
}
