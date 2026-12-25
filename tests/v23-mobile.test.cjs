'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const cup=require('../network/cup.cjs');
const {map,rules}=require('./helpers/server.cjs');
const spot=(x,z=0)=>({x,y:0,z});
test('patrol holds a post for 2.5 seconds and completes the loop',()=>{
 const guard=spot(0),posts=[spot(0),spot(10)];
 assert.equal(cup.patrolGoal(guard,posts,spot(0),null,5),posts[0]);
 assert.equal(cup.patrolGoal(guard,posts,spot(0),null,7.49),posts[0]);
 assert.equal(cup.patrolGoal(guard,posts,spot(0),null,7.5),posts[1]);
 guard.x=10;
 cup.patrolGoal(guard,posts,spot(0),null,10);
 assert.equal(cup.patrolGoal(guard,posts,spot(0),null,13),posts[0]);
});
test('patrol ambush only intercepts nearby contacts and falls back without a route',()=>{
 const guard=spot(0),posts=[spot(10)],base=spot(0),foe=spot(15);
 assert.equal(cup.patrolGoal(guard,posts,base,foe,1),foe);
 assert.equal(cup.patrolGoal(guard,posts,base,spot(4),1),guard);
 assert.equal(cup.patrolGoal(guard,posts,base,spot(26),1),posts[0]);
 assert.equal(cup.patrolGoal(guard,[],base,null,1),base);
});
test('patrol points have navigable approaches and no circular graph data',()=>{
 const ctx=cup.arena('ChernobylBattle',map,rules);
 ctx.patrols.forEach((posts,i)=>{
  assert.doesNotThrow(()=>JSON.stringify(posts));
  for(const p of posts){
   assert.ok(ctx.path(ctx.bases[i],p));
   assert.ok(Number.isFinite(p.x+p.y+p.z));
   assert.ok(Math.hypot(ctx.bases[i].x-p.x,ctx.bases[i].z-p.z)<=14);
  }
 });
});
