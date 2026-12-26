using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        Collapse37[] fractures37;
        int broken37,cracked37,moving37;

        void FractureTick37()
        {
            // The untouched state needs no Transform lookups or renderer polling.
            int lost=cup.broken&~broken37, hit=cup.cracked&~cracked37;
            if((lost|hit|moving37)==0)return;
            broken37=cup.broken;cracked37=cup.cracked;
            for(int k=0;k<fractures37.Length;k++){
                int mask=1<<k;
                if(((lost|hit|moving37)&mask)==0)continue;
                var fracture=fractures37[k];
                if((lost&mask)!=0){
                    var piece=breakables26[k];
                    piece.gameObject.SetActive(false);
                    bool near=ViewDistanceSquared(piece.position)<(PilotControls.Busy?900f:3600f);
                    fracture.Ruin(near||k==0);
                    if(k!=3&&k!=4)effects.Explosion(piece.position+Vector3.up);
                    if(near)effects.Crumble(piece.position);
                }
                if(fracture.Tick(Time.deltaTime,(cup.cracked&mask)!=0)&&!PilotControls.Busy)
                    effects.Crumble(breakables26[k].position+Vector3.up*.18f);
                if(fracture.Moving)moving37|=mask;
                else moving37&=~mask;
            }
        }

        // Single-sided paint and punched louvers. Axis order sets the front face.
        static void Mark37(FieldArt.Parts a,Vector3 p,Vector3 u,Vector3 v,Color c)
        {
            a.Face(p-u-v,p+u-v,p+u+v,p-u+v,c);
        }

        static void DeckLines37(FieldArt.Parts a,Vector3 p,float width,float length)
        {
            var yellow=Pigment(0xdf9427,.1f);
            var ivory=Pigment(0xc9c8b5);
            var dark=FieldArt.Ink;
            var x=Vector3.right;var z=Vector3.forward;
            for(int s=-1;s<=1;s+=2){
                if(length<32){
                    var crossing=p+new Vector3(0,.062f,s*(length*.5f-.72f));
                    Mark37(a,crossing,z*.27f,x*(width*.5f),dark);
                    for(int i=-6;i<=6;i++)
                        Mark37(a,crossing+x*i*1.14f+Vector3.up*.012f,z*.26f+x*.18f,x*.22f,yellow);
                    continue;
                }
                // Pair of service rails alongside each base. Mark the route
                // to the central crossing with arrows pointing away from home.
                var side=p+new Vector3(0,.052f,s*4.92f);
                Mark37(a,side,z*.21f,x*(width*.5f),dark);
                Mark37(a,side+Vector3.up*.016f,z*.05f,x*(width*.5f),Pigment(0x8e918c));
                for(int i=-5;i<=5;i++)
                    Mark37(a,side+x*(i*5)+z*s*.48f,z*.085f,x*1.38f,ivory);
                var edge=p+new Vector3(-Mathf.Sign(p.x)*(width*.5f-.62f),.055f,s*15.5f);
                Mark37(a,edge,z*6.48f,x*.56f,dark);
                for(int j=-4;j<=4;j++)
                    Mark37(a,edge+z*(j*1.36f)+Vector3.up*.013f,z*.33f,x*.55f+z*.36f,yellow);
                for(int j=0;j<3;j++){
                    float dir=Mathf.Sign(p.x);
                    var point=p+new Vector3(-dir*(14+1.85f*j),.054f,s*.94f);
                    Mark37(a,point,z*.96f+x*(dir*s*.81f),x*.38f,ivory);
                }
            }
        }

        // Factory blocks are drawn in the common iron batch. Vents and
        // steel end plates lie on the exact server obstacle envelope.
        static void Press37(FieldArt.Parts a,Vector3 p,Vector3 size)
        {
            var dark=FieldArt.Ink;
            var iron=Pigment(0x354654);
            var oxide=Pigment(0xa74b2d);
            float h=size.y;
            var center=p+Vector3.up*(h*.5f);
            a.Box(center,size,iron);
            a.Box(p+Vector3.up*(h-.36f),new Vector3(size.x+.12f,.68f,size.z+.12f),dark);
            a.Box(p+Vector3.up*.19f,new Vector3(size.x+.11f,.37f,size.z+.11f),dark);
            for(int k=0;k<4;k++){
                var outwards=k==0?Vector3.right:k==1?Vector3.left:k==2?Vector3.forward:Vector3.back;
                var along=Vector3.Cross(outwards,Vector3.up);
                float width=k<2?size.z:size.x;
                var face=center+outwards*((k<2?size.x:size.z)*.5f);
                var cut=face+outwards*.018f;
                Mark37(a,cut,Vector3.up*(h*.32f),along*(width*.36f),dark);
                for(int j=-2;j<=2;j++)
                    Mark37(a,cut+outwards*.017f+Vector3.up*(j*h*.108f),Vector3.up*(h*.027f),
                        along*(width*.32f),j==1&&h>5?Pigment(0xfd7b29,.45f):FieldArt.Steel);
                for(int s=-1;s<=1;s+=2)
                    Mark37(a,cut+along*(width*s*.426f)-Vector3.up*.16f,Vector3.up*(h*.39f),
                        along*(width*.042f),oxide);
                Mark37(a,face+outwards*.078f+Vector3.up*(h*.5f-.38f),Vector3.up*.075f,along*(width*.31f),FieldArt.Ice);
            }
            for(int i=-1;i<=1;i++){
                var strip=p+Vector3.up*(h+.014f)+Vector3.right*(i*size.x*.25f);
                Mark37(a,strip,Vector3.forward*(size.z*.35f),Vector3.right*(size.x*.092f),FieldArt.Steel);
            }
        }

        // The open channel under the crossings carries molten steel. The crane
        // rails and furnace stacks beyond the banks are outside the play area.
        static void Foundry37(FieldArt.Parts mill,Vector3 p)
        {
            var coal=FieldArt.Ink;
            var rust=Pigment(0x803421);
            var hot=Pigment(0xff5209,.89f);
            var core=Pigment(0xffae40,.96f);
            mill.Box(p+Vector3.down*11,new Vector3(144,1,122),coal);
            mill.Box(p+Vector3.down*9,new Vector3(18,1,105),hot);
            for(int i=0;i<36;i++)
                mill.Box(p+new Vector3(Mathf.Sin(i*12)*6,-8.44f,i*2.8f-49),
                    new Vector3(.3f+(i%4)*.4f,.12f,3+i%7),i%3==0?rust:core,i%2==0?5:-6);
            for(int s=-1;s<=1;s+=2)
            {
                mill.Box(p+new Vector3(s*8.8f,-4.8f,0),new Vector3(1.6f,7.6f,96),rust);
                for(int i=-7;i<=7;i++)
                {
                    mill.Box(p+new Vector3(s*7.98f,-3.1f,i*6),new Vector3(.7f,5,1.1f),coal);
                    mill.Box(p+new Vector3(s*7.55f,-2,i*6),new Vector3(.2f,.32f,.8f),core);
                }
                // Suspended service trusses with distinct vertical warning lights.
                for(int k=-1;k<=1;k+=2)
                {
                    var foot=p+new Vector3(s*27,0,k*50);
                    mill.Box(foot+Vector3.up*9,new Vector3(2,18,2),coal);
                    for(int j=0;j<6;j++)
                        mill.Box(foot+Vector3.up*(1+3*j),new Vector3(2.18f,.23f,2.18f),j==5?core:rust);
                    mill.Box(foot+Vector3.up*18,new Vector3(14,1.4f,2.6f),rust);
                    mill.Box(foot+new Vector3(-s*3.8f,13,0),new Vector3(.68f,10.5f,.74f),rust,0,42*s);
                    var stack=p+new Vector3(69*s,0,22*k);
                    mill.Lathe(stack,4.8f,4.2f,14,10,FieldArt.Steel,coal);
                    for(int m=0;m<4;m++)
                        mill.Lathe(stack+Vector3.up*(2.4f+3.5f*m),4.82f,4.82f,.36f,10,rust,rust);
                    mill.Lathe(stack+Vector3.up*14,4.2f,2.26f,3.7f,10,coal,FieldArt.Steel);
                    mill.Lathe(stack+Vector3.up*17.7f,2.3f,2.3f,.29f,10,core,hot);
                }
                mill.Box(p+new Vector3(0,17,50*s),new Vector3(54,.5f,1.4f),coal);
                for(int i=-7;i<=7;i++)
                {
                    var tread=p+new Vector3(i*3.6f,17,49.26f*s);
                    mill.Box(tread,new Vector3(2.1f,.1f,.09f),FieldArt.Amber);
                }
            }
        }

        // Prebuilt cosmetic pieces are never colliders. Network state controls
        // cover and ground contact, including when a player joins mid-collapse.
        sealed class Collapse37
        {
            readonly Transform cracks,scars;
            readonly Transform[] chunks;
            readonly Vector3 origin;
            readonly float depth,height;
            readonly int bit;
            readonly bool deck;
            float age=-1;
            public bool Moving=>age>=0;
            bool ruined,landed;

            public Collapse37(Transform anchor,Vector3 size,int index)
            {
                bit=index;deck=bit==0;depth=size.z;height=size.y;
                origin=anchor.position;
                var steel=FieldArt.Steel;
                var dark=FieldArt.Ink;
                var ochre=Pigment(0xd45412,.12f);
                var warning=Pigment(0xffc34c,.6f);
                var glow=Pigment(0xff3710,.98f);
                var split=new FieldArt.Parts();
                var rubble=new FieldArt.Parts();
                var panels=new FieldArt.Parts();
                if(!deck)
                {
                    panels.Box(Vector3.up*height*.5f,size,dark);
                    for(int j=0;j<4;j++)
                        panels.Box(Vector3.up*(j+.5f)*height*.25f,
                            new Vector3(size.x+.04f,height*.21f,depth+.04f),ochre);
                }
                for(int s=-1;s<=1;s+=2)
                {
                    float x=(size.x*.5f+.055f)*s;
                    if(!deck)
                    {
                        for(int j=-1;j<=1;j++)
                        {
                            var rib=new Vector3(x,height*.5f,j*(depth*.5f-.26f));
                            panels.Box(rib,new Vector3(.12f,height,.24f),steel);
                            panels.Box(rib+Vector3.right*s*.07f,new Vector3(.05f,height*.32f,.14f),warning);
                        }
                        // A dark, striped safety band distinguishes fragile
                        // shutters from nearby armour and solid grey presses.
                        var band=new Vector3(x+s*.078f,height*.54f,0);
                        Mark37(panels,band,Vector3.up*.29f,Vector3.forward*(depth*s*.44f),dark);
                        int stripes=(int)(depth*.45f);
                        for(int j=-stripes;j<=stripes;j++)
                            Mark37(panels,band+new Vector3(s*.02f,0,j*.81f),new Vector3(0,.246f,.14f),
                                Vector3.forward*(s*.17f),warning);
                        for(int j=0;j<5;j++)
                            rubble.Box(new Vector3(.27f*(j-2)+s*.6f,.03f,s*(depth*.39f+j*.09f)),
                                new Vector3(.34f,.14f+.034f*j,.58f),j%2==0?dark:steel,j*39,12);
                    }
                    // A jagged incandescent seam remains visible after the first hit.
                    for(int j=0;j<5;j++)
                    {
                        float h=height*(j+.5f)/5;
                        float o=(j%2==0?1:-1);
                        if(deck)
                            split.Box(new Vector3(s*.45f,height+.04f,(j-2)*depth*.2f),
                                new Vector3(.13f,.04f,depth*.215f),glow,o*15);
                        else
                        {
                            split.Box(new Vector3(x+s*.04f,h,.42f*s),
                                new Vector3(.11f,height*.24f,.122f),glow,90,o*29);
                            split.Box(new Vector3(.24f*s,h,(depth*.5f+.06f)*s),
                                new Vector3(.12f,height*.24f,.085f),glow,0,o*29);
                        }
                    }
                }
                if(!deck){
                    panels.Build(anchor,"Slatted blast shutter");
                    scars=rubble.Build(anchor.parent,"Sheared shutter feet");
                    scars.position=origin;
                    scars.gameObject.SetActive(false);
                }
                cracks=split.Build(anchor,"Overheated fracture");
                cracks.gameObject.SetActive(false);
                bool mobile=PilotControls.Target<=45||Application.isMobilePlatform;
                chunks=new Transform[deck?2:mobile?2:4];
                for(int j=0;j<chunks.Length;j++)
                {
                    if(j>0){
                        // Identical fragments share a single owner mesh. All
                        // pieces have the scene parent and expire together.
                        var clone=new GameObject("Plate instance");
                        clone.transform.SetParent(anchor.parent,false);
                        clone.AddComponent<MeshFilter>().sharedMesh=chunks[0].GetComponent<MeshFilter>().sharedMesh;
                        var renderer=clone.AddComponent<MeshRenderer>();
                        renderer.sharedMaterial=chunks[0].GetComponent<MeshRenderer>().sharedMaterial;
                        renderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                        clone.SetActive(false);
                        chunks[j]=clone.transform;
                        continue;
                    }
                    var fragment=new FieldArt.Parts();
                    float width=deck?8:size.x*.57f;
                    float length=deck?depth:depth*.36f;
                    fragment.Box(Vector3.zero,new Vector3(width,deck?.94f:.29f,length),deck?steel:ochre);
                    fragment.Box(Vector3.down*(deck?.69f:.24f),new Vector3(width*.9f,.26f,length*.18f),dark);
                    for(int s=-1;s<=1;s+=2)
                        fragment.Box(Vector3.forward*s*length*.45f+Vector3.up*(deck?.50f:.17f),
                            new Vector3(width,.07f,.13f),warning);
                    chunks[j]=fragment.Build(anchor.parent,deck?"Bridge girder":"Torn plate");
                    chunks[j].gameObject.SetActive(false);
                }
            }
            public void Ruin(bool animate)
            {
                ruined=true;
                if(scars)scars.gameObject.SetActive(true);
                if(!animate)return;
                age=0;
                for(int j=0;j<chunks.Length;j++)
                    chunks[j].gameObject.SetActive(deck||j<2||!PilotControls.Busy);
            }
            public bool Tick(float dt,bool damaged)
            {
                if(!ruined){
                    if(cracks.gameObject.activeSelf!=damaged)cracks.gameObject.SetActive(damaged);
                    return false;
                }
                if(age<0)return false;
                age+=dt;
                bool plume=false;
                if(age>2.1f){
                    foreach(var part in chunks)part.gameObject.SetActive(false);
                    age=-1;return false;
                }
                for(int j=0;j<chunks.Length;j++){
                    Transform part=chunks[j];
                    if(!part.gameObject.activeSelf)continue;
                    int s=j%2==0?-1:1;
                    float t=Mathf.Max(0,age-j*.043f);
                    if(deck){
                        // Hinge about the bearings for the first half second.
                        // Once torn loose the beam falls into the channel.
                        float free=Mathf.Max(0,t-.55f);
                        float angle=Mathf.Min(85,134*t*t);
                        var rotation=Quaternion.AngleAxis(s*angle,Vector3.forward);
                        part.rotation=rotation;
                        part.position=origin+new Vector3(8*s,.5f-9*free*free,0)
                            +rotation*(Vector3.left*s*4);
                    }else{
                        // Parabolic ejection, one short inelastic bounce then
                        // settle into low persistent debris outside the track.
                        float start=height*(.25f+.15f*j),v=1.3f+.55f*j;
                        const float g=12;
                        float impact=(v+Mathf.Sqrt(v*v+2*g*start))/g;
                        float bounce=Mathf.Max(0,t-impact);
                        float h=bounce>0?Mathf.Max(0,bounce*((g*impact-v)*.24f-.5f*g*bounce)):start+t*(v-.5f*g*t);
                        float travel=Mathf.Min(t,impact+.29f);
                        part.position=origin+new Vector3((j<2?1:-1)*travel*1.58f,.18f+h,
                            s*(depth*.19f+travel*.95f));
                        part.rotation=Quaternion.Euler(0,s*travel*81,(1-Mathf.Clamp01(t/impact))*s*(72+t*70));
                        part.localScale=Vector3.one*Mathf.Clamp01((2.1f-age)*2);
                        if(bounce>0&&!landed){landed=plume=true;}
                    }
                }
                return plume;
            }
        }
    }
}
