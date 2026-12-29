using System.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
        void OpenRange(TrialKit browserKit)
        {
            var kit=browserKit??CatalogKit();
            kit.range=true;
            if(browserKit!=null)
            {
                kit.skinA=kit.skinB=info.chosenSkin?info.chosenSkin.Name:null;
                OpenCatalog(0,kit);
            }
            else
            {
                kit.category=equipmentCategory;
                kit.showPinned=viewPinned;
                var first=pinnedHull?pinnedSkin:info.chosenSkin;
                kit.skinA=first?first.Name:null;
                kit.skinB=previewSkin?previewSkin.Name:null;
            }
            // Independent drafts, even if the saved profile is missing or inconsistent.
            kit.slotsA=Enumerable.Range(0,RangeRules.SlotCount).Select(ModuleProgress.Slot).ToArray();
            if(!RangeRules.Valid(kit.slotsA,ModuleProgress.Compatible))kit.slotsA=new[]{0,7,3,5,15,16};
            kit.slotsB=(int[])kit.slotsA.Clone();
            CompareRange(kit);
        }

        void PreviewRange(TrialKit kit)
        {
            var hulls=info.tanksList.allHulls;
            var guns=info.tanksList.allTurrets;
            pinnedHull=hulls.FirstOrDefault(h=>h&&h.Name==kit.hullA);
            pinnedGun=guns.FirstOrDefault(g=>g&&g.Name==kit.gunA);
            pinnedSkin=kit.Paint(false);
            previewHull=hulls.FirstOrDefault(h=>h&&h.Name==kit.hullB)??info.chosenHull;
            previewTurret=guns.FirstOrDefault(g=>g&&g.Name==kit.gunB)??info.chosenTurret;
            previewSkin=kit.Paint(true);
        }

        void RestoreRange()
        {
            var kit=TrialKit.Returning;
            TrialKit.Returning=null;
            if(kit==null)return;
            OpenCatalog(Mathf.Clamp(kit.category,0,2),kit);
            if(kit.showPinned)ToggleKit();
            CompareRange(kit);
        }

        System.Collections.IEnumerator FitRange(TrialKit kit,RectTransform root,RectTransform panel,bool tall)
        {
            while(root&&modal==root.gameObject&&!loading)
            {
                if(tall!=(Screen.width<Screen.height)){
                    root.gameObject.SetActive(false);
                    Destroy(root.gameObject);
                    CompareRange(kit);
                    yield break;
                }
                var size=root.rect.size;
                // Reserve the bottom strip for the browser's chat and account buttons.
                float available=size.y*(tall ? .85f : Screen.height<510 ? .86f : .92f);
                float scale=Mathf.Min(size.x/(tall?780:1560),available/(tall?1390:862));
                panel.localScale=Vector3.one*scale;
                panel.anchoredPosition=new Vector2((size.x-panel.sizeDelta.x*scale)*.5f,
                    -(available-panel.sizeDelta.y*scale)*.5f);
                yield return null;
            }
        }

        void CompareRange(TrialKit kit)
        {
            bool en=GameLanguage.Current=="en";
            bool tall=Screen.width<Screen.height;
            int width=tall?756:1512;
            string unit=en?" s":" с";
            var blocker=Panel(canvas.transform,"Range comparison",0,0,1600,900,new Color(0,0,0,.85f));
            blocker.rectTransform.anchorMin=Vector2.zero;blocker.rectTransform.anchorMax=Vector2.one;
            blocker.rectTransform.offsetMin=blocker.rectTransform.offsetMax=Vector2.zero;
            blocker.raycastTarget=true;modal=blocker.gameObject;
            var p=Panel(blocker.transform,"Range loadouts",0,0,width,tall?1360:844,ink).rectTransform;
            StartCoroutine(FitRange(kit,blocker.rectTransform,p,tall));
            Panel(p,"Accent",0,0,width,4,cyan);
            Text Line(string value,int x,int y,int w,Color color,int size=24)
            {
                var line=Label(p,"Range label",value,x,y,w,tall?62:46,tall?Mathf.Max(25,size):size,color,FontStyle.Bold);
                line.resizeTextForBestFit=true;line.resizeTextMinSize=18;line.resizeTextMaxSize=line.fontSize;
                line.alignment=TextAnchor.MiddleLeft;
                return line;
            }
            void LaunchRange(bool second)
            {
                kit.second=second;
                BeginTrial(kit);
            }
            Line(en?"FIRING RANGE   /   30 s   ·   2 TARGETS":"ПОЛИГОН   /   30 с   ·   2 МИШЕНИ",24,19,tall?315:970,Color.white,32);
            var back=Btn(p,"Back to catalog",en?"BACK":"НАЗАД",tall?558:1260,14,tall?178:220,tall?76:62,ink,CloseModal);
            back.GetComponentInChildren<Text>().resizeTextMaxSize=26;
            Line(en?"Tap a module to cycle compatible options. No purchases, rewards or saved changes.":
                "Нажмите на модуль для замены. Без покупок, наград и сохранения изменений.",24,tall?98:73,width-48,muted);
            if(!tall){
                Line(en?"SLOT":"СЛОТ",32,133,260,cyan);
                Line(en?"Δ REUSE":"Δ ОТКАТА",1320,133,175,cyan,23);
            }
            int left=tall?18:300,right=tall?386:805,col=tall?352:485;
            Line("A  /  "+kit.hullA+" · "+kit.gunA,left,tall?168:133,col,cyan);
            Line("B  /  "+kit.hullB+" · "+kit.gunB,right,tall?168:133,col,cyan);
            var scoreA=Line("",left,tall?1162:665,col,Color.white);
            var scoreB=Line("",right,tall?1162:665,col,Color.white);

            float Cooldown(int id)=>RangeRules.Cooldown(BattleModule.Cooldowns[id],ModuleProgress.Level(id));
            string Detail(int id)=>GameLanguage.Tr(BattleModule.Names[id])+
                (Cooldown(id)>0?"   ·   "+Cooldown(id).ToString("0.#")+unit:"");
            for(int i=0;i<RangeRules.SlotCount;i++)
            {
                int slot=i,y=tall?230+i*143:188+i*77;
                bool passive=slot>=RangeRules.ActiveCount;
                string part=slot<2||slot==4?(en?"WEAPON":"ПУШКА"):(en?"HULL":"КОРПУС");
                Line(part+(passive?(en?" · PASSIVE":" · ПАССИВ"):" · "+(slot+1)),tall?18:32,tall?y:y+10,tall?352:276,Color.white,22);
                var delta=Line("",tall?right:1320,tall?y:y+10,tall?352:170,Color.white);
                Text Cell(int x,bool second)
                {
                    int[] slots=second?kit.slotsB:kit.slotsA;
                    if(passive)return Line(Detail(slots[slot]),x+8,tall?y+63:y+10,col-16,muted,22);
                    var button=Btn(p,"Range slot "+slot+(second?" B":" A"),"",x,tall?y+56:y,col,tall?86:67,
                        new Color(.10f,.22f,.28f),()=>Change(second));
                    var caption=button.GetComponentInChildren<Text>();
                    caption.resizeTextMinSize=18;caption.resizeTextMaxSize=tall?27:24;
                    return caption;
                }
                Text a=null,b=null;
                a=Cell(left,false);
                b=Cell(right,true);
                void Refresh()
                {
                    int first=kit.slotsA[slot],second=kit.slotsB[slot];
                    a.text=Detail(first);b.text=Detail(second);
                    float d=Cooldown(second)-Cooldown(first);
                    delta.text=passive?"—":(tall?(en?"Δ REUSE  ":"Δ ОТКАТА  "):"")+d.ToString("+0.#;-0.#;0")+unit;
                    delta.color=d<0?cyan:d>0?gold:muted;
                }
                void Change(bool second)
                {
                    if(!RangeRules.Next(second?kit.slotsB:kit.slotsA,slot,ModuleProgress.Compatible))return;
                    if(second){kit.resultB=null;kit.traceB=null;}else{kit.resultA=null;kit.traceA=null;}
                    Refresh();
                    Results();
                }
                Refresh();
            }
            Line(en?"HITS / TARGETS":"ПОПАДАНИЯ / ЦЕЛИ",tall?18:32,tall?1100:665,tall?700:265,muted,21);
            void Results()
            {
                scoreA.text=kit.resultA??"—";
                scoreB.text=kit.resultB??"—";
            }
            Results();
            // Keep the gun and its measurements on the same card. The bench
            // reruns both hulls from rest on every open, independent of A/B results.
            var charts=Panel(p,"A/B data",0,tall?163:181,width,tall?1040:525,ink);
            charts.raycastTarget=true;
            charts.gameObject.SetActive(false);
            void Plot(int x,RangeTrace data,string hull,string gun,Color color){
                var parent=charts.transform;
                void Caption(string value,int y,int font=22){
                    var text=Label(parent,"Metric",value,x,y,col-8,56,font,color,FontStyle.Bold);
                    text.resizeTextForBestFit=true;text.resizeTextMinSize=14;
                    text.alignment=TextAnchor.MiddleLeft;
                }
                Caption(gun,8,27);
                Caption((en?"First hit  ":"Первое попадание  ")+(data!=null&&data.first>=0?data.first.ToString("0.00")+unit:"—"),66);
                int max=Mathf.Max(1,kit.traceA?.hits.Max()??0,kit.traceB?.hits.Max()??0);
                for(int j=0;j<3;j++){
                    int y=128+j*62,count=data?.hits[j]??0;
                    Caption((j==0?"<12":j==1?"12–25":"≥25")+(en?" m   ":" м   ")+(data==null?"—":count.ToString()),y,20);
                    Panel(parent,"Scale",x+146,y+23,col-165,11,new Color(1,1,1,.13f));
                    if(count>0)Panel(parent,"Hits",x+146,y+23,(col-165)*count/max,11,color);
                }
                Caption(hull+"  ·  "+(en?"bench ×5":"стенд ×5"),325);
                float total=0;
                for(int k=0;k<5;k++)total+=RangeTrace.Settle(hull);
                Caption((en?"Aim settles  ":"Стабилизация  ")+(total/5).ToString("0.000")+unit,383);
                Caption(en?"Seam + ramp   ·   9 m/s":"Стык и спуск   ·   9 м/с",441,19);
            }
            void ToggleChart(){
                if(charts.gameObject.activeSelf){charts.gameObject.SetActive(false);return;}
                // A changed module invalidates that kit's hit data while the panel is closed.
                foreach(Transform child in charts.transform){
                    child.gameObject.SetActive(false);
                    Destroy(child.gameObject);
                }
                Plot(left,kit.traceA,kit.hullA,kit.gunA,cyan);
                Plot(right,kit.traceB,kit.hullB,kit.gunB,gold);
                charts.gameObject.SetActive(true);
            }
            Btn(p,"A/B chart",en?"CHART":"ГРАФИК",tall?351:1030,14,tall?196:217,tall?76:62,ink,ToggleChart);
            var startA=Btn(p,"Start range A",en?"TEST A":"ИСПЫТАТЬ A",left,tall?1230:731,col,tall?102:80,ink,()=>LaunchRange(false));
            var startB=Btn(p,"Start range B",en?"TEST B":"ИСПЫТАТЬ B",right,tall?1230:731,col,tall?102:80,gold,()=>LaunchRange(true));
            startA.GetComponentInChildren<Text>().resizeTextMaxSize=28;
            startB.GetComponentInChildren<Text>().resizeTextMaxSize=28;
        }
    }
}
