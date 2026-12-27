using UnityEngine;
using UnityEngine.SceneManagement;

namespace TankiIntegration
{
    // Values are sRGB swatches. Gameplay weather modulates the base exposure,
    // mist and key light each frame, as before.
    internal readonly struct ArenaLight
    {
        internal readonly Color Haze,Zenith,Sun,Trim;
        internal readonly float Elevation,Bearing,Power;
        ArenaLight(int haze,int sky,int sun,int trim,float elevation,float bearing,float power)
        {
            Haze=RGB(haze);Zenith=RGB(sky);Sun=RGB(sun);Trim=RGB(trim);
            Elevation=elevation;Bearing=bearing;Power=power;
        }
        static Color RGB(int c)=>new Color32((byte)(c>>16),(byte)(c>>8),(byte)c,255);

        internal static ArenaLight For(string scene,int atlas,int sector)
        {
            switch(atlas){
                case 1:return new ArenaLight(0xf3cf9d,0x2d7fa7,0xffdeac,0xffb829,27,-112,1.42f);
                case 2:return new ArenaLight(0xa3b5ba,0x385580,0xffd4a2,0xff8531,19,-65,1.45f);
                case 3:return new ArenaLight(0xd5c5a0,0x45567a,0xffdfac,0xf6b33d,31,136,1.28f);
                case 4:return new ArenaLight(0xa9d7dd,0x163b71,0xd3eeff,0x53f1ff,26,-131,1.22f);
                case 5:return new ArenaLight(0x775794,0x171235,0xffbdb9,0x08ffeb,12,108,1.08f);
                case 6:return new ArenaLight(0xb0b796,0x465864,0xffe3af,0xffb54a,21,-74,1.24f);
                case 7:return new ArenaLight(0x973834,0x221d38,0xff9263,0xff5024,16,-100,1.42f);
                case 8:
                    if(sector==1)return new ArenaLight(0xa3cbda,0x185178,0xe4f3ff,0x0cfcfa,32,107,1.2f);
                    if(sector==2)return new ArenaLight(0xf5c68a,0x4788a4,0xffd28b,0xffcd4a,26,-116,1.4f);
                    if(sector==3)return new ArenaLight(0x332e59,0x050625,0xcadfff,0x36ffc1,24,125,1.38f);
                    return new ArenaLight(0xd9ad84,0x413652,0xffbf8c,0xff8b27,18,-135,1.52f);
            }
            switch(scene){
                case "Level 1":return new ArenaLight(0xc4dcdd,0x437d9e,0xffebb9,0xffbb58,33,-62,1.17f);
                case "Level 2":return new ArenaLight(0xe8b27f,0x474880,0xffcea5,0x6fe9fa,22,121,1.3f);
                case "FoundryBattle":return new ArenaLight(0xf4bc83,0x49547a,0xffc184,0xff761f,21,-139,1.45f);
                case "QuarryBattle":return new ArenaLight(0xf4debb,0x297aab,0xffe6b3,0xffc64d,38,-100,1.38f);
                case "PolarBattle":return new ArenaLight(0xbde5ef,0x285b96,0xffefd6,0xff7721,24,-145,1.26f);
                case "RuinsBattle":return new ArenaLight(0xe6b395,0x4d556b,0xffc185,0xffb349,16,-110,1.52f);
                case "ForestBattle":return new ArenaLight(0xbacdc1,0x377e98,0xffedbe,0xa4d36b,32,-121,1.38f);
                case "VolcanoBattle":return new ArenaLight(0xa04435,0x211c36,0xff8755,0xff5418,15,-142,1.52f);
                case "PortBattle":return new ArenaLight(0xa2d1de,0x225488,0xffe6c4,0xffaa2c,30,-108,1.32f);
                case "NeonBattle":return new ArenaLight(0x352953,0x070b29,0x92b6ff,0x13ddff,27,136,.95f);
                case "HeliosBattle":return new ArenaLight(0xf6bb83,0x506da2,0xffc47b,0x5ee3ff,14,-126,1.51f);
                case "LockBattle":return new ArenaLight(0x9fb6c9,0x314868,0xffdfc3,0xffb847,30,125,1.17f);
                case "PripyatBattle":return new ArenaLight(0xc4c7a0,0x44737d,0xffe7ae,0xf4bf51,25,58,1.28f);
                case "ChernobylBattle":return new ArenaLight(0xb59b87,0x374963,0xffba86,0xff7132,18,-78,1.48f);
                case "StationBattle":return new ArenaLight(0xa0bacb,0x333f72,0xffcd98,0xffac46,16,-128,1.42f);
                case "BreakwaterBattle":return new ArenaLight(0xa0cfde,0x245078,0xf8f4ea,0x45ecec,27,139,1.25f);
                case "MesaBattle":return new ArenaLight(0xf0c19c,0x296a95,0xffcc9f,0xffba67,27,-115,1.43f);
                case "AuroraBattle":return new ArenaLight(0x43557b,0x0b163f,0xffc597,0xffa542,12,-58,1.29f);
                case "GlacierBattle":return new ArenaLight(0xcfe9f3,0x186696,0xcdeaff,0x2bdfff,30,126,1.24f);
                default:return new ArenaLight(0xc1d9da,0x2c77ad,0xffedc9,0xffac61,36,-53,1.25f);
            }
        }

        internal void SetLight(Light sun)
        {
            sun.color=Sun;sun.intensity=Power;sun.transform.rotation=Quaternion.Euler(Elevation,Bearing,0);
            RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.ambientSkyColor=Color.Lerp(new Color(.47f,.57f,.69f),Haze,.39f);
            RenderSettings.ambientEquatorColor=Color.Lerp(new Color(.34f,.39f,.46f),Haze,.22f);
            RenderSettings.ambientGroundColor=Color.Lerp(new Color(.21f,.21f,.24f),Haze,.14f);
            RenderSettings.fogColor=Haze;
        }

        internal static void Legacy(Scene scene)
        {
            var theme=For(scene.name,0,0);
            LegacyGround.Install();
            ArenaVistas.Build(new GameObject("Range backdrop").transform,scene.name,0,0,theme.Trim);
            var cam=Camera.main;
            var key=GameObject.Find("Directional Light");
            var light=key?key.GetComponent<Light>():null;
            if(!light || !cam)return;
            // Keep the direction that was baked into each legacy terrain.
            var original=light.transform.rotation;
            theme.SetLight(light);
            light.transform.rotation=original;
            ArenaSky.Install(cam,light,scene.name,0,0,theme.Haze,theme.Zenith);
        }
    }

    public sealed partial class SandboxBattle
    {
        Transform skylineRoot;
        void SetArenaView(Light sun,string climate,int atlas=0,int sector=0)
        {
            string scene=SceneManager.GetActiveScene().name;
            var theme=ArenaLight.For(scene,atlas,sector);
            bool overrideSky=atlas==0 && frontier<0 && (climate=="night"||climate=="winter");
            if(!overrideSky)theme.SetLight(sun);
            cameraRig.backgroundColor=RenderSettings.fogColor;
            Color sky=climate=="night"?new Color(.035f,.063f,.16f):theme.Zenith;
            weatherSky=ArenaSky.Install(cameraRig,sun,scene,atlas,sector,RenderSettings.fogColor,sky);
            skySimple=weatherSky && weatherSky.IsKeywordEnabled("LOW_SKY");
            if(skylineRoot)Destroy(skylineRoot.gameObject);
            skylineRoot=new GameObject("Distant architecture").transform;
            skylineRoot.SetParent(transform,false);
            skylineRoot.position=Vector3.up*(atlas==0?0:AtlasY);
            ArenaVistas.Build(skylineRoot,scene,atlas,sector,theme.Trim);
            if(atlas==0 && scene=="StationBattle" && BrowserGraphics.Level>0)
                skylineRoot.gameObject.AddComponent<StationLighting>().Install(sun);
            if(atlas>0){
                sky26=theme.Haze;
                ambientBase=RenderSettings.ambientSkyColor;
                sunTone=sun.color;sunShadow=sun.shadowStrength;
                daylight=sun.intensity;midday=sun.transform.rotation;
            }
            Debug.Log("FRONT_VIEW "+scene+" "+atlas+"."+sector+" sky="+(weatherSky!=null));
        }
    }
}
