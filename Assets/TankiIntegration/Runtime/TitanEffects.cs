using UnityEngine;
using UnityEngine.Rendering;
using System.Collections.Generic;
using static UnityEngine.Mathf;
namespace TankiIntegration
{
    public sealed partial class TitanOps
    {
        struct Spark
        {
            public Vector3 p,v;
            public float time,ttl,size;
            public Color c;
            public bool streak;
        }
        static readonly Color Ice=new Color(.21f,.91f,1), Flame=new Color(1,.43f,.11f), Red=new Color(1,.25f,.25f);
        readonly Spark[] sparks=new Spark[512];
        readonly List<Vector3> verts=new List<Vector3>(4096),tex=new List<Vector3>(4096);
        readonly List<Color32> tint=new List<Color32>(4096);
        readonly List<int> tris=new List<int>(6144);
        readonly AudioClip[] samples=new AudioClip[4];
        AudioSource sound;
        Material skies,fx;
        Mesh pool;
        int cursor;
        void SetupFx()
        {
            skies=new Material(Resources.Load<Shader>("TitanSky"));
            fx=new Material(Resources.Load<Shader>("TitanFx"));
            var obj=new GameObject("Beacons and ordnance",typeof(MeshRenderer),typeof(MeshFilter));
            var renderer=obj.GetComponent<MeshRenderer>();
            renderer.sharedMaterial=fx;renderer.shadowCastingMode=ShadowCastingMode.Off;
            renderer.receiveShadows=false;pool=new Mesh{name="Arena streams"};pool.MarkDynamic();
            obj.GetComponent<MeshFilter>().sharedMesh=pool;
            sound=gameObject.AddComponent<AudioSource>();
            sound.spatialBlend=0;sound.playOnAwake=false;
            // Short procedural transients, created only on startup.
            var r=new System.Random(40);
            for(int n=0;n<samples.Length;n++){
                float[] wave=new float[n==0?4100:12500];
                for(int j=0;j<wave.Length;j++){
                    float t=j/22050f,f=(float)j/wave.Length;
                    float noise=(float)r.NextDouble()*2-1;
                    float pulse=n==3?Sin(t*4700)*.18f:
                        n==1?noise*.28f+Sin(t*(680+1250*f))*.17f:
                        noise*(n==0?.35f:.5f)+Sin(t*(n==0?860:460)*(1-.5f*f))*.42f;
                    wave[j]=pulse*(1-f)*(1-f)*Min(j*.024f,1);
                }
                samples[n]=AudioClip.Create("Pulse "+n,wave.Length,1,22050,false);samples[n].SetData(wave,0);
            }
        }
        void Sound(int id){if(sound && sound.enabled)sound.PlayOneShot(samples[id],.56f);}
        static Color Hex(int n)=>new Color32((byte)(n>>16),(byte)(n>>8),(byte)n,255);
        void SetupSky()
        {
            bool night=map==1;
            skies.SetColor("_Haze",Hex(night?0x9F88B3:0xF9D3A3));
            skies.SetColor("_High",Hex(night?0x293663:0x508BC5));
            RenderSettings.skybox=skies;RenderSettings.sun=sun;
            RenderSettings.ambientMode=AmbientMode.Trilight;
            RenderSettings.ambientSkyColor=Hex(night?0x8596cb:0xb5d7f8);
            RenderSettings.ambientEquatorColor=Hex(night?0x9290ac:0xd7c8b5);
            RenderSettings.ambientGroundColor=Hex(night?0x444567:0x886951);
            sun.intensity=night?.88f:1.15f;sun.color=Hex(night?0xabcaff:0xffebc9);
            RenderSettings.fog=true;RenderSettings.fogMode=FogMode.Linear;
            RenderSettings.fogColor=Hex(night?0x8987ab:0xd8c7b7);
            RenderSettings.fogStartDistance=night?38:60;RenderSettings.fogEndDistance=night?124:175;
        }
        void ClearFx()
        {
            System.Array.Clear(sparks,0,sparks.Length);System.Array.Clear(missiles,0,missiles.Length);
        }
        void Push(Spark s){sparks[cursor]=s;cursor=(cursor+1)%(eco?224:512);}
        void Puff(Vector3 p,float size,Color c,float life,Vector3 v)
        {Push(new Spark{p=p,v=v,size=size,c=c,time=life,ttl=life});}
        void Trail(Vector3 p,Vector3 end,float size,Color c,float life)
        {Push(new Spark{p=p,v=end-p,size=size,c=c,time=life,ttl=life,streak=true});}
        void Smoke(Vector3 p)
        {
            Puff(p,.23f,new Color(.42f,.44f,.51f,.77f),eco?.33f:.59f,Vector3.up*.65f);
            if(!eco)Puff(p,.19f,new Color(1,.76f,.35f),.095f,Vector3.zero);
        }
        void Burst(Vector3 p,float size)
        {
            burstFrame=true;
            Puff(p,size,Flame,.21f,Vector3.up);
            Puff(p,size*.64f,Color.white,.097f,Vector3.zero);
            if(size>1 || !eco)Puff(p,size*.63f,new Color(.13f,.135f,.16f,.92f),.68f,Vector3.up*2);
            for(int n=0;n<(size>1?9:3);n++){
                var v=Random.onUnitSphere*6;v.y=Abs(v.y)+1;
                Puff(p,.064f,Flame,.32f,v);
            }
        }
        static Vector3 V(float x,float y,float z)=>new Vector3(x,y,z);
        readonly Vector3[] circle=new Vector3[49];
        void SetupFlags(){
            for(int i=0;i<circle.Length;i++)circle[i]=V(Cos(i*PI/24),0,Sin(i*PI/24));
        }
        readonly Color[] beaconTints=new Color[3];
        void RefreshFlags(){
            for(int n=0;n<3;n++){
                var pt=match.points[n];
                beaconTints[n]=pt.contested?Flame:pt.owner==0?Ice:pt.owner==1?Red:new Color(.95f,.94f,.78f);
            }
        }
        void Quad(Vector3 a,Vector3 b,Vector3 c,Vector3 d,Color col,bool soft=false)
        {
            int start=verts.Count;
            verts.Add(a);verts.Add(b);verts.Add(c);verts.Add(d);
            float z=soft?1:0;
            tex.Add(V(-1,-1,z));tex.Add(V(-1,1,z));tex.Add(V(1,1,z));tex.Add(V(1,-1,z));
            Color32 colour=col;
            tint.Add(colour);tint.Add(colour);tint.Add(colour);tint.Add(colour);
            tris.Add(start);tris.Add(start+1);tris.Add(start+2);tris.Add(start);tris.Add(start+2);tris.Add(start+3);
        }
        void Billboard(Vector3 p,Vector3 r,Vector3 u,Color c)
        {Quad(p-r-u,p-r+u,p+r+u,p+r-u,c,true);}
        readonly bool trailsOff=System.Array.IndexOf(System.Environment.GetCommandLineArgs(),"-titans-no-trails")>=0;
        readonly bool sixTracks=System.Array.IndexOf(System.Environment.GetCommandLineArgs(),"-titans-six-tracks")>=0;
        public static float TrailLife(bool reduced,float distance)=> (reduced?.22f:.44f)*Lerp(.32f,1,InverseLerp(3,9,distance));
        void TrackDust(Pilot b,Vector3 previous){
            if(trailsOff || sixTracks&&b.id%6>=3 || b.traceAt>clock || (b.p-previous).sqrMagnitude<.0004f)return;
            b.traceAt=clock+(eco?.115f:.073f);
            bool asphalt=Abs(Abs(b.p.x)-(map==1?33.5f:32))<4.5f||Abs(b.p.z)<4.25f;
            var tone=asphalt?new Color(.39f,.52f,.65f,.40f):map==1?new Color(.6f,.83f,1,.46f):new Color(.91f,.66f,.38f,.43f);
            float life=TrailLife(eco,Vector3.Distance(cam.transform.position,b.p));
            var rear=b.p-b.v.normalized*1.9f+Vector3.up*.12f;
            for(int i=-1;i<=1;i+=2)
                Puff(rear+b.tr.right*(i*.98f),asphalt?.12f:.17f,tone,life,Vector3.up*.18f-b.v*.07f);
        }
        void DrawFx()
        {
            verts.Clear();tint.Clear();tris.Clear();tex.Clear();
            Vector3 right=cam.transform.right,up=cam.transform.up,eye=cam.transform.position;
            foreach(Pilot b in crew){
                if(!b.tank.gameObject.activeSelf)continue;
                Billboard(b.p+Vector3.up*.043f,Vector3.right*2.53f,Vector3.forward*2.18f,new Color(.045f,.062f,.092f,.76f));
                if(b.suit.Down || b.suit.hp<175 && !eco)
                    Billboard(b.Body+Vector3.up*(1.4f+.38f*Sin(clock*3+b.id)),right,up*1.24f,new Color(.08f,.11f,.14f,.72f));
            }
            if(page!=Page.Hangar)for(int n=0;n<3;n++){
                Vector3 p=flags[n]+Vector3.up*.064f;
                Color c=beaconTints[n];
                for(int i=0;i<48;i++){
                    float t=match.points[n].progress;
                    var shade=i<Abs(t)*48?(t>0?Ice:Red):c;
                    Quad(p+circle[i]*6.45f,p+circle[i]*6.69f,p+circle[i+1]*6.69f,p+circle[i+1]*6.45f,shade);
                }
                Vector3 r=right*.125f,h=Vector3.up*8;
                Quad(p-r,p+r,p+h+r,p+h-r,c);
                c.a=.26f;Billboard(p+h*.52f,r*8,h*.65f,c);
            }
            for(int i=0;i<sparks.Length;i++){
                ref var s=ref sparks[i];
                if(s.time<=0)continue;
                if(page==Page.Live)s.time-=Time.deltaTime;
                Color c=s.c;float f=Clamp01(s.time/s.ttl);c.a*=f;
                if(s.streak){
                    Vector3 axis=Vector3.Cross(s.v,eye-s.p).normalized*s.size;
                    Quad(s.p-axis,s.p+axis,s.p+s.v+axis,s.p+s.v-axis,c);
                }else {
                    float sz=s.size*(2-f);
                    Billboard(s.p+s.v*(s.ttl-s.time),right*sz,up*sz,c);
                }
            }
            pool.Clear();pool.SetVertices(verts);pool.SetColors(tint);pool.SetUVs(0,tex);
            pool.SetTriangles(tris,0,false);pool.bounds=new Bounds(Vector3.zero,Vector3.one*360);
        }
    }
}
