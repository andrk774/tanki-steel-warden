using UnityEngine;

namespace TankiIntegration
{
    // A GPU-only ring of low resolution frames. No disk writes or GPU readback.
    public sealed class ReplayStrip:MonoBehaviour
    {
        const int Frames=32;
        RenderTexture[] rolling=new RenderTexture[Frames],saved=new RenderTexture[Frames];
        int head,count,first,length,index;
        float due,until,started=-10;
        bool pending;
        public bool Available=>length>0;
        public RenderTexture Current{
            get{
                float age=Time.unscaledTime-started;
                if(age<0||age>=4||length==0)return null;
                index=(first+Mathf.Min(length-1,(int)(age*length/4)))%Frames;
                return saved[index];
            }
        }
        public void Mark(){
            if(!pending)until=Time.unscaledTime+.65f;
            pending=true;
        }
        public void Toggle(){if(Available)started=Current?-10:Time.unscaledTime;}
        void OnRenderImage(RenderTexture src,RenderTexture dst)
        {
            float now=Time.unscaledTime;
            if(now>=due){
                due=now+.119f;
                if(!rolling[head]){
                    var t=new RenderTexture(320,180,0,RenderTextureFormat.ARGB32);
                    t.name="Warden replay";t.Create();rolling[head]=t;
                }
                Graphics.Blit(src,rolling[head]);head=(head+1)%Frames;count=Mathf.Min(count+1,Frames);
                if(pending&&now>=until&&count>0){
                    pending=false;var tmp=saved;saved=rolling;rolling=tmp;
                    first=(head+Frames-count)%Frames;length=count;head=count=0;
                }
            }
            Graphics.Blit(src,dst);
        }
        void OnDestroy(){
            foreach(var a in new[]{rolling,saved})foreach(var t in a)if(t){t.Release();Destroy(t);}
        }
    }
}
