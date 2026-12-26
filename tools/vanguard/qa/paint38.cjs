'use strict';
// node tools/vanguard/qa/paint38.cjs
// Run the production workshop and pilot HUD without a Unity build, server or LFS assets.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright');
const {hulls,guns}=require('../../../network/economy.cjs');
const template=path.resolve(__dirname,'../../../Assets/WebGLTemplates/TankiGarage');
const finishes=['Phantom','Boreal','Obsidian','Valkyrie','Industrial','Cyber','Glacier','Caldera','Pulsar'];
const equipment={name:'Pilot',map:'HeliosBattle',index:0,total:1,title:'Helios',hull:'Titan',gun:'M65 Vulcan',
 module:'Spider',paint:'',paints:['Frost'],armor:100,shield:50,speed:20,style:{}};
const finishFor=(i,offset)=>(i+offset)%finishes.length+1;
const partSkins=[...hulls.map((part,i)=>({part,finish:finishFor(i,2)})),
 ...guns.map((part,i)=>({part,finish:finishFor(i,4)}))];
const moduleSkins=Array.from({length:17},(_,i)=>finishFor(i,6));

async function mount(page,lang){
 // The fixture needs only local CSS and scripts. Block all asset and profile requests.
 await page.route('**/*',route=>route.abort());
 await page.setContent('<!doctype html><html lang="'+lang+'"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>'+
  '<body class="in-game" data-tanki-scene="Garage"><canvas id="unity-canvas" tabindex="0"></canvas></body></html>');
 for(const name of ['interface.css','pilot.css','hangar.css'])await page.addStyleTag({path:path.join(template,name)});
 await page.evaluate(()=>{
  window.commands=[];
  window.unityInstance={SendMessage(target,method,message){
   if(target!=='Game language'||method!=='HangarAction'||!message.startsWith('style:'))throw Error('Unexpected Unity command '+message);
   const [,action,raw]=message.match(/^style:([^:]+)(?::(.*))?$/);
   window.commands.push({action,payload:raw?JSON.parse(raw):null});
  }};
 });
 for(const name of ['pilot.js','hangar.js'])await page.addScriptTag({path:path.join(template,name)});
 assert(await page.evaluate(data=>window.wardenHangar(JSON.stringify(data)),equipment),'Garage failed to mount');
}
async function dials(page,skins,lang,touch,palette){
 const ids=[0,7,3,5];
 const visible=touch?'.pilot-touch .mod':'.sw-slots>div';
 const result=await page.evaluate(({ids,touch,visible})=>{
  document.body.dataset.tankiScene='HeliosBattle';
  window.wardenPilot.pref.touch=touch;
  window.dispatchEvent(new Event('tanki-scene'));
  window.wardenDials(1,100,100,50,50,100,'Smoky','Ready','Helios','CTF','2:59',
   ids.map((id,i)=>(id<<9)|[0,256|8,5,0][i]));
  return [...document.querySelectorAll(visible)].map(el=>{
   const css=getComputedStyle(el);
   return {id:+el.dataset.module,visible:!!el.getClientRects().length,finish:el.hasAttribute('data-finish'),
    coat:css.getPropertyValue('--finish38'),band:css.getPropertyValue('--band38'),
    name:touch?el.getAttribute('aria-label'):el.querySelector('span').textContent,
    icon:css.getPropertyValue('--sw-mark'),shadow:css.boxShadow,
    active:el.classList.contains('boosted'),cooldown:el.classList.contains('recharging')};
  });
 },{ids,touch,visible});
 assert.equal(result.length,4);
 for(const [i,node] of result.entries()){
  const id=ids[i],skin=skins[id];
  assert(node.visible,'Hidden equipped module '+id);
  assert.equal(node.id,id);assert.equal(node.finish,skin>0);
  assert.equal(node.active,i===1);assert.equal(node.cooldown,i===2);
  assert.match(node.icon,/svg/);
  if(skin){
   const [coat,band]=palette[skin-1];
   assert.equal(node.coat,coat);assert.equal(node.band,band);assert.match(node.shadow,/inset/);
  }
 }
 assert.equal(result[0].name.trim(),lang==='ru'?'Мина-паук':'Spider');
}
async function exercise(browser,lang,touch){
 const ru=lang==='ru',tr=(a,b)=>ru?a:b;
 const page=await browser.newPage({locale:tr('ru-RU','en-US'),hasTouch:touch,
  viewport:touch?{width:844,height:390}:{width:1366,height:768},reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(5000);
 try{
  await mount(page,lang);
  const drawer=page.locator('.design-drawer');
  const open=async()=>{
   const launcher=page.locator('.atelier');
   assert.equal(await launcher.textContent(),tr('Мастерская','Workshop'));
   if(touch)await launcher.tap();else await launcher.click();
   assert.equal(await drawer.getAttribute('aria-label'),tr('Мастерская','Workshop'));
   assert.equal(await drawer.locator('.save-style').textContent(),tr('Применить','Apply'));
   assert.equal(await drawer.locator('.discard').textContent(),tr('Отмена','Cancel'));
   assert.deepEqual(await drawer.locator('.piece-tab').allTextContents(),tr(['Корпус','Пушка','Модули'],['Hull','Gun','Modules']));
  };
  const tab=key=>drawer.locator('[data-piece="'+key+'"]').click();
  const select=value=>drawer.locator('#wd-target').selectOption(String(value));
  const finish=n=>drawer.locator('[data-finish="'+n+'"]').click();
  const last=()=>page.evaluate(()=>window.commands.at(-1));
  const pressed=async()=>drawer.locator('.wd-swatch[aria-pressed=true]').evaluateAll(nodes=>nodes.map(n=>+n.dataset.finish));
  const restore=()=>drawer.locator('.wd-restore').click();
  const mountSaved=async(style,hull=equipment.hull,gun=equipment.gun)=>{
   assert(await page.evaluate(data=>{
    document.body.dataset.tankiScene='Garage';
    window.dispatchEvent(new Event('tanki-scene'));
    return window.wardenHangar(JSON.stringify(data));
   },{...equipment,style,hull,gun}));
  };
  const paint=page.locator('[data-action=paint] strong');
  await open();
  assert.equal((await last()).action,'editing');
  assert.deepEqual(await drawer.locator('.wd-swatch').allTextContents(),finishes);
  const palette=await drawer.locator('.wd-swatch').evaluateAll(nodes=>
   nodes.map(n=>[n.style.getPropertyValue('--enamel'),n.style.getPropertyValue('--band')]));
  assert.equal(new Set(palette.map(pair=>pair.join('/'))).size,9,'Finishes must be distinguishable');
  assert(palette.flat().every(value=>/^#[0-9a-f]{6}$/i.test(value)));
  for(const [key,parts,offset,base] of [['body',hulls,2,1],['tower',guns,4,2]]){
   await tab(key);
   const options=await drawer.locator('#wd-target option').evaluateAll(nodes=>nodes.map(n=>n.value));
   assert.equal(options[0],'');assert.deepEqual(options.slice(1).sort(),[...parts].sort());
   await finish(base);
   for(const [i,part] of parts.entries()){
    await select(part);
    assert.deepEqual(await pressed(),[base],part+' inherits category');
    const hue=finishFor(i,offset);
    await finish(hue);
    assert.deepEqual(await pressed(),[hue],part+' selected finish');
   }
  }
  await page.waitForFunction(()=>window.commands.at(-1)?.action==='preview'&&window.commands.at(-1).payload.partSkins.length===24);
  assert.deepEqual((await last()).payload.partSkins,partSkins);
  await tab('modules');
  const devices=drawer.locator('.wd-device');
  assert.equal(await devices.count(),17);assert.equal(await drawer.locator('#wd-target option').count(),18);
  assert.equal(await drawer.locator('#wd-target option').first().textContent(),tr('Все модули · 17','All modules · 17'));
  await finish(2);
  assert.deepEqual(await devices.locator('small').allTextContents(),Array(17).fill('Boreal'));
  for(const [id,skin] of moduleSkins.entries()){
   await devices.nth(id).click();
   assert.equal(await drawer.locator('#wd-target').inputValue(),String(id));
   await finish(skin);
   assert.equal(await devices.nth(id).locator('small').textContent(),finishes[skin-1]);
   assert.equal(await devices.nth(id).getAttribute('aria-pressed'),'true');
  }
  await select(-1);assert.deepEqual(await pressed(),[],'Mixed module finishes must not highlight a single swatch');
  assert(await drawer.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'Workshop overflow');
  await drawer.locator('.save-style').click();
  const applied=await last();
  assert.equal(applied.action,'apply');
  const saved=applied.payload;
  assert.equal(saved.body,1);assert.equal(saved.tower,2);
  assert.deepEqual(saved.partSkins,partSkins);assert.deepEqual(saved.moduleSkins,moduleSkins);
  const title=part=>finishes[partSkins.find(p=>p.part===part).finish-1];
  assert.equal(await paint.textContent(),title(equipment.hull)+' / '+title(equipment.gun));
  await dials(page,moduleSkins,lang,touch,palette);
  await mountSaved(saved,'Wasp','T06');
  assert.equal(await paint.textContent(),title('Wasp')+' / '+title('T06'));
  await open();
  await tab('body');await finish(6);
  await tab('modules');await finish(7);
  await drawer.locator('.discard').click();
  assert.equal((await last()).action,'cancel');
  await open();await tab('body');await select('Wasp');
  assert.deepEqual(await pressed(),[partSkins[0].finish]);
  await restore();assert.deepEqual(await pressed(),[saved.body]);
  await tab('modules');
  assert.deepEqual(await devices.locator('small').allTextContents(),moduleSkins.map(n=>finishes[n-1]));
  await select(0);await restore();
  assert.equal(await devices.first().locator('small').textContent(),tr('Штатный','Default'));
  await tab('tower');await finish(9);
  await drawer.locator('.save-style').click();
  const changed=await last();
  assert.equal(changed.action,'apply');
  assert.deepEqual(changed.payload.partSkins,partSkins.slice(1,hulls.length));
  assert.equal(changed.payload.tower,9);
  const expected=[0,...moduleSkins.slice(1)];
  assert.deepEqual(changed.payload.moduleSkins,expected);
  assert.equal(await paint.textContent(),'Phantom / Pulsar');
  await dials(page,expected,lang,touch,palette);
  // A category-wide garage paint clears only that category’s overrides. The
  // global module restore is independent of both pieces and the owned paint.
  await mountSaved(changed.payload);
  await open();await tab('body');
  await drawer.locator('#wd-paint').selectOption('Frost');
  await tab('modules');await restore();
  await drawer.locator('.save-style').click();
  const reset=await last();
  assert.equal(reset.action,'apply');
  assert.equal(reset.payload.body,0);assert.equal(reset.payload.bodyPaint,'Frost');
  assert.equal(reset.payload.tower,9);
  assert.deepEqual(reset.payload.moduleSkins,Array(17).fill(0));
  assert.deepEqual(reset.payload.partSkins,[]);
  assert.equal(await paint.textContent(),'Frost / Pulsar');
  await dials(page,Array(17).fill(0),lang,touch,palette);
  assert.deepEqual(errors,[]);
  console.log('PASS',lang,touch?'touch':'desktop','13 hulls, 11 guns, 17 modules, overrides, preview, apply, discard, equipped HUD');
 }finally{await page.close();}
}
(async()=>{
 assert.equal(hulls.length,13);assert.equal(guns.length,11);
 const executablePath=process.env.CHROME_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 const browser=await chromium.launch({executablePath,headless:true});
 try{
  await exercise(browser,'ru',false);
  await exercise(browser,'en',true);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
