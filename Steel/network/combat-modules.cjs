const cooldown=[18,24,30,35,28,22,28,25,16,20,30,32,35,24,28,0,0];
const duration=[15,7,4,1,1,6,8,8,25,10,4,7,15,6,25,0,0];
const active=(p,id,now)=>(p.moduleEnds?.[id]||0)>now;
const power=(p,id)=>1+.1*((p.moduleLevels?.[id]||1)-1);
const damageScale=(p,now)=>active(p,7,now)?1+.3*power(p,7):1;
const reduction=(p,now)=>(p.moduleSlots?.[5]===16?1-.05*power(p,16):1)*(active(p,6,now)?1-.4*power(p,6):1)*(active(p,11,now)?.65:1);
const reload=(p,now)=>(p.moduleSlots?.[4]===15?1-.05*power(p,15):1)*(active(p,13,now)?.5:1);
function createModules(map,damage){
 let serial=0;
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 const clear=(a,b)=>{const o={x:a.x,y:a.y+1,z:a.z},v={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},d=Math.hypot(v.x,v.y,v.z);return d<.01||map.cast(o,{x:v.x/d,y:v.y/d,z:v.z/d},d).distance>=d-.1;};
 function activate(room,p,slot){
  if(!room.started||room.finished||p.hp<=0||!Number.isInteger(slot)||slot<0||slot>3||!p.moduleSlots)return false;
  const id=p.moduleSlots[slot],now=room.elapsed,k=power(p,id);p.moduleReady??=Array(17).fill(0);p.moduleEnds??=Array(17).fill(0);
  if(!Number.isInteger(id)||id<0||id>=15||p.moduleReady[id]>now)return false;
  if([0,8,12,14].includes(id)){
   room.devices??=[];if(room.devices.length>=64||room.devices.filter(d=>d.owner===p.id).length>=8)return false;
   const position=map.move(p,-Math.sin(p.yaw)*3,-Math.cos(p.yaw)*3);room.devices.push({id:String(++serial),kind:id,owner:p.id,...position,expires:now+duration[id]*k,next:0,power:k});
  }else if(id===3)p.hp=Math.min(p.maxHP,p.hp+p.maxHP*.35*k);
  else if(id===4)p.shield=Math.min(p.maxShield,p.shield+p.maxShield*.6*k);
  else if(id===10){for(const target of room.players.values())if(target!==p&&(!room.teamBattle&&room.solo===undefined||target.team!==p.team)&&target.hp>0&&distance(p,target)<18&&clear(p,target))target.empUntil=now+4*k;}
  if(id===13)p.cooldown=0;
  p.moduleReady[id]=now+cooldown[id]/k;p.moduleEnds[id]=now+duration[id]*k;return true;
 }
 function tick(room,dt){
  const now=room.elapsed;room.devices??=[];
  for(let i=room.devices.length-1;i>=0;i--){const device=room.devices[i],owner=room.players.get(device.owner);if(!owner||device.expires<=now){room.devices.splice(i,1);continue;}
   let target=null,best=device.kind===12?30:device.kind===0?100:4;
   for(const p of room.players.values()){if(p===owner||(room.teamBattle||room.solo!==undefined)&&p.team===owner.team||p.hp<=0||active(p,1,now))continue;const d=distance(device,p);if(d<best&&clear(device,p)){best=d;target=p;}}
   if(!target)continue;
   if(device.kind===0&&best>3.5){const dx=target.x-device.x,dz=target.z-device.z;Object.assign(device,map.move(device,dx/best*11*dt,dz/best*11*dt));continue;}
   if(device.kind===12){if(now<device.next)continue;device.next=now+1;damage(room,target,owner,18*device.power,{x:target.x-device.x,y:0,z:target.z-device.z});room.shots.push({id:owner.id,gun:'Smoky',a:{x:device.x,y:device.y+1,z:device.z},b:{x:target.x,y:target.y+1,z:target.z},impact:true,device:true});continue;}
   for(const p of room.players.values())if(p!==owner&&(!room.teamBattle&&room.solo===undefined||p.team!==owner.team)&&p.hp>0&&distance(device,p)<7&&clear(device,p)){
    if(device.kind===14)p.slowUntil=now+5*device.power;
    else damage(room,p,owner,100*device.power*(1-.7*distance(device,p)/7),{x:p.x-device.x,y:0,z:p.z-device.z});
   }
   room.shots.push({id:owner.id,gun:'Smoky',a:device,b:device,impact:true,impactOnly:true});room.devices.splice(i,1);
  }
 }
 return {activate,tick};
}
module.exports={createModules,active,power,damageScale,reduction,reload};
