(() => {
  'use strict';
  const text=(ru,en)=>document.documentElement.lang==='en'?en:ru;
  const maps={SandboxBattle:'Sandbox',FoundryBattle:()=>text('Литейная','Foundry'),QuarryBattle:()=>text('Карьер','Quarry')};
  const sectors={SandboxBattle:3,FoundryBattle:1,QuarryBattle:2};
  function roomArt(id){
    const image=el('img',null,'sw-room-art');
    image.alt='';image.width=102;image.height=62;
    image.src='sector-'+(sectors[id]||3)+'.jpg';
    return image;
  }
  const mapName=id=>typeof maps[id]==='function'?maps[id]():maps[id]||id;
  const errors={login_required:['Войдите в аккаунт.','Sign in first.'],already_in_battle:['Сначала вернитесь из боя в ангар.','Return to the garage first.'],room_unavailable:['Комната заполнена или бой заканчивается. Обновите список.','The room is full or the battle is ending. Refresh the list.'],friend_required:['Приглашать можно только взаимных друзей.','Only mutual friends can be invited.'],friend_busy:['Друг уже в бою или выбрал другую комнату.','Your friend is in a battle or has selected another room.'],invitation_expired:['Приглашение истекло. Попросите друга отправить новое.','The invitation expired. Ask your friend to send another one.'],unknown_map:['Карта недоступна.','Map unavailable.'],server_busy:['Сервер занят. Повторите позже.','The server is busy. Try again later.'],server_unavailable:['Игровой сервер недоступен.','Game server unavailable.']};
  const css=document.createElement('link');css.rel='stylesheet';css.href='lobby.css';document.head.append(css);
  const tab=document.createElement('button');tab.className='sw-lobby-launcher';tab.hidden=true;
  const dialog=document.createElement('dialog');dialog.className='sw-lobby';dialog.setAttribute('aria-labelledby','sw-lobby-title');
  const el=(tag,value,cls)=>{const e=document.createElement(tag);if(value)e.textContent=value;if(cls)e.className=cls;return e;};
  const title=el('h2',text('Сетевой бой','Online battle'));title.id='sw-lobby-title';
  const close=el('button',text('Закрыть','Close'));close.type='button';close.onclick=()=>dialog.close();
  const header=el('header');header.append(title,close);
  const guide=el('details',null,'sw-guide');
  const keys=el('summary');guide.append(keys);
  function controlsGuide(){
    keys.textContent=text('Управление в бою','Battle controls');
    guide.replaceChildren(keys);
    const k=window.wardenPilot.keyNames();
    for(const [key,ru,en] of [
      [k.slice(0,4).join(' ')+' / ↑ ← ↓ →','Движение и поворот','Drive and turn'],
      [text('Мышь','Mouse'),'Прицел','Aim'],
      [text('ЛКМ / ','LMB / ')+k[4],'Огонь','Fire'],
      [k.slice(5,9).join(' '),'Модули','Modules'],
      ['Shift / LT','Точный ход и поворот · удерживайте','Precision driving and steering · hold'],
      ['F2','Фокус · скрыть второстепенные подписи','Focus · hide secondary labels'],
      ['+ / − / Home','Масштаб и сброс камеры','Zoom and reset camera'],
      [k[9]+' / Esc','Меню, сетевой бой продолжается','Menu, online battle continues']
    ]){
      const line=el('div');line.append(el('kbd',key),el('span',text(ru,en)));guide.append(line);
    }
    const open=el('button',text('Пульт пилота · управление, графика, профиль','Pilot console · controls, graphics, profile'),'pilot-open');
    open.onclick=window.wardenPilot.open;guide.append(open);
  }
  window.addEventListener('pilot-settings',controlsGuide);
  controlsGuide();
  const intro=el('p',text('Комнаты на 2–8 игроков. Место сохраняется на две минуты, пока вы готовитесь.','Rooms for 2–8 players. A place is held for two minutes while you get ready.'));
  const select=el('select');select.setAttribute('aria-label',text('Карта','Map'));
  for(const id of Object.keys(maps)){const option=el('option',mapName(id));option.value=id;select.append(option);}
  const preview=el('details',null,'sw-guide');
  function mapView(){
    const points=latest?.sites?.[select.value]||[];
    preview.replaceChildren(el('summary',text('Точки захвата · ','Capture points · ')+mapName(select.value)));
    if(!points.length)return;
    const id=select.value;
    const tactics={
      SandboxBattle:[text('Разные высоты','Split levels'),text('Западный фланг выше восточного. Перед выстрелом с A проверь склон к C.','The west flank rises above the east. Check the slope from A toward C before firing.')],
      FoundryBattle:[text('Северная дуга','Northern arc'),text('Обе крайние точки на севере. Держи B на возвышении, пока союзник обходит фланг.','Both outer points are north. Hold the elevated B while an ally flanks.')],
      QuarryBattle:[text('Диагональ','Diagonal'),text('От A к C двигайся через центр. Если B занята, прикрой подход с юга.','Cross the centre from A to C. If B is occupied, cover the southern approach.')]
    };
    const card=el('section',null,'terrain-card'),field=el('figure',null,'pilot-map');
    const image=el('img');image.alt=text('Рельеф центра карты','Central terrain')+' · '+mapName(id);
    image.src='media/'+id+'-terrain.png';image.onerror=()=>image.hidden=true;
    field.append(image,el('span','N ↑','bearing'),el('span','20 '+text('м','m'),'ruler'));
    const info=el('aside'),details=el('output'),tip=tactics[id];
    info.append(el('small',text('КОНТРОЛЬ   /   ','CONTROL   /   ')+mapName(id)),el('strong',tip[0]),el('p',tip[1]),details);
    card.append(field,info);preview.append(card);
    const markers=points.map((p,i)=>{
      const marker=el('button');marker.type='button';marker.append(el('b','ABC'[i]));
      marker.style.left=Math.min(93,Math.max(7,50+100*p.x/120))+'%';
      marker.style.top=Math.min(90,Math.max(10,50-100*p.z/72))+'%';
      marker.setAttribute('aria-label',text('Точка ','Point ')+'ABC'[i]);
      marker.onclick=()=>{
        markers.forEach(m=>m.setAttribute('aria-pressed',String(m===marker)));
        const dist=q=>Math.round(Math.hypot(q.x-p.x,q.z-p.z));
        const unit=text(' м',' m');
        details.replaceChildren(el('strong','ABC'[i]+'   /   '+text('Высота ','Height ')+Math.round(p.y)+unit),
          el('span',points.map((q,j)=>i===j?'':'→ '+'ABC'[j]+'  '+dist(q)+unit).filter(Boolean).join('     ')));
      };
      field.append(marker);return marker;
    });
    markers[1]?.click();
    preview.append(el('p',text('Сетка 10 м. Светлее — выше. Выбери точку, чтобы узнать расстояния по прямой.','10 m grid. Lighter areas are higher. Select a point for straight-line distances.'),'terrain-key'));
    preview.append(el('p',text('Захват в одиночку занимает 8 с, вдвоём — 4 с. Через 6 с без танков незавершённый захват нейтральной точки угасает.','Capture in 8 s solo or 4 s as a pair. Partial neutral captures fade after 6 s without tanks.'),'terrain-rule'));
  }
  select.onchange=mapView;
  const quick=el('button',text('Быстрый бой','Quick match'));quick.type='button';quick.onclick=()=>call({action:'quick',map:select.value});
  const refresh=el('button',text('Обновить','Refresh'));refresh.type='button';refresh.onclick=()=>call({action:'list'});
  const controls=el('div',null,'sw-lobby-controls');controls.append(select,quick,refresh);
  const status=el('p',null,'sw-lobby-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const content=el('div');dialog.append(header,intro,controls,guide,preview,status,content);document.body.append(tab,dialog);
  let busy=false,latest=null,refreshTimer,launchTimer,lastFocus,ticker,deadline=0,sequence=0,polling=false;
  function tick(){
    const timer=content.querySelector('.sw-countdown');
    if(!timer)return;
    const seconds=Math.max(0,Math.ceil((deadline-performance.now())/1000));
    timer.textContent=seconds?text('Бронь ','Held ')+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):text('Бронь истекла','Hold expired');
    timer.classList.toggle('urgent',seconds<=15);
    const enter=content.querySelector('.sw-enter');
    enter.dataset.unavailable=String(!seconds);
    enter.disabled=busy||!seconds;
  }
  function ready(){return document.body.classList.contains('in-game')&&document.body.dataset.tankiScene==='Garage'&&!!window.tankiGarageTarget;}
  function visibility(){tab.hidden=!ready();tab.textContent=text('КОМНАТЫ','ROOMS');if(!ready()&&dialog.open)dialog.close();}
  function button(parent,label,action,disabled=false){const b=el('button',label);b.type='button';b.disabled=disabled;b.onclick=action;parent.append(b);return b;}
  function setBusy(value){busy=value;quick.disabled=refresh.disabled=value;select.disabled=value;content.querySelectorAll('button').forEach(b=>{b.disabled=value||b.dataset.unavailable==='true';});}
  async function call(body,{silent=false}={}){
    if(busy||!ready()||(silent&&polling))return;
    const request=++sequence;
    if(silent)polling=true;else setBusy(true);
    if(!silent)status.textContent=text('Подключение…','Connecting…');
    try{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);let response,data;
      try{response=await fetch('/player/lobby',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});data=await response.json();}finally{clearTimeout(timer);}
      if(request!==sequence||!dialog.open)return;
      if(!response.ok)throw Error(errors[data.error]?text(...errors[data.error]):text('Не удалось обновить комнаты. Повторите попытку.','Could not update rooms. Please try again.'));
      const {serverTime,joined,...view}=data;
      deadline=view.reservation?performance.now()+view.reservation.expires-(serverTime??Date.now()):0;
      if(latest?.reservation&&!view.reservation&&silent)status.textContent=text('Бронь завершена. Выберите комнату.','Hold ended. Choose a room.');
      if(!silent&&view.reservation&&body.action!=='list')select.value=view.reservation.map;
      const first=!latest;latest=view;if(first||!silent)mapView();
      if(!silent||JSON.stringify(view)!==content.dataset.snapshot){
        const focused=content.contains(document.activeElement)?document.activeElement.dataset.focus:null;
        render(view);
        if(focused){
          const replacement=[...content.querySelectorAll('button')].find(b=>b.dataset.focus===focused&&!b.disabled);
          (replacement||select).focus({preventScroll:true});
        }
      }
      tick();
      if(!silent)status.textContent=body.action==='invite'?text('Приглашение отправлено. Друг увидит его в разделе «Комнаты».','Invitation sent. Your friend can find it under Rooms.'):body.action==='quick'||body.action==='join'||body.action==='accept'?text('Комната выбрана. Можно пригласить друга или войти в бой.','Room selected. Invite a friend or enter the battle.'):'';
    }catch(e){if(request!==sequence||!dialog.open)return;status.textContent=e.name==='AbortError'?text('Сервер не ответил. Повторите попытку.','The server did not respond. Try again.'):e.message;}finally{if(silent)polling=false;else setBusy(false);}
  }
  function render(data){
    content.replaceChildren();content.dataset.snapshot=JSON.stringify(data);
    const selected=el('section',null,'sw-lobby-selected');content.append(selected);
    if(data.reservation){
      const r=data.reservation;selected.append(roomArt(r.map),el('h3',text('Ваша комната','Your room')),el('p',mapName(r.map)+' · '+r.room));
      const expiry=el('span',null,'sw-countdown');expiry.setAttribute('role','timer');selected.prepend(expiry);
      const enter=button(selected,text('Войти в бой','Enter battle'),()=>launch(r));enter.className='sw-enter';
      button(selected,text('Отменить выбор','Cancel selection'),()=>call({action:'leave'}));
    }
    content.append(el('h3',text('Приглашения в бой','Battle invitations')));
    if(!data.invitations.length)content.append(el('p',text('Новых приглашений нет.','No new invitations.')));
    for(const i of data.invitations){const row=el('div',null,'sw-lobby-row');row.dataset.key='invite-'+i.id;row.append(el('span',i.from+' · '+mapName(i.map)));button(row,text('Принять','Accept'),()=>call({action:'accept',id:i.id}));button(row,text('Отклонить','Decline'),()=>call({action:'decline',id:i.id}));content.append(row);}
    content.append(el('h3',text('Доступные комнаты','Available rooms')));
    if(!data.rooms.length)content.append(el('p',text('Пока пусто. «Быстрый бой» создаст комнату.','No rooms yet. Quick match will create one.')));
    for(const r of data.rooms){
      const row=el('div',null,'sw-lobby-row sw-match-card');
      row.dataset.key='room-'+r.name;
      const title=el('div',null,'sw-room-title');
      title.append(el('strong',mapName(r.map)),el('small',r.name));
      const seats=el('div',null,'sw-room-seats');
      const left=Math.max(0,Math.ceil(r.remaining||0));
      const time=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
      const state=r.started?text('В бою','In battle')+' · '+time:text('Ожидание','Waiting');
      const meter=el('meter');meter.max=r.capacity;meter.value=r.capacity-r.available;
      meter.setAttribute('aria-label',text('Занято мест','Occupied seats'));
      const reserved=r.reserved?text(' · бронь ',' · held ')+r.reserved:'';
      seats.append(el('small',state),meter,el('span',r.players+'/'+r.capacity+reserved+text(' · свободно ',' · available ')+r.available));
      row.append(roomArt(r.map),title,seats);
      const b=button(row,text('Выбрать','Select'),()=>call({action:'join',room:r.name}),!r.available);
      b.dataset.unavailable=String(!r.available);content.append(row);
    }
    content.append(el('h3',text('Пригласить друга','Invite a friend')));
    if(!data.friends.length)content.append(el('p',text('Добавьте друга и подтвердите заявку в разделе «Друзья».','Add a friend and accept the request under Friends.')));
    for(const f of data.friends){const row=el('div',null,'sw-lobby-row');row.dataset.key='friend-'+f.id;row.append(el('span',f.name+(f.busy?text(' · в бою',' · in battle'):'')));const b=button(row,text('Пригласить','Invite'),()=>call({action:'invite',friendId:f.id,map:select.value}),f.busy);b.dataset.unavailable=String(f.busy);content.append(row);}
    selected.dataset.key='seat';
    for(const row of content.querySelectorAll('[data-key]')){
      row.querySelectorAll('button').forEach((b,index)=>b.dataset.focus=row.dataset.key+'-'+index);
    }
  }
  function launch(r){
    if(busy||!ready())return;
    if(performance.now()>=deadline){status.textContent=text('Место больше не удерживается. Выберите комнату снова.','The reservation expired. Select the room again.');call({action:'list'},{silent:true});return;}
    if(!window.unityInstance?.SendMessage){status.textContent=text('Дождитесь загрузки ангара.','Wait for the garage to load.');return;}
    sequence++;setBusy(true);status.textContent=text('Переход в бой…','Entering battle…');
    launchTimer=setTimeout(()=>window.tankiLobbyResult(false,text('Ангар не ответил. Повторите попытку.','The garage did not respond. Try again.')),10000);
    try{window.unityInstance.SendMessage(window.tankiGarageTarget,'OnLobbyJoin',JSON.stringify(r));}catch{window.tankiLobbyResult(false,text('Не удалось открыть бой.','Could not open the battle.'));}
  }
  window.tankiLobbyResult=(success,message)=>{clearTimeout(launchTimer);setBusy(false);if(success){dialog.close();document.getElementById('unity-canvas')?.focus();}else status.textContent=message;};
  function open(){if(!ready())return;lastFocus=document.activeElement;if(!dialog.open)dialog.showModal();clearInterval(ticker);ticker=setInterval(tick,500);call({action:'list'});clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(dialog.open&&!document.hidden)call({action:'list'},{silent:true});},5000);}
  window.openTankiLobby=open;tab.onclick=open;
  dialog.addEventListener('close',()=>{clearInterval(refreshTimer);clearInterval(ticker);sequence++;clearTimeout(launchTimer);setBusy(false);if(lastFocus?.isConnected)lastFocus.focus();});
  window.addEventListener('tanki-garage-ready',visibility);window.addEventListener('tanki-scene',visibility);
  new MutationObserver(visibility).observe(document.body,{attributes:true,attributeFilter:['class','data-tanki-scene']});
  new MutationObserver(()=>{
    title.textContent=text('Сетевой бой','Online battle');close.textContent=text('Закрыть','Close');
    intro.textContent=text('Комнаты на 2–8 игроков. Место сохраняется на две минуты, пока вы готовитесь.','Rooms for 2–8 players. A place is held for two minutes while you get ready.');
    select.setAttribute('aria-label',text('Карта','Map'));for(const option of select.options)option.textContent=mapName(option.value);
    quick.textContent=text('Быстрый бой','Quick match');refresh.textContent=text('Обновить','Refresh');
    controlsGuide();mapView();if(latest&&!busy){render(latest);tick();}visibility();
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  visibility();
})();
