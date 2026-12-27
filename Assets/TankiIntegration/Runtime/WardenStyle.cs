using System;
using System.Linq;
using UnityEngine;

namespace TankiIntegration
{
    [Serializable]
    internal sealed class WardenStyle
    {
        public int body, tower, number, sticker, crest, bay;
        [Serializable] public class PartSkin { public string part; public int finish; }
        public PartSkin[] partSkins;
        public int[] moduleSkins;
        internal int ModuleSkin(int id) => moduleSkins!=null && id>=0 && id<moduleSkins.Length ? Mathf.Clamp(moduleSkins[id],0,9) : 0;
        internal Color ModuleColor(int id) => paints[ModuleSkin(id)];
        internal Color ModuleAccent(int id) => stripes[ModuleSkin(id)];
        // The wire format contains only workshop palette indices. Never deserialize a
        // peer's profile, attachment names or asset paths into a local appearance.
        internal static readonly WardenStyle Factory=new WardenStyle();
        internal static WardenStyle FromLivery(string digits)
        {
            if(digits==null || digits.Length!=19)return Factory;
            for(int i=0;i<digits.Length;i++)
                if(digits[i]<'0'||digits[i]>'9')return Factory;
            var style=new WardenStyle{body=digits[0]-'0',tower=digits[1]-'0',moduleSkins=new int[17]};
            for(int i=0;i<17;i++)style.moduleSkins[i]=digits[i+2]-'0';
            return style;
        }
        internal static Color Plate(int finish)=>paints[finish];
        internal static Color Accent(int finish)=>stripes[finish];
        internal WardenStyle ForParts(string hull,string gun)
        {
            if(partSkins==null||partSkins.Length==0)return this;
            var clone=(WardenStyle)MemberwiseClone();
            foreach(var entry in partSkins){
                if(entry==null)continue;
                if(entry.part==hull){clone.body=Mathf.Clamp(entry.finish,0,9);clone.bodyPaint="";}
                if(entry.part==gun){clone.tower=Mathf.Clamp(entry.finish,0,9);clone.towerPaint="";}
            }
            return clone;
        }
        public string bodyPaint="", towerPaint="";
        public string bodyModel="", towerModel="";
        // A zero series follows the equipped skin. The workshop finishes are free cosmetics.
        static readonly string[] PaintHex = { "357977","422E69","337F80","282A31","E4EBE9","C06423","1F2938","15404D","513636","243655" };
        static readonly string[] StripeHex = { "FC922E","B181FF","FFA635","EB3932","BE823B","FFC441","00EEEA","AEFFE8","FFC064","F4529D" };
        static readonly string[] LightHex = { "65E6FF","DB8FFF","63EBFF","FF4334","91CFFF","FFAB43","00FFDB","5FFFF2","FF8A42","C4A1FF" };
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
            s.body=Mathf.Clamp(s.body,0,9); s.tower=Mathf.Clamp(s.tower,0,9);
            if (!WorkshopModels.Has(s.bodyModel,"Hull")) s.bodyModel="";
            if (!WorkshopModels.Has(s.towerModel,"Turret")) s.towerModel="";
            if (s.bay<0 || s.bay>2 && !WorkshopModels.Has(WorkshopModels.Bay(s.bay),"Garage")) s.bay=0;
            s.number=Mathf.Clamp(s.number,0,1000);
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
            Active.partSkins=null;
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
#if !UNITY_WEBGL || UNITY_EDITOR
        void OpenModelWorkshop()
        {
            bool en=GameLanguage.Current=="en";
            SetStyle("editing");
            modal=Panel(canvas.transform,"Workshop",1120,202,426,435,ink).gameObject;
            modal.GetComponent<UnityEngine.UI.Image>().raycastTarget=true;
            var panel=modal.transform;
            Label(panel,"Models",en?"3D MODELS":"3D-МОДЕЛИ",22,18,382,42,25,cyan,FontStyle.Bold);
            void Row(int y,string title,string[] labels,int index,Action<int> change)
            {
                Label(panel,title,title,22,y,380,23,14,muted);
                var text=Label(panel,title+" selection",labels[index],76,y+24,274,43,17,Color.white);
                text.alignment=TextAnchor.MiddleCenter;
                void Step(int delta)
                {
                    index=(index+delta+labels.Length)%labels.Length;
                    text.text=labels[index];change(index);
                    SetBay(draft.bay);RefreshTank();
                }
                Btn(panel,title+" back","<",22,y+24,52,43,dark.color,()=>Step(-1));
                Btn(panel,title+" next",">",352,y+24,52,43,dark.color,()=>Step(1));
            }
            foreach(bool top in new[]{false,true})
            {
                var ids=new[]{""}.Concat(WorkshopModels.Pack.ids.Where(id=>id.StartsWith(top?"Turret_":"Hull_"))).ToArray();
                Row(top?158:68,top?(en?"Turret":"Башня"):(en?"Hull":"Корпус"),
                    ids.Select(id=>id==""?(en?"Equipped":"Штатная"):id.Replace('_',' ')).ToArray(),
                    Mathf.Max(0,Array.IndexOf(ids,top?draft.towerModel:draft.bodyModel)),
                    i=>{if(top)draft.towerModel=ids[i];else draft.bodyModel=ids[i];});
            }
            Row(248,en?"Hangar":"Ангар",en?new[]{"Day","Night","Winter","Classic","First snow"}:
                new[]{"Дневной","Ночной","Зимний","Классика","Первый снег"},draft.bay,i=>draft.bay=i);
            Btn(panel,"Discard",en?"Cancel":"Отмена",22,355,176,52,dark.color,CloseModal);
            Btn(panel,"Save",en?"Apply":"Применить",213,355,191,52,gold,()=>{
                SetStyle("apply:"+JsonUtility.ToJson(draft));CloseModal();
            });
        }
#endif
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
