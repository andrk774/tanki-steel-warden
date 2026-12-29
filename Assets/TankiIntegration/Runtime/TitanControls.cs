using UnityEngine;
using static UnityEngine.Mathf;
namespace TankiIntegration
{
    public sealed partial class TitanOps
    {
        float width,scale,left,top;
        int walkId=-1,lookId=-1,gunId=-1;
        bool eco,lowPower;
        float fps,sample,lagTime,goodTime;
        int frames,nativeHeight,nativeWidth,level;
        string rate="—";
        Rect PlayBtn=>new Rect(63,506,411,80);
        Rect MapBtn=>new Rect(63,401,411,76);
        Rect GraphicsBtn=>new Rect(width-201,27,162,46);
        Rect PauseBtn=>new Rect(width-92,25,64,56);
        Rect HomeBtn=>new Rect(width*.5f-206,492,412,66);
        Rect NextBtn=>new Rect(width*.5f-206,402,412,76);
        Vector2 StickCentre=>new Vector2(159,551);
        Vector2 Trigger=>new Vector2(width-143,555);
        Vector2 Salvo=>new Vector2(width-300,604);
        Vector2 Heal=>new Vector2(width-110,395);
        void Layout()
        {
            var area=Screen.safeArea;
            if(area.height<=0 || area.width<=0)area=new Rect(0,0,Screen.width,Screen.height);
            scale=Min(area.height/720f,area.width/1070f);width=area.width/scale;
            left=area.x;top=Screen.height-area.yMax+(area.height-720*scale)*.5f;
        }
        Vector2 ToGui(Vector2 p)=>new Vector2((p.x-left)/scale,(Screen.height-p.y-top)/scale);
        void ApplyQuality()
        {
            if(nativeHeight==0){
                nativeWidth=Screen.width;nativeHeight=Screen.height;
                lowPower=PlayerPrefs.GetInt("Titans40.Eco",SystemInfo.systemMemorySize>0 && SystemInfo.systemMemorySize<=3200?1:0)!=0;
            }
            eco=lowPower || level>0;
            QualitySettings.vSyncCount=0;QualitySettings.antiAliasing=0;
            QualitySettings.shadows=ShadowQuality.Disable;
            QualitySettings.pixelLightCount=1;QualitySettings.anisotropicFiltering=AnisotropicFiltering.Disable;
            Application.targetFrameRate=lowPower || level==2?30:60;
            if(Application.isMobilePlatform){
                int h=Min(nativeHeight,lowPower||level==2?540:level==1?640:810);
                int w=Max(2,RoundToInt(nativeWidth*h/(float)nativeHeight/2)*2);
                if(Abs(Screen.height-h)>1)Screen.SetResolution(w,h,true);
            }
            sample=lagTime=goodTime=0;frames=0;
        }
        // Per-match counters. The last bin includes intervals >= 500 ms.
        public sealed class FrameStats
        {
            readonly int[] ms=new int[501];
            int samples,slow;
            public void Clear(){System.Array.Clear(ms,0,ms.Length);samples=slow=0;}
            public void Add(double seconds)
            {
                if(!(seconds>0))return;
                samples++;ms[Min(500,RoundToInt((float)(seconds*1000)))]++;
                if(seconds>.05f)slow++;
            }
            public int Percentile(int percent)
            {
                int need=(samples*percent+99)/100;
                for(int i=0;i<ms.Length;i++)if((need-=ms[i])<=0)return i;
                return 500;
            }
            public override string ToString()=>samples==0?"n/a":
                $"n={samples},p95={Percentile(95)},p99={Percentile(99)},>50ms={slow}";
        }
        readonly FrameStats liveFrames=new FrameStats(), rocketFrames=new FrameStats(), burstFrames=new FrameStats(),
            combinedFrames=new FrameStats(), cpuTime=new FrameStats(), gpuTime=new FrameStats();
        readonly FrameTiming[] timings=new FrameTiming[1];
        bool burstFrame,rocketFrame,profileHardware;
        void ResetSamples()
        {
            liveFrames.Clear();rocketFrames.Clear();burstFrames.Clear();combinedFrames.Clear();cpuTime.Clear();gpuTime.Clear();
            burstFrame=rocketFrame=false;
            profileHardware=Debug.isDebugBuild;
#if UNITY_STANDALONE
            profileHardware|=profile;
#endif
        }
        void Measure(float dt)
        {
            // Interval belongs to the preceding frame. Skip warmup and suspended frames.
            if(page==Page.Live&&clock>=3&&dt>0){
                liveFrames.Add(dt);
                if(rocketFrame)rocketFrames.Add(dt);
                if(burstFrame)burstFrames.Add(dt);
                if(rocketFrame&&burstFrame)combinedFrames.Add(dt);
                if(profileHardware){
                    FrameTimingManager.CaptureFrameTimings();
                    if(FrameTimingManager.GetLatestTimings(1,timings)>0){
                        cpuTime.Add(timings[0].cpuFrameTime*.001);
                        gpuTime.Add(timings[0].gpuFrameTime*.001);
                    }
                }
            }
            burstFrame=rocketFrame=false;
        }
        void ReportSamples()=>Debug.Log($"TITANS40 frames ms map={map} total[{liveFrames}] rockets[{rocketFrames}] bursts[{burstFrames}] both[{combinedFrames}] CPU[{cpuTime}] GPU[{gpuTime}]");
        void FrameBudget()
        {
            Layout();
            float dt=Time.unscaledDeltaTime;Measure(dt);
            if(dt>.35f || dt<=0 || page==Page.Pause)return;
            frames++;sample+=dt;
            if(sample<1)return;
            fps=frames/sample;rate=RoundToInt(fps)+" FPS";sample=0;frames=0;
            if(lowPower || !Application.isMobilePlatform || page!=Page.Live)return;
            lagTime=fps<(level==0?46:34)?lagTime+1:0;
            goodTime=fps>(level==2?28:55)?goodTime+1:0;
            if(lagTime>=3 && level<2){level++;ApplyQuality();}
            else if(goodTime>=16 && level>0){level--;ApplyQuality();}
        }
        void ResetInput(){walkId=gunId=lookId=-1;stick=Vector2.zero;launch=firing=triggerPressed=repair=false;}
        void Press(int id,Vector2 p)
        {
            if(page==Page.Hangar){
                if(PlayBtn.Contains(p))Begin();
                else if(MapBtn.Contains(p)){LoadCity(1-map);PlayerPrefs.SetInt("Titans40.Map",map);PlayerPrefs.Save();}
                else if(GraphicsBtn.Contains(p)){
                    lowPower=!lowPower;level=0;PlayerPrefs.SetInt("Titans40.Eco",lowPower?1:0);PlayerPrefs.Save();ApplyQuality();
                }
                return;
            }
            if(page!=Page.Live){
                if(HomeBtn.Contains(p)){Pause(false);Hangar();}
                else if(NextBtn.Contains(p)){if(page==Page.Pause)Pause(false);else Begin();}
                return;
            }
            if(PauseBtn.Contains(p)){Pause(true);return;}
            if(Me.suit.Down)return;
            if(Vector2.Distance(p,Trigger)<90){gunId=id;triggerPressed=true;}
            else if(Vector2.Distance(p,Salvo)<71)launch=true;
            else if(Vector2.Distance(p,Heal)<63)repair=true;
            else if(p.x<width*.4f && p.y>295 && walkId<0)walkId=id;
            else if(lookId<0)lookId=id;
        }
        void InputFrame()
        {
            if(Auto)return;
            if(Input.GetKeyDown(KeyCode.Escape)){
                if(page==Page.Hangar)Application.Quit();
                else if(page==Page.Result)Hangar();
                else Pause(page==Page.Live);
                return;
            }
            if(page==Page.Hangar && Input.GetKeyDown(KeyCode.Return)){Begin();return;}
            bool hasWalk=false,hasLook=false,hasGun=false;
            int count=Input.touchCount;
            for(int n=0;n<count;n++){
                var t=Input.GetTouch(n);int id=t.fingerId;
                if(t.phase==TouchPhase.Ended || t.phase==TouchPhase.Canceled)continue;
                Vector2 p=ToGui(t.position);
                if(t.phase==TouchPhase.Began)Press(id,p);
                if(id==walkId){hasWalk=true;stick=Vector2.ClampMagnitude((p-StickCentre)/97,1);stick.y=-stick.y;}
                if(id==lookId){hasLook=true;heading+=t.deltaPosition.x/scale*.21f;tilt-=t.deltaPosition.y/scale*.11f;}
                if(id==gunId)hasGun=true;
            }
            if(!hasWalk){walkId=-1;stick=Vector2.zero;}
            if(!hasLook)lookId=-1;
            if(!hasGun)gunId=-1;
            if(count==0 && !Application.isMobilePlatform){
                var m=ToGui(Input.mousePosition);
                if(Input.GetMouseButtonDown(0))Press(999,m);
                hasGun=Input.GetMouseButton(0) && Vector2.Distance(m,Trigger)<90;
                if(Input.GetMouseButton(1)){heading+=Input.GetAxisRaw("Mouse X")*3;tilt-=Input.GetAxisRaw("Mouse Y")*2;}
                stick=Vector2.ClampMagnitude(new Vector2(Input.GetAxisRaw("Horizontal"),Input.GetAxisRaw("Vertical")),1);
            }
            tilt=Clamp(tilt,2,31);
            firing=hasGun || Input.GetKey(KeyCode.Space);
            if(page==Page.Live){launch|=Input.GetKeyDown(KeyCode.Q);repair|=Input.GetKeyDown(KeyCode.E);}
        }
    }
}
