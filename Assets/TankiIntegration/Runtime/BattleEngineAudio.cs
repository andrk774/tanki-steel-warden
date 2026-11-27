using UnityEngine;
namespace TankiIntegration
{
    [DefaultExecutionOrder(200)]
    public sealed class BattleEngineAudio : MonoBehaviour
    {
        BattleTank tank;AudioSource engine,tracks;AudioClip trackClip;bool started;float engineGain=1;
        public bool Audible=>engine && engine.isPlaying;
        public float EnginePitch=>engine?engine.pitch:0;
        public void Configure(BattleTank owner)
        {
            tank=owner;var bank=Resources.Load<BattleAudioBank>("BattleAudio");
            if(!bank || !bank.engine)return;
            engine=Loop(bank.engine);
            engineGain=bank.engineGain;
            const int count=11025;var samples=new float[count];var random=new System.Random(58);float noise=0;
            for(int i=0;i<count;i++)
            {
                float t=i/22050f;noise=Mathf.Lerp(noise,(float)random.NextDouble()*2-1,.25f);
                float click=Mathf.Pow(Mathf.Max(0,Mathf.Cos(t*Mathf.PI*32)),18);
                samples[i]=noise*(.15f+.65f*click)*Mathf.Min(1,Mathf.Min(i,count-1-i)/80f);
            }
            trackClip=AudioClip.Create("Procedural track links",count,1,22050,false);trackClip.SetData(samples,0);tracks=Loop(trackClip);
        }
        AudioSource Loop(AudioClip clip)
        {
            var source=gameObject.AddComponent<AudioSource>();source.playOnAwake=false;source.clip=clip;source.loop=true;
            source.spatialBlend=1;source.minDistance=5;source.maxDistance=60;source.rolloffMode=AudioRolloffMode.Linear;source.dopplerLevel=0;source.volume=0;return source;
        }
        void LateUpdate()
        {
            if(!engine || !tank.battle)return;
            // Restart loops after pause: Unity 2021 WebGL can resume pitched sources
            // with a non-finite sample offset when repeatedly calling UnPause.
            if(tank.dead || !tank.battle.Running)
            {
                if(started){engine.Stop();tracks.Stop();started=false;}
                return;
            }
            float moving=Mathf.Clamp01(Mathf.Abs(tank.chassis.ForwardSpeed)/tank.speed);
            float turning=Mathf.Clamp01(Mathf.Abs(tank.chassis.TurnRate)/85)*.6f;
            float load=Mathf.Max(moving,turning),blend=1-Mathf.Exp(-8*Time.deltaTime);
            engine.pitch=Mathf.Lerp(engine.pitch,.7f+load*.7f,blend);
            engine.volume=(tank.player?.14f:.09f)*(.75f+.25f*load)*engineGain*BattleSoundSettings.Engine;
            tracks.volume=Mathf.Lerp(tracks.volume,(tank.player?.15f:.09f)*load*BattleSoundSettings.Tracks,blend);
            if(BattleSoundSettings.Tracks<=0)tracks.volume=0;
            tracks.pitch=Mathf.Lerp(tracks.pitch,.7f+load,blend);
            if(!started){engine.Play();tracks.Play();started=true;}
        }
        void OnDestroy(){if(trackClip)Destroy(trackClip);}
    }
}
