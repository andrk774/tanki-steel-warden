'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {attachArena}=require('../network/arena.cjs');
const {participant}=require('../network/matchmaking.cjs');
const {client}=require('./helpers/client.cjs');
const {map,rules}=require('./helpers/server.cjs');
const paint='7987654321098765432',other='64'+'9'.repeat(17),clear='0'.repeat(19);
const pilot=(frame,id)=>frame.players.find(p=>p.id===id);
const painted=(id,series)=>(m)=>m.type==='state'&&pilot(m,id)?.livery===series;
const apply=(c,livery)=>c.send({type:'livery',livery});

async function match(t,titans=false){
 const users=['alice','bob','watcher'].map(id=>({id,username:id,inventory:['Wasp','Smoky'],
  friends:['alice','bob','watcher'].filter(name=>name!==id),
  modules:{slots:[12,1,9,14,15,16],levels:Array(17).fill(1)}}));
 const server=createServer(),name=titans?'HeliosBattle':'SandboxBattle';
 const arena=attachArena(server,{rules,maps:{[name]:map},lazyMaps:true,guestLeague:titans,
  authenticate:req=>users.find(a=>a.id===req.headers.cookie)});
 t.after(()=>{for(const ws of arena.wss.clients)ws.terminate();server.close()});
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const site={url:'http://127.0.0.1:'+server.address().port};
 let room='workshop';
 async function join(index,watch){
  const user=users[index];
  if(titans&&!participant(arena.rooms,user.id))
   room=arena.lobby.handle(user,{action:'atlas',atlas:8,sector:2,sport:1,rig:index+1},users).joined.room;
  const socket=await client(site,user.id,{map:name,room,watch});
  const welcome=await socket.wait(m=>m.type==='welcome');
  assert.equal(welcome.canPaint,true);
  return {...socket,welcome,id:welcome.id};
 }
 return {join,users,get game(){return arena.rooms.get(room)}};
}

test('All 143 hull and gun combinations replicate paint without changing combat state',()=>{
 const {createSimulation}=require('../network/simulation.cjs');
 const {geometry}=require('../network/geometry.cjs');
 const sim=createSimulation(map,geometry(map),rules);
 assert.equal(rules.hulls.length,13);assert.equal(rules.weapons.length,11);
 const game={players:new Map(),devices:[],elapsed:0,projectiles:[],shots:[]};
 for(const hull of rules.hulls)for(const gun of rules.weapons){
  const p={id:'pilot',hull:hull.name,gun:gun.name};
  game.players.set(p.id,p);assert(sim.spawn(p,game));
  const original=sim.packet(game).players[0];
  for(let series=1;series<=9;series++){
   p.livery=String(series).repeat(19);
   assert.deepEqual(sim.packet(game).players[0],{...original,livery:p.livery});
  }
  for(let id=0;id<17;id++){
   p.moduleEnds[id]=5;
   assert.equal(sim.packet(game).players[0].aura,id<15?id+1:undefined);
   p.moduleEnds[id]=0;
  }
 }
});

test('WebSocket pilots share all 19 finishes with late joiners and spectators, but cannot edit each other',async t=>{
 const f=await match(t),original=structuredClone(f.users);
 const a=await f.join(0);
 const first=await a.wait(m=>m.type==='state');
 assert(!('livery' in pilot(first,a.id)));
 apply(a,paint);
 await a.wait(painted(a.id,paint));
 const b=await f.join(1),watcher=await f.join(2,'bob');
 assert(watcher.welcome.observer);
 apply(b,other);
 const both=m=>painted(a.id,paint)(m)&&pilot(m,b.id)?.livery===other;
 await Promise.all([a,b,watcher].map(c=>c.wait(both)));
 const roster=await watcher.wait(m=>m.type==='roster'&&pilot(m,b.id)?.livery===other);
 assert.equal(pilot(roster,a.id).livery,paint);
 assert.deepEqual(pilot(roster,a.id).modules,f.users[0].modules.slots);
 for(const value of [undefined,null,[],[paint],{},98765,'',paint.slice(1),paint+'0',paint+'\n',paint.slice(1)+'９','-'.repeat(19)])
  apply(a,value);
 a.send({type:'livery',id:b.id,livery:clear,hp:999999,hull:'Titan',moduleSlots:[]});
 a.send({type:'ping',sent:23});
 await a.wait(m=>m.type==='pong'&&m.sent===23);
 const p=f.game.players.get(a.id);
 assert.equal(p.livery,paint);assert.equal(f.game.players.get(b.id).livery,other);
 assert.equal(p.hp,p.maxHP);assert.equal(p.hull,'Wasp');
 assert.deepEqual(f.users,original);
 const closed=once(watcher.ws,'close');apply(watcher,other);
 assert.equal((await closed)[0],1008);
 assert.equal(p.livery,paint);
 apply(a,clear);
 const next=await b.wait(m=>m.type==='state'&&pilot(m,b.id)?.livery===other&&!('livery' in pilot(m,a.id)));
 assert.equal(pilot(next,b.id).livery,other);
});

test('Device colours follow their owner across cloak, radar and reset without leaking private timers',async t=>{
 const f=await match(t),a=await f.join(0),b=await f.join(1);
 f.game.countdown=.05;
 apply(a,paint);apply(b,other);
 await b.wait(m=>m.started&&painted(a.id,paint)(m));
 a.send({type:'module',slot:0});
 const visible=await b.wait(m=>m.type==='state'&&m.devices.some(d=>d.owner===a.id));
 const turret=visible.devices.find(d=>d.owner===a.id);
 assert.equal(turret.kind,12);assert.equal(turret.finish,Number(paint[14]));
 assert.equal(pilot(visible,a.id).aura,13);
 for(const key of ['moduleSlots','moduleActive','moduleCooldowns'])assert(!(key in pilot(visible,a.id)));
 a.send({type:'module',slot:1});
 const cloaked=await b.wait(m=>m.type==='state'&&m.devices.length&&!pilot(m,a.id));
 assert.equal(cloaked.devices[0].finish,turret.finish);
 b.send({type:'module',slot:2});
 await b.wait(m=>m.type==='state'&&pilot(m,a.id)?.aura===2);
 apply(a,clear);
 const restored=await b.wait(m=>m.type==='state'&&m.devices.length&&pilot(m,a.id)&&!pilot(m,a.id).livery);
 assert(!('aura' in pilot(restored,a.id)));assert(!('finish' in restored.devices[0]));
});

test('Guest 6v6 reconnect retains the same cosmetics and never transfers them to a replacement bot',async t=>{
 const f=await match(t,true),a=await f.join(0),b=await f.join(1);
 apply(a,paint);
 const first=await b.wait(painted(a.id,paint));
 assert.equal(first.players.length,12);
 const gone=once(f.game.players.get(a.id).ws,'close');
 a.ws.terminate();await gone;
 const back=await f.join(0);
 assert(back.welcome.resumed);assert.equal(back.id,a.id);
 await back.wait(painted(a.id,paint));
 apply(back,other);await b.wait(painted(a.id,other));
 await back.close();
 const replacement=await b.wait(m=>m.type==='state'&&m.tick>first.tick&&!pilot(m,a.id)&&m.players.length===12);
 assert(replacement.players.every(p=>!('livery' in p)));
});

test('Server rematches retain paint and reset expired visual effects',async t=>{
 const f=await match(t),a=await f.join(0),b=await f.join(1);
 apply(a,paint);
 const frame=await b.wait(painted(a.id,paint));
 Object.assign(f.game,{finished:true,rewardSettled:true,finalSize:2});
 f.game.players.get(a.id).moduleEnds[12]=99;
 a.send({type:'rematch'});b.send({type:'rematch'});
 const next=await b.wait(m=>m.type==='state'&&m.match!==frame.match);
 assert.equal(pilot(next,a.id).livery,paint);
 assert(!('aura' in pilot(next,a.id)));
});
