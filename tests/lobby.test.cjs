'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createLobby,LEASE_MS}=require('../network/lobby.cjs');
const {fixture}=require('./helpers/server.cjs'),{client}=require('./helpers/client.cjs');
test('matchmaking accounts for reservations, expiry, map and room state',()=>{
 let now=1000;const rooms=new Map(),maps=new Map([['SandboxBattle',{}],['QuarryBattle',{}]]);
 const lobby=createLobby(rooms,maps,{clock:()=>now});const accounts=Array.from({length:9},(_,i)=>({id:'p'+i,name:'Pilot '+i}));
 const picked=accounts.map(p=>lobby.handle(p,{action:'quick',map:'SandboxBattle'},accounts).joined.room);
 assert.equal(new Set(picked.slice(0,8)).size,1);assert.notEqual(picked[8],picked[0]);
 assert.equal(lobby.handle(accounts[0],{action:'list'},accounts).rooms.find(r=>r.name===picked[0]).available,1);
 assert.equal(lobby.handle(accounts[8],{action:'list'},accounts).rooms.find(r=>r.name===picked[0]).available,0);
 assert.equal(lobby.handle(accounts[0],{action:'quick',map:'SandboxBattle'},accounts).joined.room,picked[0]);
 const different=lobby.handle(accounts[0],{action:'quick',map:'QuarryBattle'},accounts).joined;
 assert.equal(different.map,'QuarryBattle');assert(!rooms.get(picked[0]).reservations.has('p0'));
 const privateRoom={players:new Map([['bot',{bot:true}]]),solo:0};rooms.set('solo',privateRoom);rooms.set('practice',{...privateRoom,solo:undefined,practice:true});
 assert(!lobby.handle(accounts[0],{action:'list'},accounts).rooms.some(r=>r.name==='solo'||r.name==='practice'));
 now+=LEASE_MS+1;lobby.cleanup();assert.equal(lobby.handle(accounts[0],{action:'list'},accounts).reservation,null);
 assert.equal(lobby.handle(accounts[0],{action:'list'},accounts).rooms.length,0);
});
test('friends can reserve together; completed matches leave the list',()=>{
 const rooms=new Map(),maps=new Map([['SandboxBattle',{}]]);let now=1000;
 const lobby=createLobby(rooms,maps,{clock:()=>now});const a={id:'a',name:'Alpha',friends:['b']},b={id:'b',name:'Beta',friends:['a']},accounts=[a,b];
 const host=lobby.handle(a,{action:'invite',friendId:'b',map:'SandboxBattle'},accounts).reservation;
 const incoming=lobby.handle(b,{action:'list'},accounts);assert.equal(incoming.invitations.length,1);
 const guest=lobby.handle(b,{action:'accept',id:incoming.invitations[0].id},accounts).joined;assert.equal(guest.room,host.room);
 const room=rooms.get(host.room);assert.equal(room.reservations.size,2);
 assert.equal(lobby.handle(b,{action:'list'},accounts).invitations.length,0);
 room.finished=true;assert.equal(lobby.handle(a,{action:'list'},accounts).rooms.length,0);
 now+=LEASE_MS+1;lobby.cleanup();assert(!rooms.has(host.room));
});
test('real API and WebSockets: friends enter one room and reconnect without a duplicate tank',async()=>{
 const f=await fixture();let a,b,resumed;
 try {
  const one=await f.request('/auth/register',{username:'pilotone',password:'local-test-password'}),two=await f.request('/auth/register',{username:'pilottwo',password:'local-test-password'});
  assert.equal(one.status,200);assert.equal(two.status,200);
  assert.equal((await f.request('/player/lobby',{action:'list'})).status,401);
  await f.request('/player/friends',{action:'add',username:'pilottwo'},one.cookie);
  await f.request('/player/friends',{action:'accept',username:'pilotone'},two.cookie);
  const invite=await f.request('/player/lobby',{action:'invite',friendId:two.data.id,map:'QuarryBattle'},one.cookie);assert.equal(invite.status,200);
  const incoming=await f.request('/player/lobby',{action:'list'},two.cookie);
  const accepted=await f.request('/player/lobby',{action:'accept',id:incoming.data.invitations[0].id},two.cookie);assert.equal(accepted.status,200);
  const join={room:invite.data.reservation.room,map:'QuarryBattle'};assert.equal(accepted.data.joined.room,join.room);
  a=await client(f,one.cookie,join);const original=await a.wait(p=>p.type==='welcome');
  b=await client(f,two.cookie,join);await b.wait(p=>p.type==='welcome');
  const warm=await b.wait(p=>p.type==='state'&&p.warming&&p.countdown>0);
  assert.equal(warm.remaining,180);assert(!warm.started);
  f.server.arena.rooms.get(join.room).countdown=.05;
  const state=await b.wait(p=>p.type==='state'&&p.started&&p.players.length===2);assert.equal(state.map,'QuarryBattle');
  assert.equal(f.server.arena.rooms.get(join.room).reservations.size,0);
  const gone=new Promise(resolve=>a.ws.once('close',resolve));a.ws.terminate();await gone;
  for(let n=0;n<100&&!f.server.arena.rooms.get(join.room).players.get(original.id).disconnectedUntil;n++)await new Promise(resolve=>setTimeout(resolve,5));
  resumed=await client(f,one.cookie,join);const welcome=await resumed.wait(p=>p.type==='welcome');
  assert.equal(welcome.resumed,true);assert.equal(welcome.id,original.id);assert.equal(f.server.arena.rooms.get(join.room).players.size,2);
 }finally{for(const c of [a,b,resumed])if(c)await c.close();await f.close();}
});
test('Public quick match leaves pending squad seats alone and skips private sessions',()=>{
 const maps=new Map([['SandboxBattle',{}]]);
 const squad={map:'SandboxBattle',players:new Map(),teamBattle:true,seats:new Map([['a',{team:0,until:Date.now()+90000}]])};
 const rooms=new Map([['squad',squad],['private',{map:squad.map,players:new Map([['a',{accountId:'a'}]]),closed:true}]]);
 const lobby=createLobby(rooms,maps),p={id:'b',name:'Beta'};
 assert.deepEqual(lobby.handle(p,{action:'list'},[p]).rooms,[]);
 assert.equal(rooms.get('squad'),squad);
 const picked=lobby.handle(p,{action:'quick',map:squad.map},[p]).joined;
 assert(!['squad','private'].includes(picked.room));
});

test('declining an invitation preserves a seat the guest already picked',()=>{
 const rooms=new Map(),lobby=createLobby(rooms,new Map([['SandboxBattle',{}]]));
 const a={id:'a',friends:['b']},b={id:'b',friends:['a']},accounts=[a,b];
 const picked=lobby.handle(b,{action:'quick',map:'SandboxBattle'},accounts).joined;
 lobby.handle(a,{action:'invite',friendId:'b',map:'SandboxBattle'},accounts);
 const [invite]=lobby.handle(b,{action:'list'},accounts).invitations;
 assert.deepEqual(lobby.handle(b,{action:'decline',id:invite.id},accounts).reservation,picked);
});

test('switching maps cancels stale invitations and finished matches release seats',()=>{
 const rooms=new Map(),lobby=createLobby(rooms,new Map([['SandboxBattle',{}],['QuarryBattle',{}]]));
 const a={id:'a',friends:['b']},b={id:'b',friends:['a']},accounts=[a,b];
 lobby.handle(a,{action:'invite',friendId:'b',map:'SandboxBattle'},accounts);
 const next=lobby.handle(b,{action:'quick',map:'QuarryBattle'},accounts);
 assert.equal(next.invitations.length,0);
 rooms.get(next.joined.room).finished=true;
 assert.equal(lobby.handle(b,{action:'list'},accounts).reservation,null);
});

test('a solo join cannot convert an existing public lobby into a bot operation',async t=>{
 const f=await fixture();t.after(()=>f.close());
 const one=await f.request('/auth/register',{username:'firstpilot',password:'local-test-password'});
 const two=await f.request('/auth/register',{username:'secondpilot',password:'local-test-password'});
 const {data}=await f.request('/player/lobby',{action:'quick',map:'SandboxBattle'},one.cookie);
 const room=data.joined.room;
 const c=await client(f,two.cookie,{room,solo:0,difficulty:1});
 const code=await new Promise(resolve=>c.ws.once('close',resolve));
 assert.equal(code,1008);
 const active=f.server.arena.rooms.get(room);
 assert.equal(active.players.size,0);
 assert.equal(active.reservations.size,1);
 assert.equal(active.solo,undefined);
});

test('public lobby separates occupancy, live pilots and free seats for the squad',()=>{
 const rooms=new Map(),maps=new Map([['SandboxBattle',{}]]);
 const lobby=createLobby(rooms,maps,{clock:()=>100});
 const a={id:'a'},b={id:'b'},accounts=[a,b];
 const {room}=lobby.handle(a,{action:'quick',map:'SandboxBattle'},accounts).joined;
 const r=rooms.get(room);
 for(let i=0;i<6;i++)r.players.set(i,{accountId:'p'+i,disconnectedUntil:i===0?200:0});
 rooms.set('private',{closed:true,map:'SandboxBattle',mode:'points',players:new Map(),seats:new Map([['a',{until:200}]])});
 const view=lobby.handle(a,{action:'list'},accounts,['a','b']);
 assert.equal(view.online,5);
 assert.equal(view.rooms.length,1);
 assert.equal(view.rooms[0].free,1);
 assert.equal(view.rooms[0].needed,1);
 assert.equal(view.groupSize,2);
 assert.equal(view.privateMatch.mode,'points');
 assert.equal(lobby.handle(b,{},accounts).privateMatch,null);
 r.players.set(6,{accountId:'p6'});
 const full=lobby.handle(a,{},accounts,['a','b']).rooms[0];
 assert.equal(full.free,0);
 assert.equal(full.available,1);
 assert.equal(full.needed,1);
});
