using UnityEngine;
using static UnityEngine.Mathf;
namespace TankiIntegration
{
    public sealed partial class TitanOps
    {
        public Font typeface;
        static readonly string[] Letters={"A","B","C"};
        static readonly Color Ink=Hex(0x08121c),Paper=Hex(0xf4f6ef),Amber=Hex(0xffb534),Muted=Hex(0xb9cbd4);
        readonly Color panel=new Color(.024f,.067f,.107f,.89f);
        Texture2D disk,stroke,shade;
        GUIStyle label;
        static Texture2D Brush(int mode)
        {
            int size=128;
            var t=new Texture2D(size,size,TextureFormat.RGBA32,false){wrapMode=TextureWrapMode.Clamp};
            var pixels=new Color32[size*size];
            for(int y=0;y<size;y++)for(int x=0;x<size;x++){
                float d=Vector2.Distance(new Vector2(x,y),new Vector2(63.5f,63.5f));
                float alpha=mode==2?1-SmoothStep(0,1,x/126f):Clamp01(63-d)*(mode==0?1:Clamp01(d-59.5f));
                pixels[y*size+x]=new Color(1,1,1,alpha);
            }
            t.SetPixels32(pixels);t.Apply(false,true);return t;
        }
        void SetupUi(){disk=Brush(0);stroke=Brush(1);shade=Brush(2);}
        void Fill(Rect r,Color c,Texture2D t=null)
        {GUI.color=c;GUI.DrawTexture(r,t?t:Texture2D.whiteTexture,ScaleMode.StretchToFill);}
        void Box(float x,float y,float w,float h,Color c)=>Fill(new Rect(x,y,w,h),c);
        void Txt(string value,float x,float y,float w,float h,int size,Color c,TextAnchor anchor=TextAnchor.MiddleLeft,bool bold=true)
        {
            label.fontSize=size;label.alignment=anchor;label.fontStyle=bold?FontStyle.Bold:FontStyle.Normal;
            GUI.color=c;GUI.Label(new Rect(x,y,w,h),value,label);
        }
        void Mid(string value,float x,float y,int size,Color c,float w=240)
            =>Txt(value,x-w/2,y-size*.9f,w,size*1.8f,size,c,TextAnchor.MiddleCenter);
        void OnGUI()
        {
            if(Event.current.type!=EventType.Repaint || !cam || Me==null)return;
            if(label==null){
                label=new GUIStyle{font=typeface,wordWrap=false,clipping=TextClipping.Clip};
                label.normal.textColor=Color.white;
            }
            Layout();
            var matrix=GUI.matrix;Color before=GUI.color;
            GUI.matrix=Matrix4x4.TRS(new Vector3(left,top,0),Quaternion.identity,Vector3.one*scale);
            if(page==Page.Hangar)Title();
            else if(page==Page.Live)Interface();
            else Summary();
            GUI.color=before;GUI.matrix=matrix;
        }
        void Title()
        {
            Fill(new Rect(-left/scale,-top/scale,width*.65f+left/scale,720+2*top/scale),new Color(.012f,.038f,.065f,.98f),shade);
            Box(65,53,36,8,Amber);Box(65,65,18,8,Amber);
            Txt("STEEL  /  WARDEN      +      40.0",117,43,440,39,18,Paper);
            Txt("ТИТАНЫ",55,103,550,128,105,Paper);
            Box(65,248,51,4,Ice);Txt("ЗАХВАТ МАЯКОВ",133,228,355,42,24,Ice);
            Txt("6 × 6     /     4 МИН     /     ДО 180 ОЧКОВ",65,285,557,45,21,Paper);
            Txt("Командный бой с ботами",65,327,514,39,21,Muted,TextAnchor.MiddleLeft,false);
            Fill(MapBtn,panel);Box(63,401,4,76,Ice);
            Txt("КАРТА   0"+(map+1)+"   /   02",86,409,300,22,15,Muted);
            Txt(TitanCity.Title(map).ToUpperInvariant(),85,430,351,40,25,Paper);
            Mid("›",444,436,40,Ice,54);
            Fill(PlayBtn,Amber);Txt("В БОЙ",86,509,305,73,31,Ink);
            for(int i=0;i<3;i++)Box(419+i*11,536,6,20,Ink);
            Fill(GraphicsBtn,panel);Mid(lowPower?"ЭКО   /   30":"АВТО   /   60",GraphicsBtn.center.x,GraphicsBtn.center.y,19,Paper);
            Txt("Слева — ход. Справа — поворот и прицел.",64,620,670,37,18,Paper);
            Txt("Держите врага в прицеле для залпа ракет.",64,652,660,34,18,Muted,TextAnchor.MiddleLeft,false);
            Box(width-316,617,276,68,panel);Box(width-316,617,5,68,Amber);
            Txt("МЕХ    /    01",width-292,622,226,26,15,Amber);
            Txt("БАСТИОН   МК. IV",width-292,644,250,33,22,Paper);
        }
        void Summary()
        {
            float cx=width*.5f;bool hold=page==Page.Pause;
            Box(-left/scale,-top/scale,width+left*2/scale+200,720+top*2/scale+200,new Color(.01f,.035f,.064f,.64f));
            Box(cx-267,115,534,485,panel);Box(cx-267,115,534,5,hold?Amber:match.Result==1?Red:Ice);
            Mid(hold?"ПАУЗА":match.Result<0?"НИЧЬЯ":match.Result==0?"ПОБЕДА":"ПОРАЖЕНИЕ",cx,181,42,Paper,510);
            Mid(match.score[0]+"    :    "+match.score[1],cx,252,45,Ice,450);
            Mid("СБИТО    "+Me.kills+"         МАЯКИ    "+Me.claims,cx,318,19,Paper,455);
            Mid(TitanCity.Title(map)+"     /     6 × 6",cx,357,19,Muted,460);
            Fill(NextBtn,Amber);Mid(hold?"ПРОДОЛЖИТЬ":"ЕЩЁ БОЙ",cx,440,25,Ink,410);
            Fill(HomeBtn,Hex(0x223749));Mid("В АНГАР",cx,523,21,Paper);
        }
        void Pad(Vector2 p,float r,string name,string hint,Color c)
        {
            Rect area=new Rect(p.x-r,p.y-r,2*r,2*r);
            Fill(area,panel,disk);Fill(area,c,stroke);
            Mid(name,p.x,p.y-9,r>63?21:17,c,2*r);Mid(hint,p.x,p.y+16,15,Paper,2*r);
        }
        static Rect Round(Vector2 p,float r)=>new Rect(p.x-r,p.y-r,2*r,2*r);
        void Interface()
        {
            var s=Me.suit;
            float mid=width/2;
            if(hitPulse>0){
                Color hurt=new Color(1,.08f,.03f,hitPulse*1.65f);
                Box(0,0,width,9,hurt);Box(0,711,width,9,hurt);Box(0,0,8,720,hurt);Box(width-8,0,8,720,hurt);
            }
            for(int n=0;n<3;n++){
                Vector3 v=cam.WorldToScreenPoint(flags[n]+Vector3.up*7.9f);
                if(v.z<0)continue;
                Vector2 p=ToGui(v);if(p.y>530)continue; p.y=Max(185,p.y);
                Fill(Round(p,19),panel,disk);Fill(Round(p,19),beaconTints[n],stroke);Mid(Letters[n],p.x,p.y,21,beaconTints[n]);
            }
            foreach(var b in crew){
                if(b==Me || b.suit.Down)continue;
                Vector3 v=cam.WorldToScreenPoint(b.p+Vector3.up*3.92f);
                if(v.z<=0 || v.z>92)continue;
                var p=ToGui(v);
                if(p.x<15 || p.x>width-15 || p.y<110 || p.y>658 || Blocked(cam.transform.position,b.Body))continue;
                bool locked=Me.target==b.id && !s.Down;
                Color c=b.Team==0?Ice:Red;
                float wide=locked?95:45;
                Box(p.x-wide/2-2,p.y-3,wide+4,8,Ink);
                Box(p.x-wide/2,p.y-1,wide*b.suit.hp/TitanMatch.Suit.Hull,4,c);
                if(!locked)continue;
                var q=ToGui(cam.WorldToScreenPoint(b.Body));
                int size=RoundToInt(Clamp(1510/v.z,29,88));
                Color tag=Me.lockTime>=1?Amber:c;
                for(int i=-1;i<=1;i+=2)for(int k=-1;k<=1;k+=2){
                    Box(q.x+i*size-(i>0?14:0),q.y+k*size,14,3,tag);
                    Box(q.x+i*size,q.y+k*size-(k>0?12:0),3,14,tag);
                }
                float x=q.x+size+11;
                Box(x,q.y-16,84,33,panel);Mid(RoundToInt((Me.p-b.p).magnitude)+" м",x+42,q.y,20,Paper);
                Box(q.x-size,q.y+size+9,2*size*Me.lockTime,4,Amber);
            }
            Box(mid-165,20,330,53,panel);
            Box(mid-165,20,86,4,Ice);Box(mid+79,20,86,4,Red);
            int secs=CeilToInt(match.remaining);
            Mid(match.score[0].ToString(),mid-121,48,29,Ice);Mid(match.score[1].ToString(),mid+121,48,29,Red);
            Mid((secs/60)+":"+(secs%60).ToString("00"),mid,47,28,Paper);
            for(int i=0;i<3;i++){
                float x=mid+(i-1)*53;
                Box(x-23,76,46,33,panel);Mid(Letters[i],x,92,20,beaconTints[i]);
                var f=match.points[i];
                Box(x-23,108,46*Abs(f.progress),3,f.progress>0?Ice:Red);
                if(f.contested&&!s.Down && (Me.p-flags[i]).sqrMagnitude<=TitanMatch.Radius*TitanMatch.Radius){
                    Box(mid-157,118,314,31,panel);
                    Mid(Letters[i]+"   "+f.allies+" : "+f.opponents+"   ·   УБЕРИТЕ ВРАГА",mid,133,16,Amber,312);
                }
            }
            Fill(PauseBtn,panel);Box(width-68,42,6,22,Paper);Box(width-56,42,6,22,Paper);
            Txt(rate,width-216,29,114,45,16,Paper,TextAnchor.MiddleCenter);
            Box(27,24,263,98,panel);Box(27,24,4,98,Ice);
            Txt("БАСТИОН",45,29,143,36,20,Paper);
            Txt(s.hp+" / 600",167,30,104,33,18,Paper,TextAnchor.MiddleRight);
            Box(45,67,226,8,Hex(0x354552));Box(45,67,226f*s.hp/600,8,s.hp<165?Red:Ice);
            Box(45,81,226f*s.armour/165,4,Amber);
            Txt("БРОНЯ",45,90,77,23,14,s.armour>0?Paper:Red);
            Txt("ПРИВОД",114,90,78,23,14,s.legs>0?Paper:Red);
            Txt("РАКЕТЫ",199,90,80,23,14,s.pod>0?Paper:Red);
            if(feedTimer>0){Box(mid-203,131,406,35,panel);Mid(feed,mid,148,17,Paper,400);}
            if(s.Down){
                Box(mid-222,335,444,57,panel);
                Mid("ВОЗВРАЩЕНИЕ   /   "+CeilToInt(s.wait),mid,362,25,Paper,437);return;
            }
            Color ret=hitMark>0?Amber:Paper;
            Box(mid-21,359,12,2,ret);Box(mid+9,359,12,2,ret);Box(mid-1,339,2,12,ret);Box(mid-1,369,2,12,ret);
            Fill(Round(StickCentre,98),new Color(.025f,.07f,.09f,.43f),disk);
            Fill(Round(StickCentre,98),new Color(.83f,.95f,1,.63f),stroke);
            Fill(Round(StickCentre+new Vector2(stick.x,-stick.y)*69,32),new Color(.86f,.96f,1,.76f),disk);
            Pad(Trigger,77,"ОГОНЬ","ПУШКА",firing?Flame:Amber);
            if(blockedPorts>0){
                Box(mid-141,401,282,31,panel);
                Mid("ПРЕГРАДА НА СТАРТЕ   "+blockedPorts+" / 6",mid,416,16,Amber,280);
            }
            Pad(Salvo,59,"ЗАЛП",s.pod<=0?"СЛОМАН":Me.rack>0?CeilToInt(Me.rack)+" с":Me.lockTime>=1?"ГОТОВ":"ЗАХВАТ",s.pod<=0?Red:Me.lockTime>=1 && Me.rack<=0?Amber:Muted);
            Pad(Heal,54,"РЕМОНТ",Me.repair>0?CeilToInt(Me.repair)+" с":"+110",Me.repair>0?Muted:Ice);
            if(s.protect>0)Mid("ЗАЩИТА",mid,653,17,Ice);
            else if(Me.target>=0){
                string section=tilt<10?"ПУСКОВАЯ":tilt>18?"ПРИВОД":"КОРПУС";
                Box(mid-78,635,156,35,panel);Mid(section,mid,652,16,Me.lockTime>=1?Amber:Paper);
            }
        }
    }
}
