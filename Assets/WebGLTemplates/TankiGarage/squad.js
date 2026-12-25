(()=>{
 'use strict';
 const en=()=>document.documentElement.lang==='en',t=(ru,eng)=>en()?eng:ru;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const button=(text,action,cls)=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b;};
 const avatar=id=>'avatars/avatars-'+String(id||1).padStart(2,'0')+'.png';
 const tier=i=>(en()?['Bronze','Silver','Gold','Diamond']:['Бронза','Серебро','Золото','Алмаз'])[i||0];
 const dialog=el('dialog',undefined,'sw-squad-panel');
 dialog.innerHTML='<header><div><small>STEEL WARDEN / 04</small><h2></h2></div><button class="dismiss">×</button></header><div class="sw-content"><section><h3></h3><div class="pilots"></div><div class="invitation"></div><div class="squad-actions"></div><p class="sw-tip"></p></section><section><h3></h3><select class="arena"></select><select class="battle-mode"><option value="kills"></option><option value="points"></option></select><div class="match-actions"></div><p class="match-tip"></p></section></div><footer><div class="sw-event"></div><div class="sw-avatars"></div></footer><p role="status"></p>';
 const get=s=>dialog.querySelector(s);
 const status=get('[role=status]'),arena=get('.arena'),mode=get('.battle-mode');
 const menu=button('',()=>{dialog.showModal();refresh();},'sw-launch');
 const roster=el('section',undefined,'sw-board'),shortcut=button('Tab',()=>showBoard(!boardHeld),'sw-tab');
 roster.hidden=menu.hidden=shortcut.hidden=true;document.body.append(menu,dialog,shortcut,roster);
 const garage=()=>document.body.dataset.tankiScene==='Garage'&&document.body.classList.contains('in-game');
 const maps=[['SandboxBattle','day','Sandbox','Sandbox'],['FoundryBattle','day','Литейная','Foundry'],['QuarryBattle','day','Карьер','Quarry'],['SandboxBattle','night','Sandbox · ночь','Sandbox · night'],['FoundryBattle','night','Литейная · ночь','Foundry · night'],['QuarryBattle','night','Карьер · ночь','Quarry · night'],['QuarryBattle','winter','Карьер · зимний рейд','Quarry · winter raid'],['HeliosBattle','day','Гелиос','Helios'],['LockBattle','day','Шлюз','Lock'],['PripyatBattle','day','Припять','Pripyat'],['StationBattle','day','Северная станция','North Station'],['BreakwaterBattle','day','Ледовый порт','Ice Harbor'],['MesaBattle','day','Медный каньон','Copper Canyon'],['ChernobylBattle','day','Чернобыль','Chernobyl'],['NeonBattle','day','Неоновый мегаполис','Neon Metropolis'],['PortBattle','day','Порт','Port'],['VolcanoBattle','day','Вулкан','Volcano'],['ForestBattle','day','Лесной рубеж','Forest Line'],['RuinsBattle','day','Мёртвый город','Dead City'],['PolarBattle','day','Полярная база','Polar Base']];
 let last=null,serial=0,pending=false,started=false,boardHeld=false,table,me,state,observer=false,startTimer;
 function labels(){
  menu.textContent=t('ОТРЯД','SQUAD');menu.hidden=!garage();
  get('h2').textContent=t('Командный бой','Team battle');
  get('.dismiss').textContent=t('Закрыть','Close');
  get('section h3').textContent=t('Ваш отряд','Your squad');
  get('section+section h3').textContent=t('Карта и режим','Map and mode');
  mode.setAttribute('aria-label',t('Режим боя','Battle mode'));
  mode.options[0].textContent=t('Уничтожения','Team deathmatch');
  mode.options[1].textContent=t('Точки  ·  до 100 очков','Control points  ·  100 to win');
  arena.setAttribute('aria-label',t('Выбор карты','Map'));
  const prev=arena.value;arena.replaceChildren(...maps.map((m,i)=>new Option(t(m[2],m[3]),i)));arena.value=prev||'0';
  if(last)render(last);
 }
 get('.dismiss').onclick=()=>dialog.close();
 dialog.onclose=()=>document.getElementById('unity-canvas')?.focus();
 const openFriends=()=>{dialog.close();document.querySelector('.friends-launcher')?.click();};
 function launch(entry){
  if(!garage()||!window.unityInstance||started||document.body.classList.contains('sw-loading-map')||document.getElementById('unity-loading-bar').style.display!=='none')return;
  started=true;window.wardenEntry=entry;
  for(const modal of document.querySelectorAll('dialog[open]'))modal.close();
  document.getElementById('unity-canvas').focus();
  window.unityInstance.SendMessage('Game language','EnterMatch',JSON.stringify(entry));
  setTimeout(()=>{if(garage())started=false;},5000);
 }
 function render(d){
  const lead=d.leader,search=d.queued;
  menu.textContent=search?t('ПОИСК…','SEARCHING…'):d.invite?t('ОТРЯД • 1','SQUAD • 1'):t('ОТРЯД','SQUAD')+(d.members.length>1?' · '+d.members.length:'');
  const pilots=get('.pilots');pilots.replaceChildren();
  for(const [i,p] of d.members.entries()){
   const row=el('div'),name=el('span',p.name);
   if(p.self){const img=el('img');img.alt='';img.src=avatar(d.avatar);row.append(img);}
   else row.append(el('b',String(i+1).padStart(2,'0')));
   row.append(name,el('small',(!i?'★  ':'')+(p.online?tier(p.league):t('Не в сети','Offline'))));
   pilots.append(row);
  }
  const invites=get('.invitation');invites.replaceChildren();
  if(d.invite)invites.append(el('p',t('Приглашает ','Invitation from ')+d.invite),button(t('Принять','Accept'),()=>act('accept'),'sw-go'),button(t('Отклонить','Decline'),()=>act('decline')));
  const controls=get('.squad-actions');controls.replaceChildren();
  if(lead&&!search&&d.members.length<4)controls.append(button(t('+ Пригласить','+ Invite'),openFriends));
  if(d.group&&!search)controls.append(button(t('Покинуть отряд','Leave squad'),()=>act('leave')));
  if(d.members.length>1)controls.append(button(t('Чат отряда','Squad chat'),()=>{dialog.close();window.wardenChat('party');}));
  get('.sw-tip').textContent=t('Рейтинг ','Rating ')+d.rating+t(' · Отряд до 4 игроков. Командир запускает поиск для всех.',' · Up to 4 players. The leader starts matchmaking for everyone.');
  mode.disabled=arena.disabled=!lead||!!search||!!d.entry;
  if(search)mode.value=search.mode;
  if(search)arena.value=String(maps.findIndex(x=>x[0]===search.map&&x[1]===search.climate));
  const actions=get('.match-actions');actions.replaceChildren();
  if(d.entry)actions.append(button(t('Вернуться в бой','Resume match'),()=>{
   window.wardenDeferredRoom=null;
   refresh();
  },'sw-go'));
  else if(search)actions.append(button(t('Отменить поиск','Cancel search'),()=>act('cancel')));
  else if(lead){
   actions.append(button(t('Найти бой','Find match'),()=>act('queue'),'sw-go'));
   const close=button(t('Закрытый бой','Private match'),()=>act('private'));close.disabled=d.members.length<2;actions.append(close);
  }
  get('.match-tip').textContent=search?t('В поиске · ','Searching · ')+search.seconds+t(' с. Подбираем соперников или свободные места.',' s. Searching for opponents or open slots.'):t('До 4 × 4 · 3 минуты. В закрытом бою отряд делится на две стороны, без наград и зрителей.','Up to 4v4 · 3 min. Private matches split your squad in two. No rewards or spectators.');
  const event=get('.sw-event'),q=d.quest;
  const bar=el('progress');bar.max=q.goal;bar.value=q.progress;
  event.replaceChildren(el('h3',t('Общий квест · ','Community quest · ')+q.month),el('p',Math.min(q.goal,q.progress)+' / '+q.goal+t(' участий в открытых матчах · от 60 с активности.',' public match contributions · 60s active per player.')),bar);
  const claim=button(q.claimed?t('Получено','Claimed'):t('Забрать','Claim')+' × '+(q.festive?2:1)+t('  ·  Контейнеры','  ·  Containers'),()=>act('claim'));
  claim.disabled=q.claimed||!q.contributed||q.progress<q.goal;event.append(claim);
  const avatars=get('.sw-avatars');
  avatars.replaceChildren(el('h3',t('Портрет пилота','Pilot portrait')),button(t('Выбрать аватар','Choose avatar'),openAvatars));
  avatars.append(el('p',d.beta?t('Доступен портрет тестера','Tester portrait unlocked'):t('Особый портрет для тестеров','Special portrait for testers')));
 }
 function openAvatars(){
  const gallery=el('dialog',undefined,'sw-gallery');
  for(let n=1;n<=(last.beta?30:29);n++){
   const b=button('',()=>{gallery.close();act('avatar',{avatar:n});}),img=el('img');
   img.src=avatar(n);img.alt=(n===30?t('Тестер','Tester'):t('Портрет ','Portrait ')+n);b.append(img);
   if(last.avatar===n)b.className='selected';gallery.append(b);
  }
  gallery.append(button(t('Закрыть','Close'),()=>gallery.close()));document.body.append(gallery);gallery.onclose=()=>gallery.remove();gallery.showModal();
 }
 async function refresh(action='list',extra={}){
  if(!garage()||started||pending&&action==='list')return;
  const stamp=++serial;pending=true;
  try{
   const [map,climate]=maps[+arena.value]||maps[0];
   const r=await fetch('/player/squad',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,map,climate,mode:mode.value,...extra})});
   const d=await r.json();if(!r.ok)throw Error(d.error||t('Ошибка запроса','Request failed'));
   if(!garage()||stamp!==serial)return;
   if(d.entry && d.entry.room!==window.wardenDeferredRoom){launch(d.entry);return;}
   if(!d.entry)window.wardenDeferredRoom=null;
   if(action!=='list')status.textContent=action==='invite'?t('Приглашение отправлено','Invitation sent'):'';
   if(JSON.stringify(last)!==JSON.stringify(d)){last=d;render(d);}
  }catch(e){if(stamp===serial){status.textContent=e.message;if(action!=='list'&&!dialog.open)dialog.showModal();}}
  finally{if(stamp===serial)pending=false;}
 }
 function act(action,extra){return refresh(action,extra);}
 window.wardenFriend=(action,username)=>{if(action==='invite'&&!dialog.open)dialog.showModal();return act(action,{username});};
 function showBoard(show){boardHeld=show;roster.hidden=!table||!show;if(!show)clearTimeout(startTimer);}
 const modules=['Мина-паук','Невидимость','Неуязвимость','Ремкомплект','Щит','Турбо','Броня','Урон','Мина','Радар','ЭМИ','Поле','Дрон','Магазин','Ловушка','Стабилизатор','Композит'];
 const modulesEn=['Spider','Cloak','Invincibility','Repair','Shield','Turbo','Armor','Damage','Mine','Radar','EMP','Field','Drone','Magazine','Trap','Stabilizer','Composite'];
 function renderBoard(){
  if(!table)return;
  const rows=[...table.players].sort((a,b)=>(a.team??0)-(b.team??0)||b.kills-a.kills);
  const top=el('header');
  top.append(el('h2',observer?t('Наблюдение','Spectating'):t('Состав боя','Match roster')),el('strong',state?.teamBattle?state.scores.map(Math.floor).join('  /  '):rows.length+' '+t('в бою','in battle')));
  roster.replaceChildren(top);
  for(const p of rows){
   const row=el('div',undefined,p.id===me?'self':'');
   const img=el('img');img.src=avatar(p.avatar);img.alt='';
   const name=el('b',(p.away?'○ ':'')+p.name);name.className=p.team===0?'blue':p.team===1?'red':'';
   const kit=el('span',p.hull+' / '+p.gun);kit.append(el('small',p.modules.map(n=>(en()?modulesEn:modules)[n]).join(' · ')));
   row.append(img,name,kit,el('b',p.kills+' / '+p.assists+' / '+p.deaths+' / '+p.captures));roster.append(row);
  }
  roster.append(el('small',t('Уничтожения / помощь / потери / захваты   ·   Tab — таблица','Kills / assists / deaths / captures   ·   Tab — roster')));
 }
 window.wardenPacket=raw=>{
  const d=JSON.parse(raw);
  if(d.type==='welcome'){me=d.id;observer=!!d.observer;return;}
  if(d.type==='state'){
   if(!state?.started&&d.started&&!d.finished){boardHeld=true;clearTimeout(startTimer);startTimer=setTimeout(()=>showBoard(false),2800);}
   if(!state?.finished&&d.finished)showBoard(false);
   window.wardenInMatch={battle:!observer&&!d.solo,team:!observer&&d.teamBattle};
   const changed=d.started&&!state?.started||d.teamBattle&&d.scores.map(Math.floor).join()!==state?.scores?.map(Math.floor).join();
   state=d;if(changed)renderBoard();return;
  }
  if(d.type==='roster'){
   const changed=JSON.stringify(table)!==raw;table=d;
   if(changed||!roster.childElementCount)renderBoard();
   shortcut.hidden=false;roster.hidden=!boardHeld;
  }
 };
 window.addEventListener('keydown',e=>{
  if(e.key!=='Tab'||!table||document.activeElement!==document.getElementById('unity-canvas')||e.altKey||e.ctrlKey||e.metaKey)return;
  e.preventDefault();clearTimeout(startTimer);if(!e.repeat){renderBoard();showBoard(true);}
 },true);
 window.addEventListener('keyup',e=>{if(e.key==='Tab'&&table)showBoard(false);},true);
 window.addEventListener('blur',()=>showBoard(false));
 window.addEventListener('tanki-scene',()=>{
  window.wardenInMatch=null;last=state=table=null;serial++;pending=false;started=false;shortcut.hidden=true;showBoard(false);
  dialog.close();labels();if(garage())refresh();
 });
 new MutationObserver(labels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 labels();setInterval(()=>{if(garage())refresh();},2500);
})();
