using UnityEngine;
using static UnityEngine.Mathf;

namespace TankiIntegration
{
    // Standalone entry point for the native mobile arena. No network or account.
    public sealed partial class TitanOps : MonoBehaviour
    {
        enum Page { Hangar, Live, Pause, Result }
        Page page;
        const int Wall=1<<SandboxBattle.WorldLayer;
        const float StepTime=1f/30;
        const float Radius=1.55f;
        sealed class Pilot
        {
            internal int id,goal,target=-1,salvoTarget,salvoGeneration,kills,claims,volley;
            internal TitanMatch.Duty duty;
            internal float rethink,lastSwitch,traceAt;
            internal int Team=>id<6?0:1;
            internal float gun,rack,repair,lockTime,think,burst,routeAt;
            internal readonly TitanMatch.Suit suit=new TitanMatch.Suit();
            internal BattleTank tank;
            internal Vector3 p,v,destination;
            internal Vector3 Body=>p+Vector3.up*1.65f;
            internal Transform tr=>tank.transform;
        }
        readonly Pilot[] crew=new Pilot[TitanMatch.Size];
        readonly string[] names={"ПИЛОТ","КАЙ","АРГО","ГРОМ","КРИО","ЛЁД","МАРС","ИСКРА","РОЙ","АСТРА","КРАГ","ВЕГА"};
        Pilot Me=>crew[0];
        TitanMatch match;
        TitanRoutes routes;
        int map;
        Vector3[] spawns,flags;
        Transform world;
        Camera cam;
        Light sun;
        float heading,tilt=13,clock,accumulator,hitPulse,hitMark,shake,feedTimer;
        string feed;
        Vector2 stick;
        bool firing,triggerPressed,launch,repair;
        int autoTicks;
        readonly int[] assigned=new int[3];
        readonly float[] metres=new float[3];
        float cameraRange=9.6f;
        void AssignRole(Pilot b){
            for(int i=0;i<flags.Length;i++){
                assigned[i]=0;
                metres[i]=TitanRoutes.Cost(routes.Metres(b.p,i,flags[i]),b.suit.Speed,b.goal!=i,clock-b.lastSwitch);
            }
            foreach(var mate in crew){
                if(mate==b||mate.Team!=b.Team||mate.suit.Down)continue;
                if(mate==Me&&!Auto){
                    for(int i=0;i<3;i++)if((mate.p-flags[i]).sqrMagnitude<TitanMatch.Radius*TitanMatch.Radius)assigned[i]++;
                }else assigned[mate.goal]++;
            }
            int previous=b.goal;
            b.goal=match.Assign(b.Team,b.goal,assigned,metres,out b.duty);
            if(previous!=b.goal){b.lastSwitch=clock;objectiveChanges++;}
            b.rethink=.75f+.07f*(b.id%4);
        }
        bool Auto=>autoTicks>0;
        void Start()
        {
            useGUILayout=false;
            Input.multiTouchEnabled=true;
            Screen.sleepTimeout=SleepTimeout.NeverSleep;
            cam=new GameObject("Titan camera").AddComponent<Camera>();
            cam.tag="MainCamera";cam.gameObject.AddComponent<AudioListener>();
            cam.nearClipPlane=.15f;cam.farClipPlane=205;cam.fieldOfView=57;
            cam.allowHDR=false;cam.allowMSAA=false;
            sun=new GameObject("Sun").AddComponent<Light>();
            sun.type=LightType.Directional;sun.transform.rotation=Quaternion.Euler(45,-35,0);
            sun.shadows=LightShadows.None;
            SetupUi();SetupFx();
            LoadCity(Clamp(PlayerPrefs.GetInt("Titans40.Map",0),0,1));
            ApplyQuality();
#if UNITY_STANDALONE
            TestStart();
#endif
        }

        void LoadCity(int variant)
        {
            if(world){world.gameObject.SetActive(false);Destroy(world.gameObject);}
            map=variant;
            world=new GameObject("Titan arena").transform;
            TitanCity.Build(world,map);
            spawns=TitanCity.Spawns(map);flags=TitanCity.Points(map);
            routes=new TitanRoutes(map,flags);
            for(int i=0;i<crew.Length;i++){
                for(int j=0;j<3;j++)if(!routes.Connected(spawns[i],j))Debug.LogError("Titan route missing "+map+"/"+i+"/"+j);
                var t=new GameObject(names[i]).AddComponent<BattleTank>();
                t.enabled=false;t.transform.SetParent(world,false);
                var visual=new GameObject("Detailed tank").transform;visual.SetParent(t.transform,false);
                t.turret=new GameObject("Aim").transform;t.turret.SetParent(visual,false);
                t.turret.localPosition=new Vector3(0,1.58f,0);t.muzzleLocal=new Vector3(0,.5f,3.02f);
                t.player=i==0;t.team=i<6?0:1;
                t.health=t.maxHealth=TitanMatch.Suit.Hull;
                TitanRig.Sync(t,1,0);
                crew[i]=new Pilot{id=i,tank=t};
            }
            SetupSky();SetupFlags();
            Physics.SyncTransforms();
            Hangar();
        }
        void Hangar()
        {
            page=Page.Hangar;autoTicks=0;
            match=new TitanMatch();clock=0;ResetInput();ClearFx();
            foreach(var b in crew)b.tank.gameObject.SetActive(b==Me);
            Spawn(Me);Me.tr.rotation=Quaternion.Euler(0,215,0);
            Me.tank.turret.rotation=Quaternion.Euler(0,207,0);
            RefreshFlags();CameraPose();
        }
        void Begin()
        {
            match=new TitanMatch();clock=0;accumulator=0;heading=0;tilt=13;
            hitPulse=hitMark=shake=feedTimer=0;page=Page.Live;blockedPorts=0;lastTarget=-1;ResetSamples();
            ClearFx();ResetInput();
            foreach(var b in crew){
                b.tank.gameObject.SetActive(true);
                b.claims=b.kills=0;b.goal=(b.id%6+1)%3;
                Spawn(b);
            }
            RefreshFlags();CameraPose();Notice("УДЕРЖИВАЙТЕ МАЯКИ  A   B   C");
        }
        void Spawn(Pilot b)
        {
            b.suit.Reset();
            // In this profiling fixture only, run three pilots per side.
            if(profile && sixTracks && b.id%6>=3){
                b.suit.hp=0;b.suit.wait=float.PositiveInfinity;
                b.tr.gameObject.SetActive(false);
                return;
            }
            b.lastSwitch=-10;b.traceAt=0;
            b.rethink=0;b.think=b.id*.014f;b.routeAt=b.gun=b.lockTime=b.repair=0;
            b.target=-1;b.rack=b.id==0?0:1.8f+b.id*.39f;b.volley=0;
            b.p=spawns[b.id];b.v=Vector3.zero;
            b.tr.SetPositionAndRotation(b.p,Quaternion.Euler(0,b.Team*180,0));
            b.tank.turret.rotation=b.tr.rotation;
            TitanRig.Stride(b.tank,0,0);Sync(b);
            if(b==Me){heading=0;cameraRange=9.6f;ResetInput();}
        }
        void Sync(Pilot b)
        {
            var s=b.suit;
            b.tank.dead=s.Down;b.tank.health=s.hp;
            TitanRig.Sync(b.tank,1,b.repair>22?1:0);
            TitanRig.Damage(b.tank,s.armour<=0,s.pod<=0,s.legs<=0);
        }
        void Notice(string msg){feed=msg;feedTimer=2.1f;}
        void Pause(bool pause)
        {
            if(page==Page.Live && pause || page==Page.Pause && !pause){
                page=pause?Page.Pause:Page.Live;
                ResetInput();accumulator=0;Time.timeScale=pause?0:1;
            }
        }
        void OnApplicationPause(bool b){if(b)Pause(true);}
        void OnApplicationFocus(bool b){if(!b)Pause(true);}
        void Update()
        {
            FrameBudget();
            InputFrame();
            if(page==Page.Hangar)clock+=Time.deltaTime;
            if(page==Page.Live){
                accumulator+=Min(Time.deltaTime,.15f);
                while(accumulator>=StepTime && page==Page.Live){Tick(StepTime);accumulator-=StepTime;}
                RefreshFlags();
            }
            CameraPose();DrawFx();
#if UNITY_STANDALONE
            TestFrame();
#endif
        }
        void CameraPose()
        {
            if(page==Page.Hangar){
                Vector3 hero=Me.p+Vector3.up*1.68f;
                cam.fieldOfView=39;
                cam.transform.position=hero+new Vector3(-.7f+.55f*Sin(clock*.33f),.08f,-9.25f);
                cam.transform.LookAt(hero-Vector3.right*2.23f);
                return;
            }
            cam.fieldOfView=57;
            Quaternion q=Quaternion.Euler(tilt,heading,0);
            Vector3 focus=Me.p+Vector3.up*(Me.suit.Down?4.7f:3.12f);
            Vector3 ray=-(q*Vector3.forward);
            float half=cam.nearClipPlane*Tan(cam.fieldOfView*.5f*Deg2Rad);
            float radius=Max(.28f,Sqrt(half*half*(1+cam.aspect*cam.aspect)+cam.nearClipPlane*cam.nearClipPlane));
            float clear=BattleCamera.ClearDistance(focus,focus+ray*9.6f,radius,Wall);
            if(clear<3.5f){
                float lift=BattleCamera.ClearDistance(focus,focus+Vector3.up*((3.5f-clear)*.46f),radius,Wall);
                focus+=Vector3.up*lift;
            }
            // Recheck after lifting. Snap inward, recover smoothly on leaving cover.
            var desired=focus+ray*9.6f+Vector3.up*(shake*Sin(clock*77));
            clear=BattleCamera.ClearDistance(focus,desired,radius,Wall);
            cameraRange=Min(clear,MoveTowards(cameraRange,9.6f,8*Time.unscaledDeltaTime));
            cam.transform.SetPositionAndRotation(focus+(desired-focus).normalized*cameraRange,q);
        }

        int objectiveChanges;
        bool TakeCover(Pilot b,Pilot enemy){
            Vector3 away=(b.p-enemy.p).normalized;
            Vector3 side=Vector3.Cross(Vector3.up,away);
            for(int n=0;n<6;n++){
                Vector3 shelter=b.p+away*(2+n/2)+side*((n%2==0?1:-1)*(4+n/2));
                if(!TitanCity.Free(map,shelter,Radius)||!Blocked(enemy.Body,shelter+Vector3.up*1.7f))continue;
                if(Blocked(b.Body,shelter+Vector3.up*1.7f))continue;
                b.destination=shelter;return true;
            }
            return false;
        }
        void Tick(float dt)
        {
            clock+=dt;feedTimer-=dt;hitPulse=Max(0,hitPulse-dt);hitMark=Max(0,hitMark-dt);shake=Max(0,shake-dt);
            foreach(var b in crew){
                if(b.suit.Down){if((b.suit.wait-=dt)<=0)Spawn(b);continue;}
                b.suit.protect-=dt;b.gun-=dt;b.rack-=dt;
                float old=b.repair;b.repair-=dt;if(old>22 && b.repair<=22)Sync(b);
                bool human=b==Me&&!Auto;
                if((b.think-=dt)<=0){
                    b.think=human?.06f:.17f+.013f*(b.id%5);
                    int best=Pick(b,human);
                    if(best!=b.target){b.lockTime=0;b.target=best;}
                }
                Pilot aim=b.target>=0?crew[b.target]:null;
                if(aim!=null && aim.suit.Down){aim=null;b.target=-1;b.lockTime=0;}
                Move(b,dt,human,aim);
                Vector3 look=aim!=null?aim.p-b.p:human?Quaternion.Euler(0,heading,0)*Vector3.forward:b.tr.forward;
                if(look.sqrMagnitude>.001f)
                    b.tank.turret.rotation=Quaternion.RotateTowards(b.tank.turret.rotation,Quaternion.LookRotation(look),230*dt);
                if(b.suit.pod<=0)b.volley=0;
                bool sight=aim!=null&&!Blocked(b.Body,aim.Body);
                bool on=sight && Vector3.Dot(b.tank.turret.forward,look.normalized)>.98f;
                b.lockTime=on?Min(1,b.lockTime+dt*1.85f):0;
                if(b.repair<=0 && (b.suit.hp<TitanMatch.Suit.Hull || b.suit.armour<TitanMatch.Suit.Plate || b.suit.pod<=0 || b.suit.legs<=0) && (human?repair:b.suit.hp<310 || b.suit.legs==0 || b.suit.pod==0)){
                    int before=b.suit.hp;b.repair=24;b.suit.Repair();Sync(b);if(b==Me)Notice("РЕМОНТ  +"+(b.suit.hp-before));
                }
                if(b.gun<=0 && (human?firing||triggerPressed:on&&!Blocked(b.Body,b.tank.Muzzle)&&!Blocked(b.tank.Muzzle,aim.Body)))Cannon(b,aim,human);
                if(b.rack<=0 && b.suit.pod>0 && b.lockTime>=1 && (human?launch:true) &&
                   !Blocked(b.Body,aim.Body)){
                    b.volley=6;b.burst=0;b.rack=human?7:10+b.id%4;
                    if(b==Me)Sound(1);
                }
                if(b.volley>0 && (b.burst-=dt)<=0){
                    if(b.suit.pod<=0 || !sight || !human&&LaunchBlocked(b.Body,TitanRig.RocketPort(b.tank,6-b.volley),
                        LaunchVelocity(aim.p-b.p,b.tank.turret.right,6-b.volley),aim.p,aim.v) || (b.target!=b.salvoTarget || b.salvoGeneration!=aim.suit.generation) && b.volley<6)b.volley=0;
                    else {b.salvoTarget=b.target;Rocket(b,aim,6-b.volley);b.volley--;b.burst=.115f;}
                }
            }
            if(Auto && Me.target>=0)heading=Me.tank.turret.eulerAngles.y;
            repair=launch=triggerPressed=false;
            Fly(dt);Capture(dt);match.Step(dt);CheckPorts();
            if(match.Finished){page=Page.Result;ResetInput();ReportSamples();}
        }
        static bool Blocked(Vector3 a,Vector3 b)=>Physics.Linecast(a,b,Wall,QueryTriggerInteraction.Ignore);
        int Pick(Pilot b,bool human)
        {
            int best=-1;float value=9999;
            Vector3 forward=Quaternion.Euler(0,heading,0)*Vector3.forward;
            for(int i=b.Team==0?6:0,end=i+6;i<end;i++){
                Pilot e=crew[i];if(e.suit.Down)continue;
                Vector3 d=e.p-b.p;float r=d.magnitude;
                if(r>94 || r<.01f)continue;
                float dot=Vector3.Dot(d/r,forward);
                if(human && dot<(b.target==i?.72f:.86f))continue;
                float cost=(human?(1-dot)*200+r*.32f:r)-(b.target==i?(human?8:6):0);
                if(cost>=value || Blocked(b.Body,e.Body))continue;
                best=i;value=cost;
            }
            return best;
        }
        void Move(Pilot b,float dt,bool human,Pilot enemy)
        {
            Vector3 direction;
            if(human)direction=Quaternion.Euler(0,heading,0)*new Vector3(stick.x,0,stick.y);
            else {
                if((b.rethink-=dt)<=0){AssignRole(b);b.routeAt=0;}
                if((b.routeAt-=dt)<=0){
                    b.routeAt=.18f+b.id*.004f;
                    Vector3 flag=flags[b.goal];
                    float reach=b.duty==TitanMatch.Duty.Flank?3.5f:1.7f;
                    float depth=b.duty==TitanMatch.Duty.Intercept?2.4f:-1.5f;
                    Vector3 offset=new Vector3(b.id%2==0?reach:-reach,0,b.Team==0?depth:-depth);
                    if(!TitanCity.Free(map,flag+offset,1.68f))offset=Vector3.zero;
                    b.destination=(flag-b.p).sqrMagnitude<38?flag+offset:routes.Steer(b.p,b.goal,flag);
                    if(enemy!=null&&b.suit.pod==0&&b.repair>0&&b.suit.hp<310)TakeCover(b,enemy);
                }
                direction=Vector3.ClampMagnitude(b.destination-b.p,1);
                if(enemy!=null && (flags[b.goal]-b.p).sqrMagnitude<24)
                    direction+=Vector3.Cross(Vector3.up,(enemy.p-b.p).normalized)*(.47f*Sin(clock*2+b.id));
            }
            foreach(var other in crew){
                if(b==other || other.suit.Down)continue;
                Vector3 d=b.p-other.p;float l=d.sqrMagnitude;
                if(l<11 && l>.001f)direction+=d.normalized*(3.31f-Sqrt(l))*.95f;
            }
            b.v=Vector3.MoveTowards(b.v,Vector3.ClampMagnitude(direction,1)*b.suit.Speed,dt*34);
            Vector3 prev=b.p,delta=b.v*dt;
            var step=b.p+Vector3.right*delta.x;
            if(TitanCity.Free(map,step,Radius))b.p=step;
            step=b.p+Vector3.forward*delta.z;
            if(TitanCity.Free(map,step,Radius))b.p=step;
            b.tr.position=b.p;
            TrackDust(b,prev);
            Vector3 face=human?Quaternion.Euler(0,heading,0)*Vector3.forward:enemy!=null?enemy.p-b.p:b.v;
            float yaw=b.tr.eulerAngles.y;
            if(face.sqrMagnitude>.05f){
                Quaternion turret=b.tank.turret.rotation;
                b.tr.rotation=Quaternion.RotateTowards(b.tr.rotation,Quaternion.LookRotation(face),dt*155);
                b.tank.turret.rotation=turret;
            }
            float speed=(b.p-prev).magnitude/dt*(Vector3.Dot(b.v,b.tr.forward)<0?-1:1);
            TitanRig.Stride(b.tank,speed,DeltaAngle(yaw,b.tr.eulerAngles.y)/dt);
        }
        void Capture(float dt)
        {
            for(int n=0;n<3;n++){
                int blue=0,red=0;
                foreach(Pilot b in crew)if(!b.suit.Down && (b.p-flags[n]).sqrMagnitude<TitanMatch.Radius*TitanMatch.Radius){
                    if(b.Team==0)blue++;else red++;
                }
                int gained=match.points[n].Advance(blue,red,dt);
                if(gained<0)continue;
                foreach(Pilot b in crew)if(!b.suit.Down && b.Team==gained &&
                    (b.p-flags[n]).sqrMagnitude<TitanMatch.Radius*TitanMatch.Radius)b.claims++;
                Notice((gained==0?"НАШ МАЯК   ":"ВРАГ ЗАНЯЛ   ")+Letters[n]);
                Sound(3);
            }
        }
    }
}
