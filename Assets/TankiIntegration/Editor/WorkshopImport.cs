using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

namespace TankiIntegration.Editor
{
    // Imports the local intermediate representation prepared by tools/prepare-workshop.cjs.
    public static class WorkshopImport
    {
        const string Source = "Library/WorkshopImport/";
        const string Local = "Assets/TankiIntegration/LocalWorkshop/";
        const string Output = Local + "Resources/LocalWorkshop/";
        public static void Build()
        {
            Install();
            BrowserBuild.Build();
        }

        [Serializable] class Model { public string id; public Part[] parts; public Marker[] markers; }
        [Serializable] class Part { public string name, image; public float[] points, dirs, tex; public int[] triangles; }
        [Serializable] class Marker { public string name; public float[] pos; }

        [MenuItem("Tanki/Import local workshop")]
        public static void Install()
        {
            var manifest = File.ReadAllText(Source+"manifest.json");
            var catalog = JsonUtility.FromJson<WorkshopModels>(manifest);
            if (catalog.ids.Distinct().Count()!=28 ||
                catalog.ids.Any(s=>!System.Text.RegularExpressions.Regex.IsMatch(s,@"^(Hull|Turret|Garage|Other)_\d{4}(_\w+)?$")))
                throw new InvalidDataException("Unexpected workshop collection");
            Directory.CreateDirectory(Output);
            Directory.CreateDirectory(Local+"Data");
            foreach (string id in catalog.ids)
                foreach (string file in Directory.GetFiles(Source,id+"_*.png"))
                    File.Copy(file,Local+"Data/"+Path.GetFileName(file),true);
            AssetDatabase.Refresh();
            foreach (string id in catalog.ids)
            {
                var model=JsonUtility.FromJson<Model>(File.ReadAllText(Source+id+".json"));
                if (model.id!=id) throw new InvalidDataException(id);
                var root=new GameObject(id);
                try
                {
                    Import(model,root.transform);
                    if(!PrefabUtility.SaveAsPrefabAsset(root,Output+id+".prefab"))
                        throw new InvalidOperationException("Could not save "+id);
                }
                finally { Object.DestroyImmediate(root); }
            }
            File.WriteAllText(Output+"manifest.json",manifest);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Validate();
        }

        static T Save<T>(T value,string path) where T:Object
        {
            var asset=AssetDatabase.LoadAssetAtPath<T>(path);
            if (!asset) { AssetDatabase.CreateAsset(value,path); return value; }
            EditorUtility.CopySerialized(value,asset);
            EditorUtility.SetDirty(asset);
            Object.DestroyImmediate(value);
            return asset;
        }
        static Vector3 V(float[] a,int i=0) => new Vector3(a[i],a[i+1],a[i+2]);
        static Transform Child(Transform root,string name,Vector3 pos)
        {
            var child=new GameObject(name).transform;
            child.SetParent(root,false);
            child.localPosition=pos;
            return child;
        }
        static void Import(Model model,Transform root)
        {
            bool bay=model.id.StartsWith("Garage_"), hull=model.id.StartsWith("Hull_");
            var shader=Shader.Find(bay?"Steel Warden/Workshop Bay":"Steel Warden/Workshop Armor");
            if(!shader||ShaderUtil.ShaderHasError(shader))throw new InvalidOperationException("Missing workshop shader "+model.id);
            var materials=new System.Collections.Generic.Dictionary<string,Material>();
            var bounds=new Bounds(V(model.parts[0].points),Vector3.zero);
            foreach(var part in model.parts)
                for(int i=0;i<part.points.Length;i+=3)bounds.Encapsulate(V(part.points,i));
            float scale=bay?.023f:hull?4.7f/bounds.size.z:.0088f;
            for(int n=0;n<model.parts.Length;n++)
            {
                var part=model.parts[n];
                string prefix=Local+"Data/"+model.id+"_";
                if(!materials.TryGetValue(part.image,out var mat))
                {
                    string file=prefix+part.image+".png";
                    var tex=AssetDatabase.LoadAssetAtPath<Texture2D>(file);
                    if(!tex)throw new InvalidDataException(file);
                    mat=new Material(shader){name=part.image,mainTexture=tex};
                    if(part.image=="tracks")mat.SetFloat("_Belt",1);
                    if(!bay)
                    {
                        mat.SetTexture("_Steel",Resources.Load<Texture2D>("BorealSteel"));
                        if(hull)mat.SetVector("_Dimensions",new Vector4(bounds.extents.x*scale,bounds.max.y*scale,0,0));
                    }
                    mat=Save(mat,prefix+part.image+".mat");
                    materials.Add(part.image,mat);
                }
                var verts=new Vector3[part.points.Length/3];
                var uv=new Vector2[verts.Length];
                var normals=new Vector3[verts.Length];
                for(int i=0;i<verts.Length;i++)
                {
                    verts[i]=V(part.points,i*3)*scale;
                    uv[i]=new Vector2(part.tex[2*i],part.tex[2*i+1]);
                    if(part.dirs.Length>0)normals[i]=V(part.dirs,i*3).normalized;
                }
                var mesh=new Mesh{name=part.name,vertices=verts,uv=uv,triangles=part.triangles};
                if(part.dirs.Length>0)mesh.normals=normals;
                else mesh.RecalculateNormals();
                var child=Child(root,part.name,Vector3.zero);
                // These two meshes have independent origins at the centre of the turntable.
                // Stage them beside the door and beyond the rear wall, outside the vehicle envelope.
                if(bay && part.name=="Pine_Big")child.localPosition=new Vector3(150,9,-620)*scale;
                if(bay && part.name=="Snow")child.localPosition=new Vector3(0,0,-3450)*scale;
                child.gameObject.AddComponent<MeshFilter>().sharedMesh=Save(mesh,prefix+n+".asset");
                var renderer=child.gameObject.AddComponent<MeshRenderer>();
                renderer.sharedMaterial=mat;
                if(bay)renderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            }
            if(hull)Child(root,"mount",V(model.markers.Single(m=>m.name=="mount").pos)*scale);
            if(model.id.StartsWith("Turret_"))
            {
                var tip=model.markers.OrderByDescending(m=>m.pos[2]).First();
                var pos=V(tip.pos);
                pos.z=Mathf.Max(pos.z,bounds.max.z);
                Child(root,"muzzle_point",pos*scale);
            }
        }

        public static void Validate()
        {
            var ids=WorkshopModels.Pack.ids;
            int pairs=0;
            foreach(string id in ids)
            {
                var prefab=Resources.Load<GameObject>("LocalWorkshop/"+id);
                if(!prefab||prefab.GetComponentInChildren<Collider>()||!prefab.GetComponentInChildren<MeshRenderer>())
                    throw new InvalidDataException(id);
                foreach(var r in prefab.GetComponentsInChildren<MeshRenderer>())
                {
                    if(!r.sharedMaterial||!r.sharedMaterial.mainTexture||ShaderUtil.ShaderHasError(r.sharedMaterial.shader))
                        throw new InvalidDataException("Material "+id);
                    if((r.name=="Snow"||r.name=="Pine_Big") &&
                       r.GetComponent<MeshFilter>().sharedMesh.bounds.max.z+r.transform.localPosition.z>-9)
                        throw new InvalidDataException("Blocked exhibition deck: "+r.name);
                }
            }
            foreach(var h in ids.Where(id=>id.StartsWith("Hull_")))
            {
                var hull=Object.Instantiate(WorkshopModels.Load(h,"Hull"));
                try
                {
                    var mount=WorkshopModels.Mount(hull.transform);
                    if(!mount||mount.localPosition.y<.7f)throw new InvalidDataException(h+" mount");
                    foreach(var t in ids.Where(id=>id.StartsWith("Turret_")))
                    {
                        var gun=Object.Instantiate(WorkshopModels.Load(t,"Turret"),hull.transform);
                        gun.transform.localPosition=mount.localPosition;
                        var muzzle=gun.transform.Find("muzzle_point");
                        if(!muzzle||muzzle.localPosition.z<=0||muzzle.position.y<=0)
                            throw new InvalidDataException(t+" muzzle");
                        Object.DestroyImmediate(gun);
                        pairs++;
                    }
                }
                finally { Object.DestroyImmediate(hull); }
            }
            if(ids.Length!=28||pairs!=150)throw new InvalidDataException("Incomplete local workshop");
            Debug.Log("WORKSHOP_IMPORT_OK: "+ids.Length+" assets, "+pairs+" pairs");
        }
    }
}
