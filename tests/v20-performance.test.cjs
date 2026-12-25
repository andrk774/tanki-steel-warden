const test=require('node:test'),assert=require('node:assert/strict');
const {geometry}=require('../network/geometry.cjs'),{contact}=require('../network/simulation.cjs');
test('rotated hull corners still collide near the enclosing diameter',()=>{
 const yaw=Math.atan2(1.6,2.3),p={x:0,y:0,z:0,yaw};
 assert.ok(contact(p,{...p,z:5.6}));assert.equal(contact(p,{...p,z:5.61}),null);
});
test('support cache tracks position, elevation and rotation, isolated per map',()=>{
 const verts=[-10,0,-10, 10,2,-10, -10,0,10, 10,2,-10, 10,2,10, -10,0,10];
 const data={nav:verts,walls:verts},g=geometry(data),p={x:0,y:1,z:0};
 const first=g.support(p,0);assert.ok(first.x<-.09);assert.equal(g.support(p,0),first);
 assert.notEqual(g.support(p,.1),first);
 for(const key of ['x','y','z']){
  const prev=g.support(p,0);p[key]+=.1;assert.notEqual(g.support(p,0),prev);
  assert.deepEqual(g.support(p,0),geometry(data).support(p,0));
 }
 assert.equal(geometry({nav:[]}).support(p,0).x,0);
});
