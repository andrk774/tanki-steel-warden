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
        public static void Configure(Camera camera)
        {
            Poll();Labels();Busy=false;
            if(!browser)return;
            Application.targetFrameRate=Target;
            camera.farClipPlane=Mathf.Clamp(values[15],130,440);
            QualitySettings.shadows=values[14]==0?ShadowQuality.Disable:values[14]==1?ShadowQuality.HardOnly:ShadowQuality.All;
            QualitySettings.shadowDistance=values[14]==0?0:values[14]==1?35:82;
            if(values[16]>0)QualitySettings.masterTextureLimit=Mathf.Max(QualitySettings.masterTextureLimit,1);
        }
    }

    public sealed partial class SandboxBattle
    {
        float sampleSeconds,resolutionScale=1;
        int sampleFrames,initialWidth,initialHeight;
        void MeasureFrames()
        {
            PilotControls.Poll();
            if(!Running||!Application.isFocused)return;
            sampleSeconds+=Time.unscaledDeltaTime;sampleFrames++;
            if(sampleSeconds<2)return;
            float fps=sampleFrames/sampleSeconds;
            sampleFrames=0;sampleSeconds=0;
#if UNITY_WEBGL && !UNITY_EDITOR
            PilotControls.WardenMetrics(fps,UnityEngine.Profiling.Profiler.GetTotalAllocatedMemoryLong()/1048576f,
                Texture.currentTextureMemory/1048576f);
#endif
            PilotControls.Busy=fps<PilotControls.Target*.84f;
            if(!PilotControls.Adaptive||Screen.width<1||Screen.height<1)return;
            if(initialWidth==0||Mathf.Abs(Screen.width/(float)Screen.height-initialWidth/(float)initialHeight)>.04f){
                initialWidth=Screen.width;initialHeight=Screen.height;resolutionScale=1;
            }
            float next=Mathf.Clamp(resolutionScale+(PilotControls.Busy?-.1f:fps>PilotControls.Target*.96f?.05f:0),.65f,1);
            if(Mathf.Abs(next-resolutionScale)<.01f)return;
            resolutionScale=next;
            Screen.SetResolution(Mathf.RoundToInt(initialWidth*next),Mathf.RoundToInt(initialHeight*next),Screen.fullScreen);
        }
        void ResetPilotGraphics()
        {
            if(resolutionScale<1&&initialWidth>0)Screen.SetResolution(initialWidth,initialHeight,Screen.fullScreen);
            PilotControls.Busy=false;
            BrowserGraphics.Apply();
        }
    }
}
