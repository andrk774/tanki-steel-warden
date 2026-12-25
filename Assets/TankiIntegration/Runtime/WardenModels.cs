using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace TankiIntegration
{
    // Cache independent hulls and weapons. Keep the prefab's gameplay
    // transforms, including the ordered WardenTracks references used by the springs.
    internal sealed class WardenModels
    {
        static readonly Dictionary<string,WardenModels> cache = new Dictionary<string,WardenModels>();
        readonly Mesh hull, turret, barrel, wheel, link, hatch, arm;
        readonly Material finish;
        readonly int barrels;
        readonly float muzzle, height;

        WardenModels(TextAsset data, Material material)
        {
            byte[] raw = data.bytes;
            using(var layout = OpenLayout(data.name, raw, material, out var coated))
            using(var reader = new BinaryReader(new MemoryStream(raw)))
            {
                finish = coated;
                // SW01 packs the two original loadouts. SW02 and SW03 are
                // independent hull and weapon resources from warden_catalog.py.
                string format = new string(reader.ReadChars(4));
                bool kit=format=="SW01";
                if(!kit && format!="SW02" && format!="SW03")
                    throw new InvalidDataException(data.name);
                if(format=="SW03")
                {
                    barrels=reader.ReadByte();
                    muzzle=reader.ReadSingle();
                    height=.48f;
                    if(barrels!=1 && barrels!=2 && barrels!=6)throw new InvalidDataException(data.name);
                }
                else if(kit)
                {
                    bool twin=data.name=="WardenHunter";
                    barrels=twin?2:1;
                    muzzle=twin?2.89f:2.93f;
                    height=twin?.48f:.53f;
                }
                if(format!="SW03") hull=Read(reader,layout,"Armor");
                if(format!="SW02")
                {
                    turret=Read(reader,layout,"Tower");
                    barrel=Read(reader,layout,"Tube");
                }
                if(format!="SW03")
                {
                    wheel=Read(reader,layout,"Rim");
                    link=Read(reader,layout,"Tread");
                }
                if(format!="SW02") hatch=Read(reader,layout,"Cover");
                if(format!="SW03") arm=Read(reader,layout,"Suspension");
                if(reader.BaseStream.Position!=reader.BaseStream.Length)throw new InvalidDataException(data.name);
            }
        }

        // A UV sidecar can split vertices along seams, never move them. Reject
        // a stale bake when a chassis has been regenerated in Blender.
        static BinaryReader OpenLayout(string resource, byte[] raw, Material original, out Material coated)
        {
            coated = original;
            if(resource != "WardenHunter" && resource != "WardenTitan") return null;
            string key = "Tripo" + resource.Substring("Warden".Length);
            var layout = Resources.Load<TextAsset>(key);
            var color = Resources.Load<Texture2D>(key+"Color");
            var surface = Resources.Load<Texture2D>(key+"Surface");
            if(!layout || !color || !surface) return null;
            byte[] bytes = layout.bytes;
            if(bytes.Length < 36 || System.Text.Encoding.ASCII.GetString(bytes,0,4) != "UV01") return null;
            using(var sha = System.Security.Cryptography.SHA256.Create())
            {
                var hash = sha.ComputeHash(raw);
                for(int i=0;i<hash.Length;i++)
                    if(bytes[4+i]!=hash[i]) return null;
            }
            coated = new Material(original) { name=key, hideFlags=HideFlags.HideAndDontSave };
            coated.EnableKeyword("TRIPO_COAT");
            coated.SetTexture("_TripoColor",color);
            coated.SetTexture("_TripoSurface",surface);
            Debug.Log("WARDEN_TRIPO: "+resource+" "+color.width+"px + surface "+surface.width+"px");
            return new BinaryReader(new MemoryStream(bytes,36,bytes.Length-36));
        }

        static Mesh Read(BinaryReader reader,BinaryReader layout,string name)
        {
            int count = reader.ReadInt32();
            var indices = new int[reader.ReadInt32()];
            var vertices = new Vector3[count];
            var normals = new Vector3[count];
            var panels = new List<Vector3>(count);
            // Palette index -> Coachwork surface code, including bare factory finishes.
            float[] kinds = {-1,-2,-3,1,2,3,4,5,-4,-5,-6};
            for(int i=0;i<count;i++)
            {
                vertices[i] = new Vector3(reader.ReadSingle(),reader.ReadSingle(),reader.ReadSingle());
                normals[i] = new Vector3(reader.ReadSingle(),reader.ReadSingle(),reader.ReadSingle());
                panels.Add(new Vector3(0,0,kinds[reader.ReadByte()]));
            }
            for(int i=0;i<indices.Length;i++) indices[i]=reader.ReadUInt16();
            if(layout != null)
            {
                int n = layout.ReadInt32();
                var source = new int[n];
                var split = new Vector3[n];
                var directions = new Vector3[n];
                var uv = new List<Vector3>(n);
                for(int i=0;i<n;i++) source[i]=layout.ReadUInt16();
                for(int i=0;i<n;i++)
                {
                    int j = source[i];
                    split[i] = vertices[j];
                    directions[i] = normals[j];
                    uv.Add(new Vector3(layout.ReadSingle(),layout.ReadSingle(),panels[j].z));
                }
                for(int i=0;i<indices.Length;i++)
                {
                    int j = layout.ReadUInt16();
                    if(source[j]!=indices[i]) throw new InvalidDataException(name);
                    indices[i]=j;
                }
                vertices=split;
                normals=directions;
                panels=uv;
            }
            var mesh = new Mesh { name="Warden "+name, vertices=vertices, normals=normals, triangles=indices };
            mesh.SetUVs(0,panels);
            if(layout != null) mesh.RecalculateTangents();
            mesh.UploadMeshData(true);
            return mesh;
        }

        void Replace(Transform part,Mesh shape)
        {
            part.localScale=Vector3.one;
            part.GetComponent<MeshFilter>().sharedMesh=shape;
            part.GetComponent<MeshRenderer>().sharedMaterial=finish;
        }

        Transform Add(Transform root,string name,Mesh shape,Vector3 position)
        {
            var part=new GameObject(name,typeof(MeshFilter),typeof(MeshRenderer)).transform;
            part.SetParent(root,false);
            part.localPosition=position;
            Replace(part,shape);
            return part;
        }

        [System.Serializable]
        sealed class Clearance
        {
            [System.Serializable]
            public struct Pair
            {
                public string body,weapon;
                public int degrees;
            }
            public Pair[] pairs;
        }
        static Clearance table;

        // Measured from exported geometry by tools/check_warden_fit.py.
        // Called once per spawn. Only the articulated mesh uses this limit.
        internal static float Depression(string body,string weapon)
        {
            if(table==null)
                table=JsonUtility.FromJson<Clearance>(Resources.Load<TextAsset>("WardenClearance").text);
            foreach(var pair in table.pairs)
                if(pair.body==body && pair.weapon==weapon)return pair.degrees;
            return 12;
        }

        static WardenModels Load(string id)
        {
            if(cache.TryGetValue(id,out var model) && model.finish && (model.hull || model.turret))
                return model;
            var data=Resources.Load<TextAsset>("Warden"+id);
            var material=BorealTrim.Coachwork;
            if(!data || !material)return null;
            return cache[id]=new WardenModels(data,material);
        }

        internal static bool FitHull(Transform root,string id,Transform top)
        {
            var model=Load(id);
            if(model==null || !model.hull)return false;
            model.Body(root,top,id);
            BorealTrim.Fit(root,id,false,platesOnly:true);
            return true;
        }

        internal static bool FitGun(Transform top,string weapon)
        {
            string source=weapon=="Twins"?"Hunter":weapon=="Smoky"?"Titan":weapon;
            var model=Load(source);
            if(model==null || !model.turret)return false;
            model.Tower(top,weapon);
            return true;
        }

        void Body(Transform root,Transform top,string id)
        {
            foreach(Transform part in root)
            {
                if(part==top || part.name=="mount_point" || part.name=="mount")continue;
                if(part.name!="Left track loop" && part.name!="Right track loop")
                {
                    part.gameObject.SetActive(false);
                    continue;
                }
                float inset=part.localPosition.x<0?.32f:-.32f;
                var drive=part.GetComponent<WardenTracks>();
                // The garage copies only transforms and renderers.
                float radius=wheel.bounds.extents.y;
                var axles=new List<Transform>(6);
                foreach(Transform child in part)
                {
                    if(child.name=="Road wheel")
                    {
                        foreach(Transform cap in child)cap.gameObject.SetActive(false);
                        child.localRotation=Quaternion.identity;
                        child.localPosition+=Vector3.up*(radius-.335f);
                        Forge27.RoadWheel(child,radius);
                        axles.Add(child);
                    }
                    else if(child.name=="Track shoe")Replace(child,link);
                    else child.gameObject.SetActive(false);
                }
                var arms=drive?new Transform[drive.wheels.Length]:null;
                foreach(var axle in axles)
                {
                    var lever=Add(part,"Swing arm",arm,axle.localPosition+Vector3.right*inset);
                    WardenTracks.AlignArm(lever,0);
                    if(drive)arms[System.Array.IndexOf(drive.wheels,axle)]=lever;
                }
                if(drive)drive.AttachArms(arms,radius);
            }
            if(!Forge27.Hull(root,id))Add(root,"Warden hull",hull,Vector3.zero);
        }

        void Tower(Transform top,string weapon)
        {
            foreach(Transform old in top)
            {
                if(old.name=="muzzle_point")continue;
                old.name="Legacy "+old.name;
                old.gameObject.SetActive(false);
            }
            if(Forge27.Index(ConceptSeries.WeaponBase(weapon))>=8){
                Forge27.FrontGun(top,weapon,height,muzzle);
                return;
            }
            if(!Forge27.Gun(top,weapon))Add(top,"Warden turret",turret,Vector3.zero);
            BorealTrim.AddOptic(top,.984f);
            Add(top,"Roof hatch",hatch,new Vector3(-.23f,.948f,-.4f));
            for(int i=0;i<barrels;i++)
            {
                Vector3 pos=Vector3.up*height;
                if(barrels==2)pos.x=(2*i-1)*.32f;
                if(barrels==6)
                {
                    float angle=i*Mathf.PI/3;
                    pos+=new Vector3(.2f*Mathf.Cos(angle),.2f*Mathf.Sin(angle),0);
                }
                Add(top,"Cannon barrel",barrel,pos);
                if(barrels!=2)continue;
                // Preserve separate recoil and flash origins for twin barrels.
                var tip=new GameObject("Muzzle brake").transform;
                tip.SetParent(top,false);
                tip.localPosition=pos+Vector3.forward*(muzzle-.24f);
                tip.localRotation=Quaternion.Euler(90,0,0);
                tip.localScale=Vector3.one*.24f;
            }
        }
    }
}
