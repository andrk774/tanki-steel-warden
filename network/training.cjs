'use strict';
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
function checkpoint(room,p,step){
  room.training={step,x:p.x,z:p.z,aim:p.aim,shots:p.shotsFired||0,modules:p.moduleActivations||0};
}
function install(room,p){room.started=true;room.limit=600;room.difficulty=0;p.team=0;checkpoint(room,p,0);}
// The main lane is under simulated fire. The longer flank approaches the
// same flag bearer from the side. Keep the geometry in sync with BattleFlanks.
function fork(p,map){
 if(!map?.move)return;
 const leg=(start,end)=>{
   const n=Math.ceil(Math.hypot(end.x-start.x,end.z-start.z));
   const x=(end.x-start.x)/n,z=(end.z-start.z)/n;
   let at=start;
   for(let i=0;i<n;i++){
     const next=map.move(at,x,z,false);
     if(!next||Math.hypot(next.x-at.x-x,next.z-at.z-z)>.05)return;
     at=next;
   }
   return {x:at.x,y:at.y,z:at.z};
 };
 const origin={x:p.x,y:p.y,z:p.z};
 for(const n of [9,6]){
  for(const turn of [0,1,-1,2,-2,3,-3,4]){
   const heading=p.yaw+turn*Math.PI/4;
   const x=Math.sin(heading),z=Math.cos(heading);
   const offset=(ahead,across)=>({x:p.x+ahead*x+across*z,z:p.z+ahead*z-across*x});
   const gate=leg(p,offset(n,0)),fire=gate&&leg(gate,offset(n*2,0));
   if(!fire)continue;
   for(const side of [-1,1]){
    const bend=leg(p,offset(n*.5,side*n*1.35));
    const ring=bend&&leg(bend,offset(n*2,side*4.5));
    const carrier=ring&&leg(fire,offset(n*2,side*2.25));
    const other=carrier&&leg(ring,carrier);
    if(!other||Math.abs(other.y-carrier.y)>1)continue;
    return [{gate,ring:fire,origin,fire,carrier,side:false},
     {gate:bend,ring,origin,fire,carrier,side:true}];
   }
  }
 }
}
// Score only the time spent in the gun's visible corridor. There is no
// projectile or damage. A hill or wall can break line of sight.
function exposed(p,path,map){
 const {origin,fire}=path,dx=fire.x-origin.x,dz=fire.z-origin.z;
 const len=Math.hypot(dx,dz),x=p.x-origin.x,z=p.z-origin.z;
 const along=(x*dx+z*dz)/len;
 if(along<0||along>len+3||(!path.side&&Math.abs(x*dz-z*dx)>3*len))return false;
 // The house markers in BattleFlanks also screen the side lane here.
 if(path.side){
  const vx=p.x-fire.x,vz=p.z-fire.z;
  for(let k=0;k<2;k++){
   const hx=(path.gate.x-fire.x)*.5-k*3.6*dx/len;
   const hz=(path.gate.z-fire.z)*.5-k*3.6*dz/len;
   const t=(hx*vx+hz*vz)/Math.max(.001,vx*vx+vz*vz);
   if(t>0&&t<1&&Math.hypot(hx-t*vx,hz-t*vz)<1.5)return false;
  }
 }
 const d={x:p.x-fire.x,y:p.y-fire.y,z:p.z-fire.z};
 const range=Math.hypot(d.x,d.y,d.z);
 return range<.01||!map?.wallDistance||map.wallDistance(
   {x:fire.x,y:fire.y+1,z:fire.z},
   {x:d.x/range,y:d.y/range,z:d.z/range},range)>=range;
}
function advance(room,p,map){
  if(room.finished||!p||!room.training)return;
  const t=room.training;
  if(room.drill&&t.step===5){
    const inside=q=>Math.abs(p.y-q.y)<2&&Math.hypot(p.x-q.x,p.z-q.z)<=3;
    const path=t.flanks[0],result=t.flankResult,now=room.elapsed||0;
    if(!t.moving&&Math.hypot(p.x-path.origin.x,p.z-path.origin.z)>.5)t.moving=true;
    const dt=t.moving?Math.max(0,now-t.last):0;
    t.last=now;
    result.seconds+=dt;
    result.visible=t.moving&&exposed(p,path,map);
    if(result.visible)result.exposed+=dt;
    if(result.returning){
      result.back+=dt;
      const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
      const u=Math.min(result.meet,6*result.back/Math.max(.1,dist(path.origin,path.gate)));
      const {x,y,z}=path.origin;
      result.sentry={x:x+(path.gate.x-x)*u,y:y+(path.gate.y-y)*u,z:z+(path.gate.z-z)*u};
      if(!result.passed&&inside(path.gate))result.passed=true;
      if(dist(p,result.sentry)<2.5)result.tagged=true;
      if(result.passed&&inside(path.origin)){
        room.drill=false;checkpoint(room,p,room.returnStep);
        result.done=true;room.training.flankResult=result;
      }
      return;
    }
    if(t.flanks.length===2){
      const chosen=t.flanks.find(path=>inside(path.gate));
      if(chosen){t.flanks=[chosen];result.side=chosen.side;}
    }else if(inside(path.ring)){
      if(t.returnTrip){
        const metres=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
        const reach=metres(path.origin,path.gate)/6;
        const runner=metres(path.ring,path.gate)/Math.max(1,p.maxSpeed||8);
        Object.assign(result,{returning:true,back:0,meet:reach<=runner?1:.58,sentry:path.origin,tagged:false,passed:false});
        return;
      }
      room.drill=false;
      checkpoint(room,p,room.returnStep);
      result.done=true;
      room.training.flankResult=result;
    }
    return;
  }
  if(t.step===4&&!t.cover){
    t.shots=p.shotsFired||0;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      if(map.wallDistance({x:p.x,y:p.y+1,z:p.z},{x:Math.sin(a),y:0,z:Math.cos(a)},5)<5){
        t.cover={x:p.x,z:p.z};break;
      }
    }
    return;
  }
  if(t.step===4&&(p.shotsFired||0)>t.shots&&!t.firingPosition){
    t.shots=p.shotsFired;
    if(Math.hypot(p.x-t.cover.x,p.z-t.cover.z)>=3)t.firingPosition={x:p.x,z:p.z};
  }
  const done=t.step===0?Math.hypot(p.x-t.x,p.z-t.z)>=8:
    t.step===1?Math.abs(angle(p.aim-t.aim))>=Math.PI/4:
    t.step===2?(p.shotsFired||0)>t.shots:
    t.step===3?(p.moduleActivations||0)>t.modules:
    t.step===4&&t.firingPosition&&Math.hypot(p.x-t.firingPosition.x,p.z-t.firingPosition.z)>=8;
  if(!done)return;
  if(room.drill){room.drill=false;checkpoint(room,p,room.returnStep);return;}
  checkpoint(room,p,t.step+1);
  if(room.training.step===4){room.finished=true;room.victory=true;room.projectiles.length=0;}
}
module.exports={install,advance};

// A drill cannot advance the mandatory training checkpoints.
function repeat(room,p,step,map,returnTrip=false){
 if(step===-1&&room.drill&&!room.finished){
   room.drill=false;checkpoint(room,p,room.returnStep);return;
 }
 if(room.finished||room.drill||!Number.isInteger(step)||step<0||step>5)return;
 if(step===5){
   if(room.map!=='SandboxBattle'||room.training.step!==3)return;
   const flanks=fork(p,map);
   if(!flanks)return;
   room.returnStep=3;
   room.drill=true;
   checkpoint(room,p,5);
   room.training.flanks=flanks;
   room.training.returnTrip=returnTrip;
   room.training.last=room.elapsed||0;
   room.training.flankResult={seconds:0,exposed:0,side:false,visible:false,done:false};
   return;
 }
 if(step>room.training.step&&step!==4)return;
 room.returnStep=room.training.step;
 room.drill=true;
 checkpoint(room,p,step);
 if(step===3)p.moduleReady=Array(17).fill(0);
}
module.exports.repeat=repeat;
