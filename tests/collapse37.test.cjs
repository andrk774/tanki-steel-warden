'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const cup=require('../network/cup.cjs'),atlas=require('../network/atlas.cjs');
const rules=require('./fixtures/arena-rules.json');

function foundry(){
 const r={atlas:8,map:'HeliosBattle',teamBattle:true,started:true,front:true,mode:'ctf',serial:0,
  scores:[0,0],elapsed:1,shots:[],projectiles:[],players:new Map(),seats:new Map()};
 const ctx=cup.atlasArena(r,rules);
 cup.setup(r,ctx);
 return {r,ctx};
}
test('v37 two actual gun hits remove cover for a vehicle and its shots',()=>{
 const {r,ctx}=foundry();
 const p={id:'one',name:'pilot',team:0,hull:'Hunter',gun:'Smoky',rig:1,kills:0,deaths:0,moduleSlots:[],lastInput:0};
 assert.ok(ctx.sim.spawn(p,r));r.players.set(p.id,p);
 Object.assign(p,{x:-41,y:240,z:0,aim:Math.PI/2,desiredAim:Math.PI/2,yaw:Math.PI/2,fire:true,cooldown:0});
 const approach={x:-30,y:240,z:0};
 const distance=()=>ctx.map.cast({...approach,y:241},{x:1,y:0,z:0},8).distance;
 ctx.sim.tick(r,.05,0);
 assert.equal(r.shots[0].b.x,-28);
 ctx.step(.05);
 assert.equal(cup.packet(r,p).cracked,2);
 ctx.step(.05);
 assert.equal(r.field.broken,0);
 assert.equal(distance(),2);
 assert.equal(ctx.map.move(approach,1,0).x,-30);
 r.shots.length=0;
 p.cooldown=0;
 ctx.sim.tick(r,.05,0);ctx.step(.05);
 assert.equal(cup.packet(r,p).broken,2);
 assert.equal(distance(),8);
 assert.equal(ctx.map.move(approach,1,0).x,-29);
 assert.equal(ctx.map.floor(0,atlas.layout(8).lane),246);
});
test('v37 deck and piers share damage, drop riders and supplies and preserve alternate routes',()=>{
 const {r,ctx}=foundry(),{lane}=atlas.layout(8);
 cup.fill(r,ctx.sim);
 const p=[...r.players.values()][0];
 const center={x:0,z:lane,y:246};
 Object.assign(p,center);
 r.gold={p:center,high:19,kind:1};
 r.shots=[{impact:true,b:{x:-10,y:241,z:lane-6}}];
 cup.advance(r,ctx,.05);
 assert.equal(r.field.cracked,25);
 assert.equal(ctx.map.floor(0,lane),246);
 assert.equal(p.falling,0);
 r.shots=[{impact:true,b:center}];
 cup.advance(r,ctx,.05);
 assert.equal(r.field.broken,25);
 assert.equal(ctx.map.floor(0,lane),null);
 assert.equal(r.gold,null);
 assert(!ctx.drops.some(({p})=>p.z===lane));
 assert(p.falling>0&&p.y<246);
 r.shots=[];
 for(let i=0;i<20;i++)cup.advance(r,ctx,.05);
 assert.equal(p.hp,0);assert.equal(p.deaths,1);
 assert.equal(ctx.map.floor(0,-lane),240);assert.equal(ctx.map.floor(0,0),240);
 for(const spawn of ctx.data.spawns)for(const base of ctx.bases)assert(ctx.path(spawn,base));
 assert(ctx.sim.spawn(p,r));assert.equal(p.falling,0);
});
test('v37 independent foundry gates never break the span or another match',()=>{
 const {r,ctx}=foundry(),second=foundry();
 const b={x:34,y:242,z:-8};
 r.shots=[{impact:false,b}];ctx.step(.05);
 assert.equal(r.field.cracked,0);
 r.shots=[{impact:true,b},{impact:true,b}];ctx.step(.05);
 assert.equal(r.field.broken,64);
 assert.equal(second.r.field.broken,0);
 assert.equal(second.r.field.cracked,0);
 assert.equal(ctx.map.floor(0,atlas.layout(8).lane),246);
});
