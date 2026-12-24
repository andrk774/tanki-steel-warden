'use strict';
const crypto=require('node:crypto');
const REWARD=Object.freeze({inviter:2000,newcomer:1000});
const MAX_BALANCE=2000000000;
function codeFor(player,players){
 if(!player.referralCode){
  do{player.referralCode=crypto.randomBytes(8).toString('hex').toUpperCase();}
  while(players.some(p=>p!==player&&p.referralCode===player.referralCode));
 }
 return player.referralCode;
}
function resolve(value,players){
 if(value===undefined||value==='')return null;
 if(typeof value!=='string'||! /^[A-Fa-f0-9]{16}$/.test(value))throw Error('Неверный код приглашения');
 const inviter=players.find(p=>p.username&&p.referralCode===value.toUpperCase()&&!(p.bannedUntil>Date.now()));
 if(!inviter)throw Error('Неверный код приглашения');
 return inviter;
}
function attach(player,inviter){
 if(!inviter)return;
 if(player.id===inviter.id||player.referral)throw Error('Приглашение уже использовано');
 player.referral={inviterId:inviter.id,joinedAt:new Date().toISOString(),rewardedAt:null};
}
function overview(player,players){
 const invited=players.filter(p=>p.referral?.inviterId===player.id);
 return {code:codeFor(player,players),reward:REWARD,invited:invited.length,
  rewarded:invited.filter(p=>p.referral.rewardedAt).length,
  earned:invited.reduce((n,p)=>n+(p.referral.inviterAward||0),0),
  ownStatus:player.referral?(player.referral.rewardedAt?'rewarded':'pending'):null,
  invitations:invited.map(p=>({name:p.name,joinedAt:p.referral.joinedAt,status:p.referral.rewardedAt?'rewarded':'pending'}))};
}
// Called only from server-verified match settlement; no public claim endpoint.
function settle(player,players,room,event){
 const r=player.referral;
 if(!r||r.rewardedAt||room.practice||room.closed||!room.finished||room.elapsed<180||player.bannedUntil>Date.now())return false;
 const eligible=[...room.players.values()].filter(p=>p.accountId&&p.activeSeconds>=60);
 if(!eligible.some(p=>p.accountId===player.id)||new Set(eligible.map(p=>p.accountId)).size<2)return false;
 const inviter=players.find(p=>p.id===r.inviterId&&p.username);
 if(!inviter||inviter.id===player.id||inviter.bannedUntil>Date.now())return false;
 const inviterAward=Math.min(REWARD.inviter,MAX_BALANCE-inviter.balance);
 const newcomerAward=Math.min(REWARD.newcomer,MAX_BALANCE-player.balance);
 inviter.balance+=inviterAward;player.balance+=newcomerAward;
 inviter.revision++;player.revision++;
 Object.assign(r,{rewardedAt:new Date().toISOString(),match:room.id,inviterAward,newcomerAward});
 event('Реферальная награда',{player:player.id,inviter:inviter.id,match:room.id,inviterAward,newcomerAward});
 return true;
}
module.exports={codeFor,resolve,attach,overview,settle,REWARD};
