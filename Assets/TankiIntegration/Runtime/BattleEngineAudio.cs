using UnityEngine;
namespace TankiIntegration
{
    [DefaultExecutionOrder(200)]
    public sealed class BattleEngineAudio : MonoBehaviour
    {
        BattleTank tank;AudioSource engine,tracks;AudioClip trackClip;bool started;float engineGain=1;
        float previousSpeed,engineLoad;
        AudioSource diesel;
        AudioClip rumble;
        static AudioClip synth;
        static int users;
        bool holdsClip;
        static AudioClip LinkSound(){
            if(synth)return synth;
            const int count=11025;var samples=new float[count];var random=new System.Random(58);float noise=0;
            for(int i=0;i<count;i++)
            {
                float t=i/22050f;noise=Mathf.Lerp(noise,(float)random.NextDouble()*2-1,.25f);
                float click=Mathf.Pow(Mathf.Max(0,Mathf.Cos(t*Mathf.PI*32)),18);
                samples[i]=noise*(.15f+.65f*click)*Mathf.Min(1,Mathf.Min(i,count-1-i)/80f);
            }
            synth=AudioClip.Create("Procedural track links",count,1,22050,false);synth.SetData(samples,0);return synth;
        }
        public bool Audible=>engine && engine.isPlaying;
        public float EnginePitch=>engine?engine.pitch:0;
        public void Configure(BattleTank owner)
        {
            tank=owner;var bank=Resources.Load<BattleAudioBank>("BattleAudio");
            if(!bank || !bank.engine)return;
            engine=Loop(bank.engine);
            engineGain=bank.engineGain;
            trackClip=LinkSound();users++;holdsClip=true;tracks=Loop(trackClip);
            if(owner.player){
                var data=new float[22050];
                for(int i=0;i<data.Length;i++){
                    float angle=2*Mathf.PI*i/data.Length;
                    float pulse=.7f+.23f*Mathf.Sin(12*angle)+.07f*Mathf.Sin(6*angle);
                    data[i]=pulse*(.46f*Mathf.Sin(48*angle)+.28f*Mathf.Sin(96*angle)+.17f*Mathf.Sin(144*angle)+.09f*Mathf.Sin(241*angle));
                }
                rumble=AudioClip.Create("Diesel load",data.Length,1,22050,false);
                rumble.SetData(data,0);diesel=Loop(rumble);
            }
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
            float cutoff=PilotControls.Busy||BrowserGraphics.Level==0?28:55;
            if(tank.dead || !tank.battle.Running || (!tank.player&&tank.battle.ViewDistanceSquared(transform.position)>cutoff*cutoff))
            {
                if(started){engine.Stop();tracks.Stop();if(diesel)diesel.Stop();started=false;}
                previousSpeed=engineLoad=0;
                return;
            }
            float moving=Mathf.Clamp01(Mathf.Abs(tank.chassis.ForwardSpeed)/tank.speed);
            float turning=Mathf.Clamp01(Mathf.Abs(tank.chassis.TurnRate)/85)*.6f;
            float load=Mathf.Max(moving,turning),blend=1-Mathf.Exp(-8*Time.deltaTime);
            float acceleration=(moving-previousSpeed)/Mathf.Max(.001f,Time.deltaTime);
            previousSpeed=moving;
            float climbing=Mathf.Max(0,-Vector3.Dot(transform.forward,tank.chassis.GroundNormal)*Mathf.Sign(tank.chassis.ForwardSpeed));
            float throttle=Mathf.Clamp01(load+.18f*Mathf.Clamp01(acceleration)+climbing*moving);
            engineLoad=Mathf.Lerp(engineLoad,throttle,1-Mathf.Exp(-(throttle>engineLoad?10:4)*Time.deltaTime));
            float weight=Mathf.InverseLerp(1,2.8f,tank.Mass);
            engine.pitch=Mathf.Lerp(engine.pitch,(.74f+engineLoad*.65f)*(1-.13f*weight),blend);
            engine.volume=(tank.player?.14f:.09f)*(.7f+.3f*engineLoad)*engineGain*BattleSoundSettings.Engine;
            tracks.volume=Mathf.Lerp(tracks.volume,(tank.player?.15f:.09f)*load*BattleSoundSettings.Tracks,blend);
            if(BattleSoundSettings.Tracks<=0)tracks.volume=0;
            tracks.pitch=Mathf.Lerp(tracks.pitch,.7f+load,blend);
            if(diesel){
                diesel.pitch=.83f+.78f*engineLoad;
                diesel.volume=(.055f+.13f*engineLoad+.06f*climbing)*engineGain*BattleSoundSettings.Engine;
            }
            if(!started){engine.Play();tracks.Play();if(diesel)diesel.Play();started=true;}
        }
        void OnDestroy(){if(rumble)Destroy(rumble);if(holdsClip&&--users==0){Destroy(synth);synth=null;}}
    }
}
