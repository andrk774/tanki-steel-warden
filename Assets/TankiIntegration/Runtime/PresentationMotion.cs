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

    // Centre deflection with zero height and slope at the two sprockets.
    internal static class RunningGear
    {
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
