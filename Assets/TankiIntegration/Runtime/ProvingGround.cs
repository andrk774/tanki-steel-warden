using System.Linq;
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.SceneManagement;

namespace TankiIntegration
{
    // Only the local free-drive scene consumes this one-shot selection.
    [System.Serializable]
    internal sealed class TrialKit
    {
        public string hullA,gunA,hullB,gunB;
        public bool second,range;
        public string skinA,skinB;
        public int category;
        public bool showPinned;
        public int[] slotsA,slotsB;
        [System.NonSerialized] public string resultA,resultB;
        [System.NonSerialized] public RangeTrace traceA,traceB;
        public static TrialKit Returning;
        public SkinCard Paint(bool b)
        {
            string name=b?skinB:skinA;
            return string.IsNullOrEmpty(name)?null:GameInfoSaver.instance.skinsList.allSkins.FirstOrDefault(s=>s&&s.Name==name);
        }
        public string Hull=>second?hullB:hullA;
        public string Gun=>second?gunB:gunA;
        [System.NonSerialized] public TrialRun[] results={new TrialRun(),new TrialRun()};
    }

    public sealed partial class GarageMenu
    {
        TrialKit CatalogKit()=>new TrialKit{hullA=(pinnedHull?pinnedHull:info.chosenHull).Name,gunA=(pinnedGun?pinnedGun:info.chosenTurret).Name,
            hullB=previewHull.Name,gunB=previewTurret.Name,second=true};
        void TryCatalogPart()=>BeginTrial(CatalogKit());

        [UnityEngine.Scripting.Preserve]
        public void OnTrial(string json)
        {
            if(loading||!AdminProfileSync.Ready||string.IsNullOrEmpty(json)||json.Length>512)return;
            TrialKit kit;
            try{kit=JsonUtility.FromJson<TrialKit>(json);}
            catch(System.ArgumentException){return;}
            BeginTrial(kit);
        }

        void BeginTrial(TrialKit kit)
        {
            if(loading||kit==null)return;
            int index=System.Array.IndexOf(levels,SandboxBattle.SceneName);
            bool Hull(string id)=>info.tanksList.allHulls.Any(h=>h&&h.Name==id)&&Resources.Load<GameObject>("GarageParts/"+id);
            bool Gun(string id)=>info.tanksList.allTurrets.Any(g=>g&&g.Name==id)&&Resources.Load<GameObject>("GarageParts/"+id);
            if(index<0||!Hull(kit.hullA)||!Hull(kit.hullB)||!Gun(kit.gunA)||!Gun(kit.gunB))return;
            if(kit.range)
            {
                // The browser comparison supplies parts only. A resumed deployment includes both drafts.
                if(kit.slotsA==null&&kit.slotsB==null){OpenRange(kit);return;}
                if(!RangeRules.Valid(kit.slotsA,ModuleProgress.Compatible)||!RangeRules.Valid(kit.slotsB,ModuleProgress.Compatible))return;
            }
            kit.results=new[]{new TrialRun(),new TrialRun()};
            levelIndex=index;
            SandboxBattle.PendingTrial=kit;
            BattleEntry.Room=null;BattleEntry.AutoStart=false;
            StartCoroutine(Launch());
        }
    }

    public sealed partial class SandboxBattle
    {
        internal static TrialKit PendingTrial;
        TrialKit trial;
        internal bool IsTrial=>trial!=null;
        TrialRun run;
        Vector3 crest;
        float previousYaw;
        LineRenderer beacon;
        Material beaconMaterial;

        void StartTrial()
        {
            state=State.Playing;
            run=trial.results[trial.second?1:0]=new TrialRun();
            if(InRange){StartRange();return;}
            previousYaw=playerTank.transform.eulerAngles.y;
            // Pick the highest reachable sample on the same deterministic grid for A and B.
            crest=spawnPoints[1];
            float highest=float.NegativeInfinity;
            var path=new NavMeshPath();
            for(int x=-45;x<=45;x+=10)for(int z=-30;z<=30;z+=10)
            {
                if(!NavMesh.SamplePosition(new Vector3(x,spawnPoints[0].y,z),out var hit,16,NavMesh.AllAreas)
                    ||hit.position.y<=highest||Vector3.Distance(hit.position,spawnPoints[0])<12)continue;
                if(NavMesh.CalculatePath(spawnPoints[0],hit.position,NavMesh.AllAreas,path)&&path.status==NavMeshPathStatus.PathComplete)
                {crest=hit.position;highest=crest.y;}
            }
            beacon=new GameObject("Trial crest").AddComponent<LineRenderer>();
            beaconMaterial=new Material(Shader.Find("Sprites/Default"));
            beacon.sharedMaterial=beaconMaterial;
            beacon.positionCount=2;beacon.startWidth=.6f;beacon.endWidth=.08f;
            beacon.startColor=Mint;beacon.endColor=new Color(1,.8f,.3f,.3f);
            beacon.SetPosition(0,crest);beacon.SetPosition(1,crest+Vector3.up*14);
        }

        void MeasureTrial()
        {
            if(InRange){MeasureRange();return;}
            var hull=playerTank.transform;
            float yaw=hull.eulerAngles.y;
            var turret=playerTank.turret;
            var target=Vector3.ProjectOnPlane(playerTank.aimPoint-turret.position,turret.parent.up);
            float aimError=Vector3.Angle(turret.forward,target);
            run.Step(Time.deltaTime,Mathf.DeltaAngle(previousYaw,yaw),playerTank.chassis.ForwardSpeed,
                Vector3.Distance(hull.position,crest),Mathf.Max(aimError,playerTank.chassis.RideDeflection));
            previousYaw=yaw;
            beacon.enabled=run.Stage<2;
        }

        void TrialHud()
        {
            if(InRange){RangeHud();return;}
            int distance=Mathf.RoundToInt(Vector3.Distance(playerTank.transform.position,crest));
            string goal=run.Stage==0?WardenText("Разворот на месте на 180°","Pivot 180° in place"):
                run.Stage==1?WardenText("Пройдите гребень у маяка · ","Cross the ridge at the beacon · ")+distance+" m":
                run.Stage==2?WardenText("Разгон до 4 м/с и полная остановка","Reach 4 m/s and brake to a stop"):
                run.Stage==3?WardenText("Одиночный выстрел вбок под 90°","Fire once at 90° to the hull"):
                WardenText("Заезд завершён · Esc для смены","Run complete · Esc to switch");
            HudPanel(new Rect(24,122,620,155),Mint);
            Text((trial.second?"B":"A")+"   "+trial.Hull+" / "+trial.Gun+"   ·   "+goal,40,128,598,46,smallStyle);
            Text(WardenText("Разворот / торможение / возврат прицела, с","Pivot / braking / aim recovery, s"),40,176,590,29,smallStyle);
            for(int i=0;i<2;i++){
                var r=trial.results[i];
                string Value(float v)=>v<0?"—":v.ToString("0.00");
                Text((i==0?"A   ":"B   ")+Value(r.Turn)+"     /     "+Value(r.Brake)+"     /     "+Value(r.Recovery),40,205+i*30,570,30,smallStyle);
            }
        }
    }
}
