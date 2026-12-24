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
        public static string MapTitle(string scene)=>scene=="FoundryBattle"?"ЛИТЕЙНАЯ":scene=="QuarryBattle"?"КАРЬЕР":scene==SceneName?"SANDBOX":scene.Replace("Level ","ПОЛИГОН 0");
        public string MapName=>MapTitle(SceneManager.GetActiveScene().name);
        public NavMeshData navigation;
        public Vector3[] spawnPoints;
        public Font interfaceFont;
        public BattleTank playerTank;
        public readonly List<BattleTank> bots=new List<BattleTank>();
        public bool Running => state==State.Playing;
        public bool EffectsPaused => state==State.Paused || state==State.Briefing;
        public int Difficulty {get;private set;}=1;
        public int Mission {get;private set;}
        int wave=1;float nextWave,holdProgress;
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
        public bool PointerOverUI => !Running || PauseArea.Contains(new Vector2(Input.mousePosition.x*1600f/Screen.width,(1-Input.mousePosition.y/Screen.height)*900f));

        void Start()
        {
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
            string hull=watching?entry.hull:info.chosenHull.Name;
            playerTank=CreateTank(true,hull,watching?entry.gun:info.chosenTurret.Name,watching?null:info.chosenSkin,BattleRules.Armor(hull)*BattleRules.ArmorMultiplier(hull),BattleRules.Shield(hull),BattleRules.MoveSpeed(hull)*BattleRules.SpeedMultiplier(hull),spawnPoints[0]);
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
            if(entry!=null)ApplyClimate(entry.climate,sun);
            // Match the initial heading to the first reachable enemy.
            Vector3 facing=spawnPoints[1]-spawnPoints[0];facing.y=0;playerTank.transform.rotation=Quaternion.LookRotation(facing);
            viewYaw=playerTank.transform.eulerAngles.y;UpdateCamera(true);
            effects=gameObject.AddComponent<BattleEffects>();projectiles=gameObject.AddComponent<BattleProjectiles>();BrowserGraphics.Apply();
            SetupAtmosphere(sun);PilotControls.Configure(cameraRig);focusHud=PilotControls.Focus;
            TrainingCheckpoint(0);
            if(entry!=null)ConnectNetwork();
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
            if(Running && !watching && AdminProfileSync.InputFocused && PilotControls.ToggleFocus()){focusHud=!focusHud;PilotControls.SaveFocus(focusHud);}
            if(AdminProfileSync.InputFocused && (Input.GetKeyDown(KeyCode.Escape)||PilotControls.Tap(4)))
            {if(state==State.Playing)state=State.Paused;else if(state==State.Paused){BattleSoundSettings.Save();state=State.Playing;}}
            Time.timeScale=Running || networkActive?1:0;
            if(Running)damageFlash=Mathf.MoveTowards(damageFlash,0,Time.deltaTime*.8f);
            MeasureFrames();if(!watching)UpdateDeveloper();
            if(networkActive)UpdateNetwork();
            if(Running && !networkActive)
            {
                elapsed+=Time.deltaTime;remaining=Mission==4?0:Mathf.Max(0,OperationSeconds-elapsed);
                if(Mission!=4 && remaining<=0){if(TeamMode)FinishTeams("Время боя истекло");else Finish(false,"Время операции истекло");}
                if(Mission==7)AdvanceTraining();else AdvanceMission();
            }
            // Read-only development telemetry supports browser verification without gameplay shortcuts.
            if(Debug.isDebugBuild && Time.unscaledTime>telemetryAt)
            {
                telemetryAt=Time.unscaledTime+.2f;
                Debug.Log("SANDBOX_STATE: "+JsonUtility.ToJson(Snapshot()));
            }
        }
        void LateUpdate(){if(playerTank){if(Running && !networkActive)ResolveContacts();UpdateCamera(false);TickAtmosphere();}}
        float cameraLead;
        void UpdateCamera(bool snap)
        {
            if(snap){focusVelocity=Vector3.zero;cameraBoomVelocity=0;}
            viewYaw=snap?playerTank.transform.eulerAngles.y:Mathf.LerpAngle(viewYaw,playerTank.transform.eulerAngles.y,1-Mathf.Exp(-6*Time.deltaTime));
            float targetLead=playerTank.chassis && !playerTank.dead?
                Mathf.Clamp(playerTank.chassis.ForwardSpeed*.14f,-.65f,1.45f)*PilotControls.Motion:0;
            cameraLead=snap?0:Mathf.Lerp(cameraLead,targetLead,1-Mathf.Exp(-4*Time.deltaTime));
            Vector3 focus=playerTank.transform.position+Vector3.up*2;
            if(Running && AdminProfileSync.InputFocused && !PointerOverUI)
            {
                float zoom=(Input.GetKey(KeyCode.Equals)||Input.GetKey(KeyCode.KeypadPlus)?1:0)
                          -(Input.GetKey(KeyCode.Minus)||Input.GetKey(KeyCode.KeypadMinus)?1:0);
                viewDistance=Input.GetKeyDown(KeyCode.Home)?12.5f:Mathf.Clamp(viewDistance-Input.mouseScrollDelta.y*.7f-zoom*7f*Time.unscaledDeltaTime,8,18);
            }
            smoothFocus=snap?focus:Vector3.SmoothDamp(smoothFocus,focus,ref focusVelocity,.12f);
            Quaternion heading=Quaternion.Euler(0,viewYaw,0);
            Vector3 desired=smoothFocus+heading*new Vector3(0,viewDistance*.54f+.18f*Mathf.Abs(cameraLead),-viewDistance-Mathf.Abs(cameraLead)*.58f);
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
                    // Above a short wall or near a corner, move the raised camera closer to vertical.
                    Vector3 overhead=traceStart+Vector3.up*6;
                    float height=BattleCamera.ClearDistance(traceStart,overhead,.4f,1<<WorldLayer);
                    if(height>cameraBoom)cameraPosition=traceStart+Vector3.up*height;
                }
            }
            cameraRig.transform.position=cameraPosition;
            // Keep the reticle ahead as the camera squeezes against cover.
            float proximity=Mathf.SmoothStep(0,1,1-cameraBoom/8);
            cameraRig.transform.LookAt(Vector3.Lerp(smoothFocus,focus,proximity)+heading*Vector3.forward*(2.5f+2*proximity+cameraLead*(1-proximity)));
        }
        public Vector3 MouseAim()
        {
            Ray ray=cameraRig.ScreenPointToRay(PilotControls.Aim);
            foreach(var hit in Physics.RaycastAll(ray,350,(1<<WorldLayer)|(1<<TankLayer)).OrderBy(h=>h.distance))
            {
                var tank=hit.collider.GetComponent<BattleTank>();
                if(tank==playerTank)continue;
                return tank?tank.Target:hit.point;
            }
            return ray.GetPoint(110);
        }
        public bool CanSee(BattleTank source,BattleTank target)
        {
            if(target.module && target.module.Invisible && source.team!=target.team)return false;
            Vector3 origin=source.Muzzle,direction=target.Target-origin;
            foreach(var hit in Physics.RaycastAll(origin,direction.normalized,direction.magnitude+.5f,(1<<WorldLayer)|(1<<TankLayer)).OrderBy(h=>h.distance))
            {if(hit.collider.gameObject==source.gameObject)continue;return hit.collider.gameObject==target.gameObject;}
            return false;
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
            if(source.player && count){hits++;flashUntil=Time.time+.16f;}
            effects.Hit(victim.Target,source.player);
            victim.Impact(direction,ConceptSeries.WeaponBase(source.weaponName)=="Railgun"?2.5f:ConceptSeries.WeaponBase(source.weaponName)=="Smoky"?1.4f:.15f);
            victim.TakeDamage(damage,source);
        }
        public void Fire(BattleTank source,Vector3 direction,float damage,Vector3? muzzle=null)
        {
            if(!Running)return;
            if(source.module)source.module.Reveal();
            if(source.player)shots++;
            Vector3 origin=muzzle??source.Muzzle,end=origin+direction*source.Range;
            Vector3 flash=source.EffectMuzzle+(origin-source.Muzzle);
            BattleTank victim=null;
            // Start at the turret pivot: a barrel poking through a wall must not shoot through it.
            Vector3 pivot=source.turret.position+Vector3.up*.15f;
            if(Physics.Linecast(pivot,origin,out var barrelBlock,1<<WorldLayer))end=barrelBlock.point;
            else if(ConceptSeries.WeaponBase(source.weaponName)=="Twins")
            {
                projectiles.Launch(source,origin,direction,damage);effects.Shot(source.weaponName,flash,flash+direction,false,false,source);return;
            }
            else if(BattleTrace.Cast(origin,direction,source.Range,0,source,out var hit)){end=hit.point;victim=hit.collider.GetComponent<BattleTank>();}
            if(ConceptSeries.WeaponBase(source.weaponName)=="Firebird" && !Physics.Linecast(pivot,origin,1<<WorldLayer))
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
        public void PlayerDamaged(float damage){damageFlash=Mathf.Max(damageFlash,Mathf.Clamp(damage/100,.12f,.45f));}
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
            if(TeamDeath(tank))return;
            if(tank.player)Finish(false,"Ваш танк уничтожен");
            else if(tank.team==1)
            {
                kills++;Debug.Log("SANDBOX_KILL: "+kills);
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
        public void RestartMission(){if(leaving)return;leaving=true;Time.timeScale=1;SceneManager.LoadScene(SceneManager.GetActiveScene().name);}
        public void ReturnToGarage(){if(leaving)return;leaving=true;Time.timeScale=1;SceneManager.LoadScene("Garage");}
        void OnApplicationFocus(bool focus){if(!focus && Running)state=State.Paused;}
        void OnDestroy()
        {
            ResetPilotGraphics();ReleaseClimate();ReleaseAtmosphere();exhibits.Dispose();
            DestroySupplies();ReleaseGunParts();
            BattleSoundSettings.Save();
            if(networkActive)ArenaClose();
            if(networkBoltMaterial)Destroy(networkBoltMaterial);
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
        void Paint(Rect r,Color color){GUI.color=color;GUI.DrawTexture(r,Texture2D.whiteTexture);GUI.color=Color.white;}
        void Text(string s,float x,float y,float w=700,float h=35,GUIStyle style=null){GUI.Label(new Rect(x,y,w,h),GameLanguage.Tr(s),style??textStyle);}
        static readonly Color Mint=new Color(.49f,.89f,.83f), Amber=new Color(1,.67f,.39f), Coral=new Color(1,.46f,.38f);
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
            Paint(rect,new Color(.023f,.053f,.08f,.92f));
            Paint(new Rect(rect.x,rect.y,rect.width,1),new Color(.45f,.73f,.8f,.38f));
            Paint(new Rect(rect.x,rect.y,4,rect.height),accent);
        }
        void Gauge(Rect rect,float fraction,Color tint)
        {
            Paint(rect,new Color(.14f,.21f,.26f));
            Paint(new Rect(rect.x,rect.y,rect.width*Mathf.Clamp01(fraction),rect.height),tint);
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
        void OnGUI()
        {
            if(!playerTank || !cameraRig)return;Styles();
            GUI.matrix=Matrix4x4.TRS(Vector3.zero,Quaternion.identity,new Vector3(Screen.width/1600f,Screen.height/900f,1));
            var ink=new Color(.025f,.045f,.06f,.88f);var cyan=new Color(.25f,.8f,1);var gold=new Color(1,.75f,.27f);
            if(damageFlash>0 && Running && PilotControls.Flash>0)
            {
                Color hurt=new Color(1,.08f,.02f,damageFlash*PilotControls.Flash);
                Paint(new Rect(0,0,1600,12),hurt);Paint(new Rect(0,888,1600,12),hurt);
                Paint(new Rect(0,12,12,876),hurt);Paint(new Rect(1588,12,12,876),hurt);
            }
            if(focusHud && Running && !watching)Text(WardenText("F2   Вернуть интерфейс","F2   Restore HUD"),42,32,400,32,smallStyle);
            else
            {
                HudPanel(new Rect(24,22,470,89),Mint);Text(MapName+"  /  ОПЕРАЦИЯ",42,32,440,32);Text(watching?"Наблюдение за другом":controlPoints.Count>0&&teamBattle?WardenText("Удерживайте точки до 100 очков","Hold points to reach 100"):Objective,42,71,430,30,smallStyle);
            }
            if(nextWave>0)Text("Подкрепление через "+Mathf.CeilToInt(nextWave-Time.time)+" с",42,124,450,35);
            if(Mission==2)Text("До базы: "+Mathf.RoundToInt(Vector3.Distance(playerTank.transform.position,spawnPoints[0]))+" м",42,159,450,35,smallStyle);
            HudPanel(new Rect(710,22,180,60),remaining<30&&Mission!=4?Coral:Mint);Text(Mission==4?"∞":((int)remaining/60).ToString("00")+":"+((int)remaining%60).ToString("00"),751,33,140,45,titleStyle);
            if(Command(PauseArea,"ПАУЗА") && Running)state=State.Paused;
            HudPanel(new Rect(24,760,405,118),Amber);Text("БРОНЯ  "+Mathf.CeilToInt(playerTank.health)+" / "+(int)playerTank.maxHealth,42,775,380,30,smallStyle);
            Gauge(new Rect(42,810,365,12),playerTank.health/playerTank.maxHealth,Amber);
            Text("ЩИТ  "+Mathf.CeilToInt(playerTank.shield),42,831,160,30,smallStyle);
            Gauge(new Rect(205,842,202,8),playerTank.shield/Mathf.Max(1,playerTank.maxShield),Mint);
            HudPanel(new Rect(1245,785,330,93),Mint);Text(playerTank.weaponName.ToUpperInvariant(),1264,796,300,35);
            float reload=networkActive?networkReloadProgress:Mathf.Clamp01(1-(playerTank.nextShot-Time.time)/playerTank.Reload);Gauge(new Rect(1264,846,285,8),reload,Mint);
            if(playerTank.ChargeProgress>0)Text("ЗАРЯД "+Mathf.RoundToInt(playerTank.ChargeProgress*100)+"%",1264,821,280,25,smallStyle);
            bool showKeys=!watching && !focusHud && (Mission==7 || state==State.Paused || elapsed<7&&!networkActive);
            int moduleY=showKeys?773:800;
            if(!watching && playerTank.module)HudPanel(new Rect(440,moduleY-10,790,888-moduleY),Mint);
            if(showKeys)Text(PilotControls.Key(0)+"/"+PilotControls.Key(1)+WardenText(" ход   "," drive   ")+PilotControls.Key(2)+"/"+PilotControls.Key(3)+WardenText(" поворот   "," turn   ")+PilotControls.Key(4)+WardenText(" огонь    "," fire    ")+PilotControls.Key(9)+WardenText(" меню"," menu"),447,851,785,30,smallStyle);
            // Small tactical radar: relative enemy positions, no hidden labels behind walls.
            HudPanel(new Rect(1374,99,200,200),Mint);Text("РАДАР",1385,105,170,25,smallStyle);
            for(int i=-2;i<=2;i++){
                var grid=new Color(.42f,.83f,.88f,.14f);
                Paint(new Rect(1474+36*i,128,1,154),grid);
                Paint(new Rect(1390,201+36*i,168,1),grid);
            }
            Paint(new Rect(1471,194,6,6),cyan);
            Paint(new Rect(1473,179,2,15),cyan);
            float bearing=Mathf.DeltaAngle(playerTank.transform.eulerAngles.y,playerTank.turret.eulerAngles.y)*Mathf.Deg2Rad;
            for(int sign=-1;sign<=1;sign+=2)for(int i=9;i<=65;i+=5){
                float angle=bearing+sign*.21f;
                Paint(new Rect(1473+Mathf.Sin(angle)*i,196-Mathf.Cos(angle)*i,2,2),gold);
            }
            foreach(var bot in bots.Where(b=>!b.dead))
            {
                Vector3 delta=Quaternion.Euler(0,-playerTank.transform.eulerAngles.y,0)*(bot.transform.position-playerTank.transform.position);
                Vector2 d=Vector2.ClampMagnitude(new Vector2(delta.x,-delta.z)*1.1f,77);
                bool friendly=networkActive&&!networkSolo?teamBattle&&bot.team==playerTank.team:bot.team==0;
                Color teamColor=friendly?cyan:new Color(1,.37f,.2f);
                if(friendly){
                    Paint(new Rect(1468+d.x,196+d.y,12,2),cyan);Paint(new Rect(1473+d.x,191+d.y,2,12),cyan);
                }
                Paint(new Rect(1471+d.x,194+d.y,6,6),teamColor);
                var screen=cameraRig.WorldToScreenPoint(bot.Target+Vector3.up*1.5f);
                if(!focusHud && screen.z>0 && (CanSee(playerTank,bot)||playerTank.module&&playerTank.module.ActiveFor(9)>0))
                {float x=screen.x/Screen.width*1600,y=(1-screen.y/Screen.height)*900;Paint(new Rect(x-36,y,72,6),ink);Paint(new Rect(x-36,y,72*bot.health/bot.maxHealth,6),teamColor);}
            }
            TrainingHUD();
            if(networkActive){NetworkMenu();if(networkFinished)return;}
            if(watching&&Running){TeamHUD();return;}
            if(Running)DeveloperHUD();
            TeamHUD();
            if(Running)
            {
                if(playerTank.module)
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
                    bool blocked=networkActive?barrelCovered:Physics.Linecast(playerTank.turret.position,playerTank.Muzzle,1<<WorldLayer);
                    if(blocked)Text(WardenText("Ствол за укрытием","Barrel blocked"),670,689,360,35,smallStyle);
                    var pointer=HudPointer;
                    float x=pointer.x,y=pointer.y,gap=5+5*(1-reload);
                    var color=blocked?Color.red:Time.time<flashUntil?gold:Color.white;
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
                    if(PilotControls.CenterDot)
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
