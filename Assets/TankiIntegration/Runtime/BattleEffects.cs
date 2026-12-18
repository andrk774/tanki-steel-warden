using UnityEngine;

namespace TankiIntegration
{
    // Fixed pools bound allocations during long battles. No assets are created per shot.
    public sealed class BattleEffects : MonoBehaviour
    {
        sealed class Puff {public Transform t;public Renderer r;public Vector3 velocity;public Color color;public float age,life,size,growth,gravity;public bool smoke,flame;}
        sealed class Blast {public LineRenderer ring;public Light light;public float age=10;public float floor;public Vector3 p;}
        readonly Blast[] blasts=new Blast[4];int nextBlast;
        sealed class Beam {public LineRenderer line;public float age,life,width;public Color color;}
        readonly Puff[] puffs=new Puff[128];readonly Beam[] beams=new Beam[32];
        readonly AudioSource[] voices=new AudioSource[16];
        readonly float[] voiceVolumes=new float[16];
        readonly int[] voicePriorities=new int[16];
        readonly AudioClip[] clips=new AudioClip[6];
        readonly bool[] generated=new bool[6];
        BattleAudioBank audioBank;float nextImpactSound,nextHitMarker;
        bool soundsStopped;
        readonly MaterialPropertyBlock block=new MaterialPropertyBlock();
        Material material,beamMaterial;Texture2D softParticle;int nextPuff,nextBeam,nextVoice;SandboxBattle battle;
        static readonly string[] guns={"Smoky","Twins","Railgun","Firebird","M65 Vulcan","Explosion"};
        sealed class Scar {public Renderer renderer; public float life;}
        readonly Scar[] scars=new Scar[24];
        int scarIndex;
        float nextScar;
        Camera view;
        Light muzzleLight;
        float muzzleTime;
        void Stamp(Vector3 p,Vector3 direction,float diameter)
        {
            if(scars[0]==null||BrowserGraphics.Level==0||(diameter<3 && Time.time<nextScar)||direction.sqrMagnitude<.1f)return;
            if(!Physics.Raycast(p-direction*.55f,direction,out var hit,.85f,1<<SandboxBattle.WorldLayer))return;
            nextScar=Time.time+.06f;
            var scar=scars[scarIndex++%scars.Length];scar.life=diameter>=3?18:12;
            var t=scar.renderer.transform;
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
            softParticle=new Texture2D(64,64,TextureFormat.RGBA32,false);softParticle.wrapMode=TextureWrapMode.Clamp;
            var pixels=new Color[64*64];
            for(int y=0;y<64;y++)for(int x=0;x<64;x++)
            {
                float r=new Vector2((x-31.5f)/32,(y-31.5f)/32).magnitude;
                float alpha=Mathf.Pow(Mathf.Clamp01(1-r),1.4f)*(.75f+.25f*Mathf.PerlinNoise(x*.16f,y*.16f));
                pixels[y*64+x]=new Color(1,1,1,alpha);
            }
            softParticle.SetPixels(pixels);softParticle.Apply(false,true);material.mainTexture=softParticle;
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
            for(int i=0;i<blasts.Length;i++)
            {
                var go=new GameObject("Pooled blast ring");go.transform.SetParent(transform);var ring=go.AddComponent<LineRenderer>();ring.sharedMaterial=beamMaterial;ring.positionCount=49;ring.enabled=false;
                var light=go.AddComponent<Light>();light.type=LightType.Point;light.color=new Color(1,.45f,.1f);light.range=12;light.shadows=LightShadows.None;light.enabled=false;blasts[i]=new Blast{ring=ring,light=light};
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
        public void Impact(Vector3 p,Vector3 approach=default)
        {
            Stamp(p,approach.normalized,.65f);
            for(int i=0;i<4;i++)Particle(p,Random.onUnitSphere*3,new Color(.2f,1,1),.25f,.15f,.2f);
        }
        public void Shot(string gun,Vector3 a,Vector3 b,bool impact,bool tracer=true,BattleTank owner=null)
        {
            int index=System.Array.IndexOf(guns,ConceptSeries.WeaponBase(gun));if(index<0)index=0;
            Color color=index==1?new Color(.1f,1,1):index==2?new Color(.35f,.65f,1):new Color(1,.55f,.08f);
            Vector3 forward=(b-a).normalized;
            // Only move the launch flash. Projectile trajectories and collision tests keep the game muzzle.
            if(index==1&&!tracer&&owner&&owner.turret)
            {
                a=owner.FlashOrigin(a);
                forward=owner.turret.forward;
            }
            if(BrowserGraphics.Level>0 && PilotControls.Flash>0 && !PilotControls.Busy && (owner==battle.playerTank||muzzleTime<=0))
            {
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
                    var beam=beams[nextBeam++%beams.Length];beam.age=0;beam.life=index==2?.32f:index==1?.14f:.07f;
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
                            Particle(a,forward*6f,Color.Lerp(color,Color.white,.8f),.065f,.24f*flash,-2f*flash);
                    }
                }
                if(index==0 || index==2)
                    Particle(a,forward*1.2f+Vector3.up*.9f,new Color(.35f,.38f,.4f,.4f),.7f,.4f,1.3f,true);
            }
            if(impact)
            {
                if(index!=3)Stamp(b,forward,index==2?1.32f:.86f);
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
        public void Explosion(Vector3 p)
        {
            var blast=blasts[nextBlast++%blasts.Length];blast.age=0;blast.p=p;blast.ring.enabled=true;blast.light.transform.position=p;blast.light.enabled=BrowserGraphics.Level>0;
            if(Physics.Raycast(p+Vector3.up,Vector3.down,out var floor,4,1<<SandboxBattle.WorldLayer))
                Stamp(floor.point,Vector3.down,3.5f);
            blast.floor=floor.collider?floor.point.y+.08f:p.y-.3f;
            int n=BrowserGraphics.Level==0||PilotControls.Busy?8:18;
            // A low, hot core, then slower burning fuel rising into the smoke.
            for(int i=0;i<n/3;i++){
                Vector3 offset=Random.insideUnitSphere*.72f;
                Particle(p+offset,offset*1.8f+Vector3.up*(1.5f+.27f*i),
                    new Color(1,.78f,.26f,.92f),.47f+.056f*i,1.48f,.95f,false,0,true);
            }
            if(n>8)for(int i=0;i<10;i++){
                float angle=i*Mathf.PI*.2f;
                var radial=new Vector3(Mathf.Cos(angle),.1f,Mathf.Sin(angle));
                Particle(p+radial,radial*5,new Color(.43f,.36f,.29f,.56f),1.8f,.7f,2,true);
            }
            for(int i=0;i<n;i++)
            {
                Particle(p,Random.onUnitSphere*6,new Color(1,.3f,.03f),.5f,.5f,1.4f);
                if(i%2==0)Particle(p,Random.onUnitSphere*8+Vector3.up*4,new Color(1,.7f,.2f),.85f,.18f,-.12f,false,9);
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
        void Particle(Vector3 p,Vector3 velocity,Color color,float life,float size,float growth,bool smoke=false,float gravity=0,bool flame=false)
        {
            var puff=puffs[nextPuff++%puffs.Length];puff.age=0;puff.life=life;puff.size=size;puff.growth=growth;
            puff.flame=flame;puff.color=color;puff.velocity=velocity;puff.smoke=smoke;puff.gravity=gravity;puff.t.position=p;
            puff.t.localScale=Vector3.one*size;block.SetColor("_Color",color);puff.r.SetPropertyBlock(block);puff.t.gameObject.SetActive(true);
        }
        void Update()
        {
            // Pause freezes effects as well as combat. Result screens finish the final explosion.
            float dt=battle.EffectsPaused?0:Mathf.Min(Time.unscaledDeltaTime,.05f);
            muzzleTime-=dt;
            if(muzzleLight.enabled){
                muzzleLight.intensity=2.6f*PilotControls.Flash*Mathf.Clamp01(muzzleTime/.085f);
                muzzleLight.enabled=muzzleTime>0;
            }
            foreach(var scar in scars){
                if(scar==null||scar.life<=0)continue;
                scar.life-=dt;
                if(scar.life<=0){scar.renderer.enabled=false;continue;}
                block.SetColor("_Color",new Color(.035f,.023f,.016f,.93f*Mathf.Clamp01(scar.life/2)));
                scar.renderer.SetPropertyBlock(block);
            }
            if(!view)view=Camera.main;
            foreach(var p in puffs)
            {
                if(!p.t.gameObject.activeSelf)continue;p.age+=dt;
                if(p.age>=p.life){p.t.gameObject.SetActive(false);continue;}
                if(p.smoke)p.velocity=Vector3.Lerp(p.velocity,new Vector3(.25f,1.2f,0),1-Mathf.Exp(-dt));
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
                    p.t.localScale*=1-.65f*age;
                }
                if(p.smoke){
                    p.t.Rotate(0,0,age*68+p.size*135);
                    c.a*=Mathf.SmoothStep(0,1,age*9);
                }
                c.a*=1-age;block.SetColor("_Color",c);p.r.SetPropertyBlock(block);
            }
            foreach(var b in beams)
            {
                if(!b.line.enabled)continue;b.age+=dt;if(b.age>=b.life){b.line.enabled=false;continue;}
                Color c=b.color;c.a=1-b.age/b.life;b.line.startColor=b.line.endColor=c;
                b.line.startWidth=b.width;b.line.endWidth=b.width*.4f;
            }
            foreach(var blast in blasts)
            {
                if(blast.age>=3.6f)continue;
                float previous=blast.age;
                blast.age+=dt;
                if(previous<.22f && blast.age>=.22f)
                {
                    int count=BrowserGraphics.Level==0||PilotControls.Busy?3:9;
                    for(int j=0;j<count;j++)
                        Particle(blast.p,Random.insideUnitSphere*5+Vector3.up*6,new Color(1,.49f,.09f),.9f,.12f,-.08f,false,12);
                }
                bool lingering=BrowserGraphics.Level>0&&!PilotControls.Busy;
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
                float radius=.5f+blast.age*12;
                for(int i=0;i<49;i++){float a=i*Mathf.PI/24;blast.ring.SetPosition(i,blast.p+new Vector3(Mathf.Cos(a)*radius,blast.floor-blast.p.y,Mathf.Sin(a)*radius));}
                blast.ring.startWidth=blast.ring.endWidth=.25f*(1-blast.age/.5f);blast.ring.startColor=blast.ring.endColor=new Color(1,.55f,.15f,1-blast.age/.5f);
                blast.light.intensity=PilotControls.Flash*(2.7f*Mathf.Clamp01(1-blast.age/.16f)+.44f);
            }
            if(battle.EffectsPaused && !soundsStopped)foreach(var voice in voices)voice.Stop();
            soundsStopped=battle.EffectsPaused;
            for(int i=0;i<voices.Length;i++)voices[i].volume=voiceVolumes[i]*BattleSoundSettings.Weapons;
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
        void OnDestroy(){if(material)Destroy(material);if(beamMaterial)Destroy(beamMaterial);if(softParticle)Destroy(softParticle);for(int i=0;i<clips.Length;i++)if(generated[i] && clips[i])Destroy(clips[i]);}
    }
}
