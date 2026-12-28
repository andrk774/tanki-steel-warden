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
        float drive, turnSpeed, driftSpeed;
        bool shotRequested;
        Vector3 impactVelocity;
        float chargeStarted=-1;
        int barrel;
        internal int NextSide=>ConceptSeries.WeaponBase(weaponName)=="Twins"?(barrel%2==0?-1:1):0;
        internal Vector3 NextOrigin=>Muzzle+turret.right*(NextSide*.22f);
        internal bool Blocked(Vector3 origin,out Vector3 contact)
        {
            Vector3 pivot=turret.position-LandingOffset, delta=origin-pivot;
            int mask=1<<SandboxBattle.WorldLayer;
            float radius=NextSide==0?0:BattleRules.ProjectileRadius;
            contact=pivot;
            if(radius>0 && Physics.CheckSphere(pivot,radius,mask,QueryTriggerInteraction.Ignore))return true;
            RaycastHit hit;
            bool blocked=radius>0
                ?Physics.SphereCast(pivot,radius,delta.normalized,out hit,delta.magnitude,mask,QueryTriggerInteraction.Ignore)
                :Physics.Linecast(pivot,origin,out hit,mask,QueryTriggerInteraction.Ignore);
            if(blocked)contact=hit.point;
            return blocked;
        }
        public float Mass {get;private set;}=1;
        public float networkCharge;
        public float ChargeProgress=>networked?Mathf.Clamp01(networkCharge):chargeStarted<0?0:Mathf.Clamp01((Time.time-chargeStarted)/BattleRules.RailCharge);
        public string Tactic=>brain?brain.Tactic:"Player";
        BarrelMotion gunMotion;
        BattleBrain brain;
        public int team;
        public BattleChassis chassis;
        public BattleModule module;
        readonly Collider[] contacts=new Collider[16];
        Renderer[] armor;
        internal WardenStyle Finish {get;private set;}
        string replicaLivery;
        LineRenderer replicaAura;
        int replicaAuraSkin;

        internal void SyncLivery(string digits,int aura,BattleEffects effects)
        {
            if(replicaLivery!=digits){
                replicaLivery=digits;
                var next=WardenStyle.FromLivery(digits);
                // An update may arrive after spawn or while the distant LOD is active.
                // Preserve damage, shield and recoil properties on every renderer.
                bool bodyChanged=next.body!=Finish.body,gunChanged=next.tower!=Finish.tower;
                Finish=next;
                if(bodyChanged||gunChanged){
                    var topPart=TitanTop;
                    foreach(var r in armor){
                        if(!r)continue;
                        bool top=r.transform.IsChildOf(topPart);
                        if(!(top?gunChanged:bodyChanged))continue;
                        r.GetPropertyBlock(properties);
                        next.Apply(r,top,properties);
                        r.SetPropertyBlock(properties);
                    }
                }
            }
            // The spectated pilot already has a BattleModule with authoritative timers.
            if(module)return;
            int skin=!dead&&aura>0&&aura<=15?Finish.ModuleSkin(aura-1):0;
            if(skin==replicaAuraSkin)return;
            replicaAuraSkin=skin;
            if(skin==0){if(replicaAura)replicaAura.enabled=false;return;}
            if(!replicaAura){
                replicaAura=effects.CreateGuard(transform);
                replicaAura.name="Remote module aura";
                replicaAura.transform.localPosition=Vector3.up*1.2f;
                replicaAura.startWidth=.14f;replicaAura.endWidth=.045f;
            }
            replicaAura.startColor=WardenStyle.Accent(skin);
            replicaAura.endColor=WardenStyle.Plate(skin);
            replicaAura.enabled=true;
        }
        MaterialPropertyBlock properties;
        // The landing animation offsets the visual hierarchy, never the shot or aim pivot.
        Vector3 LandingOffset => chassis ? chassis.LandingOffset : Vector3.zero;
        public Vector3 Muzzle => turret.TransformPoint(muzzleLocal)-LandingOffset;
        Transform displayTurret, displayTip;
        internal Transform TitanTop => displayTurret ? displayTurret : turret;
        Vector3 displayMount;
        BarrelStroke displayStroke;
        internal float networkPitch;
        float elevation, visualDepression=12;
        Transform hatch;
        Vector3 hatchRest,hatchHinge;
        RideSpring hatchSpring;
        Vector3 visualTip;
        public Vector3 EffectMuzzle => gunMotion!=null && gunMotion.Articulated
            ?gunMotion.Tip(visualTip):displayTip?displayTip.position:turret.TransformPoint(muzzleLocal);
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
            var dimensions=LocalBounds(hull);
            var mount=hull.GetComponentsInChildren<Transform>(true).FirstOrDefault(t=>t.name=="mount" || t.name=="mount_point");
            turret=Instantiate(gunAsset,hull).transform;turret.position=mount?mount.position:hull.position+Vector3.up;
            turret.localRotation=Quaternion.identity;
            var gunBounds=new Bounds();bool first=true;
            foreach(var mf in turret.GetComponentsInChildren<MeshFilter>())
                foreach(var p in mf.sharedMesh.vertices)
                {var local=turret.InverseTransformPoint(mf.transform.TransformPoint(p));if(first){gunBounds=new Bounds(local,Vector3.zero);first=false;}else gunBounds.Encapsulate(local);}
            muzzleLocal=new Vector3(0,gunBounds.center.y,gunBounds.max.z+.12f);
            var muzzlePoint=turret.GetComponentsInChildren<Transform>().FirstOrDefault(t=>t.name=="muzzle_point");
            if(muzzlePoint)muzzleLocal=turret.InverseTransformPoint(muzzlePoint.position);
            var style=isPlayer&&!owner.SpectatingLivery ? WardenStyle.Active.ForParts(hullName,gunName) : WardenStyle.Factory;
            Finish=style;
            var bodyModel=owner.IsTrial?null:WorkshopModels.Load(style.bodyModel,"Hull");
            var gunModel=owner.IsTrial?null:WorkshopModels.Load(style.towerModel,"Turret");
            if(bodyModel || gunModel)
            {
                // Keep the equipped pivot, muzzle, scale and recoil for aim and hit tests.
                // The cosmetic rig follows that pivot independently on the suspension.
                var oldHull=hull;
                var mountPosition=visual.InverseTransformPoint(turret.position);
                turret=new GameObject("Weapon pivot").transform;
                turret.SetParent(visual,false);
                turret.localPosition=mountPosition;
                turret.localScale=Vector3.Scale(oldHull.localScale,gunAsset.transform.localScale);
                oldHull.gameObject.SetActive(false);
                Destroy(oldHull.gameObject);
                hull=Instantiate(bodyModel?bodyModel:hullAsset,visual).transform;
                hull.localPosition=Vector3.zero;hull.localRotation=Quaternion.identity;
                var bounds=BoundsOf(hull);
                hull.localScale*=4.7f/Mathf.Max(bounds.size.x,bounds.size.z);
                hull.position+=Vector3.up*(transform.position.y-BoundsOf(hull).min.y);
                dimensions=LocalBounds(hull);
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
            visualTip=displayTip?topPart.InverseTransformPoint(displayTip.position):muzzleLocal;
            bool fitted=!bodyModel && WardenModels.FitHull(hull,hullName,topPart);
            bool fittedGun=!gunModel && WardenModels.FitGun(topPart,gunName);
            visualDepression=fitted && fittedGun ? WardenModels.Depression(hullName,gunName) : 12;
            gunMotion=new BarrelMotion(owner,topPart,gunName,gunModel!=null,visualTip);
            hatch=topPart.Find("Roof hatch");
            if(hatch)
            {
                hatchRest=hatch.localPosition;
                hatchHinge=hatchRest-Vector3.forward*(.5f*hatch.localScale.z);
            }
            RareCosmetics.Apply(hull,topPart,baseSkin);
            if(!bodyModel && !fitted)BorealTrim.Fit(hull, hullName, false);
            if(!gunModel && !fittedGun)BorealTrim.Fit(topPart, gunName, true);
            armor=visual.GetComponentsInChildren<Renderer>();
            chargeParts=armor.Where(r=>r.name=="Warden turret"||r.name=="Cannon barrel").ToArray();
            fittings=armor.Where(r=>r is MeshRenderer && r.bounds.size.sqrMagnitude<(PilotControls.Compact?.72f:.32f)).ToArray();properties=new MaterialPropertyBlock();
            foreach(var r in armor)
            {
                bool top=r.transform.IsChildOf(topPart);
                skin=top?topSkin:baseSkin;
                r.GetPropertyBlock(properties);properties.SetFloat("_isSkin",skin?1:0);properties.SetFloat("_Smoothness",.58f);properties.SetFloat("_LightStrength",1.25f);
                if(skin)properties.SetTexture("_Skin",skin.skinTexture);
                BorealFinish.Apply(r,hull,topPart,skin,properties);
                style.Apply(r,top,properties);
                if(!player)properties.SetColor("_PaintColor",new Color(.77f,.87f,.82f));
                else if(SandboxBattle.FrostPaint){
                    properties.SetColor("_PaintColor",top?new Color(.53f,.84f,1):new Color(.88f,.97f,1));
                    properties.SetFloat("_Smoothness",.82f);
                }
                r.SetPropertyBlock(properties);
            }
            var box=gameObject.AddComponent<BoxCollider>();box.center=new Vector3(0,1.1f,0);box.size=new Vector3(3.2f,2.2f,4.6f);
            gameObject.layer=SandboxBattle.TankLayer;
            agent=gameObject.AddComponent<NavMeshAgent>();agent.radius=2.3f;agent.height=3;agent.baseOffset=0;
            agent.speed=speed;agent.acceleration=10;agent.angularSpeed=95;agent.stoppingDistance=1;
            agent.updateRotation=false;agent.autoBraking=true;
            agent.obstacleAvoidanceType=player?ObstacleAvoidanceType.NoObstacleAvoidance:ObstacleAvoidanceType.HighQualityObstacleAvoidance;
            agent.avoidancePriority=player?10:50;
            chassis=gameObject.AddComponent<BattleChassis>();chassis.Configure(this,visual,hull,dimensions,hullName,bodyModel!=null);
            gameObject.AddComponent<BattleEngineAudio>().Configure(this);
            gameObject.AddComponent<BattleDust>();
            if(!player)brain=gameObject.AddComponent<BattleBrain>();
            nextShot=Time.time+(player?0:4);aimPoint=Target+transform.forward*30;
            Debug.Log("SANDBOX_TANK: "+(player?"player":"bot")+"; "+hullName+" / "+gunName+"; native=True");
        }
        static Bounds LocalBounds(Transform root)
        {
            var bounds=new Bounds();
            foreach(var mf in root.GetComponentsInChildren<MeshFilter>())
            {
                if(!mf.sharedMesh)continue;
                var box=mf.sharedMesh.bounds;
                var matrix=root.worldToLocalMatrix*mf.transform.localToWorldMatrix;
                for(int i=0;i<8;i++)
                    bounds.Encapsulate(matrix.MultiplyPoint3x4(box.center+Vector3.Scale(box.extents,
                        new Vector3((i&1)==0?-1:1,(i&2)==0?-1:1,(i&4)==0?-1:1))));
            }
            return bounds;
        }
        static Bounds BoundsOf(Transform root)
        {var rs=root.GetComponentsInChildren<Renderer>();var b=rs[0].bounds;foreach(var r in rs)b.Encapsulate(r.bounds);return b;}

        void Update()
        {
            if(networked || dead || !battle || !agent)return;
            if(player && battle.LabFreeMotion)
            {
                if(battle.Running){AimPlayer(AdminProfileSync.InputFocused);RegenerateShield();}
                else shotRequested=false;
                return;
            }
            if(!agent.enabled || !agent.isOnNavMesh)return;
            engineFault=Time.time<engineEnd;trackFault=Time.time<trackEnd;
            if(!player){agent.speed=speed*(engineFault?.68f:1);agent.angularSpeed=trackFault?52:95;}
            agent.isStopped=!battle.Running || player;
            if(!battle.Running){driftSpeed=drive=turnSpeed=0;shotRequested=false;return;}
            float dt=Time.deltaTime;
            if(impactVelocity.sqrMagnitude>.001f){float step=Mathf.Min(dt,impactVelocity.magnitude/6);
                BattleMotion.Push(this,impactVelocity.normalized*(impactVelocity.magnitude-3*step)*step);
                impactVelocity=Vector3.MoveTowards(impactVelocity,Vector3.zero,step*6);}
            if(player)
            {
                bool focused=AdminProfileSync.InputFocused && !battle.RelayWaiting;
                float input=focused?PilotControls.Axis(true):0,turn=focused?PilotControls.Axis(false):0;
                bool braking=input!=0 && Mathf.Sign(input)!=Mathf.Sign(drive) && Mathf.Abs(drive)>.1f;
                float slope=Vector3.Dot(transform.forward,chassis.GroundNormal);
                float slopeFactor=Mathf.Clamp(1+slope*Mathf.Sign(input)*.65f,.65f,1.12f);
                float target=input*(Time.time<engineEnd?.68f:1)*speed*RunningGear.TurnLoad(turnSpeed,BattleRules.TurnSlow/Mathf.Sqrt(Mass))*(Time.time<slowUntil?.4f:1)*(module?module.SpeedMultiplier:1)*(input<0?BattleRules.Reverse:1)*slopeFactor;
                float dx=transform.right.x*1.25f,xPos=transform.position.x;
                float left=battle.GroundGrip(xPos-dx),right=battle.GroundGrip(xPos+dx);
                float surface=(left+right)*.5f;
                float grip=BattleMotion.Grip(chassis.GroundNormal)*surface;
                // Share the traction budget between steering and propulsion. Braking
                // reaches zero before reverse torque is applied on the next step.
                float lateral=Mathf.Clamp01(Mathf.Abs(turnSpeed*drive)*Mathf.Deg2Rad/9.81f);
                float traction=grip*Mathf.Sqrt(1-.36f*lateral*lateral);
                float rate=braking?BattleRules.Braking:input==0?BattleRules.Coasting:BattleRules.Acceleration;
                float grade=Mathf.Clamp(slope*Mathf.Sign(drive),-.35f,.35f);
                float resistance=braking||input==0?1-grade*.8f:1;
                drive=Mathf.MoveTowards(drive,braking?0:target,dt*rate*resistance*traction/Mathf.Sqrt(Mass));
                float steerLimit=(Time.time<trackEnd?.55f:1)*Mathf.Lerp(BattleRules.TurnSlow,BattleRules.TurnFast,Mathf.Abs(drive)/speed)/Mathf.Sqrt(Mass);
                turnSpeed=Mathf.MoveTowards(turnSpeed,turn*steerLimit+(left-right)*drive*3,dt*(turn==0?BattleRules.TurnBraking:BattleRules.TurnAcceleration)*grip/Mathf.Sqrt(Mass));
                transform.Rotate(0,turnSpeed*dt,0,Space.World);
                float skid=Mathf.Clamp(-turnSpeed*Mathf.Deg2Rad*drive*(1-surface)*.52f,-2.8f,2.8f);
                driftSpeed=Mathf.Lerp(driftSpeed,skid,1-Mathf.Exp(-(3+6*surface)*dt));
                Vector3 step=(transform.forward*drive+transform.right*driftSpeed)*dt;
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
                if(!blocked)agent.Move(step);else driftSpeed=drive=0;
                AimPlayer(focused);
            }
            else {agent.speed=speed*(Time.time<slowUntil?.4f:1);brain.Think(dt);}
            if(player)RegenerateShield();
        }
        void AimPlayer(bool focused)
        {
            aimPoint=battle.LabAim(battle.MouseAim());
            if(focused && PilotControls.Fire() && !battle.PointerOverUI)TryFire();
        }
        void RegenerateShield()
        {
            if(Time.time-lastHit>BattleRules.ShieldDelay)shield=Mathf.Min(maxShield,shield+maxShield*BattleRules.ShieldRate*Time.deltaTime);
        }
        // Bots and input request shots in Update; resolve them after suspension and aiming.
        public void ResetDeveloperMotion(){driftSpeed=drive=turnSpeed=0;impactVelocity=Vector3.zero;shotRequested=false;chargeStarted=-1;chassis.ResetMotion();}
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
            int side=NextSide;
            Vector3 origin=NextOrigin;
            if(side!=0)barrel++;
            Kick(side);
            battle.Fire(this,(aimPoint-origin).normalized,player?Damage:Damage*new[]{.3f,.45f,.65f}[battle.Difficulty],origin);
        }
        internal Vector3 FlashOrigin(Vector3 origin)=>gunMotion!=null?gunMotion.FlashOrigin(origin):origin;
        public void Kick(int side=0)
        {
            string gun=ConceptSeries.WeaponBase(weaponName);
            float impulse=gun=="Railgun"?.2f:gun=="Smoky"?.15f:gun=="Firebird"?.008f:.035f;
            if(displayTurret && !gunMotion.Articulated)displayStroke.Start(impulse);
            gunMotion?.Kick(side);
            if(chassis&&turret)chassis.Recoil(turret.forward,gun=="Railgun"?impulse*1.32f:impulse);
        }
        internal bool localSight;
        internal float contactUntil;
        internal Vector3 contactPoint;
        WardenTracks[] distantBelts;
        internal bool engineFault,trackFault,turretJammed;
        Renderer[] fittings;
        Forge27[] forgeSlots;
        float nextDetail;
        bool simplified,remote28;
        void CameraDetail()
        {
            if(!battle||Time.time<nextDetail)return;
            if(player){
                nextDetail=Time.time+.36f;
                if(forgeSlots==null)forgeSlots=GetComponentsInChildren<Forge27>();
                bool economy=PilotControls.Compact && PilotControls.Busy;
                foreach(var part in forgeSlots)if(part)part.Detail(economy);
                return;
            }
            nextDetail=Time.time+(PilotControls.Busy?.36f:.27f);
            bool compact=PilotControls.Compact||BrowserGraphics.Level==0;
            float range=PilotControls.Busy?6.5f:compact?10:44;
            float d2=battle.ViewDistanceSquared(transform.position);
            float edge=range+(simplified?-2:2);
            bool reduce=d2>edge*edge;
            float farEdge=range*2.15f+(remote28?-5:5);
            bool remote=d2>farEdge*farEdge;
            if(reduce==simplified&&remote28==remote)return;
            remote28=remote;
            simplified=reduce;
            if(forgeSlots==null)forgeSlots=GetComponentsInChildren<Forge27>();
            foreach(var part in forgeSlots)if(part)part.Detail(reduce,remote);
            foreach(var r in fittings)if(r)r.forceRenderingOff=reduce;
            if(distantBelts==null)distantBelts=GetComponentsInChildren<WardenTracks>();
            foreach(var belt in distantBelts)if(belt)belt.Distant(reduce);
        }
        internal void IronArmor(bool heavy){
            if(heavy){transform.localScale=Vector3.one*1.54f;Forge27.Boss(turret);}
            var plates=new FieldArt.Parts();
            var accent=heavy?new Color(1,.14f,.02f,1):new Color(.1f,1,.62f,1);
            for(int i=-1;i<=1;i+=2){
                for(int j=-2;j<=2;j++){
                    var p=new Vector3(i*1.55f,1.02f,j*.8f);
                    plates.Box(p,new Vector3(.23f,.74f,.73f),FieldArt.Steel);
                    plates.Box(p+Vector3.right*i*.13f,new Vector3(.04f,.13f,.7f),accent);
                }
                plates.Box(new Vector3(i*1.17f,1.62f,-1.74f),new Vector3(.48f,1.24f,.54f),FieldArt.Ink);
                plates.Box(new Vector3(i*1.17f,2.22f,-1.74f),new Vector3(.5f,.15f,.56f),accent);
            }
            if(!heavy){
                plates.Box(new Vector3(0,1,-2.35f),new Vector3(1.2f,.28f,.08f),accent);
                plates.Box(new Vector3(0,1,-2.35f),new Vector3(.28f,1.2f,.08f),accent);
            }
            plates.Build(transform,"Iron skirts");
        }
        internal int glances;
        float engineEnd,trackEnd;
        bool launched;
        Vector3 seated;Quaternion seatedRotation;
        float airTime;
        readonly Transform[] dents=new Transform[4];
        int nextDent;
        internal void Scar(float yaw){
            if(simplified)return;
            int j=nextDent++%(BrowserGraphics.Level==0?1:dents.Length);
            if(!dents[j]){
                var o=GameObject.CreatePrimitive(PrimitiveType.Sphere);
                var c=o.GetComponent<Collider>();c.enabled=false;Destroy(c);
                o.GetComponent<Renderer>().sharedMaterial=battle.TrackInk;
                o.GetComponent<Renderer>().shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                var tint=new MaterialPropertyBlock();tint.SetColor("_Color",new Color(.065f,.04f,.02f,.97f));
                o.GetComponent<Renderer>().SetPropertyBlock(tint);
                var rim=GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                var rc=rim.GetComponent<Collider>();rc.enabled=false;Destroy(rc);
                rim.transform.SetParent(o.transform,false);
                rim.transform.localRotation=Quaternion.Euler(90,0,0);
                rim.transform.localScale=new Vector3(1.21f,.12f,1.18f);
                var rr=rim.GetComponent<Renderer>();
                rr.sharedMaterial=battle.TrackInk;
                rr.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                tint.SetColor("_Color",new Color(.48f,.29f,.145f,.93f));
                rr.SetPropertyBlock(tint);
                var soot=GameObject.CreatePrimitive(PrimitiveType.Quad);
                var solid=soot.GetComponent<Collider>();solid.enabled=false;Destroy(solid);
                soot.transform.SetParent(o.transform,false);
                var ink=soot.GetComponent<Renderer>();ink.sharedMaterial=battle.TrackInk;
                ink.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                tint.SetColor("_Color",new Color(.034f,.026f,.019f,.58f));ink.SetPropertyBlock(tint);
                soot.transform.localScale=new Vector3(1.83f,2.35f,1);
                dents[j]=o.transform;dents[j].SetParent(transform,false);
            }
            var dir=new Vector3(Mathf.Sin(yaw),0,Mathf.Cos(yaw));
            var local=transform.InverseTransformDirection(dir);
            bool side=Mathf.Abs(local.x)>Mathf.Abs(local.z)*.68f;
            var d=dents[j];d.gameObject.SetActive(true);
            d.localPosition=side?new Vector3(Mathf.Sign(local.x)*1.41f,.82f+j*.06f,local.z*1.86f)
                :new Vector3(local.x*1.88f,.86f+j*.05f,Mathf.Sign(local.z)*2.17f);
            d.localRotation=Quaternion.Euler(0,side?90:0,37*j);
            d.localScale=new Vector3(.34f,.25f,.12f);
            float face=side?Mathf.Sign(local.x):Mathf.Sign(local.z);
            d.GetChild(0).localPosition=Vector3.forward*face*.14f;
            d.GetChild(1).localPosition=Vector3.forward*face*.08f;
            d.GetChild(1).localRotation=Quaternion.Euler(0,face>0?180:0,15*j);
        }
        void ThrowTurret(){
            var top=displayTurret?displayTurret:turret;
            if(!dead){
                if(launched){
                    top.localPosition=seated;if(displayTurret||!networked)top.localRotation=seatedRotation;
                    foreach(var d in dents)if(d)d.gameObject.SetActive(false);
                    launched=false;engineEnd=trackEnd=0;
                }
                return;
            }
            if(!launched){
                launched=true;seated=top.localPosition;seatedRotation=top.localRotation;airTime=0;
            }
            airTime=Mathf.Min(2.11f,airTime+Time.deltaTime);
            float t=airTime;
            // First ground contact, followed by a damped rebound.

            var offset=new Vector3(1.72f*t,8.1f*t-4.905f*t*t,-.82f*t)*PilotControls.Motion;
            float contact=Mathf.Max(0,t-1.76f);
            offset.y=Mathf.Max(-.94f,offset.y)+Mathf.Max(0,contact*(1.63f-4.905f*contact))*PilotControls.Motion;
            offset.x-=1.25f*contact*PilotControls.Motion;
            t-=contact*.78f;
            top.localPosition=seated+top.parent.InverseTransformVector(transform.TransformDirection(offset));
            top.localRotation=seatedRotation*Quaternion.Euler(83*t*PilotControls.Motion,152*t*PilotControls.Motion,32*t*PilotControls.Motion);
        }
        bool wreck;
        int wearStep=-1, lastCharge=-1;
        Renderer[] chargeParts;
        static readonly int ChargeId=Shader.PropertyToID("_Charge36");
        internal float serverCharge=1;
        void Signals()
        {
            if(!player || chargeParts==null)return;
            float progress=networked?serverCharge:1-(nextShot-Time.time)/Mathf.Max(.01f,Reload);
            int stage=dead?0:Mathf.Clamp(Mathf.FloorToInt(3*progress),0,3);
            if(lastCharge==stage)return;
            lastCharge=stage;
            foreach(var part in chargeParts){
                if(!part)continue;
                part.GetPropertyBlock(properties);
                properties.SetFloat(ChargeId,stage);
                part.SetPropertyBlock(properties);
            }
        }
        static readonly int WearId=Shader.PropertyToID("_BattleWear");
        float lastGlow;
        LineRenderer guard;
        static readonly int WreckId=Shader.PropertyToID("_Wreck"),ShieldId=Shader.PropertyToID("_SpawnShield");
        void UpdateFinish()
        {
            float remaining=dead?0:Mathf.Max(0,spawnProtectionUntil-Time.time);
            float glow=Mathf.Clamp01(remaining*.5f);
            if(!player&&simplified)glow=Mathf.Ceil(glow*8)*.125f;
            if(remaining>0)
            {
                if(!guard)guard=battle.GetComponent<BattleEffects>().CreateGuard(transform);
                guard.enabled=true;
                guard.transform.localPosition=Vector3.up*(.12f+2.6f*(1-glow));
                guard.startColor=guard.endColor=new Color(.2f,.85f,1,Mathf.Clamp01(remaining*3));
            }
            else if(guard)guard.enabled=false;
            int wear=Mathf.RoundToInt(Mathf.Clamp01(1-health/Mathf.Max(1,maxHealth))*16);
            if(wear==wearStep && wreck==dead && Mathf.Approximately(lastGlow,glow))return;
            wearStep=wear;
            wreck=dead;lastGlow=glow;
            foreach(var part in armor)
            {
                if(!part)continue;
                part.GetPropertyBlock(properties);
                properties.SetFloat(WearId,wear/16f);
                properties.SetFloat(WreckId,dead?1:0);
                properties.SetFloat(ShieldId,glow);
                part.SetPropertyBlock(properties);
            }
        }
        internal void ResetWeaponMotion()
        {
            elevation=0;displayStroke=default;
            gunMotion?.Update(0,true,0);
            if(displayTurret){displayTurret.localPosition=displayMount;displayTurret.rotation=turret.rotation;}
        }

        void LateUpdate()
        {
            if(!turret)return;
            CameraDetail();ThrowTurret();UpdateFinish();Signals();
            if(!networked && !dead && battle.Running)
            {
                Vector3 aim=aimPoint-(turret.position-LandingOffset);
                Vector3 up=turret.parent.up;
                Vector3 direction=Vector3.ProjectOnPlane(aim,up);
                if(direction.sqrMagnitude>.01f)turret.rotation=Quaternion.RotateTowards(turret.rotation,Quaternion.LookRotation(direction,up),BattleRules.TurretSpeed*Time.deltaTime);
                if(shotRequested)FireRequested();else chargeStarted=-1;
            }
            shotRequested=false;
            if(hatch)
            {
                // The rear hinge stays attached when the blast pushes the lid up.
                if(!dead)hatchSpring=default;
                float angle=hatchSpring.Step(dead?-68*PilotControls.Motion:0,18,Time.deltaTime);
                hatch.localRotation=Quaternion.Euler(angle,0,0);
                hatch.localPosition=hatchHinge+hatch.localRotation*(hatchRest-hatchHinge);
            }
            if(dead)return;
            // Only visual parts pitch. The gameplay muzzle and collision pivot stay fixed.
            Vector3 aimLocal=turret.InverseTransformDirection(aimPoint-Muzzle);
            float target=networked?-networkPitch*Mathf.Rad2Deg:
                -Mathf.Atan2(aimLocal.y,Mathf.Max(1,new Vector2(aimLocal.x,aimLocal.z).magnitude))*Mathf.Rad2Deg;
            elevation=Mathf.MoveTowards(elevation,Mathf.Clamp(target,-22,visualDepression),70*Time.deltaTime);
            if(displayTurret)
            {
                displayTurret.rotation=turret.rotation;
                if(!gunMotion.Articulated)displayTurret.localRotation*=Quaternion.Euler(elevation,0,0);
                float recoil=displayStroke.Step(Time.deltaTime,.14f)*PilotControls.Motion;
                displayTurret.localPosition=displayMount-displayTurret.localRotation*Vector3.forward*recoil;
            }
            gunMotion.Update(Time.deltaTime,false,elevation);
        }
        bool playerHitHull;
        public void TakeDamage(float damage,BattleTank source=null)
        {
            if(dead || !battle.Running || Time.time<spawnProtectionUntil || module && module.Invincible)return;
            damage*=module&&!networked?module.DamageReduction:1;damage*=Time.time<fieldUntil?.65f:1;
            lastHit=Time.time;float absorbed=Mathf.Min(shield,damage);shield-=absorbed;health=Mathf.Max(0,health-(damage-absorbed));
            if(!networked && source && damage>absorbed){
                Vector3 hitDir=(source.transform.position-transform.position).normalized;
                Scar(Mathf.Atan2(hitDir.x,hitDir.z));
                float fore=Vector3.Dot(hitDir,transform.forward);
                if(fore<-.65f)engineEnd=Time.time+3;
                else if(Mathf.Abs(fore)<.65f)trackEnd=Time.time+2.4f;
            }
            if(source && source.player && damage>absorbed)playerHitHull=true;
            if(player)battle.PlayerDamaged(damage,source?source.transform.position-transform.position:Vector3.zero);
            if(health<=0)
            {
                if(playerHitHull && source && !source.player)battle.assists++;
                dead=true;if(agent.enabled&&agent.isOnNavMesh)agent.isStopped=true;agent.enabled=false;GetComponent<Collider>().enabled=false;
                battle.TankDestroyed(this);
            }
        }
        public void Impact(Vector3 direction,float strength)
        {
            if(networked || dead || Time.time<spawnProtectionUntil || module && module.Invincible)return;direction.y=0;
            impactVelocity=Vector3.ClampMagnitude(impactVelocity+direction.normalized*(strength/Mass),3);
        }
    }
}
