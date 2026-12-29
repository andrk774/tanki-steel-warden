using System.Collections.Generic;
using UnityEngine;

namespace TankiIntegration
{
    // Rigid islands in metres. Flat normals keep the silhouette hard edged.
    // The third UV coordinate indexes the shared armour palette.
    internal static class TitanForge
    {
        internal enum Piece
        {
            Walker,Heavy,Thigh,Shin,Foot,Drone,Ray,WalkerFar,HeavyFar,Crown,CrownFar,TurretFar,
            CrownGun,CrownWreck,CrownGunWreck,CrownFarWreck,WalkerBreach,WalkerFarBreach,
            ExposedShin,Strut,Jack
        }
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
            internal void Plate(int code,float x,float y,float z,float w,float h,float d,float bevel=0,float taper=1,float tilt=0,float lean=0)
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
                    b[j]=V(x+lean,y+h*.5f,z+tilt)+taper*a[j];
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
            // A concentric stepped annulus along Z, also used for the optical iris.
            // r0 > r1 winds towards the camera at -Z. Invert radii to face +Z.
            internal void Rim(int code,float x,float y,float z0,float r0,float z1,float r1,int count=10)
            {
                for(int j=0;j<count;j++){
                    float t=(j+.5f)*2*Mathf.PI/count;
                    float c=Mathf.Cos(t),s=Mathf.Sin(t);
                    a[j]=V(x+c*r0,y+s*r0,z0);
                    b[j]=V(x+c*r1,y+s*r1,z1);
                }
                for(int j=0;j<count;j++){
                    int k=(j+1)%count;
                    if(r0>0)Face(a[j],b[j],a[k],code);
                    if(r1>0)Face(b[j],b[k],a[k],code);
                }
            }

            // Small armour decals on the rear and roof use two triangles each.
            internal void Tab(int code,float x,float y,float z,float width,float height,float slant=0,bool roof=false)
            {
                Vector3 origin=V(x,y,z),u=V(width*.5f,0,0);
                Vector3 v=(roof?V(slant,0,height):V(slant,height,0))*.5f;
                Face(origin-u-v,origin-u+v,origin+u+v,code);
                Face(origin-u-v,origin+u+v,origin+u-v,code);
            }

            internal Mesh Bake(Piece id)
            {
                var mesh=new Mesh{name="Titan "+id,hideFlags=HideFlags.HideAndDontSave};
                mesh.SetVertices(points);mesh.SetUVs(0,uv);mesh.SetTriangles(indices,0);
                mesh.RecalculateNormals();mesh.UploadMeshData(true);
                return mesh;
            }
        }

        // Rotates about the original gun pivot. The centre below the optical bridge
        // stays clear past z=.55, for the pitch and recoil of all fitted weapons.
        static void Citadel(Die m,bool near)
        {
            // Counterweight, armoured spine and a brow over the rangefinder.
            m.Plate(Iron,0,.51f,-.29f,1.71f,1.03f,1.67f,.26f,.92f,-.08f);
            m.Plate(Armour,0,1.11f,-.006f,1.38f,.58f,1.86f,.22f,.79f,-.18f);
            m.Plate(Rubber,0,1.144f,.735f,1.03f,.394f,.428f,.128f,.93f,-.054f);
            m.Plate(Armour,0,1.43f,.25f,1.34f,.252f,1.38f,.18f,.78f,-.21f);
            m.Plate(Eye,0,1.167f,.949f,.801f,.076f,.043f);
            m.Plate(Armour,0,.672f,-1.073f,1.18f,.973f,.523f,.092f,.868f,-.06f);
            m.Plate(Rubber,0,.718f,-1.374f,.742f,.57f,.12f);
            m.Plate(Eye,0,.954f,-1.444f,.573f,.071f,.031f);
            for(int s=-1;s<=1;s+=2){
                // Each shoulder forms a swept wedge with a negative space beside
                // the centre sensor. The dark lower bell joins the turret race.
                m.Plate(Iron,s*.978f,.513f,-.127f,.576f,.91f,1.611f,near?.098f:0,.92f,-.01f,s*.123f);
                m.Plate(Armour,s*1.147f,.951f,-.194f,.75f,.826f,2.013f,.174f,.82f,-.33f,s*.14f);
                m.Plate(Stripe,s*1.256f,1.371f,-.688f,.506f,.02f,.243f);
                m.Plate(Armour,s*.985f,1.278f,-.986f,.396f,.674f,.674f,near?.08f:0,.69f,-.135f,s*.061f);
                float x=s*1.154f;
                m.Plate(Iron,x,.653f,-1.128f,.72f,.869f,.499f,near?.108f:0);
                if(!near){
                    m.Rim(Eye,x,.656f,-1.401f,.228f,-1.401f,.108f,7);
                    continue;
                }
                // Two stepped exhausts with recessed light rings and hubs. Hull
                // colour continues around the sides, capping the exposed ducts.
                m.Rim(Iron,x,.656f,-1.365f,.356f,-1.502f,.334f,12);
                m.Rim(Silver,x,.656f,-1.502f,.334f,-1.52f,.289f,12);
                m.Rim(Rubber,x,.656f,-1.52f,.289f,-1.41f,.248f,12);
                m.Rim(Eye,x,.656f,-1.41f,.248f,-1.413f,.193f,12);
                m.Rim(Iron,x,.656f,-1.413f,.193f,-1.48f,.112f,12);
                m.Rim(Silver,x,.656f,-1.48f,.112f,-1.482f,.078f,8);
                m.Rim(Rubber,x,.656f,-1.482f,.078f,-1.486f,0,8);
                m.Plate(Brake,x,.313f,-1.393f,.347f,.046f,.044f);
                // Faceted forearm guards either side of the barrel.
                m.Plate(Armour,s*.832f,.523f,.49f,.49f,.736f,.833f,.12f,.72f,-.132f,s*.062f);
                m.Plate(Rubber,s*.835f,.401f,.849f,.306f,.318f,.163f,.047f,.89f,-.113f);
                m.Plate(Eye,s*.835f,.38f,.891f,.202f,.066f,.049f,0,1,-.025f);
                m.Drum(Iron,s*1.519f,.86f,-.055f,.307f,.145f,true,10);
                m.Drum(Silver,s*1.593f,.86f,-.055f,.215f,.04f,true,10);
                m.Drum(Stripe,s*1.615f,.86f,-.055f,.15f,.03f,true,8);
                m.Drum(Rubber,s*1.631f,.86f,-.055f,.086f,.017f,true,6);
                // Heat exchangers, low running lights and angled antenna rails.
                m.Plate(Rubber,s*1.286f,1.375f,-.17f,.334f,.035f,.581f);
                for(int j=0;j<5;j++)m.Plate(Silver,s*1.286f,1.412f,-.397f+j*.107f,.298f,.041f,.045f,0,1,-.018f);
                m.Plate(Stripe,s*1.018f,1.424f,-1.348f,.241f,.09f,.084f,0,1,-.01f);
                m.Plate(Rubber,s*1.047f,1.644f,-1.145f,.153f,.14f,.178f,.035f,.85f);
                float h=s<0?.316f:.195f;
                m.Plate(Silver,s*1.047f,1.7f+h*.5f,-1.145f,.036f,h,.041f,0,.76f,-.093f,s*.071f);
                m.Plate(Brake,s*1.118f,1.704f+h,-1.238f,.047f,.047f,.047f);
                for(int j=0;j<3;j++)m.Tab(Stripe,s*(.78f+j*.088f),.939f,-1.382f,.054f,.112f,.047f*s);
                m.Plate(Iron,s*.595f,1.236f,-.78f,.126f,.579f,.31f,0,.85f,-.112f);
                m.Plate(Silver,s*.595f,1.5f,-.88f,.117f,.044f,.216f);
            }
            if(!near)return;
            m.Rim(Iron,0,1.165f,1.051f,.226f,.92f,.253f,12);
            m.Rim(Silver,0,1.165f,1.065f,.192f,1.051f,.226f,12);
            m.Rim(Rubber,0,1.165f,1.04f,.133f,1.065f,.192f,12);
            m.Rim(Eye,0,1.165f,1.08f,0,1.04f,.133f,12);
            m.Drum(Iron,0,1.565f,-.149f,.289f,.055f,false,12);
            m.Drum(Silver,0,1.596f,-.149f,.202f,.03f,false,10);
            m.Drum(Armour,0,1.611f,-.149f,.164f,.021f,false,8);
            m.Plate(Rubber,0,1.239f,-1.014f,.793f,.246f,.287f,.054f,.884f,.103f);
            m.Plate(Stripe,0,1.29f,-1.15f,.584f,.064f,.105f,0,1,.024f);
            for(int i=0;i<4;i++){
                m.Plate(Silver,0,.504f+.104f*i,-1.45f,.634f,.047f,.092f,0,1,.028f);
                m.Tab(Stripe,-.192f+i*.125f,1.558f,.248f,.078f,.251f,.126f,true);
            }
            for(int s=-1;s<=1;s+=2){
                m.Plate(Iron,s*.448f,.626f,-1.329f,.092f,.743f,.129f,0,.88f,-.041f);
                m.Plate(Silver,s*.448f,.543f,-1.407f,.048f,.39f,.037f,0,1,-.022f);
                m.Tab(Stripe,s*.192f,.318f,-1.366f,.143f,.146f,-s*.147f);
            }
        }

        // Four cells per shoulder. The launch and modelling code share these centres:
        // odd shots use starboard, changing row after each pair.
        internal static Vector3 Port(int index)
        {
            float side=(index&1)==0?-1:1;
            return V(side*(1.65f+((index&4)==0?-.178f:.178f)),
                     1.565f+((index&2)==0?.172f:-.172f),.967f);
        }

        static void Battery(Die m,bool near,bool broken)
        {
            for(int s=-1;s<=1;s+=2){
                float x=s*1.65f;
                // Lower saddle remains when the cell bank shears away.
                m.Plate(Iron,s*1.483f,1.129f,-.137f,.728f,.26f,1.365f,near?.1f:0,1,0,s*.139f);
                if(broken){
                    m.Plate(Rubber,x,1.302f,-.138f,.672f,.168f,1.211f,0,.79f);
                    m.Plate(Brake,x,1.376f,-.568f,.303f,.075f,.22f);
                    if(near){
                        for(int j=-1;j<=1;j+=2){
                            m.Plate(Silver,x+j*.247f,1.421f,-.142f,.062f,.103f,.88f,0,.83f,.096f,s*.046f);
                            m.Plate(Iron,x+j*.164f,1.49f,.482f,.22f,j>0?.47f:.321f,.155f,0,.43f,-.147f,j*.059f);
                        }
                        for(int j=0;j<3;j++)m.Plate(Brake,x,1.39f,-.25f+.171f*j,.319f,.034f,.049f);
                    }
                    continue;
                }
                m.Plate(Armour,x,1.566f,-.119f,.924f,.851f,1.984f,near?.131f:0,.905f,-.175f);
                m.Plate(Stripe,x,1.994f,-.692f,.797f,.045f,.214f);
                m.Plate(Rubber,x,1.557f,.823f,.849f,.827f,.165f,0,.956f);
                if(!near){
                    m.Plate(Eye,x,1.572f,-1.227f,.447f,.117f,.119f);
                    continue;
                }
                // Ceramic outer cheek, a roof service hatch and a ribbed rear plenum.
                m.Plate(Iron,x+s*.456f,1.582f,-.161f,.106f,.427f,1.302f,.026f,.913f,-.203f);
                m.Plate(Stripe,x+s*.508f,1.59f,-.491f,.057f,.401f,.195f,0,.86f,-.186f);
                m.Plate(Iron,x,2.017f,-.015f,.679f,.096f,.921f,.096f,.845f,-.097f);
                m.Plate(Armour,x,2.084f,-.056f,.527f,.065f,.762f,.069f,.936f);
                for(int j=0;j<3;j++)m.Tab(Stripe,x+j*.135f-.134f,2.118f,-.079f,.071f,.365f,s*.102f,true);
                m.Plate(Iron,x,1.575f,-1.185f,.798f,.744f,.257f,.057f,.843f,-.161f);
                m.Plate(Rubber,x,1.57f,-1.347f,.632f,.422f,.155f,0,.912f,-.078f);
                m.Plate(Eye,x,1.838f,-1.426f,.482f,.062f,.072f);
                for(int j=0;j<3;j++)m.Plate(Silver,x,1.438f+j*.132f,-1.445f-j*.025f,.549f,.045f,.102f,0,.972f,.049f);
                for(int j=0;j<2;j++){
                    float z=j*.906f-.555f;
                    m.Plate(Silver,x+s*.472f,1.278f,z,.086f,.179f,.136f,.019f);
                }
            }
            if(!near||broken)return;
            for(int i=0;i<8;i++){
                var p=Port(i);
                // Distinct annuli facing +Z, with a dark well around the launch cap.
                m.Rim(Iron,p.x,p.y,.9f,.165f,.957f,.165f,8);
                m.Rim(Silver,p.x,p.y,.957f,.117f,.957f,.166f,8);
                m.Rim(Rubber,p.x,p.y,.957f,.071f,.957f,.117f,8);
                m.Rim(Stripe,p.x,p.y,.965f,0,.957f,.071f,8);
            }
        }

        static void Gun(Die m,bool near)
        {
            m.Plate(Iron,0,.5f,1.65f,.206f,.209f,2.703f);
            m.Plate(Armour,0,.5f,1.119f,.38f,.383f,.83f);
            m.Plate(Silver,0,.5f,2.803f,.242f,.239f,.358f);
            if(!near)return;
            m.Plate(Rubber,0,.488f,1.11f,.416f,.427f,.623f,.036f,.94f,-.044f);
            m.Plate(Armour,0,.605f,1.176f,.431f,.323f,.677f,.052f,.844f,-.111f);
            for(int i=0;i<4;i++)m.Plate(Iron,0,.5f,1.58f+i*.097f,.31f,.312f,.052f,.022f);
            m.Plate(Stripe,0,.502f,2.507f,.253f,.247f,.128f);
            m.Plate(Iron,0,.5f,2.84f,.341f,.336f,.35f,.048f,.918f,-.042f);
            m.Rim(Silver,0,.5f,3.025f,.109f,3.025f,.148f);
            m.Rim(Rubber,0,.5f,3.025f,0,3.025f,.11f);
            for(int s=-1;s<=1;s+=2)m.Plate(Eye,s*.169f,.5f,2.846f,.031f,.062f,.168f);
        }

        internal static Mesh Cast(Piece id)
        {
            if(cache.TryGetValue(id,out var mesh) && mesh)return mesh;
            var m=new Die();
            switch(id){
                case Piece.TurretFar:
                    m.Plate(Armour,0,.41f,-.15f,1.766f,.887f,2.08f,.298f,.747f,-.149f);
                    m.Plate(Iron,0,.837f,-.169f,1.12f,.186f,.961f,.143f,.853f);
                    m.Plate(Eye,0,.423f,-1.185f,.533f,.096f,.088f);
                    Gun(m,false);
                    break;
                case Piece.Crown:
                case Piece.CrownGun:
                case Piece.CrownFar:
                case Piece.CrownWreck:
                case Piece.CrownGunWreck:
                case Piece.CrownFarWreck:
                    bool close=id!=Piece.CrownFar&&id!=Piece.CrownFarWreck;
                    Citadel(m,close);
                    Battery(m,close,id==Piece.CrownWreck||id==Piece.CrownGunWreck||id==Piece.CrownFarWreck);
                    if(!close||id==Piece.CrownGun||id==Piece.CrownGunWreck)Gun(m,close);
                    break;
                case Piece.Walker:
                case Piece.WalkerFar:
                case Piece.WalkerBreach:
                case Piece.WalkerFarBreach:
                    bool near=id==Piece.Walker||id==Piece.WalkerBreach;
                    bool cracked=id==Piece.WalkerBreach||id==Piece.WalkerFarBreach;
                    m.Plate(Iron,0,1.18f,-.11f,1.7f,.39f,1.27f,.2f,1.15f);
                    m.Plate(Armour,0,1.37f,.18f,2,.32f,2.05f,.4f,.92f,-.25f);
                    if(near)m.Drum(Rubber,0,1.51f,-.18f,.84f,.135f,false,14);
                    m.Plate(Iron,0,1.39f,1.12f,1.25f,.23f,.23f,.08f,.9f,-.22f);
                    // Visible frontal plate above the hip links. The centreline stays
                    // below the gun cradle through the entire aiming arc.
                    if(cracked){
                        m.Plate(Rubber,0,1.214f,1.129f,1.202f,.408f,.214f,0,.892f,-.088f);
                        m.Plate(Brake,0,1.149f,1.251f,.776f,.133f,.061f);
                        if(near)for(int j=-2;j<=2;j++)
                            m.Plate(Iron,.146f*j,1.149f,1.29f,.07f,.212f,.046f,0,.81f,-.071f,.05f);
                    }else{
                        m.Plate(Armour,0,1.231f,1.218f,1.522f,.471f,.272f,near?.109f:0,.839f,-.114f);
                        m.Plate(Eye,0,1.315f,1.274f,.756f,.058f,.108f,0,1,-.023f);
                        if(near)for(int j=-1;j<=1;j+=2)
                            m.Plate(Stripe,j*.554f,1.217f,1.306f,.107f,.403f,.072f,0,.84f,-.107f,-.119f*j);
                    }
                    m.Plate(Rubber,0,1.48f,-1.08f,1.28f,.52f,.46f,.12f);
                    m.Plate(Stripe,0,1.74f,-1.08f,.44f,.04f,.44f);
                    // A replaceable rear heat shield opens to reveal glowing vanes.
                    if(cracked){
                        m.Plate(Brake,0,1.43f,-1.322f,.892f,.305f,.034f);
                        for(int j=-2;j<=2;j++)m.Plate(Iron,j*.174f,1.43f,-1.355f,.062f,.374f,.106f,0,.817f,0,-.075f);
                    }else{
                        m.Plate(Armour,0,1.402f,-1.367f,1.094f,.581f,.181f,near?.074f:0,.906f,-.046f);
                        m.Plate(Stripe,0,1.445f,-1.489f,.981f,.072f,.038f);
                        if(near)for(int j=0;j<4;j++)m.Tab(Rubber,-.248f+j*.144f,1.44f,-1.513f,.083f,.078f,.046f);
                    }
                    for(int s=-1;s<=1;s+=2){
                        if(!near){
                            m.Plate(Iron,s*.93f,.79f,-.42f,.56f,.78f,.51f,0,1,.39f);
                            m.Plate(Armour,s*1.023f,.435f,-.019f,.518f,.61f,.476f,0,1,-.515f);
                            m.Plate(Armour,s*1.03f,.136f,0,.735f,.261f,1.24f,0,.74f);
                            continue;
                        }
                        // Low suspended waist leaves the pauldrons free to slew.
                        m.Drum(Silver,s*.89f,1.17f,-.13f,.276f,.74f,true);
                        m.Drum(Rubber,s*1.318f,1.17f,-.13f,.265f,.17f,true);
                        m.Drum(Stripe,s*1.415f,1.17f,-.13f,.19f,.045f,true);
                        m.Drum(Iron,s*1.45f,1.17f,-.13f,.13f,.06f,true,6);
                        if(!cracked)m.Plate(Armour,s*.874f,1.267f,-.852f,.487f,.42f,.684f,.097f,.78f,.07f,s*.073f);
                        else m.Drum(Rubber,s*.874f,1.214f,-.84f,.199f,.388f,false,6);
                        m.Plate(Brake,s*.885f,1.176f,-1.187f,.251f,.062f,.069f,0,1,.022f);
                        if(near)m.Plate(Silver,s*.864f,1.205f,-1.144f,.379f,.189f,.148f,.042f);
                    }
                    break;
                case Piece.Thigh:
                    m.Plate(Rubber,0,.132f,0,.611f,.21f,.47f,.086f);
                    m.Plate(Silver,0,.202f,.235f,.443f,.115f,.048f);
                    m.Plate(Iron,0,.51f,0,.39f,.98f,.36f,.071f,.8f);
                    m.Plate(Armour,0,.43f,.025f,.58f,.58f,.54f,.107f,.77f);
                    m.Plate(Stripe,0,.4f,.298f,.34f,.122f,.074f);
                    for(int s=-1;s<=1;s+=2){
                        m.Drum(Silver,s*.215f,.62f,-.166f,.06f,.63f,false,6);
                        m.Drum(Rubber,s*.215f,.42f,-.166f,.087f,.48f,false,6);
                    }
                    break;
                case Piece.Strut:
                    m.Drum(Iron,0,.485f,0,.093f,.97f,false,8);
                    m.Drum(Stripe,0,.157f,0,.105f,.191f,false,8);
                    m.Drum(Silver,0,.91f,0,.104f,.132f,false,8);
                    m.Drum(Rubber,0,.986f,0,.081f,.084f,false,8);
                    break;
                case Piece.Jack:
                    m.Drum(Silver,0,.5f,0,.05f,1,false,8);
                    break;
                case Piece.Shin:
                case Piece.ExposedShin:
                    // Twin guide rails and a slotted knee shield. In local link
                    // coordinates +Y points down the shin, +Z towards its back.
                    if(id==Piece.Shin){
                        m.Plate(Armour,0,.172f,.253f,.583f,.453f,.255f,.064f,.82f,-.044f);
                        for(int i=0;i<3;i++)m.Plate(Rubber,0,.062f+i*.088f,.368f-i*.009f,.319f,.044f,.063f);
                        m.Plate(Eye,0,.286f,.359f,.209f,.033f,.037f);
                    }else{
                        m.Plate(Brake,0,.156f,.256f,.394f,.203f,.11f);
                        m.Plate(Rubber,0,.158f,.319f,.061f,.289f,.062f,0,.82f,.077f,.064f);
                    }
                    m.Drum(Iron,0,0,0,.268f,.66f,true);
                    for(int s=-1;s<=1;s+=2){
                        m.Drum(Silver,s*.34f,0,0,.18f,.06f,true);
                        m.Drum(Stripe,s*.38f,0,0,.112f,.037f,true,6);
                        m.Drum(Silver,s*.184f,.605f,-.112f,.066f,.64f,false,6);
                    }
                    m.Plate(Iron,0,.53f,.058f,.28f,.96f,.3f,.05f);
                    if(id==Piece.Shin)m.Plate(Armour,0,.34f,.065f,.554f,.49f,.526f,.09f,.78f);
                    m.Plate(Stripe,0,.467f,.069f,.506f,.066f,.477f,.077f);
                    m.Drum(Iron,0,1,0,.15f,.731f,true,8);
                    m.Plate(Rubber,0,.683f,.071f,.336f,.123f,.33f,.049f);
                    break;
                case Piece.Foot:
                    m.Plate(Iron,0,.123f,-.527f,.58f,.217f,.249f,.058f,.817f);
                    m.Plate(Brake,0,.12f,-.652f,.21f,.039f,.035f);
                    for(int j=0;j<4;j++)m.Plate(Iron,0,.063f,-.391f+j*.256f,.824f,.087f,.114f);
                    m.Plate(Rubber,0,.064f,.06f,.79f,.126f,1.32f,.128f);
                    m.Plate(Armour,0,.165f,.053f,.74f,.15f,1.23f,.14f,.61f,-.118f);
                    for(int s=-1;s<=1;s+=2){
                        m.Plate(Silver,s*.21f,.134f,.588f,.236f,.146f,.303f,.052f,.7f,-.079f);
                        m.Plate(Stripe,s*.206f,.146f,-.536f,.163f,.071f,.07f);
                    }
                    break;
                case Piece.Heavy:
                case Piece.HeavyFar:
                    if(id==Piece.HeavyFar){
                        m.Plate(Armour,0,1.03f,0,3.102f,.857f,4.417f,.277f,.921f);
                        m.Plate(Iron,0,1.45f,-.12f,2.11f,.363f,2.606f,0,.79f);
                        for(int s=-1;s<=1;s+=2){
                            m.Plate(Rubber,s*1.232f,.54f,0,.843f,1.085f,3.893f,0,1.136f);
                            m.Plate(Armour,s*1.344f,1.188f,0,.716f,.494f,4.41f,0,.874f);
                            m.Plate(Eye,s*1.286f,1.173f,2.124f,.454f,.13f,.128f);
                            m.Plate(Brake,s*1.286f,1.173f,-2.124f,.442f,.129f,.128f);
                            m.Plate(Stripe,s*1.618f,.87f,0,.158f,.201f,3.778f);
                        }
                        break;
                    }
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
