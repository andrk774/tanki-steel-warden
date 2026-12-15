using System.IO;
using UnityEditor;
using UnityEngine;
namespace TankiIntegration.Editor
{
 public static class SteelWarden
 {
  const string Folder="Assets/TankiIntegration/Generated/SteelWarden";
  const string Parts="Assets/TankiIntegration/Generated/GarageParts/Resources/GarageParts/";
  static Material steel,dark,light,amber;static Mesh armor;
  static Material Material(string name,Color color,float metal,float smooth,bool glow=false)
  {
   string path=Folder+"/"+name+".mat";var m=AssetDatabase.LoadAssetAtPath<Material>(path);
   if(!m){m=new Material(Shader.Find("Standard"));AssetDatabase.CreateAsset(m,path);}m.color=color;m.SetFloat("_Metallic",metal);m.SetFloat("_Glossiness",smooth);
   if(glow){m.EnableKeyword("_EMISSION");m.SetColor("_EmissionColor",color*2);}EditorUtility.SetDirty(m);return m;
  }
  static Transform Part(Transform parent,string name,Vector3 p,Vector3 scale,Material mat,PrimitiveType type=PrimitiveType.Cube,Vector3 rotation=default)
  {
   var g=GameObject.CreatePrimitive(type);g.name=name;g.transform.SetParent(parent,false);g.transform.localPosition=p;g.transform.localScale=scale;g.transform.localEulerAngles=rotation;
   Object.DestroyImmediate(g.GetComponent<Collider>());g.GetComponent<Renderer>().sharedMaterial=mat;return g.transform;
  }
  static void Plate(Transform parent,string name,Vector3 p,Vector3 scale)
  {var g=new GameObject(name,typeof(MeshFilter),typeof(MeshRenderer));g.transform.SetParent(parent,false);g.transform.localPosition=p;g.transform.localScale=scale;g.GetComponent<MeshFilter>().sharedMesh=armor;g.GetComponent<MeshRenderer>().sharedMaterial=steel;}
  public static void Install()
  {
   Directory.CreateDirectory(Folder);AssetDatabase.Refresh();
   steel=Material("Brushed armor",new Color(.37f,.43f,.51f),.88f,.48f);steel.shader=Shader.Find("Tanki/Garage Armor");
   var grain=new Texture2D(128,128,TextureFormat.RGB24,true);var pixels=new Color[128*128];
   for(int y=0;y<128;y++)for(int x=0;x<128;x++){float c=.38f+((y*37+x/9)%19)*.004f;pixels[y*128+x]=new Color(c,c,c);}
   grain.SetPixels(pixels);grain.Apply();File.WriteAllBytes(Folder+"/steel.png",grain.EncodeToPNG());Object.DestroyImmediate(grain);AssetDatabase.ImportAsset(Folder+"/steel.png");
   // The built-in blackTexture is lost on reload, leaving the shader's white (unpaintable) mask.
   var paintMask=AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/TankiIntegration/Generated/ConceptSeries/paint-mask.png");
   if(!paintMask)throw new FileNotFoundException("Missing shared armor paint mask");
   steel.SetTexture("_MainTex",AssetDatabase.LoadAssetAtPath<Texture2D>(Folder+"/steel.png"));steel.SetTexture("_PaintMask",paintMask);steel.SetFloat("_Smoothness",.72f);EditorUtility.SetDirty(steel);
   dark=Material("Track steel",new Color(.055f,.07f,.09f),.8f,.3f);light=Material("Cyan optics",new Color(.05f,.7f,.95f),.1f,.6f,true);amber=Material("Amber markings",new Color(.9f,.52f,.1f),.3f,.35f);
   // Chamfered armor shell, with independent normals on every face.
   var shape=new[]{new Vector2(-.34f,-.5f),new Vector2(.34f,-.5f),new Vector2(.5f,-.32f),new Vector2(.5f,.30f),new Vector2(.32f,.5f),new Vector2(-.32f,.5f),new Vector2(-.5f,.30f),new Vector2(-.5f,-.32f)};
   var v=new System.Collections.Generic.List<Vector3>();var uv=new System.Collections.Generic.List<Vector2>();var triangles=new System.Collections.Generic.List<int>();
   void Tri(Vector3 a,Vector3 b,Vector3 c){int n=v.Count;v.Add(a);v.Add(b);v.Add(c);uv.Add(new Vector2(a.x,a.z));uv.Add(new Vector2(b.x,b.z));uv.Add(new Vector2(c.x,c.z));triangles.Add(n);triangles.Add(n+1);triangles.Add(n+2);}
   for(int i=0;i<8;i++){var a=shape[i];var b=shape[(i+1)%8];Vector3 lo=new Vector3(a.x,0,a.y),ln=new Vector3(b.x,0,b.y),hi=new Vector3(a.x*.78f,1,a.y*.78f),hn=new Vector3(b.x*.78f,1,b.y*.78f);Tri(lo,hi,hn);Tri(lo,hn,ln);Tri(Vector3.up,hn,hi);Tri(Vector3.zero,lo,ln);}
   string meshPath=Folder+"/armor.asset";armor=AssetDatabase.LoadAssetAtPath<Mesh>(meshPath);if(!armor){armor=new Mesh();AssetDatabase.CreateAsset(armor,meshPath);}armor.Clear();armor.SetVertices(v);armor.SetUVs(0,uv);armor.SetTriangles(triangles,0);armor.RecalculateNormals();armor.RecalculateBounds();armor.RecalculateTangents();EditorUtility.SetDirty(armor);
   string[] hulls={"Wasp","Hornet","Hunter","Viking","Dictator","Titan","Mammoth"};
   for(int h=0;h<hulls.Length;h++)
   {
    var root=new GameObject(hulls[h]);var t=root.transform;float width=2.65f+h*.08f,length=4.2f+h*.08f;
    Plate(t,"Lower armored hull",new Vector3(0,.5f,0),new Vector3(width,.65f,length));Plate(t,"Sloped upper glacis",new Vector3(0,1.05f,0),new Vector3(width+ .3f,.55f,length*.94f));
    foreach(float side in new[]{-1f,1f}){
     var beltObject=new GameObject(side<0?"Left track loop":"Right track loop");beltObject.transform.SetParent(t,false);beltObject.transform.localPosition=new Vector3(side*(width*.5f),0,0);
     var belt=beltObject.AddComponent<WardenTracks>();belt.left=side<0;belt.halfLength=length*.38f;belt.radius=.43f;belt.centerHeight=.54f;
     belt.wheels=new Transform[6];
     for(int w=0;w<6;w++){float z=-belt.halfLength+w*belt.halfLength*2/5;var wheel=Part(belt.transform,"Road wheel",new Vector3(0,.54f,z),new Vector3(.67f,.28f,.67f),steel,PrimitiveType.Cylinder,new Vector3(0,0,90));belt.wheels[w]=wheel;
      foreach(float face in new[]{-1f,1f})Part(belt.transform,"Wheel hub",new Vector3(face*.29f,.54f,z),new Vector3(.29f,.035f,.29f),dark,PrimitiveType.Cylinder,new Vector3(0,0,90));}
     int links=Mathf.RoundToInt(belt.Perimeter/.19f);belt.shoes=new Transform[links];
     for(int j=0;j<links;j++){var shoe=Part(belt.transform,"Track shoe",Vector3.zero,new Vector3(.76f,.095f,belt.Perimeter/links*.91f),dark);belt.shoes[j]=shoe;
      Part(shoe,"Traction rib",new Vector3(0,.62f,0),new Vector3(.94f,.38f,.24f),steel);}
     belt.Pose();
     for(int j=0;j<4;j++){float z=-length*.3f+j*length*.2f;Plate(t,"Segmented skirt",new Vector3(side*width*.48f,1.03f,z),new Vector3(.8f,.35f,.76f));Part(t,"Armor fastener",new Vector3(side*(width*.48f+.25f),1.3f,z),Vector3.one*.075f,dark,PrimitiveType.Sphere);}
     Part(t,"Headlight recess",new Vector3(side*.95f,1.22f,length*.45f),new Vector3(.55f,.18f,.15f),dark);Part(t,"Cyan headlight",new Vector3(side*.95f,1.23f,length*.47f),new Vector3(.39f,.075f,.06f),light);
     Part(t,"Amber hull marking",new Vector3(side*.72f,1.51f,.6f),new Vector3(.3f,.025f,.38f),amber);
    }
    for(int j=0;j<8;j++)Part(t,"Engine cooling slat",new Vector3(-.55f+j*.155f,1.58f,-1.25f),new Vector3(.07f,.055f,.6f),dark);
    var mount=new GameObject("mount_point").transform;mount.SetParent(t,false);mount.localPosition=new Vector3(0,1.62f,-.15f);
    PrefabUtility.SaveAsPrefabAsset(root,Parts+hulls[h]+".prefab");Object.DestroyImmediate(root);
   }
   string[] guns={"Smoky","Twins","Railgun","Firebird","M65 Vulcan","Thunder"};
   for(int g=0;g<guns.Length;g++){
    var root=new GameObject(guns[g]);var t=root.transform;
    Part(t,"Turret bearing",new Vector3(0,.06f,0),new Vector3(1.45f,.12f,1.45f),dark,PrimitiveType.Cylinder);
    Plate(t,"Wedge turret",new Vector3(0,.14f,-.18f),new Vector3(1.9f,.72f,1.9f));
    foreach(float side in new[]{-1f,1f}){Plate(t,"Layered turret cheek",new Vector3(side*.7f,.32f,.1f),new Vector3(.6f,.5f,1.15f));Part(t,"Turret optic",new Vector3(side*.43f,.75f,.48f),new Vector3(.3f,.08f,.08f),light);Part(t,"Turret identification",new Vector3(side*.82f,.74f,-.3f),new Vector3(.16f,.025f,.35f),amber);}
    Part(t,"Roof hatch",new Vector3(0,.89f,-.5f),new Vector3(.62f,.13f,.5f),dark);
    int barrels=g==1?2:g==4?6:1;float reach=g==2?2.8f:g==3?1.3f:2f;
    for(int j=0;j<barrels;j++){float x=g==1?(j==0?-.32f:.32f):g==4?Mathf.Cos(j*Mathf.PI/3)*.2f:0;float y=.48f+(g==4?Mathf.Sin(j*Mathf.PI/3)*.2f:0);float radius=g==4?.12f:.29f;
     Part(t,"Cannon barrel",new Vector3(x,y,.65f+reach*.5f),new Vector3(radius,reach*.5f,radius),steel,PrimitiveType.Cylinder,new Vector3(90,0,0));
     Part(t,"Muzzle brake",new Vector3(x,y,.65f+reach),new Vector3(radius*1.5f,.24f,radius*1.5f),dark,PrimitiveType.Cylinder,new Vector3(90,0,0));
     if(barrels<3)for(int k=0;k<4;k++)Part(t,"Barrel heat vent",new Vector3(x+radius*.52f,y,.8f+reach*.65f+k*.13f),new Vector3(.025f,.09f,.06f),dark);
    }
    PrefabUtility.SaveAsPrefabAsset(root,Parts+guns[g]+".prefab");Object.DestroyImmediate(root);
   }
   AssetDatabase.SaveAssets();Debug.Log("STEEL_WARDEN: seven hulls and six turrets generated");
  }
 }
}
