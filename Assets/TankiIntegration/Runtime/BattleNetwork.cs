using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using UnityEngine;
namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void ArenaConnect(string target,string room,string hull,string gun,string map,int practice,int solo,int difficulty);
        [DllImport("__Internal")] static extern void ArenaSend(string message);
        [DllImport("__Internal")] static extern void ArenaRetry();
        [DllImport("__Internal")] static extern void ArenaClose();
#else
        static void ArenaConnect(string target,string room,string hull,string gun,string map,int practice,int solo,int difficulty){}
        static void ArenaSend(string message){}
        static void ArenaRetry(){}
        static void ArenaClose(){}
#endif
        [System.Serializable] public class NetworkPlayer { public string livery;public int aura;public float roll,nose,barrier,pulse,combatDrone,emp;public bool flipped,jet; public int rig;public float repair,bearing;public bool engine,track,jammed;public int glance; [System.NonSerialized] public int sampleTick;public string id,name,hull,gun;public float x,y,z,yaw,aim,pitch,hp,maxHP,shield,maxShield,maxSpeed,speed,respawn,protection,charge,droneSeconds,reloadProgress;public int kills,assists,captures,deaths,warp,team;public int[] moduleSlots;public float[] moduleCooldowns,moduleActive;}
        [System.Serializable] public class NetworkShot {public string id,gun;public int side;public Vector3 a,b;public bool impact,launch,impactOnly,device;}
        [System.Serializable] public class NetworkBolt {public string id;public Vector3 position;}
        [System.Serializable] public class NetworkDevice {public string id,owner;public int kind,finish;public float x,y,z;}
        [System.Serializable] public class NetworkReward {public int award,@base,bonus,activeSeconds,requiredSeconds;public float multiplier;public string reason;}
        NetworkReward serverReward;
        [System.Serializable] public class RankProgress {public string ru,en; public int level,xp,start,next,earned,awarded,captures,killXP,assistXP,pointXP;}
        RankProgress battleRank;
        readonly Stack<Transform> turrets=new Stack<Transform>(),mines=new Stack<Transform>();
        int nextSide;
        bool warming,barrelCovered,disconnected,canRematch,voted,trainingDrill;
        int countdown,votes,activeTime,requiredTime;
        float retryUntil;
        string disconnectedReason;
        [System.Serializable] public class NetworkPacket {public CupFrame cup;public FlankPath[] flanks;public FlankResult flankResult;public int rubble;public string contract;public bool drill,obstructed,rematch,voted;public float incomingYaw;public int nextSide,coverStage,votes,activeSeconds,requiredSeconds,tick;public bool warming;public int countdown;public RankProgress progress;public int trainingStep;public NetworkReward reward;public SupplyPacket[] drops;public SupplyPacket lastDrop;public string type,id,room,message,map,match;public int protocol;public bool started,finished,developer,practice,solo,victory,draw,teamBattle,closed;public int mercy;public int award,wave;public float hold;public Vector3 objective;public ControlPoint[] points;public float[] scores;public float remaining;public NetworkPlayer[] players;public NetworkShot[] shots;public NetworkBolt[] projectiles;public NetworkDevice[] devices;}
        [System.Serializable] class NetworkInput {public string type="input";public float drive,turn,aim,pitch;public bool fire;}
        internal bool SpectatingLivery=>watching;
        readonly Dictionary<string,int> deviceFinishes=new Dictionary<string,int>();
        internal bool OwnsModules(BattleTank tank)=>!watching && tank==playerTank;
        readonly Dictionary<string,Transform> moduleDevices=new Dictionary<string,Transform>();
        // Reuse buffers across 20 Hz snapshots, including replacements of bots by live pilots.
        readonly HashSet<string> frameIds=new HashSet<string>();
        readonly List<string> vanished=new List<string>(24);
        readonly Dictionary<string,BattleTank> peers=new Dictionary<string,BattleTank>();
        readonly Dictionary<string,List<NetworkPlayer>> history=new Dictionary<string,List<NetworkPlayer>>();
        readonly PlaybackClock playback=new PlaybackClock();
        string motionMatch;
        int latestTick;
        float lastStateAt;
        void BufferMotion(NetworkPlayer p,bool reset){
            if(p.id==networkId)return;
            if(!history.TryGetValue(p.id,out var samples))history[p.id]=samples=new List<NetworkPlayer>(8);
            if(reset)samples.Clear();
            p.sampleTick=latestTick;
            if(samples.Count>0&&samples[samples.Count-1].sampleTick==latestTick){samples[samples.Count-1]=p;return;}
            if(samples.Count==8)samples.RemoveAt(0);
            samples.Add(p);
        }
        readonly Dictionary<string,NetworkPlayer> targets=new Dictionary<string,NetworkPlayer>();
        readonly Dictionary<string,int> networkWarps=new Dictionary<string,int>();
        readonly Transform[] networkBolts=new Transform[64];readonly string[] networkBoltIds=new string[64];readonly Vector3[] networkBoltTargets=new Vector3[64];Material networkBoltMaterial;
        [System.Serializable] public class Entry {public string room,map,watch,hull,gun,climate;}
        public static Entry PendingEntry;
        bool watching,teamBattle,closedMatch;
        string roomName="sandbox",networkId,networkStatus="";
        bool networkActive,networkStarted,networkFinished,networkSolo,soloVictory,soloDraw;float networkSendAt,networkReloadProgress;
        public bool NetworkActive=>networkActive;
        void ConnectNetwork()
        {
            if(!System.Text.RegularExpressions.Regex.IsMatch(roomName,"^[-A-Za-z0-9_]{1,24}$")){networkStatus="Имя: 1–24 латинских буквы, цифры, _ или -.";return;}
            foreach(var bot in bots)Destroy(bot.gameObject);bots.Clear();
            networkSolo=Mission!=3 && Mission!=4 && AdminProfileSync.Online;
            if(networkSolo){roomName="solo-"+System.Guid.NewGuid().ToString("N").Substring(0,18);networkPractice=false;}
            networkActive=true;networkStatus="Подключение…";state=State.Playing;Time.timeScale=1;
            playerTank.networked=true;playerTank.agent.enabled=false;
            playerTank.maxHealth=playerTank.health=BattleRules.Armor(playerTank.hullName);playerTank.maxShield=playerTank.shield=BattleRules.Shield(playerTank.hullName);playerTank.speed=BattleRules.MoveSpeed(playerTank.hullName);
            networkBoltMaterial=new Material(Shader.Find("Sprites/Default"));networkBoltMaterial.color=new Color(.1f,1,1);
            for(int i=0;i<networkBolts.Length;i++){var go=GameObject.CreatePrimitive(PrimitiveType.Sphere);go.name="Network plasma";go.transform.SetParent(transform);go.transform.localScale=Vector3.one*.35f;Destroy(go.GetComponent<Collider>());go.GetComponent<Renderer>().sharedMaterial=networkBoltMaterial;go.SetActive(false);networkBolts[i]=go.transform;}
            arenaStalled30=false;
            ArenaConnect(gameObject.name,roomName,GameInfoSaver.instance.chosenHull.Name,playerTank.weaponName,UnityEngine.SceneManagement.SceneManager.GetActiveScene().name,networkPractice?1:0,networkSolo?Mission:-1,Difficulty);
        }
        [UnityEngine.Scripting.Preserve]
        public void OnArenaStall(string value){arenaStalled30=value=="1";}
        bool arenaStalled30;
        [UnityEngine.Scripting.Preserve]
        public void OnArenaClosed(string reason){arenaStalled30=false;disconnected=true;disconnectedReason=reason;retryUntil=0;
            if(reason.StartsWith("retry:")&&int.TryParse(reason.Substring(6),out int seconds))retryUntil=Time.unscaledTime+seconds;
            networkStatus=reason;networkStarted=warming=false;Debug.Log("ARENA_CLOSED: "+reason);}
        [UnityEngine.Scripting.Preserve]
        public void OnArenaPacket(string json)
        {
            if(!networkActive)return;
            var packet=JsonUtility.FromJson<NetworkPacket>(json);
            if(packet.type=="welcome"){arenaStalled30=false;history.Clear();networkWarps.Clear();playback.Reset();latestTick=-1;disconnected=false;retryUntil=0;
                if(networkId!=null){peers.Remove(networkId);targets.Remove(networkId);networkWarps.Remove(networkId);}
                networkId=packet.id;serverDeveloper=packet.developer;networkPractice=packet.practice;peers[networkId]=playerTank;networkStatus="Ожидание второго игрока…";Debug.Log("ARENA_JOINED: "+packet.room+"; id="+networkId);return;
            }
            if(packet.type=="developer-result"){developerMessage=packet.message;return;}
            if(packet.type=="error"){OnArenaClosed(packet.message);return;}
            if(packet.type!="state" || networkId==null || packet.players==null)return;
            if(packet.match!=motionMatch){
                history.Clear();networkWarps.Clear();playback.Reset();motionMatch=packet.match;latestTick=-1;
            }
            if(packet.tick<latestTick)return;
            lastStateAt=Time.unscaledTime;
            if(packet.finished&&!networkFinished)resultAt=Time.unscaledTime;
            latestTick=packet.tick;barrelCovered=packet.obstructed;nextSide=packet.nextSide;trainingDrill=packet.drill;coverStage=packet.coverStage;
            activeTime=packet.activeSeconds;requiredTime=packet.requiredSeconds;
            canRematch=packet.rematch;votes=packet.votes;voted=packet.voted;
            SyncRubble(packet.rubble);SyncSupplies(packet);
            if(Mission==7){
                flanks=packet.flanks;
                flankResult=packet.flankResult;
                trainingStep=packet.trainingStep;
                if(trainingStep==4&&!trainingDrill&&packet.finished)TrainingCompleted();
            }
            serverReward=packet.reward;warming=packet.warming;countdown=packet.countdown;battleRank=packet.progress;
            if(peers.Count!=packet.players.Length)Debug.Log("ARENA_PLAYERS: "+packet.players.Length);
            networkStarted=packet.started;networkFinished=packet.finished;remaining=packet.remaining;networkSolo=packet.solo;soloVictory=packet.victory;soloDraw=packet.draw;wave=packet.wave;holdProgress=packet.hold;SyncServerObjectives(packet);
            teamBattle=packet.teamBattle;closedMatch=packet.closed;
            networkStatus=packet.finished?"Матч завершён":packet.started?"Комната: "+roomName+" · Игроков: "+packet.players.Length:"Ожидание второго игрока…";
            if(networkSolo)networkStatus=packet.finished?(packet.draw?"Ничья":soloVictory?"Победа — сервер подтвердил результат":"Операция завершена"):(TeamMode?"Команды · "+Mathf.FloorToInt(teamScores[0])+" : "+Mathf.FloorToInt(teamScores[1]):Mission==1?"Волна "+wave+" / 3":Mission==2?"Удержание: "+Mathf.FloorToInt(holdProgress)+" / 90 с":"Зачистка · серверный бой с ботами");
            if(teamBattle)networkStatus=(watching?"Наблюдение":closedMatch?"Закрытый бой":"Командный бой")+"  ·  "+(int)teamScores[0]+" : "+(int)teamScores[1]+(!networkStarted&&countdown==0?"  ·  Ожидание команд":"")+(packet.mercy>0?"  ·  До завершения "+packet.mercy+" с":"");
            else if(watching)networkStatus="Наблюдение за другом";
            if(warming&&countdown>0&&!teamBattle)networkStatus=WardenText("Комната  ·  ","Room  ·  ")+roomName;
            if(packet.cup!=null && packet.cup.flags!=null && packet.cup.flags.Length==2){
                if(cup==null)InstallCup(packet.cup);
                cup=packet.cup;
                networkStatus=cup.operation>0?cup.title+"  ·  "+cup.report:cup.title+"  ·  ФЛАГИ  "+(int)teamScores[0]+" : "+(int)teamScores[1]+"  ·  Вы "+(playerTank.team==0?"синие":"красные");
            }
            if(ContractMode && !packet.finished)
                networkStatus=packet.contract=="armor"?WardenText("+45 · сохраните 50% брони","+45 · keep 50% armor"):
                    WardenText("+45 · оставьте 20 с в запасе","+45 · finish with 20 s left");
            if(Mission==7)networkStatus=WardenText("Обучение · серверный полигон","Training · server arena");
            frameIds.Clear();
            foreach(var p in packet.players)
            {
                frameIds.Add(p.id);
                if(!peers.TryGetValue(p.id,out var tank))
                {
                    // Remote replicas use server coordinates, which may be on a raised
                    // arena or in mid-air. Initialise on the same valid pad as the local tank.
                    tank=CreateTank(false,p.hull,p.gun,null,p.maxHP,p.maxShield,p.maxSpeed,spawnPoints[0]);
                    tank.agent.enabled=false;
                    tank.transform.position=new Vector3(p.x,p.y,p.z);
                    if(p.id=="warden25"||p.id=="medic25")tank.IronArmor(p.id=="warden25");
                    tank.networked=true;peers.Add(p.id,tank);bots.Add(tank);
                }
                tank.engineFault=p.engine;tank.trackFault=p.track;tank.turretJammed=p.jammed;
                if(p.glance>tank.glances&&targets.ContainsKey(p.id)){
                    effects.Armour(tank.Target+Vector3.up*.28f);
                    effects.Deflection(tank.Target+Vector3.right*.48f,p.bearing);
                }
                tank.glances=p.glance;
                if(p.charge>0 && tank.networkCharge<=0)effects.Charge(tank.EffectMuzzle);
                if(targets.ContainsKey(p.id) && p.hp>0 && p.hp+p.shield<tank.health+tank.shield-.01f){effects.Armour(tank.Target);effects.Hit(tank.Target,false);}
                float lost=tank.health+tank.shield-p.hp-p.shield;
                if(p.id==networkId && targets.ContainsKey(p.id) && lost>.01f && p.hp>0 && !watching)
                    PlayerDamaged(lost,new Vector3(Mathf.Sin(packet.incomingYaw),0,Mathf.Cos(packet.incomingYaw)));
                if(p.rig!=1 && p.hp<tank.health && targets.ContainsKey(p.id))tank.Scar(p.bearing);
                bool wasDead=tank.dead;targets[p.id]=p;tank.team=p.team;tank.health=p.hp;tank.maxHealth=p.maxHP;tank.shield=p.shield;tank.maxShield=p.maxShield;tank.speed=p.maxSpeed;tank.networkCharge=p.charge/BattleRules.RailCharge;tank.dead=p.hp<=0;
                if(!OwnsModules(tank))tank.SyncLivery(p.livery,p.aura,effects);
                tank.spawnProtectionUntil=Time.time+Mathf.Max(0,p.protection);
                bool warped=!networkWarps.TryGetValue(p.id,out var previousWarp)||previousWarp!=p.warp;networkWarps[p.id]=p.warp;
                bool snap=warped || wasDead!=tank.dead || Vector3.Distance(tank.transform.position,new Vector3(p.x,p.y,p.z))>15;
                BufferMotion(p,snap);
                if(snap)
                {tank.transform.position=new Vector3(p.x,p.y,p.z);tank.transform.rotation=Quaternion.Euler(0,p.yaw*Mathf.Rad2Deg,0);tank.turret.rotation=Quaternion.Euler(0,p.aim*Mathf.Rad2Deg,0);tank.networkPitch=p.pitch;tank.chassis.ResetMotion();if(p.id==networkId&&!tank.dead)UpdateCamera(true);}
                if(cup!=null && cup.atlas==8){
                    TitanRig.Sync(tank,p.rig,p.repair);
                    tank.chassis.NetAttitude(p.roll,p.nose,snap);
                    SyncGear38(tank,p);
                    if(p.id==networkId){
                        string rig=p.rig==1?WardenText("ШАГОХОД","WALKER"):WardenText("БАСТИОН","BASTION");
                        networkStatus="6×6    "+(int)teamScores[0]+" : "+(int)teamScores[1]+"    "+rig+"   ·   "+
                            (p.repair>0?WardenText("ДРОН   + РЕМОНТ","DRONE   + REPAIR"):
                             p.team==0?WardenText("СИНИЕ","BLUE"):WardenText("КРАСНЫЕ","RED"));
                    }
                }
                if(tank.dead && !wasDead){
                    effects.Explosion(tank.Target);
                    if(p.id=="warden25"){
                        effects.Explosion(tank.Target+2*tank.transform.right);
                        effects.Explosion(tank.Target-2*tank.transform.right);
                    }
                }
                tank.GetComponent<Collider>().enabled=!tank.dead;
                if(p.id==networkId){networkReloadProgress=tank.serverCharge=Mathf.Clamp01(p.reloadProgress);if(p.kills>kills&&replay)replay.Mark();kills=p.kills;assists=p.assists;if(playerTank.module)playerTank.module.NetworkState(p.moduleSlots,p.moduleCooldowns,p.moduleActive);}
            }
            vanished.Clear();
            foreach(string key in peers.Keys)if(!frameIds.Contains(key))vanished.Add(key);
            foreach(string id in vanished)
            {if(peers[id]!=playerTank){bots.Remove(peers[id]);Destroy(peers[id].gameObject);}peers.Remove(id);targets.Remove(id);history.Remove(id);networkWarps.Remove(id);}
            SyncShieldDrones(packet);
            if(packet.shots!=null)foreach(var shot in packet.shots)
            {
                if(shot.impactOnly){effects.Impact(shot.b,shot.b-shot.a);effects.Hit(shot.b,false);continue;}
                Vector3 origin=shot.a;
                peers.TryGetValue(shot.id,out var shooter);
                if(shooter&&!shot.device)
                {
                    shooter.Kick(shot.side);
                    if(!shot.launch&&Vector3.Distance(shot.a,shot.b)>Vector3.Distance(shot.a,shooter.EffectMuzzle))origin=shooter.EffectMuzzle;
                }
                effects.Shot(shot.gun,origin,shot.b,shot.impact,!shot.launch,shooter);
            }
            var devices=packet.devices??System.Array.Empty<NetworkDevice>();
            frameIds.Clear();vanished.Clear();
            foreach(var device in devices)frameIds.Add(device.id);
            foreach(string key in moduleDevices.Keys)if(!frameIds.Contains(key))vanished.Add(key);
            foreach(string id in vanished){
                var old=moduleDevices[id];old.gameObject.SetActive(false);
                (old.name=="Turret"?turrets:mines).Push(old);moduleDevices.Remove(id);deviceFinishes.Remove(id);
            }
            foreach(var device in devices){
                if(!moduleDevices.TryGetValue(device.id,out var visual)){
                    if(moduleDevices.Count>=64)break;
                    var pool=device.kind==12?turrets:mines;
                    if(pool.Count>0){visual=pool.Pop();visual.gameObject.SetActive(true);}
                    else{
                        var go=GameObject.CreatePrimitive(device.kind==12?PrimitiveType.Cube:PrimitiveType.Cylinder);
                        go.name=device.kind==12?"Turret":"Mine";go.transform.SetParent(transform);
                        var collider=go.GetComponent<Collider>();collider.enabled=false;Destroy(collider);
                        go.GetComponent<Renderer>().sharedMaterial=networkBoltMaterial;
                        go.transform.localScale=device.kind==12?new Vector3(1,1.5f,1):new Vector3(1.3f,.25f,1.3f);
                        if(device.kind!=12){
                            go.GetComponent<Renderer>().enabled=false;
                            go.transform.localScale=Vector3.one;
                            FieldArt.Mine(go.transform,false);
                        }
                        visual=go.transform;
                    }
                    moduleDevices.Add(device.id,visual);
                }
                // The owner's tank can be invisible or despawned. The server supplies
                // the single finish needed for the device independently of its owner.
                bool local=!watching&&!string.IsNullOrEmpty(networkId)&&device.owner==networkId;
                int finish=local?playerTank.Finish.ModuleSkin(device.kind):device.finish;
                if(!deviceFinishes.TryGetValue(device.id,out var lastFinish)||lastFinish!=finish){
                    ModuleDevice.FitTrim(visual,device.kind,finish,device.kind==12?.18f:.04f);
                    deviceFinishes[device.id]=finish;
                }
                visual.position=new Vector3(device.x,device.y+.4f,device.z);
            }
            var bolts=packet.projectiles??System.Array.Empty<NetworkBolt>();
            frameIds.Clear();
            foreach(var bolt in bolts)frameIds.Add(bolt.id);
            for(int i=0;i<networkBolts.Length;i++)if(networkBoltIds[i]!=null&&!frameIds.Contains(networkBoltIds[i])){networkBoltIds[i]=null;networkBolts[i].gameObject.SetActive(false);}
            foreach(var bolt in bolts){int slot=System.Array.IndexOf(networkBoltIds,bolt.id);if(slot<0){slot=System.Array.IndexOf(networkBoltIds,null);if(slot<0)break;networkBoltIds[slot]=bolt.id;networkBolts[slot].position=bolt.position;networkBolts[slot].gameObject.SetActive(true);}networkBoltTargets[slot]=bolt.position;}
        }
        void UpdateNetwork()
        {
            AnimateSupplies();
            for(int i=0;i<networkBolts.Length;i++)if(networkBoltIds[i]!=null)networkBolts[i].position=Vector3.Lerp(networkBolts[i].position,networkBoltTargets[i],1-Mathf.Exp(-35*Time.unscaledDeltaTime));
            float smoothing=1-Mathf.Exp(-Mathf.Lerp(16,8,Mathf.Clamp01(PilotControls.Jitter/55))*Time.unscaledDeltaTime);
            float displayTick=playback.Advance(latestTick,PilotControls.Jitter,Time.unscaledTime-lastStateAt,Time.unscaledDeltaTime);
            foreach(var entry in targets)
            {
                if(!peers.TryGetValue(entry.Key,out var tank))continue;var p=entry.Value;
                if(history.TryGetValue(p.id,out var samples)&&samples.Count>1){
                    int index=1;while(index<samples.Count-1&&samples[index].sampleTick<displayTick)index++;
                    var a=samples[index-1];var b=samples[index];
                    float blend=Mathf.InverseLerp(a.sampleTick,b.sampleTick,displayTick);
                    var prev=index>=2?samples[index-2]:a;
                    var next=index+1<samples.Count?samples[index+1]:b;
                    float span=b.sampleTick-a.sampleTick;
                    float before=prev==a?0:span/(a.sampleTick-prev.sampleTick);
                    float after=next==b?0:span/(next.sampleTick-b.sampleTick);
                    tank.transform.position=new Vector3(
                        SnapshotCurve.Sample(prev.x,a.x,b.x,next.x,before,after,blend),
                        Mathf.Lerp(a.y,b.y,blend),
                        SnapshotCurve.Sample(prev.z,a.z,b.z,next.z,before,after,blend));
                    tank.transform.rotation=Quaternion.Euler(0,Mathf.LerpAngle(a.yaw*Mathf.Rad2Deg,b.yaw*Mathf.Rad2Deg,blend),0);
                    tank.networkPitch=Mathf.Lerp(a.pitch,b.pitch,blend);
                    tank.turret.rotation=Quaternion.Euler(0,Mathf.LerpAngle(a.aim*Mathf.Rad2Deg,b.aim*Mathf.Rad2Deg,blend),0);
                    continue;
                }
                tank.transform.position=Vector3.Lerp(tank.transform.position,new Vector3(p.x,p.y,p.z),smoothing);
                tank.transform.rotation=Quaternion.Slerp(tank.transform.rotation,Quaternion.Euler(0,p.yaw*Mathf.Rad2Deg,0),smoothing);
                tank.networkPitch=p.pitch;
                tank.turret.rotation=Quaternion.Euler(0,p.aim*Mathf.Rad2Deg,0);
            }
            if(watching)return;
            if(state==State.Playing&&!networkFinished&&AdminProfileSync.InputFocused){for(int slot=0;slot<4;slot++)if(PilotControls.Tap(slot))ArenaSend("{\"type\":\"module\",\"slot\":"+slot+"}");}
            if(Time.unscaledTime<networkSendAt)return;networkSendAt=Time.unscaledTime+.05f;
            Vector3 aim=MouseAim()-playerTank.Muzzle;bool enabled=state==State.Playing && (networkStarted||warming) && !networkFinished && !playerTank.dead && AdminProfileSync.InputFocused;
            ArenaSend(JsonUtility.ToJson(new NetworkInput{drive=enabled?PilotControls.Axis(true):0,turn=enabled?PilotControls.Axis(false):0,aim=Mathf.Atan2(aim.x,aim.z),pitch=Mathf.Atan2(aim.y,new Vector2(aim.x,aim.z).magnitude),fire=enabled && !PointerOverUI && (PilotControls.Fire())}));
        }
        void NetworkMenu()
        {
            if(disconnected){
                int left=Mathf.CeilToInt(retryUntil-Time.unscaledTime);
                Paint(new Rect(420,268,760,200),new Color(.02f,.04f,.065f,.97f));
                Text(left>0?WardenText("Возврат в матч · ","Reconnect · ")+left+" s":disconnectedReason,445,289,710,75);
                if(left>0&&Button(WardenText("ПОВТОРИТЬ","RETRY"),465,390,316,true))ArenaRetry();
                if(Button(WardenText("В АНГАР","GARAGE"),left>0?812:465,390,left>0?318:665))ReturnToGarage();
                return;
            }
            if(!networkFinished&&!watching&&requiredTime>0){
                Paint(new Rect(24,165,390,36),new Color(.02f,.04f,.065f,.9f));
                Text((requiredTime==10&&cup!=null&&cup.atlas==8?WardenText("Лига · активность ","League activity "):WardenText("Активность для награды ","Reward activity "))+activeTime+" / "+requiredTime+" s",36,169,365,30,smallStyle);
            }
            DrawSupplyLabels();CupHud();
            if(Time.unscaledTime<supplyNoticeUntil)Text(supplyNotice,450,192,900,40,smallStyle);
            if(!networkFinished)HudPanel(new Rect(24,116,teamBattle?630:560,42),Mint);
            if(!networkFinished)Text(arenaStalled30&&!disconnected?"Нет ответа сервера…":networkStatus,42,121,810,35,smallStyle);
            if((!networkSolo || TeamMode) && playerTank.dead && targets.TryGetValue(networkId??"",out var self))Text("Возрождение: "+Mathf.CeilToInt(self.respawn)+" с",580,180,500,45,titleStyle);
            if(!networkFinished)
            {
                if(warming)
                {
                    HudPanel(new Rect(527,164,546,82),Amber);
                    Text(WardenText("РАЗМИНКА","WARM-UP")+(countdown>0?"   ·   "+countdown:WardenText("   ·   Сбор игроков","   ·   Waiting")),552,168,500,40,titleStyle);
                    Text(TerrainAdvice(),552,210,508,30,smallStyle);
                }
                if(battleRank!=null&&battleRank.level>0&&!watching&&Mission!=7)
                {
                    HudPanel(new Rect(975,22,380,81),Mint);
                    Text(battleRank.level+"   "+WardenText(battleRank.ru,battleRank.en)+"   ·   "+battleRank.xp+" XP",990,26,355,32,smallStyle);
                    Text(WardenText("Помощь  ","Assists  ")+assists+WardenText("    Захваты  ","    Captures  ")+battleRank.captures+"    +"+battleRank.earned+" XP",990,56,355,32,smallStyle);
                    float fraction=battleRank.next<=0?1:Mathf.Clamp01((battleRank.xp-battleRank.start)/(float)(battleRank.next-battleRank.start));
                    Gauge(new Rect(990,91,350,5),fraction,Mint);
                }
                return;
            }
            if(Mission==7)
            {
                HudPanel(new Rect(420,225,760,450),trainingStep==4?Mint:Amber);
                Text(trainingStep==4?WardenText("ОБУЧЕНИЕ ЗАВЕРШЕНО","TRAINING COMPLETE"):WardenText("ОБУЧЕНИЕ ОСТАНОВЛЕНО","TRAINING STOPPED"),466,270,660,55,titleStyle);
                Text(RewardExplanation(),466,355,650,110,smallStyle);
                if(Button("В АНГАР",466,560,646))ReturnToGarage();return;
            }
            HudPanel(new Rect(420,160,760,575),Mint);
            bool teams=teamBattle||networkSolo&&TeamMode;
            bool draw=teams?teamScores[0]==teamScores[1]:soloDraw;
            bool won=teams?!watching&&teamScores[playerTank.team]>teamScores[1-playerTank.team]:soloVictory;
            bool neutral=watching||(!teams&&!networkSolo);
            string result=neutral?WardenText("ИТОГ","RESULTS"):draw?WardenText("НИЧЬЯ","DRAW"):won?WardenText("ПОБЕДА","VICTORY"):WardenText("ПОРАЖЕНИЕ","DEFEAT");
            if(teams)result+="    "+(int)teamScores[0]+" : "+(int)teamScores[1];
            ResultAccent(420,160,760,neutral||draw?Amber:won?Mint:Coral);
            Text(result,466,177,650,50,titleStyle);
            Text(WardenText("Техника     ·     Уничтожения / Помощь / Смерти / Захваты","Loadout     ·     Kills / Assists / Deaths / Captures"),466,235,660,32,smallStyle);
            bool titanMatch=cup!=null&&cup.atlas==8;
            int rowHeight=titanMatch?20:24;
            int row=0;foreach(var p in targets.Values.OrderByDescending(p=>cup!=null&&p.id==networkId).ThenByDescending(p=>p.captures).ThenByDescending(p=>p.kills).ThenBy(p=>p.deaths).Take(titanMatch?12:10))
            {
                float rise=ResultProgress(row*.035f);
                bool mine=p.id==networkId&&!watching;
                float y=270+row*rowHeight;
                Color band=mine?new Color(.12f,.52f,.58f,.36f*rise):new Color(.42f,.58f,.63f,(row%2==0?.09f:.035f)*rise);
                Paint(new Rect(454,y,684,rowHeight),band);
                if(mine)Paint(new Rect(454,y,3,rowHeight*rise),Mint);
                string name=mine?WardenText("ВЫ","YOU"):string.IsNullOrEmpty(p.name)?p.id.Substring(0,Mathf.Min(6,p.id.Length)):p.name;
                string chassis=titanMatch?(p.rig==1?WardenText("Шагоход","Walker"):WardenText("Бастион","Bastion")):p.hull;
                if(titanMatch)Paint(new Rect(1140,y,4,rowHeight-1),p.team==0?royal:ruby);
                Text(name+"  ·  "+chassis+" / "+p.gun,466+16*(1-rise),y,448,rowHeight+4,smallStyle);
                Text(p.kills+" / "+p.assists+" / "+p.deaths+" / "+p.captures,920,y,214,rowHeight+4,smallStyle);
                row++;
            }
            bool guestLeague38=titanMatch&&requiredTime==10;
            if(guestLeague38&&!watching){
                Text(WardenText("Кубок четырёх режимов","Four-event cup"),466,519,655,33);
                Text(WardenText("Активность  ","Active  ")+activeTime+" / 10 s",466,552,655,27,smallStyle);
            }else if(battleRank!=null&&!watching)
            {
                float earned=battleRank.next<=battleRank.start?1:Mathf.Clamp01((battleRank.xp-battleRank.start)/(float)(battleRank.next-battleRank.start));
                Paint(new Rect(466,514,655,4),new Color(.12f,.23f,.28f));
                Paint(new Rect(466,514,655*earned*ResultProgress(.15f),4),Mint);
                Text(WardenText("Звание   ","Rank   ")+WardenText(battleRank.ru,battleRank.en)+"    ·    +"+battleRank.awarded+" XP",466,519,655,33);
                if(battleRank.awarded>0)Text(WardenText("Уничтожения  +","Kills  +")+battleRank.killXP+WardenText("     Помощь  +","     Assists  +")+battleRank.assistXP+WardenText("     Точки  +","     Points  +")+battleRank.pointXP+" XP",466,552,655,27,smallStyle);
            }
            Text(watching?"Наблюдение завершено":closedMatch?"Закрытый бой без наград":guestLeague38?
                (activeTime>=10?WardenText("Результат в ангаре · Лига","See League in the garage"):WardenText("Для зачёта нужно 10 секунд активности","Play actively for 10 seconds to qualify")):RewardExplanation(),466,583,650,57,smallStyle);
            if(canRematch&&!watching){
                if(Button((voted?"✓ ":WardenText("ЕЩЁ БОЙ ","REMATCH "))+votes+"/"+targets.Count,466,647,305,!voted)&&!voted)ArenaSend("{\"type\":\"rematch\"}");
            }
            if(Button("В АНГАР",canRematch&&!watching?792:466,647,canRematch&&!watching?320:646))ReturnToGarage();
        }
        void SyncServerObjectives(NetworkPacket packet)
        {
            if(packet.scores!=null && packet.scores.Length==2){teamScores[0]=packet.scores[0];teamScores[1]=packet.scores[1];}
            if(networkSolo && Mission==2 && baseRing){for(int n=0;n<65;n++){float a=n*Mathf.PI/32;baseRing.SetPosition(n,packet.objective+new Vector3(Mathf.Cos(a)*18,.15f,Mathf.Sin(a)*18));}}
            if(packet.points==null)return;
            while(controlPoints.Count<packet.points.Length)CreatePoint(packet.points[controlPoints.Count].p,controlPoints.Count);
            for(int i=0;i<Mathf.Min(controlPoints.Count,packet.points.Length);i++)
            {
                var local=controlPoints[i];var remote=packet.points[i];
                if(Vector3.Distance(local.p,remote.p)>.01f)PositionRing(local,remote.p);
                local.vacant=remote.vacant;local.blue=remote.blue;local.red=remote.red;local.control=remote.control;local.owner=remote.owner;
            }
        }
    }
}
