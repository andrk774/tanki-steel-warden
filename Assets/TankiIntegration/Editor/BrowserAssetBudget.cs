using System.IO;
using UnityEditor;
using UnityEngine;
namespace TankiIntegration.Editor {
 public static class BrowserAssetBudget {
  public static void Apply(){
   // Only large, previously packed 3D textures; preserve UI and generated paint art.
   if(File.Exists("Builds/packed-assets.tsv"))foreach(var line in File.ReadAllLines("Builds/packed-assets.tsv")){
    var fields=line.Split('\t');if(fields.Length!=2||!long.TryParse(fields[0],out var size)||size<600000)continue;
    var path=fields[1];
    if(!(path.StartsWith("Assets/TankiIntegration/Sandbox/Textures/")||path.StartsWith("Assets/Missile/Textures/")||path.StartsWith("Assets/BasicMeshes/")||path.StartsWith("Assets/Fx Explosion Pack/")))continue;
    var importer=AssetImporter.GetAtPath(path) as TextureImporter;if(!importer)continue;
    var settings=importer.GetPlatformTextureSettings("WebGL");
    if(settings.overridden&&settings.maxTextureSize==512)continue;
    settings.name="WebGL";settings.overridden=true;settings.maxTextureSize=512;
    settings.format=TextureImporterFormat.Automatic;settings.textureCompression=TextureImporterCompression.Compressed;settings.compressionQuality=50;
    importer.SetPlatformTextureSettings(settings);importer.SaveAndReimport();
   }
   foreach(var path in new[]{"Assets/Audio/Music/Mecha Theme.mp3","Assets/Audio/Music/MenuBGMusic2.mp3","Assets/Audio/Sounds/Shield/ShieldRegeneration.mp3"}){
    var importer=AssetImporter.GetAtPath(path) as AudioImporter;if(!importer)continue;
    var settings=importer.defaultSampleSettings;settings.quality=.2f;settings.compressionFormat=AudioCompressionFormat.Vorbis;
    settings.sampleRateSetting=AudioSampleRateSetting.OverrideSampleRate;settings.sampleRateOverride=22050;
    settings.loadType=AudioClipLoadType.CompressedInMemory;
    var current=importer.GetOverrideSampleSettings("WebGL");
    if(!importer.ContainsSampleSettingsOverride("WebGL")||current.quality!=settings.quality||current.sampleRateOverride!=22050||current.loadType!=settings.loadType){
     if(!importer.SetOverrideSampleSettings("WebGL",settings)){
      // This editor rejects some WebGL audio overrides. Preserve original import
      // metadata, then use the default settings that WebGL actually translates.
      Directory.CreateDirectory("Design/OriginalAudioImports");
      var backup="Design/OriginalAudioImports/"+Path.GetFileName(path)+".meta";
      if(!File.Exists(backup))File.Copy(path+".meta",backup);
      importer.defaultSampleSettings=settings;
     }
     importer.SaveAndReimport();
    }
   }
  }
 }
}
