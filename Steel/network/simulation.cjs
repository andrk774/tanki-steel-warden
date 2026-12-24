'use strict';
// Authoritative, fixed-step simulation. All tunable equipment values are exported
// from BattleRules by Unity; clients send controls, never health or hit results.
const {V,capsule}=require('./geometry.cjs');
const {weaponBase}=require('./equipment-series.cjs');
const progression=require('./progression.cjs');
const points=require('./control-points.cjs');
const modules=require('./combat-modules.cjs');
const developer=require('./developer.cjs');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const approach=(a,b,s)=>a+clamp(b-a,-s,s),rad=Math.PI/180;
function contact(a,b){
 if(Math.abs(a.y-b.y)>2.1)return null;
 const ar={x:Math.cos(a.yaw),y:0,z:-Math.sin(a.yaw)},af={x:Math.sin(a.yaw),y:0,z:Math.cos(a.yaw)},br={x:Math.cos(b.yaw),y:0,z:-Math.sin(b.yaw)},bf={x:Math.sin(b.yaw),y:0,z:Math.cos(b.yaw)},d=V.sub(a,b);
 let depth=Infinity,result=null;
 for(const axis of [ar,af,br,bf]){const overlap=1.6*(Math.abs(V.dot(ar,axis))+Math.abs(V.dot(br,axis)))+2.3*(Math.abs(V.dot(af,axis))+Math.abs(V.dot(bf,axis)))-Math.abs(V.dot(d,axis));if(overlap<=0)return null;if(overlap<depth){depth=overlap;result=V.mul(axis,V.dot(d,axis)>=0?overlap:-overlap);}}
 return result;
}
// Unity's tank collider is an upright 3.2 x 2.2 x 4.6 box. Swept spheres use
// face planes plus rounded edges, not an expanded box with false corner hits.
function tankHit(o,d,p,r=0){const q=V.sub(o,{x:p.x,y:p.y+1.1,z:p.z}),c=Math.cos(p.yaw),s=Math.sin(p.yaw),origin=[q.x*c-q.z*s,q.y,q.x*s+q.z*c],dir=[d.x*c-d.z*s,d.y,d.x*s+d.z*c],half=[1.6+r,1.1+r,2.3+r];let lo=0,hi=Infinity;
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
  choices.sort((a,b)=>risk(a)-risk(b)||dist(b)-dist(a));
  p.jump=null;p.warp=(p.warp||0)+1;
  p.moduleEnds=Array(17).fill(0);p.empUntil=p.slowUntil=0;
  p.lastEnemy=null;p.stuckSample=null;p.reverseUntil=0;const h=hulls.get(p.hull);
  p.contributions?.clear();
  Object.assign(p,choices[0],{yaw:0,aim:0,desiredAim:0,pitch:0,hp:h.hp*(1+.08*(p.hullLevel||0)),maxHP:h.hp*(1+.08*(p.hullLevel||0)),shield:h.shield,maxShield:h.shield,maxSpeed:h.speed*(1+.02*(p.hullLevel||0)),mass:h.mass,speed:0,turnSpeed:0,drive:0,turn:0,fire:false,cooldown:1,reloadDuration:1,charge:0,charging:false,respawn:0,lastHit:-20,impact:{x:0,y:0,z:0},normal:{x:0,y:1,z:0},barrel:0});return true;
 }
 function trace(room,o,d,range,owner,r=0){let distance=map.cast(o,d,range,r).distance,victim=null;for(const p of room.players.values()){if(p===owner||p.hp<=0)continue;const hit=tankHit(o,d,p,r);if(hit<distance){distance=hit;victim=p;}}return {distance,victim,point:V.add(o,V.mul(d,distance)),impact:distance<range};}
 function damage(room,p,owner,amount,dir){if(room.warming||room.finished||p.hp<=0||modules.active(p,2,room.elapsed)||(room.solo!==undefined||room.teamBattle)&&p.team===owner.team||p.protectedUntil>room.elapsed)return;amount*=modules.reduction(p,room.elapsed);p.lastHit=room.elapsed;const before=p.hp,absorbed=Math.min(p.shield,amount);p.shield-=absorbed;p.hp=Math.max(0,p.hp-amount+absorbed);progression.track(room,p,owner,before-p.hp);const strength=weaponBase(owner.gun)==='Railgun'?2.5:weaponBase(owner.gun)==='Smoky'?1.4:.15;p.impact=V.add(p.impact,V.mul(V.unit({x:dir.x,y:0,z:dir.z}),strength/p.mass));if(V.length(p.impact)>3)p.impact=V.mul(V.unit(p.impact),3);if(p.hp===0){p.charge=0;p.charging=false;p.deaths++;p.respawn=room.solo>=5?5:3;p.fire=false;p.speed=0;owner.kills++;if(room.solo===5||room.teamBattle&&room.mode!=='points')room.scores[owner.team]++;}}
 function rotate(v,angle){return {x:v.x*Math.cos(angle)+v.z*Math.sin(angle),y:v.y,z:-v.x*Math.sin(angle)+v.z*Math.cos(angle)};}
 function muzzle(p){const layout=layouts.get(p.hull+'|'+p.gun),pivot=V.add(p,rotate(layout.pivot,p.yaw));let offset=rotate(layout.muzzle,p.aim);const side=weaponBase(p.gun)==='Twins'?(p.barrel++%2===0?-1:1):0;
  if(side)offset=V.add(offset,rotate({x:side*.22,y:0,z:0},p.aim));
  return {pivot,origin:V.add(pivot,offset),side};}
 function fire(room,p){
  p.shotsFired=(p.shotsFired||0)+1;
  if(p.moduleEnds)p.moduleEnds[1]=0;
  const w=weapons.get(p.gun),d={x:Math.sin(p.aim)*Math.cos(p.pitch),y:Math.sin(p.pitch),z:Math.cos(p.aim)*Math.cos(p.pitch)},m=muzzle(p),barrel=V.sub(m.origin,m.pivot),barrelLength=V.length(barrel),barrelHit=map.cast(m.pivot,V.unit(barrel),barrelLength);
  p.reloadDuration=p.cooldown=Math.max(.1,w.reload*modules.reload(p,room.elapsed)-(weaponBase(p.gun)==='Railgun'?rules.railCharge:0));p.charge=0;p.charging=false;
  if(barrelHit.distance<barrelLength){room.shots.push({id:p.id,gun:p.gun,side:m.side,a:m.pivot,b:V.add(m.pivot,V.mul(V.unit(barrel),barrelHit.distance)),impact:true});return;}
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
 function tick(room,dt,now){
  if(room.finished)return;
  if(!room.started){
   if(room.practice)room.started=true;
   else if(room.solo===undefined){warmup(room,dt);if(room.started)return;}
   else return;
  }
  if(room.started)room.elapsed+=dt;
  if(room.elapsed>=(room.limit||180)){room.finished=true;room.projectiles.length=0;return;}
  const players=[...room.players.values()];
  for(const p of players){
   if(p.hp<=0){if(room.solo!==undefined&&room.solo!==5&&room.solo!==6&&room.solo!==7)continue;p.respawn-=dt;if(p.respawn<=0&&spawn(p,room)){if(room.solo>=5||room.teamBattle){p.protectedUntil=room.elapsed+2;if(p.bot)require('./solo.cjs').tune(p,room.difficulty);}}continue;}
   if(developer.step(p,map,dt))continue;
   if(now-p.lastInput>500){p.drive=p.turn=0;p.fire=false;}
   p.aim=wrap(p.aim+clamp(wrap(p.desiredAim-p.aim),-rules.turretSpeed*rad*dt,rules.turretSpeed*rad*dt));
   const normal=map.support(p,p.yaw);p.normal=V.unit(V.add(V.mul(p.normal,Math.exp(-8*dt)),V.mul(normal,1-Math.exp(-8*dt))));
   const grip=clamp(p.normal.y,.65,1),slope=Math.sin(p.yaw)*p.normal.x+Math.cos(p.yaw)*p.normal.z,slopeFactor=clamp(1+slope*Math.sign(p.drive)*.65,.65,1.12),target=p.drive*p.maxSpeed*(p.drive<0?rules.reverse:1)*slopeFactor*(modules.active(p,5,room.elapsed)?1+.4*modules.power(p,5):1)*(p.slowUntil>room.elapsed?.4:1);
   const braking=p.drive!==0&&Math.sign(p.drive)!==Math.sign(p.speed)&&Math.abs(p.speed)>.1;
   p.speed=approach(p.speed,target,dt*(braking?rules.braking:p.drive===0?rules.coasting:rules.acceleration)*grip/Math.sqrt(p.mass));
   const steer=(rules.turnSlow+(rules.turnFast-rules.turnSlow)*clamp(Math.abs(p.speed)/p.maxSpeed,0,1))/Math.sqrt(p.mass);
   p.turnSpeed=approach(p.turnSpeed,p.turn*steer,dt*(p.turn===0?rules.turnBraking:rules.turnAcceleration)*grip/Math.sqrt(p.mass));p.yaw=wrap(p.yaw+p.turnSpeed*rad*dt);
   if(V.length(p.impact)>.001){
    const speed=V.length(p.impact),step=Math.min(dt,speed/6),travel=step*(1-3*step/speed);
    Object.assign(p,map.move(p,p.impact.x*travel,p.impact.z*travel));p.impact=V.mul(V.unit(p.impact),Math.max(0,V.length(p.impact)-6*dt));}
   const next=map.move(p,Math.sin(p.yaw)*p.speed*dt,Math.cos(p.yaw)*p.speed*dt);
   if(players.some(o=>o!==p&&o.hp>0&&Math.hypot(next.x-o.x,next.z-o.z)<Math.hypot(p.x-o.x,p.z-o.z)&&contact({...next,yaw:p.yaw},o)))p.speed=0;
   else{if(Math.hypot(next.x-p.x,next.z-p.z)<.0001)p.speed=0;Object.assign(p,next);}
   if(room.elapsed-p.lastHit>rules.shieldDelay)p.shield=Math.min(p.maxShield,p.shield+p.maxShield*rules.shieldRate*dt);
   p.cooldown-=dt;
   if(!p.fire||p.empUntil>room.elapsed){p.charge=0;p.charging=false;}
   if(p.fire&&!(p.empUntil>room.elapsed)&&p.cooldown<=0&&Math.abs(wrap(p.desiredAim-p.aim))<=12*rad){
    if(weaponBase(p.gun)==='Railgun'){if(!p.charging){p.charging=true;p.charge=0;}else p.charge+=dt;if(p.charge+1e-8<rules.railCharge)continue;}
    fire(room,p);
   }
  }
  abilities.tick(room,dt);
  for(let a=0;a<players.length;a++)for(let b=a+1;b<players.length;b++){const p=players[a],q=players[b];if(p.hp<=0||q.hp<=0||p.jump||q.jump)continue;const delta=contact(p,q);if(!delta)continue;const step=V.mul(delta,Math.min(1,dt*6)),weight=q.mass/(p.mass+q.mass);Object.assign(p,map.move(p,step.x*weight,step.z*weight));Object.assign(q,map.move(q,-step.x*(1-weight),-step.z*(1-weight)));}
  for(let i=room.projectiles.length-1;i>=0;i--){const bolt=room.projectiles[i],distance=Math.min(bolt.remaining,rules.projectileSpeed*dt),hit=trace(room,bolt.position,bolt.direction,distance,bolt.owner,rules.projectileRadius);if(hit.impact){if(hit.victim)damage(room,hit.victim,bolt.owner,bolt.damage??weapons.get('Twins').damage,bolt.direction);room.shots.push({id:bolt.owner.id,gun:'Twins',a:bolt.position,b:hit.point,impact:true,impactOnly:true});room.projectiles.splice(i,1);}else{bolt.position=hit.point;bolt.remaining-=distance;if(bolt.remaining<=0)room.projectiles.splice(i,1);}}
 }
 function packet(room,viewer){
  let obstructed=false;
  if(viewer&&viewer.hp>0&&!viewer.bot){
   const barrel=viewer.barrel;
   const m=muzzle(viewer),v=V.sub(m.origin,m.pivot),length=V.length(v);
   viewer.barrel=barrel;
   obstructed=length>.001&&map.cast(m.pivot,V.unit(v),length).distance<length;
  }
  return {obstructed,drill:!!room.drill,coverStage:room.training?.firingPosition?2:room.training?.cover?1:0,warming:!!room.warming,countdown:Math.max(0,Math.ceil((room.countdown||0)-1e-7)),progress:progression.packet(room,viewer),trainingStep:room.training?.step??-1,reward:room.rewardResults?.get(viewer?.id),type:'state',protocol:2,teamBattle:!!room.teamBattle,closed:!!room.closed,mercy:room.mercyAt?Math.max(0,Math.ceil(room.mercyAt-room.elapsed)):0,drops:require('./supply-drops.cjs').packet(room),lastDrop:viewer?.lastDrop,map:room.map,started:room.started,finished:room.finished,remaining:Math.max(0,(room.limit||180)-room.elapsed),solo:room.solo!==undefined,contract:room.contract,victory:!!room.victory,award:viewer?.award||room.award||0,wave:room.wave||1,hold:room.hold||0,objective:room.objective,points:room.points,scores:room.scores,draw:!!room.draw,devices:(room.devices||[]).map(d=>({id:d.id,kind:d.kind,x:d.x,y:d.y,z:d.z})),players:[...room.players.values()].filter(p=>!viewer||p===viewer||!modules.active(p,1,room.elapsed)||modules.active(viewer,9,room.elapsed)).map(p=>({...Object.fromEntries(['id','name','hull','gun','team','x','y','z','yaw','aim','pitch','hp','maxHP','shield','maxShield','maxSpeed','speed','kills','assists','captures','deaths','respawn','charge','warp'].map(k=>[k,p[k]])),protection:p.hp>0?Math.max(0,(p.protectedUntil||0)-room.elapsed):0,reloadProgress:p===viewer?clamp(1-p.cooldown/(p.reloadDuration||1),0,1):undefined,moduleSlots:p===viewer?p.moduleSlots:undefined,moduleCooldowns:p===viewer?p.moduleSlots?.slice(0,4).map(id=>Math.max(0,(p.moduleReady?.[id]||0)-room.elapsed)):undefined,moduleActive:p===viewer?p.moduleSlots?.slice(0,4).map(id=>Math.max(0,(p.moduleEnds?.[id]||0)-room.elapsed)):undefined})),shots:room.shots,projectiles:room.projectiles.map(b=>({id:b.id,position:b.position}))};}
 return {captureSites:name=>points.captureSites(map,name),visiblePoint,spawn,tick,packet,trace,damage,hulls,weapons,muzzleHeight:p=>{const l=layouts.get(p.hull+'|'+p.gun);return p.y+l.pivot.y+l.muzzle.y;},activate:abilities.activate};
}
module.exports={createSimulation,contact,tankHit,wrap,clamp};
