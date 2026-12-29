using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.SceneManagement;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle : MonoBehaviour
    {
        public const int WorldLayer=26, TankLayer=27;
        public const string SceneName="SandboxBattle";
        public static string MapTitle(string scene)=>Frontiers.Index(scene)>=0?Frontiers.Title(scene):scene=="FoundryBattle"?"ЛИТЕЙНАЯ":scene=="QuarryBattle"?"КАРЬЕР":scene==SceneName?"SANDBOX":scene.Replace("Level ","ПОЛИГОН 0");
        public string MapName=>cup!=null&&cup.atlas>0?cup.title:MapTitle(SceneManager.GetActiveScene().name);
        public NavMeshData navigation;
        public Vector3[] spawnPoints;
        public Font interfaceFont;
        public BattleTank playerTank;
        public readonly List<BattleTank> bots=new List<BattleTank>();
        public bool Running => state==State.Playing && !LabPanelOpen;
        public bool EffectsPaused => state==State.Paused || state==State.Briefing || LabPanelOpen;
        public int Difficulty {get;private set;}=1;
        public int Mission {get;private set;}
        int wave=1;float nextWave,holdProgress;
        ReplayStrip replay;
        BattleTank followed;
        float boom,releaseDelay;
        BattleTank observerTarget;
        bool lastDeath;
        void Director(){
            if(playerTank.dead&&!lastDeath&&replay)replay.Mark();
            lastDeath=playerTank.dead;
            if(!CanSurvey(watching,Running,networkFinished))flankView=false;
            if(!watching&&!playerTank.dead){observerTarget=null;return;}
            if(!Running)return;
            if(watching && AdminProfileSync.InputFocused && Input.GetKeyDown(KeyCode.V))ChangeView(!flankView);
            if(flankView && CanSurvey(watching,Running,networkFinished) && !Input.GetKeyDown(KeyCode.C)){
                SurveyCamera();return;
            }
            if((Input.GetKeyDown(KeyCode.C)&&AdminProfileSync.InputFocused)||(watching&&observerTarget&&observerTarget.dead)){
                ChangeView(false);
                int at=observerTarget?bots.IndexOf(observerTarget)+1:0;
                observerTarget=null;
                for(int j=0;j<bots.Count;j++){
                    var ally=bots[(at+j)%bots.Count];
                    if(ally && !ally.dead && (watching||teamBattle&&ally.team==playerTank.team)){
                        observerTarget=ally;break;
                    }
                }
            }
            if(!observerTarget||observerTarget.dead)return;
            var focus=observerTarget.Target;
            var dir=Vector3.up*6-observerTarget.transform.forward*10;
            float limit=BattleCamera.ClearDistance(focus,focus+dir,.4f,1<<WorldLayer);
            if(followed!=observerTarget){followed=observerTarget;boom=limit;releaseDelay=0;}
            // Look ahead to soften the approach but never allow the boom past the current wall.
            var probe=focus+observerTarget.transform.forward*.85f;
            float predicted=BattleCamera.ClearDistance(probe,probe+dir,.4f,1<<WorldLayer);
            boom=BattleCamera.ObserverDistance(boom,limit,predicted,Time.unscaledDeltaTime,ref releaseDelay);
            cameraRig.transform.position=focus+dir.normalized*boom;
            cameraRig.transform.LookAt(focus);
        }
        void ReplayHud(){
            if(!Running)return;
            if(CanSurvey(watching,Running,networkFinished)){
                if(Command(new Rect(28,274,234,48),flankView?WardenText("V  К МАШИНЕ","V  FOLLOW"):WardenText("V  ФЛАНГИ","V  FLANKS"),flankView))
                    ChangeView(!flankView);
                SurveyMarks();
            }
            if(focusHud)return;
            var frame=replay?replay.Current:null;
            if(frame){
                Paint(new Rect(485,145,630,382),new Color(.02f,.036f,.05f,.96f));
                Text("ПОВТОР    /    R  ЗАКРЫТЬ",500,147,500,28,smallStyle);
                GUI.DrawTexture(new Rect(495,177,610,343),frame,ScaleMode.ScaleToFit);
            }
            string msg=playerTank.engineFault?"ДВИГАТЕЛЬ   ":playerTank.trackFault?"ГУСЕНИЦА   ":"";
            if(playerTank.turretJammed)msg+="БАШНЯ ЗАКЛИНЕНА   ";
            if(dose>0)msg+="☢  "+Mathf.RoundToInt(100*dose)+"%   ";
            if(watching||playerTank.dead&&teamBattle)msg+="C  КАМЕРА    ";
            if(replay&&replay.Available)msg+="R  ПОВТОР";
            if(msg.Length>0){Paint(new Rect(28,230,494,37),new Color(.08f,.07f,.04f,.84f));Text(msg,38,231,480,34,smallStyle);}
        }
        BattleEffects effects;
        BattleProjectiles projectiles;
        enum State { Briefing, Playing, Paused, Victory, Defeat, Draw }
        State state;
        NavMeshDataInstance navInstance;
        Camera cameraRig;
        float remaining=300, elapsed, viewYaw, telemetryAt, flashUntil;
        public int assists;
        int kills, shots, hits, reward;
        bool leaving;
        string defeatReason="";
        GUIStyle textStyle, titleStyle, smallStyle, tabStyle,choiceStyle,commandStyle,primaryStyle;
        float cameraBoom,cameraBoomVelocity,damageFlash;
        bool cameraObstructed;
        Vector3 smoothFocus,focusVelocity;
        float viewDistance=12.5f;
        // OnGUI uses a 1600 x 900 reference surface, including the pause hit area.
        static readonly Rect PauseArea=new Rect(1430,24,145,54);
        static Vector2 HudPointer => new Vector2(PilotControls.Aim.x*1600f/Screen.width,(1-PilotControls.Aim.y/Screen.height)*900f);
        public bool PointerOverUI {
            get{
                var mouse=new Vector2(Input.mousePosition.x*1600f/Screen.width,(1-Input.mousePosition.y/Screen.height)*900f);
                return !Running || LabPointer(mouse) || PauseArea.Contains(mouse) || (Mission==7||winterRide) && new Rect(435,145,820,130).Contains(mouse);
            }
        }

        void Start()
        {
            // This HUD uses only absolute rectangles. Skip the automatic layout pass.
            useGUILayout=false;
            PilotControls.Poll();
            Time.timeScale=1;state=State.Briefing;AudioListener.volume=BattleSoundSettings.Master;
            Difficulty=Mathf.Clamp(PlayerPrefs.GetInt("Sandbox.Difficulty",1),0,2);
            Mission=Mathf.Clamp(PlayerPrefs.GetInt("Sandbox.Mission",0),0,9);
            if(!GameInfoSaver.instance){SceneManager.LoadScene("Garage");return;}
            if(!navigation || spawnPoints==null || spawnPoints.Length<4)throw new System.InvalidOperationException("Sandbox navigation/spawns missing");
            navInstance=NavMesh.AddNavMeshData(navigation);
            var info=GameInfoSaver.instance;
            var entry=PendingEntry;
            PendingEntry=null;
            if(entry!=null && entry.map!=SceneManager.GetActiveScene().name)entry=null;
            if(entry!=null){Mission=3;roomName=entry.room;watching=!string.IsNullOrEmpty(entry.watch);}
            trial=entry==null&&SceneManager.GetActiveScene().name==SceneName?PendingTrial:null;
            PendingTrial=null;
            winterRide=PendingWinter&&entry==null&&SceneManager.GetActiveScene().name=="FoundryBattle";
            PendingWinter=false;
            if(trial!=null||winterRide)Mission=4;
            string hull=trial!=null?trial.Hull:watching?entry.hull:info.chosenHull.Name;
            var paint=watching?null:InRange?trial.Paint(trial.second):info.chosenSkin;
            playerTank=CreateTank(true,hull,trial!=null?trial.Gun:watching?entry.gun:info.chosenTurret.Name,paint,BattleRules.Armor(hull)*BattleRules.ArmorMultiplier(hull),BattleRules.Shield(hull),BattleRules.MoveSpeed(hull)*BattleRules.SpeedMultiplier(hull),spawnPoints[0]);
            playerTank.module=playerTank.gameObject.AddComponent<BattleModule>();playerTank.module.Initialize(playerTank);
            SpawnWave();
            cameraRig=new GameObject("Sandbox follow camera").AddComponent<Camera>();cameraRig.tag="MainCamera";
            cameraRig.fieldOfView=58;cameraRig.nearClipPlane=.15f;cameraRig.farClipPlane=650;
            cameraRig.clearFlags=CameraClearFlags.SolidColor;cameraRig.backgroundColor=new Color(.56f,.72f,.82f);
            cameraRig.gameObject.AddComponent<AudioListener>();
            var sun=new GameObject("Sandbox sun").AddComponent<Light>();sun.type=LightType.Directional;
            sun.transform.rotation=Quaternion.Euler(48,-35,0);sun.intensity=1.1f;sun.color=new Color(1,.94f,.82f);sun.shadows=LightShadows.Soft;
            sun.shadowBias=.025f;sun.shadowNormalBias=.22f;
            sun.shadows=BrowserGraphics.Level>1?LightShadows.Soft:LightShadows.Hard;
            QualitySettings.pixelLightCount=BrowserGraphics.Level>1?4:2;
            RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.ambientSkyColor=new Color(.64f,.72f,.8f);RenderSettings.ambientEquatorColor=new Color(.42f,.47f,.51f);RenderSettings.ambientGroundColor=new Color(.27f,.28f,.25f);
            RenderSettings.fog=true;RenderSettings.fogMode=FogMode.Linear;RenderSettings.fogColor=cameraRig.backgroundColor;RenderSettings.fogStartDistance=130;RenderSettings.fogEndDistance=440;
            if(SceneManager.GetActiveScene().name=="QuarryBattle")
            {
                sun.transform.rotation=Quaternion.Euler(37,-32,0);sun.intensity=1.25f;sun.shadowBias=.035f;sun.shadowNormalBias=.25f;sun.shadowStrength=.8f;
                cameraRig.backgroundColor=new Color(.65f,.71f,.74f);RenderSettings.fogColor=cameraRig.backgroundColor;RenderSettings.fogStartDistance=75;RenderSettings.fogEndDistance=245;
                RenderSettings.ambientSkyColor=new Color(.53f,.65f,.76f);RenderSettings.ambientEquatorColor=new Color(.46f,.46f,.42f);
            }
            if (SceneManager.GetActiveScene().name == "FoundryBattle")
            {
                RenderSettings.fogEndDistance = 530;
                FoundryArt.Install();
            }
            FrontierClimate(sun);
            if(entry!=null && frontier<0)ApplyClimate(entry.climate,sun);
            // Match the initial heading to the first reachable enemy.
            Vector3 facing=spawnPoints[1]-spawnPoints[0];facing.y=0;playerTank.transform.rotation=Quaternion.LookRotation(facing);
            viewYaw=playerTank.transform.eulerAngles.y;UpdateCamera(true);
            effects=gameObject.AddComponent<BattleEffects>();projectiles=gameObject.AddComponent<BattleProjectiles>();BrowserGraphics.Apply();
            PilotControls.Configure(cameraRig);
            SetArenaView(sun,entry?.climate);
            SetupAtmosphere(sun);
            if(!PilotControls.Lean && BrowserGraphics.Level>0 && (PilotControls.Target<=0||PilotControls.Target>30))
                replay=cameraRig.gameObject.AddComponent<ReplayStrip>();
            Debug.Log("WARDEN_V25: replay="+(replay!=null)+" target="+PilotControls.Target);focusHud=PilotControls.Focus;
            TrainingCheckpoint(0);
            if(winterRide){
                freightStage=Mathf.Clamp(PlayerPrefs.GetInt(FreightKey),0,3);
                state=State.Playing;
            }
            else if(trial!=null)StartTrial();
            else if(entry!=null)ConnectNetwork();
            else if(BattleEntry.AutoStart)
            {
                BattleEntry.AutoStart=false;
                if(Mission==3&&!string.IsNullOrEmpty(BattleEntry.Room))roomName=BattleEntry.Room;
                BattleEntry.Room=null;
                if(AdminProfileSync.Online)ConnectNetwork();else state=State.Playing;
            }
            Debug.Log("SANDBOX_READY: bots="+bots.Count+"; nav=True; loadout="+info.chosenHull.Name+" / "+info.chosenTurret.Name);
        }
        BattleTank CreateTank(bool player,string hull,string gun,SkinCard skin,float hp,float sp,float speed,Vector3 point)
        {
            var root=new GameObject(player?"Sandbox player":"Sandbox bot "+(bots.Count+1));root.transform.position=point;
            var tank=root.AddComponent<BattleTank>();
            tank.Initialize(this,player,hull,gun,skin,hp,sp,speed);
            if(!tank.agent.Warp(point))throw new System.InvalidOperationException("Tank spawn is off NavMesh");
            return tank;
        }
        bool focusHud;
        void Update()
        {
            if(!playerTank)return;
            if(InRange && AdminProfileSync.InputFocused && Input.GetKeyDown(KeyCode.L) && !LabKeyTaken("L"))SwitchLabPanel();
            if(Running && !watching && AdminProfileSync.InputFocused && PilotControls.ToggleFocus()){focusHud=!focusHud;PilotControls.SaveFocus(focusHud);}
            if(AdminProfileSync.InputFocused && (Input.GetKeyDown(KeyCode.Escape)||PilotControls.Tap(4)))
            {if(LabPanelOpen)SwitchLabPanel();else if(state==State.Playing)state=State.Paused;else if(state==State.Paused){BattleSoundSettings.Save();state=State.Playing;}}
            Time.timeScale=Running || networkActive?1:0;
            if(Running){ScanSector();RunEscort();}
            if(Running)damageFlash=Mathf.MoveTowards(damageFlash,0,Time.deltaTime*.8f);
            if(replay&&Running&&Input.GetKeyDown(KeyCode.R)&&AdminProfileSync.InputFocused)replay.Toggle();
            MeasureFrames();
            if(InRange && state==State.Playing)UpdateLabMotion();
            if(!watching)UpdateDeveloper();
            if(networkActive)UpdateNetwork();
            if(Running && !networkActive)
            {
                elapsed+=Time.deltaTime;remaining=InRange?RangeRules.Remaining(elapsed):Mission==4?0:Mathf.Max(0,OperationSeconds-elapsed);
                if(Mission!=4 && remaining<=0){if(TeamMode)FinishTeams("Время боя истекло");else Finish(false,"Время операции истекло");}
                if(winterRide)FreightProgress();
                else if(trial!=null){MeasureTrial();if(leaving)return;}
                else if(Mission==7)AdvanceTraining();else AdvanceMission();
            }
            // Read-only development telemetry supports browser verification without gameplay shortcuts.
            if(Debug.isDebugBuild && Time.unscaledTime>telemetryAt)
            {
                telemetryAt=Time.unscaledTime+.2f;
                Debug.Log("SANDBOX_STATE: "+JsonUtility.ToJson(Snapshot()));
            }
        }
        void LateUpdate(){if(playerTank){if(Running && !networkActive)ResolveContacts();UpdateCamera(false);TickAtmosphere();Director();}}
        float cameraLead;
        void UpdateCamera(bool snap)
        {
            if(snap){focusVelocity=Vector3.zero;cameraBoomVelocity=0;}
            viewYaw=snap?playerTank.transform.eulerAngles.y:Mathf.LerpAngle(viewYaw,playerTank.transform.eulerAngles.y,1-Mathf.Exp(-6*Time.deltaTime));
            float targetLead=playerTank.chassis && !playerTank.dead?
                Mathf.Clamp(playerTank.chassis.ForwardSpeed*.14f,-.65f,1.45f)*PilotControls.Motion:0;
            cameraLead=snap?0:Mathf.Lerp(cameraLead,targetLead,1-Mathf.Exp(-4*Time.deltaTime));
            bool titan=cup!=null && cup.atlas==8;
            Vector3 focus=playerTank.transform.position+Vector3.up*(titan?2.62f:2f);
            if(Running && AdminProfileSync.InputFocused && !PointerOverUI)
            {
                float zoom=(Input.GetKey(KeyCode.Equals)||Input.GetKey(KeyCode.KeypadPlus)?1:0)
                          -(Input.GetKey(KeyCode.Minus)||Input.GetKey(KeyCode.KeypadMinus)?1:0);
                viewDistance=Input.GetKeyDown(KeyCode.Home)?12.5f:Mathf.Clamp(viewDistance-Input.mouseScrollDelta.y*.7f-zoom*7f*Time.unscaledDeltaTime,8,18);
            }
            smoothFocus=snap?focus:Vector3.SmoothDamp(smoothFocus,focus,ref focusVelocity,.12f);
            Quaternion heading=Quaternion.Euler(0,viewYaw,0);
            // The taller silhouette leaves the reticle clear at this lower chase angle.
            float boom=titan?Mathf.Max(7.1f,viewDistance*.775f):viewDistance;
            Vector3 desired=smoothFocus+heading*new Vector3(0,boom*(titan?.47f:.54f)+.18f*Mathf.Abs(cameraLead),-boom-Mathf.Abs(cameraLead)*.58f);
            // Trace from the hull, not above the turret, so low walls cannot hide the entire tank.
            Vector3 traceStart=playerTank.transform.position+Vector3.up*.8f,offset=desired-traceStart;
            float allowed=BattleCamera.ClearDistance(traceStart,desired,.4f,1<<WorldLayer);
            cameraObstructed=allowed<offset.magnitude-.01f;
            // Retract immediately, extend gradually. Smooth the boom length rather than
            // interpolating world positions through the inside of a wall during a turn.
            if(snap || allowed<cameraBoom){cameraBoom=allowed;cameraBoomVelocity=0;}
            else if(Time.deltaTime>0)cameraBoom=Mathf.SmoothDamp(cameraBoom,allowed,ref cameraBoomVelocity,.28f);
            Vector3 cameraPosition=traceStart+offset.normalized*cameraBoom;
            // Keep the camera above the turret when a short boom would enter the hull.
            if(cameraBoom<6.5f)
            {
                float close=Mathf.SmoothStep(0,1,1-cameraBoom/6.5f);
                float lift=close*6.2f;
                Vector3 raised=cameraPosition+Vector3.up*lift;
                float clear=BattleCamera.ClearDistance(traceStart,raised,.4f,1<<WorldLayer);
                if(clear>=Vector3.Distance(traceStart,raised)-.01f)cameraPosition=raised;
                else
                {
                    cameraPosition=BattleCamera.CornerView(traceStart,raised,cameraPosition,.4f,1<<WorldLayer);
                }
            }
            cameraRig.transform.position=cameraPosition;
            // Keep the reticle ahead as the camera squeezes against cover.
            float proximity=Mathf.SmoothStep(0,1,1-cameraBoom/8);
            cameraRig.transform.LookAt(Vector3.Lerp(smoothFocus,focus,proximity)+heading*Vector3.forward*(2.5f+2*proximity+cameraLead*(1-proximity)));
        }
        // Shared by synchronous queries. A full buffer may omit the nearest wall.
        readonly RaycastHit[] sightHits=new RaycastHit[32];
        bool FirstContact(Ray ray,float length,BattleTank source,out RaycastHit nearest){
            const int mask=(1<<WorldLayer)|(1<<TankLayer);
            var list=sightHits;
            int n=Physics.RaycastNonAlloc(ray,list,length,mask);
            if(n==list.Length){list=Physics.RaycastAll(ray,length,mask);n=list.Length;}
            float best=float.PositiveInfinity;nearest=default;
            for(int i=0;i<n;i++){
                var h=list[i];
                if(h.distance>=best||h.collider.gameObject==source.gameObject)continue;
                best=h.distance;nearest=h;
            }
            return best<float.PositiveInfinity;
        }
        public Vector3 MouseAim(){
            Ray ray=cameraRig.ScreenPointToRay(PilotControls.Aim);
            if(!FirstContact(ray,350,playerTank,out var hit))return ray.GetPoint(110);
            var tank=hit.collider.GetComponent<BattleTank>();
            return tank?tank.Target:hit.point;
        }
        public bool CanSee(BattleTank source,BattleTank target){
            if(target.module && target.module.Invisible && source.team!=target.team)return false;
            Vector3 origin=source.Muzzle,direction=target.Target-origin;
            return FirstContact(new Ray(origin,direction.normalized),direction.magnitude+.5f,source,out var hit)
                &&hit.collider.gameObject==target.gameObject;
        }
        bool SameSide(BattleTank bot)=>networkActive&&!networkSolo?teamBattle&&bot.team==playerTank.team:bot.team==0;
        void ScanSector(){
            if(Time.time<nextSweep)return;
            nextSweep=Time.time+.14f;
            foreach(var b in bots){
                if(!b)continue;
                if(b.dead){b.contactUntil=0;b.localSight=false;continue;}
                if(SameSide(b)){
                    var screen=cameraRig.WorldToViewportPoint(b.Target);
                    if(screen.z<=0||screen.x<0||screen.x>1||screen.y<0||screen.y>1){b.localSight=false;continue;}
                }
                b.localSight=CanSee(playerTank,b);
                if(b.localSight&&!SameSide(b)){b.contactUntil=Time.time+.8f;b.contactPoint=b.transform.position;}
            }
            // One allied spotter per sweep for the HUD only. Never reuse for gun aiming.
            if(bots.Count==0)return;
            for(int k=0;k<bots.Count;k++){
                var ally=bots[spotterIndex++%bots.Count];
                if(!ally||ally.dead||!SameSide(ally))continue;
                foreach(var b in bots){
                    if(!b||b.dead||SameSide(b)||b.localSight||(b.transform.position-ally.transform.position).sqrMagnitude>35*35)continue;
                    if(CanSee(ally,b)){b.contactPoint=b.transform.position;b.contactUntil=Time.time+1.6f;}
                }
                break;
            }
        }
        float nextSweep;int spotterIndex;
        Vector3[] route23;
        Transform[] convoy23;
        float total23,travel23;
        bool near23,blocked23;
        Vector3 Along23(float d){
            for(int i=1;i<route23.Length;i++){
                var a=route23[i-1];var b=route23[i];float len=(a-b).magnitude;
                if(d<=len)return Vector3.Lerp(a,b,d/Mathf.Max(.001f,len));
                d-=len;
            }
            return route23[route23.Length-1];
        }
        void RunEscort(){
            if(cup!=null && cup.operation>0)return;
            if(frontier!=9||watching||!Running||playerTank.dead||networkActive&&(!networkStarted||networkFinished))return;
            if(route23==null){
                var path=new NavMeshPath();
                Vector3 origin=playerTank.transform.position;
                if(!NavMesh.SamplePosition(origin,out var start,6,NavMesh.AllAreas))return;
                route23=System.Array.Empty<Vector3>();
                foreach(var end in spawnPoints){
                    if((end-start.position).sqrMagnitude<32*32)continue;
                    if(!NavMesh.CalculatePath(start.position,end,NavMesh.AllAreas,path)||path.status!=NavMeshPathStatus.PathComplete)continue;
                    route23=path.corners;break;
                }
                if(route23.Length<2){Debug.LogWarning("Escort path unavailable");return;}
                for(int i=1;i<route23.Length;i++)total23+=Vector3.Distance(route23[i-1],route23[i]);
                convoy23=new Transform[2];
                for(int i=0;i<2;i++){
                    var art=new FieldArt.Parts();
                    art.Box(Vector3.zero,new Vector3(1.5f,.68f,2.4f),FieldArt.Steel,0);
                    art.Box(Vector3.up*.44f,new Vector3(1.24f,.36f,1.83f),new Color(.95f,.56f,.1f),0);
                    art.Box(Vector3.forward*1.22f,new Vector3(1.15f,.17f,.09f),Color.cyan,0);
                    for(int sign=-1;sign<=1;sign+=2)
                        art.Box(Vector3.right*sign*.87f-Vector3.up*.22f,new Vector3(.32f,.42f,2.6f),FieldArt.Ink,0);
                    convoy23[i]=art.Build(transform,"Relay carrier");
                }
                Debug.Log("WARDEN_V25 escort route "+total23);
            }
            if(convoy23==null||travel23>=total23)return;
            Vector3 lead=Along23(travel23);
            near23=(lead-playerTank.transform.position).sqrMagnitude<16*16;
            blocked23=false;
            foreach(var b in bots)if(b&&!b.dead&&!SameSide(b)&&(!b.module||!b.module.Invisible)&&(b.transform.position-lead).sqrMagnitude<7*7){blocked23=true;break;}
            if(near23&&!blocked23)travel23=Mathf.Min(total23,travel23+Time.deltaTime*3.6f);
            for(int i=0;i<2;i++){
                float d=travel23-i*4;
                var unit=convoy23[i];
                if(unit.gameObject.activeSelf!=(d>=0))unit.gameObject.SetActive(d>=0);
                if(d<0)continue;
                var tangent=Along23(d+1)-Along23(d-1);
                unit.position=Along23(d)+Vector3.up*(.92f+.07f*Mathf.Sin(Time.time*3+i)*PilotControls.Motion);
                if(tangent.sqrMagnitude>.001f)unit.rotation=Quaternion.LookRotation(tangent);
            }
            if(travel23>=total23)effects.PointAlarm();
        }
        void EscortPanel(){
            if(convoy23==null||!Running||focusHud)return;
            var delta=convoy23[0].position-playerTank.transform.position;
            var local=playerTank.transform.InverseTransformDirection(delta);
            var dot=Vector2.ClampMagnitude(new Vector2(local.x,-local.z)*1.1f,76);
            Paint(new Rect(1469+dot.x,191+dot.y,10,10),Amber);
            string title=travel23>=total23?"Колонна доставлена":blocked23?"Засада · очистите путь":near23?"Сопровождение":"К колонне · "+Mathf.RoundToInt(delta.magnitude)+" м";
            HudPanel(new Rect(1374,305,200,53),Amber);
            Text(title,1380,308,194,27,smallStyle);
            Gauge(new Rect(1383,341,182,7),travel23/total23,Amber);
        }
        public void ChargeSound(BattleTank source){effects.Charge(source.EffectMuzzle);}
        public void ProjectileHit(BattleTank source,RaycastHit hit,Vector3 direction,float damage)
        {
            var victim=hit.collider.GetComponent<BattleTank>();
            if(victim && victim.team!=source.team)ApplyHit(source,victim,damage,direction,true);
            effects.Impact(hit.point,direction);
        }
        void ApplyHit(BattleTank source,BattleTank victim,float damage,Vector3 direction,bool count)
        {
            if(source.player && count){
                if(InRange && !lab.Used && !relay.Active && measurement!=null)
                    measurement.Hit(Vector3.Distance(source.Target,victim.Target),elapsed);
                hits++;flashUntil=Time.time+.16f;
                if(lab.Used&&!labHitLogged){labHitLogged=true;Debug.Log("RANGE_LAB: HIT");}
            }
            effects.Armour(victim.Target);effects.Hit(victim.Target,source.player);
            victim.Impact(direction,ConceptSeries.WeaponBase(source.weaponName)=="Railgun"?2.5f:ConceptSeries.WeaponBase(source.weaponName)=="Smoky"?1.4f:.15f);
            victim.TakeDamage(damage,source);
        }
        public void Fire(BattleTank source,Vector3 direction,float damage,Vector3? muzzle=null)
        {
            if(!Running)return;
            if(source.module)source.module.Reveal();
            if(source.player){
                shots++;
                if(lab.Used&&!labPlayerLogged){labPlayerLogged=true;Debug.Log("RANGE_LAB: PLAYER_SHOT");}
                if(trial!=null)run.Shot(Vector3.Dot(source.transform.right,source.turret.forward));
            }
            Vector3 origin=muzzle??source.Muzzle,end=origin+direction*source.Range;
            Vector3 flash=source.EffectMuzzle+(origin-source.Muzzle);
            BattleTank victim=null;
            // Start at the turret pivot: a barrel poking through a wall must not shoot through it.
            if(source.Blocked(origin,out var contact))
            {
                effects.Shot(source.weaponName,source.turret.position,contact,true,true,source);
                return;
            }
            if(ConceptSeries.WeaponBase(source.weaponName)=="Twins")
            {
                projectiles.Launch(source,origin,direction,damage);effects.Shot(source.weaponName,flash,flash+direction,false,false,source);return;
            }
            else if(BattleTrace.Cast(origin,direction,source.Range,0,source,out var hit)){end=hit.point;victim=hit.collider.GetComponent<BattleTank>();}
            if(ConceptSeries.WeaponBase(source.weaponName)=="Firebird")
            {
                bool counted=false;
                for(int i=-1;i<bots.Count;i++)
                {
                    var target=i<0?playerTank:bots[i];if(!target || target.dead || target.team==source.team)continue;
                    Vector3 delta=target.Target-origin;float distance=delta.magnitude;
                    if(distance>source.Range || Vector3.Angle(direction,delta)>12)continue;
                    if(!BattleTrace.Cast(origin,delta.normalized,distance+1,0,source,out var flameHit) || flameHit.collider.GetComponent<BattleTank>()!=target)continue;
                    ApplyHit(source,target,damage*BattleRules.FlameFalloff(distance),delta,!counted);counted=true;
                }
                effects.Shot(source.weaponName,flash,end,victim || Vector3.Distance(origin,end)<source.Range-.1f,true,source);return;
            }
            if(victim && victim.team!=source.team)
            {
                ApplyHit(source,victim,damage,direction,true);
            }
            effects.Shot(source.weaponName,flash,end,victim || Vector3.Distance(origin,end)<source.Range-.1f,true,source);
        }
        Vector3 incoming;
        float incomingUntil;
        public void PlayerDamaged(float damage,Vector3 from)
        {
            damageFlash=Mathf.Max(damageFlash,Mathf.Clamp(damage/100,.12f,.45f));
            incoming=Vector3.ProjectOnPlane(from,Vector3.up);
            incomingUntil=Time.time+.85f;
        }

        void DamageBearing()
        {
            if(Time.time>=incomingUntil || incoming.sqrMagnitude<.001f || playerTank.dead || watching)return;
            Vector3 view=Vector3.ProjectOnPlane(cameraRig.transform.forward,Vector3.up);
            float angle=Vector3.SignedAngle(view,incoming,Vector3.up);
            var saved=GUI.matrix;
            GUIUtility.RotateAroundPivot(angle,new Vector2(800,450));
            float alpha=Mathf.Clamp01((incomingUntil-Time.time)*3);
            for(int i=0;i<6;i++)
            {
                float width=4+5*i;
                Paint(new Rect(798-width/2,321+i*3,width+4,6),new Color(0,0,0,alpha*.7f));
                Paint(new Rect(800-width/2,322+i*3,width,3),new Color(1,.33f,.18f,alpha));
            }
            GUI.matrix=saved;
        }
        public void MineExplosion(BattleTank source,Vector3 point,float multiplier=1)
        {
            effects.Explosion(point);
            foreach(var target in bots.Concat(new[]{playerTank}).ToArray())
            {
                if(target.dead || target.team==source.team)continue;
                float distance=Vector3.Distance(point,target.Target);
                if(distance>7 || Physics.Linecast(point,target.Target,1<<WorldLayer))continue;
                target.TakeDamage(100*multiplier*Mathf.Lerp(1,.3f,distance/7),source);
            }
        }
        public void TankDestroyed(BattleTank tank)
        {
            effects.Explosion(tank.Target);
            if(InRange){if(!tank.player)kills++;return;}
            if(TeamDeath(tank))return;
            if(tank.player)Finish(false,"Ваш танк уничтожен");
            else if(tank.team==1)
            {
                if(replay)replay.Mark();kills++;Debug.Log("SANDBOX_KILL: "+kills);
                if(bots.All(b=>b.dead || b.team==0))
                {if(Mission==0 || Mission==8 || Mission==9 && wave==2 || Mission==1 && wave==3)Finish(true,"");else nextWave=Time.time+5;}
            }
        }
        void Finish(bool victory,string reason,bool draw=false)
        {
            if(!Running)return; // One settlement per mission, even on repeated death callbacks.
            resultAt=Time.unscaledTime;
            state=draw?State.Draw:victory?State.Victory:State.Defeat;defeatReason=reason;
            reward=victory&&!draw?OperationBase*new[]{80,100,130}[Difficulty]/100:0;
            if(Application.platform==RuntimePlatform.WebGLPlayer||developerUsed||Mission==7||ContractMode)reward=0;
            if(reward>0)
            {
                var currency=GameInfoSaver.instance.CurrencyProp;
                currency.AddCurrency(reward);
                PlayerPrefs.SetInt("Sandbox.Wins",PlayerPrefs.GetInt("Sandbox.Wins",0)+1);
            }
            GameInfoSaver.instance.SaveGame();PlayerPrefs.Save();
            Debug.Log("SANDBOX_RESULT: "+(victory?"victory":"defeat")+"; kills="+kills+"; reward="+reward);
        }
        public void RestartMission(){if(leaving)return;if(trial!=null)PendingTrial=trial;leaving=true;Time.timeScale=1;SceneManager.LoadScene(SceneManager.GetActiveScene().name);}
        public void ReturnToGarage()
        {
            if(leaving)return;
            if(InRange){RecordRange();TrialKit.Returning=trial;}
            leaving=true;Time.timeScale=1;SceneManager.LoadScene("Garage");
        }
        void OnApplicationFocus(bool focus){if(!focus && Running)state=State.Paused;}
        void OnApplicationPause(bool pause){if(pause && Running)state=State.Paused;}
        void OnDestroy()
        {
            HideDials();
            if(radarGrid38)Destroy(radarGrid38);if(radarAim38)Destroy(radarAim38);
            if(pavement28)Destroy(pavement28);if(grit28)Destroy(grit28);
            ResetPilotGraphics();ReleaseClimate();ReleaseAtmosphere();exhibits.Dispose();if(tacticalPlate)Destroy(tacticalPlate);
            DestroySupplies();ReleaseGunParts();
            BattleSoundSettings.Save();
            if(networkActive)ArenaClose();
            if(networkBoltMaterial)Destroy(networkBoltMaterial);
            if(beaconMaterial)Destroy(beaconMaterial);
            if(baseRingMaterial)Destroy(baseRingMaterial);
            if(objectiveMaterial)Destroy(objectiveMaterial);
            if(navInstance.valid)navInstance.Remove();
            Time.timeScale=1;
        }
        [System.Serializable] public class TankSnapshot {public Vector3 p, screen,velocity,goal;public Vector3[] path;public float hp,shield;public bool dead,visible;public int team;public string tactic;public int recoveries;}
        [System.Serializable] public class BattleSnapshot {public string state,map;public int kills,reward,wave,mission,difficulty,shots,hits,module,moduleUses,mines;public float hold,moduleActive,moduleCooldown;public float[] scores;public ControlPoint[] points;public float remaining,yaw,driveSpeed,leftTrack,rightTrack,pitch,cameraDistance,cameraBoom,enginePitch,charge;public bool cameraObstructed,cameraClear,enginePlaying;public Vector3 cameraPosition;public TankSnapshot player;public TankSnapshot[] bots;public Vector3[] path;}
        public BattleSnapshot Snapshot()
        {
            var nearest=bots.Where(b=>!b.dead && b.team!=playerTank.team).OrderBy(b=>Vector3.Distance(b.transform.position,playerTank.transform.position)).FirstOrDefault();
            var path=new NavMeshPath();if(nearest)NavMesh.CalculatePath(playerTank.transform.position,nearest.transform.position,NavMesh.AllAreas,path);
            return new BattleSnapshot {state=state.ToString(),kills=kills,reward=reward,wave=wave,mission=Mission,difficulty=Difficulty,hold=holdProgress,remaining=remaining,yaw=playerTank.transform.eulerAngles.y,
                map=MapName,module=playerTank.module?playerTank.module.Selected:-1,moduleUses=playerTank.module?playerTank.module.Activations:0,moduleActive=playerTank.module?playerTank.module.Active:0,moduleCooldown=playerTank.module?playerTank.module.Cooldown:0,mines=FindObjectsOfType<SpiderMine>().Length,scores=teamScores,points=controlPoints.ToArray(),
                driveSpeed=playerTank.chassis.ForwardSpeed,leftTrack=playerTank.chassis.LeftTravel,rightTrack=playerTank.chassis.RightTravel,pitch=playerTank.chassis.Pitch,cameraDistance=viewDistance,shots=shots,hits=hits,
                cameraPosition=cameraRig.transform.position,cameraBoom=cameraBoom,cameraObstructed=cameraObstructed,cameraClear=!Physics.CheckSphere(cameraRig.transform.position,.3f,1<<WorldLayer,QueryTriggerInteraction.Ignore),
                enginePlaying=playerTank.GetComponent<BattleEngineAudio>().Audible,enginePitch=playerTank.GetComponent<BattleEngineAudio>().EnginePitch,charge=playerTank.ChargeProgress,
                player=new TankSnapshot {p=playerTank.transform.position,hp=playerTank.health,shield=playerTank.shield,dead=playerTank.dead},
                bots=bots.Select(b=>BotSnapshot(b)).ToArray(),path=path.corners};
        }
        TankSnapshot BotSnapshot(BattleTank b)
        {
            var route=new NavMeshPath();
            if(!b.dead && !networkActive)NavMesh.CalculatePath(playerTank.transform.position,b.transform.position,NavMesh.AllAreas,route);
            var brain=b.GetComponent<BattleBrain>();
            return new TankSnapshot {p=b.transform.position,screen=cameraRig.WorldToScreenPoint(b.Target),hp=b.health,dead=b.dead,team=b.team,visible=CanSee(playerTank,b),tactic=b.Tactic,
                velocity=b.agent && b.agent.enabled?b.agent.velocity:Vector3.zero,path=route.corners,goal=brain?brain.Destination:b.transform.position,recoveries=brain?brain.Recoveries:0};
        }

        void Styles()
        {
            if(textStyle!=null)return;
            textStyle=new GUIStyle(GUI.skin.label){font=interfaceFont,fontSize=Mathf.RoundToInt(22*PilotControls.TextScale),normal={textColor=new Color(.9f,.95f,1)}};
            titleStyle=new GUIStyle(textStyle){fontSize=36,fontStyle=FontStyle.Bold};smallStyle=new GUIStyle(textStyle){fontSize=Mathf.RoundToInt(17*PilotControls.TextScale)};
            choiceStyle=new GUIStyle(textStyle){alignment=TextAnchor.MiddleCenter,fontStyle=FontStyle.Bold,fontSize=16,padding=new RectOffset(1,1,0,0)};
            tabStyle=new GUIStyle(choiceStyle){fontSize=12};
            commandStyle=new GUIStyle(textStyle){alignment=TextAnchor.MiddleCenter,fontStyle=FontStyle.Bold};
            primaryStyle=new GUIStyle(commandStyle){normal={textColor=new Color(.04f,.09f,.12f)}};
        }
        void WeaponBadge(string id)
        {
            if(Event.current.type!=EventType.Repaint)return;
            var steel=new Color(.38f,.55f,.63f);
            var edge=new Color(.84f,.93f,.96f);
            void Bar(float x,float y,float w,float h,Color c)=>Paint(new Rect(1265+x,777+y,w,h),c);
            Bar(1,9,22,17,steel);
            Bar(5,6,15,4,edge);
            Bar(5,26,21,3,Mint);
            Bar(5,14,8,6,Amber);
            switch(ConceptSeries.WeaponBase(id))
            {
                case "Twins":
                    Bar(19,9,28,5,edge);Bar(19,20,28,5,edge);
                    Bar(41,8,5,7,Mint);Bar(41,19,5,7,Mint);
                    break;
                case "Railgun":
                    Bar(17,12,36,3,edge);Bar(17,19,36,3,edge);
                    for(int i=0;i<3;i++)Bar(21+i*7,10,3,14,Mint);
                    break;
                case "Firebird":
                    Bar(19,12,13,10,edge);Bar(29,9,7,16,steel);
                    Bar(36,13,8,8,Amber);Bar(44,15,6,4,edge);
                    break;
                case "M65 Vulcan":
                    for(int i=0;i<3;i++)Bar(19,10+i*6,31,3,edge);
                    Bar(26,8,5,19,steel);Bar(42,8,4,19,Amber);
                    break;
                default:
                    Bar(19,14,28,6,edge);Bar(42,11,9,12,steel);Bar(47,13,4,8,Amber);
                    break;
            }
            int series=System.Array.IndexOf(ConceptSeries.Guns,id);
            for(int i=0;i<=series;i++)Bar(31+i*4,28,2,3,Mint);
        }
        void Paint(Rect r,Color color){if(Event.current.type!=EventType.Repaint)return;GUI.color=color;GUI.DrawTexture(r,Texture2D.whiteTexture);GUI.color=Color.white;}
        void Text(string s,float x,float y,float w=700,float h=35,GUIStyle style=null){if(Event.current.type!=EventType.Repaint)return;GUI.Label(new Rect(x,y,w,h),GameLanguage.Tr(s),style??textStyle);}
        static readonly Color Mint=new Color(.23f,.78f,.98f), Amber=new Color(1,.54f,.12f), Coral=new Color(1,.46f,.38f);
        bool Button(string s,float x,float y,float w=270,bool primary=false)=>Command(new Rect(x,y,w,54),s,primary);
        bool Command(Rect rect,string caption,bool primary=false)
        {
            bool clicked=GUI.Button(rect,GUIContent.none,GUIStyle.none);
            bool hover=GUI.enabled&&rect.Contains(Event.current.mousePosition);
            Color fill=primary?Amber:new Color(.08f,.17f,.22f);
            Paint(rect,hover?Color.Lerp(fill,Color.white,.16f):fill);
            Paint(new Rect(rect.x,rect.y,rect.width,2),primary?new Color(1,.84f,.62f):Mint);
            GUI.Label(rect,GameLanguage.Tr(caption),primary?primaryStyle:commandStyle);
            return clicked;
        }
        bool Choice(Rect rect,string label,bool selected,bool compact=false)
        {
            bool clicked=GUI.Button(rect,GUIContent.none,GUIStyle.none);
            bool hover=rect.Contains(Event.current.mousePosition);
            Color edge=selected?Amber:Mint;
            Paint(rect,selected?new Color(.31f,.20f,.105f):hover?new Color(.12f,.26f,.32f):new Color(.075f,.14f,.19f));
            Paint(new Rect(rect.x,rect.yMax-3,rect.width,3),selected||hover?edge:new Color(.17f,.28f,.34f));
            GUI.Label(rect,GameLanguage.Tr(label),compact?tabStyle:choiceStyle);
            return clicked;
        }
        void HudPanel(Rect rect,Color accent)
        {
            if(PilotControls.Compact && Running){
                Paint(rect,new Color(.005f,.011f,.019f,.93f));
                Paint(new Rect(rect.x,rect.y,4,rect.height),accent);
                return;
            }
            Paint(new Rect(rect.x+2,rect.y+4,rect.width,rect.height),new Color(0,0,0,.24f));
            Paint(rect,new Color(.005f,.011f,.019f,.93f));
            Paint(new Rect(rect.x+4,rect.y+1,rect.width-4,rect.height*.44f),new Color(.07f,.15f,.18f,.075f));
            Paint(new Rect(rect.xMax-22,rect.yMax-3,22,3),accent);
            Paint(new Rect(rect.x,rect.y,rect.width,1),new Color(.45f,.73f,.8f,.38f));
            Paint(new Rect(rect.x,rect.y,4,rect.height),accent);
        }
        void Gauge(Rect rect,float fraction,Color tint)
        {
            Paint(rect,new Color(.14f,.21f,.26f));
            float filled=rect.width*Mathf.Clamp01(fraction);
            Paint(new Rect(rect.x,rect.y,filled,rect.height),tint);
            if(PilotControls.Compact && Running)return;
            Paint(new Rect(rect.x,rect.y,filled,2),new Color(1,1,1,.44f));
            for(int i=1;i<10;i++)
                Paint(new Rect(rect.x+rect.width*i*.1f,rect.y,2,rect.height),new Color(.02f,.06f,.08f,.72f));
        }
        void ResultStat(int index,string label,string value,Color accent)
        {
            float x=466+index*220, y=390+12*(1-ResultProgress(.06f*index));
            HudPanel(new Rect(x,y,206,82),accent);
            Text(label,x+14,y+4,186,30,smallStyle);
            Text(value,x+14,y+32,186,45,titleStyle);
        }
        float resultAt;
        float ResultProgress(float delay=0)=>PilotControls.Motion<.01f?1:
            Mathf.SmoothStep(0,1,(Time.unscaledTime-resultAt-delay)/.42f);
        void ResultAccent(float x,float y,float width,Color accent)
        {
            float extent=width*ResultProgress();
            if(extent<=0)return;
            Paint(new Rect(x+(width-extent)/2,y,extent,4),accent);
        }
        int dialSeconds=int.MinValue;
        string dialClock;
        string ReadDialClock()
        {
            if(Mission==4&&(!InRange||lab.Used))return "∞";
            int seconds=InRange?Mathf.CeilToInt(remaining):(int)remaining;
            if(seconds!=dialSeconds || dialClock==null){
                dialSeconds=seconds;
                dialClock=(seconds/60).ToString("00")+":"+(seconds%60).ToString("00");
            }
            return dialClock;
        }
        // Keep lettering at CSS resolution when the adaptive 3D buffer shrinks.
#if UNITY_WEBGL && !UNITY_EDITOR
        [System.Runtime.InteropServices.DllImport("__Internal")]
        static extern int WardenDials(int on,int health,int limit,int shield,int cap,int progress,
            string weapon,string status,string map,string task,string clock,int a,int b,int c,int d);
        float nextDial;
        bool webDial;
        int PackModule(int index)
        {
            var mod=playerTank.module;
            if(!mod)return -1;
            int id=mod.Slot(index);
            float active=mod.ActiveFor(id);
            int seconds=Mathf.Clamp(Mathf.CeilToInt(active>0?active:mod.Remaining(id)),0,255);
            return (id<<9)+(active>0?256:0)+seconds;
        }
        bool DrawDials(float amount,string status)
        {
            if(!Running||watching){
                HideDials();
                return false;
            }
            if(Time.unscaledTime<nextDial)return webDial;
            nextDial=Time.unscaledTime+.074f;
            string goal=controlPoints.Count>0&&teamBattle?WardenText("Удерживайте точки до 100 очков","Hold points to reach 100"):Objective;
            webDial=WardenDials(focusHud?2:1,Mathf.CeilToInt(playerTank.health),(int)playerTank.maxHealth,
                Mathf.CeilToInt(playerTank.shield),(int)playerTank.maxShield,Mathf.RoundToInt(amount*100),
                playerTank.weaponName,playerTank.dead?"":status,GameLanguage.Tr(MapName),GameLanguage.Tr(goal),
                ReadDialClock(),
                PackModule(0),PackModule(1),PackModule(2),PackModule(3))!=0;
            return webDial;
        }
        void HideDials()
        {
            if(webDial)WardenDials(0,0,0,0,0,0,"","","","","",-1,-1,-1,-1);
            webDial=false;nextDial=0;
        }
#else
        bool DrawDials(float amount,string status)=>false;
        void HideDials(){}
#endif
        // Two cached layers replace 36 tiny texture draws. The rotating aiming
        // cone is independent of the stationary grid and dynamic contacts.
        Texture2D radarGrid38,radarAim38;
        void RadarGuides38(Color cyan,Color gold)
        {
            if(!radarGrid38){
                const int size=180;
                radarGrid38=new Texture2D(size,size,TextureFormat.RGBA32,true);
                radarAim38=new Texture2D(size,size,TextureFormat.RGBA32,true);
                var screen=new Color32[size*size];
                var guide=new Color32[size*size];
                Color32 grid=new Color(.42f,.83f,.88f,.14f);
                for(int i=-2;i<=2;i++){
                    for(int y=22;y<176;y++)screen[(size-1-y)*size+90+36*i]=grid;
                    for(int x=6;x<174;x++)screen[(size-1-(95+36*i))*size+x]=grid;
                }
                for(int sign=-1;sign<=1;sign+=2)for(int i=9;i<=65;i+=5){
                    int x=Mathf.RoundToInt(89+sign*Mathf.Sin(.21f)*i);
                    int y=Mathf.RoundToInt(89-Mathf.Cos(.21f)*i);
                    for(int a=0;a<3;a++)for(int b=0;b<3;b++)guide[(size-1-y-a)*size+x+b]=gold;
                }
                radarGrid38.SetPixels32(screen);radarAim38.SetPixels32(guide);
                radarGrid38.Apply(true,true);radarAim38.Apply(true,true);
            }
            var area=new Rect(1384,106,180,180);
            GUI.DrawTexture(area,radarGrid38);
            Paint(new Rect(1471,194,6,6),cyan);
            Paint(new Rect(1473,179,2,15),cyan);
            var saved=GUI.matrix;
            float bearing=Mathf.DeltaAngle(playerTank.transform.eulerAngles.y,playerTank.turret.eulerAngles.y);
            GUIUtility.RotateAroundPivot(bearing,new Vector2(1474,196));
            GUI.DrawTexture(area,radarAim38);
            GUI.matrix=saved;
        }
        void OnGUI()
        {
            if(!playerTank || !cameraRig || Event.current.type==EventType.Layout)return;
            Styles();
            GUI.matrix=Matrix4x4.TRS(Vector3.zero,Quaternion.identity,new Vector3(Screen.width/1600f,Screen.height/900f,1));
            if(LabPanelOpen){DrawLabPanel();return;}
            var ink=new Color(.025f,.045f,.06f,.88f);var cyan=new Color(.25f,.8f,1);var gold=new Color(1,.75f,.27f);
            if(damageFlash>0 && Running && PilotControls.Flash>0)
            {
                Color hurt=new Color(1,.08f,.02f,damageFlash*PilotControls.Flash);
                Paint(new Rect(0,0,1600,12),hurt);Paint(new Rect(0,888,1600,12),hurt);
                Paint(new Rect(0,12,12,876),hurt);Paint(new Rect(1588,12,12,876),hurt);
            }
            if(Running)DamageBearing();ReplayHud();
            if(Running && !focusHud && (radiation>.02f||PilotControls.Thermal||PilotControls.Night)){
                string status=(PilotControls.Night?WardenText("НОЧЬ  ","NIGHT  "):"")+
                    (PilotControls.Thermal?WardenText("ТЕПЛОВИЗОР  ","THERMAL  "):"")+
                    (radiation>.02f?WardenText("БУРЯ  ","STORM  ")+Mathf.RoundToInt(radiation*100)+"%":"");
                float y=InRange?392:278;
                Paint(new Rect(28,y,402,33),ink);Text(status,39,y+1,392,31,smallStyle);
            }
            float reload=networkActive?networkReloadProgress:Mathf.Clamp01(1-(playerTank.nextShot-Time.time)/playerTank.Reload);
            string weaponStatus=playerTank.ChargeProgress>0
                ?WardenText("ЗАРЯД ","CHARGE ")+Mathf.RoundToInt(playerTank.ChargeProgress*100)+"%"
                :Time.time<playerTank.weaponDisabledUntil?WardenText("БЛОКИРОВКА","DISABLED")
                :reload>=1?WardenText("ГОТОВО","READY"):WardenText("ПЕРЕЗАРЯДКА ","RELOAD ")+Mathf.FloorToInt(reload*100)+"%";
            bool dials=DrawDials(reload,weaponStatus);
            if(focusHud && Running && !watching)Text(WardenText("F2   Вернуть интерфейс","F2   Restore HUD"),42,32,400,32,smallStyle);
            else if(!dials)
            {
                HudPanel(new Rect(24,22,470,89),Mint);Text(MapName+"  /  ОПЕРАЦИЯ",42,32,440,32);Text(watching?"Наблюдение за другом":controlPoints.Count>0&&teamBattle?WardenText("Удерживайте точки до 100 очков","Hold points to reach 100"):Objective,42,71,430,30,smallStyle);
            }
            if(trial!=null&&Running&&!focusHud)TrialHud();
            if(Running && LabAllowed)LabHud();
            if(winterRide&&Running)FreightHud();
            if(nextWave>0)Text("Подкрепление через "+Mathf.CeilToInt(nextWave-Time.time)+" с",42,124,450,35);
            if(Mission==2)Text("До базы: "+Mathf.RoundToInt(Vector3.Distance(playerTank.transform.position,spawnPoints[0]))+" м",42,159,450,35,smallStyle);
            if(!dials){HudPanel(new Rect(710,22,180,60),remaining<30&&Mission!=4?Coral:Mint);Text(ReadDialClock(),751,33,140,45,titleStyle);}
            if(Command(PauseArea,"ПАУЗА") && Running)state=State.Paused;
            if(!dials){
            HudPanel(new Rect(24,760,405,118),Amber);Text("БРОНЯ  "+Mathf.CeilToInt(playerTank.health)+" / "+(int)playerTank.maxHealth,42,775,380,30,smallStyle);
            Gauge(new Rect(42,810,365,12),playerTank.health/playerTank.maxHealth,Amber);
            Text("ЩИТ  "+Mathf.CeilToInt(playerTank.shield),42,831,160,30,smallStyle);
            Gauge(new Rect(205,842,202,8),playerTank.shield/Mathf.Max(1,playerTank.maxShield),Mint);
            HudPanel(new Rect(1245,769,330,109),Mint);
            WeaponBadge(playerTank.weaponName);
            Text(playerTank.weaponName.ToUpperInvariant(),1327,775,240,35);
            Gauge(new Rect(1264,851,285,9),reload,Mint);
            if(!playerTank.dead)Text(weaponStatus,1264,811,290,30,smallStyle);
            }
            bool showKeys=!dials && !watching && !focusHud && (Mission==7 || state==State.Paused || elapsed<7&&!networkActive);
            int moduleY=showKeys?773:800;
            if(!dials && !watching && playerTank.module)HudPanel(new Rect(440,moduleY-10,790,888-moduleY),Mint);
            if(showKeys)Text(PilotControls.Key(0)+"/"+PilotControls.Key(1)+WardenText(" ход   "," drive   ")+PilotControls.Key(2)+"/"+PilotControls.Key(3)+WardenText(" поворот   "," turn   ")+PilotControls.Key(4)+WardenText(" огонь    "," fire    ")+PilotControls.Key(9)+WardenText(" меню"," menu"),447,851,785,30,smallStyle);
            // Small tactical radar: relative enemy positions, no hidden labels behind walls.
            HudPanel(new Rect(1374,99,200,200),Mint);Text("РАДАР",1385,105,170,25,smallStyle);
            if(Event.current.type==EventType.Repaint){
                DrawTacticalPlate();
                RadarGuides38(cyan,gold);
                var heading23=Quaternion.Euler(0,-playerTank.transform.eulerAngles.y,0);
                bool scan23=playerTank.module&&playerTank.module.ActiveFor(9)>0;
                foreach(var bot in bots){
                    if(!bot||bot.dead)continue;
                    bool friendly=SameSide(bot);
                    if(!friendly&&bot.module&&bot.module.Invisible)continue;
                    bool live=friendly||scan23||bot.localSight;
                    if(!live&&bot.contactUntil<=Time.time)continue;
                    var delta=heading23*((live?bot.transform.position:bot.contactPoint)-playerTank.transform.position);
                    Vector2 d=Vector2.ClampMagnitude(new Vector2(delta.x,-delta.z)*1.1f,77);
                    Color teamColor=friendly?cyan:live?new Color(1,.37f,.2f):new Color(1,.68f,.27f,.62f);
                    if(friendly)Paint(new Rect(1468+d.x,198+d.y,12,2),cyan);
                    Paint(new Rect(1471+d.x,194+d.y,6,6),teamColor);
                    if(focusHud||!(bot.localSight||scan23))continue;
                    var screen=cameraRig.WorldToViewportPoint(bot.Target+Vector3.up*1.5f);
                    if(screen.z<=0||screen.x<0||screen.x>1||screen.y<0||screen.y>1)continue;
                    float x=screen.x*1600,y=(1-screen.y)*900;
                    Paint(new Rect(x-36,y,72,6),ink);Paint(new Rect(x-36,y,72*bot.health/bot.maxHealth,6),teamColor);
                }
                float jam23=(playerTank.turretJammed?1:radiation)*Mathf.Clamp01(PilotControls.Flash);
                if(jam23>0)for(int k=0;k<4;k++)
                    Paint(new Rect(1378,131+Mathf.Repeat(elapsedWeather*65+k*41,154),190,2+k),new Color(.53f,1,.78f,.28f*jam23));
                EscortPanel();
            }
            TrainingHUD();
            if(networkActive){NetworkMenu();if(networkFinished)return;}
            if(watching&&Running){TeamHUD();return;}
            if(Running&&(showKeys||movementEnabled||!string.IsNullOrEmpty(developerMessage)))DeveloperHUD();
            TeamHUD();
            if(Running)
            {
                if(!dials && playerTank.module)
                {
                    var module=playerTank.module;
                    for(int slot=0;slot<4;slot++)
                    {
                        int id=module.Slot(slot);
                        float active=module.ActiveFor(id), cooldown=module.Remaining(id);
                        string status=active>0?WardenText("Действует ","Active ")+active.ToString("0.0"):
                            cooldown>0?Mathf.CeilToInt(cooldown)+WardenText(" с"," s"):WardenText("ГОТОВ","READY");
                        Text(PilotControls.Key(slot+5)+"  "+GameLanguage.Tr(BattleModule.Names[id])+"  "+status,
                            450+(slot%2)*390,moduleY+(slot/2)*34,390,30,smallStyle);
                        float duration=1-Mathf.Clamp01(cooldown*module.Power(id)/Mathf.Max(.01f,BattleModule.Cooldowns[id]));
                        Paint(new Rect(450+(slot%2)*390,moduleY+29+(slot/2)*34,365*duration,2),
                            active>0?Amber:cooldown>0?new Color(.38f,.54f,.61f):Mint);
                    }
                }
                if(!PointerOverUI && !playerTank.dead && AdminProfileSync.InputFocused)
                {
                    bool blocked=networkActive?barrelCovered:playerTank.Blocked(playerTank.NextOrigin,out _);
                    int side=networkActive?nextSide:playerTank.NextSide;
                    if(blocked){
                        // Keep the warning above the movement panel (y 680–745).
                        HudPanel(new Rect(615,610,370,58),Coral);
                        Text(WardenText("Ствол за укрытием","Barrel blocked"),638,620,334,45);
                    }
                    var pointer=HudPointer;
                    float x=pointer.x,y=pointer.y,gap=5+5*(1-reload);
                    var color=blocked?Color.red:Time.time<flashUntil?gold:Color.white;
                    Paint(new Rect(x-2,y-2,4,4),blocked?Coral:Amber);
                    // The dark rim keeps the sight readable over sky and snow.
                    for(int rim=1;rim>=0;rim--)
                    {
                        var tint=rim==1?ink:color;
                        float w=2+2*rim,len=9+2*rim;
                        Paint(new Rect(x-gap-9-rim,y-1-rim,len,w),tint);
                        Paint(new Rect(x+gap-rim,y-1-rim,len,w),tint);
                        Paint(new Rect(x-1-rim,y-gap-9-rim,w,len),tint);
                        Paint(new Rect(x-1-rim,y+gap-rim,w,len),tint);
                    }
                    // The notch is on the side of the next barrel. A cross marks cover even without colour.
                    if(side!=0)
                    {
                        float px=x+side*(gap+14);
                        Paint(new Rect(px-3,y-6,6,12),ink);
                        Paint(new Rect(px-1,y-4,2,8),color);
                    }
                    if(blocked)
                    {
                        for(int i=-4;i<=4;i+=2)
                        {
                            Paint(new Rect(x+i-1,y+i-1,3,3),Coral);
                            Paint(new Rect(x+i-1,y-i-1,3,3),Coral);
                        }
                    }
                    else if(reload<1)
                    {
                        Paint(new Rect(x-18,y+25,36,5),ink);
                        Paint(new Rect(x-17,y+26,34*reload,3),Mint);
                    }
                    if(PilotControls.CenterDot && !blocked)
                    {
                        Paint(new Rect(x-2.5f,y-2.5f,5,5),ink);
                        Paint(new Rect(x-1.5f,y-1.5f,3,3),color);
                    }
                    if(reload<1){
                        Paint(new Rect(x-17,y+22,34,5),ink);
                        Paint(new Rect(x-16,y+23,32*reload,3),cyan);
                    }
                }
                return;
            }
            Paint(new Rect(0,0,1600,900),new Color(0,.015f,.03f,.62f));Paint(new Rect(420,225,760,450),new Color(.035f,.078f,.108f,.98f));
            if(state==State.Briefing||state==State.Paused)Paint(new Rect(420,225,760,3),Amber);
            if(state==State.Briefing)
            {
                Text("ОПЕРАЦИЯ "+MapName,466,232,680,50,titleStyle);
                BriefingOptions();
                if(Mission==3&&AdminProfileSync.DeveloperAllowed)networkPractice=GUI.Toggle(new Rect(466,530,650,30),networkPractice,"Тренировка владельца: вход без второго игрока, без наград",smallStyle);
                if(Button(Mission==3?"ПОДКЛЮЧИТЬСЯ":"НАЧАТЬ БОЙ",466,568,300,true)){if(Mission==3 || Mission!=4 && AdminProfileSync.Online)ConnectNetwork();else {state=State.Playing;Debug.Log("SANDBOX_STARTED");}}
                if(Button("В АНГАР",812,568,300))ReturnToGarage();
            }
            else if(state==State.Paused)
            {
                SoundControls();
                Text("ПАУЗА",466,270,650,55,titleStyle);Text(networkActive?"Сетевой матч продолжается. Esc — вернуться.":"Бой остановлен. Продолжить — Esc.",466,350);
                if(Button("ПРОДОЛЖИТЬ",466,470,646,true)){BattleSoundSettings.Save();state=State.Playing;}
                if(trial!=null&&Button(WardenText("СМЕНИТЬ КОМПЛЕКТ · ","SWITCH KIT · ")+(trial.second?"A":"B"),466,400,646)){
                    if(InRange)RecordRange();
                    trial.second=!trial.second;RestartMission();return;
                }
                if(!networkActive&&Button("ЗАНОВО",466,558,300))RestartMission();if(Button("В АНГАР",812,558,300))ReturnToGarage();
            }
            else
            {
                Color accent=state==State.Draw?Amber:state==State.Victory?Mint:Coral;
                ResultAccent(420,225,760,accent);
                string result=state==State.Draw?WardenText("НИЧЬЯ","DRAW"):state==State.Victory?WardenText("ПОБЕДА","VICTORY"):WardenText("ПОРАЖЕНИЕ","DEFEAT");
                Text(Mission==7&&state==State.Victory?WardenText("ОБУЧЕНИЕ ЗАВЕРШЕНО","TRAINING COMPLETE"):result,466,260,660,55,titleStyle);
                string score=TeamMode?WardenText("Счёт: ","Score: ")+Mathf.FloorToInt(teamScores[0])+" : "+Mathf.FloorToInt(teamScores[1])+" · ":"";
                Text(score+(state==State.Victory?WardenText("Операция завершена.","Mission complete."):GameLanguage.Tr(defeatReason)),466,327,650,55,smallStyle);
                ResultStat(0,WardenText("Уничтожено","Kills"),kills.ToString(),accent);
                ResultStat(1,WardenText("Помощь","Assists"),assists.ToString(),accent);
                ResultStat(2,WardenText("Точность","Accuracy"),(shots>0?Mathf.RoundToInt(100f*hits/shots):0)+"%",accent);
                Text(WardenText("Время  ","Time  ")+(int)elapsed/60+":"+((int)elapsed%60).ToString("00")+WardenText("     Кристаллы  +","     Crystals  +")+reward,466,493,650,44);
                if(Button(WardenText("ЕЩЁ БОЙ","REMATCH"),466,568,300,true))RestartMission();if(Button("В АНГАР",812,568,300))ReturnToGarage();
            }
        }
        void SoundControls()
        {
            Paint(new Rect(30,245,350,330),new Color(.025f,.045f,.06f,.95f));
            Text("ЗВУК",50,260,300,30);
            SoundSlider("Общая","GarageVolume",BattleSoundSettings.Master,310);
            SoundSlider("Двигатель","Battle.Audio.Engine",BattleSoundSettings.Engine,370);
            SoundSlider("Гусеницы","Battle.Audio.Tracks",BattleSoundSettings.Tracks,430);
            SoundSlider("Оружие","Battle.Audio.Weapons",BattleSoundSettings.Weapons,490);
        }
        void SoundSlider(string label,string key,float value,float y)
        {
            Text(label+"  "+Mathf.RoundToInt(value*100)+"%",50,y,300,26,smallStyle);
            float next=GUI.HorizontalSlider(new Rect(50,y+30,300,20),value,0,1);
            if(!Mathf.Approximately(value,next))BattleSoundSettings.Set(key,next);
        }
    }
}
