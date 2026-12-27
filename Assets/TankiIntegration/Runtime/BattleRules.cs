using UnityEngine;

namespace TankiIntegration
{
    // One source of combat values for the mission and garage descriptions.
    public static class BattleRules
    {
        public const float Acceleration=4.5f,Braking=18,Coasting=7,Reverse=.55f,TurnSlow=85,TurnFast=55,TurnAcceleration=240,TurnBraking=320,TurretSpeed=155,RailCharge=.65f,ProjectileSpeed=55,ProjectileRadius=.16f,ShieldDelay=7,ShieldRate=.065f;
        public static float Reload(string gun) => ConceptSeries.WeaponBase(gun)=="Railgun"?2.25f:ConceptSeries.WeaponBase(gun)=="Firebird"?.13f:ConceptSeries.WeaponBase(gun)=="Twins"?.38f:ConceptSeries.WeaponBase(gun)=="M65 Vulcan"?.12f:1;
        public static float Range(string gun) => ConceptSeries.WeaponBase(gun)=="Firebird"?17:ConceptSeries.WeaponBase(gun)=="M65 Vulcan"?65:110;
        public static float Damage(string gun) => ConceptSeries.WeaponBase(gun)=="Railgun"?100:ConceptSeries.WeaponBase(gun)=="Firebird"?12:ConceptSeries.WeaponBase(gun)=="Twins"?22:ConceptSeries.WeaponBase(gun)=="M65 Vulcan"?5:48;
        public static float FlameFalloff(float distance)=>Mathf.Lerp(1,.45f,Mathf.Clamp01(distance/Range("Firebird")));
        public static float Armor(string hull)
        {
            switch(ConceptSeries.HullBase(hull)){case "Hornet":return 185;case "Hunter":return 240;case "Viking":return 290;case "Dictator":return 320;case "Titan":return 350;case "Mammoth":return 450;default:return 150;}
        }
        public static float Shield(string hull)=>300;
        public static float MoveSpeed(string hull)
        {
            switch(ConceptSeries.HullBase(hull)){case "Hornet":return 9.5f;case "Hunter":return 9;case "Viking":return 8.5f;case "Dictator":return 8;case "Titan":return 7.5f;case "Mammoth":return 7;default:return 10;}
        }
        public static int Level(string part) => Mathf.Clamp(PlayerPrefs.GetInt("Sandbox.Upgrade."+part,0),0,3);
        public static int Price(string part) => 150*(Level(part)+1);
        public static float ArmorMultiplier(string part) => 1+.08f*Level(part);
        public static float SpeedMultiplier(string part) => 1+.02f*Level(part);
        public static float DamageMultiplier(string part) => 1+.06f*Level(part);
        public static ushort PurchasePrice(string part)
        {
            if(ConceptSeries.Contains(part))return 500;
            switch(part)
            {
                case "Wasp":case "Smoky":return 0;
                case "Hunter":case "Firebird":return 150;
                case "Twins":return 200;
                case "Titan":case "Hornet":case "M65 Vulcan":return 250;
                case "Dictator":return 300;
                case "Viking":case "Railgun":return 350;
                case "Mammoth":return 450;
                default:throw new System.ArgumentException("Unknown combat part: "+part);
            }
        }
        public static bool Upgrade(string part)
        {
            var info=GameInfoSaver.instance;
            if(!info || Level(part)>=3 || info.CurrencyProp.Amount<Price(part))return false;
            info.CurrencyProp.SubtractCurrency((ushort)Price(part));
            PlayerPrefs.SetInt("Sandbox.Upgrade."+part,Level(part)+1);
            info.SaveGame();PlayerPrefs.Save();return true;
        }
    }
    public static class BrowserGraphics
    {
        // Read the preference once, not for every particle, vehicle and light.
        static int levelCache=-1;
        public static int Level => levelCache<0 ? (levelCache=Mathf.Clamp(PlayerPrefs.GetInt("Browser.Graphics",1),0,2)) : levelCache;
        public static readonly string[] Names={"НИЗКАЯ","СРЕДНЯЯ","ВЫСОКАЯ"};
        public static void Set(int level){levelCache=Mathf.Clamp(level,0,2);PlayerPrefs.SetInt("Browser.Graphics",levelCache);PlayerPrefs.Save();Apply();}
        public static void Apply()
        {
            int q=Level;
            QualitySettings.shadows=q==0?ShadowQuality.Disable:ShadowQuality.All;
            QualitySettings.shadowResolution=q==2?ShadowResolution.High:ShadowResolution.Medium;
            QualitySettings.shadowDistance=q==0?0:q==1?40:65;
            QualitySettings.pixelLightCount=q==0?1:q==1?2:4;
            QualitySettings.antiAliasing=q==2?4:0;
            QualitySettings.masterTextureLimit=q==0?1:0;
            QualitySettings.lodBias=q==0?.6f:q==1?1:1.5f;
            QualitySettings.shadowCascades=q==2?2:0;
            Application.targetFrameRate=q==0?30:60;
        }
    }
}
