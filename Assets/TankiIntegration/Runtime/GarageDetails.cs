using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
        // Geometry remains inexpensive: all stationary architecture is merged by material.
        void DetailHangar()
        {
            var orange=Mat("Service enamel",new Color(.7f,.24f,.055f),.55f,.38f);
            var rubber=Mat("Hoses and seals",new Color(.018f,.025f,.03f),.05f,.22f);
            var chrome=Mat("Machined edges",new Color(.4f,.45f,.5f),.7f,.42f);
            var red=Mat("Warm maintenance lights",new Color(1,.055f,.018f),0,.5f,true);
            var screen=Mat("Diagnostic display",new Color(.03f,.52f,.63f),0,.5f,true);
            var plate=Mat("Deck grip",new Color(.23f,.26f,.28f),.7f,.43f);
            SurfaceFinish(metal,193,.55f,.16f);
            SurfaceFinish(plate,82,.6f,.13f);
            SurfaceFinish(pale,49,.72f,.09f);
            EnvironmentReflection();
            ServicePit(rubber,chrome,red,plate);
            PlatformDeck(rubber,chrome,orange);
            WorkshopEquipment(orange,chrome,rubber,screen);

            // Recessed reactor chambers and layered structural casings.
            var fanMetal=Mat("Fan brushed blades",new Color(.44f,.5f,.57f),.5f,.4f);
            foreach(float x in new[]{-12f,0f,12f})
            {
                Box("Reactor recess",new Vector3(x,7.4f,-15.55f),new Vector3(8.5f,8.5f,.35f),rubber);
                Pipe(new Vector3(x,7.4f,-15.25f),new Vector3(x,7.4f,-15.05f),3.1f,dark);
                var rotor=new GameObject("Ventilation rotor").AddComponent<GarageRotor>();
                rotor.transform.SetParent(hangar,false);rotor.transform.localPosition=new Vector3(x,7.4f,-14.98f);
                rotor.degreesPerSecond=x==0?-34:28+x*.25f;
                for(int j=0;j<18;j++)
                {
                    float a=j*Mathf.PI*2/18;
                    var vane=Box("Turbine vanes",new Vector3(x+2.3f*Mathf.Cos(a),7.4f+2.3f*Mathf.Sin(a),-14.98f),new Vector3(.24f,1.3f,.22f),fanMetal,new Vector3(0,0,j*20-35));
                    vane.transform.SetParent(rotor.transform,true);
                }
                var fanLight=new GameObject("Ventilation blue wash").AddComponent<Light>();
                fanLight.transform.SetParent(hangar,false);fanLight.transform.localPosition=new Vector3(x,7.4f,-12.8f);
                fanLight.type=LightType.Point;fanLight.color=new Color(.35f,.66f,1);fanLight.range=7;fanLight.intensity=2;fanLight.renderMode=LightRenderMode.ForcePixel;
                Pipe(new Vector3(x,7.4f,-14.98f),new Vector3(x,7.4f,-14.8f),1.1f,metal);
                for(int side=-1;side<=1;side+=2)
                {
                    Box("Chamfered reactor housing",new Vector3(x+side*4.2f,6.2f,-14.3f),new Vector3(1.2f,7,1.5f),metal,new Vector3(0,0,side*12));
                    Box("Reactor housing inset",new Vector3(x+side*4.2f,6.2f,-13.48f),new Vector3(.65f,4.4f,.08f),dark,new Vector3(0,0,side*12));
                    Box("Reactor red warning strip",new Vector3(x+side*4.2f,4,-13.4f),new Vector3(.12f,1.1f,.07f),red);
                }
                Box("Top reactor crossmember",new Vector3(x,11.7f,-14.3f),new Vector3(9.5f,1,1.8f),metal);
                Box("Conduit service casing",new Vector3(x,2.3f,-13.8f),new Vector3(8.8f,1.8f,1.9f),metal);
                Box("Conduit recess",new Vector3(x,2.3f,-12.81f),new Vector3(7.4f,.9f,.08f),rubber);
                for(int j=-4;j<=4;j++) Box("Conduit warning",new Vector3(x+j*.75f,2.3f,-12.72f),new Vector3(.3f,.8f,.05f),yellow,new Vector3(0,0,-30));
                Box("Under casing lamp",new Vector3(x,1.23f,-12.9f),new Vector3(6,.11f,.12f),red);
            }
            for(int x=-24;x<=24;x+=4)
            {
                Box("Wall lower panel",new Vector3(x,.65f,-15.6f),new Vector3(3.8f,1.2f,.25f),metal);
                Box("Overhead cross brace",new Vector3(x,12.4f,-7),new Vector3(.2f,1.2f,18),dark);
            }
            // Raised side galleries and their supporting diagonal braces.
            foreach(float s in new[]{-1f,1f})
            {
                Box("Side gallery",new Vector3(s*15,3.7f,-2),new Vector3(3,.3f,20),metal);
                for(int j=-5;j<=4;j++)
                {
                    float z=j*2;
                    Beam("Side railing upright",new Vector3(s*13.6f,3.85f,z),new Vector3(s*13.6f,5.1f,z),.075f,orange);
                    Beam("Gallery diagonal",new Vector3(s*15,0,z),new Vector3(s*13.7f,3.6f,z-1),.18f,dark);
                }
                Beam("Gallery handrail",new Vector3(s*13.6f,5.1f,-10),new Vector3(s*13.6f,5.1f,8),.09f,orange);
                Beam("Gallery mid rail",new Vector3(s*13.6f,4.5f,-10),new Vector3(s*13.6f,4.5f,8),.06f,metal);
                // Stair flight: actual individual treads, stringers and handrails.
                for(int j=0;j<15;j++) Box("Stair tread",new Vector3(s*10.5f,.13f+j*.25f,-1-j*.45f),new Vector3(2,.15f,.46f),plate);
                foreach(float edge in new[]{-1f,1f})
                {
                    Vector3 a=new Vector3(s*10.5f+edge,1,-1),b=new Vector3(s*10.5f+edge,4.5f,-7.3f);
                    Beam("Stair handrail",a,b,.08f,orange);
                    Beam("Stair stringer",a-Vector3.up*.9f,b-Vector3.up*.9f,.18f,metal);
                    for(int j=0;j<5;j++){Vector3 p=Vector3.Lerp(a,b,j/4f);Beam("Stair post",p-Vector3.up,p,.065f,metal);}
                }
            }
            // Deck insets, fasteners, edge trims and visible lift structure.
            for(int j=-2;j<=2;j++)
            {
                float z=j*2.35f;
                Box("Deck access panel",new Vector3(0,1.065f,z),new Vector3(2.4f,.055f,2.15f),j%2==0?plate:metal);
                Box("Hatch recessed handle",new Vector3(0,1.098f,z+.73f),new Vector3(.65f,.022f,.12f),rubber);
                foreach(float s in new[]{-1f,1f})
                {
                    Box("Recessed lift rail",new Vector3(s*3.55f,1.08f,z),new Vector3(.3f,.04f,1.55f),rubber);
                    foreach(float end in new[]{-.62f,.62f})
                        Pipe(new Vector3(s*1.07f,1.092f,z+end),new Vector3(s*1.07f,1.114f,z+end),.045f,chrome);
                    Beam("Lift diagonal",new Vector3(s*3.7f,.05f,z-.7f),new Vector3(s*3.7f,.8f,z+.7f),.15f,orange);
                }
            }
            foreach(float s in new[]{-1f,1f})
            {
                Box("Platform perimeter cap",new Vector3(s*3.78f,1.1f,0),new Vector3(.12f,.12f,12.7f),chrome);
                for(int j=-1;j<=1;j+=2)
                {
                    Box("Manipulator pit bracket",new Vector3(s*5.65f,-1.9f,j*3.3f),new Vector3(1.5f,.3f,1.6f),metal);
                    Beam("Manipulator support",new Vector3(s*6.8f,-3,j*3.3f),new Vector3(s*5.5f,-1.9f,j*3.3f),.24f,metal);
                    RobotArm(new Vector3(s*5.65f,-1.75f,j*3.3f),s,orange,chrome,rubber);
                }
                Cabinet(new Vector3(s*8,0,-8.8f),orange,screen,chrome);
                for(int j=0;j<3;j++)
                {
                    Vector3 p=new Vector3(s*(7.7f+j*.55f),.95f,-11);
                    Pipe(p-Vector3.up*.8f,p+Vector3.up*.8f,.21f,metal);
                    Pipe(p+Vector3.up*.8f,p+Vector3.up*1.02f,.09f,chrome);
                    Box("Bottle warning band",p,new Vector3(.43f,.15f,.43f),yellow);
                }
            }
            BayLabel("07",new Vector3(-5.7f,5.8f,-12.3f),1.4f,new Color(.66f,.73f,.78f));
            BayLabel("SERVICE / 01",new Vector3(-6,3.2f,-12.3f),.34f,cyan);
            // Side lighting gives armor silhouettes separation without flattening the surfaces.
            Spot("Neutral tank softbox",new Vector3(1,10,4),new Vector3(0,2,0),new Color(1,.98f,.94f),6,20,52);
            Spot("Warm service key",new Vector3(-6,8,6),new Vector3(0,2,0),new Color(1,.88f,.75f),3,22,55);
            Spot("Cold service rim",new Vector3(5,7,-7),new Vector3(0,2,0),new Color(.55f,.72f,1),4.5f,20,58);
            Spot("Near walkway wash",new Vector3(8,6,9),new Vector3(5.5f,0,2),new Color(.85f,.92f,1),4,18,65);
            Spot("Rear maintenance wash",new Vector3(0,2,-11),new Vector3(0,-1,-5),new Color(1,.16f,.055f),1.8f,16,85);
            foreach(float side in new[]{-1f,1f})
                Spot("Manipulator work light",new Vector3(side*5.3f,.3f,6.5f),new Vector3(side*4.8f,-1,0),new Color(.72f,.83f,1),2.5f,11,85);
        }

        void ServicePit(Material rubber,Material chrome,Material red,Material plate)
        {
            Box("Pit bottom",new Vector3(0,-4.2f,0),new Vector3(14,.4f,18),rubber);
            foreach(float side in new[]{-1f,1f})
            {
                Box("Pit side retaining wall",new Vector3(side*7,-2,0),new Vector3(.25f,4,18),dark);
                Box("Pit end retaining wall",new Vector3(0,-2,side*9),new Vector3(14,4,.25f),dark);
                Box("Suspended service catwalk",new Vector3(side*5.8f,-.14f,0),new Vector3(1.7f,.28f,17.4f),plate);
                Box("Walkway outer rim",new Vector3(side*6.68f,.06f,0),new Vector3(.12f,.12f,17.4f),metal);
                Box("Walkway inner rim",new Vector3(side*4.92f,.06f,0),new Vector3(.12f,.12f,17.4f),metal);
                Box("Pit end coping",new Vector3(0,.03f,side*9),new Vector3(14,.12f,.24f),metal);
                for(int j=-4;j<=4;j++)
                {
                    float z=j*1.9f;
                    Box("Retaining wall rib",new Vector3(side*6.78f,-2,z),new Vector3(.18f,3.6f,.22f),metal);
                    Beam("Catwalk cantilever",new Vector3(side*6.8f,-2.8f,z),new Vector3(side*5.2f,-.3f,z),.18f,metal);
                    Box("Catwalk seam",new Vector3(side*5.8f,.012f,z),new Vector3(1.6f,.016f,.055f),rubber);
                    Box("Catwalk hazard tab",new Vector3(side*4.91f,.13f,z),new Vector3(.16f,.08f,.55f),yellow);
                    Beam("Low guard post",new Vector3(side*6.66f,0,z),new Vector3(side*6.66f,.75f,z),.065f,metal);
                }
                Beam("Low catwalk guard",new Vector3(side*6.66f,.75f,-8.1f),new Vector3(side*6.66f,.75f,8.1f),.075f,metal);
                foreach(float z in new[]{-4.8f,4.8f})
                {
                    Box("Lift pedestal",new Vector3(side*2.9f,-3.8f,z),new Vector3(1.5f,.4f,1.5f),metal);
                    Pipe(new Vector3(side*2.9f,-3.6f,z),new Vector3(side*2.9f,-1.2f,z),.3f,dark);
                    Pipe(new Vector3(side*2.9f,-1.4f,z),new Vector3(side*2.9f,.35f,z),.18f,chrome);
                    Beam("Lift cross brace",new Vector3(side*3,-3.5f,z),new Vector3(-side*3,.35f,z),.2f,metal);
                }
                Pipe(new Vector3(side*6.65f,-2.4f,-8.5f),new Vector3(side*6.65f,-2.4f,8.5f),.22f,metal);
                Pipe(new Vector3(side*6.5f,-3.15f,-8.5f),new Vector3(side*6.5f,-3.15f,8.5f),.1f,dark);
                foreach(float z in new[]{-6f,0f,6f})
                {
                    Box("Recessed pit fixture",new Vector3(side*6.75f,-1.1f,z),new Vector3(.15f,.3f,1.8f),rubber);
                    Box("Pit light strip",new Vector3(side*6.64f,-1.1f,z),new Vector3(.06f,.08f,1.5f),red);
                }
                Box("Pit end lamp",new Vector3(0,-1.2f,side*8.83f),new Vector3(8,.08f,.06f),blue);
            }
            // Small access bridge behind the lift leaves the foreground opening visible.
            Box("Rear access bridge",new Vector3(0,.15f,-7.7f),new Vector3(3,.3f,3),plate);
            Beam("Bridge support",new Vector3(-1.35f,-.05f,-9),new Vector3(-1.35f,-.05f,-6.3f),.15f,metal);
            Beam("Bridge support",new Vector3(1.35f,-.05f,-9),new Vector3(1.35f,-.05f,-6.3f),.15f,metal);
            Spot("Pit service light",new Vector3(0,-.8f,6.8f),new Vector3(0,-3.5f,0),new Color(.25f,.42f,.6f),3,12,95);
        }

        void RobotArm(Vector3 p,float side,Material enamel,Material chrome,Material rubber)
        {
            Vector3 a=p+Vector3.up*.65f,b=p+new Vector3(-side*.65f,2.25f,.4f),c=p+new Vector3(-side*1.35f,2.55f,.1f);
            Box("Manipulator foot",p+Vector3.up*.15f,new Vector3(1.2f,.3f,1.3f),dark);
            Pipe(p+Vector3.up*.3f,a,.45f,metal);
            Beam("Manipulator upper casing",a,b,.48f,enamel);
            Beam("Manipulator forearm casing",b,c,.33f,enamel);
            Pipe(a+Vector3.forward*.29f,b+Vector3.forward*.29f,.065f,chrome);
            Pipe(b+Vector3.back*.23f,c+Vector3.back*.23f,.055f,chrome);
            foreach(var joint in new[]{a,b,c})
            {
                Pipe(joint-Vector3.forward*.32f,joint+Vector3.forward*.32f,.28f,dark);
                Pipe(joint+Vector3.forward*.33f,joint+Vector3.forward*.37f,.17f,chrome);
            }
            Beam("Cable upper",a+Vector3.right*side*.3f,b+Vector3.right*side*.3f,.065f,rubber);
            Beam("Cable lower",b+Vector3.right*side*.3f,c+Vector3.up*.2f,.065f,rubber);
            foreach(float z in new[]{-.22f,.22f}) Beam("Gripper",c+Vector3.forward*z,c+new Vector3(-side*.19f,-.3f,z),.1f,chrome);
        }
        void Cabinet(Vector3 p,Material enamel,Material screen,Material chrome)
        {
            Box("Diagnostic station",p+Vector3.up*1.15f,new Vector3(1.65f,2.3f,.95f),dark);
            Box("Cabinet door",p+new Vector3(0,.8f,.49f),new Vector3(1.4f,1.45f,.08f),metal);
            Box("Console face",p+new Vector3(0,1.95f,.38f),new Vector3(1.5f,.7f,.3f),enamel,new Vector3(-15,0,0));
            Box("Monitor bezel",p+new Vector3(0,2.6f,0),new Vector3(1.5f,.95f,.2f),dark);
            Box("Monitor glass",p+new Vector3(0,2.6f,.115f),new Vector3(1.31f,.76f,.015f),screen);
            for(int j=0;j<7;j++) Box("Monitor scan line",p+new Vector3(-.12f,2.32f+j*.08f,.13f),new Vector3(j%3==0?.98f:.65f,.018f,.012f),dark);
            for(int j=0;j<5;j++) Box("Cabinet vent",p+new Vector3(0,.3f+j*.1f,.55f),new Vector3(.9f,.035f,.025f),dark);
            Box("Door pull",p+new Vector3(.54f,1,.56f),new Vector3(.06f,.38f,.08f),chrome);
        }
        void BayLabel(string text,Vector3 p,float size,Color color)
        {
            var go=new GameObject("Bay stencil");go.transform.SetParent(hangar,false);go.transform.position=p;go.transform.rotation=Quaternion.Euler(0,180,0);
            var tm=go.AddComponent<TextMesh>();tm.text=text;tm.fontSize=80;tm.characterSize=size*.1f;tm.color=color;tm.anchor=TextAnchor.MiddleCenter;
            tm.font=interfaceFont;go.GetComponent<MeshRenderer>().sharedMaterial=interfaceFont.material;
        }
        void Spot(string name,Vector3 p,Vector3 target,Color color,float intensity,float range,float angle)
        {
            var light=new GameObject(name).AddComponent<Light>();light.type=LightType.Spot;light.transform.position=p;light.transform.LookAt(target);
            light.color=color;light.intensity=intensity;light.range=range;light.spotAngle=angle;light.renderMode=LightRenderMode.ForcePixel;
        }
        void SurfaceFinish(Material mat,int seed,float baseValue,float noise)
        {
            const int n=128;var texture=new Texture2D(n,n,TextureFormat.RGB24,true);var pixels=new Color[n*n];var rng=new System.Random(seed);
            for(int y=0;y<n;y++)for(int x=0;x<n;x++)
            {
                float v=baseValue+(float)rng.NextDouble()*noise;
                if(y%23==0 && x%17>4)v+=.08f;
                pixels[y*n+x]=new Color(v,v,v);
            }
            texture.SetPixels(pixels);texture.Apply(true);texture.wrapMode=TextureWrapMode.Repeat;owned.Add(texture);mat.mainTexture=texture;
        }
        void EnvironmentReflection()
        {
            const int n=64;var cube=new Cubemap(n,TextureFormat.RGB24,true);cube.name="Hangar softbox reflections";
            for(int face=0;face<6;face++)
            {
                var pixels=new Color[n*n];
                for(int y=0;y<n;y++)for(int x=0;x<n;x++)
                {
                    float up=(float)y/n;Color c=Color.Lerp(new Color(.04f,.05f,.065f),new Color(.22f,.27f,.32f),up);
                    if(face==2)c=new Color(.3f,.33f,.37f);
                    if(face==3)c=new Color(.055f,.06f,.065f);
                    if((x>9 && x<17 || x>43 && x<49) && y>35 && y<56)c=new Color(.56f,.6f,.65f);
                    if(face==5 && y>16 && y<20)c=new Color(.08f,.18f,.32f);
                    pixels[y*n+x]=c;
                }
                cube.SetPixels(pixels,(CubemapFace)face);
            }
            cube.Apply(true);owned.Add(cube);RenderSettings.defaultReflectionMode=DefaultReflectionMode.Custom;
            RenderSettings.customReflection=cube;RenderSettings.reflectionIntensity=.55f;
        }
        void CombineArchitecture()
        {
            foreach(var rotor in hangar.GetComponentsInChildren<GarageRotor>())CombineUnder(rotor.transform,true);
            CombineUnder(hangar,false);
        }
        void CombineUnder(Transform root,bool moving)
        {
            var renderers=root.GetComponentsInChildren<MeshRenderer>().Where(r=>r.GetComponent<MeshFilter>() && r.GetComponent<MeshFilter>().sharedMesh && (moving || !r.GetComponentInParent<GarageRotor>())).ToArray();
            foreach(var group in renderers.GroupBy(r=>r.sharedMaterial))
            {
                var mesh=new Mesh { name="Hangar combined "+group.Key.name,indexFormat=IndexFormat.UInt32 };
                var instances=new List<CombineInstance>();
                foreach(var r in group)instances.Add(new CombineInstance { mesh=r.GetComponent<MeshFilter>().sharedMesh,transform=root.worldToLocalMatrix*r.transform.localToWorldMatrix });
                mesh.CombineMeshes(instances.ToArray());owned.Add(mesh);
                var go=new GameObject(mesh.name);go.transform.SetParent(root,false);go.AddComponent<MeshFilter>().sharedMesh=mesh;go.AddComponent<MeshRenderer>().sharedMaterial=group.Key;
            }
            foreach(var r in renderers)Destroy(r.gameObject);
        }
    }
}
