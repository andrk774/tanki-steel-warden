'use strict';
const crypto=require('node:crypto');
const CAPACITY=8,LEASE_MS=120000;
function createLobby(rooms,maps,{clock=Date.now}={}){
 const invitations=new Map();
 const humanPlayers=room=>[...room.players.values()].filter(p=>!p.bot);
 const activeRoom=id=>[...rooms.entries()].find(([,r])=>humanPlayers(r).some(p=>p.accountId===id));
 const reservation=id=>[...rooms.entries()].find(([,r])=>r.reservations?.has(id));
 function cleanup(){
  const now=clock();
  for(const [name,room]of rooms){
   for(const [id,expires]of room.reservations||[])if(expires<=now||room.finished)room.reservations.delete(id);
   if(!room.players.size&&!room.reservations?.size&&!room.seats?.size)rooms.delete(name);
  }
  for(const [id,i] of invitations){
   const room=rooms.get(i.room);
   if(i.expires<=now||!room||!listed(room)||!room.reservations?.has(i.to))invitations.delete(id);
  }
 }
 const listed=r=>!r.teamBattle&&!r.closed&&r.solo===undefined&&!r.practice&&!r.finished&&(!r.started||r.elapsed<150);
 function occupancy(room,except){
  const humans=humanPlayers(room);
  return humans.length+[...(room.reservations||[])].filter(([id])=>id!==except&&!humans.some(p=>p.accountId===id)).length;
 }
 function canJoin(room,id){return occupancy(room,id)<CAPACITY;}
 function release(id){
  for(const room of rooms.values())room.reservations?.delete(id);
  for(const [key,i]of invitations)if(i.to===id)invitations.delete(key);
 }
 function reserve(name,p){
  const room=rooms.get(name);if(!room||!listed(room)||!canJoin(room,p.id))throw Error('room_unavailable');
  const active=activeRoom(p.id);if(active)throw Error('already_in_battle');
  release(p.id);room.reservations??=new Map();const expires=clock()+LEASE_MS;room.reservations.set(p.id,expires);
  return {room:name,map:room.map,expires};
 }
 function quick(p,map){
  if(!maps.has(map))throw Error('unknown_map');
  if(activeRoom(p.id))throw Error('already_in_battle');
  const own=reservation(p.id);if(own&&own[1].map===map&&listed(own[1]))return reserve(own[0],p);
  const candidates=[...rooms].filter(([,r])=>r.map===map&&listed(r)&&canJoin(r,p.id));
  candidates.sort((a,b)=>Number(a[1].started)-Number(b[1].started)||occupancy(b[1])-occupancy(a[1]));
  if(candidates.length)return reserve(candidates[0][0],p);
  if(rooms.size>=64)throw Error('server_busy');
  const name='sw-'+crypto.randomBytes(5).toString('hex');
  rooms.set(name,{id:crypto.randomUUID(),map,players:new Map(),reservations:new Map(),elapsed:0,started:false,finished:false,shots:[],projectiles:[]});
  return reserve(name,p);
 }
 const mutual=(p,q)=>q&&q.id!==p.id&&!(q.bannedUntil>clock())&&(p.friends||[]).includes(q.id)&&(q.friends||[]).includes(p.id);
 function snapshot(p,accounts){
  const own=reservation(p.id);
  return {
   rooms:[...rooms].filter(([,r])=>listed(r)).slice(0,64).map(([name,r])=>({name,map:r.map,players:humanPlayers(r).length,reserved:occupancy(r)-humanPlayers(r).length,capacity:CAPACITY,available:Math.max(0,CAPACITY-occupancy(r,p.id)),started:!!r.started,remaining:Math.max(0,180-r.elapsed)})),
   invitations:[...invitations].filter(([,i])=>i.to===p.id&&mutual(p,accounts.find(q=>q.id===i.from))).map(([id,i])=>({id,from:accounts.find(q=>q.id===i.from).name,room:i.room,map:rooms.get(i.room).map,expires:i.expires})),
   friends:accounts.filter(q=>mutual(p,q)).map(q=>({id:q.id,name:q.name,busy:!!activeRoom(q.id)})),
   reservation:own?{room:own[0],map:own[1].map,expires:own[1].reservations.get(p.id)}:null,
  };
 }
 function handle(p,m,accounts){
  cleanup();let joined;
  switch(m.action||'list'){
   case 'list':break;
   case 'quick':joined=quick(p,m.map);break;
   case 'join':joined=reserve(m.room,p);break;
   case 'leave':release(p.id);break;
   case 'invite':{
    const friend=accounts.find(q=>q.id===m.friendId);if(!mutual(p,friend))throw Error('friend_required');
    if(friend.quietUntil>clock()||activeRoom(friend.id))throw Error('friend_busy');
    let own=activeRoom(p.id)||reservation(p.id);
    if(!own){joined=quick(p,m.map);own=[joined.room,rooms.get(joined.room)];}
    else if(!activeRoom(p.id))joined=reserve(own[0],p);
    const [name,room]=own;if(!listed(room)||!canJoin(room,friend.id))throw Error('room_unavailable');
    if(invitations.size>=2000)throw Error('server_busy');
    // Do not silently replace an invitation or selection that the recipient already holds.
    const previous=reservation(friend.id);if(previous&&previous[0]!==name)throw Error('friend_busy');
    // A manual choice belongs to the guest, even if they decline the invite.
    const pending=[...invitations.values()].find(i=>i.to===friend.id&&i.room===name);
    if(pending&&pending.from!==p.id)throw Error('friend_busy');
    const heldByInvite=!previous||pending?.heldByInvite===true;
    const lease=heldByInvite?reserve(name,friend):{expires:room.reservations.get(friend.id)};
    for(const [id,i]of invitations)if(i.from===p.id&&i.to===friend.id)invitations.delete(id);
    invitations.set(crypto.randomUUID(),{from:p.id,to:friend.id,room:name,heldByInvite,expires:lease.expires});break;
   }
   case 'accept':{
    const invite=invitations.get(m.id);
    if(!invite||invite.to!==p.id||!mutual(p,accounts.find(q=>q.id===invite.from)))throw Error('invitation_expired');
    joined=reserve(invite.room,p);invitations.delete(m.id);break;
   }
   case 'decline':{
    const invite=invitations.get(m.id);if(!invite||invite.to!==p.id)throw Error('invitation_expired');
    if(invite.heldByInvite)rooms.get(invite.room)?.reservations?.delete(p.id);
    invitations.delete(m.id);break;
   }
   default:throw Error('unknown_action');
  }
  return {...snapshot(p,accounts),joined,serverTime:clock()};
 }
 return {handle,cleanup,canJoin,consume(room,id){room.reservations?.delete(id);for(const [key,i]of invitations)if(i.to===id)invitations.delete(key);}};
}
module.exports={createLobby,CAPACITY,LEASE_MS};
