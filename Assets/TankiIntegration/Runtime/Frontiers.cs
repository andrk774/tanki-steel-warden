using UnityEngine;
using UnityEngine.SceneManagement;
namespace TankiIntegration
{
    public static class Frontiers
    {
        public static readonly string[] Names={"PolarBattle","RuinsBattle","ForestBattle","VolcanoBattle","PortBattle","NeonBattle","HeliosBattle","LockBattle","PripyatBattle","ChernobylBattle","StationBattle","BreakwaterBattle","MesaBattle","AuroraBattle","GlacierBattle"};
        static readonly string[] Titles={"ПОЛЯРНАЯ БАЗА","МЁРТВЫЙ ГОРОД","ЛЕСНОЙ РУБЕЖ","ВУЛКАН","ПОРТ","НЕОНОВЫЙ МЕГАПОЛИС","ГЕЛИОС","ШЛЮЗ","ПРИПЯТЬ","ЧЕРНОБЫЛЬ","СЕВЕРНАЯ СТАНЦИЯ","ЛЕДОВЫЙ ПОРТ","МЕДНЫЙ КАНЬОН","РАДАР «АВРОРА»","ЛЕДОВАЯ ПЕРЕПРАВА"};
        public static int Index(string scene)=>System.Array.IndexOf(Names,scene);
        public static string Title(string scene)=>Titles[Index(scene)];
        public static Vector3[] Points(int i){
            var p=new Vector3(32,0,new[]{0,3,-3,0,1,-3,2,-2,1,-1,2,-2,1,-1,2}[i]);
            return new[]{-p,Vector3.zero,p};
        }
    }

    public sealed partial class SandboxBattle
    {
        int frontier=-1;
        void FrontierClimate(Light sun){
            frontier=Frontiers.Index(SceneManager.GetActiveScene().name);
            if(frontier<0)return;
            if(frontier==0)ApplyClimate("winter",sun);
            if(frontier==5)ApplyClimate("night",sun);
            if(frontier==1||frontier==3||frontier==4){
                sun.transform.rotation=Quaternion.Euler(frontier==3?23:36,-57,0);
                sun.color=frontier==3?new Color(1,.42f,.19f):new Color(1,.81f,.61f);
                cameraRig.backgroundColor=RenderSettings.fogColor=frontier==3?new Color(.48f,.185f,.12f):
                    frontier==1?new Color(.64f,.54f,.46f):new Color(.54f,.72f,.85f);
            }
            if(frontier==2){
                cameraRig.backgroundColor=RenderSettings.fogColor=new Color(.56f,.74f,.67f);
                sun.color=new Color(1,.96f,.71f);
            }
            if(frontier==8||frontier==9){
                bool park=frontier==8;
                RenderSettings.ambientSkyColor=new Color(.47f,.56f,.64f);
                RenderSettings.ambientEquatorColor=new Color(.33f,.38f,.42f);
                RenderSettings.ambientGroundColor=new Color(.19f,.17f,.13f);
                sun.intensity=park?1.22f:1.45f;
                sun.shadowStrength=.8f;
                sun.transform.rotation=Quaternion.Euler(park?31:19,park?58:-67,0);
                sun.color=park?new Color(1,.93f,.72f):new Color(1,.67f,.42f);
                cameraRig.backgroundColor=RenderSettings.fogColor=park?
                    new Color(.64f,.71f,.59f):new Color(.68f,.54f,.45f);
            }
            if(frontier==6||frontier==7){
                bool solar=frontier==6;
                sun.transform.rotation=Quaternion.Euler(solar?29:46,solar?-42:125,0);
                sun.color=solar?new Color(1,.79f,.51f):new Color(.71f,.87f,1);
                cameraRig.backgroundColor=RenderSettings.fogColor=solar?
                    new Color(.93f,.65f,.42f):new Color(.39f,.55f,.66f);
            }
            if(frontier>=10 && frontier<=12){
                bool frost=frontier==11,mesa=frontier==12;
                sun.transform.rotation=Quaternion.Euler(mesa?28:frost?39:21,frost?134:-62,0);
                sun.color=frost?new Color(.87f,.94f,1):new Color(1,.78f,.55f);
                sun.intensity=frost?1.14f:1.52f;
                cameraRig.backgroundColor=RenderSettings.fogColor=frost?new Color(.59f,.74f,.83f):
                    mesa?new Color(.86f,.66f,.51f):new Color(.53f,.57f,.57f);
            }
            if(frontier>=13){
                ApplyClimate("winter",sun);
                bool blueHour=frontier==13;
                sun.transform.rotation=Quaternion.Euler(blueHour?17:39,blueHour?-55:122,0);
                sun.color=blueHour?new Color(1,.69f,.46f):new Color(.82f,.92f,1);
                sun.intensity=blueHour?1.32f:1.18f;
                cameraRig.backgroundColor=RenderSettings.fogColor=blueHour?
                    new Color(.24f,.39f,.57f):new Color(.66f,.82f,.92f);
            }
            RenderSettings.fogStartDistance=frontier>=8?22:52;
            RenderSettings.fogEndDistance=frontier==2?138:frontier>=8?157:205;
        }
        void FrontierArt(){
            int i=frontier;
            var art=new FieldArt.Parts();
            var rng=new System.Random(180+i);
            Color C(int rgb,float glow=0)=>new Color((rgb>>16)/255f,((rgb>>8)&255)/255f,(rgb&255)/255f,glow);
            var ground=C(new[]{0xb5d5ec,0x48403b,0x374d22,0x231c21,0x46515b,0x0e1120,0x99633e,0x344956,0x474b3a,0x3a4143,0x303e4b,0x90b3c5,0xbb693b,0xb1c9db,0xd8e9f2}[i]);
            var skin=C(new[]{0x406078,0x716457,0x47452c,0x30232b,0x17485a,0x171832,0x503529,0x24495c,0xa49d85,0x777b77,0x415465,0x25445c,0x9e492c,0x254568,0x427087}[i]);
            var light=C(new[]{0xff7321,0xffb34d,0xb8ce52,0xff4106,0xffad21,0x12d9ff,0x5ee3ff,0xffb232,0xeeba38,0xff6926,0xffb13c,0x44e8f4,0xffc161,0xff942c,0x42e7ff}[i],.65f);
            var ink=C(0x0b121b);
            void B(float x,float y,float z,float w,float h,float d,Color c,float yaw=0,float roll=0)
                =>art.Box(new Vector3(x,y,z),new Vector3(w,h,d),c,yaw,roll);
            void Pine(float x,float y,float z,float h){
                // A staggered profile and leaning tips keep treelines legible
                // at distance. Use opaque triangular fans instead of alpha cards.
                bool far=x*x+z*z>65*65;
                int rings=far?2:CompactFront?3:5;
                int count=far?(CompactFront?5:7):CompactFront?9:14;
                float phase=.37f*x+.79f*z;
                var at=new Vector3(x,y,z);
                art.Lathe(at,.22f,.16f,h*.36f,4,C(0x432d1f),C(0x302019));
                for(int j=0;j<rings;j++){
                    float t=j/(float)rings;
                    float radius=h*(.232f-.145f*t);
                    var pivot=at+Vector3.up*(h*(.15f+.64f*t));
                    var tip=at+new Vector3(.45f*Mathf.Sin(phase),h*(.42f+.57f*(j+1)/rings),.24f*Mathf.Cos(phase));
                    Color needles=Color.Lerp(C(0x092a20),C(0x538144),t*.79f+.13f*Mathf.Sin(phase));
                    Vector3 Branch(int k){
                        float angle=phase+2.4f*j+2*Mathf.PI*k/count;
                        float r=radius*((k&1)==0?1f:.71f);
                        return pivot+new Vector3(Mathf.Sin(angle)*r,
                            radius*(.13f*Mathf.Cos(angle*3)+((k&1)==0?-.07f:.22f)),Mathf.Cos(angle)*r);
                    }
                    var first=Branch(0);var start=first;
                    for(int k=1;k<=count;k++){
                        var end=k==count?first:Branch(k);
                        art.Face(start,end,tip,tip,needles*((k&1)==0?1:.72f));
                        if(!far&&!CompactFront)art.Face(end,start,pivot,pivot,needles*.42f);
                        start=end;
                    }
                }
            }
            void Tower(float x,float z,float w,float d,float h,bool distant){
                var neon=rng.Next(2)==0?light:C(0xff168e,.88f);
                B(x,h/2,z,w,h,d,skin);
                B(x,h+.35f,z,w*.66f,.7f,d*.72f,ink);
                for(int f=0;f<4;f++){
                    float width=f%2==0?w:d,depth=f%2==0?d:w;
                    var q=Quaternion.Euler(0,90*f,0);
                    void Face(float a,float b,float ww,float hh,Color tint){
                        var p=q*new Vector3(a,b,depth*.5f+.045f);
                        B(x+p.x,b,z+p.z,ww,hh,.085f,tint,90*f);
                    }
                    if(i==5)Face(-width*.43f,h/2,.23f,h,neon);
                    for(float y=2;y<h;y+=distant?4:3){
                        Face(0,y,width*.82f,1.3f,ink);
                        for(float a=-width*.32f;a<width*.38f;a+=2){
                            if(i==5&&rng.Next(3)!=0)Face(a,y,1.4f,.72f,rng.Next(3)==0?neon:C(0x184269,.32f));
                            if(i==1)Face(a,y,.24f,1.4f,skin);
                        }
                    }
                    if(i==1){
                        for(int k=0;k<4;k++)Face(width*(k-1.5f)*.22f,h+.4f,width*.18f,rng.Next(1,5),skin);
                        Face(.25f*width,1,.3f,2,light);
                    }
                }
            }
            var terrain=GameObject.Find(Frontiers.Names[i]+" terrain").transform;
            BuildTacticalPlate(terrain);
            Outskirts(art,i,ground,skin,light);
            foreach(Transform child in terrain){
                var b=child.GetComponent<BoxCollider>().bounds;
                float x=b.center.x,z=b.center.z,w=b.size.x,h=b.size.y,d=b.size.z;
                if(child.name=="Ground"){
                    art.Box(b.center,b.size,ground);
                    continue;
                }
                if(child.name=="Perimeter"){
                    art.Box(b.center,b.size,skin);
                    B(x,2,z,w,.12f,d,light);
                    B(x,.43f,z,w+.06f,.86f,d+.06f,ink);
                    for(int k=-54;k<=54;k+=9)B(x+(w>d?k:0),1,z+(w>d?0:k),w>d?.65f:2.2f,2.3f,w>d?2.2f:.65f,ink);
                    continue;
                }
                if(child.name=="Blast screen"){
                    ShieldFace(art,b,light,i);
                    art.Box(b.center,b.size,skin);
                    for(int a=-8;a<=8;a+=4)B(x+a,h/2,z,.45f,h+.15f,d+.22f,ink);
                    B(x,h,z,w,.18f,d+.16f,i==0?ground:ink);
                    foreach(int side in new[]{-1,1})B(x+side*7,h-.45f,z,1.45f,.22f,d+.19f,light);
                    continue;
                }
                if(child.name=="Bridge"){
                    art.Box(b.center,b.size,ink);
                    // Breakwater has continuous deck-height ground on both banks.
                    // The turn pads reuse it, keeping the navmesh and server surface identical.
                    if(i==11 && Mathf.Abs(z)<.1f)foreach(int side in new[]{-1,1}){
                        float pad=side*11.5f;
                        B(pad,.012f,0,11,.024f,10,skin);
                        foreach(int edge in new[]{-1,1}){
                            B(pad,.04f,edge*4.85f,11,.035f,.20f,light);
                            for(int n=0;n<5;n++)B(side*(7+n*2),.044f,edge*2.25f,1.14f,.042f,.18f,light);
                        }
                        for(int k=0;k<8;k++){
                            float angle=k*Mathf.PI/4;
                            B(pad+Mathf.Cos(angle)*3,.04f,Mathf.Sin(angle)*3,.24f,.035f,1.48f,ink,-45*k);
                        }
                    }
                    for(int t=-6;t<6;t++)B(t+.5f,.02f,z,.94f,.04f,d,i==2?C(0x775036):skin);
                    foreach(int s in new[]{-1,1})B(0,.05f,z+s*(d/2-.45f),12,.05f,.24f,light);
                    continue;
                }
                if(i>=10){
                    FrontBlock(art,b,i,skin,light);
                    continue;
                }
                if(i==8||i==9){
                    ZoneBlock(art,b,i==9,rng);
                    continue;
                }
                if(i==6){
                    // The photovoltaic surface is inset into the solid perimeter frame.
                    art.Box(b.center,b.size,ink);
                    B(x,h+.06f,z,w,.12f,d,C(0x143d78));
                    for(float t=-w/2;t<=w/2;t+=1)B(x+t,h+.14f,z,.07f,.045f,d,C(0x8ca6bd));
                    for(float t=-d/2;t<=d/2;t+=1)B(x,h+.16f,z+t,w,.05f,.055f,C(0x8ca6bd));
                    for(int s=-1;s<=1;s+=2){
                        B(x,h*.56f,z+s*d*.5f,w-.3f,h*.68f,.12f,C(0x1a3c76));
                        for(float a=-w/2;a<=w/2;a+=2)B(x+a,h*.5f,z+s*d*.5f,.13f,h,.25f,C(0x99a9ad));
                        B(x+s*w*.5f,h*.5f,z,.2f,h,d*.55f,skin);
                        B(x+s*w*.5f,h*.77f,z,.23f,.19f,d*.43f,light);
                    }
                    B(x,.25f,z,w+.12f,.5f,d+.12f,skin);
                    continue;
                }
                if(i==7){
                    art.Box(b.center,b.size,skin);
                    B(x,h-.6f,z,w+.15f,.55f,d+.16f,C(0xd1720d));
                    for(float j=-w/2;j<=w/2;j+=2.5f)B(x+j,h/2,z,.4f,h+.13f,d+.34f,ink);
                    foreach(int s in new[]{-1,1}){
                        B(x+s*w/2,h*.42f,z,.2f,h*.7f,d*.7f,ink);
                        for(float y=.6f;y<h*.75f;y+=.55f)B(x+s*w/2,y,z,.31f,.15f,d*.64f,C(0x497889));
                    }
                    B(x,h+.05f,z,w,.15f,d,C(0x648290));
                    continue;
                }
                if(i==1||i==5){Tower(x,z,w,d,h,false);continue;}
                if(i==0){
                    art.Box(b.center,b.size,skin);
                    B(x,h,z,w+.4f,.5f,d+.4f,ground);
                    for(int a=0;a<w;a+=3)B(x-w/2+a,h/2,z,.27f,h,d+.25f,ink);
                    foreach(int s in new[]{-1,1}){
                        B(x,h*.36f,z+s*(d/2+.18f),w*.6f,h*.72f,.2f,ink);
                        for(float y=.4f;y<h*.67f;y+=.55f)B(x,y,z+s*(d/2+.32f),w*.54f,.48f,.12f,C(0x273c4d));
                        B(x,h*.74f,z+s*(d/2+.24f),w*.68f,.36f,.22f,light);
                    }
                    B(x,h+1.9f,z,.18f,4,.18f,ink);
                    B(x,h+4,z,.29f,.4f,.29f,light);
                }else if(i==4){
                    var paint=rng.Next(2)==0?C(0xa03316):skin;
                    art.Box(b.center,b.size,paint);
                    for(float a=-w/2;a<=w/2;a+=.88f)B(x+a,h/2,z,.19f,h,d+.16f,paint*.62f);
                    for(float a=-d/2;a<=d/2;a+=.88f)B(x,h/2,z+a,w+.16f,h,.19f,paint*.62f);
                    for(int n=0;n<=h;n+=3)B(x,n,z,w+.17f,.2f,d+.17f,ink);
                    B(x,h*.7f,z,w+.24f,.5f,d*.24f,light);
                }else{
                    art.Box(b.center,b.size,skin);
                    for(int k=0;k<9;k++){
                        float a=x+rng.Next(-3,4)*w*.11f,c=z+rng.Next(-3,4)*d*.11f;
                        art.Lathe(new Vector3(a,h*.6f,c),2.2f,1,h*.42f+rng.Next(2),6,skin,skin*.64f);
                        if(i==2&&k%2==0)Pine(a,h,c,rng.Next(5,11));
                    }
                    if(i==3)B(x,h*.22f,z,w+.09f,.11f,d+.09f,light);
                }
            }
            if(i==2||i==3||i==7||i==9||i==11||i==14){
                B(0,-.65f,0,12,.4f,116,i!=3?C(0x196981):C(0xff3003,1));
                if(i!=9)for(int j=0;j<170;j++)B(rng.Next(-5,6),-.43f,rng.Next(-55,56),rng.Next(1,3),.02f,.12f,
                    i!=3?C(0x66adc2):C(0xff9804,1),rng.Next(-24,25));
            }
            if(i==0||i==3||i==6||i==2||i==8)
                ArenaRidges.Build(art,Vector3.zero,i==0?"ice":i==3?"volcano":i==6?"solar":"forest",CompactFront);
            // Staggered skyline outside the solid perimeter.
            for(int j=0;j<(i==0||i==3||i==6||i>=10?0:68);j++){
                float angle=j*2.4f,r=rng.Next(92,139),x=r*Mathf.Cos(angle),z=r*Mathf.Sin(angle);
                if(i==2||i==8){
                    for(int k=0;k<5;k++)Pine(x+rng.Next(-6,7),0,z+rng.Next(-6,7),rng.Next(10,25));
                }else if(i!=4&&i!=7&&i!=9&&j%2==0)Tower(x,z,14,15,rng.Next(16,62),true);
            }
            if(i==8){
                for(int j=-10;j<=10;j++){
                    Pine(7*j,0,-61,rng.Next(7,16));
                    Pine(7*j,0,62,rng.Next(5,10));
                    foreach(int side in new[]{-1,1})Pine(side*69,0,6*j,rng.Next(6,17));
                }
                // The wheel and all trees stand outside the playable perimeter.
                var rust=C(0x804128);
                foreach(int side in new[]{-1,1})
                    B(side*5,10,67,.86f,23,3,rust,0,side*26);
                for(int j=0;j<24;j++){
                    float a=j*15,rad=a*Mathf.Deg2Rad;
                    float u=Mathf.Cos(rad),v=Mathf.Sin(rad);
                    B(8*u,20+8*v,67,16,.22f,.34f,rust,0,a);
                    foreach(int side in new[]{-1,1})B(16*u,20+16*v,67+side,4.3f,.44f,.45f,rust,0,a+90);
                    B(16*u,20+16*v,67,.36f,.4f,2.7f,rust);
                    if(j%2==0){
                        B(16*u,18.6f+16*v,67,2.8f,1.45f,2.7f,light);
                        B(16*u,19.6f+16*v,67,2.4f,.65f,2.4f,ink);
                    }
                }
                B(0,20,67,3,3,4,light);
                for(int j=-2;j<=2;j++)Tower(j*23,-78,19,11,rng.Next(16,32),true);
            }
            if(i==9){
                foreach(int side in new[]{-1,1}){
                    var p=new Vector3(side==1?57:-37,0,side==1?88:-79);
                    art.Lathe(p,19,10,29,24,skin,C(0x484342));
                    art.Lathe(p+Vector3.up*29,10,12,14,24,skin,skin);
                    art.Lathe(p+Vector3.up*43,12,12,1,24,ink,ink);
                    for(int k=0;k<24;k++){
                        float a=k*15;
                        B(p.x+18*Mathf.Sin(a*Mathf.Deg2Rad),3,p.z+18*Mathf.Cos(a*Mathf.Deg2Rad),.67f,7,.7f,ink,a,23);
                    }
                    if(side==1)NorthStation(art);
                    else{
                        for(int k=0;k<5;k++){
                            float y=4+k*2.3f;
                            B(-29*side,y,64.4f*side,53,.95f,.42f,ink);
                            for(int t=-24;t<=24;t+=4)B(-29*side+t,y,64*side,.43f,2.4f,.81f,skin);
                        }
                        B(-29*side,8,73*side,54,16,17,C(0x505862));
                        for(int j=0;j<10;j++){
                            var paint=j%2==0?C(0xa23d29):C(0xddd9ba);
                            art.Lathe(new Vector3(-21*side,16+j*4,73*side),2,2,4,12,paint,paint);
                        }
                    }
                    for(int j=-4;j<=4;j++){
                        B(72*side,6,j*13,4,12,1,skin);
                        B(72*side,12,j*13,3,2,13,C(0x884331));
                    }
                }
            }
            if(i==7){
                foreach(int side in new[]{-1,1}){
                    float z=side*68;
                    B(0,6,z,166,15,6,skin);
                    for(int u=-6;u<=6;u++){
                        B(u*12,7,z,3,19,12,C(0x536b72));
                        B(u*12,16,z,3.4f,.7f,12.4f,light);
                        B(u*12+6,6,z-side*3,9,12,1,C(0x0d263e));
                        for(int j=0;j<5;j++)B(u*12+6,1+j*2,z-side*3,9,.32f,1.6f,C(0x537486));
                    }
                    for(int k=-3;k<=3;k++){
                        var p=new Vector3(75*side,0,18*k);
                        art.Lathe(p,7,5,21+k,14,skin,C(0x355967));
                        art.Lathe(p+Vector3.up*(21+k),5,5,1,14,light,light);
                    }
                }
            }
            if(i==6){
                for(int j=0;j<12;j++){
                    float a=j*Mathf.PI/6;
                    var p=new Vector3(80*Mathf.Sin(a),0,71*Mathf.Cos(a));
                    art.Lathe(p,3.3f,1.2f,23,10,C(0xb7afa1),skin);
                    art.Lathe(p+Vector3.up*23,2,2,5,10,light,light);
                    art.Lathe(p+Vector3.up*28,2,6,2,10,ink,skin);
                }
            }
            if(i==3&&BrowserGraphics.Level>0){
                foreach(int side in new[]{-1,1}){
                    // Steam rises from each fissure, clear of the three crossings.
                    foreach(float z in new[]{17f,46f}){
                        var plume=WorkshopFX.Create(transform,new Vector3(0,-.3f,z*side),1,atmosphereAssets);
                        var main=plume.main;main.useUnscaledTime=false;
                        main.startSpeed=2.6f;main.startLifetime=4;main.startSize=4.7f;
                        main.startColor=new Color(.24f,.16f,.14f,.46f);
                        var shape=plume.shape;shape.radius=2;
                        var emission=plume.emission;emission.rateOverTime=5;plume.Play();
                    }
                }
            }
            if(i==4){
                B(0,-2,0,350,1,350,C(0x0b485c));
                foreach(int s in new[]{-1,1}){
                    B(s*82,1,0,16,9,93,ink);B(s*82,6,0,16,1,93,C(0x992b18));
                    B(s*82,11,24*s,14,11,14,C(0xd2caba));B(s*82,14,24*s,14.1f,2,14.1f,ink);
                    for(int k=-2;k<=2;k++)B(s*82,9,k*9,12,6,8,k%2==0?skin:C(0xa83c18));
                    for(int k=-1;k<=1;k++){
                        float z=k*38;
                        B(s*69,14,z,2,28,2,light);B(s*61,26,z,42,2,2,light);
                        B(s*69,30,z,1,10,1,ink);B(s*53,30,z,33,.32f,.32f,ink,0,s*16);
                        B(s*44,20,z,.15f,12,.15f,ink);B(s*44,14,z,2,1,1,light);
                    }
                }
            }
            if(i==0)for(int k=-2;k<=2;k++)B(k*10,.008f,0,9,.014f,13,C(0x6eafc9));
            if(i==1||(i>=4&&i<8))for(int k=-9;k<=9;k++){
                B(0,.012f,k*6,.18f,.02f,3,light);B(k*6,.012f,0,3,.02f,.18f,light);
                foreach(int s in new[]{-1,1})B(k*6,.01f,s*4,6,.02f,.12f,ink);
            }
            if(i==8||i==9){
                // Worn road paint stops at the canal and never crosses open water.
                for(int j=-14;j<=14;j++){
                    if(j==0)continue;
                    if(i==8||Mathf.Abs(j)>1)B(4*j,.009f,0,1.9f,.016f,.135f,C(0x998760));
                    if(i==8)B(0,.01f,4*j,.11f,.017f,1.58f,C(0x897d64));
                }
                if(i==9)foreach(int side in new[]{-1,1}){
                    for(int j=-13;j<=13;j++){
                        int z=j*4;
                        if(Mathf.Abs(z)<10||Mathf.Abs(Mathf.Abs(z)-32)<10)continue;
                        B(side*6.24f,.042f,z,.38f,.08f,3.9f,C(0x534f45));
                        for(int r=-1;r<=1;r++)B(side*6.24f,.088f,z+r,.36f,.02f,.47f,C(0xc09026),-22);
                    }
                }
            }
            if(i>=10)FrontSkyline(art,i,skin,light);
            var mesh=art.Build(transform,"Frontier landscape").GetComponent<MeshRenderer>();
            mesh.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.On;
            var mat=ZoneMaterial(terrain,i==9);
            if(i==10)mat.SetFloat("_Station",1);
            if(i==12)mat.SetFloat("_Sand",1);
            if(i==0||i==11||i>=13)mat.SetFloat("_IceLane",1);
            mat.SetFloat("_Wet",i>=13?.36f:i==10?.8f:i==11?.42f:i==5?1:i==9?.77f:i==8?.55f:i==7?.38f:i==0?.55f:0);
            atmosphereAssets.Add(mat);mesh.sharedMaterial=mat;
        }
        // North skyline only. Keep the entire silhouette beyond the arena perimeter.
        static void NorthStation(FieldArt.Parts art)
        {
            Color C(int rgb,float glow=0)=>new Color((rgb>>16)/255f,((rgb>>8)&255)/255f,(rgb&255)/255f,glow);
            void B(float x,float y,float z,float w,float h,float d,Color c,float tilt=0)
                =>art.Box(new Vector3(x,y,z),new Vector3(w,h,d),c,0,tilt);
            var shell=C(0xb2b4aa);
            var pale=C(0xd6d3bc);
            var steel=C(0x414749);
            var charred=C(0x202729);
            var glass=C(0x152331);
            var oxide=C(0x843c26);
            var rng=new System.Random(405);
            // A continuous turbine hall in four bays, with separate parapets.
            for(int k=0;k<4;k++){
                float left=k==0?-56:-20+(k-1)*19;
                float width=k==0?36:19;
                float mid=left+width/2;
                float height=k==0?12:11.6f;
                B(mid,height/2,74,width,height,18,shell);
                B(mid,height,74,width,.5f,18.5f,steel);
                B(mid,height+.43f,74,width-.45f,.4f,17.6f,k%2==0?shell:pale);
                for(int row=0;row<3;row++)
                    B(mid,3+3.2f*row,64.9f,width-.6f,1.4f,.3f,glass);
                int spans=k==0?18:10;
                for(int j=0;j<spans;j++)
                    B(left+j*width/spans,5.8f,64.6f,.24f,11.6f,.52f,j%3==0?pale:steel);
                B(left,6,64.35f,.65f,12.4f,.8f,pale);
                B(mid,2.5f,64.15f,4,5,.6f,steel);
                B(mid,5.2f,63.9f,4.8f,.35f,1.2f,oxide);
            }
            // Shadowed chamber and surviving shoulders of the collapsed roof.
            B(-40,20,81,26,16,3,charred);
            B(-51,19,73,9,14,13,steel);
            B(-25,20,74,8,16,15,shell);
            // Three intact units step down towards the east.
            for(int unit=1;unit<=3;unit++){
                float x=-10+(3-unit)*19;
                float roof=unit==3?31:27;
                B(x,(roof+12)/2,76,14.8f,roof-12,16,shell);
                B(x,16,76,17,8,15,steel);
                B(x,roof,76,15.6f,.6f,16.8f,steel);
                B(x,roof+1,76,10,1.8f,6,pale);
                B(x,roof+2,76,10.6f,.28f,6.4f,steel);
                B(x,roof-2,67.8f,14,1.6f,.5f,glass);
                for(int k=-3;k<=3;k++)
                    B(x+k*2,roof-2,67.45f,.18f,2,.3f,pale);
                foreach(int sign in new[]{-1,1}){
                    B(x+sign*6.7f,20,67.6f,.8f,16,1.1f,pale);
                    B(x+sign*5,19,67.8f,1.3f,10,.5f,steel);
                }
                B(x,20,67.7f,6.6f,9,.65f,oxide);
                if(unit==1){
                    B(x,20,67.29f,.82f,6.7f,.25f,pale);
                    B(x-.79f,22.25f,67.29f,.75f,2.2f,.25f,pale,-48);
                    B(x,17,67.29f,3.7f,.69f,.25f,pale);
                }else{
                    for(int j=-1;j<=1;j++)B(x,20+j*3,67.29f,4.3f,.68f,.25f,pale);
                    B(x+1.8f,21.5f,67.29f,.7f,3,.25f,pale);
                    B(x+(unit==3?1.8f:-1.8f),18.5f,67.29f,.7f,3,.25f,pale);
                }
            }
            B(-25,28,74,8.5f,.6f,15.5f,steel);
            for(int k=0;k<8;k++){
                float x=-55+k;
                float h=15-k*.7f+rng.Next(3);
                B(x,12+h*.5f,66,1,h,.6f,k<4?shell:steel);
            }
            // Painted numeral 4 on the surviving stair tower.
            B(-25,21,66,6.6f,9,.34f,oxide);
            B(-24,21,65.75f,.77f,7,.25f,pale);
            B(-25,20,65.75f,4.8f,.7f,.25f,pale);
            B(-25.65f,22.1f,65.75f,.78f,4.9f,.25f,pale,-34);
            var centre=new Vector3(-39,12.3f,73);
            art.Lathe(centre,6,6,2,24,steel,charred);
            art.Lathe(centre+Vector3.up*2,5.5f,5.5f,.25f,24,charred,charred);
            for(int x=-4;x<=4;x++)for(int z=-4;z<=4;z++){
                if(x*x+z*z>21)continue;
                B(-39+x,14.65f,73+z,.89f,.26f,.89f,rng.Next(5)==0?charred:steel);
            }
            for(int k=0;k<41;k++){
                float x=-48+rng.Next(180)*.1f;
                B(x,13+Mathf.Abs(x+39)*.42f+rng.Next(4),65+rng.Next(3),
                    1+rng.Next(4),.55f+rng.Next(2),2,k%3==0?shell:steel,rng.Next(-52,53));
            }
            for(int k=0;k<3;k++){
                float z=68+k*5;
                B(-44,22+k, z,12,.42f,.5f,charred,-29);
                B(-33,23+k,z,10,.5f,.5f,steel,42);
                for(int j=0;j<5;j++)B(-48+2*j,24+k-j,z,.25f,3,.29f,oxide,j%2==0?18:-60);
            }
            // Banded exhaust stack, service galleries and open lattice supports.
            for(int j=0;j<10;j++){
                var paint=j%2==0?oxide:pale;
                art.Lathe(new Vector3(-20,20+j*4,76),2.15f-j*.04f,2.11f-j*.04f,4,20,paint,paint);
            }
            art.Lathe(new Vector3(-20,60,76),1.58f,1.58f,.06f,20,charred,charred);
            for(int j=0;j<=5;j++){
                float y=28+j*6;
                art.Lathe(new Vector3(-20,y,76),3,3,.27f,16,steel,steel);
                if(j==5)break;
                foreach(int side in new[]{-1,1}){
                    B(-20+side*2.62f,y+3,74,.26f,6,.32f,steel);
                    B(-20,y+3,73.8f,.18f,8,.18f,steel,side*41);
                }
            }
            B(-22,58.6f,74,.49f,.65f,.49f,C(0xff3811,1));
        }

    }
}
