'use strict';
// End-to-end protocol check against the bundled guest server on a loopback port.
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {WebSocket}=require('../../../network/node_modules/ws');
const url=process.argv[2]||'http://127.0.0.1:8090';
const sockets=new Set();
async function until(predicate,reason){
 for(let n=0;n<260;n++){if(predicate())return;await delay(50)}
 throw Error(reason);
}
async function session(){
 const resp=await fetch(url+'/guest.js');
 assert.equal(resp.status,200);
 const cookie=resp.headers.get('set-cookie').split(';')[0];
 const request=async(path,body={},origin=url)=>fetch(url+path,{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(body)});
 const me=await (await request('/player/sync')).json();
 assert.equal(me.role,'player');
 assert.equal((await request('/player/lobby',{},'https://invalid.example')).status,403);
 assert.equal((await request('/player/action',{category:'gun',item:'INVALID',revision:me.revision})).status,400);
 assert.equal((await request('/player/action',{category:'gun',item:'T01',revision:me.revision})).status,200);
 return {me,cookie,lobby:async body=>(await request('/player/lobby',body)).json()};
}
async function connect(client,seat){
 const socket=new WebSocket(url.replace('http','ws')+'/arena',{origin:url,headers:{cookie:client.cookie}});
 sockets.add(socket);
 const log={socket};
 socket.on('open',()=>socket.send(JSON.stringify({type:'join',protocol:2,revision:3,map:seat.map,room:seat.room,hull:'Titan',gun:'T01'})));
 socket.on('message',msg=>{const p=JSON.parse(msg);log[p.type]=p});
 socket.on('close',(code,reason)=>{if(code!==1000&&code!==1006)console.error(code,String(reason))});
 await until(()=>log.welcome,'welcome failed');
 return log;
}
(async()=>{
 assert.equal((await fetch(url+'/player/sync')).status,401);
 // Verify the packaged server with twelve independent guest sessions.
 const pilots=await Promise.all(Array.from({length:12},session));
 const crew=[];
 for(let i=0;i<12;i++){
  const rig=i<6?1:2;
  const seat=(await pilots[i].lobby({action:'atlas',atlas:8,rig,night:false})).reservation;
  assert.equal(seat.rig,rig);
  const link=await connect(pilots[i],seat);
  crew.push({seat,rig,link});
 }
 const ids=new Set(crew.map(c=>c.link.welcome.id));
 assert.equal(ids.size,12);
 const input=setInterval(()=>{for(const {link}of crew)if(link.socket.readyState===1)
    link.socket.send(JSON.stringify({type:'input',drive:.6,turn:0,aim:0,pitch:0,fire:true}));},100);
 try{
  await until(()=>crew.every(({link})=>link.state?.started&&link.state.players.length===12&&link.state.players.every(p=>ids.has(p.id))),'twelve pilots failed to share a match');
  const state=crew[0].link.state;
  for(const team of [0,1])assert.equal(state.players.filter(p=>p.team===team).length,6);
  for(const {link,rig,seat}of crew){
   assert.equal(seat.room,crew[0].seat.room);
   assert.equal(state.players.find(p=>p.id===link.welcome.id).rig,rig);
  }
  console.log('PASS Foundry, 12 independent network pilots, two teams of 6, both rigs');
 }finally{clearInterval(input);for(const {link}of crew)link.socket.close(1000)}
 await delay(350);
 const a=await session(),b=await session();
 assert.notEqual(a.me.id,b.me.id);
 for(const map of ['AuroraBattle','GlacierBattle']){
  const seat=(await a.lobby({action:'cup',map})).reservation;
  assert.equal(seat.map,map);
  const x=await connect(a,seat);
  const second=(await b.lobby({action:'cup',map})).reservation;
  assert.equal(seat.room,second.room);
  const y=await connect(b,second);
  const one=x.welcome.id,two=y.welcome.id;
  assert.notEqual(one,two);
  const find=(client,id)=>client.state?.players.find(p=>p.id===id);
  await until(()=>[x,y].every(c=>c.state?.started&&c.state.players.length===20&&find(c,one)&&find(c,two)),'shared match not started');
  const start=find(y,one);
  const drive=setInterval(()=>x.socket.send(JSON.stringify({type:'input',drive:1,turn:.2,aim:0,pitch:0,fire:true})),80);
  try{
   await until(()=>Math.hypot(start.x-find(y,one).x,start.z-find(y,one).z)>.25&&find(x,one).reloadProgress<1,'movement or cannon cooldown');
  }finally{clearInterval(drive)}
  x.socket.terminate();
  await delay(400);
  const resumed=await connect(a,seat);
  assert.equal(resumed.welcome.id,one);assert(resumed.welcome.resumed);
  await until(()=>find(resumed,two),'second player missing after reconnect');
  for(const c of [resumed,y])c.socket.close(1000);
  await delay(350);
  console.log('PASS',map,'2 pilots, 20 tanks, drive, shoot, reconnect');
 }
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const s of sockets)s.terminate()});
