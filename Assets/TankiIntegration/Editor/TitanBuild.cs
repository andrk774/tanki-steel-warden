using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace TankiIntegration.Editor
{
    public static class TitanBuild
    {
        // Use a staging project. The WebGL player and its level list are kept independent.
        [MenuItem("Tanki/Titans/Create arena scene")]
        public static void Scene()
        {
            if(!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())return;
            var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
            var game=new GameObject("Steel Warden | Titans").AddComponent<TitanOps>();
            game.typeface=AssetDatabase.LoadAssetAtPath<Font>("Assets/TextMesh Pro/Fonts/LiberationSans.ttf");
            if(!game.typeface)throw new InvalidOperationException("Missing typeface");
            if(!EditorSceneManager.SaveScene(scene,ScenePath))throw new IOException(ScenePath);
        }
        const string ScenePath="Assets/Titans40.unity";
        static void SetInsignia()
        {
            // Original angular helmet with a cyan sight on a field of hazard gold.
            const string path="Assets/Titans40Insignia.png";
            var art=new Texture2D(512,512,TextureFormat.RGBA32,false);
            var pixels=new Color32[512*512];
            Color32 navy=new Color32(9,23,42,255),steel=new Color32(53,81,108,255);
            for(int i=0;i<pixels.Length;i++){
                int x=Math.Abs(i%512-256),y=511-i/512;
                Color32 c=new Color32(255,(byte)(200-y/7),(byte)(77-y/11),255);
                if(x>198 && (x+y)%89<27)c=new Color32(233,132,22,255);
                if(y>77 && y<436 && x<152 && x<y+11 && y<446-x*3/5){
                    c=navy;
                    if(x<133 && y>98 && x<y-13 && y<201+x/4)c=steel;
                    if(x<10 && y<182)c=navy;
                    if(x<116 && y<265-x/5 && y>233-x/5)c=new Color32(84,253,255,255);
                    if(y>286 && y<409-x/2 && x<113 && x>35)c=steel;
                    if(y>299 && y<382 && x<18)c=new Color32(255,177,44,255);
                }
                if(x>=151 && x<181 && y>179 && y<316)c=navy;
                pixels[i]=c;
            }
            art.SetPixels32(pixels);art.Apply();
            File.WriteAllBytes(path,art.EncodeToPNG());
            UnityEngine.Object.DestroyImmediate(art);
            AssetDatabase.ImportAsset(path,ImportAssetOptions.ForceSynchronousImport);
            var import=(TextureImporter)AssetImporter.GetAtPath(path);
            if(import.textureCompression!=TextureImporterCompression.Uncompressed || import.mipmapEnabled){
                import.textureCompression=TextureImporterCompression.Uncompressed;
                import.mipmapEnabled=false;
                import.SaveAndReimport();
            }
            var tex=AssetDatabase.LoadAssetAtPath<Texture2D>(path);
            PlayerSettings.SetIconsForTargetGroup(BuildTargetGroup.Unknown,new[]{tex});
        }
        public static void Desktop()=>Player(false);
        public static void Android()=>Player(true);
        static void Player(bool android)
        {
            TitanTests.Run();
            Scene();
            var target=android?BuildTarget.Android:BuildTarget.StandaloneLinux64;
            if(EditorUserBuildSettings.activeBuildTarget!=target || !BuildPipeline.IsBuildTargetSupported(
                android?BuildTargetGroup.Android:BuildTargetGroup.Standalone,target))
                throw new InvalidOperationException("Switch build target to "+target);
            SetInsignia();
            PlayerSettings.productName="Steel Warden · Титаны";
            PlayerSettings.companyName="Steel Warden";
            PlayerSettings.bundleVersion="40.0.0";
            PlayerSettings.defaultScreenWidth=1280;
            PlayerSettings.defaultScreenHeight=720;
            PlayerSettings.fullScreenMode=FullScreenMode.Windowed;
            if(android){
                PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android,"com.steelwarden.titans");
                PlayerSettings.Android.bundleVersionCode=40000;
                PlayerSettings.Android.minSdkVersion=AndroidSdkVersions.AndroidApiLevel24;
                PlayerSettings.Android.targetSdkVersion=(AndroidSdkVersions)33;
                PlayerSettings.Android.useCustomKeystore=false;
                PlayerSettings.SetScriptingBackend(BuildTargetGroup.Android,ScriptingImplementation.IL2CPP);
                PlayerSettings.Android.targetArchitectures=AndroidArchitecture.ARM64;
                PlayerSettings.SetManagedStrippingLevel(BuildTargetGroup.Android,ManagedStrippingLevel.Medium);
                PlayerSettings.SetUseDefaultGraphicsAPIs(target,false);
                PlayerSettings.SetGraphicsAPIs(target,new[]{GraphicsDeviceType.OpenGLES3});
                PlayerSettings.defaultInterfaceOrientation=UIOrientation.AutoRotation;
                PlayerSettings.allowedAutorotateToPortrait=PlayerSettings.allowedAutorotateToPortraitUpsideDown=false;
                PlayerSettings.allowedAutorotateToLandscapeLeft=PlayerSettings.allowedAutorotateToLandscapeRight=true;
                PlayerSettings.Android.renderOutsideSafeArea=true;
                EditorUserBuildSettings.androidBuildSystem=AndroidBuildSystem.Gradle;
                EditorUserBuildSettings.exportAsGoogleAndroidProject=true;
                EditorUserBuildSettings.buildAppBundle=false;
                EditorUserBuildSettings.androidBuildType=AndroidBuildType.Release;
                EditorUserBuildSettings.androidBuildSubtarget=MobileTextureSubtarget.ETC2;
            }
            Directory.CreateDirectory("Builds");
            string path=android?"Builds/TitansAndroid":"Builds/Native40/Titans.x86_64";
            var result=BuildPipeline.BuildPlayer(new[]{ScenePath},path,target,BuildOptions.CompressWithLz4);
            if(result.summary.result!=BuildResult.Succeeded || result.summary.totalErrors>0)
                throw new InvalidOperationException(result.summary.result+" errors "+result.summary.totalErrors);
            // The full project also includes WebGL networking. The native player is offline.
            if(android){
                var manifest=Path.Combine(path,"unityLibrary/src/main/AndroidManifest.xml");
                var xml=new System.Xml.XmlDocument();
                xml.Load(manifest);
                foreach(System.Xml.XmlElement permission in xml.SelectNodes("/manifest/uses-permission")){
                    string id=permission.GetAttribute("name","http://schemas.android.com/apk/res/android");
                    if(id=="android.permission.INTERNET")permission.ParentNode.RemoveChild(permission);
                }
                xml.Save(manifest);
            }
            Debug.Log("TITANS40 BUILT "+target+" bytes "+result.summary.totalSize+" warnings "+result.summary.totalWarnings);
        }
    }
}
