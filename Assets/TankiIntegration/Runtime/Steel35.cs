using System.Collections.Generic;
using UnityEngine;

namespace TankiIntegration
{
    // One mip chain per material. Masks are linear, independent of project colour space.
    internal static class Steel35
    {
        static readonly Dictionary<string,Texture2D> surfaces=new Dictionary<string,Texture2D>();
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        static void Bind()
        {
            foreach(string id in new[]{"Lacquer","Alloy","Cladding","Slab"})
                Shader.SetGlobalTexture("_SW"+id, Surface(id,true));
        }
        internal static Texture2D Surface(string id,bool tile)
        {
            if(surfaces.TryGetValue(id,out var map)&&map)return map;
            if(tile){
                var file=Resources.Load<TextAsset>("Steel35"+id);
                map=new Texture2D(2,2,TextureFormat.RGB24,true,true);
                if(!file||!ImageConversion.LoadImage(map,file.bytes,true))
                    throw new System.IO.InvalidDataException(id);
                Resources.UnloadAsset(file);
                map.wrapMode=TextureWrapMode.Mirror;
            }else{
                const int n=96;
                map=new Texture2D(n,n,TextureFormat.RGBA32,true);
                map.wrapMode=TextureWrapMode.Clamp;
                var pixels=new Color32[n*n];
                bool hot=id=="Flame";
                for(int j=0;j<n;j++)for(int i=0;i<n;i++){
                    float x=(i+.5f)*2/n-1,y=(j+.5f)*2/n-1;
                    float f=Mathf.PerlinNoise(7+x*3,13+y*3)*.54f+
                        Mathf.PerlinNoise(5+x*7,32+y*7)*.3f+Mathf.PerlinNoise(4+x*17,9+y*17)*.16f;
                    float r=Mathf.Sqrt(x*x+y*y);
                    float mass=Mathf.Clamp01((.89f-r+(f-.5f)*.87f)*1.72f);
                    float density=mass*mass*(3-2*mass)*Mathf.Clamp01((1-r)*6);
                    float light=Mathf.Clamp01(.68f+.27f*y+(f-.5f)*1.16f);
                    pixels[i+j*n]=hot?new Color(1,.38f+.62f*light,.25f+.75f*mass,density):
                        new Color(light,light*.99f,light*.98f,density*.76f);
                }
                map.SetPixels32(pixels);map.Apply(true,true);
            }
            map.name="Steel 35 "+id;
            map.filterMode=FilterMode.Bilinear;
            map.hideFlags=HideFlags.DontSave;
            return surfaces[id]=map;
        }
    }
}
