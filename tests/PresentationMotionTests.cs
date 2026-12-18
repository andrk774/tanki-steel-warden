using System;
using TankiIntegration;

static class PresentationMotionTests
{
    static void Check(bool ok,string name){if(!ok)throw new Exception(name);}
    static float Sample(int fps,float mass)
    {
        var spring=new RideSpring{Velocity=-72/mass};
        float peak=0;
        for(int i=0;i<fps*2;i++){
            float x=spring.Step(0,19/(float)Math.Sqrt(mass),1f/fps);
            peak=Math.Max(peak,Math.Abs(x));
        }
        Check(Math.Abs(spring.Position)<.001f,"settled after recoil");
        return peak;
    }
    static void Main()
    {
        foreach(int fps in new[]{30,60,120}){
            float light=Sample(fps,1),heavy=Sample(fps,2.8f);
            Check(light>heavy&&light<3,"mass and bounded pitch");
            Check(Math.Abs(light-Sample(120,1))<.1f,"consistent peaks");
            var clock=new PlaybackClock();
            float last=-1;
            for(int i=0;i<fps*10;i++){
                int tick=100+i*20/fps;
                if(tick>=180&&tick<185)tick=179;
                float current=clock.Advance(tick,i<fps*3?0:75,0,1f/fps);
                Check(current>=last&&current<=tick,"no rewind or prediction");
                last=current;
            }
            clock.Reset();
            Check(clock.Advance(12,0,0,0)<=12,"new session");
            Console.WriteLine("PASS {0} FPS, light {1:F3}, heavy {2:F3} degrees, jitter and packet gap",fps,light,heavy);
        }
    }
}
