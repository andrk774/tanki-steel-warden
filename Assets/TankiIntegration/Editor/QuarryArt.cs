using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace TankiIntegration.Editor
{
    // Art pass retains the tested collision footprint and routes of the arena.
    public static class QuarryArt
    {
        const string Folder="Assets/TankiIntegration/Generated/Arenas";
        static Material Surface(string name,Color tint,float scale,float metal=0)
        {
            string file=Folder+"/"+name+".png";
            if(!File.Exists(file))
            {
                var t=new Texture2D(256,256,TextureFormat.RGB24,false);
                for(int y=0;y<256;y++)for(int x=0;x<256;x++)
                {
                    float n=Mathf.PerlinNoise(x*.08f,y*.08f)*.26f+Mathf.PerlinNoise(x*.67f,y*.67f)*.16f;
                    float seam=name.Contains("concrete")&&(x%128<2||y%128<2)?.55f:1;
                    if(name.Contains("layered"))seam=.75f+.25f*Mathf.Sin(y*.21f+Mathf.PerlinNoise(x*.03f,y*.01f)*3);
                    t.SetPixel(x,y,new Color(.58f+n,.58f+n,.58f+n)*seam);
                }
                t.Apply();File.WriteAllBytes(file,t.EncodeToPNG());Object.DestroyImmediate(t);AssetDatabase.ImportAsset(file);
                var imp=(TextureImporter)AssetImporter.GetAtPath(file);imp.wrapMode=TextureWrapMode.Repeat;imp.anisoLevel=4;imp.SaveAndReimport();
            }
            string path=Folder+"/"+name+".mat";var m=AssetDatabase.LoadAssetAtPath<Material>(path);
            if(!m){m=new Material(Shader.Find("Standard"));AssetDatabase.CreateAsset(m,path);}
            m.color=tint;m.mainTexture=AssetDatabase.LoadAssetAtPath<Texture2D>(file);m.mainTextureScale=Vector2.one*scale;m.SetFloat("_Metallic",metal);m.SetFloat("_Glossiness",metal>0?.34f:.12f);EditorUtility.SetDirty(m);return m;
        }
        static GameObject Part(Transform parent,string name,Vector3 p,Vector3 size,Material mat,PrimitiveType type=PrimitiveType.Cube)
        {
            var g=GameObject.CreatePrimitive(type);g.name=name;g.transform.SetParent(parent,false);g.transform.localPosition=p;g.transform.localScale=size;
            Object.DestroyImmediate(g.GetComponent<Collider>());g.GetComponent<Renderer>().sharedMaterial=mat;g.isStatic=true;return g;
        }
        public static void Install()
        {
            var scene=EditorSceneManager.OpenScene("Assets/Scenes/QuarryBattle.unity");
            var terrain=scene.GetRootGameObjects().First(g=>g.name=="QuarryBattle terrain");
            var sand=Surface("Quarry gravel",new Color(.65f,.56f,.41f),32);
            var stone=Surface("Quarry layered stone",new Color(.60f,.52f,.40f),3);
            var concrete=Surface("Quarry concrete",new Color(.61f,.63f,.61f),4);
            var yellow=Surface("Quarry safety yellow",new Color(.95f,.62f,.12f),1,.3f);
            var steel=Surface("Quarry steel",new Color(.24f,.29f,.31f),2,.65f);
            var rust=Surface("Quarry cargo",new Color(.51f,.25f,.13f),2,.4f);
            var old=terrain.transform.Find("Quarry art v1");if(old)Object.DestroyImmediate(old.gameObject);
            var art=new GameObject("Quarry art v1").transform;art.SetParent(terrain.transform,false);
            foreach(Transform t in terrain.transform)
            {
                var r=t.GetComponent<Renderer>();if(!r)continue;
                r.sharedMaterial=t.name=="Ground"?sand:t.name=="Rock outcrop"?stone:concrete;
                if(t.name=="Paving joint")r.enabled=false;
                if(t.name=="Rock outcrop")
                {
                    // A faceted, stratified mesh inside the original spherical collider.
                    string path=Folder+"/Quarry fractured rock.asset";var mesh=AssetDatabase.LoadAssetAtPath<Mesh>(path);
                    if(!mesh)
                    {
                        var v=new System.Collections.Generic.List<Vector3>();var tris=new System.Collections.Generic.List<int>();
                        const int rings=5,sides=9;
                        for(int y=0;y<=rings;y++)for(int a=0;a<sides;a++)
                        {
                            float lat=Mathf.PI*y/rings,angle=a*Mathf.PI*2/sides;
                            float radius=.48f*Mathf.Sin(lat)*(1-.3f*Mathf.PerlinNoise(a*3.7f,y*4.1f));
                            v.Add(new Vector3(Mathf.Cos(angle)*radius,Mathf.Cos(lat)*.48f,Mathf.Sin(angle)*radius));
                        }
                        for(int y=0;y<rings;y++)for(int a=0;a<sides;a++){int b=y*sides+a,c=y*sides+(a+1)%sides;tris.AddRange(new[]{b,c,b+sides,c,c+sides,b+sides});}
                        var flat=tris.Select(i=>v[i]).ToArray();mesh=new Mesh();mesh.vertices=flat;mesh.triangles=Enumerable.Range(0,flat.Length).ToArray();mesh.uv=flat.Select(p=>new Vector2(p.x+p.z*.4f,p.y)).ToArray();mesh.RecalculateNormals();mesh.RecalculateBounds();AssetDatabase.CreateAsset(mesh,path);
                    }
                    t.GetComponent<MeshFilter>().sharedMesh=mesh;
                }
            }
            // Railings sit above existing solid walls; equipment stays outside the playable boundary.
            foreach(float side in new[]{-1f,1f})
            {
                for(int z=-48;z<=48;z+=8)Part(art,"Perimeter post",new Vector3(side*65,10,z),new Vector3(.2f,2,.2f),steel);
                for(int y=0;y<2;y++)Part(art,"Safety railing",new Vector3(side*65,9.5f+y,0),new Vector3(.15f,.15f,100),yellow);
                Part(art,"Clifftop loading dock",new Vector3(side*48,4.5f,65),new Vector3(18,9,14),stone);
                var cargo=new GameObject("Corrugated freight container").transform;cargo.SetParent(art,false);cargo.localPosition=new Vector3(side*48,11.5f,65);
                Part(cargo,"Container body",Vector3.zero,new Vector3(12,5,6),rust);
                for(int i=-5;i<=5;i++)foreach(float face in new[]{-1f,1f})Part(cargo,"Corrugation",new Vector3(i,0,face*3.03f),new Vector3(.12f,4.9f,.13f),steel);
                for(int i=-1;i<=1;i+=2)Part(cargo,"Door locking bar",new Vector3(i*5.9f,0,.8f),new Vector3(.16f,4.7f,.16f),yellow);
                Part(art,"Crusher foundation",new Vector3(side*26,4.5f,67),new Vector3(15,9,9),concrete);
                Part(art,"Aggregate hopper",new Vector3(side*26,14,67),new Vector3(8,5,7),steel,PrimitiveType.Cylinder);
                for(int z=62;z<=72;z+=10)Part(art,"Conveyor support",new Vector3(side*13,9,z),new Vector3(.5f,18,.5f),yellow);
                var belt=Part(art,"Conveyor belt",new Vector3(side*14,17,67),new Vector3(22,.6f,3),steel);belt.transform.localRotation=Quaternion.Euler(0,0,side*10);
                Part(art,"Crane tower",new Vector3(side*51,12,72),new Vector3(1.2f,24,1.2f),yellow);
                Part(art,"Crane jib",new Vector3(side*42,24,72),new Vector3(25,.8f,1),yellow);
                Part(art,"Suspended cable",new Vector3(side*33,19,72),new Vector3(.08f,10,.08f),steel);
                for(int z=-7;z<=7;z+=2)Part(art,"Platform edge marker",new Vector3(side*9.7f,3.025f,z),new Vector3(.5f,.03f,1),yellow);
                for(int i=0;i<8;i++)
                {
                    var ridge=Part(art,"Distant rock ridge",new Vector3(side*(70+i%2*4),2+i%3*2,-48+i*14),new Vector3(24,24+i%3*4,30),stone,PrimitiveType.Sphere);
                    ridge.GetComponent<MeshFilter>().sharedMesh=AssetDatabase.LoadAssetAtPath<Mesh>(Folder+"/Quarry fractured rock.asset");ridge.transform.localRotation=Quaternion.Euler(7*i,13*i,12);
                }
            }
            EditorSceneManager.MarkSceneDirty(scene);EditorSceneManager.SaveScene(scene);AssetDatabase.SaveAssets();
        }
        public static void Capture()
        {
            Install();
            var camera=new GameObject("Review camera").AddComponent<Camera>();camera.transform.position=new Vector3(22,8,-35);camera.transform.LookAt(new Vector3(7,2,-6));camera.fieldOfView=60;
            camera.backgroundColor=new Color(.65f,.71f,.74f);camera.clearFlags=CameraClearFlags.SolidColor;
            var sun=new GameObject("Review sun").AddComponent<Light>();sun.type=LightType.Directional;sun.transform.rotation=Quaternion.Euler(37,-32,0);sun.intensity=1.25f;sun.color=new Color(1,.94f,.82f);sun.shadows=LightShadows.Soft;
            QualitySettings.shadows=ShadowQuality.All;QualitySettings.shadowDistance=100;
            RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Trilight;RenderSettings.ambientSkyColor=new Color(.53f,.65f,.76f);RenderSettings.ambientEquatorColor=new Color(.46f,.46f,.42f);RenderSettings.ambientGroundColor=new Color(.27f,.28f,.25f);
            RenderSettings.fog=true;RenderSettings.fogMode=FogMode.Linear;RenderSettings.fogColor=camera.backgroundColor;RenderSettings.fogStartDistance=75;RenderSettings.fogEndDistance=245;
            var battle=Object.FindObjectOfType<SandboxBattle>();var nav=UnityEngine.AI.NavMesh.AddNavMeshData(battle.navigation);
            var tank=new GameObject("Review tank").AddComponent<BattleTank>();tank.transform.position=new Vector3(17,0,-24);tank.transform.rotation=Quaternion.Euler(0,-25,0);tank.Initialize(battle,true,"Titan","Smoky",null,350,300,7.5f);
            var target=new RenderTexture(1600,900,24);camera.targetTexture=target;camera.Render();RenderTexture.active=target;
            var image=new Texture2D(1600,900,TextureFormat.RGB24,false);image.ReadPixels(new Rect(0,0,1600,900),0,0);image.Apply();File.WriteAllBytes("../.qa/quarry-preview.png",image.EncodeToPNG());
            RenderTexture.active=null;camera.targetTexture=null;Object.DestroyImmediate(image);Object.DestroyImmediate(target);nav.Remove();Debug.Log("QUARRY_PREVIEW_SAVED");
        }
    }
}
