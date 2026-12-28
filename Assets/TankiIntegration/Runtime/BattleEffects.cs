using UnityEngine;

namespace TankiIntegration
{
    // Fixed pools bound allocations during long battles. No assets are created per shot.
    public sealed class BattleEffects : MonoBehaviour
    {
        // Cosmetic shrapnel shares a fixed budget across simultaneous kills.
        sealed class Fragment
        {
            public Transform part;
            public Vector3 velocity,spin;
            public float life;
            public bool bounced;
        }
        readonly Fragment[] fragments=new Fragment[24];
        int nextFragment;
        void PrepareFragments()
        {
            for(int i=0;i<fragments.Length;i++){
                var model=new FieldArt.Parts();
                float w=.19f+.064f*(i%5);
                model.Box(Vector3.zero,new Vector3(w,.058f,w*.63f),FieldArt.Steel);
                model.Box(new Vector3(.06f,.036f,0),new Vector3(.044f,.024f,w*.6f),FieldArt.Amber);
                var t=model.Build(transform,"Broken armour");
                t.gameObject.SetActive(false);
                fragments[i]=new Fragment{part=t};
            }
        }
        void Eject(Vector3 p)
        {
            if(fragments[0]==null||PilotControls.Motion<=0)return;
            for(int i=0;i<(PilotControls.Busy?4:8);i++){
                var f=fragments[nextFragment++%fragments.Length];
                float angle=i*137.5f+Time.time*35;
                var q=Quaternion.Euler(0,angle,0);
                f.part.SetPositionAndRotation(p+Vector3.up*.35f,q);
                f.part.localScale=Vector3.one;
                f.velocity=q*Vector3.forward*(2.1f+i*.52f)+Vector3.up*(4+i%4);
                f.spin=new Vector3(140+i*37,52,340-i*16);
                f.bounced=false;f.life=2.8f;
                f.part.gameObject.SetActive(true);
            }
        }
        void MoveFragments(float dt)
        {
            if(dt<=0 || fragments[0]==null)return;
            foreach(var f in fragments){
                if(f.life<=0)continue;
                f.life-=dt;
                if(f.life<=0){f.part.gameObject.SetActive(false);continue;}
                var t=f.part;
                t.localScale=Vector3.one*Mathf.Clamp01(f.life*3);
                if(f.velocity==Vector3.zero)continue;
                Vector3 delta=f.velocity*dt+Vector3.down*(4.905f*dt*dt);
                f.velocity+=Vector3.down*(9.81f*dt);
                if(Physics.Raycast(t.position,delta.normalized,out var hit,delta.magnitude+.035f,
                    1<<SandboxBattle.WorldLayer,QueryTriggerInteraction.Ignore)){
                    t.position=hit.point+hit.normal*.045f;
                    if(f.bounced){
                        f.velocity=Vector3.zero;
                        t.up=hit.normal;
                        continue;
                    }
                    f.velocity=Vector3.Reflect(f.velocity,hit.normal)*.32f;
                    f.spin*=.37f;f.bounced=true;
                }else t.position+=delta;
                t.Rotate(f.spin*dt);
            }
        }
        sealed class Puff {public Transform t;public Renderer r;public Vector3 velocity;public Color color;public float age,life,size,growth,gravity;public bool smoke,flame,localMuzzle;}
        sealed class Blast {public SpriteRenderer plume;public bool cheap;public LineRenderer ring;public Light light;public float age=10;public Vector3 p;}
        readonly Blast[] blasts=new Blast[4];int nextBlast;
        sealed class Beam {public Vector3 start,end;public bool rail;public LineRenderer line;public float age,life,width;public Color color;}
        readonly Puff[] puffs=new Puff[128];readonly Beam[] beams=new Beam[32];
        readonly AudioSource[] voices=new AudioSource[16];
        readonly float[] voiceVolumes=new float[16];
        readonly int[] voicePriorities=new int[16];
        readonly AudioClip[] clips=new AudioClip[6];
        readonly bool[] generated=new bool[6];
        BattleAudioBank audioBank;float nextImpactSound,nextHitMarker;
        bool soundsStopped;
        float lastWeapons=-1;
        readonly MaterialPropertyBlock block=new MaterialPropertyBlock();
        Material material,beamMaterial,rollingSmoke,fireCore;Texture2D softParticle;int nextPuff,nextBeam,nextVoice;SandboxBattle battle;
        static readonly string[] guns={"Smoky","Twins","Railgun","Firebird","M65 Vulcan","Explosion"};
        sealed class Scar {public Renderer renderer; public float life;}
        readonly Scar[] scars=new Scar[24];
        int scarIndex;
        float nextScar;
        Camera view;
        Vector3 impulse;
        Quaternion stable;
        Camera displaced;
        void OnEnable(){Camera.onPreCull+=Kick;Camera.onPostRender+=Restore;}
        static readonly int SteelFlash=Shader.PropertyToID("_SteelFlash");
        float afterglow;
        Vector3 flashAt;
        void OnDisable(){
            Shader.SetGlobalVector(SteelFlash,Vector4.zero);
            Camera.onPreCull-=Kick;Camera.onPostRender-=Restore;
            if(displaced)Restore(displaced);
            impulse=Vector3.zero;
        }
        void Kick(Camera cam){
            if(!view||view!=cam||displaced||battle.EffectsPaused||impulse.sqrMagnitude<.00001f)return;
            stable=cam.transform.rotation;
            displaced=cam;
            cam.transform.localRotation*=Quaternion.Euler(impulse*Mathf.Clamp01(PilotControls.Motion));
        }
        void Restore(Camera cam){
            if(cam!=displaced)return;
            cam.transform.rotation=stable;displaced=null;
        }
        // One procedural atlas shared by all four distant explosion slots.
        readonly Sprite[] frames=new Sprite[16];
        Texture2D atlas;
        void Bake(){
            atlas=new Texture2D(192,192,TextureFormat.RGBA32,false);
            var baked=Resources.Load<TextAsset>("ImpactSmoke");
            atlas.LoadRawTextureData(baked.bytes);
            atlas.Apply(false,false);
            for(int k=0;k<16;k++)frames[k]=Sprite.Create(atlas,new Rect(k%4*48,k/4*48,48,48),Vector2.one*.5f,48,0,SpriteMeshType.FullRect);
        }
        Light muzzleLight;
        float muzzleTime;
        void Stamp(Vector3 p,Vector3 direction,float diameter)
        {
            if(scars[0]==null||BrowserGraphics.Level==0||(diameter<3 && Time.time<nextScar)||direction.sqrMagnitude<.1f)return;
            if(!Physics.Raycast(p-direction*.55f,direction,out var hit,.85f,1<<SandboxBattle.WorldLayer))return;
            nextScar=Time.time+.06f;
            var scar=scars[scarIndex++%scars.Length];scar.life=diameter>=3?18:12;
            var t=scar.renderer.transform;scar.renderer.sharedMaterial=material;
            t.SetPositionAndRotation(hit.point+hit.normal*.022f,Quaternion.FromToRotation(Vector3.back,hit.normal));
            float stretch=Mathf.Clamp(1.5f-Mathf.Abs(Vector3.Dot(direction.normalized,hit.normal)),1,1.5f);
            Vector3 tangent=Vector3.ProjectOnPlane(direction,hit.normal);
            if(tangent.sqrMagnitude>.001f)t.rotation=Quaternion.LookRotation(-hit.normal,tangent);
            t.localScale=new Vector3(diameter,diameter*stretch,1);
            scar.renderer.enabled=true;
            Particle(hit.point,hit.normal*1.5f+Vector3.up*.6f,new Color(.3f,.28f,.25f,.65f),1.25f,.5f,1.6f,true);
            for(int i=0;i<4;i++)
                Particle(hit.point,hit.normal*4+Random.insideUnitSphere*3,new Color(1,.81f,.38f),.42f,.12f,-.15f,false,12);
        }
        void Awake()
        {
            battle=GetComponent<SandboxBattle>();material=new Material(Shader.Find("Sprites/Default"));
            beamMaterial=new Material(Shader.Find("Sprites/Default"));
            if(BrowserGraphics.Level>0)PrepareFragments();
            softParticle=new Texture2D(64,64,TextureFormat.RGBA32,false);softParticle.wrapMode=TextureWrapMode.Clamp;
            var pixels=new Color[64*64];
            for(int y=0;y<64;y++)for(int x=0;x<64;x++)
            {
                float r=new Vector2((x-31.5f)/32,(y-31.5f)/32).magnitude;
                float alpha=Mathf.Pow(Mathf.Clamp01(1-r),1.25f)*(.57f+.61f*Mathf.PerlinNoise(x*.16f,y*.16f));
                pixels[y*64+x]=new Color(1,1,1,alpha);
            }
            softParticle.SetPixels(pixels);softParticle.Apply(false,true);material.mainTexture=softParticle;
            rollingSmoke=new Material(material){mainTexture=Steel35.Surface("Smoke",false)};
            fireCore=new Material(material){mainTexture=Steel35.Surface("Flame",false)};
            muzzleLight=new GameObject("Cannon light").AddComponent<Light>();
            muzzleLight.transform.SetParent(transform);muzzleLight.type=LightType.Point;
            muzzleLight.range=7;muzzleLight.shadows=LightShadows.None;muzzleLight.enabled=false;
            if(BrowserGraphics.Level>0)for(int i=0;i<scars.Length;i++)
            {
                var go=GameObject.CreatePrimitive(PrimitiveType.Quad);go.name="Impact soot";
                go.transform.SetParent(transform);var collider=go.GetComponent<Collider>();
                collider.enabled=false;Destroy(collider);
                var surface=go.GetComponent<Renderer>();surface.sharedMaterial=material;
                surface.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                surface.enabled=false;scars[i]=new Scar{renderer=surface};
            }
            Bake();
            for(int i=0;i<blasts.Length;i++)
            {
                var go=new GameObject("Pooled blast ring");go.transform.SetParent(transform);var ring=go.AddComponent<LineRenderer>();ring.sharedMaterial=beamMaterial;ring.positionCount=49;ring.enabled=false;
                // Build the unit ring once. The plume and the point light are mutually exclusive.
                ring.useWorldSpace=false;
                for(int j=0;j<ring.positionCount;j++){
                    float a=j*Mathf.PI/24;
                    ring.SetPosition(j,new Vector3(Mathf.Cos(a),0,Mathf.Sin(a)));
                }
                var plume=new GameObject("Distant fire").AddComponent<SpriteRenderer>();
                var light=plume.gameObject.AddComponent<Light>();light.type=LightType.Point;light.color=new Color(1,.45f,.1f);light.range=12;light.shadows=LightShadows.None;light.enabled=false;
                plume.transform.SetParent(transform);plume.enabled=false;
                blasts[i]=new Blast{plume=plume,ring=ring,light=light};
            }
            for(int i=0;i<puffs.Length;i++)
            {
                var go=GameObject.CreatePrimitive(PrimitiveType.Quad);go.name="Pooled combat particle";go.transform.SetParent(transform);
                Destroy(go.GetComponent<Collider>());var r=go.GetComponent<Renderer>();r.sharedMaterial=material;
                r.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;r.receiveShadows=false;
                puffs[i]=new Puff{t=go.transform,r=r};go.SetActive(false);
            }
            for(int i=0;i<beams.Length;i++)
            {
                var go=new GameObject("Pooled weapon beam");go.transform.SetParent(transform);
                var line=go.AddComponent<LineRenderer>();line.sharedMaterial=beamMaterial;line.positionCount=2;line.enabled=false;
                beams[i]=new Beam{line=line};
            }
            for(int i=0;i<voices.Length;i++)
            {
                var go=new GameObject("Spatial weapon sound");go.transform.SetParent(transform);
                var audio=go.AddComponent<AudioSource>();audio.spatialBlend=1;audio.minDistance=8;audio.maxDistance=100;audio.rolloffMode=AudioRolloffMode.Linear;
                audio.dopplerLevel=0;
                voices[i]=audio;
            }
            audioBank=Resources.Load<BattleAudioBank>("BattleAudio");
            for(int i=0;i<clips.Length;i++)
            {
                clips[i]=audioBank && audioBank.shots.Length>i?audioBank.shots[i]:null;
                if(!clips[i]){clips[i]=MakeSound(i);generated[i]=true;}
            }
        }
        public void PointAlarm(){if(audioBank)PlayClip(audioBank.charge,Vector3.zero,.25f,0,2,1.6f);}
        public void Charge(Vector3 p){if(audioBank)PlayClip(audioBank.charge,p,.35f*audioBank.chargeGain);}
        public void Hit(Vector3 p,bool playerHit)
        {
            if(!audioBank)return;
            if(playerHit){if(Time.time<nextHitMarker)return;nextHitMarker=Time.time+.08f;}
            else{if(Time.time<nextImpactSound)return;nextImpactSound=Time.time+.08f;}
            PlayClip(playerHit?audioBank.hitMarker:audioBank.impact,p,playerHit?.22f*audioBank.hitMarkerGain:.35f*audioBank.impactGain,playerHit?0:1,playerHit?2:0);
        }
        // Prefer an idle voice. Frequent impacts cannot steal a destruction sound.
        int Voice(int priority)
        {
            int candidate=-1;
            for(int i=0;i<voices.Length;i++)
            {
                int slot=(nextVoice+i)%voices.Length;
                if(!voices[slot].isPlaying){candidate=slot;break;}
                if(voicePriorities[slot]<=priority && (candidate<0 || voicePriorities[slot]<voicePriorities[candidate]))candidate=slot;
            }
            if(candidate>=0){nextVoice=(candidate+1)%voices.Length;voicePriorities[candidate]=priority;}
            return candidate;
        }
        void PlayClip(AudioClip clip,Vector3 p,float volume,float spatial=1,int priority=1,float pitch=1)
        {
            if(!clip || BattleSoundSettings.Weapons<=0)return;
            int slot=Voice(priority);if(slot<0)return;var source=voices[slot];voiceVolumes[slot]=volume;
            source.Stop();source.transform.position=p;source.clip=clip;source.volume=volume*BattleSoundSettings.Weapons;source.spatialBlend=spatial;source.pitch=pitch;source.Play();
        }
        void ImpactSpray(Vector3 point,Vector3 direction,Color tint)
        {
            if(BrowserGraphics.Level==0 || PilotControls.Busy || direction.sqrMagnitude<.1f)return;
            Vector3 normal=-direction.normalized;
            if(Physics.Raycast(point+normal*.65f,-normal,out var hit,1.25f,
                (1<<SandboxBattle.WorldLayer)|(1<<SandboxBattle.TankLayer),QueryTriggerInteraction.Ignore))
                normal=hit.normal;
            var tangent=Vector3.Cross(normal,Mathf.Abs(normal.y)>.9f?Vector3.right:Vector3.up).normalized;
            var up=Vector3.Cross(normal,tangent);
            for(int i=0;i<6;i++)
            {
                float angle=i*2.4f+Time.time*6;
                var fan=tangent*Mathf.Cos(angle)+up*Mathf.Sin(angle);
                Particle(point+normal*.045f,normal*(2+i%3)+fan*(3+i*.7f),
                    Color.Lerp(tint,Color.white,.6f),.16f+.025f*i,.14f,-.26f,false,13);
            }
        }
        public void Impact(Vector3 p,Vector3 approach=default)
        {
            battle.BreakNearby(p,1.7f);
            Stamp(p,approach.normalized,.65f);
            ImpactSpray(p,approach,Color.cyan);
            for(int i=0;i<4;i++)Particle(p,Random.onUnitSphere*3,new Color(.2f,1,1),.25f,.15f,.2f);
        }
        public void Shot(string gun,Vector3 a,Vector3 b,bool impact,bool tracer=true,BattleTank owner=null)
        {
            int index=System.Array.IndexOf(guns,ConceptSeries.WeaponBase(gun));if(index<0)index=0;
            Color color=index==1?new Color(.1f,1,1):index==2?new Color(.35f,.65f,1):new Color(1,.55f,.08f);
            if(tracer)battle.BreakAlong(a,b);
            Vector3 forward=(b-a).normalized;
            // Only move the launch flash. Projectile trajectories and collision tests keep the game muzzle.
            if(index==1&&!tracer&&owner&&owner.turret)
            {
                a=owner.FlashOrigin(a);
                forward=owner.turret.forward;
            }
            if(index!=3 && PilotControls.Flash>0 && (owner==battle.playerTank||battle.ViewDistanceSquared(a)<324)){
                afterglow=.115f;flashAt=a;
                if(!PilotControls.Busy && index==0)
                    Particle(a+forward*.25f,forward*2.6f+Vector3.up*.54f,new Color(.48f,.45f,.40f,.32f),.56f,.26f,1.24f,true,localMuzzle:owner==battle.playerTank);
            }
            if(BrowserGraphics.Level>0 && PilotControls.Flash>0 && !PilotControls.Busy && (owner==battle.playerTank||muzzleTime<=0))
            {
                if(!muzzleLight.enabled&&index!=3)
                    Particle(a,Vector3.zero,new Color(color.r,color.g,color.b,.58f*PilotControls.Flash),.105f,1.28f,3);
                muzzleTime=.085f;muzzleLight.transform.position=a;
                muzzleLight.color=color;muzzleLight.enabled=true;
            }
            if(index==3)
            {
                int n=BrowserGraphics.Level==0?3:6;
                float reach=Vector3.Distance(a,b);
                for(int i=0;i<n;i++)
                {
                    float offset=Mathf.Min(i*.9f,reach*.6f),speed=12+i;
                    // Flame particles end at the hit surface, even at point-blank range.
                    float life=Mathf.Min(.4f,Mathf.Max(.01f,(reach-offset)/speed));
                    Particle(a+forward*offset,forward*speed,color,life,.5f,3);
                }
            }
            else
            {
                if(tracer)
                {
                    var beam=beams[nextBeam++%beams.Length];beam.start=a;beam.end=b;beam.rail=index==2;
                    beam.age=0;beam.life=index==2?.32f:index==1?.14f:.125f;
                    beam.width=index==1?.23f:index==2?.16f:.085f;beam.color=color;
                    beam.line.SetPosition(0,a);beam.line.SetPosition(1,b);beam.line.enabled=true;
                }
                float flash=Mathf.Clamp01(PilotControls.Flash);
                if(flash>0&&!PilotControls.Busy)
                {
                    Particle(a,Vector3.zero,color,.09f,(index==2?.65f:.4f)*flash,-2*flash);
                    if(BrowserGraphics.Level>0 && (index==0||index==1||index==2))
                    {
                        if(!impact||Vector3.Distance(a,b)>1)
                        {
                            var lateral=Vector3.Cross(Vector3.up,forward).normalized;
                            Particle(a,forward*8f,Color.Lerp(color,Color.white,.8f),.075f,.37f*flash,-2f*flash);
                            for(int sign=-1;sign<=1;sign+=2)
                                Particle(a,forward*3f+lateral*(sign*(index==0?5f:2f)),color,.095f,.32f*flash,-2f*flash);
                        }
                    }
                }
                if(index==0 || index==2)
                    Particle(a,forward*1.2f+Vector3.up*.9f,new Color(.35f,.38f,.4f,.4f),.7f,.4f,1.3f,true);
            }
            if(impact)
            {
                if(index!=3){
                    battle.BreakNearby(b,1.7f);
                    Stamp(b,forward,index==2?1.32f:.86f);
                    ImpactSpray(b,forward,color);
                }
                int n=BrowserGraphics.Level==0?2:5;
                for(int i=0;i<n;i++)Particle(b,Random.onUnitSphere*3+Vector3.up*2,color,index==2?.45f:.3f,.12f,-.15f,false,7);
                if(index==0 || index==4)Particle(b,Vector3.up,new Color(.25f,.23f,.2f,.5f),.8f,.35f,1.4f,true);
            }
            if((index==3 || index==4) && owner)
            {
                var loop=owner.GetComponent<BattleWeaponLoop>();if(!loop)loop=owner.gameObject.AddComponent<BattleWeaponLoop>();
                loop.Sustain(owner,clips[index],(index==3?.6f:.55f)*Gain(index));
            }
            else Sound(index,a,.65f);
        }
        internal LineRenderer CreateGuard(Transform parent)
        {
            var ring=new GameObject("Spawn shield").AddComponent<LineRenderer>();
            ring.transform.SetParent(parent,false);
            ring.sharedMaterial=beamMaterial;ring.useWorldSpace=false;ring.loop=true;
            ring.positionCount=40;ring.startWidth=ring.endWidth=.075f;
            for(int i=0;i<40;i++)
            {
                float angle=i*Mathf.PI/20;
                ring.SetPosition(i,new Vector3(Mathf.Cos(angle)*2.3f,0,Mathf.Sin(angle)*2.95f));
            }
            return ring;
        }
        internal void Deflection(Vector3 point,float bearing)
        {
            if(audioBank&&audioBank.impact)PlayClip(audioBank.impact,point,.46f,1,1,1.72f);
            if(PilotControls.Flash<=0)return;
            Vector3 side=new Vector3(-Mathf.Sin(bearing),.24f,-Mathf.Cos(bearing));
            Particle(point,side*.8f,new Color(1,.92f,.75f,PilotControls.Flash),.095f,.61f,3.4f);
            if(!PilotControls.Busy)Particle(point,side*2+Vector3.up,new Color(.6f,.57f,.51f,.43f),.56f,.34f,.96f,true);
            for(int i=0;i<(PilotControls.Busy?2:6);i++)
                Particle(point,Quaternion.Euler(0,4*i-10,0)*side*(11+i*2),
                    new Color(1,.85f,.38f,PilotControls.Flash),.28f,.1f,-.12f,false,9);
        }
        internal void Armour(Vector3 p)
        {
            float intensity=Mathf.Clamp01(PilotControls.Flash);
            if(intensity<=0)return;
            // Armour events carry the victim centre, not a surface normal. Split the
            // sparks around its silhouette without suggesting a false attack bearing.
            Vector3 line=view?view.transform.position-p:Vector3.back;
            Vector3 side=Vector3.Cross(Vector3.up,line);
            side=side.sqrMagnitude>.001f?side.normalized:Vector3.right;
            bool lean=PilotControls.Busy || PilotControls.Lean || BrowserGraphics.Level==0 || line.sqrMagnitude>42*42;
            float motion=Mathf.Clamp01(PilotControls.Motion);
            for(int sign=-1;sign<=1;sign+=2){
                Vector3 edge=side*sign;
                Vector3 contact=p+edge*1.22f+Vector3.up*.18f;
                Particle(contact,edge*.48f*motion,new Color(1,.95f,.7f,.9f*intensity),.105f,.86f,-3.8f);
                if(motion<=0)continue;
                for(int i=0;i<(lean?1:3);i++){
                    Vector3 velocity=edge*(7.8f-i*1.7f)+Vector3.up*(1.4f+i*2.3f);
                    Particle(contact,velocity*motion,new Color(1,.68f,.17f,intensity),
                        .34f+i*.055f,.165f,-.26f,false,14*motion);
                }
            }
        }
        internal void Burn(Vector3 p)
        {
            if(view&&(view.transform.position-p).sqrMagnitude>(PilotControls.Busy?36*36:80*80))return;
            Vector3 offset=Random.insideUnitSphere*.21f;
            if(PilotControls.Flash>0)
                Particle(p+offset,Vector3.up*1.65f+battle.Drift*.24f,
                    new Color(1,.48f,.06f,.88f*PilotControls.Flash),.69f,.81f,-.42f,false,0,true);
            Particle(p+offset+Vector3.up*.54f,Vector3.up*2+battle.Drift*.38f,
                new Color(.065f,.058f,.055f,.79f),3.6f,1.16f,1.19f,true);
        }
        AudioClip counter,siren;
        internal void Detector(bool alarm)
        {
            if(!counter){
                AudioClip Signal(bool longTone){
                    const int rate=22050;
                    int len=longTone?rate*3:420;
                    var data=new float[len];float phase=0;
                    for(int i=0;i<len;i++){
                        float t=i/(float)rate;
                        phase+=2*Mathf.PI*(longTone?515-142*Mathf.Cos(t*4.2f):2180)/rate;
                        data[i]=longTone?(.65f*Mathf.Sin(phase)+.2f*Mathf.Sin(phase*2))*Mathf.Sin(t*Mathf.PI/3)
                            :Mathf.Sin(phase)*Mathf.Exp(-230*t);
                    }
                    var clip=AudioClip.Create(longTone?"Evacuation":"Counter",len,1,rate,false);
                    clip.SetData(data,0);return clip;
                }
                counter=Signal(false);siren=Signal(true);
            }
            PlayClip(alarm?siren:counter,Vector3.zero,alarm?.16f:.23f,0,0);
        }
        Material craterInk;Texture2D craterMap;
        void Crater(RaycastHit floor)
        {
            if(!craterInk){
                craterInk=new Material(Shader.Find("Sprites/Default"));
                craterMap=new Texture2D(96,96,TextureFormat.RGBA32,true);
                for(int y=0;y<96;y++)for(int x=0;x<96;x++){
                    float n=Mathf.PerlinNoise(x*.37f,y*.37f);
                    float r=new Vector2(x-48,y-48).magnitude/48+(n-.5f)*.19f;
                    Color c=Color.Lerp(new Color(.053f,.043f,.04f),new Color(.42f,.33f,.22f),Mathf.Clamp01((r-.4f)*3)*n);
                    c.a=.88f*Mathf.Clamp01((.91f-r)*6);craterMap.SetPixel(x,y,c);
                }
                craterMap.Apply(true,true);craterInk.mainTexture=craterMap;
            }
            var scar=scars[scarIndex++%scars.Length];scar.life=32;
            var t=scar.renderer.transform;
            t.SetPositionAndRotation(floor.point+floor.normal*.029f,Quaternion.FromToRotation(Vector3.back,floor.normal));
            t.localScale=new Vector3(4.6f,4.6f,1);
            scar.renderer.sharedMaterial=craterInk;scar.renderer.enabled=true;
        }
        internal void VehicleBlast(Vector3 p){
            for(int i=0;i<9;i++)
                Particle(p,Random.insideUnitSphere*3+Vector3.up*2,new Color(1,.43f,.06f,.86f),.88f,.86f,1.22f,false,0,true);
            Sound(5,p,.42f);
        }
        internal void Thunder(){PlayClip(clips[5],Vector3.zero,.38f,0,0,.54f);}
        public void Crumble(Vector3 point)
        {
            for(int i=0;i<5;i++){
                Vector3 e=Quaternion.Euler(0,72*i,0)*Vector3.forward;
                Particle(point+Vector3.up*.3f,e*1.8f+Vector3.up*.52f,
                    new Color(.56f,.45f,.31f,.58f),.82f,.42f,.95f,true);
            }
        }
        public void Explosion(Vector3 p)
        {
            battle.BreakNearby(p,5.6f);
            if(!view)view=Camera.main;
            Vector3 rel=view?view.transform.InverseTransformPoint(p):Vector3.zero;
            float strength=Mathf.Clamp01(1-rel.magnitude/32);
            if(view&&PilotControls.Motion>0)
                impulse=Vector3.ClampMagnitude(impulse+new Vector3(-.74f,0,rel.normalized.x*1.1f)*strength*strength,1.12f);

            var blast=blasts[nextBlast++%blasts.Length];blast.age=0;blast.p=p;
            blast.plume.enabled=false;blast.light.transform.position=p;
            blast.light.enabled=BrowserGraphics.Level>0 && PilotControls.Flash>0;
            blast.light.intensity=3.14f*PilotControls.Flash;
            blast.ring.enabled=PilotControls.Flash>0;
            float detail=PilotControls.Busy?19:PilotControls.Compact||BrowserGraphics.Level==0?30:59;
            blast.cheap=view&&rel.sqrMagnitude>detail*detail;
            if(blast.cheap){
                blast.ring.enabled=blast.light.enabled=false;
                Sound(5,p,.85f);return;
            }
            if(Physics.Raycast(p+Vector3.up,Vector3.down,out var floor,4,1<<SandboxBattle.WorldLayer))
                {
                    Stamp(floor.point,Vector3.down,4.3f);
                    if(BrowserGraphics.Level>0&&!PilotControls.Busy)Crater(floor);
                }
            if(PilotControls.Flash>0 && battle.ViewDistanceSquared(p)<900){flashAt=p;afterglow=.21f;}
            Eject(p);
            Vector3 plane=floor.collider?floor.normal:Vector3.up;
            Vector3 center=floor.collider?floor.point+plane*.08f:p-Vector3.up*.3f;
            blast.ring.transform.SetPositionAndRotation(center,Quaternion.FromToRotation(Vector3.up,plane));
            ShockFront(blast);
            // Tangent-plane dust shock on sloped ground, with a directional fan of embers.
            if(floor.collider&&BrowserGraphics.Level>0&&!PilotControls.Busy&&!PilotControls.Lean){
                Vector3 axis=Vector3.Cross(floor.normal,Vector3.forward).normalized;
                if(axis.sqrMagnitude<.01f)axis=Vector3.right;
                for(int i=0;i<12;i++){
                    Vector3 along=Quaternion.AngleAxis(30*i,floor.normal)*axis;
                    Particle(floor.point+along*.75f+floor.normal*.23f,along*9+floor.normal*.55f,
                        new Color(.57f,.47f,.36f,.58f),1.36f,.56f,1.55f,true);
                    if(PilotControls.Flash>0)
                        Particle(p,along*(4+i%4)+floor.normal*(3+i%6),
                            new Color(1,.57f,.14f,.95f),.89f,.12f,-.06f,false,9.81f);
                }
            }
            int n=PilotControls.Pressure==3?4:PilotControls.Busy||PilotControls.Lean||BrowserGraphics.Level==0?8:PilotControls.Pressure==1?12:18;
            if(PilotControls.Flash>0){
                Particle(p,Vector3.up*2,new Color(1,.89f,.54f,.91f),.17f,2.2f*PilotControls.Flash,6);
                for(int i=0;i<4;i++){
                    var jet=Quaternion.Euler(0,i*90+35,0)*Vector3.forward;
                    Particle(p+jet*.45f,jet*4+Vector3.up*(3+i),new Color(1,.43f,.04f,.92f),.61f,.85f,1.32f,false,3,true);
                }
            }
            // A low, hot core, then slower burning fuel rising into the smoke.
            for(int i=0;i<n/3;i++){
                Vector3 offset=Random.insideUnitSphere*.72f;
                Particle(p+offset,offset*1.8f+Vector3.up*(1.5f+.27f*i),
                    new Color(1,.78f,.26f,.92f),.47f+.056f*i,1.48f,.95f,false,0,true);
            }
            if(n>12)for(int i=0;i<10;i++){
                float angle=i*Mathf.PI*.2f;
                var radial=new Vector3(Mathf.Cos(angle),.1f,Mathf.Sin(angle));
                Particle(p+radial,radial*5,new Color(.43f,.36f,.29f,.56f),1.8f,.7f,2,true);
            }
            for(int i=0;i<n;i++)
            {
                Particle(p,Random.onUnitSphere*6,new Color(1,.3f,.03f),.5f,.5f,1.4f);
                if(n>4&&i%2==0)Particle(p,Random.onUnitSphere*8+Vector3.up*4,new Color(1,.7f,.2f),.85f,.18f,-.12f,false,9);
                Particle(p+Random.insideUnitSphere,Random.insideUnitSphere+Vector3.up*2,new Color(.12f,.13f,.14f,.7f),3.2f,1,1.5f,true);
            }
            Sound(5,p,.85f);
        }
        float Gain(int index)=>audioBank && audioBank.shotGains!=null && audioBank.shotGains.Length>index?audioBank.shotGains[index]:1;
        void Sound(int index,Vector3 p,float volume)
        {
            volume*=Gain(index);
            float range=battle.playerTank?Vector3.Distance(p,battle.playerTank.transform.position):0;
            float distant=Mathf.InverseLerp(18,92,range);
            PlayClip(clips[index],p,volume,1,index==5?3:1,Random.Range(.97f,1.03f)*(1-.13f*distant));
        }
        public static float MuzzleOpacity(float alpha,float seconds,Vector3 viewport)
        {
            if(viewport.z<=0)return alpha;
            float radius=Mathf.Max(Mathf.Abs(viewport.x-.5f)/.15f,Mathf.Abs(viewport.y-.5f)/.22f);
            float strength=1-Mathf.SmoothStep(0,1,Mathf.InverseLerp(.8f,1.25f,radius));
            return Mathf.Lerp(alpha,Mathf.Min(alpha,.11f)*Mathf.Clamp01(1-seconds/.2f),strength);
        }
        static void ShockFront(Blast blast)
        {
            if(!blast.ring.enabled)return;
            float t=Mathf.Clamp01(blast.age*2);
            float flash=Mathf.Clamp01(PilotControls.Flash);
            blast.ring.transform.localScale=Vector3.one*BlastPulse.Radius(blast.age);
            blast.ring.startWidth=blast.ring.endWidth=.30f*(1-t);
            blast.ring.startColor=blast.ring.endColor=new Color(1,.88f-.52f*t,.44f-.34f*t,flash*(1-t*t));
        }
        int skipped35;
        void Particle(Vector3 p,Vector3 velocity,Color color,float life,float size,float growth,bool smoke=false,float gravity=0,bool flame=false,bool localMuzzle=false)
        {
            // Thin distant effects before touching the pool. Local hit cues remain immediate.
            if(PilotControls.Busy && view && (view.transform.position-p).sqrMagnitude>900f){
                if(gravity>0 || (smoke||flame)&&((++skipped35&3)!=0))return;
            }
            var puff=puffs[nextPuff++%puffs.Length];
            var surface=smoke?rollingSmoke:flame?fireCore:material;
            if(puff.r.sharedMaterial!=surface)puff.r.sharedMaterial=surface;
            puff.age=0;puff.life=life;puff.size=size;puff.growth=growth;
            puff.localMuzzle=localMuzzle;
            puff.flame=flame;puff.color=color;puff.velocity=velocity;puff.smoke=smoke;puff.gravity=gravity;puff.t.position=p;
            if(localMuzzle && view)color.a=MuzzleOpacity(color.a,0,view.WorldToViewportPoint(p));
            puff.t.localScale=Vector3.one*size;block.SetColor("_Color",color);puff.r.SetPropertyBlock(block);puff.t.gameObject.SetActive(true);
        }
        void Update()
        {
            // Pause freezes effects as well as combat. Result screens finish the final explosion.
            float dt=battle.EffectsPaused?0:Mathf.Min(Time.unscaledDeltaTime,.05f);
            impulse*=Mathf.Exp(-11*dt);
            MoveFragments(dt);
            if(afterglow>0){
                afterglow=Mathf.Max(0,afterglow-dt);
                Shader.SetGlobalVector(SteelFlash,new Vector4(flashAt.x,flashAt.y,flashAt.z,afterglow*10*PilotControls.Flash));
            }
            muzzleTime-=dt;
            if(muzzleLight.enabled){
                muzzleLight.intensity=2.6f*PilotControls.Flash*Mathf.Clamp01(muzzleTime/.085f);
                muzzleLight.enabled=muzzleTime>0;
            }
            foreach(var scar in scars){
                if(scar==null||scar.life<=0)continue;
                scar.life-=dt;
                if(scar.life<=0){scar.renderer.enabled=false;continue;}
                block.SetColor("_Color",scar.renderer.sharedMaterial==craterInk?new Color(1,1,1,Mathf.Clamp01(scar.life/2)):new Color(.035f,.023f,.016f,.93f*Mathf.Clamp01(scar.life/2)));
                scar.renderer.SetPropertyBlock(block);
            }
            if(!view)view=Camera.main;
            Vector3 eye=view?view.transform.position:Vector3.zero;
            Vector3 sight=view?view.transform.forward:Vector3.forward;
            foreach(var p in puffs)
            {
                if(p.age>=p.life)continue;
                p.age+=dt;
                if(p.age>=p.life){p.t.gameObject.SetActive(false);continue;}
                if(p.smoke){
                    float rise=p.age/p.life;
                    float lift=p.life>2?Mathf.Lerp(2.8f,.8f,rise):.32f;
                    Vector3 wind=battle.Drift*(.34f+rise)+Vector3.up*lift;
                    p.velocity=Vector3.Lerp(p.velocity,wind,1-Mathf.Exp(-dt*1.6f));
                }
                p.velocity+=Vector3.down*(p.gravity*dt);
                p.t.position+=p.velocity*dt;p.t.localScale=Vector3.one*Mathf.Max(.01f,p.size+p.growth*p.age);
                if(view){
                    p.t.rotation=view.transform.rotation;
                    if(p.gravity>0&&p.velocity.sqrMagnitude>2){
                        Vector3 streak=view.transform.InverseTransformDirection(p.velocity);
                        p.t.Rotate(0,0,Mathf.Atan2(streak.y,streak.x)*Mathf.Rad2Deg);
                        p.t.localScale=Vector3.Scale(p.t.localScale,new Vector3(2.8f,.68f,1));
                    }
                }
                float age=p.age/p.life;
                Color c=p.color;
                if(p.flame){
                    c=Color.Lerp(c,new Color(.86f,.14f,.015f,.8f),Mathf.Clamp01(age*2));
                    c=Color.Lerp(c,new Color(.13f,.085f,.065f,.5f),Mathf.SmoothStep(0,1,(age-.38f)*1.65f));
                    p.t.Rotate(0,0,p.size*93+age*37);
                    p.t.localScale*=1.21f-.77f*age;
                }
                if(p.smoke){
                    p.t.Rotate(0,0,age*43+p.size*135);
                    p.t.localScale*=1.24f+.42f*age;
                    if(p.life>2){
                        float curl=age*7+p.size*17;
                        p.velocity+=new Vector3(Mathf.Cos(curl),.14f,Mathf.Sin(curl))*(dt*1.55f);
                        p.t.localScale=Vector3.Scale(p.t.localScale,new Vector3(1+.26f*age,1+.18f*Mathf.Sin(curl),1));
                    }
                    if(p.life>2){
                        Color ash=new Color(.39f,.385f,.37f,c.a);
                        c=Color.Lerp(c,ash,age*.77f);
                    }
                    c.a*=Mathf.SmoothStep(0,1,age*9);
                    // Thin only nearby, long-lived wreck smoke in the aiming corridor.
                    if(view && p.life>2){
                        Vector3 ray=p.t.position-eye;
                        float depth=Vector3.Dot(ray,sight);
                        if(depth>0 && depth<18){
                            float lateral=ray.sqrMagnitude-depth*depth;
                            float width=1.2f+depth*.12f;
                            float clear=Mathf.Clamp01(1-lateral/(width*width))*Mathf.Clamp01((18-depth)*.16f);
                            c.a*=1-.82f*clear;
                        }
                    }
                }
                c.a*=1-age;
                if(p.localMuzzle&&view)c.a=MuzzleOpacity(c.a,p.age,view.WorldToViewportPoint(p.t.position));
                block.SetColor("_Color",c);p.r.SetPropertyBlock(block);
            }
            foreach(var b in beams)
            {
                if(b.age>=b.life)continue;
                b.age+=dt;if(b.age>=b.life){b.line.enabled=false;continue;}
                float u=b.age/b.life;
                if(!b.rail){
                    b.line.SetPosition(0,Vector3.Lerp(b.start,b.end,Mathf.Clamp01(1.25f*u-.3f)));
                    b.line.SetPosition(1,Vector3.Lerp(b.start,b.end,Mathf.Clamp01(1.4f*u+.21f)));
                }
                Color c=b.color;c.a=1-u;
                b.line.startColor=new Color(c.r,c.g,c.b,c.a*(b.rail?.9f:.12f));
                b.line.endColor=Color.Lerp(c,new Color(1,1,1,c.a),.65f*PilotControls.Flash);
                b.line.startWidth=b.width*(b.rail?1-u*.8f:.34f);b.line.endWidth=b.width*(1-u*.6f);
            }
            foreach(var blast in blasts)
            {
                if(blast.age>=3.6f)continue;
                float previous=blast.age;
                blast.age+=dt;
                if(blast.cheap){
                    float u=blast.age/2;
                    var plume=blast.plume;
                    plume.enabled=view&&u<1;
                    if(!plume.enabled)continue;
                    plume.sprite=frames[Mathf.Max(PilotControls.Flash<=0?10:0,(int)(u*16))];
                    plume.transform.SetPositionAndRotation(blast.p+Vector3.up*(.55f+u*4)+battle.Drift*u,view.transform.rotation);
                    plume.transform.localScale=Vector3.one*(3+5*Mathf.Sqrt(u));
                    continue;
                }
                if(previous<.22f && blast.age>=.22f)
                {
                    int count=BrowserGraphics.Level==0||PilotControls.Busy?3:9;
                    for(int j=0;j<count;j++)
                        Particle(blast.p,Random.insideUnitSphere*5+Vector3.up*6,new Color(1,.49f,.09f),.9f,.12f,-.08f,false,12);
                }
                bool lingering=BrowserGraphics.Level>0&&!PilotControls.Busy&&!PilotControls.Lean;
                if(lingering && blast.age<2.5f && (int)(previous*7)!=(int)(blast.age*7))
                {
                    float strength=1-blast.age/2.5f;
                    Particle(blast.p+Random.insideUnitSphere*.48f,Vector3.up*(1+strength),
                        new Color(1,.54f,.12f,.76f),.6f,.46f+strength,.34f,false,0,true);
                }
                if((lingering || blast.age<1.5f) && (int)(previous*4)!=(int)(blast.age*4))
                {
                    Particle(blast.p+Random.insideUnitSphere*.65f,Vector3.up*2,
                        new Color(.09f,.08f,.08f,.72f),2.2f,1.25f,1.2f,true);
                }
                if(blast.age>.5f){
                    blast.ring.enabled=false;
                    blast.light.enabled=lingering&&blast.age<2.5f&&PilotControls.Flash>0;
                    blast.light.intensity=PilotControls.Flash*(.54f+.12f*Mathf.Sin(blast.age*18))*Mathf.Clamp01(1-blast.age/2.5f);
                    continue;
                }
                ShockFront(blast);
                blast.light.intensity=PilotControls.Flash*(2.7f*Mathf.Clamp01(1-blast.age/.16f)+.44f);
            }
            if(battle.EffectsPaused && !soundsStopped)foreach(var voice in voices)voice.Stop();
            soundsStopped=battle.EffectsPaused;
            float gain=BattleSoundSettings.Weapons;
            if(gain!=lastWeapons){
                for(int i=0;i<voices.Length;i++)voices[i].volume=voiceVolumes[i]*gain;
                lastWeapons=gain;
            }
        }
        static AudioClip MakeSound(int kind)
        {
            float duration=kind==5?1.2f:kind==2?.65f:kind==3?.19f:kind==4?.09f:.3f;
            int count=(int)(44100*duration);var samples=new float[count];var random=new System.Random(180+kind);
            float low=0,phase=0;
            for(int i=0;i<count;i++)
            {
                float t=i/44100f,noise=(float)random.NextDouble()*2-1;low=Mathf.Lerp(low,noise,kind==5?.035f:.16f);
                float frequency=kind==1?650:kind==2?1800*Mathf.Exp(-t*6):kind==5?45:90;
                phase+=frequency*6.283185f/44100;
                float body=kind==1||kind==2?Mathf.Sin(phase)*.55f:low*1.6f;
                float envelope=Mathf.Min(1,t*1500)*Mathf.Pow(1-t/duration,kind==3?1:3);
                samples[i]=Mathf.Clamp((body+noise*(kind==3?.7f:.2f))*envelope,-.95f,.95f);
            }
            var clip=AudioClip.Create(guns[kind],count,1,44100,false);clip.SetData(samples,0);return clip;
        }
        void OnDestroy(){
            Destroy(rollingSmoke);Destroy(fireCore);foreach(var sprite in frames)if(sprite)Destroy(sprite);if(atlas)Destroy(atlas);if(craterInk)Destroy(craterInk);if(craterMap)Destroy(craterMap);if(counter)Destroy(counter);if(siren)Destroy(siren);if(material)Destroy(material);if(beamMaterial)Destroy(beamMaterial);if(softParticle)Destroy(softParticle);for(int i=0;i<clips.Length;i++)if(generated[i] && clips[i])Destroy(clips[i]);}
    }
}
