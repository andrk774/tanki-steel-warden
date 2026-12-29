'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {attachArena}=require('../network/arena.cjs');
const {createLobby}=require('../network/lobby.cjs');
const {createLeague,createSolo}=require('../network/league38.cjs');
const cup=require('../network/cup.cjs');
const {goal}=require('../network/rebirth.cjs');
const {client}=require('./helpers/client.cjs');
const rules=require('./fixtures/arena-rules.json');
const map='HeliosBattle',reservation={action:'atlas',atlas:8,sport:2,sector:0,rig:1,caravan:true};
const accounts=()=>['alice','bob','watcher'].map(id=>({id,name:id,username:id,inventory:['Wasp','Smoky'],
 friends:['alice','bob','watcher'].filter(n=>n!==id)}));

test('Caravan bookings, lists and invitations remain separate from regular Siege',()=>{
 const users=accounts(),rooms=new Map(),lobby=createLobby(rooms,new Map([[map,{}]]));
 const call=(i,request={})=>lobby.handle(users[i],request,users);
 const first=call(0,reservation),room=first.joined.room;
 assert(first.joined.caravan&&first.reservation.caravan);
 const siege=call(1,{...reservation,caravan:undefined}).joined;
 assert.notEqual(siege.room,room);assert(!('caravan' in siege));
 assert.equal(call(2).rooms.filter(r=>r.caravan).length,1);
 for(const bad of [null,'true',1])assert.throws(()=>call(0,{...reservation,caravan:bad}),/unknown_caravan/);
 for(const sport of [0,1,3,undefined])assert.throws(()=>call(0,{...reservation,sport}),/unknown_caravan/);
 assert.throws(()=>call(0,{action:'join',room,caravan:false}),/room_unavailable/);
 assert.throws(()=>call(0,{action:'join',room:siege.room,caravan:true}),/room_unavailable/);
 assert.equal(call(0).reservation.room,room);
 call(0,{action:'invite',friendId:users[2].id});
 const invite=call(2).invitations[0];assert(invite.caravan);
 assert.equal(call(2,{action:'accept',id:invite.id}).joined.room,room);
 assert.equal(call(1,reservation).joined.room,room);
});

function match(caravan=true,sector=0,sport=2){
 const r={atlas:8,caravan,sector,sport,map,front:true,serial:0,mode:'ctf',teamBattle:true,scores:[0,0],
  elapsed:0,players:new Map(),started:true,shots:[],projectiles:[]};
 const ctx=cup.atlasArena(r,rules);cup.setup(r,ctx);
 function pilot(id,team){
  const p={id,accountId:id,team,rig:1,hull:'Hunter',gun:'Smoky',kills:0,deaths:0};
  assert(ctx.sim.spawn(p,r));r.players.set(id,p);return p;
 }
 const tick=(n=1)=>{for(let i=0;i<n;i++){r.elapsed+=.05;cup.advance(r,ctx,.05);}};
 const hit=b=>{r.shots.push({impact:true,b});tick();};
 const a=pilot('a',0),b=pilot('b',0),c=pilot('c',1);
 return {r,ctx,tick,hit,a,b,c,snap:(p=a)=>cup.packet(r,p)};
}

for(const caravan of [false,true])test((caravan?'Caravan':'Siege')+' checks terrain occlusion, distance, height and flight per tank',()=>{
 const {r,ctx,a,c,snap,tick,hit}=match(caravan);
 // Move the test zone to one side of an actual two-hit gate on the Atlas.
 const testZone={x:24,y:240,z:0};
 r.siege.zone=testZone;
 Object.assign(a,{x:30,y:240,z:0});
 assert(!ctx.sim.visiblePoint(a,r.siege.zone));tick(80);
 assert.equal(snap().zoneBlock,'wall');assert.equal(snap(c).zoneBlock,'');
 assert(!a.onObjective);assert.equal(snap().blueInside,0);assert.equal(snap().progress,0);
 const gate={x:27,y:241,z:0};
 hit(gate);assert.equal(snap().zoneBlock,'wall');
 hit(gate);
 // A terrain rebuild revalidates real Caravan stops. Restore our off-route probe.
 r.siege.zone=testZone;tick();
 assert.equal(snap().zoneBlock,'');assert(a.onObjective);
 Object.assign(a,{x:8.01,y:240,z:0});r.siege.zone=ctx.drops[0].p;
 tick();assert.equal(snap().blueInside,0);
 a.x=8;a.y=242;tick();assert.equal(snap().zoneBlock,'height');assert(!a.onObjective);
 a.y=240;a.jump={jet:true};tick();assert.equal(snap().zoneBlock,'air');assert(!a.onObjective);
 a.jump=null;tick();assert.equal(snap().zoneBlock,'');assert.equal(snap().blueInside,1);assert(a.onObjective);
});

test('A lone defender halts Caravan at 2v1. Standard Siege continues and alerts only the owner',()=>{
 for(const caravan of [false,true]){
  const {snap,a,b,c,tick}=match(caravan);
  Object.assign(a,snap().zone);tick(40);
  const initial=snap().progress;assert(Math.abs(initial+.5)<1e-7);
  for(const p of [b,c])Object.assign(p,snap().zone);
  tick(40);
  assert.equal(snap().blueInside,2);assert.equal(snap().redInside,1);
  assert.equal(snap().contested,caravan);assert.equal(snap().progress,caravan?initial:-1);
  assert.equal(snap().underAttack,!caravan);assert(!snap(c).underAttack);
  c.flipped=true;tick(40);assert(!snap().contested);assert(!snap().underAttack);assert.equal(snap().owner,0);
 }
});

test('All four sectors cycle across reachable zones, announce bot targets and finish at five captures',()=>{
 for(let sector=0;sector<4;sector++){
  const {r,ctx,tick,a,snap}=match(true,sector);
  for(let stage=1;stage<=5;stage++){
   const {zone,nextZone,alternateZone}=snap();
   assert.equal(snap().stage,stage);assert.equal(snap().progress,0);assert.equal(snap().owner,-1);
   assert.equal(new Set([zone.z,nextZone.z,alternateZone.z]).size,3);
   for(const site of [zone,nextZone,alternateZone])for(const base of ctx.bases)assert(ctx.path(base,site));
   Object.assign(a,zone);tick(79);assert.equal(r.scores[0],stage-1);
   tick();assert.equal(r.scores[0],stage);assert.equal(a.captures,stage);
   if(stage===5)break;
   assert.equal(snap().moveIn,8);
   assert.deepEqual(goal(r,{team:0,botIndex:1}),nextZone);
   tick(159);assert(snap().moveIn>0);assert(!a.onObjective);
   assert.equal(snap().blueInside,0);assert.deepEqual(snap().zone,zone);
   tick();assert.equal(snap().moveIn,0);assert.deepEqual(snap().zone,nextZone);
  }
  assert(r.finished&&r.early);assert.deepEqual(r.scores,[5,0]);
 }
});

test('Losing the bridge re-routes an announced destination and voids an active capture',()=>{
 for(const active of [false,true]){
  const {r,a,snap,tick,hit}=match();
  Object.assign(a,snap().zone);tick(240);
  Object.assign(a,snap().zone);tick(80);
  const deck=snap().nextZone,backup=snap().alternateZone;
  assert.equal(deck.y,246);
  if(active){tick(160);Object.assign(a,deck);tick(20);assert(snap().progress<0);}
  hit(deck);assert.equal(active?snap().zone.y:snap().nextZone.y,246);
  hit(deck);assert(r.field.broken&1);
  if(!active){
   assert.deepEqual(snap().nextZone,backup);assert(snap().moveIn>0);tick(158);
  }
  assert.deepEqual(snap().zone,backup);assert.equal(snap().progress,0);assert.equal(snap().owner,-1);
  assert.equal(snap().alternateZone,undefined);assert.deepEqual(r.scores,[2,0]);
 }
});

test('Unranked Caravan cannot contribute Siege results to the host or Pages league',()=>{
 const {r,a}=match(),board={action:'board'},league=createLeague();
 const pilot={id:a.id,name:'Alice'};league.register(pilot);a.activeSeconds=80;
 r.finished=true;r.id='caravan';r.scores=[5,0];league.settle(r);
 assert.equal(league.handle(pilot,board).me.played,0);
 const solo=createSolo({getItem:()=>null,setItem(){}});
 solo.finish({...reservation,match:r.id,activeSeconds:80,won:true});
 assert.equal(solo.handle(board).me.played,0);
});

test('Juggernaut sends the last fallen leader on each team and preserves snapshots',()=>{
 const {snap,tick,a,b,c}=match(false,0,3);tick();
 const before=snap();a.hp=c.hp=0;tick();
 assert.deepEqual(before.lastLeaders,['','']);assert.deepEqual(before.champions,[a.id,c.id]);
 assert.deepEqual(snap().lastLeaders,[a.id,c.id]);assert.equal(snap().champions[0],b.id);
 assert.deepEqual(before.leaderLosses,[false,false]);
 assert.deepEqual(snap().leaderLosses,[true,true]);
 tick();assert.deepEqual(snap().leaderLosses,[true,true]);
 b.hp=0;tick();assert.deepEqual(snap().leaderLosses,[true,false]);
});

test('Caravan screens both approaches while two bots per side target the beacon',()=>{
 for(let sector=0;sector<4;sector++){
  const {r,ctx}=match(true,sector);
  for(const {p:site} of ctx.drops)for(const team of [0,1]){
   r.siege.zone=site;
   const aims=Array.from({length:6},(_,i)=>goal(r,{team,botIndex:6*team+i+1}));
   assert.equal(aims.filter(t=>Math.hypot(t.x-site.x,t.z-site.z)<=8).length,2);
   for(const t of aims)assert(ctx.map.floor(t.x,t.z)!=null);
  }
 }
});

test('Two WebSocket pilots and a spectator follow the same announced spot and relocation',async t=>{
 const users=accounts(),server=createServer();
 const sim=attachArena(server,{rules,lazyMaps:true,guestLeague:true,maps:{[map]:{nav:[],walls:[],spawns:[]}},
  authenticate:req=>users.find(p=>p.id===req.headers.cookie)});
 t.after(()=>{for(const ws of sim.wss.clients)ws.terminate();server.close();});
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const site={url:'http://127.0.0.1:'+server.address().port};
 const book=user=>sim.lobby.handle(user,reservation,users).joined.room;
 const room=book(users[0]);assert.equal(book(users[1]),room);
 const links=[],ids=[];
 for(const [i,user] of users.entries()){
  const link=await client(site,user.id,{map,room,caravan:false,watch:i===2?users[0].username:undefined});
  const welcome=await link.wait(m=>m.type==='welcome');if(i===2)assert(welcome.observer);
  links.push(link);ids.push(welcome.id);
 }
 const r=sim.rooms.get(room);r.countdown=.05;
 const all=check=>Promise.all(links.map(c=>c.wait(m=>m.type==='state'&&m.started&&check(m.cup))));
 const start=await all(c=>c.caravan&&c.stage===1);
 assert(start.every(m=>m.requiredSeconds===0));
 const pilot=r.players.get(ids[0]);
 Object.assign(pilot,r.siege.zone);r.siege.progress=-.99;
 const notice=await all(c=>c.moveIn>0&&c.stage===1);
 for(const m of notice)assert.deepEqual(m.cup.nextZone,start[0].cup.nextZone);
 r.siege.moveIn=.05;
 const moved=await all(c=>c.stage===2);
 for(const m of moved)assert.deepEqual(m.cup.zone,notice[0].cup.nextZone);
});

test('Caravan neutral repair is announced to both sides and claimed once per slot',()=>{
 const {r,ctx,tick,a,c,snap}=match(true);tick();
 const s=snap().station;assert(s.wait>0);assert.deepEqual(snap(c).station,s);
 Object.assign(a,s.pos);Object.assign(c,s.pos);a.hp=c.hp=1;
 tick();assert(a.hp<2&&c.hp<2);r.elapsed=6;tick();
 // Ordinary passive regeneration still runs on each simulation tick.
 assert(a.hp>=Math.ceil(.35*a.maxHP));assert(c.hp<2);assert(!snap().station);
 a.disconnectedUntil=20;cup.advance(r,ctx,.05);tick();assert(c.hp<3);
 r.elapsed=45;tick();assert.notEqual(snap().station.id,s.id);
 const plain=match(false);plain.tick();assert(!plain.snap().station);
});
