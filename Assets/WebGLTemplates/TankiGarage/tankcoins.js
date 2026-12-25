(()=>{
 'use strict';let profile=null,busy=false;
 const en=()=>document.documentElement.lang==='en',t=(ru,eng)=>en()?eng:ru;
 const bar=document.createElement('button');bar.className='wallet-launcher';bar.id='tankcoin-wallet';bar.hidden=true;
 bar.style.cssText='position:fixed;right:18px;top:84px;z-index:85;background:#17212deF;color:#ffd369;border:1px solid #ac884b;border-radius:6px;padding:10px 16px;cursor:pointer;font:600 14px system-ui';
 
async function readServer(response){
 const content=response.headers.get('content-type')||'';
 if(!content.includes('application/json'))throw Error(t(response.status===404||response.status===405?'Сервер ещё не обновлён. Перезапустите сервер игры и обновите страницу.':'Сервер вернул некорректный ответ. Повторите попытку.',response.status===404||response.status===405?'The server needs updating. Restart the game server and reload this page.':'Invalid server response. Please try again.'));
 try{return await response.json();}catch{throw Error(t('Ответ сервера повреждён. Повторите попытку.','Invalid server response. Please try again.'));}
}
const dialog=document.createElement('dialog');dialog.className='sw-store';dialog.style.cssText='background:#10202c;color:#fff;border:1px solid #ac884b;border-radius:12px;padding:28px;max-width:460px;width:calc(100% - 80px);font:16px system-ui';
 document.body.append(bar,dialog);
 const animationStyle=document.createElement('style');animationStyle.textContent=`
 .container-stage{position:relative;min-height:190px;display:grid;place-items:center;overflow:hidden;background:radial-gradient(ellipse,#264d65,transparent 70%);margin:16px 0;border-radius:10px;text-align:center}
 .container-crate{position:relative;width:116px;height:72px;background:linear-gradient(135deg,#566b76,#192b36);border:3px solid #9bb2ba;border-radius:6px;box-shadow:0 12px 22px #0008;transform:perspective(400px) rotateX(-10deg)}
 .container-crate:before{content:'';position:absolute;left:-5px;right:-5px;top:-18px;height:20px;background:linear-gradient(#9baeb5,#3a515f);border:2px solid #bdd8e4;border-radius:5px;transform-origin:50% 100%}
 .container-crate:after{content:'◆';position:absolute;inset:10px;font-size:36px;color:#69dcff;text-shadow:0 0 14px #29bcff}
 .container-stage.waiting .container-crate{animation:crate-wait .65s ease-in-out infinite alternate}
 .preview-reward{display:block;margin:12px auto 6px;padding:10px 24px;color:#102231;background:#ffbd58;border:1px solid #ffe1b1;border-radius:5px;font:700 15px system-ui;cursor:pointer}
 .container-reward small{color:#adbfd1;font-size:12px}
 .container-stage.opening .container-crate{animation:crate-turn .86s ease-out both}
 @keyframes crate-turn{0%{transform:perspective(380px) rotateY(-30deg) scale(.68)}45%{transform:perspective(380px) rotateY(16deg) scale(1.08)}85%{transform:perspective(380px) rotateY(0deg);filter:brightness(1.85)}100%{opacity:0;transform:translateY(1em) scale(.86)}}
 .container-stage.opening .container-crate:before{animation:crate-lid .8s ease-out forwards}
 .container-stage.opening{animation:crate-flash 1s ease-out}
 .container-reward{animation:reward-in .6s ease-out;padding:18px;border:1px solid #e6b657;border-radius:8px;background:#122534;box-shadow:0 0 30px #e6b65735;max-width:90%}
 .container-reward strong{display:block;font-size:25px;color:#ffd369;overflow-wrap:anywhere}.container-reward span{display:block;margin-top:12px}
 @keyframes crate-wait{to{transform:translateY(-5px) rotate(2deg)}}
 @keyframes crate-lid{to{transform:translateY(-65px) rotate(-18deg);opacity:0}}
 @keyframes crate-flash{35%{background:#b9edff;box-shadow:inset 0 0 80px white}}
 @keyframes reward-in{from{opacity:0;transform:translateY(25px) scale(.85)}to{opacity:1;transform:none}}
 @media(prefers-reduced-motion:reduce){.container-stage,.container-crate,.container-crate:before,.container-reward{animation:none!important}}
 `;document.head.append(animationStyle);
 function stage(){dialog.querySelector('.container-stage')?.remove();const s=document.createElement('div');s.className='container-stage waiting';s.setAttribute('role','status');s.setAttribute('aria-label',t('Открываем контейнер…','Opening container…'));const box=document.createElement('div');box.className='container-crate';box.setAttribute('aria-hidden','true');s.append(box);dialog.insertBefore(s,dialog.children[1]||null);return s;}
 async function reveal(s,result){s.className='container-stage opening';if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)await new Promise(r=>setTimeout(r,900));const reward=document.createElement('div');reward.className='container-reward';const name=document.createElement('strong');name.textContent=result.paint;const detail=document.createElement('span');detail.textContent=result.duplicate?t('Повтор · +50 кристаллов','Duplicate · +50 crystals'):t('Добавлено в ваш инвентарь','Added to your inventory');reward.append(name,detail);
  if(window.previewWardrobeReward&&result.paint&&!document.querySelector('#steel-hangar')?.hidden){
   const view=document.createElement('button');view.className='preview-reward';view.textContent=t('Осмотреть в 3D','Inspect in 3D');
   view.onclick=()=>{dialog.close();window.previewWardrobeReward(result.paint);};
   reward.append(view);
   const hint=document.createElement('small');hint.textContent=t('Выход по Esc или двойному касанию','Esc or double tap to return');reward.append(hint);
  }
  s.replaceChildren(reward);s.setAttribute('aria-label',name.textContent+' · '+detail.textContent);}
 function visibility(){const garage=document.body.dataset.tankiScene==='Garage';bar.hidden=!profile||!garage;if(!garage&&dialog.open)dialog.close();}
 window.addEventListener('tanki-scene',visibility);
 function update(p){profile=p;visibility();bar.textContent=t('Танкоины: ','Tankoins: ')+Number(p.tankcoins||0).toLocaleString(en()?'en-US':'ru-RU')+t(' · Контейнеры',' · Containers');const name=document.querySelector('.auth-account span');if(name)name.style.color=p.cosmetics?.includes('gold-name')?'#ffd369':'';}
 window.addEventListener('tanki-profile',e=>update(e.detail));
 new MutationObserver(()=>{if(profile)update(profile);}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 function button(label,fn){const b=document.createElement('button');b.textContent=label;b.style.cssText='display:block;width:100%;margin-top:14px;padding:12px;background:#e6b657;border:0;border-radius:5px;color:#101b25;cursor:pointer;font:600 15px system-ui';b.onclick=fn;dialog.append(b);return b;}
 function offer(label,fn,type){
  const b=button(label,fn);
  const badges={
   premium:['#ffbf4e','M7 13 15 20 24 7 33 20 41 13 36 32H12ZM13 35H35V39H13Z'],
   name:['#ffe5a2','M24 4 30 17 44 19 34 29 36 43 24 36 12 43 14 29 4 19 18 17Z'],
   container:['#76e7d2','M5 10H43V18H5ZM7 21H41V39H7ZM20 21V30H28V21Z']
  };
  const [tone,path]=badges[type];b.classList.add('offer');b.style.setProperty('--tone',tone);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');
  svg.innerHTML='<path fill="#081c26" stroke="currentColor" d="M24 1 46 13V35L24 47 2 35V13Z"/><path fill="currentColor" fill-rule="evenodd" transform="translate(6 6) scale(.75)" d="'+path+'"/>';
  b.prepend(svg);return b;
 }
 function render(){dialog.replaceChildren();const title=document.createElement('h2');title.textContent=t('Танкоины','Tankoins');dialog.append(title);
  const text=document.createElement('p');text.textContent=t('Баланс: ','Balance: ')+(profile.tankcoins||0)+'. '+t('Выдаёт администратор. Оплаты деньгами нет.','Granted by an administrator. No real-money payments.');dialog.append(text);
  const premium=document.createElement('p');premium.textContent=t('Премиум: +150% кристаллов за сетевой бой.','Premium: +150% crystals per online battle.');if(profile.premiumUntil>Date.now())premium.textContent+=' '+t('До ','Until ')+new Date(profile.premiumUntil).toLocaleString(en()?'en-US':'ru-RU');dialog.append(premium);
  offer(t('7 дней премиума · 100 танкоинов','7 days premium · 100 tankoins'),()=>buy('premium','7days'),'premium');
  const gold=offer(t('Золотое имя в панели аккаунта · 50','Golden name in account bar · 50'),()=>buy('cosmetic','gold-name'),'name');gold.disabled=profile.cosmetics?.includes('gold-name');if(gold.disabled)gold.textContent=t('Золотое имя приобретено','Golden name owned');
  const odds=document.createElement('p');odds.textContent=t('Контейнер: случайная окраска или скин. Шансы указаны в списке наград. Повтор: 50 кристаллов.','Container: random paint or skin. See reward probabilities below. Duplicate: 50 crystals.');dialog.append(odds);const rewards=document.createElement('details'),summary=document.createElement('summary');summary.textContent=t('Возможные окраски','Possible paints');const list=document.createElement('p');list.textContent=profile.paintOdds?profile.paintOdds.map(p=>p.name+' — '+(p.chance*100).toFixed(2)+'%').join(', '):(profile.availablePaints||[]).join(', ');rewards.append(summary,list);dialog.append(rewards);
  const owned=profile.containers?.paint||0;
  offer(owned?t('Открыть бесплатно · в наличии: ','Open free · available: ')+owned:t('Открыть контейнер · 150 кристаллов','Open container · 150 crystals'),()=>buy('container','paint'),'container');
  button(t('Закрыть','Close'),()=>dialog.close());const status=document.createElement('p');status.id='shop-status';status.setAttribute('role','status');dialog.append(status);
 }
 async function buy(category,item){if(busy)return;busy=true;const opening=category==='container'?stage():null;dialog.querySelectorAll('button').forEach(b=>b.disabled=true);try{
  const response=await fetch('/player/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({category,item,revision:profile.revision})});const data=await readServer(response);
  if(!response.ok)throw Error(en()?({400:'Not enough tankoins or item unavailable.',409:'Profile changed. Close and reopen the shop.',401:'Please sign in again.'}[response.status]||'Request failed.'):data.error);
  update(data);if(opening)await reveal(opening,data.lastContainer);render();if(opening)dialog.insertBefore(opening,dialog.children[1]||null);document.getElementById('shop-status').textContent=category==='container'?t('Окраска: ','Paint: ')+data.lastContainer.paint+(data.lastContainer.duplicate?t(' · повтор, +50 кристаллов',' · duplicate, +50 crystals'):''):t('Покупка сохранена','Purchase saved');
 }catch(e){render();document.getElementById('shop-status').textContent=e.message;}finally{busy=false;}}
 bar.onclick=async()=>{try{const r=await fetch('/auth/me',{cache:'no-store'});if(r.ok){update(await r.json());render();dialog.showModal();}}catch{bar.textContent=t('Нет связи — повторить','Offline — retry');}};
 // The script can finish loading after the first profile event.
 if(!new URLSearchParams(location.search).has('auth'))fetch('/auth/me',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(p=>{if(p&&document.body.classList.contains('in-game'))update(p);}).catch(()=>{});
})();
