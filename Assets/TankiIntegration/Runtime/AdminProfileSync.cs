using System;
using System.Collections;
using System.Linq;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;
namespace TankiIntegration
{
    public sealed class AdminProfileSync:MonoBehaviour
    {
        [Serializable] class ActionRequest {public string category,item;public int revision;}
        [Serializable] class Loadout {public string hull,gun,paint;}
        [Serializable] class Upgrade {public string part;public int level;}
        [Serializable] class Response {public bool trainingCompleted;public string id,name,error,role;public int balance,revision;public string[] inventory;public Upgrade[] upgrades;public Loadout loadout;public ModuleProgress modules;}
        public static bool DeveloperAllowed=>Online?instance&&instance.ready&&instance.role=="owner":Debug.isDebugBuild;
        string role="player";
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern int TankiCanvasFocused();
        public static bool InputFocused {
            get {
#if UNITY_WEBGL && !UNITY_EDITOR
                return Application.isFocused&&TankiCanvasFocused()!=0;
#else
                return Application.isFocused;
#endif
            }
        }
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern void TankiStartupStatus(string state,string message);
        public static void StartupStatus(string state,string message="") {
#if UNITY_WEBGL && !UNITY_EDITOR
            TankiStartupStatus(state,message);
#endif
        }
        static AdminProfileSync instance;
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern void TankiSceneChanged(string scene);
        void OnEnable(){UnityEngine.SceneManagement.SceneManager.activeSceneChanged+=SceneChanged;PublishScene();}
        void OnDisable(){UnityEngine.SceneManagement.SceneManager.activeSceneChanged-=SceneChanged;}
        void SceneChanged(UnityEngine.SceneManagement.Scene previous,UnityEngine.SceneManagement.Scene current){PublishScene();}
        void PublishScene(){
#if UNITY_WEBGL && !UNITY_EDITOR
            TankiSceneChanged(UnityEngine.SceneManagement.SceneManager.GetActiveScene().name);
#endif
        }
        public static bool Online=>Application.platform==RuntimePlatform.WebGLPlayer;
        public static bool Ready=>!Online||instance&&instance.ready;
        public static bool TrainingCompleted=>Online?instance&&instance.trainingCompleted:PlayerPrefs.GetInt("SteelWarden.TrainingCompleted",0)==1;
        bool trainingCompleted;
        bool ready,busy;int revision=-1;string error="Загрузка профиля…",url;
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Install(){if(!Online||instance)return;var go=new GameObject("Admin profile synchronization");DontDestroyOnLoad(go);instance=go.AddComponent<AdminProfileSync>();}
        IEnumerator Start()
        {
            url=new Uri(Application.absoluteURL).GetLeftPart(UriPartial.Authority);
            while(true){if(GameInfoSaver.instance&&!busy)yield return Send("/player/sync","{}",null);yield return new WaitForSecondsRealtime(3);}
        }
        public static void Action(string category,string item,System.Action<bool,string> done)
        {
            if(!instance||!instance.ready||instance.busy){done(false,"Профиль синхронизируется. Повторите действие.");return;}
            instance.StartCoroutine(instance.Send("/player/action",JsonUtility.ToJson(new ActionRequest{category=category,item=item,revision=instance.revision}),done));
        }
        IEnumerator Send(string endpoint,string json,System.Action<bool,string> done)
        {
            busy=true;bool success=false;string message="Нет связи с сервером";
            using(var request=new UnityWebRequest(url+endpoint,"POST"))
            {
                request.uploadHandler=new UploadHandlerRaw(Encoding.UTF8.GetBytes(json));request.downloadHandler=new DownloadHandlerBuffer();request.SetRequestHeader("Content-Type","application/json");request.timeout=8;
                yield return request.SendWebRequest();
                if(request.result==UnityWebRequest.Result.Success)
                {
                    try {
                        var p=JsonUtility.FromJson<Response>(request.downloadHandler.text);
                        if(p==null||string.IsNullOrEmpty(p.id)||p.loadout==null||p.inventory==null||p.balance<0||p.balance>2000000000)throw new InvalidOperationException("Некорректный ответ профиля");
                        Apply(p);role=p.role??"player";ready=true;success=true;message="Сохранено в аккаунте";
                    } catch(Exception ex) { message="Не удалось загрузить профиль: "+ex.Message;Debug.LogWarning(message); }
                }
                else if(request.responseCode>0){try{message=JsonUtility.FromJson<Response>(request.downloadHandler.text)?.error??message;}catch{}}
            }
            error=message;busy=false;if(!ready)StartupStatus("profile-error",message);done?.Invoke(success,message);
        }
        void Apply(Response p)
        {
            var info=GameInfoSaver.instance;if(!info)return;
            var ownedHulls=info.tanksList.allHulls.Where(h=>h&&p.inventory.Contains(h.Name)).ToList();
            var ownedGuns=info.tanksList.allTurrets.Where(t=>t&&p.inventory.Contains(t.Name)).ToList();
            if(ownedHulls.Count==0||ownedGuns.Count==0)throw new InvalidOperationException("В профиле нет доступного корпуса или башни. Обратитесь к администратору.");
            if(!ready&&!PlayerPrefs.HasKey("Garage.LegacyEquipmentBackup"))
            {
                var parts=info.tanksList.allHulls.Where(h=>h).Select(h=>h.Name).Concat(info.tanksList.allTurrets.Where(t=>t).Select(t=>t.Name));
                var backup=new Response{balance=info.CurrencyProp.Amount,inventory=info.tanksList.unlockedHulls.Where(h=>h).Select(h=>h.Name).Concat(info.tanksList.unlockedTurrets.Where(t=>t).Select(t=>t.Name)).Concat(info.skinsList.unlockedSkins.Where(s=>s).Select(s=>"paint:"+s.Name)).ToArray(),loadout=new Loadout{hull=info.chosenHull?info.chosenHull.Name:"",gun=info.chosenTurret?info.chosenTurret.Name:"",paint=info.chosenSkin?info.chosenSkin.Name:""},upgrades=parts.Select(part=>new Upgrade{part=part,level=BattleRules.Level(part)}).ToArray()};
                PlayerPrefs.SetString("Garage.LegacyEquipmentBackup",JsonUtility.ToJson(backup));PlayerPrefs.Save();
            }
            trainingCompleted=p.trainingCompleted;
            info.CurrencyProp.SetCurrency(p.balance);info.enterName=p.name;
            if(p.revision==revision&&ready)return;
            info.tanksList.unlockedHulls=ownedHulls;
            info.tanksList.unlockedTurrets=ownedGuns;
            info.skinsList.unlockedSkins=info.skinsList.allSkins.Where(s=>s&&p.inventory.Contains("paint:"+s.Name)).ToList();
            info.chosenHull=info.tanksList.unlockedHulls.Find(h=>h.Name==p.loadout.hull)??info.tanksList.unlockedHulls.First();
            info.chosenTurret=info.tanksList.unlockedTurrets.Find(t=>t.Name==p.loadout.gun)??info.tanksList.unlockedTurrets.First();
            info.chosenSkin=info.skinsList.unlockedSkins.Find(s=>s.Name==p.loadout.paint);info.hullTier=info.turretTier=0;
            foreach(var part in info.tanksList.allHulls.Where(h=>h).Select(h=>h.Name).Concat(info.tanksList.allTurrets.Where(t=>t).Select(t=>t.Name)))PlayerPrefs.SetInt("Sandbox.Upgrade."+part,p.upgrades?.FirstOrDefault(u=>u.part==part)?.level??0);
            if(!ready)WardenStyle.Load(p.id);
            p.modules?.Apply();revision=p.revision;info.SaveGame();PlayerPrefs.Save();
        }
        void OnGUI(){if(ready)return;GUI.depth=-100;GUI.Box(new Rect(0,0,Screen.width,Screen.height),"");GUI.Label(new Rect(Screen.width/2-240,Screen.height/2-30,480,100),GameLanguage.Tr(error));}
    }
}
