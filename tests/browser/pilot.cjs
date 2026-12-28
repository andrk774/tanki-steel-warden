'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const rules=require('../fixtures/arena-rules.json');
const root=path.resolve(__dirname,'../../Assets/WebGLTemplates/TankiGarage');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  await p.route('http://local.test/**',r=>r.request().url().endsWith('/player/sync')?
   r.fulfill({json:rules}):r.fulfill({contentType:'text/html',body:'<html lang="ru"><meta name="viewport" content="width=device-width"><body class="in-game"><canvas tabindex="0" id="unity-canvas"></canvas></body></html>'}));
  await p.route('**/media/parts/*.webp',r=>r.fulfill({path:path.join(root,'media/parts',path.basename(r.request().url())),contentType:'image/webp'}));
  for(const image of ['warden-arrival.jpg','sector-1.jpg'])
   await p.route('**/'+image,r=>r.fulfill({path:path.join(root,image),contentType:'image/jpeg'}));
  const boot=async()=>{
   await p.goto('http://local.test/');
   for(const name of ['interface.css','pilot.css'])await p.addStyleTag({path:path.join(root,name)});
   await p.addScriptTag({path:path.join(root,'pilot.js')});
  };
  await p.addInitScript(()=>{Object.defineProperty(navigator,'hardwareConcurrency',{value:8});Object.defineProperty(navigator,'deviceMemory',{value:8})});
  await boot();
  assert.equal(await p.evaluate(()=>wardenPilot.read()[13]),1);
  await p.evaluate(()=>{wardenPilot.pref.touch=true;document.body.dataset.tankiScene='ChernobylBattle';window.dispatchEvent(new Event('tanki-scene'));});
  await p.focus('canvas');await p.keyboard.press('v');await p.keyboard.press('n');
  assert.equal(await p.evaluate(()=>wardenPilot.read()[3]&768),768);
  await boot();
  assert.equal(await p.evaluate(()=>wardenPilot.read()[3]&768),768);
  await p.evaluate(()=>{document.body.dataset.tankiScene='ChernobylBattle';window.dispatchEvent(new Event('tanki-scene'))});
  const optics=p.locator('.pilot-optics');
  const thermal=optics.getByRole('button',{name:'Тепловизор',exact:true});
  const night=optics.getByRole('button',{name:'Ночь',exact:true});
  assert.equal(await thermal.getAttribute('aria-pressed'),'true');
  assert.equal(await night.getAttribute('aria-pressed'),'true');
  await thermal.click();
  assert.equal(await thermal.getAttribute('aria-pressed'),'false');
  assert.equal(await p.evaluate(()=>wardenPilot.read()[3]&768),512);
  await night.click();
  assert.equal(await night.getAttribute('aria-pressed'),'false');
  assert.equal(await p.evaluate(()=>wardenPilot.read()[3]&768),0);
  await p.evaluate(()=>localStorage.setItem('warden.pilot.3',JSON.stringify({fps:0,range:-80,adaptive:"no",keys:null,scale:null,dead:100})));
  await boot();
  assert.deepEqual(await p.evaluate(()=>wardenPilot.read().slice(12,17)),[60,1,1,180,0]);
  await p.evaluate(()=>{
    Object.defineProperty(navigator,'getGamepads',{value:()=>{throw new DOMException('blocked','SecurityError')}});
  });
  await p.focus('canvas');
  assert(await p.evaluate(()=>wardenPilot.read().every(Number.isFinite)));
  await p.evaluate(()=>localStorage.clear());
  await boot();
  async function axes(key){
   await p.focus('canvas');await p.keyboard.down(key);await p.keyboard.down('d');
   const state=await p.evaluate(()=>wardenPilot.read());assert.equal(state.length,18);
   await p.keyboard.up(key);await p.keyboard.up('d');return state.slice(0,2);
  }
  assert.deepEqual(await axes('s'),[-1,1]);
  const tab=name=>p.getByRole('button',{name,exact:true}).click();
  await p.evaluate(()=>wardenPilot.open());await tab('Контроллеры');
  await p.getByLabel('Инверсия поворота задним ходом').check();
  await boot();
  assert.deepEqual(await axes('s'),[-1,-1]);assert.deepEqual(await axes('w'),[1,1]);
  await p.keyboard.down('Shift');assert.deepEqual(await axes('s'),[-.45,-.45]);await p.keyboard.up('Shift');
  await p.evaluate(()=>{window.wardenMetrics={fps:47};wardenPilot.packet({type:'pong',sent:performance.now()-120});wardenPilot.packet({type:'state',tick:1})});
  assert.match(await p.locator('.pilot-net').innerText(),/47 FPS.*RTT/);
  await p.evaluate(()=>wardenPilot.open());await tab('Графика');
  await tab('Детализация');
  assert.deepEqual(await p.evaluate(()=>wardenPilot.read().slice(12,17)),[60,1,2,360,0]);
  await tab('Ультра');
  assert.deepEqual(await p.evaluate(()=>wardenPilot.read().slice(12,17)),[90,1,2,440,0]);
  await tab('Баланс');
  assert.deepEqual(await p.evaluate(()=>wardenPilot.read().slice(12,17)),[45,1,1,220,0]);
  await tab('Мобильный 60');
  assert.deepEqual(await p.evaluate(()=>wardenPilot.read().slice(12,17)),[60,1,0,140,1]);
  await tab('Экономия');
  assert.deepEqual(await p.evaluate(()=>wardenPilot.read().slice(12,17)),[30,1,0,140,1]);
  await p.getByLabel('Точка в прицеле').check();
  assert(await p.evaluate(()=>wardenPilot.read()[3]&128));
  await p.getByLabel('Частота кадров и задержка').uncheck();
  assert(await p.locator('.pilot-net').isHidden());
  await tab('Техника');
  await p.getByLabel('Корпус B').selectOption('Titan');
  await p.getByLabel('Орудие B').selectOption('Twins');
  assert.match(await p.locator('.pilot-delta.better').last().textContent(),/0[.,]62/);
  const swap=p.locator('.pilot-swap').last();
  await swap.click();
  assert.equal(await p.getByLabel('Орудие A').inputValue(),'Twins');
  await swap.click();
  await p.waitForFunction(()=>[...document.querySelectorAll('.pilot-stage img')].every(i=>i.naturalWidth>0));
  for(const width of [1280,901,390,320,360]){
   await p.setViewportSize({width,height:width>500?850:1140});
   assert(await p.locator('.pilot-panel nav button').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)));
   assert(await p.locator('dialog').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   if(process.env.PILOT_SHOTS)await p.screenshot({path:path.join(process.env.PILOT_SHOTS,'pilot-'+width+'.png')});
  }
  for(const [label,items] of [['Корпус A',rules.hulls],['Орудие A',rules.weapons]]){
   for(const item of items){
    await p.getByLabel(label).selectOption(item.name);
    await p.getByLabel(label).evaluate(async select=>{
     const img=document.querySelectorAll('.pilot-stage figure:first-child img')[select.closest('article').matches('article:first-of-type')?0:1];
     if(!img.src.endsWith('/'+select.value.replaceAll(' ','-')+'.webp'))throw Error(select.value);
     await img.decode();
     if(img.hidden||!img.naturalWidth)throw Error(select.value);
    });
   }
  }
  await p.locator('summary').first().click();
  assert.equal(await p.locator('tbody').first().locator('tr').count(),rules.hulls.length);
  assert(await p.locator('dialog').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await p.evaluate(()=>{
   window.tankiGarageTarget='Garage';
   window.unityInstance={SendMessage:(target,method,data)=>window.trial={target,method,kit:JSON.parse(data)}};
   document.body.dataset.tankiScene='Garage';
  });
  await tab('Графика');await tab('Техника');
  await p.getByLabel('Корпус B').selectOption('Titan');
  await p.getByLabel('Орудие B').selectOption('Twins');
  await p.locator('.pilot-trial').click();
  const trial=await p.evaluate(()=>window.trial);
  assert.equal(trial.method,'OnTrial');
  assert.equal(trial.kit.hullB,'Titan');assert.equal(trial.kit.gunB,'Twins');
  assert.equal(trial.kit.hullA,rules.hulls[0].name);
  assert.equal(trial.kit.gunA,rules.weapons[0].name);
  assert.deepEqual(errors,[]);
  console.log('PASS pilot console, steering, diagnostics and equipment comparison');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
