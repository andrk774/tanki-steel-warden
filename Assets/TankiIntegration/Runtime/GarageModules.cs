using UnityEngine;
using UnityEngine.UI;
namespace TankiIntegration
{
 public sealed partial class GarageMenu
 {
  Text moduleLabel;int inspectedModule,moduleSlot,modulePage;bool moduleBusy;string moduleStatus="";
  void ModuleAction(string category){if(moduleBusy)return;moduleBusy=true;ModuleProgress.Action(category,inspectedModule,moduleSlot,(ok,text)=>{moduleBusy=false;moduleStatus=text;if(moduleLabel)moduleLabel.text=BattleModule.Names[ModuleProgress.Slot(0)];if(modal&&modal.name=="Module modal")Modules();});}
  void ModuleBadge(Transform parent,int id,float x,float y)
  {
   var style=WardenStyle.Active;
   int skin=style.ModuleSkin(id);
   if(skin==0)return;
   var badge=Panel(parent,"Module finish",x,y,40,22,Color.Lerp(ink,style.ModuleColor(id),.4f)).transform;
   Panel(badge,"Stripe",0,0,4,22,style.ModuleAccent(id));
   Label(badge,"Series","S"+skin.ToString("00"),4,0,36,22,13,Color.white,FontStyle.Bold).alignment=TextAnchor.MiddleCenter;
  }
  void Modules()
  {
   if(modal){modal.SetActive(false);Destroy(modal);}
   var blocker=Panel(canvas.transform,"Module modal",0,0,1600,900,new Color(0,0,0,.85f));blocker.raycastTarget=true;modal=blocker.gameObject;
   var p=Panel(blocker.transform,"Modules catalog",90,45,1420,810,ink).transform;
   Panel(p,"Accent",0,0,1420,3,cyan);Label(p,"Title","МОДУЛИ И УЛУЧШЕНИЯ",24,18,1100,40,29,Color.white,FontStyle.Bold);
   Btn(p,"Close","X",1355,16,42,42,ink,CloseModal);
   var style=WardenStyle.Active;
   for(int i=0;i<6;i++){
    int slot=i;string caption=i<2?"ПУШКА · "+(i+1):i<4?"КОРПУС · "+(i+1):i==4?"ПУШКА · ПАССИВНЫЙ":"КОРПУС · ПАССИВНЫЙ";
    var b=Btn(p,"Slot "+i,"",24+i*230,72,222,78,moduleSlot==i?new Color(.17f,.29f,.34f):new Color(.04f,.09f,.12f),()=>{moduleSlot=slot;inspectedModule=ModuleProgress.Slot(slot);modulePage=inspectedModule/12;Modules();});
    int equipped=ModuleProgress.Slot(i);
    ModuleBadge(b.transform,equipped,174,5);
    Label(b.transform,"Slot name",caption,10,8,style.ModuleSkin(equipped)>0?161:202,20,12,cyan);Label(b.transform,"Equipped",BattleModule.Names[ModuleProgress.Slot(i)],10,32,202,42,15,Color.white,FontStyle.Bold);
   }
   var art=Resources.Load<Texture2D>("ModuleConcept");int[] artIndex={5,7,12,0,-1,3,1,2,4,6,8,9,10,11,13,-1,-1};
   for(int j=0;j<12;j++){
    int id=modulePage*12+j;if(id>=BattleModule.Names.Length)break;int choice=id;bool compatible=ModuleProgress.Compatible(moduleSlot,id);
    var card=Btn(p,"Module "+id,"",24+(j%4)*244,174+(j/4)*172,234,160,id==inspectedModule?new Color(.15f,.29f,.34f):new Color(.035f,.065f,.09f),()=>{inspectedModule=choice;moduleStatus="";Modules();}).transform;
    bool skinned=style.ModuleSkin(id)>0;
    Color accent=skinned?style.ModuleAccent(id):cyan;
    Panel(card,"Rarity",0,0,234,2,compatible?accent:muted);
    if(skinned){
     Panel(card,"Finish plate",46,6,142,100,Color.Lerp(ink,style.ModuleColor(id),.65f));
     Panel(card,"Finish stripe",46,6,4,100,accent);
     ModuleBadge(card,id,190,8);
    }
    if(art&&artIndex[id]>=0){int index=artIndex[id];var icon=Rect(card,"Device illustration",50,8,134,96).gameObject.AddComponent<RawImage>();icon.texture=art;if(skinned)icon.color=Color.Lerp(Color.white,style.ModuleColor(id),.4f);icon.raycastTarget=false;icon.uvRect=new Rect((42+(index%7)*233)/1672f,(941-(index<7?328:560))/941f,205/1672f,148/941f);}
    else{var icon=Rect(card,"Icon",88,18,58,58).gameObject.AddComponent<ModuleIconGraphic>();icon.gameObject.AddComponent<Shadow>().effectDistance=new Vector2(2,-3);icon.kind=id==4?4:id==15?5:2;icon.color=accent;icon.raycastTarget=false;}
    Label(card,"Name",BattleModule.Names[id],10,106,214,24,14,Color.white,FontStyle.Bold);
    int tier=ModuleProgress.Level(id);
    Label(card,"Level","УРОВЕНЬ "+tier+" / 5",10,132,127,22,14,compatible?cyan:muted);
    for(int i=0;i<5;i++)Panel(card,"Tier "+i,138+i*17,140,14,5,i<tier?(compatible?accent:muted):ink);
   }
   Btn(p,"Prev","<",24,705,48,36,ink,()=>{modulePage=1-modulePage;Modules();});Label(p,"Page",(modulePage+1)+" / 2",84,710,90,28,17,Color.white);Btn(p,"Next",">",174,705,48,36,ink,()=>{modulePage=1-modulePage;Modules();});
   var detail=Panel(p,"Details",1010,174,386,535,new Color(.04f,.085f,.11f)).transform;
   int selected=inspectedModule,level=ModuleProgress.Level(selected);Label(detail,"Name",BattleModule.Names[selected],18,18,style.ModuleSkin(selected)>0?304:350,60,23,Color.white,FontStyle.Bold);
   ModuleBadge(detail,selected,328,18);
   Label(detail,"Description",BattleModule.Description(selected).Split(new[]{"Перезарядка:"},System.StringSplitOptions.None)[0].Trim(),18,82,350,120,17,muted);
   Label(detail,"Numbers",selected<15?"Перезарядка: "+(BattleModule.Cooldowns[selected]/(1+.1f*(level-1))).ToString("0.#")+" с":"ПАССИВНЫЙ МОДУЛЬ",18,204,350,26,17,cyan);
   Label(detail,"Blueprints","Чертежи: "+ModuleProgress.Blueprints(selected)+" / "+(level*10)+"\nУРОВЕНЬ "+level+" / 5",18,246,350,60,18,Color.white);
   Btn(detail,"Equip","УСТАНОВИТЬ В СЛОТ",18,318,350,44,gold,()=>ModuleAction("module-equip")).interactable=!moduleBusy&&ModuleProgress.Compatible(moduleSlot,selected);
   Btn(detail,"Upgrade",level>=5?"МАКСИМАЛЬНЫЙ УРОВЕНЬ":"УЛУЧШИТЬ · "+(level*150),18,374,350,44,ink,()=>ModuleAction("module-upgrade")).interactable=!moduleBusy&&level<5&&ModuleProgress.Blueprints(selected)>=level*10;
   Btn(detail,"Blueprint purchase","5 ЧЕРТЕЖЕЙ · 100 КРИСТАЛЛОВ",18,430,350,44,ink,()=>ModuleAction("module-blueprints")).interactable=!moduleBusy;
   Label(detail,"Upgrade effect","Улучшение: +10% к силе или длительности; быстрее перезарядка.",18,486,350,43,13,muted);
   Btn(p,"Cosmetics","КРАСКИ И СКИНЫ",1010,725,386,44,ink,()=>{CloseModal();OpenCatalog(2);});
   Label(p,"Status",moduleStatus,24,753,960,30,16,gold);
   Label(p,"Bindings","1–4 — активные модули. Два пассивных работают автоматически. Работают в одиночных и сетевых боях.",24,784,1370,22,13,muted);
  }
 }
}
