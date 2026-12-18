// Keep the startup screen until the garage, not just the WebAssembly loader, is ready.
(()=>{
 'use strict';
 const loading=document.getElementById('unity-loading-bar'),status=document.getElementById('status'),box=document.getElementById('error');
 let ready=false,loaded=false,timer,downloadTimer,started=false;const lines=[];
 const english=()=>document.documentElement.lang==='en';
 const meter=document.getElementById('load-meter'),percent=document.getElementById('load-percent');
 let current=0;
 function setProgress(fraction){
  if(!Number.isFinite(fraction))return;
  current=Math.max(current,Math.min(100,Math.round(100*fraction)));
  document.getElementById('progress').style.width=current+'%';
  meter.setAttribute('aria-valuenow',String(current));
  percent.textContent=current+'%';
 }
 function note(text){lines.push({time:new Date().toISOString(),text:String(text).slice(0,1600)});if(lines.length>80)lines.shift();}
 function finish(){if(!ready||!loaded)return;clearTimeout(timer);clearTimeout(downloadTimer);loading.style.display='none';box.style.display='none';canvas.focus();}
 function problem(text){
  clearTimeout(timer);clearTimeout(downloadTimer);loading.style.display='none';box.replaceChildren();box.style.cssText='display:block;position:fixed;inset:20% 15%;z-index:2000;background:#15202d;padding:28px;overflow:auto;white-space:pre-wrap';
  const p=document.createElement('p');p.textContent=text;box.append(p);
  for(const [label,action] of [[english()?'Reload game':'Перезапустить игру',()=>location.reload()],[english()?'Download diagnostics':'Скачать диагностику',()=>{
   const blob=new Blob([JSON.stringify({url:location.origin+location.pathname,userAgent:navigator.userAgent,ready,loaded,lines},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='tanki-startup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }]]){const b=document.createElement('button');b.textContent=label;b.style.cssText='padding:12px;margin:8px;cursor:pointer';b.onclick=action;box.append(b);}
 }
 const log=console.log.bind(console),error=console.error.bind(console);
 // Unity 2021's loader may replace config.print; observe its console sink too.
 console.log=(...args)=>{log(...args);for(const text of args){note(text);if(String(text).includes('TANKI_GARAGE_READY')){ready=true;finish();}}};
 console.error=(...args)=>{error(...args);for(const text of args){note(text);if(!ready&&/Exception|RuntimeError|abort\(/i.test(String(text)))problem((english()?'Garage startup failed: ':'Ошибка запуска гаража: ')+text);}};
 config.print=text=>console.log(text);config.printErr=text=>console.error(text);
 window.addEventListener('tanki-startup',e=>{
  const detail=e.detail||{};note(detail.state+': '+(detail.message||''));
  if(detail.state==='garage-ready'){ready=true;finish();}
  if(detail.state==='profile-error'&&!ready)problem(detail.message||'Profile unavailable');
 });
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();note('webglcontextlost');problem(english()?'The graphics context was lost. Reload the game.':'Потеряно соединение с графическим ускорителем. Перезапустите игру.');});
 window.addEventListener('error',e=>{note(e.message);if(/wasm|WebGL|RuntimeError|memory/i.test(e.message||''))problem(e.message);});
 function loadingWatchdog(){clearTimeout(downloadTimer);downloadTimer=setTimeout(()=>problem(english()?'Loading has stalled. Check the connection and reload.':'Загрузка остановилась. Проверьте соединение и перезапустите игру.'),90000);}
 window.startTanki=()=>{
  if(started)return;
  started=true;
  loading.querySelector(".load-brand small").textContent=english()?"HANGAR 01":"АНГАР 01";
  document.getElementById('load-version').textContent='v'+config.productVersion;
  status.textContent=(window.tankiText?.('loading')||(english()?'Preparing the hangar':'Подготовка ангара'))+'…';
  loading.hidden=false;
  loadingWatchdog();
  document.body.appendChild(loader);
 };
 loader.onerror=()=>problem(english()?'Could not download the game loader.':'Не удалось скачать загрузчик игры.');
 loader.onload=()=>createUnityInstance(canvas,config,p=>{loadingWatchdog();setProgress(p);}).then(instance=>{
  clearTimeout(downloadTimer);
  setProgress(1);
  window.unityInstance=instance;loaded=true;status.textContent=english()?'Loading profile and garage…':'Загрузка профиля и гаража…';finish();
  if(!ready)timer=setTimeout(()=>{if(ready)return;problem(english()?'The garage did not finish starting. Download diagnostics to investigate.':'Гараж не завершил запуск. Скачайте диагностику для проверки причины.');},30000);
 }).catch(e=>{note(e);problem(String(e));});
})();
