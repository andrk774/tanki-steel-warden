namespace TankiIntegration
{
    // One tank, two local drivers. A pass is possible only after a verified first landing.
    internal sealed class RangeRelayRules
    {
        internal enum Phase { Idle, Approach, Jump, Settle, Handoff, Finished }
        internal Phase Step { get; private set; }
        internal int Leg { get; private set; }
        internal float TimeTaken { get; private set; }
        internal float FirstSplit { get; private set; }
        internal float Hold { get; private set; }
        internal const float HoldSeconds=.45f, Radius=2.6f;
        internal bool Active { get {return Step!=Phase.Idle;} }

        internal void Start()
        {
            Leg=1;
            FirstSplit=TimeTaken=Hold=0;
            Step=Phase.Approach;
        }
        internal void Stop(){Step=Phase.Idle;}
        internal bool Launch()
        {
            if(Step!=Phase.Approach)return false;
            Step=Phase.Jump;
            return true;
        }
        internal void Land(bool clear)
        {
            if(Step==Phase.Jump)Step=clear?Phase.Settle:Phase.Approach;
        }
        internal void Tick(float dt,bool grounded,float distance)
        {
            if(!Active || Step==Phase.Finished || Step==Phase.Handoff || !(dt>0))return;
            TimeTaken+=dt;
            if(Step!=Phase.Settle)return;
            if(!grounded || !(distance<=Radius))
            {
                Hold=0;
                Step=Phase.Approach;
                return;
            }
            Hold+=dt;
            if(Hold<HoldSeconds)return;
            Hold=0;
            if(Leg==1){FirstSplit=TimeTaken;Step=Phase.Handoff;}
            else Step=Phase.Finished;
        }
        internal bool Pass(bool onPad)
        {
            if(Step!=Phase.Handoff || !onPad)return false;
            Leg=2;
            Step=Phase.Approach;
            return true;
        }
    }
}
