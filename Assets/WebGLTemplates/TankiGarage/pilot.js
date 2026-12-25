(()=>{
 'use strict';
 const tr=(ru,en)=>document.documentElement.lang==='en'?en:ru;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(label,action)=>{const b=el('button',label);b.type='button';b.onclick=action;return b;};
 const canvas=()=>document.getElementById('unity-canvas');
 const economical=(navigator.deviceMemory>0&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=4);
 const defaults={keys:['KeyW','KeyS','KeyA','KeyD','Space','Digit1','Digit2','Digit3','Digit4','KeyP'],
  sensitivity:100,dead:18,scale:100,touch:matchMedia('(pointer:coarse)').matches,left:false,invert:false,
  reverseTurn:false,precision:45,diagnostics:true,centerDot:false,flash:100,motion:100,text:100,fps:economical?30:60,focus:false,thermal:false,night:false,adaptive:true,shadows:economical?0:1,range:economical?140:180,low:economical};
 const labels=()=>[tr('Вперёд','Forward'),tr('Назад','Reverse'),tr('Влево','Left'),tr('Вправо','Right'),tr('Выстрел','Fire'),'1','2','3','4',tr('Меню','Menu')];
 const load=()=>{try{return JSON.parse(localStorage.getItem('warden.pilot.3'))||{};}catch{return {};}};
 const pref={...defaults,...load()};
 // Older or damaged storage must never send NaN into Unity's input buffer.
 for(const k of Object.keys(defaults))if(typeof pref[k]!==typeof defaults[k])pref[k]=defaults[k];
 if(!Array.isArray(pref.keys)||pref.keys.length!==defaults.keys.length||
    new Set(pref.keys).size!==defaults.keys.length||
    !pref.keys.every(k=>typeof k==='string'&&/^(Key[A-Z]|Digit[0-9]|Space|Numpad[0-9])$/.test(k)))pref.keys=defaults.keys.slice();
 for(const [k,min,max] of [['sensitivity',50,160],['dead',5,45],['scale',70,140],['precision',20,80],
     ['flash',0,100],['motion',0,100],['text',90,120],['shadows',0,2],['range',130,440]]){
  if(!Number.isInteger(pref[k])||pref[k]<min||pref[k]>max)pref[k]=defaults[k];
 }
 if(![30,45,60,75,90].includes(pref.fps))pref.fps=defaults.fps;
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
 const optics=el('div',null,'pilot-optics');
 const heat=btn(tr('ИК','IR'),()=>toggleOptic('thermal')),night=btn(tr('Ночь','Night'),()=>toggleOptic('night'));
 heat.setAttribute('aria-label',tr('Тепловизор','Thermal vision'));
 optics.append(heat,night);document.body.append(optics);
 function paintOptics(){
  heat.textContent=tr('ИК','IR');night.textContent=tr('Ночь','Night');
  heat.setAttribute('aria-label',tr('Тепловизор','Thermal vision'));
  heat.setAttribute('aria-pressed',String(pref.thermal));
  night.setAttribute('aria-pressed',String(pref.night));
  optics.hidden=!(pref.touch&&/Battle$/.test(document.body.dataset.tankiScene||''));
 }
 function toggleOptic(key){
  pref[key]=!pref[key];save();canvas()?.focus();
 }
 paintOptics();
 const active=()=>document.activeElement===canvas()&&!document.hidden&&!modal.open;
 function clear(){held.clear();tapped=gamepadButtons=0;Object.assign(touch,{drive:0,turn:0,fire:false,aim:false});}
 window.addEventListener('blur',clear);
 document.addEventListener('visibilitychange',clear);
 document.addEventListener('focusin',()=>{if(!active())clear();});
 const pretty=code=>code.replace(/^Key|^Digit/,'');
 const keyNames=()=>pref.keys.map(pretty);
 function touchLayout(){
  paintOptics();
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
   if(!/^(Key[A-Z]|Digit[0-9]|Space|Numpad[0-9])$/.test(e.code)||['KeyF','KeyR','KeyK','KeyC'].includes(e.code)){
    notice.textContent=tr('Выберите букву или цифру. F, R, K и C зарезервированы.','Choose a letter or digit. F, R, K and C are reserved.');return;
   }
   const other=pref.keys.indexOf(e.code);
   if(other!==-1&&other!==idx){notice.textContent=tr('Клавиша занята: ','Already bound to ')+labels()[other];return;}
   pref.keys=[...pref.keys];pref.keys[idx]=e.code;focusKey=-1;save();render();body.querySelectorAll('.bind')[idx].focus();return;
  }
  if(!active()||e.ctrlKey||e.altKey||e.metaKey)return;
  if(/Battle$/.test(document.body.dataset.tankiScene||'')&&(e.code==='KeyV'||e.code==='KeyN')&&!pref.keys.includes(e.code)){
   if(!e.repeat)toggleOptic(e.code==='KeyV'?'thermal':'night');
   return;
  }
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
 function gamepad(){
  try{return navigator.getGamepads?.()?.[0];}catch{return null;}
 }
 function read(){
  const pad=active()?gamepad():null,a=pad?.axes||[],pressed=i=>!!pad?.buttons[i]?.pressed;
  let bits=0;[0,1,2,3,9].forEach((b,i)=>{if(pressed(b))bits|=1<<i;});
  const clicks=(bits&~gamepadButtons)|tapped;gamepadButtons=bits;tapped=0;
  const down=(n,key)=>Number(held.has(pref.keys[n])||held.has(key));
  const x=axis(a[2]||0),y=axis(-(a[3]||0));
  if(x||y)Object.assign(touch,{aim:true,x,y});
  const precision=held.has('ShiftLeft')||held.has('ShiftRight')||pressed(6);
  const speed=precision?Math.min(80,Math.max(20,Number(pref.precision)||45))/100:1;
  const drive=speed*(down(0,'ArrowUp')-down(1,'ArrowDown')||touch.drive||axis(-(a[1]||0)));
  const turn=speed*(down(3,'ArrowRight')-down(2,'ArrowLeft')||touch.turn||axis(a[0]||0));
  return [drive,pref.reverseTurn&&drive<0&&turn?-turn:turn,
   Number(held.has(pref.keys[4])||touch.fire||pressed(7)),clicks|(pref.focus?64:0)|(pref.centerDot?128:0)|(pref.thermal?256:0)|(pref.night?512:0),Number(touch.aim),touch.x,touch.y,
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
  control.oninput=()=>{pref[key]=min===undefined?control.checked:Number(control.value);update();save();
   if(['shadows','range','fps','adaptive','low'].includes(key))
    body.querySelectorAll('.pilot-presets button').forEach(b=>b.refreshPreset());
   if(key==='diagnostics'&&!pref.diagnostics)net.hidden=true;};update();row(name,group);
 }
 function render(){
  modal.scrollTop=0;modal.classList.toggle('pilot-equipment',tab===3);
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
   setting('reverseTurn',tr('Инверсия поворота задним ходом','Reverse steering when backing up'));
   setting('precision',tr('Точный ход · Shift / LT, %','Precision speed · Shift / LT, %'),20,80,5);
   setting('touch',tr('Сенсорные кнопки','Touch controls'));
   setting('left',tr('Для левшей','Left-handed layout'));
   setting('scale',tr('Размер кнопок, %','Button size, %'),70,140,5);
   setting('dead',tr('Мёртвая зона, %','Dead zone, %'),5,45);
   const monitor=el('pre');body.append(monitor);
   function draw(){const p=gamepad();monitor.textContent=p?Array.from(p.axes).slice(0,4).map(v=>axis(v).toFixed(2)).join('  '):tr('Подключите геймпад и нажмите кнопку','Connect a gamepad and press a button');frame=requestAnimationFrame(draw);}
   draw();
  }else if(tab===2){
   const presets=el('div',null,'pilot-presets');
   for(const [label,shadows,range,fps,adaptive,low] of [
    [tr('Экономия','Power saving'),0,140,30,true,true],
    [tr('Баланс','Balanced'),1,220,45,true,false],
    [tr('Детализация','Detail'),2,360,60,true,false],
    [tr('Ультра','Ultra'),2,440,90,true,false]
   ]){
    const values={shadows,range,fps,adaptive,low};
    const preset=btn(label,()=>{Object.assign(pref,values);save();render();});
    preset.refreshPreset=()=>preset.setAttribute('aria-pressed',String(Object.entries(values).every(([k,v])=>pref[k]===v)));
    preset.refreshPreset();
    presets.append(preset);
   }
   body.append(presets);
   setting('focus',tr('Фокус в бою · F2','Battle focus · F2'));
   setting('thermal',tr('Тепловизор · V','Thermal vision · V'));
   setting('night',tr('Ночной режим · N','Night mode · N'));
   setting('centerDot',tr('Точка в прицеле','Reticle dot'));
   setting('diagnostics',tr('Частота кадров и задержка','Frame rate and latency'));
   setting('flash',tr('Вспышки, %','Flashes, %'),0,100,5);
   setting('motion',tr('Отдача, %','Recoil, %'),0,100,5);
   setting('text',tr('Текст HUD, %','HUD text, %'),90,120,5);
   setting('shadows',tr('Тени, 0–2','Shadows, 0–2'),0,2);
   setting('range',tr('Дальность, м','View distance, m'),130,440,10);
   setting('fps',tr('Цель, кадров/с','Target FPS'),30,90,15);
   setting('adaptive',tr('Автонастройка графики','Adaptive graphics'));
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
 function comparison(title,list,stats,bays){
  if(!list?.length)return;
  const card=el('article',null,'pilot-card'),options=el('div',null,'pilot-pair');
  const lines=el('div');lines.setAttribute('aria-live','polite');
  const format=n=>Number(n.toFixed(2)).toLocaleString(document.documentElement.lang);
  const previews=[],names=[];
  const selectors=['A','B'].map((letter,i)=>{
   const select=el('select');select.setAttribute('aria-label',title+' '+letter);
   for(const item of list)select.add(new Option(item.name,item.name));
   const alternative=list.findIndex(item=>item.name===(stats[0][0]==='hp'?'Titan':'Twins'));
   select.selectedIndex=i&&alternative>0?alternative:Math.min(i,list.length-1);
   select.onchange=draw;
   const label=el('label'),img=el('img');img.alt='';img.draggable=false;
   img.onerror=()=>img.hidden=true;
   previews.push(img);
   const name=el('span');names.push(name);
   bays[i].querySelector('figcaption').append(name);
   bays[i].append(img);
   label.append(el('b',letter),select);options.append(label);
   return select;
  });
  const swap=btn('⇄',()=>{
   const [first,second]=selectors;
   [first.selectedIndex,second.selectedIndex]=[second.selectedIndex,first.selectedIndex];
   draw();
  });
  swap.className='pilot-swap';
  swap.title=tr('Поменять местами','Swap sides');
  swap.setAttribute('aria-label',title+' · '+swap.title);
  options.append(swap);
  function draw(){
   const [a,b]=selectors.map(x=>list[x.selectedIndex]);
   previews.forEach((img,i)=>{
    const id=selectors[i].value.replaceAll(' ','-');
    names[i].textContent=selectors[i].value;
    img.hidden=false;img.src='media/parts/'+encodeURIComponent(id)+'.webp';
   });
   swap.disabled=a===b;
   lines.replaceChildren();
   for(const [key,label,direction] of stats){
    if(!Number.isFinite(a[key])||!Number.isFinite(b[key]))continue;
    const row=el('div',null,'pilot-stat'),diff=Number((b[key]-a[key]).toFixed(2));
    const color=diff*direction>0?' better':diff*direction<0?' worse':'';
    const max=Math.max(...list.map(item=>item[key]||0),.001);
    const value=item=>{
     const number=el('b',format(item[key]));
     number.style.setProperty('--amount',item[key]/max*100+'%');
     return number;
    };
    row.append(el('span',label),value(a),value(b),
     el('strong',diff?(diff>0?'+':'')+format(diff):'=', 'pilot-delta'+color));
    lines.append(row);
   }
  }
  const header=el('div',null,'pilot-stat pilot-head');
  header.append(el('span',tr('Параметр','Stat')),el('b','A'),el('b','B'),el('b','B − A'));
  const full=el('details',null,'pilot-all');
  full.append(el('summary',tr('Весь список','Full list')+' · '+list.length));
  const table=el('table'),head=table.createTHead().insertRow();
  for(const name of [title,...stats.map(x=>x[1])])head.append(el('th',name));
  const rows=table.createTBody();
  for(const item of list){
   const row=rows.insertRow();row.append(el('th',item.name));
   for(const [key] of stats)row.insertCell().textContent=Number.isFinite(item[key])?format(item[key]):'—';
  }
  full.append(table);
  const caption=el('h3',title);
  caption.append(el('small',String(list.length).padStart(2,'0')));
  card.append(caption,options,header,lines,full);body.append(card);draw();return selectors;
 }
 async function loadPage(gen){
  try{
   notice.textContent=tr('Загрузка…','Loading…');
   const data=await api({pilot:'list',mode});if(gen!==revision)return;notice.textContent='';
   if(tab===3){
    if(!data.hulls?.length&&!data.weapons?.length){
     notice.textContent=tr('Сервер не передал характеристики','Equipment data unavailable');return;
    }
    const intro=el('div',null,'pilot-guide');
    intro.append(el('strong',tr('Сравнение техники','Equipment comparison')),
     el('span',tr('Базовые характеристики без улучшений','Base stats without upgrades')));
    const stage=el('div',null,'pilot-stage');
    const bays=['A','B'].map(letter=>{
     const bay=el('figure'),legend=el('figcaption');
     legend.append(el('b',letter));
     bay.append(legend);stage.append(bay);
     return bay;
    });
    body.append(intro,stage);
    const hulls=comparison(tr('Корпус','Hull'),data.hulls,[
     ['hp',tr('Броня','Armor'),1],['shield',tr('Щит','Shield'),1],
     ['speed',tr('Ход, м/с','Speed, m/s'),1],['mass',tr('Масса, коэф.','Mass factor'),0]],bays);
    const guns=comparison(tr('Орудие','Weapon'),data.weapons,[
     ['damage',tr('Урон','Damage'),1],['reload',tr('Перезарядка, с','Reload, s'),-1],['range',tr('Дальность, м','Range, m'),1]],bays);
    if(hulls&&guns&&window.tankiGarageTarget&&document.body.dataset.tankiScene==='Garage'){
     const drive=btn(tr('Испытать A и B · без покупки','Drive A and B · no purchase'),()=>{
      const target=window.tankiGarageTarget;
      if(!target||!window.unityInstance?.SendMessage||drive.disabled)return;
      drive.disabled=true;
      const kit={hullA:hulls[0].value,gunA:guns[0].value,hullB:hulls[1].value,gunB:guns[1].value};
      window.unityInstance.SendMessage(target,'OnTrial',JSON.stringify(kit));
      for(const d of document.querySelectorAll('dialog[open]'))d.close();
      canvas()?.focus();
     });
     drive.className='pilot-trial';stage.after(drive);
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
   if(p.map==='SandboxBattle' && p.trainingStep===3 && !p.drill){
    tools.append(btn(tr('Выбор фланга','Choose a flank'),()=>send({type:'repeat-step',step:5})));
   }
   [tr('Движение','Drive'),tr('Наведение','Aim'),tr('Выстрел','Fire'),tr('Модуль','Module'),tr('Смена укрытия','Change cover')].forEach((name,i)=>{
    if(i<=p.trainingStep||i===4){
     const b=btn(name,()=>send({type:'repeat-step',step:i}));b.disabled=p.drill;tools.append(b);
    }
   });
  }
 }
 window.addEventListener('tanki-scene',()=>{radial.hidden=true;menuKey='';alert.hidden=true;net.hidden=true;window.wardenMetrics=null;});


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
  if(!pref.diagnostics){net.hidden=true;return;}
  if(!last||now-last>=500){
   net.hidden=false;last=now;
   const fps=Math.round(window.wardenMetrics?.fps||0);
   net.textContent=(fps?fps+' FPS  ·  ':'')+'RTT '+(rtt||'—')+' ms  ±'+Math.round(jitter)+' · #'+p.tick;
   net.classList.toggle('unstable',rtt>=180||jitter>=55||fps>0&&fps<pref.fps*.75);
   net.title=tr('Кадры в секунду, задержка и разброс интервалов','Frame rate, round trip and jitter');
  }
 }
 window.wardenPilot={focus(enabled){
  pref.focus=enabled;
  try{localStorage.setItem('warden.pilot.3',JSON.stringify(pref));}catch{}
 },read,open,keyNames,packet,pref};
})();
// Opt-in recording of the game canvas only. No microphone or screen permissions.
(()=>{
 'use strict';
 let session=null,clipUrl='',timer;
 const bar=document.createElement('div');
 bar.id='warden-clip';
 bar.style.cssText='position:fixed;left:50%;bottom:14%;transform:translateX(-50%);background:#10232df5;border:1px solid #68dacf;border-radius:6px;padding:9px 15px;color:white;z-index:2147483600;font:600 14px system-ui';
 bar.hidden=true;document.body.appendChild(bar);
 function show(msg){clearTimeout(timer);bar.hidden=false;bar.textContent=msg;}
 function clear(){
  if(clipUrl)URL.revokeObjectURL(clipUrl);
  clipUrl='';bar.replaceChildren();bar.hidden=true;
 }
 function stop(){
  if(!session||session.rec.state==='inactive')return;
  clearTimeout(session.limit);session.rec.stop();
 }
 function start(){
  clear();
  let stream;
  try{
   const mime=['video/webm;codecs=vp8','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
   if(!mime)throw Error();
   stream=document.getElementById('unity-canvas').captureStream(24);
   const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2500000});
   const parts=[];
   rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
   rec.onstop=()=>{
    stream.getTracks().forEach(t=>t.stop());
    clearTimeout(session.limit);session=null;
    if(!parts.length){show('Нет кадров для записи');timer=setTimeout(clear,3500);return;}
    const link=document.createElement('a');
    clipUrl=URL.createObjectURL(new Blob(parts,{type:'video/webm'}));
    link.href=clipUrl;link.download='Steel-Warden-'+Date.now()+'.webm';
    link.textContent='Сохранить клип WebM';link.style.color='#83ffe7';
    const close=document.createElement('button');close.textContent='×';close.onclick=clear;
    close.style.cssText='margin-left:12px;color:white;background:transparent;border:0;cursor:pointer';
    show('');bar.append(link,close);
   };
   rec.start(1000);session={rec,limit:setTimeout(stop,30000)};
   show('●  ЗАПИСЬ   /   K  ОСТАНОВИТЬ   /   30 с');
  }catch{
   stream?.getTracks().forEach(t=>t.stop());session=null;
   show('Браузер не поддерживает запись WebM');timer=setTimeout(clear,3500);
  }
 }
 window.addEventListener('keydown',e=>{
  if(e.code!=='KeyK'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||
    e.target.closest?.('input,textarea,[contenteditable=true]')||document.querySelector('dialog[open]'))return;
  if(!/Battle$/.test(document.body.dataset.tankiScene||''))return;
  if(session)stop();else if(!clipUrl)start();
 });
 window.addEventListener('tanki-scene',()=>{if(!/Battle$/.test(document.body.dataset.tankiScene||''))stop();});
})();

// Local, opt-in diagnostic. Unity reports actual game FPS. RAF deltas
// measure browser stalls independently of Unity's 30/60 frame limiter.
if(new URLSearchParams(location.search).get('perf')==='1'){
 const panel=document.createElement('output');
 panel.style.cssText='position:fixed;bottom:1px;left:50%;transform:translateX(-50%);background:#071b27ed;color:#94f9db;font:11px monospace;z-index:9999;padding:3px 6px;white-space:nowrap;pointer-events:none';
 document.body.append(panel);
 let last=0,updated=0;
 const samples=[];
 function reset(){last=0;samples.length=0;panel.hidden=true}
 document.addEventListener('visibilitychange',reset);
 window.addEventListener('tanki-scene',reset);
 function collect(time){
  const stats=window.wardenMetrics;
  if(!document.hidden&&stats?.fps>0){
   if(last&&time>last){samples.push(time-last);if(samples.length>180)samples.shift()}
   if(time-updated>=1200&&samples.length){
    updated=time;
    const sorted=samples.slice().sort((a,b)=>a-b);
    const p95=sorted[Math.ceil(.95*sorted.length)-1];
    const c=document.getElementById('unity-canvas');
    panel.hidden=false;
    panel.textContent=stats.fps.toFixed(1)+' FPS · RAF p95 '+Math.round(p95)+' ms · '+c.width+'×'+c.height+' · Unity '+Math.round(stats.allocatedMiB)+' MiB';
   }
   last=time;
  }
  requestAnimationFrame(collect);
 }
 reset();requestAnimationFrame(collect);
}
