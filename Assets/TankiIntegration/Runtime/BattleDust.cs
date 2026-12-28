using UnityEngine;
namespace TankiIntegration
{
    public sealed class BattleDust:MonoBehaviour
    {
        Color dustTint;
        Transform contact;
        Material contactMaterial;
        bool canal,snow,station;

        void SetupContact(string map)
        {

            canal=map=="ChernobylBattle";
            if(canal||map=="PripyatBattle")dustTint=canal?new Color(.44f,.41f,.38f,.095f):new Color(.42f,.38f,.26f,.15f);
            var quad=new FieldArt.Parts();
            var x=Vector3.right*2.1f;
            var z=Vector3.forward*2.5f;
            quad.Face(-x+z,x+z,x-z,-x-z,Color.white);
            contact=quad.Build(transform,"Chassis contact");
            contactMaterial=new Material(Resources.Load<Shader>("GroundContact"));
            contact.GetComponent<MeshRenderer>().sharedMaterial=contactMaterial;
        }

        void LateUpdate()
        {
            if(!contact)return;
            var p=transform.position;
            float y=canal&&Mathf.Abs(p.x)<6?.086f:.029f;
            if(p.y>200){
                y=240.06f;
                if(p.y>245)y+=6;
            }
            bool visible=!tank.dead&&Mathf.Abs(p.y-y)<.85f&&
                (tank.player||tank.battle&&tank.battle.ViewDistanceSquared(p)<(PilotControls.Busy?400:2025));
            if(contact.gameObject.activeSelf!=visible)contact.gameObject.SetActive(visible);
            if(visible)contact.SetPositionAndRotation(new Vector3(p.x,y,p.z),Quaternion.Euler(0,transform.eulerAngles.y,0));
        }
        BattleTank tank;ParticleSystem dust;Material material;Texture2D texture;
        void Start()
        {
            string map=gameObject.scene.name;
            dustTint=map=="FoundryBattle"?new Color(.69f,.42f,.23f,.12f):
                map=="QuarryBattle"?new Color(.72f,.59f,.4f,.22f):new Color(.56f,.52f,.43f,.17f);
            station=map=="StationBattle";
            snow=station||map=="PolarBattle"||map=="BreakwaterBattle"||map=="AuroraBattle"||map=="GlacierBattle";
            if(snow)dustTint=new Color(.74f,.86f,.94f,.16f);
            tank=GetComponent<BattleTank>();
            SetupContact(map);
            var go=new GameObject("Track dust");go.transform.SetParent(transform,false);
            dust=go.AddComponent<ParticleSystem>();dust.Stop(true,ParticleSystemStopBehavior.StopEmittingAndClear);
            var main=dust.main;main.startLifetime=map=="FoundryBattle"?.65f:1.1f;main.startSpeed=.35f;main.startSize=.65f;main.startColor=dustTint;main.simulationSpace=ParticleSystemSimulationSpace.World;main.maxParticles=48;main.playOnAwake=false;
            var shape=dust.shape;shape.enabled=false;var emission=dust.emission;emission.enabled=false;
            var size=dust.sizeOverLifetime;size.enabled=true;size.size=new ParticleSystem.MinMaxCurve(1,AnimationCurve.Linear(0,.3f,1,1.8f));
            var alpha=dust.colorOverLifetime;alpha.enabled=true;var gradient=new Gradient();gradient.SetKeys(new[]{new GradientColorKey(Color.white,0),new GradientColorKey(Color.white,1)},new[]{new GradientAlphaKey(0,0),new GradientAlphaKey(.6f,.15f),new GradientAlphaKey(0,1)});alpha.color=gradient;
            material=new Material(Shader.Find("Particles/Standard Unlit"));material.SetFloat("_Mode",2);material.SetInt("_SrcBlend",(int)UnityEngine.Rendering.BlendMode.SrcAlpha);material.SetInt("_DstBlend",(int)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);material.SetInt("_ZWrite",0);material.EnableKeyword("_ALPHABLEND_ON");material.renderQueue=3000;
            texture=new Texture2D(32,32,TextureFormat.RGBA32,false);for(int y=0;y<32;y++)for(int x=0;x<32;x++){float a=Mathf.Clamp01(1-new Vector2((x-15.5f)/15.5f,(y-15.5f)/15.5f).magnitude);float grit=Mathf.PerlinNoise(x*.21f,y*.21f);texture.SetPixel(x,y,new Color(1,1,1,a*(.25f+.75f*grit)));}texture.Apply();material.mainTexture=texture;
            var r=dust.GetComponent<ParticleSystemRenderer>();r.sharedMaterial=material;r.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;dust.Play();
        }
        float next,fireAt;
        TrailRenderer[] prints;
        Vector3 previous;
        void Impressions()
        {
            if(tank.player)return;
            var p=transform.position;
            bool active=!tank.dead && BrowserGraphics.Level>0 && !PilotControls.Busy && !PilotControls.Lean &&
                (p-tank.battle.playerTank.transform.position).sqrMagnitude<42*42;
            if(active && prints==null && tank.battle.TrackInk){
                prints=new TrailRenderer[2];
                for(int i=0;i<2;i++){
                    var mark=prints[i]=new GameObject("Nearby tread").AddComponent<TrailRenderer>();
                    mark.transform.SetParent(tank.battle.transform,true);
                    mark.sharedMaterial=tank.battle.TrackInk;mark.emitting=false;
                    mark.time=7;mark.startWidth=mark.endWidth=.5f;
                    mark.minVertexDistance=.28f;mark.textureMode=LineTextureMode.Tile;
                    mark.alignment=LineAlignment.TransformZ;
                    mark.startColor=tank.battle.PrintColor;mark.endColor=Color.clear;
                    mark.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                }
                previous=p;
            }
            if(prints==null)return;
            float step=(p-previous).sqrMagnitude;previous=p;
            for(int i=0;i<2;i++){
                var mark=prints[i];
                if(!active||step>20||
                   !Physics.Raycast(p+transform.right*(i==0?-1.25f:1.25f)+Vector3.up,Vector3.down,
                       out var ground,1.85f,1<<SandboxBattle.WorldLayer)||ground.normal.y<.6f){
                    mark.emitting=false;
                    if(step>20||tank.dead)mark.Clear();
                    continue;
                }
                var foot=ground.point+ground.normal*.034f;
                float slip=(foot-mark.transform.position).sqrMagnitude;
                mark.transform.SetPositionAndRotation(foot,Quaternion.LookRotation(ground.normal,transform.forward));
                mark.emitting=slip>.000001f && slip<20;
            }
        }
        void Update()
        {
            if(!tank||!dust)return;
            if(tank.battle.EffectsPaused){if(dust.isPlaying)dust.Pause();return;}if(dust.isPaused)dust.Play();
            if(tank.battle.Running && tank.battle.playerTank)Impressions();
            if(tank.dead && Time.time>=fireAt){
                fireAt=Time.time+(BrowserGraphics.Level==0||PilotControls.Busy?.42f:.18f);
                tank.battle.BurnEngine(transform.TransformPoint(new Vector3(0,1.12f,-1.24f)));
            }
            if(tank.dead||!tank.battle.Running||BrowserGraphics.Level==0||Time.time<next||Mathf.Abs(tank.chassis.ForwardSpeed)<1)return;
            if(canal&&Mathf.Abs(transform.position.x)<6)return;
            float distance=(tank.battle.playerTank.transform.position-transform.position).sqrMagnitude;
            if(distance>75*75)return;
            next=Time.time+(PilotControls.Busy||distance>35*35?.35f:.1f);
            float sign=Mathf.Sign(tank.chassis.ForwardSpeed);
            float speed=Mathf.Clamp01(Mathf.Abs(tank.chassis.ForwardSpeed)/Mathf.Max(1,tank.speed));
            float slip=1-tank.battle.GroundGrip(transform.position.x);
            // Dark slush between the sleepers, pale powder on the shoulder.
            // Use the same wheel paths as FrontierSurface, independently per tread.
            for(int side=-1;side<=1;side+=2){
                var origin=transform.TransformPoint(new Vector3(side*1.25f,.2f,-sign*1.7f));
                float slush=station?Mathf.Clamp01((1.85f-Mathf.Abs(Mathf.Abs(origin.x)-2.1f))/.97f):0;
                var tint=slush>0?Color.Lerp(dustTint,new Color(.32f,.4f,.45f,.11f),slush):dustTint;
                var velocity=Vector3.up*(.2f+.45f*speed)-transform.forward*(sign*speed)+transform.right*(side*.26f);
                if((speed>.45f||slip>.18f) && !PilotControls.Busy && distance<30*30)
                    dust.Emit(new ParticleSystem.EmitParams{position=origin,velocity=velocity*(2.6f+slip*3.2f),
                        startSize=.19f,startLifetime=.46f,startColor=snow?new Color(tint.r,tint.g,tint.b,.82f-slush*.32f):new Color(.21f,.135f,.075f,.96f)},2);
                dust.Emit(new ParticleSystem.EmitParams{position=origin,velocity=velocity,
                    startSize=.42f+.65f*speed,startLifetime=.38f+.55f*speed,
                    rotation=side*Time.time*87f,startColor=new Color(tint.r,tint.g,tint.b,tint.a*(.45f+speed))},1);
            }
        }
        void OnDestroy(){if(prints!=null)foreach(var t in prints)if(t)Destroy(t.gameObject);if(contactMaterial)Destroy(contactMaterial);if(material)Destroy(material);if(texture)Destroy(texture);}
    }
}
