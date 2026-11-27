'use strict';
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function install(room,sim,data,difficulty){
 room.started=true;room.wave=1;room.hold=0;room.difficulty=difficulty;room.limit=300;
 const human=[...room.players.values()].find(p=>!p.bot);human.team=0;room.objective={x:human.x,y:human.y,z:human.z};room.scores=[0,0];
 if(room.solo===6){room.points=[room.objective];while(room.points.length<3){const best=data.spawns.reduce((best,p)=>Math.min(...room.points.map(q=>Math.hypot(p.x-q.x,p.z-q.z)))>Math.min(...room.points.map(q=>Math.hypot(best.x-q.x,best.z-q.z)))?p:best,data.spawns[0]);room.points.push(best);}room.points=room.points.map(p=>({p:{x:p.x,y:p.y,z:p.z},control:0,owner:-1}));}
 for(let i=0;i<(room.solo>=5?5:3);i++){
  const p={id:'bot-'+i+'-'+room.id,bot:true,hull:['Hunter','Viking','Titan'][i%3],gun:['Smoky','Twins','Railgun'][i%3],kills:0,deaths:0,lastInput:0,hp:0,ws:{readyState:3},moduleSlots:[],moduleLevels:[],botIndex:i};
  p.team=i<3?1:0;
  if(!sim.spawn(p,room))throw Error('No free solo spawn');room.players.set(p.id,p);tune(p,difficulty);
 }
}
function tune(p,difficulty){p.hp=p.maxHP=(140+p.botIndex*25)*[.8,1,1.2][difficulty];p.shield=p.maxShield=0;p.maxSpeed=5.5;p.botDamage=[.65,.85,1][difficulty];}
function steer(room,map,now,sim){
 const human=[...room.players.values()].find(p=>!p.bot);if(!human)return;
 for(const bot of room.players.values())if(bot.bot&&bot.hp>0){
  const enemies=[...room.players.values()].filter(p=>p.team!==bot.team&&p.hp>0&&!(p.moduleEnds?.[1]>room.elapsed));
  const target=enemies.sort((a,b)=>Math.hypot(a.x-bot.x,a.z-bot.z)-Math.hypot(b.x-bot.x,b.z-bot.z))[0]||human;
  const dx=target.x-bot.x,dz=target.z-bot.z,d=Math.hypot(dx,dz)||1;
  bot.lastInput=now;bot.desiredAim=Math.atan2(dx,dz);bot.pitch=Math.atan2(target.y+1.1-(sim?sim.muzzleHeight(bot):bot.y+2.4),Math.max(1,d-3));
  const visible=map.cast({x:bot.x,y:bot.y+1.2,z:bot.z},{x:dx/d,y:(target.y-bot.y)/d,z:dz/d},d).distance>=d-3;
  bot.fire=enemies.length>0&&target.hp>0&&target.team!==bot.team&&visible&&d<95&&Math.abs(wrap(bot.aim-bot.desiredAim))<.15;
  const goal=room.solo===6?room.points[bot.botIndex%3].p:target;
  if((room.solo===6?Math.hypot(goal.x-bot.x,goal.z-bot.z)<6:visible&&d<24)){bot.drive=0;bot.turn=0;continue;}
  // Local obstacle avoidance: compare traversable headings toward the target.
  const desired=Math.atan2(goal.x-bot.x,goal.z-bot.z);let best=-Infinity,heading=desired;
  for(const offset of [0,.55,-.55,1.1,-1.1,1.8,-1.8,Math.PI]){
   const angle=desired+offset,n=map.move(bot,Math.sin(angle)*5,Math.cos(angle)*5),travel=Math.hypot(n.x-bot.x,n.z-bot.z);
   const score=-Math.hypot(goal.x-n.x,goal.z-n.z)+(travel<2?-20:0)+.1*travel;
   if(score>best){best=score;heading=angle;}
  }
  const error=wrap(heading-bot.yaw);bot.turn=Math.max(-1,Math.min(1,error*2));bot.drive=Math.abs(error)<1.1?1:0;
 }
}
function finish(room,victory){room.finished=true;room.victory=victory;room.projectiles.length=0;}
function advance(room,sim,dt){
 if(room.solo>=5){
  if(!room.finished&&room.solo===6)for(const point of room.points){
   const inside=[...room.players.values()].filter(p=>p.hp>0&&Math.hypot(p.x-point.p.x,p.z-point.p.z)<8),a=inside.some(p=>p.team===0),b=inside.some(p=>p.team===1);
   if(a!==b){point.control=Math.max(-1,Math.min(1,point.control+(a?1:-1)*dt/8));if(point.control>=1)point.owner=0;else if(point.control<=-1)point.owner=1;else if(point.owner===0&&point.control<=0||point.owner===1&&point.control>=0)point.owner=-1;}
   if(!(a&&b)&&point.owner>=0)room.scores[point.owner]=Math.min(100,room.scores[point.owner]+dt);
  }
  if(room.finished||room.scores.some(s=>s>=(room.solo===5?10:100))){room.draw=Math.floor(room.scores[0])===Math.floor(room.scores[1]);finish(room,!room.draw&&room.scores[0]>room.scores[1]);}return;
 }
 if(room.finished)return;const human=[...room.players.values()].find(p=>!p.bot);if(!human)return;
 if(human.hp<=0){finish(room,false);return;}
 const bots=[...room.players.values()].filter(p=>p.bot),alive=bots.filter(p=>p.hp>0);
 if(room.solo===2){
  const near=p=>Math.hypot(p.x-room.objective.x,p.z-room.objective.z)<18;
  if(near(human)&&!alive.some(near))room.hold+=dt;
  if(room.hold>=90){finish(room,true);return;}
 }
 if(!alive.length){
  if(room.solo===0||room.solo===1&&room.wave>=3){finish(room,true);return;}
  room.nextWave??=room.elapsed+5;
  if(room.elapsed>=room.nextWave){room.wave++;for(const bot of bots){if(sim.spawn(bot,room))tune(bot,room.difficulty);}human.hp=Math.min(human.maxHP,human.hp+human.maxHP*.25);human.shield=human.maxShield;room.nextWave=null;}
 }
}
module.exports={install,steer,advance,tune};
