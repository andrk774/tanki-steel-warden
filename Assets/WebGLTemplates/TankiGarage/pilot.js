(()=>{
 'use strict';
 const tr=(ru,en)=>document.documentElement.lang==='en'?en:ru;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(label,action)=>{const b=el('button',label);b.type='button';b.onclick=action;return b;};
 const canvas=()=>document.getElementById('unity-canvas');
 const defaults={keys:['KeyW','KeyS','KeyA','KeyD','Space','Digit1','Digit2','Digit3','Digit4','KeyP'],
  sensitivity:100,dead:18,scale:100,touch:matchMedia('(pointer:coarse)').matches,left:false,invert:false,
  flash:100,motion:100,text:100,fps:60,focus:false,adaptive:false,shadows:1,range:180,low:false};
 const labels=()=>[tr('Вперёд','Forward'),tr('Назад','Reverse'),tr('Влево','Left'),tr('Вправо','Right'),tr('Выстрел','Fire'),'1','2','3','4',tr('Меню','Menu')];
 const load=()=>{try{return JSON.parse(localStorage.getItem('warden.pilot.3'))||{};}catch{return {};}};
 const pref={...defaults,...load()};
 let held=new Set(),tapped=0,focusKey=-1,frame=0,gamepadButtons=0;
 const touch={drive:0,turn:0,fire:false,x:0,y:0,aim:false};
 const overlay=el('div',null,'pilot-touch'),net=el('output',null,'pilot-net');
 net.setAttribute('aria-live','off');
 overlay.hidden=net.hidden=true;
 const modal=el('dialog',null,'pilot-panel'),title=el('h2'),head=el('header'),nav=el('nav'),body=el('section'),notice=el('p');
 modal.setAttribute('aria-labelledby','pilot-heading');title.id='pilot-heading';
 notice.setAttribute('role','status');
 const close=btn('×',()=>modal.close());head.append(title,close);modal.append(head,nav,notice,body);
 document.body.append(modal,overlay,net);
 const active=()=>document.activeElement===canvas()&&!document.hidden&&!modal.open;
 function clear(){held.clear();tapped=gamepadButtons=0;Object.assign(touch,{drive:0,turn:0,fire:false,aim:false});}
 window.addEventListener('blur',clear);
 document.addEventListener('visibilitychange',clear);
 document.addEventListener('focusin',()=>{if(!active())clear();});
 const pretty=code=>code.replace(/^Key|^Digit/,'');
 const keyNames=()=>pref.keys.map(pretty);
 function touchLayout(){
  overlay.classList.toggle('left',pref.left);overlay.style.setProperty('--size',pref.scale/100);
  overlay.hidden=!(pref.touch&&/Battle$/.test(document.body.dataset.tankiScene||''));
  if(overlay.hidden){net.hidden=true;clear();}
 }
 window.addEventListener('tanki-scene',touchLayout);
 function pad(label,cls,move,end){
  const b=el('button',label,cls);overlay.append(b);
  let id=null;
  b.onpointerdown=e=>{e.preventDefault();if(id!==null)return;id=e.pointerId;b.setPointerCapture(id);canvas()?.focus();move(e,b);};
  b.onpointermove=e=>{if(id===e.pointerId)move(e,b);};
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{if(id===e.pointerId){id=null;end();}};
 }
 const axis=(n,dead=pref.dead/100)=>Math.abs(n)<dead?0:Math.sign(n)*Math.min(1,(Math.abs(n)-dead)/(1-dead));
 function stick(e,b){
  const r=b.getBoundingClientRect();
  return [axis((e.clientX-r.left)*2/r.width-1),axis(1-(e.clientY-r.top)*2/r.height)];
 }
 pad('↕ ↔','drive',(e,b)=>{[touch.turn,touch.drive]=stick(e,b);},()=>{touch.drive=touch.turn=0;});
 pad('◎','aim',(e,b)=>{[touch.x,touch.y]=stick(e,b);touch.aim=true;},()=>{});
 pad('✦','shoot',()=>touch.fire=true,()=>touch.fire=false);
 for(let i=0;i<4;i++)pad(String(i+1),'mod mod'+i,()=>tapped|=1<<i,()=>{});
 window.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')touch.aim=false;});
 function save(){
  try{localStorage.setItem('warden.pilot.3',JSON.stringify(pref));}catch{notice.textContent=tr('Настройки действуют до закрытия вкладки','Settings apply to this tab only');}
  touchLayout();window.dispatchEvent(new Event('pilot-settings'));
 }
 window.addEventListener('keydown',e=>{
  if(modal.open&&focusKey>=0){
   const idx=focusKey;
   e.stopImmediatePropagation();e.preventDefault();
   if(e.code==='Escape'){focusKey=-1;render();return;}
   if(!/^(Key[A-Z]|Digit[0-9]|Space|Numpad[0-9])$/.test(e.code)||['KeyF','KeyR'].includes(e.code)){
    notice.textContent=tr('Выберите букву или цифру. F и R зарезервированы.','Choose a letter or digit. F and R are reserved.');return;
   }
   const other=pref.keys.indexOf(e.code);
   if(other!==-1&&other!==idx){notice.textContent=tr('Клавиша занята: ','Already bound to ')+labels()[other];return;}
   pref.keys=[...pref.keys];pref.keys[idx]=e.code;focusKey=-1;save();render();body.querySelectorAll('.bind')[idx].focus();return;
  }
  if(!active()||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code==='F2'){
   e.preventDefault();
   if(!e.repeat)tapped|=32;
   return;
  }
  held.add(e.code);
  const k=pref.keys.indexOf(e.code);
  if(!e.repeat&&k>=5)tapped|=1<<(k-5);
  if(!e.repeat&&e.code==='KeyF')tapped|=1;
 },true);
 window.addEventListener('keyup',e=>held.delete(e.code),true);
 function gamepad(){return navigator.getGamepads?.()?.[0];}
 function read(){
  const pad=gamepad(),a=pad?.axes||[],pressed=i=>!!pad?.buttons[i]?.pressed;
  let bits=0;[0,1,2,3,9].forEach((b,i)=>{if(pressed(b))bits|=1<<i;});
  const clicks=(bits&~gamepadButtons)|tapped;gamepadButtons=bits;tapped=0;
  const down=(n,key)=>Number(held.has(pref.keys[n])||held.has(key));
  const x=axis(a[2]||0),y=axis(-(a[3]||0));
  if(x||y)Object.assign(touch,{aim:true,x,y});
  const precision=held.has('ShiftLeft')||held.has('ShiftRight')||pressed(6);
  const speed=precision?.45:1;
  return [speed*(down(0,'ArrowUp')-down(1,'ArrowDown')||touch.drive||axis(-(a[1]||0))),
   speed*(down(3,'ArrowRight')-down(2,'ArrowLeft')||touch.turn||axis(a[0]||0)),
   Number(held.has(pref.keys[4])||touch.fire||pressed(7)),clicks|(pref.focus?64:0),Number(touch.aim),touch.x,touch.y,
   pref.sensitivity/100,pref.invert?-1:1,pref.flash/100,pref.motion/100,pref.text/100,pref.fps,
   Number(pref.adaptive),pref.shadows,pref.range,Number(pref.low),jitter];
 }
 const api=async(data)=>{
  const r=await fetch('/player/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(!r.ok)throw Error(tr('Не удалось загрузить профиль','Could not load profile'));
  return r.json();
 };
 let tab=0,mode='kills',revision=0;
 function row(name,control){const label=el('label');label.append(el('span',name),control);body.append(label);}
 function setting(key,name,min,max,step=1){
  const control=el('input');
  if(min===undefined){control.type='checkbox';control.checked=pref[key];}
  else{Object.assign(control,{type:'range',min,max,step,value:pref[key]});}
  const group=el('span'),val=el('output');group.append(control,val);
  function update(){if(min!==undefined)val.textContent=' '+control.value;}
  control.setAttribute('aria-label',name);
  control.oninput=()=>{pref[key]=min===undefined?control.checked:Number(control.value);update();save();};update();row(name,group);
 }
 function render(){
  modal.scrollTop=0;
  const gen=++revision;focusKey=-1;cancelAnimationFrame(frame);body.replaceChildren();notice.textContent='';
  title.textContent=tr('Пульт пилота','Pilot console');close.setAttribute('aria-label',tr('Закрыть','Close'));
  nav.replaceChildren();
  [tr('Клавиши','Keys'),tr('Контроллеры','Controllers'),tr('Графика','Graphics'),tr('Техника','Equipment'),tr('Рейтинг','Ranking'),tr('Покупки','Purchases')].forEach((label,i)=>{
   const b=btn(label,()=>{tab=i;render();nav.children[i].focus();});b.setAttribute('aria-pressed',String(tab===i));nav.append(b);
  });
  if(tab===0){
   labels().forEach((name,i)=>{
    const b=btn(keyNames()[i],()=>{focusKey=i;notice.textContent=tr('Нажмите клавишу или Esc для отмены','Press a key or Esc to cancel');});
    b.className='bind';row(i>=5&&i<=8?tr('Модуль ','Module ')+name:name,b);
   });
   body.append(btn(tr('Сброс клавиш','Reset bindings'),()=>{pref.keys=defaults.keys.slice();save();render();}));
  }else if(tab===1){
   setting('sensitivity',tr('Чувствительность, %','Sensitivity, %'),50,160,5);
   setting('invert',tr('Инверсия по вертикали','Invert vertical axis'));
   setting('touch',tr('Сенсорные кнопки','Touch controls'));
   setting('left',tr('Для левшей','Left-handed layout'));
   setting('scale',tr('Размер кнопок, %','Button size, %'),70,140,5);
   setting('dead',tr('Мёртвая зона, %','Dead zone, %'),5,45);
   const monitor=el('pre');body.append(monitor);
   function draw(){const p=gamepad();monitor.textContent=p?Array.from(p.axes).slice(0,4).map(v=>axis(v).toFixed(2)).join('  '):tr('Подключите геймпад и нажмите кнопку','Connect a gamepad and press a button');frame=requestAnimationFrame(draw);}
   draw();
  }else if(tab===2){
   setting('focus',tr('Фокус в бою · F2','Battle focus · F2'));
   setting('flash',tr('Вспышки, %','Flashes, %'),0,100,5);
   setting('motion',tr('Отдача, %','Recoil, %'),0,100,5);
   setting('text',tr('Текст HUD, %','HUD text, %'),90,120,5);
   setting('shadows',tr('Тени, 0–2','Shadows, 0–2'),0,2);
   setting('range',tr('Дальность, м','View distance, m'),130,440,10);
   setting('fps',tr('Цель, кадров/с','Target FPS'),30,60,30);
   setting('adaptive',tr('Адаптивное разрешение','Adaptive resolution'));
   setting('low',tr('Эко-режим текстур','Smaller textures'));
   const compare=el('div',null,'comparison');
   for(const label of [tr('Пример с пониженным разрешением','Lower resolution preview'),tr('Исходный кадр','Original frame')]){
    const figure=el('figure'),image=el('img');image.src='media/sandbox.png';image.alt='';figure.append(image,el('figcaption',label));compare.append(figure);
   }
   compare.firstChild.firstChild.onload=e=>{
    const pic=e.target,c=el('canvas');c.width=320;c.height=180;c.getContext('2d').drawImage(pic,0,0,320,180);pic.replaceWith(c);
   };
   body.append(compare);
  }else loadPage(gen);
 }
 async function loadPage(gen){
  try{
   notice.textContent=tr('Загрузка…','Loading…');
   const data=await api({pilot:'list',mode});if(gen!==revision)return;notice.textContent='';
   if(tab===3){
    for(const [name,list] of [[tr('Корпус · броня / щит / скорость','Hull · armor / shield / speed'),data.hulls],[tr('Орудие · урон / перезарядка / дальность','Gun · damage / reload / range'),data.weapons]]){
     body.append(el('h3',name));
     for(const x of list)row(x.name,el('span',[x.hp??x.damage,x.shield??x.reload,x.speed??x.range].map(v=>+v.toFixed(2)).join(' / ')));
    }
   }else if(tab===4){
    const listed=el('input'),quiet=el('input');listed.type=quiet.type='checkbox';listed.checked=data.listed;quiet.checked=data.quiet;
    row(tr('Участвовать в открытом рейтинге','Join public ranking'),listed);row(tr('Пауза приглашений на час','Mute invitations for one hour'),quiet);
    body.append(btn(tr('Сохранить','Save'),async()=>{try{await api({pilot:'settings',listed:listed.checked,quiet:quiet.checked});if(gen===revision)render();}catch(e){notice.textContent=e.message;}}));
    const select=el('select');
    for(const [key,label] of [['kills',tr('Уничтожения','Kills')],['points',tr('Контроль','Capture')],['solo',tr('Операции','Solo')]])select.add(new Option(label,key));
    select.value=mode;select.onchange=()=>{mode=select.value;render();};row(tr('Режим','Mode'),select);
    body.append(el('h3',tr('Победы / бои с версии 0.3','Wins / rounds since 0.3')));
    if(!data.board.length)body.append(el('p',tr('Участников пока нет','No entries yet')));
    data.board.forEach((p,n)=>{
     row(p.name,el('span',p.wins+' / '+p.battles));
     const item=body.lastElementChild;item.classList.add('standing');
     item.prepend(el('b',String(n+1).padStart(2,'0'),'place'));
    });
   }else{
    if(!data.purchases.length)body.append(el('p',tr('Покупок пока нет','No purchases recorded')));
    for(const x of data.purchases)row(new Date(x.time).toLocaleString()+' · '+x.item,el('span',(x.crystals?'−'+x.crystals+' ◆':'−'+x.coins+' TC')+' → '+x.balance+' ◆ / '+x.tankcoins+' TC'));
   }
  }catch(e){if(gen===revision)notice.textContent=e.message;}
 }
 function open(){render();modal.showModal();}
 modal.onclose=()=>{revision++;focusKey=-1;cancelAnimationFrame(frame);clear();};
 const alert=el('div',null,'pilot-alert');alert.hidden=true;document.body.append(alert);
 let alertTimer;
 function announce(message){alert.textContent=message;alert.hidden=false;clearTimeout(alertTimer);alertTimer=setTimeout(()=>alert.hidden=true,3300);}
 let previous=0,jitter=0,rtt=0,last=0;
 const radial=el('details',null,'pilot-comms'),caption=el('summary'),tools=el('div');
 radial.hidden=true;radial.append(caption,tools);document.body.append(radial);
 let menuKey='',observer=false;
 const send=data=>{
  if(window.tankiArena?.readyState===1)window.tankiArena.send(JSON.stringify(data));
  radial.open=false;canvas()?.focus();
 };
 function commands(p){
  const kind=p.finished&&p.captureLog?.length?'log':p.finished||observer?'':p.trainingStep>=0?'training':p.teamBattle&&p.points?.length?'team':'';
  const key=[kind,p.match,p.trainingStep,p.drill,document.documentElement.lang].join('/');
  if(key===menuKey)return;
  menuKey=key;radial.hidden=!kind;tools.replaceChildren();radial.open=false;
  if(kind==='log'){
   caption.textContent=tr('Ход захвата','Capture replay');
   const replay=el('output'),slider=el('input');
   slider.type='range';slider.min=0;slider.max=p.captureLog.length-1;slider.value=slider.max;
   slider.setAttribute('aria-label',caption.textContent);
   function show(){
    const owners=['–','–','–'];
    for(const item of p.captureLog.slice(0,1+Number(slider.value)))owners[item.point]=item.owner===0?'◆':'▲';
    const e=p.captureLog[slider.value];
    replay.textContent=e.at+' s · '+('ABC'[e.point])+' · '+e.blue+' / '+e.red+'  |  '+owners.map((owner,i)=>'ABC'[i]+owner).join(' ');
   }
   slider.oninput=show;show();tools.append(el('p',tr('◆ Синие   ▲ Красные · последние захваты','◆ Blue   ▲ Red · recent captures')),replay,slider);
  }
  if(kind==='team'){
   caption.textContent=tr('Сигнал отряду','Team ping');
   for(const [action,label] of [['attack',tr('Атака','Attack')],['defend',tr('Защита','Defend')],['help',tr('Помощь','Help')]]){
    const row=el('div',label);
    p.points.forEach((point,i)=>row.append(btn('ABC'[i],()=>send({type:'signal',point:i,kind:action}))));
    tools.append(row);
   }
  }
  if(kind==='training'){
   caption.textContent=tr('Упражнения','Drills');
   if(p.drill)tools.append(btn(tr('Вернуться к уроку','Back to lesson'),()=>send({type:'repeat-step',step:-1})));
   [tr('Движение','Drive'),tr('Наведение','Aim'),tr('Выстрел','Fire'),tr('Модуль','Module'),tr('Смена укрытия','Change cover')].forEach((name,i)=>{
    if(i<=p.trainingStep||i===4){
     const b=btn(name,()=>send({type:'repeat-step',step:i}));b.disabled=p.drill;tools.append(b);
    }
   });
  }
 }
 window.addEventListener('tanki-scene',()=>{radial.hidden=true;menuKey='';alert.hidden=true;net.hidden=true;});


 function packet(p){
  const now=performance.now();
  if(p.type==='signal')announce(p.name+' · '+({attack:tr('Атака','Attack'),defend:tr('Защита','Defend'),help:tr('Помощь','Help')}[p.kind])+' '+('ABC'[p.point]));
  if(p.type==='notice')announce(p.message);
  if(p.type==='welcome'){observer=!!p.observer;previous=jitter=rtt=last=0;window.wardenLastMap=p.map;}
  if(p.type==='pong')rtt=Math.round(now-p.sent);
  if(p.type!=='state')return;
  commands(p);
  if(previous&&now-previous<1000)jitter=.9*jitter+.1*Math.abs(now-previous-50);
  previous=now;
  if(now-last>=500){
   net.hidden=false;last=now;
   net.textContent='RTT '+rtt+' ms  ±'+Math.round(jitter)+' · #'+p.tick;
   net.title=tr('Задержка и разброс интервалов','Round trip and jitter');
  }
 }
 window.wardenPilot={focus(enabled){
  pref.focus=enabled;
  try{localStorage.setItem('warden.pilot.3',JSON.stringify(pref));}catch{}
 },read,open,keyNames,packet,pref};
})();
