(()=>{
 'use strict';
 const en=()=>document.documentElement.lang==='en';
 const sectors={
  SandboxBattle:[3,'Sandbox','Sandbox','Проверяй перепад высот между западным и восточным флангами.','Watch the change in elevation between the west and east flanks.'],
  FoundryBattle:[1,'Литейная','Foundry','С центральной рампы удобно наблюдать за северными проходами.','The central ramp overlooks the northern approaches.'],
  QuarryBattle:[2,'Карьер','Quarry','Используй силосы как укрытие при смене позиции.','Use the silos as cover when changing position.']
 };
 const panel=document.createElement('section');
 panel.id='sw-deploy';panel.hidden=true;
 panel.innerHTML='<header><b>W</b> STEEL WARDEN <span></span></header><main><small></small><h1></h1><p></p></main><footer><div><strong></strong><output></output></div><progress max="100"></progress></footer>';
 document.body.append(panel);
 const get=s=>panel.querySelector(s);
 let map,timeout;
 function hide(){
  clearTimeout(timeout);map=null;panel.hidden=true;
  document.body.classList.remove('sw-loading-map');
 }
 function label(){
  const info=sectors[map];if(!info)return;
  const english=en();
  get('header span').textContent=(english?'SECTOR  ':'СЕКТОР  ')+String(info[0]).padStart(2,'0');
  get('small').textContent=english?'Deployment':'Выход на позицию';
  get('h1').textContent=info[english?2:1];
  get('p').textContent=info[english?4:3];
  get('strong').textContent=english?'Loading battlefield':'Загрузка карты';
  get('progress').setAttribute('aria-label',get('strong').textContent);
 }
 window.wardenDeploy=(name,progress)=>{
  if(!Object.hasOwn(sectors,name)||progress<0){hide();return;}
  if(map!==name){
   map=name;panel.style.setProperty('--scene','url("sector-'+sectors[name][0]+'.jpg")');
   label();panel.hidden=false;document.body.classList.add('sw-loading-map');
  }
  const pct=Math.min(100,Math.max(0,Math.round(progress*100)));
  get('progress').value=pct;get('output').textContent=pct+'%';
  clearTimeout(timeout);timeout=setTimeout(hide,45000);
 };
 new MutationObserver(label).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('tanki-scene',hide);
 window.addEventListener('webglcontextlost',hide,true);
})();
