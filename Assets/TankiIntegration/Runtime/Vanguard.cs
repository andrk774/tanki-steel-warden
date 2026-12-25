using System.Collections.Generic;
using System.IO;
using UnityEngine;
using UnityEngine.Rendering;

namespace TankiIntegration
{
    // The same three transform pivots as the studio prototype, adapted to the
    // game's suspension and calibrated firing points. Mesh data is shared.
    public sealed partial class Forge27
    {
        static readonly Dictionary<string,Part> castings=new Dictionary<string,Part>();
        static Material enamel;
        static Mesh ReadCasting(BinaryReader reader,string label)
        {
            int n=reader.ReadInt32(), k=reader.ReadInt32();
            if(n<3||n>65535||k<3||k%3!=0||k>100000)throw new InvalidDataException(label);
            var pos=new Vector3[n]; var normal=new Vector3[n]; var paint=new Color32[n];
            var triangles=new int[k];
            for(int j=0;j<n;j++){
                pos[j]=new Vector3(reader.ReadInt16(),reader.ReadInt16(),reader.ReadInt16())/8000;
                normal[j]=new Vector3(reader.ReadInt16(),reader.ReadInt16(),reader.ReadInt16())/32767;
                paint[j]=new Color32(reader.ReadByte(),reader.ReadByte(),reader.ReadByte(),reader.ReadByte());
            }
            for(int j=0;j<k;j++){
                int index=reader.ReadUInt16();
                if(index>=n)throw new InvalidDataException(label);
                triangles[j]=index;
            }
            var mesh=new Mesh{name=label,vertices=pos,normals=normal,colors32=paint,triangles=triangles};
            mesh.RecalculateBounds();mesh.UploadMeshData(true);
            return mesh;
        }
        static Part CastingData(string file)
        {
            if(!enamel)enamel=new Material(Resources.Load<Shader>("VanguardCoat")){name="Vanguard enamel"};
            if(!castings.TryGetValue(file,out var p)||!p.near||!p.far||!p.horizon||!p.paint){
                var data=Resources.Load<TextAsset>(file);
                using(var br=new BinaryReader(new MemoryStream(data.bytes))){
                    p=new Part{near=ReadCasting(br,file),far=ReadCasting(br,file+" L1"),horizon=ReadCasting(br,file+" L2"),paint=enamel};
                    if(br.BaseStream.Position!=br.BaseStream.Length)throw new InvalidDataException(file);
                }
                Resources.UnloadAsset(data);
                castings[file]=p;
            }
            return p;
        }
        internal static void RoadWheel(Transform axle,float radius)
        {
            var p=CastingData("Steel35Bogey");
            axle.localScale=Vector3.one*(radius/.335f);
            axle.GetComponent<MeshFilter>().sharedMesh=PilotControls.Target<=45?p.far:p.near;
            axle.GetComponent<MeshRenderer>().sharedMaterial=p.paint;
        }
        static Transform Casting(Transform parent,string label,string file,Vector3 at,Vector3 size)
        {
            var p=CastingData(file);
            var o=new GameObject(label,typeof(MeshFilter),typeof(MeshRenderer));
            var t=o.transform; t.SetParent(parent,false);t.localPosition=at;t.localScale=size;
            o.layer=parent.gameObject.layer;
            var slot=o.AddComponent<Forge27>();
            slot.part=p;slot.filter=o.GetComponent<MeshFilter>();slot.Detail(false);
            var r=o.GetComponent<MeshRenderer>();slot.display29=r;r.sharedMaterial=p.paint;
            r.shadowCastingMode=ShadowCastingMode.Off;r.receiveShadows=false;
            return t;
        }
        internal static void FrontGun(Transform top,string weapon,float height,float muzzle)
        {
            string family=ConceptSeries.WeaponBase(weapon);
            int id=Index(weapon);
            if(id<8||id>17)id=Index(family);
            bool twin=family=="Twins";
            string casemate="Steel35Cupola"+id;
            string barrel=id==8?"VanguardBarrel":"Steel35Bore"+id;
            Casting(top,"Warden turret",casemate,Vector3.zero,Vector3.one);
            for(int i=0;i<(twin?2:1);i++){
                float x=twin?(i==0?-.32f:.32f):0;
                float r=twin?.73f:1;
                Casting(top,"Cannon barrel",barrel,new Vector3(x,height,.72f),
                    new Vector3(r,r,(muzzle-.72f)/3.629f));
                if(twin){
                    var tip=new GameObject("Muzzle brake").transform;
                    tip.SetParent(top,false);
                    tip.localPosition=new Vector3(x,height,muzzle-.24f);
                    tip.localRotation=Quaternion.Euler(90,0,0);tip.localScale=Vector3.one*.24f;
                }
            }
        }
    }
}
