using System.IO;
using System.Linq;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
namespace TankiIntegration.Editor
{
 public static class WardenHero
 {
  const string Folder="Assets/TankiIntegration/Generated/WardenHero";
  const string Parts="Assets/TankiIntegration/Generated/GarageParts/Resources/GarageParts/";
  static Material steel,edge,dark,cyan,amber;static Mesh bevel;
  static Material Mat(string name,Color color,float metal,float gloss,bool paint=false,bool glow=false){string path=Folder+"/"+name+".mat";var m=AssetDatabase.LoadAssetAtPath<Material>(path);if(!m){m=new Material(Shader.Find(paint?"Tanki/Warden Steel":"Standard"));AssetDatabase.CreateAsset(m,path);}m.color=color;m.SetFloat(paint?"_Metal":"_Metallic",metal);m.SetFloat(paint?"_Finish":"_Glossiness",gloss);if(glow){m.EnableKeyword("_EMISSION");m.SetColor("_EmissionColor",color*1.5f);}EditorUtility.SetDirty(m);return m;}
  static Transform Primitive(Transform p,string name,Vector3 pos,Vector3 size,Material m,PrimitiveType kind=PrimitiveType.Cube,Vector3 angle=default){var g=GameObject.CreatePrimitive(kind);g.name=name;g.transform.SetParent(p,false);g.transform.localPosition=pos;g.transform.localScale=size;g.transform.localEulerAngles=angle;Object.DestroyImmediate(g.GetComponent<Collider>());g.GetComponent<Renderer>().sharedMaterial=m;return g.transform;}
  static Transform Plate(Transform p,string name,Vector3 pos,Vector3 size,Material m,Vector3 angle=default){var g=new GameObject(name,typeof(MeshFilter),typeof(MeshRenderer));g.transform.SetParent(p,false);g.transform.localPosition=pos;g.transform.localScale=size;g.transform.localEulerAngles=angle;g.GetComponent<MeshFilter>().sharedMesh=bevel;g.GetComponent<Renderer>().sharedMaterial=m;return g.transform;}
  static void Bolt(Transform p,Vector3 pos){Primitive(p,"Recessed fastener",pos,Vector3.one*.055f,dark,PrimitiveType.Sphere);}
  static void Handle(Transform p,Vector3 pos){foreach(float x in new[]{-.13f,.13f})Plate(p,"Handle foot",pos+new Vector3(x,0,0),new Vector3(.075f,.12f,.09f),edge);Plate(p,"Lifting handle",pos+Vector3.up*.07f,new Vector3(.33f,.06f,.09f),edge);}
  static void BuildMesh(){
   var outline=new[]{new Vector2(-.42f,-.5f),new Vector2(.42f,-.5f),new Vector2(.5f,-.42f),new Vector2(.5f,.42f),new Vector2(.42f,.5f),new Vector2(-.42f,.5f),new Vector2(-.5f,.42f),new Vector2(-.5f,-.42f)};
   var vertices=new List<Vector3>();var uvs=new List<Vector2>();var indices=new List<int>();
   void Tri(Vector3 a,Vector3 b,Vector3 c){int n=vertices.Count;vertices.Add(a);vertices.Add(b);vertices.Add(c);Vector3 normal=Vector3.Cross(b-a,c-a).normalized;foreach(var v in new[]{a,b,c})uvs.Add(Mathf.Abs(normal.y)>.5f?new Vector2(v.x,v.z):Mathf.Abs(normal.x)>.5f?new Vector2(v.z,v.y):new Vector2(v.x,v.y));indices.Add(n);indices.Add(n+1);indices.Add(n+2);}
   Vector3 V(int i,int ring){var p=outline[i];float scale=ring==1?1:.94f;return new Vector3(p.x*scale,ring==0?-.5f:ring==1?.30f:.5f,p.y*scale);}
   for(int i=0;i<8;i++){int j=(i+1)%8;for(int r=0;r<2;r++){Tri(V(i,r),V(i,r+1),V(j,r+1));Tri(V(i,r),V(j,r+1),V(j,r));}Tri(Vector3.up*.5f,V(j,2),V(i,2));Tri(Vector3.down*.5f,V(i,0),V(j,0));}
   string path=Folder+"/beveled-plate.asset";bevel=AssetDatabase.LoadAssetAtPath<Mesh>(path);if(!bevel){bevel=new Mesh();AssetDatabase.CreateAsset(bevel,path);}bevel.Clear();bevel.SetVertices(vertices);bevel.SetUVs(0,uvs);bevel.SetTriangles(indices,0);bevel.RecalculateNormals();bevel.RecalculateBounds();bevel.RecalculateTangents();EditorUtility.SetDirty(bevel);
  }
  static void Finish(Transform root,string prefix){
   var renderers=root.GetComponentsInChildren<MeshRenderer>().Where(r=>!r.GetComponentInParent<WardenTracks>()).ToArray();
   foreach(var group in renderers.GroupBy(r=>r.sharedMaterial)){
    var combine=group.Select(r=>new CombineInstance{mesh=r.GetComponent<MeshFilter>().sharedMesh,transform=root.worldToLocalMatrix*r.transform.localToWorldMatrix}).ToArray();
    string path=Folder+"/"+prefix+"-"+group.Key.name+".asset";var mesh=AssetDatabase.LoadAssetAtPath<Mesh>(path);if(!mesh){mesh=new Mesh();AssetDatabase.CreateAsset(mesh,path);}mesh.Clear();mesh.indexFormat=IndexFormat.UInt32;mesh.CombineMeshes(combine);EditorUtility.SetDirty(mesh);
    var g=new GameObject(group.Key.name,typeof(MeshFilter),typeof(MeshRenderer));g.transform.SetParent(root,false);g.GetComponent<MeshFilter>().sharedMesh=mesh;g.GetComponent<MeshRenderer>().sharedMaterial=group.Key;
   }
   foreach(var r in renderers)if(r)Object.DestroyImmediate(r.gameObject);
  }
  // Open annular tube: outer wall, inner bore, and end rims, never a capped cylinder.
  static void Tube(Transform parent,string name,float z,float length,float outer,float inner,int sides,Material material){
   var vertices=new List<Vector3>();var triangles=new List<int>();var uv=new List<Vector2>();
   void Quad(Vector3 a,Vector3 b,Vector3 c,Vector3 d){int n=vertices.Count;vertices.AddRange(new[]{a,b,c,d});uv.AddRange(new[]{Vector2.zero,Vector2.right,Vector2.one,Vector2.up});triangles.AddRange(new[]{n,n+1,n+2,n,n+2,n+3});}
   for(int i=0;i<sides;i++){float a=i*Mathf.PI*2/sides,b=(i+1)*Mathf.PI*2/sides;Vector3 A(float r,float angle,float depth)=>new Vector3(Mathf.Cos(angle)*r,Mathf.Sin(angle)*r,depth);
    var o0=A(outer,a,-length/2);var o1=A(outer,b,-length/2);var o2=A(outer,b,length/2);var o3=A(outer,a,length/2);var i0=A(inner,a,-length/2);var i1=A(inner,b,-length/2);var i2=A(inner,b,length/2);var i3=A(inner,a,length/2);
    Quad(o0,o1,o2,o3);Quad(i1,i0,i3,i2);Quad(o3,o2,i2,i3);Quad(o1,o0,i0,i1);
   }
   string path=Folder+"/"+name+".asset";var mesh=AssetDatabase.LoadAssetAtPath<Mesh>(path);if(!mesh){mesh=new Mesh();AssetDatabase.CreateAsset(mesh,path);}mesh.Clear();mesh.SetVertices(vertices);mesh.SetUVs(0,uv);mesh.SetTriangles(triangles,0);mesh.RecalculateNormals();mesh.RecalculateBounds();mesh.RecalculateTangents();EditorUtility.SetDirty(mesh);
   var g=new GameObject(name,typeof(MeshFilter),typeof(MeshRenderer));g.transform.SetParent(parent,false);g.transform.localPosition=new Vector3(0,.53f,z);g.GetComponent<MeshFilter>().sharedMesh=mesh;g.GetComponent<Renderer>().sharedMaterial=material;
  }
  static void PerforatedSleeve(Transform parent){
   const int around=80,along=48;const float radius=.34f,length=1.05f;
   var v=new List<Vector3>();var uv=new List<Vector2>();var tri=new List<int>();var solid=new bool[around,along];
   for(int a=0;a<around;a++)for(int z=0;z<along;z++){float u=(a+.5f)/around*8,w=(z+.5f)/along*3;float du=(Mathf.Repeat(u+.5f,1)-.5f)*(Mathf.PI*2*radius/8),dz=(Mathf.Repeat(w+.5f,1)-.5f)*(length/3);solid[a,z]=du*du+dz*dz>.072f*.072f;}
   Vector3 P(int a,int z,float r){float angle=a*Mathf.PI*2/around;return new Vector3(Mathf.Cos(angle)*r,.53f+Mathf.Sin(angle)*r,1.76f+z*length/along);}
   void Q(Vector3 a,Vector3 b,Vector3 c,Vector3 d){int n=v.Count;v.AddRange(new[]{a,b,c,d});uv.AddRange(new[]{Vector2.zero,Vector2.right,Vector2.one,Vector2.up});tri.AddRange(new[]{n,n+1,n+2,n,n+2,n+3});}
   for(int a=0;a<around;a++)for(int z=0;z<along;z++)if(solid[a,z]){
    var A=P(a,z,radius);var B=P(a+1,z,radius);var C=P(a+1,z+1,radius);var D=P(a,z+1,radius);var E=P(a,z,radius-.035f);var F=P(a+1,z,radius-.035f);var G=P(a+1,z+1,radius-.035f);var H=P(a,z+1,radius-.035f);
    Q(A,B,C,D);Q(F,E,H,G);
    if(z==0||!solid[a,z-1])Q(B,A,E,F);if(z==along-1||!solid[a,z+1])Q(D,C,G,H);
    if(!solid[(a+around-1)%around,z])Q(A,D,H,E);if(!solid[(a+1)%around,z])Q(C,B,F,G);
   }
   string path=Folder+"/perforated-sleeve.asset";var mesh=AssetDatabase.LoadAssetAtPath<Mesh>(path);if(!mesh){mesh=new Mesh();AssetDatabase.CreateAsset(mesh,path);}mesh.Clear();mesh.indexFormat=IndexFormat.UInt32;mesh.SetVertices(v);mesh.SetUVs(0,uv);mesh.SetTriangles(tri,0);mesh.RecalculateNormals();mesh.RecalculateBounds();EditorUtility.SetDirty(mesh);
   var g=new GameObject("Perforated heat shield",typeof(MeshFilter),typeof(MeshRenderer));g.transform.SetParent(parent,false);g.GetComponent<MeshFilter>().sharedMesh=mesh;g.GetComponent<Renderer>().sharedMaterial=steel;
  }
  public static void Install(){
   Directory.CreateDirectory(Folder);AssetDatabase.Refresh();BuildMesh();steel=Mat("Satin blue steel",new Color(.30f,.36f,.44f),.75f,.29f,true);edge=Mat("Machined edges",new Color(.42f,.46f,.5f),.8f,.36f);dark=Mat("Recesses",new Color(.035f,.045f,.06f),.55f,.25f);cyan=Mat("Optics",new Color(.02f,.62f,.85f),.1f,.4f,false,true);amber=Mat("Identification",new Color(.85f,.47f,.08f),.2f,.3f);
   string grainPath=Folder+"/surface.asset";var surface=AssetDatabase.LoadAssetAtPath<Texture2D>(grainPath);if(!surface){surface=new Texture2D(256,256,TextureFormat.RGB24,true);AssetDatabase.CreateAsset(surface,grainPath);}var pixels=new Color[256*256];var random=new System.Random(61);
   for(int y=0;y<256;y++)for(int x=0;x<256;x++){float c=.46f+(float)random.NextDouble()*.08f;pixels[y*256+x]=new Color(c,c,c);}
   for(int i=0;i<95;i++){int x=random.Next(256),y=random.Next(256),length=random.Next(3,20);for(int j=0;j<length;j++){float c=.62f;pixels[((y+j/5)%256)*256+(x+j)%256]=new Color(c,c,c);}}
   surface.SetPixels(pixels);surface.Apply();surface.wrapMode=TextureWrapMode.Repeat;EditorUtility.SetDirty(surface);steel.SetTexture("_MainTex",surface);EditorUtility.SetDirty(steel);
   var hull=PrefabUtility.LoadPrefabContents(Parts+"Titan.prefab");
   foreach(Transform child in hull.transform.Cast<Transform>().ToArray())if(!child.GetComponent<WardenTracks>())Object.DestroyImmediate(child.gameObject);
   var t=hull.transform;
   Plate(t,"Underbody",new Vector3(0,.63f,0),new Vector3(2.8f,.48f,4.35f),dark);
   Plate(t,"Hull central armor",new Vector3(0,1.06f,-.1f),new Vector3(2.9f,.45f,3.9f),steel);
   Plate(t,"Sloped nose backing",new Vector3(0,.95f,1.65f),new Vector3(2.8f,.16f,1.25f),dark,new Vector3(25,0,0));
   Plate(t,"Front glacis",new Vector3(0,.99f,1.66f),new Vector3(2.65f,.12f,1.20f),steel,new Vector3(25,0,0));
   foreach(float side in new[]{-1f,1f}){
    Plate(t,"Front replaceable armor panel",new Vector3(side*.65f,1.04f,1.64f),new Vector3(1.22f,.045f,1.10f),steel,new Vector3(25,0,0));
    Plate(t,"Nose machined edge",new Vector3(side*.65f,.81f,2.15f),new Vector3(1.19f,.035f,.035f),edge);
    foreach(float x in new[]{side*.13f,side*1.16f})Bolt(t,new Vector3(x,1.24f,1.18f));
    Plate(t,"Deck service panel seam",new Vector3(side*.67f,1.29f,.54f),new Vector3(.9f,.035f,.85f),dark);
    Plate(t,"Deck service panel",new Vector3(side*.67f,1.315f,.54f),new Vector3(.85f,.035f,.8f),steel);
    foreach(float x in new[]{-.33f,.33f})foreach(float z in new[]{-.29f,.29f})Bolt(t,new Vector3(side*.67f+x,1.35f,.54f+z));
   }
   foreach(float side in new[]{-1f,1f}){
    for(int j=0;j<4;j++){float z=-1.5f+j*.9f;Plate(t,"Skirt dark seam",new Vector3(side*1.42f,1.12f,z),new Vector3(.9f,.24f,.85f),dark,new Vector3(0,0,side*26));Plate(t,"Layered shoulder armor",new Vector3(side*1.43f,1.16f,z),new Vector3(.83f,.18f,.79f),steel,new Vector3(0,0,side*26));Bolt(t,new Vector3(side*1.6f,1.36f,z+.28f));}
    Plate(t,"Front fender",new Vector3(side*1.4f,.99f,1.86f),new Vector3(.84f,.17f,.65f),steel,new Vector3(28,0,side*10));
    Plate(t,"Headlight socket",new Vector3(side*1.39f,.93f,2.11f),new Vector3(.55f,.14f,.11f),dark);Plate(t,"Headlight lens",new Vector3(side*1.39f,.94f,2.175f),new Vector3(.43f,.055f,.02f),cyan);
    Handle(t,new Vector3(side*1.12f,1.35f,.75f));Handle(t,new Vector3(side*1.12f,1.35f,-1.1f));
    for(int j=0;j<3;j++)Plate(t,"Amber slashes",new Vector3(side*.88f+j*.10f,1.32f,.55f),new Vector3(.055f,.015f,.22f),amber,new Vector3(0,15,0));
   }
   for(int j=0;j<10;j++)Plate(t,"Engine grille slat",new Vector3(-.65f+j*.145f,1.3f,-1.42f),new Vector3(.065f,.045f,.62f),dark);
   foreach(var belt in hull.GetComponentsInChildren<WardenTracks>())foreach(var oldHub in belt.GetComponentsInChildren<Transform>().Where(c=>c.name=="Wheel hub").ToArray())Object.DestroyImmediate(oldHub.gameObject);
   foreach(var belt in hull.GetComponentsInChildren<WardenTracks>())foreach(var wheel in belt.wheels){foreach(Transform child in wheel.Cast<Transform>().ToArray())Object.DestroyImmediate(child.gameObject);wheel.GetComponent<Renderer>().sharedMaterial=dark;foreach(float face in new[]{-1f,1f}){
    Primitive(wheel,"Machined wheel rim",new Vector3(0,face*.99f,0),new Vector3(.88f,.055f,.88f),edge,PrimitiveType.Cylinder);
    Primitive(wheel,"Recessed wheel disk",new Vector3(0,face*1.025f,0),new Vector3(.72f,.06f,.72f),dark,PrimitiveType.Cylinder);
    Primitive(wheel,"Axle hub",new Vector3(0,face*1.10f,0),new Vector3(.30f,.09f,.30f),edge,PrimitiveType.Cylinder);
    for(int i=0;i<6;i++){float a=i*Mathf.PI/3;Primitive(wheel,"Hub bolt",new Vector3(Mathf.Cos(a)*.20f,face*1.07f,Mathf.Sin(a)*.20f),Vector3.one*.05f,edge,PrimitiveType.Sphere);}
   }}
   var mount=new GameObject("mount_point").transform;mount.SetParent(t,false);mount.localPosition=new Vector3(0,1.36f,-.2f);Finish(t,"Titan");PrefabUtility.SaveAsPrefabAsset(hull,Parts+"Titan.prefab");PrefabUtility.UnloadPrefabContents(hull);
   var gun=new GameObject("Smoky");t=gun.transform;
   Primitive(t,"Turret rotation ring",new Vector3(0,.06f,0),new Vector3(1.8f,.10f,1.8f),dark,PrimitiveType.Cylinder);
   Plate(t,"Turret shadow base",new Vector3(0,.30f,-.12f),new Vector3(2.4f,.43f,1.95f),dark);
   Plate(t,"Turret main armor",new Vector3(0,.51f,-.15f),new Vector3(2.18f,.55f,1.72f),steel);
   foreach(float side in new[]{-1f,1f}){
    Plate(t,"Cheek backing",new Vector3(side*.95f,.46f,.12f),new Vector3(.6f,.63f,1.55f),dark,new Vector3(0,side*-15,side*22));
    Plate(t,"Faceted cheek plate",new Vector3(side*.98f,.51f,.14f),new Vector3(.54f,.54f,1.47f),steel,new Vector3(0,side*-15,side*22));
    Plate(t,"Sloping brow",new Vector3(side*.48f,.74f,.59f),new Vector3(.73f,.14f,.66f),steel,new Vector3(24,0,side*12));
    foreach(float z in new[]{-.4f,.4f})Bolt(t,new Vector3(side*1.12f,.72f,z));Handle(t,new Vector3(side*.72f,.85f,-.42f));
    for(int j=0;j<3;j++)Plate(t,"Turret marking",new Vector3(side*1.05f,.77f,-.25f+j*.10f),new Vector3(.18f,.016f,.055f),amber);
    Plate(t,"Bearing light",new Vector3(side*.65f,.13f,.63f),new Vector3(.22f,.045f,.05f),cyan);
   }
   Plate(t,"Optic housing",new Vector3(0,.81f,.50f),new Vector3(.78f,.18f,.23f),dark);Plate(t,"Cyan optic slit",new Vector3(0,.82f,.625f),new Vector3(.57f,.07f,.025f),cyan);
   Plate(t,"Roof hatch",new Vector3(0,.83f,-.52f),new Vector3(.68f,.09f,.58f),edge);Handle(t,new Vector3(0,.92f,-.52f));
   Primitive(t,"Antenna base",new Vector3(-.82f,.91f,-.72f),new Vector3(.12f,.15f,.12f),dark,PrimitiveType.Cylinder);Primitive(t,"Antenna",new Vector3(-.82f,1.26f,-.72f),new Vector3(.018f,.3f,.018f),edge,PrimitiveType.Cylinder);
   Plate(t,"Gun mantlet",new Vector3(0,.53f,.92f),new Vector3(.7f,.53f,.64f),dark);Tube(t,"Octagonal cannon",1.65f,1.35f,.22f,.15f,8,steel);
   PerforatedSleeve(t);
   Tube(t,"Sleeve rear collar",1.80f,.075f,.37f,.28f,12,edge);
   Tube(t,"Open muzzle rim",2.80f,.20f,.38f,.25f,8,edge);Tube(t,"Deep barrel bore",2.36f,.72f,.255f,.20f,16,dark);
   Finish(t,"Smoky");var muzzle=new GameObject("muzzle_point").transform;muzzle.SetParent(t,false);muzzle.localPosition=new Vector3(0,.53f,2.93f);PrefabUtility.SaveAsPrefabAsset(gun,Parts+"Smoky.prefab");Object.DestroyImmediate(gun);AssetDatabase.SaveAssets();Debug.Log("WARDEN_HERO_READY: Titan and Smoky");
  }
  public static void Preview(){Install();LoginBackgroundCapture.Capture();var camera=GameObject.Find("Garage Camera").GetComponent<Camera>();camera.transform.position=new Vector3(8,6.4f,10);camera.transform.LookAt(new Vector3(0,2.7f,0));var rt=new RenderTexture(1600,900,24);camera.targetTexture=rt;camera.Render();RenderTexture.active=rt;var image=new Texture2D(1600,900,TextureFormat.RGB24,false);image.ReadPixels(new Rect(0,0,1600,900),0,0);image.Apply();Directory.CreateDirectory("Design");File.WriteAllBytes("Design/steel-warden-hero.png",image.EncodeToPNG());RenderTexture.active=null;camera.targetTexture=null;Object.DestroyImmediate(image);Object.DestroyImmediate(rt);}
 }
}
