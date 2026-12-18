using System.Linq;
using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    // Shared, native tank visuals with a compact arcade controller for the Sandbox mission.
    [DefaultExecutionOrder(150)]
    public sealed class BattleTank : MonoBehaviour
    {
        public SandboxBattle battle;
        public NavMeshAgent agent;
        public Transform turret;
        public bool player, dead,networked;
        public float health, maxHealth, shield, maxShield, speed;
        public string weaponName;
        public string hullName;public float spawnProtectionUntil;
        public float nextShot, lastHit,weaponDisabledUntil,slowUntil,fieldUntil;
        public Vector3 aimPoint, muzzleLocal;
        float drive, turnSpeed,recoil,recoilVelocity;
        bool shotRequested;
        Vector3 impactVelocity;
        float chargeStarted=-1;
        int barrel;
        public float Mass {get;private set;}=1;
        public float networkCharge;
        public float ChargeProgress=>networked?Mathf.Clamp01(networkCharge):chargeStarted<0?0:Mathf.Clamp01((Time.time-chargeStarted)/BattleRules.RailCharge);
        public string Tactic=>brain?brain.Tactic:"Player";
        Vector3 mountPosition;
        BattleBrain brain;
        public int team;
        public BattleChassis chassis;
        public BattleModule module;
        readonly Collider[] contacts=new Collider[16];
        Renderer[] armor;
        MaterialPropertyBlock properties;
        public Vector3 Muzzle => turret.TransformPoint(muzzleLocal);
        Transform displayTurret, displayTip;
        Vector3 displayMount;
        public Vector3 EffectMuzzle => displayTip ? displayTip.position : Muzzle;
        public Vector3 Target => transform.position + Vector3.up * 1.4f;
        public float Reload => BattleRules.Reload(weaponName)*(module&&!networked?module.ReloadMultiplier:1);
        public float Range => BattleRules.Range(weaponName);
        public float Damage => BattleRules.Damage(weaponName)*(player?BattleRules.DamageMultiplier(weaponName):1)*(module&&!networked?module.DamageMultiplier:1);

        public void Initialize(SandboxBattle owner, bool isPlayer, string hullName, string gunName, SkinCard skin, float hp, float sp, float moveSpeed)
        {
            this.hullName=hullName;
            battle=owner;player=isPlayer;team=player?0:1;weaponName=gunName;Mass=BattleMotion.Mass(hullName);
            maxHealth=health=hp;maxShield=shield=sp;speed=moveSpeed;lastHit=-20;
            var hullAsset=Resources.Load<GameObject>("GarageParts/"+hullName);
            var gunAsset=Resources.Load<GameObject>("GarageParts/"+gunName);
            if(!hullAsset || !gunAsset) throw new System.InvalidOperationException("Detailed battle tank part is missing: "+hullName+" / "+gunName);
            var visual=new GameObject("Detailed tank").transform;visual.SetParent(transform,false);
            var hull=Instantiate(hullAsset,visual).transform;hull.localPosition=Vector3.zero;hull.localRotation=Quaternion.identity;
            var hullBounds=BoundsOf(hull);
            // Scale from the hull, so changing a barrel never changes the vehicle footprint.
            visual.localScale=Vector3.one*(4.7f/Mathf.Max(hullBounds.size.x,hullBounds.size.z));
            hullBounds=BoundsOf(hull);visual.position+=Vector3.up*(transform.position.y-hullBounds.min.y);
            var mount=hull.GetComponentsInChildren<Transform>(true).FirstOrDefault(t=>t.name=="mount" || t.name=="mount_point");
            turret=Instantiate(gunAsset,hull).transform;turret.position=mount?mount.position:hull.position+Vector3.up;
            turret.localRotation=Quaternion.identity;
            mountPosition=turret.localPosition;
            var gunBounds=new Bounds();bool first=true;
            foreach(var mf in turret.GetComponentsInChildren<MeshFilter>())
                foreach(var p in mf.sharedMesh.vertices)
                {var local=turret.InverseTransformPoint(mf.transform.TransformPoint(p));if(first){gunBounds=new Bounds(local,Vector3.zero);first=false;}else gunBounds.Encapsulate(local);}
            muzzleLocal=new Vector3(0,gunBounds.center.y,gunBounds.max.z+.12f);
            var muzzlePoint=turret.GetComponentsInChildren<Transform>().FirstOrDefault(t=>t.name=="muzzle_point");
            if(muzzlePoint)muzzleLocal=turret.InverseTransformPoint(muzzlePoint.position);
            var style=isPlayer ? WardenStyle.Active : new WardenStyle();
            var bodyModel=WorkshopModels.Load(style.bodyModel,"Hull");
            var gunModel=WorkshopModels.Load(style.towerModel,"Turret");
            if(bodyModel || gunModel)
            {
                // Keep the equipped pivot, muzzle, scale and recoil for aim and hit tests.
                // The cosmetic rig follows that pivot independently on the suspension.
                var oldHull=hull;
                turret=new GameObject("Weapon pivot").transform;
                turret.SetParent(visual,false);
                mountPosition=Vector3.Scale(oldHull.localScale,mountPosition);
                turret.localPosition=mountPosition;
                turret.localScale=Vector3.Scale(oldHull.localScale,gunAsset.transform.localScale);
                oldHull.gameObject.SetActive(false);
                Destroy(oldHull.gameObject);
                hull=Instantiate(bodyModel?bodyModel:hullAsset,visual).transform;
                hull.localPosition=Vector3.zero;hull.localRotation=Quaternion.identity;
                var bounds=BoundsOf(hull);
                hull.localScale*=4.7f/Mathf.Max(bounds.size.x,bounds.size.z);
                hull.position+=Vector3.up*(transform.position.y-BoundsOf(hull).min.y);
                var anchor=WorkshopModels.Mount(hull);
                displayTurret=Instantiate(gunModel?gunModel:gunAsset,hull).transform;
                displayTurret.localRotation=Quaternion.identity;
                displayTurret.position=anchor?anchor.position:hull.position+Vector3.up;
                displayMount=displayTurret.localPosition;
                displayTip=displayTurret.GetComponentsInChildren<Transform>().FirstOrDefault(t=>t.name=="muzzle_point");
                Debug.Log("WORKSHOP_BATTLE: "+hull.name+" / "+displayTurret.name);
            }
            var topPart=displayTurret?displayTurret:turret;
            var baseSkin=style.Resolve(false,skin);
            var topSkin=style.Resolve(true,skin);
            RareCosmetics.Apply(hull,topPart,baseSkin);
            if(!bodyModel)BorealTrim.Fit(hull, hullName, false);
            if(!gunModel)BorealTrim.Fit(topPart, gunName, true);
            armor=visual.GetComponentsInChildren<Renderer>();properties=new MaterialPropertyBlock();
            foreach(var r in armor)
            {
                bool top=r.transform.IsChildOf(topPart);
                skin=top?topSkin:baseSkin;
                r.GetPropertyBlock(properties);properties.SetFloat("_isSkin",skin?1:0);properties.SetFloat("_Smoothness",.58f);properties.SetFloat("_LightStrength",1.25f);
                if(skin)properties.SetTexture("_Skin",skin.skinTexture);
                BorealFinish.Apply(r,hull,topPart,skin,properties);
                style.Apply(r,top,properties);
                if(!player)properties.SetColor("_PaintColor",new Color(.77f,.87f,.82f));
                r.SetPropertyBlock(properties);
            }
            var box=gameObject.AddComponent<BoxCollider>();box.center=new Vector3(0,1.1f,0);box.size=new Vector3(3.2f,2.2f,4.6f);
            gameObject.layer=SandboxBattle.TankLayer;
            agent=gameObject.AddComponent<NavMeshAgent>();agent.radius=2.3f;agent.height=3;agent.baseOffset=0;
            agent.speed=speed;agent.acceleration=10;agent.angularSpeed=95;agent.stoppingDistance=1;
            agent.updateRotation=false;agent.autoBraking=true;
            agent.obstacleAvoidanceType=player?ObstacleAvoidanceType.NoObstacleAvoidance:ObstacleAvoidanceType.HighQualityObstacleAvoidance;
            agent.avoidancePriority=player?10:50;
            chassis=gameObject.AddComponent<BattleChassis>();chassis.Configure(this,visual,hullName,bodyModel!=null);
            gameObject.AddComponent<BattleEngineAudio>().Configure(this);
            gameObject.AddComponent<BattleDust>();
            if(!player)brain=gameObject.AddComponent<BattleBrain>();
            nextShot=Time.time+(player?0:4);aimPoint=Target+transform.forward*30;
            Debug.Log("SANDBOX_TANK: "+(player?"player":"bot")+"; "+hullName+" / "+gunName+"; native=True");
        }
        static Bounds BoundsOf(Transform root)
        {var rs=root.GetComponentsInChildren<Renderer>();var b=rs[0].bounds;foreach(var r in rs)b.Encapsulate(r.bounds);return b;}

        void Update()
        {
            if(networked || dead || !battle || !agent || !agent.enabled || !agent.isOnNavMesh)return;
            agent.isStopped=!battle.Running || player;
            if(!battle.Running){drive=turnSpeed=0;shotRequested=false;return;}
            float dt=Time.deltaTime;
            if(impactVelocity.sqrMagnitude>.001f){BattleMotion.Push(this,impactVelocity*Mathf.Min(dt,.05f));impactVelocity=Vector3.MoveTowards(impactVelocity,Vector3.zero,dt*6);}
            if(player)
            {
                bool focused=AdminProfileSync.InputFocused;
                float input=focused?PilotControls.Axis(true):0,turn=focused?PilotControls.Axis(false):0;
                bool braking=input!=0 && Mathf.Sign(input)!=Mathf.Sign(drive) && Mathf.Abs(drive)>.1f;
                float slope=Vector3.Dot(transform.forward,chassis.GroundNormal);
                float slopeFactor=Mathf.Clamp(1+slope*Mathf.Sign(input)*.65f,.65f,1.12f);
                float target=input*speed*(Time.time<slowUntil?.4f:1)*(module?module.SpeedMultiplier:1)*(input<0?BattleRules.Reverse:1)*slopeFactor;
                float grip=BattleMotion.Grip(chassis.GroundNormal);
                drive=Mathf.MoveTowards(drive,target,dt*(braking?BattleRules.Braking:input==0?BattleRules.Coasting:BattleRules.Acceleration)*grip/Mathf.Sqrt(Mass));
                float steerLimit=Mathf.Lerp(BattleRules.TurnSlow,BattleRules.TurnFast,Mathf.Abs(drive)/speed)/Mathf.Sqrt(Mass);
                turnSpeed=Mathf.MoveTowards(turnSpeed,turn*steerLimit,dt*(turn==0?BattleRules.TurnBraking:BattleRules.TurnAcceleration)*grip);
                transform.Rotate(0,turnSpeed*dt,0,Space.World);
                Vector3 step=transform.forward*drive*dt;
                if(NavMesh.Raycast(transform.position,transform.position+step,out var edge,NavMesh.AllAreas))
                {
                    Vector3 toEdge=edge.position-transform.position;toEdge.y=0;
                    Vector3 advance=Vector3.ClampMagnitude(step,Mathf.Max(0,toEdge.magnitude-.04f));
                    Vector3 normal=edge.normal;normal.y=0;normal.Normalize();
                    Vector3 slide=Vector3.ProjectOnPlane(step-advance,normal);slide.y=0;
                    Vector3 candidate=transform.position+advance+slide;
                    step=!NavMesh.Raycast(transform.position,candidate,out _,NavMesh.AllAreas)?advance+slide:advance;
                    if(step.sqrMagnitude<.00001f)drive=0;
                }
                // Allow separation from a touching tank, but reject motion further into it.
                bool blocked=false;
                int count=Physics.OverlapSphereNonAlloc(transform.position+step+Vector3.up,3.5f,contacts,1<<SandboxBattle.TankLayer);
                for(int i=0;i<count;i++)
                {
                    var other=contacts[i].GetComponent<BattleTank>();if(!other || other==this || other.dead)continue;
                    Vector3 before=transform.position-other.transform.position,after=before+step;before.y=after.y=0;
                    if(after.sqrMagnitude<before.sqrMagnitude && BattleMotion.Contact(transform.position+step,transform.rotation,other.transform.position,other.transform.rotation,out _))blocked=true;
                }
                if(!blocked)agent.Move(step);else drive=0;
                aimPoint=battle.MouseAim();
                if(focused && (PilotControls.Fire()) && !battle.PointerOverUI)TryFire();
            }
            else {agent.speed=speed*(Time.time<slowUntil?.4f:1);brain.Think(dt);}
            if(player && Time.time-lastHit>BattleRules.ShieldDelay)shield=Mathf.Min(maxShield,shield+maxShield*BattleRules.ShieldRate*dt);
        }
        // Bots and input request shots in Update; resolve them after suspension and aiming.
        public void ResetDeveloperMotion(){drive=turnSpeed=0;impactVelocity=Vector3.zero;shotRequested=false;chargeStarted=-1;chassis.ResetMotion();}
        public void TryFire(){shotRequested=true;}
        void FireRequested()
        {
            if(dead||Time.time<weaponDisabledUntil){chargeStarted=-1;return;}
            if(!battle.Running||Time.time<nextShot)return;
            // Aim cannot rotate instantly through the hull when the mouse is moved.
            Vector3 direction=aimPoint-Muzzle;
            if(Vector3.Angle(Vector3.ProjectOnPlane(turret.forward,Vector3.up),new Vector3(direction.x,0,direction.z))>12)return;
            if(ConceptSeries.WeaponBase(weaponName)=="Railgun")
            {
                if(chargeStarted<0){chargeStarted=Time.time;battle.ChargeSound(this);return;}
                if(Time.time-chargeStarted<BattleRules.RailCharge)return;
            }
            chargeStarted=-1;
            nextShot=Time.time+Mathf.Max(.1f,Reload*(player?1:new[]{2.8f,2.2f,1.5f}[battle.Difficulty])-(ConceptSeries.WeaponBase(weaponName)=="Railgun"?BattleRules.RailCharge:0));
            Kick();
            Vector3 origin=Muzzle;
            if(ConceptSeries.WeaponBase(weaponName)=="Twins")origin+=turret.right*((barrel++%2==0?-.22f:.22f));
            battle.Fire(this,(aimPoint-origin).normalized,player?Damage:Damage*new[]{.3f,.45f,.65f}[battle.Difficulty],origin);
        }
        public void Kick()
        {
            string gun=ConceptSeries.WeaponBase(weaponName);
            float impulse=gun=="Railgun"?.2f:gun=="Smoky"?.15f:gun=="Firebird"?.008f:.035f;
            recoil=Mathf.Min(.28f,recoil+impulse);recoilVelocity=0;
            if(chassis&&turret)chassis.Recoil(turret.forward,impulse);
        }
        void LateUpdate()
        {
            if(!turret)return;
            if(!networked && !dead && battle.Running)
            {
                Vector3 aim=aimPoint-turret.position;
                Vector3 up=turret.parent.up;
                Vector3 direction=Vector3.ProjectOnPlane(aim,up);
                if(direction.sqrMagnitude>.01f)turret.rotation=Quaternion.RotateTowards(turret.rotation,Quaternion.LookRotation(direction,up),BattleRules.TurretSpeed*Time.deltaTime);
                if(shotRequested)FireRequested();else chargeStarted=-1;
            }
            shotRequested=false;
            if(Time.deltaTime>0)recoil=Mathf.SmoothDamp(recoil,0,ref recoilVelocity,ConceptSeries.WeaponBase(weaponName)=="Railgun"?.18f:ConceptSeries.WeaponBase(weaponName)=="Smoky"?.14f:.09f,Mathf.Infinity,Time.deltaTime);
            turret.localPosition=mountPosition-turret.parent.InverseTransformDirection(turret.forward)*recoil*PilotControls.Motion;
            if(displayTurret)
            {
                displayTurret.rotation=turret.rotation;
                displayTurret.localPosition=displayMount-displayTurret.localRotation*Vector3.forward*recoil*PilotControls.Motion;
            }
        }
        bool playerHitHull;
        public void TakeDamage(float damage,BattleTank source=null)
        {
            if(dead || !battle.Running || Time.time<spawnProtectionUntil || module && module.Invincible)return;
            damage*=module&&!networked?module.DamageReduction:1;damage*=Time.time<fieldUntil?.65f:1;
            lastHit=Time.time;float absorbed=Mathf.Min(shield,damage);shield-=absorbed;health=Mathf.Max(0,health-(damage-absorbed));
            if(source && source.player && damage>absorbed)playerHitHull=true;
            if(player)battle.PlayerDamaged(damage);
            if(health<=0)
            {
                if(playerHitHull && source && !source.player)battle.assists++;
                dead=true;agent.isStopped=true;agent.enabled=false;GetComponent<Collider>().enabled=false;
                foreach(var r in armor){r.GetPropertyBlock(properties);properties.SetColor("_PaintColor",new Color(.12f,.12f,.12f));properties.SetFloat("_isSkin",0);r.SetPropertyBlock(properties);}
                battle.TankDestroyed(this);
            }
        }
        public void Impact(Vector3 direction,float strength)
        {
            if(networked || dead || module && module.Invincible)return;direction.y=0;
            impactVelocity=Vector3.ClampMagnitude(impactVelocity+direction.normalized*(strength/Mass),3);
        }
    }
}
