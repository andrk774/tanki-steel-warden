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

        readonly Vector3 pivot;
        readonly bool rotary;
        float spin,spinSpeed;
        public bool Articulated=>left && left.childCount>0;

        internal BarrelMotion(SandboxBattle battle,Transform turret,string name,bool workshop,Vector3 tip)
        {
            string gun=ConceptSeries.WeaponBase(name);
            twin=!workshop && gun=="Twins";
            rotary=workshop?turret.name.Contains("Minigun"):gun=="M65 Vulcan";
            returnTime=gun=="Railgun"?.18f:gun=="Smoky"?.14f:.09f;
            travel=gun=="Railgun"?.2f:gun=="Smoky"?.15f:twin?.11f:gun=="Firebird"?.008f:.035f;
            pivot=new Vector3(0,tip.y,Mathf.Min(.72f,tip.z*.4f));
            left=Slide(turret,"Gun slide");
            if(twin)right=Slide(turret,"Right gun slide");
            if(!workshop && name=="Smoky" && !turret.Find("Warden turret") && battle.SeparateSmoky(turret,left))return;
            Vector3 center=Vector3.zero;
            int count=0;
            for(int i=turret.childCount-1;i>=0;i--)
            {
                var part=turret.GetChild(i);
                if(workshop)
                {
                    if(part.name!="barrel" && !part.name.StartsWith("barrel_",System.StringComparison.Ordinal))continue;
                }
                else if(part.name!="Cannon barrel"&&part.name!="Muzzle brake"&&part.name!="Barrel heat vent")continue;
                if(part.name=="Cannon barrel")
                {
                    center+=part.localPosition;
                    count++;
                }
                bool useRight=twin&&part.localPosition.x>0;
                if(twin&&part.name=="Muzzle brake")
                {
                    if(useRight)rightTip=part;
                    else leftTip=part;
                }
                part.SetParent(useRight?right:left,false);
            }
            if(count>0)pivot=new Vector3(center.x/count,center.y/count,pivot.z);
        }

        internal void Kick(int side)
        {
            activeTip=side<0?leftTip:side>0?rightTip:null;
            if(rotary)spinSpeed=Mathf.Min(680,spinSpeed+310);
            if(twin&&side>0)second.Start(travel);
            else first.Start(travel);
        }

        internal Vector3 FlashOrigin(Vector3 fallback)=>activeTip?activeTip.TransformPoint(Vector3.up):fallback;
        internal Vector3 Tip(Vector3 local)=>left.TransformPoint(local);

        void Pose(Transform part,ref BarrelStroke stroke,float dt,float elevation)
        {
            var rotation=Quaternion.Euler(elevation,0,spin);
            part.localRotation=rotation;
            part.localPosition=pivot-rotation*(pivot+Vector3.forward*(stroke.Step(dt,returnTime)*PilotControls.Motion));
        }
        internal void Update(float dt,bool reset,float elevation)
        {
            if(reset){first=second=default;spin=spinSpeed=elevation=0;activeTip=null;}
            if(rotary)
            {
                float decay=Mathf.Exp(-2.8f*dt);
                spin=Mathf.Repeat(spin+spinSpeed*(1-decay)/2.8f*PilotControls.Motion,360);
                spinSpeed*=decay;
            }
            Pose(left,ref first,dt,elevation);
            if(right)Pose(right,ref second,dt,elevation);
        }
    }
}
