using System;

namespace TankiIntegration
{
    // Pure rules for local simulations. The caller supplies the same compatibility check as the workshop.
    internal static class RangeRules
    {
        public const int SlotCount=6, ActiveCount=4, ModuleCount=17, TargetCount=2;
        public const float Duration=30f;
        public static float Remaining(float elapsed)=>Math.Max(0f,Duration-elapsed);

        public static bool Valid(int[] slots,Func<int,int,bool> compatible)
        {
            if(slots==null||slots.Length!=SlotCount)return false;
            for(int i=0;i<SlotCount;i++)
            {
                int id=slots[i];
                if(id<0||id>=ModuleCount||!compatible(i,id)||Array.IndexOf(slots,id)!=i)return false;
            }
            return true;
        }

        public static bool Next(int[] slots,int index,Func<int,int,bool> compatible)
        {
            if(index<0||index>=ActiveCount||!Valid(slots,compatible))return false;
            for(int offset=1;offset<ModuleCount;offset++)
            {
                int candidate=(slots[index]+offset)%ModuleCount;
                if(!compatible(index,candidate)||Array.IndexOf(slots,candidate)>=0)continue;
                slots[index]=candidate;
                return true;
            }
            return false;
        }

        public static float Cooldown(float baseTime,int level)=>baseTime/(1+.1f*(level-1));
    }
}
