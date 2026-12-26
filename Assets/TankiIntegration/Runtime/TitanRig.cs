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
        readonly MaterialPropertyBlock portrait38=new MaterialPropertyBlock();
        readonly MaterialPropertyBlock paint=new MaterialPropertyBlock();
        bool walker,far,repairing;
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

        void Clear()
        {
            if(far && visual)visual.gameObject.SetActive(true);
            if(baseFrame){baseFrame.gameObject.SetActive(false);Destroy(baseFrame.gameObject);}
            foreach(var obj in hidden)if(obj)obj.SetActive(true);
            foreach(var shell in hiddenShells)if(shell)shell.enabled=true;
            hiddenShells.Clear();hidden.Clear();panels.Clear();
            baseFrame=null;far=false;condition=-1;phase=weight=0;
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
            tank=owner;walker=biped;enabled=true;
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
            style38=tank.player?WardenStyle.Active.ForParts(tank.hullName,tank.weaponName):null;
            body=Part(baseFrame,walker?Piece.Walker:Piece.Heavy,true);
            plate=body.GetComponent<MeshFilter>();
            rideHeight=walker?Mathf.Clamp(transform.InverseTransformPoint(tank.turret.position).y/1.51f,.9f,1.15f):1;
            body.localScale=V(1,rideHeight,1);
            // A sibling of the visual hull keeps imported centimetre-scale pivots
            // from changing the dimensions of the rotating armour.
            crown=Part(baseFrame,walker?Piece.Crown:Piece.TurretFar,walker).GetComponent<MeshFilter>();
            if(!walker)crown.gameObject.SetActive(false);
            if(walker){
                legs=new GameObject("Articulated chassis").transform;legs.SetParent(baseFrame,false);
                for(int i=0;i<2;i++){
                    thigh[i]=Part(legs,Piece.Thigh);
                    shin[i]=Part(legs,Piece.Shin,tank.player);
                    foot[i]=Part(legs,Piece.Foot);
                }
            }
            drone=Part(baseFrame,Piece.Drone);
            beam=Part(baseFrame,Piece.Ray);
            beam.gameObject.SetActive(false);
        }

        void Wear()
        {
            int step=tank.dead?9:Mathf.RoundToInt(8*Mathf.Clamp01(1-tank.health/Mathf.Max(1,tank.maxHealth)));
            if(condition==step)return;
            condition=step;
            paint.Clear();paint.SetFloat("_Series",1);
            paint.SetColor("_FinishColor",walker?new Color(.32f,.445f,.525f):new Color(.29f,.35f,.27f));
            paint.SetColor("_StripeColor",walker?new Color(1,.45f,.069f):new Color(.89f,.73f,.38f));
            paint.SetColor("_LensColor",tank.team==0?new Color(.12f,.87f,1):new Color(1,.12f,.04f));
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

        void LateUpdate()
        {
            if(!baseFrame || !tank || !tank.battle || !visual)return;
            float limit=(PilotControls.Busy?12:PilotControls.Target<=45||BrowserGraphics.Level==0?18:42)+(far?-2:2);
            bool distant=!tank.player && tank.battle.ViewDistanceSquared(transform.position)>limit*limit;
            if(far!=distant){
                far=distant;
                plate.sharedMesh=TitanForge.Cast(walker?(far?Piece.WalkerFar:Piece.Walker):(far?Piece.HeavyFar:Piece.Heavy));
                // The original render tree contains dozens of fittings per vehicle.
                // Server physics, aim and muzzle are driven by the parent BattleTank.
                visual.gameObject.SetActive(!far);
                if(walker){
                    crown.sharedMesh=TitanForge.Cast(far?Piece.CrownFar:Piece.Crown);
                    legs.gameObject.SetActive(!far);
                }else crown.gameObject.SetActive(far);
            }
            baseFrame.localRotation=visual.localRotation;
            baseFrame.localPosition=Vector3.up*tank.chassis.lift38;
            bool show=!tank.dead && (!far || repairing);
            if(drone.gameObject.activeSelf!=show)drone.gameObject.SetActive(show);
            if(beam.gameObject.activeSelf!=(show&&repairing))beam.gameObject.SetActive(show&&repairing);
            if(walker&&!far)Walk();
            else {body.localPosition=Vector3.zero;body.localRotation=Quaternion.identity;}
            if((walker||far)&&pivot){
                // Honour recoil and the ejected turret on destruction.
                Vector3 sway=body.localPosition;
                if(walker&&!far&&!tank.dead)sway.y*=.6f;
                crown.transform.SetPositionAndRotation(pivot.position+baseFrame.TransformVector(sway),pivot.rotation);
            }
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
            float velocity=tank.chassis.ForwardSpeed,turn=tank.chassis.TurnRate*Mathf.Deg2Rad;
            float stride=Mathf.Max(Mathf.Abs(velocity),Mathf.Abs(turn));
            weight=Mathf.MoveTowards(weight,tank.dead?0:Mathf.Clamp01(stride*1.55f),Time.deltaTime*5);
            // Alternating stance and swing. A foot travels opposite to the chassis
            // in stance. A smooth arch clears the deck as the other foot takes load.
            if(!tank.dead)phase=Mathf.Repeat(phase+Mathf.Min(3.35f,stride/2.54f)*Time.deltaTime,1);
            float bob=-.064f*Mathf.Abs(Mathf.Sin(phase*Mathf.PI*2))*weight;
            float transfer=Mathf.Sin(phase*2*Mathf.PI)*weight;
            body.localPosition=V(.071f*transfer,bob,0);
            body.localRotation=Quaternion.Euler(1.8f*weight,-3.3f*transfer,-2.5f*transfer);
            for(int i=0;i<2;i++){
                float s=i*2-1,f=Mathf.Repeat(phase+i*.5f,1);
                float direction=Mathf.Clamp((velocity-turn*s)/Mathf.Max(1,stride),-1,1);
                float arc=f<.5f?0:Mathf.Sin((f-.5f)*Mathf.PI*2);
                float reach=f<.5f?1-4*f:-Mathf.Cos((f-.5f)*Mathf.PI*2);
                Vector3 toe=V(s*1.015f,.285f*arc*arc*weight,reach*.625f*weight*direction-.12f+s*.14f*(1-weight));
                Vector3 hip=V(s*.97f,rideHeight*1.17f,-.13f)+body.localPosition;
                Vector3 ankle=toe+Vector3.up*.2f;
                Vector3 axis=ankle-hip;
                // Solve equal length links, with the knees folding backwards.
                float bend=Mathf.Sqrt(Mathf.Max(0,.77f*.77f-axis.sqrMagnitude*.25f));
                Vector3 knee=(hip+ankle)*.5f+Vector3.ProjectOnPlane(Vector3.back,axis).normalized*bend;
                Link(thigh[i],hip,knee);Link(shin[i],knee,ankle);
                foot[i].localPosition=toe;
                foot[i].localRotation=Quaternion.Euler(arc*weight*direction*12,s*6,0);
            }
        }
    }
}
