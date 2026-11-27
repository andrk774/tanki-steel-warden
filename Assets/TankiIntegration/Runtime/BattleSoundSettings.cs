using UnityEngine;
namespace TankiIntegration
{
    public static class BattleSoundSettings
    {
        public static float Master=>Read("GarageVolume",.7f);
        public static float Engine=>Read("Battle.Audio.Engine",1);
        public static float Tracks=>Read("Battle.Audio.Tracks",1);
        public static float Weapons=>Read("Battle.Audio.Weapons",1);
        static float Read(string key,float fallback)=>Mathf.Clamp01(PlayerPrefs.GetFloat(key,fallback));
        public static void Set(string key,float value)
        {
            PlayerPrefs.SetFloat(key,Mathf.Clamp01(value));
            AudioListener.volume=Master;
        }
        public static void Save()=>PlayerPrefs.Save();
    }
}
