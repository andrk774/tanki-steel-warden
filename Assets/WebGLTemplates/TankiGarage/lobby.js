(() => {
  'use strict';
  const text=(ru,en)=>document.documentElement.lang==='en'?en:ru;
  const maps={SandboxBattle:'Sandbox',FoundryBattle:()=>text('Литейная','Foundry'),QuarryBattle:()=>text('Карьер','Quarry')};
  const mapName=id=>typeof maps[id]==='function'?maps[id]():maps[id]||id;
  const errors={login_required:['Войдите в аккаунт.','Sign in first.'],already_in_battle:['Сначала вернитесь из боя в ангар.','Return to the garage first.'],room_unavailable:['Комната заполнена или бой заканчивается. Обновите список.','The room is full or the battle is ending. Refresh the list.'],friend_required:['Приглашать можно только взаимных друзей.','Only mutual friends can be invited.'],friend_busy:['Друг уже в бою или выбрал другую комнату.','Your friend is in a battle or has selected another room.'],invitation_expired:['Приглашение истекло. Попросите друга отправить новое.','The invitation expired. Ask your friend to send another one.'],unknown_map:['Карта недоступна.','Map unavailable.'],server_busy:['Сервер занят. Повторите позже.','The server is busy. Try again later.'],server_unavailable:['Игровой сервер недоступен.','Game server unavailable.']};
  const css=document.createElement('link');css.rel='stylesheet';css.href='lobby.css';document.head.append(css);
  const tab=document.createElement('button');tab.className='sw-lobby-launcher';tab.hidden=true;
  const dialog=document.createElement('dialog');dialog.className='sw-lobby';dialog.setAttribute('aria-labelledby','sw-lobby-title');
  const el=(tag,value,cls)=>{const e=document.createElement(tag);if(value)e.textContent=value;if(cls)e.className=cls;return e;};
  const title=el('h2',text('Сетевой бой','Online battle'));title.id='sw-lobby-title';
  const close=el('button',text('Закрыть','Close'));close.type='button';close.onclick=()=>dialog.close();
  const header=el('header');header.append(title,close);
  const intro=el('p',text('Комнаты на 2–8 игроков. Место сохраняется на две минуты, пока вы готовитесь.','Rooms for 2–8 players. A place is held for two minutes while you get ready.'));
  const select=el('select');select.setAttribute('aria-label',text('Карта','Map'));
  for(const id of Object.keys(maps)){const option=el('option',mapName(id));option.value=id;select.append(option);}
  const quick=el('button',text('Быстрый бой','Quick match'));quick.type='button';quick.onclick=()=>call({action:'quick',map:select.value});
  const refresh=el('button',text('Обновить','Refresh'));refresh.type='button';refresh.onclick=()=>call({action:'list'});
  const controls=el('div',null,'sw-lobby-controls');controls.append(select,quick,refresh);
  const status=el('p',null,'sw-lobby-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const content=el('div');dialog.append(header,intro,controls,status,content);document.body.append(tab,dialog);
  let busy=false,latest=null,refreshTimer,launchTimer,lastFocus;
  function ready(){return document.body.classList.contains('in-game')&&document.body.dataset.tankiScene==='Garage'&&!!window.tankiGarageTarget;}
  function visibility(){tab.hidden=!ready();tab.textContent=text('КОМНАТЫ','ROOMS');if(!ready()&&dialog.open)dialog.close();}
  function button(parent,label,action,disabled=false){const b=el('button',label);b.type='button';b.disabled=disabled;b.onclick=action;parent.append(b);return b;}
  function setBusy(value){busy=value;quick.disabled=refresh.disabled=value;select.disabled=value;content.querySelectorAll('button').forEach(b=>{b.disabled=value||b.dataset.unavailable==='true';});}
  async function call(body,{silent=false}={}){
    if(busy||!ready())return;setBusy(true);if(!silent)status.textContent=text('Подключение…','Connecting…');
    try{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);let response,data;
      try{response=await fetch('/player/lobby',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});data=await response.json();}finally{clearTimeout(timer);}
      if(!response.ok)throw Error(errors[data.error]?text(...errors[data.error]):text('Не удалось обновить комнаты. Повторите попытку.','Could not update rooms. Please try again.'));
      latest=data;
      if(!silent||!content.childElementCount||!content.contains(document.activeElement)&&JSON.stringify(data)!==content.dataset.snapshot)render(data);
      if(!silent)status.textContent=body.action==='invite'?text('Приглашение отправлено. Друг увидит его в разделе «Комнаты».','Invitation sent. Your friend can find it under Rooms.'):body.action==='quick'||body.action==='join'||body.action==='accept'?text('Комната выбрана. Можно пригласить друга или войти в бой.','Room selected. Invite a friend or enter the battle.'):'';
    }catch(e){status.textContent=e.name==='AbortError'?text('Сервер не ответил. Повторите попытку.','The server did not respond. Try again.'):e.message;}finally{setBusy(false);}
  }
  function render(data){
    content.replaceChildren();content.dataset.snapshot=JSON.stringify(data);
    const selected=el('section',null,'sw-lobby-selected');content.append(selected);
    if(data.reservation){
      const r=data.reservation;selected.append(el('h3',text('Ваша комната','Your room')),el('p',mapName(r.map)+' · '+r.room));
      const expiry=el('p',text('Место удерживается до ','Place held until ')+new Date(r.expires).toLocaleTimeString(document.documentElement.lang,{hour:'2-digit',minute:'2-digit',second:'2-digit'}));selected.append(expiry);
      button(selected,text('Войти в бой','Enter battle'),()=>launch(r));button(selected,text('Отменить выбор','Cancel selection'),()=>call({action:'leave'}));
    }
    content.append(el('h3',text('Приглашения в бой','Battle invitations')));
    if(!data.invitations.length)content.append(el('p',text('Новых приглашений нет.','No new invitations.')));
    for(const i of data.invitations){const row=el('div',null,'sw-lobby-row');row.append(el('span',i.from+' · '+mapName(i.map)));button(row,text('Принять','Accept'),()=>call({action:'accept',id:i.id}));button(row,text('Отклонить','Decline'),()=>call({action:'decline',id:i.id}));content.append(row);}
    content.append(el('h3',text('Доступные комнаты','Available rooms')));
    if(!data.rooms.length)content.append(el('p',text('Пока пусто. «Быстрый бой» создаст комнату.','No rooms yet. Quick match will create one.')));
    for(const r of data.rooms){const row=el('div',null,'sw-lobby-row');row.append(el('span',mapName(r.map)+' · '+r.name),el('span',r.players+'/'+r.capacity+text(' игроков · свободно ',' players · available ')+r.available+(r.started?text(' · бой идёт',' · in progress'):text(' · ожидание',' · waiting'))));const b=button(row,text('Выбрать','Select'),()=>call({action:'join',room:r.name}),!r.available);b.dataset.unavailable=String(!r.available);content.append(row);}
    content.append(el('h3',text('Пригласить друга','Invite a friend')));
    if(!data.friends.length)content.append(el('p',text('Добавьте друга и подтвердите заявку в разделе «Друзья».','Add a friend and accept the request under Friends.')));
    for(const f of data.friends){const row=el('div',null,'sw-lobby-row');row.append(el('span',f.name+(f.busy?text(' · в бою',' · in battle'):'')));const b=button(row,text('Пригласить','Invite'),()=>call({action:'invite',friendId:f.id,map:select.value}),f.busy);b.dataset.unavailable=String(f.busy);content.append(row);}
  }
  function launch(r){
    if(busy||!ready())return;
    if(r.expires<=Date.now()){status.textContent=text('Место больше не удерживается. Выберите комнату снова.','The reservation expired. Select the room again.');call({action:'list'},{silent:true});return;}
    if(!window.unityInstance?.SendMessage){status.textContent=text('Дождитесь загрузки ангара.','Wait for the garage to load.');return;}
    setBusy(true);status.textContent=text('Переход в бой…','Entering battle…');
    launchTimer=setTimeout(()=>window.tankiLobbyResult(false,text('Ангар не ответил. Повторите попытку.','The garage did not respond. Try again.')),10000);
    try{window.unityInstance.SendMessage(window.tankiGarageTarget,'OnLobbyJoin',JSON.stringify(r));}catch{window.tankiLobbyResult(false,text('Не удалось открыть бой.','Could not open the battle.'));}
  }
  window.tankiLobbyResult=(success,message)=>{clearTimeout(launchTimer);setBusy(false);if(success){dialog.close();document.getElementById('unity-canvas')?.focus();}else status.textContent=message;};
  function open(){if(!ready())return;lastFocus=document.activeElement;if(!dialog.open)dialog.showModal();call({action:'list'});clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(dialog.open&&!document.hidden)call({action:'list'},{silent:true});},5000);}
  window.openTankiLobby=open;tab.onclick=open;
  dialog.addEventListener('close',()=>{clearInterval(refreshTimer);clearTimeout(launchTimer);if(lastFocus?.isConnected)lastFocus.focus();});
  window.addEventListener('tanki-garage-ready',visibility);window.addEventListener('tanki-scene',visibility);
  new MutationObserver(visibility).observe(document.body,{attributes:true,attributeFilter:['class','data-tanki-scene']});
  new MutationObserver(()=>{
    title.textContent=text('Сетевой бой','Online battle');close.textContent=text('Закрыть','Close');
    intro.textContent=text('Комнаты на 2–8 игроков. Место сохраняется на две минуты, пока вы готовитесь.','Rooms for 2–8 players. A place is held for two minutes while you get ready.');
    select.setAttribute('aria-label',text('Карта','Map'));for(const option of select.options)option.textContent=mapName(option.value);
    quick.textContent=text('Быстрый бой','Quick match');refresh.textContent=text('Обновить','Refresh');
    if(latest&&!busy)render(latest);visibility();
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  visibility();
})();
