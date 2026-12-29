using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using UnityEngine;
using UnityEngine.UI;
namespace TankiIntegration
{
    public sealed class GameLanguage:MonoBehaviour
    {
        // Only the browser player links the JavaScript locale bridge.
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern string TankiLocaleGet();
#else
        static string TankiLocaleGet()=>PlayerPrefs.GetString("Game.Language","ru");
#endif
        static string language;
        static Dictionary<string,string> translations;
        static KeyValuePair<string,string>[] phrases;
        class Label {public string original,rendered;}
        readonly Dictionary<Text,Label> labels=new Dictionary<Text,Label>();float next;
        public static string Current
        {
            get
            {
                if(language==null)language=TankiLocaleGet();
                return language=="en"?"en":"ru";
            }
        }
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        static void Install(){var go=new GameObject("Game language");DontDestroyOnLoad(go);go.AddComponent<GameLanguage>();}
        public void SetLanguage(string code){language=code=="en"?"en":"ru";PlayerPrefs.SetString("Game.Language",language);PlayerPrefs.Save();next=0;}
        public static string Tr(string value)
        {
            if(string.IsNullOrEmpty(value)||Current!="en")return value;
            if(translations==null)
            {
                translations=new Dictionary<string,string>();var file=Resources.Load<TextAsset>("English");
                if(file)foreach(var row in file.text.Split('\n')){int at=row.IndexOf('|');if(at>0)translations[row.Substring(0,at).Replace("\\n","\n")]=row.Substring(at+1).TrimEnd('\r').Replace("\\n","\n");}
                phrases=translations.OrderByDescending(p=>p.Key.Length).ToArray();
            }
            if(translations.TryGetValue(value,out var exact))return exact;
            foreach(var p in phrases)if(p.Key.Length>=4)value=value.Replace(p.Key,p.Value);
            value=value.Replace("ЩИТ","SHIELD").Replace("°/с","°/s");value=Regex.Replace(value,@"\bВЫ\b","YOU");
            value=Regex.Replace(value,@"(?<=\d)\s*м/с", " m/s");value=Regex.Replace(value,@"(?<=\d)\s*с\b", " s");value=Regex.Replace(value,@"(?<=\d)\s*м\b", " m");return value;
        }
        [UnityEngine.Scripting.Preserve]
        public void EnterMatch(string json)
        {
            var garage=FindObjectOfType<GarageMenu>();
            if(garage)garage.EnterMatch(json);
        }
        [UnityEngine.Scripting.Preserve]
        public void HangarAction(string action)
        {
            var garage=FindObjectOfType<GarageMenu>();
            if(garage)garage.WebAction(action);
        }
        void LateUpdate()
        {
            if(Time.unscaledTime<next)return;next=Time.unscaledTime+.2f;
            foreach(var key in labels.Keys.Where(t=>!t).ToArray())labels.Remove(key);
            foreach(var text in FindObjectsOfType<Text>(true))
            {
                if(text.GetComponentInParent<InputField>())continue;
                if(!labels.TryGetValue(text,out var label)){label=new Label{original=text.text};labels[text]=label;text.resizeTextForBestFit=true;text.resizeTextMaxSize=text.fontSize;text.resizeTextMinSize=Mathf.Min(10,text.fontSize);}
                else if(text.text!=label.rendered)label.original=text.text;
                label.rendered=Tr(label.original);text.text=label.rendered;
            }
        }
    }
}
