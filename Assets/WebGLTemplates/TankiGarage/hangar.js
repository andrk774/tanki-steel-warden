(()=>{
 'use strict';
 const $=s=>document.querySelector(s), t=(ru,en)=>document.documentElement.lang==='en'?en:ru;
 const frontViews=new Set([
  'FoundryBattle','QuarryBattle','SandboxBattle','Level 1','Level 2',
  'PolarBattle','RuinsBattle','ForestBattle','VolcanoBattle','PortBattle',
  'NeonBattle','HeliosBattle','LockBattle','PripyatBattle','ChernobylBattle',
  'StationBattle','BreakwaterBattle','MesaBattle','AuroraBattle','GlacierBattle'
 ]);
 const paths={
  hull:'M4 10l3-4h10l3 4M6 18h12a4 4 0 0 0 0-8H6a4 4 0 0 0 0 8Zm1-4h.1m4.9 0h.1m4.9 0h.1',
  gun:'M4 17v-4l3-4h7l3 4v4H4zm11-7 6-4M7 20h7',
  paint:'m5 4 12 12m-8-9-6 6 7 7 8-8-7-7-2 2zm-5 6h13m3 2q-4 6 0 6t0-6',
  modules:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm14 0v7m-4-3.5h8',
  console:'M2 4h20v14H2zM8 22h8M12 18v4M6 9l3 2-3 2m6 0h5',
  settings:'M4 6h8m4 0h4M4 12h3m4 0h9M4 18h9m4 0h3M12 4v4M7 10v4m10 2v4',
  help:'M11 17h.1M9 9a3 3 0 1 1 5 2l-2 1v2M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0',
  friends:'M2 20v-2a6 5 0 0 1 12 0v2M5 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0m10-3a3 3 0 0 1 0 6m2 3q5 1 5 7',
  chat:'M3 4h18v13H9l-6 4V4zm5 5h8m-8 4h5',
  support:'M3 17v-5a9 9 0 1 1 18 0v5h-4v-6h4M3 11h4v6H3m17 0q0 4-7 4',
  crystal:'m3 8 4-5h10l4 5-9 13L3 8zm0 0h18m-13 0 4 13 4-13-4-5z',
  box:'M3 7l9-4 9 4v11l-9 4-9-4V7zm0 0 9 4 9-4m-9 4v11M8 5l9 4v4',
  back:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7',
  play:'m3 4 8 8-8 8m10-16 8 8-8 8',
  armor:'m12 2 8 3v6q0 6-8 11-8-5-8-11V5zM8 11l3 3 5-6',shield:'m12 2 8 3v6q0 6-8 11-8-5-8-11V5z',
  speed:'M3 17a9 9 0 1 1 18 0m-13 1h8m-4-4 4-6',
  orbit:'M3 10c0-6 18-6 18 1 0 6-14 7-18 2l1 5m-1-5 5-1',
 };
 const icon=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';
 // Faceted equipment emblems. Only fixed paths are inserted into the SVG.
 const relief={
  hull:['M3 22 14 12 38 9 46 16 35 28 10 32Z','M3 22 10 32 35 28 46 16 46 23 35 35 10 39 3 30Z','M9 21 17 15 36 13 30 21 14 24Z','M13 30 33 27 33 31 13 34Z'],
  gun:['M4 21 13 14 29 14 34 22 25 30 7 29Z','M7 29 25 30 34 22 34 28 25 36 7 34Z','M19 19 42 5 46 9 25 25Z','M10 20 15 17 20 17 14 22Z'],
  modules:['M5 15 22 6 41 14 24 24Z','M5 15 24 24 41 14 41 29 24 39 5 30Z','M11 15 22 10 35 15 24 20Z','M10 22 20 27 20 33 10 28ZM28 27 37 21 37 26 28 32Z'],
  paint:['M5 14 29 6 43 13 19 22Z','M5 14 19 22 43 13 43 29 19 39 5 31Z','M13 15 29 10 35 13 19 18Z','M19 28 43 19 43 24 19 34Z']
 };
 function equipment(id){
  return '<svg class="equipment-art" viewBox="0 0 48 44" aria-hidden="true">'+relief[id].map((path,i)=>
    '<path fill="'+['#b0d2db','#3d667b','#608d9d','#ffad62'][i]+'" d="'+path+'"/>').join('')+'</svg>';
 }
 const hu=document.createElement('main');hu.id='steel-hangar';hu.hidden=true;
 const action=(id,glyph=id)=>'<button data-action="'+id+'">'+icon(glyph)+'<span></span></button>';
 const item=id=>'<button data-action="'+id+'">'+equipment(id)+'<div><small></small><strong></strong></div>'+icon('next')+'</button>';
 const stat=id=>'<div class="spec" data-stat="'+id+'">'+icon(id)+'<small></small><b></b></div>';
 hu.innerHTML='<header><button class="identity"><img alt=""><div><strong></strong><small></small><i></i></div></button>'+
 '<div class="wordmark"><svg viewBox="0 0 48 42" aria-hidden="true"><path fill="currentColor" stroke="none" d="M0 3h10l10 17 4-7 4 7L38 3h10L28 38l-4-7-4 7zM15 3h18l-5 8h-8z"/></svg>STEEL <em>WARDEN</em></div>'+
 '<div class="wallet"><strong>'+icon('crystal')+'<span></span></strong><button class="coins">'+icon('box')+'<span></span><b>+</b></button>'+action('settings')+'</div></header>'+
 '<nav class="parts"><h2></h2>'+['hull','gun','paint','modules'].map(item).join('')+'</nav>'+
 '<aside><div class="map"><div class="zone"></div><div class="select-map"><small></small><strong></strong></div>'+action('previous','back')+action('next')+'</div>'+
 '<div class="battle-options">'+action('play')+'</div><div class="party-anchor"></div><div class="wd-modes"><button data-action="training"></button><button class="wd-contract"></button><button data-action="rooms"></button></div></aside>'+
 '<section class="gauges">'+['armor','shield','speed'].map(stat).join('')+'</section>'+
 '<div class="orbit">'+icon('orbit')+'<span></span></div>'+
 '<footer><div class="locale"></div><div class="social"></div>'+action('help')+'<span class="version"></span><div class="signout"></div></footer>';
 document.body.append(hu);
 const pilot=document.createElement('button');pilot.type='button';pilot.className='pilot-open';pilot.innerHTML=icon('console');
 pilot.onclick=window.wardenPilot.open;hu.querySelector('.wallet').prepend(pilot);
 const get=s=>hu.querySelector(s);
 const badge=document.createElement('span');
 badge.className='wd-rank';badge.setAttribute('aria-hidden','true');
 get('.identity').prepend(badge);
 const panel={'.auth-language':'.locale','.friends-launcher':'.social','.chat-launcher':'.social','.support-launcher':'.social','.sw-launch':'.party-anchor','.auth-account':'.signout'};
 const dock=()=>{for(const [selector,slot] of Object.entries(panel)){
  const button=$(selector);if(!button||hu.contains(button))continue;
  if(slot==='.social'){
   const wrap=document.createElement('div');wrap.innerHTML=icon(selector.slice(1).split('-')[0]);wrap.append(button);get(slot).append(wrap);
  }else get(slot).append(button);
 }};
 let data,profile=window.wardenProfile;
 function hide(){
  if(hu.hidden)return;
  if(operations.open)operations.close();
  resetDrawer();hu.hidden=true;document.body.classList.remove('sw-ready');
  for(const selector of Object.keys(panel)){const n=get(selector);if(n)document.body.append(n);}
  get('.social').replaceChildren();
 }
 function render(){
  if(!data||hu.hidden)return;
  const v=data,p=profile||{},fmt=x=>Number(x||0).toLocaleString(t('ru-RU','en-US'));
  get('.identity img').src='avatars/avatars-'+String(p.avatar||1).padStart(2,'0')+'.png';
  get('.identity strong').textContent=v.name;
  const rank=p.rank;
  badge.hidden=!rank;
  if(rank)badge.textContent=String(rank.level).padStart(2,'0');
  get('.identity small').textContent=rank?t(rank.ru,rank.en)+'  ·  '+fmt(rank.xp)+(rank.next?' / '+fmt(rank.next):'')+' XP':t('Профиль','Profile');
  const pct=!rank?0:rank.next?100*(rank.xp-rank.start)/(rank.next-rank.start):100;
  get('.identity i').style.setProperty('--progress',pct+'%');
  get('.identity').title=t('Профиль и достижения','Profile and achievements');
  get('.wallet strong span').textContent=fmt(v.crystals);get('.wallet strong').title=t('Кристаллы','Crystals');
  get('.coins span').textContent=fmt(p.tankcoins);get('.coins').title=t('Танкоины и контейнеры','Tankoins and containers');
  get('h2').textContent=t('Оснащение','Loadout');
  for(const [id,label,value] of [['hull',t('Корпус','Hull'),v.hull],['gun',t('Башня','Turret'),v.gun],['paint',t('Окраска','Paint'),v.paint||t('Штатная','Default')],['modules',t('Модули','Modules'),v.module]]){
   const btn=get('[data-action='+id+']');btn.querySelector('small').textContent=label;btn.querySelector('strong').textContent=value;btn.title=label+' · '+value;
   if(id==='hull'||id==='gun'){
    let preview=btn.querySelector('.sw-component');
    if(!preview){
     preview=element('img','sw-component');preview.alt='';preview.draggable=false;
     preview.onerror=()=>preview.hidden=true;
     btn.prepend(preview);
    }
    const src='media/parts/'+encodeURIComponent(value.replaceAll(' ','-'))+'.webp';
    if(preview.getAttribute('src')!==src){preview.hidden=false;preview.src=src;}
   }
  }
  for(const [id,title] of [['next',t('Следующая карта','Next map')],['previous',t('Предыдущая карта','Previous map')],['help',t('Управление','Controls')],['settings',t('Настройки','Settings')],['play',t('В бой','Play')]]){
   const btn=get('[data-action='+id+']');btn.title=title;btn.setAttribute('aria-label',title);
   if(id==='play'||id==='help')btn.querySelector('span').textContent=title;
  }
  // Each card is a Unity camera view of the same scene selected for deployment.
  const view=frontViews.has(v.map)?v.map.replace(' ',''):'SandboxBattle';
  get('.map').style.backgroundImage='url("media/fronts/'+view+'.webp")';
  get('.zone').textContent=String(v.index+1).padStart(2,'0')+' / '+String(v.total).padStart(2,'0');
  get('.select-map small').textContent=t('Карта','Map');get('.select-map strong').textContent=v.title;
  for(const [id,title] of [['armor',t('Броня','Armor')],['shield',t('Щит','Shield')],['speed',t('Скорость','Speed')]]){
   const row=get('[data-stat='+id+']');row.querySelector('small').textContent=title;
   row.querySelector('b').textContent=fmt(Math.round(v[id]*10)/10)+(id==='speed'?t(' м/с',' m/s'):'');
  }
  get('.orbit span').textContent=t('Вращайте танк мышью','Drag to rotate');
  get('.version').textContent='v38 · '+t('Возрождение','Rebirth');
  labels();dock();
 }
 hu.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');if(!b||!window.unityInstance)return;
  $('#unity-canvas').focus();window.unityInstance.SendMessage('Game language','HangarAction',b.dataset.action);
 });
 // The workshop profile is local. The server still owns the inventory.
 const hulls38=['Wasp','Hornet','Hunter','Viking','Dictator','Titan','Mammoth','H01','H02','H03','H04','H05','H06'];
 const guns38=['Smoky','Twins','Railgun','Firebird','M65 Vulcan','T01','T02','T03','T04','T05','T06'];
 const series=['','Phantom','Boreal','Obsidian','Valkyrie','Industrial','Cyber','Glacier','Caldera','Pulsar'];
 const swatches=[['#422e69','#b181ff'],['#337f80','#ffa635'],['#282a31','#eb3932'],['#e4ebe9','#be823b'],['#c06423','#ffc441'],['#1f2938','#00eeea'],['#15404d','#aeffe8'],['#513636','#ffc064'],['#243655','#f4529d']];
 const element=(tag,cls,content)=>{
  const node=document.createElement(tag);if(cls)node.className=cls;
  if(content!==undefined)node.textContent=content;return node;
 };
 const button=(cls,content,handler)=>{const b=element('button',cls,content);b.type='button';b.onclick=handler;return b;};
 // Share only the final swatch numbers. Unselected vehicle overrides, profile,
 // filenames, owned paints and pending workshop edits stay on this device.
 function equippedLivery(){
  const style=data?.style;
  const digit=n=>Number.isInteger(n)&&n>=0&&n<=9?String(n):'0';
  const finish=(part,key)=>digit(style?.partSkins?.find(p=>p?.part===part)?.finish??style?.[key]);
  return finish(data.hull,'body')+finish(data.gun,'tower')+
   Array.from({length:17},(_,i)=>digit(style?.moduleSkins?.[i])).join('');
 }
 function installLivery(){
  const opener=button('','',open),panel=element('dialog'),heading=element('h2'),bar=element('header');
  const exit=button('','×',()=>panel.close()),pilots=element('select'),cards=element('section');
  opener.id='livery38-open';opener.hidden=true;opener.setAttribute('aria-haspopup','dialog');
  panel.id='livery38';heading.id='livery38-heading';panel.setAttribute('aria-labelledby',heading.id);
  bar.append(heading,pilots,exit);panel.append(bar,cards);document.body.append(opener,panel);
  let socket,me,roster,visible,selected,signature;
  function position(){
   const optics=$('.pilot-optics');
   (optics&&!optics.hidden?optics:document.body).append(opener);
  }
  function reset(){
   if(panel.open)panel.close();
   opener.hidden=true;socket=me=roster=visible=selected=signature=null;
  }
  function draw(){
   const p=(roster||visible)?.find(p=>p.id===pilots.value);
   if(!p)return;
   selected=p.id;
   const code=/^[0-9]{19}$/.test(p.livery)?p.livery:'0000000000000000000';
   cards.replaceChildren();
   const row=(label,index)=>{
    const n=Number(code[index]);
    const tile=element('div');
    const [base,band]=swatches[n-1]||['#293e52','#7992a3'];
    tile.style.setProperty('--base',base);tile.style.setProperty('--band',band);
    tile.dataset.finish=n;
    tile.append(element('span','',label),element('strong','',series[n]||t('Штатный','Default')));
    return tile;
   };
   const parts=element('div','l38-parts'),mods=element('div','l38-mods');
   parts.append(row(t('Корпус','Hull')+' · '+p.hull,0),row(t('Пушка','Gun')+' · '+p.gun,1));
   window.wardenPilot.moduleNames.forEach((labels,i)=>mods.append(row(t(...labels),i+2)));
   cards.append(parts,element('h3','',t('Скины модулей','Module finishes')+' · 17'),mods);
  }
  function refresh(){
   const players=roster||visible;
   if(!players?.length){panel.close();return;}
   // Only called on open or a 1 Hz roster while open, never for each motion update.
   const key=JSON.stringify(players.map(p=>[p.id,p.name,p.hull,p.gun,p.livery]));
   if(key===signature)return;
   signature=key;
   pilots.replaceChildren(...players.map(p=>new Option((p.name||p.id)+(p.id===me?t(' · Вы',' · You'):''),p.id)));
   if(players.some(p=>p.id===selected))pilots.value=selected;
   else pilots.value=(players.find(p=>p.id!==me&&p.livery)||players.find(p=>p.livery)||players.find(p=>p.id!==me)||players[0]).id;
   draw();
  }
  function open(){
   if(socket!==window.tankiArena||!socket||!(roster||visible)?.length)return;
   heading.textContent=t('Скины','Skins');pilots.setAttribute('aria-label',t('Пилот','Pilot'));
   exit.setAttribute('aria-label',t('Закрыть','Close'));
   signature=null;refresh();panel.showModal();cards.scrollTop=0;
  }
  pilots.onchange=()=>{draw();cards.scrollTop=0;};
  panel.onclose=()=>{if(!opener.hidden)$('#unity-canvas')?.focus({preventScroll:true});};
  window.addEventListener('tanki-scene',reset);
  window.addEventListener('pilot-settings',position);
  window.wardenLivery38={packet(frame){
   if(frame.type==='welcome'){
    reset();
    // Older arena servers reject unknown commands and close the connection.
    if(frame.canPaint!==true)return;
    socket=window.tankiArena;
    if(!frame.observer){
     me=frame.id;
     if(data&&socket?.readyState===1)socket.send(JSON.stringify({type:'livery',livery:equippedLivery()}));
    }
    opener.textContent=t('Скины','Skins');position();
    return;
   }
   if(!socket||socket!==window.tankiArena)return;
   if(frame.type==='roster'){
    roster=frame.players;
    if(panel.open)refresh();
   }else if(frame.type==='state'){
    visible=frame.players;
    if(frame.finished){
     if(panel.open)panel.close();
     opener.hidden=true;roster=null;
    }else if(opener.hidden&&visible?.length)opener.hidden=false;
   }
  }};
 }
 installLivery();
 const operations=element('dialog','sw-operations');
 operations.setAttribute('aria-labelledby','sw-op-heading');
 document.body.append(operations);
 let schedule;
 operations.onclose=()=>clearTimeout(schedule);
 get('.wd-contract').onclick=()=>{
  const heading=element('header');
  const title=element('h2','',t('Боевые задания','Combat missions'));title.id='sw-op-heading';
  const close=button('op-close','×',()=>operations.close());
  close.setAttribute('aria-label',t('Закрыть','Close'));
  heading.append(title,close);
  const cards=element('div','op-grid');
  const task=element('section','op-task');
  task.setAttribute('role','status');
  for(const [id,label,seconds,reward,desc,part] of [
   ['blitz',t('Блиц','Blitz'),90,190,t('Уничтожьте три танка за одну жизнь.','Destroy three tanks in one life.'),'Hunter'],
   ['raid',t('Рейд','Raid'),150,285,t('Пройдите две волны без ремонта на перерыве.','Clear two waves without repairs between waves.'),'Titan']
  ]){
   const card=button('op-'+id,'',()=>{
    operations.close();$('#unity-canvas').focus();
    window.unityInstance.SendMessage('Game language','HangarAction',id);
   });
   const scene=element('span','op-scene');
   scene.style.backgroundImage=get('.map').style.backgroundImage;
   for(const model of [part,id==='raid'?'Smoky':'Twins']){
    const img=element('img');img.src='media/parts/'+model+'.webp';img.alt='';scene.append(img);
   }
   const time=element('small','',seconds+t(' с',' s'));
   scene.append(time);
   card.append(scene,element('strong','',label),element('span','',desc),
    element('b','',reward+t(' кристаллов',' crystals')),element('span','op-go',t('В бой  →','Deploy  →')));
   cards.append(card);
  }
  operations.replaceChildren(heading,element('p','op-map',data.title+t('   /   Обычная сложность','   /   Normal difficulty')),cards,task,
   element('p','op-terms',t('Для награды нужны победа на сервере и 30 секунд активности.','Rewards require a server victory and 30 seconds of activity.')));
  const freight=button('op-winter',t('Зимний рейс  ·  Литейная  /  Личная окраска «Иней»  →','Winter freight  ·  Foundry  /  Local Frost paint  →'),()=>{
   operations.close();
   $('#unity-canvas').focus();
   window.unityInstance.SendMessage(window.tankiGarageTarget,'OnWinterFreight');
  });
  freight.style.cssText='width:100%;padding:12px 10px;color:#c6f7ff;background:#163649;border:1px solid #447b93;border-radius:6px;font-weight:700;cursor:pointer';
  operations.append(freight);
  operations.showModal();
  async function refresh(){
   try{
    const response=await fetch('/operations/today',{cache:'no-store'});
    if(!response.ok)throw Error();
    const daily=await response.json();
    if(!task.isConnected||!operations.open)return;
    task.replaceChildren(element('b','',t('Задание дня','Daily mission')+'  +'+daily.bonus),
     element('span','',daily.contract==='armor'?t('Сохраните не менее 50% брони.','Keep at least 50% armor.'):t('Закончите с запасом не менее 20 секунд.','Finish with at least 20 seconds left.')));
    task.dataset.ready='';
    schedule=setTimeout(refresh,Math.max(60000,Math.min(3600000,daily.ends-Date.now()+1000)));
   }catch{task.textContent=t('Условие бонуса уточняется в бою.','See the bonus objective in battle.');}
  }
  refresh();
 };
 const send=cmd=>window.unityInstance?.SendMessage('Game language','HangarAction','style:'+cmd);
 const tools=element('div','bay-tools'),drawer=element('section','design-drawer');
 const styleBtn=button('atelier','',()=>openWorkshop()),viewBtn=button('studio','',()=>inspect());
 const leagueBtn=button('league-btn','',null);leagueBtn.id='league38-open';leagueBtn.setAttribute('aria-haspopup','dialog');
 tools.append(styleBtn,viewBtn,leagueBtn);get('.parts').append(tools);
 const study=element('a','sw-workshop-link',t('3D-стенд','3D studio'));
 study.href='media/studio.html';study.target='_blank';study.rel='noopener';
 hu.querySelector('footer').prepend(study);
 drawer.hidden=true;drawer.setAttribute('role','dialog');drawer.setAttribute('aria-modal','true');hu.append(drawer);
 let returnFocus;
 let updateFinishes=null,draft=null,view=false,preview=false,edited='body',editTimer;
 const cameraBar=element('nav','sw-camera');
 cameraBar.hidden=true;document.body.append(cameraBar);
 const views=[['loadout','Мой танк','Loadout'],['walker','Шагоход','Walker'],['heavy','Бастион','Bastion'],['front','Спереди','Front'],['side','Сбоку','Side'],['rear','Сзади','Rear'],
  ['top','Сверху','Top'],['tracks','Ходовая','Tracks'],['gun','Орудие','Gun'],['rotate','Обзор 360°','Orbit 360°'],['closer','+','+'],['farther','−','−'],['reset','Сброс','Reset'],['exit','В ангар','Back']];
 for(const [key] of views){
  const b=button('camera-'+key,'',()=>{
   if(key==='exit'){exitView();return;}
   if(key==='rotate'){
    const on=b.getAttribute('aria-pressed')!=='true';
    b.setAttribute('aria-pressed',String(on));
    send(on?'camera:rotate':'camera:stop');
   }else{
    if(key!=='closer'&&key!=='farther')orbit.setAttribute('aria-pressed','false');
    send('camera:'+key);
   }
   $('#unity-canvas').focus();
  });
  cameraBar.append(b);
 }
 const orbit=cameraBar.querySelector('.camera-rotate');
 const clearOrbit=()=>orbit.setAttribute('aria-pressed','false');
 clearOrbit();
 function labels(){
  get('.wd-contract').textContent=t('Задания','Missions');
  cameraBar.setAttribute('aria-label',t('Камера ангара','Garage camera'));
  views.forEach(([key,ru,en],i)=>{
   const b=cameraBar.children[i];b.textContent=t(ru,en);
   b.setAttribute('aria-label',key==='closer'?t('Приблизить','Zoom in'):key==='farther'?t('Отдалить','Zoom out'):b.textContent);
  });
  get('[data-action=training]').textContent=t('Обучение','Training');
  pilot.title=t('Пульт пилота','Pilot console');pilot.setAttribute('aria-label',pilot.title);
  get('[data-action=rooms]').textContent=t('Комнаты','Rooms');
  leagueBtn.textContent=t('Лига','League');
  styleBtn.textContent=t('Мастерская','Workshop');
  viewBtn.textContent=t('Осмотр','Inspect');
  viewBtn.title=t('Скрыть меню. Для выхода нажмите Esc или дважды коснитесь экрана','Hide UI. Press Esc or double tap to exit');
  const s=data.style;
  window.wardenPilot?.skins?.((s?.moduleSkins||[]).map(n=>swatches[n-1]));
  if(s&&(s.body||s.tower||s.bodyPaint||s.towerPaint||s.partSkins?.length)){
   const title=['body','tower'].map((k,i)=>{
    const item=s.partSkins?.find(p=>p.part===(i?data.gun:data.hull));
    return (item?series[item.finish]:(series[s[k]]||s[k+'Paint']))||data.paint||t('Штатная','Default');
   });
   const b=get('[data-action=paint]');b.title=title.join(' / ');
   b.querySelector('strong').textContent=title[0]===title[1]?title[0]:b.title;
  }
 }
 function resetDrawer(){
  drawer.classList.remove('dossier');cameraBar.hidden=true;clearTimeout(editTimer);updateFinishes=null;draft=null;drawer.hidden=true;drawer.replaceChildren();
  hu.classList.remove('designing');hu.classList.remove('inspecting');view=preview=false;
 }
 function closeDrawer(save=false){
  if(draft){
   if(save){send('apply:'+JSON.stringify(draft));data.style=draft;}
   else send('cancel');
  }
  resetDrawer();render();
  (returnFocus?.isConnected?returnFocus:$('#unity-canvas')).focus({preventScroll:true});returnFocus=null;
 }
 function inspect(paint){
  if(hu.hidden||view)return;
  preview=!!paint;
  if(preview)send('reward:'+paint);
  clearOrbit();cameraBar.hidden=false;view=true;hu.classList.add('inspecting');send('inspect');$('#unity-canvas').focus();
 }
 function exitView(){
  if(!view)return;
  cameraBar.hidden=true;send('exit');if(preview)send('cancel');
  hu.classList.remove('inspecting');view=preview=false;$('#unity-canvas').focus();
 }
 window.previewWardrobeReward=inspect;
 let tap=0,down;
 window.addEventListener('pointerdown',e=>{
  if(view&&!cameraBar.contains(e.target)&&orbit.getAttribute('aria-pressed')==='true'){
   clearOrbit();send('camera:stop');
  }
  down=view&&!cameraBar.contains(e.target)?[e.clientX,e.clientY]:null;},true);
 window.addEventListener('pointerup',e=>{
  if(!view||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>8)return;
  const now=performance.now();if(tap&&now-tap<450){exitView();tap=0;}else tap=now;
 },true);
 window.addEventListener('keydown',e=>{
  if(hu.hidden||(!view&&drawer.hidden))return;
  if(!drawer.hidden&&e.key==='Tab'){
   const controls=[...drawer.querySelectorAll('button,select,input,a[href],summary')].filter(n=>!n.disabled&&n.tabIndex>=0&&n.getClientRects().length);
   const index=controls.indexOf(document.activeElement);
   if(controls.length&&(index<0||index===(e.shiftKey?0:controls.length-1))){
    e.preventDefault();controls[e.shiftKey?controls.length-1:0].focus();
   }
   e.stopImmediatePropagation();return;
  }
  if(view&&e.key==='Home'){e.preventDefault();clearOrbit();send('camera:reset');return;}
  if(e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();if(view)exitView();else closeDrawer();}
  else if(drawer.contains(e.target))e.stopImmediatePropagation();
 },true);
 function openDrawer(title,tag){
  if(!drawer.hidden)closeDrawer();
  returnFocus=hu.contains(document.activeElement)?document.activeElement:null;
  hu.classList.add('designing');drawer.hidden=false;drawer.setAttribute('aria-label',title);
  const top=element('div','drawer-title'),text=element('div');
  text.append(element('small','',tag),element('h3','',title));
  const x=button('close-design','×',()=>closeDrawer());x.setAttribute('aria-label',t('Закрыть','Close'));
  top.append(text,x);drawer.append(top);x.focus({preventScroll:true});
  drawer.scrollTop=0;
 }
 function select(label,id,options,value,onChange){
  const container=element('label','wd-control',label),sel=element('select');sel.id=id;
  options.forEach(([key,v])=>sel.add(new Option(v,key)));sel.value=String(value);
  sel.onchange=()=>onChange(sel.value);container.append(sel);return container;
 }
 function previewStyle(){
  clearTimeout(editTimer);editTimer=setTimeout(()=>{if(draft)send('preview:'+JSON.stringify(draft));},65);
 }
 function openWorkshop(){
  openDrawer(t('Мастерская','Workshop'),t('Персонализация','Customisation'));
  draft={body:0,tower:0,bodyPaint:'',towerPaint:'',bodyModel:'',towerModel:'',sticker:0,crest:0,bay:0,number:0,...data.style};
  draft.partSkins=(draft.partSkins||[]).map(row=>({...row}));
  draft.moduleSkins=Array.from({length:17},(_,i)=>draft.moduleSkins?.[i]||0);
  let part='',moduleId=-1;
  const moduleNames=window.wardenPilot?.moduleNames||[];
  send('editing');
  const models=data.models||[];
  const geometry=element('div','wd-geometry');
  for(const [key,prefix,label] of [['bodyModel','Hull_',t('Модель корпуса','Hull model')],['towerModel','Turret_',t('Модель башни','Turret model')]]){
   const choices=models.filter(id=>id.startsWith(prefix)).map(id=>{
    const [,number,name]=id.split('_');
    return [id,(name||t(prefix==='Hull_'?'Корпус':'Башня',prefix==='Hull_'?'Hull':'Turret'))+' · '+number];
   });
   if(choices.length)geometry.append(select(label,'wd-'+key,[['',t('Штатная','Equipped')],...choices],draft[key]||'',v=>{
    draft[key]=v;previewStyle();
   }));
  }
  const tabs=element('div','design-tabs'),grid=element('div','design-finish'),options=element('div','design-owned');
  const scope=element('div','wd-scope');
  function value(){
   if(edited==='modules')return moduleId<0?draft.moduleSkins.every(n=>n===draft.moduleSkins[0])?draft.moduleSkins[0]:-1:draft.moduleSkins[moduleId];
   return draft.partSkins.find(o=>o.part===part)?.finish??draft[edited];
  }
  function choose(n,paint=''){
   if(edited==='modules'){
    if(moduleId<0)draft.moduleSkins.fill(n);else draft.moduleSkins[moduleId]=n;
   }else if(part){
    draft.partSkins=draft.partSkins.filter(o=>o.part!==part);
    if(n>=0)draft.partSkins.push({part,finish:n});
   }else{
    const hull=edited==='body';
    draft[edited]=n;draft[edited+'Paint']=paint;
    draft.partSkins=draft.partSkins.filter(o=>hulls38.includes(o.part)!==hull);
   }
   refresh();if(edited!=='modules')previewStyle();
  }
  function refresh(){
   const n=value();
   for(const b of tabs.children)b.setAttribute('aria-pressed',b.dataset.piece===edited);
   for(const b of grid.children)b.setAttribute('aria-pressed',+b.dataset.finish===n);
   const hint=t('Одинаковый скин для всей категории заменит индивидуальные настройки.','A category finish replaces individual settings.');
   if(edited==='modules'){
    options.replaceChildren(button('wd-restore',t('Штатный вид','Factory finish'),()=>choose(0)));
    const tiles=element('div','wd-devices');
    moduleNames.forEach((name,i)=>{
     const b=button('wd-device',t(...name),()=>{moduleId=i;refresh();});
     const skin=draft.moduleSkins[i],pair=swatches[skin-1];
     b.dataset.device=i;b.setAttribute('aria-pressed',i===moduleId);
     b.style.setProperty('--trim',pair?.[1]||'#5d7b91');
     b.style.setProperty('--coat',pair?.[0]||'#142538');
     b.append(element('small','',series[skin]||t('Штатный','Default')));
     tiles.append(b);
    });
    scope.replaceChildren(select(t('Модуль','Module'),'wd-target',[[-1,t('Все модули · 17','All modules · 17')],...moduleNames.map((a,i)=>[i,t(...a)])],moduleId,v=>{moduleId=+v;refresh();}));
    if(moduleId<0)scope.append(element('div','wd-note',hint));
    options.append(tiles);
    return;
   }
   const hull=edited==='body',current=hull?data.hull:data.gun;
   const all=hull?hulls38:guns38;
   const parts=[...new Set([current,...all])].filter(Boolean);
   const label=hull?t('Все корпуса','All hulls'):t('Все пушки','All guns');
   scope.replaceChildren(select(t('Применить к','Apply to'),'wd-target',[['',label+' · '+parts.length],...parts.map(id=>[id,id+(id===current?t(' · установлен',' · equipped'):'')])],part,v=>{part=v;refresh();previewStyle();}));
   if(!part)scope.append(element('div','wd-note',hint));
   if(part){
    options.replaceChildren(button('wd-restore',t('Вернуть общий скин','Use category finish'),()=>choose(-1)));
    if(part!==current)scope.append(element('div','wd-note',t('Скин появится при установке детали.','Equip this part to see the finish.')));
    return;
   }
   const choices=[['',t('Общая окраска','Equipped paint')],...(data.paints||[]).filter(Boolean).map(v=>[v,v])];
   if(n)choices.unshift(['*',series[n]]);
   options.replaceChildren(select(t('Окраска из гаража','Garage paint'),'wd-paint',choices,n?'*':draft[edited+'Paint'],v=>{
    if(v!=='*')choose(0,v);
   }));
  }
  for(const [key,label] of [['body',t('Корпус','Hull')],['tower',t('Пушка','Gun')],['modules',t('Модули','Modules')]]){
   const b=button('piece-tab',label,()=>{edited=key;part='';moduleId=-1;refresh();});b.dataset.piece=key;tabs.append(b);
  }
  series.slice(1).forEach((title,i)=>{
   const swatch=button('wd-swatch',title,()=>choose(i+1));
   swatch.dataset.finish=i+1;swatch.style.setProperty('--enamel',swatches[i][0]);swatch.style.setProperty('--band',swatches[i][1]);grid.append(swatch);
  });
  updateFinishes=refresh;refresh();
  const marks=element('div','wd-marks'),id=element('label','wd-control',t('Номер','ID'));
  const digits=element('input');digits.id='wd-number';digits.inputMode='numeric';digits.placeholder='—';digits.maxLength=3;
  if(draft.number)digits.value=String(draft.number-1).padStart(3,'0');
  digits.oninput=()=>{digits.value=digits.value.replace(/\D/g,'').slice(0,3);draft.number=digits.value?1+Number(digits.value):0;previewStyle();};
  id.append(digits);marks.append(id);
  const choice=(name,key,values)=>select(name,'wd-'+key,values.map((v,i)=>[i,v]),draft[key],v=>{draft[key]=+v;previewStyle();});
  marks.append(choice(t('Наклейка','Decal'),'sticker',t(['Нет','Шеврон','Полосы','Крест'],['None','Chevron','Stripes','Cross'])),
   choice(t('Герб клана','Clan crest'),'crest',t(['Нет','Ромб','Крылья','Плюс'],['None','Diamond','Wings','Plus'])));
  const bay=element('div','wd-bay'),doors=button('doors',t('Ворота','Gates'),()=>send('doors'));
  const bays=t(['Дневной','Ночной','Зимний'],['Day','Night','Winter']).map((label,i)=>[i,label]);
  if(models.includes('Garage_0128_Garage'))bays.push([3,t('Классика','Classic')]);
  if(models.includes('Garage_0039_Winter'))bays.push([4,t('Первый снег','First snow')]);
  doors.disabled=draft.bay>=3;
  bay.append(select(t('Ангар','Hangar'),'wd-bay',bays,draft.bay,v=>{
   draft.bay=+v;doors.disabled=draft.bay>=3;previewStyle();
  }),doors,
   button('inspect-design',t('Осмотр','Inspect'),()=>{clearTimeout(editTimer);send('preview:'+JSON.stringify(draft));inspect();}));
  const actions=element('div','wd-bay actions');
  actions.append(button('discard',t('Отмена','Cancel'),()=>closeDrawer()),button('save-style',t('Применить','Apply'),()=>closeDrawer(true)));
  // Device-only appearance slots. Sanitize stale presets against the current
  // garage before previewing. Equipment and account entitlements never change.
  const library=element('details','wd-library');
  library.append(element('summary','',t('Мои стили · 3 слота','My styles · 3 slots')));
  const actionsRow=element('div','wd-library-row'),hint=element('div','wd-note');
  hint.setAttribute('role','status');
  const index=select(t('Слот','Slot'),'wd-preset',[1,2,3].map(i=>[i,'0'+i]),1,refreshSlot);
  const key=()=> 'warden.styles.1.'+(profile?.id||'local')+'.'+index.querySelector('select').value;
  function safeStyle(s){
   if(!s||!Array.isArray(s.moduleSkins)||!Array.isArray(s.partSkins))return null;
   const limit=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max?value:0;
   const finish=v=>limit(v,series.length-1);
   const paint=v=>typeof v==='string'&&data.paints?.includes(v)?v:'';
   const model=(id,prefix)=>typeof id==='string'&&id.startsWith(prefix)&&models.includes(id)?id:'';
   const parts=new Map();
   for(const item of s.partSkins){
    if(hulls38.includes(item?.part)||guns38.includes(item?.part))parts.set(item.part,finish(item.finish));
   }
   return {body:finish(s.body),tower:finish(s.tower),bodyPaint:paint(s.bodyPaint),towerPaint:paint(s.towerPaint),
    bodyModel:model(s.bodyModel,'Hull_'),towerModel:model(s.towerModel,'Turret_'),
    sticker:limit(s.sticker,3),crest:limit(s.crest,3),number:limit(s.number,1000),
    bay:bays.some(([id])=>id===s.bay)?s.bay:0,
    partSkins:Array.from(parts,([part,finish])=>({part,finish})),
    moduleSkins:Array.from({length:17},(_,i)=>finish(s.moduleSkins[i]))};
  }
  function readSlot(){
   try{return safeStyle(JSON.parse(localStorage.getItem(key())));}catch{return null;}
  }
  function refreshSlot(){
   const style=readSlot();
   recall.disabled=!style;
   hint.textContent=style?[series[style.body]||style.bodyPaint||t('Корпус','Hull'),series[style.tower]||style.towerPaint||t('Пушка','Gun')].join(' / '):t('Пустой слот на этом устройстве','Empty slot on this device');
  }
  const storeStyle=button('wd-store',t('Записать','Store'),()=>{
   try{
    localStorage.setItem(key(),JSON.stringify(safeStyle(draft)));
    refreshSlot();hint.textContent=t('Сохранено на устройстве','Stored on this device');
   }catch{hint.textContent=t('Память браузера недоступна','Browser storage unavailable');}
  });
  const recall=button('wd-recall',t('Примерить','Preview'),()=>{
   const style=readSlot();if(!style){refreshSlot();return;}
   Object.assign(draft,style);part='';moduleId=-1;
   for(const field of ['bodyModel','towerModel','sticker','crest','bay']){
    const control=drawer.querySelector('select#wd-'+field);
    if(control)control.value=String(draft[field]);
   }
   digits.value=draft.number?String(draft.number-1).padStart(3,'0'):'';
   doors.disabled=draft.bay>=3;refresh();previewStyle();
   hint.textContent=t('Нажмите «Применить» или «Отмена»','Choose Apply or Cancel');
  });
  actionsRow.append(index,storeStyle,recall);library.append(actionsRow,hint);refreshSlot();
  drawer.append(library);
  if(geometry.childElementCount)drawer.append(geometry);
  drawer.append(tabs,scope,grid,options,marks,bay,element('div','wd-note',t('В сетевом бою другие пилоты видят применённые серии корпуса, пушки и модулей. Они не меняют характеристики. Выход из осмотра — Esc или двойное касание.','Other pilots see the applied hull, gun and module finishes in multiplayer. Stats stay the same. Press Esc or double tap to exit inspection.')),actions);
 }
 async function refreshProfile(){
  try{
   const r=await fetch('/auth/me',{cache:'no-store'});
   if(r.ok){const latest=await r.json();if(latest.id===profile?.id){profile=latest;render();}}
  }catch{} // Retain the last confirmed data when offline.
 }
 async function openProfile(){
  if(hu.hidden||view||!drawer.hidden)return;
  const opening=data.name;
  await refreshProfile();
  if(hu.hidden||view||!drawer.hidden||data.name!==opening)return;
  const p=profile||{};
  openDrawer(t('Профиль','Profile'),get('.identity small').textContent);
  const person=element('div','wd-person'),details=element('div');
  details.append(element('strong','',data.name),element('div','wd-note',data.hull+' / '+data.gun));
  const league=t(['Бронза','Серебро','Золото','Алмаз'],['Bronze','Silver','Gold','Diamond'])[p.league||0];
  details.append(element('div','wd-note',t('Лига  ·  ','League  ·  ')+league));
  person.append(get('.identity img').cloneNode(),details);
  if(p.rank){
   const rank=p.rank;
   const strip=element('section','wd-rank-line'),value=element('strong','',t(rank.ru,rank.en));
   const xp=element('span','',rank.next?rank.xp+' / '+rank.next+' XP':rank.xp+' XP');
   const meter=element('progress');
   meter.max=Math.max(1,rank.next-rank.start);meter.value=rank.next?rank.xp-rank.start:meter.max;
   meter.setAttribute('aria-label',t('Опыт звания','Rank progress'));
   strip.append(badge.cloneNode(true),value,xp,meter);
   details.append(strip);
  }
  const upgrades=(p.upgrades||[]).reduce((a,v)=>a+Number(v.level||0),0),paints=data.paints?.length||0;
  const stats=element('div','wd-stats');
  const record=p.career;
  const history=record?[[t('Бои','Battles'),record.battles],[t('Победы','Wins'),record.wins],[t('Уничтожено','Eliminations'),record.kills]]:[];
  for(const [label,value] of [...history,[t('Помощь','Assists'),p.assists||0],[t('Захваты','Captures'),p.captures||0],[t('Опыт','XP'),p.rank?.xp||0],[t('Рейтинг','Rating'),p.rating||0],[t('Окраски','Paints'),paints],[t('Улучшения','Upgrades'),upgrades]]){
   const entry=element('div');entry.append(element('b','',value),element('span','',label));stats.append(entry);
  }
  const list=element('div','wd-badges');
  const badges=[
   ...(record?[[t('Первая победа','First victory'),t('Победить в зачётном бою','Win a ranked operation'),record.wins,1,'shield']]:[]),
   [t('Коллекционер','Collector'),t('Окраски в гараже','Paint collection'),paints,5,'paint'],
   [t('Механик','Mechanic'),t('Улучшения техники','Vehicle upgrades'),upgrades,3,'settings'],
   [t('Ветеран','Veteran'),t('Очки рейтинга','Rating points'),p.rating||0,100,'armor'],
   [t('Стилист','Stylist'),t('Оформить обе части','Customise both parts'),['body','tower'].filter(k=>data.style?.[k]||data.style?.[k+'Paint']).length,2,'hull']
  ];
  for(const [title,goal,value,needed,glyph] of badges){
   const row=element('div',value>=needed?'earned':''),label=element('div');row.innerHTML=icon(glyph);
   label.append(element('strong','',title),element('div','wd-note',goal));
   const progress=element('progress');progress.max=needed;progress.value=Math.min(value,needed);
   progress.setAttribute('aria-label',title);label.append(progress);
   row.append(label,element('b','',value>=needed?t('Получено','Earned'):value+' / '+needed));list.append(row);
  }
  drawer.classList.add('dossier');drawer.append(person,stats,...(window.wardenPilot?.debrief?[window.wardenPilot.debrief()]:[]),...(record?[element('div','wd-note',t('Зачётные бои после обновления.','Eligible battles since the update.'))]:[]),element('h4','',t('Достижения','Achievements')),list,
   button('open-squad',t('Перейти к отряду','Open squad'),()=>{closeDrawer();$('.sw-launch')?.click();}));
 }
 get('.identity').onclick=openProfile;

 get('.coins').onclick=()=>$('#tankcoin-wallet')?.click();
 window.addEventListener('tanki-profile',e=>{profile=e.detail;render();});
 window.addEventListener('tanki-scene',()=>{hide();if(document.body.dataset.tankiScene==='Garage')refreshProfile();});
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.wardenHangar=raw=>{
  if(!raw){hide();return false;}
  document.body.classList.remove('range40');
  if(!window.unityInstance||document.body.dataset.tankiScene!=='Garage'||!getComputedStyle(hu).getPropertyValue('--loaded'))return false;
  try{const previous=data?.paints;data=JSON.parse(raw);if(updateFinishes&&JSON.stringify(previous)!==JSON.stringify(data.paints))updateFinishes();hu.hidden=false;document.body.classList.add('sw-ready');render();return true;}
  catch(e){hide();throw e;}
 };
})();
