(()=>{'use strict';
const staff=location.pathname.startsWith('/admin'),tr=(ru,en)=>document.documentElement.lang==='en'?en:ru;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const css=el('style');css.textContent='.support-dialog{box-sizing:border-box;width:760px;max-width:94vw;max-height:88vh;overflow:auto;border:1px solid #57808e;border-radius:12px;background:#102330;color:#e3eef2;padding:24px;font:15px system-ui}.support-dialog::backdrop{background:#0009}.support-dialog input,.support-dialog textarea,.support-dialog select,.support-dialog button{box-sizing:border-box;background:#1a3544;border:1px solid #507180;border-radius:6px;padding:10px;color:#fff;font:inherit;margin:5px 5px 5px 0}.support-dialog textarea{width:100%;min-height:110px;resize:vertical}.support-dialog input{width:100%}.support-dialog button{cursor:pointer}.support-dialog button:disabled{opacity:.5}.support-message{white-space:pre-wrap;overflow-wrap:anywhere;border-left:3px solid #66cdd1;padding:12px;background:#192f3e;margin:10px 0}.support-message small{display:block;color:#adc1cd;margin-bottom:8px}.support-launcher{position:fixed;left:350px;bottom:9px;z-index:85;background:#142631;color:white;border:1px solid #385361;border-radius:5px;padding:8px 12px;font:600 12px system-ui;cursor:pointer}@media(max-width:760px){.support-launcher{left:305px;font-size:10px;padding:8px}}';document.head.append(css);
const dialog=el('dialog');dialog.className='support-dialog';dialog.setAttribute('aria-label',tr('Поддержка','Support'));document.body.append(dialog);
let busy=false,current=null;
const status=el('p');status.setAttribute('role','status');
function button(parent,label,fn){const b=el('button',label);b.type='button';b.onclick=async()=>{if(busy)return;b.disabled=true;try{await fn();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};parent.append(b);return b;}
async function request(body){busy=true;try{if(staff)return await api({action:'ticket',...body});const r=await fetch('/player/support',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});if(!r.headers.get('content-type')?.includes('application/json'))throw Error(tr('Перезапустите сервер игры: поддержка ещё недоступна.','Restart the game server to enable support.'));const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d;}finally{busy=false;}}
function header(title){dialog.replaceChildren();dialog.append(el('h2',title));button(dialog,tr('Закрыть окно','Close window'),()=>dialog.close());button(dialog,tr('Все обращения','All tickets'),list);status.textContent='';dialog.append(status);}
const state=s=>({open:tr('Открыто','Open'),waiting:tr('Ответ поддержки','Support replied'),closed:tr('Закрыто','Closed')})[s]||s;
async function list(){const data=await request({operation:'list'});current=null;header(tr('Обращения в поддержку','Support tickets'));
 if(!staff)button(dialog,tr('Новое обращение','New ticket'),create);
 const query=el('input');query.placeholder=tr('Поиск по теме, имени или номеру','Search subject, name or ID');query.setAttribute('aria-label',query.placeholder);
 const filter=el('select');for(const s of ['', 'open','waiting','closed']){const o=el('option',s?state(s):tr('Все статусы','All statuses'));o.value=s;filter.append(o);}dialog.append(query,filter);const rows=el('div');dialog.append(rows);
 function render(){rows.replaceChildren();const found=data.tickets.filter(t=>(!filter.value||t.status===filter.value)&&[t.id,t.name,t.subject].join(' ').toLowerCase().includes(query.value.toLowerCase()));if(!found.length)rows.append(el('p',tr('Обращений нет','No tickets')));for(const t of found){const row=el('div');button(row,t.subject+' · '+state(t.status),()=>open(t.id));row.append(el('small',(staff?t.name+' · ':'')+t.id.slice(0,8)+' · '+new Date(t.updated).toLocaleString()));rows.append(row);}}
 query.oninput=filter.onchange=render;render();button(dialog,tr('Обновить','Refresh'),list);
}
function create(){header(tr('Новое обращение','New ticket'));const subject=el('input'),body=el('textarea');subject.maxLength=120;subject.placeholder=tr('Тема обращения','Subject');body.maxLength=1200;body.placeholder=tr('Опишите проблему: что произошло и что ожидалось','Describe the issue and what you expected');subject.setAttribute('aria-label',subject.placeholder);body.setAttribute('aria-label',body.placeholder);dialog.append(subject,body);
 button(dialog,tr('Шаблон ошибки','Bug report template'),()=>{
  const info=[tr('Карта','Map')+' · '+(window.wardenLastMap||document.body.dataset.tankiScene||'—'),'Steel Warden 0.3 · '+new Date().toISOString(),tr('Шаги / ожидалось / произошло','Steps / expected / actual')].join('\n');
  if(!subject.value)subject.value=tr('Ошибка в игре','Game issue');
  body.value=(info+'\n'+body.value).slice(0,1200);body.focus();
 });button(dialog,tr('Отправить обращение','Send ticket'),async()=>{const d=await request({operation:'create',subject:subject.value,text:body.value});show(d.ticket);});}
async function open(id){const d=await request({operation:'get',id});show(d.ticket);}
function show(t){current=t;header(t.subject);dialog.append(el('p',t.id+' · '+state(t.status)),el('p',staff?t.name:tr('Переписка видна только вам и поддержке.','Only you and support can read this conversation.')));
 for(const m of t.messages){const row=el('div');row.className='support-message';row.append(el('small',(m.author==='support'?tr('Поддержка','Support'):t.name)+' · '+new Date(m.time).toLocaleString()),el('div',m.text));dialog.append(row);}
 const text=el('textarea');text.maxLength=1200;text.placeholder=tr('Ваш ответ','Your reply');text.setAttribute('aria-label',text.placeholder);dialog.append(text);
 button(dialog,tr('Отправить ответ','Send reply'),async()=>{const d=await request({operation:'reply',id:t.id,revision:t.revision,text:text.value});show(d.ticket);});
 if(staff){const select=el('select');for(const s of ['open','waiting','closed']){const o=el('option',state(s));o.value=s;select.append(o);}select.value=t.status;dialog.append(select);button(dialog,tr('Сохранить статус','Save status'),async()=>show((await request({operation:'status',id:t.id,revision:t.revision,status:select.value})).ticket));}
 else if(t.status!=='closed')button(dialog,tr('Закрыть обращение','Close ticket'),async()=>show((await request({operation:'close',id:t.id,revision:t.revision})).ticket));
 button(dialog,tr('Обновить переписку','Refresh conversation'),()=>open(t.id));
}
function launch(){dialog.showModal();header(tr('Загрузка…','Loading…'));list().catch(e=>status.textContent=e.message);}
if(staff){const section=el('section');section.className='card';section.append(el('h2','Служба поддержки'));button(section,'Тикеты обращений',launch);document.getElementById('panel').prepend(section);}
else{const b=el('button');b.className='support-launcher';b.onclick=launch;document.body.append(b);const update=()=>{b.hidden=!document.body.classList.contains('in-game');b.textContent=tr('ПОДДЕРЖКА','SUPPORT');};const observer=new MutationObserver(update);observer.observe(document.body,{attributes:true,attributeFilter:['class']});observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});update();}
dialog.addEventListener('close',()=>document.getElementById('unity-canvas')?.focus());
})();
