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
