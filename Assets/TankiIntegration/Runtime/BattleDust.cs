using UnityEngine;
namespace TankiIntegration
{
    public sealed class BattleDust:MonoBehaviour
    {
        Color dustTint;
        BattleTank tank;ParticleSystem dust;Material material;Texture2D texture;
        void Start()
        {
            string map=gameObject.scene.name;
            dustTint=map=="FoundryBattle"?new Color(.48f,.43f,.4f,.16f):
                map=="QuarryBattle"?new Color(.72f,.59f,.4f,.22f):new Color(.56f,.52f,.43f,.17f);
            tank=GetComponent<BattleTank>();var go=new GameObject("Track dust");go.transform.SetParent(transform,false);
            dust=go.AddComponent<ParticleSystem>();dust.Stop(true,ParticleSystemStopBehavior.StopEmittingAndClear);
            var main=dust.main;main.startLifetime=1.1f;main.startSpeed=.35f;main.startSize=.65f;main.startColor=dustTint;main.simulationSpace=ParticleSystemSimulationSpace.World;main.maxParticles=48;main.playOnAwake=false;
            var shape=dust.shape;shape.enabled=false;var emission=dust.emission;emission.enabled=false;
            var size=dust.sizeOverLifetime;size.enabled=true;size.size=new ParticleSystem.MinMaxCurve(1,AnimationCurve.Linear(0,.3f,1,1.8f));
            var alpha=dust.colorOverLifetime;alpha.enabled=true;var gradient=new Gradient();gradient.SetKeys(new[]{new GradientColorKey(Color.white,0),new GradientColorKey(Color.white,1)},new[]{new GradientAlphaKey(0,0),new GradientAlphaKey(.6f,.15f),new GradientAlphaKey(0,1)});alpha.color=gradient;
            material=new Material(Shader.Find("Particles/Standard Unlit"));material.SetFloat("_Mode",2);material.SetInt("_SrcBlend",(int)UnityEngine.Rendering.BlendMode.SrcAlpha);material.SetInt("_DstBlend",(int)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);material.SetInt("_ZWrite",0);material.EnableKeyword("_ALPHABLEND_ON");material.renderQueue=3000;
            texture=new Texture2D(32,32,TextureFormat.RGBA32,false);for(int y=0;y<32;y++)for(int x=0;x<32;x++){float a=Mathf.Clamp01(1-new Vector2((x-15.5f)/15.5f,(y-15.5f)/15.5f).magnitude);texture.SetPixel(x,y,new Color(1,1,1,a*a));}texture.Apply();material.mainTexture=texture;
            var r=dust.GetComponent<ParticleSystemRenderer>();r.sharedMaterial=material;r.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;dust.Play();
        }
        float next;
        void Update()
        {
            if(!tank||!dust)return;
            if(tank.battle.EffectsPaused){if(dust.isPlaying)dust.Pause();return;}if(dust.isPaused)dust.Play();
            if(tank.dead||!tank.battle.Running||BrowserGraphics.Level==0||Time.time<next||Mathf.Abs(tank.chassis.ForwardSpeed)<1)return;
            float distance=(tank.battle.playerTank.transform.position-transform.position).sqrMagnitude;
            if(distance>75*75)return;
            next=Time.time+(PilotControls.Busy||distance>35*35?.35f:.1f);
            float sign=Mathf.Sign(tank.chassis.ForwardSpeed);
            float speed=Mathf.Clamp01(Mathf.Abs(tank.chassis.ForwardSpeed)/Mathf.Max(1,tank.speed));
            for(int side=-1;side<=1;side+=2){
                var origin=transform.TransformPoint(new Vector3(side*1.25f,.2f,-sign*1.7f));
                var velocity=Vector3.up*(.2f+.45f*speed)-transform.forward*(sign*speed)+transform.right*(side*.26f);
                dust.Emit(new ParticleSystem.EmitParams{position=origin,velocity=velocity},1);
            }
        }
        void OnDestroy(){if(material)Destroy(material);if(texture)Destroy(texture);}
    }
}
