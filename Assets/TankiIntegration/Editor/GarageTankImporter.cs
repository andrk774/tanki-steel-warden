using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace TankiIntegration.Editor
{
    // Presentation prefabs only: native physics, weapon scripts and save data stay intact.
    public static class GarageTankImporter
    {
        const string Input = "Assets/TankiIntegration/TankPresentation/";
        const string Output = "Assets/TankiIntegration/Generated/GarageParts/";
        [Serializable] public class Node { public string name; public Vector3 position, scale; public Quaternion rotation; public Geometry mesh; public Node[] children; }
        [Serializable] public class Geometry { public Vector3[] vertices, normals; public Vector2[] uv; public int[] indices; }
        public static void Import()
        {
            Directory.CreateDirectory(Output + "Resources/GarageParts");
            AssetDatabase.Refresh();
            var shader = Shader.Find("Tanki/Garage Armor");
            if (!shader) throw new InvalidOperationException("Garage armor shader missing");
            foreach (string part in new[] { "Wasp", "Hornet", "Viking", "Smoky", "Thunder", "Hunter", "Titan", "Dictator", "Mammoth", "Firebird", "Twins", "Railgun", "M65 Vulcan" })
            {
                string prefabPath = Output + "Resources/GarageParts/" + part + ".prefab";
                var material = AssetDatabase.LoadAssetAtPath<Material>(Output + part + ".mat");
                if(!material) material = new Material(shader) { name = part + " factory armor" };
                foreach (var pair in new[] { ("albedo","_MainTex"), ("normal","_BumpMap"), ("masks","_PaintMask"), ("metallic","_MetallicGlossMap"), ("surface","_OcclusionMap"), ("emission","_EmissionMap") })
                {
                    string path = Input + part + "-" + pair.Item1 + ".png";
                    var importer = (TextureImporter)AssetImporter.GetAtPath(path);
                    importer.textureType = pair.Item1 == "normal" ? TextureImporterType.NormalMap : TextureImporterType.Default;
                    importer.sRGBTexture = pair.Item1 == "albedo" || pair.Item1 == "emission";
                    importer.maxTextureSize = 1024; importer.mipmapEnabled = true; importer.anisoLevel = 4;
                    // Desktop WebGL uses S3TC; keep alpha for paint masks and packed surfaces.
                    importer.textureCompression = TextureImporterCompression.CompressedHQ;
                    importer.SetPlatformTextureSettings(new TextureImporterPlatformSettings {
                        name="WebGL", overridden=true, maxTextureSize=1024,
                        format=TextureImporterFormat.DXT5, compressionQuality=80 });
                    importer.SaveAndReimport();
                    material.SetTexture(pair.Item2, AssetDatabase.LoadAssetAtPath<Texture2D>(path));
                }
                material.SetColor("_PaintColor", new Color(.48f,.53f,.59f));
                material.SetFloat("_Smoothness", .75f);
                if(!AssetDatabase.Contains(material)) AssetDatabase.CreateAsset(material, Output + part + ".mat");
                else EditorUtility.SetDirty(material);
                int index = 0;
                var node = JsonUtility.FromJson<Node>(File.ReadAllText(Input + part + ".json"));
                if(File.Exists(prefabPath))
                {
                    // Titan's FBX omits the mount; its original prefab supplies this transform.
                    var mount=node.children.FirstOrDefault(n=>n.name=="mount_point");
                    if(mount!=null)
                    {
                        var existing=PrefabUtility.LoadPrefabContents(prefabPath);
                        if(!existing.GetComponentsInChildren<Transform>(true).Any(t=>t.name=="mount_point"))
                        {
                            var point=new GameObject("mount_point").transform;point.SetParent(existing.transform,false);
                            point.localPosition=mount.position;point.localRotation=mount.rotation;point.localScale=mount.scale;
                            PrefabUtility.SaveAsPrefabAsset(existing,prefabPath);
                        }
                        PrefabUtility.UnloadPrefabContents(existing);
                    }
                    continue;
                }
                var root = BuildNode(node, null, material, part, ref index);
                PrefabUtility.SaveAsPrefabAsset(root.gameObject, prefabPath);
                UnityEngine.Object.DestroyImmediate(root.gameObject);
                Debug.Log("GARAGE_PART_IMPORTED " + part + " meshes=" + index);
            }
            AssetDatabase.SaveAssets();
        }
        static Transform BuildNode(Node n, Transform parent, Material material, string part, ref int index)
        {
            var t = new GameObject(n.name).transform; t.SetParent(parent, false);
            t.localPosition = n.position; t.localRotation = n.rotation; t.localScale = n.scale;
            if (n.mesh != null && n.mesh.vertices != null && n.mesh.vertices.Length > 0)
            {
                var g = n.mesh;
                if (g.indices.Length % 3 != 0) throw new InvalidDataException("Invalid triangle list: " + n.name);
                foreach (var i in g.indices) if (i < 0 || i >= g.vertices.Length) throw new InvalidDataException("Invalid mesh index");
                var mesh = new Mesh { name = n.name, indexFormat = IndexFormat.UInt32 };
                mesh.vertices = g.vertices; mesh.triangles = g.indices;
                if (g.uv.Length == g.vertices.Length) mesh.uv = g.uv;
                if (g.normals.Length == g.vertices.Length) mesh.normals = g.normals; else mesh.RecalculateNormals();
                mesh.RecalculateBounds(); mesh.RecalculateTangents();
                AssetDatabase.CreateAsset(mesh, Output + part + "-" + index++ + ".asset");
                t.gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
                var renderer = t.gameObject.AddComponent<MeshRenderer>(); renderer.sharedMaterial = material;
                renderer.shadowCastingMode = ShadowCastingMode.On; renderer.receiveShadows = true;
            }
            foreach (var child in n.children) BuildNode(child, t, material, part, ref index);
            return t;
        }
    }
}
