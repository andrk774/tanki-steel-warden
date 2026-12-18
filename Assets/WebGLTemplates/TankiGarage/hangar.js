(()=>{
 'use strict';
 const $=s=>document.querySelector(s), t=(ru,en)=>document.documentElement.lang==='en'?en:ru;
 const paths={
  hull:'M4 10l3-4h10l3 4M6 18h12a4 4 0 0 0 0-8H6a4 4 0 0 0 0 8Zm1-4h.1m4.9 0h.1m4.9 0h.1',
  gun:'M4 17v-4l3-4h7l3 4v4H4zm11-7 6-4M7 20h7',
  paint:'m5 4 12 12m-8-9-6 6 7 7 8-8-7-7-2 2zm-5 6h13m3 2q-4 6 0 6t0-6',
  modules:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm14 0v7m-4-3.5h8',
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
 const hu=document.createElement('main');hu.id='steel-hangar';hu.hidden=true;
 const action=(id,glyph=id)=>'<button data-action="'+id+'">'+icon(glyph)+'<span></span></button>';
 const item=id=>'<button data-action="'+id+'">'+icon(id)+'<div><small></small><strong></strong></div>'+icon('next')+'</button>';
 const stat=id=>'<div class="spec" data-stat="'+id+'">'+icon(id)+'<small></small><b></b></div>';
 hu.innerHTML='<header><button class="identity"><img alt=""><div><strong></strong><small></small><i></i></div></button>'+
 '<div class="wordmark"><svg viewBox="0 0 48 42" aria-hidden="true"><path fill="currentColor" stroke="none" d="M0 3h10l10 17 4-7 4 7L38 3h10L28 38l-4-7-4 7zM15 3h18l-5 8h-8z"/></svg>STEEL <em>WARDEN</em></div>'+
 '<div class="wallet"><strong>'+icon('crystal')+'<span></span></strong><button class="coins">'+icon('box')+'<span></span><b>+</b></button>'+action('settings')+'</div></header>'+
 '<nav class="parts"><h2></h2>'+['hull','gun','paint','modules'].map(item).join('')+'</nav>'+
 '<aside><div class="map"><div class="zone"></div><div class="select-map"><small></small><strong></strong></div>'+action('previous','back')+action('next')+'</div>'+
 '<div class="battle-options">'+action('play')+'</div><div class="party-anchor"></div><div class="wd-modes"><button data-action="training"></button><button data-action="rooms"></button></div></aside>'+
 '<section class="gauges">'+['armor','shield','speed'].map(stat).join('')+'</section>'+
 '<div class="orbit">'+icon('orbit')+'<span></span></div>'+
 '<footer><div class="locale"></div><div class="social"></div>'+action('help')+'<span class="version"></span><div class="signout"></div></footer>';
 document.body.append(hu);
 const pilot=document.createElement('button');pilot.type='button';pilot.className='pilot-open';pilot.textContent='⚙+';
 pilot.onclick=window.wardenPilot.open;hu.querySelector('.wallet').prepend(pilot);
 const get=s=>hu.querySelector(s);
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
  get('.identity small').textContent=rank?t(rank.ru,rank.en)+'  ·  '+fmt(rank.xp)+(rank.next?' / '+fmt(rank.next):'')+' XP':t('Профиль','Profile');
  const pct=!rank?0:rank.next?100*(rank.xp-rank.start)/(rank.next-rank.start):100;
  get('.identity i').style.setProperty('--progress',pct+'%');
  get('.identity').title=t('Профиль и достижения','Profile and achievements');
  get('.wallet strong span').textContent=fmt(v.crystals);get('.wallet strong').title=t('Кристаллы','Crystals');
  get('.coins span').textContent=fmt(p.tankcoins);get('.coins').title=t('Танкоины и контейнеры','Tankoins and containers');
  get('h2').textContent=t('Оснащение','Loadout');
  for(const [id,label,value] of [['hull',t('Корпус','Hull'),v.hull],['gun',t('Башня','Turret'),v.gun],['paint',t('Окраска','Paint'),v.paint||t('Штатная','Default')],['modules',t('Модули','Modules'),v.module]]){
   const btn=get('[data-action='+id+']');btn.querySelector('small').textContent=label;btn.querySelector('strong').textContent=value;btn.title=label+' · '+value;
  }
  for(const [id,title] of [['next',t('Следующая карта','Next map')],['previous',t('Предыдущая карта','Previous map')],['help',t('Управление','Controls')],['settings',t('Настройки','Settings')],['play',t('В бой','Play')]]){
   const btn=get('[data-action='+id+']');btn.title=title;btn.setAttribute('aria-label',title);
   if(id==='play'||id==='help')btn.querySelector('span').textContent=title;
  }
  get('.map').style.backgroundImage='url("sector-'+({SandboxBattle:3,QuarryBattle:2,FoundryBattle:1}[v.map]||4)+'.jpg")';
  get('.zone').textContent=String(v.index+1).padStart(2,'0')+' / '+String(v.total).padStart(2,'0');
  get('.select-map small').textContent=t('Карта','Map');get('.select-map strong').textContent=v.title;
  for(const [id,title] of [['armor',t('Броня','Armor')],['shield',t('Щит','Shield')],['speed',t('Скорость','Speed')]]){
   const row=get('[data-stat='+id+']');row.querySelector('small').textContent=title;
   row.querySelector('b').textContent=fmt(Math.round(v[id]*10)/10)+(id==='speed'?t(' м/с',' m/s'):'');
  }
  get('.orbit span').textContent=t('Вращайте танк мышью','Drag to rotate');
  get('.version').textContent='v'+v.version;
  labels();dock();
 }
 hu.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');if(!b||!window.unityInstance)return;
  $('#unity-canvas').focus();window.unityInstance.SendMessage('Game language','HangarAction',b.dataset.action);
 });
 // Styling is local to this player on this device. The server still owns the inventory.
 const series=['','Phantom','Boreal','Obsidian','Valkyrie','Industrial','Cyber'];
 const swatches=[['#7750af','#d393ff'],['#2e898b','#ffaf40'],['#2d3038','#fa4340'],['#e5ebe9','#c79248'],['#c76025','#ffbc36'],['#17293d','#12f5eb']];
 const element=(tag,cls,content)=>{
  const node=document.createElement(tag);if(cls)node.className=cls;
  if(content!==undefined)node.textContent=content;return node;
 };
 const button=(cls,content,handler)=>{const b=element('button',cls,content);b.type='button';b.onclick=handler;return b;};
 const send=cmd=>window.unityInstance?.SendMessage('Game language','HangarAction','style:'+cmd);
 const tools=element('div','bay-tools'),drawer=element('section','design-drawer');
 const styleBtn=button('atelier','',()=>openWorkshop()),viewBtn=button('studio','',()=>inspect());
 tools.append(styleBtn,viewBtn);get('.parts').append(tools);
 drawer.hidden=true;drawer.setAttribute('role','dialog');hu.append(drawer);
 let updateFinishes=null,draft=null,view=false,preview=false,edited='body',editTimer;
 function labels(){
  get('[data-action=training]').textContent=t('Обучение','Training');
  pilot.title=t('Пульт пилота','Pilot console');pilot.setAttribute('aria-label',pilot.title);
  get('[data-action=rooms]').textContent=t('Комнаты','Rooms');
  styleBtn.textContent=t('Мастерская','Workshop');
  viewBtn.textContent=t('Осмотр','Inspect');
  viewBtn.title=t('Скрыть меню. Для выхода нажмите Esc или дважды коснитесь экрана','Hide UI. Press Esc or double tap to exit');
  const s=data.style;
  if(s&&(s.body||s.tower||s.bodyPaint||s.towerPaint)){
   const title=['body','tower'].map(k=>series[s[k]]||s[k+'Paint']||data.paint||t('Штатная','Default'));
   const b=get('[data-action=paint]');b.title=title.join(' / ');
   b.querySelector('strong').textContent=title[0]===title[1]?title[0]:b.title;
  }
 }
 function resetDrawer(){
  clearTimeout(editTimer);updateFinishes=null;draft=null;drawer.hidden=true;drawer.replaceChildren();
  hu.classList.remove('designing');hu.classList.remove('inspecting');view=preview=false;
 }
 function closeDrawer(save=false){
  if(draft){
   if(save){send('apply:'+JSON.stringify(draft));data.style=draft;}
   else send('cancel');
  }
  resetDrawer();render();$('#unity-canvas').focus();
 }
 function inspect(paint){
  if(hu.hidden||view)return;
  preview=!!paint;
  if(preview)send('reward:'+paint);
  view=true;hu.classList.add('inspecting');send('inspect');$('#unity-canvas').focus();
 }
 function exitView(){
  if(!view)return;
  send('exit');if(preview)send('cancel');
  hu.classList.remove('inspecting');view=preview=false;
 }
 window.previewWardrobeReward=inspect;
 let tap=0,down;
 window.addEventListener('pointerdown',e=>{if(view)down=[e.clientX,e.clientY];},true);
 window.addEventListener('pointerup',e=>{
  if(!view||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>8)return;
  const now=performance.now();if(tap&&now-tap<450){exitView();tap=0;}else tap=now;
 },true);
 window.addEventListener('keydown',e=>{
  if(hu.hidden||(!view&&drawer.hidden))return;
  if(e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();if(view)exitView();else closeDrawer();}
  else if(drawer.contains(e.target))e.stopImmediatePropagation();
 },true);
 function openDrawer(title,tag){
  if(!drawer.hidden)closeDrawer();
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
  draft={body:0,tower:0,bodyPaint:'',towerPaint:'',sticker:0,crest:0,bay:0,number:0,...data.style};
  send('editing');
  const tabs=element('div','design-tabs'),grid=element('div','design-finish'),options=element('div','design-owned');
  function refresh(){
   for(const b of tabs.children)b.setAttribute('aria-pressed',b.dataset.piece===edited);
   for(const b of grid.children)b.setAttribute('aria-pressed',+b.dataset.finish===draft[edited]);
   const choices=[['',t('Общая окраска','Equipped paint')],...(data.paints||[]).filter(Boolean).map(v=>[v,v])];
   if(draft[edited])choices.unshift(['*',series[draft[edited]]]);
   options.replaceChildren(select(t('Окраска из гаража','Garage paint'),'wd-paint',choices,draft[edited]?'*':draft[edited+'Paint'],v=>{
    if(v==='*')return;
    draft[edited]=0;draft[edited+'Paint']=v;refresh();previewStyle();
   }));
  }
  for(const [key,value] of [['body',t('Корпус','Hull')],['tower',t('Башня','Turret')]]){
   const b=button('piece-tab',value,()=>{edited=key;refresh();});b.dataset.piece=key;tabs.append(b);
  }
  series.slice(1).forEach((title,i)=>{
   const swatch=button('wd-swatch',title,()=>{
    draft[edited]=i+1;draft[edited+'Paint']='';refresh();previewStyle();
   });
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
  bay.append(choice(t('Ангар','Hangar'),'bay',t(['Дневной','Ночной','Зимний'],['Day','Night','Winter'])),doors,
   button('inspect-design',t('Осмотр','Inspect'),()=>{clearTimeout(editTimer);send('preview:'+JSON.stringify(draft));inspect();}));
  const actions=element('div','wd-bay actions');
  actions.append(button('discard',t('Отмена','Cancel'),()=>closeDrawer()),button('save-style',t('Применить','Apply'),()=>closeDrawer(true)));
  drawer.append(tabs,grid,options,marks,bay,element('div','wd-note',t('Видно только вам на этом устройстве. Выйти из осмотра можно по Esc или двойному касанию.','Visible to you on this device. Press Esc or double tap to exit inspection.')),actions);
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
   row.append(label,element('b','',value>=needed?'✓':value+' / '+needed));list.append(row);
  }
  drawer.append(person,stats,...(record?[element('div','wd-note',t('Зачётные бои после обновления.','Eligible battles since the update.'))]:[]),element('h4','',t('Достижения','Achievements')),list,
   button('open-squad',t('Перейти к отряду','Open squad'),()=>{closeDrawer();$('.sw-launch')?.click();}));
 }
 get('.identity').onclick=openProfile;

 get('.coins').onclick=()=>$('#tankcoin-wallet')?.click();
 window.addEventListener('tanki-profile',e=>{profile=e.detail;render();});
 window.addEventListener('tanki-scene',()=>{hide();if(document.body.dataset.tankiScene==='Garage')refreshProfile();});
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.wardenHangar=raw=>{
  if(!raw){hide();return false;}
  if(!window.unityInstance||document.body.dataset.tankiScene!=='Garage'||!getComputedStyle(hu).getPropertyValue('--loaded'))return false;
  try{const previous=data?.paints;data=JSON.parse(raw);if(updateFinishes&&JSON.stringify(previous)!==JSON.stringify(data.paints))updateFinishes();hu.hidden=false;document.body.classList.add('sw-ready');render();return true;}
  catch(e){hide();throw e;}
 };
})();
