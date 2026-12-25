'use strict';
const {award}=require('./progression.cjs');
const radius=8, goal=100;
const {destination}=require('./developer.cjs');
// World metres, ordered west to east. The same anchors are used in offline BattleTeams.
const layouts={
 AuroraBattle:[[-32,1],[0,0],[32,-1]],
 GlacierBattle:[[-32,-2],[0,0],[32,2]],
 SandboxBattle:[[-24,10],[0,0],[30,-8]],
 FoundryBattle:[[-30,12],[0,0],[30,12]],
 PolarBattle:[[-32,0],[0,0],[32,0]],
 RuinsBattle:[[-32,-3],[0,0],[32,3]],
 ForestBattle:[[-32,3],[0,0],[32,-3]],
 VolcanoBattle:[[-32,0],[0,0],[32,0]],
 PortBattle:[[-32,-1],[0,0],[32,1]],
 HeliosBattle:[[-32,-2],[0,0],[32,2]],
 LockBattle:[[-32,2],[0,0],[32,-2]],
 PripyatBattle:[[-32,-1],[0,0],[32,1]],
 StationBattle:[[-32,-2],[0,0],[32,2]],
 BreakwaterBattle:[[-32,2],[0,0],[32,-2]],
 MesaBattle:[[-32,-1],[0,0],[32,1]],
 ChernobylBattle:[[-32,1],[0,0],[32,-1]],
 NeonBattle:[[-32,3],[0,0],[32,-3]],
 QuarryBattle:[[-24,-18],[0,0],[24,14]]
};
const sites=new WeakMap();
function captureSites(map,name){
 if(!sites.has(map))sites.set(map,new Map());
 const cache=sites.get(map);
 if(cache.has(name))return cache.get(name);
 // Validate the complete tank footprint, including side clearance, on the actual arena mesh.
 const empty={players:new Map()},tank={yaw:0};
 const offsets=[];
 for(let x=-8;x<=8;x+=2)for(let z=-8;z<=8;z+=2)offsets.push({x,z,d:x*x+z*z});
 offsets.sort((a,b)=>a.d-b.d);
 const selected=(layouts[name]||layouts.SandboxBattle).map(([cx,cz])=>{
  for(const d of offsets){
   const x=cx+d.x,z=cz+d.z,y=map.floor(x,z,3);
   if(y===null)continue;
   const p=destination(map,empty,tank,{x,y,z});
   if(p)return p;
  }
 });
 cache.set(name,selected);return selected;
}
function install(room,data,sim){
 const preferred=sim?.captureSites?.(room.map);
 room.points=[];
 for(const [x,z] of layouts[room.map]||layouts.SandboxBattle){
  const distance=p=>Math.hypot(p.x-x,p.z-z);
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
  // Unfinished neutral captures lose progress after six uninterrupted empty seconds.
  const abandoned=!inside.length&&point.owner===-1&&point.control!==0;
  const before=point.vacant||0;
  point.vacant=abandoned?before+dt:0;
  const decay=Math.min(dt,Math.max(0,point.vacant-6))/12;
  const next=abandoned?Math.sign(point.control)*Math.max(0,Math.abs(point.control)-decay)
                       :point.control+advantage*dt/8;
  point.control=Math.abs(next)<1e-7?0:Math.abs(next)>=1-1e-7?Math.sign(next):next;
  if(point.owner===0&&point.control<=0||point.owner===1&&point.control>=0)point.owner=-1;
  if(Math.abs(point.control)===1){
   point.owner=point.control>0?0:1;
   if(point.owner!==point.lastOwner){
    for(const t of inside)if(t.team===point.owner){
     t.captures=(t.captures||0)+1;
     award(room,t,point.lastOwner===-1?5:10,'pointXP');
    }
    (room.captureLog??=[]).push({at:Math.round(room.elapsed*10)/10,point:room.points.indexOf(point),owner:point.owner,blue:point.blue,red:point.red});
    if(room.captureLog.length>24)room.captureLog.shift();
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
