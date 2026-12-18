'use strict';
const points=require('./control-points.cjs');
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function contractAt(now=Date.now()){
 const day=Math.floor(now/86400000);
 return {contract:day%2?'armor':'tempo',ends:(day+1)*86400000,bonus:45};
}
function install(room,sim,data,difficulty){
 room.started=true;room.wave=1;room.hold=0;room.difficulty=difficulty;room.limit=room.solo===8?90:room.solo===9?150:300;
 // Keep the same daily contract through midnight and settlement retries.
 if(room.solo===8||room.solo===9)room.contract=contractAt().contract;
 const human=[...room.players.values()].find(p=>!p.bot);human.team=0;room.objective={x:human.x,y:human.y,z:human.z};room.scores=[0,0];
 if(room.solo===6)points.install(room,data,sim);
 for(let i=0;i<(room.solo===5||room.solo===6?5:3);i++){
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
  const detected=enemies.sort((a,b)=>Math.hypot(a.x-bot.x,a.z-bot.z)-Math.hypot(b.x-bot.x,b.z-bot.z))[0];
  if(detected)bot.lastEnemy={x:detected.x,y:detected.y,z:detected.z,until:now+3000};
  const target=detected||(bot.lastEnemy?.until>now?bot.lastEnemy:null);
  if(!target){bot.drive=bot.turn=0;bot.fire=false;continue;}
  const dx=target.x-bot.x,dz=target.z-bot.z,d=Math.hypot(dx,dz)||1;
  bot.lastInput=now;bot.desiredAim=Math.atan2(dx,dz);bot.pitch=Math.atan2(target.y+1.1-(sim?sim.muzzleHeight(bot):bot.y+2.4),Math.max(1,d-3));
  const visible=map.cast({x:bot.x,y:bot.y+1.2,z:bot.z},{x:dx/d,y:(target.y-bot.y)/d,z:dz/d},d).distance>=d-3;
  bot.fire=enemies.length>0&&target.hp>0&&target.team!==bot.team&&visible&&d<95&&Math.abs(wrap(bot.aim-bot.desiredAim))<.15;
  const goal=room.solo===6?room.points[bot.botIndex%3].p:target;
  if((room.solo===6?Math.hypot(goal.x-bot.x,goal.y-bot.y,goal.z-bot.z)<6&&sim.visiblePoint(bot,goal):visible&&d<24)){bot.drive=0;bot.turn=0;continue;}
  if(!bot.stuckSample||now-bot.stuckSample.time>1400){
   const old=bot.stuckSample;
   if(old&&bot.drive>0&&Math.hypot(old.x-bot.x,old.z-bot.z)<.75)bot.reverseUntil=now+850;
   bot.stuckSample={time:now,x:bot.x,z:bot.z};
  }
  if(bot.reverseUntil>now){bot.drive=-1;bot.turn=bot.botIndex%2?-1:1;continue;}
  // Local obstacle avoidance: compare traversable headings toward the target.
  const desired=Math.atan2(goal.x-bot.x,goal.z-bot.z);let best=-Infinity,heading=desired;
  for(const offset of [0,.55,-.55,1.1,-1.1,1.8,-1.8,Math.PI]){
   const angle=desired+offset,n=map.move(bot,Math.sin(angle)*5,Math.cos(angle)*5),travel=Math.hypot(n.x-bot.x,n.z-bot.z);
   const crowd=[...room.players.values()].filter(q=>q!==bot&&q.hp>0&&q.team===bot.team)
    .reduce((cost,q)=>cost+Math.max(0,9-Math.hypot(q.x-n.x,q.z-n.z)),0);
   const score=-2*crowd-Math.hypot(goal.x-n.x,goal.z-n.z)+(travel<2?-20:0)+.1*travel;
   if(score>best){best=score;heading=angle;}
  }
  const error=wrap(heading-bot.yaw);bot.turn=Math.max(-1,Math.min(1,error*2));bot.drive=Math.abs(error)<1.1?1:0;
 }
}
function finish(room,victory){room.finished=true;room.victory=victory;room.projectiles.length=0;}
function advance(room,sim,dt){
 if(room.solo===5||room.solo===6){
  if(room.solo===6){points.advance(room,sim,dt);if(room.finished)points.finalize(room);}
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
  if(room.solo===0||room.solo===8||room.solo===9&&room.wave>=2||room.solo===1&&room.wave>=3){finish(room,true);return;}
  room.nextWave??=room.elapsed+5;
  if(room.elapsed>=room.nextWave){
   for(const bot of bots){
    if(!sim.spawn(bot,room)){
     // Never count a missing reinforcement as a kill or a cleared wave.
     for(const other of bots)other.hp=0;
     room.nextWave=room.elapsed+1;
     return;
    }
    tune(bot,room.difficulty);
   }
   room.wave++;
   if(room.solo!==9){
    human.hp=Math.min(human.maxHP,human.hp+human.maxHP*.25);
    human.shield=human.maxShield;
   }
   room.nextWave=null;
  }
 }
}
module.exports={contractAt,install,steer,advance,tune};
