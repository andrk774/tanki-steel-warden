using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Piece = TankiIntegration.TitanForge.Piece;

namespace TankiIntegration
{
    // The existing weapon, shot origin, suspension and physical hull remain authoritative.
    [DefaultExecutionOrder(220)]
    internal sealed class TitanRig : MonoBehaviour
    {
        BattleTank tank;
        Transform visual,baseFrame,body,legs,drone,beam;
        MeshFilter plate,crown;
        Transform pivot;
        WardenStyle style38;
        static Material alloy;
        internal static Material Alloy
        {
            get{
                if(alloy)return alloy;
                var shader=Resources.Load<Shader>("TitanAlloy");
                if(!shader||!shader.isSupported)return BorealTrim.Coachwork;
                alloy=new Material(shader){name="Titan alloy",hideFlags=HideFlags.HideAndDontSave};
                alloy.SetTexture("_Steel",Resources.Load<Texture2D>("BorealSteel"));
                return alloy;
            }
        }
        readonly Transform[] thigh=new Transform[2],shin=new Transform[2],foot=new Transform[2];
        readonly List<GameObject> hidden=new List<GameObject>();
        readonly List<Renderer> panels=new List<Renderer>(),hiddenShells=new List<Renderer>();
        MaterialPropertyBlock portrait38;
        MaterialPropertyBlock paint;
        // The dedicated v40 arena supplies motion without a NavMesh or tank suspension.
        // Raycasts, movement and damage remain the responsibility of the caller.
        readonly Transform[] sleeve=new Transform[2],rod=new Transform[2];
        readonly MeshFilter[] shinMesh=new MeshFilter[2];
        bool walker,far,repairing,arena,hydraulics;
        bool breached,disarmed,limping;
        float forward40,turn40;
        int team=-1;
        static int cameraFrame=-1;
        static Camera arenaCamera;
        static Vector3 eye40;
        float phase,weight,seed,rideHeight;
        int condition=-1;
        static Vector3 V(float x,float y,float z)=>new Vector3(x,y,z);

        internal static void Sync(BattleTank tank,int rig,float repair)
        {
            tank.TryGetComponent<TitanRig>(out var unit);
            if(rig!=1 && rig!=2){
                if(unit)unit.Clear();
                return;
            }
            if(!unit)unit=tank.gameObject.AddComponent<TitanRig>();
            if(!unit.baseFrame || unit.walker!=(rig==1)){
                unit.Clear();
                unit.Build(tank,rig==1);
            }
            unit.repairing=repair>0 && !tank.dead;
            unit.Wear();
        }

        internal static void Stride(BattleTank tank,float velocity,float turnDeg)
        {
            if(tank&&tank.TryGetComponent<TitanRig>(out var unit)){
                unit.forward40=velocity;
                unit.turn40=turnDeg;
            }
        }

        internal static Vector3 RocketPort(BattleTank tank,int index)
        {
            if(!tank||!tank.turret)return tank?tank.transform.position:Vector3.zero;
            if(tank.TryGetComponent<TitanRig>(out var unit)&&unit.walker&&unit.baseFrame&&unit.pivot){
                // Imported pivots can be centimetre-scaled. Port centres are in metres.
                Vector3 offset=unit.body.localPosition;
                offset.y*=.6f;
                return unit.pivot.position+unit.baseFrame.TransformVector(offset)+unit.pivot.rotation*TitanForge.Port(index);
            }
            return tank.Muzzle;
        }

        internal static void Damage(BattleTank tank,bool armourBroken,bool launcherBroken,bool legsBroken)
        {
            if(!tank||!tank.TryGetComponent<TitanRig>(out var unit)||!unit.walker||!unit.baseFrame)return;
            if(unit.breached==armourBroken&&unit.disarmed==launcherBroken&&unit.limping==legsBroken)return;
            unit.breached=armourBroken;
            unit.disarmed=launcherBroken;
            unit.limping=legsBroken;
            unit.FitPanels();
        }

        Piece Head()
        {
            if(far)return disarmed?Piece.CrownFarWreck:Piece.CrownFar;
            if(arena)return disarmed?Piece.CrownGunWreck:Piece.CrownGun;
            return disarmed?Piece.CrownWreck:Piece.Crown;
        }

        // Swap cached meshes only when the damage state or distance tier changes.
        // The live weapon transform and skin property blocks survive each swap.
        void FitPanels()
        {
            if(!walker){
                plate.sharedMesh=TitanForge.Cast(far?Piece.HeavyFar:Piece.Heavy);
                crown.gameObject.SetActive(far);
                return;
            }
            var intact=far?Piece.WalkerFar:Piece.Walker;
            var open=far?Piece.WalkerFarBreach:Piece.WalkerBreach;
            plate.sharedMesh=TitanForge.Cast(breached?open:intact);
            crown.sharedMesh=TitanForge.Cast(Head());
            if(!far)shinMesh[0].sharedMesh=TitanForge.Cast(limping?Piece.ExposedShin:Piece.Shin);
            legs.gameObject.SetActive(!far);
        }

        void Clear()
        {
            if(far && visual)visual.gameObject.SetActive(true);
            if(baseFrame){baseFrame.gameObject.SetActive(false);Destroy(baseFrame.gameObject);}
            foreach(var obj in hidden)if(obj)obj.SetActive(true);
            foreach(var shell in hiddenShells)if(shell)shell.enabled=true;
            hiddenShells.Clear();hidden.Clear();panels.Clear();
            baseFrame=null;far=false;team=condition=-1;phase=weight=0;
            breached=disarmed=limping=hydraulics=false;
            forward40=turn40=0;
            enabled=false;
        }

        Transform Part(Transform parent,Piece kind,bool shadow=false)
        {
            var o=new GameObject(kind.ToString(),typeof(MeshFilter),typeof(MeshRenderer));
            o.transform.SetParent(parent,false);
            o.GetComponent<MeshFilter>().sharedMesh=TitanForge.Cast(kind);
            var surface=o.GetComponent<MeshRenderer>();
            surface.sharedMaterial=Alloy;
            surface.lightProbeUsage=LightProbeUsage.Off;
            surface.reflectionProbeUsage=ReflectionProbeUsage.Off;
            surface.shadowCastingMode=shadow?ShadowCastingMode.On:ShadowCastingMode.Off;
            if(kind==Piece.Drone||kind==Piece.Ray){
                paint.Clear();paint.SetFloat("_Series",1);
                paint.SetColor("_FinishColor",new Color(.86f,.87f,.78f));
                paint.SetColor("_StripeColor",new Color(1,.19f,.04f));
                paint.SetColor("_LensColor",new Color(.08f,1,.61f));
                surface.SetPropertyBlock(paint);
            }else panels.Add(surface);
            return o.transform;
        }

        void Build(BattleTank owner,bool biped)
        {
            if(paint==null){paint=new MaterialPropertyBlock();portrait38=new MaterialPropertyBlock();}
            tank=owner;walker=biped;arena=!owner.battle&&biped;enabled=true;
            visual=transform.Find("Detailed tank");
            pivot=tank.TitanTop;
            if(walker){
                // Leave both the aiming transform and any separate workshop gun alive.
                var gun=tank.TitanTop;
                for(Transform branch=gun;branch && branch!=visual;branch=branch.parent){
                    var parent=branch.parent;
                    if(!parent || parent==transform)break;
                    if(parent.TryGetComponent<Renderer>(out var shell) && shell.enabled){
                        hiddenShells.Add(shell);shell.enabled=false;
                    }
                    foreach(Transform sibling in parent){
                        if(sibling==branch || sibling==tank.turret || !sibling.gameObject.activeSelf)continue;
                        hidden.Add(sibling.gameObject);
                        sibling.gameObject.SetActive(false);
                    }
                }
            }
            seed=Mathf.Repeat(GetInstanceID()*.1783f,6.28f);
            baseFrame=new GameObject(walker?"Titan walker":"Titan siege armour").transform;
            baseFrame.SetParent(transform,false);
            body=Part(baseFrame,walker?Piece.Walker:Piece.Heavy,true);
            plate=body.GetComponent<MeshFilter>();
            rideHeight=walker?Mathf.Clamp(transform.InverseTransformPoint(tank.turret.position).y/1.51f,.9f,1.15f):1;
            body.localScale=V(1,rideHeight,1);
            // A sibling of the visual hull keeps imported centimetre-scale pivots
            // from changing the dimensions of the rotating armour.
            crown=Part(baseFrame,walker?Head():Piece.TurretFar,walker).GetComponent<MeshFilter>();
            if(pivot)crown.transform.SetPositionAndRotation(pivot.position,pivot.rotation);
            if(!walker)crown.gameObject.SetActive(false);
            if(walker){
                // Only the controlled machine gets separate moving shock absorbers.
                // Other walkers have guide rods moulded into the shared leg meshes.
                hydraulics=tank.player;
                legs=new GameObject("Articulated chassis").transform;legs.SetParent(baseFrame,false);
                for(int i=0;i<2;i++){
                    thigh[i]=Part(legs,Piece.Thigh);
                    shin[i]=Part(legs,Piece.Shin,tank.player);
                    shinMesh[i]=shin[i].GetComponent<MeshFilter>();
                    foot[i]=Part(legs,Piece.Foot);
                    if(hydraulics){
                        sleeve[i]=Part(legs,Piece.Strut);
                        rod[i]=Part(legs,Piece.Jack);
                    }
                }
            }
            if(arena)return;
            drone=Part(baseFrame,Piece.Drone);
            beam=Part(baseFrame,Piece.Ray);
            beam.gameObject.SetActive(false);
        }

        void Wear()
        {
            int step=tank.dead?9:Mathf.RoundToInt(8*Mathf.Clamp01(1-tank.health/Mathf.Max(1,tank.maxHealth)));
            if(condition==step && style38==tank.Finish && team==tank.team)return;
            team=tank.team;
            style38=tank.Finish;
            condition=step;
            paint.Clear();paint.SetFloat("_Series",1);
            paint.SetColor("_FinishColor",walker?new Color(.32f,.445f,.525f):new Color(.29f,.35f,.27f));
            paint.SetColor("_StripeColor",walker?new Color(1,.45f,.069f):new Color(.89f,.73f,.38f));
            paint.SetColor("_LensColor",tank.team==0?new Color(.12f,.87f,1):new Color(1,.12f,.04f));
            if(arena){
                bool blue=team==0;
                paint.SetColor("_FinishColor",blue?new Color(.12f,.44f,.77f):new Color(.89f,.185f,.098f));
                paint.SetColor("_StripeColor",blue?new Color(.96f,.835f,.39f):new Color(1,.814f,.609f));
                paint.SetColor("_LensColor",blue?new Color(.113f,.942f,1):new Color(1,.313f,.059f));
            }
            paint.SetFloat("_BattleWear",Mathf.Min(8,step)*.125f);
            paint.SetFloat("_Wreck",tank.dead?1:0);
            foreach(var part in panels){
                bool top=part.transform==crown.transform;
                if(style38!=null&&(top?style38.tower:style38.body)>0){
                    var own=portrait38;
                    own.Clear();style38.Apply(part,top,own);
                    own.SetFloat("_BattleWear",Mathf.Min(8,step)*.125f);
                    own.SetFloat("_Wreck",tank.dead?1:0);
                    part.SetPropertyBlock(own);
                }else part.SetPropertyBlock(paint);
            }
        }

        bool Distant()
        {
            if(tank.player)return false;
            float limit=(PilotControls.Busy?12:PilotControls.Compact||BrowserGraphics.Level==0?18:arena?27:42)+(far?-2:2);
            if(!arena)return tank.battle.ViewDistanceSquared(transform.position)>limit*limit;
            if(cameraFrame!=Time.frameCount){
                cameraFrame=Time.frameCount;
                if(!arenaCamera||!arenaCamera.isActiveAndEnabled)arenaCamera=Camera.main;
                if(arenaCamera)eye40=arenaCamera.transform.position;
            }
            return arenaCamera&&(transform.position-eye40).sqrMagnitude>limit*limit;
        }

        void LateUpdate()
        {
            if(!baseFrame||!tank||(!arena&&!tank.battle)||!visual)return;
            bool distant=Distant();
            if(far!=distant){
                far=distant;
                // The v40 aim pivot stays active at all distances.
                if(!arena)visual.gameObject.SetActive(!far);
                FitPanels();
            }
            if(!arena){
                baseFrame.localRotation=visual.localRotation;
                baseFrame.localPosition=Vector3.up*(tank.chassis?tank.chassis.lift38:0f);
            }
            if(walker&&!far)Walk();
            else if(walker&&arena&&!tank.dead){
                // Two draws for distant machines. No IK, but carry the gait cadence
                // through the distance change so the first visible step is continuous.
                float pace=Mathf.Max(Mathf.Abs(forward40),Mathf.Abs(turn40)*Mathf.Deg2Rad);
                phase=Mathf.Repeat(phase+Mathf.Min(3.35f,pace/2.54f)*Time.deltaTime,1);
                float sway=Mathf.Clamp01(pace)*Mathf.Sin(phase*Mathf.PI*2);
                body.localPosition=V(.071f*sway,0,0);
                body.localRotation=Quaternion.Euler(0,-3.3f*sway,-2.5f*sway);
            }else {body.localPosition=Vector3.zero;body.localRotation=Quaternion.identity;}
            if((walker||far)&&pivot){
                // Honour recoil and the ejected turret on destruction.
                Vector3 sway=body.localPosition;
                if(walker&&!far&&!tank.dead)sway.y*=.6f;
                crown.transform.SetPositionAndRotation(pivot.position+baseFrame.TransformVector(sway),pivot.rotation);
            }
            if(arena)return;
            bool show=!tank.dead && (!far || repairing);
            if(drone.gameObject.activeSelf!=show)drone.gameObject.SetActive(show);
            if(beam.gameObject.activeSelf!=(show&&repairing))beam.gameObject.SetActive(show&&repairing);
            if(!show)return;
            float t=Time.time+seed;
            drone.localPosition=V((walker?2.13f:1.57f)+.19f*Mathf.Cos(t),(walker?3.65f:3.06f)+.15f*Mathf.Sin(t*2.6f),
                (walker?-1.69f:-1.32f)+.24f*Mathf.Sin(t));
            drone.localRotation=Quaternion.Euler(6*Mathf.Sin(t),-18+9*Mathf.Cos(t),7*Mathf.Cos(t*2));
            if(repairing){
                Vector3 from=drone.localPosition-Vector3.up*.09f;
                Vector3 point=V(1.04f+.16f*Mathf.Sin(t*9),walker?1.29f:1.43f,-.91f+.32f*Mathf.Cos(t*7));
                Link(beam,from,point);
            }
        }

        internal static void Link(Transform bone,Vector3 from,Vector3 to)
        {
            Vector3 axis=to-from;
            bone.localPosition=from;
            bone.localRotation=Quaternion.FromToRotation(Vector3.up,axis);
            bone.localScale=V(1,axis.magnitude,1);
        }

        void Walk()
        {
            float velocity=arena?forward40:tank.chassis.ForwardSpeed;
            float turn=(arena?turn40:tank.chassis.TurnRate)*Mathf.Deg2Rad;
            float stride=Mathf.Max(Mathf.Abs(velocity),Mathf.Abs(turn));
            weight=Mathf.MoveTowards(weight,tank.dead?0:Mathf.Clamp01(stride*1.55f),Time.deltaTime*5);
            // Alternating stance and swing. A foot travels opposite to the chassis
            // in stance. A smooth arch clears the deck as the other foot takes load.
            if(!tank.dead)phase=Mathf.Repeat(phase+Mathf.Min(3.35f,stride/2.54f)*Time.deltaTime,1);
            float bob=-.064f*Mathf.Abs(Mathf.Sin(phase*Mathf.PI*2))*weight;
            float transfer=Mathf.Sin(phase*2*Mathf.PI)*weight;
            if(limping)bob-=.095f*(1+transfer*.45f);
            body.localPosition=V(.071f*transfer,bob,0);
            body.localRotation=Quaternion.Euler(1.8f*weight,-3.3f*transfer,(limping?5:0)-2.5f*transfer);
            for(int i=0;i<2;i++){
                float s=i*2-1,f=Mathf.Repeat(phase+i*.5f,1);
                float direction=Mathf.Clamp((velocity-turn*s)/Mathf.Max(1,stride),-1,1);
                float arc=f<.5f?0:Mathf.Sin((f-.5f)*Mathf.PI*2);
                float reach=f<.5f?1-4*f:-Mathf.Cos((f-.5f)*Mathf.PI*2);
                if(limping&&i==0)arc*=.5f;
                Vector3 toe=V(s*1.015f,.285f*arc*arc*weight,reach*.625f*weight*direction-.12f+s*.14f*(1-weight));
                Vector3 hip=V(s*.97f,rideHeight*1.17f,-.13f)+body.localPosition;
                Vector3 ankle=toe+Vector3.up*.2f;
                Vector3 axis=ankle-hip;
                // Solve equal length links, with the knees folding backwards.
                float bend=Mathf.Sqrt(Mathf.Max(0,.77f*.77f-axis.sqrMagnitude*.25f));
                Vector3 knee=(hip+ankle)*.5f+Vector3.ProjectOnPlane(Vector3.back,axis).normalized*bend;
                Link(thigh[i],hip,knee);Link(shin[i],knee,ankle);
                if(hydraulics){
                    // Anchor each piston outside the knee, between the hip spindle and
                    // ankle trunnion. The sleeve length stays fixed as the rod retracts.
                    Vector3 top=hip+Vector3.right*(s*.423f);
                    Vector3 bottom=ankle+Vector3.right*(s*.341f);
                    Vector3 line=bottom-top;
                    Vector3 join=top+line.normalized*Mathf.Min(.431f,line.magnitude*.85f);
                    Link(sleeve[i],top,join);
                    Link(rod[i],join,bottom);
                }
                foot[i].localPosition=toe;
                foot[i].localRotation=Quaternion.Euler(arc*weight*direction*12,s*6,0);
            }
        }
    }
}
