using System;
using System.Reflection;
using UnityEngine;
namespace TankiIntegration.Editor
{
    public static class ModuleValidation
    {
        static void Set(object target,string name,object value)=>target.GetType().GetField(name,BindingFlags.NonPublic|BindingFlags.Instance).SetValue(target,value);
        public static void Validate()
        {
            int checks=0;void Check(bool ok,string message){if(!ok)throw new Exception(message);checks++;}
            var root=new GameObject("Module rule validation");
            try
            {
                var battle=root.AddComponent<SandboxBattle>();var state=typeof(SandboxBattle).GetField("state",BindingFlags.NonPublic|BindingFlags.Instance);
                state.SetValue(battle,Enum.Parse(state.FieldType,"Playing"));
                var player=new GameObject("Player");player.transform.SetParent(root.transform);var tank=player.AddComponent<BattleTank>();tank.battle=battle;tank.player=true;tank.health=tank.maxHealth=100;tank.shield=tank.maxShield=50;battle.playerTank=tank;
                var enemy=new GameObject("Enemy");enemy.transform.SetParent(root.transform);var foe=enemy.AddComponent<BattleTank>();foe.battle=battle;foe.team=1;
                tank.module=player.AddComponent<BattleModule>();tank.module.Initialize(tank);Set(tank.module,"<Selected>k__BackingField",2);
                var levels=(int[])typeof(BattleModule).GetField("levels",BindingFlags.NonPublic|BindingFlags.Instance).GetValue(tank.module);for(int i=0;i<levels.Length;i++)levels[i]=1;
                var slots=(int[])typeof(BattleModule).GetField("slots",BindingFlags.NonPublic|BindingFlags.Instance).GetValue(tank.module);slots[4]=slots[5]=-1;
                tank.module.Activate();Check(tank.module.Invincible,"Shield activation");tank.TakeDamage(80);Check(tank.health==100&&tank.shield==50,"Invulnerability leaked damage");
                tank.module.Activate();Check(tank.module.Activations==1,"Cooldown allowed repeated activation");
                Set(tank.module,"until",-1f);tank.TakeDamage(20);Check(tank.shield==30,"Damage still blocked after expiry");
                Set(tank.module,"readyAt",0f);Set(tank.module,"<Selected>k__BackingField",1);tank.module.Activate();
                Check(tank.module.Invisible&&battle.FindEnemy(foe)==null,"Bots target invisible player");tank.module.Reveal();Check(!tank.module.Invisible&&battle.FindEnemy(foe)==tank,"Firing reveal did not restore targeting");
                Set(tank.module,"readyAt",0f);state.SetValue(battle,Enum.Parse(state.FieldType,"Paused"));int uses=tank.module.Activations;tank.module.Activate();Check(uses==tank.module.Activations,"Module activated in pause");
                state.SetValue(battle,Enum.Parse(state.FieldType,"Playing"));tank.networked=true;tank.module.Activate();Check(uses==tank.module.Activations,"Module activated in legacy network mode");
                tank.networked=false;tank.dead=true;tank.module.Activate();Check(uses==tank.module.Activations,"Dead tank activated module");
                tank.dead=false;tank.health=20;tank.shield=0;
                Set(tank.module,"readyAt",0f);Set(tank.module,"<Selected>k__BackingField",3);tank.module.Activate();Check(tank.health==55,"Repair kit amount");
                Set(tank.module,"readyAt",0f);Set(tank.module,"<Selected>k__BackingField",4);tank.module.Activate();Check(Mathf.Approximately(tank.shield,30),"Shield charge amount");
                Set(tank.module,"readyAt",0f);Set(tank.module,"<Selected>k__BackingField",5);tank.module.Activate();Check(Mathf.Approximately(tank.module.SpeedMultiplier,1.4f),"Boost speed");
                Set(tank.module,"until",-1f);Check(tank.module.SpeedMultiplier==1,"Boost expiry");
                Set(tank.module,"readyAt",0f);Set(tank.module,"<Selected>k__BackingField",7);tank.module.Activate();Check(Mathf.Approximately(tank.module.DamageMultiplier,1.3f),"Damage module multiplier");
                slots[4]=15;slots[5]=16;Check(Mathf.Approximately(tank.module.ReloadMultiplier,.95f),"Passive reload");Check(Mathf.Approximately(tank.module.DamageReduction,.95f),"Passive armor");
                Check(ModuleProgress.Compatible(0,7)&&!ModuleProgress.Compatible(2,7)&&ModuleProgress.Compatible(4,15)&&!ModuleProgress.Compatible(4,3),"Module slot restrictions");
                var point=new SandboxBattle.ControlPoint();
                Check(point.Tick(true,false,4)==-1&&point.control==.5f,"Neutral point captured too early");
                Check(point.Tick(true,true,20)==-1&&point.control==.5f,"Contested capture progresses");
                Check(point.Tick(true,false,4)==0&&point.owner==0,"Eight second capture failed");
                Check(point.Tick(true,true,20)==-1&&point.owner==0,"Contested owned point awards score");
                Check(point.Tick(false,true,8)==-1&&point.owner==-1,"Enemy did not neutralize point");
                Check(point.Tick(false,true,8)==1&&point.owner==1,"Enemy did not capture point");
                Check(point.Tick(false,false,1)==1,"Held empty point lost score");
                Check(SpiderMine.TriggerDistance>2.3f+.65f,"Spider fuse lies inside tank/mine avoidance separation");
                Debug.Log("MODULE_RULES_CHECK: PASS; cases="+checks);
            }
            finally
            {
                foreach(var module in root.GetComponentsInChildren<BattleModule>())
                {var field=typeof(BattleModule).GetField("material",BindingFlags.NonPublic|BindingFlags.Instance);UnityEngine.Object.DestroyImmediate((Material)field.GetValue(module));field.SetValue(module,null);}
                UnityEngine.Object.DestroyImmediate(root);
            }
        }
    }
}

