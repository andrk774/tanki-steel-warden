using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        readonly RangeLab lab=new RangeLab();
        bool labOpen,labShotLogged,labHitLogged,labPlayerLogged;
        string labMessage;
        float labMessageUntil;
        static readonly Rect LabButton=new Rect(24,248,262,60);
        static readonly Rect LabUp=new Rect(24,320,124,60),LabDown=new Rect(162,320,124,60);

        bool LabAllowed=>playerTank && playerTank.player && !playerTank.dead &&
            RangeLab.Allowed(InRange,Mission,watching,networkActive,playerTank.networked,leaving);
        bool LabPanelOpen=>labOpen && LabAllowed && state==State.Playing;
        internal bool LabEnabled(LabOption option)=>LabAllowed && lab.Has(option);
        bool LabFlight=>LabEnabled(LabOption.Flight);
        bool LabGhost=>LabEnabled(LabOption.Ghost);
        internal bool LabTurbo=>LabEnabled(LabOption.Turbo);
        void MarkLabUsed()=>lab.MarkUsed();

        static bool LabKeyTaken(string label)
        {
            for(int i=0;i<10;i++)if(PilotControls.Key(i)==label)return true;
            return false;
        }

        // A touch release leaves a stale cursor position in a WebGL canvas.
        bool LabPointer(Vector2 pos)=>LabAllowed && (!Input.touchSupported || Input.GetMouseButton(0) || Input.touchCount>0) &&
            (LabButton.Contains(pos) || RelayButton.Contains(pos) || relay.Active && RelayRetry.Contains(pos) ||
            LabFlight && (LabUp.Contains(pos)||LabDown.Contains(pos)));

        void SwitchLabPanel()
        {
            if(!LabAllowed || state!=State.Playing || relay.Active)return;
            labOpen=!labOpen;
            if(labOpen)HideDials();
            Debug.Log(labOpen?"RANGE_LAB: OPEN":"RANGE_LAB: CLOSE");
        }

        void LabHint(string ru,string en)
        {
            labMessage=WardenText(ru,en);
            labMessageUntil=Time.unscaledTime+2.5f;
        }

        internal Vector3 LabAim(Vector3 manual)
        {
            if(!LabEnabled(LabOption.Aim))return manual;
            Vector3 origin=playerTank.Muzzle;
            float closest=playerTank.Range;
            foreach(var target in bots)
            {
                if(!target || target.dead || target.team==playerTank.team || target.module && target.module.Invisible)continue;
                float distance=Vector3.Distance(origin,target.Target);
                if(distance>closest || Physics.Linecast(origin,target.Target,1<<WorldLayer,QueryTriggerInteraction.Ignore))continue;
                manual=target.Target;
                closest=distance;
            }
            return manual;
        }

        // Range dummies retain their disabled driving AI. Use the normal shot/collision path.
        void LabTargetFire(BattleTank dummy)
        {
            if(!LabEnabled(LabOption.ReturnFire) || playerTank.module.Invisible || dummy.dead ||
                dummy.networked || Time.time<dummy.weaponDisabledUntil)return;
            Vector3 delta=playerTank.Target-dummy.turret.position;
            if(delta.sqrMagnitude>dummy.Range*dummy.Range ||
                Physics.Linecast(dummy.Target,playerTank.Target,1<<WorldLayer,QueryTriggerInteraction.Ignore))return;
            Vector3 aim=Vector3.ProjectOnPlane(delta,Vector3.up);
            if(aim.sqrMagnitude<.01f)return;
            var direction=Quaternion.LookRotation(aim,Vector3.up);
            dummy.turret.rotation=Quaternion.RotateTowards(dummy.turret.rotation,direction,BattleRules.TurretSpeed*Time.deltaTime);
            if(Time.time<dummy.nextShot || Quaternion.Angle(dummy.turret.rotation,direction)>8)return;
            dummy.nextShot=Time.time+Mathf.Max(2f,dummy.Reload);
            dummy.Kick(0);
            Fire(dummy,(playerTank.Target-dummy.Muzzle).normalized,dummy.Damage*.45f);
            if(!labShotLogged){labShotLogged=true;Debug.Log("RANGE_LAB: SHOT");}
        }

        void LabHud()
        {
            bool wasRelay=relay.Active;
            RelayHud();
            if(wasRelay || relay.Active)return;
            string menu=LabKeyTaken("L")?WardenText("ЧИТЫ","CHEATS"):WardenText("ЧИТЫ   ·   L","CHEATS   ·   L");
            if(Command(LabButton,menu,lab.Used))SwitchLabPanel();
            if(LabFlight)
            {
                if(Command(LabUp,LabKeyTaken("E")?"+3":"E  +3"))LabLift(3);
                if(Command(LabDown,LabKeyTaken("Q")?"−3":"Q  −3"))LabLift(-3);
                Text(Mathf.RoundToInt(labHeight)+WardenText(" м"," m"),300,333,105,38,commandStyle);
            }
        }

        void LabSwitch(LabOption option,string ru,string en)
        {
            int index=(int)option;
            var rect=new Rect(282+354*(index%3),278+94*(index/3),328,76);
            bool on=lab.Has(option);
            if(!Command(rect,WardenText(ru,en),on))return;
            bool enabled=lab.Toggle(option);
            if(option==LabOption.ReturnFire && enabled)
                for(int i=0;i<bots.Count;i++)bots[i].nextShot=Time.time+1.5f+i*.45f;
            labMessageUntil=0;
            Debug.Log("RANGE_LAB: "+option+"="+(enabled?1:0));
        }

        void DrawLabPanel()
        {
            Paint(new Rect(0,0,1600,900),new Color(.005f,.012f,.022f,.72f));
            HudPanel(new Rect(244,128,1112,646),Mint);
            Text(WardenText("ЧИТЫ   /   ПОЛИГОН","CHEATS   /   RANGE"),282,156,820,52,titleStyle);
            Text(lab.Used?WardenText("Свободный заезд   ·   Без лимита времени и зачёта A/B","Free drive   ·   No time limit or A/B score"):
                WardenText("Включите любой эффект для свободного заезда без зачёта A/B","Enable any effect for unlimited driving without an A/B score"),282,216,1030,44,smallStyle);
            if(Command(new Rect(1178,160,144,62),WardenText("Закрыть","Close")))SwitchLabPanel();

            LabSwitch(LabOption.Flight,"Полёт","Flight");
            LabSwitch(LabOption.Ghost,"Сквозь стены","Ghost drive");
            LabSwitch(LabOption.Turbo,"Скорость ×2","Speed ×2");
            LabSwitch(LabOption.God,"Неуязвимость","Invincibility");
            LabSwitch(LabOption.Cloak,"Невидимость","Invisibility");
            LabSwitch(LabOption.ReturnFire,"Ответный огонь","Return fire");
            LabSwitch(LabOption.Rapid,"Перезарядка −75%","Reload −75%");
            LabSwitch(LabOption.Damage,"Урон ×4","Damage ×4");
            LabSwitch(LabOption.Aim,"Автоприцел","Auto aim");

            Paint(new Rect(282,564,1036,2),new Color(.12f,.26f,.36f));
            if(Command(new Rect(282,590,328,68),WardenText("К прицелу","Warp to aim")))LabWarp(false);
            if(Command(new Rect(636,590,328,68),WardenText("На старт","Back to spawn")))LabWarp(true);
            if(Command(new Rect(990,590,328,68),WardenText("Сбросить","Reset effects")))
            {
                lab.Reset();
                LabHint("Эффекты отключены","Effects off");
                StopLabMotion();
                Debug.Log("RANGE_LAB: RESET");
            }
            string hint=Time.unscaledTime<labMessageUntil?labMessage:
                LabKeyTaken("L")||LabKeyTaken("E")||LabKeyTaken("Q")?
                WardenText("Пользовательские клавиши   /   Меню на экране   /   PgUp и PgDn меняют высоту",
                           "Custom keys   /   Use the menu button   /   PgUp and PgDn adjust altitude"):
                WardenText("L   Меню     /     E, Q   Высота     /     Для телепорта наведитесь на землю и нажмите L",
                           "L   Menu     /     E, Q   Altitude     /     To teleport, aim at the ground and press L");
            Text(hint,282,698,1040,54,smallStyle);
        }
    }
}
