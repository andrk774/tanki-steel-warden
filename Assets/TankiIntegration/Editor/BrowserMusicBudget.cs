using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;
using UnityEngine.SceneManagement;
namespace TankiIntegration.Editor
{
    // Only the build's scene copies change. Source scenes and full recordings stay intact.
    public sealed class BrowserMusicBudget : IProcessSceneWithReport
    {
        public int callbackOrder=>100;
        public void OnProcessScene(Scene scene,BuildReport report)
        {
            if(report==null || report.summary.platform!=BuildTarget.WebGL)return;
            foreach(var root in scene.GetRootGameObjects())foreach(var source in root.GetComponentsInChildren<AudioSource>(true))
            {
                string path=AssetDatabase.GetAssetPath(source.clip),replacement=null;
                if(path=="Assets/Audio/Music/Mecha Theme.mp3")replacement="Mecha";
                if(path=="Assets/Audio/Music/MenuBGMusic2.mp3")replacement="Menu";
                if(replacement==null)continue;
                var clip=AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/TankiIntegration/Generated/BrowserAudio/"+replacement+".ogg");
                if(!clip)throw new BuildFailedException("Missing browser music "+replacement);
                source.clip=clip;
            }
        }
    }
}
