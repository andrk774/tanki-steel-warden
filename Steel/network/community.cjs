'use strict';
const {participant}=require('./matchmaking.cjs');
function channel(db,lobby,rooms,p,m){
 const kind=m.channel??'public';
 if(kind==='public'||kind==='help')return kind;
 if(kind==='direct'){
  const q=db.players.find(x=>x.username&&x.username===String(m.username||'').toLowerCase());
  if(q&&p.friends?.includes(q.id)&&q.friends?.includes(p.id))return 'dm:'+ [q.id,p.id].sort().join(':');
 }
 if(kind==='party'&&lobby.idOf(p))return 'group:'+lobby.idOf(p);
 const battle=participant(rooms,p.id);
 if(battle&&!battle.player.disconnectedUntil&&battle.room.solo===undefined){
  if(kind==='battle')return 'battle:'+battle.room.id;
  if(kind==='team'&&battle.room.teamBattle)return 'team:'+battle.room.id+':'+battle.player.team;
 }
 throw Error('Канал недоступен');
}
function month(time=Date.now()){return new Date(time).toISOString().slice(0,7);}
function quest(db,p){
 const key=month();
 const current=db.community?.month===key?db.community:{month:key,progress:0};
 return {month:key,progress:current.progress,goal:20,contributed:p.contribution===key,claimed:p.questReward===key,
  festive:[1,9,12].includes(new Date().getUTCMonth()+1)};
}
function contribute(db,p){
 const key=month();
 if(db.community?.month!==key)db.community={month:key,progress:0};
 db.community.progress++;p.contribution=key;
}
function claim(db,p){
 const q=quest(db,p);
 if(!q.contributed||q.claimed||q.progress<q.goal||p.containers.paint>=1000000)throw Error('Награда недоступна');
 p.questReward=q.month;p.containers.paint=Math.min(1000000,p.containers.paint+(q.festive?2:1));p.revision++;
}
function presence(p,now=Date.now()){
 const t=p.activity??={seconds:0,first:now,days:1};
 if(t.last&&now>t.last&&now-t.last<=15000)t.seconds+=(now-t.last)/1000;
 if(t.last&&new Date(t.last).toISOString().slice(0,10)!==new Date(now).toISOString().slice(0,10))t.days++;
 t.last=now;
}
function metrics(db){
 const users=db.players.filter(p=>p.activity);
 const paints=new Map();
 for(const p of db.players){
  for(const key of p.inventory||[])if(key.startsWith('paint:')){
   const name=key.slice(6);
   if(!paints.has(name))paints.set(name,{name,owned:0,equipped:0});
   const row=paints.get(name);row.owned++;if(p.loadout?.paint===name)row.equipped++;
  }
 }
 return {observed:users.length,returned:users.filter(p=>p.activity.days>1).length,
  minutes:Math.round(users.reduce((s,p)=>s+p.activity.seconds,0)/60),
  paints:[...paints.values()].sort((a,b)=>b.equipped-a.equipped||b.owned-a.owned)};
}
module.exports={channel,quest,contribute,claim,presence,metrics};
