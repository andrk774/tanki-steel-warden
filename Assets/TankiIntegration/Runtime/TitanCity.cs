using System.Collections.Generic;
using UnityEngine;

namespace TankiIntegration
{
    // All positions are local to the arena floor. Pilots, bot routing and projectile
    // physics use the same blocks. A skywalk is solid only above its clearance.
    public sealed partial class TitanCity : MonoBehaviour
    {
        public const float HalfWidth = 60, HalfDepth = 48;

        readonly struct Block
        {
            public readonly float x, z, w, d, h, bottom;
            public Block(float x, float z, float width, float depth, float height, float bottom = 0)
            {
                this.x=x; this.z=z; w=width; d=depth; h=height; this.bottom=bottom;
            }
            public Block Opposite => new Block(-x,-z,w,d,h,bottom);
            public Vector3 Centre => new Vector3(x,bottom+h*.5f,z);
            public Vector3 Size => new Vector3(w,h,d);
        }

        // A half-turn swaps the two deployment areas, including all cover.
        static Block[] Pair(params Block[] half)
        {
            var both = new Block[half.Length*2];
            for(int i=0;i<half.Length;i++) {
                both[2*i]=half[i];
                both[2*i+1]=half[i].Opposite;
            }
            return both;
        }

        static readonly Block[] Cascade = Pair(
            new Block(14,18,12,12,19), new Block(14,-18,12,12,16),
            new Block(0,18,16,4,3,10), new Block(47,19,14,15,23),
            new Block(49,-8,10,12,13), new Block(24,0,5,8,3.6f),
            new Block(42,-28,17,3,3.7f), new Block(16,30,13,3,3),
            new Block(9,3,4,7,2.7f), new Block(38,8,7,3,2.6f));

        static readonly Block[] Azure = Pair(
            new Block(9,20,10,15,23), new Block(26,-19,11,12,18),
            new Block(-8.25f,19,24.5f,4,3.6f,11), new Block(47,12,12,12,24),
            new Block(47,-16,12,13,16), new Block(47,-1.75f,4,15.5f,3,10),
            new Block(21,4,11,8,4.2f), new Block(8,-8,6,5,3),
            new Block(35,29,14,3,3.9f), new Block(14,-31,11,3,3.2f),
            new Block(37,-4,6,3,2.5f));

        static Block[] Plan(int variant) => variant==1 ? Azure : Cascade;
        public static string Title(int variant) => variant==1 ? "Лазурная линия" : "Каскад";
        public static Vector3[] Points(int variant)
        {
            var east=new Vector3(34,0,variant==1 ? 5 : -2);
            return new[]{-east, Vector3.zero, east};
        }

        public static Vector3[] Spawns(int variant)
        {
            var spots=new Vector3[12];
            for(int i=0;i<6;i++){
                int x=(i+1)/2 * ((i&1)==1 ? -15 : 15);
                spots[i]=new Vector3(x,0,-39);
                spots[i+6]=-spots[i];
            }
            return spots;
        }

        public static bool Free(int variant, Vector3 p, float radius)
        {
            if(Mathf.Abs(p.x)+radius>HalfWidth || Mathf.Abs(p.z)+radius>HalfDepth)return false;
            foreach(var b in Plan(variant)){
                if(b.bottom>0)continue;
                float dx=Mathf.Max(0,Mathf.Abs(p.x-b.x)-b.w*.5f);
                float dz=Mathf.Max(0,Mathf.Abs(p.z-b.z)-b.d*.5f);
                if(dx*dx+dz*dz<=radius*radius)return false;
            }
            return true;
        }

        public static void Build(Transform parent, int variant)
        {
            var city=new GameObject(Title(variant)).AddComponent<TitanCity>();
            city.transform.SetParent(parent,false);
            city.Construct(variant);
        }

        readonly List<Mesh> owned=new List<Mesh>();
        Material finish;
        Texture2D apron;
        bool azure;
        Color32 stone, bright, glass, trim, accent, windowLight, dark, concrete;
        System.Random rng;

        static Color32 C(int rgb,byte luminous=0)
            => new Color32((byte)(rgb>>16),(byte)(rgb>>8),(byte)rgb,luminous);
        static Vector3 V(float x,float y,float z) => new Vector3(x,y,z);

        void Construct(int variant)
        {
            azure=variant==1;
            rng=new System.Random(azure?78061:82697);
            stone=C(azure?0x566987:0xe6c69e);
            bright=C(azure?0xb5cbed:0xfcf1d4);
            glass=C(azure?0x22365a:0x235268);
            trim=C(azure?0x374561:0x775349);
            accent=C(azure?0xfb597a:0xe46823,82);
            windowLight=C(azure?0x64f9ff:0xffdd81,242);
            dark=C(azure?0x1c263d:0x233343);
            concrete=C(azure?0x666981:0x99958b);
            var shader=Resources.Load<Shader>("TitanCity");
            if(!shader || !shader.isSupported)shader=Shader.Find("Sprites/Default");
            finish=new Material(shader){name="City · "+Title(variant)};
            var plan=Plan(variant);
            apron=ShadowPlan(plan);
            finish.SetTexture("_Apron",apron);
            finish.SetFloat("_Night",azure ? 1 : 0);

            var road=new Batch();
            Solid(new Block(0,0,122,98,2,-2),"Road");
            Road(road);
            Flush(road,"Avenues");
            var districts=new[]{new Batch(),new Batch(),new Batch(),new Batch()};
            foreach(var b in plan){
                var g=districts[(b.x>=0?1:0)+(b.z>=0?2:0)];
                if(b.bottom>0){Solid(b,"Skywalk");Bridge(g,b);}
                else if(b.h>6){Solid(b,"Tower");Building(g,b);}
                else{Solid(b,"Shelter");Shelter(g,b);}
            }
            for(int i=0;i<4;i++)Flush(districts[i],"Block "+i);
            for(int i=0;i<4;i++)Outer(i);
            Physics.SyncTransforms();
        }

        void Solid(Block b,string label)
        {
            var wall=new GameObject(label);
            wall.layer=SandboxBattle.WorldLayer;
            wall.transform.SetParent(transform,false);
            wall.transform.localPosition=b.Centre;
            wall.AddComponent<BoxCollider>().size=b.Size;
        }

        void OnDestroy()
        {
            foreach(var m in owned)if(m)Destroy(m);
            if(finish)Destroy(finish);
            if(apron)Destroy(apron);
        }
    }
}
