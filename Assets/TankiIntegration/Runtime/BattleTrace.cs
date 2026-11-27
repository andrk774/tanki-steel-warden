using UnityEngine;
namespace TankiIntegration
{
    public static class BattleTrace
    {
        static readonly RaycastHit[] hits=new RaycastHit[64];
        public static bool Cast(Vector3 origin,Vector3 direction,float distance,float radius,BattleTank owner,out RaycastHit closest)
        {
            int mask=(1<<SandboxBattle.WorldLayer)|(1<<SandboxBattle.TankLayer);
            int count=radius>0?Physics.SphereCastNonAlloc(origin,radius,direction,hits,distance,mask,QueryTriggerInteraction.Ignore):Physics.RaycastNonAlloc(origin,direction,hits,distance,mask,QueryTriggerInteraction.Ignore);
            closest=default;float nearest=float.PositiveInfinity;
            for(int i=0;i<count;i++)
            {
                var tank=hits[i].collider.GetComponent<BattleTank>();
                if(tank && (tank==owner || tank.dead))continue;
                if(hits[i].distance<nearest){nearest=hits[i].distance;closest=hits[i];}
            }
            return nearest<float.PositiveInfinity;
        }
    }
}
