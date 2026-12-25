'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {tick,packet}=require('../network/supply-drops.cjs');
const {geometry}=require('../network/geometry.cjs');
const {source}=require('../scripts/spawns.cjs');
function setup(name='HeliosBattle'){
 const data=source(name),map=geometry(data);
 const tank={id:'t',accountId:'t',hp:100,maxShield:200,shield:0,x:0,y:0,z:0,ws:{readyState:1}};
 const room={started:true,elapsed:0,map:name,nextDrop:Infinity,players:new Map([['t',tank]])};
 function step(t){room.elapsed=t;tick(room,data,map,()=>assert.fail('drone must not mutate accounts'));}
 return {step,room,tank,map};
}
for(const name of ['HeliosBattle','LockBattle']){
 test(name+' drone lands at B, restores six pulses and expires',()=>{
  const {room,tank,step}=setup(name);
  step(5.95);assert.equal(room.drops.length,0);
  step(6);assert.equal(packet(room)[0].kind,3);assert.equal(packet(room)[0].falling,true);
  step(10.99);assert(!tank.droneUntil);step(11);
  assert.equal(room.drops.length,0);assert.equal(tank.droneUntil,23);assert.equal(tank.lastDrop.kind,3);
  assert.equal(room.dropSequence,0);
  for(let i=0;i<6;i++){
   step(12.95+i*2);assert.equal(tank.shield,i*20);
   step(13+i*2);assert.equal(tank.shield,(i+1)*20);
  }
  step(30);assert.equal(tank.shield,120);assert.equal(tank.droneUntil,0);
  step(50.95);assert.equal(room.drops.length,0);step(51);assert.equal(room.drops.length,1);
 });
}
test('drone ownership, maximum shield and loss on destruction',()=>{
 const {room,tank,step}=setup();
 const other={...tank,id:'q',accountId:'q'};
 room.players.set('q',other);tank.shield=199;
 step(6);step(11);step(13);assert.equal(tank.shield,200);
 assert(!other.droneUntil);tank.hp=0;step(14);assert.equal(tank.droneUntil,0);
 tank.hp=100;tank.shield=0;step(16);assert.equal(tank.shield,0);
});
test('no remote, disconnected, through-wall or expired collection',()=>{
 const {room,tank,map,step}=setup();
 step(6);tank.x=4;step(11);tank.x=0;tank.disconnectedUntil=99;step(12);delete tank.disconnectedUntil;
 tank.x=2;map.cast=()=>({distance:.6});step(13);assert.equal(room.drops.length,1);
 tank.x=0;step(41);assert.equal(room.drops.length,0);assert(!tank.droneUntil);
});
test('legacy arenas, closed matches and practice keep prior drops',()=>{
 for(const patch of [{map:'SandboxBattle'},{closed:true},{practice:true},{finished:true},{started:false}]){
  const {room,step}=setup();Object.assign(room,patch);step(6);assert.equal(room.drops?.length||0,0);
 }
});
