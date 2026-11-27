using System;
using UnityEngine;

namespace TankiIntegration.Editor
{
    public static class CameraValidation
    {
        public static void Validate()
        {
            var wall=GameObject.CreatePrimitive(PrimitiveType.Cube);
            wall.layer=SandboxBattle.WorldLayer;
            Vector3 origin=new Vector3(10000,100,10000);
            int mask=1<<SandboxBattle.WorldLayer,checks=0;
            try
            {
                wall.transform.position=origin+new Vector3(0,1,-5);
                wall.transform.localScale=new Vector3(12,8,1);
                Physics.SyncTransforms();
                for(int i=-4;i<=4;i++)
                {
                    Vector3 target=origin+new Vector3(i,3,-12),direction=(target-origin).normalized;
                    float length=BattleCamera.ClearDistance(origin,target,.4f,mask);
                    if(length>6 || length<1 || Physics.CheckSphere(origin+direction*length,.39f,mask))
                        throw new Exception("Camera intersects wall while orbiting: "+i);
                    checks++;
                }
                wall.GetComponent<Collider>().isTrigger=true;Physics.SyncTransforms();
                Vector3 clear=origin+Vector3.back*12;
                if(Mathf.Abs(BattleCamera.ClearDistance(origin,clear,.4f,mask)-12)>.001f)
                    throw new Exception("Camera must ignore trigger volumes");
                checks++;
                if(BattleCamera.ClearDistance(origin,origin,.4f,mask)!=0)
                    throw new Exception("Zero-length camera boom is invalid");
                checks++;
                Debug.Log("SANDBOX_CAMERA_CHECK: PASS; probes="+checks);
            }
            finally{UnityEngine.Object.DestroyImmediate(wall);}
        }
    }
}
