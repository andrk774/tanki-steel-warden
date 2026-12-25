using System.IO;
using System.Linq;
using System.Reflection;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace TankiIntegration.Editor
{
    // Batch-mode check. No player save, profile, scene save or network calls.
    public static class TacticsValidation
    {
        const BindingFlags Hidden=BindingFlags.NonPublic|BindingFlags.Instance;
        static int checks;
        static void Check(bool ok,string message){
            if(!ok)throw new System.Exception("Tactics: "+message);
            checks++;
        }

        public static void Run()
        {
            checks=0;
            Directory.CreateDirectory("Builds");
            CameraValidation.Validate();
            var p=new SandboxBattle.ControlPoint{blue=1,red=1};
            Check(p.ContestPulse(2)&&p.ContestPulse(3.49f),"contest starts");
            Check(!p.ContestPulse(3.5f)&&!p.ContestPulse(9),"repeat pulse");
            p.red=0; Check(!p.ContestPulse(10),"resolved");
            p.red=2; Check(p.ContestPulse(11),"new contest");
            Check(!SandboxBattle.CanSurvey(false,true,false),"respawning player");
            Check(!SandboxBattle.CanSurvey(true,true,true),"finished round");
            Check(SandboxBattle.CanSurvey(true,true,false),"dedicated spectator");
            var flag=new SandboxBattle.CupFlag();
            Check(!SandboxBattle.FlagAway(flag),"home");
            flag.bearer="rival";Check(SandboxBattle.FlagAway(flag),"stolen");
            flag.bearer=null;flag.reset=2;Check(SandboxBattle.FlagAway(flag),"dropped");
            flag.reset=0;Check(!SandboxBattle.FlagAway(flag),"returned");
            Check(SandboxBattle.InGate(Vector3.right*3,Vector3.zero),"gate boundary");
            Check(!SandboxBattle.InGate(Vector3.up*3,Vector3.zero),"other floor");
            Check(SandboxBattle.FlagOrder(false,true,true,false)=="ВЕРНИ ФЛАГ","priority when both flags away");
            Check(SandboxBattle.FlagOrder(false,false,true,false)=="ПРИКРОЙ СВОЕГО","escort after return");
            foreach(int side in new[]{-1,1}){
                int stage=0;
                Check(SandboxBattle.FreightStep(stage,SandboxBattle.FreightTarget(2,side))==0,"no skipping");
                for(int n=0;n<3;n++){
                    stage=SandboxBattle.FreightStep(stage,SandboxBattle.FreightTarget(n,side));
                    Check(stage==n+1,"freight stage");
                }
                Check(SandboxBattle.FreightStep(stage,SandboxBattle.FreightTarget(2,side))==3,"single finish");
            }
            var mid=new Vector3(.5f,.5f,3);
            Check(BattleEffects.MuzzleOpacity(.32f,0,mid)<=.11f,"close smoke");
            Check(BattleEffects.MuzzleOpacity(.32f,.2f,mid)==0,"sight at 200 ms");
            Check(BattleEffects.MuzzleOpacity(.32f,.2f,new Vector3(.1f,.8f,3))==.32f,"smoke at edge");
            Garage();
            Foundry();
            Debug.Log("TACTICS_VALIDATED "+checks);
        }

        static void Garage()
        {
            EditorSceneManager.OpenScene("Assets/Scenes/Garage.unity");
            var menu=Object.FindObjectOfType<GarageMenu>();
            var info=Object.FindObjectOfType<GameInfoSaver>();
            var original=info.chosenHull=info.tanksList.allHulls.First(h=>h&&h.Name=="H06");
            info.chosenTurret=info.tanksList.allTurrets.First(t=>t&&t.Name=="T06");
            info.chosenSkin=null;info.enterName="Pilot";
            var currency=System.Runtime.Serialization.FormatterServices.GetUninitializedObject(typeof(Currency));
            typeof(GameInfoSaver).GetProperty("CurrencyProp").SetValue(info,currency);
            var type=typeof(GarageMenu);
            object Read(string key)=>type.GetField(key,Hidden).GetValue(menu);
            void Call(string key,params object[] args)=>type.GetMethod(key,Hidden).Invoke(menu,args);
            type.GetField("info",Hidden).SetValue(menu,info);
            type.GetField("levels",Hidden).SetValue(menu,new[]{"SandboxBattle","FoundryBattle"});
            Call("BuildHangar");Call("BuildInterface");Call("RefreshTank");
            Call("OpenCatalog",0);
            var cam=GameObject.Find("Garage Camera").GetComponent<Camera>();
            var ui=(Canvas)Read("canvas");
            ui.renderMode=RenderMode.ScreenSpaceCamera;ui.worldCamera=cam;ui.planeDistance=.5f;
            var eye=cam.transform.position;
            float fov=cam.fieldOfView;
            Call("PinKit");
            Check((TankHull)Read("pinnedHull")==original,"pin A");
            Call("SwitchEquipmentTab",1);
            Call("SelectPart",(int)Read("selectedPart")==0?1:0);
            var other=(TankTurret)Read("previewTurret");
            Check(other!=info.chosenTurret,"alternate gun");
            Call("SwitchEquipmentTab",2);
            Call("SelectPart",1);
            Check((TankTurret)Read("previewTurret")==other && (SkinCard)Read("previewSkin")!=null,"B persists across tabs");
            Capture(cam,"comparison-B");
            Call("ToggleKit");
            Check((bool)Read("viewPinned")&&cam.transform.position==eye&&cam.fieldOfView==fov,"same camera for A");
            Check(!((UnityEngine.UI.Button)Read("equipAction")).interactable,"A is read-only");
            Capture(cam,"comparison-A");
            Call("ToggleKit");
            Check(!(bool)Read("viewPinned")&&info.chosenSkin==null&&info.chosenHull==original,"no inventory writes");
        }

        static void Foundry()
        {
            EditorSceneManager.OpenScene("Assets/Scenes/FoundryBattle.unity");
            var root=GameObject.Find("FoundryBattle terrain");
            Check(root && root.GetComponentsInChildren<Transform>().Count(t=>t.name=="Ramp")==2,"two ramps");
            int before=root.GetComponentsInChildren<Collider>().Length;
            typeof(SandboxBattle).Assembly.GetType("TankiIntegration.FoundryArt").GetMethod("Install").Invoke(null,null);
            Check(GameObject.Find("Foundry architecture") && before==root.GetComponentsInChildren<Collider>().Length,"no added collision");
            var cam=new GameObject("Test view").AddComponent<Camera>();
            cam.transform.position=new Vector3(3,7,31);cam.transform.LookAt(new Vector3(0,2,12));
            var sun=new GameObject("Sun").AddComponent<Light>();sun.type=LightType.Directional;
            RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight=new Color(.5f,.54f,.65f);
            RenderSettings.fog=false;
            sun.transform.rotation=Quaternion.Euler(47,30,0);
            Capture(cam,"foundry");
            sun.transform.rotation=Quaternion.Euler(13,180,0);
            Capture(cam,"foundry-dawn");
            cam.transform.position=new Vector3(-3,7,-31);cam.transform.LookAt(new Vector3(0,2,-12));
            sun.transform.rotation=Quaternion.Euler(18,182,0);
            Capture(cam,"foundry-backlight");
        }

        static void Capture(Camera camera,string file)
        {
            var target=RenderTexture.GetTemporary(1280,720,24);
            var previous=RenderTexture.active;
            var image=new Texture2D(1280,720,TextureFormat.RGB24,false);
            try{
                camera.targetTexture=target;
                Canvas.ForceUpdateCanvases();camera.Render();RenderTexture.active=target;
                image.ReadPixels(new Rect(0,0,1280,720),0,0);image.Apply();
                File.WriteAllBytes("Builds/"+file+".png",image.EncodeToPNG());
            }finally{
                camera.targetTexture=null;RenderTexture.active=previous;
                Object.DestroyImmediate(image);RenderTexture.ReleaseTemporary(target);
            }
        }
    }
}
