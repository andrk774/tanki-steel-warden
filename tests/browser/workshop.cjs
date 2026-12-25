'use strict';
// Real WebGL smoke test, isolated local profile. Run after packing WebGLStaging.
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {chromium}=require('playwright');
const {createServer}=require('../../serve-webgl.cjs');
(async()=>{
 const output=process.env.SW_SCREENSHOT_DIR;
 if(output)fs.mkdirSync(output,{recursive:true});
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'steel-workshop-test-'));
 const root=path.resolve(__dirname,'../../Builds',process.env.SW_LIVE?'WebGL':'WebGLStaging');
 const server=createServer({root,admin:{directory}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true,args:process.env.SW_EGL?['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11','--ignore-gpu-blocklist','--disable-gpu-watchdog']:['--enable-unsafe-swiftshader']});
  const ctx=await browser.newContext({viewport:{width:1280,height:760},deviceScaleFactor:Number(process.env.SW_DPR)||1});
  const reg=await ctx.request.post(url+'/auth/register',{data:{username:'Workshop',password:'local-workshop-test'}});
  assert.equal(reg.status(),200);
  const p=await ctx.newPage(),errors=[],events=[];p.setDefaultTimeout(150000);
  const shot=async name=>{await p.waitForTimeout(950);if(output)await p.screenshot({path:path.join(output,name+'.png'),timeout:120000})};
  p.on('pageerror',e=>errors.push(e.message.slice(0,200)));
  p.on('console',m=>{
   const msg=m.text();if(/Error|failed|warning/i.test(msg))console.log(msg.slice(0,180));
   if(/WORKSHOP_|SANDBOX_READY|SANDBOX_TANK: player|ARENA_JOIN|TANKI_GARAGE_READY/.test(msg)){
    console.log(msg.trim().slice(0,160));events.push(msg);
   }
   if(/Exception:|RuntimeError:|Shader error|is not supported on this GPU|Aborted\(/i.test(msg)){
    errors.push(msg.slice(0,200));console.log(errors.at(-1));
   }
  });
  try{
   async function start(){
    await p.goto(url,{waitUntil:'domcontentloaded'});
    await p.locator('[data-play]').first().click({timeout:20000});
    await p.locator('#steel-hangar .atelier').waitFor({timeout:360000});
    await p.locator('.atelier').click();
   }
   const val=id=>p.locator('#wd-'+id).inputValue();
   const select=(id,v)=>p.locator('#wd-'+id).selectOption(v);
   await start();
   for(const [id,n] of [['bodyModel',11],['towerModel',16],['bay',5]]){
    assert.equal(await p.locator('#wd-'+id+' option').count(),n);
   }
   assert.equal(await val('bodyModel'),'');
   const gauges=await p.locator('.gauges').textContent();
   assert(gauges.length>0);
   if(process.env.SW_CHECK_MODELS){
    // Wait for Unity to report each new preview. A DOM selection alone isn't sufficient.
    for(const piece of ['bodyModel','towerModel']){
     const id='#wd-'+piece;
     const choices=await p.locator(id+' option').evaluateAll(nodes=>nodes.map(n=>n.value).filter(Boolean));
     for(const choice of choices){
      const from=events.length;
      await p.selectOption(id,choice);
      for(let i=0;i<60 && !events.slice(from).some(e=>e.includes(choice));i++)await p.waitForTimeout(100);
      assert(events.slice(from).some(e=>e.includes('WORKSHOP_PREVIEW:')&&e.includes(choice)),choice);
     }
     await p.selectOption(id,'');
    }
   }
   await select('bodyModel','Hull_0937');await p.waitForTimeout(500);
   await select('towerModel','Turret_0043_Smoky');
   await select('bay','3');await shot('classic');
   assert(await p.locator('.doors').isDisabled());
   await p.locator('.discard').click();await p.locator('.atelier').click();
   assert.equal(await val('bodyModel'),'');assert.equal(await val('bay'),'0');
   await select('bodyModel','Hull_1016_Ares');await select('towerModel','Turret_0908_Gauss');
   await select('bay','4');await shot('winter');
   await select('bodyModel','Hull_0958');await select('towerModel','Turret_0908_Gauss');
   await p.locator('[data-finish="5"]').click();
   await p.locator('.save-style').click();await shot('equipped');
   assert.equal(await p.locator('.gauges').textContent(),gauges);
   await p.locator('.studio').click();await shot('inspect');await p.keyboard.press('Escape');
   await p.waitForTimeout(1600);
   await start();
   assert.equal(await val('bodyModel'),'Hull_0958');
   assert.equal(await val('towerModel'),'Turret_0908_Gauss');
   assert.equal(await val('bay'),'4');
   await select('bodyModel','');await p.waitForTimeout(550);
   await select('towerModel','');await select('bay','0');
   await shot('original');await p.locator('.discard').click();
   await p.locator('#steel-hangar [data-action=training]').click();
   await p.waitForFunction(()=>document.body.dataset.tankiScene==='SandboxBattle',null,{timeout:300000});
   for(let i=0;i<120&&!server.arena.rooms.size;i++)await p.waitForTimeout(250);
   const room=[...server.arena.rooms.values()][0];
   assert(room?.training);
   const player=[...room.players.values()][0];
   assert.equal(player.hull,'Wasp');assert.equal(player.gun,'Smoky');
   await p.locator('#unity-canvas').focus();await p.mouse.move(665,324);
   await p.waitForTimeout(1800);
   let distance=0;
   for(const key of ['w','s']){
    const {x,z}=player;
    await p.keyboard.down(key);await p.keyboard.down('Space');
    for(let i=0;i<24;i++){
     await p.waitForTimeout(200);
     distance=Math.max(distance,Math.hypot(player.x-x,player.z-z));
     if(distance>=2 && player.shotsFired>0)break;
    }
    await p.keyboard.up('Space');await p.keyboard.up(key);
    if(distance>=2 && player.shotsFired>0)break;
   }
   console.log('Server reported movement',distance.toFixed(2),'and shots',player.shotsFired);
   await shot('battle');
   assert(distance>=2 && player.shotsFired>0);
   assert(events.some(s=>s.includes('WORKSHOP_BATTLE: Hull_0958')&&s.includes('Turret_0908_Gauss')));
   assert(events.some(s=>s.includes('WORKSHOP_BAY: Garage_0039_Winter')));
   assert(events.some(s=>s.includes('WORKSHOP_BAY: Garage_0128_Garage')));
   assert(events.some(s=>s.includes('SANDBOX_READY')));
   assert.deepEqual(errors,[]);
   console.log('PASS workshop: cancel, apply, reload, training, camera and hangar switch');
  }catch(error){console.log(await p.locator('body').innerText({timeout:4000}).catch(()=>''));await shot('failed').catch(()=>{});throw error;}
 }finally{
  await browser?.close();
  for(const ws of server.arena.wss.clients)ws.terminate();
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  fs.rmSync(directory,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
