using UnityEngine;

namespace TankiIntegration
{
    // A single, unshadowed mesh. Local Z points away from the spectator at the
    // centre of the map. No random state, physics, or per-frame behaviour.
    public static class ArenaVistas
    {
        public static void Build(Transform parent,string scene,int atlas,int sector,Color accent)
        {
            var site=new Site(accent);
            if(atlas>0){
                if(!site.District(atlas,sector))return;
            }else if(!site.Landscape(scene))return;
            site.mesh.Build(parent,"Landmark / "+(atlas>0?"Atlas "+atlas+"."+sector:scene));
        }

        static Color Paint(int rgb,float emission=0)
            =>new Color((rgb>>16)/255f,((rgb>>8)&255)/255f,(rgb&255)/255f,emission);
        static readonly Color Hull=Paint(0x364555),Ink=Paint(0x121d28),Porcelain=Paint(0xe1e1ce),
            Oxide=Paint(0x973e2c),Gold=Paint(0xce7628),Glass=Paint(0x163444),
            Light=Paint(0xffbe6b,.72f),Signal=Paint(0xff381b,.86f);

        sealed class Site
        {
            public readonly FieldArt.Parts mesh=new FieldArt.Parts();
            readonly bool lean=PilotControls.Compact||BrowserGraphics.Level==0;
            readonly Color trim;
            Vector3 centre;
            Quaternion axes;
            float yaw,scale;

            public Site(Color accent){
                accent.a=.69f;
                trim=accent;
            }
            void At(float x,float z,float bearing=0,float size=1,float elevation=0){
                centre=new Vector3(x,elevation,z);
                yaw=bearing;axes=Quaternion.Euler(0,yaw,0);scale=size;
            }
            Vector3 P(float x,float y,float z)=>centre+axes*new Vector3(x,y,z)*scale;
            void Box(float x,float y,float z,float w,float h,float d,Color c,float angle=0)
                =>mesh.Box(P(x,y,z),new Vector3(w,h,d)*scale,c,yaw,angle);
            void Beam(float x,float y,float u,float v,float z,float width,float depth,Color c){
                var length=Mathf.Sqrt((u-x)*(u-x)+(v-y)*(v-y));
                Box((x+u)/2,(y+v)/2,z,length,width,depth,c,Mathf.Atan2(v-y,u-x)*Mathf.Rad2Deg);
            }
            void Drum(float x,float y,float z,float r,float end,float height,Color c,int steps=12)
                =>mesh.Lathe(P(x,y,z),scale*r,scale*end,scale*height,lean?Mathf.Max(6,steps*2/3):steps,c,c*.9f);

            // Narrow radial fascia. Angle zero is the rightmost point.
            void Arc(float x,float y,float z,float radius,float width,float depth,Color c,float sweep=360){
                int count=Mathf.RoundToInt((lean?16:24)*sweep/360);
                float span=sweep/count;
                float length=2*radius*Mathf.Tan(span*.5f*Mathf.Deg2Rad);
                for(int j=0;j<count;j++){
                    float a=(j+.5f)*span;
                    Box(x+radius*Mathf.Cos(a*Mathf.Deg2Rad),y+radius*Mathf.Sin(a*Mathf.Deg2Rad),z,
                        length+.05f,width,depth,c,90+a);
                }
            }

            // Individually lit panels, including the underside visible from the tank.
            void Shell(float x,float y,float rx,float ry,float rz,Color cloth,Color belt){
                int rows=lean?6:10,sides=lean?12:18;
                Vector3 Point(int row,int k){
                    float phi=Mathf.PI*(row/(float)rows-.5f),theta=2*Mathf.PI*k/sides;
                    float r=Mathf.Cos(phi);
                    return P(x+rx*r*Mathf.Sin(theta),y+ry*Mathf.Sin(phi),rz*r*Mathf.Cos(theta));
                }
                for(int j=0;j<rows;j++)for(int k=0;k<sides;k++){
                    var tone=j==rows/2?belt:(k%3==0?cloth*.84f:cloth);
                    mesh.Face(Point(j,k),Point(j,k+1),Point(j+1,k+1),Point(j+1,k),tone);
                }
            }

            public bool Landscape(string scene)
            {
                // The three unrestricted proving grounds extend 300 m from the
                // origin. Nothing is planted on the driveable surface there.
                switch(scene){
                    case "SandboxBattle":
                        At(39,89,-18,1.28f,30); Airship();break;
                    case "FoundryBattle":
                        At(50,36,0,.75f,12); Smelter();
                        At(-50,36,180,.57f,12); Smelter();break;
                    case "QuarryBattle":
                        At(-21,87,12,1.05f,27); Balloon();
                        At(44,111,-17,.76f,21); Balloon();break;
                    case "Level 1":
                        At(139,91,-77,.87f,17); Balloon();break;
                    case "Level 2":
                        At(143,94,-70,1.05f,23); Airship();break;
                    case "PolarBattle":
                        At(31,72); Turbine(44,12); Turbine(25,-14);
                        At(-32,-75,180,.76f); Turbine(30,19);break;
                    case "RuinsBattle":
                        At(18,70); Viaduct(true);break;
                    case "ForestBattle":
                        At(26,70); Lookout();
                        At(-21,-70,180,.68f); Lookout();break;
                    case "VolcanoBattle":
                        At(20,84,0,1.17f); Caldera();break;
                    case "PortBattle":
                        At(27,72); Lighthouse();
                        At(-40,-74,180,.6f); Lighthouse();break;
                    case "NeonBattle":
                        At(34,68); Spire(true);break;
                    case "HeliosBattle":
                        At(28,65,0,1.13f); Receiver();break;
                    case "LockBattle":
                        At(6,81,0,1.13f); Viaduct(false);break;
                    case "PripyatBattle":
                        At(76,8,90); Hotel();break;
                    case "ChernobylBattle":
                        At(82,6,90); Array();break;
                    case "StationBattle":
                        At(21,73,0,1,12.4f); Clock();break;
                    case "BreakwaterBattle":
                        At(79,2,90); Ship(true);break;
                    case "MesaBattle":
                        At(21,74,0,1.22f); Arch();break;
                    case "AuroraBattle":
                        At(5,72); Radome();
                        At(-23,74,0,.58f); Radome();break;
                    case "GlacierBattle":
                        At(22,77); Cableway();break;
                    default:return false;
                }
                return true;
            }

            public bool District(int atlas,int sector)
            {
                // Atlas lanes stop at +/-48. Avoid the moving pair at +/-36,-54
                // and Pripyat's wheel at 0,57.
                switch(atlas){
                    case 1:
                        At(18,62,0,1.1f); Pump();
                        At(-18,62,0,.73f); Pump();break;
                    case 2:At(-5,60); Array();break;
                    case 3:At(1,59); Gate();break;
                    case 4:
                        At(19,62,0,.85f); Radome();
                        At(-12,62,0,.55f); Radome();break;
                    case 5:At(6,60); Spire(false);break;
                    case 6:At(30,61,0,.67f); Hotel();break;
                    case 7:At(7,66,0,.79f); Caldera();break;
                    case 8:
                        switch(sector){
                            case 0:At(2,62,0,1.26f); Smelter();break;
                            case 1:At(73,0,90,.95f); Ship(false);break;
                            case 2:At(71,8,90); Excavator();break;
                            case 3:At(2,58,-7,.92f,41); Orbiter();break;
                            default:return false;
                        }
                        break;
                    default:return false;
                }
                return true;
            }

            void Airship(){
                Shell(0,0,21,6,6,Porcelain,Oxide);
                Box(-17,0,0,4,17,.5f,Oxide,24);
                Box(-17,0,0,5,.5f,17,Hull,18);
                Box(2,-6,0,13,2.3f,3,Hull);
                Box(5,-6.6f,0,6,.73f,3.1f,trim);
                for(int side=-1;side<=1;side+=2){
                    Box(-4,-5,side*3,6,1.5f,1.6f,Oxide);
                    Box(-7,-5,side*3,.4f,3,.6f,Ink,12);
                }
                Box(-20,0,0,1,1,1,Signal);
            }
            void Balloon(){
                Shell(0,7,8,9,8,Gold,Porcelain);
                Drum(0,-4,0,1.25f,6,5,Oxide);
                Beam(-1,-4,-.8f,-6,0,.15f,.15f,Ink);
                Beam(1,-4,.8f,-6,0,.15f,.15f,Ink);
                Box(0,-5,0,.6f,.9f,.6f,Light);
                Box(0,-6,0,2,1.8f,2,Ink);
            }
            void Smelter(){
                Drum(0,-.2f,0,6,5,14.2f,Hull);
                Drum(0,14,0,5,2.6f,4,Oxide);
                Drum(0,18,0,2.6f,2.12f,13,Ink);
                for(int i=0;i<3;i++){
                    Drum(0,4+i*4,0,6.2f-i*.25f,6.2f-i*.25f,.6f,i==1?Light:Ink);
                    Drum(0,25+i*2,0,2.5f,2.5f,.8f,i==2?Signal:Oxide);
                }
                for(int side=-1;side<=1;side+=2){
                    Box(side*6,9,0,1,18,1,Porcelain);
                    Beam(side*6,18,side*2,22,0,1,1,Porcelain);
                }
                Drum(0,31,0,2.6f,2.6f,.5f,trim);
            }
            void Turbine(float phase,float x){
                Drum(x,-1,0,1.6f,.77f,32,Porcelain);
                Box(x,31,0,2.8f,2.8f,6,Hull);
                Box(x,31,-3.2f,2.1f,2.1f,1,trim);
                for(int j=0;j<3;j++){
                    float a=phase+120*j,r=a*Mathf.Deg2Rad;
                    float dx=Mathf.Cos(r),dy=Mathf.Sin(r);
                    Box(x+7*dx,31+7*dy,-3,13,1.18f,.45f,Porcelain,a);
                    Box(x+14*dx,31+14*dy,-3,2,.86f,.5f,Oxide,a);
                }
            }
            void Viaduct(bool broken){
                float deck=broken?16:21;
                for(int s=-1;s<=1;s+=2){
                    int x=s*20;
                    Box(x,deck/2-1,0,3.4f,deck+2,7,Hull);
                    Box(x,deck,0,30,2,6,broken?Hull:Oxide);
                    Box(x,deck+.92f,-3.1f,30,.32f,.35f,trim);
                    if(broken){
                        Beam(5*s,deck,s,deck-10,0,1.8f,6,Hull);
                        for(int k=0;k<5;k++)
                            Beam((17+k*3)*s,deck,(20+k*3)*s,deck+5+k%3,0,1,2,Ink);
                    }else{
                        Box(x,deck+10,0,1.8f,20,3,Porcelain);
                        for(int k=-3;k<=3;k++)if(k!=0)
                            Beam(x,deck+19,x+k*5,deck,-1.65f,.24f,.24f,Ink);
                        Box(x,deck+20,0,1.2f,1.2f,1.2f,Signal);
                    }
                }
                if(!broken)Box(0,deck,0,10,2,6,Oxide);
            }
            void Lookout(){
                for(int s=-1;s<=1;s+=2){
                    Beam(6*s,0,2*s,22,0,.72f,3,Hull);
                    for(int j=0;j<4;j++)
                        Beam((6-j)*s,5.5f*j,(-5+j)*s,5.5f*(j+1),-1.55f,.39f,.42f,Oxide);
                }
                Box(0,22,0,12,.8f,9,Ink);
                Box(0,24,0,9,4,7,Oxide);
                Box(0,24,0,9.2f,1.7f,7.2f,Glass);
                for(int i=-3;i<=3;i++)Box(1.36f*i,24,-3.65f,.17f,2,.2f,i==2?Light:Porcelain);
                Drum(0,26,0,7,1,3,Hull,8);
                Box(0,30,0,.24f,8,.24f,Ink);
                Box(0,34,0,.64f,.7f,.64f,Signal);
            }
            void Caldera(){
                var rock=Paint(0x352631);
                var lava=Paint(0xff5709,1);
                Drum(0,-4,0,21,10,27,rock,18);
                Drum(0,23,0,10,9,1,lava);
                Drum(0,24,0,9,7,4,Ink);
                Drum(0,28,0,7,6,1.1f,lava);
                for(int j=-4;j<=4;j++){
                    float x=j*4;
                    float h=22-Mathf.Abs(x)*.5f+3*Mathf.Cos(j*4);
                    Drum(x,-2,-10,5,2,h,rock,7);
                    Drum(x,h-2,-10,2.1f,2,.66f,j%2==0?lava:Hull);
                    Beam(x,h-3,x*1.2f,1,-13.35f,.4f,.58f,lava);
                }
            }
            void Lighthouse(){
                Drum(0,-4,0,10,6,8,Hull);
                for(int j=0;j<5;j++) Drum(0,4+j*5,0,5-j*.5f,4.5f-j*.5f,5,j%2==0?Porcelain:Oxide);
                Drum(0,29,0,4,4,.8f,Ink);
                Drum(0,29.8f,0,2.5f,2.5f,3,Light);
                Drum(0,32.8f,0,3.6f,.25f,3,Oxide);
                for(int s=-1;s<=1;s+=2)Box(1.8f*s,31,-2,.3f,3,.4f,Ink);
                Box(0,36,0,.3f,5,.3f,Hull);
            }
            void Spire(bool loop){
                var neon=Paint(0xff218e,.82f);
                if(loop){
                    for(int s=-1;s<=1;s+=2){
                        Beam(10*s,0,4*s,29,0,3,7,Ink);
                        Beam(10*s,0,4*s,29,-3.55f,.64f,.18f,s<0?neon:trim);
                    }
                    Arc(0,39,0,12,3,5,Hull);
                    Arc(0,39,-2.6f,12.75f,.45f,.3f,trim);
                    Arc(0,39,-2.6f,10.7f,.35f,.3f,neon);
                    return;
                }
                Drum(0,-3,0,6,2,34,Ink);
                Drum(0,31,0,3,10,4,Hull);
                Drum(0,35,0,10,10,.6f,neon);
                Drum(0,35.6f,0,10,8,4,Glass);
                Drum(0,39.6f,0,8,8,.5f,trim);
                Drum(0,40,0,8,1,3,Hull);
                Drum(0,43,0,1,.2f,14,Porcelain);
                Drum(0,56,0,.5f,.5f,1.3f,Signal);
            }
            void Receiver(){
                Drum(0,-1,0,4,1.6f,32,Porcelain);
                Drum(0,31,0,3,3,8,Light);
                Drum(0,39,0,3.5f,2,1,Ink);
                for(int k=-3;k<=3;k++)if(k!=0){
                    int x=6*k;
                    Box(x,5,0,.6f,10,.6f,Hull);
                    Box(x,10,0,5,6,.7f,Glass,k*6);
                    Box(x,10,-.4f,4.8f,.35f,.22f,trim,k*6);
                }
            }
            void Hotel(){
                var cement=Paint(0x887961);
                Box(0,13,0,42,30,9,cement);
                for(int j=0;j<7;j++){
                    Box(0,j*3.5f+4,-4.6f,41,2.2f,.4f,Ink);
                    Box(0,j*3.5f+3,-5,42,.54f,1.2f,Hull);
                }
                for(int k=-6;k<=6;k++)
                    Box(k*3.2f,14,-5.3f,.48f,28,.8f,cement);
                for(int k=0;k<6;k++){
                    Box(5+k*2.5f,29,0,.4f,4,.4f,Ink);
                    Box(5+k*2.5f,31,-.4f,1.76f,3,.35f,k==2?Ink:Oxide,k==3?27:0);
                }
            }
            void Array(){
                for(int k=-3;k<=3;k++){
                    int x=8*k;
                    Box(x,16,0,.9f,36,1.5f,Hull);
                    Beam(x,4,x-4,27,0,.55f,.55f,Oxide);
                    Box(x,34,0,.74f,.83f,.74f,Signal);
                }
                for(int k=0;k<(lean?6:12);k++){
                    float y=11+(lean?4:2)*k;
                    Box(0,y,0,52,.46f,1.75f,Ink);
                    Box(0,y,-1,48,.18f,.26f,k%3==0?trim:Oxide);
                }
            }
            void Clock(){
                Box(0,8,0,12,16,10,Oxide);
                Box(0,16,0,14,.8f,12,Hull);
                Drum(0,16.4f,0,8,1,7,Ink,8);
                Box(0,24,0,.45f,6,.45f,Porcelain);
                Arc(0,9,-5.15f,4.65f,.7f,.51f,Light);
                for(int k=0;k<12;k++){
                    float a=k*30*Mathf.Deg2Rad;
                    Box(3.6f*Mathf.Cos(a),9+3.6f*Mathf.Sin(a),-5.2f,.8f,.32f,.36f,Porcelain,30*k);
                }
                Beam(0,9,-2,10.5f,-5.36f,.51f,.62f,Light);
                Beam(0,9,1.4f,11.9f,-5.36f,.41f,.62f,Light);
            }
            void Ship(bool arctic){
                Box(0,.5f,0,50,9,9,arctic?Oxide:Hull);
                Box(0,4.8f,0,50,.78f,9.3f,trim);
                Box(12,10,0,12,10,8,Porcelain);
                Box(12,15,0,16,2.2f,9,Glass);
                Box(12,16.3f,0,17,.55f,10,Porcelain);
                Box(11,20,0,.47f,9,.47f,Hull);
                Box(11,23,0,6,.41f,.48f,Ink);
                Box(11,24.5f,0,.86f,.75f,.86f,Signal);
                for(int j=0;j<3;j++){
                    Box(-18+j*8,7,0,7.6f,4,7,j==1?Hull:Gold);
                    Box(-18+j*8,9,0,7.8f,.35f,7,arctic?Porcelain:Ink);
                }
                Box(0,12,0,4.2f,15,5,Ink,8);
                Box(-.8f,17,0,4.5f,1.5f,5.3f,Oxide,8);
            }
            void Arch(){
                var clay=Paint(0x993e21);
                for(int s=-1;s<=1;s+=2){
                    Drum(s*13,-3,0,10,5,22,clay,8);
                    Drum(s*13,18,0,5.5f,4,7,Gold,7);
                    Drum(s*13,25,0,4,3,s<0?5:3,clay,7);
                }
                Arc(0,13,0,12,5,7,clay,180);
                Arc(0,13,-.2f,13.6f,.52f,7.2f,Gold,180);
            }
            void Radome(){
                Drum(0,-3,0,6,4,21,Hull);
                Drum(0,18,0,7,7,3,Glass);
                Drum(0,21,0,7,7,.79f,trim);
                Shell(0,29,10,10,10,Porcelain,Paint(0xaabfc8));
                for(int k=-2;k<=2;k++)Box(k*2,19.5f,-6,.28f,3,2,Ink);
            }
            void Cableway(){
                for(int s=-1;s<=1;s+=2){
                    int x=26*s;
                    Drum(x,-2,0,2,1,34,Hull);
                    Box(x,32,0,5,1,4,Oxide);
                    Beam(x,32,0,27,0,.34f,.34f,Ink);
                    float u=11*s;
                    Box(u,27,0,.35f,4.5f,.55f,Hull);
                    Box(u,23,0,6,4.6f,3,Oxide);
                    Box(u,23.5f,0,6.2f,2.1f,3.1f,Glass);
                    Box(u,25.5f,0,6.4f,.47f,3.4f,Porcelain);
                    Box(u,21,0,6.1f,.59f,3.1f,trim);
                }
            }
            void Pump(){
                for(int s=-1;s<=1;s+=2)Beam(s*6,-2,0,16,0,1.6f,3,Hull);
                Box(0,16,0,25,2,4,Gold,12);
                Box(12,18,0,3,8,5,Oxide,12);
                Box(12,7,0,.39f,15,.39f,Hull);
                Box(-10,7,0,.85f,14,2,Hull);
                Arc(-10,4,0,3,1.4f,5,Gold);
                Box(0,16,-2,3,3,1,trim);
            }
            void Gate(){
                for(int s=-1;s<=1;s+=2){
                    int x=s*14;
                    Drum(x,-2,0,7,5,29,Hull,8);
                    Drum(x,27,0,6,6,3,Ink);
                    Drum(x,30,0,6,0,8,Oxide,8);
                    Box(x,25,-5,3,8,1,trim);
                    Box(x,39,0,.28f,7,.28f,Ink);
                    Box(x+2,41,0,4,2,.42f,Oxide);
                }
                Box(0,8,0,22,20,5,Ink);
                Box(0,18,0,22,.78f,6,Gold);
                for(int j=-3;j<=3;j++)Box(j*3,19,0,2,3,4,Hull);
            }
            void Excavator(){
                Box(0,6,0,13,17,7,Hull);
                Box(0,13,0,48,3.2f,4,Gold,16);
                Box(-19,8,0,9,8,6,Ink);
                Beam(-11,10,-5,26,0,1,2,Oxide);
                Beam(-5,26,21,19,0,.4f,.48f,Ink);
                Arc(21,19,0,8,2,6,Oxide);
                for(int k=0;k<10;k++){
                    float angle=k*36*Mathf.Deg2Rad;
                    Box(21+9*Mathf.Cos(angle),19+9*Mathf.Sin(angle),0,3,2.6f,7,Gold,36*k);
                    Box(21,19,0,15,.5f,3,Hull,18*k);
                }
            }
            void Orbiter(){
                Box(0,0,0,54,1.5f,1.5f,Porcelain,9);
                Box(0,0,0,12,5,5,Hull,9);
                for(int s=-1;s<=1;s+=2){
                    for(int i=0;i<4;i++){
                        float x=s*(10+5*i);
                        Box(x,x*.158f,0,4.7f,13,1,Paint(0x244f96,.23f),9);
                        Box(x,x*.158f,-.53f,.28f,13,.24f,trim,9);
                    }
                }
                Arc(0,0,0,6.6f,1.8f,2,trim);
            }
        }
    }
}
