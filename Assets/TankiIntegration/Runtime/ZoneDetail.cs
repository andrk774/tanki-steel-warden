using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        // A single static occlusion mask follows the actual collision bounds.
        // Compute only small rectangles near structures, once per scene.
        Material ZoneMaterial(Transform terrain,bool station)
        {
            const int size=288;
            var shade=new byte[size*size];
            for(int j=0;j<shade.Length;j++)shade[j]=255;
            foreach(Transform block in terrain){
                var b=block.GetComponent<BoxCollider>().bounds;
                if(b.max.y<1)continue;
                int left=Mathf.Max(0,Mathf.FloorToInt(b.min.x*2)+size/2-10);
                int right=Mathf.Min(size,Mathf.CeilToInt(b.max.x*2)+size/2+10);
                int bottom=Mathf.Max(0,Mathf.FloorToInt(b.min.z*2)+size/2-10);
                int top=Mathf.Min(size,Mathf.CeilToInt(b.max.z*2)+size/2+10);
                for(int z=bottom;z<top;z++)for(int x=left;x<right;x++){
                    float dx=Mathf.Max(0,Mathf.Abs((x+.5f)*.5f-72-b.center.x)-b.extents.x);
                    float dz=Mathf.Max(0,Mathf.Abs((z+.5f)*.5f-72-b.center.z)-b.extents.z);
                    int value=(int)(255-164/(1+1.4f*(dx*dx+dz*dz)));
                    int index=x+z*size;
                    shade[index]=(byte)Mathf.Min(shade[index],value);
                }
            }
            var contact=new Texture2D(size,size,TextureFormat.R8,false,true);
            contact.wrapMode=TextureWrapMode.Clamp;
            contact.LoadRawTextureData(shade);
            contact.Apply(false,true);
            var weather=new Texture2D(512,512,TextureFormat.RGBA32,true,true);
            var data=Resources.Load<TextAsset>("ZoneWeather");
            weather.SetPixelData(data.bytes,0);
            weather.Apply(true,true);
            weather.filterMode=FilterMode.Trilinear;
            atmosphereAssets.Add(contact);
            atmosphereAssets.Add(weather);
            var mat=new Material(Resources.Load<Shader>(frontier==8||frontier==9?"ZoneSurface":"FrontierSurface"));
            mat.SetTexture("_Weather",weather);
            mat.SetTexture("_Contact",contact);
            if(frontier==8||frontier==9)mat.SetFloat("_Plant",station?1:0);
            return mat;
        }

        // Cosmetic meshes stay within the vehicle clearance around cover.
        static void ZoneBlock(FieldArt.Parts art,Bounds b,bool station,System.Random random)
        {
            Color Tint(int n)=>new Color((n>>16)/255f,((n>>8)&255)/255f,(n&255)/255f,0);
            float h=b.size.y;
            var soot=Tint(0x070908);
            var rust=Tint(0x672312);
            var cement=Tint(0x837c68);
            var steel=Tint(0x353e40);
            var wall=station?Tint(0x606b6e):random.Next(2)==0?Tint(0x9d9478):Tint(0x7d8076);
            art.Box(b.center,b.size,wall);
            art.Box(b.center+Vector3.up*(h*.5f),new Vector3(b.size.x+.22f,.22f,b.size.z+.22f),steel);
            for(int side=0;side<4;side++){
                var rot=Quaternion.Euler(0,side*90,0);
                float w=side%2==0?b.size.x:b.size.z;
                float edge=(side%2==0?b.size.z:b.size.x)*.5f;
                Vector3 At(float x,float y,float d)=>new Vector3(b.center.x,y,b.center.z)+rot*new Vector3(x,0,edge+d);
                void Box(float x,float y,float d,float width,float height,float depth,Color colour,float tilt=0)
                    =>art.Box(At(x,y,d),new Vector3(width,height,depth),colour,side*90,tilt);
                Box(0,.35f,.04f,w,.7f,.12f,steel);
                if(station){
                    // Corrugated shutters, reinforced window band and external heating mains.
                    Box(0,h*.72f,.05f,w-.2f,h*.24f,.13f,Tint(0x101d21));
                    for(float t=-w/2+.36f;t<w/2;t+=2.4f)
                        Box(t,h*.5f,.12f,.2f,h,.24f,steel);
                    Box(0,h*.57f,.18f,w,.24f,.25f,rust);
                    if(side%2==1){
                        Box(0,h*.26f,.21f,w*.59f,h*.52f,.12f,soot);
                        for(float y=.26f;y<h*.51f;y+=.44f)Box(0,y,.29f,w*.57f,.33f,.08f,steel);
                        foreach(int s in new[]{-1,1})
                            for(int j=0;j<4;j++)Box(s*w*.33f,.36f+j*.52f,.23f,.26f,.33f,.17f,Tint(0xd79317),-23);
                    }else{
                        for(int k=0;k<2;k++){
                            float y=h*.34f-k*.49f;
                            Box(0,y,.36f,w,.32f,.38f,k==0?rust:steel);
                            Box(0,y+.15f,.41f,w,.05f,.21f,Tint(0x96745b));
                            for(float t=.5f;t<w;t+=3)Box(t-w/2,y,.35f,.16f,.47f,.54f,soot);
                        }
                        float end=w*.5f-.45f;
                        Box(end,h*.6f,.19f,.38f,h*.8f,.36f,rust);
                        for(int s=-1;s<=1;s+=2)Box(-end+.68f+s*.37f,h/2,.33f,.08f,h,.1f,steel);
                        for(float y=.85f;y<h;y+=.49f)Box(-end+.68f,y,.36f,.81f,.07f,.11f,steel);
                    }
                }else{
                    int bays=Mathf.Max(1,Mathf.RoundToInt(w/3));
                    for(int k=0;k<bays;k++){
                        float x=w*((k+.5f)/bays-.5f);
                        for(float y=1.66f;y<h-.65f;y+=3){
                            bool burnt=random.Next(5)==0;
                            Box(x,y,.06f,1.84f,1.86f,.13f,burnt?soot:steel);
                            Box(x,y,.14f,1.62f,1.59f,.05f,burnt?soot:Tint(0x0f191c));
                            Box(x,y-.87f,.17f,2,.12f,.33f,cement);
                            if(burnt){
                                // Broken lintels, exposed masonry and bent reinforcing rods.
                                Box(x,y+.97f,.11f,1.64f,.26f,.13f,steel,7);
                                for(int j=0;j<4;j++)
                                    Box(x+.91f+(j%2)*.06f,y+.64f-j*.24f,.11f,.4f,.2f,.18f,rust);
                                Box(x-.39f,y+.45f,.21f,.07f,1.16f,.06f,rust,-26);
                                Box(x+.29f,y-.62f,.22f,1.2f,.18f,.19f,cement,17);
                            }else{
                                Box(x-.23f,y,.18f,.087f,1.62f,.08f,cement);
                                Box(x,y+.36f,.17f,1.7f,.08f,.07f,cement);
                                if(k%3==0&&y>3){
                                    Box(x,y-.83f,.31f,2.22f,.18f,.67f,cement);
                                    Box(x,y-.43f,.59f,2.17f,.68f,.13f,Tint(0x465852));
                                }
                            }
                        }
                    }
                    Box(-w*.5f+.16f,h*.5f,.17f,.14f,h,.18f,rust);
                }
                // Small clusters of weeds and debris at the foot of each structure.
                int patches=station?2:Mathf.CeilToInt(w*.55f);
                for(int j=0;j<patches;j++){
                    float x=(float)(random.NextDouble()-.5)*(w-1);
                    Box(x,.08f,.42f,.54f,.15f,.42f,cement,random.Next(-12,13));
                    for(int k=-1;k<=1;k++){
                        float length=random.Next(3,10)*.11f;
                        var a=At(x+k*.14f,.01f,.69f);
                        var t=a+rot*new Vector3(k*.24f,length,.14f);
                        var r=rot*Vector3.right*.15f;
                        var leaf=k==0?Tint(0x536122):Tint(0x283719);
                        art.Face(a-r,a+r,t+r*.13f,t-r*.13f,leaf);
                        art.Face(a+r,a-r,t-r*.13f,t+r*.13f,leaf);
                    }
                }
            }
        }
    }
}
