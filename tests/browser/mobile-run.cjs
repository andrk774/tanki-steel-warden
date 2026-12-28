'use strict';
// Local guest build. Usage: node mobile-run.cjs http://127.0.0.1:3000/ OUTPUT [Station Sector1]
// Each scene gets a fresh Chromium context. Optional WINDOWS=2, PRESET=mobile60 or eco,
// CHECK_LIGHTS=1 for a post-measurement native v39 North Station shader smoke test.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {chromium}=require('playwright');
const [url,dest,...scenes]=process.argv.slice(2);
if(!url||!dest)throw Error('Usage: node mobile-run.cjs http://127.0.0.1:PORT/ OUTPUT [Station Sector1]');
const site=new URL(url);
assert(['127.0.0.1','localhost','[::1]'].includes(site.hostname)&&['http:','https:'].includes(site.protocol),'Use a localhost guest build');
if(!scenes.length)scenes.push('Station');
const maps=['Sandbox','Foundry','Quarry','Polar','Ruins','Forest','Volcano','Port','Neon','Helios','Lock','Pripyat','Chernobyl','Station','Breakwater','Mesa','Aurora','Glacier'];
for(const scene of scenes)assert(maps.includes(scene)||/^Sector[0-3]$/.test(scene),'Unknown scene: '+scene);
const windows=Number(process.env.WINDOWS||1),preset=process.env.PRESET||'default';
assert(Number.isInteger(windows)&&windows>=1&&windows<=3,'WINDOWS must be 1 to 3');
assert(['default','mobile60','eco','color','cinema'].includes(preset),'Unknown PRESET');
const viewport={width:844,height:390}, warmup=5000, duration=15000, dpr=Number(process.env.DPR||1);
const out=path.resolve(dest);
fs.mkdirSync(out,{recursive:true});
const log=(...v)=>{const line=[new Date().toISOString(),...v.map(s=>typeof s==='string'?s:JSON.stringify(s))].join(' ');console.log(line);fs.appendFileSync(path.join(out,'run.log'),line+'\n')};
const save=(name,data)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(data,null,2)+'\n');
const round=n=>Math.round(n*100)/100;
function summary(a){
 const sorted=a.slice().sort((a,b)=>a-b),at=q=>sorted[Math.ceil(q*a.length)-1];
 if(!a.length)return {n:0};
 return {n:a.length,min:round(sorted[0]),median:round(at(.5)),mean:round(a.reduce((x,y)=>x+y,0)/a.length),p95:round(at(.95)),max:round(at(1))};
}
function installProbe(){
 const pilot=window.wardenPilot,read=pilot.read,dials=window.wardenDials,packet=pilot.packet;
 const hud=document.querySelector('.sw-instruments'),canvas=document.querySelector('#unity-canvas');
 const run=window.bench39={polls:0,shots:0,reloadMin:100,draws:0,clock:null,weapon:null,net:null};
 // PilotControls.Poll is guarded by Time.frameCount in Unity. Count those calls only.
 // Never poll the input function ourselves: a read consumes button transitions.
 pilot.read=function(...args){
   const a=read.apply(this,args);
   if(document.hidden||hud.hidden)return a;
   run.polls++;if(a[2])run.shots++;
   const p=run.sample;
   if(p&&!p.done){
    const t=performance.now();
    if(p.start===null)p.start=t;
    p.frames.push(t-p.start);
    const m=window.wardenMetrics;
    if(m&&m!==run.last&&m.fps>0){
      p.metrics.push({t:Math.round(t-p.start),fps:m.fps,allocatedMiB:m.allocatedMiB,texturesMiB:m.texturesMiB,
       width:canvas.width,height:canvas.height,lights:window.wardenStation39,grade:canvas.dataset.grade||null});
      run.last=m;
    }
    if(t-p.start>=p.duration){p.done=true;p.endClock=run.clock;p.elapsed=t-p.start}
   }
   return a;
 };
 window.wardenDials=function(...args){
   const r=dials.apply(this,args);
   if(args[0]){
    run.draws++;run.hp=args[1];run.weapon=args[6];run.reload=args[5];run.clock=args[10];
    if(run.shots>0)run.reloadMin=Math.min(run.reloadMin,args[5]);
   }else if(run.sample&&!run.sample.done)run.sample.interrupted=true;
   return r;
 };
 pilot.packet=function(p){
   if(p.type==='state'&&p.cup)run.net={count:p.players?.length,started:p.started,finished:p.finished,sector:p.cup.sector,sport:p.cup.sport};
   return packet.call(this,p);
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&run.sample&&!run.sample.done)run.sample.interrupted=true});
 window.addEventListener('blur',()=>{if(run.sample&&!run.sample.done)run.sample.interrupted=true});
 run.begin=ms=>{
   run.last=window.wardenMetrics;
   const p=run.sample={start:null,duration:ms,frames:[],raf:[],metrics:[],done:false,startClock:run.clock,interrupted:false};
   function tick(t){
     if(p.done||run.sample!==p)return;
     if(p.start!==null&&t>=p.start)p.raf.push(t-p.start);
     requestAnimationFrame(tick);
   }
   requestAnimationFrame(tick);
 };
}
function state(){
 const q=s=>document.querySelector(s),c=q('#unity-canvas'),hud=q('.sw-instruments'),r=window.bench39||{};
 const {fps,adaptive,shadows,range,low,cinema,touch}=window.wardenPilot?.pref||{};
 return {scene:document.body?.dataset.tankiScene,buffer:c?[c.width,c.height]:null,metrics:window.wardenMetrics,
   visible:!document.hidden,focused:document.hasFocus(),hud:hud&&!hud.hidden,clock:r.clock,weapon:r.weapon,reload:r.reload,
   armor:r.hp,controllerPolls:r.polls,firePolls:r.shots,minReload:r.reloadMin,net:r.net,stationBatches:window.wardenStation39,
   grade:c?.dataset.grade||null,preferences:{fps,adaptive,shadows,range,low,cinema,touch},pageError:q('#error')?.innerText?.slice(0,220)};
}
async function runScene(browser,scene){
 const current=maps.includes(scene)?scene+'Battle':'HeliosBattle';
 const team=['Station','Mesa','Breakwater','Aurora','Glacier'].includes(scene);
 const start=Date.now(),errors=[],warnings=[],report={url,scene,viewport,hasTouch:true,emulated:true,deviceScaleFactor:dpr,
   softwareWebGL:true,preset,warmup,duration,windows:[],errors,warnings};
 const p=await browser.newPage({locale:'ru-RU',viewport,isMobile:true,hasTouch:true,deviceScaleFactor:dpr});
 p.setDefaultTimeout(60000);
 const say=(...args)=>log(scene,...args);
 const fail=t=>{t=String(t).slice(0,420);if(!errors.includes(t)){errors.push(t);say('ERROR',t)}};
 const shot=name=>p.screenshot({path:path.join(out,scene+name+'.jpg'),quality:90,scale:'css',timeout:22000});
 let phase='starting';
 const step=(s,info='')=>{phase=s;say(s,info)};
 const heartbeat=setInterval(()=>say('progress',phase,Math.round((Date.now()-start)/1000)+'s elapsed'),12000);
 p.on('pageerror',e=>fail(e.message));
 p.on('dialog',async d=>{fail(d.message());await d.dismiss().catch(()=>{})});
 p.on('crash',()=>fail('Renderer crash'));
 p.on('response',r=>{
   if(r.status()>=400)fail(r.status()+' '+r.url());
   else if(r.url().includes('/Build/'))say('WebGL',r.status(),r.url().split('/').pop());
 });
 p.on('console',m=>{
   const t=m.text().trim().slice(0,420);
   if(/exception:|shader error|shader is not supported|abort\(|runtimeerror|out of memory|context lost|failed to compile|compilation failed|couldn't open file/i.test(t))fail(t);
   else if(/TANKI_GARAGE_READY|FRONT_VIEW|SANDBOX_READY|WARDEN_V25:|ATLAS26|STATION_CINEMA/i.test(t))say('Unity',t);
   else if((m.type()==='warning'||m.type()==='error')&&warnings.length<25&&!warnings.includes(t))warnings.push(t);
 });
 const wait=(fn,args,timeout=60000)=>p.waitForFunction(fn,args,{timeout,polling:250});
 try{
   step('open',url);
   await p.addInitScript(pref=>{
     Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});
     Object.defineProperty(navigator,'deviceMemory',{get:()=>4});
     if(pref!=='default'){
       const low=pref==='eco'||pref==='mobile60';
       localStorage.setItem('warden.pilot.3',JSON.stringify({touch:true,adaptive:true,low,
        shadows:low?0:1,range:low?140:220,fps:pref==='eco'?30:60,cinema:low?0:pref==='color'?1:2}));
     }
   },preset);
   await p.goto(url,{waitUntil:'domcontentloaded'});
   await p.locator('.sw-hero [data-play]').first().tap();
   step('waiting for the real WebGL hangar');
   await wait(()=>window.unityInstance&&!document.querySelector('#steel-hangar')?.hidden&&document.querySelector('#steel-hangar .map')?.style.backgroundImage,undefined,160000);
   await p.evaluate(installProbe);
   report.client=await p.evaluate(()=>{
     const canvas=document.querySelector('#unity-canvas'),gl=canvas.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
     return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER),webgl2:!!gl,
       width:innerWidth,height:innerHeight,coarse:matchMedia('(pointer:coarse)').matches,cores:navigator.hardwareConcurrency,
       memory:navigator.deviceMemory,version:typeof config!=='undefined'?config.productVersion:null,unity:typeof config!=='undefined'?config.codeUrl:null};
   });
   step('hangar',report.client);assert(report.client.webgl2&&report.client.coarse,'WebGL2 or touch emulation is unavailable');
   if(team){
     // Objective matches have respawns. A solo Blitz defeat can freeze the battle behind a results panel.
     for(const s of ['#steel-hangar [data-action=rooms]','[data-steel="'+current+'"]','.sw-enter']){
       await p.locator(s).first().tap();
     }
   }else if(maps.includes(scene)){
     const target=maps.indexOf(scene),direction=target>10?'previous':'next';
     for(let i=0;i<21;i++){
       const prev=await p.locator('#steel-hangar .map').evaluate(m=>m.style.backgroundImage);
       if(prev.includes(current+'.webp'))break;
       assert(i<20,'Card not found: '+scene);
       await p.locator('#steel-hangar [data-action='+direction+']').evaluate(b=>b.click());
       await wait(v=>document.querySelector('#steel-hangar .map').style.backgroundImage!==v,prev,30000);
     }
     step('selected',await p.locator('#steel-hangar .map').innerText());
     // Existing Blitz action selects the same three-enemy mission and auto-starts.
     await p.evaluate(()=>{document.querySelector('#unity-canvas').focus();window.unityInstance.SendMessage('Game language','HangarAction','blitz')});
   }else{
     for(const s of ['#steel-hangar [data-action=rooms]','[data-sport="2"]','[data-sector="'+scene.slice(-1)+'"]','[data-rig="1"]','.sw-enter'])await p.locator(s).first().tap();
   }
   step('waiting for '+current);
   await wait(k=>document.body.dataset.tankiScene===k,current,140000);
   await p.locator('#unity-canvas').focus();
   step('waiting for an active HUD and a Unity frame report');
   await wait(()=>window.wardenMetrics?.fps>0&&bench39.draws>0&&!document.querySelector('.sw-instruments').hidden,undefined,90000);
   if(team||!maps.includes(scene))await wait(()=>window.tankiArena?.readyState===1&&bench39.net?.started,undefined,45000);
   report.before=await p.evaluate(state);step('HUD',report.before);
   if(!maps.includes(scene)){
     assert.equal(report.before.net?.count,12);assert.equal(report.before.net?.sector,+scene.slice(-1));assert.equal(report.before.net?.sport,2);
   }
   const fire=p.locator('.pilot-touch .shoot');
   await fire.waitFor({state:'visible',timeout:10000});
   const rect=await fire.boundingBox();assert(rect&&rect.width>0);
   const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
   assert(x>0&&x<viewport.width&&y>0&&y<viewport.height,'Fire button outside viewport');
   const input=await p.context().newCDPSession(p);
   step('touch fire', {x,y});
   await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
   try{
     await wait(()=>bench39.shots>0&&bench39.reloadMin<100,undefined,15000);
   }finally{
     await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await input.detach();
   }
   report.fire=await p.evaluate(state);step('shot and reload confirmed',report.fire);
   await delay(warmup);
   for(let w=0;w<windows;w++){
     step('measuring '+(w+1)+'/'+windows+' for '+duration+' ms');
     await p.evaluate(ms=>bench39.begin(ms),duration);
     await wait(()=>bench39.sample.done,undefined,duration+30000);
     const sample=await p.evaluate(()=>bench39.sample),end=await p.evaluate(state);
     const diff=arr=>arr.slice(1).map((n,i)=>n-arr[i]);
     const summary15={frames:sample.frames.length-1,elapsedMs:round(sample.elapsed),
       gameFps:round(1000*(sample.frames.length-1)/sample.elapsed),gameFrameMs:summary(diff(sample.frames)),
       unityFps:summary(sample.metrics.map(m=>m.fps)),rafIntervals:sample.raf.length-1,rafMs:summary(diff(sample.raf)),
       rafFps:sample.raf.length>1?round(1000*(sample.raf.length-1)/(sample.raf.at(-1)-sample.raf[0])):null,
       interrupted:sample.interrupted,startClock:sample.startClock,endClock:sample.endClock,end};
     // Functional success and the performance goal are separate results.
     summary15.reached30=summary15.gameFps>=30;
     summary15.within33msP95=summary15.gameFrameMs.p95<=1000/30;
     summary15.reachedTarget=summary15.gameFps>=.96*end.preferences.fps;
     report.windows.push({...summary15,sample});save(scene,report);say('window',summary15);
     assert(end.visible&&end.hud&&end.focused&&!sample.interrupted,'Measurement interrupted');
     if(team||!maps.includes(scene))assert(end.net?.started&&!end.net.finished&&end.net.count>=2,'Team match stopped');
     else assert(end.armor>0,'Solo pilot was destroyed');
     assert.notEqual(sample.startClock,sample.endClock,'The battle timer stalled');
     assert.equal(end.scene,current);assert(end.weapon&&end.clock,'Missing weapon or timer');
     assert(sample.metrics.length>=3&&summary15.frames>=3,'Insufficient Unity samples');
   }
   await shot('');
   if(scene==='Station'&&process.env.CHECK_LIGHTS==='1'){
     step('checking native v39 tiers after FPS measurement');
     report.native=[];
     for(const tier of [2,1,0]){
       await p.evaluate(cinema=>{
         Object.assign(wardenPilot.pref,{cinema,fps:60,adaptive:false,low:false,shadows:1,night:false,thermal:false});
         dispatchEvent(new Event('pilot-settings'));
       },tier);
       await wait(k=>window.wardenStation39===k,tier,20000);
       const result=await p.evaluate(state);
       report.native.push(result);say('station graphics',result);
       await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
       await shot(['-eco','-color','-cinema'][tier]);
     }
   }
   assert.equal(errors.length,0,'Errors during run');
   report.pass=true;step('PASS');
 }catch(e){
   report.pass=false;process.exitCode=1;fail(e.message);report.failurePhase=phase;
   report.failureInfo=await p.evaluate(state).catch(()=>null);
   await shot('-error').catch(()=>{});
 }finally{
   clearInterval(heartbeat);await p.close().catch(()=>{});save(scene,report);
 }
 return {scene,pass:report.pass,errors,windows:report.windows.map(({sample,...rest})=>rest)};
}
async function main(){
 const mesa=process.env.MESA==='1';
 const backend=mesa?['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11','--ignore-gpu-blocklist','--disable-gpu-watchdog']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'];
 const bin=process.env.CHROME_PATH||'/usr/bin/chromium';
 log('CPU Chromium mobile simulation',bin,backend,viewport,{url,dpr,preset,windows});
 const browser=await chromium.launch({headless:true,executablePath:bin,args:backend,env:{...process.env,LIBGL_ALWAYS_SOFTWARE:'1',LP_NUM_THREADS:process.env.LP_NUM_THREADS||'2'}});
 try{
   const reports=[];
   for(const scene of scenes){reports.push(await runScene(browser,scene));save('summary',reports)}
 }finally{await browser.close()}
}
main().catch(e=>{log('FAIL',e.stack);process.exitCode=1});
