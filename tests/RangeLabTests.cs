using System;
using TankiIntegration;

static class RangeLabTests
{
    static void Check(bool ok, string failure)
    {
        if(!ok)throw new Exception(failure);
    }

    static void Main()
    {
        int accepted=0;
        for(int flags=0;flags<32;flags++)
        for(int mission=0;mission<=9;mission++)
        {
            bool allowed=RangeLab.Allowed((flags&1)!=0,mission,(flags&2)!=0,(flags&4)!=0,(flags&8)!=0,(flags&16)!=0);
            Check(allowed==(flags==1 && mission==4),"isolation, mask "+flags+" mission "+mission);
            if(allowed)accepted++;
        }
        Check(accepted==1,"exactly one scenario should allow cheats");
        var first=new RangeLab();
        Check(!first.Used,"clean opening");
        foreach(LabOption option in Enum.GetValues(typeof(LabOption)))
        {
            Check(!first.Has(option),"off by default");
            Check(first.Toggle(option) && first.Has(option) && first.Used,"on");
            Check(!first.Toggle(option) && !first.Has(option) && first.Used,"off");
        }
        first.Toggle(LabOption.God);
        first.Toggle(LabOption.Flight);
        first.Toggle(LabOption.Ghost);
        Check(!first.Has(LabOption.Flight) && first.Has(LabOption.Ghost) && first.Has(LabOption.God),"ghost replaces flight");
        first.Toggle(LabOption.Flight);
        Check(first.Has(LabOption.Flight) && !first.Has(LabOption.Ghost) && first.Has(LabOption.God),"flight replaces ghost");
        first.Reset();
        foreach(LabOption option in Enum.GetValues(typeof(LabOption)))Check(!first.Has(option),"reset");
        Check(first.Used,"reset cannot restore eligibility");
        var second=new RangeLab();
        Check(!second.Used,"new trial is independent");
        second.MarkUsed();
        Check(second.Used,"single-use actions also disqualify");
        Console.WriteLine("PASS range lab: 320 access combinations, nine toggles, movement exclusion, reset and new trial.");
    }
}
