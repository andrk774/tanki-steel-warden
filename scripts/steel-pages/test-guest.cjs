'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const vm=require('node:vm'),dir=path.resolve(process.argv[2]);
const loads=[],events={};
let fail=true;
let now=1,runTick;
const api={document:{addEventListener(){}},addEventListener:(k,f)=>events[k]=f,
 crypto,performance:{now:()=>now},location:{href:'https://example.org/test/'},Response,URL,queueMicrotask,
 console:{warn(){}},setInterval:(f,t)=>{if(t===50)runTick=f;return 0},clearInterval(){},setTimeout:(f,t)=>setTimeout(f,t).unref(),clearTimeout,
 fetch:async url=>{
  const file=url.split('?')[0];loads.push(file);
  if(file==='sandbox.json'&&fail){fail=false;return new Response('failed',{status:503});}
  return new Response(fs.readFileSync(path.join(dir,file)));
 }};
api.window=api;
vm.runInNewContext(fs.readFileSync(path.join(dir,'guest.js'),'utf8'),api);
async function join(map){
 return new Promise((resolve,reject)=>{
  const socket=new api.WebSocket('wss://example.org/arena');
  const timeout=setTimeout(()=>reject(Error('timeout')),25000);
  socket.onopen=()=>socket.send(JSON.stringify({type:'join',protocol:2,revision:3,room:'test-'+map,hull:'Titan',gun:'Smoky',map}));
  socket.onclose=e=>{clearTimeout(timeout);reject(Error(e.reason))};
  socket.onmessage=e=>{const p=JSON.parse(e.data);if(p.type==='welcome'){
   clearTimeout(timeout);resolve(p.map);socket.close();
  }};
 });
}
(async()=>{
 assert.equal(await join('ChernobylBattle'),'ChernobylBattle');
 for(const n of ['AuroraBattle','GlacierBattle','StationBattle','MesaBattle','BreakwaterBattle']) assert.equal(await join(n),n);
 assert.deepEqual(loads,['maps.json']);
 await assert.rejects(join('SandboxBattle'),/Sandbox unavailable/);
 assert.equal(await join('SandboxBattle'),'SandboxBattle');
 assert.equal(await join('SandboxBattle'),'SandboxBattle');
 assert.deepEqual(loads,['maps.json','sandbox.json','sandbox.json']);
 for(const key of [1,2,3,4,5,11,12,13,14,15,16,17,18,28,'AuroraBattle','GlacierBattle','StationBattle','BreakwaterBattle','MesaBattle']){
  const steel=typeof key==='string';
  const rig=key===18?1:key===28?2:0;
  const operation=key>10?0:key,atlas=rig?8:key>10?key-10:0;
  const map=steel?key:atlas?'HeliosBattle':'ChernobylBattle';
  const response=await api.fetch('/player/lobby',{body:JSON.stringify(steel?{action:'cup',map}:atlas?{action:'atlas',atlas,night:true,...(rig?{rig}:{})}:{action:'iron',map,operation})});
  const {reservation}=await response.json();
  if(steel)assert.equal(reservation.map,map);else assert.equal(atlas?reservation.atlas:reservation.operation,atlas||operation);
  const socket=new api.WebSocket('wss://example.org/arena');
  const packets=[];
  await new Promise((resolve,reject)=>{
   socket.onopen=()=>socket.send(JSON.stringify({type:'join',protocol:2,revision:3,room:reservation.room,hull:'Titan',gun:'Smoky',map}));
   socket.onclose=e=>reject(new Error(e.reason));
   socket.onmessage=e=>{const p=JSON.parse(e.data);if(p.type==='welcome')resolve();if(p.type==='state')packets.push(p);};
  });
  for(let j=0;j<(atlas||steel?48:24);j++){now+=250;runTick();}
  await Promise.resolve();
  const last=packets.at(-1);
  assert.ok(last.started,map+" "+key);if(steel){
   assert.equal(last.players.length,20);
   assert.ok(last.players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)));
   console.log('PASS',map,'CTF, 20 tanks');
  }else if(atlas){
   assert.equal(last.cup.atlas,atlas);assert.ok(last.cup.tiles.length>100);assert.ok(last.cup.night);
   assert.equal(last.players.length,rig?12:20);assert.ok(last.players.every(t=>t.y>=230));
   if(rig){
    assert.equal(reservation.rig,rig);
    assert.equal(last.players.filter(p=>p.team===1).length,6);
    assert(last.players.every(p=>p.rig===1||p.rig===2));
    assert.equal(last.players.find(p=>!p.id.startsWith('cpu')).rig,rig);
    console.log('PASS Foundry guest seat',rig,'six on each team');
   }
  }else{
   assert.equal(last.cup.operation,operation);assert.ok(last.cup.task);assert.ok(last.players.length<20);
  }
  assert.ok(packets.length<(atlas||steel?30:20),'snapshots must follow the slow display');
  if(operation===2)assert.equal(last.players.find(t=>t.id==='warden25').maxHP,2200);
  if(operation===5)assert.ok(last.players.some(t=>t.id==='medic25'));
  socket.close();now+=250;runTick();await Promise.resolve();
 }
 console.log('PASS seven Atlas and five Iron Line guest rooms and low-frame-rate snapshots');
 console.log('PASS deferred Sandbox download, failure, retry and cache');
})().catch(e=>{console.error(e);process.exitCode=1});
