using System.Collections.Generic;
using UnityEngine;

namespace TankiIntegration
{
    // The authored Smoky mesh is batched by material. Split only at verified
    // empty gaps between the fixed turret and the sliding gun, once per battle.
    public sealed partial class SandboxBattle
    {
        readonly Dictionary<Mesh,(Mesh body,Mesh barrel)> gunParts = new Dictionary<Mesh,(Mesh,Mesh)>();

        internal bool SeparateSmoky(Transform turret,Transform slide)
        {
            var filters=turret.GetComponentsInChildren<MeshFilter>();
            foreach(var filter in filters)
            {
                var source=filter.sharedMesh;
                if(!source || !source.isReadable || source.subMeshCount!=1)continue;
                float cut;
                switch(source.name)
                {
                    case "Smoky-Satin blue steel":cut=.95f;break;
                    case "Smoky-Machined edges":
                    case "Smoky-Recesses":cut=1.45f;break;
                    default:continue;
                }
                if(gunParts.ContainsKey(source))continue;
                var vertices=source.vertices;
                var indices=source.triangles;
                var fixedPart=new List<int>();
                var moving=new List<int>();
                for(int i=0;i<indices.Length;i+=3)
                {
                    bool front=vertices[indices[i]].z>cut;
                    if(front!=(vertices[indices[i+1]].z>cut)||front!=(vertices[indices[i+2]].z>cut))return false;
                    var dst=front?moving:fixedPart;
                    dst.Add(indices[i]);dst.Add(indices[i+1]);dst.Add(indices[i+2]);
                }
                if(fixedPart.Count==0||moving.Count==0)return false;
                Mesh Slice(List<int> triangles)
                {
                    var mesh=Instantiate(source);
                    mesh.SetTriangles(triangles,0);
                    mesh.UploadMeshData(true);
                    return mesh;
                }
                gunParts.Add(source,(Slice(fixedPart),Slice(moving)));
            }
            if(gunParts.Count!=3)return false;
            foreach(var filter in filters)
            {
                if(!filter.sharedMesh||!gunParts.TryGetValue(filter.sharedMesh,out var parts))continue;
                var copy=Instantiate(filter.gameObject,slide,false);
                copy.GetComponent<MeshFilter>().sharedMesh=parts.barrel;
                filter.sharedMesh=parts.body;
            }
            return true;
        }
        void ReleaseGunParts()
        {
            foreach(var pair in gunParts.Values){Destroy(pair.body);Destroy(pair.barrel);}
            gunParts.Clear();
        }
    }

    internal sealed class BarrelMotion
    {
        readonly Transform left,right;
        Transform activeTip,leftTip,rightTip;
        readonly bool twin;
        readonly float travel,returnTime;
        BarrelStroke first,second;
        static Transform Slide(Transform turret,string name)
        {
            var slide=new GameObject(name).transform;
            slide.SetParent(turret,false);
            return slide;
        }

        internal BarrelMotion(SandboxBattle battle,Transform turret,string name)
        {
            string gun=ConceptSeries.WeaponBase(name);
            twin=gun=="Twins";
            returnTime=gun=="Railgun"?.18f:gun=="Smoky"?.14f:.09f;
            travel=gun=="Railgun"?.2f:gun=="Smoky"?.15f:twin?.11f:.035f;
            if(gun=="Firebird")return;
            left=Slide(turret,"Gun slide");
            if(twin)right=Slide(turret,"Right gun slide");
            if(name=="Smoky"&&battle.SeparateSmoky(turret,left))return;
            for(int i=turret.childCount-1;i>=0;i--)
            {
                var part=turret.GetChild(i);
                if(part.name!="Cannon barrel"&&part.name!="Muzzle brake"&&part.name!="Barrel heat vent")continue;
                bool useRight=twin&&part.localPosition.x>0;
                if(twin&&part.name=="Muzzle brake")
                {
                    if(useRight)rightTip=part;
                    else leftTip=part;
                }
                part.SetParent(useRight?right:left,false);
            }
        }

        internal void Kick(int side)
        {
            activeTip=side<0?leftTip:side>0?rightTip:null;
            if(twin&&side>0)second.Start(travel);
            else first.Start(travel);
        }

        // The cylindrical brake extends one local unit along its Y axis.
        internal Vector3 FlashOrigin(Vector3 fallback)=>activeTip?activeTip.TransformPoint(Vector3.up):fallback;

        internal void Update(float dt,bool dead)
        {
            if(!left)return;
            if(dead){first=second=default;}
            left.localPosition=Vector3.back*(first.Step(dt,returnTime)*PilotControls.Motion);
            if(right)right.localPosition=Vector3.back*(second.Step(dt,returnTime)*PilotControls.Motion);
        }
    }
}
