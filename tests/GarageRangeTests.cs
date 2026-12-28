using System;
using TankiIntegration;

// Run with the game's C# sources and -main:GarageRangeTests. No scene or player profile is required.
static class GarageRangeTests
{
    static void Check(bool ok,string message)
    {
        if(!ok)throw new Exception(message);
    }

    static void Main()
    {
        Check(RangeRules.TargetCount==2,"two targets");
        foreach(int fps in new[]{30,60,120})
        {
            for(int i=0;i<30*fps;i++)
                Check(RangeRules.Remaining((float)i/fps)>0,"no early return");
            Check(RangeRules.Remaining(30)==0&&RangeRules.Remaining(31)==0,"timer expiration");
        }
        Check(RangeRules.Cooldown(35,1)==35,"base cooldown");
        Check(Math.Abs(RangeRules.Cooldown(35,5)-25)<.001f,"upgraded cooldown");
        Check(RangeRules.Cooldown(0,5)==0,"passive cooldown");

        int[] saved={0,7,3,5,15,16};
        Func<int,int,bool> allowed=ModuleProgress.Compatible;
        var kit=new TrialKit
        {
            hullA="Hunter",gunA="Smoky",hullB="Titan",gunB="Twins",range=true,
            slotsA=(int[])saved.Clone(),slotsB=(int[])saved.Clone()
        };
        Check(RangeRules.Valid(kit.slotsA,allowed),"saved slots");
        Check(!RangeRules.Valid(null,allowed)&&!RangeRules.Valid(new int[5],allowed),"malformed resume");
        Check(!RangeRules.Valid(new[]{0,0,3,5,15,16},allowed),"duplicate active module");
        Check(!RangeRules.Valid(new[]{0,7,3,5,16,15},allowed),"swapped passive slots");
        Check(!RangeRules.Valid(new[]{0,3,7,5,15,16},allowed),"hull and turret mismatch");
        Check(!RangeRules.Valid(new[]{0,-1,3,5,15,16},allowed),"negative index");
        Check(!RangeRules.Valid(new[]{0,7,3,5,15,17},allowed),"out of range");
        for(int i=0;i<4;i++)
        {
            int old=kit.slotsB[i];
            Check(RangeRules.Next(kit.slotsB,i,allowed)&&kit.slotsB[i]!=old,"cycle "+i);
            Check(RangeRules.Valid(kit.slotsB,allowed),"compatible and unique");
            Check(kit.slotsA[i]==old&&saved[i]==old,"drafts isolated from each other and saved profile");
        }
        Check(!RangeRules.Next(kit.slotsB,4,allowed)&&!RangeRules.Next(kit.slotsB,5,allowed),"passive slots are fixed");
        Check(!RangeRules.Next(kit.slotsB,-1,allowed)&&!RangeRules.Next(kit.slotsB,6,allowed),"bounds");
        Check(kit.Hull=="Hunter"&&kit.Gun=="Smoky","kit A");
        kit.second=true;
        Check(kit.Hull=="Titan"&&kit.Gun=="Twins","kit B");
        Console.WriteLine("PASS range duration, cooldowns, A/B selection, slot restrictions and isolated drafts");
    }
}
