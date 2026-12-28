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
        WardenTracks[] wardenTracks=System.Array.Empty<WardenTracks>();
        WorkshopDrive[] drives;
        readonly RideSpring[] centers=new RideSpring[2];
        readonly float[] bend=new float[2];
        WhipAerial aerial;
        float drivePitch,driveRoll;
        Vector3 lastPosition,baseLocalPosition;
        float lastYaw,lastSpeed;
        readonly Vector3[] supportPoints=new Vector3[4];
        public float ForwardSpeed {get;private set;}
        public float TurnRate {get;private set;}
        public float LeftTravel {get;private set;}
        public float RightTravel {get;private set;}
        public Vector3 GroundNormal {get;private set;}=Vector3.up;
        internal float RideDeflection=>Mathf.Max(Mathf.Abs(pitchSpring.Position),Mathf.Abs(rollSpring.Position));
        public float Pitch=>visual?Mathf.DeltaAngle(0,visual.localEulerAngles.x):0;

        public void Configure(BattleTank owner,Transform body,Transform hull,Bounds dimensions,string hullName,bool workshop=false)
        {
            tank=owner;visual=body;baseLocalPosition=visual.localPosition;
            if(Application.isPlaying)aerial=new WhipAerial(hull,dimensions);
            if(workshop)
            {
                drives=new[]{new WorkshopDrive(hull,true),new WorkshopDrive(hull,false)};
                ResetMotion();
                return;
            }
            wardenTracks=body.GetComponentsInChildren<WardenTracks>();
            // One dynamic belt per side also replaces individual draw calls on desktop.
            foreach(var belt in wardenTracks)belt.Pack29();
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
        float suspensionTime,bodyStroke;
        LandingStroke landing;
        internal Vector3 LandingOffset=>transform.TransformVector(Vector3.up*bodyStroke);
        readonly float[] cornerHeight=new float[4];
        readonly bool[] supported=new bool[4];
        readonly RideSpring[] travel=new RideSpring[4];
        public void Recoil(Vector3 direction,float impulse)
        {
            var local=transform.InverseTransformDirection(direction);
            float kick=impulse*435*PilotControls.Motion/tank.Mass;
            if(impulse>.23f){
                // Compress the bogies opposite the barrel without changing shot direction.
                for(int i=0;i<4;i++){
                    float weight=(i<2?-local.x:local.x)+(i%2==0?-local.z:local.z);
                    travel[i].Velocity=Mathf.Clamp(travel[i].Velocity+weight*kick*.006f,-1.2f,1.2f);
                }
            }
            liftSpring.Velocity=Mathf.Max(-1.6f,liftSpring.Velocity-kick*.016f);
            pitchSpring.Velocity=Mathf.Clamp(pitchSpring.Velocity-local.z*kick,-100,100);
            rollSpring.Velocity=Mathf.Clamp(rollSpring.Velocity+local.x*kick,-100,100);
        }
        public void ResetMotion(){
            pitchSpring=rollSpring=liftSpring=default;
            landing=default;bodyStroke=0;
            System.Array.Clear(travel,0,4);
            if(trackRenderer)
            {
                block.SetVector("_CornerTravel",Vector4.zero);
                trackRenderer.SetPropertyBlock(block,1);
            }
            foreach(var belt in wardenTracks){belt.SetSuspension(0,0,1);belt.ResetFlex();}
            drivePitch=driveRoll=0;
            System.Array.Clear(centers,0,2);
            System.Array.Clear(bend,0,2);
            Drive(0,0);
            aerial?.Reset();
            tank.ResetWeaponMotion();
            suspensionTime=nextSuspension=0;
            GroundNormal=Vector3.up;
            if(visual){visual.localPosition=baseLocalPosition;visual.localRotation=Quaternion.identity;}
            lastPosition=transform.position;lastYaw=transform.eulerAngles.y;
            ForwardSpeed=lastSpeed=TurnRate=0;
        }
        bool restingWreck;
        float nextSuspension;
        void Drive(float distance,float turn)
        {
            foreach(var belt in wardenTracks)
            {
                // Walkers keep the aiming pivot but hide the complete belt assembly.
                if(!belt.gameObject.activeInHierarchy)continue;
                float offset=transform.InverseTransformPoint(belt.transform.position).x;
                belt.Move((distance-turn*offset)/Mathf.Max(.001f,belt.transform.lossyScale.z));
            }
            if(drives==null || !visual.gameObject.activeInHierarchy)return;
            for(int side=0;side<2;side++)
            {
                float rear=travel[2*side].Position-bodyStroke,front=travel[2*side+1].Position-bodyStroke;
                drives[side].Move(distance,turn,rear,
                    (rear+front)*.5f+bend[side],front,drivePitch,driveRoll);
            }
        }
        bool serverAttitude;
        internal float lift38;
        float serverRoll,serverNose,shownRoll,shownNose;
        internal void NetAttitude(float bank,float nose,bool snap)
        {
            serverAttitude=true;
            serverRoll=bank;serverNose=nose;
            if(snap){shownRoll=bank;shownNose=nose;}
        }
        void Pose38(float dt,float pitch,float bank,float offset)
        {
            float k=1-Mathf.Exp(-14*dt);
            shownRoll=Mathf.LerpAngle(shownRoll,serverRoll,k);
            shownNose=Mathf.Lerp(shownNose,serverNose,k);
            lift38=(1-Mathf.Cos(shownRoll*Mathf.Deg2Rad))*1.3f;
            visual.localPosition=baseLocalPosition+Vector3.up*(lift38+offset);
            visual.localRotation=Quaternion.Euler(pitch-shownNose,0,bank+shownRoll);
        }
        void LateUpdate()
        {
            if(!tank || !visual)return;
            if(tank.dead){if(!restingWreck)ResetMotion();restingWreck=true;return;}
            restingWreck=false;
            if(!tank.battle.Running&&!tank.networked)return;
            float dt=Mathf.Max(.001f,Time.deltaTime);
            Vector3 delta=transform.position-lastPosition;
            float turn=Mathf.DeltaAngle(lastYaw,transform.eulerAngles.y)*Mathf.Deg2Rad;
            float distance=RunningGear.ForwardArc(Vector3.Dot(delta,transform.right),Vector3.Dot(delta,transform.forward),turn);
            // Follow the surface arc on a grade, excluding vertical spawn corrections.
            float grade=Vector3.Dot(transform.forward,GroundNormal)/Mathf.Max(.65f,GroundNormal.y);
            float surfaceDistance=distance*Mathf.Sqrt(1+grade*grade);
            TurnRate=turn*Mathf.Rad2Deg/dt;
            ForwardSpeed=Mathf.Lerp(ForwardSpeed,distance/dt,1-Mathf.Exp(-12*dt));
            float offsetX=transform.right.x*1.25f;
            float slipL=1-tank.battle.GroundGrip(transform.position.x-offsetX);
            float slipR=1-tank.battle.GroundGrip(transform.position.x+offsetX);
            if(!tank.dead&&Mathf.Abs(distance)<1.5f){
                float torque=Mathf.Clamp01(Mathf.Abs(distance/dt-ForwardSpeed)*.3f+Mathf.Abs(turn)/dt*.4f);
                float l=(surfaceDistance+turn*1.25f)*slipL*torque;
                float r=(surfaceDistance-turn*1.25f)*slipR*torque;
                surfaceDistance+=(l+r)*.5f;turn+=(l-r)/2.5f;
            }
            LeftTravel=Mathf.Repeat(LeftTravel+surfaceDistance+turn*1.25f,32);
            RightTravel=Mathf.Repeat(RightTravel+surfaceDistance-turn*1.25f,32);

            if(trackRenderer&&trackRenderer.gameObject.activeInHierarchy){block.SetFloat("_LeftOffset",LeftTravel);block.SetFloat("_RightOffset",RightTravel);trackRenderer.SetPropertyBlock(block,1);}
            lastPosition=transform.position;lastYaw=transform.eulerAngles.y;
            suspensionTime+=dt;
            float threshold=PilotControls.Busy?18:PilotControls.Compact?28:55;
            bool distant=!tank.player && tank.battle.ViewDistanceSquared(transform.position)>threshold*threshold;
            if(serverAttitude && !visual.gameObject.activeInHierarchy){
                landing=default;bodyStroke=0;
                Pose38(dt,0,0,0);suspensionTime=0;
                return;
            }
            if(distant){
                if(Time.time<nextSuspension){Drive(surfaceDistance,turn);return;}
                nextSuspension=Time.time+(PilotControls.Busy?.16f:.08f);
            }

            dt=Mathf.Min(suspensionTime,.15f);suspensionTime=0;
            Vector3 surfaceNormal=Vector3.zero;float surfaceHeight=0;int hits=0;
            bool touching=false;
            for(int x=-1;x<=1;x+=2)for(int z=-1;z<=1;z+=2)
            {
                int corner=(x+1)+(z+1)/2;
                supported[corner]=false;
                Vector3 p=transform.TransformPoint(new Vector3(x*1.05f,0,z*1.55f));
                if(!Physics.Raycast(p+Vector3.up*2,Vector3.down,out var hit,4.5f,1<<SandboxBattle.WorldLayer) || hit.normal.y<.65f || Mathf.Abs(hit.point.y-transform.position.y)>1.4f)continue;
                supported[corner]=true;cornerHeight[corner]=hit.point.y-transform.position.y;
                touching|=cornerHeight[corner]>=-.23f;
                supportPoints[hits++]=hit.point;surfaceNormal+=hit.normal;surfaceHeight+=hit.point.y;
            }
            // Keep suspension supported when a single corner crosses a ramp edge.
            Vector3 normal=GroundNormal;float heave=visual.localPosition.y-baseLocalPosition.y-bodyStroke;
            float impact=0;
            if(distant || delta.sqrMagnitude>9 || PilotControls.Motion<=0 ||
                (serverAttitude && Mathf.Abs(Mathf.DeltaAngle(0,serverRoll))>45)){
                landing=default;bodyStroke=0;
            }else{
                float motion=Mathf.Clamp01(PilotControls.Motion);
                bodyStroke=landing.Step(delta.y,dt,touching,out impact)*motion;
                impact*=motion;
            }
            if(hits>=3)
            {
                normal=BattleMotion.SupportNormal(supportPoints,hits,surfaceNormal);
            }
            else if(hits>0)normal=surfaceNormal.normalized;
            if(hits>0)heave=Mathf.Clamp(surfaceHeight/hits-transform.position.y,-.18f,.24f);
            GroundNormal=Vector3.Slerp(GroundNormal,normal,1-Mathf.Exp(-8*dt));
            float acceleration=(ForwardSpeed-lastSpeed)/dt;lastSpeed=ForwardSpeed;
            float frequency=19/Mathf.Sqrt(tank.Mass);
            // Load the front bogies when slowing forward and the rear when backing up.
            bool braking=acceleration*ForwardSpeed<0;
            float transfer=braking?.235f*Mathf.Clamp(Mathf.Sqrt(tank.Mass),.9f,1.42f):.14f;
            float pitch=pitchSpring.Step(Mathf.Clamp(-acceleration*transfer,-3.8f,3.8f)*PilotControls.Motion,frequency,dt);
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
            for(int side=0;side<2;side++)
            {
                float target=0;
                if(wardenTracks.Length==0 && (tank.player || BrowserGraphics.Level>0 && !distant) && hits>0)
                {
                    Vector3 point=new Vector3(side==0?-1.05f:1.05f,0,0);
                    Vector3 start=transform.TransformPoint(point)+Vector3.up*2;
                    if(Physics.Raycast(start,Vector3.down,out var hit,4.5f,1<<SandboxBattle.WorldLayer)
                        && hit.normal.y>=.65f && Mathf.Abs(hit.point.y-transform.position.y)<=1.4f)
                    {
                        float plane=heave+(slope*point).y;
                        float ends=(travel[2*side].Position+travel[2*side+1].Position)*.5f;
                        target=Mathf.Clamp(hit.point.y-transform.position.y-plane-ends,-.075f,.085f);
                    }
                }
                bend[side]=centers[side].Step(target,frequency*1.7f,dt);
            }
            drivePitch=pitch;driveRoll=roll;
            aerial?.Update(dt,acceleration,ForwardSpeed*TurnRate*Mathf.Deg2Rad,pitch,roll);
            foreach(var belt in wardenTracks)
            {
                if(!belt.gameObject.activeInHierarchy)continue;
                int i=belt.left?0:2;
                float rear=travel[i].Position,front=travel[i+1].Position;
                belt.Follow(transform,slope,heave,rear,front,frequency*1.7f,dt,
                    hits>0 && (tank.player || !distant && BrowserGraphics.Level>0),bend[i/2],impact);
                belt.SetSuspension(pitch,roll,1-Mathf.Exp(-18*dt),(front+rear)*.5f,
                    Mathf.Atan2(rear-front,3.1f)*Mathf.Rad2Deg,bodyStroke);
            }
            Drive(surfaceDistance,turn);
            if(trackRenderer)
            {
                block.SetVector("_CornerTravel",new Vector4(travel[0].Position,travel[1].Position,
                    travel[2].Position,travel[3].Position)-Vector4.one*bodyStroke);
                trackRenderer.SetPropertyBlock(block,1);
            }
            float bodyHeight=Mathf.Clamp(heave,-.2f,.26f)+bodyStroke;
            if(serverAttitude){Pose38(dt,pitch,roll,bodyHeight);return;}
            visual.localRotation=slope*Quaternion.Euler(pitch,0,roll);
            visual.localPosition=baseLocalPosition+Vector3.up*bodyHeight;
        }
        void OnDestroy(){aerial?.Dispose();if(trackMesh)Destroy(trackMesh);if(trackMaterial)Destroy(trackMaterial);}
    }
}
