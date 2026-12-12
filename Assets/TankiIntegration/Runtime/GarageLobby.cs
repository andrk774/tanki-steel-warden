using System;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void TankiGarageReady(string target);
        [DllImport("__Internal")] static extern void TankiLobbyOpen();
        [DllImport("__Internal")] static extern void TankiLobbyResult(int success,string message);
#else
        static void TankiGarageReady(string target){}
        static void TankiLobbyOpen(){}
        static void TankiLobbyResult(int success,string message){}
#endif
        [Serializable] class LobbySelection {public string room,map;}
        void OpenLobby()
        {
            if(!AdminProfileSync.Online){message.text=GameLanguage.Current=="en"?"Online rooms require the browser game server.":"Сетевые комнаты доступны в браузерной игре с сервером.";return;}
            TankiLobbyOpen();
        }
        [UnityEngine.Scripting.Preserve]
        public void OnLobbyJoin(string json)
        {
            try {
                if(loading||!AdminProfileSync.Ready)throw new InvalidOperationException();
                var selection=JsonUtility.FromJson<LobbySelection>(json);
                int index=Array.IndexOf(levels,selection?.map);
                if(index<0||selection.room==null||!Regex.IsMatch(selection.room,"^[-A-Za-z0-9_]{1,24}$"))throw new InvalidOperationException();
                levelIndex=index;PlayerPrefs.SetInt("Sandbox.Mission",3);
                BattleEntry.Room=selection.room;BattleEntry.AutoStart=true;
                TankiLobbyResult(1,"");StartCoroutine(Launch());
            } catch(Exception) {TankiLobbyResult(0,GameLanguage.Current=="en"?"The garage is not ready or this map is unavailable.":"Ангар не готов или карта недоступна в этой сборке.");}
        }
    }
}
