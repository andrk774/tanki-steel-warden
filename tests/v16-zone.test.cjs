'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {geometry}=require('../network/geometry.cjs');
const {createSimulation}=require('../network/simulation.cjs');
const points=require('../network/control-points.cjs');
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
function zone(){
 const s=setup();s.room.map='ChernobylBattle';
 s.room.elapsed=10;
 for(const [i,p] of s.players.entries())Object.assign(p,{x:70+i*7,z:80,y:0,shield:0,yaw:0});
 return s;
}
test('debris is shared by both teams, persists after the shot and reaches late viewers',()=>{
 const {room,players:[a,b,c],sim}=zone();
 room.shots.push({a:{x:-40,y:1,z:-12},b:{x:-27,y:1,z:-12}});
 sim.tick(room,.05,0);
 assert(sim.packet(room,a).rubble&(1<<12));
 const broken=sim.packet(room,c).rubble;
 room.shots.length=0;sim.tick(room,.05,0);
 assert.equal(sim.packet(room,b).rubble,broken);
 assert.equal(sim.packet(room,a).rubble,broken);
});
test('overflight, warmup and other arenas preserve scenery',()=>{
 const {room,players:[a],sim}=zone();
 room.shots.push({a:{x:-40,y:9,z:-12},b:{x:-27,y:9,z:-12}});
 sim.tick(room,.05,0);assert.equal(sim.packet(room,a).rubble,0);
 room.shots[0].a.y=room.shots[0].b.y=1;
 room.warming=true;sim.tick(room,.05,0);assert.equal(sim.packet(room,a).rubble,0);
 room.warming=false;room.map='PortBattle';sim.tick(room,.05,0);assert.equal(sim.packet(room,a).rubble,0);
});
test('ramming a car breaks it once, only in the current room',()=>{
 const {room,players:[a],sim}=zone();
 Object.assign(a,{x:-32,z:-12});sim.tick(room,.05,0);
 assert.equal(room.rubble,1<<12);sim.tick(room,.05,0);assert.equal(room.rubble,1<<12);
 const other=zone();assert.equal(other.sim.packet(other.room,other.players[0]).rubble,0)
});
test('shield absorbs rear hits, engine timeout and respawn clear faults',()=>{
 const {room,players:[a,b,c],sim}=zone();
 const status=()=>sim.packet(room,c).players.find(p=>p.id===a.id);
 const hit=()=>sim.damage(room,a,c,10,{x:0,y:0,z:1});
 a.shield=15;hit();assert.equal(status().engine,false);
 a.shield=0;hit();assert.equal(status().engine,true);assert.equal(status().track,false);
 room.elapsed+=3.1;assert.equal(status().engine,false);hit();
 assert(sim.spawn(a,room));assert.equal(status().engine,false);
});
test('glancing side hit records sparks, track fault and reduced damage',()=>{
 const {room,players:[a,b,c],sim}=zone();
 const hp=a.hp;
 sim.damage(room,a,c,10,{x:1,y:0,z:0});
 const status=sim.packet(room,c).players.find(p=>p.id===a.id);
 assert(status.track);assert.equal(status.glance,1);assert(Math.abs(hp-a.hp-6.8)<.001);
 room.elapsed+=2.5;assert(!sim.packet(room,c).players.find(p=>p.id===a.id).track);
});
test('service bridge allows passage below it while a shot through the deck breaks it',()=>{
 const {room,players:[a],sim}=zone();
 Object.assign(a,{x:-16,z:-48});sim.tick(room,.05,0);assert(!room.rubble);
 room.shots.push({a:{x:-13.5,y:3.2,z:-54},b:{x:-13.5,y:3.2,z:-44}});
 sim.tick(room,.05,0);assert(room.rubble&(1<<18));
});
