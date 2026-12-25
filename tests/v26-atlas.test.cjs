'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createLobby}=require('../network/lobby.cjs');
const cup=require('../network/cup.cjs'),atlas=require('../network/atlas.cjs');
const rules=require('./fixtures/arena-rules.json');
function setup(n){
 const r={atlas:n,map:'HeliosBattle',teamBattle:true,started:true,front:true,mode:'ctf',serial:0,scores:[0,0],elapsed:1,shots:[],projectiles:[],players:new Map(),seats:new Map()};
 const ctx=cup.atlasArena(r,rules);cup.setup(r,ctx);
 return {r,ctx};
}
test('Atlas reservations keep night, day and legacy rooms separate',()=>{
 const users=['a','b','c','d'].map(id=>({id})),l=createLobby(new Map(),new Map([['HeliosBattle',{}]]));
 const join=(k,n,night)=>l.handle(users[k],{action:'atlas',atlas:n,night},users).reservation;
 const a=join(0,1,true);
 assert.equal(a.room,join(1,1,true).room);
 assert.notEqual(a.room,join(2,1,false).room);
 assert.notEqual(a.room,l.handle(users[3],{action:'cup',map:'HeliosBattle'},users).reservation.room);
 assert.throws(()=>join(0,8,true));assert.throws(()=>join(0,1.5,true));
});
for(let n=1;n<=7;n++)test('routes, bridge, destructible gate and spawns on '+atlas.names[n],()=>{
 const {r,ctx}=setup(n),{lane}=atlas.layout(n);
 cup.fill(r,ctx.sim);assert.equal(r.players.size,20);
 for(const p of ctx.data.spawns)assert(ctx.path(p,ctx.bases[1]));
 assert.equal(ctx.map.floor(0,lane),246);
 assert.equal(ctx.map.floor(18,lane),243);
 assert.ok(ctx.map.cast({x:-32,y:241,z:0},{x:1,y:0,z:0},9).distance<9);
 r.shots=[{impact:true,b:{x:-28,y:241,z:0}},{impact:true,b:{x:10,y:241,z:lane-6}}];
 ctx.step(.05);
 assert.equal(ctx.map.floor(0,lane),null);
 assert.equal(ctx.map.cast({x:-32,y:241,z:0},{x:1,y:0,z:0},9).distance,9);
 assert(ctx.path(...ctx.bases));assert(ctx.path(ctx.bases[1],ctx.bases[0]));
 assert.equal(ctx.map.floor(0,-lane),240);assert.equal(ctx.map.floor(0,0),240);
 assert.equal(ctx.map.cast({x:0,y:241,z:-lane},{x:0,y:1,z:0},12).distance,6);
 assert.equal(ctx.map.floor(65,0),null);
});
test('jump carries a tank across a gap and portal has a cooldown',()=>{
 const {r,ctx}=setup(1);
 const p={hp:100,x:-16,y:240,z:12,yaw:Math.PI/2,speed:7,warp:0};
 r.players.set('a',p);ctx.step(.05);assert(p.flight);
 r.elapsed+=.7;ctx.step(.05);assert.equal(p.y,246);
 r.elapsed+=.71;ctx.step(.05);assert.equal(p.x,16);assert.equal(p.y,240);
 Object.assign(p,{x:-49,z:-41});ctx.step(.05);assert.equal(p.x,-49);
 r.elapsed+=4;ctx.step(.05);assert.equal(p.x,49);assert.equal(p.warp,1);
});
test('collapse drops tanks and respawn clears falling state',()=>{
 const {r,ctx}=setup(4);cup.fill(r,ctx.sim);
 const p=[...r.players.values()][0];Object.assign(p,{x:0,y:246,z:30});
 r.shots=[{impact:true,b:{x:10,y:241,z:24}}];
 for(let i=0;i<20;i++)ctx.step(.05);
 assert.equal(p.hp,0);assert.equal(p.deaths,1);assert(ctx.sim.spawn(p,r));assert.equal(p.falling,0);
});
test('volcanic blast uses the advertised six metre radius',()=>{
 const {r,ctx}=setup(7);r.field.eta=.01;
 const a={x:5,z:0,hp:100},b={x:7,z:0,hp:100};
 r.players.set('a',a);r.players.set('b',b);ctx.step(.05);
 assert.equal(a.hp,15);assert.equal(b.hp,100);assert.equal(r.field.strike,1);
});
