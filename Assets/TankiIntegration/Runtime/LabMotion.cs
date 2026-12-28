using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        const float LabCeiling=32f;
        BattleTank labPilot;
        Vector3 labAnchor,labGround;
        float labHeight;
        bool labAirborne;
        Ray labAim;
        NavMeshPath labRoute;

        bool LabLocalTank=>playerTank && playerTank.player && !playerTank.dead && playerTank.agent
            && !playerTank.networked && !networkActive && !watching && navInstance.valid;
        bool LabCanMove=>LabAllowed && LabLocalTank && !leaving && (Running || LabPanelOpen);
        internal bool LabFreeMotion=>labPilot && labPilot==playerTank && LabLocalTank && !labPilot.agent.enabled;

        bool BeginLabMotion()
        {
            if(!LabCanMove || !(LabFlight || LabGhost))return false;
            if(developerJump)EndDeveloperJump();
            if(!LabFreeMotion)
            {
                if(!playerTank.agent.enabled || !playerTank.agent.isOnNavMesh)return false;
                labPilot=playerTank;
                labAnchor=labGround=labPilot.transform.position;
                labPilot.ResetDeveloperMotion();
                labPilot.agent.enabled=false;
                labAirborne=false;
                labHeight=0;
            }
            if(labAirborne!=LabFlight)
            {
                labAirborne=LabFlight;
                labHeight=labAirborne?5f:0;
                labPilot.transform.position=labGround+Vector3.up*labHeight;
                UpdateCamera(true);
            }
            return true;
        }

        void UpdateLabMotion()
        {
            if(!LabAllowed || !LabLocalTank || leaving)
            {
                StopLabMotion();
                labAim=default;
                return;
            }
            bool input=Running && !LabPanelOpen && AdminProfileSync.InputFocused;
            // A menu click moves the cursor. Keep the ray from the last playable frame.
            if(input && !PointerOverUI)labAim=cameraRig.ScreenPointToRay(PilotControls.Aim);
            if(!LabFlight && !LabGhost){StopLabMotion();return;}
            if(!BeginLabMotion() || !input)return;

            float dt=Mathf.Clamp(Time.deltaTime,0,.05f);
            var hull=labPilot.transform;
            hull.Rotate(0,PilotControls.Axis(false)*105f*dt,0,Space.World);
            float step=PilotControls.Axis(true)*(labAirborne?20f:14f)*(LabTurbo?2:1)*dt;
            if(step!=0)
            {
                var next=labGround+hull.forward*step;
                var bounds=navigation.sourceBounds;
                next.x=Mathf.Clamp(next.x,bounds.min.x+2.5f,bounds.max.x-2.5f);
                next.z=Mathf.Clamp(next.z,bounds.min.z+2.5f,bounds.max.z-2.5f);
                // Follow ramps, retaining the previous floor while passing through solid cover.
                if(NavMesh.SamplePosition(next,out var floor,2.5f,NavMesh.AllAreas))
                    next.y=Mathf.MoveTowards(labGround.y,floor.position.y,Mathf.Abs(step));
                labGround=next;
            }
            if(labAirborne)
            {
                int up=(Input.GetKey(KeyCode.E)&&!LabKeyTaken("E"))||Input.GetKey(KeyCode.PageUp)?1:0;
                int down=(Input.GetKey(KeyCode.Q)&&!LabKeyTaken("Q"))||Input.GetKey(KeyCode.PageDown)?1:0;
                labHeight=Mathf.Clamp(labHeight+(up-down)*10f*dt,0,LabCeiling);
            }
            hull.position=labGround+Vector3.up*labHeight;
        }

        void LabLift(float delta)
        {
            if(!LabFlight || !BeginLabMotion())return;
            labHeight=Mathf.Clamp(labHeight+delta,0,LabCeiling);
            labPilot.transform.position=labGround+Vector3.up*labHeight;
            UpdateCamera(true);
        }

        bool LabLanding(Vector3 desired,float radius,out Vector3 point,Quaternion? orientation=null)
        {
            point=default;
            if(!NavMesh.SamplePosition(desired,out var hit,radius,NavMesh.AllAreas))return false;
            point=hit.position;
            if(Physics.CheckBox(point+Vector3.up*1.15f,new Vector3(1.58f,1,2.28f),
                orientation??playerTank.transform.rotation,1<<WorldLayer,QueryTriggerInteraction.Ignore))return false;
            foreach(var bot in bots)
                if(bot && !bot.dead && (bot.transform.position-point).sqrMagnitude<36)return false;
            // A rooftop may have its own disconnected navigation island.
            if(labRoute==null)labRoute=new NavMeshPath();
            return NavMesh.CalculatePath(spawnPoints[0],point,NavMesh.AllAreas,labRoute)
                && labRoute.status==NavMeshPathStatus.PathComplete;
        }

        bool LandLabTank(Vector3 desired,float radius)
        {
            if(!LabLanding(desired,radius,out var point))return false;
            // Reattach only after placing the disabled agent on the baked surface.
            labPilot.transform.position=point;
            labPilot.agent.enabled=true;
            if(labPilot.agent.isOnNavMesh && labPilot.agent.Warp(point))return true;
            labPilot.agent.enabled=false;
            labPilot.transform.position=labGround+Vector3.up*labHeight;
            return false;
        }

        void StopLabMotion()
        {
            if(!labPilot)return;
            if(!LabFreeMotion){labPilot=null;return;}
            bool landed=LandLabTank(labGround,3);
            for(int i=0;!landed && i<8;i++)
                landed=LandLabTank(labGround+Quaternion.Euler(0,i*45,0)*Vector3.forward*6,2);
            if(!landed && !LandLabTank(labAnchor,2) && !LandLabTank(spawnPoints[0],1.5f))
            {
                // Keep control until a safe landing becomes available.
                LabHint("Нет места для посадки","No safe landing spot");
                return;
            }
            labPilot.ResetDeveloperMotion();
            labPilot=null;
            if(cameraRig)UpdateCamera(true);
        }

        void LabWarp(bool home)
        {
            if(!LabCanMove)return;
            var target=spawnPoints[0];
            if(!home)
            {
                if(Running && !LabPanelOpen && !PointerOverUI)labAim=cameraRig.ScreenPointToRay(PilotControls.Aim);
                if(labAim.direction==Vector3.zero || !FirstContact(labAim,Mathf.Min(180,cameraRig.farClipPlane),playerTank,out var hit)
                    || hit.collider.gameObject.layer!=WorldLayer || hit.normal.y<.65f)
                {
                    LabHint("Наведите прицел на землю","Aim at the ground");
                    return;
                }
                target=hit.point;
            }
            if(!LabLanding(target,1.5f,out var point))
            {
                LabHint("Точка занята или нет проезда","Occupied or unreachable");
                return;
            }
            if(developerJump)EndDeveloperJump();
            if(LabFreeMotion)
            {
                labGround=point;
                labHeight=0;
                labPilot.transform.position=point;
            }
            else if(!playerTank.agent.enabled || !playerTank.agent.isOnNavMesh || !playerTank.agent.Warp(point))
            {
                LabHint("Телепорт недоступен","Teleport unavailable");
                return;
            }
            playerTank.ResetDeveloperMotion();
            UpdateCamera(true);
            MarkLabUsed();
            Debug.Log(home?"RANGE_LAB: HOME":"RANGE_LAB: WARP");
            LabHint(home?"Возврат на старт":"Телепорт выполнен",home?"Back at spawn":"Teleported");
        }
    }
}
