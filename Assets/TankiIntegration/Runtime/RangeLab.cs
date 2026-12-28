namespace TankiIntegration
{
    internal enum LabOption { Flight, Ghost, Turbo, God, Cloak, ReturnFire, Rapid, Damage, Aim }

    // One instance per battle. Never serialized into a profile, kit, replay or a network command.
    internal sealed class RangeLab
    {
        int flags;
        internal bool Used {get; private set;}

        internal static bool Allowed(bool range,int mission,bool watching,bool online,bool networkTank,bool leaving)
            => range && mission==4 && !watching && !online && !networkTank && !leaving;

        internal bool Has(LabOption option)=>(flags & (1<<(int)option))!=0;
        internal void MarkUsed()=>Used=true;
        internal bool Toggle(LabOption option)
        {
            MarkUsed();
            if(option==LabOption.Flight)flags&=~(1<<(int)LabOption.Ghost);
            if(option==LabOption.Ghost)flags&=~(1<<(int)LabOption.Flight);
            flags^=1<<(int)option;
            return Has(option);
        }

        // Reset effects, but only a new trial is eligible for timed comparison.
        internal void Reset()=>flags=0;
    }
}
