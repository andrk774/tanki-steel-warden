'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const cup=require('../network/cup.cjs'),{createLobby}=require('../network/lobby.cjs');
const {fixture,map,rules}=require('./helpers/server.cjs'),{client}=require('./helpers/client.cjs');
const data={...map,spawns:Array.from({length:36},(_,i)=>({x:-50+20*(i%6),z:-50+20*Math.floor(i/6),y:0}))};
function setup(){
 const ctx=cup.arena('NeonBattle',data,rules);
 const r={id:'cup-test',map:'NeonBattle',mode:'ctf',front:true,teamBattle:true,started:true,elapsed:20,serial:0,scores:[0,0],players:new Map(),shots:[],projectiles:[]};
 cup.setup(r,ctx);
 const player=(team,id)=>({team,id,hp:100,maxHP:150,shield:0,maxShield:80,x:0,y:0,z:0,accountId:id});
 const a=player(0,'a'),b=player(1,'b');r.players.set(a.id,a);r.players.set(b.id,b);
 return {ctx,r,a,b,tick:()=>cup.advance(r,ctx,.05)};
}
test('opposing flag must be delivered home three times, own flag required',()=>{
 const {r,a,b,tick}=setup();
 const left=r.flags[0].home,right=r.flags[1].home;
 Object.assign(a,right);Object.assign(b,left);tick();
 assert.equal(r.flags[1].bearer,'a');Object.assign(a,left);tick();assert.equal(r.scores[0],0);
 b.hp=0;tick();tick();assert.equal(r.scores[0],1);
 for(let i=0;i<2;i++){Object.assign(a,right);tick();Object.assign(a,left);tick()}
 assert.equal(r.scores[0],3);assert.equal(a.captures,3);assert(r.finished);assert(r.early);
});
test('death drops flag and timer restores it, carrier loses camouflage',()=>{
 const {r,a,tick}=setup();a.moduleEnds=[0,30];Object.assign(a,r.flags[1].home);tick();tick();assert.equal(a.moduleEnds[1],0);
 Object.assign(a,{x:0,z:0});tick();a.hp=0;tick();
 assert.equal(r.flags[1].reset,8);assert(!r.flags[1].bearer);
 for(let i=0;i<162;i++)tick();assert.deepEqual(r.flags[1].pos,r.flags[1].home);
});
test('cargo is collectible only after landing, repair expires',()=>{
 const {r,a,tick}=setup();tick();Object.assign(a,r.gold.p);tick();assert(!a.wing);
 for(let i=0;i<100;i++)tick();
 assert.equal(a.wing,1);assert(a.hp>100);assert(!r.gold);
 r.elapsed+=15;tick();assert(!a.wing);
});
test('cup reservations allow 20 players without changing deathmatch capacity',()=>{
 const names=Array.from({length:21},(_,i)=>({id:'s'+i})),rooms=new Map();
 const lobby=createLobby(rooms,new Map([['NeonBattle',{}]]));
 const picks=names.map(p=>lobby.handle(p,{action:'cup',map:'NeonBattle'},names).joined.room);
 assert.equal(new Set(picks.slice(0,20)).size,1);assert.notEqual(picks[19],picks[20]);
 const normal=lobby.handle(names[0],{action:'quick',map:'NeonBattle'},names);
 assert.equal(normal.rooms.find(r=>r.name===normal.joined.room).capacity,8);
});
test('weekly tournament scores best per map; monthly ladder rolls over independently',()=>{
 const {r,a}=setup(),p={name:'tester'};Object.assign(a,{captures:2,kills:3});r.scores=[2,1];
 cup.record(p,a,r);a.captures=1;cup.record(p,a,r);
 assert.equal(cup.board([p]).cup[0].value,63);assert.equal(p.flagLeague.rating,1040);
 r.map='QuarryBattle';cup.record(p,a,r);assert.equal(cup.board([p]).cup[0].maps,2);
 r.week='new-week';cup.record(p,a,r);assert.equal(Object.keys(p.flagCup.best).length,1);
 r.roundSeason='new-month';cup.record(p,a,r);assert.equal(p.flagLeague.rating,1020);
});
test('two real clients see the same flags and 20 seats with bot replacement',async t=>{
 const maps=Object.fromEntries(require('../network/matchmaking.cjs').MAPS.map(n=>[n,data]));
 const f=await fixture({maps});t.after(()=>f.close());
 const pilots=[];
 for(const username of ['captainnorth','captainsouth']){
  const user=await f.request('/auth/register',{username,password:'local-test-password'});
  const m=await f.request('/player/lobby',{action:'cup',map:'NeonBattle'},user.cookie);
  assert.equal(m.status,200);
  const c=await client(f,user.cookie,{map:'NeonBattle',room:m.data.joined.room,revision:3});
  const welcome=await c.wait(p=>p.type==='welcome');pilots.push([c,welcome.id,user.cookie]);
 }
 const [[one,a],[two,b]]=pilots;
 const state=p=>p.type==='state'&&p.players.some(t=>t.id===a)&&p.players.some(t=>t.id===b);
 const x=await one.wait(state),y=await two.wait(state);
 assert.equal(x.players.length,20);assert.equal(x.players.filter(p=>p.team===0).length,10);
 assert.notEqual(x.players.find(t=>t.id===a).team,x.players.find(t=>t.id===b).team);
 assert.deepEqual(x.cup.flags,y.cup.flags);
 const r=[...f.server.arena.rooms.values()][0];
 Object.assign(r,{started:true,warming:false,elapsed:179.99,scores:[2,1]});
 for(const t of r.players.values())if(!t.bot)t.activeSeconds=65;
 await one.wait(p=>p.type==='state'&&p.finished);
 const board=async cookie=>(await f.request('/player/lobby',{action:'list'},cookie)).data.leaderboard;
 const before=await board(pilots[0][2]);
 assert.deepEqual(before.rank.map(p=>p.value),[1020,988]);
 assert.equal(before.cup[0].value,30);
 await f.restart();
 const u=await f.request('/auth/login',{username:'captainnorth',password:'local-test-password'});
 assert.deepEqual(await board(u.cookie),before);
});
test('cover stops shells and movement only in the cup variant, graph connects bases',()=>{
 for(const name of Object.keys(cup.sectors)){
  const ctx=cup.arena(name,data,rules);
  assert(ctx.path(...ctx.bases));
  const {p,size}=ctx.walls[0],o={...p,x:p.x-size.x/2-5};
  const hit=ctx.map.cast(o,{x:1,y:0,z:0},20);
  assert(Math.abs(hit.distance-5)<.02);
  const pos=ctx.map.move({...o,y:0},10,0);
  assert(pos.x<=p.x-size.x/2);
 }
});
test('three drone abilities are timed, and kills cannot score as flags',()=>{
 const {a,b,r,ctx,tick}=setup();
 a.shield=0;r.nextDrop=60;
 for(const kind of [3,2]){
  r.gold={kind,high:0,p:{x:0,y:0,z:0}};tick();
  assert.equal(cup.packet(r,a).drone,kind);
  if(kind===3)assert(a.shield>0);
 }
 Object.assign(a,{hull:'Hunter',gun:'Smoky',kills:0});
 Object.assign(b,{hp:10,deaths:0,shield:0,team:1,mass:1,impact:{x:0,y:0,z:0}});
 ctx.sim.damage(r,b,a,100,{x:1,y:0,z:0});assert.equal(a.kills,1);assert.deepEqual(r.scores,[0,0]);
});
test('carrier and propulsion drone increase actual forward speed',()=>{
 function speed(carrier,wing){
  const {a,b,r,ctx}=setup();r.players.delete(b.id);
  Object.assign(a,{hull:'Hunter',gun:'Smoky',moduleSlots:[],moduleLevels:[]});
  assert(ctx.sim.spawn(a,r));
  Object.assign(a,{x:0,y:0,z:-10,carrier,wing,drive:1,turn:0,lastInput:10,speed:a.maxSpeed*1.6});
  for(let i=0;i<35;i++)ctx.sim.tick(r,.05,10);
  return a.speed;
 }
 const base=speed(false,0);
 assert(base>0);
 assert(Math.abs(speed(true,0)/base-1.2)<.001);
 assert(Math.abs(speed(false,2)/base-1.28)<.001);
});
