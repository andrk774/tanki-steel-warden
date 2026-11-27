using System;
using UnityEngine;
namespace TankiIntegration
{
 [Serializable] public sealed class ModuleProgress
 {
  public int[] levels,blueprints,slots;
  public static int Level(int id)=>Mathf.Clamp(PlayerPrefs.GetInt("Module.Level."+id,1),1,5);
  public static int Blueprints(int id)=>PlayerPrefs.GetInt("Module.Blueprints."+id,0);
  public static int Slot(int slot){int[] defaults={0,7,3,5,15,16};return Mathf.Clamp(PlayerPrefs.GetInt("Module.Slot."+slot,defaults[slot]),0,16);}
  public static bool Compatible(int slot,int id)=>slot==4?id==15:slot==5?id==16:slot<2?(id==0||id==7||id==8||id==10||id==12||id==13):(id>0&&id<7||id==9||id==11||id==14);
  public void Apply(){if(levels==null||blueprints==null||slots==null)return;for(int i=0;i<17;i++){PlayerPrefs.SetInt("Module.Level."+i,i<levels.Length?levels[i]:1);PlayerPrefs.SetInt("Module.Blueprints."+i,i<blueprints.Length?blueprints[i]:0);}for(int i=0;i<Mathf.Min(6,slots.Length);i++)PlayerPrefs.SetInt("Module.Slot."+i,slots[i]);}
  public static void Action(string category,int id,int slot,Action<bool,string> done)
  {
   string item=category=="module-equip"?slot+":"+id:id.ToString();
   if(AdminProfileSync.Online){AdminProfileSync.Action(category,item,done);return;}
   var currency=GameInfoSaver.instance.CurrencyProp;int level=Level(id);
   if(category=="module-equip"){
    if(!Compatible(slot,id)){done(false,"Несовместимый слот модуля");return;}
    for(int i=0;i<6;i++)if(i!=slot&&Slot(i)==id){done(false,"Модуль уже установлен");return;}
    PlayerPrefs.SetInt("Module.Slot."+slot,id);
   }else if(category=="module-upgrade"){
    if(level>=5||Blueprints(id)<level*10||currency.Amount<level*150){done(false,"Недостаточно чертежей или кристаллов");return;}
    currency.SubtractCurrency(level*150);PlayerPrefs.SetInt("Module.Blueprints."+id,Blueprints(id)-level*10);PlayerPrefs.SetInt("Module.Level."+id,level+1);
   }else if(category=="module-blueprints"){
    if(currency.Amount<100){done(false,"Недостаточно кристаллов");return;}
    currency.SubtractCurrency(100);PlayerPrefs.SetInt("Module.Blueprints."+id,Blueprints(id)+5);
   }
   currency.SaveCurrency();PlayerPrefs.Save();done(true,"Сохранено");
  }
 }
}
