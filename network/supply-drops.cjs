'use strict';
const crypto=require('node:crypto');
// No per-player collection quota. Bound only the unclaimed objects on the map.
function tick(room,data,map,reward){
 if(!room.started||room.finished||room.practice||room.closed)return;
 room.drops??=[];room.nextDrop??=10;room.dropSequence??=0;
 room.drops=room.drops.filter(d=>room.elapsed<d.expires);
 if(room.elapsed>=room.nextDrop&&room.drops.length<6){
  room.nextDrop=room.elapsed+12;
  for(let attempt=0;attempt<30;attempt++){
   const n=Math.floor(data.nav.length/9),i=crypto.randomInt(n)*9;
   const x=(data.nav[i]+data.nav[i+3]+data.nav[i+6])/3,z=(data.nav[i+2]+data.nav[i+5]+data.nav[i+8])/3,y=(data.nav[i+1]+data.nav[i+4]+data.nav[i+7])/3;
   if(!Number.isFinite(y)||!map.sample(x,z,y))continue;
   const origin={x,y:y+1,z};
   if(map.cast(origin,{x:0,y:1,z:0},18,.6).distance<18)continue;
   if(room.drops.some(d=>Math.hypot(d.x-x,d.z-z)<5))continue;
   const kind=room.dropSequence++%3;
   room.drops.push({id:crypto.randomUUID(),kind,x,y,z,land:room.elapsed+5,expires:room.elapsed+65,module:crypto.randomInt(17),amount:kind===0?25:kind===2?3:1});break;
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
   if(!reward?.(room,p,d))continue;
   if(d.kind===1){p.moduleReady??=Array(17).fill(0);p.moduleReady[d.module]=room.elapsed;}
   p.lastDrop={id:d.id,kind:d.kind,module:d.module,amount:d.amount};
   room.drops.splice(room.drops.indexOf(d),1);break;
  }
 }
}
function packet(room){return (room.drops||[]).map(d=>({id:d.id,kind:d.kind,module:d.module,amount:d.amount,x:d.x,y:d.y+Math.max(0,d.land-room.elapsed)*3,z:d.z,falling:room.elapsed<d.land}));}
module.exports={tick,packet};
