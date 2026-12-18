using UnityEngine;
using System.Collections.Generic;

namespace TankiIntegration
{
    // Workshop meshes store their vertices in hull coordinates, including wheel hubs.
    internal sealed class WorkshopDrive
    {
        sealed class Wheel
        {
            public Transform part;
            public Vector3 center;
            public float radius,angle;
        }
        readonly List<Wheel> wheels=new List<Wheel>();
        readonly MaterialPropertyBlock block=new MaterialPropertyBlock();
        readonly Renderer belt;
        readonly Transform hull;
        readonly float lateralOffset;
        float beltTravel;
        readonly int travel=Shader.PropertyToID("_Travel"),stroke=Shader.PropertyToID("_Stroke");

        public WorkshopDrive(Transform root,bool left)
        {
            hull=root;

            string prefix=left?"lwheel_":"rwheel_";
            foreach(Transform child in root)
            {
                if(child.name==(left?"Left belt":"Right belt"))belt=child.GetComponent<Renderer>();
                if(!child.name.StartsWith(prefix,System.StringComparison.Ordinal))continue;
                var mesh=child.GetComponent<MeshFilter>();
                if(!mesh || !mesh.sharedMesh)continue;
                var b=mesh.sharedMesh.bounds;
                wheels.Add(new Wheel{part=child,center=b.center,radius=b.extents.y});
            }
            if(belt)lateralOffset=belt.GetComponent<MeshFilter>().sharedMesh.bounds.center.x*hull.lossyScale.x;
        }

        public void Move(float distance,float turn,float rear,float middle,float front,float pitch,float roll)
        {
            if(!belt && wheels.Count==0)return;
            float scale=Mathf.Max(.001f,hull.lossyScale.y);
            // Match the chassis pitch and roll compensation of the articulated tracks.
            float lift=-lateralOffset*roll*Mathf.Deg2Rad;
            float tilt=1.55f*pitch*Mathf.Deg2Rad;
            rear=(rear+lift-tilt)/scale;
            middle=(middle+lift)/scale;
            front=(front+lift+tilt)/scale;
            float invLength=scale/1.55f;
            if(belt)
            {
                belt.GetPropertyBlock(block);
                beltTravel=Mathf.Repeat(beltTravel+distance-turn*lateralOffset,32);
                block.SetFloat(travel,beltTravel*.5f);
                block.SetVector(stroke,new Vector4(rear,middle,front,invLength));
                belt.SetPropertyBlock(block);
            }
            foreach(var w in wheels)
            {
                w.angle=Mathf.Repeat(w.angle+RunningGear.Degrees(distance-turn*lateralOffset,w.radius*scale),360);
                var rotation=Quaternion.AngleAxis(w.angle,Vector3.right);
                float height=RunningGear.Stroke(rear,middle,front,w.center.z*invLength);
                w.part.localRotation=rotation;
                w.part.localPosition=w.center-rotation*w.center+Vector3.up*height;
            }
        }
    }
}
