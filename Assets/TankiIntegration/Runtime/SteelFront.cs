using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        static Color FrontTint(int rgb,float glow=0) => new Color((rgb>>16)/255f,((rgb>>8)&255)/255f,(rgb&255)/255f,glow);
        static bool CompactFront => BrowserGraphics.Level==0 || PilotControls.Target<=45;

        // Silhouettes and cladding are baked into the arena mesh, with no extra rigid bodies.
        static void FrontBlock(FieldArt.Parts art,Bounds bounds,int theme,Color skin,Color light)
        {
            Vector3 size=bounds.size, at=bounds.center;
            float w=size.x,h=size.y,d=size.z;
            Color steel=FrontTint(0x273239), rust=FrontTint(0x9d492e), snow=FrontTint(0xc5d8df);
            void Part(float x,float y,float z,float a,float b,float c,Color tint,float tilt=0)
                =>art.Box(new Vector3(at.x+x,y,at.z+z),new Vector3(a,b,c),tint,0,tilt);
            if(theme>=13){
                // Insulated research huts and freight vaults. The foundation fills the cover collider.
                bool radio=theme==13;
                Color trim=radio?FrontTint(0xe38933):FrontTint(0xb63523);
                Part(0,h*.5f,0,w,h,d,skin);
                Part(0,.36f,0,w+.14f,.72f,d+.14f,steel);
                Part(0,h-.45f,0,w+.09f,.34f,d+.09f,trim);
                Part(0,h+.07f,0,w+.27f,.2f,d+.27f,snow);
                for(int side=-1;side<=1;side+=2){
                    float edge=side*(d*.5f+.055f);
                    Part(0,h*.42f,edge,w*.58f,h*.77f,.11f,steel);
                    Part(0,h*.69f,edge*1.013f,w*.51f,.27f,.15f,light);
                    for(int j=-1;j<=1;j++)Part(j*w*.18f,.42f,edge*1.017f,w*.067f,.26f,.2f,trim,-27);
                    Part(w*.5f*side,h*.67f,0,.1f,.51f,d*.9f,FrontTint(0x102635));
                    for(int j=-2;j<=2;j++){
                        Part(w*.5f*side,h*.52f,d*j*.21f,.21f,h,.17f,steel);
                        if(j<2)Part((w*.5f+.073f)*side,h*.68f,d*(j+.5f)*.21f,.06f,.24f,d*.16f,light);
                    }
                }
                return;
            }
            if(theme==12){
                // Sedimentary shelves with contrasting strata and surveying marks.
                int bands=CompactFront?5:8;
                for(int j=-1;j<=1;j+=2){
                    for(int k=-1;k<=1;k+=2){
                        float rockH=h*(k==j?.71f:.48f);
                        art.Lathe(new Vector3(at.x+j*(w/2-.23f),0,at.z+k*(d/2-.23f)),.74f,.4f,rockH,6,FrontTint(0x95482d),FrontTint(0xcb7541));
                    }
                }
                for(int n=0;n<bands;n++){
                    float lip=.12f*Mathf.Sin(n*4.1f+w);
                    Part(0,(n+.5f)*h/bands,0,w+lip,h/bands,d-lip,
                        Color.Lerp(FrontTint(0x743b2a),FrontTint(0xdd8b4c),.25f+.65f*Mathf.Abs(Mathf.Sin(n*2.7f+d))));
                }
                Part(0,h+.04f,0,w-.42f,.11f,d-.52f,FrontTint(0xe4ac70));
                foreach(int side in new[]{1,-1}){
                    Part(0,1.16f,d*.5f*side,w*.67f,.52f,.26f,steel);
                    for(int n=-1;n<=1;n++)Part(n*.64f,1.16f,side*(d*.5f+.14f),.28f,.44f,.05f,light,21);
                }
                return;
            }
            bool ice=theme==11;
            var coat=ice?skin:h>5?FrontTint(0x415667):rust;
            art.Box(at,size,coat);
            Part(0,.4f,0,w+.2f,.8f,d+.2f,steel);
            Part(0,h,0,w+.34f,.22f,d+.34f,ice?snow:steel);
            foreach(int s in new[]{-1,1}){
                float edge=s*(d*.5f+.04f);
                Part(0,h*.68f,edge,w,.13f,.13f,ice?rust:light);
                Part(s*w*.5f,h*.68f,0,.15f,.14f,d,ice?rust:light);
                // Recessed side ribs with end caps, latches and identification stripes.
                int posts=Mathf.Clamp(Mathf.CeilToInt(d/1.7f),2,12);
                for(int j=0;j<=posts;j++){
                    float z=d*((float)j/posts-.5f);
                    Part(s*(w*.5f+.038f),h*.51f,z,.15f,h*.98f,.115f,steel);
                }
                Part(s*(w*.5f+.035f),h*.83f,0,.1f,h*.13f,d*.92f,h>5?FrontTint(0x6c9aa8,.13f):FrontTint(0x63311f));
                if(h<=5){
                    for(int j=-1;j<=1;j++)
                        Part(s*(w*.5f+.12f),h*.4f,j*.51f,.05f,.31f,.3f,light);
                    Part(0,h+.134f,0,w*.91f,.05f,d*.86f,coat);
                }else{
                    Part(s*w*.32f,h+.214f,0,.19f,.21f,d*.91f,steel);
                    for(int j=0;j<5;j++)Part(0,h*(.18f+j*.095f),s*(d*.5f+.26f),w*.5f,.058f,.06f,FrontTint(0x536572));
                }
                int ribs=Mathf.Max(2,Mathf.RoundToInt(w/(CompactFront?3:1.5f)));
                for(int n=0;n<=ribs;n++)
                    Part(w*((float)n/ribs-.5f),h*.5f,edge,.13f,h,.2f,steel);
                if(h>=5){
                    Part(0,h*.41f,edge,w*.58f,h*.56f,.28f,steel);
                    Part(0,h*.41f,s*(d*.5f+.2f),w*.54f,h*.5f,.08f,FrontTint(0x39464a));
                    Part(0,h*.8f,edge,w*.9f,.55f,.24f,FrontTint(0x86b2b9,.13f));
                    for(int k=-2;k<=2;k++)Part(k*w*.15f,h*.8f,s*(d*.5f+.2f),.14f,.58f,.1f,steel);
                }
            }
        }

        static void FrontSkyline(FieldArt.Parts art,int theme,Color skin,Color light)
        {
            void B(float x,float y,float z,float w,float h,float d,Color tint,float angle=0)
                => art.Box(new Vector3(x,y,z),new Vector3(w,h,d),tint,0,angle);
            var dark=FrontTint(0x28323b);
            var rng=new System.Random(330+theme);
            if(theme>=13){
                // Keep decorative towers, dishes and gantries beyond the collision boundary.
                for(int side=-1;side<=1;side+=2){
                    int x=side*38,z=side*67;
                    if(theme==13){
                        B(x,6,z,5,12,5,dark);
                        B(x,11,z,8,.55f,8,light);
                        art.Lathe(new Vector3(x,12,z),1.7f,9,4.5f,16,skin,FrontTint(0xd9ecfa));
                        art.Lathe(new Vector3(x,16.5f,z),9,9,.32f,16,FrontTint(0xcde6fc),FrontTint(0xcde6fc));
                        B(x,17,z,.35f,10,.35f,dark);B(x,22,z,.84f,1,.84f,light);
                    }else{
                        for(int j=-1;j<=1;j+=2)B(x+j*9,9,z,1.4f,18,2.6f,skin);
                        B(x,18,z,31,1.8f,3,FrontTint(0xc74d29));
                        B(x-5,14,z,.16f,7,.16f,dark);B(x-5,10,z,7,3,3,skin);
                        B(x+11,19,z,3,.67f,3,light);
                    }
                }
            }
            if(theme==10){
                NorthStation(art);
                // Pairs of rail heads, sleepers and catenary portals.
                foreach(int s in new[]{-1,1}){
                    for(int j=-35;j<=35;j+=CompactFront?2:1)
                        B(s*2.1f,.009f,j*1.55f,3,.016f,.27f,FrontTint(0x2e2723));
                    for(int k=-1;k<=1;k+=2) B(s*2.1f+k*.88f,.024f,0,.105f,.033f,111,FrontTint(0xa2a9a8));
                    for(int j=-2;j<=2;j++){
                        B(s*68,8,j*22,1.2f,16,1.2f,dark);
                        B(s*68,15,j*22,4,1,1,light);
                    }
                    if(s==1)for(int j=-2;j<=2;j++){
                        float x=j*23;B(x,6,-69,22,12,15,skin);
                        B(x,10,-61.4f,19,1.2f,.18f,FrontTint(0xffb854,.4f));
                        B(x,12,-69,23,.65f,16,dark);
                    }
                }
            }
            if(theme==11){
                foreach(int s in new[]{-1,1}){
                    for(int j=-1;j<=1;j++){
                        float x=39*j,z=s*71;
                        B(x,14,z,2,28,3,skin); B(x,24,z,36,1.8f,2.5f,FrontTint(0xd5632c));
                        B(x-9,26,z,21,.65f,.8f,dark,13);
                        B(x+9,26,z,21,.65f,.8f,dark,-13);
                        B(x+8,16,z,.18f,15,.22f,dark); B(x+8,8,z,6,3,3,light);
                        B(x-5,21,z,6,4,3,skin);
                    }
                }
            }
            for(int j=0;j<(CompactFront?29:58);j++){
                float a=j*2.4f,d=rng.Next(104,145);
                float x=d*Mathf.Sin(a),z=d*Mathf.Cos(a),h=rng.Next(16,45);
                if(theme==12){
                    art.Lathe(new Vector3(x,-4,z),21,11,h,7,FrontTint(0x703a2b),skin);
                    art.Lathe(new Vector3(x,h-4,z),12,11,2,7,FrontTint(0xe5a16d),skin);
                }else if(theme==11||theme>=13){
                    art.Lathe(new Vector3(x,-3,z),24,7,h*.68f,6,skin,FrontTint(0xb6cfd8));
                    art.Lathe(new Vector3(x,h*.68f-3,z),7,.5f,h*.32f,6,FrontTint(0xe4f3fa),FrontTint(0xbacedf));
                }else if(j%3==0){
                    B(x,h*.38f,z,14,h*.76f,12,skin);
                    B(x,h*.77f,z,15,.76f,13,dark);
                }
            }
        }

        // North-up occupancy texture, generated once from collision boxes. No radar camera.
        Texture2D tacticalPlate;
        void BuildTacticalPlate(Transform root)
        {
            const int width=132,height=116;
            var pixels=new Color32[width*height];
            foreach(Transform t in root){
                var box=t.GetComponent<BoxCollider>();
                if(!box)continue;
                var b=box.bounds;
                Color32 tint=t.name=="Ground"?new Color32(53,92,102,108):
                    t.name=="Bridge"?new Color32(90,199,207,172):new Color32(170,196,195,175);
                for(int z=Mathf.Max(0,Mathf.FloorToInt(b.min.z+58));z<Mathf.Min(height,b.max.z+58);z++)
                    for(int x=Mathf.Max(0,Mathf.FloorToInt(b.min.x+66));x<Mathf.Min(width,b.max.x+66);x++)
                        pixels[z*width+x]=tint;
            }
            // One texel per metre. Match both marked turn pads on the middle crossing.
            if(frontier==Frontiers.Index("BreakwaterBattle")){
                for(int side=-1;side<=1;side+=2){
                    for(int distance=6;distance<17;distance++){
                        int column=width/2+(side<0?-1-distance:distance);
                        for(int z=-5;z<5;z++){
                            bool outline=z==-5||z==4||distance==16;
                            bool dash=distance%4<2&&(z==-2||z==1);
                            if(outline||dash)pixels[(height/2+z)*width+column]=
                                dash?new Color32(255,225,137,255):new Color32(135,238,246,235);
                        }
                    }
                }
            }
            tacticalPlate=new Texture2D(width,height,TextureFormat.RGBA32,false);
            if(frontier==Frontiers.Index("BreakwaterBattle"))tacticalPlate.filterMode=FilterMode.Point;
            tacticalPlate.wrapMode=TextureWrapMode.Clamp;
            tacticalPlate.SetPixels32(pixels);
            tacticalPlate.Apply(false,true);
        }
        void DrawTacticalPlate()
        {
            var pos=playerTank.transform.position;
            float yaw=playerTank.transform.eulerAngles.y;
            if(tacticalPlate){
                GUI.BeginGroup(new Rect(1391,128,166,155));
                var saved=GUI.matrix;
                var tint=GUI.color;
                GUI.color=Color.white;
                GUIUtility.RotateAroundPivot(-yaw,new Vector2(83,69));
                GUI.DrawTexture(new Rect(83-(66+pos.x)*1.1f,69-(58-pos.z)*1.1f,145.2f,127.6f),tacticalPlate);
                GUI.matrix=saved;
                GUI.color=tint;
                GUI.EndGroup();
            }
            var inv=Quaternion.Euler(0,-yaw,0);
            foreach(var s in supplies.Values){
                var delta=inv*(s.target-pos);
                var pt=Vector2.ClampMagnitude(new Vector2(delta.x,-delta.z)*1.1f,64);
                Paint(new Rect(1471+pt.x,194+pt.y,6,6),new Color(1,.8f,.19f));
            }
        }
    }
}
