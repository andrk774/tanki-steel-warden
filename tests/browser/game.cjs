'use strict';
// Run only with a real built WebGL player and exported geometry. Never substitute a fixture loader.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createServer}=require('../../serve-webgl.cjs');
const {client}=require('../helpers/client.cjs');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function main(){
 assert(fs.existsSync('Builds/WebGL/index.html'),'Build WebGL first');
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'warden-webgl-'));
 const server=createServer({admin:{directory}});
 const bots=[],report=[];
 let browser,interval;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
  const pages=[];
  for(let i=0;i<2;i++){
   const page=await browser.newPage({viewport:{width:1280,height:720}});
   page.setDefaultTimeout(120000);
   const res=await page.request.post(url+'/auth/register',{data:{username:'pilot'+i,password:'test-warden-pass'}});
   assert.equal(res.status(),200);
   await page.goto(url);await page.locator('[data-play]').first().click();
   await page.locator('#steel-hangar [data-action=rooms]').waitFor();pages.push(page);
  }
  for(let cycle=0;cycle<11;cycle++){
   const map=cycle===10?'StationBattle':['SandboxBattle','FoundryBattle','QuarryBattle'][cycle%3];
   if(map==='StationBattle'){
    await pages[0].evaluate(()=>{
     Object.assign(wardenPilot.pref,{cinema:2,shadows:1,low:false,adaptive:false,fps:60});
     window.dispatchEvent(new Event('pilot-settings'));
    });
   }
   // Open both room lists before reserving. On software WebGL, loading the
   // second garage can otherwise consume the first client's reservation.
   await Promise.all(pages.map(async page=>{
    await page.locator('#steel-hangar [data-action=rooms]').click();
    await page.locator('.sw-lobby select').first().selectOption(map);
   }));
   for(const page of pages){
    await page.locator('.sw-lobby-controls button').first().click();
    await page.locator('.sw-enter').waitFor();
   }
   await Promise.all(pages.map(page=>page.locator('.sw-enter').click()));
   await Promise.all(pages.map(p=>p.waitForFunction(m=>document.body.dataset.tankiScene===m&&window.tankiArena?.readyState===1,map)));
   // WebSocket.OPEN precedes server acceptance of the join packet.
   const joined=()=>[...server.arena.rooms].find(([,r])=>r.map===map&&r.players.size===2);
   const deadline=Date.now()+10000;
   while(!joined()&&Date.now()<deadline)await pause(50);
   const pair=joined();
   assert(pair,'both Unity players must join the same room');
   for(let i=0;i<6;i++){
    const res=await fetch(url+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'load'+cycle+'_'+i,password:'local-test-only'})});
    const bot=await client({url},res.headers.get('set-cookie').split(';')[0],{room:pair[0],map,revision:3});
    bots.push(bot);await bot.wait(p=>p.type==='welcome');
   }
   interval=setInterval(()=>{for(const bot of bots)bot.send({type:'input',drive:1,turn:.35,aim:0,pitch:.1,fire:true});},50);
   const page=pages[0];await page.bringToFront();
   await page.locator('#unity-canvas').focus();
   await page.evaluate(()=>{
    window.wardenMetrics=null;
    document.addEventListener('keydown',()=>document.documentElement.requestFullscreen(),{once:true});
   });
   await page.keyboard.press('F8');
   await page.waitForFunction(()=>!!document.fullscreenElement);
   await page.mouse.wheel(0,-120);await page.keyboard.press('Home');
   await page.locator('#unity-canvas').focus();
   await page.keyboard.press('Enter');
   await page.locator('.server-chat-panel[open]').waitFor();
   await page.keyboard.press('Escape');
   await page.locator('.server-chat-panel').waitFor({state:'hidden'});
   await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});
   // The bridge consumes taps as a bit mask. Two P presses within one
   // slow frame would collapse into a single pause. Observe both reads.
   await page.locator('#unity-canvas').focus();
   await page.evaluate(()=>{
    const pilot=window.wardenPilot,read=pilot.read;
    window.pauseReads=0;
    pilot.read=function(){
     const sample=read.call(this);
     if(sample[3]&16 && ++window.pauseReads===2)pilot.read=read;
     return sample;
    };
   });
   for(const count of [1,2]){
    await page.keyboard.press('p');
    await page.waitForFunction(n=>window.pauseReads>=n,count);
   }
   await page.evaluate(()=>{window.wardenMetrics=null;});
   await page.waitForFunction(()=>window.wardenMetrics?.fps>0);
   const frames=await page.evaluate(()=>new Promise(resolve=>{
    const start=performance.now(),d=[];let last=start;
    function next(now){d.push(now-last);last=now;if(now-start<5000)return requestAnimationFrame(next);
     d.sort((a,b)=>a-b);resolve({unity:window.wardenMetrics,p95:d[Math.floor(.95*d.length)],fps:d.length*1000/(now-start),heap:performance.memory?.usedJSHeapSize});}
    requestAnimationFrame(next);
   }));
   assert.equal(pair[1].players.size,8);
   report.push({cycle,map,...frames});console.log(report.at(-1));
   fs.writeFileSync('Builds/frames.json',JSON.stringify(report,null,2));
   if(map==='StationBattle'){
    await page.waitForFunction(()=>document.querySelector('#unity-canvas').dataset.grade==='StationBattle'
      && !document.querySelector('.sw39-live').hidden);
    assert.equal(await page.evaluate(()=>window.wardenStation39),2,'station shader and two batches in WebGL');
   }
   await page.screenshot({path:'Builds/quality-'+map+'.png'});
   clearInterval(interval);await Promise.all(bots.splice(0).map(c=>c.close()));
   for(const p of pages){
    await p.bringToFront();await p.locator('#unity-canvas').focus();
    const rect=await p.locator('#unity-canvas').boundingBox();
    const click=(x,y)=>p.mouse.click(rect.x+x*rect.width/1600,rect.y+y*rect.height/900);
    await click(1500,48);await pause(350);await click(930,580);
    await p.locator('#steel-hangar [data-action=rooms]').waitFor();
   }
  }
 }finally{
  clearInterval(interval);await browser?.close();
  for(const ws of server.arena.wss.clients)ws.terminate();
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));fs.rmSync(directory,{recursive:true,force:true});
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
