using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        // A single RG mask on the authoritative tile layout. R is ambient
        // occlusion, G is the footprint of the cast shadow for low-end phones.
        // Only permanent obstacles can darken the deck, never broken shutters.
        void PaintAtlas(CupFrame field,Color trim)
        {
            const int width=256,height=192;
            var pixels=new byte[width*height*2];
            for(int k=0;k<pixels.Length;k++)pixels[k]=255;
            var dir=daylightSource.transform.forward;
            Vector2 extension=new Vector2(dir.x,dir.z)*.62f;
            for(int k=0;k<field.tiles.Length;k+=8){
                var t=field.tiles;
                if(t[k+7]>=0 || (t[k+4]!=1 && t[k+4]!=8))continue;
                float x=t[k],z=t[k+1],rx=t[k+2]*.5f,rz=t[k+3]*.5f;
                Vector2 shade=extension*Mathf.Min(11,t[k+5]);
                int x0=Mathf.Max(0,Mathf.FloorToInt((x-rx-9)*2)+width/2);
                int x1=Mathf.Min(width,Mathf.CeilToInt((x+rx+9)*2)+width/2);
                int y0=Mathf.Max(0,Mathf.FloorToInt((z-rz-9)*2)+height/2);
                int y1=Mathf.Min(height,Mathf.CeilToInt((z+rz+9)*2)+height/2);
                for(int i=y0;i<y1;i++)for(int j=x0;j<x1;j++){
                    float dx=(j+.5f-width/2)*.5f-x,dz=(i+.5f-height/2)*.5f-z;
                    float a=Mathf.Max(0,Mathf.Abs(dx)-rx),b=Mathf.Max(0,Mathf.Abs(dz)-rz);
                    int off=(i*width+j)*2;
                    pixels[off]=(byte)Mathf.Min(pixels[off],255-170/(1+a*a+b*b));
                    float edge=10;
                    for(int s=0;s<=4;s++){
                        float u=s*.25f;
                        edge=Mathf.Min(edge,Mathf.Max(Mathf.Abs(dx-shade.x*u)-rx,Mathf.Abs(dz-shade.y*u)-rz));
                    }
                    pixels[off+1]=(byte)Mathf.Min(pixels[off+1],255-82*Mathf.Clamp01(.66f-edge));
                }
            }
            var atlas=new Texture2D(width,height,TextureFormat.RG16,false,true){
                name="Apron occlusion",wrapMode=TextureWrapMode.Clamp,filterMode=FilterMode.Bilinear};
            atlas.LoadRawTextureData(pixels);atlas.Apply(false,true);atmosphereAssets.Add(atlas);
            pavement28.SetTexture("_Apron",atlas);
            pavement28.SetVector("_Enamel",new Vector4(trim.r,trim.g,trim.b,
                field.atlas==5||field.atlas==8&&field.sector==3?.58f:.04f));
            bool winter=field.atlas==4||field.atlas==8&&field.sector==1;
            bool dust=field.atlas==1||field.atlas==8&&field.sector==2;
            // The second tile is the centre strip at the negative bridge offset.
            float lane=Mathf.Abs(field.tiles[9]);
            pavement28.SetVector("_Bay",new Vector4(lane,winter?1:0,dust?1:0,
                QualitySettings.shadows==ShadowQuality.Disable?1:.25f));
        }
    }
}
