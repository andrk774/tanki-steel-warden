(()=>{'use strict';const t=(ru,en)=>document.documentElement.lang==='en'?en:ru;
const tab=document.createElement('button');tab.className='chat-launcher';tab.style.cssText='position:fixed;left:20px;bottom:120px;z-index:85;background:#132632;color:#fff;border:1px solid #5c7b8a;border-radius:6px;padding:14px 25px;cursor:pointer';

async function readServer(response){
 const content=response.headers.get('content-type')||'';
 if(!content.includes('application/json'))throw Error(t(response.status===404||response.status===405?'Сервер ещё не обновлён. Перезапустите сервер игры и обновите страницу.':'Сервер вернул некорректный ответ. Повторите попытку.',response.status===404||response.status===405?'The server needs updating. Restart the game server and reload this page.':'Invalid server response. Please try again.'));
 try{return await response.json();}catch{throw Error(t('Ответ сервера повреждён. Повторите попытку.','Invalid server response. Please try again.'));}
}
const dialog=document.createElement('dialog');dialog.style.cssText='background:#10202c;color:white;border:1px solid #60869a;border-radius:10px;padding:22px;width:560px;max-width:82vw;font:15px system-ui';
dialog.className='server-chat-panel';dialog.setAttribute('aria-label','Server chat / Чат сервера');
const title=document.createElement('h2'),close=document.createElement('button'),messages=document.createElement('div'),form=document.createElement('form'),input=document.createElement('input'),send=document.createElement('button'),status=document.createElement('p');messages.style.cssText='height:42vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere';status.setAttribute('role','status');input.maxLength=300;input.required=true;input.style.width='75%';send.type='submit';form.append(input,send);const header=document.createElement('header'),channel=document.createElement('select');
header.append(title,close);dialog.append(header,channel,messages,form,status);document.body.append(tab,dialog);
function labels(){tab.hidden=!document.body.classList.contains('in-game');tab.textContent=t('ЧАТ СЕРВЕРА','SERVER CHAT');title.textContent=tab.textContent;close.textContent=t('Закрыть','Close');input.placeholder=t('Сообщение до 300 символов','Message up to 300 characters');input.setAttribute('aria-label',input.placeholder);send.textContent=t('Отправить','Send');}labels();const observer=new MutationObserver(labels);observer.observe(document.body,{attributes:true,attributeFilter:['class']});observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
let busy=false,pendingSend=null,signature='',generation=0;
function scope(){
 const key=channel.value||'public';
 return key.startsWith('dm:')?{channel:'direct',username:key.slice(3)}:{channel:key};
}
async function channels(selected){
 const stamp=++generation;
 messages.replaceChildren();signature='';status.textContent='';input.value='';send.disabled=true;
 channel.setAttribute('aria-label',t('Канал','Channel'));
 channel.replaceChildren(new Option(t('Общий','General'),'public'),new Option(t('Помощь','Help'),'help'));
 try{
  const fetchList=async url=>{const r=await fetch('/player/'+url,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});return readServer(r);};
  const [people,squad]=await Promise.all([fetchList('friends'),fetchList('squad')]);
  if(stamp!==generation)return;
  if(squad.group)channel.add(new Option(t('Отряд','Squad'),'party'));
  if(window.wardenInMatch?.battle)channel.add(new Option(t('Участники боя','Match'),'battle'));
  if(window.wardenInMatch?.team)channel.add(new Option(t('Команда','Team'),'team'));
  for(const p of people.friends||[])channel.add(new Option(t('Лично · ','Direct · ')+p.name,'dm:'+p.username));
  channel.value=selected||'public';
  if(!channel.value){channel.value='public';if(selected)throw Error(t('Канал недоступен','Channel unavailable'));}
  request();
 }catch(e){status.textContent=e.message;}
}
channel.onchange=()=>{++generation;signature='';messages.replaceChildren();input.value='';status.textContent='';request();input.focus();};
async function request(action='list',extra={}){const stamp=generation;if(busy){if(action==='send')pendingSend={extra,stamp};return;}busy=true;send.disabled=true;try{const r=await fetch('/player/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...scope(),...extra})});const data=await readServer(r);if(stamp!==generation)return;if(!r.ok)throw Error(t(data.error||'Ошибка сервера','Request failed. Try again in a few seconds.'));if(action==='send')input.value='';status.textContent='';const next=JSON.stringify(data);if(next!==signature){const atBottom=messages.scrollHeight-messages.scrollTop-messages.clientHeight<40;signature=next;messages.replaceChildren();for(const entry of data.messages){const row=document.createElement('p');row.textContent=new Date(entry.time).toLocaleTimeString()+' · '+entry.name+' ['+entry.role+']: '+entry.text;if(['moderator','admin','owner'].includes(data.role)){const del=document.createElement('button');del.textContent=t('Удалить','Delete');del.onclick=()=>request('delete',{id:entry.id});row.append(del);}messages.append(row);}if(atBottom||action==='send')messages.scrollTop=messages.scrollHeight;}}catch(e){if(stamp===generation)status.textContent=e.message;}finally{busy=false;send.disabled=false;const queued=pendingSend;pendingSend=null;if(queued?.stamp===generation)request('send',queued.extra);else if(stamp!==generation&&dialog.open)request();}}
const inBattle=()=>/Battle$/.test(document.body.dataset.tankiScene||'');
function openChat(selected){if(dialog.open){input.focus();return;}if(inBattle())dialog.show();else dialog.showModal();input.focus();channels(selected);}
window.wardenChat=openChat;
tab.onclick=()=>openChat();close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>{++generation;document.getElementById('unity-canvas')?.focus();});
window.addEventListener('keydown',e=>{
 if(e.code==='Enter'&&dialog.open&&document.activeElement===input&&!e.isComposing){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)form.requestSubmit();return;}
 if(!inBattle()||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.code==='Enter'&&!dialog.open&&document.activeElement===document.getElementById('unity-canvas')){e.preventDefault();e.stopImmediatePropagation();openChat();}
 else if(e.code==='Escape'&&dialog.open){e.preventDefault();e.stopImmediatePropagation();dialog.close();}
},true);
window.addEventListener('tanki-scene',()=>{if(dialog.open)dialog.close();});
form.onsubmit=e=>{e.preventDefault();request('send',{text:input.value});};setInterval(()=>{if(dialog.open&&document.visibilityState==='visible')request();},3000);
})();
