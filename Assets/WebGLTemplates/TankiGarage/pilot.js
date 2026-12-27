(()=>{
 'use strict';
 const tr=(ru,en)=>document.documentElement.lang==='en'?en:ru;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(label,action)=>{const b=el('button',label);b.type='button';b.onclick=action;return b;};
 const canvas=()=>document.getElementById('unity-canvas');
 const economical=(navigator.deviceMemory>0&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=4);
 // Keep the user's saved frame cap. New touch profiles use the fast
 // preset, including phones that expose an unknown deviceMemory.
 const handheld=matchMedia('(pointer:coarse)').matches;
 const light=handheld||economical;
 const defaults={keys:['KeyW','KeyS','KeyA','KeyD','Space','Digit1','Digit2','Digit3','Digit4','KeyP'],
  sensitivity:100,dead:18,scale:100,touch:handheld,left:false,invert:false,
  signals:true,reverseTurn:false,precision:45,diagnostics:true,centerDot:false,flash:100,motion:100,text:100,fps:handheld?60:economical?30:60,focus:false,thermal:false,night:false,adaptive:true,shadows:light?0:1,range:light?140:180,low:light};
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
  const labelPair={drive:['Движение','Drive'],aim:['Прицел','Aim'],shoot:['Огонь','Fire']}[cls];
  if(labelPair)b.setAttribute('aria-label',tr(...labelPair));
  b.onpointerdown=e=>{e.preventDefault();if(id!==null)return;id=e.pointerId;b.setPointerCapture(id);canvas()?.focus();move(e,b);};
  b.onpointermove=e=>{if(id===e.pointerId)move(e,b);};
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{if(id===e.pointerId){id=null;b.style.removeProperty('--stick-x');b.style.removeProperty('--stick-y');end();}};
 }
 const axis=(n,dead=pref.dead/100)=>Math.abs(n)<dead?0:Math.sign(n)*Math.min(1,(Math.abs(n)-dead)/(1-dead));
 function stick(e,b){
  const r=b.getBoundingClientRect();
  const x=axis((e.clientX-r.left)*2/r.width-1),y=axis(1-(e.clientY-r.top)*2/r.height);
  const scale=72/Math.max(1,Math.hypot(x,y));
  b.style.setProperty('--stick-x',Math.round(scale*x)+'%');
  b.style.setProperty('--stick-y',Math.round(-scale*y)+'%');
  return [x,y];
 }
 pad('↕ ↔','drive',(e,b)=>{[touch.turn,touch.drive]=stick(e,b);},()=>{touch.drive=touch.turn=0;});
 pad('◎','aim',(e,b)=>{[touch.x,touch.y]=stick(e,b);touch.aim=true;},()=>{});
 pad('✦','shoot',()=>touch.fire=true,()=>touch.fire=false);
 for(let i=0;i<4;i++)pad(String(i+1),'mod mod'+i,()=>tapped|=1<<i,()=>{});
 // Instruments stay at screen resolution regardless of the 3D render scale.
 const cockpit=el('section',null,'sw-instruments');
 cockpit.hidden=true;
 cockpit.innerHTML='<div class="sw-task"><b></b><span></span></div><time></time>'+
  '<div class="sw-hull"><b></b><span></span><i></i><i></i></div>'+
  '<div class="sw-reload"><b></b><span></span><i></i></div><div class="sw-slots"></div>';
 document.body.append(cockpit);
 const [objective,timer,hpBox,ammoBox,slots]=cockpit.children;
 const slotNames=[
  ['Мина-паук','Spider'],['Маскировка','Stealth'],['Неуязвимость','Immunity'],['Ремонт','Repair'],
  ['Щит','Shield'],['Турбо','Turbo'],['Броня','Armor'],['Урон','Damage'],['Мина','Mine'],
  ['Радар','Radar'],['ЭМИ','EMP'],['Барьер','Barrier'],['Турель','Turret'],['Магазин','Magazine'],
  ['Ловушка','Trap'],['Стабилизатор','Stabilizer'],['Композит','Composite']
 ];
 const moduleMarks=[
  'M7 9 3 5m14 4 4-4M6 12H2m16 0h4M7 16l-4 4m14-4 4 4M8 8h8l2 6-6 5-6-5Z',
  'M3 3l18 18M9 6Q17 3 22 12l-3 4M5 8l-3 4q5 8 14 6m-6-8 4 4',
  'M5 10V5l7-3 7 3v8q0 5-7 9l-7-6Zm4 2 2 2 4-5',
  'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  'M3 6l9-4 9 4-2 10-7 6-7-6ZM12 5v13',
  'M4 5l7 7-7 7m9-14 7 7-7 7',
  'M12 3 2 8l10 5 10-5ZM3 13l9 4 9-4M4 18l8 4 8-4',
  'M8 13 16 4l5-1-1 5-9 8ZM5 12l7 7m-4-4-5 5m-1-2 3 3',
  'M3 17h18M6 14a6 6 0 0 1 12 0M7 7 5 4m12 3 2-3m-7 1V2',
  'M20 9a9 9 0 1 1-5-5M12 12l9-9M15 15a4 4 0 1 1-6-6',
  'M14 2 5 14h6l-1 8 9-12h-6Z',
  'M3 5h18v10H3ZM6 16v5m12-5v5M4 12l6-6m0 8 7-8m-1 8 4-4',
  'M5 18h14l2 3H3ZM9 14l-3-4 3-4h6l3 4-3 4ZM15 7l6-4',
  'M4 18V8l2-4 2 4v10Zm6 0V8l2-4 2 4v10Zm6 0V8l2-4 2 4v10ZM3 21h18',
  'M3 6v13h18V6l-4 7-5-9-5 9Z',
  'M6 3H3v4m15-4h3v4M6 21H3v-4m15 4h3v-4M2 12h6m8 0h6M12 8l4 4-4 4-4-4Z',
  'M4 7l8-5 8 5v10l-8 5-8-5Zm0 0 8 5 8-5m-8 5v9'
 ];
 function mark(node,id){
  if(node.dataset.module===String(id))return;
  node.dataset.module=id;
  const path=moduleMarks[id];
  if(!path){node.style.removeProperty('--sw-mark');return;}
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path stroke="black" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" fill="none" d="'+path+'"/></svg>';
  node.style.setProperty('--sw-mark','url("data:image/svg+xml,'+encodeURIComponent(svg)+'")');
 }
 const actionPads=Array.from(overlay.querySelectorAll('.mod'));
 let skins38=[];
 const moduleDials=actionPads.map((pad,i)=>{
  const entry=el('div');entry.append(el('kbd'),el('span'),el('b'));slots.append(entry);
  return [pad,entry];
 });
 function write(node,value){if(node.textContent!==value)node.textContent=value;}
 function level(node,n,limit){
  const percent=Math.min(100,Math.max(0,Math.round(100*n/Math.max(1,limit))))+'%';
  if(node.style.getPropertyValue('--level')!==percent)node.style.setProperty('--level',percent);
 }
 let captureTask='',sector38='',pilot38='';
 const pointer38=el('i');pointer38.hidden=true;pointer38.className='target38';
 pointer38.setAttribute('aria-hidden','true');objective.append(pointer38);
 // Read existing match snapshots. The server remains authoritative for
 // scoring, carrier location, reset deadlines and the visibility of tanks.
 const sectorsRu=['Литейный цех','Северный док','Янтарный карьер','Нулевая орбита'];
 const sectorsEn=['Foundry','North Dock','Amber Quarry','Zero Orbit'];
 function navigateTo(me,pos,label){
  if(!Number.isFinite(pos?.x)||!Number.isFinite(pos?.z)||!Number.isFinite(me.aim)||
     !Number.isFinite(me.x)||!Number.isFinite(me.z)){
   if(!pointer38.hidden)pointer38.hidden=true;
   return label;
  }
  const x=pos.x-me.x,z=pos.z-me.z;
  const distance=Math.round(Math.hypot(x,z));
  if(distance){
   const angle=Math.round((Math.atan2(x,z)-me.aim)*18/Math.PI)*10;
   if(angle!==pointer38.angle){pointer38.angle=angle;pointer38.style.transform='rotate('+angle+'deg)';}
   if(pointer38.hidden)pointer38.hidden=false;
  }else if(!pointer38.hidden)pointer38.hidden=true;
  return label+' · '+distance+tr(' м',' m');
 }
 function task38(p,me){
  const c=p.cup;
  sector38='';
  if(!c||c.operation||p.scores?.length!==2||observer||!me||me.hp<=0||p.finished||
     p.warming||p.started===false||!(me.team===0||me.team===1)){
   if(!pointer38.hidden)pointer38.hidden=true;
   return '';
  }
  const score=p.scores[0]+' – '+p.scores[1];
  sector38=(c.atlas===8?tr(sectorsRu,sectorsEn)[c.sector||0]:tr('Флаги','CTF'))+'   '+score;
  const team=me.team,home=c.flags?.[team],foe=c.flags?.[1-team];
  if(c.sport===1&&c.ball){
   const mine=c.ball.bearer===me.id;
   const ally=p.players.find(a=>a.id===c.ball.bearer);
   return navigateTo(me,mine?foe?.home:c.ball.pos,mine?tr('К воротам','Score'):ally?.team===team?tr('Прикройте','Escort'):tr('Мяч','Ball'));
  }
  if(c.sport===2&&c.zone){
   const pct=Math.round(Math.abs(c.progress||0)*100);
   return navigateTo(me,c.zone,(c.contested?tr('Спор','Contested'):c.owner===team?tr('Держите','Hold'):tr('Захват','Capture'))+' '+pct+'%');
  }
  if(c.sport===3&&c.champions){
   const rival=p.players.find(a=>a.id===c.champions[1-team]);
   if(!rival)pointer38.hidden=true;
   return navigateTo(me,rival,c.champions[team]===me.id?tr('Вы лидер','Lead'):tr('К лидеру','Hunt'));
  }
  if(c.sport||!home||!foe){pointer38.hidden=true;return c.title||'';}
  const carrying=foe.bearer===me.id;
  if(home.bearer||home.reset>0){
   if(carrying)sector38=tr('Сдача закрыта','Base locked')+'   '+score;
   return navigateTo(me,home.pos,home.bearer?tr('Перехват','Intercept'):
    tr('Верните ','Return ')+Math.ceil(home.reset)+tr('с','s'));
  }
  if(carrying)return navigateTo(me,home.home,tr('На базу','Home'));
  if(foe.bearer)return navigateTo(me,foe.pos,tr('Прикройте','Escort'));
  return navigateTo(me,foe.pos,foe.reset>0?tr('Подберите','Recover'):tr('За флагом','Get flag'));
 }
 function hideDials(){
  if(cockpit.hidden)return;
  cockpit.hidden=true;
  for(const [pad,tile] of moduleDials){
   tile.lastValue=undefined;
   pad.classList.remove('recharging','boosted');delete pad.dataset.status;
   pad.removeAttribute('aria-label');
  }
 }
 window.addEventListener('tanki-scene',()=>{captureTask=sector38='';pointer38.hidden=true;hideDials();});
 window.wardenDials=(on,hp,max,shield,cap,reload,weapon,state,map,task,time,modules)=>{
  if(!on){hideDials();return;}
  if(cockpit.hidden)cockpit.hidden=false;
  cockpit.classList.toggle('touch',pref.touch);
  cockpit.classList.toggle('critical',hp<max*.27);
  if(objective.hidden!==(on===2))objective.hidden=on===2;
  write(objective.children[0],sector38||map);write(objective.children[1],captureTask||task);write(timer,time);
  write(hpBox.children[0],tr('Броня ','Armor ')+hp+' / '+max);
  write(hpBox.children[1],tr('Щит ','Shield ')+shield);
  level(hpBox.children[2],hp,max);level(hpBox.children[3],shield,cap);
  write(ammoBox.children[0],weapon);write(ammoBox.children[1],state);level(ammoBox.lastChild,reload,100);
  modules.forEach((value,i)=>{
   const [pad,tile]=moduleDials[i],id=value>>9,seconds=value&255,active=value>=0&&!!(value&256);
   const key=pref.keys[5+i],locale=document.documentElement.lang;
   if(tile.lastValue===value&&tile.lastKey===key&&tile.lastLocale===locale)return;
   const old=tile.lastValue;
   if(pref.signals&&old>=0&&value>=0&&(old>>9)===id&&(old&511)&&!(value&511)&&
      pref.flash>0&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const target=pref.touch?pad:tile;
    target.animate?.([{boxShadow:'inset 0 0 0 3px rgba(100,242,208,'+(pref.flash/100)+')'},
     {boxShadow:'inset 0 0 0 0 transparent'}],{duration:460,easing:'ease-out'});
   }
   tile.lastValue=value;tile.lastKey=key;tile.lastLocale=locale;
   const name=tr(...(slotNames[id]||['—','—']));
   const status=seconds?seconds+tr('с','s'):'';
   tile.hidden=value<0;
   for(const node of [pad,tile]){
    mark(node,value<0?-1:id);
    const swatch=value>=0&&skins38[id];
    node.toggleAttribute('data-finish',!!swatch);
    if(swatch){node.style.setProperty('--finish38',swatch[0]);node.style.setProperty('--band38',swatch[1]);}
    node.classList.toggle('boosted',active);
    node.classList.toggle('recharging',value>=0&&!active&&!!seconds);
   }
   if(pad.dataset.status!==status)pad.dataset.status=status;
   pad.setAttribute('aria-label',name+' '+status);
   write(tile.children[0],pref.keys[5+i].replace(/^(Digit|Key|Numpad)/,''));
   write(tile.children[1],name);write(tile.children[2],status);
  });
 };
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
 // Avoid transient arrays and closures in the Unity input poll. The public
 // read() result remains an independent 18-number snapshot for callers.
 const padActions=[0,1,2,3,9],idleAxes=[];
 const down=(n,key)=>Number(held.has(pref.keys[n])||held.has(key));
 function read(){
  const pad=active()?gamepad():null,a=pad?.axes||idleAxes,buttons=pad?.buttons;
  let bits=0;
  if(buttons)for(let i=0;i<padActions.length;i++){
   if(buttons[padActions[i]]?.pressed)bits|=1<<i;
  }
  const clicks=(bits&~gamepadButtons)|tapped;gamepadButtons=bits;tapped=0;
  const x=axis(a[2]||0),y=axis(-(a[3]||0));
  if(x||y){touch.aim=true;touch.x=x;touch.y=y;}
  const precision=held.has('ShiftLeft')||held.has('ShiftRight')||buttons?.[6]?.pressed;
  const speed=precision?Math.min(80,Math.max(20,Number(pref.precision)||45))/100:1;
  const drive=speed*(down(0,'ArrowUp')-down(1,'ArrowDown')||touch.drive||axis(-(a[1]||0)));
  const turn=speed*(down(3,'ArrowRight')-down(2,'ArrowLeft')||touch.turn||axis(a[0]||0));
  return [drive,pref.reverseTurn&&drive<0&&turn?-turn:turn,
   Number(held.has(pref.keys[4])||touch.fire||!!buttons?.[7]?.pressed),clicks|(pref.focus?64:0)|(pref.centerDot?128:0)|(pref.thermal?256:0)|(pref.night?512:0),Number(touch.aim),touch.x,touch.y,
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
   body.append(debrief());
   body.append(el('p',tr('Shift + K — снимок PNG  ·  K — запись до 30 с','Shift + K for a PNG  ·  K for a clip up to 30 s')));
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
    [tr('Мобильный 60','Mobile 60'),0,140,60,true,true],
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
   setting('signals',tr('Серии и готовность модулей','Streaks and module cues'));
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
 let menuKind,menuMatch,menuStep,menuDrill,menuLanguage,observer=false;
 const isLocalTank=t=>t.id===pilot38;
 const send=data=>{
  if(window.tankiArena?.readyState===1)window.tankiArena.send(JSON.stringify(data));
  radial.open=false;canvas()?.focus();
 };
 function commands(p){
  const kind=p.finished&&p.captureLog?.length?'log':p.finished||observer?'':p.trainingStep>=0?'training':p.teamBattle&&p.points?.length?'team':'';
  const language=document.documentElement.lang;
  if(kind===menuKind&&p.match===menuMatch&&p.trainingStep===menuStep&&p.drill===menuDrill&&language===menuLanguage)return;
  menuKind=kind;menuMatch=p.match;menuStep=p.trainingStep;menuDrill=p.drill;menuLanguage=language;
  radial.hidden=!kind;tools.replaceChildren();radial.open=false;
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
 window.addEventListener('tanki-scene',()=>{radial.hidden=true;menuKind=undefined;alert.hidden=true;net.hidden=true;window.wardenMetrics=null;});


 // Personal debrief. Only final counters are kept on this device. Never
 // write back to the match, inventory, league or account services.
 let run=null;
 const numberOf=n=>Number.isSafeInteger(n)&&n>=0?n:0;
 const journalKey=()=> 'warden.debrief.1.'+(window.wardenProfile?.id||'local');
 function pastGames(){
  try{
   const list=JSON.parse(localStorage.getItem(journalKey())||'[]');
   if(Array.isArray(list))return list.filter(g=>typeof g?.match==='string'&&
    [g.at,g.k,g.d,g.a,g.c,g.best].every(n=>Number.isSafeInteger(n)&&n>=0)&&g.at<=8640000000000000).slice(0,8);
  }catch{}
  return [];
 }
 function ratio(g){return ((g.k+g.a)/Math.max(1,g.d)).toFixed(2);}
 function roundStats(p,me){
  if(!me||observer||!p.match||p.warming||(!p.started&&!p.finished))return;
  const k=numberOf(me.kills),d=numberOf(me.deaths),a=numberOf(me.assists),c=numberOf(me.captures);
  if(!run||run.match!==p.match||run.me!==me.id||run.k>k||run.d>d){
   run={match:p.match,me:me.id,k,d,chain:0,best:0,saved:false};
  }
  if(run.saved)return;
  if(d!==run.d||me.hp<=0)run.chain=0;
  else if(k>run.k){
   run.chain+=k-run.k;
   run.best=Math.max(run.best,run.chain);
   if(pref.signals&&!p.finished&&run.chain>=2&&alert.hidden)
    announce(tr('Серия · ','Streak · ')+run.chain);
  }
  run.k=k;run.d=d;
  if(!p.finished)return;
  run.saved=true;
  const row={match:p.match,at:Date.now(),k,d,a,c,best:run.best};
  const list=pastGames();
  if(list.some(g=>g.match===p.match))return;
  advanceGoals(row);
  try{localStorage.setItem(journalKey(),JSON.stringify([row,...list].slice(0,8)));}catch{}
 }
 // Take the best single-round value for each objective. Retransmission
 // and reconnect cannot award duplicate credit. No ranked rewards.
 const dailyKey=()=>journalKey()+'.goals';
 const dayAt=time=>new Date(time).toISOString().slice(0,10);
 function today(time){
  const day=dayAt(time);
  try{
   const item=JSON.parse(localStorage.getItem(dailyKey()));
   if(item?.day===day)return {day,k:numberOf(item.k),a:numberOf(item.a),c:numberOf(item.c)};
  }catch{}
  return {day,k:0,a:0,c:0};
 }
 function advanceGoals(game){
  const best=today(game.at);
  for(const field of ['k','a','c'])best[field]=Math.max(best[field],game[field]);
  try{localStorage.setItem(dailyKey(),JSON.stringify(best));}catch{}
 }
 function missionCard(){
  const scores=today(Date.now()),card=el('section',null,'pilot-goals');
  const tasks=[
   ['k',3,tr('Уничтожить три машины','Destroy three vehicles')],
   ['a',2,tr('Дважды помочь союзникам','Assist twice')],
   ['c',1,tr('Выполнить захват','Score a capture')]
  ];
  const count=tasks.filter(([key,limit])=>scores[key]>=limit).length;
  card.append(el('b',tr('Задачи дня','Daily goals')+'   ·   '+count+' / 3'),
   el('small',tr('Каждая цель за один бой. Обновление в 00:00 UTC. Личный зачёт без наград.',
   'Each goal in a single match. Resets at 00:00 UTC. Personal goals without rewards.')));
  for(const [key,limit,label] of tasks){
   const value=Math.min(scores[key],limit),line=el('div'),meter=el('progress');
   meter.max=limit;meter.value=value;meter.setAttribute('aria-label',label);
   line.append(el('span',label),el('strong',value===limit?'✓':value+' / '+limit),meter);
   card.append(line);
  }
  return card;
 }
 function debrief(){
  const details=el('details',null,'pilot-debrief'),games=pastGames();
  const head=el('summary',tr('Журнал и задачи дня','Battle log & goals')+(games.length?'   ·   KDA '+ratio(games[0]):''));
  details.append(head,missionCard());
  details.append(el('p',tr('8 последних боёв на этом устройстве. KDA — сумма уничтожений и помощи, делённая на число потерь (минимум 1).','Last 8 battles on this device. KDA is kills plus assists divided by deaths, with a minimum divisor of 1.')));
  if(!games.length)details.append(el('p',tr('Завершите первый бой.','Finish a battle to start your log.')));
  for(const g of games){
   const card=el('article');
   card.append(el('b',new Date(g.at).toLocaleString(tr('ru-RU','en-GB'),{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' · KDA '+ratio(g)),
    el('span',tr('Уничтожения / потери / помощь','Kills / deaths / assists')+'   '+g.k+' / '+g.d+' / '+g.a),
    el('span',tr('Захваты ','Captures ')+g.c+tr('   ·   Лучшая серия ','   ·   Best streak ')+g.best));
   details.append(card);
  }
  if(games.length)details.append(btn(tr('Очистить журнал и прогресс дня','Clear log and daily progress'),()=>{
   try{localStorage.removeItem(journalKey());localStorage.removeItem(dailyKey());details.replaceWith(debrief());}catch{}
  }));
  return details;
 }
 function packet(p){
  window.wardenSkills38?.packet(p);
  const now=performance.now();
  if(p.type==='signal')announce(p.name+' · '+({attack:tr('Атака','Attack'),defend:tr('Защита','Defend'),help:tr('Помощь','Help')}[p.kind])+' '+('ABC'[p.point]));
  if(p.type==='notice')announce(p.message);
  if(p.type==='welcome'){pilot38=p.id;observer=!!p.observer;previous=jitter=rtt=last=0;window.wardenLastMap=p.map;}
  if(p.type==='pong')rtt=Math.round(now-p.sent);
  if(p.type!=='state')return;
  const me=observer?null:p.players?.find(isLocalTank);
  captureTask=task38(p,me);
  roundStats(p,me);
  commands(p);
  if(previous&&now-previous<1000)jitter=.9*jitter+.1*Math.abs(now-previous-50);
  previous=now;
  if(!pref.diagnostics){net.hidden=true;return;}
  if(!last||now-last>=500){
   net.hidden=false;last=now;
   const fps=Math.round(window.wardenMetrics?.fps||0);
   if(typeof guestPilot!=='undefined'){
    net.hidden=!fps||new URLSearchParams(location.search).get('perf')==='1';
    net.textContent=fps+' FPS';
    net.classList.toggle('unstable',fps>0&&fps<pref.fps*.75);
    net.title=tr('Кадры в секунду','Frames per second');
    return;
   }
   net.textContent=(fps?fps+' FPS  ·  ':'')+'RTT '+(rtt||'—')+' ms  ±'+Math.round(jitter)+' · #'+p.tick;
   net.classList.toggle('unstable',rtt>=180||jitter>=55||fps>0&&fps<pref.fps*.75);
   net.title=tr('Кадры в секунду, задержка и разброс интервалов','Frame rate, round trip and jitter');
  }
 }
 window.wardenPilot={debrief,moduleNames:slotNames,skins(pairs){
  skins38=pairs;
  for(const [,tile] of moduleDials)tile.lastValue=undefined;
 },focus(enabled){
  pref.focus=enabled;
  try{localStorage.setItem('warden.pilot.3',JSON.stringify(pref));}catch{}
 },read,open,keyNames,packet,pref};
})();
// Opt-in recording of the game canvas only. No microphone or screen permissions.
(()=>{
 'use strict';
 let session=null,clipUrl='',timer;
 const bar=document.createElement('div');
 // Canvas-only capture. Wait for a newly presented frame so that a
 // WebGL buffer cleared after compositing cannot turn into a black PNG.
 const ru=()=>document.documentElement.lang!=='en';
 const barText=(a,b)=>ru()?a:b;
 const optics=document.querySelector('.pilot-optics');
 let snapshot=null;
 const camera=document.createElement('button');
 camera.type='button';camera.className='pilot-camera';
 camera.setAttribute('aria-label',barText('Снимок боя','Take screenshot'));
 camera.innerHTML='<svg width="22" height="20" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 5h5l2-3h6l2 3h5v13H2z"/><circle cx="12" cy="11" r="4"/></svg>';
 camera.onclick=()=>{photo();document.getElementById('unity-canvas')?.focus();};
 optics?.append(camera);
 function photo(){
  if(session||clipUrl||snapshot||!/Battle$/.test(document.body.dataset.tankiScene||''))return;
  const video=document.createElement('video');
  const ticket={video};snapshot=ticket;camera.disabled=true;
  function release(){
   clearTimeout(ticket.timeout);
   video.onloadeddata=video.onerror=null;
   video.srcObject?.getTracks().forEach(track=>track.stop());
   video.srcObject=null;
   camera.disabled=false;snapshot=null;
  }
  function failed(){
   if(snapshot!==ticket)return;
   release();show(barText('Снимок недоступен в этом браузере','Screenshot unavailable in this browser'));
   timer=setTimeout(clear,2800);
  }
  ticket.cancel=release;
  try{
   video.muted=true;video.playsInline=true;
   video.srcObject=document.getElementById('unity-canvas').captureStream(12);
   video.onerror=failed;
   ticket.timeout=setTimeout(failed,4000);
   video.onloadeddata=()=>{
    if(snapshot!==ticket)return;
    try{
     const frame=document.createElement('canvas');
     frame.width=video.videoWidth;frame.height=video.videoHeight;
     if(!frame.width||!frame.height)return failed();
     frame.getContext('2d').drawImage(video,0,0);
     video.srcObject.getTracks().forEach(track=>track.stop());
     frame.toBlob(blob=>{
      if(snapshot!==ticket)return;
      if(!blob)return failed();
      release();
      const link=document.createElement('a');
      clipUrl=URL.createObjectURL(blob);
      link.href=clipUrl;link.download='Steel-Warden-'+Date.now()+'.png';
      link.textContent=barText('Сохранить снимок PNG','Save PNG');link.style.color='#83ffe7';
      const dismiss=document.createElement('button');dismiss.type='button';
      dismiss.textContent='×';dismiss.setAttribute('aria-label',barText('Закрыть','Close'));
      dismiss.onclick=clear;dismiss.style.cssText='margin-left:12px;min-width:40px;min-height:38px';
      show('');bar.append(link,dismiss);
     },'image/png');
    }catch{failed();}
   };
   video.play().catch(failed);
  }catch{failed();}
 }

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
  if(e.shiftKey){photo();return;}
  if(session)stop();else if(!clipUrl&&!snapshot)start();
 });
 window.addEventListener('tanki-scene',()=>{
  snapshot?.cancel();
  if(!/Battle$/.test(document.body.dataset.tankiScene||''))stop();
 });
 window.addEventListener('pagehide',()=>{snapshot?.cancel();stop();clear();});
})();

// Local, opt-in diagnostic. Unity reports actual game FPS. RAF deltas
// measure browser stalls independently of Unity's 30/60 frame limiter.
if(new URLSearchParams(location.search).get('perf')==='1'){
 const panel=document.createElement('output');
 panel.style.cssText='position:fixed;top:23%;left:50%;transform:translateX(-50%);background:#071b27ed;color:#94f9db;font:clamp(8px,1.3vw,11px) monospace;z-index:9999;padding:3px 6px;text-align:center;max-width:90vw;width:max-content;pointer-events:none';
 document.body.append(panel);
 // Count actual Unity polls, independent of the display refresh rate. Do not
 // include background tabs or menus. No telemetry is sent off this device.
 const pilot=window.wardenPilot,read=pilot.read,dials=document.querySelector('.sw-instruments');
 let last=0,updated=0,start=0,frames=0,mean=0;
 const samples=[];
 function reset(){start=frames=mean=last=updated=0;samples.length=0;panel.hidden=true}
 pilot.read=function(){
  const axes=read.call(this),now=performance.now();
  if(!window.wardenMetrics?.fps||document.hidden||dials?.hidden||!document.body.dataset.tankiScene?.endsWith('Battle')){
   if(start)reset();
   return axes;
  }
  if(!start)start=now;
  else frames++;
  if(now-start>=15000){
   mean=1000*frames/(now-start);
   start=now;frames=0;
  }
  return axes;
 };
 document.addEventListener('visibilitychange',reset);
 window.addEventListener('blur',reset);
 window.addEventListener('tanki-scene',reset);
 function collect(time){
  const stats=window.wardenMetrics;
  if(!document.hidden&&!dials?.hidden&&stats?.fps>0){
   if(last&&time>last){samples.push(time-last);if(samples.length>180)samples.shift()}
   if(time-updated>=1200&&samples.length){
    updated=time;
    const sorted=samples.slice().sort((a,b)=>a-b);
    const p95=sorted[Math.ceil(.95*sorted.length)-1];
    const c=document.getElementById('unity-canvas');
    panel.hidden=false;
    const avg=mean?' · 15 s '+mean.toFixed(1)+' FPS':'';
    panel.textContent=stats.fps.toFixed(1)+' FPS'+avg+' · RAF p95 '+Math.round(p95)+' ms · '+c.width+'×'+c.height+' · Unity '+Math.round(stats.allocatedMiB)+' MiB';
   }
   last=time;
  }
  requestAnimationFrame(collect);
 }
 reset();requestAnimationFrame(collect);
}
