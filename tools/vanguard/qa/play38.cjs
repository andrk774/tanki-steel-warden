'use strict';
// Real WebGL. No changes to the simulation, clock, account state or Unity callbacks.
// node tools/vanguard/qa/play38.cjs http://127.0.0.1:8382/ /tmp/frames 1 3
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const [address,out,sport='1',sector='3']=process.argv.slice(2);
assert(address&&out&&[sport,sector].every(n=>/^[0-3]$/.test(n)));
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',
  args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
 const errors=[];
 const page=await browser.newPage({viewport:{width:960,height:540},isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:'ru-RU'});
 page.setDefaultTimeout(60000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()});
 page.on('console',m=>{
  const s=m.text().slice(0,300);
  if(/exception:|shader error|shader is not supported|abort\(|runtimeerror|out of memory|context lost/i.test(s))errors.push(s);
  if(/TANKI_|ATLAS26|WARDEN_V|SANDBOX_READY|GARAGE_PREVIEW/.test(s))console.log(s.trim());
 });
 const shot=file=>page.screenshot({path:path.join(out,file+'.jpg'),quality:90,scale:'css',timeout:40000});
 const tap=q=>{console.log('tap',q);return page.locator(q).first().tap()};
 const until=fn=>page.waitForFunction(fn,null,{timeout:110000});
 const limited=!!process.env.ROUTE_ONLY;
 try{
  await page.addInitScript(()=>{
   Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});
   Object.defineProperty(navigator,'deviceMemory',{get:()=>4});
  });
  await page.goto(address,{waitUntil:'domcontentloaded'});
  await tap('[data-play]');
  await page.waitForSelector('#steel-hangar [data-action=rooms]',{timeout:150000});
  await page.waitForTimeout(900);
  if(!limited){
   await shot('hangar');
   await tap('#league38-open');
   await page.locator('#league38 section .l38-event').first().waitFor({timeout:8000});
   await shot('league');
   await tap('#league38 .l38-close');
   await tap('.bay-tools .atelier');
   await tap('.design-finish [data-finish="7"]');
   await tap('[data-piece="tower"]');
   await tap('[data-finish="9"]');
   await tap('[data-piece="modules"]');
   await tap('[data-finish="8"]');
   assert.equal(await page.locator('.wd-device').count(),17);
   await shot('skins');
   await tap('.save-style');
   await page.waitForTimeout(1000);
   await tap('.bay-tools .studio');
   for(const rig of ['walker','heavy','loadout']){
    await tap('.camera-'+rig);
    await page.waitForTimeout(800);
    await shot(rig);
   }
   await tap('.camera-exit');
   await tap('.bay-tools .atelier');
   await tap('[data-piece="body"]');
   await page.locator('[data-finish="7"][aria-pressed=true]').waitFor();
   await tap('.discard');
  }
  await page.evaluate(()=>{
   const pilot=window.wardenPilot,receive=pilot.packet;
   window.checked={casts:[],packets:0};
   pilot.packet=function(packet){
    const c=window.checked;
    if(packet.type==='welcome')c.id=packet.id;
    if(packet.type==='state'){
     c.packets++;c.cup=packet.cup;c.started=packet.started;
     c.count=packet.players.length;c.active=packet.requiredSeconds;
     const p=packet.players.find(q=>q.id===c.id);
     if(p?.skillCooldowns)p.skillCooldowns.forEach((s,i)=>{if(s>0)c.casts[i]=true});
    }
    return receive.call(this,packet);
   };
  });
  await tap('#steel-hangar [data-action=rooms]');
  await tap('[data-sport="'+sport+'"]');
  await tap('[data-sector="'+sector+'"]');
  await shot('selector');
  await tap('[data-rig="'+(sector==='2'?'2':'1')+'"]');
  await tap('.sw-enter');
  await until(()=>window.checked.started&&window.tankiArena?.readyState===1&&window.wardenMetrics?.fps>0);
  await page.locator('#skills38:not([hidden])').waitFor();
  await page.waitForTimeout(900);
  await shot('front');
  await tap('[data-skill="shield"]');
  await tap('[data-skill="drone"]');
  await tap('[data-skill="emp"]');
  await tap('[data-skill="jump"]');
  await until(()=>window.checked.casts.filter(Boolean).length===4);
  await shot('jet');
  const report=await page.evaluate(()=>{
   const c=window.checked;
   return {sport:c.cup.sport,sector:c.cup.sector,count:c.count,packets:c.packets,active:c.active,casts:c.casts,
    name:c.cup.title,hud:document.querySelector('.sw-task').innerText,coats:document.querySelectorAll('.mod[data-finish]').length};
  });
  console.log(JSON.stringify(report));
  assert.equal(report.sport,+sport);assert.equal(report.sector,+sector);
  assert.equal(report.count,12);assert.equal(report.active,10);
  if(!limited)assert.equal(report.coats,4);
  assert.deepEqual(errors,[]);
 }catch(e){
  await shot('failure').catch(()=>{});console.error(errors);throw e;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
