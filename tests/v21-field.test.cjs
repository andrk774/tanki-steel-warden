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
const cup=require('../network/cup.cjs');
test('turret jam holds yaw, expires and cannot be chained or retained after spawn',()=>{
 const {room,sim,players:[a,,b]}=zone();b.gun='Railgun';
 const shoot=()=>sim.damage(room,a,b,2,{x:0,y:0,z:-1});
 const jammed=()=>sim.packet(room,a).players.find(p=>p.id===a.id).jammed;
 a.desiredAim=.9;shoot();assert(jammed());sim.tick(room,.05,10);assert.equal(a.aim,0);
 room.elapsed+=1.61;shoot();assert(!jammed());sim.tick(room,.05,20);assert(a.aim>0);
 room.elapsed+=8;shoot();assert(jammed());assert(sim.spawn(a,room));assert(!jammed());
});
test('shield and rear hits do not jam, ordinary arena keeps legacy rules',()=>{
 const {room,sim,players:[a,,b]}=zone();b.gun='Railgun';
 a.shield=25;sim.damage(room,a,b,10,{x:0,y:0,z:-1});assert.equal(a.jamUntil,0);
 a.shield=0;sim.damage(room,a,b,10,{x:0,y:0,z:1});assert.equal(a.jamUntil,0);
 room.map='PortBattle';sim.damage(room,a,b,10,{x:0,y:0,z:-1});assert.equal(a.jamUntil,0);
 room.front=true;sim.damage(room,a,b,10,{x:0,y:0,z:-1});assert(a.jamUntil>room.elapsed);
});
test('two independent substations share destruction with both teams in zone maps',()=>{
 for(const name of ['ChernobylBattle','PripyatBattle']){
  const {room,sim,players:[a,,b]}=zone();room.map=name;
  for(const sign of [1,-1]){
   room.shots=[{a:{x:42*sign,y:2,z:40*sign},b:{x:42*sign,y:2,z:46*sign}}];
   sim.tick(room,.05,10);
   const expected=sign===1?1<<20:3<<20;
   for(const p of [a,b])assert.equal(sim.packet(room,p).rubble,expected);
  }
 }
});
test('escort shoulders are separated, only healthy allies join, disengage at home',()=>{
 const runner={x:0,z:0,id:'r',team:0,hp:50};
 const bots=Array.from({length:5},(_,i)=>({id:i,team:i===0?1:0,bot:true,x:i,z:0,hp:i===1?10:99,maxHP:100}));
 const players=[runner,...bots],room={players:new Map(players.map(p=>[p.id,p])),flags:[{home:{x:0,z:24}},{bearer:'r'}]};
 const guards=cup.escorts(room,players);
 assert.deepEqual([...guards.keys()].map(g=>g.id),[2,3]);assert.deepEqual([...guards.values()].map(g=>g.x),[-6,6]);
 runner.z=20;assert.equal(cup.escorts(room,players).size,0);
});
