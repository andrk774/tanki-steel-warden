using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
        [UnityEngine.Scripting.Preserve]
        public void OnWinterFreight()
        {
            if(loading||!AdminProfileSync.Ready)return;
            int index=System.Array.IndexOf(levels,"FoundryBattle");
            if(index<0)return;
            levelIndex=index;
            SandboxBattle.PendingWinter=true;
            BattleEntry.AutoStart=false;
            BattleEntry.Room=null;
            StartCoroutine(Launch());
        }
    }

    public sealed partial class SandboxBattle
    {
        const string FreightKey="SteelWarden.WinterFoundry.Stage";
        const string FrostKey="SteelWarden.WinterFoundry.Paint";
        public static bool FrostPaint=>PlayerPrefs.GetInt(FreightKey)==3 && PlayerPrefs.GetInt(FrostKey)==1;
        internal static bool PendingWinter;
        bool winterRide;
        int freightStage;

        public static Vector3 FreightTarget(int stage,int side)
        {
            if(stage==0)return new Vector3(0,0,-24);
            if(stage==1)return new Vector3(side*6,3,0);
            return new Vector3(0,0,24);
        }

        public static int FreightStep(int stage,Vector3 pos)
        {
            if(stage<0||stage>=3)return stage;
            return InGate(pos,FreightTarget(stage,1)) || InGate(pos,FreightTarget(stage,-1)) ?stage+1:stage;
        }

        void FreightProgress()
        {
            if(freightStage==3||playerTank.dead)return;
            int next=FreightStep(freightStage,playerTank.transform.position);
            if(next==freightStage)return;
            freightStage=next;
            PlayerPrefs.SetInt(FreightKey,next);
            if(next==3)PlayerPrefs.SetInt(FrostKey,1);
            PlayerPrefs.Save();
        }

        void FreightHud()
        {
            HudPanel(new Rect(440,147,720,106),Mint);
            if(freightStage==3){
                Text(WardenText("ГРУЗ ДОСТАВЛЕН   /   ОКРАСКА «ИНЕЙ»","DELIVERED   /   FROST PAINT"),460,157,680,35);
                if(Command(new Rect(460,196,334,42),FrostPaint?WardenText("СНЯТЬ ИНЕЙ","REMOVE FROST"):WardenText("НАНЕСТИ ИНЕЙ","APPLY FROST"))){
                    PlayerPrefs.SetInt(FrostKey,FrostPaint?0:1);
                    PlayerPrefs.Save();
                }
                if(Command(new Rect(807,196,325,42),WardenText("В АНГАР","GARAGE")))ReturnToGarage();
                Text(WardenText("Окраска применяется со следующего выезда.","Paint takes effect on the next sortie."),465,260,710,40,smallStyle);
                return;
            }
            string instruction=freightStage==0?WardenText("Забери груз у въезда","Collect the cargo"):
                freightStage==1?WardenText("Пройди левый или правый фланг","Take either flank on the deck"):
                WardenText("Доставь груз за второй спуск","Deliver past the far ramp");
            Text(WardenText("ЗИМНИЙ РЕЙС","WINTER FREIGHT")+"   "+(freightStage+1)+" / 3     "+instruction,459,155,692,39,smallStyle);
            int count=freightStage==1?2:1;
            for(int i=0;i<count;i++){
                var point=FreightTarget(freightStage,i==0?-1:1);
                Vector3 d=point-playerTank.transform.position;
                Vector3 bearing=Quaternion.Euler(0,-cameraRig.transform.eulerAngles.y,0)*d;
                string arrow=Mathf.Abs(bearing.x)>Mathf.Abs(bearing.z)?(bearing.x>0?"→":"←"):(bearing.z>0?"↑":"↓");
                var tint=i==0?Mint:Amber;
                float x=count==1?727:544+336*i;
                Paint(new Rect(x-16,200,7,32),tint);
                Text(arrow+"    "+Mathf.RoundToInt(d.magnitude)+WardenText(" м"," m"),x,197,145,41);
                Vector3 prev=Vector3.zero;
                for(int j=0;j<=32;j++){
                    float a=j*Mathf.PI/16;
                    var p=cameraRig.WorldToViewportPoint(point+new Vector3(3*Mathf.Cos(a),.12f,3*Mathf.Sin(a)));
                    p=new Vector3(p.x*1600,(1-p.y)*900,p.z);
                    if(j>0&&prev.z>1&&p.z>1&&p.y>255&&prev.y>255)Stroke(prev,p,5,tint);
                    prev=p;
                }
            }
        }
    }
}
