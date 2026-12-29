#if UNITY_STANDALONE
using UnityEngine;
using System;
using System.IO;

namespace TankiIntegration
{
    public sealed partial class TitanOps
    {
        string testDir;
        int testNo;
        bool fightShot,profile;
        float profileStart,previous;
        int measures;
        readonly float[] intervals=new float[4000];
        void TestStart()
        {
            profile=Array.IndexOf(Environment.GetCommandLineArgs(),"-titans-profile")>=0;
            if(!profile && Array.IndexOf(Environment.GetCommandLineArgs(),"-titans-check")<0)return;
            testDir=Path.GetFullPath("TitanScreens");Directory.CreateDirectory(testDir);
            UnityEngine.Random.InitState(40);LoadCity(0);autoTicks=1;
        }
        void TestFrame()
        {
            if(testDir==null)return;
            autoTicks++;
            if(autoTicks==6){
                ScreenCapture.CaptureScreenshot(Path.Combine(testDir,"hangar"+map+".png"));
            }
            if(autoTicks==10){
                Press(19,PlayBtn.center);
                Press(2,PauseBtn.center);
                if(page!=Page.Pause)throw new Exception("Pause button");
                Press(3,NextBtn.center);
                if(page!=Page.Live)throw new Exception("Resume button");
                strikes=shots=launches=breaches=destroyed=0;
                fightShot=false;
            }
            if(profile && page==Page.Live){
                if(autoTicks==10)profileStart=Time.realtimeSinceStartup;
                float now=Time.realtimeSinceStartup;
                if(now-profileStart>=3 && previous>0 && measures<intervals.Length)intervals[measures++]=now-previous;
                previous=now;
                if(!fightShot && Me.volley>=2 && Me.volley<=4){
                    ScreenCapture.CaptureScreenshot(Path.Combine(testDir,"salvo.png"));fightShot=true;
                }
                if(now-profileStart>33 && measures>0){
                    Array.Sort(intervals,0,measures);
                    float total=0;
                    for(int j=0;j<measures;j++)total+=intervals[j];
                    Debug.Log("TITANS40 PROFILE "+Screen.width+"x"+Screen.height+" frames="+measures+
                        " map="+map+" quality="+QualitySettings.names[QualitySettings.GetQualityLevel()]+" eco="+eco+" level="+level+" target="+Application.targetFrameRate+" pilots="+(sixTracks?6:crew.Length)+" changes="+objectiveChanges+" trails="+(trailsOff?0:sixTracks?6:crew.Length)+" seconds="+total+" avg="+(measures/total)+" p50ms="+intervals[measures/2]*1000+
                        " p95ms="+intervals[measures*95/100]*1000+" p99ms="+intervals[measures*99/100]*1000+" gpu="+SystemInfo.graphicsDeviceName);
                    ReportSamples();
                    Application.Quit();testDir=null;
                }
                return;
            }
            if(page==Page.Live){
                if(!fightShot && clock>=4 && Me.target>=0 && Me.lockTime>=1 && !Me.suit.Down){
                    ScreenCapture.CaptureScreenshot(Path.Combine(testDir,"battle"+map+".png"));fightShot=true;
                }
                // Run a complete match with the same fixed steps as the player.
                for(int k=0;k<(clock<11?4:35) && !match.Finished;k++)Tick(StepTime);
            }else if(page==Page.Result){
                if(testNo==0){ScreenCapture.CaptureScreenshot(Path.Combine(testDir,"score"+map+".png"));testNo=1;return;}
                Debug.Log("TITANS40 LIVE map="+map+" elapsed="+clock+" score="+match.score[0]+"-"+match.score[1]+
                    " shots="+shots+" hits="+strikes+" salvos="+launches+" destroyed="+destroyed+" modules="+breaches);
                if(strikes==0 || launches==0 || breaches==0 || destroyed==0 || match.score[0]+match.score[1]==0)
                    throw new Exception("Incomplete combat smoke test");
                if(map==1){Debug.Log("TITANS40 SMOKE PASS");Application.Quit();return;}
                LoadCity(1);testNo=0;autoTicks=1;
            }
        }
    }
}
#endif
