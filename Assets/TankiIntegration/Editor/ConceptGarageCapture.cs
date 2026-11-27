using System.IO;
using System.Linq;
using System.Reflection;
using UnityEditor.SceneManagement;
using UnityEngine;
namespace TankiIntegration.Editor
{
 public static class ConceptGarageCapture
 {
  static bool modules;
  public static void CaptureModules(){modules=true;Capture();}
  public static void Capture(){
   EditorSceneManager.OpenScene("Assets/Scenes/Garage.unity");var menu=Object.FindObjectOfType<GarageMenu>();var info=Object.FindObjectOfType<GameInfoSaver>();
   info.chosenHull=info.tanksList.allHulls.First(h=>h&&h.Name=="H06");info.chosenTurret=info.tanksList.allTurrets.First(t=>t&&t.Name=="T06");info.chosenSkin=info.skinsList.allSkins.FirstOrDefault(s=>s && !s.Name.StartsWith("Skin "));info.enterName="Commander";
   var currency=(Currency)System.Runtime.Serialization.FormatterServices.GetUninitializedObject(typeof(Currency));typeof(GameInfoSaver).GetProperty("CurrencyProp").SetValue(info,currency);
   var flags=BindingFlags.NonPublic|BindingFlags.Instance;typeof(GarageMenu).GetField("info",flags).SetValue(menu,info);typeof(GarageMenu).GetField("levels",flags).SetValue(menu,new[]{"SandboxBattle","FoundryBattle","QuarryBattle"});
   foreach(string method in new[]{"BuildHangar","BuildInterface","RefreshTank"})typeof(GarageMenu).GetMethod(method,flags).Invoke(menu,null);
   var tank=GameObject.Find("Tank display");int count=tank.GetComponentsInChildren<Renderer>().Length;
   for(int i=0;i<100;i++)typeof(GarageMenu).GetMethod("ChangeLevel",flags).Invoke(menu,new object[]{i%2==0?1:-1});
   if(count!=tank.GetComponentsInChildren<Renderer>().Length)throw new System.Exception("Map selector rebuilt tank preview");
   if(modules)typeof(GarageMenu).GetMethod("Modules",flags).Invoke(menu,null);
   var camera=GameObject.Find("Garage Camera").GetComponent<Camera>();var canvas=Object.FindObjectOfType<Canvas>();canvas.renderMode=RenderMode.ScreenSpaceCamera;canvas.worldCamera=camera;canvas.planeDistance=.5f;
   var target=new RenderTexture(1600,900,24);camera.targetTexture=target;Canvas.ForceUpdateCanvases();camera.Render();RenderTexture.active=target;
   var image=new Texture2D(1600,900,TextureFormat.RGB24,false);image.ReadPixels(new Rect(0,0,1600,900),0,0);image.Apply();Directory.CreateDirectory("Design");File.WriteAllBytes(modules?"Design/modules-cards.png":"Design/concept-series-garage.png",image.EncodeToPNG());
   RenderTexture.active=null;camera.targetTexture=null;Object.DestroyImmediate(image);Object.DestroyImmediate(target);Debug.Log("MAIN_MENU_PREVIEW_READY");
  }
 }
}
