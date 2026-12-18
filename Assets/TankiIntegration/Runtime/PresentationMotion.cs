using System;

namespace TankiIntegration
{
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
