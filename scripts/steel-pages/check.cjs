const {chromium}=require('playwright');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
const p=await browser.newPage({viewport:{width:844,height:390},locale:'ru-RU',deviceScaleFactor:1,hasTouch:true});
await p.addInitScript(()=>{
 Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});
 Object.defineProperty(navigator,'deviceMemory',{get:()=>4});
 // Only in this test browser. No wrappers in the game.
 const frames=window.__draws=[];
 const triangles=window.__battleMeshes=new Set();
 let calls=0,blits=0,last=0;
 const api=WebGL2RenderingContext.prototype;
 let switches=0,duplicates=0;
 const active=new WeakMap(),use=api.useProgram;
 api.useProgram=function(program){
  if(active.get(this)===program)duplicates++;
  switches++;active.set(this,program);
  return use.call(this,program);
 };
 for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','blitFramebuffer']){
  const original=api[name];
  api[name]=function(...args){if(name.startsWith('drawElements')&&args[0]===this.TRIANGLES&&/Battle$/.test(document.body?.dataset.tankiScene||''))triangles.add(args[1]/3);
   if(name==='blitFramebuffer')blits++;else calls++;return original.apply(this,args)};
 }
 function measure(time){
  if(calls&&/Battle$/.test(document.body?.dataset.tankiScene||'')){
   if(last)frames.push({ms:time-last,calls,blits,switches,duplicates});
   last=time;
  }
  calls=blits=switches=duplicates=0;
  requestAnimationFrame(measure);
 }
 requestAnimationFrame(measure);
});
const atlas=Number(process.env.ATLAS||0);let atlasReady=false;const operation=Number(process.env.OPERATION||0);let ironReady=false;let mobileTarget,convoy=false,shells=false;
p.setDefaultTimeout(360000);let effects=false,errors=[];const forge=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{const loaded=m.text().match(/FORGE27 loaded (\d+)/);if(loaded)forge.add(Number(loaded[1]));
if(m.text().includes('WARDEN_V18:'))effects=true;
if(/Exception:|shader error|shader is not supported/i.test(m.text()))errors.push(m.text().slice(0,120));
const count=m.text().match(/WARDEN_V25 shells (\d+) -> (\d+)/);
if(count&&Number(count[1])>Number(count[2])&&Number(count[2])>0)shells=true;
const target=m.text().match(/WARDEN_V25: replay=False target=(\d+)/i);
if(target)mobileTarget=Number(target[1]);
if(m.text().includes('WARDEN_V25 escort route'))convoy=true;
if(m.text().includes("IRON25 mode "+operation+" strips "))ironReady=true;
if(m.text().includes("ATLAS26 "+atlas+" "))atlasReady=true;
if(/ATLAS26|IRON25|WARDEN_V25|WARDEN_V23|WARDEN_V18|error|failed|exception|ready|WARDEN_V17|TANKI_|warn|unsupported/i.test(m.text()))console.log(m.text().slice(0,180))});
p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())})
await p.goto((process.argv[2]||'http://localhost:8177/site/')+'?perf=1');await p.evaluate(()=>document.querySelector('[data-play]').click());
const click=async s=>{console.log('waiting',s);await p.waitForFunction(s=>document.querySelector(s)?.getBoundingClientRect().width>0&&!document.querySelector(s).disabled,s);await p.evaluate(s=>document.querySelector(s).click(),s)};
await p.waitForSelector('#steel-hangar [data-action=rooms]');
await p.screenshot({path:process.argv[3]+'.garage.png'});
await click('#steel-hangar [data-action=rooms]');await p.waitForSelector("[data-cup=ChernobylBattle]");if(await p.locator("[data-cup]").count()!==6)throw Error("Missing CTF sector");await p.screenshot({path:process.argv[3]+".rooms.png"});if(!process.env.BASELINE&&await p.locator('[data-iron]').count()!==5)throw Error('Missing iron operations');
if(await p.locator('[data-atlas]').count()!==7)throw Error('Missing atlas menu');
if(atlas){
 if(process.env.NIGHT)await p.locator('.iron-head select').first().selectOption({index:1});
 await p.locator('[data-atlas="'+atlas+'"]').scrollIntoViewIfNeeded();
 await p.screenshot({path:process.argv[3]+'.atlas.png'});
 await click('[data-atlas="'+atlas+'"]');
}else await click(operation?'[data-iron="'+operation+'"]':'[data-cup=ChernobylBattle]');await click('.sw-enter');
await p.waitForFunction(scene=>document.body.dataset.tankiScene===scene&&window.tankiArena?.readyState===1,atlas?'HeliosBattle':'ChernobylBattle');
await p.waitForFunction(()=>window.wardenMetrics?.fps>0);
const sample=()=>p.evaluate(()=>({fps:window.wardenMetrics?.fps,width:document.querySelector('canvas').width,height:document.querySelector('canvas').height,auto:window.wardenPilot.read()[13]}));
await p.screenshot({path:process.argv[3]+'.spawn.png'});
const before=await sample();console.log('First sample',before);
if(before.auto!==1)throw Error('Adaptive default disabled');
await p.waitForTimeout(14500);
console.log("Device profile",await p.evaluate(()=>[window.wardenPilot.read()[12],navigator.hardwareConcurrency,matchMedia('(pointer:coarse)').matches]));
if(process.env.COMPARE_SIZE)await p.waitForFunction(()=>document.getElementById("unity-canvas").width===549);
console.log("Benchmark resolution",await sample());
await p.evaluate(()=>{window.__draws.length=0});
await p.waitForFunction(()=>window.__draws.length>=72);
console.log('72 battle frames',await p.evaluate(()=>{
 const sample=window.__draws.slice(0,72);
 const result={};
 for(const field of ['ms','calls','blits','switches','duplicates']){
  const values=sample.map(x=>x[field]).sort((a,b)=>a-b);
  result[field]=[(values[35]+values[36])/2,values[68]];
 }
 return JSON.stringify(result);
}));
if(process.env.BASELINE){if(errors.length)throw Error(errors.join(' '));await p.screenshot({path:process.argv[3]});return;}
// Titan and Smoky now use procedural meshes. Validate a rendered LOD for each part
// instead of expecting the obsolete Forge cache keys for the hull and weapon.
await p.waitForSelector('.sw-instruments:not([hidden])',{timeout:15000});
const rendered=await p.evaluate(()=>Array.from(window.__battleMeshes));
for(const sizes of [[4380,1892,1548],[852,504,404],[1412,348,200]]){
 if(!sizes.some(n=>rendered.includes(n)))throw Error('Missing Vanguard draw '+sizes+' among '+rendered);
}
console.log('Vanguard hull, turret, barrel drawn');
const required=[118,120,122,124,126];
if(operation===2)required.push(36,37);
if(atlas)required.push(78,80,82,84);
if(atlas===6)required.push(38,62,104,105);
console.log('Forge parts',JSON.stringify([...forge]));
for(const id of required)if(!forge.has(id))throw Error('Missing Forge part '+id);
const expectedTarget=await p.evaluate(()=>matchMedia('(pointer:coarse)').matches?60:30);
if(mobileTarget!==expectedTarget)throw Error('Unexpected mobile FPS target '+mobileTarget+', expected '+expectedTarget);
if(!ironReady||(atlas?!atlasReady:(!shells||(!operation&&!convoy))))throw Error('Mission or escort not detected '+[ironReady,convoy]);
await p.waitForFunction(()=>document.querySelector('output:not([hidden])')?.textContent.includes('RAF p95')||Array.from(document.querySelectorAll('output')).some(el=>el.textContent.includes('RAF p95')));

async function toggle(key,expected){
 await p.evaluate(name=>document.querySelector('#unity-canvas').focus(),key);
 await p.keyboard.press(key);
 await p.waitForFunction(bits=>(window.wardenPilot.read()[3]&768)===bits,expected);
 await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))));
 console.log('Optics key',key,'mask',expected);
}
await toggle('n',512);
await p.screenshot({path:process.argv[3]+'.night.png'});
await toggle('v',768);
await p.screenshot({path:process.argv[3]+'.thermal.png'});
await toggle('n',256);
await toggle('v',0);
await p.keyboard.down('w');
await p.keyboard.down('a');
await p.keyboard.down('Space');
try{
 await p.waitForTimeout(5600);
 await p.screenshot({path:process.argv[3]+'.drive.png'});
}finally{
 for(const key of ['w','a','Space'])await p.keyboard.up(key);
}
console.log('Under load',await sample());console.log('Connected',await p.evaluate(()=>[window.tankiArena.readyState,window.tankiArena.peer.account.name]));await p.screenshot({path:process.argv[3]||'online.png'});
if(!effects||errors.length||!await p.evaluate(()=>window.tankiArena.readyState===1)) throw Error('Smoke failed '+errors.join(' '));
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
