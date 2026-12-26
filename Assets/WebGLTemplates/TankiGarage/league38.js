(()=>{
 'use strict';
 const lan=!!window.polarNetwork;
 let solo;
 if(!lan&&window.wardenLeagueRules){
  let store;
  try{store=window.localStorage;}catch{}
  solo=window.wardenLeagueRules.createSolo(store);
  window.addEventListener('warden-round-end',e=>solo.finish(e.detail));
 }
 const t=(ru,en)=>document.documentElement.lang==='en'?en:ru;
 const sport=i=>t(['Захват флага','Регби','Осада','Командный джаггернаут'],
  ['Capture the flag','Rugby','Siege','Team Juggernaut'])[i];
 const el=(tag,text,cls)=>{
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
 };
 const button=(label,action,cls)=>{
  const b=el('button',label,cls);b.type='button';b.onclick=action;return b;
 };
 const css=el('style',`
 #league38{padding:0;width:min(690px,96vw);max-height:94vh;max-height:94dvh;line-height:1.4;font-size:15px;font-variant-numeric:tabular-nums}
 #league38[open]{display:flex;flex-direction:column;overflow:hidden}
 #league38 *{box-sizing:border-box}
 #league38 :is(header,footer,.l38-line,form){display:flex;align-items:center;gap:10px}
 #league38 :is(header,footer){padding:12px 18px;background:#07162599}
 #league38 header div,#league38 footer small,#league38 .l38-grow{flex:1;min-width:0;overflow-wrap:anywhere}
 #league38 header svg{width:44px;height:44px;color:var(--sw-action,#ffc165)}
 #league38 h2{font-size:23px;margin:0}
 #league38 :is(small,p){font-size:14px;color:var(--sw-dim,#c2d8db)}
 #league38 p{margin:6px 0 12px}
 #league38 header small{font-weight:700;color:var(--sw-signal,#79dfdd)}
 #league38 :is(input,button){font:inherit;font-weight:650;min-height:42px;min-width:42px;padding:7px 12px;border-radius:5px}
 #league38 input{width:100%;font-size:16px}
 #league38 button{cursor:pointer;touch-action:manipulation}
 #league38 :is(.l38-action,button[aria-pressed=true]){color:#081622;background:var(--sw-action,#ffc165);border-color:transparent}
 #league38 .l38-close{font-size:24px;line-height:1;padding:0}
 #league38 nav{display:flex;padding:12px 18px 0;gap:6px}
 #league38 nav button{flex:1;padding-inline:4px}
 #league38 section{overflow:auto;overscroll-behavior:contain;min-height:0;padding:14px 18px}
 #league38 section:focus-visible{outline:2px solid var(--sw-signal,#79dfdd);outline-offset:-2px}
 #league38 h3{font-size:18px;margin:14px 0 6px;color:#ffda9b}
 #league38 h3:first-child{margin-top:0}
 #league38 .l38-events{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:10px 0}
 #league38 .l38-event{padding:10px;background:linear-gradient(130deg,#183d48,#102738);border:1px solid #3e6679;border-radius:5px;overflow-wrap:anywhere;line-height:1.2}
 #league38 .l38-event strong{display:block;font-size:24px;color:var(--sw-signal,#79dfdd);margin-bottom:4px}
 #league38 .l38-event svg{float:right;width:24px;height:24px;color:var(--sw-signal,#79dfdd)}
 #league38 .l38-event[data-empty] svg{color:#80a8c0}
 #league38 .l38-event[data-empty]{background:#06162566;color:var(--sw-dim,#c2d8db)}
 #league38 .l38-event[data-empty] strong{color:#92a8ba}
 #league38 .l38-line{padding:8px 10px;border-bottom:1px solid #345369}
 #league38 .l38-self{background:#205152}
 #league38 .l38-line b{color:#ffca76}
 #league38 .l38-num{min-width:22px;text-align:center;color:#9ddae1}
 #league38 form{margin:8px 0;align-items:flex-end}
 #league38 form input{margin-top:5px}
 #league38 [role=status]:not(:empty){padding:8px 18px;color:#ffd396}
 #league38 details{margin:10px 0}
 #league38 summary{cursor:pointer;color:var(--sw-signal,#79dfdd);padding:7px 0}
 @media(max-width:540px){
  #league38 .l38-events{grid-template-columns:repeat(2,minmax(0,1fr))}
  #league38 :is(header,footer,nav,section){padding-inline:10px}
  #league38 :is(button,input){padding-inline:8px}
  #league38 .l38-line{gap:6px;padding-inline:4px}
  #league38 footer{flex-wrap:wrap}
  #league38 footer small{flex-basis:100%}
 }
 @media(max-height:480px){
  #league38 :is(header,footer,section){padding-block:6px}
  #league38 nav{padding-top:6px}
  #league38 header h2{font-size:18px}
  #league38 header small{font-size:12px}
  #league38 .l38-event{padding:6px}
 }
 @media(max-height:370px){
  #league38 :is(header,footer,section){padding-block:4px}
  #league38 footer small{font-size:12px}
  #league38 [role=status]:not(:empty){padding-block:4px}
 }
 `);
 const panel=el('dialog'),head=el('header'),nav=el('nav'),content=el('section'),status=el('div'),foot=el('footer');
 panel.id='league38';
 panel.setAttribute('aria-labelledby','league38-title');
 content.tabIndex=0;
 status.setAttribute('role','status');
 panel.append(head,nav,status,content,foot);
 document.head.append(css);
 document.body.append(panel);
 let tab=0,data,request;
 function insignia(d){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('viewBox','0 0 24 24');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',d);
  path.setAttribute('stroke','currentColor');
  path.setAttribute('stroke-width','1.6');
  path.setAttribute('stroke-linejoin','round');
  path.setAttribute('fill','none');
  svg.append(path);
  return svg;
 }
 function row(n,label,score,info,own=false){
  const line=el('div',null,'l38-line'+(own?' l38-self':''));
  if(n)line.append(el('span',n,'l38-num'));
  const title=el('div',label,'l38-grow');
  if(info)title.append(el('br'),el('small',info));
  line.append(title,el('b',score));
  content.append(line);
  return line;
 }
 function board(list,key,label,info){
  const sorted=list.filter(p=>p.played).sort((a,b)=>b[key]-a[key]||a.name.localeCompare(b.name));
  content.append(el('h3',label));
  if(!sorted.length)content.append(el('p',t('Первый результат появится после боя.','Complete a match to post the first score.')));
  let place=0;
  sorted.forEach((p,i)=>{
   if(!i||sorted[i-1][key]!==p[key])place=i+1;
   row(place,p.name+(p.self?t(' · вы',' · you'):'')+(p.clan?'  /  '+p.clan:''),p[key],info(p),p.self);
  });
 }
 function events(best){
  const grid=el('div',null,'l38-events');
  const icons=[
   'M5 22V3l14 2-4 4 4 4-14-1',
   'M3 17Q3 4 17 3Q21 3 21 7Q21 20 7 21Q3 21 3 17ZM8 16l8-8m-7 4 3 3m0-6 3 3',
   'M4 20V5h3v4h3V5h4v4h3V5h3v15h-6v-4a2 2 0 0 0-4 0v4Z',
   'M3 5l9-3 9 3v7q0 5-9 10-9-5-9-10ZM7 9l5 3 5-3m-10 4 5 3 5-3'
  ];
  best.forEach((value,i)=>{
   const card=el('div',null,'l38-event');
   if(!value)card.dataset.empty='';
   card.append(insignia(icons[i]),el('strong',value||'—'),el('span',sport(i)));
   grid.append(card);
  });
  content.append(grid);
 }
 function tournament(p){
  const done=p.best.filter(Boolean).length;
  const medal=done<4?'':p.cup>=120?t('Золото','Gold'):p.cup>=80?t('Серебро','Silver'):t('Бронза','Bronze');
  content.append(el('h3',(lan?t('Кубок LAN','LAN Cup'):t('Личный кубок','Solo Cup'))+' · '+p.cup+t(' очк.',' pts')+'  /  '+(medal||done+' '+t('из 4','of 4'))));
  events(p.best);
  content.append(el('p',t('В зачёт идёт лучший бой в каждом режиме 6 на 6. Завершите бой и играйте активно хотя бы 10 секунд.',
   'Your best round in each 6v6 mode counts. Finish the round with at least 10 seconds of active play.')));
  const rules=el('details');
  rules.append(el('summary',t('Очки и медали','Points and medals')),
   el('p',t('Победа даёт 30 очков, ничья 15, поражение 5. Каждый подбитый танк даёт ещё 2 очка за первые 10 целей, каждый захват даёт 5 за первые три.',
    'Earn 30 points for a win, 15 for a draw or 5 for a loss. Add 2 per kill for the first 10 kills and 5 per capture for the first three captures.')),
   el('p',t('Завершите все четыре этапа для бронзы. Серебро от 80 очков, золото от 120.',
    'Finish all four events for bronze. Reach 80 points for silver or 120 for gold.')));
  content.append(rules);
  if(lan)board(data.pilots,'cup',t('Турнирная таблица','Cup standings'),q=>q.events+' / 4');
 }
 function ranking(p){
  content.append(el('h3',(lan?p.name:t('Мой результат','Personal score'))+' · '+p.points+t(' очк.',' pts')),
    el('p',t('Бои','Matches')+' '+p.played+'   /   '+t('Победы','Wins')+' '+p.wins+'   ·   '+
     t('Рейтинг суммирует очки всех зачётных боёв.','Rating adds up points from all qualifying rounds.')));
  if(lan)board(data.pilots,'points',t('Рейтинг пилотов','Pilot rankings'),q=>t('Бои','Matches')+' '+q.played);
  if(!p.history.length){
   if(!lan)content.append(el('p',t('Завершите бой 6 на 6, чтобы занести результат в личный рейтинг.',
    'Complete a 6v6 round to add it to your personal rankings.')));
   return;
  }
  content.append(el('h3',t('Лучшие из последних 12 боёв','Best of your last 12 matches')));
  [...p.history].sort((a,b)=>b.points-a.points).forEach((r,i)=>{
   const outcome=r.won?t('Победа','Win'):r.draw?t('Ничья','Draw'):t('Поражение','Loss');
   row(i+1,sport(r.sport),r.points,outcome+t(' · Сектор ',' · Sector ')+(r.sector+1));
  });
 }
 function clubs(p){
  const total=p.contribution.reduce((a,b)=>a+b,0);
  if(p.clan){
   content.append(el('h3',p.clan+'  /  '+(lan?t('Мой вклад','My contribution'):t('Очки клуба','Club score'))+' '+total));
   events(p.contribution);
   if(lan)for(const q of data.pilots.filter(q=>q.clan===p.clan))row(0,q.name,q.contribution,null,q.self);
   const leave=button(lan?t('Выйти из клана','Leave clan'):t('Закрыть клуб','Close club'),()=>{
    leave.textContent=t('Подтвердить выход','Confirm leaving');
    leave.onclick=()=>call({action:'leave'});
    status.textContent=t('Ваш вклад сбросится. Личные рекорды сохранятся.','This resets your contribution. Your personal records will stay.');
   });
   content.append(leave);
  }else{
   const form=el('form'),label=el('label',lan?t('Название клана','Clan name'):t('Название клуба','Club name'),'l38-grow');
   const field=el('input');
   field.type='text';field.maxLength=20;field.minLength=3;field.required=true;field.autocomplete='off';
   const submit=el('button',t('Создать','Create'),'l38-action');submit.type='submit';
   form.onsubmit=e=>{e.preventDefault();call({action:'create',name:field.value});};
   label.append(field);form.append(label,submit);content.append(form);
  }
  content.append(el('p',lan?t('Рейтинг клана складывается из рекордов его участников в четырёх режимах с момента вступления.',
   'The clan score adds up each current member’s best results in the four modes since joining.'):
   t('Ваш личный клуб хранит лучшие результаты в четырёх режимах с момента создания. Для игры с другими участниками запустите LAN-сервер.',
    'Your solo club tracks your best result in each mode since its creation. Play with other members on a LAN server.')));
  if(!lan)return;
  content.append(el('h3',t('Кланы сервера','Server clans')));
  if(!data.clans.length)content.append(el('p',t('На сервере пока нет кланов.','There are no clans on this server yet.')));
  data.clans.forEach((c,i)=>{
   const line=row(i+1,c.name,c.points,t('Участники','Members')+' '+c.members,p.clan===c.name);
   if(!p.clan){
    const join=button(t('Вступить','Join'),()=>call({action:'join',name:c.name}));
    join.setAttribute('aria-label',join.textContent+' · '+c.name);line.append(join);
   }
  });
 }
 function render(){
  for(const [i,b] of [...nav.children].entries())b.setAttribute('aria-pressed',String(i===tab));
  content.setAttribute('aria-label',nav.children[tab].textContent);
  content.replaceChildren();
  content.scrollTop=0;
  if(!data)return;
  [tournament,ranking,clubs][tab](data.me);
  foot.firstElementChild.textContent=lan?
   t('LAN · Данные гостя удаляются через час бездействия или при перезапуске сервера.',
     'LAN · Guest data expires after an hour of inactivity or a server restart.'):
   data.saved?t('Одиночная игра · Сохранение в этом браузере','Solo play · Saved in this browser'):
    t('Хранилище недоступно. Данные сохраняются до закрытия страницы.','Storage unavailable. Progress lasts until you close this page.');
 }
 const errors={
  invalid_name:['От 3 до 20 символов. Используйте буквы, цифры, пробел или дефис.','Use 3–20 letters, numbers, spaces or hyphens.'],
  name_taken:['Это название уже занято.','This name is taken.'],
  missing_clan:['Клан расформирован. Обновите список.','This clan disbanded. Refresh the list.'],
  already_member:['Вы уже состоите в клане.','You have already joined a clan.'],
  login_required:['Сессия истекла. Перезагрузите страницу.','Session expired. Reload the page.'],
  in_battle:['Сначала завершите бой.','Finish your current battle first.']
 };
 async function call(body={action:'board'}){
  if(request)return;
  const ctrl=request=new AbortController();
  const timeout=setTimeout(()=>ctrl.abort(),10000);
  status.textContent=lan?t('Обновление…','Updating…'):'';
  content.setAttribute('aria-busy','true');
  try{
   let result;
   if(lan){
    const response=await fetch('/player/league',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:ctrl.signal});
    result=await response.json();
    if(!response.ok)throw Error(result.error);
   }else result=solo.handle(body);
   if(ctrl!==request||!panel.open)return;
   data=result;
   status.textContent='';
   render();
   if(body.action!=='board')nav.children[tab].focus();
  }catch(e){
   if(ctrl!==request)return;
   status.textContent=t(...(errors[e.message]||['Не удалось открыть лигу. Повторите попытку.','League unavailable. Please retry.']));
  }finally{
   clearTimeout(timeout);
   if(request===ctrl){request=null;content.removeAttribute('aria-busy');}
  }
 }
 window.openLeague38=()=>{
  if(panel.open)return;
  tab=0;data=null;
  const label=el('div'),title=el('h2',t('Лига','League'));
  title.id='league38-title';
  label.append(el('small','v38 · '+t('Возрождение','Rebirth')),title);
  const close=button('×',()=>panel.close(),'l38-close');
  close.setAttribute('aria-label',t('Закрыть','Close'));
  const trophy=insignia('M6 3h12v5q0 6-6 7-6-1-6-7ZM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 3v4m-4 0h8l2 3H6ZM9 7l3 3 3-3');
  head.replaceChildren(trophy,label,close);
  const labels=[t('Турнир','Tournament'),t('Рейтинг','Ranking'),lan?t('Кланы','Clans'):t('Мой клуб','My club')];
  nav.replaceChildren(...labels.map((text,i)=>button(text,()=>{
   tab=i;
   if(!request)status.textContent='';
   render();
  })));
  foot.replaceChildren(el('small'));
  if(lan)foot.append(button(t('Обновить','Refresh'),()=>call()));
  if(window.openTankiLobby)foot.append(button(t('Комнаты','Rooms'),()=>{panel.close();window.openTankiLobby();},'l38-action'));
  render();
  panel.showModal();
  call();
 };
 panel.onclose=()=>{request?.abort();request=null;content.removeAttribute('aria-busy');};
 window.addEventListener('tanki-scene',()=>{if(panel.open)panel.close();});
 document.addEventListener('click',e=>{if(e.target.closest('#league38-open'))window.openLeague38();});
})();
