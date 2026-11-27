using UnityEditor;
using UnityEngine;
namespace TankiIntegration.Editor
{
    public static class BattleAudioInstaller
    {
        public static void Install()
        {
            const string path="Assets/Resources/BattleAudio.asset";
            var bank=AssetDatabase.LoadAssetAtPath<BattleAudioBank>(path);
            if(!bank){bank=ScriptableObject.CreateInstance<BattleAudioBank>();AssetDatabase.CreateAsset(bank,path);}
            bank.shots=new[]{Clip("Weapons/Smoky/SmokyShot.wav"),Clip("Weapons/Twins/TwinsShot.wav"),Clip("Weapons/Railgun/RailgunShot.wav"),Clip("Weapons/Firebird/FirebirdShot.mp3"),Clip("Weapons/Vulcan/VulcanShot.wav"),Clip("Hits/DestructionSound.wav")};
            bank.engine=Clip("Engine/Engine1.wav");bank.impact=Clip("Hits/TakingHit.wav");bank.hitMarker=Clip("Hits/Hitmarker sound.wav");bank.charge=Clip("Weapons/Railgun/RailgunCharge.wav");
            bank.shotGains=new float[bank.shots.Length];var report=new Levels();
            for(int i=0;i<bank.shots.Length;i++){var level=Measure(bank.shots[i]);bank.shotGains[i]=level.gain;report.clips.Add(level);}
            var engine=Measure(bank.engine);bank.engineGain=engine.gain;report.clips.Add(engine);
            var impact=Measure(bank.impact);bank.impactGain=impact.gain;report.clips.Add(impact);
            var marker=Measure(bank.hitMarker);bank.hitMarkerGain=marker.gain;report.clips.Add(marker);
            var charge=Measure(bank.charge);bank.chargeGain=charge.gain;report.clips.Add(charge);
            System.IO.Directory.CreateDirectory("Builds");System.IO.File.WriteAllText("Builds/audio-levels.json",JsonUtility.ToJson(report,true));
            EditorUtility.SetDirty(bank);AssetDatabase.SaveAssets();
            Debug.Log("SANDBOX_AUDIO_BANK: 10 existing audio assets linked");
        }
        [System.Serializable] class Levels {public System.Collections.Generic.List<Level> clips=new System.Collections.Generic.List<Level>();}
        [System.Serializable] class Level {public string name;public float peak,rms,gain,seconds;}
        static Level Measure(AudioClip clip)
        {
            clip.LoadAudioData();var samples=new float[clip.samples*clip.channels];
            if(!clip.GetData(samples,0))throw new System.Exception("Cannot measure audio "+clip.name);
            double energy=0;float peak=0;foreach(float sample in samples){energy+=sample*sample;peak=Mathf.Max(peak,Mathf.Abs(sample));}
            float rms=(float)System.Math.Sqrt(energy/samples.Length);
            return new Level{name=clip.name,seconds=clip.length,peak=peak,rms=rms,gain=Mathf.Min(2,.2f/Mathf.Max(.001f,rms),.7f/Mathf.Max(.001f,peak))};
        }
        static AudioClip Clip(string name)
        {
            var clip=AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/Audio/Sounds/"+name);
            if(!clip)throw new System.Exception("Missing combat audio "+name);return clip;
        }
    }
}
