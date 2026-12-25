using System;
using System.IO;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace TankiIntegration {
    // Each source is decoded once. Only the mesh reference changes at distance.
    public sealed partial class Forge27 : MonoBehaviour {
        static readonly string[] sockets={"","Wasp","Hornet","Hunter","Viking","Dictator","Titan","Mammoth","Smoky","Twins","Railgun","Firebird","M65 Vulcan","T01","T02","T03","T04","T05"};
        static readonly Dictionary<int,Part> cache=new Dictionary<int,Part>();
        static Shader finish;
        static readonly Color32[] panel={
            new Color32(0,0,0,0),new Color32(176,203,222,0),new Color32(25,29,31,0),
            new Color32(154,151,131,0),new Color32(205,222,234,0),new Color32(51,68,80,0),
            new Color32(58,196,224,0)
        };
        sealed class Part {
            internal Mesh near,far,horizon;
            internal Material paint;
        }
        Part part;
        MeshFilter filter;
        MeshRenderer display29;
        bool foliage29;
        internal void Range29(float distanceSquared,float range){
            if(foliage29){
                float limit=PilotControls.Busy?32:PilotControls.Target<=45?50:138;
                limit+=display29.enabled?5:-5;
                bool show=distanceSquared<limit*limit;
                if(display29.enabled!=show)display29.enabled=show;
                if(!show)return;
            }
            float mid=range+(level==0?3:-3);
            float far=range*2.15f+(level==2?-5:5);
            Detail(distanceSquared>mid*mid,distanceSquared>far*far);
        }

        internal static int Index(string name){return Array.IndexOf(sockets,name);}
        static Mesh Decode(BinaryReader r,string name){
            int n=r.ReadInt32(),k=r.ReadInt32();
            if(n<3||n>65535||k<3||k>300000||k%3!=0)throw new InvalidDataException(name);
            var pos=new Vector3[n];var norm=new Vector3[n];var uv=new Vector2[n];var tris=new int[k];
            const float s=1f/32767;
            for(int j=0;j<n;j++){
                pos[j]=new Vector3(r.ReadInt16()*s,r.ReadInt16()*s,r.ReadInt16()*s);
                norm[j]=new Vector3(r.ReadInt16()*s,r.ReadInt16()*s,r.ReadInt16()*s);
                uv[j]=new Vector2(r.ReadInt16()*s,r.ReadInt16()*s);
            }
            var ao=new Color32[n];
            for(int j=0;j<n;j++){byte occlusion=r.ReadByte();ao[j]=occlusion<panel.Length?panel[occlusion]:new Color32(occlusion,occlusion,occlusion,255);}
            for(int j=0;j<k;j++){tris[j]=r.ReadUInt16();if(tris[j]>=n)throw new InvalidDataException(name);}
            var mesh=new Mesh{name=name,vertices=pos,colors32=ao,normals=norm,uv=uv,triangles=tris};
            mesh.RecalculateBounds();mesh.UploadMeshData(true);return mesh;
        }
        static Part Load(int id,int piece){
            int key=id*2+piece;
            if(cache.TryGetValue(key,out var p)&&p.near&&p.far&&p.horizon&&p.paint&&p.paint.mainTexture)return p;
            string path="Forge27/p"+id+"_"+piece;
            var data=Resources.Load<TextAsset>(path);
            if(!finish)finish=Resources.Load<Shader>("Forge27/Finish27");
            if(!data||!finish||!finish.isSupported)throw new InvalidDataException(path+" resource or shader");
            using(var r=new BinaryReader(new MemoryStream(data.bytes))){
                if(r.ReadUInt32()!=0x39325753)throw new InvalidDataException(path);
                int count=r.ReadInt32();
                var tex=new Texture2D(2,2,TextureFormat.RGB24,true){name=path};
                if(!ImageConversion.LoadImage(tex,r.ReadBytes(count),true))throw new InvalidDataException(path+" albedo");
                tex.anisoLevel=PilotControls.Target<=45?1:2;
                var mat=new Material(finish){name=path,mainTexture=tex};
                if(id<=18)mat.EnableKeyword("STEEL_ARMOR");
                mat.SetFloat("_CullMode",id>=53&&id<=58||id==52||id==47?0:2);
                mat.SetFloat("_Metal",id<=18?1:0);
                mat.SetFloat("_Material35",id>=53&&id<=58?2:id>=19&&id<=42?1:0);
                mat.SetFloat("_Wind",id>=53&&id<=58?.09f:0);
                mat.SetFloat("_Beacon",id==62?.12f:0);
                p=new Part{paint=mat,near=Decode(r,path),far=Decode(r,path+" far"),horizon=Decode(r,path+" horizon")};
                if(r.BaseStream.Position!=r.BaseStream.Length)throw new InvalidDataException(path);
            }
            Resources.UnloadAsset(data);
            cache[key]=p;
            Debug.Log("FORGE27 loaded "+key);
            return p;
        }
        int level=-1;
        internal void Detail(bool reduced,bool remote=false){
            int target=remote?2:reduced?1:0;
            if(target==level)return;
            level=target;
            filter.sharedMesh=remote?part.horizon:reduced?part.far:part.near;
        }
        internal static Forge27 Attach(Transform parent,int id,Vector3 at,Vector3 size,float yaw=0,int piece=0,string label=null){
            var p=Load(id,piece);
            var o=new GameObject(label??("Forge "+id),typeof(MeshFilter),typeof(MeshRenderer));
            var t=o.transform;t.SetParent(parent,false);t.localPosition=at;t.localScale=size;t.localRotation=Quaternion.Euler(0,yaw,0);
            o.layer=parent.gameObject.layer;
            var slot=o.AddComponent<Forge27>();slot.part=p;slot.filter=o.GetComponent<MeshFilter>();
            slot.Detail(false);
            var renderer=o.GetComponent<MeshRenderer>();renderer.sharedMaterial=p.paint;slot.display29=renderer;slot.foliage29=id>=53&&id<=58;
            renderer.shadowCastingMode=ShadowCastingMode.Off;renderer.receiveShadows=false;
            return slot;
        }
        internal static bool Hull(Transform root,string name){
            int id=Index(ConceptSeries.HullBase(name));if(id<1||id>7)return false;
            var socket=root.Find("mount_point");if(!socket)socket=root.Find("mount");
            float h=socket?socket.localPosition.y:1.56f;
            var belt=root.Find("Left track loop");
            float width=belt?Mathf.Abs(belt.localPosition.x)/1.455f:1;
            float length=.813f+id*.0175f;
            float z=socket?socket.localPosition.z:-.2f;
            Casting(root,"Warden hull",id==6?"VanguardHeavy":id==3?"VanguardBody":"Steel35Hull"+id,
                new Vector3(0,0,z+.273f*length),new Vector3(width,h/1.735f,length));
            return true;
        }
        internal static bool Gun(Transform top,string name){
            int id=Index(name);if(id<8||id>17)return false;
            Attach(top,id,new Vector3(0,-.025f,-.13f),new Vector3(1.96f,1.01f,2.02f),0,0,"Warden turret");
            return true;
        }
        internal static void Boss(Transform top){
            var body=top.parent.Find("Warden hull");var head=top.Find("Warden turret");
            if(!body||!head)return;
            body.gameObject.SetActive(false);head.gameObject.SetActive(false);
            Attach(top.parent,18,new Vector3(0,.15f,0),new Vector3(3.48f,top.localPosition.y-.08f,4.52f));
            Attach(top,18,new Vector3(0,0,-.22f),new Vector3(2.46f,1.37f,2.15f),0,1);
        }
        internal static void Workshop(Transform owner){
            Attach(owner,59,new Vector3(-5,0,-2.5f),new Vector3(.85f,1.55f,1.48f));
            Attach(owner,60,new Vector3(5.7f,0,2.5f),new Vector3(1.4f,3.45f,2.55f),-35);
            Attach(owner,61,new Vector3(-5.9f,0,3.5f),new Vector3(3.3f,2.65f,1.3f),105);
            Attach(owner,62,new Vector3(5.4f,0,-3.5f),new Vector3(.96f,2.7f,.78f),-45);
            Attach(owner,63,new Vector3(-5.1f,0,-.45f),new Vector3(1.56f,1.15f,.9f),90);
        }
    }
}
