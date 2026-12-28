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
    static void CheckImpact(int fps)
    {
        float dt=1f/fps,hit;
        var landing=new LandingStroke();
        var belt=new BeltRipple();
        for(int i=0;i<fps;i++){
            Check(landing.Step(-4*dt,dt,true,out hit)==0 && hit==0,"supported downhill");
            Check(belt.Step(0,dt)==0,"flat road");
        }
        for(int i=0;i<fps/5;i++)landing.Step(-7*dt,dt,false,out hit);
        float low=0,high=0,slack=0,final=0,ripple=0;
        for(int i=0;i<fps;i++){
            final=landing.Step(0,dt,true,out hit);
            Check(hit==(i==0?1:0),"single landing impulse");
            ripple=belt.Step(hit,dt);
            low=Math.Min(final,low);high=Math.Max(final,high);
            slack=Math.Max(slack,ripple);
        }
        Check(low>=-.121f && low<-.105f && high>.024f && high<=.029f,"bounded landing and rebound");
        Check(slack>.033f && slack<.053f && ripple==0 && final==0,"return run settles");
        for(int i=0;i<fps/4;i++)landing.Step(0,dt,false,out hit);
        Check(landing.Step(-2,dt,true,out hit)==0 && hit==0,"teleport is not a landing");
        for(int i=0;i<fps/4;i++)landing.Step(0,dt,false,out hit);
        Check(landing.Step(-.48f,dt,true,out hit)==0 && hit==0,"isolated network correction");
        landing.Step(0,.10f,false,out hit);
        Check(landing.Step(-.57f,.10f,true,out hit)==0 && hit==0,"single delayed correction at 10 FPS");
        Check(BlastPulse.Radius(0)==.5f && BlastPulse.Radius(.5f)==6.5f,"blast bounds");
        float previous=.5f;
        for(int i=1;i<=fps;i++){
            float r=BlastPulse.Radius(i*dt);
            Check(r>=previous && r<=6.5f,"shock front remains bounded");
            previous=r;
        }
        Console.WriteLine("PASS {0} FPS, compression {1:F1} mm, rebound {2:F1} mm, belt {3:F1} mm, contact filtering and shock radius",fps,-low*1000,high*1000,slack*1000);
    }
    static void Main()
    {
        var profile=new float[]{0,.08f,0,-.05f,0,0};
        float gradient;
        for(int i=0;i<profile.Length;i++){
            float u=2f*i/(profile.Length-1)-1;
            Check(Math.Abs(RunningGear.Profile(profile,u,out gradient)-profile[i])<.00001f,"belt meets each axle");
            Check(Math.Abs(gradient)<.00001f,"smooth junction");
        }
        for(int i=0;i<=200;i++){
            float u=i*.01f-1;
            float y=RunningGear.Profile(profile,u,out gradient);
            Check(y>=-.05001f && y<=.08001f,"bounded independent wheel travel");
            float unused;
            float dy=(RunningGear.Profile(profile,u+.0001f,out unused)-RunningGear.Profile(profile,u-.0001f,out unused))/.0002f;
            Check(Math.Abs(dy-gradient)<.001f,"shoe follows tangent");
        }
        Check(RunningGear.TurnLoad(0,85)==1 && Math.Abs(RunningGear.TurnLoad(-85,85)-.86f)<.00001f,"turn scrub");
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
        Check(RunningGear.ForwardArc(2,0,0)==0,"sideways slide");
        Check(RunningGear.ForwardArc(0,0,1)==0,"pivot has no forward travel");
        foreach(int steps in new[]{1,5,30,60,120})
        foreach(int direction in new[]{-1,1})
        foreach(int steering in new[]{-1,1})
        {
            double angle=steering*Math.PI/(2*steps);
            double radius=direction*steering*4;
            float right=(float)(radius*(Math.Cos(angle)-1));
            float forward=(float)(radius*Math.Sin(angle));
            float total=steps*RunningGear.ForwardArc(right,forward,(float)angle);
            Check(Math.Abs(total-direction*2*Math.PI)<.00001,"quarter turn across uneven snapshot rates");
        }
        foreach(int fps in new[]{30,60,120}){
            CheckImpact(fps);
            var run=new TrialRun();
            float dt=1f/fps;
            run.Step(dt,180,5,10,0);
            Check(run.Stage==0,"moving turns do not count");
            for(int i=0;i<fps*2;i++)run.Step(dt,90*dt,0,30,0);
            Check(Math.Abs(run.Turn-2)<.001,"pivot time");
            run.Step(dt,0,6,3,0);
            run.Step(dt,0,6,10,0);
            for(int i=0;i<fps;i++)run.Step(dt,0,6*(1-(i+1)*dt),10,0);
            Check(run.Stage==3&&Math.Abs(run.Brake-1)<.05,"braking time");
            run.Shot(.5f);run.Step(1,0,0,0,0);
            Check(run.Stage==3,"frontal shot ignored");
            run.Shot(-1);
            for(int i=0;i<fps;i++)run.Step(dt,0,0,0,i<fps/2?1:0);
            Check(run.Stage==4&&Math.Abs(run.Recovery-.65f)<.07,"side shot settles");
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
