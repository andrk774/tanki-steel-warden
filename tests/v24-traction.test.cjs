'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {geometry}=require('../network/geometry.cjs');
const {groundGrip,createSimulation}=require('../network/simulation.cjs');
const rules=require('./fixtures/arena-rules.json');
function rig(name,x=0){
 const data={nav:[-100,0,-100,100,0,-100,100,0,100,-100,0,-100,100,0,100,-100,0,100],walls:[],spawns:[{x,y:0,z:0}]};
 const sim=createSimulation(data,geometry(data),rules);
 const r={id:'v24',map:name,players:new Map(),elapsed:0,started:true,finished:false,shots:[],projectiles:[]};
 const p={id:'one',team:0,hull:'Wasp',gun:'Smoky',lastInput:0};
 assert.ok(sim.spawn(p,r));r.players.set(p.id,p);
 return {p,step:(n,dt=.05)=>{for(let i=0;i<n;i++)sim.tick(r,dt,0)},reset:()=>{r.players.clear();return sim.spawn(p,r)}};
}
test('grip bands are symmetric and continuous',()=>{
 for(const map of ['ChernobylBattle','PolarBattle','PripyatBattle','NeonBattle']){
  for(let x=0;x<60;x+=.125){
   const g=groundGrip(map,x);
   assert.equal(g,groundGrip(map,-x));assert.ok(g>=.55&&g<=1);
   assert.ok(Math.abs(g-groundGrip(map,x+.125))<=.010001);
  }
 }
});
test('ice accelerates slower and brakes longer than dry ground',()=>{
 const ice=rig('PolarBattle'),dry=rig('NeonBattle');
 for(const a of [ice,dry]){a.p.drive=1;a.step(4)}
 assert.ok(ice.p.speed<dry.p.speed);
 for(const a of [ice,dry]){a.p.speed=6;a.p.drive=-1;a.step(1)}
 assert.ok(ice.p.speed>dry.p.speed&&dry.p.speed>=0);
});
test('split grip steering mirrors and straight coasting never creates yaw',()=>{
 const l=rig('PripyatBattle',-30),r=rig('PripyatBattle',30),d=rig('PripyatBattle');
 for(const a of [l,r,d]){a.p.drive=1;a.step(10)}
 assert.ok(Math.abs(l.p.yaw)>0);assert.ok(Math.abs(l.p.yaw+r.p.yaw)<1e-7);assert.equal(d.p.yaw,0);
});
test('lateral velocity is bounded and resets at respawn',()=>{
 const a=rig('PolarBattle');a.p.drive=1;a.p.turn=1;a.step(15);
 assert.ok(a.p.driftSpeed<0&&a.p.driftSpeed>=-2.8);assert.ok(a.reset());assert.equal(a.p.driftSpeed,0);
});
test('ice steering converges across fixed steps',()=>{
 const xs=[.05,.025,.0125].map(dt=>{const a=rig('PolarBattle');a.p.turn=.6;a.p.drive=1;a.step(1/dt,dt);return a.p});
 for(const t of xs)assert.ok(Math.hypot(t.x-xs[2].x,t.z-xs[2].z)<.5);
});
