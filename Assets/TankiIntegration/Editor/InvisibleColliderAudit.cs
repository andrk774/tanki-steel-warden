using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor.SceneManagement;
using UnityEngine;
namespace TankiIntegration.Editor
{
 public static class InvisibleColliderAudit
 {
  [Serializable] public class Entry {public string scene,path,type,classification;public bool active,trigger;public Vector3 center,size;}
  [Serializable] public class Report {public List<Entry> colliders=new List<Entry>();}
  public static void Run()
  {
   var report=new Report();
   foreach(var name in new[]{"SandboxBattle","FoundryBattle","QuarryBattle","Level 1","Level 2"})
   {
    var scene=EditorSceneManager.OpenScene("Assets/Scenes/"+name+".unity");
    foreach(var c in scene.GetRootGameObjects().SelectMany(g=>g.GetComponentsInChildren<Collider>(true)))
    {
     bool active=c.enabled&&c.gameObject.activeInHierarchy;
     bool visible=c is TerrainCollider&&c.GetComponent<Terrain>()&&c.GetComponent<Terrain>().enabled;var branch=c.transform;
     for(int i=0;i<3&&branch!=null;i++,branch=branch.parent)
      if(branch.GetComponentsInChildren<Renderer>().Any(r=>{var bounds=r.bounds;bounds.Expand(.1f);return r.enabled&&r.gameObject.activeInHierarchy&&bounds.Intersects(c.bounds);})){visible=true;break;}
     string hierarchy=c.name;for(var p=c.transform.parent;p!=null;p=p.parent)hierarchy=p.name+"/"+hierarchy;
     report.colliders.Add(new Entry{scene=name,path=hierarchy,type=c.GetType().Name,active=active,trigger=c.isTrigger,center=c.bounds.center,size=c.bounds.size,classification=!active?"disabled":c.isTrigger?"trigger":visible?"overlaps-visible-geometry":"review-no-nearby-visible-geometry"});
    }
   }
   var target=Path.GetFullPath("../.qa/invisible-collider-audit.json");File.WriteAllText(target,JsonUtility.ToJson(report,true));
   Debug.Log("COLLIDER_AUDIT: "+report.colliders.Count+" total, "+report.colliders.Count(c=>c.classification=="review-no-nearby-visible-geometry")+" require review; "+target);
  }
 }
}
