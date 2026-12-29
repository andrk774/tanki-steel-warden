'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createLobby}=require('../network/lobby.cjs');
const cup=require('../network/cup.cjs');
const {pass}=require('../network/rebirth.cjs');
const rules=require('./fixtures/arena-rules.json');
const map='HeliosBattle';

test('Atlas variants have independent leases and reject invalid or conflicting requests',()=>{
 const users=Array.from({length:17},(_,id)=>({id:String(id)}));
 const rooms=new Map(),lobby=createLobby(rooms,new Map([[map,{}]]));
 const call=(i,request)=>lobby.handle(users[i],request,users);
 const pick=(i,sport,sector)=>call(i,{action:'atlas',atlas:8,rig:1,sport,sector});
 const original=pick(0).joined.room;
 for(let sport=0;sport<4;sport++)for(let sector=0;sector<4;sector++){
  const {joined,reservation}=pick(sport*4+sector,sport,sector);
  assert.equal(joined.sport,sport);assert.equal(joined.sector,sector);
  assert.equal(reservation.sport,sport);assert.equal(reservation.sector,sector);
  if(!sport&&!sector)assert.equal(joined.room,original);
 }
 const list=call(16,{}).rooms;
 assert.equal(new Set(list.map(r=>r.sport+':'+r.sector)).size,16);
 const room=pick(16,1,3).joined.room;
 assert.equal(room,call(7,{}).reservation.room);
 for(const bad of [-1,null,4,1.5,'1',true]){
  assert.throws(()=>pick(16,bad,1),/unknown_sport/);
  assert.throws(()=>pick(16,1,bad),/unknown_sector/);
 }
 assert.throws(()=>call(16,{action:'atlas',atlas:1,sport:2}),/unknown_sport/);
 assert.throws(()=>call(16,{action:'join',room,sport:3}),/room_unavailable/);
 assert.throws(()=>call(16,{action:'join',room,sector:2}),/room_unavailable/);
 assert.equal(call(16,{}).reservation.room,room);
 assert.equal(call(16,{action:'join',room}).joined.sport,1);
 assert.equal(pick(16,0,0).joined.room,original);
 assert(!rooms.get(room).reservations.has('16'));
});

function match(sport,sector=0){
 const r={atlas:8,sport,sector,map,front:true,serial:0,mode:'ctf',teamBattle:true,scores:[0,0],
  elapsed:0,players:new Map(),started:true,shots:[],projectiles:[]};
 const ctx=cup.atlasArena(r,rules);cup.setup(r,ctx);
 function pilot(id,team){
  const p={id,accountId:id,team,rig:1,hull:'Hunter',gun:'Smoky',kills:0,deaths:0};
  assert(ctx.sim.spawn(p,r));r.players.set(id,p);return p;
 }
 const tick=(n=1)=>{for(let i=0;i<n;i++){r.elapsed+=.05;cup.advance(r,ctx,.05);}};
 return {r,ctx,tick,a:pilot('a',0),b:pilot('b',0),c:pilot('c',1),pilot};
}

for(const sport of [0,1])test((sport?'Rugby ball':'CTF flag')+' passes respect aim, terrain, life state, timeout and assists',()=>{
 const {r,ctx,tick,a,b,c}=match(sport);
 const item=r.ball||r.flags[1],goal=r.flags[sport?1:0].home;
 const send=p=>pass(r,p,ctx);
 Object.assign(a,item.home);Object.assign(c,ctx.bases[1],{z:24});tick();
 assert.equal(item.bearer,a.id);
 Object.assign(a,{x:20,z:0,aim:Math.PI/2});
 Object.assign(b,{x:32,z:0});tick();
 assert(!send(a),'gate at x=27');
 a.x=0;b.x=23;tick();assert.equal(cup.packet(r,a).passTo,b.id,'23 m: show teammate');
 b.x=25;tick();assert(!cup.packet(r,a).passTo,'25 m: hide marker');assert(!send(a),'out of range');
 b.x=-6;assert(!send(a),'behind turret');
 b.x=8;c.x=5;c.z=0;
 for(const key of ['jump','flipped','disconnectedUntil','flight','falling']){
  b[key]=1;assert(!send(a),key);b[key]=0;
 }
 a.jump={jet:true};tick();assert.equal(item.bearer,a.id);assert(!send(a));a.jump=null;
 a.x=sport?0:12;b.x=sport?12:0;a.aim=sport?Math.PI/2:-Math.PI/2;
 b.moduleEnds[1]=50;tick();
 assert.equal(cup.packet(r,a).passTo,b.id);
 a.empUntil=r.elapsed+2;assert(!send(a));a.empUntil=0;
 assert(!send(c));assert(send(a));assert(!send(a));
 assert(!a.carrier&&b.carrier);assert.equal(item.bearer,b.id);assert.equal(b.moduleEnds[1],0);
 b.aim=-a.aim;assert(!send(b),'relay cooldown');
 Object.assign(b,goal);tick();
 assert.equal(r.scores[0],1);assert.equal(b.captures,1);assert.equal(a.assistXP,7);
 assert.equal(cup.packet(r,a).relayAssist,1);
 assert.equal(cup.packet(r,b).relayAssist,0);
 r.scores[0]++;assert.equal(cup.packet(r,a).relayAssist,0);
 assert.equal(item.bearer,'');assert.deepEqual(item.pos,item.home);
 assert.deepEqual(r.flags.map(f=>f.bearer),['','']);
});

test('Rugby changes possession on a drop, resets a loose ball after 5 s and ends at three goals',()=>{
 const {r,tick,a,b,c}=match(1,1);
 Object.assign(b,{x:-45,z:24});Object.assign(c,{x:45,z:24});
 const ball=r.ball;
 Object.assign(a,ball.home);tick();a.x=10;tick();a.hp=0;tick();
 assert.equal(ball.reset,5);
 Object.assign(c,ball.pos);tick();assert.equal(ball.bearer,c.id);
 c.hp=0;tick(101);assert.deepEqual(ball.pos,ball.home);
 c.hp=100;
 for(let i=0;i<3;i++){
  Object.assign(c,ball.home);tick();Object.assign(c,r.flags[1].home);tick();
  assert.equal(r.scores[1],i);
  Object.assign(c,r.flags[0].home);tick();
 }
 assert.deepEqual(r.scores,[0,3]);assert(r.early&&r.finished);
 assert.equal(cup.packet(r,c).sector,1);assert.equal(cup.packet(r,c).sport,1);
});

test('Siege balances only grounded tanks, neutralizes before takeover and scores complete seconds',()=>{
 const {r,tick,a,b,c}=match(2,2);
 const snap=()=>cup.packet(r,a);
 for(const p of [a,b,c])Object.assign(p,snap().zone);
 b.y+=3;tick();assert.equal(cup.packet(r,b).zoneBlock,'height');assert.equal(snap().blueInside,1);b.y-=3;
 b.jump={jet:true};tick(80);assert(snap().contested);assert.equal(snap().progress,0);
 b.jump=null;tick(80);assert.equal(snap().owner,0);assert.equal(snap().progress,-1);
 assert.equal(a.captures,1);assert(!c.captures);
 tick(19);assert.deepEqual(r.scores,[0,0]);tick();assert.deepEqual(r.scores,[1,0]);
 b.flipped=true;tick(20);assert.deepEqual(r.scores,[1,0]);
 a.disconnectedUntil=1;tick(80);assert.equal(snap().owner,-1);
 tick(80);assert.equal(snap().owner,1);assert.equal(snap().progress,1);
 tick(1200);assert.deepEqual(r.scores,[1,60]);assert(r.finished&&r.early);
});

test('Juggernaut doubles health once, scores only the champion, rotates and allows a simultaneous finish',()=>{
 const {r,ctx,tick,a,b,c,pilot}=match(3,3);
 const d=pilot('d',1),base=a.hp;
 tick(5);assert.deepEqual(cup.packet(r,a).champions,[a.id,c.id]);
 assert.equal(a.hp,2*base);assert.equal(a.maxHP,2*base);
 const kill=(victim,owner)=>ctx.sim.damage(r,victim,owner,9999,{x:1,y:0,z:0});
 kill(d,a);tick();assert.deepEqual(r.scores,[0,0]);
 assert(ctx.sim.spawn(d,r));kill(a,c);tick(2);
 assert.deepEqual(r.scores,[0,1]);assert.equal(r.champions[0],b.id);
 assert(ctx.sim.spawn(a,r));assert.equal(a.hp,base);
 r.scores=[2,2];kill(c,b);kill(b,d);tick();
 assert.deepEqual(r.scores,[3,3]);assert(r.early&&r.finished);
});

test('All four tactical previews match the server terrain, including raised, breakable and portal tiles',()=>{
 const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../Assets/WebGLTemplates/TankiGarage/lobby.js'),'utf8');
 const foundry=JSON.parse(source.match(/const atlasLayouts=(.*);/)[1])[7];
 const layouts=JSON.parse(source.match(/const titanLayouts=([\s\S]+?);/)[1].replace('atlasLayouts[7]',JSON.stringify(foundry)));
 const {layout}=require('../network/atlas.cjs');
 assert.equal(layouts.length,4);
 for(const [index,preview] of layouts.entries())assert.deepEqual(preview,layout(8,index).tiles);
});

test('Three WebSocket clients agree on rugby possession and cannot choose a target or override a booked mode',async t=>{
 const {createServer}=require('node:http'),{attachArena}=require('../network/arena.cjs');
 const {client}=require('./helpers/client.cjs');
 const server=createServer(),users=['a','b','c'].map(id=>({id,inventory:['Wasp','Smoky']}));
 const sim=attachArena(server,{rules,lazyMaps:true,maps:{[map]:{nav:[],walls:[],spawns:[]}},
  authenticate:req=>users.find(p=>p.id===req.headers.cookie)});
 t.after(()=>{for(const ws of sim.wss.clients)ws.terminate();server.close();});
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const site={url:'http://127.0.0.1:'+server.address().port},pilots=[];
 for(const u of users){
  const {room}=sim.lobby.handle(u,{action:'atlas',atlas:8,sector:1,sport:1,rig:1},users).joined;
  const link=await client(site,u.id,{room,map,sector:3,sport:2});
  const {id}=await link.wait(m=>m.type==='welcome');
  pilots.push({link,id,room});
 }
 const [a,b,c]=pilots,r=sim.rooms.get(a.room);r.countdown=.05;
 const start=await a.link.wait(m=>m.type==='state'&&m.started);
 assert.equal(start.cup.sector,1);assert.equal(start.cup.sport,1);
 for(const [i,{id}] of pilots.entries()){
  const p=r.players.get(id);
  Object.assign(p,r.ball.home,{x:i*7,aim:Math.PI/2,desiredAim:Math.PI/2});
 }
 const possession=id=>m=>m.cup?.ball?.bearer===id;
 const frame=await a.link.wait(possession(a.id));
 assert.equal(frame.cup.passTo,c.id);
 a.link.send({type:'pass',target:b.id});
 await Promise.all(pilots.map(p=>p.link.wait(possession(c.id))));
 assert.equal(r.ball.bearer,c.id);
});

test('CTF counts each escort interval once and credits separate pass and assist events without kills',()=>{
 const {r,ctx,tick,a,b,c}=match(0);
 Object.assign(a,r.flags[1].home);Object.assign(c,ctx.bases[1],{z:24});tick();
 Object.assign(a,{x:12,z:0,aim:-Math.PI/2});Object.assign(b,{x:0,z:0,y:a.y});tick();
 const n=cup.packet(r,b).escortMs;assert(n>=50);
 cup.advance(r,ctx,.05);assert.equal(cup.packet(r,b).escortMs,n);
 b.x=-6;tick();assert.equal(cup.packet(r,b).escortMs,n);
 b.x=0;tick();assert.equal(cup.packet(r,b).escortMs,n+50);
 assert(pass(r,a,ctx));assert(!pass(r,a,ctx));Object.assign(b,r.flags[0].home);tick();
 const snap=cup.packet(r,a);
 assert(snap.roles.pass&&snap.roles.assist);
 assert.notEqual(snap.roles.pass.id,snap.roles.assist.id);
 assert.deepEqual(cup.packet(r,a).roles,snap.roles);assert.equal(a.kills,0);
});
test('CTF replays keep both the loss and the defender return',()=>{
 const {r,tick,a,c}=match(0);
 Object.assign(a,r.flags[1].home);tick();a.hp=0;tick();
 Object.assign(c,r.flags[1].pos);tick();
 const snap=cup.packet(r,c);
 assert.deepEqual(snap.events.map(e=>e.kind),['take','drop','return']);
 assert.equal(snap.roles.defense.id,snap.events[2].id);
 r.elapsed+=31;assert.equal(cup.packet(r,c).events.length,0);
});
