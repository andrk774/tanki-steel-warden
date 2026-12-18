'use strict';
const {fixture}=require('../tests/helpers/server.cjs'),{client}=require('../tests/helpers/client.cjs');
const {openStore}=require('../network/storage.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 for(const mode of ['json','sqlite'])for(const count of [100,500,1000]){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'warden-bench-')),store=openStore(dir,mode);
  try{
   store.db.players=Array.from({length:count},(_,i)=>({id:'p'+i,name:'pilot'+i,inventory:['Wasp','Smoky'],modules:{levels:Array(17).fill(1)},balance:300,revision:1}));
   const times=[];
   for(let n=0;n<30;n++){store.db.players[n].revision++;const start=performance.now();store.save();times.push(performance.now()-start);}
   times.sort((a,b)=>a-b);console.log(mode,count,'median ms',times[14].toFixed(2),'p95 ms',times[28].toFixed(2));
  }finally{store.close();fs.rmSync(dir,{recursive:true,force:true});}
 }
 const f=await fixture(),all=[];let input;
 try{
  for(let i=0;i<32;i++){
   const a=await f.request('/auth/register',{username:'user'+i,password:'test-password-8'});
   const c=await client(f,a.cookie,{room:'team'+Math.floor(i/8),revision:3});
   await c.wait(p=>p.type==='welcome');all.push(c);
  }
  let count=0,bytes=0;
  for(const c of all)c.ws.on('message',data=>{count++;bytes+=data.length;});
  for(const room of f.server.arena.rooms.values())room.countdown=.05;
  input=setInterval(()=>{for(const c of all)c.send({type:'input',drive:1,turn:.25,aim:0,pitch:0,fire:true});},50);
  const start=performance.now(),before=f.server.arena.stats();await wait(10000);
  const after=f.server.arena.stats(),elapsed=(performance.now()-start)/1000;
  console.log(JSON.stringify({elapsed,connections:after.connections,rooms:after.rooms,ticksPerSecond:(after.ticks-before.ticks)/elapsed,maxTickMs:after.maxTickMs,count,bytes}));
  assert.equal(after.connections,32);assert.equal(after.rooms,4);assert(all.every(c=>c.packets.some(p=>p.started&&p.players.length===8)));
 }finally{clearInterval(input);await Promise.all(all.map(c=>c.close()));await f.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
