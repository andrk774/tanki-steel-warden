using System;
using System.Linq;
using UnityEngine;

namespace TankiIntegration
{
    [Serializable]
    internal sealed class WardenStyle
    {
        public int body, tower, number, sticker, crest, bay;
        public string bodyPaint="", towerPaint="";
        // A zero series follows the equipped skin. The six workshop finishes are free cosmetics.
        static readonly string[] PaintHex = { "357977","422E69","337F80","282A31","E4EBE9","C06423","1F2938" };
        static readonly string[] StripeHex = { "FC922E","B181FF","FFA635","EB3932","BE823B","FFC441","00EEEA" };
        static readonly string[] LightHex = { "65E6FF","DB8FFF","63EBFF","FF4334","91CFFF","FFAB43","00FFDB" };
        static Color[] Palette(string[] hex) => hex.Select(value => { ColorUtility.TryParseHtmlString("#"+value,out var c); return c; }).ToArray();
        static readonly Color[] paints=Palette(PaintHex), stripes=Palette(StripeHex), lights=Palette(LightHex);
        static string key="Warden.Style.local";
        internal static WardenStyle Active { get; private set; } = new WardenStyle();
        internal static void Load(string profile)
        {
            key="Warden.Style."+profile;
            Active=Parse(PlayerPrefs.GetString(key,"{}"));
        }
        internal static WardenStyle Parse(string json)
        {
            WardenStyle s;
            try { s=JsonUtility.FromJson<WardenStyle>(json) ?? new WardenStyle(); }
            catch (ArgumentException) { s=new WardenStyle(); }
            s.body=Mathf.Clamp(s.body,0,6); s.tower=Mathf.Clamp(s.tower,0,6);
            s.bay=Mathf.Clamp(s.bay,0,2); s.number=Mathf.Clamp(s.number,0,1000);
            s.sticker=Mathf.Clamp(s.sticker,0,3); s.crest=Mathf.Clamp(s.crest,0,3);
            s.bodyPaint=s.body==0 && Owned(s.bodyPaint) ? s.bodyPaint : "";
            s.towerPaint=s.tower==0 && Owned(s.towerPaint) ? s.towerPaint : "";
            return s;
        }
        static SkinCard Owned(string name)
        {
            if(string.IsNullOrEmpty(name))return null;
            return GameInfoSaver.instance.skinsList.unlockedSkins.FirstOrDefault(s=>s && s.Name==name);
        }
        internal void Save()
        {
            Active=this;
            PlayerPrefs.SetString(key,JsonUtility.ToJson(this));
            PlayerPrefs.Save();
        }
        internal static void FollowEquipped()
        {
            Active.body=Active.tower=0;
            Active.bodyPaint=Active.towerPaint="";
            Active.Save();
        }
        internal SkinCard Resolve(bool top,SkinCard fallback)
        {
            if((top?tower:body)!=0)return null;
            return Owned(top?towerPaint:bodyPaint) ?? fallback;
        }
        internal void Apply(Renderer r,bool top,MaterialPropertyBlock block)
        {
            int n=top?tower:body;
            block.SetFloat("_Series",n);
            block.SetColor("_FinishColor",paints[n]);
            block.SetColor("_StripeColor",stripes[n]);
            block.SetColor("_LensColor",lights[n]);
            block.SetVector("_Insignia",new Vector4(number,sticker,crest,0));
            var material=r.sharedMaterial;
            if(material && (material.name=="Cyan optics" || material.name=="Optics"))
            {
                block.SetColor("_Color",lights[n]);block.SetColor("_EmissionColor",lights[n]*1.8f);
            }
        }
    }

    public sealed partial class GarageMenu
    {
        WardenStyle draft;
        SkinCard rewardPaint;
        bool inspect;
        float previousZoom,previousYaw;
        void SetStyle(string command)
        {
            if(command=="editing"){draft=WardenStyle.Parse(JsonUtility.ToJson(WardenStyle.Active));PositionCamera();return;}
            if(command.StartsWith("camera:")&&inspect){SetCameraView(command.Substring(7));return;}
            if(command=="doors"){openGate=!openGate;return;}
            if(command.StartsWith("preview:"))draft=WardenStyle.Parse(command.Substring(8));
            else if(command.StartsWith("apply:"))
            {
                WardenStyle.Parse(command.Substring(6)).Save();
                draft=null;
            }
            else if(command.StartsWith("reward:"))
            {
                string name=command.Substring(7);
                rewardPaint=info.skinsList.allSkins.FirstOrDefault(s=>s && s.Name==name);
            }
            else if(command=="cancel"){draft=null;rewardPaint=null;}
            else if(command=="inspect" || command=="exit"){
                if(inspect==(command=="inspect"))return;
                inspect=command=="inspect";
                if(inspect){
                    previousZoom=distance;previousYaw=yaw;yaw=0;
                    elevation=19;azimuth=35;eyeHeight=2.2f;SetCameraView("reset");
                }else{distance=previousZoom;yaw=previousYaw;}
                PositionCamera();
                return;
            }
            else return;
            PositionCamera();SetBay((draft??WardenStyle.Active).bay);
            RefreshTank();
        }
    }
}
