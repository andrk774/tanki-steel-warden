using System.Collections.Generic;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        Color sunTone;
        float sunShadow;
        Transform oreCarrier;
        Light cargoLamp;
        void DressArena(Light sun)
        {
            string arena=SceneManager.GetActiveScene().name;
            bool mill=arena=="FoundryBattle",pit=arena=="QuarryBattle";
            sunTone=sun.color;
            sunShadow=sun.shadowStrength;
            if(BrowserGraphics.Level==0){ BuildHorizon(mill,pit,null); return; }
            // Paint only short spans that fit a single surface. No new physics bodies.
            var verts=new List<Vector3>();
            var faces=new List<int>();
            void Stripe(Vector3 centre,Vector3 axis,float width,float length)
            {
                var side=Vector3.Cross(Vector3.up,axis)*width*.5f;
                Vector3 end=axis*length*.5f;
                int start=verts.Count;
                for(int i=0;i<4;i++){
                    Vector3 corner=centre+(i==0||i==3?-side:side)+(i<2?-end:end);
                    if(!Physics.Raycast(corner+Vector3.up*1.25f,Vector3.down,out var hit,2.5f,1<<WorldLayer)
                        ||hit.normal.y<.93f||Mathf.Abs(hit.point.y-centre.y)>.18f){
                        verts.RemoveRange(start,verts.Count-start);return;
                    }
                    verts.Add(hit.point+Vector3.up*.026f);
                }
                faces.AddRange(new[]{start,start+2,start+1,start,start+3,start+2});
            }
            foreach(Vector3 p in spawnPoints){
                var forward=Vector3.ProjectOnPlane(-p,Vector3.up).normalized;
                if(forward.sqrMagnitude<.5f)continue;
                Vector3 right=Vector3.Cross(Vector3.up,forward);
                for(int side=-1;side<=1;side+=2){
                    for(int k=-3;k<=3;k++){
                        Vector3 centre=p+right*side*3.1f+forward*k;
                        if(mill)Stripe(centre,(forward+right*side).normalized,.32f,1.12f);
                        else if(pit)Stripe(centre,forward,.22f,.66f);
                        else if(k!=0)Stripe(centre,forward,.13f,.94f);
                    }
                    for(int j=0;j<2;j++)Stripe(p+forward*(4+j*1.2f)+right*(side*.67f),
                        (forward-right*side).normalized,.21f,1.82f);
                }
            }
            var root=new GameObject("Deployment lane markings");
            var lanes=new Mesh{name="Terrain fitted lane paint"};
            lanes.SetVertices(verts);lanes.SetTriangles(faces,0);lanes.RecalculateNormals();
            var paint=new Material(Shader.Find("Standard"));
            paint.color=mill?new Color(.94f,.48f,.09f):pit?new Color(.86f,.73f,.44f):new Color(.63f,.84f,.86f);
            paint.SetFloat("_Glossiness",.14f);
            atmosphereAssets.Add(lanes);atmosphereAssets.Add(paint);
            root.AddComponent<MeshFilter>().sharedMesh=lanes;
            var renderer=root.AddComponent<MeshRenderer>();
            renderer.sharedMaterial=paint;renderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            BuildHorizon(mill,pit,paint);
            if(pit)BuildCableway(paint);
            if(mill)InstallVents();
        }
        void InstallVents()
        {
            var site=GameObject.Find("FoundryBattle terrain");
            if(!site)return;
            int count=0;
            foreach(Transform part in site.transform){
                if(part.name!="Industrial silo")continue;
                var shell=part.GetComponent<Renderer>();
                if(!shell)continue;
                Vector3 nozzle=part.position;
                nozzle.y=shell.bounds.max.y;
                var steam=WorkshopFX.Create(site.transform,nozzle,1,atmosphereAssets);
                var main=steam.main;main.useUnscaledTime=false;main.startLifetime=3;
                main.startSpeed=2.3f;main.startSize=1.45f;
                main.startColor=new Color(.79f,.85f,.92f,.21f);
                var emission=steam.emission;emission.rateOverTime=5;
                var drift=steam.velocityOverLifetime;drift.enabled=true;
                drift.space=ParticleSystemSimulationSpace.World;drift.x=1.4f;
                var size=steam.sizeOverLifetime;size.enabled=true;
                size.size=new ParticleSystem.MinMaxCurve(1,AnimationCurve.Linear(0,.3f,1,2.7f));
                steam.Play();
                if(++count>=4)break;
            }
        }
        void BuildCableway(Material paint)
        {
            var steel=new Material(Shader.Find("Standard")){color=new Color(.15f,.18f,.19f)};
            steel.SetFloat("_Metallic",.55f);atmosphereAssets.Add(steel);
            var route=new GameObject("Quarry aerial tram").transform;
            void Beam(Transform parent,Vector3 centre,Vector3 size,Material material)
            {
                var go=GameObject.CreatePrimitive(PrimitiveType.Cube);
                var collider=go.GetComponent<Collider>();collider.enabled=false;Destroy(collider);
                go.transform.SetParent(parent,false);go.transform.localPosition=centre;go.transform.localScale=size;
                go.GetComponent<Renderer>().sharedMaterial=material;
            }
            for(int s=-1;s<=1;s+=2){
                Beam(route,new Vector3(0,27,32+s*.65f),new Vector3(240,.12f,.12f),steel);
                Beam(route,new Vector3(120*s,12,32),new Vector3(1,30,1),steel);
                Beam(route,new Vector3(120*s,27,32),new Vector3(2,.6f,4),paint);
            }
            oreCarrier=new GameObject("Suspended ore skip").transform;
            oreCarrier.SetParent(route,false);oreCarrier.localPosition=new Vector3(0,24,32);
            Beam(oreCarrier,Vector3.up*1.5f,new Vector3(.3f,3,.3f),steel);
            Beam(oreCarrier,Vector3.up*3,new Vector3(1,.4f,2),steel);
            Beam(oreCarrier,Vector3.down,new Vector3(4,2,2.7f),paint);
            Beam(oreCarrier,Vector3.zero,new Vector3(4.3f,.38f,3),steel);
            var mount=new GameObject("Work lamp").transform;
            mount.SetParent(oreCarrier,false);mount.localPosition=Vector3.down*2.1f;
            mount.localRotation=Quaternion.Euler(90,0,0);
            cargoLamp=mount.gameObject.AddComponent<Light>();
            cargoLamp.type=LightType.Spot;cargoLamp.range=35;cargoLamp.spotAngle=46;
            cargoLamp.color=new Color(1,.74f,.42f);cargoLamp.shadows=LightShadows.None;
        }
        void AnimateSky(float cloud)
        {
            daylightSource.shadowStrength=sunShadow*(1-.35f*cloud);
            daylightSource.color=Color.Lerp(sunTone,sunTone*new Color(.79f,.89f,1),cloud);
            if(!oreCarrier)return;
            oreCarrier.localPosition=new Vector3(82*Mathf.Sin(elapsedWeather*.052f),24,32);
            cargoLamp.enabled=!PilotControls.Busy&&BrowserGraphics.Level>1;
            cargoLamp.intensity=1.8f+cloud;
        }
    }
}
