'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const c=require('../network/cup.cjs'),iron=require('../network/iron.cjs');
const {tankHit,contact}=require('../network/simulation.cjs');
const {createLobby}=require('../network/lobby.cjs');
const {map,rules}=require('./helpers/server.cjs');
const data={...map,spawns:Array.from({length:36},(_,i)=>({x:-50+20*(i%6),z:-50+20*Math.floor(i/6),y:0}))};
const ctx=c.arena('NeonBattle',data,rules);
function start(operation){
 const r={operation,map:'NeonBattle',mode:'ctf',front:true,teamBattle:true,started:true,elapsed:8,serial:0,scores:[0,0],players:new Map(),shots:[],projectiles:[]};
 const hero={id:'pilot',hull:'Titan',gun:'Smoky',hp:0,kills:0,deaths:0,moduleSlots:[],moduleLevels:[]};
 assert(c.join(r,hero,ctx));r.players.set(hero.id,hero);
 c.fill(r,ctx.sim);
 return {r,hero,step:()=>c.advance(r,ctx,.05)};
}
test('operation seats are isolated and never reused by quick CTF',()=>{
 const a={id:'a'},b={id:'b'},rooms=new Map(),l=createLobby(rooms,new Map([['NeonBattle',{}]]));
 const pick=(p,n)=>l.handle(p,{action:'iron',operation:n,map:'NeonBattle'},[a,b]).reservation;
 assert.throws(()=>pick(a,6));assert.throws(()=>pick(a,1.5));
 const first=pick(a,2);assert.equal(first.operation,2);assert.notEqual(first.room,pick(b,2).room);
 assert.notEqual(first.room,l.handle(a,{action:'cup',map:'NeonBattle'},[a,b]).reservation.room);
});
test('three waves grow and a lost station ends defence',()=>{
 const {r,step}=start(1);
 for(let n=3;n<=5;n++){
  c.fill(r,ctx.sim);const foes=[...r.players.values()].filter(t=>t.team);
  assert.equal(foes.length,n);for(const p of foes)p.hp=0;step();
 }
 assert.deepEqual(r.scores,[1,0]);
 const loss=start(1);loss.r.iron.station=.01;
 Object.assign([...loss.r.players.values()].find(t=>t.team),loss.r.iron.base);
 loss.step();assert.deepEqual(loss.r.scores,[0,1]);
});
test('boss has matching armour scale for rays, vehicle contacts, three phases and pulse cooldown',()=>{
 const {r,hero,step}=start(2),b=r.players.get('warden25');
 assert.equal(b.hp,2200);
 const origin={x:2,y:1,z:-10},d={x:0,y:0,z:1},body={x:0,y:0,z:0,yaw:0};
 assert.equal(tankHit(origin,d,body),Infinity);
 assert.ok(tankHit(origin,d,{...body,scale:b.scale})<7);
 assert.ok(contact({...body,scale:b.scale},{...body,z:5.7}));
 Object.assign(hero,{x:b.x+6,z:b.z,y:b.y,protectedUntil:0});
 step();assert.equal(r.iron.phase,1);b.hp=1100;step();assert.equal(r.iron.phase,2);
 const shield=hero.shield;assert.ok(shield<hero.maxShield);step();assert.equal(hero.shield,shield);
 b.hp=300;step();assert.equal(r.iron.phase,3);b.hp=0;step();assert.deepEqual(r.scores,[1,0]);
});
test('red zone shrinks, hurts outsiders and awards majority',()=>{
 const {r,hero,step}=start(3);r.elapsed=160;
 for(const p of r.players.values()){p.x=35;p.z=0;}hero.x=0;
 const enemy=[...r.players.values()].find(p=>p.team);
 step();assert.equal(r.iron.radius,10);assert.ok(enemy.hp<enemy.maxHP);
 r.iron.control[0]=54.99;step();assert.deepEqual(r.scores,[1,0]);
});
test('night raid needs both captures in sequence',()=>{
 const {r,hero,step}=start(4);
 for(const p of r.iron.beacons){Object.assign(hero,p);for(let j=0;j<81;j++)step();}
 assert.deepEqual(r.scores,[1,0]);assert.doesNotThrow(()=>JSON.stringify(c.packet(r,hero)));
});
test('tractor waits for commander, follows route despite nearby escort and repairs at close range',()=>{
 const {r,hero,step}=start(5),t=r.players.get('medic25'),all=[...r.players.values()];
 Object.assign(hero,{x:t.x+25,z:t.z});assert.equal(iron.goal(r,t,all),t);
 Object.assign(hero,{x:t.x-5,z:t.z,hp:50});assert.equal(iron.goal(r,t,all),r.iron.exit);
 step();assert.ok(hero.hp>50);Object.assign(t,r.iron.exit);Object.assign(hero,r.iron.exit);step();
 assert.deepEqual(r.scores,[1,0]);const lost=start(5);lost.r.players.get('medic25').hp=0;lost.step();assert.deepEqual(lost.r.scores,[0,1]);
});
