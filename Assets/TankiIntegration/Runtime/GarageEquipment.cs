using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
        GameObject mainContent, equipmentRoot;
        TankHull previewHull;
        TankTurret previewTurret;
        SkinCard previewSkin;
        TankHull pinnedHull;
        TankTurret pinnedGun;
        SkinCard pinnedSkin;
        bool viewPinned;
        Text comparisonLabel, swapLabel;
        Button pinKit,swapKit;
        int equipmentCategory; // 0 hulls, 1 turrets, 2 paints
        bool confirmingPurchase;
        Text balanceLabel, partTitle, partStats, partStatus, previewTitle, actionLabel;
        Button testDrive, equipAction, hullTabButton, turretTabButton, paintTabButton;
        ScrollRect catalogScroll;
        RectTransform catalog;
        Image activeHeaderTab;
        readonly List<Button> partCards = new List<Button>();
        readonly List<Object> catalogItems = new List<Object>();
        readonly Dictionary<Object, RenderTexture> thumbnails = new Dictionary<Object, RenderTexture>();
        int selectedPart;

        void OpenEquipment(bool hulls) { OpenCatalog(hulls ? 0 : 1); }

        void OpenCatalog(int category,TrialKit range=null)
        {
            if(modal) { Destroy(modal);modal=null; }
            if(equipmentRoot) { if(range!=null)PreviewRange(range);SwitchEquipmentTab(category);return; }
            mainContent.SetActive(false);
            activeHeaderTab.rectTransform.anchoredPosition=new Vector2(650,-78);
            activeHeaderTab.rectTransform.sizeDelta=new Vector2(300,3);
            equipmentRoot=Rect(canvas.transform,"Equipment catalog",0,0,1600,900).gameObject;
            var ui=equipmentRoot.transform;
            Panel(ui,"Preview caption shade",32,113,720,131,new Color(.02f,.035f,.05f,.8f));
            Label(ui,"Preview caption","ПРЕДПРОСМОТР КОМПЛЕКТАЦИИ",46,126,700,25,13,cyan);
            previewTitle=Label(ui,"Preview name","",44,158,950,48,30,Color.white,FontStyle.Bold);
            Label(ui,"Preview hint","Перетаскивание — поворот · Колесо — приближение",46,211,900,24,14,muted);
            testDrive=Btn(ui,"Test drive",GameLanguage.Current=="en"?"TEST DRIVE A / B":"ИСПЫТАТЬ A / B",44,258,300,52,ink,TryCatalogPart);
            bool english=GameLanguage.Current=="en";
            Btn(ui,"Combat range",english?"FIRING RANGE · 30 s":"ПОЛИГОН · 30 с",360,258,300,52,gold,()=>OpenRange(null));
            pinKit=Btn(ui,"Pin A",english?"PIN AS A":"ЗАКРЕПИТЬ A",44,320,300,48,ink,PinKit);
            swapKit=Btn(ui,"Show A or B","",44,377,300,48,ink,ToggleKit);
            swapLabel=swapKit.GetComponentInChildren<Text>();
            var comparison=Panel(ui,"Kit comparison",44,434,324,153,new Color(.02f,.04f,.07f,.92f));
            comparisonLabel=Label(comparison.transform,"Changes","",12,6,300,141,15,Color.white);
            comparisonLabel.supportRichText=true;
            previewHull=info.chosenHull;previewTurret=info.chosenTurret;previewSkin=info.chosenSkin;
            if(range!=null)PreviewRange(range);
            var detail=Panel(ui,"Part details",1230,132,325,460,ink);detail.raycastTarget=true;
            Panel(detail.transform,"Accent",0,0,325,3,cyan);
            partTitle=Label(detail.transform,"Part name","",22,23,281,45,27,Color.white,FontStyle.Bold);
            partStatus=Label(detail.transform,"Ownership","",22,77,281,60,16,cyan);
            partStats=Label(detail.transform,"Parameters","",22,149,281,170,17,Color.white);
            equipAction=Btn(detail.transform,"Install part","",22,330,281,58,gold,ApplyEquipment);
            actionLabel=equipAction.GetComponentInChildren<Text>();
            Btn(detail.transform,"Close catalog","ГОТОВО",22,401,281,40,dark.color,CloseEquipment);
            var tray=Panel(ui,"Catalog tray",0,620,1600,280,new Color(.02f,.035f,.05f,.96f));tray.raycastTarget=true;
            hullTabButton=Btn(tray.transform,"Hulls tab","КОРПУСА",44,16,195,45,ink,()=>SwitchEquipmentTab(0));
            turretTabButton=Btn(tray.transform,"Turrets tab","БАШНИ",251,16,195,45,ink,()=>SwitchEquipmentTab(1));
            paintTabButton=Btn(tray.transform,"Paints tab","ОКРАСКИ",458,16,195,45,ink,()=>SwitchEquipmentTab(2));
            Label(tray.transform,"Keyboard hint","Q / E — категория   ·   ← / → — выбор   ·   Пробел — установить   ·   Esc — назад",680,29,875,30,13,muted);
            var viewport=Rect(tray.transform,"Catalog viewport",44,75,1512,155);
            viewport.gameObject.AddComponent<RectMask2D>();
            catalog=Rect(viewport,"Cards",0,0,1512,155);
            catalogScroll=viewport.gameObject.AddComponent<ScrollRect>();
            catalogScroll.viewport=viewport;catalogScroll.content=catalog;
            catalogScroll.horizontal=true;catalogScroll.vertical=false;
            catalogScroll.movementType=ScrollRect.MovementType.Clamped;catalogScroll.scrollSensitivity=35;
            Label(tray.transform,"Catalog note",english?"Compare against the installed part or pinned kit A. Module effects are excluded.\nOnly the selected part can be equipped.":"Сравнение с установленной деталью или закреплённой сборкой A. Эффекты модулей не учитываются.\nКнопка «Установить» применяет только выбранную деталь.",44,233,1200,42,12,muted);
            Btn(tray.transform,"Workshop","УЛУЧШЕНИЯ",1320,238,236,34,ink,UpgradeDialog);
            SwitchEquipmentTab(category);
        }

        void SwitchEquipmentTab(int category)
        {
            testDrive.gameObject.SetActive(category!=2);
            equipmentCategory=category;confirmingPurchase=false;
            viewPinned=false;
            for(int i=catalog.childCount-1;i>=0;i--){
                var child=catalog.GetChild(i).gameObject;
                child.SetActive(false);ReleasePreviewObject(child);
            }
            partCards.Clear();catalogItems.Clear();
            if(category==0) catalogItems.AddRange(info.tanksList.allHulls.Where(h=>h && h.prefabOfHull && h.modifications.Count>0).Distinct().Cast<Object>());
            else if(category==1) catalogItems.AddRange(info.tanksList.allTurrets.Where(t=>t && t.prefabOfTurret && t.modifications.Count>0).Distinct().Cast<Object>());
            else { catalogItems.Add(null);catalogItems.AddRange(info.skinsList.allSkins.Where(s=>s && s.skinTexture).Distinct().OrderByDescending(s=>RareCosmetics.Tier(s.Name)).Cast<Object>()); }
            hullTabButton.image.color=category==0?new Color(.13f,.3f,.38f):ink;
            turretTabButton.image.color=category==1?new Color(.13f,.3f,.38f):ink;
            paintTabButton.image.color=category==2?new Color(.13f,.3f,.38f):ink;
            for(int i=0;i<catalogItems.Count;i++)
            {
                int index=i;var item=catalogItems[i];
                var card=Btn(catalog,"Part "+ItemName(item),"",i*216,0,204,151,ink,()=>SelectPart(index));
                card.navigation=new Navigation { mode=Navigation.Mode.None };
                var thumb=Rect(card.transform,"Part thumbnail",8,2,188,95).gameObject.AddComponent<RawImage>();
                thumb.texture=category==2?PaintSwatch(item as SkinCard):PartThumbnail(item);thumb.raycastTarget=false;
                card.gameObject.AddComponent<DisplayCard>().image=thumb.rectTransform;
                Color rail=category==0?new Color(.42f,.88f,.79f):category==1?new Color(1,.6f,.18f):new Color(.74f,.63f,1);
                Panel(card.transform,"Class rail",0,0,204,3,rail).raycastTarget=false;
                Panel(card.transform,"Index plate",6,7,34,20,new Color(.02f,.05f,.08f,.91f)).raycastTarget=false;
                Label(card.transform,"Index",(i+1).ToString("00"),11,6,30,21,13,rail,FontStyle.Bold);
                Panel(card.transform,"Divider",12,95,180,1,new Color(.37f,.59f,.63f,.54f)).raycastTarget=false;
                Panel(card.transform,"Bevel",0,149,204,2,new Color(0,0,0,.66f)).raycastTarget=false;
                Label(card.transform,"Name",ItemName(item).ToUpperInvariant(),12,97,180,25,19,Color.white,FontStyle.Bold);
                Label(card.transform,"State","",12,126,180,22,12,muted);
                partCards.Add(card);
            }
            catalog.sizeDelta=new Vector2(Mathf.Max(1512,catalogItems.Count*216-12),155);
            catalog.anchoredPosition=Vector2.zero;catalogScroll.StopMovement();
            selectedPart=Mathf.Max(0,catalogItems.IndexOf(category==0?(Object)previewHull:category==1?(Object)previewTurret:previewSkin));
            SelectPart(selectedPart);
        }

        static string Comparison(string selected,string equipped)
        {
            return "УРОВЕНЬ "+BattleRules.Level(selected)+" / 3\n"+(selected!=equipped?"Δ  "+equipped.ToUpperInvariant():"");
        }
        static string Row(string title,float value,float basis,string unit="",bool lower=false)
        {
            float d=value-basis;
            string shade=(d>0)!=lower?"#77f6c1":"#ff9882";
            return "\n"+title+"  "+basis.ToString("0.##")+" → "+value.ToString("0.##")+unit+(Mathf.Abs(d)<.005f?"":"  <color="+shade+">"+d.ToString("+0.##;-0.##")+"</color>");
        }
        static string ItemName(Object item) { return !item?"ШТАТНАЯ":item is TankHull h?h.Name:item is TankTurret t?t.Name:((SkinCard)item).Name; }
        bool IsOwned(Object item) { return !item || (item is TankHull h?info.tanksList.unlockedHulls.Contains(h):item is TankTurret t?info.tanksList.unlockedTurrets.Contains(t):info.skinsList.unlockedSkins.Contains((SkinCard)item)); }
        bool IsInstalled(Object item) { return item is TankHull h?info.chosenHull==h:item is TankTurret t?info.chosenTurret==t:info.chosenSkin==(SkinCard)item; }
        static ushort ItemPrice(Object item) { return !item?(ushort)0:item is TankHull h?BattleRules.PurchasePrice(h.Name):item is TankTurret t?BattleRules.PurchasePrice(t.Name):((SkinCard)item).Price; }

        void SelectPart(int index)
        {
            if(catalogItems.Count==0)return;
            viewPinned=false;
            selectedPart=Mathf.Clamp(index,0,catalogItems.Count-1);confirmingPurchase=false;
            if(equipmentCategory==0) previewHull=(TankHull)catalogItems[selectedPart];
            else if(equipmentCategory==1) previewTurret=(TankTurret)catalogItems[selectedPart];
            else previewSkin=(SkinCard)catalogItems[selectedPart];
            RefreshTank();RefreshEquipmentDetails();
            if(EventSystem.current)EventSystem.current.SetSelectedGameObject(null);
            float overflow=catalog.sizeDelta.x-catalogScroll.viewport.rect.width;
            if(overflow>0) catalogScroll.horizontalNormalizedPosition=Mathf.Clamp01((selectedPart*216-550)/overflow);
            Debug.Log("GARAGE_SELECTION: "+ItemName(catalogItems[selectedPart])+"; owned="+IsOwned(catalogItems[selectedPart]));
        }


        void PinKit()
        {
            if(viewPinned)return;
            pinnedHull=previewHull;pinnedGun=previewTurret;pinnedSkin=previewSkin;
            confirmingPurchase=false;
            RefreshTank();RefreshEquipmentDetails();
        }

        void ToggleKit()
        {
            if(!pinnedHull)return;
            viewPinned=!viewPinned;confirmingPurchase=false;
            RefreshTank();RefreshEquipmentDetails();
        }

        void ComparePreview()
        {
            bool en=GameLanguage.Current=="en";
            swapKit.interactable=pinnedHull;
            pinKit.interactable=!viewPinned;
            swapLabel.text=(en?"SHOW ":"ПОКАЗАТЬ ")+(viewPinned?"B":"A");
            if(!pinnedHull){
                comparisonLabel.text=en?"Pin a tank, then pick another hull, turret or paint to compare.":"Закрепи сборку, затем выбери другой корпус, башню или окраску.";
                return;
            }
            var h=viewPinned?pinnedHull:previewHull;
            var g=viewPinned?pinnedGun:previewTurret;
            previewTitle.text=(viewPinned?"A":"B")+"   /   "+h.Name.ToUpperInvariant()+" / "+g.Name.ToUpperInvariant();
            string Change(Object a,Object b){
                string name=ItemName(a);
                return a==b?name:"<color=#ffcf70>"+name+" → "+ItemName(b)+"</color>";
            }
            comparisonLabel.text=(en?"PINNED A   →   PREVIEW B":"СБОРКА A   →   ВАРИАНТ B")+"\n"+
                Change(pinnedHull,previewHull)+"\n"+Change(pinnedGun,previewTurret)+"\n"+
                Change(pinnedSkin,previewSkin)+"\n"+(en?"Paint is cosmetic only.":"Окраска меняет только вид.");
            if(viewPinned){
                partTitle.text="A   /   "+ItemName(equipmentCategory==0?(Object)pinnedHull:equipmentCategory==1?(Object)pinnedGun:pinnedSkin);
                partStatus.text=en?"Pinned preview":"Закреплённая сборка";
                partStats.text=h.Name+"\n"+g.Name+"\n"+ItemName(pinnedSkin);
                equipAction.interactable=false;
                actionLabel.text=en?"PREVIEW ONLY":"ТОЛЬКО ПРОСМОТР";
            }
        }

        void RefreshEquipmentDetails()
        {
            var item=catalogItems[selectedPart];bool purchased=IsOwned(item),installed=IsInstalled(item);
            partTitle.text=ItemName(item).ToUpperInvariant();
            previewTitle.text=previewHull.Name.ToUpperInvariant()+" / "+previewTurret.Name.ToUpperInvariant();
            partStatus.color=installed?cyan:purchased?gold:muted;
            partStatus.text=installed?"УСТАНОВЛЕНО НА ТАНК":purchased?"ДОСТУПНО · ПРЕДПРОСМОТР":"НЕ ПРИОБРЕТЕНО\nЦена: "+ItemPrice(item).ToString("N0")+" кристаллов";
            partStats.fontSize=14;partStats.supportRichText=true;
            if(item is TankHull h)
            {
                var current=(pinnedHull?pinnedHull:info.chosenHull).Name;
                float Armor(string id)=>BattleRules.Armor(id)*BattleRules.ArmorMultiplier(id);
                float Speed(string id)=>BattleRules.MoveSpeed(id)*BattleRules.SpeedMultiplier(id);
                float Turn(string id)=>BattleRules.TurnSlow/Mathf.Sqrt(BattleMotion.Mass(id));
                partStats.text=Comparison(h.Name,current)
                    +Row("Броня",Armor(h.Name),Armor(current))
                    +Row("Щит",BattleRules.Shield(h.Name),BattleRules.Shield(current))
                    +"\n"+(GameLanguage.Current=="en"?"Mass factor":"Коэф. массы")+"  "+BattleMotion.Mass(current)+" → "+BattleMotion.Mass(h.Name)
                    +Row("Скорость",Speed(h.Name),Speed(current)," м/с")
                    +Row("Поворот",Turn(h.Name),Turn(current),"°/с");
            }
            else if(item is TankTurret t)
            {
                var current=(pinnedGun?pinnedGun:info.chosenTurret).Name;
                float Damage(string id)=>BattleRules.Damage(id)*BattleRules.DamageMultiplier(id);
                partStats.text=Comparison(t.Name,current)
                    +Row("Урон",Damage(t.Name),Damage(current))
                    +Row("Перезарядка",BattleRules.Reload(t.Name),BattleRules.Reload(current)," с",true)
                    +Row("Дальность",BattleRules.Range(t.Name),BattleRules.Range(current)," м")
                    +Row("Поворот",155,155,"°/с");
            }
            else partStats.text=RareCosmetics.Rarity(ItemName(item))+"\n\n"+"ОКРАСКА КОМПЛЕКТА\n\nПрименяется к корпусу и башне.\n\nНе изменяет боевые характеристики.";
            bool affordable=info.CurrencyProp.Amount>=ItemPrice(item);
            equipAction.interactable=!installed && (purchased || affordable);
            actionLabel.text=installed?"УСТАНОВЛЕНО":purchased?"УСТАНОВИТЬ":affordable?"КУПИТЬ И УСТАНОВИТЬ":"НЕДОСТАТОЧНО КРИСТАЛЛОВ";
            actionLabel.fontSize=affordable||purchased?16:13;
            for(int i=0;i<partCards.Count;i++)
            {
                partCards[i].image.color=i==selectedPart?new Color(.12f,.3f,.38f):new Color(.065f,.095f,.125f);
                var state=partCards[i].transform.Find("State").GetComponent<Text>();
                state.text=IsInstalled(catalogItems[i])?"УСТАНОВЛЕНО":IsOwned(catalogItems[i])?"В НАЛИЧИИ":ItemPrice(catalogItems[i]).ToString("N0")+" КРИСТАЛЛОВ";
                state.color=IsInstalled(catalogItems[i])?cyan:muted;
            }
            balanceLabel.text=info.CurrencyProp.Amount.ToString("N0");
            ComparePreview();
        }

        void ApplyEquipment()
        {
            if(!equipmentRoot || catalogItems.Count==0 || viewPinned)return;
            var item=catalogItems[selectedPart];if(IsInstalled(item))return;
            if(!IsOwned(item))
            {
                if(info.CurrencyProp.Amount<ItemPrice(item))return;
                if(!confirmingPurchase)
                {
                    confirmingPurchase=true;
                    partStatus.text="Купить "+ItemName(item)+" за "+ItemPrice(item)+" кристаллов?\nПовторное нажатие подтвердит покупку.";
                    actionLabel.text="ПОДТВЕРДИТЬ ПОКУПКУ";return;
                }
                if(AdminProfileSync.Online){SaveAccountEquipment(item);return;}
                info.CurrencyProp.SubtractCurrency(ItemPrice(item));
                if(item is TankHull boughtHull) info.tanksList.unlockedHulls.Add(boughtHull);
                else if(item is TankTurret boughtTurret) info.tanksList.unlockedTurrets.Add(boughtTurret);
                else info.skinsList.unlockedSkins.Add((SkinCard)item);
            }
            if(AdminProfileSync.Online){SaveAccountEquipment(item);return;}
            if(item is TankHull hull) { info.chosenHull=hull;info.hullTier=0; }
            else if(item is TankTurret turret) { info.chosenTurret=turret;info.turretTier=0; }
            else { info.chosenSkin=(SkinCard)item;WardenStyle.FollowEquipped(); }
            confirmingPurchase=false;info.SaveGame();PlayerPrefs.Save();
            RefreshTank();RefreshEquipmentDetails();message.text="Комплектация сохранена";
            Debug.Log("GARAGE_INSTALLED: "+info.chosenHull.Name+" / "+info.chosenTurret.Name+"; paint="+ItemName(info.chosenSkin));
        }

        void SaveAccountEquipment(Object item)
        {
            AdminProfileSync.Action(item is TankHull?"hull":item is TankTurret?"gun":"paint",item?ItemName(item):"",(ok,status)=>
            {if(!this)return;confirmingPurchase=false;message.text=status;if(ok){if(equipmentCategory==2)WardenStyle.FollowEquipped();previewHull=info.chosenHull;previewTurret=info.chosenTurret;previewSkin=info.chosenSkin;RefreshTank();}if(equipmentRoot)RefreshEquipmentDetails();});
        }
        void UpgradeDialog()
        {
            var p=Dialog("УЛУЧШЕНИЯ ТЕХНИКИ");
            Label(p,"Upgrade explanation","Улучшается установленная техника. Уровни сохраняются\nдля каждой детали отдельно и действуют в одиночных и сетевых боях.\nКорпус: +8% брони и +2% скорости за уровень.\nБашня: +6% урона за уровень. Максимум — 3 уровня.",32,88,636,130,18,Color.white);
            string[] names={info.chosenHull.Name,info.chosenTurret.Name};
            for(int i=0;i<2;i++)
            {
                string part=names[i];int level=BattleRules.Level(part);
                Label(p,"Upgrade part "+i,part+"  ·  "+level+" / 3\n"+UpgradePreview(part,i==0,level),32,235+i*92,280,85,16,Color.white);
                var b=Btn(p,"Buy upgrade "+i,level==3?"МАКСИМУМ":"УЛУЧШИТЬ · "+BattleRules.Price(part),325,248+i*92,337,48,ink,()=>
                {
                    foreach(var button in p.GetComponentsInChildren<UnityEngine.UI.Button>())button.interactable=false;
                    if(AdminProfileSync.Online){AdminProfileSync.Action("upgrade",part,(ok,status)=>{if(!this)return;message.text=status;UpgradeDialog();});return;}
                    if(BattleRules.Upgrade(part)){RefreshEquipmentDetails();Debug.Log("SANDBOX_UPGRADE: "+part+"; level="+BattleRules.Level(part));}
                    UpgradeDialog();
                });
                b.interactable=level<3 && info.CurrencyProp.Amount>=BattleRules.Price(part);
            }
        }

        static string UpgradePreview(string part,bool hull,int level)
        {
            int next=Mathf.Min(3,level+1);
            if(hull)return "Броня: "+(BattleRules.Armor(part)*(1+.08f*level)).ToString("0")+" → "+(BattleRules.Armor(part)*(1+.08f*next)).ToString("0")+"\nСкорость: "+(BattleRules.MoveSpeed(part)*(1+.02f*level)).ToString("0.##")+" → "+(BattleRules.MoveSpeed(part)*(1+.02f*next)).ToString("0.##");
            return "Урон: "+(BattleRules.Damage(part)*(1+.06f*level)).ToString("0.##")+" → "+(BattleRules.Damage(part)*(1+.06f*next)).ToString("0.##");
        }

        void EquipmentKeys()
        {
            if(catalogItems.Count==0)return;
            if(Input.GetKeyDown(KeyCode.Q)) SwitchEquipmentTab((equipmentCategory+2)%3);
            else if(Input.GetKeyDown(KeyCode.E)) SwitchEquipmentTab((equipmentCategory+1)%3);
            else if(Input.GetKeyDown(KeyCode.LeftArrow)) SelectPart((selectedPart+catalogItems.Count-1)%catalogItems.Count);
            else if(Input.GetKeyDown(KeyCode.RightArrow)) SelectPart((selectedPart+1)%catalogItems.Count);
            else if(Input.GetKeyDown(KeyCode.Space) && IsOwned(catalogItems[selectedPart])) ApplyEquipment();
        }

        void CloseEquipment()
        {
            if(!equipmentRoot)return;
            equipmentRoot.SetActive(false);Destroy(equipmentRoot);equipmentRoot=null;
            previewHull=null;previewTurret=null;previewSkin=null;confirmingPurchase=false;
            pinnedHull=null;pinnedGun=null;pinnedSkin=null;viewPinned=false;
            partCards.Clear();catalogItems.Clear();mainContent.SetActive(true);
            activeHeaderTab.rectTransform.anchoredPosition=new Vector2(650,-78);
            activeHeaderTab.rectTransform.sizeDelta=new Vector2(300,3);
            RefreshTank();EventSystem.current.SetSelectedGameObject(null);
        }

        Texture PaintSwatch(SkinCard skin)
        {
            return skin ? skin.skinTexture : BorealFinish.Swatch;
        }

        RenderTexture PartThumbnail(Object item)
        {
            if(thumbnails.TryGetValue(item,out var cached))return cached;
            var original=item is TankHull h?h.prefabOfHull:((TankTurret)item).prefabOfTurret;
            var detailed=Resources.Load<GameObject>("GarageParts/"+ItemName(item));
            var stage=new GameObject("Thumbnail stage");stage.transform.position=new Vector3(1000,1000,1000);
            var part=Visual((detailed?detailed:original).transform,stage.transform);
            part.gameObject.SetActive(true);part.localPosition=Vector3.zero;part.localRotation=Quaternion.Euler(0,145,0);
            bool fitted=item is TankHull ? WardenModels.FitHull(part,ItemName(item),null)
                                       : WardenModels.FitGun(part,ItemName(item));
            if(!fitted)
                BorealFinish.Thumbnail(part,item is TankTurret);
            foreach(Transform child in stage.GetComponentsInChildren<Transform>(true))child.gameObject.layer=31;
            var renderers=part.GetComponentsInChildren<Renderer>();var bounds=new Bounds(stage.transform.position,Vector3.one);
            if(renderers.Length>0) { bounds=renderers[0].bounds;foreach(var r in renderers)bounds.Encapsulate(r.bounds); }
            var cameraObject=new GameObject("Thumbnail camera");var camera=cameraObject.AddComponent<Camera>();
            camera.enabled=false;camera.cullingMask=1<<31;cam.cullingMask&=~(1<<31);
            camera.clearFlags=CameraClearFlags.SolidColor;camera.backgroundColor=new Color(.045f,.075f,.1f,1);
            camera.orthographic=true;camera.aspect=188f/95;
            camera.nearClipPlane=.01f;camera.farClipPlane=100;
            camera.transform.position=bounds.center+new Vector3(1,.8f,1)*20;camera.transform.LookAt(bounds.center);
            // Fit projected bounds rather than a sphere: long, flat parts remain legible.
            float halfHeight=0,halfWidth=0;
            foreach(float x in new[]{-1f,1f}) foreach(float y in new[]{-1f,1f}) foreach(float z in new[]{-1f,1f})
            {
                var corner=bounds.center+Vector3.Scale(bounds.extents,new Vector3(x,y,z));
                var projected=camera.transform.InverseTransformPoint(corner);
                halfWidth=Mathf.Max(halfWidth,Mathf.Abs(projected.x));halfHeight=Mathf.Max(halfHeight,Mathf.Abs(projected.y));
            }
            camera.orthographicSize=Mathf.Max(.1f,Mathf.Max(halfHeight,halfWidth/camera.aspect)*1.08f);
            var lamp=new GameObject("Thumbnail fill");lamp.transform.position=bounds.center+new Vector3(4,7,5);
            var fill=lamp.AddComponent<Light>();fill.type=LightType.Point;fill.intensity=3;fill.range=30;fill.cullingMask=1<<31;
            var texture=new RenderTexture(376,190,24,RenderTextureFormat.ARGB32);texture.name="Card "+ItemName(item);texture.Create();
            camera.targetTexture=texture;bool fog=RenderSettings.fog;
            try { RenderSettings.fog=false;camera.Render(); }
            finally { RenderSettings.fog=fog;camera.targetTexture=null;stage.SetActive(false);lamp.SetActive(false);ReleasePreviewObject(stage);ReleasePreviewObject(lamp);ReleasePreviewObject(cameraObject); }
            owned.Add(texture);thumbnails[item]=texture;return texture;
        }
    }
}
