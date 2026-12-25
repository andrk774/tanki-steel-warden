using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.AI;
using UnityEditor;
using UnityEditor.SceneManagement;

namespace TankiIntegration.Editor
{
    public static class FrontierInstaller
    {
        // Half-layouts are rotated 180 degrees to give each team identical access.
        // x, z, width, depth, height
        static readonly int[][] layouts = {
            new[]{32,20,20,12,8, 15,-13,9,16,4, 49,-6,10,10,5, 6,35,15,7,3, 22,6,6,5,2},
            new[]{28,27,13,12,20, 27,-19,14,15,12, 51,6,10,18,9, 8,14,8,9,6, 10,-36,10,8,4, 20,-7,5,5,2},
            new[]{36,18,10,11,4, 23,-21,9,10,4, 52,-10,8,9,4, 21,35,9,7,3, 19,9,6,6,3},
            new[]{28,17,13,10,6, 40,-20,13,10,8, 16,-10,7,9,3, 19,32,10,9,5, 53,7,7,8,4},
            new[]{34,25,22,6,6, 16,13,6,16,3, 20,-19,18,6,3, 49,-7,6,17,6, 6,-35,6,13,3, 35,-8,9,5,3},
            new[]{16,18,11,15,26, 39,-22,14,10,18, 47,10,12,11,22, 22,-8,10,6,7, 8,39,9,8,4, 32,6,5,5,3},
            new[]{18,15,14,8,4, 37,15,14,8,4, 26,-16,21,8,5, 49,-19,9,14,6, 8,30,8,8,4, 52,5,6,14,3, 13,-6,5,5,3},
            new[]{21,8,10,6,6, 44,-12,10,14,5, 33,24,18,7,4, 21,-26,10,9,7, 52,20,6,13,5, 15,-11,5,10,4},
            new[]{28,19,23,9,15, 48,-12,10,20,9, 18,-15,9,12,6, 9,29,9,15,4, 34,-26,16,7,12, 10,9,6,5,3, 52,21,7,7,3},
            new[]{26,-17,21,9,7, 49,13,10,21,12, 20,13,9,12,5, 52,-21,8,10,4, 32,26,12,7,4, 13,-6,6,5,3},
            // Station: twin sheds beside a through railway, staggered freight cars.
            new[]{25,19,24,10,9, 44,-16,14,14,6, 15,-14,6,17,4, 49,21,6,14,4, 8,36,7,8,3, 29,-27,11,5,3, 30,-9,12,4,2},
            // Breakwater: a lock, three crossings and a recessed central approach.
            new[]{19,20,12,9,6, 39,22,11,12,8, 45,-18,14,8,5, 24,-18,9,18,4, 54,7,5,6,3, 11,-9,7,6,3},
            // Mesa: segmented ridges, a broad saddle and two dog-leg cuts.
            new[]{35,-20,25,8,8, 14,11,10,10,4, 25,25,8,14,6, 49,19,11,15,10, 12,-24,8,16,5, 49,-8,12,5,3, 31,11,9,6,3},
            // Aurora radar: parallel instrument sheds and a staggered open approach.
            new[]{15,20,9,16,6, 37,23,19,8,9, 49,-14,9,15,7, 19,-17,13,8,4, 28,9,8,5,3, 8,-32,7,11,5, 41,-7,5,4,3},
            // Glacier relay: three bridges, transverse depots and a protected turn.
            new[]{21,-21,17,7,7, 16,14,7,11,4, 41,16,16,9,6, 51,-22,7,13,10, 26,-8,9,4,3, 53,8,6,5,3}
        };

        public static void Install()
        {
            for(int i=0;i<layouts.Length;i++){
                string name=Frontiers.Names[i],path="Assets/Scenes/"+name+".unity";
                if(!File.Exists(path))Create(i,name,path);
                if(!EditorBuildSettings.scenes.Any(s=>s.path==path))
                    EditorBuildSettings.scenes=EditorBuildSettings.scenes.Concat(new[]{new EditorBuildSettingsScene(path,true)}).ToArray();
            }
            AssetDatabase.SaveAssets();
        }

        static void Create(int i,string name,string path)
        {
            var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
            var root=new GameObject(name+" terrain").transform;
            void Block(string label,float x,float z,float w,float d,float h,float bottom=0){
                var g=new GameObject(label);g.layer=SandboxBattle.WorldLayer;
                g.transform.SetParent(root);g.transform.position=new Vector3(x,bottom+h*.5f,z);
                g.AddComponent<BoxCollider>().size=new Vector3(w,h,d);
            }
            bool channel=i==2||i==3||i==7||i==9||i==11||i==14;
            if(!channel)Block("Ground",0,0,132,116,2,-2);
            foreach(int s in new[]{-1,1}){
                Block("Perimeter",65*s,0,2,116,2);
                Block("Perimeter",0,57*s,128,2,2);
                if(channel){
                    Block("Ground",36*s,0,60,116,2,-2);
                    if(i==7){
                        Block("Bridge",0,19*s,12,10,1,-1);
                        Block("Bridge",0,43*s,12,13,1,-1);
                    }else Block("Bridge",0,32*s,12,14,1,-1);
                }
                // Protect both rows from direct fire from B. Leave flanking exits.
                foreach(int side in new[]{-1,1})
                    Block("Blast screen",side*32.5f,s*35,17,2.5f,2.6f);
                var a=layouts[i];
                for(int j=0;j<a.Length;j+=5)Block("Cover",s*a[j],s*a[j+1],a[j+2],a[j+3],a[j+4]);
            }
            if(channel)Block("Bridge",0,0,12,16,1,-1);
            var sources=new List<NavMeshBuildSource>();
            NavMeshBuilder.CollectSources(root,1<<SandboxBattle.WorldLayer,NavMeshCollectGeometry.PhysicsColliders,0,new List<NavMeshBuildMarkup>(),sources);
            var cfg=NavMesh.GetSettingsByID(0);
            cfg.agentRadius=2.3f;cfg.agentHeight=3;cfg.agentClimb=.65f;cfg.agentSlope=38;cfg.overrideVoxelSize=true;cfg.voxelSize=.25f;
            var nav=NavMeshBuilder.BuildNavMeshData(cfg,sources,new Bounds(Vector3.zero,new Vector3(150,70,135)),Vector3.zero,Quaternion.identity);
            string asset="Assets/TankiIntegration/Generated/Arenas/"+name+" open navigation.asset";
            if(File.Exists(asset))throw new InvalidOperationException("Existing navigation without scene "+name);
            AssetDatabase.CreateAsset(nav,asset);
            var handle=NavMesh.AddNavMeshData(nav);
            try{
                var battle=new GameObject("Arena mission").AddComponent<SandboxBattle>();
                battle.navigation=nav;
                battle.interfaceFont=AssetDatabase.LoadAssetAtPath<Font>("Assets/TextMesh Pro/Fonts/LiberationSans.ttf");
                var spots=new List<Vector3>();
                foreach(int x in new[]{-46,46, -32,32})
                    foreach(int sign in new[]{1,-1})spots.Add(new Vector3(x,0,Math.Sign(x)*sign*42));
                // First two are opposite corners for the initial view and offline AI.
                var tmp=spots[1];spots[1]=spots[2];spots[2]=tmp;
                foreach(var p in spots.Concat(Frontiers.Points(i))){
                    if(!NavMesh.SamplePosition(p,out var hit,.5f,NavMesh.AllAreas))throw new Exception(name+" invalid spot "+p);
                    var route=new NavMeshPath();
                    if(!NavMesh.CalculatePath(Vector3.zero,hit.position,NavMesh.AllAreas,route)||route.status!=NavMeshPathStatus.PathComplete)
                        throw new Exception(name+" disconnected "+p);
                }
                battle.spawnPoints=spots.ToArray();
                if(!EditorSceneManager.SaveScene(scene,path))throw new IOException(path);
                Debug.Log("FRONTIER_READY "+name+" 8 starts, 3 objectives");
            }finally{handle.Remove();}
        }
    }
}
