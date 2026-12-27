using UnityEngine;

namespace TankiIntegration
{
    public static class ArenaRidges
    {
        // One continuous, inward-facing escarpment. A second, more distant
        // silhouette bridges the saddles. Both join the caller's scenery batch.
        public static void Build(FieldArt.Parts art,Vector3 origin,string theme,bool compact)
        {
            bool ice=theme=="ice",mesa=theme=="mesa",ash=theme=="volcano";
            bool tree=theme=="forest",sun=theme=="solar";
            int seed=ice?192:mesa?54:ash?87:tree?321:sun?715:99;
            int count=compact?44:120;
            var random=new System.Random(seed);
            float Noise()=>2f*(float)random.NextDouble()-1;
            Color Tint(int rgb,float glow=0)=>new Color((rgb>>16)/255f,((rgb>>8)&255)/255f,(rgb&255)/255f,glow);
            Color rock=Tint(ice?0x3c556c:mesa?0x793520:ash?0x231a24:tree?0x1b3632:sun?0x8a5333:0x262239);
            Color exposed=Tint(ice?0x9fbdda:mesa?0xd27a41:ash?0x532b32:tree?0x466955:sun?0xe4af6e:0x645689);
            Color cap=Tint(ice?0xecfaff:mesa?0xf4b576:ash?0x814039:tree?0x77917a:sun?0xf2d2a3:0x978ac2);
            var line=new Vector3[count,9];
            var frost=new float[count];
            var cut=new float[count];
            float phase=seed*.17f;
            float peak=ice?37:mesa?30:ash?39:tree?27:sun?24:18;

            for(int j=0;j<count;j++){
                float a=(j+.15f*Noise())*(2*Mathf.PI/count);
                var dir=new Vector3(Mathf.Sin(a),0,Mathf.Cos(a));
                var tangent=new Vector3(dir.z,0,-dir.x);
                float spur=.5f+.24f*Mathf.Cos(5*a+phase)+.15f*Mathf.Sin(9*a-phase)+.11f*Mathf.Cos(14*a);
                float ledge=mesa?Mathf.SmoothStep(.05f,.96f,Mathf.InverseLerp(.35f,.56f,spur)):spur;
                float h=4+peak*(.18f+.82f*ledge+(mesa?.025f:.12f)*Noise());
                float valley=Noise();
                float dip=.03f*Mathf.Sin(11*a)+.03f*Noise();
                cut[j]=valley;
                frost[j]=Mathf.Clamp01((h-18+Noise()*6)/11);
                // Slant neighbouring faces in opposite directions. Keep even
                // the innermost toe clear of the 64 by 48 m half-extents.
                Vector3 Point(float r,float y)=>origin+dir*r+Vector3.up*y+tangent*(.95f*Noise());
                line[j,0]=Point(82,-17);
                line[j,1]=Point(84+1.7f*valley,h*(.19f+dip));
                line[j,2]=Point(89+2.5f*valley,h*(.41f+dip));
                line[j,3]=Point(91+2.3f*valley,h*(.47f+dip));
                line[j,4]=Point(94+2*valley,h*(.67f+dip));
                line[j,5]=Point(96+2*valley,h*(.84f+1.9f*dip));
                line[j,6]=Point(99+2*valley,h);
                line[j,7]=Point(113,-6);
                line[j,8]=Point(119+5*Noise(),peak*(.76f+.29f*Mathf.Sin(6*a)+.18f*Noise()));
            }
            for(int j=0;j<count;j++){
                int next=(j+1)%count;
                float shift=(cut[j]+cut[next])*.5f;
                var stone=Color.Lerp(rock,exposed,.32f+.28f*shift);
                float snow=(frost[j]+frost[next])*.5f;
                void Band(int k,Color c)=>art.Face(line[j,k],line[j,k+1],line[next,k+1],line[next,k],c);
                Band(7,Color.Lerp(rock,cap,ice?.62f:.35f)*(.9f+.09f*shift));
                Band(0,stone*.62f);
                Band(1,Color.Lerp(rock,stone,.65f));
                Band(2,Color.Lerp(stone,exposed,mesa||sun?.88f:.36f));
                Band(3,Color.Lerp(stone,ice?cap:rock,ice?.3f*snow:.23f));
                Band(4,Color.Lerp(stone,ice?cap:exposed,ice?snow*.86f:.42f));
                Band(5,Color.Lerp(exposed,cap,ice?.26f+.74f*snow:mesa?.8f:.18f)*(.92f+.15f*shift));
            }
            if(!ash)return;
            // Narrow fissures run along selected ridgelines. Offset towards
            // the arena to keep the glowing seam off the rock surface.
            for(int vent=0;vent<5;vent++){
                int j=(int)((vent+.26f)*count/5);
                var dir=line[j,6]-origin;dir.y=0;dir.Normalize();
                var across=new Vector3(dir.z,0,-dir.x);
                Vector3 Rift(int k,float side)=>line[j,k]-dir*.9f+across*(side*(k==6?1.15f:.15f+.065f*k));
                for(int k=vent%3+1;k<6;k++)
                    art.Face(Rift(k,-1),Rift(k+1,-1),Rift(k+1,1),Rift(k,1),Tint(k==5?0xff7616:0xef2605,.86f));
            }
        }
    }
}
