using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace TankiIntegration.Editor
{
    public static class PaintCatalog
    {
        // The PNGs here are original artwork. Keep their paths and GUIDs stable.
        public const string Folder = "Assets/TankiIntegration/Generated/PaintsV2";
        const int SourceSize = 1024;
        const int BrowserSize = 512;
        static readonly string[] Names =
        {
            "Arctic", "Taiga", "Desert", "Urban", "Nightfall", "Jungle",
            "Copper", "Cobalt", "Crimson", "Amber", "Emerald", "Violet",
            "Carbon", "Hazard", "Glacier", "Magma", "Circuit", "Pulse",
            "Ocean", "Sandstorm", "Titanium", "Obsidian", "Mint", "Solar",
            "Cryosteel", "Amethyst", "Aurum", "Skin Frost", "Skin Prism", "Skin Sovereign"
        };

        static string PathFor(string name) => Folder + "/" + name;

        static SkinsList GarageList()
        {
            var list = AssetDatabase.LoadAssetAtPath<SkinsList>("Assets/Scripts/Skins/Skins.asset");
            if (!list) throw new InvalidOperationException("Missing garage paint list");
            return list;
        }

        static TextureImporter Source(string name)
        {
            var path = PathFor(name) + ".png";
            var importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (!importer)
                throw new FileNotFoundException("Missing paint texture. Check Git LFS: " + path);
            importer.GetSourceTextureWidthAndHeight(out int width, out int height);
            if (width != SourceSize || height != SourceSize)
                throw new InvalidDataException($"Expected {SourceSize}x{SourceSize} for {path}, found {width}x{height}");
            return importer;
        }

        static bool Configured(TextureImporter importer)
        {
            var web = importer.GetPlatformTextureSettings("WebGL");
            return importer.textureType == TextureImporterType.Default &&
                   importer.sRGBTexture && importer.mipmapEnabled &&
                   importer.wrapModeU == TextureWrapMode.Mirror && importer.wrapModeV == TextureWrapMode.Mirror &&
                   importer.alphaSource == TextureImporterAlphaSource.None &&
                   importer.maxTextureSize == SourceSize && web.overridden && web.maxTextureSize == BrowserSize &&
                   web.textureCompression == TextureImporterCompression.Compressed;
        }

        static void Configure(TextureImporter importer)
        {
            if (Configured(importer)) return;
            importer.textureType = TextureImporterType.Default;
            importer.sRGBTexture = true;
            importer.alphaSource = TextureImporterAlphaSource.None;
            importer.mipmapEnabled = true;
            // Both armor shaders tile the texture. Mirror joins unmatched edges without a seam.
            importer.wrapMode = TextureWrapMode.Mirror;
            importer.maxTextureSize = SourceSize;
            var web = importer.GetPlatformTextureSettings("WebGL");
            web.name = "WebGL";
            web.overridden = true;
            web.maxTextureSize = BrowserSize;
            web.format = TextureImporterFormat.Automatic;
            web.textureCompression = TextureImporterCompression.Compressed;
            importer.SetPlatformTextureSettings(web);
            importer.SaveAndReimport();
        }

        [MenuItem("Tanki/Install paint catalog")]
        public static void Install()
        {
            // Check the entire set before making changes. Never regenerate PNGs on a rebuild.
            var list = GarageList();
            var sources = Names.Select(Source).ToArray();
            var cards = new List<SkinCard>(Names.Length);
            for (int i = 0; i < Names.Length; i++)
            {
                string name = Names[i];
                Configure(sources[i]);
                string path = PathFor(name);
                var texture = AssetDatabase.LoadAssetAtPath<Texture2D>(path + ".png");
                if (!texture) throw new InvalidDataException("Cannot load paint " + name);
                var card = AssetDatabase.LoadAssetAtPath<SkinCard>(path + ".asset");
                if (!card)
                {
                    card = ScriptableObject.CreateInstance<SkinCard>();
                    card.skinPrice = (ushort)(i < 24 ? 100 + i / 6 * 50 : 600 + RareCosmetics.Tier(name) * 400);
                    AssetDatabase.CreateAsset(card, path + ".asset");
                }
                if (card.skinName != name || card.skinTexture != texture)
                {
                    card.skinName = name;
                    card.skinTexture = texture;
                    EditorUtility.SetDirty(card);
                }
                cards.Add(card);
            }
            if (list.allSkins == null || !list.allSkins.SequenceEqual(cards))
            {
                list.allSkins = cards;
                EditorUtility.SetDirty(list);
            }
            AssetDatabase.SaveAssets();
            Validate();
        }

        [MenuItem("Tanki/Validate paint catalog")]
        public static void Validate()
        {
            var list = GarageList();
            if (list.allSkins == null || list.allSkins.Count != Names.Length)
                throw new InvalidOperationException("Incomplete garage paint list");
            foreach (string series in new[] { "SteelWarden", "ConceptSeries" })
            {
                var armor = AssetDatabase.LoadAssetAtPath<Material>(
                    $"Assets/TankiIntegration/Generated/{series}/Brushed armor.mat");
                if (!armor || !armor.HasProperty("_Skin") || !AssetDatabase.Contains(armor.GetTexture("_PaintMask")))
                    throw new InvalidOperationException($"Missing persistent paint mask on {series} armor");
            }
            var hashes = new HashSet<Hash128>();
            for (int i = 0; i < Names.Length; i++)
            {
                var card = list.allSkins[i];
                var name = Names[i];
                if (!card || card.Name != name || !card.skinTexture ||
                    AssetDatabase.GetAssetPath(card.skinTexture) != PathFor(name) + ".png" ||
                    !Configured(Source(name)) || !hashes.Add(card.skinTexture.imageContentsHash))
                    throw new InvalidOperationException("Missing, misconfigured or duplicate paint: " + name);
            }
            Debug.Log($"PAINT_CATALOG_OK: {hashes.Count} unique paints, source {SourceSize}, WebGL {BrowserSize}");
        }
    }
}
