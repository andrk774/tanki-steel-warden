using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration.Editor
{
    public static class ExtraArenaInstaller
    {
        const string Folder="Assets/TankiIntegration/Generated/Arenas";
        public static void Install()
        {
            Directory.CreateDirectory(Folder);AssetDatabase.Refresh();
            Create("FoundryBattle",false);Create("QuarryBattle",true);QuarryArt.Install();AssetDatabase.SaveAssets();
        }
        static Material Material(string name,Color color,float metal=0)
        {
            string path=Folder+"/"+name+".mat";var m=AssetDatabase.LoadAssetAtPath<Material>(path);
            if(!m){m=new Material(Shader.Find("Standard"));AssetDatabase.CreateAsset(m,path);}
            m.color=color;m.SetFloat("_Metallic",metal);m.SetFloat("_Glossiness",.24f);return m;
        }
        static GameObject Box(Transform root,string name,Vector3 p,Vector3 size,Material mat)
        {
            var g=GameObject.CreatePrimitive(PrimitiveType.Cube);g.name=name;g.transform.SetParent(root);g.transform.position=p;g.transform.localScale=size;
            g.layer=SandboxBattle.WorldLayer;g.GetComponent<Renderer>().sharedMaterial=mat;g.isStatic=true;return g;
        }
        static void Create(string name,bool quarry)
        {
            string scenePath="Assets/Scenes/"+name+".unity";
            if(!File.Exists(scenePath))
            {
                var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);var root=new GameObject(name+" terrain").transform;
                var ground=Material(name+" ground",quarry?new Color(.43f,.37f,.26f):new Color(.22f,.25f,.28f));
                var wall=Material(name+" walls",quarry?new Color(.49f,.42f,.31f):new Color(.34f,.39f,.42f),quarry?0:.4f);
                var accent=Material(name+" accent",new Color(.8f,.43f,.09f),.3f);
                var dark=Material(name+" dark",new Color(.08f,.12f,.14f),.5f);
                Box(root,"Ground",new Vector3(0,-1,0),new Vector3(132,2,116),ground);
                foreach(float sign in new[]{-1f,1f})
                {
                    Box(root,"Boundary east/west",new Vector3(sign*65,4,0),new Vector3(2,10,116),wall);
                    Box(root,"Boundary north/south",new Vector3(0,4,sign*57),new Vector3(132,10,2),wall);
                }
                // A raised central objective, reached by two wide ramps.
                Box(root,"Central platform",new Vector3(0,1.5f,0),new Vector3(20,3,16),wall);
                foreach(float sign in new[]{-1f,1f})
                {
                    var ramp=Box(root,"Ramp",new Vector3(0,1.25f,sign*15),new Vector3(14,.6f,15),ground);
                    ramp.transform.rotation=Quaternion.Euler(sign*12,0,0);
                    for(int i=0;i<3;i++)
                    {
                        float x=sign*(22+i*11),z=(i%2==0?1:-1)*24;
                        if(quarry)
                        {
                            var rock=GameObject.CreatePrimitive(PrimitiveType.Sphere);rock.name="Rock outcrop";rock.transform.SetParent(root);rock.transform.position=new Vector3(x,1.7f,z);rock.transform.localScale=new Vector3(8,5+i,9);rock.layer=SandboxBattle.WorldLayer;rock.GetComponent<Renderer>().sharedMaterial=wall;rock.isStatic=true;
                            if(i==0)Box(root,"Terrace",new Vector3(sign*43,1,-13),new Vector3(13,2,14),wall);
                        }
                        else
                        {
                            Box(root,"Cargo container",new Vector3(x,2.5f,z),new Vector3(7,5,12),i%2==0?accent:wall);
                            for(int rib=0;rib<6;rib++)Box(root,"Container rib",new Vector3(x,2.6f,z-5+rib*2),new Vector3(7.15f,5.25f,.12f),dark);
                        }
                    }
                    if(!quarry)
                    {
                        var silo=GameObject.CreatePrimitive(PrimitiveType.Cylinder);silo.name="Industrial silo";silo.transform.SetParent(root);silo.transform.position=new Vector3(sign*50,6,36);silo.transform.localScale=new Vector3(10,6,10);silo.layer=SandboxBattle.WorldLayer;silo.GetComponent<Renderer>().sharedMaterial=wall;silo.isStatic=true;
                        Box(root,"Overhead gantry",new Vector3(sign*22,11,0),new Vector3(2,2,104),accent);
                        foreach(float z in new[]{-48f,48f})Box(root,"Gantry support",new Vector3(sign*22,5,z),new Vector3(2,10,2),dark);
                    }
                }
                for(int x=-5;x<=5;x++)for(int z=-4;z<=4;z++)
                    Box(root,"Paving joint",new Vector3(x*11,.015f,z*12),new Vector3(quarry?.1f:.16f,.03f,10),dark);
                var sources=new List<NavMeshBuildSource>();NavMeshBuilder.CollectSources(root,1<<SandboxBattle.WorldLayer,NavMeshCollectGeometry.PhysicsColliders,0,new List<NavMeshBuildMarkup>(),sources);
                var settings=NavMesh.GetSettingsByID(0);settings.agentRadius=2.3f;settings.agentHeight=3;settings.agentClimb=.65f;settings.agentSlope=38;settings.overrideVoxelSize=true;settings.voxelSize=.25f;
                var data=NavMeshBuilder.BuildNavMeshData(settings,sources,new Bounds(Vector3.zero,new Vector3(150,70,135)),Vector3.zero,Quaternion.identity);
                AssetDatabase.CreateAsset(data,Folder+"/"+name+" navigation.asset");var instance=NavMesh.AddNavMeshData(data);
                try
                {
                    var battle=new GameObject("Arena mission").AddComponent<SandboxBattle>();battle.navigation=data;battle.spawnPoints=new Vector3[4];
                    var candidates=new[]{new Vector3(-42,0,-39),new Vector3(42,0,39),new Vector3(42,0,-39),new Vector3(-42,0,39)};
                    for(int i=0;i<4;i++)
                    {
                        if(!NavMesh.SamplePosition(candidates[i],out var hit,5,NavMesh.AllAreas))throw new System.Exception("Arena spawn missing");battle.spawnPoints[i]=hit.position;
                        if(i>0){var path=new NavMeshPath();if(!NavMesh.CalculatePath(battle.spawnPoints[0],hit.position,NavMesh.AllAreas,path)||path.status!=NavMeshPathStatus.PathComplete)throw new System.Exception("Arena spawn disconnected");}
                    }
                    if(!NavMesh.SamplePosition(new Vector3(0,3,0),out var center,1,NavMesh.AllAreas))throw new System.Exception("Platform navigation missing");
                    var centerPath=new NavMeshPath();if(!NavMesh.CalculatePath(battle.spawnPoints[0],center.position,NavMesh.AllAreas,centerPath)||centerPath.status!=NavMeshPathStatus.PathComplete)throw new System.Exception("Platform ramps disconnected");
                    battle.interfaceFont=AssetDatabase.LoadAssetAtPath<Font>("Assets/TextMesh Pro/Fonts/LiberationSans.ttf");EditorSceneManager.SaveScene(scene,scenePath);
                }
                finally{instance.Remove();}
            }
            if(!EditorBuildSettings.scenes.Any(s=>s.path==scenePath))EditorBuildSettings.scenes=EditorBuildSettings.scenes.Concat(new[]{new EditorBuildSettingsScene(scenePath,true)}).ToArray();
        }
    }
}
