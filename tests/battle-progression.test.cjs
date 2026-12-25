'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {geometry}=require('../network/geometry.cjs');
const {createSimulation}=require('../network/simulation.cjs');
const points=require('../network/control-points.cjs');
const {rank}=require('../network/progression.cjs');
const {advanceTeams}=require('../network/matchmaking.cjs');
const rules=require('./fixtures/arena-rules.json');

function setup(){
 const data={nav:[-120,0,-120,120,0,-120,120,0,120,-120,0,-120,120,0,120,-120,0,120],walls:[],
  spawns:[[-30,-5],[30,-5],[0,0],[-50,-50],[50,50],[0,60]].map(([x,z])=>({x,y:0,z}))};
 const map=geometry(data),sim=createSimulation(data,map,rules);
 const room={id:'points',map:'SandboxBattle',teamBattle:true,mode:'points',players:new Map(),scores:[0,0],
  seats:new Map(),elapsed:0,started:true,finished:false,shots:[],projectiles:[]};
 const players=[0,0,1,0,0].map((team,i)=>{
  const p={id:String(i),accountId:'a'+i,team,hull:'Wasp',gun:'Smoky',kills:0,deaths:0,lastInput:0};
  assert(sim.spawn(p,room));room.players.set(p.id,p);
  return p;
 });
 points.install(room,data,sim);
 for(const t of players)Object.assign(t,{x:80,z:80});
 const run=n=>{for(let i=0;i<n;i++)points.advance(room,sim,.05);};
 return {room,map,sim,players,run};
}

test('capture checks sight, height, majority, double cap, enemy recapture and inactivity',()=>{
 const {room,map,sim,players:[a,b,enemy,c,d],run}=setup();
 const middle=room.points[1];
 Object.assign(a,{x:1,z:1,y:10});run(1);assert.equal(middle.blue,0);
 a.y=0;
 const cast=map.cast;map.cast=()=>({distance:.1});
 run(1);assert.equal(middle.blue,0);map.cast=cast;
 a.moduleEnds[1]=20;run(1);assert.equal(a.moduleEnds[1],0);assert(a.onObjective);
 Object.assign(enemy,{x:1,z:2});run(100);assert.equal(middle.control,.05/8);
 for(const p of [b,c,d])Object.assign(p,{x:-2,z:-2});
 run(79);assert.equal(middle.owner,-1);run(1);assert.equal(middle.owner,0);
 assert.equal(a.captures,1);assert.equal(b.matchXP,5);assert.equal(room.scores[0],0);
 enemy.x=80;run(20);assert.equal(room.scores[0],1);assert(!a.onObjective);
 for(const p of [a,b,c,d])p.x=80;
 enemy.x=1;enemy.disconnectedUntil=1;run(20);assert.equal(middle.control,1);
 delete enemy.disconnectedUntil;run(160);assert.equal(middle.owner,-1);
 enemy.x=80;a.x=1;run(160);assert.equal(a.captures,1);assert.equal(a.matchXP,5);
 a.x=80;enemy.x=1;run(320);assert.equal(middle.owner,1);assert.equal(enemy.matchXP,10);
 room.scores=[85,99.95];advanceTeams(room);assert.equal(room.mercyAt,undefined);
 run(1);assert(room.finished&&room.early);points.finalize(room);
 assert.deepEqual(room.scores,[85,100]);assert.equal(sim.packet(room,enemy).progress.awarded,0);
});

test('assists use actual hull loss once per life and kills do not grant team points in capture',()=>{
 const {room,sim,players:[a,killer,target]}=setup();
 const hit=(by,amount)=>sim.damage(room,target,by,amount,{x:1,y:0,z:0});
 target.shield=20;hit(a,20);assert(!target.contributions?.size);
 hit(a,25);hit(a,50);hit(killer,9999);hit(killer,9999);
 assert.equal(a.assists,1);assert.equal(a.matchXP,4);assert.equal(killer.matchXP,10);
 assert.equal(killer.kills,1);assert(!killer.assists);assert.deepEqual(room.scores,[0,0]);
 assert(sim.spawn(target,room));hit(killer,999);assert.equal(a.assists,1);
 assert(sim.spawn(target,room));room.closed=true;target.shield=0;hit(a,1);hit(killer,999);
 assert.equal(a.assists,2);assert.equal(killer.matchXP,20);assert.equal(a.matchXP,4);
});

test('warm-up allows driving and firing, pauses on disconnect, resets spawns, modules and projectiles',()=>{
 const {room,sim,players:[a,,b]}=setup();
 room.started=false;room.players=new Map([[a.id,a],[b.id,b]]);
 Object.assign(a,{x:0,z:0,drive:1,fire:true,cooldown:0,moduleSlots:[1]});
 Object.assign(b,{x:0,z:15});room.seats.set('loading',{team:0});
 sim.tick(room,.05,0);assert(room.warming&&!room.started&&a.z>0);assert(room.shots.length);
 assert(!sim.activate(room,a,0));assert.equal(room.elapsed,0);
 sim.damage(room,b,a,9999,{x:0,y:0,z:1});assert.equal(b.hp,b.maxHP);
 room.seats.clear();sim.tick(room,.05,0);assert.equal(sim.packet(room,a).countdown,10);
 b.disconnectedUntil=1;sim.tick(room,.05,0);assert.equal(sim.packet(room,a).countdown,0);
 delete b.disconnectedUntil;
 for(let i=0;i<199;i++)sim.tick(room,.05,600);
 assert(room.warming&&!room.started);assert.equal(room.elapsed,0);
 room.projectiles.push({});room.scores[1]=3;a.moduleReady=[99];a.hp=1;
 sim.tick(room,.05,600);assert(room.started&&!room.warming);
 assert.equal(a.hp,a.maxHP);assert.equal(a.speed,0);assert.equal(a.warp,2);
 assert(!a.moduleReady[0]);assert.equal(a.cooldown,0);assert.equal(room.projectiles.length,0);
 assert.equal(room.shots.length,0);assert.deepEqual(room.scores,[0,0]);
});

test('rank thresholds and maximum stay independent of league',()=>{
 assert.equal(rank().level,1);assert.equal(rank(99).level,1);
 assert.equal(rank(100).level,2);assert.equal(rank(100).next,225);
 assert.equal(rank(225).level,3);assert.equal(rank(1e6).level,20);assert.equal(rank(1e6).next,0);
});

test('opposing teams reaching the point cap together draw and both captures are logged',()=>{
 const {room,players,run}=setup();
 for(const [i,player] of [[0,players[0]],[1,players[2]]]){
  Object.assign(player,room.points[i].p);
  room.points[i].control=i===0?.999:-.999;
 }
 room.scores=[99.99,99.99];run(1);points.finalize(room);
 assert.equal(room.finished,true);assert.equal(room.draw,true);
 assert.deepEqual(room.captureLog.map(e=>e.owner),[0,1]);
 assert.equal(require('../network/rewards.cjs').wonMatch(room,players[0],players),false);
});

test('railgun charge is canceled on EMP or death, and the muzzle reports cover',()=>{
 const {room,players,sim,map}=setup();
 const [a,,b]=players;Object.assign(a,{gun:'Railgun',fire:true,charge:.3,charging:true,empUntil:2});
 sim.tick(room,.05,0);assert.equal(a.charge,0);assert.equal(a.charging,false);
 Object.assign(a,{charge:.25,charging:true,shield:0,hp:10});
 sim.damage(room,a,b,100,{x:0,y:0,z:1});assert.equal(a.hp,0);assert.equal(a.charge,0);
 map.cast=()=>({distance:0});assert(sim.packet(room,b).obstructed);
});

test('railgun impact on a ramp stays finite and is weaker on heavy hulls',()=>{
 const nav=[-80,-8,-80,80,-8,-80,80,8,80,-80,-8,-80,80,8,80,-80,8,80];
 function impact(hull){
  const data={nav,spawns:[{x:0,y:0,z:0}]},sim=createSimulation(data,geometry(data),rules);
  const room={started:true,players:new Map(),elapsed:0,shots:[],projectiles:[]};
  const p={id:'target',hull,gun:'Smoky',lastInput:0};
  assert(sim.spawn(p,room));room.players.set(p.id,p);
  sim.damage(room,p,{id:'gunner',gun:'Railgun'},2,{x:0,y:.15,z:1});sim.tick(room,.05,0);
  assert(Number.isFinite(p.y)&&p.z>0);assert(Math.abs(p.y-.1*p.z)<.001);return p.z;
 }
 assert(impact('Wasp')>impact('Titan'));
});

test('moving hulls separate without penetrating and displace a light tank farther',()=>{
 for(const speed of [0,3,7]){
  const {room,players,sim}=setup();room.players.clear();
  const [a,b]=players;
  Object.assign(a,{x:-1,z:0,mass:1,speed});Object.assign(b,{x:1,z:0,mass:2.2,speed:-speed});
  room.players.set(a.id,a);room.players.set(b.id,b);
  for(let i=0;i<40;i++)sim.tick(room,.05,i*50);
  assert(-1-a.x>b.x-1);assert(b.x-a.x>2.4);
 }
});

test('neutral capture decays only after six consecutive empty seconds, owned sites stay intact',()=>{
 const {room,players:[a,b,enemy],run}=setup(),mid=room.points[1];
 Object.assign(a,mid.p);run(80);a.x=80;
 run(120);assert(Math.abs(mid.control-.5)<1e-6);
 run(60);assert(Math.abs(mid.control-.25)<1e-6);
 Object.assign(b,mid.p);Object.assign(enemy,mid.p);run(160);
 assert.equal(mid.vacant,0);assert(Math.abs(mid.control-.25)<1e-6);
 b.x=enemy.x=80;run(181);assert.equal(mid.control,0);
 Object.assign(a,mid.p);run(160);a.x=80;run(400);
 assert.equal(mid.owner,0);assert.equal(mid.control,1);assert.equal(a.captures,1);
});

test('capture layouts stay distinct on a shared mesh and preserve marker order',()=>{
 const {room,sim}=setup();
 for(const [map,expected] of Object.entries({
  SandboxBattle:[[-24,10],[0,0],[30,-8]],FoundryBattle:[[-30,12],[0,0],[30,12]],QuarryBattle:[[-24,-18],[0,0],[24,14]]
 })){
  room.map=map;points.install(room,{spawns:[]},sim);
  assert.deepEqual(room.points.map(({p})=>[p.x,p.z]),expected);
 }
});

test('projectile impact carries the final segment for oriented surface effects',()=>{
 const {room,map,sim,players:[owner]}=setup();
 const position={x:0,y:1,z:0};
 const cast=map.cast;
 map.cast=(o,d,range,r)=>o===position?{distance:.5}:cast(o,d,range,r);
 room.projectiles.push({owner,position,direction:{x:0,y:0,z:1},remaining:12});
 sim.tick(room,.05,0);
 assert.equal(room.projectiles.length,0);
 const impact=room.shots.find(s=>s.impactOnly);
 assert.deepEqual(impact.a,position);
 assert.deepEqual(impact.b,{x:0,y:1,z:.5});
});

test('Twins fires alternate barrels, independently of visibility checks and packet count',()=>{
 const {room,sim,players:[pilot]}=setup();
 Object.assign(pilot,{gun:'Twins',x:0,z:0,fire:true});
 const launches=[];
 for(let i=0;i<4;i++){
  pilot.cooldown=0;
  sim.tick(room,.05,0);
  const packet=sim.packet(room,pilot);
  const launch=packet.shots.find(s=>s.id===pilot.id&&s.launch);
  assert.ok(launch);
  launches.push(launch);
  if(i%2===0)sim.packet(room,pilot);
  room.shots.length=0;
 }
 assert.deepEqual(launches.map(s=>s.side),[-1,1,-1,1]);
 assert.ok(Math.abs(launches[1].a.x-launches[0].a.x-.44)<1e-5);
});

test('respawn reports remaining protection and rejects damage and shove until expiry',()=>{
 const {room,sim,players:[a,,enemy]}=setup();
 a.hp=0;a.respawn=.01;
 sim.tick(room,.05,0);
 const remaining=()=>sim.packet(room,enemy).players.find(p=>p.id===a.id).protection;
 assert(Math.abs(remaining()-2)<1e-8);
 const hit=()=>sim.damage(room,a,enemy,5,{x:0,y:0,z:1});
 const total=a.hp+a.shield;
 room.elapsed+=1.75;
 hit();assert(Math.abs(remaining()-.25)<1e-8);assert.equal(a.hp+a.shield,total);assert.equal(a.impact.z,0);
 room.elapsed+=.25;
 hit();assert.equal(remaining(),0);assert.equal(a.hp+a.shield,total-5);assert(a.impact.z>0);
});

test('heavy hull starts rotating more slowly and retains angular momentum longer',()=>{
 const {room,sim,players:[light,heavy]}=setup();
 Object.assign(light,{x:0,z:0,turn:1,mass:1});
 Object.assign(heavy,{x:20,z:0,turn:1,mass:2.8});
 sim.tick(room,.05,0);
 assert(light.turnSpeed>heavy.turnSpeed && heavy.turnSpeed>0);
 light.turn=heavy.turn=0;
 light.turnSpeed=heavy.turnSpeed=45;
 sim.tick(room,.05,0);
 assert(heavy.turnSpeed>light.turnSpeed && light.turnSpeed>=0);
});

test('network peers receive vertical gun aim without moving the gameplay muzzle',()=>{
 const {sim,room,players:[a,b]}=setup();
 const before=sim.muzzleHeight(a);
 for(const pitch of [-.25,0,.35]){
  a.pitch=pitch;
  assert.equal(sim.packet(room,b).players.find(p=>p.id===a.id).pitch,pitch);
  assert.equal(sim.muzzleHeight(a),before);
 }
});

test('plasma clearance tests the next barrel including its radius, without consuming it',()=>{
 const {map,room,sim,players:[p]}=setup();
 Object.assign(p,{x:0,z:0,gun:'Twins',fire:true,cooldown:0});
 const cast=map.cast;
 map.cast=(o,d,len,r)=>r>.15 && d.x<0 && d.z>0 ? {distance:len*.75}:cast(o,d,len,r);
 const view=()=>sim.packet(room,p);
 assert.equal(view().nextSide,-1);
 assert.equal(view().obstructed,true);
 sim.tick(room,.05,0);
 assert.equal(room.projectiles.length,0);
 assert.equal(room.shots[0].impact,true);
 assert.equal(view().nextSide,1);
 assert.equal(view().obstructed,false);
 p.cooldown=0;
 sim.tick(room,.05,0);
 assert.equal(room.projectiles.length,1);
 assert.equal(view().nextSide,-1);
});

test('sustained steering reduces drive speed symmetrically and preserves a standing pivot',()=>{
 function motion(turn,drive){
  const {room,sim,players:[p]}=setup();
  Object.assign(p,{x:0,z:0,drive,turn,turnSpeed:turn*85,speed:drive*p.maxSpeed});
  sim.tick(room,.05,0);
  return p;
 }
 const left=motion(-1,1),right=motion(1,1),pivot=motion(1,0);
 assert(left.speed<motion(0,1).speed);
 assert.equal(left.speed,right.speed);
 assert.equal(pivot.speed,0);
 assert(pivot.yaw>0);
});

test('incoming bearing is personal and ignores protected hits',()=>{
 const {room,sim,players:[p,,enemy]}=setup();
 sim.damage(room,p,enemy,5,{x:1,y:0,z:0});
 assert.equal(sim.packet(room,p).incomingYaw,-Math.PI/2);
 assert.equal(sim.packet(room,enemy).incomingYaw,0);
 p.protectedUntil=room.elapsed+1;
 sim.damage(room,p,enemy,5,{x:-1,y:0,z:0});
 assert.equal(sim.packet(room,p).incomingYaw,-Math.PI/2);
});
