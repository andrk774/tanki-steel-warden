'use strict';
// Movement abilities are available to every authenticated participant.
function permitted(account,room){return !!account&&!(account.bannedUntil>Date.now())&&!!room&&!room.finished;}
function destination(map,room,p,target){
 if(!target||!['x','y','z'].every(k=>Number.isFinite(target[k])&&Math.abs(target[k])<=10000))return null;
 const floor=map.sample(target.x,target.z,target.y);
 if(!floor||Math.abs(floor.height-target.y)>2||floor.normal.y<.65)return null;
 const point={x:target.x,y:floor.height,z:target.z};
 if([...room.players.values()].some(q=>q!==p&&q.hp>0&&Math.abs(q.y-point.y)<3&&Math.hypot(q.x-point.x,q.z-point.z)<6))return null;
 // Check all footprint samples for ledges and wall/ceiling occupancy.
 for(const x of [-1.6,0,1.6])for(const z of [-2.3,0,2.3]){
  const dx=x*Math.cos(p.yaw)+z*Math.sin(p.yaw),dz=-x*Math.sin(p.yaw)+z*Math.cos(p.yaw);
  const h=map.floor(point.x+dx,point.z+dz,point.y);
  if(h===null||Math.abs(h-point.y)>.8)return null;
  const length=Math.hypot(dx,dz);
  if(length&&map.cast({x:point.x,y:point.y+1.1,z:point.z},{x:dx/length,y:0,z:dz/length},length+.35,.25).distance<length+.35)return null;
  if(map.cast({x:point.x+dx,y:point.y+.3,z:point.z+dz},{x:0,y:1,z:0},2.2,.2).distance<2.2)return null;
 }
 return point;
}
function command(account,room,p,m,map,now){
 if(!permitted(account,room)||!room.started)return {ok:false,message:'Дождитесь начала боя.'};
 if(p.hp<=0||p.jump||now<(p.devNext||0))return {ok:false,message:'Дождитесь приземления или перезарядки команды.'};
 if(m.action==='jump'){p.jump={ground:p.y,velocity:8};p.speed=p.turnSpeed=p.drive=p.turn=0;p.fire=false;}
 else if(m.action==='teleport'){
  const next=destination(map,room,p,m.point);if(!next)return {ok:false,message:'Точка занята или находится вне проезжей поверхности.'};
  Object.assign(p,next,{speed:0,turnSpeed:0,drive:0,turn:0,fire:false,charge:0,charging:false,impact:{x:0,y:0,z:0}});
  p.warp=(p.warp||0)+1;
 }else return {ok:false,message:'Неизвестная команда.'};
 p.devNext=now+1500;return {ok:true,message:m.action==='jump'?'Прыжок':'Телепорт выполнен'};
}
function step(p,map,dt){
 const jump=p.jump;if(!jump)return false;
 jump.velocity-=18*dt;let dy=jump.velocity*dt;
 if(dy>0){for(const x of [-1.6,0,1.6])for(const z of [-2.3,0,2.3]){
  const hit=map.cast({x:p.x+x,y:p.y+2.2,z:p.z+z},{x:0,y:1,z:0},dy+.1,.08);
  if(hit.distance<dy+.1){dy=Math.max(0,hit.distance-.1);jump.velocity=0;}
 }}
 p.y+=dy;p.speed=p.turnSpeed=0;p.fire=false;
 if(p.y<=jump.ground){p.y=jump.ground;p.jump=null;}
 return true;
}
module.exports={permitted,destination,command,step};
