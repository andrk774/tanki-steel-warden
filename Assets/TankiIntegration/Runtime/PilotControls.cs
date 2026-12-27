using System;
using System.Runtime.InteropServices;
using UnityEngine;

namespace TankiIntegration
{
    // Read one coherent snapshot per frame, even when the tank updates before its HUD.
    internal static class PilotControls
    {
        static readonly float[] values = new float[18];
        static readonly string[] keys = {"W","S","A","D","Space","1","2","3","4","P"};
        static int frame=-1;
        static bool browser;
        public static float Flash=1,Motion=1,TextScale=1,Jitter;
        public static bool Busy;
        public static int Pressure;
        public static int Shadows=>Mathf.Clamp((int)values[14],0,2);
        public static float Range=>Mathf.Clamp(values[15],130,440);
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] internal static extern void WardenMetrics(float fps,float allocatedMiB,float texturesMiB);
        [DllImport("__Internal")] static extern int WardenPoll([Out] float[] data);
        [DllImport("__Internal")] static extern void WardenLabel(int index,[Out] byte[] data);
#endif
        public static void Labels()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            var bytes=new byte[24];
            for(int i=0;i<keys.Length;i++){
                WardenLabel(i,bytes);
                int n=Array.IndexOf(bytes,(byte)0);
                if(n>0)keys[i]=System.Text.Encoding.UTF8.GetString(bytes,0,n);
            }
#endif
        }
        public static string Key(int i)=>keys[i];
        public static void Poll()
        {
            if(frame==Time.frameCount)return;
            frame=Time.frameCount;
#if UNITY_WEBGL && !UNITY_EDITOR
            browser=WardenPoll(values)==1;
#endif
            if(!browser)return;
            Flash=values[9];Motion=values[10];TextScale=values[11];Jitter=values[17];
        }
        public static bool Thermal=>browser&&((int)values[3]&256)!=0;
        public static bool Night=>browser&&((int)values[3]&512)!=0;
        public static bool CenterDot=>browser && ((int)values[3]&128)!=0;
        public static bool Focus=>browser && ((int)values[3]&64)!=0;
        public static bool ToggleFocus(){
            Poll();return browser?((int)values[3]&32)!=0:Input.GetKeyDown(KeyCode.F2);
        }
        public static void SaveFocus(bool enabled){
#if UNITY_WEBGL && !UNITY_EDITOR
            if(browser)WardenFocus(enabled?1:0);
#endif
        }
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void WardenFocus(int enabled);
#endif
        public static float Axis(bool vertical){
            Poll();
            if(browser)return Mathf.Clamp(values[vertical?0:1],-1,1);
            bool precise=Input.GetKey(KeyCode.LeftShift)||Input.GetKey(KeyCode.RightShift);
            return Input.GetAxisRaw(vertical?"Vertical":"Horizontal")*(precise?.45f:1);
        }
        public static bool Fire(){
            Poll();return (browser?values[2]>0:Input.GetKey(KeyCode.Space))||Input.GetMouseButton(0);
        }
        public static bool Tap(int slot){
            Poll();
            if(browser)return ((int)values[3]&(1<<slot))!=0;
            return slot==4?Input.GetKeyDown(KeyCode.P):Input.GetKeyDown((KeyCode)((int)KeyCode.Alpha1+slot))||slot==0&&Input.GetKeyDown(KeyCode.F);
        }
        public static Vector3 Aim{
            get{
                Poll();
                if(!browser)return Input.mousePosition;
                Vector2 center=new Vector2(Screen.width,Screen.height)*.5f;
                Vector2 delta=values[4]>0?Vector2.Scale(center,new Vector2(values[5],values[6])):(Vector2)Input.mousePosition-center;
                delta.y*=values[8];
                Vector2 p=center+delta*values[7];
                return new Vector3(Mathf.Clamp(p.x,0,Screen.width),Mathf.Clamp(p.y,0,Screen.height),0);
            }
        }
        public static int Target=>browser?(int)values[12]:Application.targetFrameRate;
        public static bool Adaptive=>browser&&values[13]>0;
        // Decouple the mobile effects budget from the presentation rate.
        public static bool Lean=>browser && values[16]>0 && Shadows==0;
        public static bool Compact=>Lean||Target<=45;
        public static void Configure(Camera camera)
        {
            Poll();Labels();Busy=false;Pressure=0;
            if(!browser)return;
            Application.targetFrameRate=Target;
            if(Lean){
                camera.allowHDR=camera.allowMSAA=false;
                QualitySettings.pixelLightCount=1;
                QualitySettings.antiAliasing=0;
            }
            camera.farClipPlane=Mathf.Clamp(values[15],130,440);
            QualitySettings.shadows=values[14]==0?ShadowQuality.Disable:values[14]==1?ShadowQuality.HardOnly:ShadowQuality.All;
            QualitySettings.shadowDistance=values[14]==0?0:values[14]==1?35:82;
            if(values[16]>0)QualitySettings.masterTextureLimit=Mathf.Max(QualitySettings.masterTextureLimit,1);
        }
    }

    // A slow frame alone should never toggle a quality tier.
    internal struct FrameBudget
    {
        public int tier;
        int slow,fast;
        public int Observe(float fps,int goal,bool enabled)
        {
            if(!enabled||goal<=0){tier=slow=fast=0;return 0;}
            slow=fps<goal*.84f?slow+1:0;
            fast=fps>=goal*.96f?fast+1:0;
            if(slow>=2 || slow>0&&fps<goal*.55f){
                tier=Mathf.Min(3,tier+(fps<goal*.55f?2:1));slow=0;
            }
            if(fast>=6){if(tier>0)tier--;fast=0;}
            return tier;
        }
    }

    public sealed partial class SandboxBattle
    {
        FrameBudget budget;
        float sampleSeconds,resolutionScale=1;
        int sampleFrames,initialWidth,initialHeight,requestedWidth,requestedHeight;
        void MeasureFrames()
        {
            PilotControls.Poll();
            if(!Running||!Application.isFocused||Screen.width<1||Screen.height<1){
                sampleSeconds=0;sampleFrames=0;return;
            }
            sampleSeconds+=Time.unscaledDeltaTime;sampleFrames++;
            // Reach a sustainable tier sooner on a cold foundry spawn. Keep
            // the two-second window once the initial quality choice is made.
            bool foundry=cup!=null&&cup.atlas==8;
            if(sampleSeconds<((foundry||PilotControls.Lean)&&budget.tier<2&&PilotControls.Adaptive?1.0f:2f))return;
            float fps=sampleFrames/sampleSeconds;
            sampleFrames=0;sampleSeconds=0;
#if UNITY_WEBGL && !UNITY_EDITOR
            PilotControls.WardenMetrics(fps,UnityEngine.Profiling.Profiler.GetTotalAllocatedMemoryLong()/1048576f,
                Texture.currentTextureMemory/1048576f);
            int tier=budget.Observe(fps,PilotControls.Target,PilotControls.Adaptive);
            if(Application.targetFrameRate!=PilotControls.Target)Application.targetFrameRate=PilotControls.Target;
            PilotControls.Busy=tier>=2;
            PilotControls.Pressure=tier;
            int level=BrowserGraphics.Level;
            int shadows=Mathf.Max(0,PilotControls.Shadows-(tier>=2?1:0));
            if(PilotControls.Compact){
                shadows=Mathf.Min(shadows,1);
                if(tier>0||level==0)shadows=0;
            }
            if(tier==3||(tier>=2&&PilotControls.Compact))shadows=0;
            var mode=shadows==0?ShadowQuality.Disable:shadows==1?ShadowQuality.HardOnly:ShadowQuality.All;
            if(QualitySettings.shadows!=mode)QualitySettings.shadows=mode;
            float shadowRange=shadows==0?0:shadows==1?35:82;
            QualitySettings.shadowDistance=tier==0?shadowRange:Mathf.Min(shadowRange,tier==1?30:18);
            QualitySettings.lodBias=Mathf.Max(.5f,(level==0?.6f:level==1?1:1.5f)*(1-.18f*tier));
            QualitySettings.pixelLightCount=PilotControls.Compact?1:Mathf.Max(1,(level==0?1:level==1?2:4)-tier);
            // Keep gameplay geometry visible even in economy mode.
            cameraRig.farClipPlane=Mathf.Max(130,PilotControls.Range*(1-.15f*tier));
            if(initialWidth==0||Mathf.Abs(Screen.width-requestedWidth)>2||Mathf.Abs(Screen.height-requestedHeight)>2){
                initialWidth=requestedWidth=Screen.width;
                initialHeight=requestedHeight=Screen.height;
                resolutionScale=1;
            }
            // Skip one framebuffer resize on economy devices. Keep the HUD resolution floor.
            float next=tier==0?1:PilotControls.Compact?(tier==1?.82f:.65f):tier==1?.9f:tier==2?.78f:.65f;
            if((foundry||PilotControls.Lean)&&tier>=1&&PilotControls.Compact){
                // Keep a legible floor. The instruments live in native-resolution DOM.
                // Lower only the scene buffer at sustained overload, never the touch UI.
                float floor=Mathf.Min(1,(tier==3?200f:220f)/Mathf.Max(1,initialHeight));
                // The first reduction must respect the same floor as the second.
                next=Mathf.Max(floor,tier==1?.82f:tier==2?.71f:.56f);
            }
            if(next==resolutionScale)return;
            resolutionScale=next;
            requestedWidth=Mathf.Max(1,Mathf.RoundToInt(initialWidth*next));
            requestedHeight=Mathf.Max(1,Mathf.RoundToInt(initialHeight*next));
            Screen.SetResolution(requestedWidth,requestedHeight,Screen.fullScreen);
#endif
        }
        void ResetPilotGraphics()
        {
            if(resolutionScale<1&&initialWidth>0&&Screen.width==requestedWidth&&Screen.height==requestedHeight)
                Screen.SetResolution(initialWidth,initialHeight,Screen.fullScreen);
            PilotControls.Busy=false;PilotControls.Pressure=0;
            BrowserGraphics.Apply();
        }
    }
}
