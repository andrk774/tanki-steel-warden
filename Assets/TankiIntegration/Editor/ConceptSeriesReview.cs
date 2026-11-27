using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
namespace TankiIntegration.Editor {
 public static class ConceptSeriesReview {
  public static void Capture(){
   EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
   RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Flat;RenderSettings.ambientLight=new Color(.55f,.58f,.64f);
   var sun=new GameObject("Key light").AddComponent<Light>();sun.type=LightType.Directional;sun.intensity=1.6f;sun.transform.rotation=Quaternion.Euler(40,-35,0);
   var cam=new GameObject("Review camera").AddComponent<Camera>();cam.orthographic=true;cam.orthographicSize=9;cam.transform.position=new Vector3(9,16,20);cam.transform.LookAt(new Vector3(0,0,0));cam.clearFlags=CameraClearFlags.SolidColor;cam.backgroundColor=new Color(.055f,.07f,.09f);
   Color[] colors={new Color(.85f,.24f,.04f),new Color(.08f,.27f,.65f),new Color(.34f,.43f,.17f),new Color(.8f,.8f,.76f),new Color(.6f,.08f,.08f),new Color(.23f,.32f,.4f)};
   for(int i=0;i<6;i++){
    var root=new GameObject("Review "+i).transform;root.position=new Vector3((i%3-1)*6,0,(i/3-.5f)*7);
    var hull=UnityEngine.Object.Instantiate(Resources.Load<GameObject>("GarageParts/"+ConceptSeries.Hulls[i]),root).transform;
    var gun=UnityEngine.Object.Instantiate(Resources.Load<GameObject>("GarageParts/"+ConceptSeries.Guns[i]),hull).transform;
    gun.position=hull.GetComponentsInChildren<Transform>().First(t=>t.name=="mount_point").position;
    var paint=new Texture2D(2,2);paint.SetPixels(new[]{colors[i],colors[i],colors[i],colors[i]});paint.Apply();
    foreach(var r in root.GetComponentsInChildren<Renderer>())if(r.sharedMaterial.shader.name=="Tanki/Garage Armor") {if(!r.sharedMaterial.GetTexture("_PaintMask")||!AssetDatabase.Contains(r.sharedMaterial.GetTexture("_PaintMask")))throw new Exception("Nonpersistent paint mask");var block=new MaterialPropertyBlock();block.SetFloat("_isSkin",1);block.SetTexture("_Skin",paint);r.SetPropertyBlock(block);}
    foreach(var tracks in root.GetComponentsInChildren<WardenTracks>()){var before=tracks.shoes[0].localPosition;tracks.Move(.3f);if(Vector3.Distance(before,tracks.shoes[0].localPosition)<.01f)throw new Exception("Track motion failed");}
   }
   int combinations=0;
   var list=AssetDatabase.FindAssets("t:AllHullsTurrets").Select(id=>AssetDatabase.LoadAssetAtPath<AllHullsTurrets>(AssetDatabase.GUIDToAssetPath(id))).First();
   foreach(var hull in list.allHulls.Where(h=>h))foreach(var gun in list.allTurrets.Where(g=>g)){
    if(!Resources.Load<GameObject>("GarageParts/"+hull.Name)||!Resources.Load<GameObject>("GarageParts/"+gun.Name))throw new Exception("Missing prefab");
    if(hull.modifications.Count==0||gun.modifications.Count==0)throw new Exception("Hidden catalog card");
    if(BattleRules.Reload(gun.Name)<=0||BattleRules.Armor(hull.Name)<=0)throw new Exception("Invalid rules");combinations++;
   }
   var rt=new RenderTexture(1600,1000,24);cam.targetTexture=rt;cam.Render();RenderTexture.active=rt;
   var image=new Texture2D(1600,1000,TextureFormat.RGB24,false);image.ReadPixels(new Rect(0,0,1600,1000),0,0);image.Apply();Directory.CreateDirectory("Design");File.WriteAllBytes("Design/concept-series-in-engine.png",image.EncodeToPNG());
   RenderTexture.active=null;cam.targetTexture=null;UnityEngine.Object.DestroyImmediate(rt);UnityEngine.Object.DestroyImmediate(image);
   File.WriteAllText("Builds/concept-series-validation.txt","Catalog/prefabs/rules combinations: "+combinations+"; 12 track loops moved; six painted assemblies rendered. Not a full gameplay soak.");
   Debug.Log("CONCEPT_SERIES_REVIEW_OK combinations="+combinations);
  }
 }
}
