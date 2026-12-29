using UnityEngine;

namespace TankiIntegration
{
    public static class BattleCamera
    {
        // Find the least overhead view that clears the wall. Every candidate
        // gets a fresh sweep, since a corner can obstruct even two clear endpoints.
        internal static Vector3 CornerView(Vector3 pivot,Vector3 raised,Vector3 fallback,float radius,int mask)
        {
            var overhead=pivot+Vector3.up*6;
            float height=ClearDistance(pivot,overhead,radius,mask);
            if(height<3.2f && fallback.y>pivot.y+height)return fallback;
            var safe=pivot+Vector3.up*height;
            var blocked=raised;
            for(int i=0;i<4;i++)
            {
                Vector3 candidate=(safe+blocked)*.5f;
                float length=Vector3.Distance(pivot,candidate);
                if(ClearDistance(pivot,candidate,radius,mask)>=length-.001f)safe=candidate;
                else blocked=candidate;
            }
            return safe;
        }

        public static float ObserverDistance(float old,float limit,float ahead,float dt,ref float delay){
            float wanted=Mathf.Min(limit,ahead);
            if(wanted<old)delay=.28f;else delay=Mathf.Max(0,delay-dt);
            float speed=wanted<old?18:delay>0?0:5;
            return Mathf.Min(limit,Mathf.MoveTowards(old,wanted,dt*speed));
        }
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
