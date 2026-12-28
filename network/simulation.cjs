'use strict';
// Authoritative, fixed-step simulation. All tunable equipment values are exported
// from BattleRules by Unity; clients send controls, never health or hit results.
const iron=require('./iron.cjs');
const titans=require('./titans.cjs');
const mobility=require('./mobility.cjs');
const {V,capsule}=require('./geometry.cjs');
const {weaponBase}=require('./equipment-series.cjs');
const progression=require('./progression.cjs');
const points=require('./control-points.cjs');
const modules=require('./combat-modules.cjs');
const developer=require('./developer.cjs');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const approach=(a,b,s)=>a+clamp(b-a,-s,s),rad=Math.PI/180;
// Object bits 0..11 correspond to Checkpoints, 12..19 to ZoneProps.
const scenery=Array.from({length:12},(_,i)=>[(i<6?-1:1)*(i%3?43:48),-35+(i%6)*14,i%3?.86:2.65])
 .concat([[-32,-12,1.6],[32,12,1.6],[-16,38,2],[16,-38,2],[-36,12,2.4],[36,-12,2.4],[-16,-48,4],[16,48,4],[42,45,4.7],[-42,-45,4.7]]);
// Match SandboxBattle.GroundGrip. Both tracks sample the map independently.
function groundGrip(map,x){
 const a=Math.abs(x);
 if(map==='StationBattle')return .72+.28*clamp((a-2)/3,0,1);
 if(map==='MesaBattle')return 1-.34*clamp((a-34)/9,0,1);
 if(map==='BreakwaterBattle')return .55+.32*clamp((a-10)/4,0,1);
 if(map==='PolarBattle'||map==='AuroraBattle'||map==='GlacierBattle')return .55+.32*clamp((a-10)/4,0,1);
 if(map==='PripyatBattle'||map==='ChernobylBattle')return 1-.27*clamp((a-28)/4,0,1);
 return 1;
}
function zone(room){return room.map==='ChernobylBattle'||room.map==='PripyatBattle';}
// Segment/box intersection. The shot can graze a corner or pass above the prop.
function breakPath(room,a,b,reach){
 if(!zone(room)||room.warming||!a||!b)return;
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 for(let i=0;i<scenery.length;i++){
  if(room.rubble&(1<<i))continue;
  const [x,z,h]=scenery[i];
  const rx=(i>=20?2.24:i>=18?4:i>=16?2.4:i>=12?1.05:i%3?.41:1.3)+reach;
  const rz=(i>=20?1.98:i>=18?.9:i>=16?.32:i>=12?2.2:1.3)+reach;
  let lo=0,hi=1;
  function interval(origin,d,min,max){
   if(Math.abs(d)<1e-8)return origin>=min&&origin<=max;
   const u=(min-origin)/d,v=(max-origin)/d;
   lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
   return hi>=lo;
  }
  if(!interval(a.x,dx,x-rx,x+rx)||!interval(a.z,dz,z-rz,z+rz)||!interval(a.y,dy,-reach-.2,h+reach))continue;
  // Leave the span open below the walkway, except at its two pillars.
  if((i===18||i===19) && reach<3){
   const maxY=Math.max(a.y+dy*lo,a.y+dy*hi);
   const edge=Math.max(Math.abs(a.x+dx*lo-x),Math.abs(a.x+dx*hi-x));
   if(maxY<3-reach && edge<3.38-reach)continue;
  }
  room.rubble=(room.rubble||0)|(1<<i);
 }
}
// Squared diameter of the circle enclosing a 3.2 x 4.6 hull, rounded up.
function nearHull(a,b){
 const x=a.x-b.x,z=a.z-b.z;
 return x*x+z*z<=(a.scale||b.scale?51:31.401);
}
function contact(a,b){
 if(!nearHull(a,b))return null;
 if(Math.abs(a.y-b.y)>2.1)return null;
 const ar={x:Math.cos(a.yaw),y:0,z:-Math.sin(a.yaw)},af={x:Math.sin(a.yaw),y:0,z:Math.cos(a.yaw)},br={x:Math.cos(b.yaw),y:0,z:-Math.sin(b.yaw)},bf={x:Math.sin(b.yaw),y:0,z:Math.cos(b.yaw)},d=V.sub(a,b);
 let depth=Infinity,result=null;
 for(const axis of [ar,af,br,bf]){const overlap=1.6*((a.scale||1)*Math.abs(V.dot(ar,axis))+(b.scale||1)*Math.abs(V.dot(br,axis)))+2.3*((a.scale||1)*Math.abs(V.dot(af,axis))+(b.scale||1)*Math.abs(V.dot(bf,axis)))-Math.abs(V.dot(d,axis));if(overlap<=0)return null;if(overlap<depth){depth=overlap;result=V.mul(axis,V.dot(d,axis)>=0?overlap:-overlap);}}
 return result;
}
// Unity's tank collider is an upright 3.2 x 2.2 x 4.6 box. Swept spheres use
// face planes plus rounded edges, not an expanded box with false corner hits.
function tankHit(o,d,p,r=0){
 if(p.scale){
  const scaled=V.add(p,V.mul(V.sub(o,p),1/p.scale));
  return p.scale*tankHit(scaled,d,{x:p.x,y:p.y,z:p.z,yaw:p.yaw},r/p.scale);
 }
 const q=V.sub(o,{x:p.x,y:p.y+1.1,z:p.z}),c=Math.cos(p.yaw),s=Math.sin(p.yaw),origin=[q.x*c-q.z*s,q.y,q.x*s+q.z*c],dir=[d.x*c-d.z*s,d.y,d.x*s+d.z*c],half=[1.6+r,1.1+r,2.3+r];let lo=0,hi=Infinity;
 for(let i=0;i<3;i++){if(Math.abs(dir[i])<1e-9){if(Math.abs(origin[i])>half[i])return Infinity;continue;}let a=(-half[i]-origin[i])/dir[i],b=(half[i]-origin[i])/dir[i];if(a>b)[a,b]=[b,a];lo=Math.max(lo,a);hi=Math.min(hi,b);if(lo>hi)return Infinity;}if(r===0)return lo;
 const h=[1.6,1.1,2.3],point=a=>({x:a[0],y:a[1],z:a[2]});let nearest=Infinity;
 if(Math.hypot(...origin.map((v,i)=>Math.max(0,Math.abs(v)-h[i])))<=r)return 0;
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){if(Math.abs(dir[axis])<1e-9)continue;const t=(sign*(h[axis]+r)-origin[axis])/dir[axis];if(t>=0&&origin.every((v,i)=>i===axis||Math.abs(v+dir[i]*t)<=h[i]+1e-9))nearest=Math.min(nearest,t);}
 for(let axis=0;axis<3;axis++)for(const u of [-1,1])for(const v of [-1,1]){const a=[0,0,0],b=[0,0,0];a[axis]=-h[axis];b[axis]=h[axis];a[(axis+1)%3]=b[(axis+1)%3]=u*h[(axis+1)%3];a[(axis+2)%3]=b[(axis+2)%3]=v*h[(axis+2)%3];nearest=Math.min(nearest,capsule(point(origin),point(dir),point(a),point(b),r));}
 return nearest;
}
function createSimulation(data,map,rules){
 const hulls=new Map(rules.hulls.map(h=>[h.name,h])),weapons=new Map(rules.weapons.map(w=>[w.name,w])),layouts=new Map(rules.layouts.map(l=>[l.hull+'|'+l.gun,l]));let boltId=0;
 const abilities=modules.createModules(map,damage);
 function spawn(p,room){

  const live=[...room.players.values()].filter(o=>o!==p&&o.hp>0),choices=data.spawns.filter(s=>live.every(o=>Math.hypot(s.x-o.x,s.z-o.z)>8));if(!choices.length)return false;
  const dist=s=>Math.min(1e6,...live.map(o=>Math.hypot(s.x-o.x,s.z-o.z)));// Prefer cover from nearby enemies, but keep a fallback on crowded maps.
  const risk=s=>live.filter(o=>(!room.teamBattle&&room.solo===undefined||o.team!==p.team)
   &&Math.hypot(o.x-s.x,o.z-s.z)<32&&visiblePoint(o,{...s,y:s.y+1})).length;
  if(room.front){
   const home=room.flags[p.team].home;
   const away=room.flags[1-p.team].home;
   const score=s=>{
    const own=Math.hypot(s.x-home.x,s.z-home.z);
    const enemy=Math.hypot(s.x-away.x,s.z-away.z);
    return own+risk(s)*24+(enemy<own?120:0)+(enemy<10?500:0);
   };
   choices.sort((a,b)=>score(a)-score(b));
  }else choices.sort((a,b)=>risk(a)-risk(b)||dist(b)-dist(a));
  // The recovery vehicle starts on the marked pad, protected from spawn overlap.
  if(p.medic&&live.every(t=>Math.hypot(t.x-room.iron.base.x,t.z-room.iron.base.z)>6))
   choices.unshift(room.iron.base);
  p.flight=null;p.falling=0;p.padReady=0;p.contact=null;p.jump=null;p.warp=(p.warp||0)+1;
  p.moduleEnds=Array(17).fill(0);p.empUntil=p.slowUntil=0;
  p.lastEnemy=null;p.stuckSample=null;p.reverseUntil=0;const h=hulls.get(p.hull);
  p.contributions?.clear();
  Object.assign(p,choices[0],{carrier:false,engineUntil:0,trackUntil:0,jamUntil:0,jamReady:0,glance:0,droneUntil:0,yaw:0,aim:0,desiredAim:0,pitch:0,hp:h.hp*(1+.08*(p.hullLevel||0)),maxHP:h.hp*(1+.08*(p.hullLevel||0)),shield:h.shield,maxShield:h.shield,maxSpeed:h.speed*(1+.02*(p.hullLevel||0)),mass:h.mass,speed:0,driftSpeed:0,turnSpeed:0,drive:0,turn:0,fire:false,cooldown:1,reloadDuration:1,charge:0,charging:false,respawn:0,lastHit:-20,impact:{x:0,y:0,z:0},normal:{x:0,y:1,z:0},barrel:0});if(room.operation)iron.spawn(p);
  if(room.atlas===titans.ATLAS){titans.spawn(p);mobility.spawn(p);}
  if(room.atlas)p.yaw=p.aim=p.desiredAim=Math.atan2(-p.x,-p.z);
  return true;
 }
 function trace(room,o,d,range,owner,r=0){let distance=map.cast(o,d,range,r).distance,victim=null;for(const p of room.players.values()){if(p===owner||p.hp<=0)continue;const hit=tankHit(o,d,p,r);if(hit<distance){distance=hit;victim=p;}}return {distance,victim,point:V.add(o,V.mul(d,distance)),impact:distance<range};}
 function damage(room,p,owner,amount,dir,drone=false){
  const titan=room.atlas===titans.ATLAS;
  if(titan&&p.barrierUntil>room.elapsed)return;
  if(room.warming||room.finished||p.hp<=0||modules.active(p,2,room.elapsed)||(room.solo!==undefined||room.teamBattle)&&p.team===owner.team||p.protectedUntil>room.elapsed)return;
  const source=drone?null:weaponBase(owner.gun);
  if(!drone&&(zone(room)||room.front)&&p.shield<=0&&amount>0){
   // A heavy frontal hit can seize the turret ring. Never chain-stun one player.
   const facing=dir.x*Math.sin(p.aim)+dir.z*Math.cos(p.aim);
   if(facing<-.76&&source==='Railgun'&&room.elapsed>=(p.jamReady||0)){
    p.jamUntil=room.elapsed+1.6;p.jamReady=room.elapsed+8;
   }
   const along=dir.x*Math.sin(p.yaw)+dir.z*Math.cos(p.yaw);
   if(Math.abs(along)<.16 && source==='Smoky'){
    amount*=.68;p.glance=(p.glance||0)+1;
   }
   if(along>.65)p.engineUntil=room.elapsed+3;
   else if(Math.abs(along)<.65)p.trackUntil=room.elapsed+2.4;
  }
  if(p.boss&&dir.x*Math.sin(p.yaw)+dir.z*Math.cos(p.yaw)>.5)amount*=1.65;
  amount*=modules.reduction(p,room.elapsed);p.lastHit=room.elapsed;p.incomingYaw=Math.atan2(-dir.x,-dir.z);const before=p.hp,absorbed=Math.min(p.shield,amount);p.shield-=absorbed;p.hp=Math.max(0,p.hp-amount+absorbed);progression.track(room,p,owner,before-p.hp);
  const strength=source==='Railgun'?2.5:source==='Smoky'?1.4:.15;
  if(titan&&!drone)mobility.tip(room,p,dir,strength*2.1/p.mass);
  p.impact=V.add(p.impact,V.mul(V.unit({x:dir.x,y:0,z:dir.z}),strength/p.mass));if(V.length(p.impact)>3)p.impact=V.mul(V.unit(p.impact),3);if(p.hp===0){breakPath(room,p,p,p.boss?9:4.4);p.charge=0;p.charging=false;p.deaths++;p.respawn=room.solo>=5?5:3;p.fire=false;p.speed=0;owner.kills++;if(room.solo===5||room.teamBattle&&room.mode!=='points'&&room.mode!=='ctf')room.scores[owner.team]++;}}
 function rotate(v,angle){return {x:v.x*Math.cos(angle)+v.z*Math.sin(angle),y:v.y,z:-v.x*Math.sin(angle)+v.z*Math.cos(angle)};}
 function muzzle(p){const layout=layouts.get(p.hull+'|'+p.gun),pivot=V.add(p,rotate(V.mul(layout.pivot,p.scale||1),p.yaw));let offset=rotate(V.mul(layout.muzzle,p.scale||1),p.aim);const side=weaponBase(p.gun)==='Twins'?(p.barrel%2===0?-1:1):0;
  if(side)offset=V.add(offset,rotate({x:side*.22,y:0,z:0},p.aim));
  return {pivot,origin:V.add(pivot,offset),side};}
 // Preview and launch must test the same barrel, including the plasma envelope.
 function clearance(m){
  const delta=V.sub(m.origin,m.pivot),length=V.length(delta),direction=V.unit(delta);
  const hit=map.cast(m.pivot,direction,length,m.side?rules.projectileRadius:0);
  return hit.distance<length?V.add(m.pivot,V.mul(direction,hit.distance)):null;
 }
 function fire(room,p){
  p.shotsFired=(p.shotsFired||0)+1;
  if(p.moduleEnds)p.moduleEnds[1]=0;
  const w=weapons.get(p.gun),d={x:Math.sin(p.aim)*Math.cos(p.pitch),y:Math.sin(p.pitch),z:Math.cos(p.aim)*Math.cos(p.pitch)},m=muzzle(p),block=clearance(m);
  if(m.side)p.barrel++;
  p.reloadDuration=p.cooldown=Math.max(.1,w.reload*(p.boss?1.2-.19*room.iron.phase:1)*modules.reload(p,room.elapsed)-(weaponBase(p.gun)==='Railgun'?rules.railCharge:0));p.charge=0;p.charging=false;
  if(block){room.shots.push({id:p.id,gun:p.gun,side:m.side,a:m.pivot,b:block,impact:true});return;}
  if(room.atlas===titans.ATLAS)mobility.recoil(p,d);
  if(weaponBase(p.gun)==='Twins'){
   if(room.projectiles.length<64)room.projectiles.push({id:String(++boltId),owner:p,position:m.origin,direction:d,remaining:w.range,damage:w.damage*(1+.06*(p.gunLevel||0))*modules.damageScale(p,room.elapsed)*(p.botDamage||1)});
   room.shots.push({id:p.id,gun:p.gun,side:m.side,a:m.origin,b:m.origin,impact:false,launch:true});return;
  }
  const hit=trace(room,m.origin,d,w.range,p);
  if(weaponBase(p.gun)==='Firebird'){
   for(const target of room.players.values()){
    if(target===p||target.hp<=0)continue;const delta=V.sub({x:target.x,y:target.y+1.4,z:target.z},m.origin),distance=V.length(delta),direction=V.unit(delta);if(distance>w.range||V.dot(direction,d)<Math.cos(12*rad))continue;
    if(trace(room,m.origin,direction,distance+.01,p).victim===target)damage(room,target,p,w.damage*(1+.06*(p.gunLevel||0))*modules.damageScale(p,room.elapsed)*(p.botDamage||1)*(1-.55*clamp(distance/w.range,0,1)),direction);
   }
  }else if(hit.victim)damage(room,hit.victim,p,w.damage*(1+.06*(p.gunLevel||0))*modules.damageScale(p,room.elapsed)*(p.botDamage||1),d);
  room.shots.push({id:p.id,gun:p.gun,a:m.origin,b:hit.point,impact:hit.impact});
 }
 function visiblePoint(tank,point){
  const from={x:tank.x,y:tank.y+1,z:tank.z},delta=V.sub(point,tank),distance=V.length(delta);
  return distance<.01||map.cast(from,V.unit(delta),distance).distance>=distance-.01;
 }
 function warmup(room,dt){
  const all=[...room.players.values()],live=all.filter(p=>!p.disconnectedUntil);
  const ready=room.teamBattle?!room.seats?.size&&live.some(p=>p.team===0)&&live.some(p=>p.team===1):live.length>=2;
  room.warming=true;
  if(!ready){room.countdown=null;return;}
  room.countdown=(room.countdown??10)-dt;
  if(room.countdown>1e-7)return;
  room.countdown=0;room.warming=false;room.started=true;room.elapsed=0;
  room.projectiles.length=room.shots.length=0;room.devices=[];
  if(room.scores)room.scores.fill(0);
  for(const p of all)p.hp=0;
  for(const p of all){
   Object.assign(p,{kills:0,assists:0,captures:0,deaths:0,matchXP:0,activeSeconds:0,moduleReady:[],protectedUntil:room.teamBattle?2:0});
   if(spawn(p,room))p.cooldown=0;else p.respawn=.05;
  }
 }
 function push(p,dt,titan){
  const speed=V.length(p.impact);
  if(speed<=.001)return;
  const step=Math.min(dt,speed/6),travel=step*(1-3*step/speed);
  const dx=p.impact.x*travel,dz=p.impact.z*travel;
  Object.assign(p,titan?mobility.move(map,p,dx,dz):map.move(p,dx,dz));
  p.impact=V.mul(V.unit(p.impact),Math.max(0,speed-6*dt));
 }
 function drive(room,p,players,dt,titan){
   const oldSpeed=p.speed,normal=titan&&p.perch?{x:0,y:1,z:0}:map.support(p,p.yaw);p.normal=V.unit(V.add(V.mul(p.normal,Math.exp(-8*dt)),V.mul(normal,1-Math.exp(-8*dt))));
   if(titan&&p.flipped){
    mobility.suspension(room,p,dt,oldSpeed);
    push(p,dt,titan);
    return;
   }
   const offsetX=1.25*Math.cos(p.yaw);
   const surfaceAt=titan?mobility.grip:groundGrip,terrain=titan?room.sector:room.atlas===4?'PolarBattle':room.map;
   const leftGrip=surfaceAt(terrain,p.x-offsetX),rightGrip=surfaceAt(terrain,p.x+offsetX);
   const surface=(leftGrip+rightGrip)*.5;
   const grip=clamp(p.normal.y,.65,1)*surface,slope=Math.sin(p.yaw)*p.normal.x+Math.cos(p.yaw)*p.normal.z,slopeFactor=clamp(1+slope*Math.sign(p.drive)*.65,.65,1.12),turnLoad=1-.14*clamp(Math.abs(p.turnSpeed)*Math.sqrt(p.mass)/rules.turnSlow,0,1)**2,
         target=p.drive*(p.carrier?1.2:1)*(p.wing===2?1.28:1)*(p.engineUntil>room.elapsed?.68:1)*p.maxSpeed*turnLoad*(p.drive<0?rules.reverse:1)*slopeFactor*(modules.active(p,5,room.elapsed)?1+.4*modules.power(p,5):1)*(p.slowUntil>room.elapsed?.4:1);
   const braking=p.drive!==0&&Math.sign(p.drive)!==Math.sign(p.speed)&&Math.abs(p.speed)>.1;
   // Same combined traction and grade response as BattleTank.
   const lateral=clamp(Math.abs(p.turnSpeed*p.speed)*rad/9.81,0,1);
   const traction=grip*Math.sqrt(1-.36*lateral*lateral);
   // A short throttle ramp gives heavy rigs more inertia. Brake input
   // bypasses the ramp so reversing still arrests both tracks promptly.
   if(titan)p.throttle=braking?0:approach(p.throttle,Math.abs(p.drive),dt*3.6/Math.sqrt(p.mass));
   const rate=braking?rules.braking:p.drive===0?rules.coasting:rules.acceleration*(titan ? .35+.65*p.throttle : 1);
   const grade=clamp(slope*Math.sign(p.speed),-.35,.35);
   const resistance=braking||p.drive===0?1-grade*.8:1;
   p.speed=approach(p.speed,braking?0:target,dt*rate*resistance*traction/Math.sqrt(p.mass));
   const steer=(p.trackUntil>room.elapsed?.55:1)*(rules.turnSlow+(rules.turnFast-rules.turnSlow)*clamp(Math.abs(p.speed)/p.maxSpeed,0,1))/Math.sqrt(p.mass);
   p.turnSpeed=approach(p.turnSpeed,p.turn*steer+(leftGrip-rightGrip)*p.speed*3,dt*(p.turn===0?rules.turnBraking:rules.turnAcceleration)*grip/Math.sqrt(p.mass));p.yaw=wrap(p.yaw+p.turnSpeed*rad*dt);
   push(p,dt,titan);
   if(titan&&p.jump)return;
   const skid=clamp(-p.turnSpeed*rad*p.speed*((titan?1.12:1)-surface)*.52,-2.8,2.8);
   p.driftSpeed=skid+((p.driftSpeed||0)-skid)*Math.exp(-(3+6*surface)*dt);
   const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw);
   const dx=(sin*p.speed+cos*p.driftSpeed)*dt,dz=(cos*p.speed-sin*p.driftSpeed)*dt;
   const next=titan?mobility.move(map,p,dx,dz):map.move(p,dx,dz);
   const hullPose={...next,scale:p.scale,yaw:p.yaw};
   const obstacle=players.find(o=>o!==p&&o.hp>0&&nearHull(hullPose,o)&&Math.hypot(next.x-o.x,next.z-o.z)<Math.hypot(p.x-o.x,p.z-o.z)&&contact(hullPose,o));
   if(obstacle){
    // Project closing velocity onto the contact normal. No lateral impulse when separating.
    if(room.front){
     const n=V.unit({x:obstacle.x-p.x,y:0,z:obstacle.z-p.z});
     const closing=(sin*p.speed+cos*p.driftSpeed-Math.sin(obstacle.yaw)*obstacle.speed)*n.x+
        (cos*p.speed-sin*p.driftSpeed-Math.cos(obstacle.yaw)*obstacle.speed)*n.z;
     if(titan)mobility.collision(room,p,obstacle,n,closing);
     else{
      const push=Math.min(3.6,Math.max(0,closing)*p.mass/(p.mass+obstacle.mass));
      obstacle.impact=V.add(obstacle.impact,V.mul(n,push));
      if(V.length(obstacle.impact)>4)obstacle.impact=V.mul(V.unit(obstacle.impact),4);
     }
    }
    if(!titan||!room.front)p.driftSpeed=p.speed=0;
   }
   else{
    if(titan){
     // Blocking one track removes only the lost component of velocity.
     const loss={x:(p.x+dx-next.x)/dt,y:0,z:(p.z+dz-next.z)/dt};
     if(V.length(loss)>.01){
      p.speed-=sin*loss.x+cos*loss.z;
      p.driftSpeed-=cos*loss.x-sin*loss.z;
      mobility.tip(room,p,V.unit(loss),-V.length(loss));
     }
    }
    if(Math.hypot(next.x-p.x,next.z-p.z)<.0001)p.driftSpeed=p.speed=0;
    Object.assign(p,next);
   }
   if(titan)mobility.suspension(room,p,dt,oldSpeed);
 }
 function tick(room,dt,now){
  if(room.finished)return;
  if(!room.started){
   if(room.practice)room.started=true;
   else if(room.solo===undefined){warmup(room,dt);if(room.started)return;}
   else return;
  }
  if(room.started)room.elapsed+=dt;
  if(room.elapsed>=(room.limit||180)){if(room.operation)iron.finish(room,false);else room.finished=true;room.projectiles.length=0;return;}
  const players=[...room.players.values()],titan=room.atlas===titans.ATLAS;
  for(const p of players){
   if(p.hp<=0){if(p.boss||p.medic||room.operation===1&&p.team)continue;if(room.solo!==undefined&&room.solo!==5&&room.solo!==6&&room.solo!==7)continue;p.respawn-=dt;if(p.respawn<=0&&spawn(p,room)){if(room.solo>=5||room.teamBattle){p.protectedUntil=room.elapsed+2;if(p.bot&&!room.front)require('./solo.cjs').tune(p,room.difficulty);}}continue;}
   if(p.falling||p.flight){p.cooldown-=dt;continue;}
   if(!(titan&&p.jump?.jet)&&developer.step(p,map,dt))continue;
   if(now-p.lastInput>500){p.drive=p.turn=0;p.fire=false;}
   if(!(p.jamUntil>room.elapsed))p.aim=wrap(p.aim+clamp(wrap(p.desiredAim-p.aim),-rules.turretSpeed*rad*dt,rules.turretSpeed*rad*dt));
   if(titan&&p.jump?.jet)mobility.air(room,p,map,dt);
   else drive(room,p,players,dt,titan);
   if(!(titan&&p.empUntil>room.elapsed)&&room.elapsed-p.lastHit>rules.shieldDelay)p.shield=Math.min(p.maxShield,p.shield+p.maxShield*rules.shieldRate*dt);
   p.cooldown-=dt;
   if(titan&&(p.flipped||p.falling)){p.charge=0;p.charging=false;continue;}
   if(!p.fire||p.empUntil>room.elapsed){p.charge=0;p.charging=false;}
   if(p.fire&&!(p.empUntil>room.elapsed)&&p.cooldown<=0&&Math.abs(wrap(p.desiredAim-p.aim))<=12*rad){
    if(weaponBase(p.gun)==='Railgun'){if(!p.charging){p.charging=true;p.charge=0;}else p.charge+=dt;if(p.charge+1e-8<rules.railCharge)continue;}
    fire(room,p);
   }
  }
  if(zone(room)&&!room.warming){
   for(const p of players)if(p.hp>0&&!p.jump)breakPath(room,p,p,1.48);
   for(const s of room.shots)if(!s.launch)breakPath(room,s.a,s.b,.08);
  }
  abilities.tick(room,dt);
  if(titan)mobility.drones(room,trace,damage);
  for(let a=0;a<players.length;a++)for(let b=a+1;b<players.length;b++){const p=players[a],q=players[b];if(p.hp<=0||q.hp<=0||p.jump||q.jump||p.falling||q.falling||p.flight||q.flight)continue;const delta=contact(p,q);if(!delta)continue;const step=V.mul(delta,Math.min(1,dt*6)),weight=q.mass/(p.mass+q.mass);Object.assign(p,map.move(p,step.x*weight,step.z*weight));Object.assign(q,map.move(q,-step.x*(1-weight),-step.z*(1-weight)));}
  for(let i=room.projectiles.length-1;i>=0;i--){const bolt=room.projectiles[i],distance=Math.min(bolt.remaining,rules.projectileSpeed*dt),hit=trace(room,bolt.position,bolt.direction,distance,bolt.owner,rules.projectileRadius);breakPath(room,bolt.position,hit.point,.22);if(hit.impact){if(hit.victim)damage(room,hit.victim,bolt.owner,bolt.damage??weapons.get('Twins').damage,bolt.direction);room.shots.push({id:bolt.owner.id,gun:'Twins',a:bolt.position,b:hit.point,impact:true,impactOnly:true});room.projectiles.splice(i,1);}else{bolt.position=hit.point;bolt.remaining-=distance;if(bolt.remaining<=0)room.projectiles.splice(i,1);}}
 }
 // Mirror the local ring priority using authoritative timers, without exposing
 // another pilot's equipment cooldowns. 0/absent means no painted active ring.
 function aura(p,now){
  if(!p.livery||p.hp<=0||!p.moduleEnds)return;
  for(let i=0;i<15;i++)if(p.moduleEnds[i]>now&&p.livery[i+2]!=='0')return i+1;
 }
 function packet(room,viewer){
  const preview=viewer&&viewer.hp>0&&!viewer.bot?muzzle(viewer):null;
  return {rubble:room.rubble||0,obstructed:!!(preview&&clearance(preview)),nextSide:preview?.side||0,
   flanks:room.training?.flanks,flankResult:room.training?.flankResult,
   incomingYaw:viewer?.incomingYaw||0,drill:!!room.drill,coverStage:room.training?.firingPosition?2:room.training?.cover?1:0,warming:!!room.warming,countdown:Math.max(0,Math.ceil((room.countdown||0)-1e-7)),progress:progression.packet(room,viewer),trainingStep:room.training?.step??-1,reward:room.rewardResults?.get(viewer?.id),type:'state',protocol:2,teamBattle:!!room.teamBattle,closed:!!room.closed,mercy:room.mercyAt?Math.max(0,Math.ceil(room.mercyAt-room.elapsed)):0,drops:require('./supply-drops.cjs').packet(room),lastDrop:viewer?.lastDrop,map:room.map,started:room.started,finished:room.finished,remaining:Math.max(0,(room.limit||180)-room.elapsed),solo:room.solo!==undefined,contract:room.contract,victory:!!room.victory,award:viewer?.award||room.award||0,wave:room.wave||1,hold:room.hold||0,objective:room.objective,points:room.points,scores:room.scores,draw:!!room.draw,
   // A device can remain visible while its owner is cloaked.
   devices:(room.devices||[]).map(d=>({id:d.id,kind:d.kind,owner:d.owner,x:d.x,y:d.y,z:d.z,
    finish:Number(room.players.get(d.owner)?.livery?.[d.kind+2])||undefined})),
   // No intermediate key/value arrays in the 20 Hz replication path.
   players:[...room.players.values()].filter(p=>!viewer||p===viewer||!modules.active(p,1,room.elapsed)||modules.active(viewer,9,room.elapsed)).map(p=>({
    id:p.id,name:p.name,hull:p.hull,gun:p.gun,livery:p.livery,aura:aura(p,room.elapsed),team:p.team,x:p.x,y:p.y,
    z:p.z,yaw:p.yaw,aim:p.aim,pitch:p.pitch,hp:p.hp,maxHP:p.maxHP,shield:p.shield,
    maxShield:p.maxShield,maxSpeed:p.maxSpeed,speed:p.speed,kills:p.kills,assists:p.assists,captures:p.captures,deaths:p.deaths,
    respawn:p.respawn,charge:p.charge,warp:p.warp,
    ...(room.atlas===titans.ATLAS?mobility.packet(room,p,viewer):{}),
    bearing:p.incomingYaw||0,engine:p.engineUntil>room.elapsed,track:p.trackUntil>room.elapsed,jammed:p.hp>0&&p.jamUntil>room.elapsed,
    glance:p.glance||0,droneSeconds:p.hp>0&&p.droneUntil>room.elapsed?p.droneUntil-room.elapsed:undefined,
    protection:p.hp>0?Math.max(0,(p.protectedUntil||0)-room.elapsed):0,
    reloadProgress:p===viewer?clamp(1-p.cooldown/(p.reloadDuration||1),0,1):undefined,
    moduleSlots:p===viewer?p.moduleSlots:undefined,moduleCooldowns:p===viewer?p.moduleSlots?.slice(0,4).map(id=>Math.max(0,(p.moduleReady?.[id]||0)-room.elapsed)):undefined,
    moduleActive:p===viewer?p.moduleSlots?.slice(0,4).map(id=>Math.max(0,(p.moduleEnds?.[id]||0)-room.elapsed)):undefined
   })),shots:room.shots,projectiles:room.projectiles.map(b=>({id:b.id,position:b.position}))};}
 return {captureSites:name=>points.captureSites(map,name),visiblePoint,spawn,tick,packet,trace,damage,hulls,weapons,muzzleHeight:p=>{const l=layouts.get(p.hull+'|'+p.gun);return p.y+(l.pivot.y+l.muzzle.y)*(p.scale||1);},activate(r,p,slot){
  if(r.atlas===titans.ATLAS){
   if(p.empUntil>r.elapsed||p.flipped||p.falling||p.flight)return false;
   // Devices move on the navigation surface and cannot attach to a flying rig or a removable wall.
   if((p.jump||p.perch)&&[0,8,12,14].includes(p.moduleSlots?.[slot]))return false;
  }
  return abilities.activate(r,p,slot);
 }};
}
module.exports={groundGrip,createSimulation,contact,tankHit,wrap,clamp};
