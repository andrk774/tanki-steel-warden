using System.Collections.Generic;
using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        readonly HybridScenery.HybridProps exhibits = new HybridScenery.HybridProps();

        void BuildExhibits(Bounds b)
        {
            // Static silhouettes beyond the arena. They never enter the tank roster.
            bool simple=Application.isMobilePlatform || BrowserGraphics.Level==0;
            var row=new GameObject("Museum perimeter").transform;
            row.SetParent(transform,false);
            row.position=b.center;
            row.rotation=Quaternion.identity;
            float x=b.extents.x+15, z=b.extents.z+15;
            exhibits.Place(row,"Hunter",new Vector3(-13,0,z),-22,12,simple);
            exhibits.Place(row,"Titan",new Vector3(3,0,z),22,12,simple);
            exhibits.Place(row,"Crane",new Vector3(x,0,14),-90,26,simple);
            exhibits.Place(row,"Palace",new Vector3(-18,0,-z-6),90,30,simple);
            exhibits.Place(row,"Robot",new Vector3(-x,0,11),165,15,simple);
        }

        // Batch decorative structures outside the playable NavMesh. No colliders or AI obstacles.
        void BuildHorizon(bool mill,bool pit,Material stripe)
        {
            var vertices=NavMesh.CalculateTriangulation().vertices;
            if(vertices.Length==0)return;
            var bounds=new Bounds(vertices[0],Vector3.zero);
            foreach(var point in vertices)bounds.Encapsulate(point);
            BuildExhibits(bounds);
            if(!stripe)return;
            var frame=new List<CombineInstance>();
            var trim=new List<CombineInstance>();
            var template=GameObject.CreatePrimitive(PrimitiveType.Cube);
            template.SetActive(false);
            var cube=template.GetComponent<MeshFilter>().sharedMesh;
            Destroy(template);
            var dark=new Material(Shader.Find("Standard")){color=pit?new Color(.29f,.24f,.21f):new Color(.17f,.22f,.26f)};
            dark.SetFloat("_Metallic",.42f);dark.SetFloat("_Glossiness",.31f);
            atmosphereAssets.Add(dark);
            for(int i=0;i<4;i++)
            {
                var rotation=Quaternion.Euler(0,90*i,0);
                float extent=i%2==0?bounds.extents.z:bounds.extents.x;
                var origin=new Vector3(bounds.center.x,bounds.center.y,bounds.center.z)+
                    rotation*new Vector3(i%2==0?25:-29,0,extent+18);
                void Beam(float x,float y,float w,float h,float depth,float angle=0,bool marked=false)
                {
                    var pose=Matrix4x4.TRS(origin+rotation*new Vector3(x,y,0),
                        rotation*Quaternion.Euler(0,0,angle),new Vector3(w,h,depth));
                    (marked?trim:frame).Add(new CombineInstance{mesh=cube,transform=pose});
                }
                if(mill)
                {
                    // Paired flues and a service bridge.
                    for(int j=0;j<2;j++){
                        float height=21+6*j+i;
                        Beam(j*9,(height-22)/2,3,height+22,3);
                        for(int k=0;k<3;k++)Beam(j*9,height-k*2,3.2f,.75f,3.2f,0,true);
                    }
                    Beam(4.5f,12,13,.65f,4);
                    for(int j=0;j<6;j++)Beam(j*1.8f,13,.14f,2,3.3f);
                    Beam(4.5f,14,12,.14f,3.4f,0,true);
                }
                else if(pit)
                {
                    // Inclined aggregate conveyor with exposed trusses.
                    for(int j=0;j<6;j++){
                        float height=8+j*3;
                        Beam(j*7-18,(height-25)/2,.85f,height+25,2);
                        if(j<5)Beam(j*7-14.5f,height-3,.5f,11,1,-39);
                    }
                    Beam(-.5f,15.5f,43,1.3f,4,23);
                    Beam(-.5f,16.4f,43,.36f,4.2f,23,true);
                    Beam(17,22,6,6,6);
                }
                else
                {
                    // Observation gantry and aerial array above the proving ground.
                    for(int sign=-1;sign<=1;sign+=2)Beam(sign*3,-4,.65f,38,3);
                    for(int j=0;j<4;j++)Beam(0,j*4+1,.37f,7.3f,1,j%2==0?56:-56);
                    Beam(0,16,9,3,6);Beam(0,16.6f,9.2f,.74f,6.2f,0,true);
                    Beam(0,18,10,.52f,7);Beam(1,22,.26f,8,.26f);
                    for(int j=0;j<3;j++)Beam(1,25-j,2+j,.13f,.2f);
                }
            }
            void Batch(List<CombineInstance> parts,Material material)
            {
                var combined=new Mesh{name="Distant structures"};
                combined.CombineMeshes(parts.ToArray());
                atmosphereAssets.Add(combined);
                var go=new GameObject(combined.name);
                go.AddComponent<MeshFilter>().sharedMesh=combined;
                var r=go.AddComponent<MeshRenderer>();r.sharedMaterial=material;
                r.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                r.receiveShadows=false;
            }
            Batch(frame,dark);Batch(trim,stripe);
        }
    }
}
