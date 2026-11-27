using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace TankiIntegration.Editor
{
    public static class GarageInstaller
    {
        public const string ScenePath="Assets/Scenes/Garage.unity";
        [MenuItem("Tanki/Create reference garage")]
        public static void Install()
        {
            GarageTankImporter.Import();
            SteelWarden.Install();
            WardenHero.Install();
            PaintCatalog.Install();
            if(!File.Exists(ScenePath))
            {
                var original=EditorSceneManager.OpenScene("Assets/Scenes/Mwnu.unity");
                var source=Object.FindObjectOfType<GameInfoSaver>();
                if(!source)throw new System.InvalidOperationException("GameInfoSaver missing in base menu");
                var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Additive);
                SceneManager.SetActiveScene(scene);
                var save=new GameObject("GameInfoSaver").AddComponent<GameInfoSaver>();EditorUtility.CopySerialized(source,save);
                new GameObject("Garage presentation").AddComponent<GarageMenu>();
                EditorSceneManager.SaveScene(scene,ScenePath);
                EditorSceneManager.CloseScene(original,true);
            }
            var garageScene=EditorSceneManager.OpenScene(ScenePath);
            var garage=Object.FindObjectOfType<GarageMenu>();
            garage.interfaceFont=AssetDatabase.LoadAssetAtPath<Font>("Assets/TextMesh Pro/Fonts/LiberationSans.ttf");
            if(!garage.interfaceFont)throw new System.InvalidOperationException("Garage UI font missing");
            EditorUtility.SetDirty(garage);EditorSceneManager.MarkSceneDirty(garageScene);EditorSceneManager.SaveScene(garageScene);
            EditorBuildSettings.scenes=new[]{new EditorBuildSettingsScene(ScenePath,true)}
                .Concat(EditorBuildSettings.scenes.Where(s=>s.path!=ScenePath)).ToArray();
            PlayerSettings.WebGL.template="PROJECT:TankiGarage";
            AssetDatabase.SaveAssets();
            Debug.Log("TANKI_GARAGE_INSTALLED");
        }
        public static void Build() { Install();SandboxBattleInstaller.Install();BrowserBuild.Build(); }
        [MenuItem("Tanki/Open garage")]
        public static void Open()
        {
            if(!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            if(!File.Exists(ScenePath))Install();
            EditorSceneManager.OpenScene(ScenePath);
        }
    }
}
