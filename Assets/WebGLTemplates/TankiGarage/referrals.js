(()=>{'use strict';
 const t=(ru,en)=>document.documentElement.lang==='en'?en:ru;
 const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
 const dialog=el('dialog');dialog.className='referral-dialog';dialog.setAttribute('aria-labelledby','referral-title');
 document.body.append(dialog);let cached=null,busy=false;
 function sync(){if(dialog.open&&cached)render(cached);}
 const observer=new MutationObserver(sync);observer.observe(document.body,{attributes:true,attributeFilter:['class']});observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});sync();
 function button(parent,text,fn){const b=el('button',text);b.type='button';b.onclick=fn;parent.append(b);return b;}
 function shell(){dialog.replaceChildren();const header=el('div');header.className='referral-header';const title=el('h2',t('Пригласить друга','Invite a friend'));title.id='referral-title';header.append(title);button(header,t('Закрыть','Close'),()=>dialog.close());dialog.append(header);}
 function render(data){cached=data;shell();
  dialog.append(el('p',t(`Тебе — ${data.reward.inviter} кристаллов, новичку — ${data.reward.newcomer}.`,`You receive ${data.reward.inviter} crystals, your friend receives ${data.reward.newcomer}.`)));
  const rules=el('p',t('Награда выдаётся один раз после полного сетевого боя: 3 минуты, не менее двух активных игроков и минимум 60 секунд активности новичка. Тренировка и одиночные бои не учитываются. Код действует только при создании аккаунта.','Rewards are paid once after a full 3-minute online match with at least two active players and 60 seconds of activity by your friend. Practice and solo matches do not count. Codes apply only at registration.'));rules.className='referral-muted';dialog.append(rules);
  const url=new URL('/',location.origin);url.searchParams.set('ref',data.code);
  const label=el('label',t('Твоя ссылка','Your invitation link')),link=el('input');link.readOnly=true;link.value=url.href;link.setAttribute('aria-label',t('Ссылка приглашения','Invitation link'));label.append(link);dialog.append(label);
  const status=el('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  button(dialog,t('Скопировать ссылку','Copy link'),async()=>{try{await navigator.clipboard.writeText(url.href);status.textContent=t('Ссылка скопирована','Link copied');}catch{link.focus();link.select();status.textContent=t('Скопируй выделенную ссылку: Ctrl+C','Copy the selected link: Ctrl+C');}});
  dialog.append(el('p',t('Код: ','Code: ')+data.code));
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)){const note=el('p',t('Игра сейчас открыта локально. Эта ссылка не откроется на другом компьютере. Когда появится общий адрес игры, копируй ссылку оттуда; код останется тем же.','This game is running locally. This link will not work on another computer. Copy it from the public game address once available; your code stays the same.'));note.className='referral-notice';dialog.append(note);}
  const stats=el('div');stats.className='referral-stats';for(const [value,ru,en] of [[data.invited,'Приглашено','Invited'],[data.rewarded,'Получили награду','Qualified'],[data.earned,'Кристаллов заработано','Crystals earned']]){const item=el('div');item.append(el('strong',String(value)),el('span',t(ru,en)));stats.append(item);}dialog.append(stats);
  if(data.ownStatus)dialog.append(el('p',data.ownStatus==='rewarded'?t('Твой бонус новичка начислен.','Your newcomer bonus has been awarded.'):t('Твой бонус новичка: ожидает завершения подходящего сетевого боя.','Your newcomer bonus awaits a qualifying online match.')));
  dialog.append(el('h3',t('Приглашённые игроки','Invited players')));
  const list=el('ul');list.className='referral-list';for(const p of data.invitations){const li=el('li');li.append(el('span',p.name),el('span',p.status==='rewarded'?t('Награда начислена','Reward awarded'):t('Ожидает боя','Awaiting match')));list.append(li);}if(!data.invitations.length)dialog.append(el('p',t('Пока нет приглашённых. Отправь другу ссылку или код.','No invitations yet. Share your link or code with a friend.')));else dialog.append(list);
  button(dialog,t('Обновить','Refresh'),load);dialog.append(status);
 }
 async function load(){if(busy)return;busy=true;try{const r=await fetch('/player/referrals',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store'});if(!r.headers.get('content-type')?.includes('application/json'))throw Error(t('Перезапустите сервер игры, чтобы включить приглашения.','Restart the game server to enable invitations.'));const data=await r.json();if(!r.ok)throw Error(t(data.error||'Ошибка загрузки','Please sign in again or retry.'));render(data);}catch(e){shell();const error=el('p',e.message);error.setAttribute('role','status');dialog.append(error);button(dialog,t('Повторить','Retry'),load);}finally{busy=false;}}
 window.openTankiReferrals=()=>{if(dialog.open)return;shell();dialog.append(el('p',t('Загрузка…','Loading…')));dialog.showModal();load();};
 dialog.addEventListener('close',()=>window.dispatchEvent(new Event('tanki-referrals-closed')));
})();
