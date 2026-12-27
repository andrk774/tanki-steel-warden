using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        // Flat, opaque enamel folded into the same mesh as the barriers.
        // Cast ribs, recessed vents and different port/starboard stripes
        // make it easier to tell the ends apart at driving height.
        static void ShieldFace(FieldArt.Parts a,Bounds b,Color enamel,int theme)
        {
            var black=FrontTint(0x0b141d);
            var panel=FrontTint(theme==5?0x282343:theme==2?0x3c4932:0x374553);
            var chalk=FrontTint(theme==5?0x69e1f8:0xebe6cd,.12f);
            bool home=b.center.z<0;
            float deep=b.extents.z;
            for(int side=-1;side<=1;side+=2){
                var outward=side*Vector3.forward;
                var axis=side*Vector3.right;
                var foot=new Vector3(b.center.x,0,b.center.z)+outward*(deep+.07f);
                void Strip(float x,float y,float z,float w,float h,Color c,float lean=0){
                    var p=foot+axis*x+Vector3.up*y+outward*z;
                    var u=axis*w*.5f;
                    var v=(Vector3.up*h+axis*lean)*.5f;
                    a.Face(p-u-v,p+u-v,p+u+v,p-u+v,c);
                }
                for(int j=-3;j<=3;j+=2){
                    float x=j*2;
                    Strip(x,1.31f,0,3.36f,1.85f,black);
                    Strip(x,1.34f,.015f,3.19f,1.66f,panel);
                    Strip(x,1.87f,.034f,3.15f,.11f,enamel);
                    if(j==-1||j==1){
                        Strip(x,1.15f,.04f,2.74f,.72f,black);
                        for(int k=-2;k<=2;k++)
                            Strip(x+k*.48f,1.15f,.058f,.23f,.67f,home?enamel:chalk,home?.42f:-.42f);
                    }else{
                        for(int k=0;k<(CompactFront?3:5);k++)
                            Strip(x,.78f+k*.17f,.04f,2.39f,.095f,black);
                    }
                }
            }
        }

        // The station has a rail shed and passenger wing of its own.
        // All platforms and rolling stock are beyond the northern end stop.
        static void RailDepot(FieldArt.Parts a)
        {
            var brick=FrontTint(0x833c29);var roof=FrontTint(0x344554);
            var snow=FrontTint(0xcbd8dc);var glass=FrontTint(0x162838);
            var window=FrontTint(0xffb452,.44f);var iron=FrontTint(0x20232a);
            void Part(float x,float y,float z,float w,float h,float d,Color c,float rot=0)
                =>a.Box(new Vector3(x,y,z),new Vector3(w,h,d),c,0,rot);
            for(int m=-1;m<=1;m++){
                float at=m*28;
                Part(at,6.1f,74,28,12.2f,16,brick);
                Part(at,12.3f,74,28.4f,.42f,16.5f,snow);
                Part(at,10,65.85f,27,.46f,.5f,snow);
                Part(at,5.1f,65,28,.4f,4,roof);
                for(int i=-3;i<=3;i++){
                    float x=at+i*4;
                    Part(x,7.8f,65.82f,2.73f,3,.46f,iron);
                    Part(x,7.8f,65.55f,2.33f,2.58f,.1f,((i+m)&1)==0?window:glass);
                    Part(x,7.8f,65.44f,.15f,2.58f,.13f,iron);
                    Part(x,8.37f,65.44f,2.5f,.18f,.13f,iron);
                }
            }
            Part(0,10.7f,71,21,4.6f,19,brick);
            Part(0,6.4f,62,17,12.8f,2,iron);
            for(int sign=-1;sign<=1;sign+=2){
                Part(sign*5.7f,15.3f,71,12.8f,.72f,20,roof,-sign*23);
                Part(sign*5.7f,15.79f,71,12.8f,.52f,20,snow,-sign*23);
                Part(sign*10,6.4f,61.4f,2,12.9f,1.1f,brick);
                Part(sign*10,6,60.7f,.32f,8,.3f,window);
                for(int j=0;j<4;j++){
                    float x=sign*(1.1f+2.06f*j);
                    Part(x,14.9f-j*.43f,64,1.84f,4.2f-.86f*j,5,glass);
                    Part(x,8.5f,60.86f,1.81f,6.4f,.25f,glass);
                    Part(x,8.5f,60.68f,1.08f,.3f,.12f,window);
                }
                for(int j=0;j<2;j++){
                    float x=sign*(19+j*15);
                    Part(x,2.45f,61,14.7f,3.9f,3.3f,j==0?roof:brick);
                    Part(x,4.58f,61,14.8f,.4f,3.5f,snow);
                    Part(x,1.78f,59.3f,14.7f,.31f,.16f,window);
                    for(int k=-3;k<=3;k++)Part(x+k*1.86f,3.28f,59.28f,1.45f,1.25f,.21f,glass);
                }
            }
            Part(0,12.22f,60.75f,17,.26f,.28f,window);
            if(CompactFront)return;
            // Snow guards, lamps and roof ribs share the depot's opaque batch.
            var brass=FrontTint(0xae7341);
            for(int side=-1;side<=1;side+=2){
                Part(side*10,10.3f,60.38f,1.6f,.48f,1.2f,iron);
                Part(side*10,9.99f,60.11f,1.22f,.18f,.64f,window);
                for(int bay=0;bay<4;bay++){
                    float x=side*(14.6f+7.6f*bay);
                    Part(x,8.61f,65.25f,.24f,7.18f,.25f,brass);
                    Part(x,10.35f,65.21f,.46f,.24f,.31f,snow);
                    Part(x,5.51f,63.1f,5.94f,.42f,.93f,snow);
                    Part(x,4.81f,63.2f,1.03f,.16f,.38f,window);
                }
                for(int rib=0;rib<7;rib++)
                    Part(side*5.7f,16.09f,61.2f+rib*3.16f,12.86f,.09f,.13f,roof,-side*23);
            }
        }

        static void Outskirts(FieldArt.Parts a,int region,Color ground,Color shell,Color trim)
        {
            // Close the old gaps between the arena rim and the skyline.
            bool sea=region==4||region==7||region==11||region==14;
            var bed=sea?FrontTint(0x124c69):region==3?FrontTint(0x532029):ground*.69f;
            for(int side=-1;side<=1;side+=2){
                a.Box(new Vector3(0,-1.34f,side*115),new Vector3(344,1,114),bed);
                a.Box(new Vector3(side*119,-1.34f,0),new Vector3(106,1,116),bed);
                // Rail and utility sidings, visible between the perimeter lamps.
                if(region==10||region==4||region==1||region==6||region==5){
                    for(int j=-4;j<=4;j++){
                        float x=side*(76+(j&1)*6),z=j*15;
                        float h=2.4f+((j+5)*17+region)%5;
                        a.Box(new Vector3(x,h/2-.8f,z),new Vector3(9,h,12),shell);
                        a.Box(new Vector3(x,h-.8f,z),new Vector3(9.45f,.28f,12.6f),FieldArt.Ink);
                        a.Box(new Vector3(x-side*4.53f,h-1.64f,z),new Vector3(.1f,.35f,9),trim);
                    }
                }
            }
        }
    }
}
