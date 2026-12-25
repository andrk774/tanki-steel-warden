'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const {geometry}=require('../network/geometry.cjs');
const {groundGrip}=require('../network/simulation.cjs');
const {supplySites}=require('../network/supply-drops.cjs');
const {MAPS}=require('../network/matchmaking.cjs');
const {source}=require('../scripts/spawns.cjs');
const fronts=['StationBattle','BreakwaterBattle','MesaBattle'];
test('steel front terrain and track transitions',()=>{
 for(const [field,left,right,inner,outer] of [['StationBattle',2,5,.72,1],['BreakwaterBattle',10,14,.55,.87],['MesaBattle',34,43,1,.66]]){
  for(const sign of [-1,1]){
   assert.equal(groundGrip(field,left*sign),inner);
   assert.ok(Math.abs(groundGrip(field,right*sign)-outer)<1e-6);
   assert.ok(Math.abs(groundGrip(field,(left+right)*sign*.5)-(inner+outer)*.5)<1e-6);
  }
 }
});
test('no supply rewards in the disconnected distant scenery',()=>{
 const data={nav:[-50,0,-50,50,0,-50,0,0,50,210,0,210,240,0,210,210,0,240],spawns:[{x:0,z:0}]};
 const map=geometry(data),spots=supplySites(data,map);
 assert.equal(supplySites(data,map),spots);
 assert.ok(spots.length>=4);
 for(const p of spots)assert.ok(Math.hypot(p.x,p.z)>=7&&Math.hypot(p.x,p.z)<=72);
});
for(const field of fronts)test(field+' playable, registered and has loot on both halves',()=>{
 assert.ok(MAPS.includes(field));
 const data=source(field),spots=supplySites(data,geometry(data));
 for(const sign of [-1,1])assert.ok(spots.some(p=>p.x*sign>5));
 const dir='Assets/WebGLTemplates/TankiGarage/';
 for(const f of ['briefing','hangar','lobby','squad'])assert.ok(fs.readFileSync(dir+f+'.js','utf8').includes(field));
 assert.equal(fs.readFileSync(dir+'media/'+field+'-terrain.png').readUInt32BE(0),0x89504e47);
});
