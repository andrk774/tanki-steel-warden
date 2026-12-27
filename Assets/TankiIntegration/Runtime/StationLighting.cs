using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace TankiIntegration
{
    // Attached to the disposable station skyline. No additional lights, shadows or physics objects.
    public sealed class StationLighting : MonoBehaviour
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [System.Runtime.InteropServices.DllImport("__Internal")]
        static extern int WardenCinema();
        [System.Runtime.InteropServices.DllImport("__Internal")]
        static extern void WardenStationLighting(int batches);
#endif
        Light sun;
        MeshRenderer halos, shafts;
        Mesh bulbs, cones;
        Material glow;
        float nextSample;
#if UNITY_WEBGL && !UNITY_EDITOR
        int lastBatchCount=-1;
#endif
        static readonly int Strength = Shader.PropertyToID("_Gain");
        static readonly int Flakes = Shader.PropertyToID("_Flakes");

        internal void Install(Light key)
        {
            var shader = Resources.Load<Shader>("StationAir");
            if (!shader || !shader.isSupported) { enabled=false; return; }
            sun=key;
            glow=new Material(shader);
            var lamps=new Batch();
            var beams=new Batch();
            var amber=new Color(1,.49f,.16f,.34f);
            var white=new Color(.63f,.84f,1,.43f);
            var shaft=new Color(.58f,.79f,1,.092f);
            // Coordinates match the masts in SteelFront and the facade in Frontage.
            for (int s=-1; s<=1; s+=2)
            {
                for (int j=-2; j<=2; j++)
                {
                    float z=j*22;
                    lamps.Halo(new Vector3(s*65.94f,15,z),3.5f,2.6f,white);
                    var head=new Vector3(s*66.5f,14.47f,z);
                    var end=new Vector3(s*57,.06f,z);
                    beams.Shaft(head,end,shaft);
                    // The shader advances an independent phase for each mote.
                    for (int i=0;i<8;i++)
                    {
                        float phase=Mathf.Repeat(.47f+j*.217f+s*.13f+i*.618034f,1);
                        float t=.18f+.68f*phase;
                        var p=Vector3.Lerp(head,end,t);
                        p.z+=(Mathf.Repeat(phase*7,1)-.5f)*4*t;
                        beams.Mote(p,phase);
                    }
                }
                lamps.Halo(new Vector3(s*10,10,60.03f),2.7f,2.5f,amber);
                for (int i=0;i<4;i++)
                    lamps.Halo(new Vector3(s*(1.1f+2.06f*i),8.5f,60.54f),1.86f,.83f,amber);
            }
            lamps.Halo(new Vector3(0,12.22f,60.56f),10.2f,1.3f,amber);
            halos=lamps.Render(transform,"Depot lamps",glow,out bulbs);
            shafts=beams.Render(transform,"Snow in floodlights",glow,out cones);
            Refresh();
        }

        void LateUpdate()
        {
            if (Time.unscaledTime>=nextSample) Refresh();
        }

        void Refresh()
        {
            nextSample=Time.unscaledTime+.16f;
#if UNITY_WEBGL && !UNITY_EDITOR
            int flags=WardenCinema();
#else
            int flags=BrowserGraphics.Level|4;
#endif
            int tier=flags&3;
            bool visible=tier>0 && BrowserGraphics.Level>0 && !PilotControls.Busy
                && !PilotControls.Thermal && !PilotControls.Night;
            halos.enabled=visible;
            shafts.enabled=visible && tier==2 && !PilotControls.Compact && PilotControls.Pressure==0;
#if UNITY_WEBGL && !UNITY_EDITOR
            int batches=shafts.enabled?2:visible?1:0;
            if (lastBatchCount!=batches) WardenStationLighting(lastBatchCount=batches);
#endif
            if (!visible) return;
            float light=sun?sun.intensity:1;
            glow.SetFloat(Strength,Mathf.Lerp(1.2f,.65f,Mathf.InverseLerp(.3f,1.6f,light)));
            glow.SetFloat(Flakes,(flags&4)==0?0:1);
        }

        void OnDestroy()
        {
            if (glow) Destroy(glow);
            if (bulbs) Destroy(bulbs);
            if (cones) Destroy(cones);
        }

        sealed class Batch
        {
            readonly List<Vector3> points=new List<Vector3>();
            readonly List<Vector2> uv=new List<Vector2>();
            readonly List<Vector4> shape=new List<Vector4>();
            readonly List<Color> tint=new List<Color>();
            readonly List<int> indices=new List<int>();

            public void Halo(Vector3 p,float x,float y,Color c)
                => Quad(p,new Vector4(x,y,0,0),c);
            public void Mote(Vector3 p,float phase)
                => Quad(p,new Vector4(.054f,.081f,0,1+phase),new Color(.82f,.94f,1,.66f));
            public void Shaft(Vector3 p,Vector3 end,Color c)
            {
                var v=end-p;
                Quad(p,new Vector4(v.x,v.y,v.z,-1),c);
            }
            void Quad(Vector3 p,Vector4 data,Color c)
            {
                int n=points.Count;
                for (int i=0;i<4;i++)
                {
                    points.Add(p);shape.Add(data);tint.Add(c);
                    uv.Add(new Vector2((i&1)==0?-1:1,i<2?-1:1));
                }
                indices.Add(n);indices.Add(n+1);indices.Add(n+2);
                indices.Add(n+2);indices.Add(n+1);indices.Add(n+3);
            }
            public MeshRenderer Render(Transform parent,string label,Material mat,out Mesh mesh)
            {
                mesh=new Mesh{name=label};
                mesh.SetVertices(points);mesh.SetColors(tint);
                mesh.SetUVs(0,uv);mesh.SetUVs(1,shape);mesh.SetTriangles(indices,0);
                // Shader offsets extend past the anchor vertices, all within this station envelope.
                mesh.bounds=new Bounds(new Vector3(0,9,7),new Vector3(148,26,120));
                mesh.UploadMeshData(true);
                var obj=new GameObject(label);
                obj.transform.SetParent(parent,false);
                obj.AddComponent<MeshFilter>().sharedMesh=mesh;
                var r=obj.AddComponent<MeshRenderer>();
                r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
                r.lightProbeUsage=LightProbeUsage.Off;r.reflectionProbeUsage=ReflectionProbeUsage.Off;
                r.sharedMaterial=mat;
                return r;
            }
        }
    }
}
