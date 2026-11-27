using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.SceneManagement;

namespace TankiIntegration.Editor
{
    public static class SandboxBattleInstaller
    {
        public const string ScenePath="Assets/Scenes/SandboxBattle.unity";
        const string NavPath="Assets/TankiIntegration/Generated/Sandbox/BattleNavigation.asset";
        static bool rebuild;
        [MenuItem("Tanki/Install Sandbox battle")]
        public static void Install()
        {
            SandboxImporter.Import();
            ConfigureMapTextures();
            if(rebuild || !File.Exists(ScenePath))
            {
                var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
                var map=(GameObject)PrefabUtility.InstantiatePrefab(AssetDatabase.LoadAssetAtPath<GameObject>("Assets/TankiIntegration/Generated/Sandbox/Sandbox.prefab"));
                foreach(var t in map.GetComponentsInChildren<Transform>(true))
                {t.gameObject.layer=SandboxBattle.WorldLayer;GameObjectUtility.SetStaticEditorFlags(t.gameObject,StaticEditorFlags.BatchingStatic);}
                var sources=new List<NavMeshBuildSource>();
                NavMeshBuilder.CollectSources(map.transform,1<<SandboxBattle.WorldLayer,NavMeshCollectGeometry.PhysicsColliders,0,new List<NavMeshBuildMarkup>(),sources);
                var settings=NavMesh.GetSettingsByID(0);settings.agentRadius=2.3f;settings.agentHeight=3;settings.agentClimb=.65f;settings.agentSlope=38;
                settings.overrideVoxelSize=true;settings.voxelSize=.3f;settings.minRegionArea=12;
                var data=NavMeshBuilder.BuildNavMeshData(settings,sources,new Bounds(Vector3.zero,new Vector3(420,100,420)),Vector3.zero,Quaternion.identity);
                if(!data)throw new InvalidOperationException("Sandbox navigation bake failed");
                var existing=AssetDatabase.LoadAssetAtPath<NavMeshData>(NavPath);
                if(existing){EditorUtility.CopySerialized(data,existing);UnityEngine.Object.DestroyImmediate(data);data=existing;}
                else AssetDatabase.CreateAsset(data,NavPath);
                var instance=NavMesh.AddNavMeshData(data);
                try
                {
                    Physics.SyncTransforms();
                    var candidates=new List<Vector3>();
                    for(float x=-100;x<=100;x+=8)for(float z=-100;z<=100;z+=8)
                    {
                        if(!Physics.Raycast(new Vector3(x,45,z),Vector3.down,out var floor,75,1<<SandboxBattle.WorldLayer) || floor.normal.y<.85f || floor.point.y>7)continue;
                        if(NavMesh.SamplePosition(floor.point,out var sample,1.5f,NavMesh.AllAreas) &&
                            !Physics.CheckBox(sample.position+Vector3.up*2,new Vector3(5,1.7f,5),Quaternion.identity,1<<SandboxBattle.WorldLayer))candidates.Add(sample.position);
                    }
                    if(candidates.Count<10)throw new InvalidOperationException("Not enough ground-level spawn candidates: "+candidates.Count);
                    Vector3 start=Vector3.zero;List<Vector3> reachable=null;
                    // Prefer the village roads; select one connected component with room for all opponents.
                    foreach(var candidate in candidates.OrderBy(v=>Vector3.Distance(v,new Vector3(-28,0,-28))))
                    {
                        var connected=candidates.Where(v=>Vector3.Distance(v,candidate)>28 && Vector3.Distance(v,candidate)<80 && Reachable(candidate,v)).ToList();
                        if(connected.Count<12)continue;start=candidate;reachable=connected;break;
                    }
                    if(reachable==null)throw new InvalidOperationException("No connected combat region with four spawns");
                    var points=new List<Vector3>{start};
                    for(int i=0;i<3;i++)
                    {
                        var next=reachable.Where(v=>points.All(p=>Vector3.Distance(p,v)>18)).OrderBy(v=>Mathf.Abs(Vector3.Distance(start,v)-(32+i*13))).First();
                        points.Add(next);reachable.Remove(next);
                    }
                    var battle=new GameObject("Sandbox mission").AddComponent<SandboxBattle>();battle.navigation=data;battle.spawnPoints=points.ToArray();
                    battle.interfaceFont=AssetDatabase.LoadAssetAtPath<Font>("Assets/TextMesh Pro/Fonts/LiberationSans.ttf");
                    EditorSceneManager.SaveScene(scene,ScenePath);
                    Directory.CreateDirectory("Builds");
                    File.WriteAllText("Builds/sandbox-navigation.json",JsonUtility.ToJson(new NavReport{sources=sources.Count,candidates=candidates.Count,points=points.ToArray(),triangles=NavMesh.CalculateTriangulation().indices.Length/3},true));
                    Debug.Log("SANDBOX_NAV_READY: sources="+sources.Count+"; candidates="+candidates.Count+"; spawns="+string.Join(" / ",points));
                }
                finally{instance.Remove();}
            }
            // The old spawn sits inside decorative shrubs without colliders. Move onto
            // the adjacent paved lane, keeping the existing connected navigation bake.
            var installedScene=EditorSceneManager.OpenScene(ScenePath);
            var installed=UnityEngine.Object.FindObjectOfType<SandboxBattle>();
            if(installed && installed.spawnPoints.Length>0 && installed.spawnPoints[0].x<-19 && installed.spawnPoints[0].z<-27)
            {
                var nav=NavMesh.AddNavMeshData(installed.navigation);
                try
                {
                    if(!NavMesh.SamplePosition(new Vector3(-12,3.1f,-28),out var road,.5f,NavMesh.AllAreas) || !Reachable(installed.spawnPoints[0],road.position))
                        throw new InvalidOperationException("Road spawn must be on connected navigation");
                    installed.spawnPoints[0]=road.position;
                    EditorUtility.SetDirty(installed);EditorSceneManager.MarkSceneDirty(installedScene);EditorSceneManager.SaveScene(installedScene);
                }
                finally{nav.Remove();}
            }
            var scenes=EditorBuildSettings.scenes.Where(s=>s.path!=ScenePath).ToList();
            scenes.Add(new EditorBuildSettingsScene(ScenePath,true));EditorBuildSettings.scenes=scenes.ToArray();AssetDatabase.SaveAssets();
        }
        static bool Reachable(Vector3 a,Vector3 b){var path=new NavMeshPath();return NavMesh.CalculatePath(a,b,NavMesh.AllAreas,path)&&path.status==NavMeshPathStatus.PathComplete;}
        static void ConfigureMapTextures()
        {
            foreach(string path in Directory.GetFiles("Assets/TankiIntegration/Sandbox/Textures","*.png"))
            {
                var importer=(TextureImporter)AssetImporter.GetAtPath(path.Replace('\\','/'));
                var setting=importer.GetPlatformTextureSettings("WebGL");
                if(setting.overridden && setting.format==TextureImporterFormat.DXT5 && setting.maxTextureSize==1024)continue;
                setting.overridden=true;setting.format=TextureImporterFormat.DXT5;setting.maxTextureSize=1024;
                setting.textureCompression=TextureImporterCompression.CompressedHQ;setting.compressionQuality=80;
                importer.SetPlatformTextureSettings(setting);importer.SaveAndReimport();
            }
        }
        [Serializable] class NavReport{public int sources,candidates,triangles;public Vector3[] points;}
        public static void Build(){GarageInstaller.Install();Install();BrowserBuild.Build();}
        public static void RebuildAndBuild(){rebuild=true;Build();}
    }
}
