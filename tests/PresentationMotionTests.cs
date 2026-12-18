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
        Check(RunningGear.Stroke(-1,2,1,-2)==-1 && RunningGear.Stroke(-1,2,1,2)==1,"end stops");
        Check(RunningGear.Stroke(-1,2,1,0)==2,"centre contact");
        Check(RunningGear.Slope(1)==0 && RunningGear.Slope(-1)==0,"no kink at sprockets");
        Check(Math.Abs(RunningGear.Degrees((float)Math.PI,.5f)-360)<.001f,"one wheel revolution");
        Check(RunningGear.Degrees(-1,.34f)==-RunningGear.Degrees(1,.34f),"reverse");
        for(int i=0;i<=100;i++)
        {
            float t=i*.01f;
            float u=2*t-1;
            float tangent=(RunningGear.Bend(u+.0001f)-RunningGear.Bend(u-.0001f))/.0002f;
            Check(Math.Abs(tangent-RunningGear.Slope(u))<.002f,"shoe tangent matches belt");
            Check(Math.Abs(RunningGear.Stroke(-1,0,1,u)-u)<.0001f,"flat ramp");
            Check(Math.Abs(SnapshotCurve.Sample(-4,0,2,8,.5f,1f/3,t)-2*t)<.00001f,"irregular ticks preserve constant velocity");
            float x=SnapshotCurve.Sample(100,5,3,4,1,1,t);
            Check(x>=3 && x<=5,"no overshoot before reversing");
            Check(SnapshotCurve.Sample(-5,3,3,8,1,1,t)==3,"stationary tank stays still");
        }
        foreach(int fps in new[]{30,60,120}){
            var stroke=new BarrelStroke();
            stroke.Start(.15f);
            float previous=.15f;
            for(int frame=0;frame<=fps;frame++){
                float sample=stroke.Step(1f/fps,.14f);
                Check(sample>=0&&sample<=previous,"stroke does not overshoot");
                if(frame==0)Check(sample==.15f,"full impulse on first frame");
                if(frame==fps/10)Check(Math.Abs(sample-.0873f)<.0002f,"same return at 100ms");
                previous=sample;
            }
            Check(previous==0,"barrel at rest");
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
