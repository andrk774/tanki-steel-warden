using UnityEngine;
namespace TankiIntegration
{
 public sealed class RareCosmetics:MonoBehaviour
 {
  Material material;
  public static int Tier(string name)=>name=="Cryosteel"||name=="Skin Frost"?1:name=="Amethyst"||name=="Skin Prism"?2:name=="Aurum"||name=="Skin Sovereign"?3:0;
  public static string Rarity(string name)=>new[]{"ОБЫЧНЫЙ","РЕДКИЙ","ЭПИЧЕСКИЙ","ЛЕГЕНДАРНЫЙ"}[Tier(name)];
  public static void Apply(Transform hull,Transform turret,SkinCard skin)
  {
   if(!skin||!skin.Name.StartsWith("Skin "))return;
   var go=new GameObject("Cosmetic armor kit");go.transform.SetParent(hull,false);var kit=go.AddComponent<RareCosmetics>();int tier=Tier(skin.Name);
   kit.material=new Material(Shader.Find("Standard"));kit.material.color=tier==1?new Color(.2f,.65f,.85f):tier==2?new Color(.55f,.25f,.8f):new Color(.85f,.63f,.22f);kit.material.SetFloat("_Metallic",.8f);kit.material.SetFloat("_Glossiness",.65f);
   var bounds=new Bounds();bool first=true;
   foreach(var r in hull.GetComponentsInChildren<MeshRenderer>()){if(r.transform.IsChildOf(turret))continue;if(first){bounds=r.bounds;first=false;}else bounds.Encapsulate(r.bounds);}
   if(first)return;
   var min=hull.InverseTransformPoint(bounds.min);var max=hull.InverseTransformPoint(bounds.max);float width=max.x-min.x,length=max.z-min.z,height=max.y-min.y;
   for(int side=-1;side<=1;side+=2)for(int i=0;i<3;i++){
    var part=GameObject.CreatePrimitive(PrimitiveType.Cube);part.name="Decorative side armor";part.transform.SetParent(go.transform,false);
    part.transform.localPosition=new Vector3((min.x+max.x)/2+side*width*.42f,min.y+height*.73f,min.z+length*(.25f+i*.23f));part.transform.localScale=new Vector3(width*.08f,height*.3f,length*.17f);part.transform.localRotation=Quaternion.Euler(0,0,side*15);
    var collider=part.GetComponent<Collider>();if(Application.isPlaying)Destroy(collider);else DestroyImmediate(collider);part.GetComponent<Renderer>().sharedMaterial=kit.material;
   }
  }
  void OnDestroy(){if(material){if(Application.isPlaying)Destroy(material);else DestroyImmediate(material);}}
 }
}
