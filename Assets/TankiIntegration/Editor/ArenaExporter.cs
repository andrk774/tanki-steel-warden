using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration.Editor
{
    public static class ArenaExporter
    {
        [Serializable] class Data {public float[] nav,walls;public Vector3[] spawns;public Probe[] probes;public Sphere[] spheres;public Capsule[] capsules;}
        [Serializable] class Sphere {public Vector3 center;public float radius;}
        [Serializable] class Capsule {public Vector3 a,b;public float radius;}
        [Serializable] class Hull {public string name;public float hp,shield,speed,mass;}
        [Serializable] class Weapon {public string name;public float damage,reload,range;}
        [Serializable] class Layout {public string hull,gun;public Vector3 pivot,muzzle;}
        [Serializable] class Rules {public int protocol=2;public Hull[] hulls;public Weapon[] weapons;public Layout[] layouts;public float acceleration=BattleRules.Acceleration,braking=BattleRules.Braking,coasting=BattleRules.Coasting,reverse=BattleRules.Reverse,turnSlow=BattleRules.TurnSlow,turnFast=BattleRules.TurnFast,turnAcceleration=BattleRules.TurnAcceleration,turnBraking=BattleRules.TurnBraking,turretSpeed=BattleRules.TurretSpeed,railCharge=BattleRules.RailCharge,projectileSpeed=BattleRules.ProjectileSpeed,projectileRadius=BattleRules.ProjectileRadius,shieldDelay=BattleRules.ShieldDelay,shieldRate=BattleRules.ShieldRate;}
        [Serializable] class Probe {public Vector3 origin,direction;public float distance;}
        [Serializable] class Paint {public string name;public int price;}
        [Serializable] class Catalog {public Paint[] paints;}
        public static void Export()
        {
            Directory.CreateDirectory("Builds");
            var paints=UnityEditor.AssetDatabase.FindAssets("t:SkinCard",new[]{PaintCatalog.Folder}).Select(id=>UnityEditor.AssetDatabase.LoadAssetAtPath<SkinCard>(UnityEditor.AssetDatabase.GUIDToAssetPath(id))).Where(s=>s&&!string.IsNullOrEmpty(s.Name)).GroupBy(s=>s.Name).Select(g=>new Paint{name=g.Key,price=g.First().Price}).ToArray();
            File.WriteAllText("Builds/account-catalog.json",JsonUtility.ToJson(new Catalog{paints=paints},true));
            ExportRules();
            foreach(string name in new[]{"SandboxBattle","FoundryBattle","QuarryBattle"}.Concat(Frontiers.Names))ExportMap(name);
        }
        static void ExportRules()
        {
            string[] hulls={"Wasp","Hunter","Titan","Dictator","Hornet","Viking","Mammoth"},guns={"Smoky","Firebird","Twins","Railgun","M65 Vulcan"};
            hulls=hulls.Concat(ConceptSeries.Hulls).ToArray();guns=guns.Concat(ConceptSeries.Guns).ToArray();
            var layouts=new List<Layout>();
            foreach(string h in hulls)foreach(string g in guns)
            {
                var visual=new GameObject("Server layout export");
                try
                {
                    var hull=UnityEngine.Object.Instantiate(Resources.Load<GameObject>("GarageParts/"+h),visual.transform).transform;hull.localPosition=Vector3.zero;hull.localRotation=Quaternion.identity;
                    var bounds=BoundsOf(hull);visual.transform.localScale=Vector3.one*(4.7f/Mathf.Max(bounds.size.x,bounds.size.z));
                    bounds=BoundsOf(hull);visual.transform.position-=Vector3.up*bounds.min.y;
                    var mount=hull.GetComponentsInChildren<Transform>(true).FirstOrDefault(t=>t.name=="mount"||t.name=="mount_point");
                    var turret=UnityEngine.Object.Instantiate(Resources.Load<GameObject>("GarageParts/"+g),hull).transform;turret.position=mount?mount.position:hull.position+Vector3.up;turret.localRotation=Quaternion.identity;
                    var gb=new Bounds();bool first=true;
                    foreach(var mf in turret.GetComponentsInChildren<MeshFilter>())foreach(var vertex in mf.sharedMesh.vertices){var p=turret.InverseTransformPoint(mf.transform.TransformPoint(vertex));if(first){gb=new Bounds(p,Vector3.zero);first=false;}else gb.Encapsulate(p);}
                    var muzzlePoint=turret.GetComponentsInChildren<Transform>().FirstOrDefault(t=>t.name=="muzzle_point");
                    layouts.Add(new Layout{hull=h,gun=g,pivot=turret.position,muzzle=(muzzlePoint?muzzlePoint.position:turret.TransformPoint(new Vector3(0,gb.center.y,gb.max.z+.12f)))-turret.position});
                }
                finally{UnityEngine.Object.DestroyImmediate(visual);}
            }
            File.WriteAllText("Builds/arena-rules.json",JsonUtility.ToJson(new Rules{hulls=hulls.Select(h=>new Hull{name=h,hp=BattleRules.Armor(h),shield=BattleRules.Shield(h),speed=BattleRules.MoveSpeed(h),mass=BattleMotion.Mass(h)}).ToArray(),weapons=guns.Select(g=>new Weapon{name=g,damage=BattleRules.Damage(g),reload=BattleRules.Reload(g),range=BattleRules.Range(g)}).ToArray(),layouts=layouts.ToArray()},true));
        }
        static Bounds BoundsOf(Transform t){var rs=t.GetComponentsInChildren<Renderer>();var b=rs[0].bounds;foreach(var r in rs)b.Encapsulate(r.bounds);return b;}
        static void ExportMap(string name)
        {
            EditorSceneManager.OpenScene("Assets/Scenes/"+name+".unity");
            var battle=UnityEngine.Object.FindObjectOfType<SandboxBattle>();
            var handle=NavMesh.AddNavMeshData(battle.navigation);
            try
            {
                var nav=NavMesh.CalculateTriangulation();var navigation=new List<float>();var walls=new List<float>();var spheres=new List<Sphere>();var capsules=new List<Capsule>();
                foreach(int i in nav.indices)Add(navigation,nav.vertices[i]);
                foreach(var c in UnityEngine.Object.FindObjectsOfType<Collider>())
                {
                    if(c.gameObject.layer!=SandboxBattle.WorldLayer || !c.enabled || c.isTrigger)continue;
                    if(c is MeshCollider mesh)
                    {
                        var vertices=mesh.sharedMesh.vertices;
                        foreach(int i in mesh.sharedMesh.triangles)Add(walls,c.transform.TransformPoint(vertices[i]));
                    }
                    else if(c is BoxCollider box)
                    {
                        var v=new Vector3[8];for(int i=0;i<8;i++)v[i]=box.transform.TransformPoint(box.center+Vector3.Scale(box.size*.5f,new Vector3((i&1)==0?-1:1,(i&2)==0?-1:1,(i&4)==0?-1:1)));
                        int[] indices={0,1,3,0,3,2,4,6,7,4,7,5,0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3};
                        foreach(int i in indices)Add(walls,v[i]);
                    }
                    else if(c is SphereCollider sphere)
                    {var s=sphere.transform.lossyScale;spheres.Add(new Sphere{center=sphere.transform.TransformPoint(sphere.center),radius=sphere.radius*Mathf.Max(Mathf.Abs(s.x),Mathf.Abs(s.y),Mathf.Abs(s.z))});}
                    else if(c is CapsuleCollider capsule)
                    {
                        var s=capsule.transform.lossyScale;float along=Mathf.Abs(s[capsule.direction]),radius=capsule.radius*Mathf.Max(Mathf.Abs(s[(capsule.direction+1)%3]),Mathf.Abs(s[(capsule.direction+2)%3]));
                        var axis=Vector3.zero;axis[capsule.direction]=1;axis=capsule.transform.TransformDirection(axis).normalized;
                        var center=capsule.transform.TransformPoint(capsule.center);float half=Mathf.Max(0,capsule.height*along*.5f-radius);
                        capsules.Add(new Capsule{a=center-axis*half,b=center+axis*half,radius=radius});
                    }
                    else throw new InvalidOperationException("Unsupported arena collider: "+c.GetType()+" on "+c.name);
                }
                var points=new List<Vector3>(battle.spawnPoints);var path=new NavMeshPath();
                bool frontier=Frontiers.Index(name)>=0;
                Physics.SyncTransforms();
                bool Covered(Vector3 p)=>Physics.Linecast(Vector3.up*1.5f,new Vector3(p.x,1.5f,p.z),1<<SandboxBattle.WorldLayer);
                if(frontier && points.Any(p=>!Covered(p)))throw new InvalidOperationException(name+" exposed start");
                for(int x=-80;x<=80;x+=12)for(int z=-80;z<=80;z+=12)
                {
                    if(points.Count>=64)break;
                    if(!NavMesh.SamplePosition(new Vector3(x,1,z),out var hit,3,NavMesh.AllAreas))continue;
                    // SamplePosition can snap a candidate exactly onto an edge. The
                    // server treats a movement segment starting on that edge as blocked.
                    if(!NavMesh.FindClosestEdge(hit.position,out var edge,NavMesh.AllAreas) || edge.distance<1f)continue;
                    if(points.Any(p=>Vector3.Distance(p,hit.position)<9))continue;
                    bool exit=false;
                    for(int i=0;i<16 && !exit;i++)
                    {
                        float angle=i*Mathf.PI/8;
                        var end=hit.position+new Vector3(Mathf.Cos(angle),0,Mathf.Sin(angle))*8;
                        exit=!NavMesh.Raycast(hit.position,end,out _,NavMesh.AllAreas);
                    }
                    if(!exit)continue;
                    if(frontier){
                        // Only add a reserve start together with its opposite.
                        var p=hit.position;
                        var q=new Vector3(-p.x,p.y,-p.z);
                        if(p.x>=0||p.sqrMagnitude<400||!Covered(p)||!Covered(q)||points.Any(v=>Vector3.Distance(v,q)<9))continue;
                        if(!NavMesh.SamplePosition(q,out var twin,.1f,NavMesh.AllAreas) ||
                           !NavMesh.FindClosestEdge(q,out var edge2,NavMesh.AllAreas)||edge2.distance<1)continue;
                        if(!NavMesh.CalculatePath(points[0],p,NavMesh.AllAreas,path)||path.status!=NavMeshPathStatus.PathComplete)continue;
                        if(!NavMesh.CalculatePath(points[0],q,NavMesh.AllAreas,path)||path.status!=NavMeshPathStatus.PathComplete)continue;
                        points.Add(p);points.Add(q);
                        continue;
                    }
                    if(NavMesh.CalculatePath(points[0],hit.position,NavMesh.AllAreas,path) && path.status==NavMeshPathStatus.PathComplete)points.Add(hit.position);
                }
                Physics.SyncTransforms();bool backfaces=Physics.queriesHitBackfaces;Physics.queriesHitBackfaces=true;
                var probes=new List<Probe>();
                try
                {
                    foreach(var p in points.Take(12))for(int i=0;i<12;i++)
                    {
                        float a=i*Mathf.PI/6;var origin=p+Vector3.up*1.4f;var direction=new Vector3(Mathf.Sin(a),.03f,Mathf.Cos(a)).normalized;
                        float d=Physics.Raycast(origin,direction,out var hit,110,1<<SandboxBattle.WorldLayer)?hit.distance:110;
                        probes.Add(new Probe{origin=origin,direction=direction,distance=d});
                    }
                }
                finally{Physics.queriesHitBackfaces=backfaces;}
                string json=JsonUtility.ToJson(new Data{nav=navigation.ToArray(),walls=walls.ToArray(),spawns=points.ToArray(),probes=probes.ToArray(),spheres=spheres.ToArray(),capsules=capsules.ToArray()});
                File.WriteAllText("Builds/arena-"+name+".json",json);
                if(name=="SandboxBattle")File.WriteAllText("Builds/arena-geometry.json",json);
                Debug.Log("ARENA_GEOMETRY: navigation="+navigation.Count/9+"; collision="+walls.Count/9+"; spawns="+points.Count);
            }
            finally{handle.Remove();}
        }
        static void Add(List<float> result,Vector3 p){result.Add(p.x);result.Add(p.y);result.Add(p.z);}
    }
}
