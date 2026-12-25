using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace TankiIntegration.Editor
{
    public static class BattleValidation
    {
        [Serializable] class Report {public string kind="geometry-and-rules";public int combinations;public List<string> checkedLoadouts=new List<string>();}
        public static void Validate()
        {
            var report=new Report();
            string[] hulls={"Wasp","Hunter","Titan","Dictator","Hornet","Viking","Mammoth"};
            string[] guns={"Smoky","Firebird","Twins","Railgun","M65 Vulcan"};
            var allHulls=new List<string>(hulls);
            var allGuns=new List<string>(guns);
            allHulls.AddRange(ConceptSeries.Hulls);
            allGuns.AddRange(ConceptSeries.Guns);
            foreach(string hull in allHulls)foreach(string gun in allGuns)
            {
                var body=Resources.Load<GameObject>("GarageParts/"+hull);var turret=Resources.Load<GameObject>("GarageParts/"+gun);
                string pack=gun=="Smoky"?"Titan":gun=="Twins"?"Hunter":gun;
                if(!body || !turret || body.GetComponentsInChildren<WardenTracks>().Length!=2 ||
                   (!ConceptSeries.Contains(hull) && !Resources.Load<TextAsset>("TrackGeometry/"+hull)) ||
                   !Resources.Load<TextAsset>("Warden"+hull) || !Resources.Load<TextAsset>("Warden"+pack))throw new Exception("Incomplete loadout "+hull+" / "+gun);
                foreach(var prefab in new[]{body,turret})
                {
                    var meshes=prefab.GetComponentsInChildren<MeshFilter>();
                    if(meshes.Length==0)throw new Exception("No geometry: "+prefab.name);
                    foreach(var filter in meshes)
                    {
                        if(!filter.sharedMesh || filter.sharedMesh.vertexCount==0)throw new Exception("Empty geometry: "+prefab.name);
                        var renderer=filter.GetComponent<Renderer>();if(!renderer || !renderer.sharedMaterial || !renderer.sharedMaterial.shader)throw new Exception("Missing material: "+prefab.name);
                    }
                }
                if(BattleRules.Range(gun)<=0 || BattleRules.Reload(gun)<=0 || BattleRules.Damage(gun)<=0)throw new Exception("Invalid weapon balance");
                report.checkedLoadouts.Add(hull+" / "+gun);report.combinations++;
            }
            File.WriteAllText("Builds/loadout-validation.json",JsonUtility.ToJson(report,true));
            Debug.Log("TANKI_LOADOUT_VALIDATED: "+report.combinations+" combinations (assets and rules; not a gameplay test)");
        }
    }
}
