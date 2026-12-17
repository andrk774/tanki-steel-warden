'use strict';
const {award}=require('./progression.cjs');
const radius=8, goal=100;
const {destination}=require('./developer.cjs');
const sites=new WeakMap();
function captureSites(map){
 if(sites.has(map))return sites.get(map);
 // Validate the complete tank footprint, including side clearance, on the actual arena mesh.
 const empty={players:new Map()},tank={yaw:0};
 const offsets=[];
 for(let x=-8;x<=8;x+=2)for(let z=-8;z<=8;z+=2)offsets.push({x,z,d:x*x+z*z});
 offsets.sort((a,b)=>a.d-b.d);
 const selected=[-28,0,28].map(center=>{
  for(const d of offsets){
   const x=center+d.x,z=(center===0?0:-5)+d.z,y=map.floor(x,z,3);
   if(y===null)continue;
   const p=destination(map,empty,tank,{x,y,z});
   if(p)return p;
  }
 });
 sites.set(map,selected);return selected;
}
function install(room,data,sim){
 const preferred=sim?.captureSites?.();
 room.points=[];
 for(const x of [-28,0,28]){
  const distance=p=>Math.hypot(p.x-x,p.z+(x===0?0:5));
  const gap=p=>Math.min(...room.points.map(q=>Math.hypot(p.x-q.p.x,p.z-q.p.z)));
  const candidates=data.spawns.filter(p=>gap(p)>=2*radius);
  const desired=preferred?.[room.points.length];
  const site=desired&&gap(desired)>=2*radius?desired:candidates.length?candidates.sort((a,b)=>distance(a)-distance(b))[0]:
   data.spawns.slice().sort((a,b)=>gap(b)-gap(a))[0];
  room.points.push({p:{x:site.x,y:site.y,z:site.z},control:0,owner:-1,lastOwner:-1,blue:0,red:0});
 }
}
function advance(room,sim,dt){
 if(!room.started||room.finished)return;
 const tanks=[...room.players.values()];
 for(const tank of tanks)tank.onObjective=false;
 for(const point of room.points){
  const inside=tanks.filter(t=>t.hp>0&&!t.disconnectedUntil&&
    Math.hypot(t.x-point.p.x,t.y-point.p.y,t.z-point.p.z)<radius&&sim.visiblePoint(t,point.p));
  point.blue=inside.filter(t=>t.team===0).length;
  point.red=inside.length-point.blue;
  for(const t of inside){
   if(t.moduleEnds)t.moduleEnds[1]=0;
   if(point.owner!==t.team||point.blue&&point.red)t.onObjective=true;
  }
  const advantage=Math.max(-2,Math.min(2,point.blue-point.red));
  const next=point.control+advantage*dt/8;
  point.control=Math.abs(next)<1e-7?0:Math.abs(next)>=1-1e-7?Math.sign(next):next;
  if(point.owner===0&&point.control<=0||point.owner===1&&point.control>=0)point.owner=-1;
  if(Math.abs(point.control)===1){
   point.owner=point.control>0?0:1;
   if(point.owner!==point.lastOwner){
    for(const t of inside)if(t.team===point.owner){
     t.captures=(t.captures||0)+1;
     award(room,t,point.lastOwner===-1?5:10,'pointXP');
    }
    point.lastOwner=point.owner;
   }
  }
  if(point.owner!==-1&&!(point.blue&&point.red)){
   room.scores[point.owner]=Math.min(goal,Math.round((room.scores[point.owner]+dt)*1e6)/1e6);
  }
 }
 if(room.scores.some(score=>score>=goal)){
  room.early=true;room.finished=true;room.projectiles.length=0;
 }
}
function finalize(room){
 room.scores=room.scores.map(Math.floor);
 room.draw=room.scores[0]===room.scores[1];
}
module.exports={install,advance,finalize,captureSites};
