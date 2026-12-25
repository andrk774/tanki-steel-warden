using UnityEngine;
namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        Material winterFloor, snowflakes;
        Texture2D snowMask;
        ParticleSystem snowfall;
        void ApplyClimate(string climate, Light sun)
        {
            if(climate=="night")
            {
                sun.transform.rotation=Quaternion.Euler(32,135,0);
                sun.color=new Color(.50f,.69f,1f);sun.intensity=.77f;
                cameraRig.backgroundColor=RenderSettings.fogColor=new Color(.065f,.12f,.22f);
                RenderSettings.ambientSkyColor=new Color(.36f,.48f,.69f);
                RenderSettings.ambientEquatorColor=new Color(.22f,.30f,.43f);
                RenderSettings.ambientGroundColor=new Color(.17f,.19f,.28f);
                var lamp=new GameObject("Inspection light").AddComponent<Light>();
                lamp.transform.SetParent(cameraRig.transform,false);
                lamp.type=LightType.Spot;lamp.spotAngle=65;lamp.range=36;
                lamp.color=new Color(1,.82f,.60f);lamp.intensity=2.1f;lamp.shadows=LightShadows.None;
                return;
            }
            if(climate!="winter")return;
            var snow=Resources.Load<Texture2D>("WardenSnow");
            if(snow)foreach(var mesh in FindObjectsOfType<MeshRenderer>())
            {
                var materials=mesh.sharedMaterials;bool changed=false;
                for(int i=0;i<materials.Length;i++)
                {
                    var surface=materials[i];
                    if(!surface || surface.name!="Quarry gravel")continue;
                    if(!winterFloor){
                        winterFloor=new Material(surface);
                        winterFloor.mainTexture=snow;winterFloor.color=Color.white;
                        winterFloor.SetFloat("_Glossiness",.32f);
                    }
                    materials[i]=winterFloor;changed=true;
                }
                if(changed)mesh.sharedMaterials=materials;
            }
            sun.color=new Color(.84f,.92f,1f);sun.intensity=.96f;
            cameraRig.backgroundColor=RenderSettings.fogColor=new Color(.71f,.81f,.89f);
            RenderSettings.ambientGroundColor=new Color(.52f,.62f,.73f);
            var flakes=snowfall=new GameObject("Snow flurry").AddComponent<ParticleSystem>();
            flakes.transform.SetParent(playerTank.transform,false);flakes.transform.localPosition=Vector3.up*12;
            flakes.transform.rotation=Quaternion.Euler(90,0,0);
            flakes.Stop(true,ParticleSystemStopBehavior.StopEmittingAndClear);
            var main=flakes.main;main.startLifetime=5;main.startSpeed=3;main.startSize=new ParticleSystem.MinMaxCurve(.028f,.07f);
            main.simulationSpace=ParticleSystemSimulationSpace.World;main.maxParticles=CompactFront?108:420;
            var shape=flakes.shape;shape.shapeType=ParticleSystemShapeType.Box;shape.scale=CompactFront?new Vector3(24,24,1):new Vector3(42,42,1);
            var emission=flakes.emission;emission.rateOverTime=CompactFront?21:84;
            snowflakes=new Material(Shader.Find("Sprites/Default"));
            snowMask=new Texture2D(16,16,TextureFormat.RGBA32,false);
            for(int y=0;y<16;y++)for(int x=0;x<16;x++){
                float opacity=Mathf.Clamp01(1.45f-new Vector2(x-7.5f,y-7.5f).magnitude/5);
                snowMask.SetPixel(x,y,new Color(1,1,1,opacity*.83f));
            }
            snowMask.Apply(false,true);snowflakes.mainTexture=snowMask;
            flakes.GetComponent<ParticleSystemRenderer>().sharedMaterial=snowflakes;
            flakes.Play();
        }
        void ReleaseClimate(){if(winterFloor)Destroy(winterFloor);if(snowflakes)Destroy(snowflakes);if(snowMask)Destroy(snowMask);}
    }
}
