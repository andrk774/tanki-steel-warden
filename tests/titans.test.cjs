'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {attachArena}=require('../network/arena.cjs');
const {createLobby,LEASE_MS}=require('../network/lobby.cjs');
const cup=require('../network/cup.cjs');
const {client}=require('./helpers/client.cjs');
const rules=require('./fixtures/arena-rules.json');
const map='HeliosBattle',choice=rig=>({action:'atlas',atlas:8,night:false,rig});

test('Titan seats keep validated rigs for their lease, capped separately from the legacy Atlas',()=>{
 let now=1;
 const rooms=new Map(),lobby=createLobby(rooms,new Map([[map,{}]]),{clock:()=>now});
 const users=Array.from({length:13},(_,i)=>({id:String(i)}));
 const call=(i,action)=>lobby.handle(users[i],action,users);
 for(const rig of [undefined,0,3,'1',null,1.5])assert.throws(()=>call(0,choice(rig)),/unknown_rig/);
 assert.equal(rooms.size,0);
 const {room}=call(0,choice(2)).joined;
 assert.equal(call(0,{}).reservation.rig,2);
 assert.equal(call(1,{action:'join',room}).reservation.rig,1);
 assert.equal(call(1,{action:'join',room,rig:2}).reservation.rig,2);
 assert.throws(()=>call(1,{action:'join',room,rig:0}),/unknown_rig/);
 assert.equal(call(1,{}).reservation.rig,2);
 for(let i=2;i<12;i++)assert.equal(call(i,choice(1)).joined.room,room);
 assert.equal(call(12,{}).rooms[0].capacity,12);
 assert.throws(()=>call(12,{action:'join',room}),/room_unavailable/);
 assert.notEqual(call(12,choice(2)).joined.room,room);
 const first=rooms.get(room);
 call(0,{action:'leave'});assert(!first.reservedRig.has('0'));
 const other=call(1,{action:'atlas',atlas:1,night:false});
 assert.equal(other.reservation.rig,undefined);
 assert.equal(other.rooms.find(r=>r.name===other.joined.room).capacity,20);
 now+=LEASE_MS+1;lobby.cleanup();
 assert.equal(first.reservedRig.size,0);assert.equal(rooms.size,0);
});

function makeRoom(){
 const r={atlas:8,map,front:true,serial:0,mode:'ctf',teamBattle:true,scores:[0,0],elapsed:6,
  players:new Map(),started:true,shots:[],projectiles:[],reservedRig:new Map()};
 const ctx=cup.atlasArena(r,rules);
 cup.setup(r,ctx);
 return {r,ctx};
}
test('Autofill balances bots and resupply never compounds role stats or heals through EMP',()=>{
 const {r,ctx}=makeRoom();
 cup.fill(r,ctx.sim);
 assert.equal(cup.capacity(r),12);assert.equal(r.players.size,12);
 for(const team of [0,1])for(const rig of [1,2])
  assert.equal([...r.players.values()].filter(p=>p.team===team&&p.rig===rig).length,3);
 const p=[...r.players.values()].find(p=>p.rig===2),base=ctx.sim.hulls.get(p.hull);
 assert.equal(p.maxHP,Math.round(base.hp*1.55));assert.equal(p.maxSpeed,base.speed*.8);
 assert.equal(p.mass,base.mass*1.45);
 const before=p.maxHP*.5;
 p.hp=before;p.lastHit=2;
 const tick=()=>cup.advance(r,ctx,.05);
 tick();assert.equal(p.hp,before);
 r.elapsed=7;p.empUntil=8;tick();assert.equal(p.hp,before);
 r.elapsed=8;tick();assert.ok(p.hp>before);
 const packet=()=>ctx.sim.packet(r,p).players.find(q=>q.id===p.id);
 assert.equal(packet().repair,1);
 assert.equal(packet().rig,2);
 for(let i=0;i<260;i++)tick();
 assert(Math.abs(p.hp-p.maxHP*.75)<1e-7);
 assert.equal(packet().repair,0);
 p.hp=0;tick();assert.equal(p.hp,0);
 assert(ctx.sim.spawn(p,r));
 assert.equal(p.hp,Math.round(base.hp*1.55));assert.equal(p.repairSupply,p.maxHP*.25);
 const walker=[...r.players.values()].find(q=>q.rig===1);
 assert.equal(walker.maxSpeed,ctx.sim.hulls.get(walker.hull).speed*1.12);
 assert.equal(cup.packet(r,p).cracked,0);
});

// Send real WebSocket joins to a single in-memory arena. Only the test HTTP
// server maps the dummy pilot cookie directly to a previously reserved seat.
test('12 sockets replace bots 6v6, survive a reconnect, and share authoritative frames',async t=>{
 const accounts=Array.from({length:12},(_,i)=>({id:'p'+i,inventory:['Wasp','Smoky']}));
 const server=createServer();
 const sim=attachArena(server,{rules,lazyMaps:true,maps:{[map]:{nav:[],walls:[],spawns:[]}},
  authenticate:req=>accounts.find(a=>a.id===req.headers.cookie)});
 t.after(()=>{for(const ws of sim.wss.clients)ws.terminate();server.close()});
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const site={url:'http://127.0.0.1:'+server.address().port};
 const pilots=[];
 for(const [i,p] of accounts.entries()){
  const rig=(i>>1)%2+1;
  const {room}=sim.lobby.handle(p,choice(rig),accounts).joined;
  // A client cannot select a different class by modifying the WebSocket join.
  const link=await client(site,p.id,{map,room,rig:3-rig});
  const {id}=await link.wait(m=>m.type==='welcome');
  pilots.push({link,id,room,rig});
  if(!i)assert.equal((await link.wait(m=>m.type==='state')).players.length,12);
 }
 assert.equal(sim.rooms.size,1);
 const first=pilots[0],r=sim.rooms.get(first.room);
 assert.equal(r.reservedRig.size,0);
 assert.equal([...r.players.values()].filter(p=>p.bot).length,0);
 const allPresent=m=>m.type==='state'&&pilots.every(q=>m.players.some(p=>p.id===q.id&&p.rig===q.rig));
 const frames=await Promise.all(pilots.map(({link})=>link.wait(allPresent)));
 for(const frame of frames){
  assert.equal(frame.players.length,12);assert.equal(frame.cup.atlas,8);
  assert.equal(frame.players.filter(p=>p.team===0).length,6);
  assert.equal(frame.players.filter(p=>p.team===1).length,6);
  assert.equal(frame.cup.cracked,0);
 }
 const departed=new Promise(resolve=>r.players.get(first.id).ws.once('close',resolve));
 first.link.ws.terminate();await departed;
 const back=await client(site,accounts[0].id,{map,room:first.room});
 const welcome=await back.wait(m=>m.type==='welcome');
 assert.equal(welcome.resumed,true);assert.equal(welcome.id,first.id);
 r.countdown=.05;
 const after=await back.wait(m=>allPresent(m)&&m.started);
 assert.equal(after.players.length,12);
 await back.close();
 const replacement=await pilots[1].link.wait(m=>m.type==='state'&&m.started&&!m.players.some(p=>p.id===first.id)&&m.players.length===12);
 assert.equal(replacement.players.filter(p=>p.id.startsWith('cpu')).length,1);
});
