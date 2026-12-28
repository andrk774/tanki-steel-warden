using System;

namespace TankiIntegration
{
    // Critically damped return, sampled from elapsed time rather than frame count.
    internal struct BarrelStroke
    {
        float amplitude,age;
        public void Start(float travel){amplitude=travel;age=0;}
        public float Step(float dt,float returnTime)
        {
            if(amplitude==0)return 0;
            float x=2*age/returnTime;
            age+=Math.Max(0,dt);
            if(x>=10){amplitude=0;return 0;}
            return amplitude*(1+x)*(float)Math.Exp(-x);
        }
    }

    // Exact solution for a damped spring during a constant-target interval.
    // Applied to the tank's visual child only, never to the authoritative collider.
    internal struct RideSpring
    {
        public float Position, Velocity;
        public float Step(float target,float frequency,float dt)
        {
            float x=Position-target, decay=.72f*frequency;
            float omega=(float)Math.Sqrt(frequency*frequency-decay*decay);
            float s=(float)Math.Sin(omega*dt)/omega, c=(float)Math.Cos(omega*dt);
            float attenuation=(float)Math.Exp(-decay*dt);
            Position=target+attenuation*(x*c+(Velocity+decay*x)*s);
            Velocity=attenuation*(Velocity*c-(decay*Velocity+frequency*frequency*x)*s);
            return Position;
        }
    }

    // A short compression and rebound on contact, independent of the simulation tick.
    // Speed is averaged over the descent so one late network sample cannot kick the hull.
    internal struct LandingStroke
    {
        float airborne,descent,duration,amplitude,age;
        int descentSamples;
        public float Step(float dy,float dt,bool supported,out float impact)
        {
            impact=0;
            if(dt<=0 || dt>.12f || Math.Abs(dy)>1.5f){this=default;return 0;}
            if(!supported)airborne+=dt;
            if(airborne>0 && dy<0){descent-=dy;duration+=dt;descentSamples++;}
            if(supported){
                if(airborne>=.08f && descentSamples>=2 && duration>=.055f && descent>.30f){
                    impact=Math.Max(0,Math.Min(1,(descent/duration-1.8f)/5));
                    if(impact>0){age=0;amplitude=impact;}
                }
                airborne=duration=descent=0;descentSamples=0;
            }
            if(amplitude<=0)return 0;
            age+=dt;
            if(age>=.48f){amplitude=0;return 0;}
            if(age<.08f)return -.12f*amplitude*Ease(age/.08f);
            if(age<.26f)return amplitude*(-.12f+.148f*Ease((age-.08f)/.18f));
            return .028f*amplitude*(1-Ease((age-.26f)/.22f));
        }
        static float Ease(float t)=>t*t*(3-2*t);
    }

    // One decaying transverse mode per return run. A road wheel moving upward
    // excites slack on its own side, a landing excites both sides together.
    internal struct BeltRipple
    {
        float amplitude,age;
        public float Step(float impulse,float dt)
        {
            if(impulse>amplitude && impulse>.04f){amplitude=Math.Min(1,impulse);age=0;}
            if(amplitude<=0)return 0;
            age+=dt;
            if(age>=.38f){amplitude=0;return 0;}
            amplitude*=(float)Math.Exp(-6*dt);
            return .052f*amplitude*(float)Math.Sin(age*32);
        }
    }

    internal static class BlastPulse
    {
        // Fast shock front followed by a slower fade, ending at the previous 6.5 m radius.
        public static float Radius(float elapsed)
        {
            float t=Math.Min(1,Math.Max(0,elapsed*2));
            return .5f+6*t*(1.75f-.75f*t);
        }
    }

    // Centre deflection with zero height and slope at the two sprockets.
    internal static class RunningGear
    {
        // Project the frame displacement onto the mid-turn heading and
        // convert that chord to signed arc length. Inputs use the final heading.
        public static float ForwardArc(float right,float forward,float yawRadians)
        {
            float half=.5f*yawRadians;
            float scale=Math.Abs(half)<.001f ? 1-half*half/3 : half/(float)Math.Tan(half);
            return forward*scale-right*half;
        }

        // Interpolate between adjacent axles. Zero slope at the ends joins the circular returns.
        public static float Profile(float[] offsets,float u,out float gradient)
        {
            float scale=(offsets.Length-1)*.5f;
            float x=(Math.Max(-1,Math.Min(1,u))+1)*scale;
            int i=Math.Min(offsets.Length-2,(int)x);
            float t=x-i, delta=offsets[i+1]-offsets[i];
            gradient=6*t*(1-t)*delta*scale;
            return offsets[i]+delta*t*t*(3-2*t);
        }

        // Belt scrub under sustained steering. Straight driving and pivot turns retain full authority.
        public static float TurnLoad(float turnSpeed,float turnLimit)
        {
            float fraction=Math.Min(1,Math.Abs(turnSpeed)/Math.Max(1,turnLimit));
            return 1-.14f*fraction*fraction;
        }

        public static float Bend(float u)
        {
            float t=Math.Max(0,1-u*u);
            return t*t;
        }
        public static float Slope(float u)=>-4*u*Math.Max(0,1-u*u);
        public static float Stroke(float rear,float centre,float front,float u)
        {
            u=Math.Max(-1,Math.Min(1,u));
            return (rear+front)*.5f+(front-rear)*.5f*u+(centre-(rear+front)*.5f)*Bend(u);
        }
        public static float Degrees(float distance,float radius)=>distance*57.29578f/Math.Max(.01f,radius);
    }

    // Monotone cubic interpolation over irregular snapshot intervals.
    internal static class SnapshotCurve
    {
        static float Tangent(float adjacent,float delta)
        {
            if(adjacent*delta<=0)return 0;
            return 2*adjacent*delta/(adjacent+delta);
        }
        public static float Sample(float previous,float a,float b,float next,float before,float after,float t)
        {
            float delta=b-a;
            float start=before>0?Tangent((a-previous)*before,delta):delta;
            float end=after>0?Tangent((next-b)*after,delta):delta;
            return a+t*delta+t*(1-t)*((1-t)*(start-delta)-t*(end-delta));
        }
    }

    // Slew the interpolation clock when the jitter estimate changes. Never replay a tick.
    internal sealed class PlaybackClock
    {
        float tick;
        bool ready;
        public void Reset(){ready=false;}
        public float Advance(int newest,float jitterMs,float sincePacket,float dt)
        {
            float lag=Math.Min(4,1.5f+Math.Max(0,jitterMs)*.04f);
            float target=Math.Min(newest,newest-lag+Math.Max(0,sincePacket)*20);
            if(!ready||newest<tick||target-tick>7){ready=true;return tick=target;}
            float step=Math.Max(0,dt)*20;
            float rate=Math.Max(.7f,Math.Min(1.25f,1+(target-tick-step)*.22f));
            tick=Math.Min(newest,tick+rate*step);
            return tick;
        }
    }
}

namespace TankiIntegration
{
    // Times are simulation seconds. A side shot measures chassis settling, not weapon cooldown.
    internal sealed class TrialRun
    {
        public int Stage {get;private set;}
        public float Turn=-1,Brake=-1,Recovery=-1;
        float angle,time,stable,peak,previous;
        bool fired;
        public void Shot(float lateral)
        {
            if(Stage!=3||System.Math.Abs(lateral)<.94f)return;
            fired=true;time=stable=0;
        }
        public void Step(float dt,float yaw,float speed,float distance,float deflection)
        {
            speed=System.Math.Abs(speed);
            if(Stage==0)
            {
                if(speed>.35f){angle=time=0;return;}
                if(angle==0&&System.Math.Abs(yaw)<.001f)return;
                time+=dt;angle+=yaw;
                if(System.Math.Abs(angle)>=180){Turn=time;time=0;Stage++;}
            }
            else if(Stage==1 && distance<=5)Stage++;
            else if(Stage==2)
            {
                if(speed>=peak){peak=speed;time=0;}
                else if(peak>=4){
                    time+=dt;
                    if(speed<.2f){Brake=time;time=0;Stage++;}
                }
            }
            else if(Stage==3 && fired)
            {
                if(speed>.35f){fired=false;return;}
                time+=dt;
                stable=deflection<.1f && System.Math.Abs(previous-deflection)<dt*1.5f?stable+dt:0;
                if(stable>=.15f){Recovery=time;Stage++;}
            }
            previous=deflection;
        }
    }
}
