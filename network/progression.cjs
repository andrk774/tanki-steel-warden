'use strict';
// Career XP never replaces the matchmaking rating or equipment levels.
const titles = [
 ['Курсант','Cadet'],['Рядовой','Private'],['Ефрейтор','Corporal'],
 ['Сержант','Sergeant'],['Старшина','Sergeant Major'],['Прапорщик','Ensign'],
 ['Лейтенант','Lieutenant'],['Капитан','Captain'],['Майор','Major'],
 ['Подполковник','Lt. Colonel'],['Полковник','Colonel'],['Комбриг','Brigadier'],
 ['Генерал','General'],['Маршал','Marshal'],['Командор','Commander'],
 ['Авангард','Vanguard'],['Хранитель','Guardian'],['Ветеран','Veteran'],
 ['Чемпион','Champion'],['Стальной страж','Steel Warden']
];
function threshold(index){return 100*index+25*index*(index-1)/2;}
function rank(xp=0){
 const total=Number.isSafeInteger(xp)&&xp>0?xp:0;
 let index=0;
 while(index+1<titles.length && total>=threshold(index+1))index++;
 const [ru,en]=titles[index];
 return {level:index+1,ru,en,xp:total,start:threshold(index),next:index+1<titles.length?threshold(index+1):0};
}
function award(room,p,amount,category){
 if(!room.started||room.finished||room.closed||room.practice||room.solo===7||p.bot||!p.accountId)return;
 p[category]=(p[category]||0)+amount;
 p.matchXP=(p.matchXP||0)+amount;
}
function track(room,victim,attacker,lost){
 if(!(lost>0)||attacker===victim)return;
 const ledger=victim.contributions??=new Map();
 ledger.set(attacker.id,(ledger.get(attacker.id)||0)+lost);
 if(victim.hp>0)return;
 award(room,attacker,10,'killXP');
 for(const [id,hp] of ledger){
  const p=room.players.get(id);
  if(!p||p===attacker)continue;
  p.assists=(p.assists||0)+1;
  if(room.front)(p.roleEvents??={}).assist??={at:room.elapsed,id:'help-'+victim.id+'-'+room.elapsed};
  award(room,p,Math.min(7,Math.ceil(7*hp/victim.maxHP)),'assistXP');
 }
 ledger.clear();
}
function settle(p,result){
 const earned=result.matchXP||0;
 result.startXP=p.xp||0;
 p.xp=result.startXP+earned;
 result.xpAward=earned;
 p.assists=(p.assists||0)+(result.assists||0);
 p.captures=(p.captures||0)+(result.captures||0);
}
function packet(room,p){
 if(!p?.accountId||p.bot)return;
 const awarded=p.xpAward||0, earned=p.matchXP||0;
 return {...rank((p.startXP||0)+(room.finished?awarded:earned)),earned,awarded,captures:p.captures||0,
  killXP:p.killXP||0,assistXP:p.assistXP||0,pointXP:p.pointXP||0};
}
module.exports={rank,award,track,settle,packet};
