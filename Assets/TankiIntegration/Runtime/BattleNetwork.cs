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
        [DllImport("__Internal")] static extern void ArenaClose();
#else
        static void ArenaConnect(string target,string room,string hull,string gun,string map,int practice,int solo,int difficulty){}
        static void ArenaSend(string message){}
        static void ArenaClose(){}
#endif
        [System.Serializable] public class NetworkPlayer {public string id,name,hull,gun;public float x,y,z,yaw,aim,hp,maxHP,shield,maxShield,maxSpeed,speed,respawn,charge;public int kills,assists,captures,deaths,warp,team;public int[] moduleSlots;public float[] moduleCooldowns,moduleActive;}
        [System.Serializable] public class NetworkShot {public string id,gun;public Vector3 a,b;public bool impact,launch,impactOnly,device;}
        [System.Serializable] public class NetworkBolt {public string id;public Vector3 position;}
        [System.Serializable] public class NetworkDevice {public string id;public int kind;public float x,y,z;}
        [System.Serializable] public class NetworkReward {public int award,@base,bonus,activeSeconds,requiredSeconds;public float multiplier;public string reason;}
        NetworkReward serverReward;
        [System.Serializable] public class RankProgress {public string ru,en; public int level,xp,start,next,earned,awarded,captures,killXP,assistXP,pointXP;}
        RankProgress battleRank;
        bool warming;int countdown;
        [System.Serializable] public class NetworkPacket {public bool warming;public int countdown;public RankProgress progress;public int trainingStep;public NetworkReward reward;public SupplyPacket[] drops;public SupplyPacket lastDrop;public string type,id,room,message,map;public int protocol;public bool started,finished,developer,practice,solo,victory,draw,teamBattle,closed;public int mercy;public int award,wave;public float hold;public Vector3 objective;public ControlPoint[] points;public float[] scores;public float remaining;public NetworkPlayer[] players;public NetworkShot[] shots;public NetworkBolt[] projectiles;public NetworkDevice[] devices;}
        [System.Serializable] class NetworkInput {public string type="input";public float drive,turn,aim,pitch;public bool fire;}
        readonly Dictionary<string,Transform> moduleDevices=new Dictionary<string,Transform>();
        readonly Dictionary<string,BattleTank> peers=new Dictionary<string,BattleTank>();
        readonly Dictionary<string,NetworkPlayer> targets=new Dictionary<string,NetworkPlayer>();
        readonly Dictionary<string,int> networkWarps=new Dictionary<string,int>();
        readonly Transform[] networkBolts=new Transform[64];readonly string[] networkBoltIds=new string[64];readonly Vector3[] networkBoltTargets=new Vector3[64];Material networkBoltMaterial;
        [System.Serializable] public class Entry {public string room,map,watch,hull,gun,climate;}
        public static Entry PendingEntry;
        bool watching,teamBattle,closedMatch;
        string roomName="sandbox",networkId,networkStatus="";
        bool networkActive,networkStarted,networkFinished,networkSolo,soloVictory;float networkSendAt,lastPacket;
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
            lastPacket=Time.unscaledTime;
            ArenaConnect(gameObject.name,roomName,GameInfoSaver.instance.chosenHull.Name,playerTank.weaponName,UnityEngine.SceneManagement.SceneManager.GetActiveScene().name,networkPractice?1:0,networkSolo?Mission:-1,Difficulty);
        }
        [UnityEngine.Scripting.Preserve]
        public void OnArenaClosed(string reason){networkStatus=reason;networkStarted=warming=false;Debug.Log("ARENA_CLOSED: "+reason);}
        [UnityEngine.Scripting.Preserve]
        public void OnArenaPacket(string json)
        {
            if(!networkActive)return;
            var packet=JsonUtility.FromJson<NetworkPacket>(json);lastPacket=Time.unscaledTime;
            if(packet.type=="welcome"){
                if(networkId!=null){peers.Remove(networkId);targets.Remove(networkId);networkWarps.Remove(networkId);}
                networkId=packet.id;serverDeveloper=packet.developer;networkPractice=packet.practice;peers[networkId]=playerTank;networkStatus="Ожидание второго игрока…";Debug.Log("ARENA_JOINED: "+packet.room+"; id="+networkId);return;
            }
            if(packet.type=="developer-result"){developerMessage=packet.message;return;}
            if(packet.type=="error"){OnArenaClosed(packet.message);return;}
            if(packet.type!="state" || networkId==null || packet.players==null)return;
            SyncSupplies(packet);
            if(Mission==7){trainingStep=packet.trainingStep;if(trainingStep==4)TrainingCompleted();}
            serverReward=packet.reward;warming=packet.warming;countdown=packet.countdown;battleRank=packet.progress;
            if(peers.Count!=packet.players.Length)Debug.Log("ARENA_PLAYERS: "+packet.players.Length);
            networkStarted=packet.started;networkFinished=packet.finished;remaining=packet.remaining;networkSolo=packet.solo;soloVictory=packet.victory;wave=packet.wave;holdProgress=packet.hold;SyncServerObjectives(packet);
            teamBattle=packet.teamBattle;closedMatch=packet.closed;
            networkStatus=packet.finished?"Матч завершён":packet.started?"Комната: "+roomName+" · Игроков: "+packet.players.Length:"Ожидание второго игрока…";
            if(networkSolo)networkStatus=packet.finished?(packet.draw?"Ничья":soloVictory?"Победа — сервер подтвердил результат":"Операция завершена"):(TeamMode?"Команды · "+Mathf.FloorToInt(teamScores[0])+" : "+Mathf.FloorToInt(teamScores[1]):Mission==1?"Волна "+wave+" / 3":Mission==2?"Удержание: "+Mathf.FloorToInt(holdProgress)+" / 90 с":"Зачистка · серверный бой с ботами");
            if(teamBattle)networkStatus=(watching?"Наблюдение":closedMatch?"Закрытый бой":"Командный бой")+"  ·  "+(int)teamScores[0]+" : "+(int)teamScores[1]+(!networkStarted&&countdown==0?"  ·  Ожидание команд":"")+(packet.mercy>0?"  ·  До завершения "+packet.mercy+" с":"");
            else if(watching)networkStatus="Наблюдение за другом";
            if(warming&&countdown>0&&!teamBattle)networkStatus=WardenText("Комната  ·  ","Room  ·  ")+roomName;
            if(Mission==7)networkStatus=WardenText("Обучение · серверный полигон","Training · server arena");
            foreach(var p in packet.players)
            {
                if(!peers.TryGetValue(p.id,out var tank))
                {
                    tank=CreateTank(false,p.hull,p.gun,null,p.maxHP,p.maxShield,p.maxSpeed,new Vector3(p.x,p.y,p.z));
                    tank.networked=true;tank.agent.enabled=false;peers.Add(p.id,tank);bots.Add(tank);
                }
                if(p.charge>0 && tank.networkCharge<=0)effects.Charge(tank.Muzzle);
                if(targets.ContainsKey(p.id) && p.hp>0 && p.hp+p.shield<tank.health+tank.shield-.01f)effects.Hit(tank.Target,false);
                bool wasDead=tank.dead;targets[p.id]=p;tank.team=p.team;tank.health=p.hp;tank.maxHealth=p.maxHP;tank.shield=p.shield;tank.maxShield=p.maxShield;tank.speed=p.maxSpeed;tank.networkCharge=p.charge/BattleRules.RailCharge;tank.dead=p.hp<=0;
                if(tank.dead && !wasDead)effects.Explosion(tank.Target);
                bool warped=!networkWarps.TryGetValue(p.id,out var previousWarp)||previousWarp!=p.warp;networkWarps[p.id]=p.warp;
                if(warped || wasDead && !tank.dead || Vector3.Distance(tank.transform.position,new Vector3(p.x,p.y,p.z))>15)
                {tank.transform.position=new Vector3(p.x,p.y,p.z);tank.transform.rotation=Quaternion.Euler(0,p.yaw*Mathf.Rad2Deg,0);tank.chassis.ResetMotion();if(p.id==networkId)UpdateCamera(true);}
                tank.GetComponent<Collider>().enabled=!tank.dead;
                if(p.id==networkId){kills=p.kills;assists=p.assists;if(playerTank.module)playerTank.module.NetworkState(p.moduleSlots,p.moduleCooldowns,p.moduleActive);}
            }
            foreach(string id in peers.Keys.Where(id=>!packet.players.Any(p=>p.id==id)).ToArray())
            {if(peers[id]!=playerTank){bots.Remove(peers[id]);Destroy(peers[id].gameObject);}peers.Remove(id);targets.Remove(id);}
            if(packet.shots!=null)foreach(var shot in packet.shots)
            {
                if(shot.impactOnly){effects.Impact(shot.b);effects.Hit(shot.b,false);continue;}
                Vector3 origin=shot.a;
                peers.TryGetValue(shot.id,out var shooter);if(shooter&&!shot.device){shooter.Kick();if(Vector3.Distance(shot.a,shot.b)>Vector3.Distance(shot.a,shooter.Muzzle))origin=shooter.Muzzle;}
                effects.Shot(shot.gun,origin,shot.b,shot.impact,!shot.launch,shooter);
            }
            var devices=packet.devices??new NetworkDevice[0];
            foreach(string id in moduleDevices.Keys.Where(id=>!devices.Any(d=>d.id==id)).ToArray()){Destroy(moduleDevices[id].gameObject);moduleDevices.Remove(id);}
            foreach(var device in devices){if(!moduleDevices.TryGetValue(device.id,out var visual)){if(moduleDevices.Count>=64)break;var go=GameObject.CreatePrimitive(device.kind==12?PrimitiveType.Cube:PrimitiveType.Cylinder);go.name="Server module "+device.kind;go.transform.SetParent(transform);var collider=go.GetComponent<Collider>();collider.enabled=false;Destroy(collider);go.GetComponent<Renderer>().sharedMaterial=networkBoltMaterial;go.transform.localScale=device.kind==12?new Vector3(1,1.5f,1):new Vector3(1.3f,.25f,1.3f);visual=go.transform;moduleDevices.Add(device.id,visual);}visual.position=new Vector3(device.x,device.y+.4f,device.z);}
            var bolts=packet.projectiles??new NetworkBolt[0];
            for(int i=0;i<networkBolts.Length;i++)if(networkBoltIds[i]!=null&&!bolts.Any(b=>b.id==networkBoltIds[i])){networkBoltIds[i]=null;networkBolts[i].gameObject.SetActive(false);}
            foreach(var bolt in bolts){int slot=System.Array.IndexOf(networkBoltIds,bolt.id);if(slot<0){slot=System.Array.IndexOf(networkBoltIds,null);if(slot<0)break;networkBoltIds[slot]=bolt.id;networkBolts[slot].position=bolt.position;networkBolts[slot].gameObject.SetActive(true);}networkBoltTargets[slot]=bolt.position;}
        }
        void UpdateNetwork()
        {
            AnimateSupplies();
            for(int i=0;i<networkBolts.Length;i++)if(networkBoltIds[i]!=null)networkBolts[i].position=Vector3.Lerp(networkBolts[i].position,networkBoltTargets[i],1-Mathf.Exp(-35*Time.unscaledDeltaTime));
            if(Time.unscaledTime-lastPacket>5 && !networkFinished)networkStatus="Нет ответа сервера…";
            foreach(var entry in targets)
            {
                if(!peers.TryGetValue(entry.Key,out var tank))continue;var p=entry.Value;
                tank.transform.position=Vector3.Lerp(tank.transform.position,new Vector3(p.x,p.y,p.z),1-Mathf.Exp(-16*Time.unscaledDeltaTime));
                tank.transform.rotation=Quaternion.Slerp(tank.transform.rotation,Quaternion.Euler(0,p.yaw*Mathf.Rad2Deg,0),1-Mathf.Exp(-16*Time.unscaledDeltaTime));
                tank.turret.rotation=Quaternion.Euler(0,p.aim*Mathf.Rad2Deg,0);
            }
            if(watching)return;
            if(state==State.Playing&&networkStarted&&!networkFinished&&!playerTank.dead&&AdminProfileSync.InputFocused){for(int slot=0;slot<4;slot++)if(Input.GetKeyDown((KeyCode)((int)KeyCode.Alpha1+slot))||slot==0&&Input.GetKeyDown(KeyCode.F))ArenaSend("{\"type\":\"module\",\"slot\":"+slot+"}");}
            if(Time.unscaledTime<networkSendAt)return;networkSendAt=Time.unscaledTime+.05f;
            Vector3 aim=MouseAim()-playerTank.Muzzle;bool enabled=state==State.Playing && (networkStarted||warming) && !networkFinished && !playerTank.dead && AdminProfileSync.InputFocused;
            ArenaSend(JsonUtility.ToJson(new NetworkInput{drive=enabled?Input.GetAxisRaw("Vertical"):0,turn=enabled?Input.GetAxisRaw("Horizontal"):0,aim=Mathf.Atan2(aim.x,aim.z),pitch=Mathf.Atan2(aim.y,new Vector2(aim.x,aim.z).magnitude),fire=enabled && !PointerOverUI && (Input.GetKey(KeyCode.Space)||Input.GetMouseButton(0))}));
        }
        void NetworkMenu()
        {
            DrawSupplyLabels();
            if(Time.unscaledTime<supplyNoticeUntil)Text(supplyNotice,450,192,900,40,smallStyle);
            if(!networkFinished)Paint(new Rect(24,116,teamBattle?630:560,42),new Color(.02f,.04f,.065f,.9f));
            if(!networkFinished)Text(networkStatus,42,121,810,35,smallStyle);
            if((!networkSolo || TeamMode) && playerTank.dead && targets.TryGetValue(networkId??"",out var self))Text("Возрождение: "+Mathf.CeilToInt(self.respawn)+" с",580,180,500,45,titleStyle);
            if(!networkFinished)
            {
                if(warming)
                {
                    Paint(new Rect(527,164,546,82),new Color(.02f,.05f,.08f,.93f));
                    Text(WardenText("РАЗМИНКА","WARM-UP")+(countdown>0?"   ·   "+countdown:WardenText("   ·   Сбор игроков","   ·   Waiting")),552,168,500,40,titleStyle);
                    Text(WardenText("Можно двигаться и стрелять. Урон отключён.","Drive and fire freely. Damage disabled."),552,210,508,30,smallStyle);
                }
                if(battleRank!=null&&battleRank.level>0&&!watching&&Mission!=7)
                {
                    Paint(new Rect(975,22,380,81),new Color(.02f,.04f,.065f,.93f));
                    Text(battleRank.level+"   "+WardenText(battleRank.ru,battleRank.en)+"   ·   "+battleRank.xp+" XP",990,26,355,32,smallStyle);
                    Text(WardenText("Помощь  ","Assists  ")+assists+WardenText("    Захваты  ","    Captures  ")+battleRank.captures+"    +"+battleRank.earned+" XP",990,56,355,32,smallStyle);
                    float fraction=battleRank.next<=0?1:Mathf.Clamp01((battleRank.xp-battleRank.start)/(float)(battleRank.next-battleRank.start));
                    Paint(new Rect(990,91,350*fraction,5),Color.cyan);
                }
                return;
            }
            if(Mission==7)
            {
                Paint(new Rect(420,225,760,450),new Color(.025f,.045f,.06f,.96f));
                Text(trainingStep==4?WardenText("ОБУЧЕНИЕ ЗАВЕРШЕНО","TRAINING COMPLETE"):WardenText("ОБУЧЕНИЕ ОСТАНОВЛЕНО","TRAINING STOPPED"),466,270,660,55,titleStyle);
                Text(RewardExplanation(),466,355,650,110,smallStyle);
                if(Button("В АНГАР",466,560,646))ReturnToGarage();return;
            }
            Paint(new Rect(420,160,760,575),new Color(.025f,.045f,.06f,.96f));string result="РЕЗУЛЬТАТЫ МАТЧА";
            if(teamBattle||networkSolo&&TeamMode){
                result=watching?"ИТОГ":teamScores[0]==teamScores[1]?"НИЧЬЯ":teamScores[playerTank.team]>teamScores[1-playerTank.team]?"ПОБЕДА":"ПОРАЖЕНИЕ";
                result+="    "+(int)teamScores[0]+" : "+(int)teamScores[1];
            }
            Text(result,466,177,650,50,titleStyle);
            Text(WardenText("Техника     ·     Уничтожения / Помощь / Смерти / Захваты","Loadout     ·     Kills / Assists / Deaths / Captures"),466,235,660,32,smallStyle);
            int row=0;foreach(var p in targets.Values.OrderByDescending(p=>p.captures).ThenByDescending(p=>p.kills).ThenBy(p=>p.deaths).Take(10))
            Text((p.id==networkId&&!watching?"ВЫ":string.IsNullOrEmpty(p.name)?p.id.Substring(0,6):p.name)+"  ·  "+p.hull+" / "+p.gun+"     "+p.kills+" / "+p.assists+" / "+p.deaths+" / "+p.captures,466,274+row++*25,660,28,smallStyle);
            if(battleRank!=null&&!watching)
            {
                Text(WardenText("Звание   ","Rank   ")+WardenText(battleRank.ru,battleRank.en)+"    ·    +"+battleRank.awarded+" XP",466,519,655,33);
                if(battleRank.awarded>0)Text(WardenText("Уничтожения  +","Kills  +")+battleRank.killXP+WardenText("     Помощь  +","     Assists  +")+battleRank.assistXP+WardenText("     Точки  +","     Points  +")+battleRank.pointXP+" XP",466,552,655,27,smallStyle);
            }
            Text(watching?"Наблюдение завершено":closedMatch?"Закрытый бой без наград":RewardExplanation(),466,583,650,57,smallStyle);
            if(Button("В АНГАР",466,647,646))ReturnToGarage();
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
                local.blue=remote.blue;local.red=remote.red;local.control=remote.control;local.owner=remote.owner;
                if(local.ring)local.ring.startColor=local.ring.endColor=local.owner==0?Color.cyan:local.owner==1?new Color(1,.25f,.12f):Color.gray;
            }
        }
    }
}
