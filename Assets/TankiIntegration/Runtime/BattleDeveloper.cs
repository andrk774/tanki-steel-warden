using System;
using System.Linq;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        bool developerUsed,networkPractice,serverDeveloper,movementEnabled;
        float developerNext,jumpGround,jumpVelocity;
        bool developerJump;
        string developerMessage="";
        [Serializable] class DeveloperCommand {public string type="developer",action;public Vector3 point;}
        bool DeveloperAllowed=>!networkActive||serverDeveloper;
        #if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern int TankiMovementKeys();
        #else
        static int TankiMovementKeys()=>0;
        #endif
        void UpdateDeveloper()
        {
            // Consume the browser's one-shot bitmask even when free movement owns the tank.
            int movementKeys=TankiMovementKeys();
            if(InRange && (LabPanelOpen || LabFreeMotion || relay.Active))return;
            #if !UNITY_WEBGL || UNITY_EDITOR
            if(Input.GetKeyDown(KeyCode.Period))movementKeys|=1;
            if(Input.GetKeyDown(KeyCode.Slash))movementKeys|=2;
            if(Input.GetKeyDown(KeyCode.F8))movementKeys|=4;
            #endif
            if((movementKeys&4)!=0&&Running&&AdminProfileSync.InputFocused){movementEnabled=!movementEnabled;developerMessage="";movementKeys=0;}
            if(developerJump)
            {
                if(playerTank.dead){EndDeveloperJump();return;}
                if(!Running)return;
                jumpVelocity-=18*Time.deltaTime;float dy=jumpVelocity*Time.deltaTime;
                if(dy>0&&Physics.BoxCast(playerTank.transform.position+Vector3.up*1.1f,new Vector3(1.58f,1.05f,2.28f),Vector3.up,out var ceiling,playerTank.transform.rotation,dy+.05f,1<<WorldLayer))
                {dy=Mathf.Max(0,ceiling.distance-.05f);jumpVelocity=0;}
                playerTank.transform.position+=Vector3.up*dy;
                if(playerTank.transform.position.y<=jumpGround)EndDeveloperJump();
                return;
            }
            if(!movementEnabled||!DeveloperAllowed||!Running||playerTank.dead||!AdminProfileSync.InputFocused||Time.unscaledTime<developerNext)return;
            if((movementKeys&1)!=0)
            {
                developerNext=Time.unscaledTime+1.5f;
                if(networkActive){ArenaSend(JsonUtility.ToJson(new DeveloperCommand{action="jump"}));return;}
                if(LabAllowed)MarkLabUsed();
                developerJump=true;jumpGround=playerTank.transform.position.y;jumpVelocity=8;
                playerTank.ResetDeveloperMotion();playerTank.agent.enabled=false;developerMessage="Прыжок на месте";
            }
            if((movementKeys&2)!=0&&!developerJump)
            {
                if(!Physics.Raycast(cameraRig.ScreenPointToRay(Input.mousePosition),out var hit,350,1<<WorldLayer)){developerMessage="Наведите курсор на землю";return;}
                developerNext=Time.unscaledTime+1.5f;
                if(networkActive){ArenaSend(JsonUtility.ToJson(new DeveloperCommand{action="teleport",point=hit.point}));return;}
                if(!NavMesh.SamplePosition(hit.point,out var nav,1.5f,NavMesh.AllAreas)||Mathf.Abs(nav.position.y-hit.point.y)>1.5f||
                    Physics.CheckBox(nav.position+Vector3.up*1.15f,new Vector3(1.58f,1.0f,2.28f),playerTank.transform.rotation,1<<WorldLayer)||
                    bots.Any(b=>!b.dead&&Vector3.Distance(b.transform.position,nav.position)<6))
                {developerMessage="Точка занята или находится вне проезжей поверхности";return;}
                if(playerTank.agent.Warp(nav.position)){if(LabAllowed)MarkLabUsed();playerTank.ResetDeveloperMotion();UpdateCamera(true);developerMessage="Телепорт выполнен";}
            }
        }
        void EndDeveloperJump()
        {
            developerJump=false;var point=playerTank.transform.position;point.y=jumpGround;playerTank.transform.position=point;
            playerTank.agent.enabled=true;playerTank.agent.Warp(point);playerTank.ResetDeveloperMotion();
        }
        void DeveloperHUD()
        {
            if(!DeveloperAllowed)return;
            Paint(new Rect(440,680,790,65),new Color(.02f,.04f,.06f,.9f));
            Text(movementEnabled?". — прыжок · / — телепорт · F8 — выключить":"Прыжок и телепорт выключены · F8 — включить",454,686,770,28,smallStyle);
            Text(developerMessage,454,715,770,26,smallStyle);
        }
    }
}
