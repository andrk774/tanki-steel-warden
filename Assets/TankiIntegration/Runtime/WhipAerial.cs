using UnityEngine;

namespace TankiIntegration
{
    // Three spring-driven sections, anchored to the rear deck in hull space.
    internal sealed class WhipAerial
    {
        readonly LineRenderer line;
        readonly Material material;
        readonly RideSpring[] pitch=new RideSpring[3],roll=new RideSpring[3];
        readonly float length;

        public WhipAerial(Transform hull,Bounds box)
        {
            var socket=new GameObject("Flexible aerial").transform;
            socket.SetParent(hull,false);
            socket.localPosition=box.center+Vector3.Scale(box.extents,new Vector3(-.52f,0,-.65f));
            line=socket.gameObject.AddComponent<LineRenderer>();
            line.useWorldSpace=false;
            line.sharedMaterial=material=new Material(Shader.Find("Sprites/Default"));
            line.startColor=new Color(.16f,.19f,.21f);line.endColor=new Color(.4f,.43f,.45f);
            line.startWidth=.034f;line.endWidth=.012f;
            line.positionCount=4;
            length=(box.extents.y+1.05f/hull.lossyScale.y)/3;
        }
        public void Dispose(){if(material)Object.Destroy(material);}
        public void Reset()
        {
            System.Array.Clear(pitch,0,3);System.Array.Clear(roll,0,3);
            Update(0,0,0,0,0);
        }
        public void Update(float dt,float acceleration,float lateral,float bodyPitch,float bodyRoll)
        {
            float x=Mathf.Clamp(-acceleration*.24f-bodyPitch,-10,10)*PilotControls.Motion;
            float z=Mathf.Clamp(lateral*.35f-bodyRoll,-10,10)*PilotControls.Motion;
            Vector3 p=Vector3.zero;
            line.SetPosition(0,p);
            for(int i=0;i<3;i++)
            {
                float frequency=24-i*5;
                x=pitch[i].Step(x,frequency,dt);
                z=roll[i].Step(z,frequency,dt);
                p+=Quaternion.Euler(x*(i+.4f),0,z*(i+.4f))*Vector3.up*length;
                line.SetPosition(i+1,p);
            }
        }
    }
}
