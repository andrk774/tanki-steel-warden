using System.IO;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;
namespace TankiIntegration.Editor
{
 public static class PaintCatalog
 {
  public const string Folder="Assets/TankiIntegration/Generated/PaintsV2";
  public static void Install()
  {
   Directory.CreateDirectory(Folder);
   string[] names={"Arctic","Taiga","Desert","Urban","Nightfall","Jungle","Copper","Cobalt","Crimson","Amber","Emerald","Violet","Carbon","Hazard","Glacier","Magma","Circuit","Pulse","Ocean","Sandstorm","Titanium","Obsidian","Mint","Solar","Cryosteel","Amethyst","Aurum","Skin Frost","Skin Prism","Skin Sovereign"};
   string[] colors={"B7D3DF","53794B","BE9D68","798694","354469","3C775B","BD8057","467EC7","B6494C","D69B35","2DAD87","9363C5","6A737E","DCC244","72CADC","E56738","3ACDBE","CC57BE","377AAB","BCAA85","B5C1CE","535569","8CC7AD","E5BD70","55CFFF","A065E8","DDB251","76D8F0","934AE0","D7A94B"};
   var cards=new List<SkinCard>();
   for(int k=0;k<names.Length;k++)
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
    tex.SetPixels(pixels);tex.Apply();string png=Folder+"/"+names[k]+".png";File.WriteAllBytes(png,tex.EncodeToPNG());Object.DestroyImmediate(tex);
    AssetDatabase.ImportAsset(png);var importer=(TextureImporter)AssetImporter.GetAtPath(png);importer.wrapMode=TextureWrapMode.Repeat;importer.mipmapEnabled=true;importer.maxTextureSize=256;importer.SaveAndReimport();
    string asset=Folder+"/"+names[k]+".asset";var card=AssetDatabase.LoadAssetAtPath<SkinCard>(asset);if(!card){card=ScriptableObject.CreateInstance<SkinCard>();AssetDatabase.CreateAsset(card,asset);}
    card.skinName=names[k];card.skinPrice=(ushort)(k<24?100+(k/6)*50:600+RareCosmetics.Tier(names[k])*400);card.skinTexture=AssetDatabase.LoadAssetAtPath<Texture2D>(png);EditorUtility.SetDirty(card);cards.Add(card);
   }
   foreach(string id in AssetDatabase.FindAssets("t:SkinsList")){var list=AssetDatabase.LoadAssetAtPath<SkinsList>(AssetDatabase.GUIDToAssetPath(id));list.allSkins=cards;list.unlockedSkins=new List<SkinCard>();EditorUtility.SetDirty(list);}
   AssetDatabase.SaveAssets();Debug.Log("PAINT_CATALOG: 30 paints and cosmetic armor kits");
  }
 }
}
