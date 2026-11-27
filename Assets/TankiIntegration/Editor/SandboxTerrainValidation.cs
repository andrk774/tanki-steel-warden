using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration.Editor
{
    // Uses the shipped map colliders and navigation, not a synthetic ramp.
    public static class SandboxTerrainValidation
    {
        [Serializable] public class Site {public Vector3 position;public float slope,edge;public Vector3[] route;}
        [Serializable] public class CameraFailure {public Vector3 origin,offset;public float clear;public bool originBlocked;}
        [Serializable] public class Report
        {
            public string scope="Static probes on reachable Sandbox navigation; routes for keyboard driving";
            public int samples,slopes,edges,cameraProbes,cameraBlocked,cameraIntersections;
            public float maxSlope;public List<Site> sites=new List<Site>();public Vector3[] tour;
            public List<CameraFailure> failures=new List<CameraFailure>();
        }
        public static void Validate()
        {
            ValidateScene(SandboxBattleInstaller.ScenePath);
        }
        public static void ValidateAll()
        {
            foreach(string scene in new[]{SandboxBattleInstaller.ScenePath,"Assets/Scenes/FoundryBattle.unity","Assets/Scenes/QuarryBattle.unity"})ValidateScene(scene);
        }
        static void ValidateScene(string scene)
        {
            EditorSceneManager.OpenScene(scene);
            var battle=UnityEngine.Object.FindObjectOfType<SandboxBattle>();
            var nav=NavMesh.AddNavMeshData(battle.navigation);var report=new Report();
            try
            {
                Physics.SyncTransforms();var mesh=NavMesh.CalculateTriangulation();var points=new List<Site>();
                int mask=1<<SandboxBattle.WorldLayer;var route=new NavMeshPath();
                int stride=1;
                for(int t=0;t<mesh.indices.Length/3;t+=stride)
                {
                    var p=(mesh.vertices[mesh.indices[t*3]]+mesh.vertices[mesh.indices[t*3+1]]+mesh.vertices[mesh.indices[t*3+2]])/3;
                    if(!NavMesh.CalculatePath(battle.spawnPoints[0],p,NavMesh.AllAreas,route) || route.status!=NavMeshPathStatus.PathComplete)continue;
                    if(!Physics.Raycast(p+Vector3.up*2,Vector3.down,out var floor,4,mask))continue;
                    float slope=Vector3.Angle(floor.normal,Vector3.up);
                    NavMesh.FindClosestEdge(p,out var edge,NavMesh.AllAreas);
                    report.samples++;if(slope>5)report.slopes++;if(edge.distance<.7f)report.edges++;
                    report.maxSlope=Mathf.Max(report.maxSlope,slope);
                    points.Add(new Site{position=p,slope=slope,edge=edge.distance,route=route.corners});
                    for(int angle=0;angle<360;angle+=45)
                    {
                        Vector3 origin=p+Vector3.up*.8f,offset=Quaternion.Euler(0,angle,0)*new Vector3(0,7,-13);
                        float clear=BattleCamera.ClearDistance(origin,origin+offset,.4f,mask);
                        report.cameraProbes++;if(clear<offset.magnitude-.01f)report.cameraBlocked++;
                        if(Physics.CheckSphere(origin+offset.normalized*clear,.3f,mask,QueryTriggerInteraction.Ignore))
                        {report.cameraIntersections++;report.failures.Add(new CameraFailure{origin=origin,offset=offset,clear=clear,originBlocked=Physics.CheckSphere(origin,.4f,mask,QueryTriggerInteraction.Ignore)});}
                    }
                }
                // Spread the drive across slopes, platform edges and narrow navigation margins.
                foreach(var site in points.OrderByDescending(p=>p.slope).Concat(points.OrderBy(p=>p.edge)))
                {
                    if(report.sites.Any(s=>Vector3.Distance(s.position,site.position)<18))continue;
                    report.sites.Add(site);if(report.sites.Count==8)break;
                }
                var tour=new List<Vector3>{battle.spawnPoints[0]};
                foreach(var site in report.sites)
                {
                    if(!NavMesh.CalculatePath(tour[tour.Count-1],site.position,NavMesh.AllAreas,route) || route.status!=NavMeshPathStatus.PathComplete)throw new Exception("Disconnected terrain route");
                    tour.AddRange(route.corners.Skip(1));
                }
                report.tour=tour.ToArray();Directory.CreateDirectory("Builds");
                string file=scene==SandboxBattleInstaller.ScenePath?"sandbox-terrain-validation":Path.GetFileNameWithoutExtension(scene)+"-terrain-validation";
                File.WriteAllText("Builds/"+file+".json",JsonUtility.ToJson(report,true));
                if(report.samples<(scene==SandboxBattleInstaller.ScenePath?100:25) || report.slopes==0 || report.edges==0)throw new Exception("Insufficient terrain coverage: "+scene);
                if(report.cameraIntersections>0)throw new Exception("Sandbox camera intersections: "+report.cameraIntersections);
                Debug.Log("SANDBOX_TERRAIN_CHECK: PASS; scene="+scene+"; sites="+report.samples+"; slopes="+report.slopes+"; edges="+report.edges+"; camera="+report.cameraProbes);
            }
            finally{nav.Remove();}
        }
    }
}
