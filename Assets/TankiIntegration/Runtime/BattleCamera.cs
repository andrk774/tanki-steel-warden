using UnityEngine;

namespace TankiIntegration
{
    public static class BattleCamera
    {
        public static float ClearDistance(Vector3 origin,Vector3 desired,float radius,int mask)
        {
            Vector3 delta=desired-origin;float length=delta.magnitude;
            if(length<.001f)return 0;
            Vector3 direction=delta/length;
            float allowed=length;
            if(Physics.SphereCast(origin,radius,direction,out var hit,length,mask,QueryTriggerInteraction.Ignore))
                allowed=Mathf.Max(0,hit.distance-.08f);
            // Concave map meshes can report a sweep contact whose endpoint still overlaps
            // a neighbouring face. Verify the actual camera volume before placing it.
            float step=Mathf.Max(.05f,radius*.5f);
            while(allowed>0 && Physics.CheckSphere(origin+direction*allowed,radius,mask,QueryTriggerInteraction.Ignore))
                allowed=Mathf.Max(0,allowed-step);
            return allowed;
        }
    }
}
