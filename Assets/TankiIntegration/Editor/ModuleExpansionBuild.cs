using UnityEditor;
namespace TankiIntegration.Editor
{
 public static class ModuleExpansionBuild
 {
  public static void Build(){
   PaintCatalog.Install();
   var importer=(TextureImporter)AssetImporter.GetAtPath("Assets/TankiIntegration/Runtime/Resources/ModuleConcept.png");
   if(importer){importer.maxTextureSize=2048;importer.mipmapEnabled=false;importer.SaveAndReimport();}
   BrowserBuild.Build();
  }
 }
}
