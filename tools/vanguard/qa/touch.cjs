'use strict';
// Use an isolated browser with a local server and a real Unity WebGL build.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [url,out,...scenes]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',
  args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
 try{
  for(const scene of scenes){
   const mobile=process.env.DESKTOP!=='1';
   const p=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},
    locale:'ru-RU',isMobile:mobile,hasTouch:mobile,deviceScaleFactor:Number(process.env.DPR||1)});
   p.setDefaultTimeout(145000);
   const errors=[],save=suffix=>p.screenshot({path:path.join(out,scene+'-'+suffix+'.png'),scale:'css',timeout:80000});
   p.on('pageerror',e=>{console.log('JS',e.message);errors.push(e.message)});
   p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   p.on('console',m=>{
    const s=m.text().slice(0,235);
    if(/Exception:|shader error|shader is not supported|abort\(|RuntimeError|Out of memory/i.test(s))errors.push(s);
    if(/error|except|TANKI_|WARDEN_V25|shader|ready|failed/i.test(s))console.log(s);
   });
   p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()});
   if(mobile)await p.addInitScript(()=>{
    Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});
    Object.defineProperty(navigator,'deviceMemory',{get:()=>4});
   });
   try{
    console.log('loading',scene);
    await p.goto(url+'?perf=1',{waitUntil:'domcontentloaded'});
    await p.waitForSelector('[data-play]');await save('home');
    if(mobile&&!process.env.BASELINE){
     const play=await p.locator('.sw-hero [data-play]').boundingBox();
     assert(play&&play.y>=0&&play.y+play.height<=390,'Landscape play button');
    }
    if(!process.env.BASELINE)assert.equal(await p.locator('[href="catalog/"]').first().textContent(),'3D-каталог · 63');
    const click=async selector=>{
     const el=p.locator(selector).first();await el.waitFor({state:'visible'});
     if(mobile)await el.tap();else await el.click();
    };
    await click('[data-play]');
    await p.waitForSelector('#steel-hangar [data-action=rooms]');if(!process.env.BASELINE)await save('garage');
    await p.evaluate(()=>{
     const old=window.wardenPilot.packet;
     window.battleStates=0;
     window.wardenPilot.packet=function(msg){
      if(msg.type==='welcome')window.localPilot=msg.id;
      if(msg.type==='state'){window.battleState=msg;window.battleStates++}
      return old.call(this,msg);
     };
    });
    await click('#steel-hangar [data-action=rooms]');
    const rig=scene==='HeliosBattle'?Number(process.env.RIG||1):0;
    const card=rig?'[data-rig="'+rig+'"]':scene==='ChernobylBattle'?'[data-cup=ChernobylBattle]':'[data-steel='+scene+']';
    await p.waitForSelector(card);await p.locator(card).scrollIntoViewIfNeeded();await save('rooms');
    await click(card);await p.waitForSelector('.sw-enter');
    assert.doesNotMatch(await p.locator('.sw-lobby-selected').innerText(),/undefined/);
    if(rig){
     assert.match(await p.locator('.sw-lobby-selected').innerText(),rig===1?/Шагоход/:/Бастион/);
     await save('reservation');
    }
    await click('.sw-enter');
    await p.waitForFunction(s=>document.body.dataset.tankiScene===s&&window.tankiArena?.readyState===1,scene);
    console.log('connected',scene);
    await p.waitForFunction(()=>window.battleState?.started&&window.wardenMetrics?.fps>0);
    await p.waitForSelector('.sw-instruments:not([hidden])',{timeout:30000});await save('spawn');
    const cdp=await p.context().newCDPSession(p);
    const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    if(mobile){
     const points=[];
     for(const [i,name] of ['drive','shoot'].entries()){
      const b=await p.locator('.pilot-touch .'+name).boundingBox();assert(b);
      points.push({x:b.x+b.width*.5,y:b.y+b.height*(i?.5:.12),id:i+1});
      await touch('touchStart',points);
     }
     const a=await p.evaluate(()=>window.wardenPilot.read().slice(0,3));console.log('touch',a);
     assert(a[0]>.35&&a[2]===1,'multi-touch drive and fire');
    }else{await p.keyboard.down('w');await p.keyboard.down('Space')}
    await p.waitForTimeout(2200);await save('drive');
    if(mobile)await touch('touchEnd',[]);else{await p.keyboard.up('w');await p.keyboard.up('Space')}
    await p.evaluate(()=>{window.bench=[];let last;function frame(t){if(last)window.bench.push(t-last);last=t;if(window.bench.length<48)requestAnimationFrame(frame)}requestAnimationFrame(frame)});
    await p.waitForFunction(()=>window.bench.length>=48);
    const summary=await p.evaluate(()=>{
     const canvas=document.querySelector('#unity-canvas');
     const gl=canvas.getContext('webgl2'),info=gl?.getExtension('WEBGL_debug_renderer_info');
     return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'unknown',scene:document.body.dataset.tankiScene,states:window.battleStates,tanks:window.battleState.players.length,
      connected:window.tankiArena?.readyState===1,adaptive:window.wardenPilot.read()[13],target:window.wardenPilot.read()[12],
      size:[canvas.width,canvas.height],fps:window.wardenMetrics.fps,rafHz:48000/window.bench.reduce((a,b)=>a+b),released:window.wardenPilot.read().slice(0,3)};
    });
    console.log(JSON.stringify({summary,errors}));
    assert(summary.connected&&summary.scene===scene&&summary.tanks===(rig?12:20)&&summary.adaptive===1);
    if(rig){
      const match=await p.evaluate(()=>({local:window.localPilot,players:window.battleState.players,arena:window.battleState.cup.atlas}));
      assert.equal(match.arena,8);
      assert.equal(match.players.find(a=>a.id===match.local).rig,rig);
      for(const side of [0,1])assert.equal(match.players.filter(a=>a.team===side).length,6);
    }
    assert.deepEqual(summary.released,[0,0,0]);assert.deepEqual(errors,[]);
    await save('battle');
   }catch(e){console.log('failure',scene,errors);console.log(e.message);await save('failed').catch(()=>{});throw e}finally{await p.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
