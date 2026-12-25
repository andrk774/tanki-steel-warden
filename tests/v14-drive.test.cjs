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
function step({slope=0,speed=6,turn=0,drive=0,mass=1}={}){
 const {room,map,sim,players:[p]}=setup()
 const normal={x:0,y:Math.sqrt(1-slope*slope),z:slope}
 map.support=()=>normal
 Object.assign(p,{x:0,y:0,z:0,yaw:0,normal,speed,drive,mass,turnSpeed:turn,turn:Math.sign(turn)})
 sim.tick(room,.05,0)
 return p.speed
}
test('brake to zero before the tracks reverse',()=>{
 assert.equal(step({drive:-1,speed:.12}),0)
 assert.equal(step({drive:1,speed:-.12}),0)
 assert(step({drive:-1,speed:0})<0)
})
test('downhill carries the tank farther, including in reverse',()=>{
 for(const mode of [0,-1]){
  assert(step({slope:.25,drive:mode})>step({drive:mode}))
  assert(step({slope:-.25,drive:mode})<step({drive:mode}))
  assert(step({slope:-.25,speed:-6,drive:-mode})<step({speed:-6,drive:-mode}))
 }
})
test('cornering spends grip, identical left and right',()=>{
 assert(step({drive:1,turn:70,speed:3})<step({drive:1,speed:3}))
 assert.equal(step({drive:1,turn:70,speed:3}),step({drive:1,turn:-70,speed:3}))
 assert(step({mass:2.8})>step({mass:1}))
})
