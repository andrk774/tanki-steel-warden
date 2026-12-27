'use strict';
// Two isolated browser contexts and a real LAN server, with only the Unity engine boundary replaced.
// Run standalone, or supply a running WebGL LAN server URL to test its packaged web files.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events');
const {chromium}=require('playwright');
const web=path.resolve(__dirname,'../../../Assets/WebGLTemplates/TankiGarage');
const target=process.argv[2],port=Number(process.env.LIVERY_PORT||8487);
const origin=target?new URL(target).origin:'http://127.0.0.1:'+port;
const errors=[];
const coats=['7912345678912345679','3500000000000000098'];

async function start(browser,number){
 const touch=!number;
 const page=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:touch?{width:844,height:390}:{width:1280,height:720}});
 page.setDefaultTimeout(12000);
 page.on('console',m=>{if(/socket/i.test(m.text()))console.warn(m.text().slice(0,140))});
 page.on('pageerror',e=>errors.push(e.message));
 // Start on the real loopback origin so Chromium sees the LAN connection as same-address-space.
 await page.goto(origin+'/guest.js');
 await page.setContent('<!doctype html><html lang="'+
  (touch?'ru':'en')+'"><meta name="viewport" content="width=device-width"><body class="in-game" data-tanki-scene="Garage"><canvas id="unity-canvas" tabindex="0"></canvas></body></html>');
 const file=name=>target?{url:origin+'/'+name}:{path:path.join(web,name)};
 for(const name of ['interface.css','pilot.css','hangar.css'])await page.addStyleTag(file(name));
 await page.addScriptTag({url:origin+'/guest.js'});
 for(const name of ['pilot.js','skills38.js','hangar.js'])await page.addScriptTag(file(name));
 await page.evaluate(()=>{
  window.unityInstance={SendMessage(){}};
  window.LibraryManager={library:{}};
  window.mergeInto=Object.assign;window.UTF8ToString=s=>s;
  window.calls=[];window.packets={};
  window.SendMessage=(_,method,raw)=>{
   if(method==='OnArenaClosed')window.closedReason=raw;
   if(method==='OnArenaPacket'){
    const p=JSON.parse(raw);window.packets[p.type]=p;
   }
  };
  const send=WebSocket.prototype.send;
  WebSocket.prototype.send=function(raw){
   const m=JSON.parse(raw);
   if(m.type==='livery')window.calls.push(m);
   return send.call(this,raw);
  };
 });
 await page.addScriptTag({path:path.resolve(web,'../../Plugins/WebGL/TankiArena.jslib')});
 const room=await page.evaluate(async({code,rig})=>{
  const style={body:3,tower:5,moduleSkins:[...code.slice(2)].map(Number),
   partSkins:[{part:'Wasp',finish:1},{part:'T05',finish:7}]};
  if(rig===1)style.partSkins.push({part:'Titan',finish:7},{part:'T01',finish:9});
  const garage={name:'Pilot',map:'HeliosBattle',index:0,total:1,title:'Helios',hull:'Titan',gun:'T01',
   module:'Spider',paint:'',paints:[],armor:100,shield:50,speed:20,style};
  if(!window.wardenHangar(JSON.stringify(garage)))throw Error('Hangar failed');
  const r=await fetch('/player/lobby',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'atlas',atlas:8,sector:0,sport:0,rig,night:false})});
  const {reservation}=await r.json();
  document.body.dataset.tankiScene=reservation.map;
  window.dispatchEvent(new Event('tanki-scene'));
  LibraryManager.library.ArenaConnect('test',reservation.room,'Titan','T01',reservation.map,0,-1,0);
  return reservation.room;
 },{code:coats[number],rig:number+1});
 await page.waitForFunction(()=>window.packets.welcome?.id||window.closedReason);
 assert.equal(await page.evaluate(()=>window.closedReason),undefined);
 assert.deepEqual(await page.evaluate(()=>window.calls),[{type:'livery',livery:coats[number]}]);
 return {page,id:await page.evaluate(()=>window.packets.welcome.id),room};
}
async function inspect({page},{id},code,touch){
 await page.waitForFunction(({id,code})=>window.packets.state?.players.find(p=>p.id===id)?.livery===code,{id,code});
 const open=page.locator('#livery38-open');
 await open.waitFor();
 assert.equal(await open.evaluate(b=>!!b.closest('.pilot-optics')),touch);
 if(touch)await open.tap();else await open.click();
 const panel=page.locator('#livery38');
 await panel.locator('option[value="'+id+'"]').waitFor({state:'attached'});
 await panel.locator('select').selectOption(id);
 await page.waitForFunction(code=>Array.from(document.querySelectorAll('#livery38 [data-finish]'),e=>e.dataset.finish).join('')===code,code);
 assert.equal(await panel.locator('.l38-parts [data-finish]').count(),2);
 assert.equal(await panel.locator('.l38-mods [data-finish]').count(),17);
 assert.equal(await panel.locator('.l38-mods strong').last().textContent(),touch?'Caldera':'Pulsar');
 if(touch){
  for(const [width,height] of [[320,600],[390,844],[740,320],[844,390]]){
   await page.setViewportSize({width,height});
   assert(await panel.evaluate(d=>{
    const r=d.getBoundingClientRect(),list=d.querySelector('section');
    return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&
     d.scrollWidth<=d.clientWidth+1&&list.scrollWidth<=list.clientWidth+1;
   }),'Overflow at '+width);
  }
  await panel.locator('.l38-mods [data-finish]').last().scrollIntoViewIfNeeded();
  await panel.locator('button').tap();
 }else await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.activeElement.id==='unity-canvas');
}
(async()=>{
 let server,dir,browser;
 try{
  if(!target){
   const {createPolar}=require('../../../network/polar-server.cjs');
   const {map,rules}=require('../../../tests/helpers/server.cjs');
   dir=fs.mkdtempSync(path.join(os.tmpdir(),'warden-livery-'));
   fs.writeFileSync(path.join(dir,'maps.json'),JSON.stringify({rules,HeliosBattle:map}));
   fs.writeFileSync(path.join(dir,'sandbox.json'),JSON.stringify(map));
   server=createPolar(dir,origin);
   server.listen(port,'127.0.0.1');
   await once(server,'listening');
  }
  const executablePath=process.env.CHROME_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  browser=await chromium.launch({executablePath});
  const a=await start(browser,0),b=await start(browser,1);
  assert.equal(a.room,b.room);assert.notEqual(a.id,b.id);
  await inspect(a,b,coats[1],true);await inspect(b,a,coats[0],false);
  await a.page.evaluate(()=>window.tankiArena.close(4000,'Reconnect test'));
  await a.page.waitForFunction(()=>window.packets.welcome?.resumed);
  assert.equal(await a.page.evaluate(()=>window.packets.welcome.id),a.id);
  assert.deepEqual(await a.page.evaluate(()=>window.calls),[0,1].map(()=>({type:'livery',livery:coats[0]})));
  await a.page.evaluate(()=>{
   LibraryManager.library.ArenaClose();
   window.tankiArena={readyState:1,send:()=>{throw Error('Unexpected paint message')}};
   window.wardenPilot.packet({type:'welcome',id:'old-server'});
   window.wardenPilot.packet({type:'welcome',id:'watched',observer:true,canPaint:true});
   window.dispatchEvent(new Event('tanki-scene'));
  });
  assert(await a.page.locator('#livery38-open').isHidden());
  await b.page.evaluate(()=>LibraryManager.library.ArenaClose());
  assert.deepEqual(errors,[]);
  console.log('PASS two WebGL bridges, LAN roster and state, 19 finishes both directions, reconnect, observer, 320–1280 px');
 }finally{
  await browser?.close();
  if(server){for(const client of server.arena.wss.clients)client.terminate();server.closeAllConnections();server.close();}
  if(dir)fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e,errors);process.exitCode=1});
