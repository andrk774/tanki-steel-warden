using System;
using TankiIntegration;

public static class RangeRelayTests
{
    static void Check(bool ok,string why){if(!ok)throw new Exception(why);}

    static void RunAt(int fps)
    {
        var r=new RangeRelayRules();
        float dt=1f/fps;
        Check(!r.Active && !r.Launch() && !r.Pass(true),"idle");
        r.Start();
        for(int i=0;i<fps;i++)r.Tick(dt,true,0);
        Check(r.Leg==1 && r.Step==RangeRelayRules.Phase.Approach && !r.Pass(true),"driving onto pad alone");
        Check(r.Launch() && !r.Launch(),"no double jump");
        r.Land(false);
        Check(r.Step==RangeRelayRules.Phase.Approach && !r.Pass(true),"invalid surface");
        r.Launch();r.Land(true);r.Tick(.20f,true,0);r.Tick(.25f,true,2.61f);
        Check(r.Step==RangeRelayRules.Phase.Approach && r.Hold==0,"outside ring");
        r.Launch();r.Land(true);r.Tick(.3f,true,.5f);r.Tick(.3f,false,0);
        Check(r.Step==RangeRelayRules.Phase.Approach && r.Hold==0,"lost contact");
        r.Launch();r.Land(true);r.Tick(.4f,true,0);r.Tick(0,true,0);
        Check(r.Step==RangeRelayRules.Phase.Settle,"early handoff");
        for(int i=0;i<fps;i++)r.Tick(dt,true,RangeRelayRules.Radius);
        Check(r.Step==RangeRelayRules.Phase.Handoff && r.FirstSplit>1,"first landing");
        r.Tick(25,true,0);
        Check(r.TimeTaken==r.FirstSplit && !r.Pass(false) && !r.Launch(),"handoff clock and distance");
        Check(r.Pass(true) && r.Leg==2 && !r.Pass(true),"only one takeover");
        r.Launch();r.Land(true);
        for(int i=0;i<fps;i++)r.Tick(dt,true,.3f);
        Check(r.Step==RangeRelayRules.Phase.Finished && r.TimeTaken>r.FirstSplit,"second landing");
        var finish=r.TimeTaken;
        r.Tick(10,true,0);
        Check(r.TimeTaken==finish && !r.Pass(true) && !r.Launch(),"frozen result");
        r.Start();
        Check(r.Leg==1 && r.TimeTaken==0 && r.FirstSplit==0 && r.Hold==0 && r.Launch(),"retry");
        r.Stop();r.Land(true);r.Tick(1,true,0);
        Check(!r.Active && !r.Pass(true),"stop");
    }
    public static void Main()
    {
        foreach(int fps in new[]{20,30,60,120})RunAt(fps);
        Console.WriteLine("PASS Relay rules, both legs at 20, 30, 60 and 120 Hz");
    }
}
