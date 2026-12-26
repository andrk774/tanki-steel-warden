'use strict';
// The rig is part of a match seat, not a permanent change to a pilot's loadout.
const ATLAS=8, TEAM_SIZE=6, WALKER=1, HEAVY=2;
const valid=rig=>rig===WALKER||rig===HEAVY;

function equipBot(bot,team){
 // Keep a mix of classes as people take over available seats.
 const walkers=team.filter(p=>p.rig===WALKER).length;
 bot.rig=2*walkers<=team.length?WALKER:HEAVY;
 bot.name=(bot.rig===WALKER?'Шагоход ':'Тяжёлый ')+bot.botIndex;
}

function spawn(p){
 // Base stats, including upgrades, have just been reset by the simulation.
 if(p.rig===HEAVY){
  p.hp=p.maxHP=Math.round(p.maxHP*1.55);
  p.maxSpeed*=.8;
  p.mass*=1.45;
 }else{
  p.maxSpeed*=1.12;
  p.mass*=.85;
 }
 p.repair=0;
 p.repairSupply=p.maxHP*.25;
}

function drones(room,dt){
 for(const p of room.players.values()){
  p.repair=0;
  if(p.hp<=0||p.hp>=p.maxHP||p.disconnectedUntil||p.falling||p.flight||p.jump||p.flipped||p.carrier||
     p.empUntil>room.elapsed||room.elapsed-p.lastHit<5||p.repairSupply<=0)continue;
  const amount=Math.min(p.maxHP*.02*dt,p.maxHP-p.hp,p.repairSupply);
  p.hp=Math.min(p.maxHP,p.hp+amount);
  p.repairSupply-=amount;
  p.repair=1;
 }
}
module.exports={ATLAS,TEAM_SIZE,WALKER,HEAVY,valid,equipBot,spawn,drones};
