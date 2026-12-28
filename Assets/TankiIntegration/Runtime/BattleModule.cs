using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed class BattleModule : MonoBehaviour
    {
        public static readonly string[] Names={"МИНА-ПАУК","НЕВИДИМОСТЬ","НЕУЯЗВИМОСТЬ","РЕМКОМПЛЕКТ","ЗАРЯД ЩИТА","ТУРБОСКОРОСТЬ","УСИЛЕННАЯ БРОНЯ","УВЕЛИЧЕННЫЙ УРОН","МИНА","РАДАР","ЭМИ","СИЛОВОЕ ПОЛЕ","ДРОН-ТУРЕЛЬ","ЗАПАСНОЙ МАГАЗИН","ЛЕДЯНАЯ ЛОВУШКА","СТАБИЛИЗАТОР","КОМПОЗИТНАЯ БРОНЯ"};
        public static readonly float[] Cooldowns={18,24,30,35,28,22,28,25,16,20,30,32,35,24,28,0,0};
        public static readonly string[] Descriptions={"Преследует ближайшего врага до 15 секунд.\nВзрыв: до 100 урона, радиус 7 м. Перезарядка: 18 с.","Скрывает танк от ботов на 7 секунд.\nВыстрел и захват точки раскрывают танк. Перезарядка: 24 с.","Блокирует урон и отбрасывание на 4 секунды.\nОружие работает. Перезарядка: 30 с.","Мгновенно восстанавливает 35% брони. Перезарядка: 35 с.","Восстанавливает 60% щита. Перезарядка: 28 с.","Увеличивает скорость на 40% на 6 секунд. Перезарядка: 22 с."};
        public static readonly string[] ExtraDescriptions={"Снижает входящий урон на 40% на 8 с.","Повышает урон на 30% на 8 с.","Ставит мину на 25 с. Взрыв при приближении врага.","На 10 с показывает врагов за укрытиями.","В радиусе 18 м запрещает стрельбу врагам на 4 с.","На 7 с снижает урон союзникам рядом на 35%.","Турель атакует видимых врагов в радиусе 30 м в течение 15 с.","Сбрасывает перезарядку и ускоряет стрельбу на 6 с.","Ловушка замедляет врагов на 60% на 5 с.","Пассивно сокращает перезарядку на 5%.","Пассивно уменьшает получаемый урон на 5%."};
        public static string Description(int id)=>id<6?Descriptions[id]:ExtraDescriptions[id-6];
        public static float Duration(int id)=>new float[]{15,7,4,0,0,6,8,8,25,10,4,7,15,6,25,0,0}[id];
        readonly float[] timers=new float[17],ends=new float[17];
        readonly int[] levels=new int[17],slots=new int[6];
        public int Slot(int i)=>slots[i];
        public float Remaining(int id)=>id==Selected?Mathf.Max(0,readyAt-Time.time):Mathf.Max(0,timers[id]-Time.time);
        public float ActiveFor(int id)=>id==Selected?Mathf.Max(0,until-Time.time):Mathf.Max(0,ends[id]-Time.time);
        public float Power(int id)=>1+.1f*(Mathf.Max(1,levels[id])-1);
        bool Lab(LabOption option)=>tank && tank.player && !tank.networked && tank.battle && tank.battle.LabEnabled(option);
        public float DamageMultiplier=>(ActiveFor(7)>0?1+.3f*Power(7):1)*(Lab(LabOption.Damage)?4:1);
        public float ReloadMultiplier=>(slots[4]==15?1-.05f*Power(15):1)*(ActiveFor(13)>0?.5f:1)*(Lab(LabOption.Rapid)?.25f:1);
        public float DamageReduction=>(slots[5]==16?1-.05f*Power(16):1)*(ActiveFor(6)>0?1-.4f*Power(6):1);
        public int Selected {get;private set;}
        public int Activations {get;private set;}
        public float Cooldown=>Mathf.Max(0,readyAt-Time.time);
        public float Active=>Mathf.Max(0,until-Time.time);
        public float SpeedMultiplier=>(ActiveFor(5)>0?1+.4f*Power(5):1f)*(Lab(LabOption.Turbo)?2:1);
        public bool Invisible=>ActiveFor(1)>0||Lab(LabOption.Cloak);
        public bool Invincible=>ActiveFor(2)>0||Lab(LabOption.God);
        BattleTank tank;float readyAt,until;Renderer[] renderers;bool[] enabledBefore;
        LineRenderer ring;Material material;bool hidden;
        public void Initialize(BattleTank owner)
        {
            tank=owner;for(int i=0;i<17;i++)levels[i]=ModuleProgress.Level(i);for(int i=0;i<6;i++)slots[i]=ModuleProgress.Slot(i);Selected=Mathf.Clamp(PlayerPrefs.GetInt("Battle.Module",0),0,Names.Length-1);
            renderers=tank.GetComponentsInChildren<Renderer>();enabledBefore=new bool[renderers.Length];
            for(int i=0;i<renderers.Length;i++)enabledBefore[i]=renderers[i].enabled;
            var go=new GameObject("Module aura");go.transform.SetParent(transform,false);ring=go.AddComponent<LineRenderer>();
            material=new Material(Shader.Find("Sprites/Default"));ring.sharedMaterial=material;ring.positionCount=65;ring.useWorldSpace=false;ring.startWidth=ring.endWidth=.08f;
            for(int i=0;i<65;i++){float a=i*Mathf.PI/32;ring.SetPosition(i,new Vector3(Mathf.Cos(a)*2.9f,1.2f+Mathf.Sin(a*2)*.4f,Mathf.Sin(a)*2.9f));}
            ring.enabled=false;
        }
        public void Activate()
        {
            if(!tank || !tank.battle.Running || tank.networked || tank.dead || Cooldown>0)return;
            readyAt=Time.time+Cooldowns[Selected]/Power(Selected);Activations++;
            if(Selected==0)SpiderMine.Spawn(tank);
            else if(Selected==3){tank.health=Mathf.Min(tank.maxHealth,tank.health+tank.maxHealth*.35f*Power(3));until=Time.time+1;}
            else if(Selected==4){tank.shield=Mathf.Min(tank.maxShield,tank.shield+tank.maxShield*.6f*Power(4));until=Time.time+1;}
            else if(Selected==8||Selected==12||Selected==14)ModuleDevice.Spawn(tank,Selected,Power(Selected));
            else if(Selected==10){foreach(var enemy in tank.battle.bots)if(!enemy.dead&&enemy.team!=tank.team&&Vector3.Distance(enemy.transform.position,transform.position)<18&&!Physics.Linecast(tank.Target,enemy.Target,1<<SandboxBattle.WorldLayer))enemy.weaponDisabledUntil=Time.time+4*Power(10);until=Time.time+1;}
            else {until=Time.time+Duration(Selected)*Power(Selected);if(Selected==13)tank.nextShot=Time.time;}
            timers[Selected]=readyAt;ends[Selected]=until;
            Debug.Log("MODULE_ACTIVATED: "+Selected);
        }
        public void ActivateSlot(int slot){if(slot<0||slot>3)return;timers[Selected]=readyAt;ends[Selected]=until;Selected=slots[slot];readyAt=timers[Selected];until=ends[Selected];Activate();}
        public void NetworkState(int[] equipped,float[] cooldown,float[] active){if(equipped==null||cooldown==null||active==null)return;for(int i=0;i<Mathf.Min(6,equipped.Length);i++)slots[i]=equipped[i];for(int i=0;i<4&&i<cooldown.Length&&i<active.Length;i++){timers[slots[i]]=Time.time+cooldown[i];ends[slots[i]]=Time.time+active[i];}Selected=slots[0];readyAt=timers[Selected];until=ends[Selected];}
        public void Reveal(){ends[1]=0;if(Selected==1)until=0;}
        public void InheritCooldown(BattleModule previous){if(previous){readyAt=previous.readyAt;Selected=previous.Selected;System.Array.Copy(previous.timers,timers,17);timers[Selected]=readyAt;Activations=previous.Activations;}}
        void UpdateAura()
        {
            int id=-1;
            var style=tank.Finish;
            if(!tank.dead)for(int i=0;i<15;i++)
            {
                if(ActiveFor(i)<=0)continue;
                if(id<0)id=i;
                if(style.ModuleSkin(i)>0){id=i;break;}
            }
            if(id<0 && !tank.dead)id=Lab(LabOption.Cloak)?1:Lab(LabOption.God)?2:-1;
            ring.enabled=id>=0;
            if(id<0)return;
            Color standard=Invisible?new Color(.2f,.8f,1,.6f):new Color(1,.8f,.2f,.9f);
            bool styled=style.ModuleSkin(id)>0;
            ring.startColor=styled?style.ModuleAccent(id):standard;
            ring.endColor=styled?style.ModuleColor(id):standard;
            ring.startWidth=styled?.14f:.08f;
            ring.endWidth=styled?.045f:.08f;
            ring.transform.localRotation=Quaternion.Euler(0,Time.time*70,0);
        }
        void Update()
        {
            if(!tank)return;
            if(tank.networked){UpdateAura();return;}
            if(!tank.battle.Running){float dt=Time.deltaTime;readyAt+=dt;until+=dt;for(int i=0;i<17;i++){timers[i]+=dt;ends[i]+=dt;}return;}
            if(tank.player && !tank.dead && AdminProfileSync.InputFocused)
            {
                for(int i=0;i<4;i++)
                    if(PilotControls.Tap(i))ActivateSlot(i);
            }
            if(ActiveFor(11)>0&&tank.battle.Running)foreach(var ally in tank.battle.bots)if(!ally.dead&&ally.team==tank.team&&Vector3.Distance(ally.transform.position,transform.position)<12)ally.fieldUntil=Time.time+.2f;
            if(ActiveFor(11)>0)tank.fieldUntil=Time.time+.2f;
            if(tank.dead){until=0;System.Array.Clear(ends,0,17);}
            if(hidden!=Invisible)
            {
                hidden=Invisible;
                for(int i=0;i<renderers.Length;i++)if(renderers[i])renderers[i].enabled=enabledBefore[i]&&!hidden;
            }
            UpdateAura();
        }
        void OnDestroy(){if(material)Destroy(material);}
    }

    public sealed class SpiderMine : MonoBehaviour
    {
        public const float TriggerDistance=3.5f;
        BattleTank owner;BattleTank target;NavMeshAgent agent;float expires,nextPlan;Material material;Transform[] legs;
        public static void Spawn(BattleTank owner)
        {
            if(!NavMesh.SamplePosition(owner.transform.position-owner.transform.forward*3,out var p,4,NavMesh.AllAreas))return;
            var go=new GameObject("Spider mine");go.transform.position=p.position;go.AddComponent<SpiderMine>().Initialize(owner);
        }
        void Initialize(BattleTank source)
        {
            owner=source;expires=Time.time+15;material=new Material(Shader.Find("Standard")){color=new Color(.12f,.25f,.3f)};
            material.EnableKeyword("_EMISSION");material.SetColor("_EmissionColor",new Color(0,.35f,.45f));
            bool local=owner.battle.OwnsModules(owner);
            var style=WardenStyle.Active;
            if(local&&style.ModuleSkin(0)>0){
                material.color=style.ModuleColor(0);
                material.SetColor("_EmissionColor",style.ModuleAccent(0)*.5f);
            }
            ModuleDevice.FitTrim(transform,0,local?style.ModuleSkin(0):0,.56f);
            FieldArt.Mine(transform,true);legs=new Transform[6];
            for(int i=0;i<6;i++){float a=i*Mathf.PI/3;legs[i]=Part(PrimitiveType.Cube,new Vector3(Mathf.Cos(a)*.75f,.25f,Mathf.Sin(a)*.75f),new Vector3(.85f,.13f,.16f));legs[i].localRotation=Quaternion.Euler(0,-i*60,20);}
            agent=gameObject.AddComponent<NavMeshAgent>();agent.radius=.65f;agent.height=1;agent.speed=11;agent.acceleration=20;agent.angularSpeed=240;agent.stoppingDistance=1.7f;agent.Warp(transform.position);
        }
        Transform Part(PrimitiveType type,Vector3 p,Vector3 scale)
        {
            var go=GameObject.CreatePrimitive(type);go.transform.SetParent(transform,false);go.transform.localPosition=p;go.transform.localScale=scale;
            Destroy(go.GetComponent<Collider>());go.GetComponent<Renderer>().sharedMaterial=material;return go.transform;
        }
        void Update()
        {
            if(!owner || !owner.battle){Destroy(gameObject);return;}
            agent.isStopped=!owner.battle.Running;
            if(!owner.battle.Running){expires+=Time.deltaTime;nextPlan+=Time.deltaTime;return;}
            if(Time.time>=expires){Destroy(gameObject);return;}
            if(Time.time>nextPlan)
            {
                nextPlan=Time.time+.3f;target=null;float nearest=float.PositiveInfinity;
                foreach(var enemy in owner.battle.bots)
                {if(enemy.dead || enemy.team==owner.team)continue;float d=(enemy.transform.position-transform.position).sqrMagnitude;if(d<nearest){nearest=d;target=enemy;}}
                if(target)agent.SetDestination(target.transform.position);else agent.ResetPath();
            }
            for(int i=0;i<legs.Length;i++)legs[i].localRotation=Quaternion.Euler(0,-i*60,20+Mathf.Sin(Time.time*22+i*Mathf.PI)*22*Mathf.Clamp01(agent.velocity.magnitude));
            // The combined avoidance radii are 2.95 m. A smaller fuse distance
            // makes the agents keep separating forever instead of detonating.
            if(target && !target.dead && Vector3.Distance(transform.position,target.transform.position)<TriggerDistance)
            {
                owner.battle.MineExplosion(owner,transform.position+Vector3.up*.6f,owner.module?owner.module.Power(0):1);Destroy(gameObject);
            }
        }
        void OnDestroy(){if(material)Destroy(material);}
    }
}
