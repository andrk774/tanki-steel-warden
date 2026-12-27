'use strict';
const {randomUUID}=require('node:crypto');
const points=require('./control-points.cjs');
function canRepeat(room){
 return room.finished&&room.rewardSettled&&!room.practice&&room.solo===undefined&&room.players.size>=2&&
  room.players.size===room.finalSize&&[...room.players.values()].every(p=>!p.bot&&!p.disconnectedUntil&&p.ws.readyState===1);
}
function vote(room,p,context){
 if(!canRepeat(room))return;
 p.repeat=true;
 if(![...room.players.values()].every(t=>t.repeat))return;
 // Keep socket and player references stable. Build the entire next round before switching.
 const next={id:randomUUID(),map:room.map,mode:room.mode,climate:room.climate,league:room.league,closed:room.closed,
  teamBattle:room.teamBattle,players:new Map(),observers:room.observers,seats:new Map(),reservations:new Map(),
  elapsed:0,scores:[0,0],started:false,finished:false,shots:[],projectiles:[]};
 for(const prev of room.players.values()){
  const tank={};
  for(const k of ['id','accountId','ws','name','avatar','league','hull','gun','livery','hullLevel','gunLevel','team','moduleSlots','moduleLevels','lastInput'])tank[k]=prev[k];
  Object.assign(tank,{activeSeconds:0,matchXP:0,startXP:prev.ws.account?.xp||0,kills:0,assists:0,deaths:0,captures:0,warp:prev.warp});
  if(!context.sim.spawn(tank,next))return;
  next.players.set(tank.id,tank);
 }
 if(next.mode==='points')points.install(next,context.data,context.sim);
 for(const tank of room.players.values()){
  const fresh=next.players.get(tank.id);
  for(const k of Object.keys(tank))delete tank[k];
  next.players.set(fresh.id,Object.assign(tank,fresh));
 }
 for(const k of Object.keys(room))delete room[k];
 Object.assign(room,next);
}
function finish(room){
 if(room.finalSize!==undefined)return;
 room.finalSize=room.players.size;
 if(room.solo!==undefined)return;
 if(room.teamBattle)room.draw=room.scores[0]===room.scores[1];
 else{
  const best=Math.max(...[...room.players.values()].map(p=>p.kills));
  room.draw=[...room.players.values()].filter(p=>p.kills===best).length>1;
 }
}
module.exports={vote,canRepeat,finish};
