const assert=require('node:assert/strict');
const base=process.cwd();
const {geometry}=require(base+'/network/geometry.cjs');
const {captureSites}=require(base+'/network/control-points.cjs');
for (const name of require(base+'/network/matchmaking.cjs').MAPS.slice(3)){
 const a=require(base+'/Builds/arena-'+name+'.json'),m=geometry(a);
 const delta=a.probes.map(p=>Math.abs(p.distance-m.cast(p.origin,p.direction,110).distance));
 assert.equal(delta.length,144);
 assert(Math.max(...delta)<.001,name);
 for(const p of a.spawns){
   const d=Math.hypot(p.x,p.z);
   assert(m.cast({x:0,y:1.5,z:0},{x:p.x/d,y:0,z:p.z/d},d).distance<d,name+' exposed start');
   assert(a.spawns.some(q=>Math.hypot(q.x+p.x,q.z+p.z)<.01),name+' unpaired start');
 }
 const sites=captureSites(m,name);
 assert(sites.length===3&&sites.every(Boolean));
 console.log(name,'rays',delta.length,'max delta (m)',Math.max(...delta),'points',sites.map(p=>[p.x,p.z]));
}
