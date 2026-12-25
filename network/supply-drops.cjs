'use strict';
const crypto=require('node:crypto');
// A recovery drone is match-only. It never changes the account or the normal reward sequence.
function droneTick(room,map){
 const now=room.elapsed;
 for(const p of room.players.values()){
  if(!p.droneUntil)continue;
  if(p.hp<=0){p.droneUntil=0;continue;}
  while(p.nextPulse<=now+1e-7 && p.nextPulse<=p.droneUntil+1e-7){
   p.shield=Math.min(p.maxShield,p.shield+.1*p.maxShield);
   p.nextPulse+=2;
  }
  if(now>=p.droneUntil)p.droneUntil=0;
 }
 room.nextDrone??=6;
 if(now<room.nextDrone||room.drops.length>=6||room.drops.some(d=>Math.hypot(d.x,d.z)<5))return;
 const floor=map.sample(0,0,0);
 if(!floor||map.cast({x:0,y:floor.height+1,z:0},{x:0,y:1,z:0},18,.6).distance<18)return;
 room.drops.push({id:crypto.randomUUID(),kind:3,x:0,y:floor.height,z:0,land:now+5,expires:now+35,amount:12});
 room.nextDrone=now+45;
}
// Authored combat envelope (metres). Sampling a fixed lattice avoids weighting
// outer scenery by mesh density. Test the same footprint as a tank relocation.
const {destination}=require('./developer.cjs');
const supplyCache=new WeakMap();
function supplySites(data,map){
 if(supplyCache.has(map))return supplyCache.get(map);
 const sites=[],room={players:new Map()},tank={yaw:0};
 const starts=data.spawns||[];
 for(let i=-4;i<=4;i++)for(let j=-3;j<=3;j++){
  const x=i*11,z=j*11;
  if(starts.length){
   const distance=Math.min(...starts.map(s=>Math.hypot(x-s.x,z-s.z)));
   if(distance<7||distance>72)continue;
  }
  const floor=map.sample(x,z,0);
  if(!floor)continue;
  const point=destination(map,room,tank,{x,y:floor.height,z});
  if(!point)continue;
  if(map.cast({x,y:point.y+1,z},{x:0,y:1,z:0},18,.6).distance<18)continue;
  sites.push(point);
 }
 supplyCache.set(map,sites);
 return sites;
}
// No per-player collection quota. Bound only the unclaimed objects on the map.
function tick(room,data,map,reward){
 if(!room.started||room.finished||room.practice||room.closed)return;
 room.drops??=[];room.nextDrop??=10;room.dropSequence??=0;
 room.drops=room.drops.filter(d=>room.elapsed<d.expires);
 const droneMap=room.map==='HeliosBattle'||room.map==='LockBattle';
 if(droneMap)droneTick(room,map);
 if(!room.front&&room.elapsed>=room.nextDrop&&room.drops.length<6){
  room.nextDrop=room.elapsed+12;
  const sites=supplySites(data,map);
  // Reservoir sampling is uniform over the free cells, even on a crowded arena.
  let chosen=null,count=0;
  for(const point of sites){
   const {x,z}=point;
   if(droneMap&&Math.hypot(x,z)<5)continue;
   if(room.drops.some(d=>Math.hypot(d.x-x,d.z-z)<5))continue;
   if(crypto.randomInt(++count)===0)chosen=point;
  }
  if(chosen){
   const {x,y,z}=chosen;
   const kind=room.dropSequence++%3;
   room.drops.push({id:crypto.randomUUID(),kind,x,y,z,land:room.elapsed+5,expires:room.elapsed+65,module:crypto.randomInt(17),amount:kind===0?25:kind===2?3:1});
  }
 }
 for(const d of [...room.drops]){
  if(room.elapsed<d.land)continue;
  for(const p of room.players.values()){
   if(p.bot||p.disconnectedUntil||!p.accountId||p.hp<=0||p.ws?.readyState!==1)continue;
   const dx=d.x-p.x,dz=d.z-p.z,dy=d.y-p.y,len=Math.hypot(dx,dz);
   if(len>3||Math.abs(dy)>1.8)continue;
   if(len>.01&&map.cast({x:p.x,y:p.y+1,z:p.z},{x:dx/len,y:dy/len,z:dz/len},len).distance<len-.1)continue;
   if(d.kind===1){
    const slots=p.moduleSlots?.slice(0,4);if(!slots?.length)continue;
    d.module=slots.reduce((best,id)=>(p.moduleReady?.[id]||0)>(p.moduleReady?.[best]||0)?id:best,slots[0]);
   }
   if(d.kind===3){
    if(!droneMap||p.droneUntil>room.elapsed||!(p.maxShield>0))continue;
    p.droneUntil=room.elapsed+d.amount;p.nextPulse=room.elapsed+2;
   }else if(!reward?.(room,p,d))continue;
   if(d.kind===1){p.moduleReady??=Array(17).fill(0);p.moduleReady[d.module]=room.elapsed;}
   p.lastDrop={id:d.id,kind:d.kind,module:d.module,amount:d.amount};
   room.drops.splice(room.drops.indexOf(d),1);break;
  }
 }
}
function packet(room){return (room.drops||[]).map(d=>({id:d.id,kind:d.kind,module:d.module,amount:d.amount,x:d.x,y:d.y+Math.max(0,d.land-room.elapsed)*3,z:d.z,falling:room.elapsed<d.land}));}
module.exports={tick,packet,supplySites};
