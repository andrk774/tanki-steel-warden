'use strict';
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
function checkpoint(room,p,step){
  room.training={step,x:p.x,z:p.z,aim:p.aim,shots:p.shotsFired||0,modules:p.moduleActivations||0};
}
function install(room,p){room.started=true;room.limit=600;room.difficulty=0;p.team=0;checkpoint(room,p,0);}
function advance(room,p){
  if(room.finished||!p||!room.training)return;
  const t=room.training;
  const done=t.step===0?Math.hypot(p.x-t.x,p.z-t.z)>=8:
    t.step===1?Math.abs(angle(p.aim-t.aim))>=Math.PI/4:
    t.step===2?(p.shotsFired||0)>t.shots:
    t.step===3?(p.moduleActivations||0)>t.modules:false;
  if(!done)return;
  checkpoint(room,p,t.step+1);
  if(room.training.step===4){room.finished=true;room.victory=true;room.projectiles.length=0;}
}
module.exports={install,advance};
