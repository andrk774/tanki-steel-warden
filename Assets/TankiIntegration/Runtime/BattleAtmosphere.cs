using UnityEngine;
using System.Collections.Generic;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        readonly List<Object> atmosphereAssets=new List<Object>();
        readonly TrailRenderer[] treadPrints=new TrailRenderer[2];
        readonly List<Transform> markers=new List<Transform>();
        float daylight,clearDistance,elapsedWeather,arrival;
        Quaternion midday;
        Color clearSky;
        Light daylightSource;
        ParticleSystem showers;
        Vector3 previousLocation;

        void SetupAtmosphere(Light sun)
        {
            DressArena(sun);
            daylightSource=sun;daylight=sun.intensity;midday=sun.transform.rotation;
            clearSky=RenderSettings.fogColor;clearDistance=RenderSettings.fogEndDistance;
            if(BrowserGraphics.Level>0&&!snowfall)
            {
                showers=WorkshopFX.Create(playerTank.transform,playerTank.transform.position+Vector3.up*11,2,atmosphereAssets);
                var main=showers.main;main.startLifetime=.94f;main.startSpeed=15;main.useUnscaledTime=false;
                main.startSize=.052f;main.startColor=new Color(.74f,.9f,1,.52f);
                var r=showers.GetComponent<ParticleSystemRenderer>();
                r.renderMode=ParticleSystemRenderMode.Stretch;r.velocityScale=.031f;r.lengthScale=1;
                var emission=showers.emission;emission.rateOverTime=0;showers.Play();
            }
            var rubber=new Material(Shader.Find("Sprites/Default"));atmosphereAssets.Add(rubber);
            var tread=new Texture2D(32,16,TextureFormat.RGBA32,true);
            for(int y=0;y<16;y++)for(int x=0;x<32;x++)
            {
                bool bar=(x+Mathf.Abs(y-8)/2)%12<8;
                tread.SetPixel(x,y,new Color(1,1,1,(bar?.69f:.12f)*Mathf.Clamp01(Mathf.Min(y,15-y)*.47f)));
            }
            atmosphereAssets.Add(tread);
            tread.Apply(true,true);rubber.mainTexture=tread;
            previousLocation=playerTank.transform.position;
            for(int i=0;i<2;i++)
            {
                var t=treadPrints[i]=new GameObject("Imprint").AddComponent<TrailRenderer>();
                t.emitting=false;t.sharedMaterial=rubber;t.time=BrowserGraphics.Level==0?4:10;
                t.startWidth=t.endWidth=.53f;t.textureMode=LineTextureMode.Tile;
                t.alignment=LineAlignment.TransformZ;t.minVertexDistance=.21f;
                t.startColor=new Color(.105f,.079f,.063f,.65f);t.endColor=new Color(.12f,.09f,.075f,0);
                t.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;t.receiveShadows=false;
            }
            var amber=new Material(Shader.Find("Standard")){color=new Color(.96f,.35f,.035f)};
            var chalk=new Material(Shader.Find("Standard")){color=new Color(.85f,.83f,.71f)};
            atmosphereAssets.Add(amber);atmosphereAssets.Add(chalk);
            for(int lane=0;lane<Mathf.Min(4,spawnPoints.Length);lane++)
            {
                Vector3 heading=Vector3.ProjectOnPlane(spawnPoints[(lane+1)%spawnPoints.Length]-spawnPoints[lane],Vector3.up).normalized;
                for(int j=0;j<3;j++)
                {
                    var p=spawnPoints[lane]+heading*(10+lane*2)+Vector3.Cross(Vector3.up,heading)*(3+j*1.28f);
                    if(!Physics.Raycast(p+Vector3.up*2.5f,Vector3.down,out var hit,5,1<<WorldLayer)||hit.normal.y<.87f)continue;
                    var root=new GameObject("Breakable marker").transform;markers.Add(root);
                    root.position=hit.point;root.rotation=Quaternion.LookRotation(heading,hit.normal);
                    for(int n=0;n<4;n++)
                    {
                        var panel=GameObject.CreatePrimitive(PrimitiveType.Cube);
                        var collider=panel.GetComponent<Collider>();collider.enabled=false;Destroy(collider);
                        panel.transform.SetParent(root,false);
                        panel.transform.localPosition=Vector3.up*(.13f+.25f*n);
                        float size=.46f-.075f*n;
                        panel.transform.localScale=new Vector3(size,.25f,size);
                        panel.GetComponent<Renderer>().sharedMaterial=n==2?chalk:amber;
                    }
                }
            }
        }
        void CollapseMarkers(BattleTank tank)
        {
            if(!tank||tank.dead)return;
            for(int i=markers.Count-1;i>=0;i--)
            {
                var m=markers[i];
                if((m.position-tank.transform.position).sqrMagnitude>4.6f)continue;
                markers.RemoveAt(i);
                foreach(Transform fragment in m)
                {
                    var debris=fragment.gameObject.AddComponent<Rigidbody>();
                    debris.velocity=(fragment.position-tank.transform.position)*1.45f+Vector3.up*2;
                    debris.angularVelocity=new Vector3(2,6,9);
                }
                Destroy(m.gameObject,1.05f);
            }
        }
        void TickAtmosphere()
        {
            if(!daylightSource||!Running)return;
            elapsedWeather+=Time.deltaTime;
            if(arrival<1)
            {
                // Dolly along the collision-tested boom. Gameplay input takes precedence.
                arrival=Input.anyKey?1:Mathf.Clamp01(arrival+Time.deltaTime/1.6f);
                float amount=1-Mathf.SmoothStep(0,1,arrival);
                cameraRig.fieldOfView=58+amount*10;
                if(!cameraObstructed&&!watching)
                {
                    var eye=cameraRig.transform;
                    eye.position=Vector3.Lerp(eye.position,playerTank.transform.position+Vector3.up*.8f,amount*.28f);
                    eye.LookAt(Vector3.Lerp(eye.position+eye.forward*10,playerTank.transform.position+Vector3.up*1.45f,amount));
                }
            }
            float cloud=Mathf.SmoothStep(0,1,.5f-.5f*Mathf.Cos(elapsedWeather*.092f));
            AnimateSky(cloud);
            daylightSource.intensity=daylight*(1-.39f*cloud);
            daylightSource.transform.rotation=Quaternion.AngleAxis(13*Mathf.Sin(elapsedWeather*.029f),Vector3.up)*midday;
            cameraRig.backgroundColor=RenderSettings.fogColor=Color.Lerp(clearSky,new Color(.39f,.46f,.53f)*daylight,.64f*cloud);
            RenderSettings.fogEndDistance=Mathf.Lerp(clearDistance,Mathf.Max(RenderSettings.fogStartDistance+30,clearDistance*.59f),cloud);
            if(showers){var e=showers.emission;e.rateOverTime=320*Mathf.InverseLerp(.43f,1,cloud);}
            if(snowfall){var e=snowfall.emission;e.rateOverTime=55+cloud*82;}
            var tr=playerTank.transform;
            float travel=(tr.position-previousLocation).sqrMagnitude;previousLocation=tr.position;
            for(int i=0;i<2;i++)
            {
                var t=treadPrints[i];
                if(playerTank.dead||travel>20||!Physics.Raycast(tr.position+tr.right*(i==0?-1.25f:1.25f)+Vector3.up*.94f,
                    Vector3.down,out var hit,1.74f,1<<WorldLayer)||hit.normal.y<.5f)
                {
                    t.emitting=false;t.Clear();continue;
                }
                t.transform.SetPositionAndRotation(hit.point+hit.normal*.04f,Quaternion.LookRotation(hit.normal,tr.forward));
                t.emitting=travel>.000001f;
            }
            CollapseMarkers(playerTank);
            foreach(var bot in bots)CollapseMarkers(bot);
        }
        void ReleaseAtmosphere(){foreach(var asset in atmosphereAssets)if(asset)Destroy(asset);}
    }
}
