(()=>{'use strict';const t=(ru,en)=>document.documentElement.lang==='en'?en:ru;
const tab=document.createElement('button');tab.className='friends-launcher';tab.textContent=t('ДРУЗЬЯ','FRIENDS');tab.style.cssText='position:fixed;left:20px;bottom:70px;z-index:85;background:#132632;color:white;border:1px solid #5c7b8a;border-radius:6px;padding:14px 25px;cursor:pointer';tab.hidden=true;

async function readServer(response){
 const content=response.headers.get('content-type')||'';
 if(!content.includes('application/json'))throw Error(t(response.status===404||response.status===405?'Сервер ещё не обновлён. Перезапустите сервер игры и обновите страницу.':'Сервер вернул некорректный ответ. Повторите попытку.',response.status===404||response.status===405?'The server needs updating. Restart the game server and reload this page.':'Invalid server response. Please try again.'));
 try{return await response.json();}catch{throw Error(t('Ответ сервера повреждён. Повторите попытку.','Invalid server response. Please try again.'));}
}
const dialog=document.createElement('dialog');dialog.style.cssText='background:#10202c;color:white;border:1px solid #60869a;border-radius:10px;padding:25px;width:460px;max-width:80vw;max-height:80vh;overflow:auto;font:16px system-ui';document.body.append(tab,dialog);
window.addEventListener('tanki-profile',()=>{tab.hidden=false;});const observer=new MutationObserver(()=>{tab.hidden=!document.body.classList.contains('in-game');tab.textContent=t('ДРУЗЬЯ','FRIENDS');});observer.observe(document.body,{attributes:true,attributeFilter:['class']});observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});tab.hidden=!document.body.classList.contains('in-game');
let busy=false;const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
function button(parent,text,fn){const b=el('button',text);b.style.cssText='margin:6px;padding:9px;cursor:pointer';b.onclick=fn;parent.append(b);}
async function call(action='list',username){if(busy)return;busy=true;try{const r=await fetch('/player/friends',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,username})});const data=await readServer(r);if(!r.ok)throw Error(t(data.error||'Ошибка запроса','Request failed. Check the username or refresh.'));render(data);}catch(e){let status=dialog.querySelector('[role=status]');if(!status){status=el('p');status.setAttribute('role','status');dialog.append(status);}status.textContent=e.message;}finally{busy=false;}}
function render(data){dialog.replaceChildren();dialog.append(el('h2',t('Друзья','Friends')));button(dialog,t('Закрыть','Close'),()=>dialog.close());
 inviteButton();
 const form=el('form'),input=el('input');input.placeholder=t('Логин игрока','Player username');input.required=true;input.maxLength=24;input.pattern='[A-Za-z0-9_]{3,24}';input.setAttribute('aria-label',input.placeholder);form.append(input);const add=el('button',t('Добавить','Add'));add.type='submit';form.append(add);form.onsubmit=e=>{e.preventDefault();call('add',input.value);};dialog.append(form);
 for(const [key,title] of [['incoming',t('Входящие заявки','Incoming requests')],['friends',t('Мои друзья','My friends')],['outgoing',t('Отправленные заявки','Sent requests')]]){dialog.append(el('h3',title));if(!data[key].length)dialog.append(el('p',t('Пока пусто','Nothing here yet')));for(const p of data[key]){const row=el('div',p.name+(key==='friends'?(p.online?t(' · В игре',' · Online'):t(' · Не в сети',' · Offline')):''));if(key==='incoming'){button(row,t('Принять','Accept'),()=>call('accept',p.username));button(row,t('Отклонить','Decline'),()=>call('decline',p.username));}else button(row,key==='friends'?t('Удалить','Remove'):t('Отменить','Cancel'),()=>call(key==='friends'?'remove':'cancel',p.username));dialog.append(row);}}
 const status=el('p');status.setAttribute('role','status');dialog.append(status);button(dialog,t('Обновить','Refresh'),()=>call());}
let returnFromInvite=false;
function inviteButton(){button(dialog,t('Пригласить друга','Invite a friend'),()=>{if(!window.openTankiReferrals)return;returnFromInvite=true;dialog.close();window.openTankiReferrals();});}
window.addEventListener('tanki-referrals-closed',()=>{if(returnFromInvite){returnFromInvite=false;dialog.showModal();call();}});
tab.onclick=()=>{dialog.replaceChildren();dialog.append(el('h2',t('Друзья','Friends')));button(dialog,t('Закрыть','Close'),()=>dialog.close());inviteButton();dialog.showModal();call();};
})();
