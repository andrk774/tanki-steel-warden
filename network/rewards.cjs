'use strict';
const soloBase={0:150,1:350,2:250,5:300,6:300,8:190,9:285};
function hasOpponents(room,eligible){
  return new Set(eligible.map(p=>p.accountId)).size>=2&&(!room.teamBattle||new Set(eligible.map(p=>p.team)).size>=2);
}
function wonMatch(room,player,eligible){
  if(room.draw)return false;
  if(room.teamBattle)return room.scores[player.team]>room.scores[1-player.team];
  return player.kills>0&&player.kills===Math.max(...eligible.map(p=>p.kills));
}
function quote(room,player,profile,eligible=[]){
  const solo=room.solo!==undefined;
  const result={award:0,base:0,bonus:0,multiplier:1,activeSeconds:Math.floor(player.activeSeconds||0),requiredSeconds:solo?30:60,reason:'complete'};
  const no=reason=>({...result,reason});
  if(room.solo===7)return no('training');
  if(room.practice||room.closed)return no('practice');
  if(!profile||profile.bannedUntil>Date.now())return no('unavailable');
  if(!room.finished||!solo&&room.elapsed<180&&!room.early)return no('unfinished');
  if(solo&&!room.victory)return no('victory_required');
  if((player.activeSeconds||0)<result.requiredSeconds)return no('activity_required');
  if(solo){
    if(!Object.hasOwn(soloBase,room.solo)||![0,1,2].includes(room.difficulty))return no('unavailable');
    result.base=Math.floor(soloBase[room.solo]*[.8,1,1.3][room.difficulty]);
    if(room.solo===8||room.solo===9){
      const armor=room.contract==='armor'&&player.maxHP>0&&player.hp>=player.maxHP*.5;
      const tempo=room.contract==='tempo'&&room.elapsed<=room.limit-20;
      if(armor||tempo)result.bonus=45;
    }
  }else{
    if(!hasOpponents(room,eligible))return no('participants_required');
    const won=wonMatch(room,player,eligible);
    result.base=50;result.bonus=Math.min(20,Math.max(0,player.kills))*10+(won?100:0);
    result.multiplier=profile.premiumUntil>Date.now()?2.5:1;
  }
  const total=Math.floor((result.base+result.bonus)*result.multiplier);
  result.award=Math.min(total,Math.max(0,2000000000-profile.balance));
  if(result.award<total)result.reason='balance_cap';
  return result;
}
module.exports={quote,hasOpponents,wonMatch};
