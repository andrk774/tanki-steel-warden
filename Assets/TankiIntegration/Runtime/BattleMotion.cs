using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public static class BattleMotion
    {
        public static Vector3 SupportNormal(Vector3[] points,int count,Vector3 fallback)
        {
            if(count<3)return fallback.normalized;
            Vector3 sum=Vector3.zero;
            // Average every triangle, so a four-probe suspension has no preferred diagonal.
            for(int a=0;a<count-2;a++)for(int b=a+1;b<count-1;b++)for(int c=b+1;c<count;c++)
            {
                Vector3 n=Vector3.Cross(points[b]-points[a],points[c]-points[a]);
                if(n.y<0)n=-n;sum+=n;
            }
            return sum.sqrMagnitude>.0001f && sum.normalized.y>=.65f?sum.normalized:fallback.normalized;
        }
        public static float Grip(Vector3 normal)=>Mathf.Lerp(.65f,1,Mathf.InverseLerp(.65f,1,normal.normalized.y));
        public static float Mass(string hull)
        {
            switch(ConceptSeries.HullBase(hull)){case "Wasp":return 1;case "Hornet":return 1.15f;case "Hunter":return 1.4f;case "Viking":return 1.65f;case "Dictator":return 1.8f;case "Titan":return 2.2f;case "Mammoth":return 2.8f;default:return 1.4f;}
        }
        // Separating-axis test for the actual 3.2 x 4.6 m footprint, in the ground plane.
        public static bool Contact(Vector3 a,Quaternion qa,Vector3 b,Quaternion qb,out Vector3 separation)
        {
            separation=Vector3.zero;if(Mathf.Abs(a.y-b.y)>2.1f)return false;
            Vector3 delta=a-b;delta.y=0;
            Vector3 ar=Vector3.ProjectOnPlane(qa*Vector3.right,Vector3.up).normalized,br=Vector3.ProjectOnPlane(qb*Vector3.right,Vector3.up).normalized;
            Vector3 af=Vector3.Cross(ar,Vector3.up),bf=Vector3.Cross(br,Vector3.up);
            float depth=float.PositiveInfinity;
            for(int i=0;i<4;i++)
            {
                Vector3 axis=i==0?ar:i==1?af:i==2?br:bf;
                float radiusA=1.6f*Mathf.Abs(Vector3.Dot(ar,axis))+2.3f*Mathf.Abs(Vector3.Dot(af,axis));
                float radiusB=1.6f*Mathf.Abs(Vector3.Dot(br,axis))+2.3f*Mathf.Abs(Vector3.Dot(bf,axis));
                float overlap=radiusA+radiusB-Mathf.Abs(Vector3.Dot(delta,axis));
                if(overlap<=0)return false;
                if(overlap<depth){depth=overlap;separation=axis*(Vector3.Dot(delta,axis)>=0?overlap:-overlap);}
            }
            return true;
        }
        public static void Push(BattleTank tank,Vector3 step)
        {
            if(tank.networked || tank.dead || !tank.agent || !tank.agent.enabled || !tank.agent.isOnNavMesh)return;
            step.y=0;
            if(NavMesh.Raycast(tank.transform.position,tank.transform.position+step,out var edge,NavMesh.AllAreas))
            {
                Vector3 toEdge=edge.position-tank.transform.position;toEdge.y=0;
                step=Vector3.ClampMagnitude(step,Mathf.Max(0,toEdge.magnitude-.03f));
            }
            tank.agent.Move(step);
        }
    }
}
