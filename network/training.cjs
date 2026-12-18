'use strict';
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
function checkpoint(room,p,step){
  room.training={step,x:p.x,z:p.z,aim:p.aim,shots:p.shotsFired||0,modules:p.moduleActivations||0};
}
function install(room,p){room.started=true;room.limit=600;room.difficulty=0;p.team=0;checkpoint(room,p,0);}
function advance(room,p,map){
  if(room.finished||!p||!room.training)return;
  const t=room.training;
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
function repeat(room,p,step){
 if(step===-1&&room.drill&&!room.finished){
   room.drill=false;checkpoint(room,p,room.returnStep);return;
 }
 if(room.finished||room.drill||!Number.isInteger(step)||step<0||step>4||step>room.training.step&&step!==4)return;
 room.returnStep=room.training.step;
 room.drill=true;
 checkpoint(room,p,step);
 if(step===3)p.moduleReady=Array(17).fill(0);
}
module.exports.repeat=repeat;
