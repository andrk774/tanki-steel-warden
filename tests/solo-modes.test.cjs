const assert=require('assert/strict'),solo=require('../network/solo.cjs');
const {geometry}=require('../network/geometry.cjs'),{createSimulation}=require('../network/simulation.cjs');
const rules=require('./fixtures/arena-rules.json');
const data={nav:[-150,0,-150,150,0,-150,150,0,150,-150,0,-150,150,0,150,-150,0,150],walls:[],spawns:Array.from({length:9},(_,i)=>({x:(i%3-1)*40,y:0,z:(Math.floor(i/3)-1)*40}))};
function fixture(mode){const map=geometry(data),sim=createSimulation(data,map,rules),room={id:'test',solo:mode,players:new Map(),elapsed:0,shots:[],projectiles:[],finished:false};const p={id:'human',hull:'Wasp',gun:'Smoky',kills:0,deaths:0,activeSeconds:40,lastInput:0,hullLevel:3,gunLevel:3};sim.spawn(p,room);room.players.set(p.id,p);solo.install(room,sim,data,1);return{room,p,sim,map};}
for(const mode of [0,1,2,5,6]){const{room,p,sim,map}=fixture(mode);assert.equal(room.players.size,mode>=5?6:4);solo.steer(room,map,100);for(const b of room.players.values())if(b.bot)assert(Number.isFinite(b.desiredAim));
 if(mode===0||mode===1){for(let wave=1;wave<=(mode===1?3:1);wave++){for(const b of room.players.values())if(b.bot)b.hp=0;solo.advance(room,sim,.05);if(!room.finished){room.elapsed+=6;solo.advance(room,sim,.05);}}assert(room.victory);}
 if(mode===2){room.hold=89.99;Object.assign(p,room.objective);for(const b of room.players.values())if(b.bot){b.x=100;b.z=100;}solo.advance(room,sim,.05);assert(room.victory);}
 if(mode>=5){const ally=[...room.players.values()].find(b=>b.bot&&b.team===0);const hp=ally.hp;sim.damage(room,ally,p,100,{x:1,y:0,z:0});assert.equal(ally.hp,hp);p.hp=0;p.respawn=.01;sim.tick(room,.05,100);assert(p.hp>0);assert(p.protectedUntil>room.elapsed);assert.equal(p.maxHP,186);}
 if(mode===5){room.scores=[10,2];solo.advance(room,sim,.05);assert(room.victory);}
 if(mode===6){const point=room.points[0];Object.assign(p,point.p);for(const b of room.players.values())if(b.bot){b.x=100;b.z=100;}for(let i=0;i<170;i++)solo.advance(room,sim,.05);assert.equal(point.owner,0);assert(room.scores[0]>0);room.scores=[100,0];solo.advance(room,sim,.05);assert(room.victory);}
}
{const{room,p,sim}=fixture(0);p.hp=0;solo.advance(room,sim,.05);assert(room.finished&&!room.victory);}
{const{room,sim}=fixture(5);room.finished=true;room.scores=[5,5];solo.advance(room,sim,.05);assert(room.draw&&!room.victory);}
// Weapon upgrade must increase actual server hit damage, not merely a displayed statistic.
function hit(level){const{room,p,sim}=fixture(0);const victim=[...room.players.values()].find(b=>b.bot);for(const b of room.players.values()){b.x=100;b.z=100;b.fire=false;}Object.assign(p,{x:0,y:0,z:0,yaw:0,aim:0,desiredAim:0,pitch:-.1,fire:true,cooldown:0,lastInput:100,gunLevel:level});Object.assign(victim,{x:0,y:0,z:14,hp:500,maxHP:500,shield:0});sim.tick(room,.05,100);return 500-victim.hp;}
const basic=hit(0),upgraded=hit(3);assert(basic>0);assert(Math.abs(upgraded/basic-1.18)<1e-6);
console.log('PASS original five solo modes, waves, hold, team scoring, capture, respawn/protection, friendly fire, defeat/draw and real upgraded weapon damage');

const test=require('node:test');
const rewards=require('../network/rewards.cjs');
for(const mode of [8,9]){
 test('operation '+mode+' enforces timer and a single life',()=>{
  const {room,p,sim}=fixture(mode);
  assert.equal(room.limit,mode===8?90:150);
  assert.equal(room.players.size,4);
  assert(['tempo','armor'].includes(sim.packet(room,p).contract));
  p.hp=0;p.respawn=0;sim.tick(room,.05,0);solo.advance(room,sim,.05);
  assert.equal(p.hp,0);assert(room.finished&&!room.victory);
  const second=fixture(mode);
  second.room.elapsed=second.room.limit-.01;
  second.sim.tick(second.room,.05,0);solo.advance(second.room,second.sim,.05);
  assert(second.room.finished&&!second.room.victory);
 });
 test('operation '+mode+' victory, UTC contract bonus and eligibility',()=>{
  const {room,p,sim}=fixture(mode);
  const bots=[...room.players.values()].filter(b=>b.bot);
  for(const b of bots)b.hp=0;
  room.elapsed=40;
  solo.advance(room,sim,.05);
  if(mode===9){
   assert(!room.finished);p.hp=42;p.shield=12;
   room.elapsed+=5;
   solo.advance(room,{spawn:()=>false},.05);
   assert.equal(room.wave,1);assert(!room.finished);
   room.elapsed++;
   solo.advance(room,sim,.05);
   assert.equal(room.wave,2);assert.equal(p.hp,42);assert.equal(p.shield,12);
   for(const b of bots){assert(b.hp>0);b.hp=0;}
   solo.advance(room,sim,.05);
  }
  assert(room.victory);
  const quote=()=>rewards.quote(room,p,{balance:0});
  const base=mode===8?190:285;
  room.contract='armor';p.hp=p.maxHP/2;
  assert.equal(quote().award,base+45);
  p.hp--;assert.equal(quote().award,base);
  room.contract='tempo';room.elapsed=room.limit-20;
  assert.equal(quote().award,base+45);
  room.elapsed+=.05;assert.equal(quote().award,base);
  p.activeSeconds=29;assert.equal(quote().award,0);
 });
}
test('impact deceleration stops at v²/(2a) across server steps',()=>{
 for(const dt of [.05,.025,.01]){
  const {room,p,sim}=fixture(8);
  const x=p.x;p.impact={x:1.4,y:0,z:0};
  for(let i=0;i<30;i++)sim.tick(room,dt,0);
  assert(Math.abs(p.x-x-1.4*1.4/12)<1e-5);
 }
});

require('node:test')('daily objective rotates precisely at midnight UTC',()=>{
 const midnight=Date.UTC(2026,4,2);
 const before=solo.contractAt(midnight-1),after=solo.contractAt(midnight);
 assert.equal(before.ends,midnight);
 assert.equal(after.ends,midnight+86400000);
 assert.deepEqual([before.contract,after.contract].sort(),['armor','tempo']);
 assert.equal(after.bonus,45);
 assert.deepEqual(solo.contractAt(after.ends-1),after);
});
