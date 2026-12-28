(()=>{
 'use strict';
 const t=(ru,en)=>document.documentElement.lang==='en'?en:ru;
 const el=(tag,text)=>{
  const n=document.createElement(tag);
  if(text)n.textContent=text;
  return n;
 };
 const css=el('style',`
 #skills38{position:fixed;z-index:87;left:50%;transform:translateX(-50%);width:clamp(180px,44vw,560px);
  --base:max(2.35vh,env(safe-area-inset-bottom));--rise:0px;bottom:calc(var(--base) + var(--rise));
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;pointer-events:none;
  color:#fff;font:700 clamp(10px,1.04vw,18px)/1.15 Arial,sans-serif;font-variant-numeric:tabular-nums}
 #skills38[data-modules]{--rise:calc(3.5em + 7px)}
 #skills38[data-touch]{--base:max(4px,env(safe-area-inset-bottom));width:clamp(180px,36vw,280px)}
 #skills38[data-touch][data-modules]{--rise:47px}
 #skills38[hidden],#skills38 [hidden],#skills38 output:empty,body[data-skills38=empty] .pilot-touch .mod{display:none}
 #skills38 button{position:relative;display:flex;align-items:center;justify-content:center;gap:5px;
  height:clamp(40px,3.45vw,54px);min-width:0;padding:2px;background:linear-gradient(105deg,#0b1a27f5,#142b3df0);
  color:#ecf8ff;border:1px solid #507687;border-radius:5px;box-shadow:0 1px 4px #0006;
  font:inherit;cursor:pointer;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none}
 #skills38 button:focus-visible{outline:2px solid #ffe3ac;outline-offset:2px}
 #skills38 button:enabled:is(:hover,:active){border-color:#faa945;background:#1c485b}
 #skills38 button:disabled{cursor:default;color:#adc0ce;border-color:#465866;background:#102231ed}
 #skills38 button[data-active]{color:#a3ffc8;border-color:#6fe59c;background:#0a392fe6}
 #skills38 button:after{content:'';position:absolute;left:4px;right:4px;bottom:0;height:2px;
  background:linear-gradient(90deg,currentColor var(--fill,100%),transparent 0)}
 #skills38 kbd{padding:2px 4px;background:#274457;border:1px solid #4b7184;border-radius:3px;font:inherit}
 #skills38 svg{flex:none;display:block;width:21px;height:21px;color:var(--sw-signal,#71dbff)}
 #skills38 b{font-size:1.13em}
 #skills38 [data-active] svg,#skills38 button:disabled svg{color:inherit}
 #skills38 output,#skills38 .pass{position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);
  width:max-content;max-width:100%;text-align:center;box-sizing:border-box}
 #skills38 output{color:#ffda8d;background:#101c28f0;border-left:3px solid #ffc16b;
  padding:7px 10px;border-radius:4px;font-size:max(12px,1em)}
 #skills38 .pass{padding:3px 10px;color:#ffda8d;border-color:#e0a543;font-size:max(12px,1em)}
 #skills38 .pass span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
 #skills38 .pass b{flex:none;font-size:1em}
 #skills38[data-touch] button{height:42px}
 #skills38[data-touch] kbd,#skills38[data-touch] button:not(.pass) span{display:none}
 #skills38[data-touch] b{font-size:15px}
 #skills38 button:has(b:not([hidden])) svg{display:none}
 #skills38[data-touch] button:has(b:not([hidden])) svg{display:block;width:14px;height:14px}
 @media(max-width:620px){#skills38[data-touch]{width:180px}}
 @media(max-width:1100px){#skills38:not([data-touch]) svg{display:none}}
 @media(max-width:800px){
  #skills38 button:not(.pass) span{display:none}
  #skills38:not([data-touch]) svg{display:block;width:17px;height:17px}
  #skills38:not([data-touch]) button:has(b:not([hidden])) svg{display:none}
 }
 @media(max-width:500px){
  body[data-skills38] .pilot-touch{--bottom:max(12vmin,calc(102px + env(safe-area-inset-bottom)))}
  body[data-skills38=expanded] .pilot-touch{--bottom:max(12vmin,calc(150px + env(safe-area-inset-bottom)))}
 }
 `);
 const hud=el('section'),status=el('output');
 document.head.append(css);hud.id='skills38';hud.hidden=true;
 status.setAttribute('role','status');hud.append(status);document.body.append(hud);
 const canvas=()=>document.getElementById('unity-canvas');
 const cooldowns=[7,16,18,22];
 const skills=[
  ['jump','Q','Прыжок','Jet','M4 10 12 3l8 7M4 16l8-7 8 7M8 21l4-4 4 4'],
  ['shield','E','Щит','Shield','M4 5 12 2l8 3v7q0 6-8 10-8-4-8-10ZM12 6v11'],
  ['emp','X','ЭМИ','EMP','M5 6q-5 6 0 12M19 6q5 6 0 12M14 3 7 13h5l-2 8 7-10h-5Z'],
  ['drone','B','Дрон','Drone','M2 6h6m8 0h6M5 6v5l4 2m10-7v5l-4 2M8 11h8l-1 5H9ZM9 16l-3 3m9-3 3 3'],
  ['pass','G','Пас','Pass','M3 12h16m-6-6 6 6-6 6']
 ];
 let id='',socket,last;
 function send(item){
  if(hud.hidden||item.button.disabled||socket!==window.tankiArena||socket?.readyState!==1||
     socket.bufferedAmount>=4096||document.hidden||document.querySelector('dialog[open]'))return;
  socket.send(JSON.stringify(item.action==='pass'?{type:'pass'}:{type:'skill',skill:item.action}));
  canvas()?.focus({preventScroll:true});
 }
 const controls=skills.map(([action,key,ru,en,path])=>{
  const button=el('button'),kbd=el('kbd'),label=el('span'),count=el('b');
  count.hidden=true;button.type='button';button.className=action;button.dataset.skill=action;
  button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="'+path+'"/></svg>';
  button.append(kbd,label,count);hud.append(button);
  const item={action,key,ru,en,button,kbd,label,count};
  // Preserve canvas focus and any held joystick while a second finger taps.
  button.onpointerdown=e=>{if(e.button===0){e.preventDefault();send(item);}};
  button.onclick=e=>{if(e.detail===0)send(item);};
  return item;
 });
 const pass=controls[4];
 function bind(){
  const used=new Set(window.wardenPilot?.pref.keys||[]);
  const fallback=[...'TYUHJILOMZ1234567890'].map(k=>/\d/.test(k)?'Digit'+k:'Key'+k);
  for(const item of controls){
   const key='Key'+item.key;
   item.code=used.has(key)?fallback.find(k=>!used.has(k)):key;
   used.add(item.code);item.kbd.textContent=item.code.slice(-1);
   item.button.setAttribute('aria-keyshortcuts',item.kbd.textContent);
  }
 }
 const write=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
 function reset(){
  hud.hidden=true;id='';socket=last=null;
  delete document.body.dataset.skills38;
 }
 function render(frame,p){
  const {cup,players}=frame;
  const mods=!!p.moduleSlots?.slice(0,4).some(n=>Number.isInteger(n)&&n>=0&&n<15);
  const touch=!!window.wardenPilot?.pref.touch;
  if(hud.hidden)hud.hidden=false;
  hud.toggleAttribute('data-touch',touch);hud.toggleAttribute('data-modules',mods);
  const message=p.hp<=0||!frame.started?'':p.flipped?
   t('Переворот · удерживайте газ','Flipped · hold drive'):
   p.emp>0?t('ЭМИ · блокировка ','EMP · disabled ')+Math.ceil(p.emp)+t(' с','s'):'';
  write(status,message);
  const active=[p.jet,p.barrier,p.pulse,p.combatDrone];
  for(let i=0;i<4;i++){
   const item=controls[i],{button,count}=item;
   const cooldown=Math.ceil(p.skillCooldowns[i]||0),on=!!active[i];
   const timer=on&&i>0?Math.ceil(active[i]):cooldown;
   const name=i===0&&p.flipped?t('Подъём','Recover'):t(item.ru,item.en);
   write(item.label,name);
   const locked=!frame.started||p.hp<=0||!!p.skillLocked||p.emp>0||i>0&&!!p.flipped||on||cooldown>0;
   if(button.disabled!==locked)button.disabled=locked;
   button.toggleAttribute('data-active',on);
   if(count.hidden!==!timer)count.hidden=!timer;
   write(count,timer?String(timer):'');
   const title=name+' · '+item.kbd.textContent+(timer?' · '+timer+t(' с','s'):'');
   if(button.title!==title){button.title=title;button.setAttribute('aria-label',title);}
   const fill=100-Math.ceil(100*(p.skillCooldowns[i]||0)/cooldowns[i]);
   if(item.fill!==fill){item.fill=fill;button.style.setProperty('--fill',fill+'%');}
  }
  const carrier=cup.ball?.bearer===id||cup.flags?.some(f=>f.bearer===id);
  const hidePass=!carrier||!!message||p.hp<=0||!frame.started;
  if(pass.button.hidden!==hidePass)pass.button.hidden=hidePass;
  const locked=hidePass||!!p.jet||!cup.passTo;
  if(pass.button.disabled!==locked)pass.button.disabled=locked;
  pass.button.toggleAttribute('data-active',!locked);
  if(!pass.button.hidden){
   // Only display a server-selected ally. Never search for an alternative on the client.
   const target=!locked&&players.find(q=>q.id===cup.passTo&&q.team===p.team&&q.hp>0);
   const range=target?Math.hypot(target.x-p.x,target.z-p.z):NaN;
   const distance=Number.isFinite(range)?Math.round(range)+t(' м',' m'):'';
   const hint=touch?t('Союзник до 24 м','Ally within 24 m'):t('Наведи на союзника · до 24 м','Aim at ally · up to 24 m');
   const text=p.jet?t('Приземлитесь','Land first'):locked?hint:
    t('Пас','Pass')+' · '+(target?.name||t('Союзник','Ally'));
   write(pass.label,text);write(pass.count,distance);pass.count.hidden=!distance;
   const title=[text,distance,pass.kbd.textContent].filter(Boolean).join(' · ');
   if(pass.button.title!==title){pass.button.title=title;pass.button.setAttribute('aria-label',title);}
  }
  const layout=!mods?'empty':message||!pass.button.hidden?'expanded':'regular';
  if(document.body.dataset.skills38!==layout)document.body.dataset.skills38=layout;
 }
 function packet(frame){
  window.wardenLivery38?.packet(frame);
  if(frame.type==='welcome'){
   reset();
   if(!frame.observer){id=frame.id;socket=window.tankiArena;bind();}
   return;
  }
  if(frame.type!=='state'||!id)return;
  if(frame.cup?.atlas!==8||frame.finished||socket!==window.tankiArena){reset();return;}
  const p=frame.players?.find(q=>q.id===id);
  if(!p?.skillCooldowns){hud.hidden=true;delete document.body.dataset.skills38;last=null;return;}
  last={frame,p};render(frame,p);
 }
 window.addEventListener('keydown',e=>{
  if(hud.hidden||e.repeat||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||
     document.activeElement!==canvas())return;
  const item=controls.find(v=>v.code===e.code);
  if(!item||item.button.hidden)return;
  e.preventDefault();send(item);
 },true);
 window.addEventListener('pilot-settings',()=>{if(last){bind();render(last.frame,last.p);}});
 window.addEventListener('tanki-scene',reset);
 window.wardenSkills38={packet,reset};
})();
