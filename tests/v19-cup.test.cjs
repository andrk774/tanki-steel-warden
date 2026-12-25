'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const cup=require('../network/cup.cjs'),{map,rules}=require('./helpers/server.cjs');
const mock={...map,spawns:Array.from({length:36},(_,i)=>({x:-50+20*(i%6),z:-50+20*Math.floor(i/6),y:0}))};
function room(name,ctx){
 const r={map:name,started:true,teamBattle:true,mode:'ctf',front:true,elapsed:0,serial:0,scores:[0,0],players:new Map(),shots:[],projectiles:[],seats:new Map()};
 cup.setup(r,ctx);return r;
}
for(const name of Object.keys(cup.sectors))test(name+' has two connected bases, fair crates and 20 seats',()=>{
 const data=process.env.REAL_CUP_MAPS?require('../Builds/arena-'+name+'.json'):mock;
 const ctx=cup.arena(name,data,rules),r=room(name,ctx);
 assert(ctx.drops.length>0);
 for(const base of ctx.bases)assert.equal(ctx.map.floor(base.x,base.z,0),base.y);
 for(const d of ctx.drops){
  assert(Math.abs(d.costs[0]-d.costs[1])<=4);
  for(const base of ctx.bases)assert(ctx.path(base,d.p));
 }
 assert(ctx.path(...ctx.bases));assert(ctx.walls.length>0);
 cup.fill(r,ctx.sim);
 for(const team of [0,1])assert.equal([...r.players.values()].filter(p=>p.team===team).length,10);
 for(let i=0;i<5;i++){
  r.elapsed=r.nextDrop;cup.advance(r,ctx,.05);
  assert.equal(r.gold.kind,i%3+1);assert.deepEqual(r.gold.p,ctx.drops[i%ctx.drops.length].p);
 }
});
test('last contact is a snapshot, expires after two seconds and never allows firing blind',()=>{
 const bot={id:'bot',bot:true,team:0,hp:100,maxHP:100,botIndex:2,x:0,y:0,z:0,yaw:0,aim:0};
 const enemy={id:'enemy',team:1,hp:100,x:0,y:0,z:8};
 let visible=true;
 const ctx={data:mock,path:(_,b)=>b,sim:{visiblePoint:()=>visible,muzzleHeight:()=>1}};
 const r={elapsed:0,players:new Map([[1,bot],[2,enemy]]),flags:[{home:bot},{pos:enemy}]};
 cup.steer(r,ctx,0);assert(bot.fire);
 enemy.x=30;visible=false;r.elapsed=1;cup.steer(r,ctx,1000);
 assert.equal(bot.fire,false);assert.equal(bot.contact.point.x,0);
 r.elapsed=2;cup.steer(r,ctx,2000);assert.equal(bot.contact,null);
});
function relay(distance,expire=false){
 const ctx=cup.arena('ChernobylBattle',mock,rules),r=room('ChernobylBattle',ctx);
 const newPlayer=id=>({id,accountId:id,team:0,hp:100,shield:0,maxShield:50});
 const a=newPlayer('A'),b=newPlayer('B');r.players.set('A',a);
 const [own,foe]=r.flags;
 const tick=()=>cup.advance(r,ctx,.05);
 Object.assign(a,foe.home);tick();
 a.x-=distance;tick();a.hp=0;tick();
 if(expire)for(let i=0;i<165;i++)tick();
 r.players.set('B',b);Object.assign(b,foe.pos);tick();
 Object.assign(b,own.home);tick();tick();assert.equal(r.scores[0],1);assert.equal(b.captures,1);
 return a;
}
test('successful relay awards 7 assist XP once, tiny gains and returned flags do not',()=>{
 const a=relay(10);assert.equal(a.assists,1);assert.equal(a.assistXP,7);assert.equal(a.matchXP,7);
 assert(!relay(2).assists);assert(!relay(10,true).assists);
});
test('regular supply tick does not consume the flag cargo timer',()=>{
 const ctx=cup.arena('PripyatBattle',mock,rules),r=room('PripyatBattle',ctx);
 r.elapsed=15;
 require('../network/supply-drops.cjs').tick(r,ctx.data,ctx.map);
 assert.equal(r.nextDrop,15);
 cup.advance(r,ctx,.05);
 assert.equal(r.gold.kind,1);assert.equal(r.nextDrop,55);
});
