'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {MAPS}=require('../network/matchmaking.cjs');
const {source}=require('../scripts/spawns.cjs');
const {geometry}=require('../network/geometry.cjs');
const {captureSites}=require('../network/control-points.cjs');

const lines={AuroraBattle:-1,GlacierBattle:2,PolarBattle:0,RuinsBattle:3,ForestBattle:-3,VolcanoBattle:0,PortBattle:1,NeonBattle:-3,HeliosBattle:2,LockBattle:-2,PripyatBattle:1,ChernobylBattle:-1,StationBattle:2,BreakwaterBattle:-2,MesaBattle:1};
for(const [name,z] of Object.entries(lines)){
 test(name+' has eight starts, clear objectives and a continuous central lane',()=>{
  assert(MAPS.includes(name));
  const data=source(name),map=geometry(data);
  assert.equal(data.spawns.length,8);
  assert.equal(new Set(data.spawns.map(p=>p.x+','+p.z)).size,8);
  const sites=captureSites(map,name);
  assert.deepEqual(sites.map(p=>[p.x,p.z]),[[-32,-z||0],[0,0],[32,z]]);
  for(let x=-32;x<=32;x++)assert.notEqual(map.floor(x,0,0),null,name+' at x='+x);
  if(['GlacierBattle','ForestBattle','VolcanoBattle','LockBattle','ChernobylBattle','BreakwaterBattle'].includes(name)){
   for(const lane of name==='LockBattle'?[-43,-19,0,19,43]:[-32,0,32]){
    let p={x:-9,y:0,z:lane};
    for(let k=0;k<36;k++)p=map.move(p,.5,0);
    assert(p.x>8,'blocked crossing at '+lane);
   }
   for(const gap of name==='LockBattle'?[-30,-11,11,30]:[-17,17])assert.equal(map.floor(0,gap,0),null);
  }
 });
}
