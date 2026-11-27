using System;
using UnityEngine;
namespace TankiIntegration.Editor
{
    public static class CombatValidation
    {
        public static void Validate()
        {
            int checks=0;
            void Check(bool ok,string message){if(!ok)throw new Exception(message);checks++;}
            float smokyDps=BattleRules.Damage("Smoky")/BattleRules.Reload("Smoky");
            Check(BattleRules.Damage("Firebird")*BattleRules.FlameFalloff(8)/BattleRules.Reload("Firebird")>smokyDps,"Close-range weapon needs a damage advantage");
            Check(BattleRules.Damage("Firebird")*BattleRules.FlameFalloff(17)/BattleRules.Reload("Firebird")<smokyDps,"Firebird must lose its advantage at maximum range");
            string[] byMass={"Wasp","Hornet","Hunter","Viking","Dictator","Titan","Mammoth"};
            for(int i=1;i<byMass.Length;i++)
                Check(BattleRules.Armor(byMass[i])+BattleRules.Shield(byMass[i])>BattleRules.Armor(byMass[i-1])+BattleRules.Shield(byMass[i-1]) && BattleRules.MoveSpeed(byMass[i])<BattleRules.MoveSpeed(byMass[i-1]),"Heavier hull must trade speed for protection: "+byMass[i]);
            var ramp=new[]{new Vector3(-1,-1,-1),new Vector3(-1,1,1),new Vector3(1,-1,-1),new Vector3(1,1,1)};
            var expected=new Vector3(0,1,-1).normalized;
            Check(Vector3.Angle(BattleMotion.SupportNormal(ramp,4,Vector3.up),expected)<.01f,"Four supports on 45-degree slope");
            Check(Vector3.Angle(BattleMotion.SupportNormal(ramp,3,Vector3.up),expected)<.01f,"Platform edge with one unsupported corner");
            Check(Vector3.Angle(BattleMotion.SupportNormal(ramp,2,expected),expected)<.01f,"Two-support fallback");
            System.Array.Reverse(ramp);
            Check(Vector3.Angle(BattleMotion.SupportNormal(ramp,4,Vector3.up),expected)<.01f,"Support order biases slope");
            Check(BattleMotion.Grip(expected)<BattleMotion.Grip(Vector3.up),"Slope must reduce grip");
            var pile=new[]{Vector3.zero,new Vector3(2.5f,0,0),new Vector3(5,0,0)};
            for(int pass=0;pass<35;pass++)for(int i=0;i<3;i++)for(int j=i+1;j<3;j++)
                if(BattleMotion.Contact(pile[i],Quaternion.identity,pile[j],Quaternion.identity,out var push)){pile[i]+=push*.501f;pile[j]-=push*.501f;}
            Check(!BattleMotion.Contact(pile[0],Quaternion.identity,pile[1],Quaternion.identity,out _) && !BattleMotion.Contact(pile[1],Quaternion.identity,pile[2],Quaternion.identity,out _),"Three-tank contact pile does not separate");
            Vector3 offset;
            Check(!BattleMotion.Contact(Vector3.zero,Quaternion.identity,new Vector3(3.3f,0,0),Quaternion.identity,out offset),"Separated side-by-side tanks collide");
            Check(BattleMotion.Contact(Vector3.zero,Quaternion.identity,new Vector3(3,0,0),Quaternion.identity,out offset) && offset.x<0 && Mathf.Abs(offset.magnitude-.2f)<.001f,"Side contact depth");
            Check(BattleMotion.Contact(Vector3.zero,Quaternion.identity,new Vector3(0,0,4.4f),Quaternion.identity,out offset) && offset.z<0,"End contact");
            Check(!BattleMotion.Contact(Vector3.zero,Quaternion.identity,new Vector3(0,3,0),Quaternion.identity,out offset),"Tanks on different floors collide");
            Check(BattleMotion.Contact(Vector3.zero,Quaternion.Euler(0,45,0),new Vector3(3,0,0),Quaternion.Euler(0,-45,0),out offset),"Rotated tank corners ignored");
            Vector3 corrected=offset;
            Check(!BattleMotion.Contact(corrected*1.001f,Quaternion.Euler(0,45,0),new Vector3(3,0,0),Quaternion.Euler(0,-45,0),out offset),"Correction must separate oriented tanks");
            var bank=Resources.Load<BattleAudioBank>("BattleAudio");
            Check(bank && bank.engine && bank.charge && bank.impact && bank.hitMarker && bank.shots.Length==6,"Incomplete sound bank");
            foreach(var clip in bank.shots)Check(clip && clip.length>0,"Empty shot clip");
            var owner=new GameObject("trace owner");var target=GameObject.CreatePrimitive(PrimitiveType.Cube);var wall=GameObject.CreatePrimitive(PrimitiveType.Cube);
            Vector3 origin=new Vector3(10000,100,20000);
            try
            {
                owner.transform.position=origin;owner.layer=SandboxBattle.TankLayer;owner.AddComponent<BoxCollider>();var shooter=owner.AddComponent<BattleTank>();
                target.transform.position=origin+Vector3.forward*10;target.layer=SandboxBattle.TankLayer;target.AddComponent<BattleTank>();
                wall.transform.position=origin+Vector3.forward*5;wall.transform.localScale=new Vector3(5,5,.02f);wall.layer=SandboxBattle.WorldLayer;
                Physics.SyncTransforms();
                Check(BattleTrace.Cast(origin,Vector3.forward,20,0,shooter,out var hit) && hit.collider.gameObject==wall,"Shot passed through cover");
                Check(BattleTrace.Cast(origin,Vector3.forward,20,.16f,shooter,out hit) && hit.collider.gameObject==wall,"Fast plasma passed through thin wall");
                wall.transform.position+=Vector3.right*20;Physics.SyncTransforms();
                Check(BattleTrace.Cast(origin,Vector3.forward,20,0,shooter,out hit) && hit.collider.gameObject==target,"Shooter collider blocked its own shot");
            }
            finally{UnityEngine.Object.DestroyImmediate(owner);UnityEngine.Object.DestroyImmediate(target);UnityEngine.Object.DestroyImmediate(wall);}
            Debug.Log("SANDBOX_COMBAT_CHECK: PASS; cases="+checks);
        }
    }
}
