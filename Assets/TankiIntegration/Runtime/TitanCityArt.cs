using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace TankiIntegration
{
    public sealed partial class TitanCity
    {
        // 1 road + 4 blocks + 4 horizon strips. No renderer per window or per house.
        sealed class Batch
        {
            public readonly List<Vector3> points=new List<Vector3>(4096);
            public readonly List<Color32> colors=new List<Color32>(4096);
            public readonly List<int> triangles=new List<int>(6144);
            public void Quad(Vector3 a,Vector3 b,Vector3 c,Vector3 d,Color32 tint)
            {
                int n=points.Count;
                points.Add(a); points.Add(b); points.Add(c); points.Add(d);
                for(int i=0;i<4;i++)colors.Add(tint);
                triangles.Add(n); triangles.Add(n+1); triangles.Add(n+2);
                triangles.Add(n); triangles.Add(n+2); triangles.Add(n+3);
            }
            public void Panel(Vector3 p,Vector3 across,Vector3 up,Color32 tint)
            {
                var u=across*.5f;
                var v=up*.5f;
                Quad(p-u-v,p+u-v,p+u+v,p-u+v,tint);
            }
            public void Box(Vector3 p,Vector3 size,Color32 tint)
            {
                var x=Vector3.right*size.x;
                var y=Vector3.up*size.y;
                var z=Vector3.forward*size.z;
                Panel(p+.5f*z,x,y,tint);
                Panel(p-.5f*z,-x,y,tint);
                Panel(p+.5f*x,-z,y,tint);
                Panel(p-.5f*x,z,y,tint);
                Panel(p+.5f*y,x,-z,tint);
                Panel(p-.5f*y,x,z,tint);
            }
        }

        void Flush(Batch batch,string label)
        {
            var obj=new GameObject(label);
            obj.transform.SetParent(transform,false);
            var mesh=new Mesh{name=label};
            owned.Add(mesh);
            mesh.SetVertices(batch.points);
            if(finish.shader.name=="Sprites/Default"){
                for(int i=0;i<batch.colors.Count;i++){
                    var c=batch.colors[i];
                    c.a=255;batch.colors[i]=c;
                }
            }
            mesh.SetColors(batch.colors);
            mesh.SetTriangles(batch.triangles,0);
            mesh.RecalculateNormals();
            mesh.UploadMeshData(true);
            obj.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=obj.AddComponent<MeshRenderer>();
            r.shadowCastingMode=ShadowCastingMode.Off;
            r.receiveShadows=false;
            r.lightProbeUsage=LightProbeUsage.Off;
            r.reflectionProbeUsage=ReflectionProbeUsage.Off;
            r.sharedMaterial=finish;
        }

        // A one-time projected silhouette of every solid, including the two
        // elevations of the walkways. R: direct light. G: contact. B: grain.
        Texture2D ShadowPlan(Block[] plan)
        {
            const int n=256;
            var map=new Texture2D(n,n,TextureFormat.RGBA32,true,true);
            map.name="Oblique city shadows";
            var pixels=new Color32[n*n];
            for(int i=0;i<pixels.Length;i++)pixels[i]=new Color32(255,255,(byte)rng.Next(256),255);
            const float dx=-.574f,dz=.819f;
            foreach(var b in plan){
                float hx=b.w*.5f,hz=b.d*.5f,top=b.bottom+b.h;
                int x0=Mathf.Max(0,Mathf.FloorToInt((b.x-hx+top*dx-2)*2+128));
                int x1=Mathf.Min(255,Mathf.CeilToInt((b.x+hx+2)*2+128));
                int z0=Mathf.Max(0,Mathf.FloorToInt((b.z-hz-2)*2+128));
                int z1=Mathf.Min(255,Mathf.CeilToInt((b.z+hz+top*dz+2)*2+128));
                for(int j=z0;j<=z1;j++)for(int i=x0;i<=x1;i++){
                    float x=(i-127.5f)*.5f-b.x,z=(j-127.5f)*.5f-b.z;
                    float entry=Mathf.Max(b.bottom,Mathf.Max((x+hx)/dx,(z-hz)/dz));
                    float exit=Mathf.Min(top,Mathf.Min((x-hx)/dx,(z+hz)/dz));
                    int index=j*n+i;
                    if(entry<exit)pixels[index].r=0;
                    if(b.bottom!=0)continue;
                    float ox=Mathf.Max(0,Mathf.Abs(x)-hx),oz=Mathf.Max(0,Mathf.Abs(z)-hz);
                    pixels[index].g=(byte)Mathf.Min(pixels[index].g,Mathf.Sqrt(ox*ox+oz*oz)*139);
                }
            }
            map.SetPixels32(pixels);
            map.Apply(true,true);
            return map;
        }

        void Road(Batch g)
        {
            var paint=C(azure?0xb7d4ea:0xf6e3bc);
            void Stripe(float x,float z,float w,float d,Color32 color,float y=.018f)
                =>g.Panel(V(x,y,z),V(w,0,0),V(0,0,-d),color);

            Stripe(0,0,122,98,C(azure?0x40495e:0x585d65),0);
            // Wide arterial roads, pedestrian crossings, and yellow box junctions.
            for(int side=-1;side<=1;side+=2){
                float lane=azure?33.5f:32f;
                for(int outer=-1;outer<=1;outer+=2){
                    float edge=lane*side+outer*4.5f;
                    Stripe(edge,0,.13f,94,paint);
                    if(side<0){
                        Stripe(0,outer*4.25f,117,.12f,paint,.024f);
                        Stripe(0,outer*35,116,.12f,trim);
                    }
                    for(int k=-3;k<=3;k++){
                        Stripe(lane*side+k,outer*7,.48f,2.65f,paint);
                        if(side<0)Stripe(outer*7,k,2.65f,.48f,paint);
                    }
                }
                for(int k=10;k<44;k+=5){
                    Stripe(0,k*side,.155f,2.3f,paint);
                    Stripe(lane*side,k,.14f,2,paint);
                    Stripe(lane*side,-k,.14f,2,paint);
                }
                for(int x=13;x<=53;x+=5)Stripe(x*side,0,2.2f,.14f,paint);
                for(int x=-45;x<=45;x+=15){
                    float z=side*42;
                    Stripe(x,z,7,.18f,accent);
                    for(int t=-1;t<=1;t+=2)
                        g.Panel(V(x+t*.57f,.022f,z+1.4f*side),V(1.26f,0,.95f*t*side),V(0,0,-.48f),paint);
                }
                for(int j=-46;j<=46;j+=4){
                    Stripe(side*57,j,.28f,2.5f,accent);
                    Stripe(j,side*46,2.5f,.28f,accent);
                }
            }
        }

        void Shelter(Batch g,Block b)
        {
            g.Box(b.Centre,b.Size,dark);
            g.Box(V(b.x,b.h-.28f,b.z),V(b.w+.08f,.34f,b.d+.08f),concrete);
            for(int side=0;side<4;side++){
                var n=Direction(side);
                float w=side%2==0?b.w:b.d;
                var u=Vector3.Cross(Vector3.up,n);
                var p=b.Centre+n*((side%2==0?b.d:b.w)*.5f+.018f);
                int panels=Mathf.Max(1,(int)(w/2.3f));
                for(int i=0;i<panels;i++){
                    var mid=p+u*((i+.5f)/panels-.5f)*w;
                    g.Panel(mid,u*(w/panels-.1f),Vector3.up*(b.h-.99f),trim);
                    g.Panel(mid+n*.026f+Vector3.up*(b.h*.5f-.7f),u*(w/panels-.17f),Vector3.up*.21f,accent);
                    if(i%2==0)g.Panel(mid+n*.026f-Vector3.up*.25f,u*.7f,Vector3.up*.12f,windowLight);
                }
            }
        }

        static Vector3 Direction(int face) =>
            face==0 ? Vector3.forward : face==1 ? Vector3.right : face==2 ? Vector3.back : Vector3.left;

        void Bridge(Batch g,Block b)
        {
            g.Box(b.Centre,b.Size,glass);
            bool along=b.w>b.d;
            var u=along?Vector3.right:Vector3.back;
            var n=Vector3.Cross(u,Vector3.up);
            float width=along?b.w:b.d,depth=along?b.d:b.w;
            for(int k=-1;k<=1;k+=2){
                var edge=b.Centre+n*(k*(depth*.5f+.055f));
                for(int l=-1;l<=1;l+=2){
                    var rail=edge+Vector3.up*(l*(b.h*.5f-.24f));
                    g.Box(rail,along?V(width,.46f,.23f):V(.23f,.46f,width),trim);
                    g.Panel(rail+n*(k*.14f),u*(k*width),Vector3.up*.12f,l<0?windowLight:accent);
                }
                int count=(int)(width/2.6f);
                for(int j=0;j<count;j++){
                    float step=width/count;
                    var p=edge+u*((j+.5f)*step-width*.5f);
                    g.Panel(p-n*.025f*k,u*(k*(step-.08f)),Vector3.up*(b.h-1.15f),
                            j%3==0?windowLight:C(azure?0x4296bc:0x5b888e,102));
                    g.Panel(p,u*(k*.28f),u*(step*((j&1)==0?1:-1))+Vector3.up*(b.h-.73f),bright);
                }
            }
            for(int i=-1;i<=1;i+=2)
                g.Panel(b.Centre-Vector3.up*(b.h*.5f+.022f)+n*i,u*(width-.2f),n*.12f,windowLight);
        }

        void Building(Batch g,Block b)
        {
            bool crown=b.h>20;
            g.Box(b.Centre,b.Size,stone);
            Vector3 baseAt=V(b.x,0,b.z);
            // Street-level arcade, vertical fluted spine, recessed glass storeys.
            for(int face=0;face<4;face++){
                var n=Direction(face);
                var u=Vector3.Cross(Vector3.up,n);
                float w=face%2==0?b.w:b.d;
                var origin=baseAt+n*(.5f*(face%2==0?b.d:b.w));
                void Paint(float x,float y,float span,float height,Color32 tint,float offset)
                    =>g.Panel(origin+n*offset+u*x+Vector3.up*y,u*span,Vector3.up*height,tint);
                void Frame(float x,float y,float span,float height,float depth,Color32 tint)
                    =>g.Box(origin+n*(depth*.5f)+u*x+Vector3.up*y,
                            face%2==0?V(span,height,depth):V(depth,height,span),tint);

                Paint(0,1.85f,w-.2f,3.7f,dark,.03f);
                Paint(0,1.7f,w-.9f,2.65f,glass,.054f);
                int bays=(int)(w/2.5f);
                for(int k=0;k<=bays;k++){
                    float x=(w-.68f)*(k/(float)bays-.5f);
                    Frame(x,1.77f,.43f,3.54f,.21f,concrete);
                    if(k<bays)Paint(x+(w-.68f)/bays*.5f,2.73f,(w-.68f)/bays-.58f,.31f,
                                      k%3==1?accent:windowLight,.081f);
                }
                Frame(0,3.62f,w-.1f,.37f,.38f,trim);
                Paint(0,3.58f,w-.16f,.09f,windowLight,.401f);

                int levels=Mathf.FloorToInt((b.h-4)/2.8f);
                int columns=Mathf.FloorToInt((w-1)/1.72f);
                float pitch=(b.h-4.3f)/levels;
                for(int row=0;row<levels;row++){
                    float y=4+(row+.5f)*pitch;
                    Paint(0,y,w-1,pitch*.78f,dark,.034f);
                    for(int col=0;col<columns;col++){
                        float x=((col+.5f)/columns-.5f)*(w-1);
                        float span=(w-1)/columns-.12f;
                        bool lit=rng.Next(azure?4:9)==0;
                        var reflection=Color32.Lerp(glass,C(azure?0x5687ab:0x7ebac1),.12f+.55f*row/levels);
                        Paint(x,y,span,pitch*.68f,lit?C(azure?0xffb478:0xffda9b,186):reflection,.071f);
                        Paint(x,y+pitch*.21f,span,.105f,lit?bright:glass,.094f);
                    }
                    if((row&1)==0)Frame(0,y-pitch*.44f,w-.1f,.14f,.25f,bright);
                }
                float axis=(face%2==0?1:-1)*w*.295f;
                Frame(axis,(b.h+4)*.5f,.86f,b.h-4,.31f,trim);
                Paint(axis,(b.h+4.15f)*.5f,.23f,b.h-4.3f,windowLight,.339f);
                if((face&1)==0){
                    // Double chevron on hanging enamel signs.
                    float px=-axis,py=b.h-4.5f;
                    Frame(px,py,2.1f,6,.35f,accent);
                    for(int j=-1;j<=1;j+=2)for(int k=-1;k<=1;k+=2)
                        g.Panel(origin+u*(px+k*.36f)+Vector3.up*(py+j*.49f)+n*.38f,
                                u*.77f+Vector3.up*(k*.58f),Vector3.up*.38f,bright);
                }
            }
            g.Box(baseAt+Vector3.up*(b.h-.22f),V(b.w+.65f,.38f,b.d+.65f),trim);
            g.Box(baseAt+Vector3.up*(b.h-.55f),V(b.w+.2f,.13f,b.d+.2f),windowLight);
            var roof=new Block(b.x,b.z,b.w*.72f,b.d*.72f,crown?3.3f:1.6f,b.h);
            Solid(roof,"Penthouse");
            g.Box(roof.Centre,roof.Size,glass);
            g.Box(roof.Centre+Vector3.up*(roof.h*.5f-.15f),V(roof.w+.43f,.27f,roof.d+.43f),bright);
            if(!crown)return;
            var mast=baseAt+Vector3.up*(b.h+3.3f);
            for(int k=-1;k<=1;k++){
                var start=mast+Vector3.right*(k*1.1f);
                float h=k==0?7:4;
                g.Box(start+Vector3.up*(h*.5f),V(.23f,h,.23f),trim);
                g.Box(start+Vector3.up*h,V(.36f,.43f,.36f),windowLight);
            }
        }

        void Outer(int face)
        {
            var g=new Batch();
            var n=Direction(face);
            var u=Vector3.Cross(n,Vector3.up);
            float distance=face%2==0?HalfDepth:HalfWidth;
            float width=face%2==0?HalfWidth*2+2:HalfDepth*2;
            var p=n*(distance+.5f);
            Vector3 Size(float w,float h,float d)=>face%2==0?V(w,h,d):V(d,h,w);
            var perimeter=new Block(p.x,p.z,face%2==0?width:1,face%2==0?1:width,2.2f);
            Solid(perimeter,"Parapet");
            g.Box(perimeter.Centre,perimeter.Size,concrete);
            g.Box(p+Vector3.up*1.87f,Size(width,.44f,1.12f),trim);
            for(int i=-6;i<=6;i++){
                var step=p+u*(width/13*i);
                g.Panel(step-n*.59f+Vector3.up*1.87f,u*(width/13-.41f),Vector3.up*.18f,
                        (i&1)==0?windowLight:accent);
            }

            // Two rings of towers beyond the perimeter, with a stepped crown and
            // split spire. Only their street-facing sides need lit office strips.
            for(int layer=0;layer<2;layer++){
                for(int i=-7;i<=7;i++){
                    var anchor=p+n*(10+layer*25+rng.Next(4))+u*(i*(11+layer*4)+layer*5);
                    bool landmark=layer==1&&Mathf.Abs(i)==3;
                    float h=landmark?58:rng.Next(8+layer*8,22+layer*24);
                    float w=rng.Next(6,12);
                    var tint=Color32.Lerp(glass,concrete,(float)rng.NextDouble()*.75f);
                    g.Box(anchor+Vector3.up*(h*.5f),Size(w,h,8),tint);
                    var faceAt=anchor-n*4.07f;
                    for(float y=3;y<h-1;y+=3){
                        g.Panel(faceAt+Vector3.up*y,u*(w-.5f),Vector3.up*1.61f,glass);
                        if(rng.Next(3)==0)g.Panel(faceAt-n*.08f+Vector3.up*y+u*(rng.Next(-1,2)*w*.29f),
                                                  u*(w*.24f),Vector3.up*.72f,windowLight);
                    }
                    g.Box(anchor+Vector3.up*(h+.6f),Size(w*.67f,1.2f,6),trim);
                    if(!landmark)continue;
                    for(int k=-1;k<=1;k+=2){
                        g.Panel(faceAt+Vector3.up*(h*.5f)+u*(k*(w*.5f-.22f)),
                                u*.34f,Vector3.up*h,windowLight);
                        g.Box(anchor+u*(k*2)+Vector3.up*(h+7),Size(.66f,14,.66f),bright);
                    }
                    g.Panel(anchor+Vector3.up*(h+11)-n*.5f,u*4.3f,Vector3.up*.5f,accent);
                }
            }
            Flush(g,"Skyline "+face);
        }
    }
}
