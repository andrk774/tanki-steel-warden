using UnityEngine;
namespace TankiIntegration
{
    // Continuous guns have one source per tank; a five-second flame sample must not
    // be layered again eight times per second.
    public sealed class BattleWeaponLoop : MonoBehaviour
    {
        BattleTank tank;AudioSource source;float lastShot=-10,gain,spin;
        public void Sustain(BattleTank owner,AudioClip clip,float volume)
        {
            tank=owner;lastShot=Time.time;gain=volume;
            if(!source){source=gameObject.AddComponent<AudioSource>();source.playOnAwake=false;source.loop=true;source.spatialBlend=1;source.minDistance=8;source.maxDistance=100;source.rolloffMode=AudioRolloffMode.Linear;source.dopplerLevel=0;source.clip=clip;}
            source.volume=gain*BattleSoundSettings.Weapons;
            if(!source.isPlaying){spin=0;source.pitch=.9f;source.Play();}
        }
        void Update()
        {
            if(!source)return;
            if(!tank || tank.dead || !tank.battle.Running){source.Stop();return;}
            float fade=Mathf.Clamp01((.28f-(Time.time-lastShot))/.12f);
            spin=Mathf.MoveTowards(spin,fade,Time.deltaTime*3.5f);
            source.pitch=.9f+.16f*spin;
            source.volume=gain*BattleSoundSettings.Weapons*fade;if(fade<=0)source.Stop();
        }
    }
}
