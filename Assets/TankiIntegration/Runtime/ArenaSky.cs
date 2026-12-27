using UnityEngine;

namespace TankiIntegration
{
    // Camera-local so a changed battle does not tint the hangar or reflection probes.
    [DisallowMultipleComponent]
    public sealed class ArenaSky : MonoBehaviour
    {
        Texture2D field;
        Material sky;

        public static Material Install(Camera camera,Light sun,string scene,int atlas,int sector,Color horizon,Color zenith)
        {
            var owner=camera.GetComponent<ArenaSky>();
            if(!owner)owner=camera.gameObject.AddComponent<ArenaSky>();
            if(!owner.sky){
                var shader=Resources.Load<Shader>("ArenaSky");
                if(!shader || !shader.isSupported)return null;
                owner.field=WeatherField();
                owner.sky=new Material(shader){name="Arena atmosphere",hideFlags=HideFlags.DontSave};
                owner.sky.SetTexture("_Field",owner.field);
            }

            var material=owner.sky;
            bool polar=atlas==4 || atlas==8 && sector==1 || atlas==0 && scene=="AuroraBattle";
            bool orbit=atlas==8 && sector==3;
            bool ash=atlas==7 || atlas==0 && scene=="VolcanoBattle";
            if(polar)material.EnableKeyword("SKY_CURTAIN");else material.DisableKeyword("SKY_CURTAIN");
            if(orbit)material.EnableKeyword("SKY_ORBIT");else material.DisableKeyword("SKY_ORBIT");
            if(PilotControls.Busy || PilotControls.Compact || BrowserGraphics.Level==0)
                material.EnableKeyword("LOW_SKY");
            else material.DisableKeyword("LOW_SKY");

            int id=atlas>0?21+atlas+sector:scene=="FoundryBattle"?17:scene=="QuarryBattle"?18:Frontiers.Index(scene)+1;
            // The stable offsets give each front its own cloud banks, including
            // when the server replaces the initial map with an Atlas district.
            float cover;
            if(atlas>0)cover=atlas==1 || atlas==8 && sector==2?-.08f:atlas==2 || atlas==6?.04f:0;
            else switch(scene){
                case "HeliosBattle":case "MesaBattle":case "NeonBattle":cover=-.09f;break;
                case "FoundryBattle":case "ChernobylBattle":case "LockBattle":cover=.065f;break;
                case "StationBattle":case "RuinsBattle":case "GlacierBattle":cover=.035f;break;
                default:cover=0;break;
            }
            material.SetVector("_Front",new Vector4(Mathf.Repeat(id*.343f,1),Mathf.Repeat(id*.753f,1),
                ash?.085f:polar?-.075f:cover,ash?1:0));
            material.SetColor("_Horizon",horizon);
            material.SetColor("_Zenith",zenith);
            material.SetColor("_Beam",sun.color);
            material.SetVector("_SunDir",-sun.transform.forward);
            var skybox=camera.GetComponent<Skybox>();
            if(!skybox)skybox=camera.gameObject.AddComponent<Skybox>();
            skybox.material=material;
            camera.clearFlags=CameraClearFlags.Skybox;
            return material;
        }

        // Periodic noise in a linear, mipmapped 85 KiB texture. R is the cloud
        // mass, G the billows, B the thin wisps and A a sparse star field.
        // No noise generation or texture upload after camera setup.
        static Texture2D WeatherField()
        {
            const int size=128;
            var random=new System.Random(8429);
            var lattice=new byte[size*size];
            random.NextBytes(lattice);
            float Noise(int x,int y,int step){
                int x0=x/step*step,y0=y/step*step;
                int x1=(x0+step)%size,y1=(y0+step)%size;
                float u=(x-x0)/(float)step,v=(y-y0)/(float)step;
                u=u*u*(3-2*u);v=v*v*(3-2*v);
                float a=Mathf.LerpUnclamped(lattice[y0*size+x0],lattice[y0*size+x1],u);
                float b=Mathf.LerpUnclamped(lattice[y1*size+x0],lattice[y1*size+x1],u);
                return Mathf.LerpUnclamped(a,b,v);
            }
            var pixels=new Color32[size*size];
            for(int y=0;y<size;y++)for(int x=0;x<size;x++){
                float a=Noise(x,y,32),b=Noise(x,y,16),c=Noise(x,y,8),d=Noise(x,y,4),e=Noise(x,y,2);
                float billow=255-Mathf.Abs(2*(c*.66f+d*.34f)-255);
                pixels[y*size+x]=new Color32((byte)(a*.39f+b*.28f+c*.18f+d*.1f+e*.05f),
                    (byte)(billow*.72f+e*.28f),(byte)(c*.49f+d*.31f+e*.20f),
                    (byte)(random.Next(90)==0?random.Next(100,256):0));
            }
            var tex=new Texture2D(size,size,TextureFormat.RGBA32,true,true){
                name="Weather field",wrapMode=TextureWrapMode.Repeat,filterMode=FilterMode.Trilinear,
                hideFlags=HideFlags.DontSave
            };
            tex.SetPixels32(pixels);
            tex.Apply(true,true);
            return tex;
        }

        void OnDestroy()
        {
            if(sky)Destroy(sky);
            if(field)Destroy(field);
        }
    }
}
