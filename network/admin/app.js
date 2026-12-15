'use strict';
let password='',data=null,busy=false;const $=id=>document.getElementById(id);
function node(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
function message(s){$('message').textContent=s;}
async function api(body){const r=await fetch('/admin/api',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+password,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});const d=await r.json();if(!r.ok){if(r.status===401)logout();throw Error(d.error||'Ошибка сервера');}return d;}
function logout(){password='';data=null;$('password').value='';$('panel').hidden=true;$('login').hidden=false;}
async function refresh(){if(busy)return;busy=true;try{data=await api();render();$('login').hidden=true;$('panel').hidden=false;$('updated').textContent='Обновлено '+new Date().toLocaleTimeString();}catch(e){message(e.message);}finally{busy=false;}}
async function action(payload,question){if(!confirm(question))return;try{await api(payload);message('Изменения сохранены');await refresh();}catch(e){message(e.message);}}
function button(label,fn){const b=node('button',label);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}finally{b.disabled=false;}};return b;}
function render(){
 renderContainers();
 let details=$('community-summary');
 if(!details){details=node('details');details.id='community-summary';$('stats').after(details);}
 const info=data.community||{paints:[]};
 details.replaceChildren(node('summary','Активность и окраски'),node('p','Играли с момента обновления — '+info.observed+' · Вернулись в другой день — '+info.returned+' · Суммарно в игре — '+info.minutes+' мин'));
 for(const item of info.paints)details.append(node('p',item.name+' · В инвентаре '+item.owned+' · Используют '+item.equipped));
 $('stats').replaceChildren();for(const [label,value]of [['Профилей',data.players.length],['Соединений',data.stats.connections||0],['Комнат',data.stats.rooms||0]]){const c=node('div');c.className='card';c.append(node('span',label),node('strong',String(value)));$('stats').append(c);}
 renderPlayers();$('rooms').replaceChildren();if(!data.rooms.length)$('rooms').append(node('p','Нет активных комнат'));
 for(const r of data.rooms){const box=node('div');box.className='room';box.append(node('h3',r.name+' · '+r.map),node('p',r.finished?'Матч завершён':'Осталось '+Math.ceil(r.remaining)+' с'));if(!r.finished)box.append(button('Завершить матч',()=>action({action:'finish',room:r.name},'Завершить матч в комнате '+r.name+'?')));for(const p of r.players){const row=node('p',p.hull+' / '+p.gun+' · '+p.id.slice(0,8)+' · Уничтожено: '+p.kills+' ');row.append(button('Отключить',()=>action({action:'kick',room:r.name,id:p.id},'Отключить игрока '+p.id+'?')));box.append(row);}$('rooms').append(box);}
 renderEvents();$('backups').replaceChildren();for(const entry of data.backups||[]){const row=node('div');row.className='backup-row';row.append(node('small',entry.id+' · '+Math.ceil(entry.bytes/1024)+' КБ'),button('Скачать',async()=>{try{const result=await api({action:'backup-download',id:entry.id});const url=URL.createObjectURL(new Blob([JSON.stringify(result.backup,null,2)],{type:'application/json'}));const a=node('a');a.href=url;a.download=entry.id;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){message(e.message);}}));$('backups').append(row);}

}
function renderContainers(){
 const root=$('containers');root.replaceChildren();const catalog=data.containers;
 if(!catalog){root.append(node('p','Перезапустите сервер для управления контейнерами.'));return;}
 root.append(node('p','Контейнер окрасок · '+catalog.price+' кристаллов. Повтор: '+catalog.duplicateCompensation+' кристаллов. Выданные контейнеры расходуются первыми, без оплаты.'));
 const rewards=node('details');rewards.append(node('summary','Состав и шансы выпадения'));
 const rarity=['Обычная','Редкая','Эпическая','Легендарная'];
 for(const r of catalog.rewards)rewards.append(node('p',r.name+' · '+rarity[r.rarity]+' · '+(r.chance*100).toFixed(2)+'%'));
 root.append(rewards);
 const q=$('containerSearch').value.trim().toLowerCase();
 const players=data.players.filter(p=>(p.name+' '+p.id).toLowerCase().includes(q));
 if(!players.length)root.append(node('p','Игроки не найдены'));
 for(const p of players){
  const row=node('div');row.className='room';row.append(node('h3',p.name),node('small',p.id),node('p','В наличии: '+(p.containers?.paint||0)));
  const label=node('label','Количество для выдачи или изъятия');const amount=node('input');amount.type='number';amount.min=1;amount.max=10000;amount.step=1;amount.value=1;label.append(amount);row.append(label);
  for(const sign of [1,-1])row.append(button(sign===1?'Выдать контейнеры':'Изъять контейнеры',()=>{
   const n=Number(amount.value);if(!Number.isSafeInteger(n)||n<1||n>10000){message('Введите целое количество от 1 до 10 000');return;}
   return action({action:'containers',id:p.id,type:'paint',delta:sign*n,revision:p.revision},(sign===1?'Выдать ':'Изъять ')+n+' контейнеров · '+p.name+'?');
  }));
  if(p.lastContainer)row.append(node('small','Последняя награда: '+p.lastContainer.paint+(p.lastContainer.duplicate?' · повтор':'')));
  root.append(row);
 }
}
function renderEvents(){if(!data)return;const q=$('eventSearch').value.toLowerCase();$('events').replaceChildren();for(const e of data.events.filter(e=>JSON.stringify(e).toLowerCase().includes(q))){const p=node('p',new Date(e.time).toLocaleString()+' · '+e.action+' · '+(e.name||e.room||e.player||''));if(e.before!==undefined)p.append(node('span',' · '+JSON.stringify(e.before)+' → '+JSON.stringify(e.after)));$('events').append(p);}if(!$('events').children.length)$('events').append(node('p','Ничего не найдено'));}
function management(p){
 const box=node('details');box.className='management';box.append(node('summary','Модерация и оснащение'));
 function field(title,input){box.append(node('label',title),input);return input;}
 const hours=field('Срок, часы (0 — снять)',node('input'));hours.type='number';hours.min=0;hours.max=8760;hours.value=24;
 for(const [actionName,label,until] of [['ban','Блокировка',p.bannedUntil],['mute','Мут чата',p.mutedUntil]]){if(until>Date.now()){const status=node('small',label+' до '+new Date(until).toLocaleString());status.className='moderated';box.append(status);}box.append(button(label,()=>{const amount=Number(hours.value);if(!hours.value||!Number.isInteger(amount)||amount<0||amount>8760){message('Введите срок от 0 до 8760 часов');return;}return action({action:actionName,id:p.id,hours:amount,revision:p.revision},label+': '+p.name+', '+amount+' ч?');}));}
 const items=['Wasp','Hornet','Hunter','Viking','Dictator','Titan','Mammoth','Smoky','Twins','Railgun','Firebird','M65 Vulcan','H01','H02','H03','H04','H05','H06','T01','T02','T03','T04','T05','T06',...(p.availablePaints||[]).map(n=>'paint:'+n)];
 const inventory=field('Предмет',node('select'));for(const id of items){const option=node('option',(p.inventory?.includes(id)?'✓ ':'')+id);option.value=id;inventory.append(option);}
 for(const grant of [true,false])box.append(button(grant?'Выдать предмет':'Забрать предмет',()=>action({action:'inventory',id:p.id,item:inventory.value,grant,revision:p.revision},(grant?'Выдать ':'Забрать ')+inventory.value+' · '+p.name+'?')));
 const names=['Мина-паук','Невидимость','Неуязвимость','Ремкомплект','Заряд щита','Турбоскорость','Усиленная броня','Увеличенный урон','Мина','Радар','ЭМИ','Силовое поле','Дрон-турель','Запасной магазин','Ледяная ловушка','Стабилизатор','Композитная броня'];
 const module=field('Модуль',node('select'));names.forEach((name,id)=>{const option=node('option',name);option.value=id;module.append(option);});
 const level=field('Уровень (1–5)',node('input'));level.type='number';level.min=1;level.max=5;
 const blueprints=field('Чертежи (0–1 000 000)',node('input'));blueprints.type='number';blueprints.min=0;blueprints.max=1000000;
 const fill=()=>{level.value=p.modules?.levels[Number(module.value)]||1;blueprints.value=p.modules?.blueprints[Number(module.value)]||0;};module.onchange=fill;fill();
 box.append(button('Сохранить модуль',()=>action({action:'module-edit',id:p.id,module:Number(module.value),level:Number(level.value),blueprints:Number(blueprints.value),revision:p.revision},'Изменить модуль игрока '+p.name+'?')));return box;
}
function renderPlayers(){
 if(!data)return;
 const q=$('search').value.toLowerCase(),players=data.players.filter(p=>(p.name+' '+p.id).toLowerCase().includes(q));
 $('players').replaceChildren();$('empty').hidden=players.length>0;
 const roles=[['player','Игрок'],['moderator','Модератор'],['admin','Администратор'],['owner','Владелец']];
 for(const p of players){
  const row=node('tr'),identity=node('td'),name=node('div',p.name);name.className='player-name';
  const id=node('small',p.id);id.className='player-id';identity.append(name,id,management(p));
  const state=node('td'),badge=node('span',p.online?'В игре':'Не в сети');badge.className='badge'+(p.online?' online':'');state.append(badge);row.append(identity,state);
  for(const [key,title,actionName] of [['balance','Кристаллы','balance'],['tankcoins','Танкоины','tankcoins']]){
   const cell=node('td'),input=node('input');input.type='number';input.min='0';input.max='2000000000';input.step='1';input.value=p[key]||0;input.setAttribute('aria-label',title+' игрока '+p.name);
   const saved=node('div','На сервере: '+Number(p[key]||0).toLocaleString('ru-RU'));saved.className='saved-value';
   cell.append(input,saved,button('Сохранить '+title.toLowerCase(),()=>{
    const amount=Number(input.value);if(!input.value||!Number.isSafeInteger(amount)||amount<0||amount>2000000000){message('Введите целое число от 0 до 2 000 000 000');return;}
    return action({action:actionName,id:p.id,[key]:amount,revision:p.revision},p.name+': '+title+' → '+amount.toLocaleString('ru-RU')+'?');
   }));row.append(cell);
  }
  const cell=node('td'),role=node('select');for(const [v,label] of roles){const option=node('option',label);option.value=v;role.append(option);}role.value=p.role||'player';role.setAttribute('aria-label','Роль '+p.name);
  const saved=node('div','Сейчас: '+(roles.find(r=>r[0]===(p.role||'player'))?.[1]||p.role));saved.className='saved-value'+(p.role==='owner'?' role-owner':'');
  cell.append(role,saved,button('Сохранить роль',()=>action({action:'role',id:p.id,role:role.value,revision:p.revision},'Назначить '+p.name+' роль «'+roles.find(r=>r[0]===role.value)[1]+'»?')));cell.append(button(p.beta?'Снять отметку тестера':'Отметить тестером',()=>action({action:'beta',id:p.id,revision:p.revision,value:!p.beta},'Изменить доступ к аватару тестера для '+p.name+'?')));
  row.append(cell);$('players').append(row);
 }
}
$('loginForm').onsubmit=async e=>{e.preventDefault();password=$('password').value;message('');await refresh();};$('refresh').onclick=refresh;$('logout').onclick=()=>{logout();message('Вы вышли');};$('search').oninput=renderPlayers;
// Do not replace a balance while an administrator is editing its input.
setInterval(()=>{if(password&&document.visibilityState==='visible'&&!$('panel').contains(document.activeElement))refresh();},5000);

$("eventSearch").oninput=renderEvents;$("backupCreate").onclick=()=>action({action:"backup"},"Создать приватную резервную копию аккаунтов?");
$('containerSearch').oninput=()=>{if(data)renderContainers();};
