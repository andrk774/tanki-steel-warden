'use strict';
// Exercise the actual local WebGL build, using temporary accounts and loopback.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createServer}=require('../../serve-webgl.cjs');
const relay=process.argv.includes('--relay');
const lab=relay||process.argv.includes('--lab');

// Interact with the Unity controls themselves. No bridge that changes game state.
async function checkLab(p,canvas){
 const events=[];
 p.on('console',m=>{
  const tag=m.text().match(/RANGE_(?:LAB|RELAY): (\w+(?:=\d+)?)/);
  if(tag){events.push(tag[1]);console.log('Range event',tag[1]);}
 });
 async function expectEvent(tag,after=0){
  const until=Date.now()+25000;
  while(!events.includes(tag,after)&&Date.now()<until)await p.waitForTimeout(100);
  assert(events.includes(tag,after),'Missing '+tag+' in '+events.slice(after).join(', '));
 }
 async function click(x,y,tag){
  const r=await canvas.boundingBox(),before=events.length;
  await p.mouse.click(r.x+r.width*x/1600,r.y+r.height*y/900,{delay:250});
  if(tag)await expectEvent(tag,before);
 }
 const open=()=>click(155,278,'OPEN'),close=()=>click(1250,191,'CLOSE');
 const free=()=>p.waitForFunction(()=>document.body.dataset.tankiScene==='SandboxBattle'&&
  document.querySelector('.sw-instruments:not([hidden]) time')?.textContent.includes('∞'),null,{timeout:12000});
 const hp=()=>p.locator('.sw-hull').innerText();
 if(relay){
  const action=tag=>click(436,278,tag);
  await action('START');
  await free();
  await p.screenshot({path:'Builds/RelayStart.png'});
  for(const goal of ['PASS','FINISH']){
   for(let attempt=0;attempt<3;attempt++){
    const before=events.length;
    await p.waitForTimeout(350);
    if(goal==='FINISH' && !attempt){
     const beforeKey=events.length;
     await canvas.focus();
     await p.keyboard.press('j',{delay:320});
     await expectEvent('JUMP',beforeKey);
    }else await action('JUMP');
    const until=Date.now()+15000;
    while(!events.slice(before).some(s=>s==='LAND'||s==='RING')&&Date.now()<until)await p.waitForTimeout(100);
    if(events.includes('RING',before))break;
    assert(events.includes('LAND',before),'No landing');
   }
   await expectEvent(goal);
   await p.waitForTimeout(400);
   await p.screenshot({path:'Builds/Relay-'+goal+'.png'});
   if(goal==='PASS')await action('RETURN');
  }
  await action('RETRY');
  await click(155,278);
  await click(1500,51);
  await p.locator('.sw-instruments').waitFor({state:'hidden',timeout:10000});
  await click(960,584,'NO_SCORE');
  console.log('PASS WebGL relay',events.join(' '));
  return;
 }
 const initialHealth=await hp();
 await open();
 await click(446,410,'God=1');
 await click(1154,410,'ReturnFire=1');
 await click(1154,504,'Aim=1');
 await close();
 await free();
 await expectEvent('SHOT');
 await p.waitForTimeout(750);
 assert.equal(await hp(),initialHealth,'return fire damaged an invincible tank');
 const r=await canvas.boundingBox();
 await p.mouse.move(r.x+r.width/2,r.y+r.height/2);
 await p.mouse.down();
 try{await expectEvent('PLAYER_SHOT');await expectEvent('HIT');}
 finally{await p.mouse.up();}
 // Aim at clear ground to the right of the two dummies. L must preserve that ray.
 await canvas.focus();
 await p.mouse.move(r.x+r.width*.79,r.y+r.height*.53);
 await p.waitForTimeout(750);
 const beforeMenu=events.length;
 await p.keyboard.press('l',{delay:280});
 await expectEvent('OPEN',beforeMenu);
 await click(446,624,'WARP');
 await click(800,624,'HOME');
 await click(800,316,'Ghost=1');
 await close();
 await free();
 await p.keyboard.down('w');await p.waitForTimeout(260);await p.keyboard.up('w');
 await open();
 await click(446,316,'Flight=1');
 await click(1154,316,'Turbo=1');
 await click(800,410,'Cloak=1');
 await click(446,504,'Rapid=1');
 await click(800,504,'Damage=1');
 await p.waitForTimeout(350);
 await p.screenshot({path:'Builds/Lab40.png'});
 await canvas.focus();
 await p.keyboard.press('F8');
 await p.keyboard.press('.');
 await p.waitForFunction(()=>window.tankiMovementKeysInstalled&&window.tankiMovementKeysPending===0,null,{timeout:10000});
 await close();
 await free();
 await p.waitForTimeout(700);
 await p.screenshot({path:'Builds/LabCloak40.png'});
 await open();
 await click(800,410,'Cloak=0');
 await close();
 await free();
 await click(86,350);
 await p.keyboard.down('e');await p.waitForTimeout(700);await p.keyboard.up('e');
 await p.keyboard.down('w');await p.waitForTimeout(400);await p.keyboard.up('w');
 await p.screenshot({path:'Builds/LabFlight40.png'});
 await open();
 await click(800,624,'HOME');
 await click(1154,624,'RESET');
 await close();
 await free();
 // Reset clears effects, but the attempt still cannot count towards A/B.
 await p.waitForTimeout(31000);
 await free();
 await click(1500,51);
 await p.locator('.sw-instruments').waitFor({state:'hidden',timeout:10000});
 await click(960,584,'NO_SCORE');
 console.log('PASS WebGL local lab',events.join(' '));
}

(async()=>{
 assert(fs.existsSync('Builds/WebGL/index.html'),'Build and pack the WebGL player first');
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'warden-field-'));
 const server=createServer({admin:{directory}});
 let arenaConnections=0;
 if(lab)server.arena.wss.on('connection',()=>arenaConnections++);
 let browser,p;
 const errors=[];
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  const boot=async name=>{
   p=await browser.newPage({viewport:{width:1280,height:720}});
   p.setDefaultTimeout(80000);
   p.on('pageerror',err=>errors.push(err.message));
   p.on('console',m=>{
    if(/Exception:|RuntimeError|abort\(/.test(m.text()))errors.push(m.text().slice(0,300));
   });
   const res=await p.request.post(url+'/auth/register',{data:{username:name,password:'local-test-password'}});
   assert.equal(res.status(),200);
   await p.addInitScript(()=>localStorage.setItem('tanki.language','ru'));
   await p.goto(url);await p.locator('[data-play]').first().click();
   await p.locator('#steel-hangar [data-action=rooms]').click();
  };
  if(!lab&&!process.argv.includes('--range-only')){
  await boot('field40');
  await p.locator('.convoy-mode').click();
  await p.locator('.titan-sectors [data-sector="1"]').click();
  await p.locator('.sw-lobby .rigs [data-rig="1"]').click();
  await p.locator('.sw-enter').click();
  await p.waitForFunction(()=>window.tankiArena?.readyState===1&&document.querySelector('.sw-task')?.textContent.includes('◇'));
  assert([...server.arena.rooms.values()].some(r=>r.caravan&&r.sport===2&&r.sector===1));
  await p.locator('#unity-canvas').focus();
  await p.keyboard.down('w');await p.waitForTimeout(3300);await p.keyboard.up('w');
  await p.screenshot({path:'Builds/Caravan40.png'});
  console.log('PASS WebGL Caravan',await p.locator('.sw-task').innerText());
  await p.close();
  }
  await boot('range40');
  const lobby=p.locator('.sw-lobby');
  await lobby.getByText('Управление в бою',{exact:true}).click();
  await lobby.locator('.sw-guide[open] .pilot-open').click();
  await p.locator('.pilot-panel').getByRole('button',{name:'Техника',exact:true}).click();
  await p.locator('.pilot-range').click();
  await p.locator('#steel-hangar').waitFor({state:'hidden'});
  await p.waitForTimeout(900);
  for(const [width,height] of (lab?[]:[[390,844],[844,390],[1280,720]])){
   await p.setViewportSize({width,height});
   await p.waitForTimeout(1400);
   assert(await p.locator('.sw-lobby-launcher').isHidden(),'garage launchers must not cover range controls');
   await p.screenshot({path:'Builds/Compare40-'+width+'.png'});
  }
  if(!lab)await p.screenshot({path:'Builds/Compare40.png'});
  const canvas=p.locator('#unity-canvas'),bounds=await canvas.boundingBox();
  await p.mouse.click(bounds.x+bounds.width*585/1600,bounds.y+bounds.height*.83,{delay:250});
  await p.waitForFunction(()=>document.body.dataset.tankiScene==='SandboxBattle');
  await canvas.focus();
  await p.waitForFunction(()=>document.querySelector('.sw-instruments time')?.textContent.includes('0:2'));
  await p.screenshot({path:lab?'Builds/LabStart40.png':'Builds/Range40.png'});
  console.log('PASS WebGL firing range',await p.locator('.sw-instruments time').innerText());
  if(lab)await checkLab(p,canvas);
  await p.waitForFunction(()=>document.body.dataset.tankiScene==='Garage'&&window.tankiGarageTarget);
  await p.waitForTimeout(1000);
  await p.screenshot({path:lab?'Builds/LabReturn40.png':'Builds/Return40.png'});
  assert(await p.locator('#steel-hangar').isHidden(),'range comparison should reopen');
  if(lab)assert.equal(arenaConnections,0,'range must not open a multiplayer connection');
  console.log('PASS range returned to garage comparison');
  assert.deepEqual(errors,[]);
 }catch(e){
  if(p&&!p.isClosed())await p.screenshot({path:'Builds/Field40-failure.png',timeout:5000}).catch(()=>{});
  console.error(errors.slice(0,3));throw e;
 }finally{
  await browser?.close();
  for(const ws of server.arena.wss.clients)ws.terminate();
  server.closeAllConnections();await new Promise(done=>server.close(done));
  fs.rmSync(directory,{force:true,recursive:true,maxRetries:3});
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
