using System.Collections.Generic;
using UnityEngine;

namespace TankiIntegration
{
    // Rigid islands in metres. Flat normals keep the silhouette hard edged.
    // The third UV coordinate uses the existing Coachwork material palette.
    internal static class TitanForge
    {
        internal enum Piece { Walker,Heavy,Thigh,Shin,Foot,Drone,Ray,WalkerFar,HeavyFar }
        static readonly Dictionary<Piece,Mesh> cache=new Dictionary<Piece,Mesh>();
        const int Armour=0, Rubber=-3, Iron=1, Silver=2, Stripe=3, Eye=4, Brake=5;
        static Vector3 V(float x,float y,float z)=>new Vector3(x,y,z);

        sealed class Die
        {
            readonly List<Vector3> points=new List<Vector3>(),uv=new List<Vector3>();
            readonly List<int> indices=new List<int>();
            readonly Vector3[] a=new Vector3[16],b=new Vector3[16];

            void Face(Vector3 p,Vector3 q,Vector3 r,int code)
            {
                int i=points.Count;
                points.Add(p);points.Add(q);points.Add(r);
                for(int j=0;j<3;j++){indices.Add(i+j);uv.Add(V(0,0,code));}
            }
            void Loft(int count,int code)
            {
                for(int i=0;i<count;i++)
                {
                    int k=(i+1)%count;
                    Face(a[i],b[i],b[k],code);Face(a[i],b[k],a[k],code);
                    if(i>0 && i<count-1){Face(a[0],a[i],a[k],code);Face(b[0],b[k],b[i],code);}
                }
            }
            internal void Plate(int code,float x,float y,float z,float w,float h,float d,float bevel=0,float taper=1,float tilt=0)
            {
                float u=w*.5f,v=d*.5f,k=Mathf.Min(bevel,Mathf.Min(u,v)*.85f);
                int n=k==0?4:8;
                a[0]=V(-u+k,0,-v);a[1]=V(u-k,0,-v);
                if(n==4){a[2]=V(u,0,v);a[3]=V(-u,0,v);}
                else
                {
                    a[2]=V(u,0,-v+k);a[3]=V(u,0,v-k);
                    a[4]=V(u-k,0,v);a[5]=V(-u+k,0,v);
                    a[6]=V(-u,0,v-k);a[7]=V(-u,0,-v+k);
                }
                for(int j=0;j<n;j++){
                    b[j]=V(x,y+h*.5f,z+tilt)+taper*a[j];
                    a[j]+=V(x,y-h*.5f,z);
                }
                Loft(n,code);
            }
            internal void Drum(int code,float x,float y,float z,float radius,float depth,bool axle=false,int n=10)
            {
                Vector3 p=V(x,y,z),axis=axle?Vector3.right:Vector3.up;
                for(int j=0;j<n;j++){
                    float t=2*Mathf.PI*j/n;
                    Vector3 side=axle?Vector3.back:Vector3.right;
                    // Circle basis chosen so that the end cap points along axis.
                    Vector3 edge=p+radius*(side*Mathf.Cos(t)+Vector3.Cross(side,axis)*Mathf.Sin(t));
                    a[j]=edge-axis*depth*.5f;b[j]=edge+axis*depth*.5f;
                }
                Loft(n,code);
            }
            internal Mesh Bake(Piece id)
            {
                var mesh=new Mesh{name="Titan "+id,hideFlags=HideFlags.HideAndDontSave};
                mesh.SetVertices(points);mesh.SetUVs(0,uv);mesh.SetTriangles(indices,0);
                mesh.RecalculateNormals();mesh.UploadMeshData(true);
                return mesh;
            }
        }

        internal static Mesh Cast(Piece id)
        {
            if(cache.TryGetValue(id,out var mesh) && mesh)return mesh;
            var m=new Die();
            switch(id){
                case Piece.Walker:
                case Piece.WalkerFar:
                    bool near=id==Piece.Walker;
                    m.Plate(Iron,0,1.18f,-.11f,1.7f,.39f,1.27f,.2f,1.15f);
                    m.Plate(Armour,0,1.37f,.18f,2,.32f,2.05f,.4f,.92f,-.25f);
                    m.Drum(Rubber,0,1.51f,-.18f,.84f,.135f,false,14);
                    m.Plate(Iron,0,1.39f,1.12f,1.25f,.23f,.23f,.08f,.9f,-.22f);
                    m.Plate(Eye,0,1.4f,1.144f,.84f,.062f,.08f,0,1,-.09f);
                    m.Plate(Rubber,0,1.48f,-1.08f,1.28f,.52f,.46f,.12f);
                    m.Plate(Stripe,0,1.74f,-1.08f,.44f,.04f,.44f);
                    for(int s=-1;s<=1;s+=2){
                        // Paired radiator nacelles leave the gun's bearing free.
                        m.Plate(Iron,s*1.14f,1.35f,-.37f,.8f,.51f,1.84f,.16f);
                        m.Plate(Armour,s*1.26f,1.68f,-.45f,.67f,.54f,1.9f,.14f,.83f,-.25f);
                        m.Plate(Stripe,s*1.26f,1.964f,-.98f,.52f,.03f,.24f);
                        m.Plate(Rubber,s*1.26f,1.72f,-1.567f,.48f,.37f,.31f,.06f);
                        m.Plate(Eye,s*1.26f,1.67f,-1.73f,.33f,.07f,.054f);
                        if(!near){
                            m.Plate(Iron,s*.93f,.77f,-.31f,.53f,1.05f,.62f,0,1,.28f);
                            m.Plate(Armour,s*1.03f,.22f,0,.68f,.41f,1.29f,.12f,.75f);
                            continue;
                        }
                        m.Drum(Silver,s*.89f,1.17f,-.13f,.276f,.74f,true);
                        m.Drum(Rubber,s*1.318f,1.17f,-.13f,.265f,.17f,true);
                        m.Drum(Stripe,s*1.415f,1.17f,-.13f,.19f,.045f,true);
                        m.Drum(Iron,s*1.45f,1.17f,-.13f,.13f,.06f,true,6);
                        m.Plate(Stripe,s*1.24f,1.55f,.476f,.49f,.22f,.13f,0,.94f,-.102f);
                        for(int i=0;i<5;i++){
                            m.Plate(Iron,s*1.26f,1.965f,-.75f+i*.11f,.38f,.055f,.064f);
                            m.Plate(Silver,s*.326f,1.32f+i*.084f,-1.328f,.426f,.025f,.06f);
                        }
                        for(int i=0;i<2;i++)m.Plate(Brake,s*1.26f,1.77f+i*.064f,-1.73f,.3f,.028f,.045f);
                    }
                    break;
                case Piece.Thigh:
                    m.Plate(Iron,0,.51f,0,.39f,.98f,.36f,.071f,.8f);
                    m.Plate(Armour,0,.43f,.025f,.58f,.58f,.54f,.107f,.77f);
                    m.Plate(Stripe,0,.4f,.298f,.34f,.122f,.074f);
                    for(int s=-1;s<=1;s+=2){
                        m.Drum(Silver,s*.215f,.62f,-.166f,.06f,.63f,false,6);
                        m.Drum(Rubber,s*.215f,.42f,-.166f,.087f,.48f,false,6);
                    }
                    break;
                case Piece.Shin:
                    m.Drum(Iron,0,0,0,.268f,.66f,true);
                    for(int s=-1;s<=1;s+=2){
                        m.Drum(Silver,s*.34f,0,0,.18f,.06f,true);
                        m.Drum(Stripe,s*.38f,0,0,.112f,.037f,true,6);
                        m.Drum(Silver,s*.184f,.605f,-.112f,.066f,.64f,false,6);
                    }
                    m.Plate(Iron,0,.53f,.058f,.28f,.96f,.3f,.05f);
                    m.Plate(Armour,0,.34f,.065f,.554f,.49f,.526f,.09f,.78f);
                    m.Plate(Stripe,0,.467f,.069f,.506f,.066f,.477f,.077f);
                    m.Drum(Iron,0,1,0,.15f,.49f,true,8);
                    break;
                case Piece.Foot:
                    m.Plate(Rubber,0,.064f,.06f,.79f,.126f,1.32f,.128f);
                    m.Plate(Armour,0,.165f,.053f,.74f,.15f,1.23f,.14f,.61f,-.118f);
                    for(int s=-1;s<=1;s+=2){
                        m.Plate(Silver,s*.21f,.134f,.588f,.236f,.146f,.303f,.052f,.7f,-.079f);
                        m.Plate(Stripe,s*.206f,.146f,-.536f,.163f,.071f,.07f);
                    }
                    break;
                case Piece.Heavy:
                case Piece.HeavyFar:
                    m.Plate(Iron,0,.81f,2.12f,2.83f,.46f,.54f,.18f,.9f,-.255f);
                    m.Plate(Armour,0,.79f,-2.2f,2.64f,.46f,.41f,.155f,.94f,.09f);
                    m.Plate(Rubber,0,1.15f,-1.751f,1.75f,.432f,1.03f,.14f);
                    for(int s=-1;s<=1;s+=2){
                        float x=s*1.59f;
                        m.Plate(Iron,x,.949f,0,.246f,.7f,3.85f,.1f);
                        m.Plate(Armour,s*1.227f,1.255f,-1.605f,.8f,.46f,1.18f,.12f,.92f);
                        m.Plate(Armour,s*1.226f,1.231f,1.558f,.82f,.4f,1.33f,.15f,.9f,-.12f);
                        m.Plate(Eye,s*1.216f,1.15f,2.224f,.414f,.089f,.114f);
                        m.Plate(Brake,s*1.19f,1.118f,-2.208f,.48f,.087f,.16f);
                        if(id==Piece.HeavyFar)continue;
                        for(int j=0;j<5;j++){
                            float z=(j-2)*.753f;
                            m.Plate(Armour,s*1.675f,.932f,z,.21f,.624f,.702f,.052f,.95f,-.094f);
                            m.Plate(Stripe,s*1.795f,.836f,z-.029f,.048f,.084f,.633f);
                            m.Plate(Silver,s*1.796f,1.152f,z-.031f,.046f,.055f,.257f);
                        }
                        m.Plate(Stripe,s*1.24f,1.492f,-1.735f,.655f,.028f,.215f);
                        m.Plate(Stripe,s*1.24f,1.445f,1.587f,.674f,.035f,.147f);
                        m.Drum(Iron,s*.85f,1.344f,-1.996f,.174f,.456f);
                        m.Drum(Silver,s*.85f,1.556f,-1.996f,.185f,.059f);
                        m.Drum(Rubber,s*.85f,1.58f,-1.996f,.131f,.042f);
                    }
                    for(int i=0;i<8;i++)m.Plate(Silver,0,1.397f,-2.126f+i*.105f,1.217f,.053f,.053f,0,1,-.026f);
                    for(int i=0;i<5;i++)m.Plate(Iron,0,.68f+i*.072f,-2.42f,1.67f,.04f,.058f);
                    break;
                case Piece.Drone:
                    m.Plate(Iron,0,0,0,.447f,.241f,.761f,.084f,.78f);
                    m.Plate(Armour,0,.096f,0,.53f,.145f,.75f,.117f,.72f,-.05f);
                    m.Plate(Eye,0,.013f,-.365f,.205f,.086f,.091f);
                    m.Plate(Eye,0,-.014f,.363f,.247f,.078f,.087f);
                    m.Plate(Stripe,0,.175f,-.054f,.3f,.02f,.076f);
                    m.Plate(Stripe,0,.176f,-.054f,.076f,.02f,.3f);
                    for(int s=-1;s<=1;s+=2){
                        m.Plate(Silver,s*.307f,.023f,0,.24f,.071f,.327f);
                        m.Drum(Eye,s*.49f,-.052f,0,.239f,.093f);
                        m.Drum(Armour,s*.49f,.024f,0,.27f,.114f);
                        m.Drum(Rubber,s*.49f,.084f,0,.218f,.015f);
                        m.Drum(Silver,s*.49f,.106f,0,.081f,.051f,false,6);
                        m.Plate(Stripe,s*.486f,.066f,-.314f,.072f,.198f,.207f,0,.85f,-.114f);
                    }
                    break;
                case Piece.Ray:m.Drum(Eye,0,.5f,0,.018f,1,false,5);break;
            }
            return cache[id]=m.Bake(id);
        }
    }
}
