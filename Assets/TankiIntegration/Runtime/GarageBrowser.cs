using UnityEngine;
namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
        GameObject shell;
#if UNITY_WEBGL && !UNITY_EDITOR
        [System.Runtime.InteropServices.DllImport("__Internal")]
        static extern int WardenHangar(string state);
        [System.Serializable] class View
        {
            public string name,hull,gun,paint,module,map,title,version;
            public int crystals,index,total,armor,shield;
            public float speed;
            public WardenStyle style;
            public string[] paints,models;
        }
        float refreshAt;
        bool webActive;
        string lastView;
#endif
        void RefreshWebHangar()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            if(!shell||!info||!info.chosenHull||!info.chosenTurret)return;
            if(modal||equipmentRoot){
                if(webActive){WardenHangar("");webActive=false;shell.SetActive(true);lastView=null;}
                return;
            }
            if(webActive&&Time.unscaledTime<refreshAt)return;
            refreshAt=Time.unscaledTime+.35f;
            string hull=info.chosenHull.Name;
            var json=JsonUtility.ToJson(new View{
                models=WorkshopModels.Pack.ids,
                style=WardenStyle.Active,paints=System.Linq.Enumerable.ToArray(System.Linq.Enumerable.Select(System.Linq.Enumerable.Where(info.skinsList.unlockedSkins,s=>s),s=>s.Name)),
                name=info.enterName,crystals=info.CurrencyProp.Amount,hull=hull,gun=info.chosenTurret.Name,
                paint=info.chosenSkin?info.chosenSkin.Name:"",module=GameLanguage.Tr(BattleModule.Names[ModuleProgress.Slot(0)]),
                map=levels[levelIndex],title=GameLanguage.Tr(SandboxBattle.MapTitle(levels[levelIndex])),index=levelIndex,total=levels.Length,
                armor=Mathf.RoundToInt(BattleRules.Armor(hull)*BattleRules.ArmorMultiplier(hull)),
                shield=Mathf.RoundToInt(BattleRules.Shield(hull)),speed=BattleRules.MoveSpeed(hull)*BattleRules.SpeedMultiplier(hull),version=Application.version
            });
            if(json==lastView&&webActive)return;
            webActive=WardenHangar(json)==1;
            lastView=json;shell.SetActive(!webActive);
#endif
        }
        public void WebAction(string action)
        {
            if(!shell||loading||modal||equipmentRoot)return;
            if(action.StartsWith("style:"))SetStyle(action.Substring(6));
            switch(action){
                case "blitz":
                case "raid":
                    PlayerPrefs.SetInt("Sandbox.Mission",action=="blitz"?8:9);
                    PlayerPrefs.SetInt("Sandbox.Difficulty",1);
                    BattleEntry.Room=null;
                    BattleEntry.AutoStart=true;
                    StartCoroutine(Launch());
                    break;
                case "training":StartTraining();break;
                case "rooms":OpenLobby();break;
                case "play":StartCoroutine(Launch());break;
                case "previous":ChangeLevel(-1);break;
                case "next":ChangeLevel(1);break;
                case "hull":OpenCatalog(0);break;
                case "gun":OpenCatalog(1);break;
                case "paint":OpenCatalog(2);break;
                case "modules":Modules();break;
                case "help":Help();break;
                case "settings":Settings();break;
            }
#if UNITY_WEBGL && !UNITY_EDITOR
            refreshAt=0;
#endif
            RefreshWebHangar();
        }
    }
}
