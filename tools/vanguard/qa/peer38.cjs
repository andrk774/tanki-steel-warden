'use strict';
// Packaged LAN server, one unmodified WebGL client, eleven independent WS pilots.
// node tools/vanguard/qa/peer38.cjs http://127.0.0.1:8381 /tmp/peer
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const {WebSocket}=require('../../../network/node_modules/ws');
const {chromium}=require('playwright');
const origin=new URL(process.argv[2]).origin,out=process.argv[3];
assert.equal(new URL(origin).hostname,'127.0.0.1','Run against an isolated local game');
fs.mkdirSync(out,{recursive:true});
const own='79'+'8'.repeat(17),first='55'+'4'.repeat(17),next='99'+'12345678912345678';
const peers=[],issues=[];
let welcome,state,sent;
async function until(test,what,seconds=25){
 const deadline=Date.now()+seconds*1000;
 while(Date.now()<deadline){if(test())return;await delay(100)}
 throw Error('Missing '+what+': '+JSON.stringify({issues,sent,room:welcome?.room,n:state?.players.length}));
}
async function connect(i){
 const session=await fetch(origin+'/guest.js');
 const cookie=session.headers.get('set-cookie').split(';')[0];
 const r=await fetch(origin+'/player/lobby',{method:'POST',headers:{cookie,origin,'content-type':'application/json'},
  body:JSON.stringify({action:'atlas',atlas:8,sector:0,sport:0,night:false,rig:i%2+1})});
 const {reservation:seat}=await r.json();
 assert.equal(seat.room,welcome.room);
 const socket=new WebSocket(origin.replace('http','ws')+'/arena',{origin,headers:{cookie}});
 const send=data=>socket.send(JSON.stringify(data));
 const client={socket,paint:livery=>send({type:'livery',livery})};
 peers.push(client);
 socket.on('open',()=>send({type:'join',protocol:2,revision:3,map:seat.map,room:seat.room,hull:'Titan',gun:'T01'}));
 socket.on('error',e=>issues.push(e.message));
 socket.on('message',raw=>{
  const p=JSON.parse(raw);
  if(p.type==='welcome'){
   client.id=p.id;client.paint(first);
   client.timer=setInterval(()=>{
    if(socket.readyState===1)send({type:'input',drive:0,turn:0,aim:0,pitch:0,fire:false});
   },140);
  }
  if(p.type==='state')client.seen=p.players.find(t=>t.id===welcome.id)?.livery;
 });
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',
  args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
 const page=await browser.newPage({viewport:{width:960,height:540},isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:'ru-RU'});
 page.setDefaultTimeout(120000);
 const tap=q=>page.locator(q).first().tap();
 const shot=name=>page.screenshot({path:path.join(out,name+'.jpg'),quality:91});
 page.on('pageerror',e=>issues.push(e.message));
 page.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url())});
 page.on('dialog',async d=>{issues.push(d.message());await d.dismiss()});
 page.on('console',m=>{
  const s=m.text();
  if(/exception:|shader error|shader is not supported|abort\(|runtimeerror|out of memory|context lost/i.test(s))issues.push(s.slice(0,160));
  if(/TANKI_|ATLAS26|WARDEN_V25|SANDBOX_READY/.test(s))console.log(s.slice(0,144));
 });
 page.on('websocket',ws=>{
  if(!ws.url().endsWith('/arena'))return;
  ws.on('framesent',({payload})=>{const p=JSON.parse(payload);if(p.type==='livery')sent=p.livery});
  ws.on('framereceived',({payload})=>{const p=JSON.parse(payload);if(p.type==='welcome')welcome=p;if(p.type==='state')state=p});
 });
 try{
  await page.goto(origin+'/?perf=1',{waitUntil:'domcontentloaded'});
  await tap('[data-play]');await tap('.bay-tools .atelier');
  await tap('[data-piece="body"]');await tap('[data-finish="7"]');
  await tap('[data-piece="tower"]');await tap('[data-finish="9"]');
  await tap('[data-piece="modules"]');await tap('[data-finish="8"]');
  await tap('.save-style');
  await tap('#steel-hangar [data-action=rooms]');
  await tap('[data-sport="0"]');await tap('[data-sector="0"]');
  await tap('[data-rig="1"]');await tap('.sw-enter');
  await until(()=>welcome?.canPaint,'paint support',120);
  console.log('Connected to the 6 vs 6 arena');
  await Promise.all(Array.from({length:11},(_,i)=>connect(i)));
  await until(()=>sent===own&&peers.every(p=>p.id&&p.seen===own),'outbound skins');
  console.log('PASS 11 other pilots received the 19 chosen finishes from the WebGL client');
  const all=code=>peers.every(p=>state?.players.some(t=>t.id===p.id&&t.livery===code));
  await until(()=>state?.started&&all(first),'other pilots');
  await page.locator('#livery38-open').waitFor();
  await page.waitForFunction(()=>window.wardenMetrics?.fps>0);
  await delay(800);await shot('industrial');
  for(const p of peers)p.paint(next);
  await until(()=>all(next),'repaint');
  await delay(900);await shot('pulsar');
  await tap('#livery38-open');
  const panel=page.locator('#livery38');
  await panel.locator('option[value="'+peers[0].id+'"]').waitFor({state:'attached'});
  await panel.locator('select').selectOption(peers[0].id);
  const inspect=code=>page.waitForFunction(code=>[...document.querySelectorAll('#livery38 [data-finish]')].map(x=>x.dataset.finish).join('')===code,code,{timeout:12000});
  await inspect(next);await shot('inspect');
  for(const p of peers)p.paint('0'.repeat(19));
  await inspect('0'.repeat(19));
  await tap('#livery38 header button');
  await delay(900);await shot('stock');
  await page.waitForFunction(()=>[...document.querySelectorAll('output')].some(o=>/15 s [0-9.]+ FPS/.test(o.textContent)),null,{timeout:30000});
  assert.equal(new Set(peers.map(p=>p.id)).size,11);
  assert.equal(state.players.length,12);
  assert.deepEqual(issues,[]);
  console.log('PASS Chromium WebGL: 6+6, inbound finish changes, 17 modules, reset, no console or HTTP errors');
 }catch(e){console.error(issues);await shot('failure').catch(()=>{});throw e}
 finally{for(const p of peers){clearInterval(p.timer);p.socket.terminate()}await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
