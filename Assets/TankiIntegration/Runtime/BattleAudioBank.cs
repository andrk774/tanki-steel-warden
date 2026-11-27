using UnityEngine;
namespace TankiIntegration
{
    public sealed class BattleAudioBank : ScriptableObject
    {
        public AudioClip[] shots;
        public AudioClip engine,impact,hitMarker,charge;
        public float[] shotGains;public float engineGain=1,impactGain=1,hitMarkerGain=1,chargeGain=1;
    }
}
