using System.IO;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;
namespace TankiIntegration.Editor
{
 public static class PaintCatalog
 {
  public const string Folder="Assets/TankiIntegration/Generated/PaintsV2";
  public const string AuthoredFolder="Assets/TankiIntegration/Art/Paints";
  [MenuItem("Tanki/Install paint catalog")]
  public static void Install()
  {
   Directory.CreateDirectory(Folder);
   string[] names={"Arctic","Taiga","Desert","Urban","Nightfall","Jungle","Copper","Cobalt","Crimson","Amber","Emerald","Violet","Carbon","Hazard","Glacier","Magma","Circuit","Pulse","Ocean","Sandstorm","Titanium","Obsidian","Mint","Solar","Cryosteel","Amethyst","Aurum","Skin Frost","Skin Prism","Skin Sovereign"};
   string[] colors={"B7D3DF","53794B","BE9D68","798694","354469","3C775B","BD8057","467EC7","B6494C","D69B35","2DAD87","9363C5","6A737E","DCC244","72CADC","E56738","3ACDBE","CC57BE","377AAB","BCAA85","B5C1CE","535569","8CC7AD","E5BD70","55CFFF","A065E8","DDB251","76D8F0","934AE0","D7A94B"};
   // Validate every source before changing any generated texture or card.
   var authored=ReadAuthoredPaints(names);
   var cards=new List<SkinCard>();
   for(int k=0;k<names.Length;k++)
   {
    string png=Folder+"/"+names[k]+".png";
    bool hasAuthored=authored.TryGetValue(names[k],out var source);
    if(hasAuthored)File.WriteAllBytes(png,source);
    else
    {
     Color main;ColorUtility.TryParseHtmlString("#"+colors[k],out main);
     var tex=new Texture2D(256,256,TextureFormat.RGB24,false);var pixels=new Color[256*256];
     for(int y=0;y<256;y++)for(int x=0;x<256;x++)
     {
      float u=x/256f*Mathf.PI*2,v=y/256f*Mathf.PI*2;
      float wave=Mathf.Sin(u*3+Mathf.Sin(v*2+k)) + Mathf.Cos(v*4+Mathf.Sin(u*2));
      float blend;
      switch(k/6){case 0:blend=wave>.65f?.95f:wave<-.5f?.16f:.55f;break;
       case 1:blend=((x+y*2)%64)<12?.22f:.85f;break;
       case 2:blend=k%2==0?((x%32<3||y%32<3)?.95f:.25f):((x+y)%64<30?.9f:.14f);break;
       default:blend=.48f+.28f*Mathf.Sin(u*4+Mathf.Sin(v*4));break;}
      if(k>=24){float facet=Mathf.Abs(Mathf.Sin(u*5+v*3));blend=k%3==0?(facet>.6f?.95f:.3f):k%3==1?(.25f+.7f*Mathf.Abs(Mathf.Sin(u*4-v*3))):((x%64<5||y%64<5)?.95f:.13f);}
      float grain=((x*73+y*151+k*19)%31)/3100f;
      pixels[y*256+x]=Color.Lerp(main*.18f,main,blend)+new Color(grain,grain,grain);
     }
     tex.SetPixels(pixels);tex.Apply();File.WriteAllBytes(png,tex.EncodeToPNG());Object.DestroyImmediate(tex);
    }
    // Keep the generated PNG path and .meta GUID so existing material/card references survive.
    AssetDatabase.ImportAsset(png,ImportAssetOptions.ForceSynchronousImport);
    var importer=(TextureImporter)AssetImporter.GetAtPath(png);
    importer.textureType=TextureImporterType.Default;
    importer.sRGBTexture=true;importer.alphaSource=TextureImporterAlphaSource.None;
    importer.wrapMode=TextureWrapMode.Repeat;importer.mipmapEnabled=true;
    importer.isReadable=false;importer.filterMode=FilterMode.Bilinear;
    importer.maxTextureSize=hasAuthored?512:256;
    var web=importer.GetPlatformTextureSettings("WebGL");
    web.name="WebGL";web.overridden=true;web.maxTextureSize=importer.maxTextureSize;
    web.format=TextureImporterFormat.Automatic;web.textureCompression=TextureImporterCompression.Compressed;
    importer.SetPlatformTextureSettings(web);importer.SaveAndReimport();
    string asset=Folder+"/"+names[k]+".asset";var card=AssetDatabase.LoadAssetAtPath<SkinCard>(asset);if(!card){card=ScriptableObject.CreateInstance<SkinCard>();AssetDatabase.CreateAsset(card,asset);}
    card.skinName=names[k];card.skinPrice=(ushort)(k<24?100+(k/6)*50:600+RareCosmetics.Tier(names[k])*400);card.skinTexture=AssetDatabase.LoadAssetAtPath<Texture2D>(png);EditorUtility.SetDirty(card);cards.Add(card);
   }
   foreach(string id in AssetDatabase.FindAssets("t:SkinsList")){var list=AssetDatabase.LoadAssetAtPath<SkinsList>(AssetDatabase.GUIDToAssetPath(id));list.allSkins=cards;list.unlockedSkins=new List<SkinCard>();EditorUtility.SetDirty(list);}
   AssetDatabase.SaveAssets();Debug.Log("PAINT_CATALOG: 30 paints and cosmetic armor kits");
  }
  static Dictionary<string,byte[]> ReadAuthoredPaints(string[] names)
  {
   var result=new Dictionary<string,byte[]>();
   if(!Directory.Exists(AuthoredFolder))return result;
   var known=new HashSet<string>(names,System.StringComparer.Ordinal);
   foreach(string path in Directory.GetFiles(AuthoredFolder,"*",SearchOption.TopDirectoryOnly))
   {
    if(!string.Equals(Path.GetExtension(path),".png",System.StringComparison.OrdinalIgnoreCase))continue;
    string name=Path.GetFileNameWithoutExtension(path);
    if(!known.Contains(name)||Path.GetExtension(path)!=".png")
     throw new System.InvalidOperationException("Unknown authored paint filename (case sensitive): "+path);
    if(new FileInfo(path).Length>8*1024*1024)
     throw new System.InvalidOperationException("Authored paint exceeds 8 MiB: "+path);
    byte[] bytes=File.ReadAllBytes(path);
    byte[] signature={137,80,78,71,13,10,26,10};
    for(int i=0;i<signature.Length;i++)
     if(bytes.Length<=i||bytes[i]!=signature[i])
      throw new System.InvalidOperationException("Authored paint is not a PNG; fetch Git LFS objects if needed: "+path);
    // Bound allocation before decoding. A source must be a square 512 or 1024 px PNG.
    if(bytes.Length<24||bytes[12]!=73||bytes[13]!=72||bytes[14]!=68||bytes[15]!=82)
     throw new System.InvalidOperationException("Authored paint has no PNG IHDR: "+path);
    int width=(bytes[16]<<24)|(bytes[17]<<16)|(bytes[18]<<8)|bytes[19];
    int height=(bytes[20]<<24)|(bytes[21]<<16)|(bytes[22]<<8)|bytes[23];
    if(width!=height||(width!=512&&width!=1024))
     throw new System.InvalidOperationException("Authored paint must be square, 512 or 1024 px: "+path);
    var probe=new Texture2D(2,2,TextureFormat.RGBA32,false);
    try
    {
     if(!probe.LoadImage(bytes)||probe.width!=width||probe.height!=height)
      throw new System.InvalidOperationException("Cannot decode authored paint: "+path);
     foreach(var pixel in probe.GetPixels32())
      if(pixel.a!=255)throw new System.InvalidOperationException("Authored paint must be fully opaque: "+path);
    }
    finally{Object.DestroyImmediate(probe);}
    result.Add(name,bytes);
   }
   return result;
  }
 }
}
