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
  signals:true,reverseTurn:false,precision:45,diagnostics:true,centerDot:false,flash:100,motion:100,text:100,fps:handheld?60:economical?30:60,focus:false,thermal:false,night:false,adaptive:true,shadows:light?0:1,range:light?140:180,low:light,cinema:light?0:1};
 const labels=()=>[tr('Вперёд','Forward'),tr('Назад','Reverse'),tr('Влево','Left'),tr('Вправо','Right'),tr('Выстрел','Fire'),'1','2','3','4',tr('Меню','Menu')];
 const load=()=>{try{return JSON.parse(localStorage.getItem('warden.pilot.3'))||{};}catch{return {};}};
 const pref={...defaults,...load()};
 // Older or damaged storage must never send NaN into Unity's input buffer.
 for(const k of Object.keys(defaults))if(typeof pref[k]!==typeof defaults[k])pref[k]=defaults[k];
 if(!Array.isArray(pref.keys)||pref.keys.length!==defaults.keys.length||
    new Set(pref.keys).size!==defaults.keys.length||
    !pref.keys.every(k=>typeof k==='string'&&/^(Key[A-Z]|Digit[0-9]|Space|Numpad[0-9])$/.test(k)))pref.keys=defaults.keys.slice();
 for(const [k,min,max] of [['sensitivity',50,160],['dead',5,45],['scale',70,140],['precision',20,80],
     ['flash',0,100],['motion',0,100],['text',90,120],['shadows',0,2],['range',130,440],['cinema',0,2]]){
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
 // One palette per climate. Only the game buffer is graded, never the DOM controls.
 const views39={
  StationBattle:["Северная станция","North Station","rail"],
  AuroraBattle:["Радар «Аврора»","Aurora Array","frost"],
  GlacierBattle:["Ледовая переправа","Glacier Crossing","frost"],
  BreakwaterBattle:["Ледовый порт","Ice Harbor","frost"],
  MesaBattle:["Медный каньон","Copper Canyon","dune"],
  SandboxBattle:["Sandbox","Sandbox","day"],
  FoundryBattle:["Литейная","Foundry","forge"],
  PolarBattle:["Полярная база","Polar Base","frost"],
  RuinsBattle:["Мёртвый город","Dead City","dune"],
  ForestBattle:["Лесной рубеж","Forest Line","forest"],
  VolcanoBattle:["Вулкан","Volcano","forge"],
  PortBattle:["Порт","Port","river"],
  HeliosBattle:["Гелиос","Helios","dune"],
  LockBattle:["Шлюз","Lock","river"],
  PripyatBattle:["Припять","Pripyat","forest"],
  ChernobylBattle:["Чернобыль","Chernobyl","forest"],
  NeonBattle:["Неоновый мегаполис","Neon Metropolis","urban"],
  QuarryBattle:["Карьер","Quarry","dune"],
  Atlas1:["Atlas · Песчаный рубеж","Atlas · Sand Line","dune"],
  Atlas2:["Atlas · Промзона","Atlas · Industrial Park","river"],
  Atlas3:["Atlas · Цитадель","Atlas · Citadel","day"],
  Atlas4:["Atlas · Арктика","Atlas · Arctic","frost"],
  Atlas5:["Atlas · Мегаполис","Atlas · Metropolis","urban"],
  Atlas6:["Atlas · Припять","Atlas · Pripyat","forest"],
  Atlas7:["Atlas · Вулкан","Atlas · Volcano","forge"],
  Sector0:["6×6 · Литейный цех","6×6 · Foundry","forge"],
  Sector1:["6×6 · Северный док","6×6 · North Dock","frost"],
  Sector2:["6×6 · Янтарный карьер","6×6 · Amber Quarry","dune"],
  Sector3:["6×6 · Нулевая орбита","6×6 · Zero Orbit","orbit"],
  Level1:["Полигон 1","Range 1","day"],
  Level2:["Полигон 2","Range 2","day"]
 };
 const looks39={
  rail:  ['contrast(1.105) saturate(1.13) brightness(1.025)','#62ccff30','#ffad5218','snow'],
  frost: ['contrast(1.085) saturate(1.09)','#65dfff26','#22568d22','snow'],
  urban: ['contrast(1.06) saturate(1.21) brightness(1.07)','#8d6aff25','#21cfff25','mist'],
  forge: ['contrast(1.085) saturate(1.15) brightness(1.04)','#5e539d20','#ff641727','ember'],
  dune:  ['contrast(1.09) saturate(1.07) sepia(.08)','#558ed422','#ffb44424','dust'],
  river: ['contrast(1.085) saturate(1.13)','#80eff522','#2d628d22','mist'],
  forest:['contrast(1.08) saturate(1.12) sepia(.05)','#d6ee8421','#16635c24','pollen'],
  day:   ['contrast(1.095) saturate(1.12)','#58b7ff20','#ffc46c1c','dust'],
  orbit: ['contrast(1.06) saturate(1.2) brightness(1.09)','#7354ed29','#51fdd71a','stars']
 };
 const reduced39=matchMedia('(prefers-reduced-motion: reduce)');
 const film39=el('div',null,'sw39-air sw39-live');
 film39.setAttribute('aria-hidden','true');film39.hidden=true;
 document.body.append(film39);
 // Sparse, seamless 224px tiles. One compositor animation, no polling loop or second WebGL context.
 const tiles39=new Map();
 function particles39(kind){
  if(tiles39.has(kind))return tiles39.get(kind);
  const [color,count,rise]={
   snow:['#e5f7ff',13,false],mist:['#a5e4ff',6,true],ember:['#ffb75d',8,true],
   dust:['#ffdf9b',8,true],pollen:['#fcffa6',7,true],stars:['#baeeff',9,false]
  }[kind];
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="224" height="224" fill="'+color+'">';
  for(let i=0;i<count;i++){
   const x=8+(i*71+i*i*13)%205,y=8+(i*117+i*i*7)%204,r=kind==='mist'?2:.7+(i%4)*.27;
   svg+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" opacity="'+(.25+(i%3)*.22)+'"/>';
   if(kind==='ember'||kind==='stars')svg+='<circle cx="'+x+'" cy="'+y+'" r="4" opacity=".1"/>';
  }
  const tile=['url("data:image/svg+xml,'+encodeURIComponent(svg+'</svg>')+'")',rise?'reverse':'normal',
   kind==='snow'?'5s':kind==='stars'?'32s':kind==='mist'?'20s':'12s'];
  tiles39.set(kind,tile);return tile;
 }
 function grade39(surface,air,key,tier,moving,night=false){
  if(!tier){
   surface.style.removeProperty('--sw39-grade');surface.removeAttribute('data-grade');
   air.hidden=true;air.removeAttribute('data-wind');return;
  }
  const [grade,sky,ground,kind]=looks39[views39[key][2]];
  surface.dataset.grade=key;
  surface.style.setProperty('--sw39-grade',night?'brightness(1.06) saturate(1.12)':grade);
  air.hidden=tier<2;
  if(air.hidden||!moving)air.removeAttribute('data-wind');
  if(air.hidden)return;
  air.style.setProperty('--zenith',sky);air.style.setProperty('--bounce',ground);
  if(moving){
   const [tile,flow,duration]=particles39(kind);
   air.style.setProperty('--motes',tile);air.style.setProperty('--flow',flow);
   air.style.setProperty('--period',duration);air.dataset.wind=kind;
  }
 }
 let scene39='',view39='',isNight39=false,running39=false,pressure39=0,slow39=0,fast39=0,last39;
 function apply39(){
  const active=running39&&!document.hidden&&view39&&!pref.thermal&&!pref.night;
  const tier=active?Math.max(0,pref.cinema-pressure39):0;
  grade39(canvas(),film39,view39,tier,!reduced39.matches&&pref.motion>0&&!pref.focus,isNight39);
 }
 function reset39(){
  pressure39=slow39=fast39=0;last39=window.wardenMetrics;
  apply39();
 }
 function sample39(on){
  const playing=!!on,stats=window.wardenMetrics;
  if(playing!==running39){running39=playing;apply39();}
  if(!playing||stats===last39||!stats||!pref.adaptive||!pref.cinema||document.hidden)return;
  last39=stats;
  const ratio=stats.fps/Math.min(60,pref.fps);
  if(!Number.isFinite(ratio)||ratio<=0)return;
  slow39=ratio<.84?slow39+1:0;fast39=ratio>=.96?fast39+1:0;
  if(slow39>=2||ratio<.55){
   const next=Math.min(pref.cinema,pressure39+(ratio<.55?2:1));slow39=0;
   if(next!==pressure39){pressure39=next;apply39();}
  }else if(fast39>=6&&pressure39){
   pressure39--;fast39=0;apply39();
  }
 }
 function match39(cup){
  if(!cup||!scene39)return;
  let key=scene39;
  if(scene39==='HeliosBattle'&&cup.atlas)key=cup.atlas===8?'Sector'+(cup.sector||0):'Atlas'+cup.atlas;
  const night=!!cup.night||cup.operation===4;
  if(!Object.hasOwn(views39,key)||view39===key&&isNight39===night)return;
  isNight39=night;view39=key;apply39();
 }
 window.addEventListener('tanki-scene',()=>{
  const key=(document.body.dataset.tankiScene||'').replace(/^Level ([12])$/,'Level$1');
  scene39=Object.hasOwn(views39,key)?key:'';
  view39=scene39;isNight39=false;
  // Legacy ranges have no WardenDials feed. Other maps wait for the first live HUD.
  running39=key==='Level1'||key==='Level2';
  reset39();
 });
 window.addEventListener('pilot-settings',reset39);
 document.addEventListener('visibilitychange',apply39);
 reduced39.addEventListener?.('change',apply39);
 function names39(){
  return [tr('Эко','Eco'),tr('Цвет','Color'),tr('Кино','Cinema')];
 }
 function controls39(current,change){
  const group=el('div',null,'sw39-options');
  group.setAttribute('role','group');group.setAttribute('aria-label',tr('Эффекты боя','Battle effects'));
  const paint=value=>Array.from(group.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===value)));
  names39().forEach((name,i)=>group.append(btn(name,()=>{paint(i);change(i);})));
  paint(current);return group;
 }
 function setTier39(value){
  pref.cinema=value;save();
  if(modal.open&&tab===2){
   body.querySelectorAll('.sw39-options button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===value)));
   body.querySelectorAll('.pilot-presets button').forEach(b=>b.refreshPreset());
  }
 }
 function preview39(initial){
  if(document.querySelector('.sw39-gallery'))return;
  const panel=el('dialog',null,'sw39-gallery'),top=el('header'),heading=el('h2',tr('Кинематографическая графика','Cinematic graphics'));
  const exit=btn('×',()=>panel.close());
  panel.setAttribute('aria-labelledby','sw39-title');heading.id='sw39-title';
  exit.setAttribute('aria-label',tr('Закрыть','Close'));
  const choose=el('select'),stage=el('div',null,'sw39-stage'),base=el('img'),effect=el('div',null,'sw39-effect');
  const photo=el('img'),air=el('div',null,'sw39-air'),line=el('span',null,'sw39-line');
  const before=el('b',tr('Исходный кадр','Original')),after=el('b'),split=el('input');
  const help=el('small',tr('Потяните разделитель, чтобы сравнить обработку кадра.','Drag the divider to compare the two looks.'));
  choose.setAttribute('aria-label',tr('Локация','Location'));
  for(const [key,[ru,en]] of Object.entries(views39))choose.add(new Option(tr(ru,en),key));
  choose.value=Object.hasOwn(views39,initial)?initial:'StationBattle';
  base.alt=photo.alt='';effect.setAttribute('aria-hidden','true');
  let tier=2;
  function paint(){
   after.textContent=names39()[tier];
   grade39(photo,air,choose.value,tier,!reduced39.matches&&pref.motion>0);
  }
  function show(){
   const url='media/fronts/'+choose.value+'.webp';
   base.src=photo.src=url;paint();
  }
  Object.assign(split,{type:'range',min:0,max:100,value:44});
  split.setAttribute('aria-label',tr('Доля исходного кадра','Original image share'));
  split.oninput=()=>stage.style.setProperty('--split',split.value+'%');
  split.oninput();choose.onchange=show;
  const controls=controls39(tier,value=>{tier=value;paint();});
  const apply=btn(tr('Применить в боях','Apply in battle'),()=>{setTier39(tier);panel.close();});
  apply.className='sw39-apply';
  const bottom=el('footer');bottom.append(controls,apply);
  top.append(heading,exit);effect.append(photo,air);stage.append(base,effect,line,before,after,split);
  panel.append(top,choose,stage,help,bottom);
  panel.onclose=()=>panel.remove();
  document.body.append(panel);show();panel.showModal();
 }
 function graphics39(){
  const box=el('div',null,'sw39-tools'),label=el('strong',tr('Эффекты боя','Battle effects'));
  const preview=btn(tr('Сравнить на карте','Compare on a map'),()=>preview39(view39));
  box.append(label,preview,controls39(pref.cinema,setTier39),
   el('small',tr('Эко отключает обработку. Цвет меняет палитру карты. Кино добавляет подсветку краёв и частицы. С оптикой эффекты отключены.',
    'Eco turns processing off. Color grades the scene. Cinema adds edge lighting and particles. Vision modes bypass these effects.')));
  body.append(box);
 }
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
 const padResets=[];
 function clear(){padResets.forEach(reset=>reset());held.clear();tapped=gamepadButtons=0;Object.assign(touch,{drive:0,turn:0,fire:false,aim:false});}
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
 // Stick geometry is stable during a drag until the viewport or controls change.
 let layoutEpoch=0;
 const invalidateSticks=()=>layoutEpoch++;
 window.addEventListener('resize',invalidateSticks);
 window.addEventListener('pilot-settings',invalidateSticks);
 window.addEventListener('tanki-scene',invalidateSticks);
 const axis=(n,dead=pref.dead/100)=>Math.abs(n)<dead?0:Math.sign(n)*Math.min(1,(Math.abs(n)-dead)/(1-dead));
 function pad(label,cls,move,end){
  const b=el('button',label,cls);overlay.append(b);
  let id=null,rect,epoch=-1,lastX,lastY;
  const stick=cls==='drive'||cls==='aim';
  function reset(){
   const previous=id;id=null;rect=lastX=lastY=undefined;
   if(previous!==null&&b.hasPointerCapture?.(previous))b.releasePointerCapture(previous);
   if(stick){b.style.removeProperty('--stick-x');b.style.removeProperty('--stick-y');}
   end();
  }
  padResets.push(reset);
  const labelPair={drive:['Движение','Drive'],aim:['Прицел','Aim'],shoot:['Огонь','Fire']}[cls];
  if(labelPair)b.setAttribute('aria-label',tr(...labelPair));
  function update(e){
   if(id!==e.pointerId)return;
   if(!rect||epoch!==layoutEpoch){rect=b.getBoundingClientRect();epoch=layoutEpoch;}
   if(!rect.width||!rect.height)return;
   const x=axis((e.clientX-rect.left)*2/rect.width-1),y=axis(1-(e.clientY-rect.top)*2/rect.height);
   move(x,y);
   const scale=72/Math.max(1,Math.hypot(x,y)),px=Math.round(scale*x),py=Math.round(-scale*y);
   if(px!==lastX){b.style.setProperty('--stick-x',px+'%');lastX=px;}
   if(py!==lastY){b.style.setProperty('--stick-y',py+'%');lastY=py;}
  }
  b.onpointerdown=e=>{
   e.preventDefault();if(id!==null)return;
   id=e.pointerId;b.setPointerCapture(id);canvas()?.focus();
   if(stick)update(e);else move();
  };
  if(stick)b.onpointermove=update;
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{
   if(id!==e.pointerId)return;
   reset();
  };
 }
 pad('↕ ↔','drive',(x,y)=>{touch.turn=x;touch.drive=y;},()=>{touch.drive=touch.turn=0;});
 pad('◎','aim',(x,y)=>{touch.x=x;touch.y=y;touch.aim=true;},()=>{});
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
   if(c.caravan && c.station){
    const s=c.station;
    sector38=tr('Ремонт','Repair')+' '+(s.pos.x<0?'W':'E')+(s.pos.z<0?'S':'N')+' · '+score;
    if(s.wait>0||me.hp<me.maxHP)return navigateTo(me,s.pos,s.wait>0?tr('Открытие через ','Opens in ')+Math.ceil(s.wait)+tr(' с',' s'):tr('Ремонт +35%','Repair +35%'));
   }
   if(c.caravan&&c.moveIn>0){
    sector38=tr('Караван','Caravan')+' '+(c.stage+1)+'   '+score;
    return navigateTo(me,c.nextZone,tr('Переезд ','Move in ')+Math.ceil(c.moveIn)+tr(' с',' s'));
   }
   const a=(team===0?c.blueInside:c.redInside)||0,b=(team===0?c.redInside:c.blueInside)||0;
   const side=Math.max(-1,Math.min(1,c.progress||0))*(team===0?-1:1);
   const phase=c.owner===team?tr('Оборона','Defend'):side<0?tr('Снять контроль','Neutralize'):tr('Закрепиться','Capture');
   const reason={wall:tr('Мешает стена','Sight blocked'),height:tr('Другой ярус','Wrong level'),air:tr('Приземлитесь','Land first')}[c.zoneBlock];
   const amount=Math.round((side<0?1+side:side)*100);
   sector38=(c.underAttack?'⚠ ':'')+(c.caravan?'◇'+c.stage+' ':'')+a+(c.contested?' ‖ ':a>b?' > ':a<b?' < ':' = ')+b+'   ·   '+score;
   return navigateTo(me,c.zone,reason||((c.contested?tr('Спор','Contested'):phase)+' '+amount+'%'));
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
  sample39(on);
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
    const values={shadows,range,fps,adaptive,low,cinema:low?0:shadows};
    const preset=btn(label,()=>{Object.assign(pref,values);save();render();});
    preset.refreshPreset=()=>preset.setAttribute('aria-pressed',String(Object.entries(values).every(([k,v])=>pref[k]===v)));
    preset.refreshPreset();
    presets.append(preset);
   }
   body.append(presets);graphics39();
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
     const trial=range=>{
      const target=window.tankiGarageTarget;
      if(!target||!window.unityInstance?.SendMessage||drive.disabled)return;
      drive.disabled=fire.disabled=true;
      const kit={hullA:hulls[0].value,gunA:guns[0].value,hullB:hulls[1].value,gunB:guns[1].value,...(range?{range:true}:{})};
      document.body.classList.toggle('range40',range);
      window.unityInstance.SendMessage(target,'OnTrial',JSON.stringify(kit));
      for(const d of document.querySelectorAll('dialog[open]'))d.close();
      canvas()?.focus();
     };
     const drive=btn(tr('Испытать A и B · без покупки','Drive A and B · no purchase'),()=>trial(false));
     const fire=btn(tr('Полигон · 30 с · две мишени','Firing range · 30 s · two targets'),()=>trial(true));
     fire.title=tr('В заезде нажмите L или «Читы» для свободного режима без зачёта A/B','In the range press L or Cheats for free drive without an A/B score');
     drive.className='pilot-trial';fire.className='pilot-range';stage.after(drive,fire);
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
 // Use only the positions delivered to this viewer. Retain the final 30 s in
 // memory, at four samples per second plus score and role changes.
 let replay40=null;
 // Compute every sample once in game time. Seeking backwards must also
 // rewind the camera hold and the set of intact cover objects.
 function chase40(c,me,prev,tick){
  if(!me||me.hp<=0||!Number.isFinite(me.x)||!Number.isFinite(me.z))return null;
  const walls=[];
  if(c.tiles)for(let k=0;k+7<c.tiles.length;k+=8){
   const [x,z,w,d,type,,,bit]=c.tiles.slice(k,k+8);
   if([1,2,8].includes(type)&&(bit<0||!(c.broken&(1<<bit))))walls.push({x,z,w,d});
  }
  for(const wall of c.walls||[]){
   if(wall.p&&wall.size)walls.push({x:wall.p.x,z:wall.p.z,w:wall.size.x,d:wall.size.z});
  }
  const last=prev?.chase,angle=me.aim||0;
  const continuous=last&&last.id===me.id&&last.warp===me.warp&&tick-prev.tick<=10&&
    Math.hypot(me.x-last.x,me.z-last.z)<15;
  let limit=10;
  // Clip a ray behind the turret against the recorded horizontal boxes.
  for(const wall of walls){
   let enter=0,leave=limit;
   for(const [offset,dir,size] of [[wall.x-me.x,-Math.sin(angle),wall.w],[wall.z-me.z,-Math.cos(angle),wall.d]]){
    const radius=size/2+.4;
    if(Math.abs(dir)<1e-6){if(Math.abs(offset)>radius)leave=-1;continue;}
    const a=(offset-radius)/dir,b=(offset+radius)/dir;
    enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b));
   }
   if(enter<=leave)limit=Math.max(2.5,enter);
  }
  const dt=continuous?(tick-prev.tick)/20:0;
  const hold=limit<10?tick+8:continuous?last.hold:0;
  const from=continuous?last.range:limit;
  const range=limit<from?Math.max(limit,from-20*dt):tick<hold?from:Math.min(limit,from+6*dt);
  return {id:me.id,warp:me.warp,x:me.x,z:me.z,range,hold,walls};
 }
 function sample40(p,me){
  if(replay40&&replay40.match!==p.match)replay40=null;
  const c=p.cup;
  if(!c||c.operation||p.scores?.length!==2||p.warming||p.started===false&&!p.finished||!Number.isFinite(p.tick))return;
  const r=replay40??={match:p.match,frames:[],labels:new Map(),breaks:new Set(),assisted:0};
  if(r.done)return;
  const prev=r.frames.at(-1);
  r.moments??=new Map();
  for(const e of c.events||[]){
   if(r.moments.has(e.id)||!['take','drop','return'].includes(e.kind))continue;
   r.moments.set(e.id,{...e,tick:p.tick-Math.round(e.age*20)});
  }
  for(const [key,e] of r.moments)if(e.tick<p.tick-600)r.moments.delete(key);
  if(prev&&p.tick<=prev.tick&&!p.finished)return;
  const score=p.scores.join(' – '),scored=prev&&score!==prev.score;
  if(me&&c.relayAssist>0&&r.assisted!==c.relayAssist){
   r.assisted=c.relayAssist;
   if(pref.signals)announce(tr('Доставка · ваша помощь засчитана','Delivery · assist credited'));
  }
  const leaders=c.champions||[],change=leaders.some((id,i)=>id!==prev?.leaders[i]);
  const live=(p.players||[]).filter(t=>t.hp>0&&Number.isFinite(t.x)&&Number.isFinite(t.z));
  if(prev){
   const visible=new Set(live.map(t=>t.id));
   for(const t of prev.units)if(!visible.has(t.id))r.breaks.add(t.id);
   if(!p.finished&&!scored&&!change&&prev.stage===c.stage&&p.tick-prev.tick<5)return;
  }
  const units=live.map(t=>{
   if(!r.labels.has(t.id))r.labels.set(t.id,r.labels.size+1);
   return {id:t.id,x:t.x,z:t.z,team:t.team,leader:leaders.includes(t.id),gap:r.breaks.has(t.id),warp:t.warp};
  });
  r.breaks.clear();
  const targets=(c.zone?[c.moveIn>0?c.nextZone:c.zone]:c.ball?[c.ball.pos]:(c.flags||[]).map(f=>f.pos))
   .filter(q=>Number.isFinite(q?.x)&&Number.isFinite(q?.z)).map(q=>({x:q.x,z:q.z}));
  const losses=c.sport===3&&(scored||!prev&&p.finished)?c.leaderLosses||[]:[];
  const assists=!!me&&c.relayAssist>0&&c.relayAssist!==prev?.assistScore;
  const event=losses.some(Boolean)||assists||scored;
  const frame={tick:p.tick,score,units,targets,chase:chase40(c,me,prev,p.tick),leaders:[...leaders],stage:c.stage,
   assistScore:c.relayAssist,event:event?{losses,old:c.lastLeaders||[],assists}:prev?.event};
  r.frames.push(frame);
  while(r.frames[0].tick<p.tick-600)r.frames.shift();
  r.done=!!p.finished;
  r.draw=r.done&&p.scores[0]===p.scores[1];
 }
 function replayPanel40(r){
  const box=el('section',null,'replay40'),map=el('canvas'),status=el('b'),event=el('output'),slider=el('input');
  const frames=r.frames,last=frames.length-1,ctx=map.getContext('2d');
  map.width=660;map.height=340;map.setAttribute('aria-label',tr('Траектории видимых танков','Visible tank paths'));
  slider.type='range';slider.min=0;slider.max=last;slider.value=last;
  slider.setAttribute('aria-label',tr('Момент боя','Replay position'));
  const label=id=>id&&r.labels.has(id)?'№'+r.labels.get(id):'–';
  const colors=['#68d6ff','#ff967e'];
  let extent=48,playing=false,timeout;
  for(const f of frames)for(const t of [...f.units,...f.targets])extent=Math.max(extent,Math.abs(t.x),Math.abs(t.z));
  let follow=false;
  const camera=btn(tr('За танком','Follow tank'),()=>{
   follow=!follow;camera.setAttribute('aria-pressed',String(follow));render();
  });
  function render(){
   const i=Number(slider.value),f=frames[i],e=f.event;
   const view=follow&&f.chase,span=view?12+view.range:extent;
   const x=t=>330+(t.x-(view?.x||0))*(view?145:300)/span,y=t=>170-(t.z-(view?.z||0))*145/span;
   camera.textContent=follow?tr('Обзор','Overview'):tr('За танком','Follow tank');
   status.textContent=(i===last&&r.draw?tr('Ничья · ','Draw · '):'')+f.score+'   /   '+((f.tick-frames[last].tick)/20).toFixed(2)+tr(' с',' s');
   const notes=[];
   if(view)notes.push(tr('Камера ','Camera ')+view.range.toFixed(1)+tr(' м',' m'));
   if(e?.losses.some(Boolean)){
    const lost=e.losses.map((yes,k)=>yes?label(e.old[k]):'').filter(Boolean);
    notes.push((lost.length===2?tr('Оба лидера выбыли ','Both leaders down '):tr('Выбыл лидер ','Leader down '))+lost.join(' + '));
   }
   if(f.leaders.length)notes.push(tr('Лидеры ','Leaders ')+f.leaders.map(label).join(' / '));
   if(e?.assists)notes.push(tr('Ваша помощь в доставке','Your delivery assist'));
   if(f.stage)notes.push(tr('Зона ','Zone ')+f.stage);
   event.textContent=notes.join(' · ')||tr('Маршруты за последние 3 с','Last 3 s of movement');
   ctx.fillStyle='#071826';ctx.fillRect(0,0,map.width,map.height);
   ctx.strokeStyle='#1e3d4c';ctx.lineWidth=1;
   for(let j=0;j<660;j+=40){ctx.beginPath();ctx.moveTo(j,0);ctx.lineTo(j,340);ctx.moveTo(0,j);ctx.lineTo(660,j);ctx.stroke();}
   if(view){
    ctx.fillStyle='#324f63';
    for(const w of view.walls){
     const dx=w.w*145/span,dz=w.d*145/span;
     ctx.fillRect(x(w)-dx/2,y(w)-dz/2,dx,dz);
    }
   }
   ctx.strokeStyle='#ffd477';ctx.lineWidth=4;
   for(const t of f.targets){ctx.beginPath();ctx.arc(x(t),y(t),17,0,Math.PI*2);ctx.stroke();}
   for(let j=i;j>0&&f.tick-frames[j-1].tick<=60;j--){
    const a=frames[j-1],b=frames[j];
    if(b.tick-a.tick>6)continue;
    for(const u of b.units){
     const t=a.units.find(t=>t.id===u.id);
     if(!t||u.gap||u.warp!==t.warp||Math.hypot(t.x-u.x,t.z-u.z)>15)continue;
     ctx.strokeStyle=colors[u.team]+'99';ctx.beginPath();ctx.moveTo(x(t),y(t));ctx.lineTo(x(u),y(u));ctx.stroke();
    }
   }
   for(const t of f.units){
    const a=x(t),b=y(t);ctx.fillStyle=colors[t.team];ctx.beginPath();
    if(t.team){ctx.moveTo(a,b-9);ctx.lineTo(a-9,b+8);ctx.lineTo(a+9,b+8);ctx.closePath();}
    else ctx.arc(a,b,8,0,Math.PI*2);
    ctx.fill();
    if(t.leader){
     ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(a,b,15,0,Math.PI*2);ctx.stroke();
     ctx.fillStyle='#fff';ctx.font='bold 22px system-ui';ctx.fillText(label(t.id),Math.min(602,a+18),b+7);
    }
   }
  }
  const play=btn('',()=>{
   if(playing){stop();return;}
   if(+slider.value===last)slider.value=0;
   playing=true;play.textContent=tr('Пауза','Pause');advance();
  });
  function stop(){clearTimeout(timeout);playing=false;play.textContent=tr('Пуск','Play');}
  function advance(){
   if(!box.isConnected||!box.closest('details')?.open){stop();return;}
   render();const i=+slider.value;
   if(i>=last){stop();return;}
   timeout=setTimeout(()=>{slider.value=i+1;advance();},(frames[i+1].tick-frames[i].tick)*50);
  }
  slider.oninput=()=>{stop();render();};stop();play.disabled=last===0;
  box.append(status,map,slider,play,event,el('span',tr('● Синие   ▲ Красные   ◯ Лидер   ◎ Цель','● Blue   ▲ Red   ◯ Leader   ◎ Target')));
  const marks=el('div');
  marks.style.cssText='display:flex;gap:5px;flex-wrap:wrap;grid-column:1/-1;max-height:90px;overflow:auto';
  if(frames.some(f=>f.chase?.walls.length))marks.append(camera);
  for(const e of [...(r.moments?.values()||[])].sort((a,b)=>a.tick-b.tick||a.id-b.id)){
   if(e.tick<frames[0].tick)continue;
   const label={take:tr('Перехват','Pickup'),drop:tr('Потеря','Drop'),return:tr('Возврат','Return')}[e.kind];
   marks.append(btn((e.team===0?'● ':'▲ ')+label+' '+((e.tick-frames[0].tick)/20).toFixed(1),()=>{
    stop();
    let at=0;
    while(at<last&&frames[at+1].tick<=e.tick-60)at++;
    slider.value=at;render();
   }));
  }
  if(marks.childElementCount)box.append(marks);
  render();return box;
 }
 function commands(p){
  const kind=p.finished&&replay40?.done?'replay':p.finished&&p.captureLog?.length?'log':p.finished||observer?'':p.trainingStep>=0?'training':p.teamBattle&&p.points?.length?'team':'';
  const language=document.documentElement.lang;
  if(kind===menuKind&&p.match===menuMatch&&p.trainingStep===menuStep&&p.drill===menuDrill&&language===menuLanguage)return;
  menuKind=kind;menuMatch=p.match;menuStep=p.trainingStep;menuDrill=p.drill;menuLanguage=language;
  radial.hidden=!kind;tools.replaceChildren();radial.open=false;
  if(kind==='replay'){
   caption.textContent=tr('Командный повтор','Team replay');
   if(replay40.summary)tools.append(contributions(replay40.summary));
   tools.append(replayPanel40(replay40));
  }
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
    tools.append(btn(tr('Прикрой носителя','Cover the carrier'),()=>send({type:'repeat-step',step:5,returnTrip:true})));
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
  const row={match:p.match,at:Date.now(),k,d,a,c,best:run.best,escort:p.cup?.escortMs||0,roles:p.cup?.roles||{}};
  if(replay40?.match===p.match)replay40.summary=row;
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
 function contributions(g){
  const list=el('div');
  if(g.escort>0)list.append(el('span',tr('Сопровождение ','Escort ')+(g.escort/1000).toFixed(2)+tr(' с   ',' s   ')));
  const used=new Set();
  for(const [role,title] of [['defense',tr('◆ Защита','◆ Defense')],['pass',tr('➜ Пас','➜ Pass')],['assist',tr('✚ Помощь','✚ Assist')]]){
   const e=g.roles?.[role];
   if(!Number.isFinite(e?.at)||used.has(e.id))continue;
   list.append(el('span',title+' '+e.at.toFixed(1)+tr(' с   ',' s   ')));
   used.add(e.id);
  }
  return list;
 }
 function debrief(){
  const details=el('details',null,'pilot-debrief'),games=pastGames();
  const head=el('summary',tr('Журнал и задачи дня','Battle log & goals')+(games.length?'   ·   KDA '+ratio(games[0]):''));
  details.append(head,missionCard());
  if(replay40?.done)details.append(replayPanel40(replay40));
  details.append(el('p',tr('8 последних боёв на этом устройстве. KDA — сумма уничтожений и помощи, делённая на число потерь (минимум 1).','Last 8 battles on this device. KDA is kills plus assists divided by deaths, with a minimum divisor of 1.')));
  if(!games.length)details.append(el('p',tr('Завершите первый бой.','Finish a battle to start your log.')));
  for(const g of games){
   const card=el('article');
   card.append(el('b',new Date(g.at).toLocaleString(tr('ru-RU','en-GB'),{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' · KDA '+ratio(g)),
    el('span',tr('Уничтожения / потери / помощь','Kills / deaths / assists')+'   '+g.k+' / '+g.d+' / '+g.a),
    el('span',tr('Захваты ','Captures ')+g.c+tr('   ·   Лучшая серия ','   ·   Best streak ')+g.best));
   card.append(contributions(g));
   details.append(card);
  }
  if(games.length)details.append(btn(tr('Очистить журнал и прогресс дня','Clear log and daily progress'),()=>{
   try{localStorage.removeItem(journalKey());localStorage.removeItem(dailyKey());details.replaceWith(debrief());}catch{}
  }));
  return details;
 }
 const detailedPerf=new URLSearchParams(location.search).get('perf')==='1';
 function packet(p){
  window.wardenSkills38?.packet(p);
  const now=performance.now();
  if(p.type==='signal')announce(p.name+' · '+({attack:tr('Атака','Attack'),defend:tr('Защита','Defend'),help:tr('Помощь','Help')}[p.kind])+' '+('ABC'[p.point]));
  if(p.type==='notice')announce(p.message);
  if(p.type==='welcome'){pilot38=p.id;observer=!!p.observer;previous=jitter=rtt=last=0;window.wardenLastMap=p.map;replay40=null;menuKind=null;}
  if(p.type==='pong')rtt=Math.round(now-p.sent);
  if(p.type!=='state')return;
  const me=observer?null:p.players?.find(isLocalTank);
  match39(p.cup);
  captureTask=task38(p,me);
  sample40(p,me);
  roundStats(p,me);
  commands(p);
  if(previous&&now-previous<1000)jitter=.9*jitter+.1*Math.abs(now-previous-50);
  previous=now;
  if(!pref.diagnostics){net.hidden=true;return;}
  if(!last||now-last>=500){
   last=now;
   const fps=Math.round(window.wardenMetrics?.fps||0);
   if(typeof guestPilot!=='undefined'){
    const hide=!fps||detailedPerf;
    if(net.hidden!==hide)net.hidden=hide;
    if(hide)return;
    write(net,fps+' FPS');
    net.classList.toggle('unstable',fps>0&&fps<pref.fps*.75);
    net.title=tr('Кадры в секунду','Frames per second');
    return;
   }
   if(net.hidden)net.hidden=false;
   net.textContent=(fps?fps+' FPS  ·  ':'')+'RTT '+(rtt||'—')+' ms  ±'+Math.round(jitter)+' · #'+p.tick;
   net.classList.toggle('unstable',rtt>=180||jitter>=55||fps>0&&fps<pref.fps*.75);
   net.title=tr('Кадры в секунду, задержка и разброс интервалов','Frame rate, round trip and jitter');
  }
 }
 window.wardenPilot={debrief,moduleNames:slotNames,skins(pairs){
  skins38=pairs;
  for(const [,tile] of moduleDials)tile.lastValue=undefined;
 },focus(enabled){
  pref.focus=enabled;apply39();
  try{localStorage.setItem('warden.pilot.3',JSON.stringify(pref));}catch{}
 },cinemaFlags(){
  const tier=Math.max(0,pref.cinema-pressure39);
  return tier | (!reduced39.matches && pref.motion>0 && !pref.focus ? 4 : 0);
 },read,open,keyNames,packet,pref,preview39};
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
