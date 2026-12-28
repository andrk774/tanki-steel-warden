using UnityEngine;
namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        // Objects share the same eight-integer layout as network/atlas.cjs.
        const float AtlasY=240;
#if UNITY_EDITOR
        // In Play mode, select the battle root in Scene view. Draw only the
        // live ground obstacles from the server layout, excluding broken gates.
        void OnDrawGizmosSelected()
        {
            if(cup==null||cup.sport!=2||cup.tiles==null)return;
            Color saved=Gizmos.color;
            Gizmos.color=new Color(1f,.42f,.12f);
            var t=cup.tiles;
            for(int i=0;i+7<t.Length;i+=8){
                int k=t[i+4],bit=t[i+7];
                if((k!=1&&k!=2&&k!=8)||(bit>=0&&(cup.broken&(1<<bit))!=0))continue;
                Gizmos.DrawWireCube(new Vector3(t[i],AtlasY+t[i+6]+t[i+5]*.5f,t[i+1]),new Vector3(t[i+2],t[i+5],t[i+3]));
            }
            Gizmos.color=Color.cyan;
            Gizmos.DrawWireSphere(cup.zone+Vector3.up,.5f);
            if(playerTank){
                Gizmos.color=cup.zoneBlock=="wall"?Color.red:Color.cyan;
                Gizmos.DrawLine(playerTank.transform.position+Vector3.up,cup.zone+Vector3.up);
            }
            Gizmos.color=saved;
        }
#endif
        readonly Transform[] breakables26=new Transform[8];
        Transform wheel26,meteor26,warning26;
        int lastImpact26;
        Color sky26;
        Material pavement28;
        Texture2D grit28;
        static Color Pigment(int hex,float glow=0){
            return new Color((hex>>16)/255f,((hex>>8)&255)/255f,(hex&255)/255f,glow);
        }
        void BuildAtlas(CupFrame f){
            int n=f.atlas-1;
            bool mill=n==7;
            int district=mill?1:n;
            if(mill){
                fractures37=new Collapse37[7];
                broken37=f.broken;
                cracked37=moving37=0;
            }
            cameraRig.farClipPlane=190;
            sky26=Pigment(new[]{0xffd599,0x94acb5,0xc5c3b1,0xc2e6ff,0x746094,0xa2b493,0xaf483b,0xdeb38b}[n]);
            var deck=Pigment(new[]{0xb98248,0x495c65,0x686758,0x92b6c9,0x333249,0x5b624e,0x45373d,0x424f58}[n]);
            var trim=Pigment(new[]{0xffc563,0xff873c,0xe7bc62,0xb2ffff,0x3cffff,0xffcf54,0xff4314,0xff9e32}[n],.52f);
            if(mill && f.sector>0){
                int s=f.sector-1;
                sky26=Pigment(new[]{0xc7e8ff,0xfad598,0x241b46}[s]);
                deck=Pigment(new[]{0x7597ab,0x98633f,0x464667}[s]);
                trim=Pigment(new[]{0x56ffff,0xffd054,0x46ffbf}[s],.64f);
            }
            var dark=FieldArt.Ink;
            var scene=new FieldArt.Parts();
            // Only the floor needs the extra pavement and joint samples.
            var iron=mill?new FieldArt.Parts():scene;
            var origin=new Vector3(0,AtlasY,0);
            for(int i=0;i<f.tiles.Length;i+=8){
                int x=f.tiles[i],z=f.tiles[i+1],w=f.tiles[i+2],d=f.tiles[i+3],kind=f.tiles[i+4],h=f.tiles[i+5],y=f.tiles[i+6],bit=f.tiles[i+7];
                var root=origin+new Vector3(x,y,z);
                var a=bit<0?(kind==0||kind==4?scene:iron):new FieldArt.Parts();
                var p=bit<0?root:Vector3.zero;
                var size=new Vector3(w,h,d);
                var mid=p+Vector3.up*(h*.5f);
                float roll=0;
                if(kind==4){
                    roll=Mathf.Atan2(-Mathf.Sign(x)*h,w)*Mathf.Rad2Deg;
                    mid-=Vector3.up*.5f;
                    size=new Vector3(Mathf.Sqrt(w*w+h*h),1,d);
                }
                if(kind==6||kind==7){
                    var glow=kind==6?FieldArt.Amber:FieldArt.Ice;
                    a.Box(p,new Vector3(w,.08f,d),dark);
                    for(int j=-2;j<=2;j++)a.Box(p+Vector3.right*j*1.1f+Vector3.up*.07f,new Vector3(.42f,.08f,d-.4f),glow);
                    for(int s=-1;s<=1;s+=2)a.Box(p+Vector3.forward*s*d*.5f+Vector3.up*.32f,new Vector3(w,.64f,.15f),glow);
                    continue;
                }
                var colour=kind==2?FieldArt.Amber:kind==1||kind==8?Color.Lerp(deck,FieldArt.Steel,.45f):deck;
                bool cover=kind==1||kind==2;
                if(!cover)a.Box(mid,size,colour,0,roll);
                var top=p+Vector3.up*h;
                if(kind==0||kind==3||kind==5){
                    for(int s=-1;s<=1;s+=2)a.Box(top+new Vector3(0,.02f,s*(d*.5f-.22f)),new Vector3(w,.05f,.19f),trim);
                    for(float j=-w*.5f+4;j<w*.5f;j+=8)a.Box(top+new Vector3(j,.016f,0),new Vector3(.055f,.04f,d),dark);
                    if(mill&&kind==0)DeckLines37(iron,top,w,d);
                    if(!mill&&kind==0&&d>32)for(int j=-4;j<=4;j++)a.Box(top+new Vector3(j*5,.04f,0),new Vector3(2,.06f,.18f),trim);
                }else if(kind==4){
                    for(int s=-1;s<=1;s+=2)a.Box(mid+new Vector3(0,.54f,s*(d*.5f-.4f)),new Vector3(size.x,.09f,.24f),trim,0,roll);
                }else if(!cover){
                    a.Box(top,new Vector3(w+.16f,.22f,d+.16f),dark);
                    a.Box(top-Vector3.up*.46f,new Vector3(w+.04f,.21f,d+.04f),kind==2?Color.white:trim);
                    for(int s=-1;s<=1;s+=2)for(int t=-1;t<=1;t+=2)
                        a.Box(mid+new Vector3(s*w*.48f,0,t*d*.48f),new Vector3(.25f,h,.25f),FieldArt.Steel);
                    if(n==2)for(int j=-1;j<=1;j++)a.Box(top+new Vector3(j*w*.35f,.45f,0),new Vector3(w*.19f,.8f,d),deck);
                    if(n==1||n==5||n==4)for(int j=1;j<h-1;j+=2)a.Box(p+Vector3.up*j,new Vector3(w+.05f,.39f,d+.05f),n==4?trim:dark);
                }
                Transform parent=transform;
                if(bit>=0){
                    parent=cover?new GameObject("Gate "+bit).transform:a.Build(transform,"Breach "+bit);
                    if(cover)parent.SetParent(transform,false);
                    parent.position=root;
                    breakables26[bit]=parent;
                }
                if(mill&&bit>=0){
                    var fracture=fractures37[bit]=new Collapse37(parent,size,bit);
                    if((f.broken&(1<<bit))!=0){
                        // Late joiners see wreckage without replaying old blasts.
                        parent.gameObject.SetActive(false);
                        fracture.Ruin(false);
                    }
                }else if(mill&&kind==1){
                    Press37(iron,p,size);
                }else if(kind==1){
                    int id=h<=4?(w>d?43:44):district27[district,(i/8)%3];
                    Place27(id,p,new Vector3(w,h,d),0,parent);
                }else if(kind==2){
                    int id=bit<=2?42:40;
                    Place27(id,p,new Vector3(w,h,d),0,parent);
                }else if(kind==3){
                    Place27(39,p-Vector3.up*1.4f,new Vector3(w,2.3f,d),0,parent);
                }else if(kind==5){
                    // Jet users can land on the slab. Keep the upper surface flush with server collision.
                    if(mill){
                        for(int side=-1;side<=1;side+=2)
                            iron.Box(top+new Vector3(0,.025f,side*(d*.5f-.42f)),new Vector3(w,.05f,.28f),trim);
                    }else Place27(41,top,new Vector3(w,4,d));
                }
                var o=new GameObject("Atlas solid");o.layer=WorldLayer;o.transform.SetParent(parent,false);
                o.transform.localPosition=mid;o.transform.localRotation=Quaternion.Euler(0,0,roll);
                o.AddComponent<BoxCollider>().size=size;
            }
            // Batch the skyline in six independently culled sectors.
            var skyline=new FieldArt.Parts();
            string ridge=n==0?"solar":n==3?"ice":n==6?"volcano":
                !mill||f.sector==0?null:f.sector==1?"ice":f.sector==2?"mesa":"orbit";
            if(ridge!=null){
                ArenaRidges.Build(skyline,origin,ridge,CompactFront);
                skyline.Build(transform,"District ridges");
            }
            for(int j=0;ridge==null&&j<36;j++){
                var p=origin+Quaternion.Euler(0,j*10,0)*Vector3.forward*(87+7*Mathf.Sin(j*3));
                float h=10+(j*17+j*j*3)%27;
                if(n==4||n==5){
                    var concrete=Color.Lerp(deck,FieldArt.Steel,.19f+.12f*(j%4));
                    skyline.Box(p+Vector3.up*h*.5f,new Vector3(12,h,11),concrete);
                    skyline.Box(p+Vector3.up*(h+.68f),new Vector3(6,1.36f,5),FieldArt.Steel);
                    skyline.Box(p+Vector3.up*h,new Vector3(12.4f,.33f,11.4f),dark);
                    // Only build the inward-facing window strips of the distant district.
                    bool alongX=Mathf.Abs(p.x)>Mathf.Abs(p.z);
                    Vector3 face=alongX?Vector3.left*Mathf.Sign(p.x):Vector3.back*Mathf.Sign(p.z);
                    Vector3 side=alongX?Vector3.forward:Vector3.right;
                    for(int k=2;k<h-1;k+=3){
                        var center=p+Vector3.up*k+face*(alongX?6.04f:5.54f);
                        var shade=Color.Lerp(dark,FieldArt.Steel,.14f*(k%4));
                        var tint=(j*7+k)%11==0?Color.Lerp(trim,shade,.51f):shade;
                        Vector3 a=side*4.92f,b=Vector3.up*.68f;
                        if(Vector3.Dot(Vector3.Cross(a,b),face)<0)a=-a;
                        skyline.Face(center-a-b,center+a-b,center+a+b,center-a+b,tint);
                        for(int m=-2;m<=2;m++){
                            var mullion=center+face*.025f+a*(m*.37f);
                            var bar=a*.026f;
                            skyline.Face(mullion-bar-b,mullion+bar-b,mullion+bar+b,mullion-bar+b,concrete);
                        }
                    }
                }else if(n==2){
                    skyline.Lathe(p,7,6,h*.5f,10,deck,FieldArt.Steel);
                    skyline.Lathe(p+Vector3.up*h*.5f,7,0,8,10,dark,deck);
                }else if(mill){
                    skyline.Lathe(p,4.9f,4.4f,h*.56f,7,FieldArt.Steel,dark);
                    skyline.Lathe(p+Vector3.up*h*.56f,2.1f,1.2f,h*.44f,7,deck,dark);
                    skyline.Lathe(p+Vector3.up*h,1.3f,1.3f,.43f,7,trim,trim);
                }else if(district==1){
                    skyline.Lathe(p,4,4,h*.6f,10,FieldArt.Steel,dark);
                    skyline.Lathe(p+Vector3.up*h*.6f,4,4,.7f,10,trim,trim);
                    skyline.Lathe(p,1.4f,1,h,8,deck,dark);
                }
                if(j%6==5){
                    skyline.Build(transform,"District "+j/6);
                    skyline=new FieldArt.Parts();
                }
            }
            if(mill){
                // Keep only the two moving landmark pairs in the Forge LOD list.
                for(int side=0;side<2;side++){
                    var at=origin+new Vector3((side*2-1)*36,-.35f,-54);
                    int id=district27[district,side];
                    standing27[side]=Place27(id,at,new Vector3(18,12,11));
                    ruins27[side]=Place27(id+12,at,new Vector3(18,8.52f,11));
                    ruins27[side].gameObject.SetActive(false);
                }
                if(f.sector==0)Foundry37(iron,origin);
                else Landmarks38(iron,origin,f.sector,deck,trim);
                iron.Build(transform,"Mill structures");
            }else District27(n,origin);
            if(n==6){
                var rock=new FieldArt.Parts();
                rock.Lathe(Vector3.zero,1.3f,.7f,2,7,dark,trim);
                meteor26=rock.Build(transform,"Cinder");
                var warning=new FieldArt.Parts();
                for(int k=0;k<24;k++)warning.Box(Quaternion.Euler(0,k*15,0)*Vector3.forward*6,new Vector3(1.25f,.1f,.24f),trim,k*15);
                warning26=warning.Build(transform,"Danger radius");
                scene.Box(origin-Vector3.up*14,new Vector3(144,1,116),trim);
            }
            var ground28=scene.Build(transform,"Atlas "+f.title);
            var surface=ground28.GetComponent<MeshRenderer>();
            pavement28=new Material(surface.sharedMaterial);
            grit28=new Texture2D(512,512,TextureFormat.RGB24,true,true);
            grit28.LoadImage(Resources.Load<TextAsset>("Grit28").bytes,true);
            grit28.wrapMode=TextureWrapMode.Repeat;
            pavement28.SetTexture("_Road",grit28);
            pavement28.EnableKeyword(mill&&PilotControls.Compact?"MILL_DECK":"STEEL_DECK");
            if(mill&&PilotControls.Compact){
                cameraRig.allowMSAA=false;
                cameraRig.allowHDR=false;
            }
            surface.sharedMaterial=pavement28;
            SetArenaView(daylightSource,f.night?"night":"day",f.atlas,f.sector);
            PaintAtlas(f,trim);
            Debug.Log("ATLAS26 "+f.atlas+" "+f.title+" solids "+f.tiles.Length/8);
        }
        void AtlasTick(){
            Tick27();
            if(fractures37!=null)FractureTick37();
            else for(int k=0;k<breakables26.Length;k++){
                var piece=breakables26[k];if(!piece)continue;
                bool gone=(cup.broken&(1<<k))!=0;
                if(piece.gameObject.activeSelf==gone){
                    piece.gameObject.SetActive(!gone);
                    if(gone)effects.Explosion(piece.position+Vector3.up);
                }
            }
            if(wheel26)wheel26.localRotation=Quaternion.Euler(0,0,elapsedWeather*3);
            if(meteor26){
                var target=new Vector3(cup.rockX,AtlasY,cup.rockZ);
                warning26.position=target+Vector3.up*.12f;
                warning26.gameObject.SetActive(cup.eta<=3);
                meteor26.position=target+Vector3.up*(35*Mathf.Clamp01(cup.eta/2));
                meteor26.Rotate(0,170*Time.deltaTime,0);
                if(cup.strike!=lastImpact26){lastImpact26=cup.strike;effects.Explosion(new Vector3(cup.hitX,AtlasY,cup.hitZ));}
            }
            if(cup.atlas==4&&showers){
                var snow=showers.main;snow.startColor=Color.white;snow.startSpeed=4;snow.startSize=.12f;
            }
            daylightSource.intensity=daylight*(cup.night?.32f:1.08f)*(1-.33f*cup.weather);
            cameraRig.backgroundColor=RenderSettings.fogColor=Color.Lerp(cup.night?new Color(.043f,.06f,.135f):sky26,FieldArt.Steel,.52f*cup.weather);
            RenderSettings.fogStartDistance=cup.night?20:30;
            RenderSettings.fogEndDistance=Mathf.Lerp(146,84,cup.weather);
        }
    }
}
