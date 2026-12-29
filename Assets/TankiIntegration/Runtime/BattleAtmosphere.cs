using UnityEngine;
using System.Collections.Generic;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        readonly List<Object> atmosphereAssets=new List<Object>();
        readonly TrailRenderer[] treadPrints=new TrailRenderer[2];
        readonly List<Transform> markers=new List<Transform>();
        bool skySimple;
        float daylight,clearDistance,elapsedWeather,arrival;
        Quaternion midday;
        Color clearSky;
        Light daylightSource;
        ParticleSystem showers;
        Vector3 previousLocation;

        // World-space drift shared by the stack, rain and battle smoke.
        internal Vector3 Drift {get;private set;}=new Vector3(.65f,0,.18f);
        ParticleSystem stackSmoke;
        void NorthWeather()
        {
            if(frontier!=9)return;
            Debug.Log("WARDEN_V16: North station / four units / west roof breach");
            var plume=stackSmoke=WorkshopFX.Create(transform,new Vector3(-39,18,73),1,atmosphereAssets);
            var main=plume.main;main.useUnscaledTime=false;main.startLifetime=13;
            main.startSpeed=new ParticleSystem.MinMaxCurve(2.8f,4.1f);
            main.startSize=new ParticleSystem.MinMaxCurve(7,12);
            main.startColor=new Color(.12f,.115f,.11f,.58f);
            main.maxParticles=BrowserGraphics.Level>0?85:34;
            var shape=plume.shape;shape.radius=3;shape.angle=9;
            var emission=plume.emission;emission.rateOverTime=BrowserGraphics.Level>0?6:2.5f;
            var size=plume.sizeOverLifetime;size.enabled=true;
            size.size=new ParticleSystem.MinMaxCurve(1,AnimationCurve.Linear(0,.7f,1,2.8f));
            var velocity=plume.velocityOverLifetime;velocity.enabled=true;
            velocity.space=ParticleSystemSimulationSpace.World;velocity.x=2.2f;
            plume.Play();plume.Simulate(10,true,true,false);plume.Play();
        }

        internal Material TrackInk {get;private set;}
        internal void BurnEngine(Vector3 p){if(effects)effects.Burn(p);}
        float flyTime,boltEnd,nextBolt=9,rumbleAt=-1;
        LineRenderer lightning;
        void StormFront()
        {
            if(frontier!=9)return;
            if(rumbleAt>0 && elapsedWeather>=rumbleAt){effects.Thunder();rumbleAt=-1;}
            if(elapsedWeather>=nextBolt){
                nextBolt=elapsedWeather+17+6*Mathf.Sin(elapsedWeather);
                rumbleAt=elapsedWeather+1.8f;
                if(PilotControls.Flash>0){
                    if(!lightning){
                        lightning=new GameObject("Sheet lightning").AddComponent<LineRenderer>();
                        lightning.transform.SetParent(transform,false);
                        var ink=new Material(Shader.Find("Sprites/Default"));atmosphereAssets.Add(ink);
                        lightning.sharedMaterial=ink;lightning.positionCount=14;lightning.useWorldSpace=true;
                        lightning.startWidth=.56f;lightning.endWidth=.09f;
                    }
                    float targetX=48*Mathf.Cos(elapsedWeather*.6f);
                    for(int i=0;i<14;i++)
                        lightning.SetPosition(i,new Vector3(targetX+3*Mathf.Sin(i*4+elapsedWeather)+i*.54f,68-i*4,95));
                    boltEnd=elapsedWeather+.29f;
                }
            }
            if(!lightning)return;
            float glow=Mathf.Clamp01((boltEnd-elapsedWeather)/.29f)*PilotControls.Flash;
            lightning.enabled=glow>0;
            if(glow>0){
                lightning.startColor=lightning.endColor=new Color(.81f,.92f,1,glow);
                daylightSource.intensity+=glow*.83f;
                cameraRig.backgroundColor=RenderSettings.fogColor=Color.Lerp(RenderSettings.fogColor,new Color(.73f,.84f,1),glow*.46f);
            }
        }
        void NorthPass()
        {
            if(frontier!=9 || flyTime>=1)return;
            if(Input.anyKey||PilotControls.Motion<=0||watching||networkStarted||networkFinished){
                flyTime=1;arrival=1;cameraRig.fieldOfView=58;return;
            }
            flyTime=Mathf.Min(1,flyTime+Time.deltaTime/3.5f);
            float u=Mathf.SmoothStep(0,1,flyTime);
            var eye=cameraRig.transform;
            var pos=new Vector3(Mathf.Lerp(17,-32,u),34-13*u,-12+29*u);
            eye.position=pos;
            eye.LookAt(new Vector3(-6-22*u,16,72));
            cameraRig.fieldOfView=64-10*u;
            // Cut back to the collision-tested gameplay camera, never dolly through walls.
            if(flyTime>=1){arrival=1;cameraRig.fieldOfView=58;UpdateCamera(true);}
        }
        // Sacrificial scenery has no collision layer and never alters authoritative paths.
        readonly Transform[] sharedProps=new Transform[22];
        readonly float[] burningUntil=new float[4];
        readonly Light[] beacons=new Light[2];
        float nextFire,nextClick,nextSiren=14;
        int rubble;
        bool firstSync=true;
        float dose;
        void ZoneProps(Material wall,Material metal,Material stripe)
        {
            var red=new Material(metal){color=new Color(.51f,.13f,.065f)};
            var black=new Material(metal){color=new Color(.063f,.066f,.069f)};
            atmosphereAssets.Add(red);atmosphereAssets.Add(black);
            Vector2[] sites={new Vector2(-32,-12),new Vector2(32,12),new Vector2(-16,38),new Vector2(16,-38),
                new Vector2(-36,12),new Vector2(36,-12),new Vector2(-16,-48),new Vector2(16,48),new Vector2(42,45),new Vector2(-42,-45)};
            for(int i=0;i<sites.Length;i++){
                Vector3 p=new Vector3(sites[i].x,3,sites[i].y);
                if(!Physics.Raycast(p,Vector3.down,out var floor,6,1<<WorldLayer))continue;
                var root=sharedProps[12+i]=new GameObject(i<2?"Abandoned car":i<4?"Fuel tanker":i<6?"Brick wall":i<8?"Service bridge":"Power relay").transform;
                root.position=floor.point;markers.Add(root);
                void Part(float x,float y,float z,float w,float h,float d,Material m,bool round=false){
                    var o=GameObject.CreatePrimitive(round?PrimitiveType.Cylinder:PrimitiveType.Cube);
                    var c=o.GetComponent<Collider>();c.enabled=false;Destroy(c);
                    o.transform.SetParent(root,false);o.transform.localPosition=new Vector3(x,y,z);
                    o.transform.localScale=new Vector3(w,h,d);o.GetComponent<Renderer>().sharedMaterial=m;
                    if(round)o.transform.localRotation=Quaternion.Euler(x==0?90:0,0,x==0?0:90);
                }
                if(i>=8){
                    // Pre-separated concrete panels fit the existing debris pool.
                    for(int side=-1;side<=1;side+=2){
                        for(int row=0;row<2;row++)Part(2.1f*side,1.1f+2.2f*row,0,.28f,2.17f,3.6f,wall);
                        Part(0,3.75f,side*1.69f,4,1.3f,.21f,wall);
                        Part(-1.36f,1.52f,side*1.69f,1.22f,3,.22f,metal);
                        Part(1.36f,1.52f,side*1.69f,1.22f,3,.22f,metal);
                        Part(0,1.52f,side*1.68f,1.47f,3,.15f,black);
                        Part(0,3.7f,side*1.82f,1.8f,.36f,.05f,stripe);
                        Part(1.1f*side,4.55f,0,2.19f,.28f,3.95f,red);
                    }
                }else if(i<4){
                    Part(0,.61f,0,1.94f,.56f,4.2f,i<2?red:metal);
                    Part(0,1.12f,.72f,1.66f,.62f,i<2?1.96f:1.27f,black);
                    Part(0,1.5f,.72f,1.77f,.15f,i<2?2.14f:1.35f,i<2?red:stripe);
                    if(i>=2){
                        Part(0,1.37f,-1,1.49f,1.16f,1.49f,wall,true);
                        Part(0,1.37f,-1,1.51f,.21f,1.51f,red,true);
                    }
                    for(int s=-1;s<=1;s+=2){
                        Part(s*.64f,.67f,2.11f,.37f,.2f,.07f,stripe);
                        for(int e=-1;e<=1;e+=2)Part(s*.94f,.39f,e*1.28f,.78f,.13f,.78f,black,true);
                    }
                }else if(i<6){
                    for(int row=0;row<4;row++)for(int j=-1;j<=1;j++)
                        Part(j*1.48f+(row%2)*.17f,.29f+.58f*row,0,1.45f,.56f,.56f,row%2==0?wall:metal);
                }else{
                    for(int j=-2;j<=2;j++)Part(1.6f*j,3.16f,0,1.59f,.33f,1.8f,metal);
                    for(int e=-1;e<=1;e+=2){
                        Part(e*3.67f,1.5f,0,.58f,3,1.7f,wall);
                        Part(0,4.09f,e*.8f,8,.12f,.12f,stripe);
                        for(int j=-1;j<=1;j++)Part(j*3.8f,3.68f,e*.8f,.12f,.78f,.12f,metal);
                    }
                }
            }
            for(int i=0;i<2;i++){
                var l=beacons[i]=new GameObject("Emergency lamp").AddComponent<Light>();
                l.transform.SetParent(transform,false);
                l.transform.position=i==0?new Vector3(-32,2,-12):new Vector3(32,2,12);
                var lamp=new FieldArt.Parts();
                lamp.Lathe(Vector3.down*1.9f,.055f,.055f,1.85f,6,FieldArt.Steel,FieldArt.Ink);
                var amber=new Color(1,.22f,.045f,.95f);
                lamp.Lathe(Vector3.zero,.21f,.14f,.32f,8,amber,amber);
                lamp.Build(transform,"Hazard beacon").position=l.transform.position;
                l.color=new Color(1,.23f,.04f);l.range=10;l.shadows=LightShadows.None;
            }
        }
        void SyncRubble(int mask)
        {
            int change=mask^rubble;
            for(int i=0;i<sharedProps.Length;i++){
                var m=sharedProps[i];int bit=1<<i;
                if(!m||(change&bit)==0)continue;
                if(i<12 && foundations[i])foundations[i].SetActive((mask&bit)!=0);
                if((mask&bit)!=0){
                    markers.Remove(m);
                    if(!firstSync)Scatter(m,m.position,i);
                    m.gameObject.SetActive(false);
                }else{
                    m.gameObject.SetActive(true);markers.Add(m);
                    if(i>=12&&i<16)aftershock[i-12]=burningUntil[i-12]=0;
                }
            }
            firstSync=false;rubble=mask;
        }
        // Cosmetic only. Shared rubble bits are the sole authority for passability.
        struct Chip {
            public Transform body;
            public Renderer skin;
            public Vector3 velocity,spin;
            public float ground,wait,life;
            public bool hot;
        }
        readonly Chip[] chips=new Chip[48];
        readonly float[] aftershock=new float[4];
        readonly GameObject[] foundations=new GameObject[12];
        int chipIndex;
        float emberClock;
        void PrepareChips(){
            for(int i=0;i<chips.Length;i++){
                var piece=GameObject.CreatePrimitive(PrimitiveType.Cube);
                piece.name="Spall";
                var collider=piece.GetComponent<Collider>();
                collider.enabled=false;Destroy(collider);
                piece.transform.SetParent(transform,false);
                piece.SetActive(false);
                chips[i].body=piece.transform;
                chips[i].skin=piece.GetComponent<Renderer>();
                chips[i].skin.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            }
            Debug.Log("WARDEN_V18: 48 debris slots");
        }
        void Scatter(Transform original,Vector3 centre,int id)
        {
            bool hot=id>=12 && id<16;
            bool hut=id>=0 && id<12 && id%3==0;
            if(hot){
                burningUntil[id-12]=elapsedWeather+12;
                aftershock[id-12]=elapsedWeather+(id>=14?.83f:1.35f);
                effects.VehicleBlast(original.position+Vector3.up);
            }
            if(hut && foundations[id])foundations[id].SetActive(true);
            int limit=PilotControls.Busy||BrowserGraphics.Level==0?5:16;
            for(int j=0;j<original.childCount && j<limit;j++){
                var panel=original.GetChild(j);
                if(hut && panel.localPosition.y<1 && panel.localPosition.z<-.8f)continue;
                var skin=panel.GetComponent<Renderer>();
                if(!skin)continue;
                int slot=chipIndex++%chips.Length;
                var c=chips[slot];
                if(!c.body)break;
                var size=panel.lossyScale;
                if(hot)size=Vector3.Min(size,new Vector3(.95f,.6f,1.2f));
                var delta=Vector3.ClampMagnitude(panel.position-centre,2);
                float angle=(id*13+j)*2.4f;
                var outwards=new Vector3(Mathf.Cos(angle),0,Mathf.Sin(angle));
                c.body.SetPositionAndRotation(panel.position,panel.rotation);
                c.body.localScale=size;
                c.skin.sharedMaterial=skin.sharedMaterial;
                c.velocity=Vector3.ProjectOnPlane(delta,Vector3.up)*1.25f+outwards*(hot?3.4f:1.2f)+Vector3.up*(hot?4.8f:1.8f);
                c.spin=new Vector3(130+47*j,154,274-53*j);
                if(id>=0&&id<12&&!hut){
                    c.velocity+=original.right*((j%2==0?1:-1)*1.8f);
                    c.spin.z*=j%2==0?-1:1;
                }
                c.wait=hut?Mathf.Max(0,panel.localPosition.y-1)*.14f:0;
                c.life=hot?3.2f:2.7f;
                c.ground=original.position.y+Mathf.Min(size.x,size.y,size.z)*.5f;
                c.hot=hot&&j%3==0;
                c.body.gameObject.SetActive(true);
                chips[slot]=c;
            }
            effects.Crumble(centre);
            if(id<0)Destroy(original.gameObject);
        }
        void TickChips(){
            for(int i=0;i<4;i++){
                if(aftershock[i]<=0||elapsedWeather<aftershock[i])continue;
                aftershock[i]=0;
                if(!sharedProps[i+12]||sharedProps[i+12].gameObject.activeSelf)continue;
                var pos=sharedProps[i+12].position+Vector3.up*.95f;
                effects.VehicleBlast(pos);effects.Crumble(pos);
            }
            bool smoke=elapsedWeather>=emberClock;
            if(smoke)emberClock=elapsedWeather+.11f;
            float dt=Time.deltaTime;
            for(int i=0;i<chips.Length;i++){
                var c=chips[i];if(c.life<=0)continue;
                if(c.wait>0){chips[i].wait-=dt;continue;}
                c.life-=dt;
                if(c.life<=0)c.body.gameObject.SetActive(false);
                else {
                    var p=c.body.position+c.velocity*dt+Vector3.down*(4.905f*dt*dt);
                    c.velocity.y-=9.81f*dt;
                    if(p.y<c.ground){
                        p.y=c.ground;
                        c.velocity=new Vector3(c.velocity.x*.53f,c.velocity.y< -2?-c.velocity.y*.26f:0,c.velocity.z*.53f);
                        c.spin*=.25f;
                    }
                    c.body.position=p;
                    c.body.Rotate(c.spin*dt,Space.World);
                    if(c.hot && smoke && c.life>1.1f)effects.Burn(p);
                    if(c.life<.34f)c.body.localScale*=c.life/(c.life+dt);
                }
                chips[i]=c;
            }
        }
        void ZoneWeather()
        {
            float dark=.5f-.5f*Mathf.Cos(elapsedWeather*Mathf.PI/75);
            daylightSource.intensity*=1-.78f*dark;
            daylightSource.transform.rotation=Quaternion.AngleAxis(-95*dark,Vector3.right)*daylightSource.transform.rotation;
            RenderSettings.fogColor=cameraRig.backgroundColor=Color.Lerp(RenderSettings.fogColor,new Color(.065f,.094f,.17f),dark*.84f);
            float dist=999;
            foreach(var l in beacons)if(l){
                dist=Mathf.Min(dist,Vector3.Distance(playerTank.transform.position,l.transform.position));
                l.enabled=BrowserGraphics.Level>0&&!PilotControls.Busy&&PilotControls.Target!=30&&(playerTank.transform.position-l.transform.position).sqrMagnitude<34*34;
                l.intensity=2+PilotControls.Flash*1.8f*Mathf.Sin(elapsedWeather*5);
            }
            dose=Mathf.Clamp01((19-dist)/15+.42f*radiation);
            if(dose>0&&elapsedWeather>=nextClick){
                nextClick=elapsedWeather+Mathf.Lerp(.92f,.115f,dose);
                effects.Detector(false);
            }
            if(elapsedWeather>=nextSiren){nextSiren=elapsedWeather+52;effects.Detector(true);}
            if(elapsedWeather<nextFire)return;
            nextFire=elapsedWeather+(PilotControls.Busy?.39f:.16f);
            for(int i=0;i<4;i++)if(burningUntil[i]>elapsedWeather&&sharedProps[i+12])
                effects.Burn(sharedProps[i+12].position+Vector3.up*.58f);
        }
        void Checkpoints()
        {
            if(frontier!=9 && frontier!=8)return;
            Material Surface(Color tint){
                var m=new Material(Shader.Find("Standard")){color=tint};atmosphereAssets.Add(m);return m;
            }
            var cement=Surface(new Color(.53f,.51f,.45f));
            var roof=Surface(new Color(.22f,.27f,.28f));
            var stripe=Surface(new Color(.72f,.39f,.09f));
            int count=0;
            for(int side=-1;side<=1;side+=2)
            for(int k=0;k<6;k++){
                bool hut=k%3==0;
                Vector3 p=new Vector3(side*(hut?48:43),3,-35+k*14);
                if(!Physics.Raycast(p,Vector3.down,out var hit,5,1<<WorldLayer)||hit.normal.y<.96f||hit.point.y>.6f)continue;
                p=hit.point;
                if(Physics.CheckBox(p+Vector3.up*1.6f,new Vector3(1.62f,1.38f,1.55f),Quaternion.identity,1<<WorldLayer))continue;
                bool clear=true;foreach(var spawn in spawnPoints)if((spawn-p).sqrMagnitude<20)clear=false;
                if(!clear)continue;
                var root=new GameObject(hut?"Breakable sentry hut":"Concrete barricade").transform;
                root.position=p;markers.Add(root);sharedProps[(side<0?0:6)+k]=root;
                void Piece(float x,float y,float z,float w,float h,float d,Material mat){
                    var o=GameObject.CreatePrimitive(PrimitiveType.Cube);
                    var c=o.GetComponent<Collider>();c.enabled=false;Destroy(c);
                    o.transform.SetParent(root,false);o.transform.localPosition=new Vector3(x,y,z);
                    o.transform.localScale=new Vector3(w,h,d);o.GetComponent<Renderer>().sharedMaterial=mat;
                }
                if(hut){
                    count++;
                    // The back wall and a jagged plinth survive a collapsed checkpoint.
                    var stump=foundations[(side<0?0:6)+k]=new GameObject("Checkpoint remains");
                    stump.transform.position=p;
                    var liveRoot=root;root=stump.transform;
                    Piece(0,.64f,-1.04f,2.36f,1.28f,.16f,cement);
                    for(int b=0;b<5;b++){
                        float h=.18f+.09f*((b*7+k)%4);
                        Piece(-.92f+b*.46f,h*.5f,1.04f,.45f,h,.19f,cement);
                    }
                    Piece(1.09f,.94f,-1.04f,.15f,1.88f,.15f,roof);
                    stump.SetActive(false);root=liveRoot;
                    for(int j=-1;j<=1;j+=2){
                        Piece(0,.64f,j*1.04f,2.36f,1.28f,.16f,cement);
                        Piece(j*1.09f,.64f,0,.18f,1.28f,1.92f,cement);
                        for(int l=-1;l<=1;l+=2)Piece(j*1.09f,1.88f,l*1.04f,.16f,1.2f,.16f,roof);
                        Piece(j*.66f,2.56f,0,1.32f,.16f,2.65f,roof);
                    }
                    Piece(0,2.28f,1.05f,2.02f,.23f,.12f,stripe);
                }else{
                    for(int j=-1;j<=1;j++){
                        Piece(0,.18f,j*.87f,.82f,.36f,.86f,cement);
                        // Two separate, staggered slabs can tumble independently.
                        for(int seam=-1;seam<=1;seam+=2)
                            Piece(0,.59f,j*.87f+.215f*seam,.4f,.46f,.425f,j==0?stripe:cement);
                    }
                }
            }
            Debug.Log("WARDEN_V16: checkpoints "+count+" barricades "+(markers.Count-count));
            ZoneProps(cement,roof,stripe);
        }
        // Coarse friction bands shared with network/simulation.cjs.
        internal float GroundGrip(float x){
            float a=Mathf.Abs(x);
            if(frontier==10)return Mathf.Lerp(.72f,1,Mathf.Clamp01((a-2)/3));
            if(frontier==12)return Mathf.Lerp(1,.66f,Mathf.Clamp01((a-34)/9));
            if(frontier==0||frontier==11||frontier>=13)return Mathf.Lerp(.55f,.87f,Mathf.Clamp01((a-10)/4));
            if(frontier==8||frontier==9)return Mathf.Lerp(1,.73f,Mathf.Clamp01((a-28)/4));
            return 1;
        }
        // Keep the source transforms and materials for Scatter, but render one opaque
        // mesh per intact structure. No collider, marker or child-index changes.
        void BatchShells(){
            int sources=0,groups=0;
            foreach(var root in sharedProps){
                if(!root||root.childCount<2)continue;
                var vertices=new List<Vector3>();var colors=new List<Color>();var faces=new List<int>();
                var originals=new List<MeshRenderer>();
                foreach(Transform t in root){
                    var filter=t.GetComponent<MeshFilter>();var skin=t.GetComponent<MeshRenderer>();
                    if(!filter||!skin||!skin.enabled||!skin.sharedMaterial)continue;
                    var m=filter.sharedMesh;
                    if(!m||!m.isReadable||m.subMeshCount!=1||skin.sharedMaterial.renderQueue>2500)continue;
                    var c=skin.sharedMaterial.color;
                    var matrix=root.worldToLocalMatrix*t.localToWorldMatrix;
                    int offset=vertices.Count;
                    foreach(var v in m.vertices){
                        var q=matrix.MultiplyPoint3x4(v);
                        vertices.Add(q);
                        // Baked height shading. Alpha is reserved for emissive markings.
                        float shade=.68f+.32f*Mathf.Clamp01(q.y/1.6f);
                        colors.Add(new Color(c.r*shade,c.g*shade,c.b*shade,c.r>.6f&&c.g>.25f?.12f:0));
                    }
                    foreach(int n in m.triangles)faces.Add(n+offset);
                    originals.Add(skin);
                }
                if(originals.Count<2||vertices.Count>=65535)continue;
                var mesh=new Mesh{name="Intact shell"};
                mesh.SetVertices(vertices);mesh.SetColors(colors);mesh.SetTriangles(faces,0);mesh.RecalculateNormals();
                mesh.UploadMeshData(true);atmosphereAssets.Add(mesh);
                if(!shellPaint){shellPaint=new Material(Resources.Load<Shader>("FieldMetal"));atmosphereAssets.Add(shellPaint);}
                root.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
                var r=root.gameObject.AddComponent<MeshRenderer>();r.sharedMaterial=shellPaint;
                foreach(var old in originals)old.enabled=false;
                groups++;sources+=originals.Count;
            }
            Debug.Log("WARDEN_V25 shells "+sources+" -> "+groups);
        }
        Material shellPaint;
        void SetupAtmosphere(Light sun)
        {
            DressArena(sun);ambientBase=RenderSettings.ambientSkyColor;
            NorthWeather();Checkpoints();BatchShells();PrepareChips();
            daylightSource=sun;daylight=sun.intensity;midday=sun.transform.rotation;
            clearSky=RenderSettings.fogColor;clearDistance=RenderSettings.fogEndDistance;
            if(BrowserGraphics.Level>0&&!snowfall)
            {
                showers=WorkshopFX.Create(playerTank.transform,playerTank.transform.position+Vector3.up*11,2,atmosphereAssets);
                var main=showers.main;main.startLifetime=.94f;main.startSpeed=15;main.useUnscaledTime=false;
                main.startSize=.052f;main.startColor=new Color(.74f,.9f,1,.52f);
                var r=showers.GetComponent<ParticleSystemRenderer>();
                r.renderMode=ParticleSystemRenderMode.Stretch;r.velocityScale=.031f;r.lengthScale=1;
                var emission=showers.emission;emission.rateOverTime=0;showers.Play();
            }
            var rubber=new Material(Shader.Find("Sprites/Default"));atmosphereAssets.Add(rubber);
            var tread=new Texture2D(32,16,TextureFormat.RGBA32,true);
            for(int y=0;y<16;y++)for(int x=0;x<32;x++)
            {
                // Four identical pitches per metre, with a split lug and a worn shoulder.
                int across=Mathf.Min(y,15-y),phase=(x+across/2)%8;
                bool lug=phase<5 && across<7 && !(phase==2 && across==2);
                float wear=.72f+.28f*Mathf.PerlinNoise(x*.47f,y*.41f);
                tread.SetPixel(x,y,new Color(1,1,1,(lug?.86f:.13f)*wear*Mathf.Clamp01(across*.63f)));
            }
            atmosphereAssets.Add(tread);
            tread.Apply(true,true);TrackInk=rubber;rubber.mainTexture=tread;
            previousLocation=playerTank.transform.position;
            for(int i=0;i<2;i++)
            {
                var t=treadPrints[i]=new GameObject("Imprint").AddComponent<TrailRenderer>();
                t.emitting=false;t.sharedMaterial=rubber;t.time=PilotControls.Lean||BrowserGraphics.Level==0?6:18;
                t.startWidth=t.endWidth=.53f;t.textureMode=LineTextureMode.Tile;
                t.alignment=LineAlignment.TransformZ;t.minVertexDistance=.21f;
                t.startColor=PrintColor;t.endColor=Color.clear;
                t.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;t.receiveShadows=false;
            }
            var amber=new Material(Shader.Find("Standard")){color=new Color(.96f,.35f,.035f)};
            var chalk=new Material(Shader.Find("Standard")){color=new Color(.85f,.83f,.71f)};
            atmosphereAssets.Add(amber);atmosphereAssets.Add(chalk);
            for(int lane=0;lane<Mathf.Min(4,spawnPoints.Length);lane++)
            {
                Vector3 heading=Vector3.ProjectOnPlane(spawnPoints[(lane+1)%spawnPoints.Length]-spawnPoints[lane],Vector3.up).normalized;
                for(int j=0;j<3;j++)
                {
                    var p=spawnPoints[lane]+heading*(10+lane*2)+Vector3.Cross(Vector3.up,heading)*(3+j*1.28f);
                    if(!Physics.Raycast(p+Vector3.up*2.5f,Vector3.down,out var hit,5,1<<WorldLayer)||hit.normal.y<.87f)continue;
                    var root=new GameObject("Breakable marker").transform;markers.Add(root);
                    root.position=hit.point;root.rotation=Quaternion.LookRotation(heading,hit.normal);
                    for(int n=0;n<4;n++)
                    {
                        var panel=GameObject.CreatePrimitive(PrimitiveType.Cube);
                        var collider=panel.GetComponent<Collider>();collider.enabled=false;Destroy(collider);
                        panel.transform.SetParent(root,false);
                        panel.transform.localPosition=Vector3.up*(.13f+.25f*n);
                        float size=.46f-.075f*n;
                        panel.transform.localScale=new Vector3(size,.25f,size);
                        panel.GetComponent<Renderer>().sharedMaterial=n==2?chalk:amber;
                    }
                }
            }
        }
        internal void BreakAlong(Vector3 start,Vector3 end)
        {
            Vector3 delta=end-start;
            if(delta.sqrMagnitude<.001f)return;
            BreakNearby(start,0,new Ray(start,delta.normalized),delta.magnitude);
        }
        internal void BreakNearby(Vector3 centre,float radius,Ray path=default,float range=0)
        {
            for(int i=markers.Count-1;i>=0;i--){
                Transform m=markers[i];
                int id=System.Array.IndexOf(sharedProps,m);
                if(networkActive&&id>=0)continue;
                bool hut=id>=0&&id<12?id%3==0:m.childCount>8;
                if(range>0){
                    var bounds=new Bounds(m.position+Vector3.up*(hut?1.32f:.5f),
                        hut?new Vector3(2.5f,2.64f,2.5f):m.childCount==9?new Vector3(.82f,.85f,2.6f):new Vector3(.46f,1,.46f));
                    if(!bounds.IntersectRay(path,out var distance)||distance>range)continue;
                    centre=path.GetPoint(distance);
                }else if((m.position-centre).sqrMagnitude>radius*radius)continue;
                markers.RemoveAt(i);
                Scatter(m,centre,id);
                if(id>=0)m.gameObject.SetActive(false);
            }
        }
        void CollapseMarkers(BattleTank tank)
        {
            if(tank&&!tank.dead)BreakNearby(tank.transform.position,2.145f);
        }
        [System.Serializable] public class CupFlag {public Vector3 home,pos;public string bearer;public float reset;}
        [System.Serializable] public class CupWall {public Vector3 p,size;}
        [System.Serializable] public class CupDrop {public Vector3 p;public float high;public int kind;}
        [System.Serializable] public class RepairSpot {public bool live;public int id;public Vector3 pos;public float wait;}
        [System.Serializable] public class CupFrame {
            public RepairSpot station;
            public string passTo,zoneBlock;
            public bool caravan,underAttack;
            public int stage,blueInside,redInside;
            public Vector3 nextZone,alternateZone;
            public float moveIn;
            public int sport,sector,owner;
            public CupFlag ball;
            public Vector3 zone;
            public float progress;
            public bool contested;
            public string[] champions;
            public int atlas,broken,cracked,strike;
            public int[] tiles;
            public bool night;
            public float rockX,rockZ,hitX,hitZ,eta;
            public int operation;
            public string task,report;
            public Vector3 waypoint;
            public float radius;
            public string title;
            public CupWall[] walls;
            public CupFlag[] flags;
            public CupDrop gold;
            public int drone;
            public float boost,weather;
        }
        CupFrame cup;
        Transform safeRing;
        int strips25;
        Transform[] banners=new Transform[2];
        Transform crate,chute,escort;
        Light sweep;
        readonly Transform[] fabric=new Transform[24];
        readonly float[] sway=new float[24],windSpeed=new float[24];
        static readonly Color royal=new Color(.09f,.56f,1,.72f),ruby=new Color(1,.16f,.074f,.72f);
        void InstallCup(CupFrame state){
            if(state.atlas>0)BuildAtlas(state);
            if(state.atlas==8)InstallRebirth38(state);
            strips25=state.sport>0||state.operation>0?0:PilotControls.Target==30?3:state.atlas==8&&CompactFront?4:12;
            Debug.Log("IRON25 mode "+state.operation+" strips "+strips25);
            if(state.operation==3){
                var ring=new FieldArt.Parts();
                for(int k=0;k<96;k++){
                    float a=k*Mathf.PI/48;
                    ring.Box(new Vector3(Mathf.Cos(a),0,Mathf.Sin(a)),new Vector3(.025f,6,.025f),ruby);
                }
                safeRing=ring.Build(transform,"Radiation perimeter");
            }
            var art=new FieldArt.Parts();
            int sector=frontier==5?0:frontier==6?2:1;
            var primary=sector==0?royal:sector==1?FieldArt.Amber:FieldArt.Ice;
            var basePaint=sector==0?new Color(.17f,.23f,.34f,0):sector==1?new Color(.69f,.39f,.18f,0):new Color(.55f,.62f,.67f,0);
            foreach(var w in state.walls){
                var block=new GameObject("Cup cover");block.layer=WorldLayer;block.transform.SetParent(transform,false);
                block.transform.position=w.p;block.AddComponent<BoxCollider>().size=w.size;
                art.Box(w.p,w.size,basePaint);
                var top=w.p+Vector3.up*w.size.y*.5f;
                art.Box(top,new Vector3(w.size.x+.14f,.21f,w.size.z+.14f),FieldArt.Ink);
                art.Box(top-Vector3.up*.4f,new Vector3(w.size.x+.035f,.14f,w.size.z+.035f),primary);
                for(int x=-1;x<=1;x+=2)for(int z=-1;z<=1;z+=2)
                    art.Box(w.p+new Vector3(x*w.size.x*.48f,0,z*w.size.z*.48f),new Vector3(.48f,w.size.y,.48f),FieldArt.Steel);
            }
            for(int i=0;i<20&&state.atlas==0;i++){
                float a=i*18;
                var dir=Quaternion.Euler(0,a,0)*Vector3.forward;
                var p=dir*(90+6*Mathf.Cos(i*8));
                if(sector==0){
                    float h=18+i*13%32;
                    art.Box(p+Vector3.up*(h/2-2),new Vector3(10,h,9),basePaint,a);
                    for(int f=3;f<h-2;f+=3)
                        art.Box(p+Vector3.up*f-dir*4.54f,new Vector3(8,.48f,.15f),f%2==1?royal:ruby,a);
                }else if(sector==1){
                    art.Lathe(p-Vector3.up*5,17,3+i%7,12+i*7%19,7,basePaint,FieldArt.Steel);
                    art.Lathe(p+Vector3.up*3,12,9,1,7,FieldArt.Ink,basePaint);
                }else{
                    art.Lathe(p,7,7,7,12,basePaint,FieldArt.Steel);
                    art.Lathe(p+Vector3.up*7,7,2,4,12,basePaint,basePaint);
                    art.Lathe(p+Vector3.up*5,7.1f,7.1f,.6f,12,primary,primary);
                    art.Box(p+Vector3.up*16,new Vector3(.4f,13,.4f),FieldArt.Steel);
                    art.Box(p+Vector3.up*23,Vector3.one,FieldArt.Amber);
                }
            }
            for(int i=0;i<2;i++){
                var tint=i==0?royal:ruby;
                Vector3 home=state.flags[i].home;
                art.Lathe(home,3.6f,3.6f,.13f,28,tint,tint);
                art.Lathe(home+Vector3.up*.13f,3.2f,3.2f,.04f,28,FieldArt.Ink,FieldArt.Ink);
                var pole=new FieldArt.Parts();
                pole.Lathe(Vector3.zero,.09f,.06f,4.4f,6,FieldArt.Steel,FieldArt.Steel);
                pole.Lathe(Vector3.up*4.4f,.16f,.04f,.23f,6,tint,tint);
                banners[i]=pole.Build(transform,"Standard");
                if(strips25==0)banners[i].gameObject.SetActive(false);
                // Reduce separate moving meshes on handhelds.
                for(int j=0;j<strips25;j++){
                    var strip=new FieldArt.Parts();
                    strip.Box(new Vector3(.105f,-.7f,0),new Vector3(.22f,1.4f,.036f),tint);
                    strip.Box(new Vector3(.105f,-.3f-j*.055f,0),new Vector3(.22f,.16f,.045f),Color.white);
                    fabric[12*i+j]=strip.Build(banners[i],"Silk");
                    fabric[12*i+j].localScale=new Vector3(12f/strips25,1,1);
                }
            }
            art.Build(transform,"Cup sector");
            var cargo=new FieldArt.Parts();
            cargo.Box(Vector3.zero,Vector3.one*1.48f,FieldArt.Amber);
            for(int j=-1;j<=1;j+=2){
                cargo.Box(Vector3.right*.46f*j,new Vector3(.18f,1.56f,1.56f),FieldArt.Ink);
                cargo.Box(Vector3.forward*.46f*j,new Vector3(1.56f,1.56f,.18f),FieldArt.Ink);
            }
            crate=cargo.Build(transform,"Gold");
            var sail=new FieldArt.Parts();
            sail.Lathe(Vector3.up*3.6f,2.5f,1.9f,.87f,12,primary,FieldArt.Amber);
            sail.Lathe(Vector3.up*4.47f,1.9f,.37f,.53f,12,primary,FieldArt.Amber);
            for(int i=0;i<8;i++){
                var d=Quaternion.Euler(0,i*45,0)*Vector3.right;
                Vector3 a=d*.49f+Vector3.up*.56f,b=d*2.44f+Vector3.up*3.61f,w=Vector3.Cross(d,Vector3.up)*.028f;
                sail.Face(a-w,b-w,b+w,a+w,Color.white);sail.Face(a+w,b+w,b-w,a-w,Color.white);
            }
            chute=sail.Build(crate,"Canopy");
            var drone=new FieldArt.Parts();
            drone.Box(Vector3.zero,new Vector3(1,.4f,.84f),FieldArt.Steel);
            drone.Box(Vector3.forward*.45f,new Vector3(.72f,.18f,.08f),primary);
            for(int i=0;i<4;i++){
                var p=Quaternion.Euler(0,i*90+45,0)*Vector3.right*.77f;
                drone.Lathe(p,.36f,.4f,.18f,9,FieldArt.Ink,primary);
            }
            escort=drone.Build(transform,"Escort");
            sweep=new GameObject("Patrol light").AddComponent<Light>();sweep.transform.SetParent(transform,false);
            sweep.type=LightType.Spot;sweep.color=new Color(.81f,.88f,1);sweep.spotAngle=39;sweep.range=49;sweep.shadows=LightShadows.None;
            Debug.Log("WARDEN_V17: "+state.title+" / "+state.walls.Length+" covers");
        }
        void CupTick(){
            if(cup==null)return;
            if(cup.atlas==8)TickRebirth38();
            float time=elapsedWeather;
            for(int i=0;i<2;i++){
                var f=cup.flags[i];var pole=banners[i];
                pole.position=!string.IsNullOrEmpty(f.bearer)&&peers.TryGetValue(f.bearer,out var carrier)&&carrier?carrier.Target:f.pos;
                Vector3 edge=Vector3.up*4.32f;
                float dt=Mathf.Min(Time.deltaTime,.034f);
                for(int j=0;j<strips25;j++){
                    int k=i*12+j;
                    float target=(19+cup.weather*21)*Mathf.Sin(time*5-j*.47f+i);
                    if(j>0)target=Mathf.Lerp(target,sway[k-1],.32f);
                    windSpeed[k]+=((target-sway[k])*145-16*windSpeed[k])*dt;
                    sway[k]+=windSpeed[k]*dt;
                    var panel=fabric[k];panel.localPosition=edge;
                    panel.localRotation=Quaternion.Euler(0,28+sway[k],-4-j*.38f);
                    edge+=panel.localRotation*Vector3.right*(2.52f/strips25);
                }
            }
            crate.gameObject.SetActive(cup.gold!=null && cup.gold.kind>0);
            if(crate.gameObject.activeSelf){
                float h=cup.gold.high;
                crate.position=cup.gold.p+Vector3.up*(h+.85f)+Vector3.right*Mathf.Sin(time*2)*Mathf.Min(1,h*.35f);
                chute.gameObject.SetActive(h>.05f);chute.localRotation=Quaternion.Euler(0,0,8*Mathf.Sin(time*2));
            }
            escort.gameObject.SetActive(cup.boost>0&&!playerTank.dead);
            if(escort.gameObject.activeSelf){
                escort.position=playerTank.Target+Vector3.up*(2.8f+.24f*Mathf.Sin(time*3))+Quaternion.Euler(0,time*96,0)*Vector3.right*2;
                escort.rotation=playerTank.turret.rotation;
            }
            sweep.enabled=!CompactFront&&!PilotControls.Busy;
            sweep.intensity=6;sweep.transform.position=playerTank.transform.position+new Vector3(10,24,12);
            sweep.transform.LookAt(playerTank.transform.position+new Vector3(17*Mathf.Cos(time*.63f),0,17*Mathf.Sin(time*.63f)));
            daylightSource.intensity*=.47f+.3f*(1-cup.weather);
            RenderSettings.fogColor=cameraRig.backgroundColor=Color.Lerp(RenderSettings.fogColor,frontier<0?new Color(.56f,.34f,.16f):new Color(.06f,.09f,.2f),.67f);
        }
        void CupHud(){
            if(cup==null||networkFinished||warming||focusHud)return;
            DrawObjective40();
            if(cup.sport>0)return;
            if(cup.operation>0){
                var v=playerTank.transform.InverseTransformPoint(cup.waypoint);
                bool danger=cup.radius>0 && new Vector2(v.x,v.z).magnitude>cup.radius;
                string dir=Mathf.Abs(v.x)>Mathf.Abs(v.z)?(v.x>0?"→":"←"):(v.z>0?"↑":"↓");
                HudPanel(new Rect(553,99,494,42),danger?Coral:Mint);
                Text(dir+"  "+(danger?"ВНЕ ЗОНЫ":cup.task)+"  "+Mathf.RoundToInt(v.magnitude)+" м",562,104,480,31,smallStyle);
                return;
            }
            int side=playerTank.team==1?1:0;
            var ours=cup.flags[side];var theirs=cup.flags[1-side];
            bool carrying=!watching && !string.IsNullOrEmpty(networkId) && theirs.bearer==networkId;
            bool defend=FlagAway(ours);
            Vector3 target=carrying?ours.home:defend?ours.pos:theirs.pos;
            Vector3 delta=target-playerTank.transform.position;
            float angle=Vector3.SignedAngle(Vector3.ProjectOnPlane(cameraRig.transform.forward,Vector3.up),Vector3.ProjectOnPlane(delta,Vector3.up),Vector3.up);
            string task=FlagOrder(carrying,defend,!string.IsNullOrEmpty(theirs.bearer),GameLanguage.Current=="en");
            string arrow=Mathf.Abs(angle)<18?"↑":Mathf.Abs(angle)>153?"↓":angle>0?"→":"←";
            HudPanel(new Rect(665,99,395,42),defend?Coral:Mint);
            if(carrying)HomeBadge(defend);
            // While blocked, never point at a hidden bearer or invite a delivery at the empty base.
            string hint=defend&&(carrying||!string.IsNullOrEmpty(ours.bearer))?task:arrow+"   "+task+"   "+Mathf.RoundToInt(delta.magnitude)+" м";
            Text(hint,carrying?728:679,104,carrying?330:375,31,smallStyle);
            string note=cup.boost>0?(cup.drone==1?"Ремонт":cup.drone==2?"Ускорение":"Заряд щита")+"  "+Mathf.CeilToInt(cup.boost)+" с":
                cup.gold!=null&&cup.gold.kind>0?"Золотой груз  ·  "+Mathf.RoundToInt(Vector3.Distance(playerTank.transform.position,cup.gold.p))+" м":"";
            if(note!="")Text(note,38,275,390,34,smallStyle);
        }
        internal float ViewDistanceSquared(Vector3 p)=>cameraRig?(cameraRig.transform.position-p).sqrMagnitude:0;
        internal Color PrintColor=>frontier==0||frontier>=13?new Color(.23f,.37f,.51f,.59f):
            frontier==8||frontier==9?new Color(.075f,.048f,.027f,.8f):new Color(.26f,.145f,.057f,.57f);
        float radiation;
        Color ambientBase;
        void FieldConditions()
        {
            Shader.SetGlobalFloat("_WardenThermal",PilotControls.Thermal?1:0);
            float cycle=networkActive?Mathf.Repeat(180-remaining,70):elapsedWeather%70;
            radiation=frontier==9?Mathf.SmoothStep(0,1,Mathf.Clamp01(Mathf.Min((cycle-16)/6,(42-cycle)/7))):0;
            if(radiation>0){
                Drift+=new Vector3(3.4f,0,-1)*radiation;
                daylightSource.intensity*=1-.39f*radiation;
                RenderSettings.fogEndDistance=Mathf.Lerp(RenderSettings.fogEndDistance,Mathf.Max(RenderSettings.fogStartDistance+17,71),radiation);
                RenderSettings.fogColor=Color.Lerp(RenderSettings.fogColor,new Color(.45f,.55f,.31f),radiation*.86f);
            }
            bool dark=PilotControls.Night||PilotControls.Thermal;
            RenderSettings.ambientSkyColor=dark?new Color(.15f,.22f,.34f):ambientBase;
            if(dark){
                daylightSource.intensity*=PilotControls.Thermal?.23f:.4f;
                RenderSettings.fogColor=Color.Lerp(RenderSettings.fogColor,new Color(.035f,.075f,.16f),.86f);
            }
            cameraRig.backgroundColor=RenderSettings.fogColor;
        }
        void TickAtmosphere()
        {
            if(!daylightSource||!Running)return;
            elapsedWeather+=Time.deltaTime;TickChips();
            if(arrival<1)
            {
                // Dolly along the collision-tested boom. Gameplay input takes precedence.
                arrival=Input.anyKey?1:Mathf.Clamp01(arrival+Time.deltaTime/1.6f);
                float amount=1-Mathf.SmoothStep(0,1,arrival);
                cameraRig.fieldOfView=58+amount*10;
                if(!cameraObstructed&&!watching)
                {
                    var eye=cameraRig.transform;
                    eye.position=Vector3.Lerp(eye.position,playerTank.transform.position+Vector3.up*.8f,amount*.28f);
                    eye.LookAt(Vector3.Lerp(eye.position+eye.forward*10,playerTank.transform.position+Vector3.up*1.45f,amount));
                }
            }
            float cloud=Mathf.SmoothStep(0,1,.5f-.5f*Mathf.Cos(elapsedWeather*.092f));
            if(frontier==9)cloud=.53f+.47f*cloud;
            if(frontier==5)cloud=.77f+.23f*cloud;
            if(frontier==3||frontier==6)cloud*=.35f;
            if(frontier==7)cloud=.45f+.55f*cloud;
            float gust=Mathf.Sin(elapsedWeather*.51f)+.45f*Mathf.Sin(elapsedWeather*1.4f);
            Drift=new Vector3((frontier==9?1.55f:.7f)+.36f*gust,0,.48f*Mathf.Sin(elapsedWeather*.31f));
            if(stackSmoke){
                var airflow=stackSmoke.velocityOverLifetime;
                airflow.x=Drift.x*1.45f;airflow.z=Drift.z;
            }
            if(cup!=null)cloud=cup.weather;
            AnimateSky(cloud);
            daylightSource.intensity=daylight*(1-.39f*cloud);
            daylightSource.transform.rotation=Quaternion.AngleAxis(13*Mathf.Sin(elapsedWeather*.029f),Vector3.up)*midday;
            cameraRig.backgroundColor=RenderSettings.fogColor=Color.Lerp(clearSky,frontier==5?new Color(.07f,.05f,.17f):new Color(.39f,.46f,.53f)*daylight,.64f*cloud);
            RenderSettings.fogEndDistance=Mathf.Lerp(clearDistance,Mathf.Max(RenderSettings.fogStartDistance+30,clearDistance*.59f),cloud);
            if(frontier==9){
                // Preserve the north silhouette in overcast weather.
                RenderSettings.fogEndDistance=Mathf.Lerp(184,152,cloud);
                var haze=Color.Lerp(new Color(.77f,.56f,.38f),new Color(.44f,.49f,.51f),cloud);
                cameraRig.backgroundColor=RenderSettings.fogColor=haze;
                daylightSource.color=Color.Lerp(new Color(1,.72f,.49f),new Color(.85f,.88f,.94f),cloud);
            }
            if(frontier==8||frontier==9)ZoneWeather();
            StormFront();NorthPass();CupTick();FieldConditions();
            if(cup!=null&&cup.atlas>0)AtlasTick();
            if(safeRing)safeRing.localScale=new Vector3(cup.radius,1,cup.radius);
            if(cup!=null&&cup.operation==4){
                daylightSource.intensity*=.46f;
                cameraRig.backgroundColor=RenderSettings.fogColor=new Color(.043f,.076f,.155f);
                RenderSettings.fogEndDistance=RenderSettings.fogStartDistance+42;
            }
            if(weatherSky){
                weatherSky.SetColor("_Horizon",RenderSettings.fogColor);
                weatherSky.SetVector("_SunDir",-daylightSource.transform.forward);
                weatherSky.SetFloat("_Cloud",cloud);
                bool simple=PilotControls.Busy||PilotControls.Compact||BrowserGraphics.Level==0;
                if(simple!=skySimple){
                    skySimple=simple;
                    if(simple)weatherSky.EnableKeyword("LOW_SKY");else weatherSky.DisableKeyword("LOW_SKY");
                }
            }
            if(showers){
                var wind=showers.velocityOverLifetime;
                wind.enabled=true;wind.space=ParticleSystemSimulationSpace.World;
                wind.x=Drift.x*2+cloud*2;wind.z=Drift.z*2;
                var e=showers.emission;e.rateOverTime=(frontier>=13||cup!=null&&frontier==6?0:PilotControls.Busy?48:PilotControls.Lean?96:320)*Mathf.InverseLerp(.43f,1,cloud);
                if(cup!=null&&cup.atlas>0)showers.transform.position=playerTank.transform.position+Vector3.up*16;
                if(cup!=null&&frontier<0){var sand=showers.main;sand.startColor=new Color(.9f,.56f,.21f,.5f);sand.startSpeed=3;wind.x=12;}}
            if(snowfall){var e=snowfall.emission;e.rateOverTime=(55+cloud*82)*(PilotControls.Busy?.3f:1);}
            var tr=playerTank.transform;
            float travel=(tr.position-previousLocation).sqrMagnitude;previousLocation=tr.position;
            for(int i=0;i<2;i++)
            {
                var t=treadPrints[i];
                if(playerTank.dead||travel>20||!Physics.Raycast(tr.position+tr.right*(i==0?-1.25f:1.25f)+Vector3.up*.94f,
                    Vector3.down,out var hit,1.74f,1<<WorldLayer)||hit.normal.y<.5f)
                {
                    t.emitting=false;t.Clear();continue;
                }
                var foot=hit.point+hit.normal*.04f;
                float slip=(foot-t.transform.position).sqrMagnitude;
                t.transform.SetPositionAndRotation(foot,Quaternion.LookRotation(hit.normal,tr.forward));
                t.emitting=slip>.000001f && slip<20;
            }
            CollapseMarkers(playerTank);
            foreach(var bot in bots)CollapseMarkers(bot);
        }
        void ReleaseAtmosphere(){Shader.SetGlobalFloat("_WardenThermal",0);foreach(var asset in atmosphereAssets)if(asset)Destroy(asset);}
    }
}
