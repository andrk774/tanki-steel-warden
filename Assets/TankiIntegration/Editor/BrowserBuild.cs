using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace TankiIntegration.Editor
{
    public static class BrowserBuild
    {
        [MenuItem("Tanki/Build browser game")]
        public static void Build()
        {
            ConceptSeriesBuild.Install();
            ArmorFinish.Install();
            PaintCatalog.Validate();
            ExtraArenaInstaller.Install();
            OpenArenaInstaller.Install();
            FrontierInstaller.Install();
            string output = Path.GetFullPath("Builds/WebGLStaging");
            Directory.CreateDirectory(output);
            // Uncompressed files also work with a simple local HTTP server.
            PlayerSettings.productName = "Steel Warden";
            PlayerSettings.bundleVersion = "39.0.1";
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.decompressionFallback = false;
            // The source project uses linear lighting, which requires WebGL 2.
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.WebGL, false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.WebGL, new[] { UnityEngine.Rendering.GraphicsDeviceType.OpenGLES3 });
            var scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray();
            if (scenes.Length == 0 || scenes.Any(s => !File.Exists(s)))
                throw new InvalidOperationException("Enabled game scenes are missing.");
            SandboxImporter.Import();
            ArenaSurfaces.Install();
            BattleAudioInstaller.Install();
            BrowserAssetBudget.Apply();
            BattleValidation.Validate();
            CameraValidation.Validate();
            CombatValidation.Validate();
            ModuleValidation.Validate();
            TrackValidation.Validate();
            SandboxTerrainValidation.ValidateAll();
            ArenaExporter.Export();
            foreach (string scenePath in scenes)
            {
                var scene = EditorSceneManager.OpenScene(scenePath);
                // Retain the shipped baked lightmaps; do not rebake on every build.
                Lightmapping.Cancel();
                Lightmapping.TryGetLightingSettings(out var lighting);
                if (lighting != null && (lighting.realtimeGI || lighting.autoGenerate))
                {
                    // WebGL cannot use Enlighten realtime GI. Keep the source settings
                    // for other scenes and give the game scene its own browser settings.
                    const string lightingFolder = "Assets/TankiIntegration/Generated/Lighting";
                    Directory.CreateDirectory(lightingFolder);
                    AssetDatabase.Refresh();
                    string lightingPath = lightingFolder + "/" + Path.GetFileNameWithoutExtension(scenePath) + ".lighting";
                    var browserLighting = AssetDatabase.LoadAssetAtPath<LightingSettings>(lightingPath);
                    if (!browserLighting)
                    {
                        browserLighting = UnityEngine.Object.Instantiate(lighting);
                        browserLighting.name = Path.GetFileNameWithoutExtension(scenePath) + " WebGL";
                        AssetDatabase.CreateAsset(browserLighting, lightingPath);
                    }
                    browserLighting.realtimeGI = false;
                    browserLighting.autoGenerate = false;
                    EditorUtility.SetDirty(browserLighting);
                    Lightmapping.lightingSettings = browserLighting;
                    AssetDatabase.SaveAssets();
                }
                if (scene.name.EndsWith("Battle", StringComparison.Ordinal))
                {
                    // Arena cameras use a camera-local sky and runtime trilight. Avoid importing
                    // an unrelated skybox reflection into the WebGL lighting probe.
                    RenderSettings.skybox = null;
                    RenderSettings.reflectionIntensity = 0f;
                    RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight;
                    RenderSettings.ambientSkyColor = new Color(.64f,.72f,.8f);
                    RenderSettings.ambientEquatorColor = new Color(.42f,.47f,.51f);
                    RenderSettings.ambientGroundColor = new Color(.27f,.28f,.25f);
                }
                EditorSceneManager.MarkSceneDirty(scene);
                EditorSceneManager.SaveScene(scene);
                int missing = scene.GetRootGameObjects()
                    .SelectMany(root => root.GetComponentsInChildren<Transform>(true))
                    .Sum(t => GameObjectUtility.GetMonoBehavioursWithMissingScriptCount(t.gameObject));
                Debug.Log("TANKI_SCENE_CHECK: " + scenePath + "; missing scripts=" + missing);
                if (missing > 0) throw new InvalidOperationException(scenePath + " contains missing scripts: " + missing);
            }
            var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = scenes,
                locationPathName = output,
                target = BuildTarget.WebGL,
                options = BuildOptions.None
            });
            File.WriteAllLines("Builds/packed-assets.tsv",report.packedAssets.SelectMany(p=>p.contents).GroupBy(p=>p.sourceAssetPath).Select(g=>new{path=g.Key,size=g.Sum(p=>(long)p.packedSize)}).OrderByDescending(p=>p.size).Select(p=>p.size+"\t"+p.path));
            File.WriteAllText("Builds/build-result.json", JsonUtility.ToJson(new Result
            {
                result = report.summary.result.ToString(),
                errors = report.summary.totalErrors,
                warnings = report.summary.totalWarnings,
                bytes = report.summary.totalSize,
                seconds = report.summary.totalTime.TotalSeconds,
                output = output
            }, true));
            if (report.summary.result != BuildResult.Succeeded)
                throw new Exception("WebGL build failed: " + report.summary.result);
            Debug.Log("TANKI_WEBGL_BUILD_OK: " + output);
        }

        [Serializable] class Result
        {
            public string result, output;
            public int errors, warnings;
            public ulong bytes;
            public double seconds;
        }
    }
}
