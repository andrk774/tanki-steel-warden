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
console.log('PASS all five solo modes, waves, hold, team scoring, capture, respawn/protection, friendly fire, defeat/draw and real upgraded weapon damage');
