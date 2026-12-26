'use strict';
// Titan abilities, impulses and suspension. All timers use simulation seconds.
// The client only chooses the ability, never a target, strength or destination.
const {V}=require('./geometry.cjs');
const {active}=require('./combat-modules.cjs');
const {weaponBase}=require('./equipment-series.cjs');
const {ATLAS}=require('./titans.cjs');
const skills=['jump','shield','emp','drone'],cooldowns=[7,16,18,22];
const rad=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const approach=(from,to,delta)=>from+clamp(to-from,-delta,delta);
const alive=(r,p)=>r.started&&!r.finished&&p.hp>0&&!p.disconnectedUntil&&!p.flight&&!p.falling;

function spawn(p){
 // Cooldowns belong to the seat and survive death. Active effects do not.
 p.skillReady??=[0,0,0,0];
 p.barrierUntil=p.pulseUntil=p.combatUntil=p.empSafe=0;
 p.perch=null;p.roll=p.nose=p.throttle=p.tiltVelocity=0;
 p.flipped=false;p.flipLock=0;
}

function packet(r,p,viewer){
 const remaining=end=>Math.max(0,(end||0)-r.elapsed);
 const effect=end=>p.hp>0&&!r.finished?remaining(end):0;
 return {rig:p.rig,repair:r.finished?0:p.repair,
  roll:p.roll,nose:p.nose,jet:!!(p.hp>0&&p.jump?.jet),flipped:!!(p.hp>0&&p.flipped),
  barrier:effect(p.barrierUntil),emp:effect(p.empUntil),pulse:effect(p.pulseUntil),
  combatDrone:effect(p.combatUntil),skillLocked:p===viewer?!!(p.falling||p.flight):undefined,
  skillCooldowns:p===viewer?p.skillReady?.map(remaining):undefined};
}

function recover(r,p){
 p.flipped=false;p.roll=p.nose=p.tiltVelocity=0;
 p.flipLock=r.elapsed+2;
}
function launch(p,velocity,boost){
 const forward=p.speed+Math.sign(p.drive)*boost;
 const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
 p.jump={jet:true,velocity,vx:s*forward+c*p.driftSpeed,vz:c*forward-s*p.driftSpeed};
 p.perch=null;
}
function pulse(r,p,map){
 p.pulseUntil=r.elapsed+.8;
 for(const t of r.players.values()){
  if(t===p||t.team===p.team||!alive(r,t)||t.protectedUntil>r.elapsed||t.empSafe>r.elapsed)continue;
  const delta=V.sub(t,p),d=V.length(delta);
  if(d>18||map.cast({x:p.x,y:p.y+1,z:p.z},V.unit(delta),d).distance<d-.01)continue;
  t.empUntil=Math.max(t.empUntil||0,r.elapsed+3);
  t.empSafe=t.empUntil+3;
  t.barrierUntil=t.combatUntil=0;
  t.charge=0;t.charging=false;
 }
}
function use(r,p,ctx,skill){
 const slot=skills.indexOf(skill);
 if(r.atlas!==ATLAS||slot<0||!alive(r,p)||r.players.get(p.id)!==p||
    p.empUntil>r.elapsed||p.skillReady[slot]>r.elapsed||p.flipped&&slot!==0)return false;
 switch(skill){
  case 'jump':
   if(p.jump)return false;
   if(p.flipped)recover(r,p);
   else launch(p,16,5);
   break;
  case 'shield':p.barrierUntil=r.elapsed+4;break;
  case 'emp':pulse(r,p,ctx.map);break;
  case 'drone':p.combatUntil=r.elapsed+9;p.nextBurst=r.elapsed;break;
 }
 p.skillReady[slot]=r.elapsed+cooldowns[slot];
 return true;
}

// Shoot from the actual drone mount. Trace against both terrain and every hull,
// so a nearer ally or another vehicle occludes the target.
function drones(r,trace,damage){
 for(const p of r.players.values()){
  if(!(p.combatUntil>r.elapsed)||p.nextBurst>r.elapsed||!alive(r,p)||p.empUntil>r.elapsed||p.flipped)continue;
  p.nextBurst=r.elapsed+.75;
  const a={x:p.x,y:p.y+3.5,z:p.z};
  let range=26,target=null;
  for(const t of r.players.values()){
   if(t===p||p.team===t.team||!alive(r,t)||active(t,1,r.elapsed)||t.protectedUntil>r.elapsed)continue;
   const delta=V.sub({x:t.x,y:t.y+1,z:t.z},a),distance=V.length(delta);
   if(distance>=range||distance<.01)continue;
   const dir=V.unit(delta),hit=trace(r,a,dir,distance,p);
   if(hit.victim===t){target={t,dir,b:hit.point};range=distance;}
  }
  if(!target)continue;
  const {t,dir,b}=target;
  damage(r,t,p,14*(p.botDamage||1),dir,true);
  r.shots.push({id:p.id,gun:'Smoky',a,b,impact:true,device:true,drone:true});
 }
}

// Independent track samples. The dock is slickest in the crossing and the
// quarry has loose shoulders. The Moon has less normal force on both tracks.
function grip(sector,x){
 const a=Math.abs(x);
 if(sector===1)return .56+.27*clamp((a-10)/8,0,1);
 if(sector===2)return .94-.29*clamp((a-28)/16,0,1);
 return sector===3 ? .74 : 1;
}

function recoil(p,d){
 const base=weaponBase(p.gun);
 const kick=(base==='Railgun'?5.8:base==='Smoky'?3.4:base==='Twins'?.65:.16)/Math.sqrt(p.mass);
 // A downward cannon blast can lift a grounded vehicle. Firing while jetting
 // redirects its real lateral velocity without resetting the ballistic arc.
 if(!p.jump&&d.y<-.34&&(base==='Smoky'||base==='Railgun'))launch(p,6,0);
 if(p.jump){
  const j=p.jump;
  j.vx-=d.x*kick;j.vz-=d.z*kick;
  j.velocity=clamp(j.velocity-d.y*kick,-32,19);
 }else{
  p.impact.x-=d.x*kick*.42;p.impact.z-=d.z*kick*.42;
 }
 p.nose+=kick*.8;
}

function tip(r,p,dir,impulse){
 if(!r.started||p.flipped||p.flight||p.falling||p.jump||p.flipLock>r.elapsed)return;
 const side=(dir.x*Math.cos(p.yaw)-dir.z*Math.sin(p.yaw))*impulse;
 p.tiltVelocity=clamp(p.tiltVelocity-side*21,-140,140);
 if(Math.abs(side)<4.9||p.barrierUntil>r.elapsed||p.protectedUntil>r.elapsed)return;
 p.flipped=true;p.tipSign=-Math.sign(side);p.recovery=0;
 p.speed=p.driftSpeed=p.throttle=p.turnSpeed=p.charge=0;
 p.charging=false;
}

function suspension(r,p,dt,oldSpeed){
 if(p.flipped){
  // Roll onto the roof before allowing the tracks to rock the chassis back.
  if(p.recovery===0&&Math.abs(p.roll)<180){
   p.roll=approach(p.roll,p.tipSign*180,480*dt);
  }else{
   p.recovery+=dt*(Math.max(Math.abs(p.drive),Math.abs(p.turn))>.2?1.4:.28);
   p.roll=p.tipSign*180*(1-clamp((p.recovery-.55)/.45,0,1));
   if(p.recovery>=1)recover(r,p);
  }
  return;
 }
 const s=Math.sin(p.yaw),c=Math.cos(p.yaw),n=p.normal;
 const bank=-Math.atan2(n.x*c-n.z*s,n.y)/rad;
 const lean=bank+clamp(p.turnSpeed*rad*p.speed*.74/Math.sqrt(p.mass),-10,10);
 p.tiltVelocity+=(lean-p.roll)*85*dt;
 p.tiltVelocity*=Math.exp(-12*dt);
 p.roll=clamp(p.roll+p.tiltVelocity*dt,-28,28);
 const pitch=-Math.atan2(n.x*s+n.z*c,n.y)/rad+clamp((p.speed-oldSpeed)*.54/dt,-6,5);
 p.nose+=(pitch-p.nose)*(1-Math.exp(-8*dt));
}

function collision(r,p,q,n,closing){
 // A single inelastic impulse, shared in inverse proportion to mass.
 const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
 closing-=V.dot(n,q.impact)+q.driftSpeed*(Math.cos(q.yaw)*n.x-Math.sin(q.yaw)*n.z);
 if(closing<=0)return;
 const impulse=1.1*closing*p.mass*q.mass/(p.mass+q.mass);
 // Keep the tangential component so a glancing ram slides along the hull.
 p.speed-=(s*n.x+c*n.z)*impulse/p.mass;
 p.driftSpeed=clamp(p.driftSpeed-(c*n.x-s*n.z)*impulse/p.mass,-5,5);
 const kick=impulse/q.mass;
 q.impact=V.add(q.impact,V.mul(n,kick));
 if(V.length(q.impact)>7)q.impact=V.mul(V.unit(q.impact),7);
 tip(r,q,n,kick);tip(r,p,n,-impulse/p.mass);
}

// Swept vertical bounds for the Atlas map. Ramps and decks are sampled from
// floor(), while removable boxes and roofs use the current rebuilt tile set.
const baseY=240;
function bounds(map,x,z,y){
 let floor=map.floor(x,z,y),ceiling=Infinity,blocked=false,perch=null;
 function check(t){
  if(Math.abs(x-t[0])>t[2]/2+1.75||Math.abs(z-t[1])>t[3]/2+1.75)return;
  const bottom=baseY+t[6],top=bottom+t[5];
  if(y>=top-.001){
   if(floor==null||top>floor){floor=top;perch=t;}
  }else if(y+2.2<=bottom+.001)ceiling=Math.min(ceiling,bottom-2.2);
  else blocked=true;
 }
 for(const t of map.blocks||[])check(t);
 for(const t of map.roofs||[])check(t);
 if(floor!=null&&floor>y+.81)blocked=true;
 return {floor,ceiling,blocked,perch};
}

function move(map,p,dx,dz){
 if(!p.perch)return map.move(p,dx,dz);
 for(const [x,z] of [[p.x+dx,p.z+dz],[p.x+dx,p.z],[p.x,p.z+dz]]){
  const b=bounds(map,x,z,p.y);
  if(b.blocked)continue;
  if(b.floor==null||b.floor<p.y-.81){
   launch(p,0,0);
   return {x,y:p.y,z};
  }
  p.perch=b.perch;
  return {x,y:b.floor,z};
 }
 return {x:p.x,y:p.y,z:p.z};
}

function air(r,p,map,dt){
 const j=p.jump,gravity=r.sector===3?17:25;
 p.turnSpeed=approach(p.turnSpeed,38*p.turn,dt*112);
 const heading=p.yaw+p.turnSpeed*rad*dt,s=Math.sin(heading),c=Math.cos(heading);
 p.yaw=Math.atan2(s,c);
 j.vx+=p.impact.x+s*p.drive*dt*2;
 j.vz+=p.impact.z+c*p.drive*dt*2;
 p.impact={x:0,y:0,z:0};
 const limit=Math.min(1,24/(Math.hypot(j.vx,j.vz)||1));
 j.vx*=limit;j.vz*=limit;
 const x=p.x+j.vx*dt,z=p.z+j.vz*dt;
 if(!bounds(map,x,p.z,p.y).blocked)p.x=x;
 else j.vx=0;
 const b=bounds(map,p.x,z,p.y);
 if(!b.blocked)p.z=z;
 else j.vz=0;
 const support=b.blocked?bounds(map,p.x,p.z,p.y):b;
 p.y+=dt*(j.velocity-.5*gravity*dt);
 j.velocity-=gravity*dt;
 if(p.y>=support.ceiling){p.y=support.ceiling;j.velocity=Math.min(0,j.velocity);}
 p.speed=j.vx*s+j.vz*c;
 p.driftSpeed=clamp(j.vx*c-j.vz*s,-5,5);
 p.roll*=Math.exp(-3*dt);
 p.nose=clamp(j.velocity*.7,-14,14);
 if(support.floor!=null&&p.y<=support.floor){
  p.y=support.floor;p.perch=support.perch;
  p.jump=null;p.padReady=r.elapsed+.35;
 }else if(support.floor==null&&p.y<baseY){
  // Hand off to the same pit/fall path as driving off a bridge.
  p.jump=null;p.falling=dt;
 }
}
module.exports={spawn,packet,use,drones,grip,recoil,tip,suspension,collision,move,air};
