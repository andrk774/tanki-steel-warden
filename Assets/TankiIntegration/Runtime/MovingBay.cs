using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
        Light keyLight, rimLight;
        Material foundry;
        readonly Transform[] gates=new Transform[2], shoulders=new Transform[2], wrists=new Transform[2];
        readonly ParticleSystem[] arcs=new ParticleSystem[2], steam=new ParticleSystem[2];
        ParticleSystem drift;
        bool openGate;
        float gap;

        Transform Anchor(Transform parent,Vector3 position,string label)
        {
            var a=new GameObject(label).transform;
            a.SetParent(parent,false);
            a.position=position;
            return a;
        }
        void BuildMovingBay(Light sun,Light fill)
        {
            keyLight=sun;rimLight=fill;
            var enamel=Mat("Copper enamel",new Color(.74f,.26f,.045f),.57f,.52f);
            var door=DeckSteel("Shutter",2,2);
            var glow=foundry=Mat("Air lock",Color.white,0,0,true);
            glow.mainTexture=Resources.Load<Texture2D>("FoundryBackdrop");
            Box("Exit",new Vector3(-17.5f,3.1f,-5),new Vector3(.1f,6,8),glow);
            for(int i=0;i<2;i++)
            {
                float k=i*2-1;
                var frame=gates[i]=Anchor(hangar,new Vector3(-17,3.1f,-5+k*2),"Sliding gate");
                void PanelPart(float dx,float dy,float dz,float w,float h,float d,Material m)
                {
                    Box("Door plate",frame.position+new Vector3(dx,dy,dz),new Vector3(w,h,d),m).transform.SetParent(frame,true);
                }
                PanelPart(0,0,0,.28f,6.15f,4,dark);
                for(int n=0;n<4;n++) PanelPart(.14f,n*1.42f-2.14f,0,.16f,1.35f,3.78f,door);
                PanelPart(.22f,0,-1.85f*k,.15f,6,.22f,yellow);
                PanelPart(.24f,1.04f,0,.08f,.07f,3.15f,white);
                var basePos=new Vector3(k*5.48f,.9f,-2.45f);
                Box("Arm base",basePos-Vector3.up*.38f,new Vector3(1,1,1),dark);
                var shoulder=shoulders[i]=Anchor(hangar,basePos,"Arm yaw");
                Vector3 elbow=basePos+new Vector3(k*.47f,2.56f,-.14f);
                Vector3 tip=elbow+new Vector3(-k*2.95f,-1.13f,.24f);
                var wrist=wrists[i]=Anchor(shoulder,elbow,"Arm pitch");
                void Segment(Transform parent,Vector3 from,Vector3 to,float radius,Material paint)
                {
                    var part=Box("Servo",(from+to)/2,new Vector3(radius,(to-from).magnitude,radius),paint).transform;
                    part.up=(to-from).normalized;
                    part.SetParent(parent,true);
                }
                Segment(shoulder,basePos,elbow,.53f,enamel);
                Segment(shoulder,basePos+Vector3.forward*.32f,elbow+Vector3.forward*.32f,.14f,metal);
                Segment(wrist,elbow,Vector3.Lerp(elbow,tip,.74f),.41f,enamel);
                Segment(wrist,elbow+Vector3.up*.29f,Vector3.Lerp(elbow,tip,.81f)+Vector3.up*.29f,.12f,metal);
                Segment(wrist,Vector3.Lerp(elbow,tip,.67f),tip,.23f,dark);
                void Joint(Transform parent,Vector3 p,float scale)
                {
                    Vector3 axis=Vector3.forward*scale;
                    Pipe(p-axis*.43f,p+axis*.43f,.45f*scale,dark).SetParent(parent,true);
                    Pipe(p+axis*.435f,p+axis*.47f,.32f*scale,enamel).SetParent(parent,true);
                    Pipe(p+axis*.475f,p+axis*.49f,.19f*scale,metal).SetParent(parent,true);
                    Pipe(p+axis*.495f,p+axis*.5f,.08f*scale,blue).SetParent(parent,true);
                }
                Joint(wrist,elbow,1); Joint(shoulder,basePos+Vector3.up*.4f,.91f);
                Joint(wrist,Vector3.Lerp(elbow,tip,.7f),.65f);
                Vector3 hose=elbow;
                for(int n=1;n<=9;n++)
                {
                    float along=n/9f;
                    var next=Vector3.Lerp(elbow,tip,along)+Vector3.up*(.57f*Mathf.Sin(along*Mathf.PI));
                    Segment(wrist,hose,next,.084f,dark);hose=next;
                }
                Segment(wrist,tip,tip+Vector3.up*.1f,.16f,blue);
                var sparks=arcs[i]=WorkshopFX.Create(wrist,tip,0,owned);
                var mist=steam[i]=WorkshopFX.Create(wrist,tip,1,owned);
                sparks.Play();mist.Play();
            }
            drift=WorkshopFX.Create(hangar,new Vector3(0,9,-3),2,owned);
        }
        GameObject localBay;
        int currentBay=-1;
        void SetBay(int bay)
        {
            if(!keyLight || bay==currentBay)return;
            currentBay=bay;
            if(localBay){localBay.SetActive(false);ReleasePreviewObject(localBay);localBay=null;}
            var prefab=WorkshopModels.Load(WorkshopModels.Bay(bay),"Garage");
            if(prefab)
            {
                localBay=Instantiate(prefab);
                // The tread contact plane is 22 source units above the bay floor.
                localBay.transform.position=Vector3.up*(model.position.y-22*.023f);
                var prop=WorkshopModels.Load("Other_0051_G_1","Other");
                if(prop)
                {
                    var display=Instantiate(prop,localBay.transform);
                    display.transform.localPosition=new Vector3(-5.6f,.83f,3.25f);
                }
                Debug.Log("WORKSHOP_BAY: "+prefab.name);
            }
            hangar.gameObject.SetActive(!prefab);
            cam.farClipPlane=prefab?480:90;
            foundry.SetFloat("_Intensity",bay==1?.76f:1.34f);
            bool winter=bay==2||bay==4,night=bay==1;
            keyLight.intensity=night?.54f:winter?1.12f:1.06f;
            keyLight.color=night?new Color(.49f,.64f,1):winter?new Color(.8f,.92f,1):new Color(1,.94f,.86f);
            keyLight.transform.rotation=Quaternion.Euler(night?26:48,night?-58:-25,0);
            rimLight.color=night?new Color(.79f,.32f,.86f):new Color(.52f,.67f,.9f);
            rimLight.intensity=night?.59f:.48f;
            RenderSettings.ambientSkyColor=night?new Color(.15f,.2f,.33f):winter?new Color(.63f,.74f,.85f):new Color(.46f,.54f,.63f);
            RenderSettings.reflectionIntensity=night?.56f:.76f;
            if(!prefab){
                if(winter)drift.Play();
                else drift.Stop(true,ParticleSystemStopBehavior.StopEmittingAndClear);
            }
        }
        void TickBay()
        {
            if(!keyLight||localBay)return;
            float t=Time.unscaledTime;
            gap=Mathf.MoveTowards(gap,openGate?1:0,Time.unscaledDeltaTime*1.25f);
            for(int i=0;i<2;i++)
            {
                float k=i*2-1,a=t*1.25f+i*2.7f;
                gates[i].position=new Vector3(-17,3.1f,-5+k*(2+Mathf.SmoothStep(0,4,gap)));
                shoulders[i].localRotation=Quaternion.Euler(0,14*Mathf.Sin(a*.55f),0);
                wrists[i].localRotation=Quaternion.Euler(0,0,k*(7*Mathf.Cos(a)-3));
                bool welding=Mathf.Cos(a)>.37f;
                var emission=arcs[i].emission;
                emission.rateOverTime=welding?55:0;
                var vapor=steam[i].emission;
                vapor.rateOverTime=welding?9:1;
            }
        }
    }

    static class WorkshopFX
    {
        internal static ParticleSystem Create(Transform parent,Vector3 point,int kind,System.Collections.Generic.List<Object> owned)
        {
            bool arc=kind==0, snow=kind==2;
            var fx=new GameObject(arc?"Weld":snow?"Flurries":"Vapour").AddComponent<ParticleSystem>();
            fx.Stop(true,ParticleSystemStopBehavior.StopEmittingAndClear);
            fx.transform.SetParent(parent,false); fx.transform.position=point;
            fx.transform.rotation=Quaternion.Euler(snow?90:-90,0,0);
            var main=fx.main;main.useUnscaledTime=true;main.playOnAwake=false;
            main.simulationSpace=ParticleSystemSimulationSpace.World;
            main.maxParticles=snow?350:36;
            main.startSpeed=arc?3.1f:snow?1.83f:.72f;
            main.startLifetime=arc?.4f:snow?5:1.45f;
            main.startColor=arc?new Color(1,.64f,.14f):new Color(.8f,.91f,1,snow?.78f:.17f);
            main.startSize=arc?.075f:snow?.084f:.81f;
            main.gravityModifier=arc?1.45f:0;
            var emitter=fx.emission;emitter.rateOverTime=snow?69:0;
            var shape=fx.shape;
            if(snow){shape.shapeType=ParticleSystemShapeType.Box;shape.scale=new Vector3(23,18,.2f);}
            else{shape.shapeType=ParticleSystemShapeType.Cone;shape.radius=.08f;shape.angle=arc?83:19;}
            var gradient=new Gradient();
            gradient.SetKeys(new[]{new GradientColorKey(Color.white,0),new GradientColorKey(Color.white,1)},new[]{new GradientAlphaKey(1,0),new GradientAlphaKey(0,1)});
            var tint=fx.colorOverLifetime;tint.enabled=true;tint.color=gradient;
            var m=new Material(Shader.Find("Sprites/Default"));owned.Add(m);
            var tex=new Texture2D(16,16,TextureFormat.RGBA32,false);owned.Add(tex);
            for(int y=0;y<16;y++)for(int x=0;x<16;x++)tex.SetPixel(x,y,new Color(1,1,1,Mathf.Clamp01(1-new Vector2(x-7.5f,y-7.5f).magnitude/8)));
            tex.Apply(false,true);m.mainTexture=tex;
            var r=fx.GetComponent<ParticleSystemRenderer>();r.sharedMaterial=m;
            if(arc){r.renderMode=ParticleSystemRenderMode.Stretch;r.velocityScale=.055f;r.lengthScale=1;}
            return fx;
        }
    }
}
