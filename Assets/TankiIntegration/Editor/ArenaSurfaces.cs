using System;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

namespace TankiIntegration.Editor
{
    public static class ArenaSurfaces
    {
        const string Root = "Assets/TankiIntegration/";
        const string Art = Root + "Art/Arenas/";
        const string World = Root + "Runtime/Resources/WorldArt/";
        const string Arenas = Root + "Generated/Arenas/";
        const string Sandbox = Root + "Generated/Sandbox/Materials/";

        // Sandbox indices are shared by the meshes from SandboxImporter.
        static readonly Dictionary<string, (string id, int u, int v)> Surfaces =
            new Dictionary<string, (string, int, int)>
            {
                { Arenas + "FoundryBattle ground", ("Asphalt", 17, 15) },
                { Arenas + "FoundryBattle walls", ("foundry-wall", 2, 2) },
                { Arenas + "FoundryBattle accent", ("foundry-orange", 2, 2) },
                { Arenas + "FoundryBattle dark", ("foundry-graphite", 1, 2) },
                { Arenas + "Quarry gravel", ("quarry-gravel", 32, 32) },
                { Arenas + "Quarry layered stone", ("Cliff", 1, 1) },
                { Arenas + "Quarry concrete", ("Concrete", 1, 1) },
                { Arenas + "Quarry safety yellow", ("quarry-yellow", 1, 1) },
                { Arenas + "Quarry steel", ("quarry-steel", 2, 2) },
                { Arenas + "Quarry cargo", ("quarry-cargo", 2, 2) },
                { Sandbox + "29", ("Asphalt", 1, 1) },
                { Sandbox + "13", ("Concrete", 1, 1) },
                { Sandbox + "8", ("Concrete", 1, 1) },
                { Sandbox + "24", ("sandbox-brick", 1, 1) }
            };

        static string FileFor(string id) => (char.IsUpper(id[0]) ? World : Art) + id + ".png";

        [MenuItem("Tanki/Install arena surfaces")]
        public static void Install()
        {
            foreach (var item in Surfaces)
            {
                if (!AssetDatabase.LoadAssetAtPath<Material>(item.Key + ".mat"))
                    throw new InvalidOperationException("Missing arena material: " + item.Key);
                if (!(AssetImporter.GetAtPath(FileFor(item.Value.id)) is TextureImporter))
                    throw new InvalidOperationException("Missing arena texture: " + item.Value.id);
            }
            foreach (string path in Surfaces.Keys) Bind(path);
            // Keep the terrain blend masks and the independent UV scale of each grass layer.
            SetLayer("25", "_MainTex1", "Meadow");
            SetLayer("43", "_MainTex3", "Meadow");
            SetLayer("59", "_MainTex1", "Meadow");
            SetLayer("3", "_MainTex", "Shrub");
            var shrub = AssetDatabase.LoadAssetAtPath<Material>(Sandbox + "3.mat");
            var foliage = new Color(.79f,.76f,.84f);
            if (shrub.color != foliage) { shrub.color = foliage; EditorUtility.SetDirty(shrub); }
            AssetDatabase.SaveAssets();
            Debug.Log("ARENA_SURFACES_INSTALLED: " + Surfaces.Count);
        }

        static void SetLayer(string index, string slot, string id)
        {
            var mat = AssetDatabase.LoadAssetAtPath<Material>(Sandbox + index + ".mat");
            var tex = AssetDatabase.LoadAssetAtPath<Texture2D>(FileFor(id));
            if (!mat || !tex || !mat.HasProperty(slot))
                throw new InvalidOperationException($"Missing Sandbox layer {index}/{slot} for {id}");
            if (mat.GetTexture(slot) == tex) return;
            mat.SetTexture(slot, tex);
            EditorUtility.SetDirty(mat);
        }

        internal static Material Quarry(string name, float metal = 0)
        {
            string path = Arenas + "Quarry " + name;
            if (!AssetDatabase.LoadAssetAtPath<Material>(path + ".mat"))
            {
                var material = new Material(Shader.Find("Standard"));
                material.SetFloat("_Metallic", metal);
                material.SetFloat("_Glossiness", metal > 0 ? .34f : .12f);
                AssetDatabase.CreateAsset(material, path + ".mat");
            }
            return Bind(path);
        }

        static Material Bind(string path)
        {
            var surface = Surfaces[path];
            string file = FileFor(surface.id);
            var importer = AssetImporter.GetAtPath(file) as TextureImporter;
            if (!importer) throw new InvalidOperationException("Missing arena texture: " + file);
            var web = importer.GetPlatformTextureSettings("WebGL");
            // Mirrored addressing keeps both sides of each join sampling the same edge.
            if (importer.textureType != TextureImporterType.Default || !importer.sRGBTexture ||
                !importer.mipmapEnabled || importer.wrapModeU != TextureWrapMode.Mirror ||
                importer.wrapModeV != TextureWrapMode.Mirror || importer.anisoLevel != 4 ||
                importer.alphaSource != TextureImporterAlphaSource.None || importer.maxTextureSize != 1024 ||
                !web.overridden || web.maxTextureSize != 512 || web.format != TextureImporterFormat.Automatic ||
                web.textureCompression != TextureImporterCompression.Compressed)
            {
                importer.textureType = TextureImporterType.Default;
                importer.sRGBTexture = true;
                importer.mipmapEnabled = true;
                importer.wrapMode = TextureWrapMode.Mirror;
                importer.anisoLevel = 4;
                importer.alphaSource = TextureImporterAlphaSource.None;
                importer.maxTextureSize = 1024;
                web.name = "WebGL";
                web.overridden = true;
                web.maxTextureSize = 512;
                web.format = TextureImporterFormat.Automatic;
                web.textureCompression = TextureImporterCompression.Compressed;
                importer.SetPlatformTextureSettings(web);
                importer.SaveAndReimport();
            }
            var texture = AssetDatabase.LoadAssetAtPath<Texture2D>(file);
            if (!texture || texture.width != texture.height)
                throw new InvalidOperationException("Invalid arena texture: " + file);
            var mat = AssetDatabase.LoadAssetAtPath<Material>(path + ".mat");
            if (path == Arenas + "Quarry layered stone" || path == Arenas + "Quarry concrete")
            {
                var shader = AssetDatabase.LoadAssetAtPath<Shader>(Root + "Shaders/QuarrySurface.shader");
                if (!shader || ShaderUtil.ShaderHasError(shader)) throw new InvalidOperationException("Invalid quarry shader");
                float size = surface.id == "Cliff" ? 9f : 5f;
                if (mat.shader != shader || mat.GetFloat("_Metres") != size)
                {
                    mat.shader = shader;
                    mat.SetFloat("_Metres", size);
                    EditorUtility.SetDirty(mat);
                }
            }
            else
            {
                // A single shared shader fits the existing materials. Keep Sandbox
                // UVs intact. Give the cubes, ramps and oversize open ground in
                // Foundry and Quarry the same density in metres, regardless of size.
                var shader = AssetDatabase.LoadAssetAtPath<Shader>(Root + "Shaders/DistrictSurface.shader");
                if (!shader || ShaderUtil.ShaderHasError(shader))
                    throw new InvalidOperationException("Invalid district shader");
                float yard = path == Arenas + "FoundryBattle ground" ? 1 :
                             path == Arenas + "Quarry gravel" ? 2 : path == Sandbox + "29" ? 3 : 0;
                float tile = path.StartsWith(Sandbox, StringComparison.Ordinal) ? 0 : yard > 0 ? 7 : 4;
                if (mat.shader != shader || mat.GetFloat("_TileMetres") != tile || mat.GetFloat("_Yard") != yard)
                {
                    mat.shader = shader;
                    mat.SetFloat("_TileMetres",tile);
                    mat.SetFloat("_Yard",yard);
                    EditorUtility.SetDirty(mat);
                }
            }
            var tiling = new Vector2(surface.u, surface.v);
            if (mat.mainTexture != texture || mat.mainTextureScale != tiling || mat.color != Color.white)
            {
                mat.mainTexture = texture;
                mat.mainTextureScale = tiling;
                mat.color = Color.white;
                EditorUtility.SetDirty(mat);
            }
            return mat;
        }
    }
}
