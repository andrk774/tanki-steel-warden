using System.Linq;
using UnityEngine;

namespace TankiIntegration
{
    // Visual suspension and real left/right belt geometry; shared imported assets stay unchanged.
    [DefaultExecutionOrder(100)]
    public sealed class BattleChassis : MonoBehaviour
    {
        [System.Serializable] class TrackRange { public int start,count,vertices; }
        BattleTank tank;
        Transform visual;
        Mesh trackMesh;
        Material trackMaterial;
        Renderer trackRenderer;
        MaterialPropertyBlock block;
        WardenTracks[] wardenTracks;
        Renderer leftBelt,rightBelt;
        Vector3 lastPosition,baseLocalPosition;
        float lastYaw,lastSpeed;
        readonly Vector3[] supportPoints=new Vector3[4];
        public float ForwardSpeed {get;private set;}
        public float TurnRate {get;private set;}
        public float LeftTravel {get;private set;}
        public float RightTravel {get;private set;}
        public Vector3 GroundNormal {get;private set;}=Vector3.up;
        public float Pitch=>visual?Mathf.DeltaAngle(0,visual.localEulerAngles.x):0;

        public void Configure(BattleTank owner,Transform body,string hullName,bool workshop=false)
        {
            tank=owner;visual=body;baseLocalPosition=visual.localPosition;
            if(workshop)
            {
                block=new MaterialPropertyBlock();
                foreach(var renderer in body.GetComponentsInChildren<Renderer>())
                {
                    if(renderer.name=="Left belt")leftBelt=renderer;
                    if(renderer.name=="Right belt")rightBelt=renderer;
                }
                ResetMotion();
                return;
            }
            wardenTracks=body.GetComponentsInChildren<WardenTracks>();
            if(wardenTracks.Length>0){ResetMotion();return;}
            var data=Resources.Load<TextAsset>("TrackGeometry/"+hullName);
            if(!data)throw new System.InvalidOperationException("Track geometry missing for "+hullName);
            var range=JsonUtility.FromJson<TrackRange>(data.text);
            var mf=body.GetComponentsInChildren<MeshFilter>().First(m=>m.sharedMesh.vertexCount==range.vertices);
            var original=mf.sharedMesh;var indices=original.triangles;
            if(range.start+range.count>indices.Length)throw new System.InvalidOperationException("Invalid track geometry range");
            trackMesh=Instantiate(original);trackMesh.name=hullName+" animated belts";trackMesh.subMeshCount=2;
            trackMesh.SetTriangles(indices.Take(range.start).Concat(indices.Skip(range.start+range.count)).ToArray(),0);
            trackMesh.SetTriangles(indices.Skip(range.start).Take(range.count).ToArray(),1);mf.sharedMesh=trackMesh;
            trackRenderer=mf.GetComponent<Renderer>();trackMaterial=new Material(Resources.Load<Shader>("BattleTracks"));
            trackRenderer.sharedMaterials=new[]{trackRenderer.sharedMaterial,trackMaterial};block=new MaterialPropertyBlock();
            block.SetMatrix("_TrackToHull",transform.worldToLocalMatrix*trackRenderer.transform.localToWorldMatrix);
            ResetMotion();Debug.Log("SANDBOX_TRACKS: "+hullName+"; triangles="+range.count/3);
        }
        RideSpring pitchSpring,rollSpring,liftSpring;
        float suspensionTime;
        readonly float[] cornerHeight=new float[4];
        readonly bool[] supported=new bool[4];
        readonly RideSpring[] travel=new RideSpring[4];
        public void Recoil(Vector3 direction,float impulse)
        {
            var local=transform.InverseTransformDirection(direction);
            float kick=impulse*360*PilotControls.Motion/tank.Mass;
            liftSpring.Velocity=Mathf.Max(-1.6f,liftSpring.Velocity-kick*.016f);
            pitchSpring.Velocity=Mathf.Clamp(pitchSpring.Velocity-local.z*kick,-100,100);
            rollSpring.Velocity=Mathf.Clamp(rollSpring.Velocity+local.x*kick,-100,100);
        }
        public void ResetMotion(){
            pitchSpring=rollSpring=liftSpring=default;
            System.Array.Clear(travel,0,4);
            if(trackRenderer)
            {
                block.SetVector("_CornerTravel",Vector4.zero);
                trackRenderer.SetPropertyBlock(block,1);
            }
            if(wardenTracks!=null)foreach(var belt in wardenTracks)belt.SetSuspension(0,0,1);
            suspensionTime=nextSuspension=0;
            GroundNormal=Vector3.up;
            if(visual){visual.localPosition=baseLocalPosition;visual.localRotation=Quaternion.identity;}
            lastPosition=transform.position;lastYaw=transform.eulerAngles.y;
            ForwardSpeed=lastSpeed=TurnRate=0;
        }
        bool restingWreck;
        float nextSuspension;
        void Travel(Renderer belt,float offset)
        {
            if(!belt)return;
            belt.GetPropertyBlock(block);
            block.SetFloat("_Travel",offset*.5f);
            belt.SetPropertyBlock(block);
        }
        void LateUpdate()
        {
            if(!tank || !visual)return;
            if(tank.dead){if(!restingWreck)ResetMotion();restingWreck=true;return;}
            restingWreck=false;
            if(!tank.battle.Running&&!tank.networked)return;
            float dt=Mathf.Max(.001f,Time.deltaTime);
            Vector3 delta=transform.position-lastPosition;
            float distance=Vector3.Dot(delta,transform.forward);
            float turn=Mathf.DeltaAngle(lastYaw,transform.eulerAngles.y)*Mathf.Deg2Rad;
            TurnRate=turn*Mathf.Rad2Deg/dt;
            ForwardSpeed=Mathf.Lerp(ForwardSpeed,distance/dt,1-Mathf.Exp(-12*dt));
            LeftTravel=Mathf.Repeat(LeftTravel+distance+turn*1.25f,32);
            RightTravel=Mathf.Repeat(RightTravel+distance-turn*1.25f,32);
            Travel(leftBelt,LeftTravel);Travel(rightBelt,RightTravel);
            if(wardenTracks!=null && wardenTracks.Length>0){foreach(var belt in wardenTracks)belt.Move((distance+(belt.left?turn:-turn)*1.25f)/Mathf.Max(.001f,belt.transform.lossyScale.z));}
            else if(trackRenderer){block.SetFloat("_LeftOffset",LeftTravel);block.SetFloat("_RightOffset",RightTravel);trackRenderer.SetPropertyBlock(block,1);}
            lastPosition=transform.position;lastYaw=transform.eulerAngles.y;
            suspensionTime+=dt;
            if(!tank.player&&tank.battle.playerTank&&(transform.position-tank.battle.playerTank.transform.position).sqrMagnitude>55*55){
                if(Time.time<nextSuspension)return;
                nextSuspension=Time.time+.08f;
            }

            dt=Mathf.Min(suspensionTime,.15f);suspensionTime=0;
            Vector3 surfaceNormal=Vector3.zero;float surfaceHeight=0;int hits=0;
            for(int x=-1;x<=1;x+=2)for(int z=-1;z<=1;z+=2)
            {
                int corner=(x+1)+(z+1)/2;
                supported[corner]=false;
                Vector3 p=transform.TransformPoint(new Vector3(x*1.05f,0,z*1.55f));
                if(!Physics.Raycast(p+Vector3.up*2,Vector3.down,out var hit,4.5f,1<<SandboxBattle.WorldLayer) || hit.normal.y<.65f || Mathf.Abs(hit.point.y-transform.position.y)>1.4f)continue;
                supported[corner]=true;cornerHeight[corner]=hit.point.y-transform.position.y;
                supportPoints[hits++]=hit.point;surfaceNormal+=hit.normal;surfaceHeight+=hit.point.y;
            }
            // Keep suspension supported when a single corner crosses a ramp edge.
            Vector3 normal=GroundNormal;float heave=visual.localPosition.y-baseLocalPosition.y;
            if(hits>=3)
            {
                normal=BattleMotion.SupportNormal(supportPoints,hits,surfaceNormal);
            }
            else if(hits>0)normal=surfaceNormal.normalized;
            if(hits>0)heave=Mathf.Clamp(surfaceHeight/hits-transform.position.y,-.18f,.24f);
            GroundNormal=Vector3.Slerp(GroundNormal,normal,1-Mathf.Exp(-8*dt));
            float acceleration=(ForwardSpeed-lastSpeed)/dt;lastSpeed=ForwardSpeed;
            float frequency=19/Mathf.Sqrt(tank.Mass);
            float pitch=pitchSpring.Step(Mathf.Clamp(-acceleration*.14f,-2.5f,2.5f),frequency,dt);
            float roll=rollSpring.Step(Mathf.Clamp(-TurnRate*Mathf.Deg2Rad*ForwardSpeed*.12f,-2,2),frequency,dt);
            heave=liftSpring.Step(heave,frequency*1.25f,dt);
            var slope=Quaternion.FromToRotation(Vector3.up,transform.InverseTransformDirection(GroundNormal));
            // Resolve only the remaining height after the body has followed the slope.
            for(int i=0;i<4;i++)
            {
                float plane=heave+(slope*new Vector3(i<2?-1.05f:1.05f,0,i%2==0?-1.55f:1.55f)).y;
                float residual=supported[i]?cornerHeight[i]-plane:(hits>0?-.09f:0);
                travel[i].Step(Mathf.Clamp(residual,-.13f,.13f),frequency*1.6f,dt);
            }
            foreach(var belt in wardenTracks)
            {
                int i=belt.left?0:2;
                float rear=travel[i].Position,front=travel[i+1].Position;
                belt.SetSuspension(pitch,roll,1-Mathf.Exp(-18*dt),(front+rear)*.5f,
                    Mathf.Atan2(rear-front,3.1f)*Mathf.Rad2Deg);
            }
            if(trackRenderer)
            {
                block.SetVector("_CornerTravel",new Vector4(travel[0].Position,travel[1].Position,
                    travel[2].Position,travel[3].Position));
                trackRenderer.SetPropertyBlock(block,1);
            }
            visual.localRotation=slope*Quaternion.Euler(pitch,0,roll);
            visual.localPosition=baseLocalPosition+Vector3.up*Mathf.Clamp(heave,-.2f,.26f);
        }
        void OnDestroy(){if(trackMesh)Destroy(trackMesh);if(trackMaterial)Destroy(trackMaterial);}
    }
}
