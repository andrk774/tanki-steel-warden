(()=>{
 'use strict';
 const en=()=>document.documentElement.lang==='en';
 const sectors={
  AuroraBattle:[18,'Радар «Аврора»','Aurora Array','Обходи ангары со стороны антенн. Перед ледовой полосой сбрось скорость.','Flank the hangars near the dishes. Slow down on approach to the ice.'],
  GlacierBattle:[19,'Ледовая переправа','Glacier Crossing','Береги флаг на мосту. Обратный маршрут проложи через соседнюю переправу.','Cover the flag on the bridge. Take another crossing on the way back.'],
  StationBattle:[15,'Северная станция','North Station','На мокрых рельсах тормози заранее. Заходи к депо через боковые проезды.','Brake early on wet rails. Flank the depot via the service roads.'],
  BreakwaterBattle:[16,'Ледовый порт','Ice Harbor','На мостах скользко. Снижай скорость до въезда и прикрывай центральный пролёт.','Slow down before the icy bridges. Cover the middle span.'],
  MesaBattle:[17,'Медный каньон','Copper Canyon','В песке на флангах гусеницы буксуют. Используй скалы, чтобы разорвать линию огня.','Expect track slip on the sandy flanks. Break line of sight behind the ridges.'],
  SandboxBattle:[3,'Sandbox','Sandbox','Проверяй перепад высот между западным и восточным флангами.','Watch the change in elevation between the west and east flanks.'],
  FoundryBattle:[1,'Литейная','Foundry','С центральной рампы удобно наблюдать за северными проходами.','The central ramp overlooks the northern approaches.'],
  PolarBattle:[5,'Полярная база','Polar Base','Прячься за ангарами и прикрывай ледовую полосу.','Use the hangars to cover the ice strip.'],
  RuinsBattle:[6,'Мёртвый город','Dead City','Уходи из-под огня с проспекта во дворы.','Leave the avenue for cover in the courtyards.'],
  ForestBattle:[7,'Лесной рубеж','Forest Line','Пока союзники держат центральный мост, пересекай реку с севера.','Cross the river in the north while your allies hold the middle bridge.'],
  VolcanoBattle:[8,'Вулкан','Volcano','Обходи центральный мост по южной переправе.','Flank the central bridge via the southern crossing.'],
  PortBattle:[9,'Порт','Port','Меняй позицию между контейнерами после каждого выстрела.','Switch lanes between containers after each shot.'],
  HeliosBattle:[11,'Гелиос','Helios','Используй ряды панелей для обхода. Зелёный ящик в центре даёт дрон щита на 12 с.','Flank behind solar panels. The green crate in the centre grants a shield drone for 12 s.'],
  LockBattle:[12,'Шлюз','Lock','Обходи центр по крайним мостам. На среднем мосту ищи зелёный ящик с дроном щита.','Flank across the outer bridges. Look for the green shield drone crate on the middle bridge.'],
  PripyatBattle:[13,'Припять','Pripyat','Ориентируйся по колесу на севере. Обойди жилые блоки через дворы.','The Ferris wheel marks north. Flank through the courtyards.'],
  ChernobylBattle:[14,'Чернобыль','Chernobyl','Три моста через канал. Прикрывай средний с берега или прорывайся по краю.','Cover the middle bridge from the bank or take either outer crossing.'],
  NeonBattle:[10,'Неоновый мегаполис','Neon Metropolis','Следи за перекрёстками и атакуй с боковых улиц.','Watch the junctions and attack from the side streets.'],
  QuarryBattle:[2,'Карьер','Quarry','Используй силосы как укрытие при смене позиции.','Use the silos as cover when changing position.']
 };
 const panel=document.createElement('section');
 panel.id='sw-deploy';panel.hidden=true;
 panel.innerHTML='<header><b>W</b> STEEL WARDEN <span></span></header><main><small></small><h1></h1><p></p></main><footer><div><strong></strong><output></output></div><progress max="100"></progress><aside hidden><p role="alert"></p><button type="button" data-retry></button><button type="button" data-back></button></aside></footer>';
 document.body.append(panel);
 const get=s=>panel.querySelector(s);
 const key='warden.deploy.once';
 let map,timeout,last=-1,restarting=false,plan;
 const recovery=get('aside');
 function restart(retry){
  if(restarting||!map||recovery.hidden)return;
  restarting=true;clearTimeout(timeout);
  // Unity cannot cancel a LoadSceneAsync in flight. Replace the entire runtime.
  try{
   sessionStorage.setItem(key,JSON.stringify({at:Date.now(),id:window.wardenProfile?.id,
    deferredRoom:retry?null:plan.squad,plan:retry?plan:null}));
  }catch{location.reload();return;}
  location.reload();
 }
 get('[data-retry]').onclick=()=>restart(true);
 get('[data-back]').onclick=()=>restart(false);
 try{
  const saved=JSON.parse(sessionStorage.getItem(key));
  sessionStorage.removeItem(key);
  if(saved&&Date.now()-saved.at>=0&&Date.now()-saved.at<120000){
   window.wardenResumeGarage=true;
   window.wardenDeferredRoom=saved.deferredRoom;
   window.addEventListener('tanki-garage-ready',()=>setTimeout(async()=>{
    const resume=saved.plan;
    if(!saved.id||saved.id!==window.wardenProfile?.id||!resume||!Object.hasOwn(sectors,resume.map))return;
    const target=window.tankiGarageTarget;
    if(!target||!window.unityInstance)return;
    if(resume.trial){
     window.unityInstance.SendMessage(target,'OnTrial',resume.trial);
    }else if(resume.squad){
     // The squad poller resumes only server-confirmed seats.
     document.querySelector('.sw-launch')?.click();
    }else if(resume.room){
     try{
      const response=await fetch('/player/lobby',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"action":"list"}',signal:AbortSignal.timeout(8000)});
      const data=await response.json(),r=data.reservation;
      if(window.tankiGarageTarget!==target||map)return;
      if(response.ok&&r?.room===resume.room&&r.map===resume.map&&r.expires>data.serverTime){
       window.unityInstance.SendMessage(target,'OnLobbyJoin',JSON.stringify(r));return;
      }
     }catch{}
     if(!map)window.openTankiLobby?.();
    }else if(!window.wardenEntry){
     window.unityInstance.SendMessage(target,'RetryDeployment',JSON.stringify(resume));
    }
   },0),{once:true});
  }
 }catch{}
 function hide(){
  clearTimeout(timeout);map=null;last=-1;recovery.hidden=true;panel.hidden=true;
  document.body.classList.remove('sw-loading-map');
 }
 function label(){
  const info=sectors[map];if(!info)return;
  const english=en();
  get('header span').textContent=(english?'SECTOR  ':'СЕКТОР  ')+String(info[0]).padStart(2,'0');
  get('small').textContent=english?'Deployment':'Выход на позицию';
  get('h1').textContent=info[english?2:1];
  get('p').textContent=info[english?4:3];
  get('strong').textContent=last>=90?(english?'Preparing battlefield':'Подготовка поля боя'):
   last>0?(english?'Loading battlefield':'Загрузка карты'):(english?'Starting deployment':'Запуск загрузки');
  get('aside p').textContent=english?'No progress for 45 seconds. Retry from the garage or return to it.':'45 секунд без прогресса. Повторите загрузку или вернитесь в ангар.';
  get('[data-retry]').textContent=english?'Retry':'Повторить';
  get('[data-back]').textContent=english?'To garage':'В ангар';
  if(plan?.room)get('small').textContent=(english?'Room · ':'Комната · ')+plan.room;
  if(plan?.trial)get('small').textContent=english?'Test drive · A / B':'Полигон · A / B';
  get('progress').setAttribute('aria-label',get('strong').textContent);
 }
 window.wardenDeploy=(name,progress,room,mission,trial)=>{
  if(restarting)return;
  if(!Object.hasOwn(sectors,name)||progress<0){hide();return;}
  if(map!==name){if(name==='SandboxBattle')window.dispatchEvent(new Event('warden-sandbox'));
   map=name;panel.dataset.arena=name;last=-1;plan={map,room:room||"",mission:mission??-1,trial,squad:window.wardenEntry?.room};
   const reservation=window.wardenFront?.map===name?window.wardenFront:window.wardenEntry;
   window.wardenFront=null;
   const view=reservation?.atlas===8?'Sector'+(reservation.sector||0):
      reservation?.atlas?'Atlas'+reservation.atlas:name;
   panel.style.setProperty('--scene','url("media/fronts/'+encodeURIComponent(view)+'.webp")');

   label();panel.hidden=false;document.body.classList.add('sw-loading-map');
  }
  const pct=Number.isFinite(progress)?Math.min(100,Math.round(progress*100)):0;
  if(pct<=last)return;
  last=pct;recovery.hidden=true;label();
  if(pct)get('progress').value=pct;else get('progress').removeAttribute('value');
  get('output').textContent=pct?pct+'%':'';
  clearTimeout(timeout);timeout=setTimeout(()=>{recovery.hidden=false;},45000);
 };
 new MutationObserver(label).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('tanki-scene',hide);
 window.addEventListener('webglcontextlost',hide,true);
})();
