using UnityEngine;

namespace TankiIntegration
{
    // One-shot handoff from the garage; never stored as an account reward.
    public static class BattleEntry
    {
        public static bool AutoStart;
        public static string Room;
    }

    public sealed partial class SandboxBattle
    {
        int trainingStep,coverStage;
        bool trainingRecorded;
        Vector3 trainingPosition;
        float trainingAim;
        int trainingShots, trainingModules;
        static string WardenText(string ru,string en)=>GameLanguage.Current=="en"?en:ru;

        void TrainingCompleted()
        {
            if(trainingRecorded)return;trainingRecorded=true;
            PlayerPrefs.SetInt("Sandbox.Mission",0);PlayerPrefs.SetInt("Sandbox.Difficulty",0);
            if(!AdminProfileSync.Online)PlayerPrefs.SetInt("SteelWarden.TrainingCompleted",1);
            PlayerPrefs.Save();
        }

        void TrainingCheckpoint(int step)
        {
            flanks=null;flankResult=null;flankMoving=false;flankRequestUntil=0;
            trainingStep=step;trainingPosition=playerTank.transform.position;
            trainingAim=playerTank.turret.eulerAngles.y;trainingShots=shots;
            trainingModules=playerTank.module?playerTank.module.Activations:0;
        }
        void AdvanceTraining()
        {
            if(Mission!=7||!Running||networkActive)return;
            if(flanks!=null){UpdateFlanks();return;}
            bool done=trainingStep==0?Vector3.Distance(trainingPosition,playerTank.transform.position)>=8:
                trainingStep==1?Mathf.Abs(Mathf.DeltaAngle(trainingAim,playerTank.turret.eulerAngles.y))>=45:
                trainingStep==2?shots>trainingShots:
                trainingStep==3&&playerTank.module&&playerTank.module.Activations>trainingModules;
            if(!done)return;
            TrainingCheckpoint(trainingStep+1);
            if(trainingStep==4){TrainingCompleted();Finish(true,"");}
        }
        void TrainingHUD()
        {
            if(Mission!=7||!Running||networkFinished)return;
            string[] ru={"ДВИЖЕНИЕ · Проедь 8 метров: W / S или ↑ / ↓.","ПРИЦЕЛ · Поверни башню мышью минимум на 45°.","ВЫСТРЕЛ · Нажми Пробел или левую кнопку мыши.","МОДУЛЬ · Нажми 1–4: используй любой готовый модуль."};
            string[] en={"MOVE · Drive 8 metres: W / S or arrow keys.","AIM · Turn the turret at least 45° using the mouse.","FIRE · Press Space or the left mouse button.","MODULE · Press 1–4 to activate any ready module."};
            ru[0]="ДВИЖЕНИЕ · 8 метров · "+PilotControls.Key(0)+" / "+PilotControls.Key(1);
            en[0]="MOVE · 8 metres · "+PilotControls.Key(0)+" / "+PilotControls.Key(1);
            ru[2]="ВЫСТРЕЛ · "+PilotControls.Key(4)+" / ЛКМ";en[2]="FIRE · "+PilotControls.Key(4)+" / LMB";
            string moduleKeys=PilotControls.Key(5)+" / "+PilotControls.Key(6)+" / "+PilotControls.Key(7)+" / "+PilotControls.Key(8);
            ru[3]="МОДУЛЬ · "+moduleKeys;en[3]="MODULE · "+moduleKeys;
            Paint(new Rect(435,155,820,120),new Color(.025f,.045f,.06f,.94f));
            if(flanks!=null&&flanks.Length>0){
                RenderFlanks();
                return;
            }
            if(trainingStep==3 && !trainingDrill && UnityEngine.SceneManagement.SceneManager.GetActiveScene().name=="SandboxBattle"){
                if(Command(new Rect(951,165,289,46),WardenText("Прикрой носителя","Cover the carrier"))){
                    if(networkActive)ArenaSend("{\"type\":\"repeat-step\",\"step\":5,\"returnTrip\":true}");
                    else {
                        flanks=FindFlanks();
                        if(flanks!=null){flankResult=new FlankResult();flankMoving=false;}
                    }
                    flankRequestUntil=Time.unscaledTime+3;
                }
                if(Time.unscaledTime<flankRequestUntil)
                    Text(WardenText("Попробуй с открытого места.","Try from an open area."),914,220,333,34,smallStyle);
                if(flankResult!=null&&flankResult.done){
                    string route=flankResult.side?WardenText("B · ОБХОД","B · FLANK"):WardenText("A · ПРЯМО","A · DIRECT");
                    Text(route+" · "+FlankTimes(flankResult),450,168,492,44,smallStyle);
                    Text(flankResult.returning?WardenText("Назад ","Return ")+flankResult.back.ToString("0.0")+" s  ·  "+
                        (flankResult.tagged?WardenText("Перехват","Tagged"):WardenText("Ушёл","Clear")):(GameLanguage.Current=="en"?en:ru)[3],450,219,460,38,smallStyle);
                    return;
                }
            }
            if(trainingDrill&&trainingStep==4){
                Text(WardenText("СМЕНА УКРЫТИЯ","CHANGE COVER"),460,172,770,32);
                string hint=coverStage==0?WardenText("Подъедь к стене ближе чем на 5 м.","Move within 5 m of a wall."):
                    coverStage==1?WardenText("Отъедь от исходной позиции на 3 м и выстрели.","Move 3 m from your starting point and fire."):
                    WardenText("Смени позицию на 8 м.","Move 8 m from your firing position.");
                Text(hint,460,218,770,45,smallStyle);
                return;
            }
            Text(WardenText("ОБУЧЕНИЕ · ШАГ ","TRAINING · STEP ")+Mathf.Min(trainingStep+1,4)+" / 4",460,172,770,32);
            Text((GameLanguage.Current=="en"?en:ru)[Mathf.Clamp(trainingStep,0,3)],460,218,770,45,smallStyle);
        }
        string RewardExplanation()
        {
            if(serverReward==null)return WardenText("Ожидается подтверждение награды…","Waiting for reward confirmation…");
            string reason;
            switch(serverReward.reason)
            {
                case "training": reason=WardenText("Обучение не выдаёт кристаллы. Следующий шаг — зачистка на сложности «Новичок».","Training awards no crystals. Next: Elimination on Rookie difficulty.");break;
                case "practice": reason=WardenText("Служебная тренировочная комната: без наград.","Practice room: no rewards.");break;
                case "victory_required": reason=WardenText("За одиночную операцию нужна победа.","A solo operation requires victory.");break;
                case "activity_required": reason=WardenText("Активная игра: ","Active play: ")+serverReward.activeSeconds+" / "+serverReward.requiredSeconds+WardenText(" с. Двигайся или стреляй во время боя."," s. Move or fire during the battle.");break;
                case "participants_required": reason=WardenText("Нужны два аккаунта с 60 секундами активной игры.","Two accounts must each complete 60 seconds of active play.");break;
                case "balance_cap": reason=WardenText("Достигнут предел баланса.","The balance limit has been reached.");break;
                case "complete": reason=WardenText("Основа и бонус: (","Base and bonus: (")+serverReward.@base+" + "+serverReward.bonus+") × "+serverReward.multiplier.ToString("0.#");break;
                default: reason=WardenText("Условия выдачи награды не выполнены.","The reward conditions were not met.");break;
            }
            return WardenText("Награда: ","Reward: ")+serverReward.award+WardenText(" кристаллов. "," crystals. ")+reason;
        }
    }
}
