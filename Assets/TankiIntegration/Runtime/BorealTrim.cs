using System.Collections.Generic;
using UnityEngine;

namespace TankiIntegration
{
    // Shared by the garage, inventory thumbnails and live vehicles. No changes to the physics hierarchy.
    internal static class BorealTrim
    {
        static readonly Dictionary<string, Mesh> shells = new Dictionary<string, Mesh>();
        static Material trim, rim, link;

        internal static Material Coachwork => Ready() ? trim : null;

        static bool Ready()
        {
            if (trim && rim && link) return true;
            var shader = Resources.Load<Shader>("Coachwork");
            var atlas = Resources.Load<Texture2D>("BorealMechanics");
            if (!shader || !shader.isSupported || !atlas) return false;
            trim = new Material(shader) { name = "Boreal trim", hideFlags = HideFlags.HideAndDontSave };
            trim.SetTexture("_Atlas", atlas);
            trim.SetTexture("_Steel", Resources.Load<Texture2D>("BorealSteel"));
            trim.SetTexture("_Enamel", BorealFinish.Swatch);
            rim = new Material(trim) { name = "Machined rim", hideFlags = HideFlags.HideAndDontSave };
            link = new Material(trim) { name = "Track link", hideFlags = HideFlags.HideAndDontSave };
            rim.EnableKeyword("ROAD_RIM");
            link.EnableKeyword("TRACK_LINK");
            return true;
        }

        public static bool FinishGear(Renderer renderer)
        {
            if (!trim) return false;
            var finish = renderer.sharedMaterial;
            if (finish && finish.name=="Vanguard enamel") return true;
            if (finish == trim || (finish && finish.shader == trim.shader && finish.IsKeywordEnabled("TRIPO_COAT"))) return true;
            switch (renderer.name)
            {
                case "Track shoe":
                    renderer.sharedMaterial = link;
                    return true;
                case "Wheel hub":
                    // The replacement hub is part of the rotating rim. Suppress the old stationary disk.
                    renderer.enabled = false;
                    return true;
                case "Road wheel":
                    // Titan has its own 3D wheel assembly.
                    if (renderer.transform.childCount == 0) renderer.sharedMaterial = rim;
                    return true;
                default: return false;
            }
        }

        public static void Fit(Transform root, string id, bool turret, bool platesOnly=false)
        {
            if (!Ready()) return;
            string key=platesOnly?id+" plates":id;
            if (!shells.TryGetValue(key, out var mesh) || !mesh)
            {
                var builder = new Shell();
                if (platesOnly) builder.Plates(root);
                else if (turret) builder.Tower(id, root);
                else builder.Body(id, root);
                mesh = builder.Finish(key);
                if (!mesh) return;
                shells[key] = mesh;
            }
            var go = new GameObject("Boreal bodywork", typeof(MeshFilter), typeof(MeshRenderer));
            go.transform.SetParent(root,false);
            go.GetComponent<MeshFilter>().sharedMesh = mesh;
            go.GetComponent<MeshRenderer>().sharedMaterial = trim;
            if (turret && root.parent && root.parent.name!="Thumbnail stage")
                AddOptic(root,1.065f);
        }

        internal static void AddOptic(Transform root,float height)
        {
            if (!shells.TryGetValue("Sensor",out var scan) || !scan)
            {
                var unit=new Shell();
                unit.Beacon();
                shells["Sensor"]=scan=unit.Finish("Sensor");
            }
            var optic=new GameObject("Survey optic",typeof(MeshFilter),typeof(MeshRenderer));
            optic.transform.SetParent(root,false);
            optic.transform.localPosition=new Vector3(.43f,height,-.26f);
            optic.GetComponent<MeshFilter>().sharedMesh=scan;
            optic.GetComponent<MeshRenderer>().sharedMaterial=trim;
            optic.AddComponent<SurveyOptic>();
        }

        enum FinishType { Paint, Iron, Edge, Amber, Cyan, Tail, Grille, Hatch, Number, Sticker, Crest }

        // Each part has a single mesh and draw material. The UV's third component selects the finish.
        sealed class Shell
        {
            readonly List<Vector3> vertices = new List<Vector3>();
            readonly List<Vector3> uv = new List<Vector3>();
            readonly List<int> indices = new List<int>();
            static readonly int[] Sides = {-1,1};
            const FinishType Paint = FinishType.Paint, Iron = FinishType.Iron, Edge = FinishType.Edge,
                Amber = FinishType.Amber, Cyan = FinishType.Cyan, Tail = FinishType.Tail,
                Grille = FinishType.Grille, Hatch = FinishType.Hatch;

            void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, FinishType type)
            {
                int v = vertices.Count;
                vertices.Add(a); vertices.Add(b); vertices.Add(c); vertices.Add(d);
                float y = type == Hatch ? .012f : .512f;
                uv.Add(new Vector3(.512f,y,(float)type));
                uv.Add(new Vector3(.988f,y,(float)type));
                uv.Add(new Vector3(.988f,y+.476f,(float)type));
                uv.Add(new Vector3(.512f,y+.476f,(float)type));
                indices.Add(v); indices.Add(v+1); indices.Add(v+2);
                indices.Add(v); indices.Add(v+2); indices.Add(v+3);
            }

            void Face(Vector3 center, float w, float h, FinishType type, float yaw = 0, float pitch = 0, float roll = 0)
            {
                Quaternion rotation = Quaternion.Euler(pitch,yaw,roll);
                var x = rotation * Vector3.right * (.5f*w);
                var y = rotation * Vector3.up * (.5f*h);
                Quad(center-x-y,center+x-y,center+x+y,center-x+y,type);
            }

            // A tapered, bevelled extrusion, with a separate finish on the crown.
            void Pod(Vector3 center, Vector3 size, FinishType type, float slope = .1f,
                     float yaw = 0, float pitch = 0, FinishType? crown = null)
            {
                Quaternion q = Quaternion.Euler(pitch,yaw,0);
                float cut = Mathf.Min(size.x,size.z)*.16f;
                Vector3 V(float x, float z, bool top)
                {
                    float scale = top ? 1-slope : 1;
                    return center + q * new Vector3(x*scale, size.y*(top ? .5f:-.5f), z*scale);
                }
                float w = size.x*.5f, l = size.z*.5f;
                var loop = new [] { new Vector2(-w+cut,-l), new Vector2(w-cut,-l), new Vector2(w,-l+cut),
                    new Vector2(w,l-cut),new Vector2(w-cut,l),new Vector2(-w+cut,l),new Vector2(-w,l-cut),new Vector2(-w,-l+cut) };
                for (int i=0; i<8; i++)
                {
                    var a = loop[i];
                    var b = loop[(i+1)%8];
                    Quad(V(a.x,a.y,false),V(a.x,a.y,true),V(b.x,b.y,true),V(b.x,b.y,false),type);
                }
                // Three quads cap the octagon without a central seam.
                Vector3 T(int i) => V(loop[i].x,loop[i].y,true);
                Vector3 B(int i) => V(loop[i].x,loop[i].y,false);
                for (int k=0;k<3;k++)
                {
                    int a = 2*k+1;
                    Quad(T(0),T(a+2),T(a+1),T(a),crown ?? type);
                    Quad(B(0),B(a),B(a+1),B(a+2),Iron);
                }
            }

            static void AddPort(Shell shell, float x, float y, float z, float w, float h, float d, float side, FinishType type, float tilt=0)
            {
                shell.Pod(new Vector3(x*side,y,z),new Vector3(w,h,d),type,.18f,tilt*side);
            }
            // Small registration plates sit on the Blender skirts, below the bevel.
            public void Plates(Transform root)
            {
                var track=root.Find("Right track loop");
                if (!track) return;
                foreach(int side in Sides)
                {
                    float x=side*(Mathf.Abs(track.localPosition.x)+.477f);
                    foreach(int pos in new[]{-1,0,1})
                    {
                        var center=new Vector3(x,1.09f,pos*1.11f);
                        float width=pos==0?.51f:.23f;
                        Pod(center,new Vector3(.052f,.194f,width+.04f),Iron,.02f);
                        Face(center+Vector3.right*(side*.028f),width,.18f,
                            pos==0?FinishType.Number:pos==1?FinishType.Crest:FinishType.Sticker,90*side);
                    }
                }
            }

            void HullForm(string id,float x,float length)
            {
                foreach (int side in Sides)
                {
                    void Rail(float offset,float y,float z,float width,float height,float depth,FinishType surface,float angle=0)
                        => AddPort(this,offset,y,z,width,height,depth,side,surface,angle);
                    switch (id)
                    {
                        case "Wasp": Rail(x+.08f,1.39f,-1.17f,.21f,.18f,1.04f,Iron,11); break;
                        case "Hunter": Rail(x,1.46f,-.99f,.54f,.26f,1.26f,Paint); Rail(x,1.61f,-.99f,.34f,.07f,1.03f,Edge); break;
                        case "Hornet": Rail(x-.07f,1.43f,1.28f,.28f,.18f,1.17f,Amber,-15); break;
                        case "Viking": Rail(x,1.52f,-1.18f,.65f,.34f,.91f,Iron); Rail(x,1.72f,-1.18f,.57f,.10f,.8f,Paint); break;
                        case "Dictator": Rail(x,1.61f,-1.39f,.73f,.54f,1.21f,Paint); Rail(x,1.91f,-1.39f,.52f,.08f,.95f,Edge); break;
                        case "Titan": Rail(x,1.38f,-.94f,.36f,.18f,1.87f,Iron); Rail(x,1.49f,-.94f,.24f,.06f,1.59f,Amber); break;
                        case "Mammoth": for(int i=0;i<3;i++)Rail(x,1.58f,-1.43f+i*.55f,.74f,.38f,.48f,Paint); break;
                        case "H01": Rail(x,1.42f,1.16f,.37f,.21f,1.19f,Iron,-19); break;
                        case "H02": Rail(x,1.55f,-.84f,.24f,.34f,2.13f,Paint); break;
                        case "H03": Rail(x,1.62f,-1.4f,.77f,.46f,1.11f,Iron,6); break;
                        case "H04": Rail(x,1.4f,-1.42f,.33f,.29f,.91f,Amber,16); break;
                        case "H05": Rail(x,1.67f,-1.53f,.52f,.54f,.74f,Paint); break;
                        case "H06": Rail(x,1.51f,.79f,.6f,.21f,1.5f,Iron,-10); break;
                    }
                    float sx=side*(x+.509f);
                    float h=id=="Titan"?1.21f:1.15f;
                    // Black enamel plates stand clear of the original sloped skirts.
                    foreach(int pos in new[]{-1,0,1})
                    {
                        float z=pos*length*.266f;
                        float w=pos==0?.69f:.345f;
                        Pod(new Vector3(sx,h,z),new Vector3(.08f,.311f,w+.048f),Iron,.03f);
                        // Retain the decal centre. Add small fasteners to the four corners
                        // of each plate in the shared shell, without per-bolt GameObjects.
                        foreach(int end in Sides)foreach(int row in Sides)
                        {
                            var bolt=new Vector3(sx+.047f*side,h+row*.126f,z+end*(w*.5f-.014f));
                            Pod(bolt,new Vector3(.02f,.037f,.037f),Edge,.04f);
                        }
                        Face(new Vector3(sx+.043f*side,h,z),w,.278f,
                            pos==0?FinishType.Number:pos==1?FinishType.Crest:FinishType.Sticker,90*side);
                    }
                    float nose=id=="Titan"?2.19f:length*.482f;
                    Pod(new Vector3(side*x,1.126f,nose),new Vector3(.405f,.114f,.104f),Iron);
                    Face(new Vector3(side*x,1.126f,nose+.054f),.312f,.062f,Cyan);
                }
            }
            void RoofForm(string id)
            {
                foreach(int side in Sides)
                {
                    void Pack(float x,float y,float z,float w,float h,float d,FinishType mat,float angle=0)
                        => AddPort(this,x,y,z,w,h,d,side,mat,angle);
                    switch(id)
                    {
                        case "Smoky": Pack(.96f,.848f,-.22f,.32f,.14f,.86f,Paint,8);break;
                        case "Firebird": for(int i=0;i<3;i++)Pack(.82f,.88f,-.77f+i*.235f,.35f,.32f,.13f,Amber);break;
                        case "Twins": Pack(.72f,.86f,.04f,.35f,.255f,1.39f,Paint);break;
                        case "Railgun": Pack(.56f,.86f,-.58f,.24f,.36f,1.48f,Iron);break;
                        case "M65 Vulcan": Pack(.79f,.85f,-.71f,.49f,.39f,.72f,Iron,15);break;
                        case "T01": Pack(.75f,.87f,-.56f,.48f,.27f,1.13f,Paint,-9);break;
                        case "T02": Pack(.89f,.81f,.09f,.3f,.34f,1.04f,Iron,-14);break;
                        case "T03": Pack(.67f,.74f,-.69f,.31f,.35f,1.48f,Paint,8);break;
                        case "T04": Pack(.85f,.84f,-.84f,.31f,.56f,.64f,Iron);break;
                        case "T05": Pack(.72f,.94f,-.69f,.36f,.34f,1.11f,Amber,13);break;
                        case "T06": Pack(1.04f,.79f,.1f,.31f,.23f,1.53f,Paint,-6);break;
                    }
                }
            }
            public void Beacon()
            {
                Pod(Vector3.zero,new Vector3(.36f,.19f,.28f),Iron,.18f);
                Pod(Vector3.up*.1f,new Vector3(.39f,.044f,.32f),Edge);
                Face(new Vector3(0,0,.141f),.26f,.093f,Cyan);
                Face(new Vector3(0,0,-.141f),.16f,.04f,Amber,180);
            }
            public void Body(string id, Transform root)
            {
                var track = root.Find("Right track loop");
                if (!track) return;
                float x = Mathf.Abs(track.localPosition.x);
                var lower = root.Find("Lower armored hull");
                float length = lower ? lower.localScale.z : 4.6f;
                string style = ConceptSeries.HullBase(id);
                bool scout = style == "Wasp" || style == "Hornet";
                bool heavy = style == "Mammoth" || style == "Titan" || style == "Dictator";
                int panels = scout ? 3 : heavy ? 5 : 4;
                HullForm(id,x,length);
                float span = length*.82f/panels;
                float deck = id=="Titan" ? 1.32f : 1.60f;
                var upper = root.Find("Sloped upper glacis");
                if (upper) deck = upper.localPosition.y+upper.localScale.y;
                foreach (int side in Sides)
                {
                    float sx = x*side;
                    if (id != "Titan")
                    {
                        // Stepped mudguards bridge the running gear without hiding the moving belts.
                        Pod(new Vector3(sx,1.045f,0), new Vector3(.87f,.18f,length*.83f),Iron,.03f);
                        for (int k=0; k<panels; k++)
                        {
                            float z = (k-(panels-1)*.5f)*span;
                            float height = (heavy ? .44f:.36f)+(k==panels-1 ? .035f:0);
                            Pod(new Vector3(sx,1.05f+height*.5f,z),new Vector3(.87f,height,span-.034f),Paint,.13f);
                            float outer = sx+side*.45f;
                            float y = heavy ? 1.1f : 1.17f;
                            Pod(new Vector3(outer,y,z),new Vector3(.075f,heavy ? .53f:.39f,span-.04f),Iron,.05f);
                            Face(new Vector3(outer+side*.041f,y,z),span-.075f,heavy ? .48f:.35f,k==0?Grille:Hatch,side*90);
                            if (k==0 || k==panels-1)
                                Face(new Vector3(sx,1.054f+height,z),.48f,span*.58f,k==0?Grille:Hatch,0,-90);
                            foreach (int end in Sides)
                                Pod(new Vector3(sx+side*.31f,1.066f+height,z+span*.29f*end),new Vector3(.065f,.034f,.065f),Edge);
                        }
                        // Angled leading edge with a slim, inset marker.
                        Pod(new Vector3(sx,1.22f,length*.417f),new Vector3(.81f,.19f,.68f),Paint,.12f,0,25);
                        Pod(new Vector3(sx,1.087f,length*.474f),new Vector3(.56f,.125f,.15f),Iron);
                        Face(new Vector3(sx,1.09f,length*.474f+.078f),.38f,.041f,Amber);
                    }
                    // Recessed rear cooling pack, louvres and tow clevis on the chase-camera side.
                    float bumper=-length*.501f;
                    float pin=side*x*.74f;
                    Pod(new Vector3(pin,.77f,bumper+.075f),new Vector3(.43f,.36f,.22f),Iron);
                    for(int i=0;i<4;i++)
                        Pod(new Vector3(pin,.65f+i*.073f,bumper-.05f),new Vector3(.38f,.025f,.087f),Edge,.04f,0,-18);
                    float lug=side*x*.39f;
                    foreach(int edge in Sides)
                        Pod(new Vector3(lug+edge*.11f,.54f,bumper+.02f),new Vector3(.055f,.16f,.31f),Iron);
                    Pod(new Vector3(lug,.54f,bumper-.11f),new Vector3(.32f,.075f,.08f),Edge);
                    float rear = -length*.46f;
                    Pod(new Vector3(sx,1.156f,rear),new Vector3(.77f,.34f,.38f),Iron,.08f,0,-16);
                    Face(new Vector3(sx,1.147f,rear-.207f),.56f,.165f,Grille,180);
                    Face(new Vector3(sx,1.26f,rear-.209f),.41f,.045f,Tail,180);
                    // Facing the player in chase view.
                    float rearX = side*x*.48f;
                    Pod(new Vector3(rearX,deck-.14f,-length*.432f),new Vector3(.6f,.27f,.34f),Iron);
                    Face(new Vector3(rearX,deck-.142f,-length*.432f-.173f),.52f,.19f,Grille,180);
                    if (id != "Titan")
                    {
                        float noseZ = length*.316f;
                        Pod(new Vector3(side*.57f,deck+.023f,noseZ),new Vector3(.43f,.063f,.51f),Iron);
                        Face(new Vector3(side*.57f,deck+.057f,noseZ),.345f,.435f,Hatch,0,-90);
                    }
                }
                if (id != "Titan")
                {
                    // Narrow center spine on the light chassis and a broad cast brow on the heavy series.
                    float width = scout ? .42f : heavy ? 1.1f : .72f;
                    Pod(new Vector3(0,deck-.068f,length*.396f),new Vector3(width,.14f,.72f),Paint,.12f,0,33);
                    Pod(new Vector3(0,deck-.014f,length*.404f),new Vector3(.12f,.04f,.62f),Amber,0,0,33);
                }
            }

            public void Tower(string id, Transform root)
            {
                RoofForm(id);
                bool flagship = id=="Smoky";
                Transform main = root.Find("Wedge turret");
                if (!flagship && !main) return;
                var style = ConceptSeries.WeaponBase(id);
                bool twin = style == "Twins";
                bool longCase = style=="Railgun";
                bool hot = style=="Firebird" || style=="M65 Vulcan";
                float radius = flagship ? 1.23f : Mathf.Max(.98f,main.localScale.x*.5f);
                float roof = flagship ? .81f : main.localPosition.y+main.localScale.y;
                float rear = flagship ? -1.1f : main.localPosition.z-main.localScale.z*.5f;
                foreach (int side in Sides)
                {
                    // Armoured cable channel and removable end caps, clear of the sliding gun.
                    float railX=side*radius*.64f;
                    Pod(new Vector3(railX,.53f,rear-.055f),new Vector3(.31f,.28f,.22f),Iron,.12f);
                    for(int n=-1;n<=1;n++)
                        Pod(new Vector3(railX+n*.085f,.53f,rear-.18f),new Vector3(.045f,.19f,.055f),Edge,.1f);
                    // Faceted shoulders with separate recessed access plates.
                    float x = side*radius;
                    float z = longCase ? -.24f : twin ? .02f : -.12f;
                    float depth = longCase ? 1.56f : hot ? 1.3f : 1.14f;
                    float y = flagship ? .51f : .49f;
                    Pod(new Vector3(x*.93f,y,z),new Vector3(.52f,.47f,depth),Iron,.21f);
                    Pod(new Vector3(x*.93f,y+.068f,z),new Vector3(.55f,.47f,depth-.035f),Paint,.29f);
                    float cover = x*.93f+side*.271f;
                    Face(new Vector3(cover,y+.026f,z-.048f),depth*.58f,.32f,hot?Grille:Hatch,side*90);
                    for (int i=0;i<(twin?2:1);i++)
                        Face(new Vector3(cover+side*.002f,y+.012f,z+depth*.32f+.075f*i),.064f,.28f,Amber,side*90,0,-side*18);
                    Pod(new Vector3(x*.87f,y+.265f,z+depth*.314f),new Vector3(.36f,.175f,.34f),Iron,.21f);
                    Face(new Vector3(x*.87f,y+.261f,z+depth*.314f+.172f),.22f,.073f,Cyan);
                    Pod(new Vector3(side*.47f,roof-.16f,rear+.015f),new Vector3(.62f,.39f,.4f),Iron,.14f);
                    Face(new Vector3(side*.47f,roof-.18f,rear-.192f),.51f,.29f,Grille,180);
                    Face(new Vector3(side*.47f,roof-.004f,rear-.193f),.34f,.033f,hot?Amber:Cyan,180);
                }
                // The raised observation unit follows the turret independently of the hull.
                float offset = twin ? 0 : -.32f;
                float lift = Mathf.Max(.93f,roof+.12f);
                Pod(new Vector3(offset,lift-.084f,-.31f),new Vector3(.79f,.28f,.66f),Iron,.13f);
                Pod(new Vector3(offset,lift+.061f,-.31f),new Vector3(.65f,.115f,.55f),Paint,.14f);
                float lens = longCase ? .49f : twin ? .66f : .39f;
                Pod(new Vector3(offset,lift+.19f,-.29f),new Vector3(lens+.14f,.24f,.38f),Iron,.14f);
                Face(new Vector3(offset,lift+.19f,-.095f),lens,.113f,Cyan);
                Pod(new Vector3(offset,lift+.32f,-.278f),new Vector3(lens+.17f,.053f,.47f),Paint);
                Face(new Vector3(offset,lift+.348f,-.278f),lens*.75f,.26f,Grille,0,-90);
                if (!twin)
                {
                    Pod(new Vector3(.458f,roof+.023f,-.28f),new Vector3(.47f,.102f,.55f),Edge,.19f);
                    Face(new Vector3(.458f,roof+.078f,-.28f),.36f,.43f,Hatch,0,-90);
                }
            }

            public Mesh Finish(string id)
            {
                if (vertices.Count == 0) return null;
                var mesh = new Mesh { name = "Boreal " + id, hideFlags = HideFlags.HideAndDontSave };
                mesh.SetVertices(vertices);
                mesh.SetUVs(0,uv);
                mesh.SetTriangles(indices,0);
                mesh.RecalculateNormals();
                mesh.RecalculateBounds();
                mesh.UploadMeshData(true);
                return mesh;
            }
        }
    }
}
