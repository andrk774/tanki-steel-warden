using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration.Editor
{
    public static class OpenArenaInstaller
    {
        public static void Install()
        {
            foreach(var name in new[]{"SandboxBattle","FoundryBattle","QuarryBattle"})
            {
                var scene=EditorSceneManager.OpenScene("Assets/Scenes/"+name+".unity");
                var battle=Object.FindObjectOfType<SandboxBattle>();
                int legacyVolumes=0;
                foreach(var t in scene.GetRootGameObjects().SelectMany(g=>g.GetComponentsInChildren<Transform>(true)))
                {
                    // Imported legacy perimeter gameplay volumes have no renderer.
                    // Their BoxColliders must not become solid walls or NavMesh obstacles.
                    if(name=="SandboxBattle"&&(t.name=="PuntativeGeom"||t.name.StartsWith("PuntativeGeom (")))
                    {
                        if(t.GetComponent<Renderer>())throw new System.Exception("Unexpected renderer on legacy perimeter volume: "+t.name);
                        t.gameObject.SetActive(false);legacyVolumes++;
                    }
                    // Only perimeter objects, never road kerbs or combat cover.
                    if(t.name.StartsWith("Boundary ") || t.name.StartsWith("End_Border") || t.name.StartsWith("Sandbox_Border") || t.name=="Perimeter post" || t.name=="Safety railing")
                        t.gameObject.SetActive(false);
                }
                if(name=="SandboxBattle")
                {
                    if(legacyVolumes!=4)throw new System.Exception("Expected four original Sandbox perimeter volumes, found "+legacyVolumes);
                    Debug.Log("SANDBOX_PERIMETER_VOLUMES_DISABLED: "+legacyVolumes);
                }
                var ground=scene.GetRootGameObjects().FirstOrDefault(g=>g.name=="Open arena ground");
                if(!ground)
                {
                    ground=GameObject.CreatePrimitive(PrimitiveType.Cube);ground.name="Open arena ground";
                    ground.layer=SandboxBattle.WorldLayer;ground.isStatic=true;
                    ground.transform.position=new Vector3(0,-1.05f,0);ground.transform.localScale=new Vector3(600,2,600);
                    var material=AssetDatabase.LoadAssetAtPath<Material>("Assets/TankiIntegration/Generated/Arenas/"+(name=="QuarryBattle"?"Quarry gravel":name=="FoundryBattle"?"FoundryBattle ground":"Quarry gravel")+".mat");
                    ground.GetComponent<Renderer>().sharedMaterial=material;
                }
                Physics.SyncTransforms();
                var sources=new List<NavMeshBuildSource>();
                NavMeshBuilder.CollectSources(new Bounds(Vector3.zero,new Vector3(610,150,610)),1<<SandboxBattle.WorldLayer,NavMeshCollectGeometry.PhysicsColliders,0,new List<NavMeshBuildMarkup>(),sources);
                var settings=NavMesh.GetSettingsByID(0);settings.agentRadius=2.3f;settings.agentHeight=3;settings.agentClimb=.65f;settings.agentSlope=38;
                settings.overrideVoxelSize=true;settings.voxelSize=.3f;
                var data=NavMeshBuilder.BuildNavMeshData(settings,sources,new Bounds(Vector3.zero,new Vector3(610,150,610)),Vector3.zero,Quaternion.identity);
                if(!data)throw new System.Exception("Open arena navigation failed: "+name);
                string path="Assets/TankiIntegration/Generated/Arenas/"+name+" open navigation.asset";
                var existing=AssetDatabase.LoadAssetAtPath<NavMeshData>(path);
                if(existing){EditorUtility.CopySerialized(data,existing);Object.DestroyImmediate(data);data=existing;}else AssetDatabase.CreateAsset(data,path);
                battle.navigation=data;EditorUtility.SetDirty(battle);
                EditorSceneManager.MarkSceneDirty(scene);EditorSceneManager.SaveScene(scene);
                Debug.Log("OPEN_ARENA_READY: "+name);
            }
            AssetDatabase.SaveAssets();
        }
    }
}
