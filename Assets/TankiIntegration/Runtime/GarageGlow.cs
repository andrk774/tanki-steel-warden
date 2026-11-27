using UnityEngine;

namespace TankiIntegration
{
    // Quarter-resolution, bounded bloom; no post-processing package dependency.
    [RequireComponent(typeof(Camera))]
    public sealed class GarageGlow : MonoBehaviour
    {
        Material material;
        void Start()
        {
            var shader=Resources.Load<Shader>("GarageGlow");
            if(shader && shader.isSupported)material=new Material(shader);
        }
        void OnRenderImage(RenderTexture source,RenderTexture destination)
        {
            if(!material || BrowserGraphics.Level==0){Graphics.Blit(source,destination);return;}
            var a=RenderTexture.GetTemporary(Mathf.Max(1,source.width/4),Mathf.Max(1,source.height/4),0,RenderTextureFormat.Default);
            var b=RenderTexture.GetTemporary(a.width,a.height,0,RenderTextureFormat.Default);
            a.filterMode=b.filterMode=FilterMode.Bilinear;
            try
            {
                Graphics.Blit(source,a,material,0);
                material.SetVector("_Direction",new Vector4(1f/a.width,0,0,0));Graphics.Blit(a,b,material,1);
                material.SetVector("_Direction",new Vector4(0,1f/a.height,0,0));Graphics.Blit(b,a,material,1);
                material.SetTexture("_GlowTex",a);Graphics.Blit(source,destination,material,2);
            }
            finally {RenderTexture.ReleaseTemporary(a);RenderTexture.ReleaseTemporary(b);}
        }
        void OnDestroy(){if(material)Destroy(material);}
    }
}
