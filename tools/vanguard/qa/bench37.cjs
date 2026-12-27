'use strict';
// Usage: node tools/vanguard/qa/bench37.cjs http://127.0.0.1:8370/ OUTPUT [844x390]
// Optional COUNTERS=1 records draw calls and triangle submissions in a separate run.
// MEASURE_SECONDS=45 extends the 15-second default for a sustained run.
// CDP touch input drives the actual Unity player. No simulated clock or game state edits.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const [address,out,screen='844x390']=process.argv.slice(2);
assert(address&&out&&/^\d+x\d+$/.test(screen),'Expected URL, output directory and optional WIDTHxHEIGHT');
const [width,height]=screen.split('x').map(Number);
const seconds=Number(process.env.MEASURE_SECONDS||15);
assert(Number.isInteger(seconds)&&seconds>=10&&seconds<=90,"Expected 10–90 seconds");
const url=new URL(address);url.searchParams.delete('perf');
fs.mkdirSync(out,{recursive:true});
const save=(file,data)=>fs.writeFileSync(path.join(out,file),JSON.stringify(data,null,2)+'\n');
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
function stats(values){
 const a=[...values].sort((x,y)=>x-y);
 const percentile=q=>a[Math.ceil(q*a.length)-1];
 return {samples:a.length,mean:mean(a),median:(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2,p10:percentile(.1)};
}
function cadence(times){
 const dt=times.slice(1).map((v,i)=>v-times[i]);
 const tail=dt.sort((x,y)=>y-x).slice(0,Math.ceil(dt.length*.01));
 return {frames:times.length,meanHz:1000/mean(dt),low1Hz:1000/mean(tail),worstMs:dt[0]};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',
  args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
 const errors=[];
 try{
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:'ru-RU'});
  page.setDefaultTimeout(130000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()});
  page.on('console',m=>{
   const s=m.text().slice(0,260);
   if(/exception:|shader error|shader is not supported|abort\(|runtimeerror|out of memory|context lost/i.test(s))errors.push(s);
   if(/TANKI_|ATLAS26|WARDEN_V|SANDBOX_READY/.test(s))console.error(s.trim());
  });
  const shot=file=>page.screenshot({path:path.join(out,file),scale:'css',timeout:40000});
  try{
   await page.addInitScript(()=>{
    Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});
    Object.defineProperty(navigator,'deviceMemory',{get:()=>4});
   });
   if(process.env.COUNTERS==='1')await page.addInitScript(()=>{
    // Test instrumentation only. Do not ship counters on the public site or
    // mix timings with and without these hooks when comparing frame rates.
    const gl=WebGL2RenderingContext.prototype;
    for(const [name,index,instances] of [
     ['drawArrays',2],['drawElements',1],['drawRangeElements',3],['drawArraysInstanced',2,3],['drawElementsInstanced',1,4]
    ]){
     const draw=gl[name];if(!draw)continue;
     gl[name]=function(){
      const b=window.probe;
      if(b?.active&&this.canvas.id==='unity-canvas'){
       const count=arguments[index],mode=arguments[0];
       const triangles=mode===4?Math.floor(count/3):mode===5||mode===6?Math.max(0,count-2):0;
       b.calls=(b.calls||0)+1;
       b.triangles=(b.triangles||0)+triangles*(instances===undefined?1:arguments[instances]);
      }
      return draw.apply(this,arguments);
     };
    }
   });
   await page.goto(url.href,{waitUntil:'domcontentloaded'});
   const tap=selector=>page.locator(selector).first().tap();
   await tap('[data-play]');
   await page.locator('#steel-hangar [data-action=rooms]').waitFor();
   await page.evaluate(()=>{
    const w=window,api=w.wardenPilot,packet=api.packet,read=api.read;
    const b=w.probe={frames:[],raf:[],unity:[],states:0,fired:0,speed:0};
    api.packet=function(m){
     if(m.type==='welcome')b.id=m.id;
     if(m.type==='state'){
      b.state=m;
      if(b.active){
       b.states++;
       const p=m.players.find(q=>q.id===b.id);
       b.speed=Math.max(b.speed,Math.abs(p?.speed||0));
       b.fired+=m.shots.filter(s=>s.id===b.id&&!s.impactOnly).length;
      }
     }
     return packet.call(this,m);
    };
    // WardenPoll calls this once per rendered Unity frame. Also capture each
    // distinct ~2s Unity FPS report once, independent of browser RAF cadence.
    api.read=function(){
     if(b.active){
      b.frames.push(performance.now());
      if(w.wardenMetrics!==b.previous&&w.wardenMetrics?.fps>0){
       b.previous=w.wardenMetrics;
       b.unity.push({...b.previous,ms:performance.now()-b.start});
      }
     }
     return read.call(this);
    };
   });
   await tap('#steel-hangar [data-action=rooms]');
   await tap('[data-rig="1"]');
   await tap('.sw-enter');
   await page.waitForFunction(()=>document.body.dataset.tankiScene==='HeliosBattle'&&
    window.tankiArena?.readyState===1&&window.probe.state?.started&&window.wardenMetrics?.fps>0);
   await page.locator('.sw-instruments:not([hidden])').waitFor({timeout:30000});
   console.error('Warmup 5s');
   await page.waitForTimeout(5000);
   const cdp=await page.context().newCDPSession(page);
   const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   const points=[];
   for(const [i,name] of ['drive','shoot'].entries()){
    const box=await page.locator('.pilot-touch .'+name).boundingBox();assert(box,name);
    points.push({id:i+1,x:box.x+box.width*.5,y:box.y+box.height*(i?.5:.12)});
    await touch('touchStart',points);
   }
   console.error('Measuring movement and fire '+seconds+'s');
   const data=await page.evaluate(async duration=>{
    const b=window.probe,w=window,canvas=document.querySelector('#unity-canvas');
    const size=()=>[canvas.width,canvas.height],initialSize=size(),input=w.wardenPilot.read();
    const gl=canvas.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');
    const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown';
    b.previous=w.wardenMetrics;b.start=performance.now();b.active=true;
    requestAnimationFrame(function tick(t){if(b.active){b.raf.push(t);requestAnimationFrame(tick)}});
    await new Promise(done=>setTimeout(done,duration));
    b.active=false;
    const elapsedMs=performance.now()-b.start,p=b.state;
    return {renderer,initialSize,size:size(),elapsedMs,input:input.slice(0,3),states:b.states,shots:b.fired,maxSpeed:b.speed,
     scene:document.body.dataset.tankiScene,atlas:p.cup?.atlas,rig:p.players.find(a=>a.id===b.id)?.rig,
     teams:[0,1].map(t=>p.players.filter(q=>q.team===t).length),active:!p.finished&&w.tankiArena?.readyState===1&&!document.hidden,
     target:input[12],adaptive:input[13],shadows:input[14],range:input[15],low:input[16],cores:navigator.hardwareConcurrency,
     calls:b.calls,triangles:b.triangles,frames:b.frames,raf:b.raf,unity:b.unity};
   },seconds*1000);
   await shot('battle.png');await touch('touchEnd',[]);
   save('samples.json',data);
   assert(data.active&&data.scene==='HeliosBattle'&&data.atlas===8&&data.rig===1);
   assert.deepEqual(data.teams,[6,6]);assert.equal(data.cores,4);
   assert(data.input[0]>.35&&data.input[2]===1&&data.maxSpeed>0&&data.shots>0,'Drive/fire not confirmed');
   assert(data.states>1&&data.unity.length>=3&&data.raf.length>=3&&data.frames.length>=3,'Not enough samples');
   assert.deepEqual(errors,[]);
   const {frames,raf,unity,...meta}=data;
   const summary={screen,version:browser.version(),...meta,unityFPS:stats(unity.map(m=>m.fps)),
    game:{...cadence(frames),intervalFPS:1000*frames.length/data.elapsedMs},raf:cadence(raf)};
   if(process.env.COUNTERS==='1'){
    assert(data.calls>frames.length&&data.triangles>data.calls);
    summary.callsPerFrame=data.calls/frames.length;
    summary.trianglesPerFrame=data.triangles/frames.length;
   }
   save('summary.json',summary);console.log(JSON.stringify(summary));
  }catch(e){
   await shot('failed.png').catch(()=>{});
   save('failure.json',{error:e.message,errors});console.error(errors);throw e;
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
