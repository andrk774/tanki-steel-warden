using System.IO;
using System.Linq;
using System.Collections.Generic;
using UnityEngine;
using UnityEditor;
namespace TankiIntegration.Editor
{
 public static class ArmorFinish
 {
  const string Folder="Assets/TankiIntegration/Generated/ArmorFinish";
  public static void Install()
  {
   Directory.CreateDirectory(Folder);AssetDatabase.Refresh();
   const int size=256;var image=new Texture2D(size,size,TextureFormat.RGB24,false);var colors=new Color[size*size];
   var random=new System.Random(419);
   for(int y=0;y<size;y++)for(int x=0;x<size;x++){
    float nx=((float)random.NextDouble()-.5f)*.016f,ny=((float)random.NextDouble()-.5f)*.024f;
    colors[y*size+x]=new Color(.5f+nx,.5f+ny,1);
   }
   image.SetPixels(colors);image.Apply();string normalPath=Folder+"/rolled-normal.png";File.WriteAllBytes(normalPath,image.EncodeToPNG());Object.DestroyImmediate(image);AssetDatabase.ImportAsset(normalPath);
   var importer=(TextureImporter)AssetImporter.GetAtPath(normalPath);importer.textureType=TextureImporterType.NormalMap;importer.mipmapEnabled=true;importer.wrapMode=TextureWrapMode.Repeat;importer.SaveAndReimport();
   var normal=AssetDatabase.LoadAssetAtPath<Texture2D>(normalPath);
   foreach(string folder in new[]{"SteelWarden","ConceptSeries","WardenHero"})foreach(string guid in AssetDatabase.FindAssets("t:Material",new[]{"Assets/TankiIntegration/Generated/"+folder})){
    var mat=AssetDatabase.LoadAssetAtPath<Material>(AssetDatabase.GUIDToAssetPath(guid));
    if(mat.shader.name=="Tanki/Garage Armor"||mat.name=="Exposed steel"||mat.name=="Track steel"||mat.name=="Machined edges"){
     mat.SetTexture("_BumpMap",normal);mat.EnableKeyword("_NORMALMAP");
     if(mat.HasProperty("_Glossiness"))mat.SetFloat("_Glossiness",mat.name=="Track steel"?.28f:.36f);
     EditorUtility.SetDirty(mat);
    }
   }
   // A shared articulated shoe: inset rubber pad, two shoulders, grouser and hinge pins.
   // One mesh per shoe replaces separate cube/rib renderers; animation is unchanged.
   var vertices=new List<Vector3>();var triangles=new List<int>();var uv=new List<Vector2>();
   void Quad(Vector3 a,Vector3 b,Vector3 c,Vector3 d){int n=vertices.Count;vertices.AddRange(new[]{a,b,c,d});uv.AddRange(new[]{Vector2.zero,Vector2.right,Vector2.one,Vector2.up});triangles.AddRange(new[]{n,n+1,n+2,n,n+2,n+3});}
   void Box(Vector3 center,Vector3 scale){var v=new Vector3[8];for(int i=0;i<8;i++)v[i]=center+Vector3.Scale(new Vector3((i&1)==0?-.5f:.5f,(i&2)==0?-.5f:.5f,(i&4)==0?-.5f:.5f),scale);Quad(v[0],v[4],v[6],v[2]);Quad(v[1],v[3],v[7],v[5]);Quad(v[0],v[1],v[5],v[4]);Quad(v[2],v[6],v[7],v[3]);Quad(v[0],v[2],v[3],v[1]);Quad(v[4],v[5],v[7],v[6]);}
   Box(Vector3.zero,new Vector3(.92f,.70f,.90f));Box(new Vector3(0,.42f,0),new Vector3(.62f,.22f,.55f));
   foreach(float side in new[]{-1f,1f})Box(new Vector3(side*.40f,.48f,0),new Vector3(.12f,.32f,.82f));
   Box(new Vector3(0,.57f,.25f),new Vector3(.88f,.22f,.14f));
   foreach(float end in new[]{-1f,1f})for(int i=0;i<8;i++){
    float a=i*Mathf.PI/4,b=(i+1)*Mathf.PI/4;Vector3 P(float x,float angle)=>new Vector3(x,Mathf.Sin(angle)*.28f,end*.43f+Mathf.Cos(angle)*.13f);
    Quad(P(-.52f,a),P(-.52f,b),P(.52f,b),P(.52f,a));
   }
   string meshPath=Folder+"/articulated-shoe.asset";var mesh=AssetDatabase.LoadAssetAtPath<Mesh>(meshPath);if(!mesh){mesh=new Mesh();AssetDatabase.CreateAsset(mesh,meshPath);}mesh.Clear();mesh.SetVertices(vertices);mesh.SetUVs(0,uv);mesh.SetTriangles(triangles,0);mesh.RecalculateNormals();mesh.RecalculateTangents();mesh.RecalculateBounds();EditorUtility.SetDirty(mesh);
   int count=0;
   foreach(string name in new[]{"Wasp","Hornet","Hunter","Viking","Dictator","Titan","Mammoth"}.Concat(ConceptSeries.Hulls)){
    string file="Assets/TankiIntegration/Generated/GarageParts/Resources/GarageParts/"+name+".prefab";var root=PrefabUtility.LoadPrefabContents(file);
    try{foreach(var belt in root.GetComponentsInChildren<WardenTracks>())foreach(var shoe in belt.shoes){shoe.GetComponent<MeshFilter>().sharedMesh=mesh;foreach(Transform child in shoe.Cast<Transform>().ToArray())Object.DestroyImmediate(child.gameObject);count++;}PrefabUtility.SaveAsPrefabAsset(root,file);}finally{PrefabUtility.UnloadPrefabContents(root);}
   }
   AssetDatabase.SaveAssets();Debug.Log("ARMOR_FINISH: normal detail and "+count+" articulated shoes installed");
  }
 }
}
