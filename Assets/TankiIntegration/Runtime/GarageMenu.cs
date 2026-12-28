using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace TankiIntegration
{
    // A presentation scene: only render meshes are copied from gameplay prefabs.
    // No AI, weapons, physics or player scripts run on the displayed tank.
    public sealed partial class GarageMenu : MonoBehaviour
    {
        public Font interfaceFont;
        static Font returnFont;
        readonly Color ink = new Color(.035f, .078f, .108f, .98f);
        readonly Color muted = new Color(.66f, .76f, .8f);
        readonly Color cyan = new Color(.34f, .87f, .86f);
        readonly Color gold = new Color(1f, .66f, .32f);
        readonly List<Object> owned = new List<Object>();
        GameInfoSaver info;
        Transform hangar, model;
        Canvas canvas;
        Font font;
        Camera cam;
        Text tankName, hullLabel, turretLabel, skinLabel, levelLabel, missionNumber, stats, message;
        Button launch;
        GameObject modal, preview;
        Material metal, dark, pale, blue, yellow, white;
        float yaw = -22f, dragYaw, distance = .76f;
        int levelIndex;
        bool loading;
        string[] levels;

        IEnumerator Start()
        {
            while(!AdminProfileSync.Ready)yield return null;
            Time.timeScale = 1;
            info = GameInfoSaver.instance;
            if (!info) { Debug.LogError("Garage requires GameInfoSaver"); yield break; }
            if (!info.chosenHull) info.chosenHull = info.tanksList.unlockedHulls.First(h => h);
            if (!info.chosenTurret) info.chosenTurret = info.tanksList.unlockedTurrets.First(t => t);
            if (info.chosenAbilities == null) info.chosenAbilities = new List<AbilityCard>();
            if (string.IsNullOrWhiteSpace(info.enterName)) info.enterName = "Командир";
            levels = new[]{SandboxBattle.SceneName,"FoundryBattle","QuarryBattle"}.Concat(Frontiers.Names).Concat(info.levelsList.unlockedLevels).Where(Application.CanStreamedLevelBeLoaded).Distinct().ToArray();
            if (levels.Length == 0) levels = new[] { "Level 1" };
            AudioListener.volume = PlayerPrefs.GetFloat("GarageVolume", .7f);
            returnFont=interfaceFont;
            SceneManager.sceneLoaded-=LegacyReturn;
            SceneManager.sceneLoaded+=LegacyReturn;
            if(!AdminProfileSync.Online)WardenStyle.Load("local");
            PilotControls.Poll();
            BuildHangar();
            BrowserGraphics.Apply();
            if(PilotControls.Lean){
                QualitySettings.shadows=ShadowQuality.Disable;
                QualitySettings.pixelLightCount=1;
                QualitySettings.antiAliasing=0;
                cam.allowMSAA=cam.allowHDR=false;
                Application.targetFrameRate=Mathf.Min(60,PilotControls.Target);
            }
            BuildInterface();
            RefreshTank();
            RestoreRange();
            Debug.Log("TANKI_GARAGE_READY");
            AdminProfileSync.StartupStatus("garage-ready");
            TankiGarageReady(gameObject.name);
        }

        static void LegacyReturn(Scene scene, LoadSceneMode mode)
        {
            if(scene.name=="Level 1"||scene.name=="Level 2"){ArenaLight.Legacy(scene);return;}
            if(scene.name!="Mwnu")return;
            var root=new GameObject("Return to garage",typeof(Canvas),typeof(CanvasScaler),typeof(GraphicRaycaster));
            var overlay=root.GetComponent<Canvas>();overlay.renderMode=RenderMode.ScreenSpaceOverlay;overlay.sortingOrder=100;
            var scaler=root.GetComponent<CanvasScaler>();scaler.uiScaleMode=CanvasScaler.ScaleMode.ScaleWithScreenSize;scaler.referenceResolution=new Vector2(1600,900);scaler.matchWidthOrHeight=.5f;
            var rect=new GameObject("Back to garage",typeof(RectTransform),typeof(Image),typeof(Button)).GetComponent<RectTransform>();
            rect.SetParent(root.transform,false);rect.anchorMin=rect.anchorMax=new Vector2(0,1);rect.pivot=new Vector2(0,1);rect.anchoredPosition=new Vector2(24,-24);rect.sizeDelta=new Vector2(240,50);
            rect.GetComponent<Image>().color=new Color(.05f,.1f,.15f,.95f);
            rect.GetComponent<Button>().onClick.AddListener(()=>SceneManager.LoadScene("Garage"));
            var text=new GameObject("Label",typeof(RectTransform),typeof(Text)).GetComponent<Text>();text.transform.SetParent(rect,false);
            text.rectTransform.anchorMin=Vector2.zero;text.rectTransform.anchorMax=Vector2.one;text.rectTransform.sizeDelta=Vector2.zero;
            text.font=returnFont?returnFont:Resources.GetBuiltinResource<Font>("Arial.ttf");text.text="<  ВЕРНУТЬСЯ В АНГАР";text.fontSize=16;text.alignment=TextAnchor.MiddleCenter;text.color=Color.white;text.raycastTarget=false;
        }

        Material Mat(string name, Color color, float metallic = 0, float smooth = .3f, bool emission = false)
        {
            var m = new Material(emission?Resources.Load<Shader>("GarageLight"):Shader.Find("Standard")) { name = name, color = color };
            if(!emission){m.SetFloat("_Metallic", metallic); m.SetFloat("_Glossiness", smooth);}
            owned.Add(m); return m;
        }

        // The editor also builds the hangar for paint previews, outside the play loop.
        static void ReleasePreviewObject(Object item)
        {
            if (Application.isPlaying) Destroy(item);
            else DestroyImmediate(item);
        }

        GameObject Box(string name, Vector3 position, Vector3 size, Material mat, Vector3 rotation = default)
        {
            var g = GameObject.CreatePrimitive(PrimitiveType.Cube);
            g.name = name; g.transform.SetParent(hangar, false);
            g.transform.localPosition = position; g.transform.localScale = size; g.transform.localEulerAngles = rotation;
            g.GetComponent<Renderer>().sharedMaterial = mat; ReleasePreviewObject(g.GetComponent<Collider>()); return g;
        }

        void Beam(string name, Vector3 a, Vector3 b, float width, Material mat)
        {
            var g = Box(name, (a + b) / 2, new Vector3(width, (b-a).magnitude, width), mat);
            g.transform.up = b-a;
        }

        Transform Pipe(Vector3 a, Vector3 b, float radius, Material mat)
        {
            var g = GameObject.CreatePrimitive(PrimitiveType.Cylinder); g.name = "Pipe";
            g.transform.SetParent(hangar, false); g.transform.position = (a+b)/2;
            g.transform.up = b-a; g.transform.localScale = new Vector3(radius * 2, (b-a).magnitude/2, radius * 2);
            g.GetComponent<Renderer>().sharedMaterial = mat; ReleasePreviewObject(g.GetComponent<Collider>());return g.transform;
        }

        void BuildHangar()
        {
            hangar = new GameObject("Industrial hangar").transform;
            metal = Mat("Brushed steel", new Color(.24f,.28f,.32f), .65f, .45f);
            dark = Mat("Graphite", new Color(.065f,.085f,.105f), .45f);
            pale = Mat("Concrete", new Color(.16f,.19f,.23f), .15f);
            var floor = DeckSteel("Side workshops", 9, 24);
            var ends = DeckSteel("End workshops", 6, 9);
            var cladding = Mat("Workshop bays", new Color(.43f,.55f,.64f), .19f, .33f);
            cladding.mainTexture = Resources.Load<Texture2D>("WorldArt/Factory");
            blue = Mat("Arc blue", new Color(.07f,.56f,.69f), .1f, .5f, true);
            yellow = Mat("Safety yellow", new Color(.8f,.47f,.07f), .25f);
            white = Mat("Work light", new Color(.64f,.8f,1), 0, .4f, true);
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(.22f,.27f,.34f);
            RenderSettings.ambientEquatorColor = new Color(.12f,.16f,.21f);
            RenderSettings.ambientGroundColor = new Color(.105f,.12f,.15f);
            RenderSettings.fog = true; RenderSettings.fogColor = new Color(.045f,.07f,.11f);
            RenderSettings.fogMode = FogMode.Linear; RenderSettings.fogStartDistance = 35; RenderSettings.fogEndDistance = 75;
            // Four floor slabs leave an actual opening around the service lift.
            foreach(float side in new[]{-1f,1f})
            {
                Box("Side floor",new Vector3(side*18.5f,-.3f,0),new Vector3(23,.6f,60),floor);
                Box("End floor",new Vector3(0,-.3f,side*19.5f),new Vector3(14,.6f,21),ends);
            }
            Box("Back wall", new Vector3(0,7,-17), new Vector3(52,14,1), dark);
            for(int i=-3;i<=3;i++)
            {
                float x=i*8;
                Box("Wall panel", new Vector3(x,5,-16.3f), new Vector3(7.4f,9,.5f), cladding);
                Box("Wall column", new Vector3(x+4,7,-15.7f), new Vector3(.65f,14,1.4f), metal);
                Beam("Roof truss", new Vector3(x,13,-16), new Vector3(x,13,15), .4f, metal);
                Box("Roof lamp", new Vector3(x,12.8f,-1), new Vector3(.18f,.1f,5), white);
            }
            // Enclose the side galleries while leaving the overhead lighting unobstructed.
            foreach (float side in new[] {-1f, 1f})
            {
                for (int i = -1; i <= 2; i++)
                {
                    float z = i * 8f - 4f;
                    Box("Workshop bay", new Vector3(side*18,5,z), new Vector3(8,10,.45f), cladding, new Vector3(0,-side*90,0));
                    Box("Gallery upright", new Vector3(side*17.65f,5,z+4), new Vector3(.7f,10,.36f), metal);
                    Box("Bay work light", new Vector3(side*17.55f,6,z), new Vector3(.13f,.095f,4), white);
                }
            }
            Pipe(new Vector3(-25,2.3f,-14), new Vector3(25,2.3f,-14), .65f, metal);
            Pipe(new Vector3(-25,1.15f,-14), new Vector3(25,1.15f,-14), .3f, dark);
            for(int i=-1;i<=1;i++)
            {
                float x=i*12;
                for(int j=0;j<48;j++)
                {
                    float a=j*Mathf.PI*2/48, b=(j+1)*Mathf.PI*2/48;
                    Vector3 p=new Vector3(x+3.5f*Mathf.Cos(a),7.4f+3.5f*Mathf.Sin(a),-15);
                    Vector3 q=new Vector3(x+3.5f*Mathf.Cos(b),7.4f+3.5f*Mathf.Sin(b),-15);
                    Beam("Reactor frame", p, q, .4f, dark);
                    p.z=-14.65f;q.z=-14.65f; Beam("Reactor arc",p,q,.085f,j%12<8?blue:metal);
                }
                for(int j=0;j<8;j++)
                {
                    float a=j*45*Mathf.Deg2Rad;
                    Box("Reactor brace",new Vector3(x+3.8f*Mathf.Cos(a),7.4f+3.8f*Mathf.Sin(a),-14.8f),new Vector3(.7f,1.1f,.6f),metal,new Vector3(0,0,j*45-90));
                }
            }
            Box("Rear walkway",new Vector3(0,3.7f,-11.5f),new Vector3(44,.25f,2.2f),metal);
            for(int i=-11;i<=11;i++)
            {
                Beam("Railing",new Vector3(i*2,3.8f,-10.4f),new Vector3(i*2,5,-10.4f),.07f,metal);
            }
            Beam("Handrail",new Vector3(-23,5,-10.4f),new Vector3(23,5,-10.4f),.08f,metal);
            Beam("Rail",new Vector3(-23,4.4f,-10.4f),new Vector3(23,4.4f,-10.4f),.06f,metal);
            Box("Service platform",new Vector3(0,.45f,0),new Vector3(8,.9f,13),dark);
            Box("Platform deck",new Vector3(0,.96f,0),new Vector3(7.6f,.15f,12.7f),DeckSteel("Lift bed", 4, 6));
            for(int i=-3;i<=3;i++) foreach(float side in new[]{-1f,1f})
            {
                Box("Floor guidance",new Vector3(side*6,.02f,i*3),new Vector3(.13f,.035f,1.8f),blue);
                Box("Floor fixture",new Vector3(side*6,.015f,i*3),new Vector3(.36f,.04f,2.2f),dark);
            }
            for(int i=0;i<5;i++)
            {
                Vector3 p=new Vector3(-10-(i%2)*2.3f,.9f+(i==4?1.8f:0),-5+(i/2)*2.2f);
                Box("Supply crate",p,new Vector3(2,1.8f,1.8f),dark);
                foreach(float x in new[]{-.75f,.75f}) Box("Crate band",p+new Vector3(x,0,.92f),new Vector3(.13f,1.85f,.06f),pale);
                foreach(float side in new[]{-1f,1f})
                {
                    Box("Case side insert",p+new Vector3(side*1.01f,0,0),new Vector3(.07f,1.45f,1.5f),metal);
                    Box("Case handle",p+new Vector3(side*1.06f,.2f,0),new Vector3(.07f,.12f,.55f),dark);
                    Box("Case side rib",p+new Vector3(side*1.05f,0,.6f),new Vector3(.08f,1.7f,.12f),pale);
                }
                Box("Case lid",p+Vector3.up*.93f,new Vector3(1.9f,.07f,1.7f),metal);
            }
            var sun=new GameObject("Hangar key light").AddComponent<Light>();sun.type=LightType.Directional;
            sun.color=new Color(1,.94f,.86f);sun.intensity=1.05f;sun.shadows=LightShadows.Soft;sun.shadowBias=.025f;sun.shadowNormalBias=.15f;sun.transform.rotation=Quaternion.Euler(48,-25,0);
            var fill=new GameObject("Cool rim light").AddComponent<Light>();fill.type=LightType.Directional;fill.color=new Color(.51f,.79f,1f);fill.intensity=.68f;fill.transform.rotation=Quaternion.Euler(35,160,0);
            var glow=new GameObject("Reactor glow").AddComponent<Light>();glow.type=LightType.Point;glow.color=cyan;glow.intensity=2;glow.range=23;glow.transform.position=new Vector3(0,6,-9);
            cam=new GameObject("Garage Camera").AddComponent<Camera>();cam.tag="MainCamera";cam.fieldOfView=40;cam.nearClipPlane=.1f;cam.farClipPlane=90;
            cam.backgroundColor=new Color(.025f,.045f,.08f);cam.clearFlags=CameraClearFlags.SolidColor;cam.gameObject.AddComponent<AudioListener>();
            if(!PilotControls.Lean)cam.gameObject.AddComponent<GarageGlow>();
            inspectionLight=new GameObject("Inspection softbox").AddComponent<Light>();
            inspectionLight.transform.SetParent(cam.transform,false);
            inspectionLight.transform.localPosition=new Vector3(-2.4f,1.5f,1.2f);
            inspectionLight.type=LightType.Spot;inspectionLight.spotAngle=61;
            inspectionLight.range=23;inspectionLight.color=new Color(.83f,.91f,1);
            inspectionLight.intensity=1.35f;inspectionLight.enabled=false;
            model=new GameObject("Tank display").transform;model.position=new Vector3(0,1.18f,0);
            DetailHangar();
            RoundDisplayPlatform();
            // Recessed inspection bays. These fixtures share the static hangar batches.
            var amberLamp=Mat("Service amber",new Color(1,.43f,.085f),0,.4f,true);
            foreach(float side in new[]{-1f,1f})
            {
                for(int row=0;row<4;row++)
                {
                    float z=row*8-12;
                    for(int edge=-1;edge<=1;edge+=2)
                    {
                        Vector3 jamb=new Vector3(side*17.2f,3.7f,z+edge*3.45f);
                        Box("Door jamb",jamb,new Vector3(.42f,7.4f,.58f),dark);
                        Box("Softbox",jamb-Vector3.right*(side*.23f),new Vector3(.055f,4.6f,.16f),white);
                        for(int k=0;k<3;k++)
                            Box("Clearance marks",jamb+new Vector3(-side*.24f,-3.34f+k*.29f,0),
                                new Vector3(.04f,.13f,.52f),yellow,new Vector3(22*edge,0,0));
                    }
                    Box("Bay header",new Vector3(side*17.2f,7.3f,z),new Vector3(.55f,.72f,7.45f),metal);
                    for(int k=0;k<=row;k++)
                        Box("Bay index",new Vector3(side*16.9f,7.3f,z+.39f*(k-row*.5f)),
                            new Vector3(.05f,.34f,.22f),amberLamp,new Vector3(20,0,0));
                }
                for(int k=0;k<5;k++)
                {
                    Vector3 p=new Vector3(side*3.72f,1.1f,(k-2)*2.55f);
                    Box("Lift channel",p,new Vector3(.24f,.06f,2.41f),dark);
                    Box("Lift guide",p+Vector3.up*.04f,new Vector3(.095f,.035f,2.22f),k==0||k==4?amberLamp:white);
                }
            }
            CombineArchitecture();
            Forge27.Workshop(transform);
            InspectionPad38();
            BuildMovingBay(sun,fill); SetBay(WardenStyle.Active.bay);
            PositionCamera();
        }

        float cameraAspect;
        Light inspectionLight;
        float elevation,azimuth,zoomTarget=.69f,eyeHeight=2.2f;
        float targetElevation,targetAzimuth,targetHeight=2.2f;
        bool orbitActive;
        void SetCameraView(string preset)
        {
            if(preset=="walker"||preset=="heavy"||preset=="loadout"){
                Exhibit38(preset);preset="reset";
            }
            if(preset=="closer"||preset=="farther"){
                zoomTarget=Mathf.Clamp(zoomTarget+(preset=="closer"?-.075f:.075f),.46f,1.15f);
                return;
            }
            orbitActive=preset=="rotate";
            if(orbitActive||preset=="stop")return;
            if(preset=="tracks"||preset=="gun")
            {
                bool tracks=preset=="tracks";
                targetAzimuth=tracks?81:49;
                targetElevation=tracks?4:13;
                targetHeight=tracks?1.06f:3.02f;
                zoomTarget=tracks?.47f:.49f;
                return;
            }
            targetAzimuth=preset=="side"?90:preset=="rear"?180:preset=="front"?0:35;
            targetElevation=preset=="top"?58:preset=="side"?6:preset=="front"?10:19;
            targetHeight=preset=="side"?1.85f:2.2f;
            zoomTarget=preset=="side"?.58f:preset=="top"?.74f:.69f;
        }
        void OrbitCamera()
        {
            if(orbitActive)targetAzimuth=Mathf.Repeat(targetAzimuth+14*Time.unscaledDeltaTime,360);
            float blend=1-Mathf.Exp(-10*Time.unscaledDeltaTime);
            elevation=Mathf.Lerp(elevation,targetElevation,blend);
            azimuth=Mathf.LerpAngle(azimuth,targetAzimuth,blend);
            distance=Mathf.Lerp(distance,zoomTarget,blend);
            eyeHeight=Mathf.Lerp(eyeHeight,targetHeight,blend);
            PositionCamera();
        }
        void PositionCamera()
        {
            cam.transform.position=new Vector3(13.5f,8.1f,19)*distance;
            cameraAspect=cam.aspect;
            float widen=Mathf.Clamp(.99f/Mathf.Max(cameraAspect,.25f),1,2.65f);
            cam.fieldOfView=2*Mathf.Rad2Deg*Mathf.Atan(Mathf.Tan(20*Mathf.Deg2Rad)*widen);
            float offset=cameraAspect<.92f && draft!=null && !inspect ? 4.85f : 0;
            inspectionLight.enabled=inspect&&BrowserGraphics.Level>0;
            if(inspect){
                // Grazing light picks out the treads and softens as the camera zooms out.
                inspectionLight.intensity=Mathf.Lerp(1.8f,1.15f,Mathf.InverseLerp(.46f,1.15f,distance));
                inspectionLight.color=Color.Lerp(new Color(1,.89f,.76f),new Color(.78f,.89f,1),
                    Mathf.InverseLerp(1,3,eyeHeight));
                Vector3 focus=Vector3.up*eyeHeight;
                // Stay inside the rear catwalk, ceiling trusses and side workshops.
                // Compensate for shortened camera travel with the field of view.
                Vector3 ray=Quaternion.Euler(-elevation,azimuth,0)*Vector3.forward;
                float desired=24*distance;
                float radius=Mathf.Min(desired,13.5f/Mathf.Max(.01f,Mathf.Abs(ray.x)));
                radius=Mathf.Min(radius,(11.4f-eyeHeight)/Mathf.Max(.01f,ray.y));
                if(ray.z<0)radius=Mathf.Min(radius,9.4f/-ray.z);
                cam.transform.position=focus+ray*radius;
                cam.fieldOfView=Mathf.Min(96,2*Mathf.Rad2Deg*Mathf.Atan(Mathf.Tan(20*Mathf.Deg2Rad)*widen*desired/radius));
                cam.transform.LookAt(focus);
            }else cam.transform.LookAt(new Vector3(-.25f,2.2f-offset,0));
        }

        void Update()
        {
            if(!cam)return;
            if(Mathf.Abs(cameraAspect-cam.aspect)>.001f)PositionCamera();
            TickBay();TickExhibit38(); if(loading)return;
            RefreshWebHangar();
            if(balanceLabel)balanceLabel.text=info.CurrencyProp.Amount.ToString("N0");
            // Slow changes in the accent lights, without flashing the tank's main illumination.
            blue.SetFloat("_Intensity",1.5f+.16f*Mathf.Sin(Time.unscaledTime*.85f));
            bool overUI = EventSystem.current && EventSystem.current.IsPointerOverGameObject();
            if (!modal && !overUI)
            {
                float scroll=Input.mouseScrollDelta.y;
                if(inspect){
                    if(Input.GetMouseButton(0)){
                        orbitActive=false;
                        targetAzimuth+=Input.GetAxis("Mouse X")*4;
                        targetElevation=Mathf.Clamp(targetElevation-Input.GetAxis("Mouse Y")*3,4,63);
                    }
                    if(Input.GetKeyDown(KeyCode.Home))SetCameraView("reset");
                    zoomTarget=Mathf.Clamp(zoomTarget-scroll*.045f,.46f,1.15f);
                }
                else if(Input.GetMouseButton(0))yaw-=Input.GetAxis("Mouse X")*5;
                if(!inspect&&scroll!=0) { distance=Mathf.Clamp(distance-scroll*.045f,.68f,1.2f);PositionCamera(); }
            }
            dragYaw=Mathf.LerpAngle(dragYaw,yaw,1-Mathf.Exp(-12*Time.unscaledDeltaTime));
            model.rotation=Quaternion.Euler(0,dragYaw,0);
            if(inspect){OrbitCamera();return;}
            if(Input.GetKeyDown(KeyCode.Escape)) CloseModal();
            else if(equipmentRoot && !modal) EquipmentKeys();
        }

        Transform Visual(Transform source, Transform parent)
        {
            var t=new GameObject(source.name).transform;t.SetParent(parent,false);
            t.localPosition=source.localPosition;t.localRotation=source.localRotation;t.localScale=source.localScale;
            var mf=source.GetComponent<MeshFilter>();var mr=source.GetComponent<MeshRenderer>();
            if(mf && mr && mr.enabled && mf.sharedMesh) { t.gameObject.AddComponent<MeshFilter>().sharedMesh=mf.sharedMesh;var r=t.gameObject.AddComponent<MeshRenderer>();r.sharedMaterials=mr.sharedMaterials;r.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.On; }
            foreach(Transform child in source) if(!child.GetComponent<Canvas>() && !child.GetComponent<ParticleSystem>()) Visual(child,t);
            t.gameObject.SetActive(source.gameObject.activeSelf);return t;
        }

        void RefreshTank()
        {
            Quaternion rotation=model.rotation;model.rotation=Quaternion.identity;
            if(preview) { preview.SetActive(false);ReleasePreviewObject(preview); }
            preview=new GameObject("Equipped tank preview");preview.transform.SetParent(model,false);
            bool comparing=equipmentRoot && pinnedHull;
            var shownSkin=rewardPaint?rewardPaint:equipmentRoot?(viewPinned?pinnedSkin:previewSkin):info.chosenSkin;
            var appearance=draft??WardenStyle.Active;
            var style=rewardPaint || (equipmentRoot && (comparing||equipmentCategory==2||previewSkin!=info.chosenSkin)) ? new WardenStyle() : appearance;
            var shownHull=equipmentRoot && previewHull ? (viewPinned?pinnedHull:previewHull) : info.chosenHull;
            var shownTurret=equipmentRoot && previewTurret ? (viewPinned?pinnedGun:previewTurret) : info.chosenTurret;
            style=style.ForParts(shownHull.Name,shownTurret.Name);
            var baseSkin=style.Resolve(false,shownSkin);
            var topSkin=style.Resolve(true,shownSkin);
            // A part being browsed must still show the actual equipment before purchase.
            var customHull=equipmentRoot && (comparing||equipmentCategory==0||shownHull!=info.chosenHull) ? null : WorkshopModels.Load(appearance.bodyModel,"Hull");
            var customGun=equipmentRoot && (comparing||equipmentCategory==1||shownTurret!=info.chosenTurret) ? null : WorkshopModels.Load(appearance.towerModel,"Turret");
            var hullAsset=customHull?customHull:Resources.Load<GameObject>("GarageParts/"+shownHull.Name);
            var turretAsset=customGun?customGun:Resources.Load<GameObject>("GarageParts/"+shownTurret.Name);
            var hull=Visual(hullAsset?hullAsset.transform:shownHull.prefabOfHull.transform,preview.transform);
            hull.gameObject.SetActive(true);hull.localPosition=Vector3.zero;hull.localRotation=Quaternion.identity;
            var mount=WorkshopModels.Mount(hull);
            var turret=Visual(turretAsset?turretAsset.transform:shownTurret.prefabOfTurret.transform,hull);turret.gameObject.SetActive(true);
            turret.position=mount?mount.position:hull.position+Vector3.up;turret.localRotation=Quaternion.identity;
            bool fitted=!customHull && WardenModels.FitHull(hull,shownHull.Name,turret);
            bool fittedGun=!customGun && WardenModels.FitGun(turret,shownTurret.Name);
            RareCosmetics.Apply(hull,turret,baseSkin);
            if (hullAsset && !customHull && !fitted) BorealTrim.Fit(hull, shownHull.Name, false);
            if (turretAsset && !customGun && !fittedGun) BorealTrim.Fit(turret, shownTurret.Name, true);
            if (customHull || customGun) Debug.Log("WORKSHOP_PREVIEW: "+hullAsset.name+" / "+turretAsset.name);
            // Extracted native meshes use the same Unity coordinates and mount hierarchy.
            var renderers=preview.GetComponentsInChildren<Renderer>();
            foreach(var r in renderers)
            {
                var properties=new MaterialPropertyBlock();
                properties.SetColor("_TankColor",new Color(.38f,.45f,.39f));
                bool top=r.transform.IsChildOf(turret);
                var skin=top?topSkin:baseSkin;
                properties.SetFloat("_isSkin",skin?1:0);
                BorealFinish.Apply(r,hull,turret,skin,properties);
                if(skin) properties.SetTexture("_Skin",skin.skinTexture);
                style.Apply(r,top,properties);
                r.SetPropertyBlock(properties);
            }
            if(renderers.Length>0)
            {
                var bounds=renderers[0].bounds;foreach(var r in renderers) bounds.Encapsulate(r.bounds);
                float scale=7.5f/Mathf.Max(bounds.size.x,bounds.size.z);
                preview.transform.localScale=Vector3.one*scale;
                // Recompute bounds after scaling and seat the tracks on the deck.
                bounds=renderers[0].bounds;foreach(var r in renderers) bounds.Encapsulate(r.bounds);
                preview.transform.position+=new Vector3(model.position.x-bounds.center.x,model.position.y-bounds.min.y,model.position.z-bounds.center.z);
            }
            model.rotation=rotation;
            Debug.Log("GARAGE_PREVIEW: "+shownHull.Name+" / "+shownTurret.Name+"; detailed="+(hullAsset && turretAsset)+"; renderers="+renderers.Length+"; paint="+ItemName(shownSkin));
            hullLabel.text=info.chosenHull.Name.ToUpperInvariant();turretLabel.text=info.chosenTurret.Name.ToUpperInvariant();
            skinLabel.text=info.chosenSkin?info.chosenSkin.Name.ToUpperInvariant():"ШТАТНАЯ";tankName.text=hullLabel.text+" / "+turretLabel.text;
            string hullName=info.chosenHull.Name;
            stats.text="БРОНЯ   "+(BattleRules.Armor(hullName)*BattleRules.ArmorMultiplier(hullName)).ToString("0")+"     /     ЩИТ   "+BattleRules.Shield(hullName).ToString("0")+"     /     СКОРОСТЬ   "+(BattleRules.MoveSpeed(hullName)*BattleRules.SpeedMultiplier(hullName)).ToString("0.#")+" м/с";
            levelLabel.text=SandboxBattle.MapTitle(levels[levelIndex]);
            missionNumber.text=(levelIndex+1).ToString("00");
        }

        RectTransform Rect(Transform parent,string name,float x,float y,float w,float h)
        {
            var r=new GameObject(name,typeof(RectTransform)).GetComponent<RectTransform>();r.SetParent(parent,false);
            r.anchorMin=r.anchorMax=new Vector2(0,1);r.pivot=new Vector2(0,1);r.anchoredPosition=new Vector2(x,-y);r.sizeDelta=new Vector2(w,h);return r;
        }
        Image Panel(Transform parent,string name,float x,float y,float w,float h,Color c)
        { var r=Rect(parent,name,x,y,w,h);var i=r.gameObject.AddComponent<Image>();i.color=c;if(w>20&&h>20){i.sprite=MenuSurface();i.type=Image.Type.Sliced;}i.raycastTarget=false;return i; }
        Text Label(Transform parent,string name,string value,float x,float y,float w,float h,int size,Color color,FontStyle style=FontStyle.Normal)
        {
            var t=Rect(parent,name,x,y,w,h).gameObject.AddComponent<Text>();t.font=font;t.text=value;t.fontSize=size;t.color=color;t.fontStyle=style;
            t.raycastTarget=false;t.horizontalOverflow=HorizontalWrapMode.Wrap;t.verticalOverflow=VerticalWrapMode.Truncate;return t;
        }
        Button Btn(Transform parent,string name,string title,float x,float y,float w,float h,Color color,UnityEngine.Events.UnityAction action)
        {
            var image=Panel(parent,name,x,y,w,h,color);image.raycastTarget=true;var button=image.gameObject.AddComponent<Button>();button.targetGraphic=image;
            var colors=button.colors;colors.highlightedColor=new Color(1.2f,1.2f,1.2f);colors.pressedColor=new Color(.7f,.85f,1);colors.fadeDuration=.12f;colors.disabledColor=new Color(.55f,.62f,.65f,.7f);button.colors=colors;
            if(color.a>.5f && w>=90 && h>=32)
            {
                var edge=color==gold?new Color(1,.9f,.61f):new Color(.41f,.76f,.83f,.45f);
                Panel(image.transform,"Upper edge",6,0,w-12,2,edge);
                if(color==gold)Panel(image.transform,"Lower edge",6,h-3,w-12,3,new Color(.58f,.25f,.05f,.65f));
            }
            button.onClick.AddListener(action);var text=Label(image.transform,"Label",title,8,0,w-16,h,18,color==gold?ink:Color.white,FontStyle.Bold);text.alignment=TextAnchor.MiddleCenter;
            text.resizeTextForBestFit=true;text.resizeTextMinSize=12;text.resizeTextMaxSize=18;return button;
        }

        void BuildInterface()
        {
            font=interfaceFont?interfaceFont:Resources.GetBuiltinResource<Font>("Arial.ttf");
            canvas=new GameObject("Garage interface",typeof(Canvas),typeof(CanvasScaler),typeof(GraphicRaycaster)).GetComponent<Canvas>();canvas.renderMode=RenderMode.ScreenSpaceOverlay;
            var scaler=canvas.GetComponent<CanvasScaler>();scaler.uiScaleMode=CanvasScaler.ScaleMode.ScaleWithScreenSize;scaler.referenceResolution=new Vector2(1600,900);scaler.matchWidthOrHeight=.5f;
            if(!EventSystem.current) new GameObject("EventSystem",typeof(EventSystem),typeof(StandaloneInputModule));
            shell=Rect(canvas.transform,"Hangar shell",0,0,1600,900).gameObject;
            var ui=shell.transform;
            Panel(ui,"Header",0,0,1600,88,new Color(.018f,.028f,.04f,.82f));
            Panel(ui,"Header line",32,87,1536,1,new Color(.32f,.47f,.55f,.35f));
            Panel(ui,"Profile badge",34,20,44,44,new Color(.12f,.23f,.29f,.9f));
            Label(ui,"Profile monogram","P",34,23,44,38,25,cyan,FontStyle.Bold).alignment=TextAnchor.MiddleCenter;
            Label(ui,"Player",info.enterName,94,20,300,28,21,Color.white,FontStyle.Bold);
            Label(ui,"Profile caption","ЛИЧНЫЙ АНГАР",95,51,280,18,11,muted);
            var brand=Btn(ui,"Hangar","STEEL WARDEN",650,6,300,54,new Color(0,0,0,0),CloseModal);
            var brandText=brand.GetComponentInChildren<Text>();brandText.resizeTextMaxSize=29;brandText.fontSize=29;
            Label(ui,"Brand subtitle","ЛИЧНЫЙ АНГАР",650,59,300,18,10,muted).alignment=TextAnchor.MiddleCenter;
            activeHeaderTab=Panel(ui,"Active tab",650,85,300,2,cyan);
            Label(ui,"Balance","КРИСТАЛЛЫ",1300,17,260,20,11,muted);
            balanceLabel=Label(ui,"Currency",info.CurrencyProp.Amount.ToString("N0"),1300,39,260,33,25,cyan,FontStyle.Bold);
            mainContent=Rect(ui,"Hangar content",0,0,1600,900).gameObject;ui=mainContent.transform;
#if !UNITY_WEBGL || UNITY_EDITOR
            if(WorkshopModels.Pack.ids.Length>0)
                Btn(ui,"Model workshop",GameLanguage.Current=="en"?"3D MODELS":"3D-МОДЕЛИ",406,19,198,48,ink,OpenModelWorkshop);
#endif
            var glass=new Color(.025f,.045f,.065f,.88f);
            Panel(ui,"Navigation backplate",24,140,268,550,new Color(.018f,.032f,.045f,.86f));
            Label(ui,"Menu eyebrow","ГЛАВНОЕ МЕНЮ",46,160,224,23,12,muted);
            MenuNav(ui,"Equipment","01","ГАРАЖ",214,Equipment);
            MenuNav(ui,"Missions","02","БОЕВОЙ ВЫЕЗД",288,ShowSortie);
            MenuNav(ui,"Network","03","СЕТЕВОЙ БОЙ",362,OpenLobby);
            MenuNav(ui,"Training","04","ОБУЧЕНИЕ",436,StartTraining);
            MenuNav(ui,"Settings","05","НАСТРОЙКИ",510,Settings);
            MenuNav(ui,"Help","06","УПРАВЛЕНИЕ",584,Help);
            Panel(ui,"Navigation accent",24,214,3,56,cyan);
            message=Label(ui,"Status","Техника готова",46,658,224,28,13,cyan);
            Panel(ui,"Mission",1240,190,328,228,glass);
            Label(ui,"Mission caption","БОЕВОЙ ВЫЕЗД",1262,212,282,24,12,muted);
            missionNumber=Label(ui,"Mission number","01",1262,250,48,42,29,cyan,FontStyle.Bold);
            levelLabel=Label(ui,"Level","",1321,250,225,42,24,Color.white,FontStyle.Bold);
            Panel(ui,"Mission divider",1262,310,284,1,new Color(.3f,.45f,.55f,.4f));
            Label(ui,"Mission hint","Сражение с ботами",1262,328,282,23,15,Color.white);
            Label(ui,"Map hint","Выберите доступный полигон",1262,358,210,35,12,muted);
            Btn(ui,"Previous level","<",1460,355,38,38,new Color(.09f,.15f,.20f),()=>ChangeLevel(-1));
            Btn(ui,"Next level",">",1508,355,38,38,new Color(.09f,.15f,.20f),()=>ChangeLevel(1));
            Panel(ui,"Loadout panel",1240,450,328,184,glass);
            Label(ui,"Loadout caption","ОСНАЩЕНИЕ",1262,472,282,22,12,muted);
            tankName=Label(ui,"Equipped title","",1262,510,282,38,23,Color.white,FontStyle.Bold);
            stats=Label(ui,"Stats","",1262,562,282,53,13,muted);
            launch=Btn(ui,"Launch","ИГРАТЬ  >",1240,669,328,90,gold,()=>{if(!AdminProfileSync.TrainingCompleted)ShowSortie();else StartCoroutine(Launch());});
            var playText=launch.GetComponentInChildren<Text>();playText.resizeTextMaxSize=31;playText.fontSize=31;playText.color=new Color(.055f,.09f,.035f);
            Label(ui,"Launch hint","Выбор режима перед боем",1240,770,328,26,12,muted).alignment=TextAnchor.MiddleCenter;
            Label(ui,"Prototype version","PROTOTYPE | v"+Application.version,1000,24,230,22,12,muted);
            Label(ui,"Orbit hint","Мышь — поворот обзора  ·  Колесо — масштаб",365,727,830,26,12,muted).alignment=TextAnchor.MiddleCenter;
            hullLabel=EquipmentCard("Hull card","КОРПУС",340,744,()=>OpenEquipment(true));
            turretLabel=EquipmentCard("Turret card","БАШНЯ",562,744,()=>OpenEquipment(false));
            skinLabel=EquipmentCard("Paint card","ОКРАСКА",784,744,()=>OpenCatalog(2));
            moduleLabel=EquipmentCard("Module card","МОДУЛИ · 1–4",1006,744,Modules);
            moduleLabel.text=BattleModule.Names[ModuleProgress.Slot(0)];
            Panel(ui,"Footer shade",0,860,1600,40,new Color(.018f,.028f,.04f,.8f));

        }

        void MenuNav(Transform parent,string name,string number,string title,float y,UnityEngine.Events.UnityAction action)
        {
            var button=Btn(parent,name,"",38,y,240,56,new Color(.045f,.075f,.095f,.9f),action);
            Label(button.transform,"Number",number,12,17,30,22,12,cyan);
            Label(button.transform,"Title",title,50,14,178,30,18,Color.white,FontStyle.Bold);
        }
        Text EquipmentCard(string name,string caption,float x,float y,UnityEngine.Events.UnityAction click)
        {
            var b=Btn(mainContent.transform,name,"",x,y,206,66,new Color(.035f,.065f,.085f,.94f),click);
            Label(b.transform,"Caption",caption,14,9,178,17,10,muted);
            return Label(b.transform,"Value","",14,31,178,26,18,Color.white,FontStyle.Bold);
        }
        void ChangeLevel(int step)
        {
            if(loading || levels==null || levels.Length==0)return;
            levelIndex=(levelIndex+step+levels.Length)%levels.Length;
            levelLabel.text=SandboxBattle.MapTitle(levels[levelIndex]);
            missionNumber.text=(levelIndex+1).ToString("00");
        }
        void CloseModal() { if(modal) { if(draft!=null)SetStyle("cancel");BattleSoundSettings.Save();Destroy(modal);modal=null; } else if(equipmentRoot) CloseEquipment(); }
        Transform Dialog(string title)
        {
            if(modal)Destroy(modal);var blocker=Panel(canvas.transform,"Modal",0,0,1600,900,new Color(0,0,0,.65f));blocker.raycastTarget=true;modal=blocker.gameObject;
            var panel=Panel(blocker.transform,"Dialog",450,220,700,440,ink);
            Panel(panel.transform,"Accent",0,0,700,3,cyan);Label(panel.transform,"Title",title,32,25,590,50,27,Color.white,FontStyle.Bold);
            Btn(panel.transform,"Close","X",630,21,45,42,ink,CloseModal);return panel.transform;
        }
        void ShowSortie()
        {
            var p=Dialog("БОЕВОЙ ВЫЕЗД");
            Label(p,"Selected map",SandboxBattle.MapTitle(levels[levelIndex]),32,100,630,45,26,Color.white,FontStyle.Bold);
            Label(p,"Sortie help","Сражение с ботами\nВыберите доступный полигон",32,164,630,70,19,muted);
            Btn(p,"Previous","<",32,255,70,48,ink,()=>{ChangeLevel(-1);ShowSortie();});
            Btn(p,"Next",">",118,255,70,48,ink,()=>{ChangeLevel(1);ShowSortie();});
            Btn(p,"Winter freight",GameLanguage.Current=="en"?"WINTER FREIGHT":"ЗИМНИЙ РЕЙС",212,255,448,48,ink,OnWinterFreight);
            Btn(p,"Training",AdminProfileSync.TrainingCompleted?"ПОВТОРИТЬ ОБУЧЕНИЕ":"ПЕРВЫЙ БОЙ · ОБУЧЕНИЕ",32,320,300,60,ink,StartTraining);
            Btn(p,"Start","ИГРАТЬ",355,320,305,60,gold,()=>{CloseModal();StartCoroutine(Launch());});
        }
        void StartTraining()
        {
            PlayerPrefs.SetInt("Sandbox.Mission",7);PlayerPrefs.SetInt("Sandbox.Difficulty",0);
            BattleEntry.AutoStart=true;BattleEntry.Room=null;
            int sandbox=System.Array.IndexOf(levels,SandboxBattle.SceneName);if(sandbox>=0)levelIndex=sandbox;
            StartCoroutine(Launch());
        }
        void Equipment()
        {
            OpenEquipment(true);
        }
        void Help()
        {
            var p=Dialog("УПРАВЛЕНИЕ");
            Label(p,"Bindings","СТРЕЛКИ / WASD     Движение и поворот корпуса\nМЫШЬ                         Прицеливание\nПРОБЕЛ / ЛКМ             Огонь\nESC                              Пауза\nDELETE                         Вернуть перевёрнутый танк",32,100,640,230,20,Color.white);
            Label(p,"Garage controls","В ангаре: перетаскивание — вращение, колесо — масштаб.",32,355,635,55,16,muted);
        }
        void Settings()
        {
            var p=Dialog("НАСТРОЙКИ");
            VolumeSlider(p,"ОБЩАЯ","GarageVolume",BattleSoundSettings.Master,100);
            VolumeSlider(p,"ДВИГАТЕЛЬ","Battle.Audio.Engine",BattleSoundSettings.Engine,144);
            VolumeSlider(p,"ГУСЕНИЦЫ","Battle.Audio.Tracks",BattleSoundSettings.Tracks,188);
            VolumeSlider(p,"ОРУЖИЕ И ПОПАДАНИЯ","Battle.Audio.Weapons",BattleSoundSettings.Weapons,232);
            Label(p,"Graphics caption","ГРАФИКА: "+BrowserGraphics.Names[BrowserGraphics.Level],32,281,620,30,16,muted);
            for(int i=0;i<3;i++){int quality=i;Btn(p,"Quality "+i,BrowserGraphics.Names[i],32+i*213,316,204,43,ink,()=>{BattleSoundSettings.Save();BrowserGraphics.Set(quality);Settings();});}
            Btn(p,"Reset view","СБРОСИТЬ ОБЗОР",32,378,300,42,new Color(.12f,.18f,.23f),()=>{yaw=-22;distance=.76f;PositionCamera();});
        }
        void VolumeSlider(Transform p,string caption,string key,float value,float y)
        {
            var label=Label(p,key+" caption",caption+"  "+Mathf.RoundToInt(value*100)+"%",32,y-5,285,28,14,muted);
            var track=Panel(p,key,320,y,342,18,new Color(.17f,.23f,.29f));track.raycastTarget=true;
            var fillArea=Rect(track.transform,"Fill area",0,0,342,18);
            var fillImage=Panel(fillArea,"Fill",0,0,342,18,cyan);
            fillImage.rectTransform.anchorMin=Vector2.zero;fillImage.rectTransform.anchorMax=Vector2.one;
            fillImage.rectTransform.sizeDelta=Vector2.zero;fillImage.rectTransform.anchoredPosition=Vector2.zero;
            var handle=Panel(track.transform,"Handle",0,-6,14,36,Color.white);
            handle.rectTransform.sizeDelta=new Vector2(12,12);handle.rectTransform.anchoredPosition=Vector2.zero;
            var slider=track.gameObject.AddComponent<Slider>();slider.fillRect=fillImage.rectTransform;slider.handleRect=handle.rectTransform;slider.targetGraphic=handle;
            slider.minValue=0;slider.maxValue=1;slider.value=value;
            slider.onValueChanged.AddListener(v=>{BattleSoundSettings.Set(key,v);label.text=caption+"  "+Mathf.RoundToInt(v*100)+"%";});
        }
        public void EnterMatch(string json)
        {
            if(loading || !info || !launch || levels==null)return;
            var entry=JsonUtility.FromJson<SandboxBattle.Entry>(json);
            if(entry==null || string.IsNullOrEmpty(entry.room))return;
            var index=System.Array.IndexOf(levels,entry.map);
            if(index<0 || !entry.map.EndsWith("Battle"))return;
            levelIndex=index;
            SandboxBattle.PendingEntry=entry;
            StartCoroutine(Launch());
        }
#if UNITY_WEBGL && !UNITY_EDITOR
        [System.Runtime.InteropServices.DllImport("__Internal")]
        static extern void WardenDeploy(string scene,float progress,string room="",int mission=-1,string trial="");
#else
        static void WardenDeploy(string scene,float progress,string room="",int mission=-1,string trial=""){}
#endif
        [System.Serializable] class Deployment {public string map; public int mission;}
        [UnityEngine.Scripting.Preserve]
        public void RetryDeployment(string json)
        {
            if(loading || !AdminProfileSync.Ready)return;
            var request=JsonUtility.FromJson<Deployment>(json);
            int index=System.Array.IndexOf(levels,request.map);
            if(index<0 || !request.map.EndsWith("Battle"))return;
            levelIndex=index;
            BattleEntry.Room=null;
            BattleEntry.AutoStart=request.mission==7||request.mission==8||request.mission==9;
            if(BattleEntry.AutoStart)PlayerPrefs.SetInt("Sandbox.Mission",request.mission);
            StartCoroutine(Launch());
        }
        IEnumerator Launch()
        {
            if(loading)yield break;loading=true;openGate=true;launch.interactable=false;CloseModal();
            if(SandboxBattle.PendingTrial?.range!=true){info.SaveGame();PlayerPrefs.Save();}
            string destination=levels[levelIndex];
            WardenDeploy(destination,0,BattleEntry.Room??"",BattleEntry.AutoStart?PlayerPrefs.GetInt("Sandbox.Mission",0):-1,
                SandboxBattle.PendingTrial==null?"":JsonUtility.ToJson(SandboxBattle.PendingTrial));
            message.text="Загрузка полигона…";
            yield return new WaitForSecondsRealtime(.78f);
            var op=SceneManager.LoadSceneAsync(destination);
            int shown=0;
            while(!op.isDone) {
                int percent=Mathf.RoundToInt(op.progress*100);
                if(shown!=percent){
                    shown=percent;message.text="Загрузка  "+shown+"%";
                    WardenDeploy(destination,op.progress);
                }
                yield return null;
            }
            WardenDeploy(destination,-1);
        }
        void OnDestroy() { foreach(var resource in owned) if(resource) ReleasePreviewObject(resource); }
    }
}
