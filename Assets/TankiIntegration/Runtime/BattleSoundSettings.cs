using UnityEngine;
namespace TankiIntegration
{
    public static class BattleSoundSettings
    {
        // All vehicles and weapon loops share a single settings snapshot per frame.
        static int sampledFrame=-1;
        static float engine,tracks,weapons;
        static void Sample()
        {
            if(sampledFrame==Time.frameCount)return;
            sampledFrame=Time.frameCount;
            engine=Read("Battle.Audio.Engine",1);
            tracks=Read("Battle.Audio.Tracks",1);
            weapons=Read("Battle.Audio.Weapons",1);
        }
        public static float Engine {get{Sample();return engine;}}
        public static float Tracks {get{Sample();return tracks;}}
        public static float Weapons {get{Sample();return weapons;}}
        public static float Master=>Read("GarageVolume",.7f);
        static float Read(string key,float fallback)=>Mathf.Clamp01(PlayerPrefs.GetFloat(key,fallback));
        public static void Set(string key,float value)
        {
            PlayerPrefs.SetFloat(key,Mathf.Clamp01(value));
            sampledFrame=-1;
            AudioListener.volume=Master;
        }
        public static void Save()=>PlayerPrefs.Save();
    }
}
