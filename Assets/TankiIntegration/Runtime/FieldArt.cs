using UnityEngine;
using System.Collections.Generic;
namespace TankiIntegration
{
    // One vertex-coloured mesh per static group. No physics objects or extra navigation sources.
    public sealed class FieldArt : MonoBehaviour
    {
        Mesh owned;
        static Material coating;
        void OnDestroy(){if(owned)Destroy(owned);}
        public sealed class Parts
        {
            readonly List<Vector3> vertices=new List<Vector3>();
            readonly List<int> faces=new List<int>();
            readonly List<Color> colours=new List<Color>();
            public void Face(Vector3 a,Vector3 b,Vector3 c,Vector3 d,Color colour)
            {
                int n=vertices.Count;
                vertices.Add(a);vertices.Add(b);vertices.Add(c);vertices.Add(d);
                for(int i=0;i<4;i++)colours.Add(colour);
                faces.Add(n);faces.Add(n+1);faces.Add(n+2);
                faces.Add(n);faces.Add(n+2);faces.Add(n+3);
            }
            public void Box(Vector3 p,Vector3 size,Color colour,float yaw=0,float roll=0)
            {
                var q=Quaternion.Euler(0,yaw,roll);
                var x=q*Vector3.right*size.x*.5f;
                var y=q*Vector3.up*size.y*.5f;
                var z=q*Vector3.forward*size.z*.5f;
                Face(p-x-y+z,p+x-y+z,p+x+y+z,p-x+y+z,colour);
                Face(p+x-y-z,p-x-y-z,p-x+y-z,p+x+y-z,colour);
                Face(p+x-y+z,p+x-y-z,p+x+y-z,p+x+y+z,colour);
                Face(p-x-y-z,p-x-y+z,p-x+y+z,p-x+y-z,colour);
                Face(p-x+y+z,p+x+y+z,p+x+y-z,p-x+y-z,colour);
                Face(p-x-y-z,p+x-y-z,p+x-y+z,p-x-y+z,colour);
            }
            public void Lathe(Vector3 p,float bottom,float top,float height,int count,Color a,Color b)
            {
                Vector3 cap=p+Vector3.up*height;
                for(int i=0;i<count;i++)
                {
                    var u=Quaternion.Euler(0,i*360f/count,0)*Vector3.forward;
                    var v=Quaternion.Euler(0,(i+1)*360f/count,0)*Vector3.forward;
                    var colour=(i&1)==0?a:b;
                    Face(p+u*bottom,p+v*bottom,cap+v*top,cap+u*top,colour);
                    if(top>0)Face(cap,cap+u*top,cap+v*top,cap,colour);
                }
            }
            public Transform Build(Transform parent,string label)
            {
                var part=new GameObject(label).AddComponent<FieldArt>();
                part.transform.SetParent(parent,false);
                var m=part.owned=new Mesh{name=label};
                if(vertices.Count>65534)m.indexFormat=UnityEngine.Rendering.IndexFormat.UInt32;
                m.SetVertices(vertices);m.SetColors(colours);m.SetTriangles(faces,0);m.RecalculateNormals();
                m.UploadMeshData(true);
                if(!coating)coating=new Material(Resources.Load<Shader>("FieldMetal")){hideFlags=HideFlags.DontSave};
                part.gameObject.AddComponent<MeshFilter>().sharedMesh=m;
                var renderer=part.gameObject.AddComponent<MeshRenderer>();
                renderer.sharedMaterial=coating;
                renderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                return part.transform;
            }
        }
        public static readonly Color Steel=new Color(.15f,.21f,.24f,0),Ink=new Color(.027f,.044f,.06f,0),
            Amber=new Color(.94f,.33f,.035f,.38f),Ice=new Color(.08f,.8f,.95f,.7f);
        public static void Pod(Transform root,int kind)
        {
            if(kind>=0 && kind<4 && WardenDrops.Place(root,kind,"Armoured supply pod",Vector3.zero))return;
            var art=new Parts();
            var light=kind==0?Ice:kind==1?Amber:kind==3?new Color(.12f,1,.41f,.85f):new Color(.56f,.27f,1,.65f);
            art.Box(Vector3.up*.68f,new Vector3(1.39f,1.18f,1.39f),Ink);
            for(int i=0;i<4;i++)
            {
                float yaw=i*90;
                var q=Quaternion.Euler(0,yaw,0);
                void Plate(float x,float y,float z,float w,float h,float d,Color c,float roll=0)
                    =>art.Box(q*new Vector3(x,y,z),new Vector3(w,h,d),c,yaw,roll);
                Plate(.67f,.69f,.67f,.17f,1.36f,.17f,Steel);
                Plate(.67f,1.15f,.67f,.18f,.13f,.18f,light);
                Plate(0,.68f,.7f,1.08f,.87f,.045f,Steel);
                Plate(0,.69f,.74f,.63f,.63f,.04f,Ink,45);
                if(kind==0)Plate(0,.69f,.77f,.33f,.33f,.04f,light,45);
                else if(kind==1){
                    Plate(0,.69f,.77f,.48f,.135f,.04f,light);
                    Plate(0,.69f,.77f,.135f,.48f,.04f,light);
                }else if(kind==3){
                    Plate(0,.8f,.77f,.51f,.1f,.04f,light);
                    Plate(-.14f,.61f,.77f,.12f,.35f,.04f,light,35);
                    Plate(.14f,.61f,.77f,.12f,.35f,.04f,light,-35);
                }else for(int j=-1;j<=1;j++)Plate(.145f*j,.69f,.77f,.08f,.34f,.04f,light,-20);
                for(int j=0;j<2;j++)Plate(0,.13f+j*1.12f,.72f,1.52f,.095f,.08f,light);
            }
            art.Box(Vector3.up*1.36f,new Vector3(1.48f,.14f,1.48f),Steel);
            art.Lathe(Vector3.up*1.43f,.41f,.31f,.075f,8,light,light);
            art.Build(root,"Armoured supply pod");
        }
        public static void Mine(Transform root,bool spider)
        {
            if(WardenDrops.Place(root,spider?5:4,"Detonator and proximity ring",Vector3.up*(spider?.34f:-.23f)))return;
            var art=new Parts();
            art.Lathe(Vector3.zero,.61f,.51f,.2f,12,Steel,Ink);
            art.Lathe(Vector3.up*.20f,.48f,.47f,.07f,12,Amber,Amber);
            art.Lathe(Vector3.up*.27f,.48f,.26f,.16f,12,Steel,Steel);
            art.Lathe(Vector3.up*.43f,.19f,.15f,.04f,8,Amber,Amber);
            for(int i=0;i<6;i++){
                float yaw=i*60;
                var axis=Quaternion.Euler(0,yaw,0)*Vector3.forward;
                art.Box(axis*.51f+Vector3.up*.18f,new Vector3(.14f,.24f,.17f),Ink,yaw);
                if(!spider)art.Box(axis*.64f,new Vector3(.22f,.14f,.32f),Steel,yaw);
            }
            art.Build(root,"Detonator and proximity ring").localPosition=Vector3.up*(spider?.34f:-.23f);
        }
    }
}
