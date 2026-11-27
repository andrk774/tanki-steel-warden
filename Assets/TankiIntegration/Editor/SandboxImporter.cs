// Imports the previously extracted Tanki X Sandbox data into native Unity assets.
// The exporter reflected Z for Three.js; only mesh data needs that reflection undone.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace TankiIntegration.Editor
{
    public static class SandboxImporter
    {
        const string InputPath = "Assets/TankiIntegration/Sandbox/sandbox.json";
        const string TextureRoot = "Assets/TankiIntegration/Sandbox/Textures/";
        const string Output = "Assets/TankiIntegration/Generated/Sandbox";
        const string PrefabPath = Output + "/Sandbox.prefab";

        [Serializable] public class MapData { public Node[] nodes; public Geometry[] meshes; public Surface[] materials; public Instance[] instances; public Collision[] colliders; }
        [Serializable] public class Node { public string id, name, parent; public bool active; public Vector3 p, s; public Quaternion q; }
        [Serializable] public class Part { public int start, count; }
        [Serializable] public class Geometry { public string id, name, p, n, uv, i; public Part[] groups; }
        [Serializable] public class Layer { public string name, texture; public float[] repeat, offset; }
        [Serializable] public class Surface { public string id, name, texture; public bool alpha; public float[] color, repeat, offset; public Layer[] layers; }
        [Serializable] public class Instance { public string node, mesh; public string[] materials; }
        [Serializable] public class Collision { public string node, mesh; public Vector3 center, size; }

        [MenuItem("Tanki/Import original Sandbox")]
        public static void Import()
        {
            var existing = AssetDatabase.LoadAssetAtPath<GameObject>(PrefabPath);
            if (existing) { Selection.activeObject = existing; EditorGUIUtility.PingObject(existing); return; }
            var data = JsonUtility.FromJson<MapData>(File.ReadAllText(InputPath));
            Validate(data);
            Directory.CreateDirectory(Output + "/Meshes");
            Directory.CreateDirectory(Output + "/Materials");
            AssetDatabase.Refresh();
            GameObject root = null;
            try
            {
                var meshes = new Dictionary<string, Mesh>();
                for (int k = 0; k < data.meshes.Length; k++)
                {
                    var item = data.meshes[k];
                    EditorUtility.DisplayProgressBar("Sandbox", "Meshes", (float)k / data.meshes.Length * .2f);
                    var mesh = BuildMesh(item);
                    mesh = SaveAsset(mesh, Output + "/Meshes/" + k + ".asset");
                    meshes.Add(item.id, mesh);
                }
                var materials = new Dictionary<string, Material>();
                for (int k = 0; k < data.materials.Length; k++)
                {
                    var item = data.materials[k];
                    var material = BuildMaterial(item);
                    material = SaveAsset(material, Output + "/Materials/" + k + ".mat");
                    materials.Add(item.id, material);
                }
                root = new GameObject("Sandbox");
                var transforms = data.nodes.ToDictionary(n => n.id, n => new GameObject(n.name).transform);
                foreach (var n in data.nodes)
                {
                    var t = transforms[n.id];
                    t.SetParent(string.IsNullOrEmpty(n.parent) ? root.transform : transforms[n.parent], false);
                    t.localPosition = n.p; t.localRotation = n.q; t.localScale = n.s;
                    t.gameObject.SetActive(n.active);
                }
                for (int k = 0; k < data.instances.Length; k++)
                {
                    var item = data.instances[k];
                    var go = transforms[item.node].gameObject;
                    go.AddComponent<MeshFilter>().sharedMesh = meshes[item.mesh];
                    var renderer = go.AddComponent<MeshRenderer>();
                    renderer.sharedMaterials = item.materials.Select(id => materials[id]).ToArray();
                    renderer.shadowCastingMode = ShadowCastingMode.On;
                    renderer.receiveShadows = true;
                    if (k % 100 == 0) EditorUtility.DisplayProgressBar("Sandbox", "Objects", .2f + .7f * k / data.instances.Length);
                }
                foreach (var item in data.colliders)
                {
                    var go = transforms[item.node].gameObject;
                    if (!string.IsNullOrEmpty(item.mesh)) go.AddComponent<MeshCollider>().sharedMesh = meshes[item.mesh];
                    else { var collider = go.AddComponent<BoxCollider>(); collider.center = item.center; collider.size = item.size; }
                }
                var prefab = PrefabUtility.SaveAsPrefabAsset(root, PrefabPath);
                if (!prefab) throw new InvalidOperationException("Could not save Sandbox prefab");
                AssetDatabase.SaveAssets();
                Selection.activeObject = prefab;
                Debug.Log("Sandbox imported: " + data.instances.Length + " renderers, " + data.colliders.Length + " original colliders. " + PrefabPath);
            }
            finally
            {
                if (root) UnityEngine.Object.DestroyImmediate(root);
                EditorUtility.ClearProgressBar();
            }
        }

        // Reuse generated assets on an interrupted import; preserve their GUIDs.
        static T SaveAsset<T>(T value, string path) where T : UnityEngine.Object
        {
            var existing = AssetDatabase.LoadAssetAtPath<T>(path);
            if (!existing) { AssetDatabase.CreateAsset(value, path); return value; }
            EditorUtility.CopySerialized(value, existing); UnityEngine.Object.DestroyImmediate(value); return existing;
        }

        public static void Validate(MapData data)
        {
            if (data == null || data.nodes == null || data.meshes == null || data.materials == null || data.instances == null || data.colliders == null)
                throw new InvalidDataException("Incomplete Sandbox export");
            var nodes = new HashSet<string>(data.nodes.Select(n => n.id));
            var meshes = new HashSet<string>(data.meshes.Select(m => m.id));
            var materials = new HashSet<string>(data.materials.Select(m => m.id));
            foreach (var n in data.nodes) if (!string.IsNullOrEmpty(n.parent) && !nodes.Contains(n.parent)) throw new InvalidDataException("Missing parent " + n.parent);
            foreach (var i in data.instances) if (!nodes.Contains(i.node) || !meshes.Contains(i.mesh) || i.materials.Any(m => !materials.Contains(m))) throw new InvalidDataException("Invalid renderer reference");
            foreach (var c in data.colliders) if (!nodes.Contains(c.node) || !string.IsNullOrEmpty(c.mesh) && !meshes.Contains(c.mesh)) throw new InvalidDataException("Invalid collider reference");
        }

        static float[] Floats(string encoded)
        {
            if (string.IsNullOrEmpty(encoded)) return Array.Empty<float>();
            byte[] bytes = Convert.FromBase64String(encoded);
            var values = new float[bytes.Length / 4]; Buffer.BlockCopy(bytes, 0, values, 0, bytes.Length); return values;
        }
        static Vector3[] Vectors(float[] values)
        {
            var result = new Vector3[values.Length / 3];
            for (int i = 0; i < result.Length; i++) result[i] = new Vector3(values[i * 3], values[i * 3 + 1], -values[i * 3 + 2]);
            return result;
        }
        static Mesh BuildMesh(Geometry item)
        {
            var mesh = new Mesh { name = item.name, indexFormat = IndexFormat.UInt32 };
            mesh.vertices = Vectors(Floats(item.p));
            var normals = Floats(item.n); if (normals.Length > 0) mesh.normals = Vectors(normals);
            var uv = Floats(item.uv); var coordinates = new Vector2[uv.Length / 2];
            for (int k = 0; k < coordinates.Length; k++) coordinates[k] = new Vector2(uv[k * 2], uv[k * 2 + 1]);
            if (coordinates.Length > 0) mesh.uv = coordinates;
            var bytes = Convert.FromBase64String(item.i); var indices = new int[bytes.Length / 4]; Buffer.BlockCopy(bytes, 0, indices, 0, bytes.Length);
            for (int k = 0; k < indices.Length; k += 3) { int swap = indices[k + 1]; indices[k + 1] = indices[k + 2]; indices[k + 2] = swap; }
            mesh.subMeshCount = item.groups.Length;
            for (int k = 0; k < item.groups.Length; k++) { var part = item.groups[k]; var triangles = new int[part.count]; Array.Copy(indices, part.start, triangles, 0, part.count); mesh.SetTriangles(triangles, k); }
            if (normals.Length == 0) mesh.RecalculateNormals();
            mesh.RecalculateBounds(); return mesh;
        }
        static Texture2D Texture(string file, bool mask = false)
        {
            if (string.IsNullOrEmpty(file)) return null;
            string path = TextureRoot + file;
            var importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (importer && (importer.textureType != TextureImporterType.Default || importer.textureShape != TextureImporterShape.Texture2D || importer.sRGBTexture == mask || importer.wrapMode != TextureWrapMode.Repeat))
            {
                importer.textureType = TextureImporterType.Default;
                importer.textureShape = TextureImporterShape.Texture2D;
                importer.sRGBTexture = !mask; importer.wrapMode = TextureWrapMode.Repeat; importer.SaveAndReimport();
            }
            var texture = AssetDatabase.LoadAssetAtPath<Texture2D>(path);
            if (!texture) throw new FileNotFoundException("Sandbox texture missing: " + path + "; importer=" + importer + "; main asset=" + AssetDatabase.LoadMainAssetAtPath(path), path);
            return texture;
        }
        static Vector2 Pair(float[] values, Vector2 fallback) => values != null && values.Length >= 2 ? new Vector2(values[0], values[1]) : fallback;
        static Material BuildMaterial(Surface item)
        {
            bool terrain = item.layers != null && item.layers.Length > 0;
            string shaderName = terrain ? "TankiIntegration/TerrainLayers" : item.alpha ? "TankiIntegration/Foliage" : "Standard";
            var shader = Shader.Find(shaderName); if (!shader) throw new InvalidOperationException("Missing shader " + shaderName);
            var material = new Material(shader) { name = item.name, enableInstancing = true };
            material.color = item.color != null && item.color.Length >= 3 ? new Color(item.color[0], item.color[1], item.color[2]) : Color.white;
            material.mainTexture = Texture(item.texture);
            material.mainTextureScale = Pair(item.repeat, Vector2.one); material.mainTextureOffset = Pair(item.offset, Vector2.zero);
            material.SetFloat("_Glossiness", .1f);
            if (terrain) foreach (var layer in item.layers)
            {
                material.SetTexture(layer.name, Texture(layer.texture, layer.name == "_Masks"));
                material.SetTextureScale(layer.name, Pair(layer.repeat, Vector2.one)); material.SetTextureOffset(layer.name, Pair(layer.offset, Vector2.zero));
            }
            if (item.name.IndexOf("Water", StringComparison.OrdinalIgnoreCase) >= 0) { material.color = new Color(.32f, .5f, .53f); material.SetFloat("_Glossiness", .7f); }
            if (item.name.StartsWith("DCL_"))
            {
                material.SetFloat("_Mode", 2f); material.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha); material.SetInt("_DstBlend", (int)BlendMode.OneMinusSrcAlpha); material.SetInt("_ZWrite", 0); material.EnableKeyword("_ALPHABLEND_ON"); material.renderQueue = 3000;
            }
            return material;
        }

        [MenuItem("Tanki/Open base game menu")]
        public static void OpenGame()
        {
            if (EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) EditorSceneManager.OpenScene("Assets/Scenes/Mwnu.unity");
        }

        [MenuItem("Tanki/Open Sandbox preview")]
        public static void Preview()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            Import();
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            PrefabUtility.InstantiatePrefab(AssetDatabase.LoadAssetAtPath<GameObject>(PrefabPath));
            var light = new GameObject("Sun").AddComponent<Light>(); light.type = LightType.Directional; light.intensity = 1.2f; light.shadows = LightShadows.Soft; light.transform.rotation = Quaternion.Euler(48f, -35f, 0f);
            var camera = new GameObject("Main Camera").AddComponent<Camera>(); camera.tag = "MainCamera"; camera.farClipPlane = 1000f; camera.transform.position = new Vector3(90f, 90f, 100f); camera.transform.LookAt(new Vector3(-5f, 0f, -5f)); camera.gameObject.AddComponent<AudioListener>();
            RenderSettings.ambientMode = AmbientMode.Flat; RenderSettings.ambientLight = new Color(.65f, .7f, .75f);
            EditorSceneManager.SaveScene(UnityEngine.SceneManagement.SceneManager.GetActiveScene(), AssetDatabase.GenerateUniqueAssetPath(Output + "/SandboxPreview.unity"));
        }
    }
}
