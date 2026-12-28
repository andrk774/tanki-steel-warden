using System.Linq;
using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        LineRenderer baseRing;Material baseRingMaterial;
        void DrawBase()
        {
            if(!baseRing)
            {
                var go=new GameObject("Defence objective boundary");go.transform.SetParent(transform);
                baseRing=go.AddComponent<LineRenderer>();baseRingMaterial=new Material(Shader.Find("Sprites/Default"));baseRing.sharedMaterial=baseRingMaterial;
                baseRing.positionCount=65;baseRing.startWidth=baseRing.endWidth=.12f;baseRing.startColor=baseRing.endColor=new Color(.2f,.8f,1,.7f);
                for(int i=0;i<65;i++)
                {
                    float a=i*Mathf.PI/32;Vector3 p=spawnPoints[0]+new Vector3(Mathf.Cos(a)*18,0,Mathf.Sin(a)*18);
                    if(Physics.Raycast(p+Vector3.up*8,Vector3.down,out var hit,20,1<<WorldLayer))p=hit.point;
                    baseRing.SetPosition(i,p+Vector3.up*.15f);
                }
            }
            baseRing.enabled=Mission==2;
        }
        public BattleTank FindEnemy(BattleTank source)
        {
            BattleTank result=playerTank && !playerTank.dead && playerTank.team!=source.team && !(playerTank.module && playerTank.module.Invisible)?playerTank:null;
            float nearest=result?(result.Target-source.Target).sqrMagnitude:float.PositiveInfinity;
            foreach(var bot in bots)
            {
                if(bot.dead || bot.team==source.team)continue;
                float distance=(bot.Target-source.Target).sqrMagnitude;
                if(distance<nearest){nearest=distance;result=bot;}
            }
            return result;
        }
        void SpawnWave()
        {
            foreach(var bot in bots)if(bot)Destroy(bot.gameObject);bots.Clear();
            DrawBase();
            SetupTeams();
            if(Mission==3 || Mission==4 || Mission==7)return;
            string[] hulls={"Hunter","Viking","Titan"};
            string[] guns=wave==1?new[]{"Smoky","Twins","Railgun"}:wave==2?new[]{"Firebird","M65 Vulcan","Smoky"}:new[]{"Twins","Railgun","Firebird"};
            for(int i=0;i<3;i++)
            {
                Vector3 point=SafeSpawn(spawnPoints[i+1]);
                var bot=CreateTank(false,hulls[i],guns[i],null,(140+i*25)*(1+(wave-1)*.08f),0,5.5f+i*.4f,point);
                bots.Add(bot);
            }
            if(Mission==2 || TeamMode)
            {
                for(int i=0;i<(TeamMode?2:1);i++)
                {
                    var ally=CreateTank(false,"Hunter",i==0?"Smoky":"Twins",null,200,0,7,SafeSpawn(spawnPoints[0]+Vector3.right*(8+i*8)));
                    ally.team=0;bots.Add(ally);
                }
            }
            nextWave=0;
            if(playerTank && wave>1 && Mission!=9){playerTank.health=Mathf.Min(playerTank.maxHealth,playerTank.health+playerTank.maxHealth*.25f);playerTank.shield=playerTank.maxShield;}
            Debug.Log("SANDBOX_WAVE: "+wave);
        }
        Vector3 SafeSpawn(Vector3 preferred)
        {
            // Sample only reachable locations; never materialise a new wave inside a live tank.
            var path=new NavMeshPath();
            for(int ring=0;ring<12;ring++)for(int i=0;i<12;i++)
            {
                float a=i*Mathf.PI/6;
                var p=preferred+new Vector3(Mathf.Cos(a),0,Mathf.Sin(a))*ring*5;
                if(!NavMesh.SamplePosition(p,out var hit,3,NavMesh.AllAreas))continue;
                if(playerTank && Vector3.Distance(hit.position,playerTank.transform.position)<(wave>1?22:7))continue;
                if(bots.Any(b=>!b.dead && Vector3.Distance(b.transform.position,hit.position)<7))continue;
                if(!NavMesh.CalculatePath(spawnPoints[0],hit.position,NavMesh.AllAreas,path) || path.status!=NavMeshPathStatus.PathComplete)continue;
                return hit.position;
            }
            throw new System.InvalidOperationException("No safe connected spawn for wave "+wave);
        }
        void AdvanceMission()
        {
            if(!Running)return;
            if(TeamMode){AdvanceTeams();return;}
            if(nextWave>0 && Time.time>=nextWave){wave++;SpawnWave();}
            if(Mission==2)
            {
                Vector3 zone=spawnPoints[0];
                bool friendly=Vector3.Distance(playerTank.transform.position,zone)<18 || bots.Any(b=>!b.dead && b.team==0 && Vector3.Distance(b.transform.position,zone)<18);
                bool contested=bots.Any(b=>!b.dead && b.team==1 && Vector3.Distance(b.transform.position,zone)<18);
                if(friendly && !contested)holdProgress+=Time.deltaTime;
                if(holdProgress>=90)Finish(true,"");
            }
        }
        void ResolveContacts()
        {
            for(int i=LabFreeMotion?0:-1;i<bots.Count;i++)for(int j=i+1;j<bots.Count;j++)
            {
                var a=i<0?playerTank:bots[i];var b=bots[j];if(a.dead || b.dead)continue;
                if(!BattleMotion.Contact(a.transform.position,a.transform.rotation,b.transform.position,b.transform.rotation,out var separation))continue;
                Vector3 push=Vector3.ClampMagnitude(separation,Time.deltaTime*6);
                BattleMotion.Push(a,push*(b.Mass/(a.Mass+b.Mass)));
                BattleMotion.Push(b,-push*(a.Mass/(a.Mass+b.Mass)));
            }
        }
        void SelectMission(int mode,int difficulty)
        {
            Mission=Mathf.Clamp(mode,0,9);Difficulty=Mathf.Clamp(difficulty,0,2);wave=1;holdProgress=0;nextWave=0;movementEnabled=false;
            PlayerPrefs.SetInt("Sandbox.Mission",mode);PlayerPrefs.SetInt("Sandbox.Difficulty",difficulty);PlayerPrefs.Save();
            SpawnWave();
            TrainingCheckpoint(0);
        }
        int OperationSeconds=>Mission==8?90:Mission==9?150:Mission==7?600:300;
        int OperationBase=>Mission==8?190:Mission==9?285:Mission==1?350:TeamMode?300:Mission==2?250:150;
        bool ContractMode=>Mission==8 || Mission==9;
        string ContractTitle=>Mission==8?WardenText("Блиц","Blitz")+" · "+kills+" / 3":WardenText("Рейд · волна ","Raid · wave ")+wave+" / 2";
        string Objective => InRange?WardenText("Полигон · 2 мишени", "Range · 2 targets"):ContractMode?ContractTitle:Mission==7?WardenText("Обучение · без наград","Training · no rewards"):nextWave>0?"Следующая волна через "+Mathf.Max(0,Mathf.CeilToInt(nextWave-Time.time))+" с":TeamMode?(Mission==5?"Командный бой":"Точки A / B / C")+" · "+(int)teamScores[0]+" : "+(int)teamScores[1]:Mission==4?"Свободный проезд · Без противников":Mission==3?"Сетевой бой · Уничтожено: "+kills:Mission==1?"Волна "+wave+" / 3 · Уничтожено: "+kills:Mission==2?"Удержание базы: "+Mathf.Min(90,(int)holdProgress)+" / 90 с":"Уничтожено: "+kills+" / 3";
        void BriefingOptions()
        {
            string[] modes={"ЗАЧИСТКА","ТРИ ВОЛНЫ","ОБОРОНА","ПО СЕТИ","ПРОЕЗД","КОМАНДЫ","ТОЧКИ","ОБУЧЕНИЕ",WardenText("БЛИЦ","BLITZ"),WardenText("РЕЙД","RAID")};
            string[] difficulties={"НОВИЧОК","ОБЫЧНЫЙ","ВЕТЕРАН"};
            for(int i=0;i<modes.Length;i++)
            {
                if(Choice(new Rect(466+(i%5)*131,286+(i/5)*41,126,37),modes[i],Mission==i,true))SelectMission(i,Difficulty);
            }
            if(Mission==7)
            {
                GUI.color=Color.white;
                Text(WardenText("Движение, прицел, выстрел и модуль.\nПосле выстрела в Sandbox прикрой носителя флага.\nВыбери короткий путь под учебным огнём или обход.\nБез наград. Esc — пауза и выход в ангар.","Move, aim, fire and activate a module.\nAfter firing in Sandbox, cover the flag carrier.\nChoose a shortcut under simulated fire or a longer flank.\nNo rewards. Esc pauses and opens the garage menu."),466,418,660,124,smallStyle);return;
            }
            if(Mission==4)
            {
                GUI.color=Color.white;
                Text("Исследуйте карту и испытайте выбранный танк.\nБез противников, ограничения времени и наград.\nEsc — настройки и возвращение в ангар.",466,418,660,124,smallStyle);return;
            }
            if(Mission==3)
            {
                GUI.color=Color.white;Text("Комната (латиница):",466,378,300,30,smallStyle);
                roomName=GUI.TextField(new Rect(745,374,365,40),roomName,24);
                Text("Каждый за себя · 2–8 аккаунтов · 3 минуты.\nВозрождение — 3 с. Модули и улучшения техники действуют.\nНаграда: от 50 кристаллов за завершённый бой и 60 с активности.\n"+networkStatus,466,423,660,106,smallStyle);return;
            }
            for(int i=0;i<3;i++)
            {
                if(Choice(new Rect(466+i*218,374,210,40),difficulties[i],Difficulty==i))SelectMission(Mission,i);
            }
            GUI.color=Color.white;
            int award=OperationBase*new[]{80,100,130}[Difficulty]/100;
            if(Mission==4)award=0;
            string goal=Mission==5?"3 на 3 с ботами · 5 минут. Цель — 10 уничтожений.":Mission==6?"Захватывайте A, B, C за 8 секунд. Удержание приносит очки.\nСпорная точка не приносит очков. Цель — 100 очков за 5 минут.":Mission==1?"Отразите три волны. Между волнами — 5 секунд, ремонт 25% и щит.":Mission==2?"Вместе с союзником удерживайте стартовую базу 90 секунд.\nРадиус базы — 18 м. Враг в зоне останавливает захват.":"Уничтожьте три танка противника за 5 минут.";
            if(ContractMode)
            {
                string task=Mission==8?WardenText("3 цели за 90 с. Одна жизнь.","3 targets in 90 s. One life."):
                    WardenText("2 волны за 150 с. Без ремонта между волнами.","2 waves in 150 s. No repairs between waves.");
                string terms=AdminProfileSync.Online?WardenText("Победа и 30 с активности · ","Win with 30 s active · ")+award+
                    WardenText(" кристаллов\nЗадание дня · +45 за выполнение условия в бою"," crystals\nDaily contract · +45 for meeting the in-match objective"):
                    WardenText("Локальная тренировка без наград","Local practice without rewards");
                Text(task+"\n"+terms,466,423,660,135,smallStyle);return;
            }
            if(AdminProfileSync.Online && Mission==2)goal="Удерживайте стартовую базу 90 секунд. Радиус — 18 м.\nВраг в зоне останавливает захват. Одна жизнь, союзников нет.";
            Text(goal+"\n"+(TeamMode?"Возрождение — 5 с, защита после появления — 2 с.":"Одна жизнь. Щит восстанавливается через 7 секунд без урона.")+"\nНаграда за победу: "+award+" кристаллов."+(AdminProfileSync.Online && Mission!=4?"\nСерверный бой: нужны подключение и 30 с активности.":""),466,423,660,135,smallStyle);
        }
    }
}
