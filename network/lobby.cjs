'use strict';
const crypto=require('node:crypto');
const cup=require("./cup.cjs");
const titans=require('./titans.cjs');
const capacity=r=>r.operation?1:r.front?cup.capacity(r):CAPACITY;
const CAPACITY=8,LEASE_MS=120000;
const variant=r=>r.atlas===titans.ATLAS?{sport:r.sport??0,sector:r.sector??0,...(r.caravan?{caravan:true}:{})}:{};
function validateVariant(m,atlas,sport=m.sport){
 for(const key of ['sport','sector']){
  const id=m[key];
  if(id!==undefined&&(!Number.isInteger(id)||id<0||id>(atlas===titans.ATLAS?3:0)))throw Error('unknown_'+key);
 }
 if(m.caravan!==undefined&&(typeof m.caravan!=='boolean'||m.caravan&&(atlas!==titans.ATLAS||sport!==2)))
  throw Error('unknown_caravan');
}
function createLobby(rooms,maps,{clock=Date.now}={}){
 const invitations=new Map();
 const humanPlayers=room=>[...room.players.values()].filter(p=>!p.bot);
 const activeRoom=id=>[...rooms.entries()].find(([,r])=>humanPlayers(r).some(p=>p.accountId===id));
 const reservation=id=>[...rooms.entries()].find(([,r])=>r.reservations?.has(id));
 function unreserve(room,id){
  room?.reservations?.delete(id);
  room?.reservedRig?.delete(id);
 }
 function cleanup(){
  const now=clock();
  for(const [name,room]of rooms){
   for(const [id,expires]of room.reservations||[])if(expires<=now||room.finished)unreserve(room,id);
   if(!room.players.size&&!room.reservations?.size&&!room.seats?.size)rooms.delete(name);
  }
  for(const [id,i] of invitations){
   const room=rooms.get(i.room);
   if(i.expires<=now||!room||!listed(room)||!room.reservations?.has(i.to))invitations.delete(id);
  }
 }
 const listed=r=>(r.front||!r.teamBattle)&&!r.closed&&r.solo===undefined&&!r.practice&&!r.finished&&(!r.started||r.elapsed<150);
 function occupancy(room,except){
  const humans=humanPlayers(room);
  return humans.length+[...(room.reservations||[])].filter(([id])=>id!==except&&!humans.some(p=>p.accountId===id)).length;
 }
 function canJoin(room,id){return occupancy(room,id)<capacity(room);}
 function release(id){
  for(const room of rooms.values())unreserve(room,id);
  for(const [key,i]of invitations)if(i.to===id)invitations.delete(key);
 }
 function reserve(name,p,rig){
  const room=rooms.get(name);if(!room||!listed(room)||!canJoin(room,p.id))throw Error('room_unavailable');
  const active=activeRoom(p.id);if(active)throw Error('already_in_battle');
  if(room.atlas===titans.ATLAS){
   if(rig===undefined)rig=room.reservedRig?.get(p.id)??titans.WALKER;
   if(!titans.valid(rig))throw Error('unknown_rig');
  }
  release(p.id);room.reservations??=new Map();const expires=clock()+LEASE_MS;room.reservations.set(p.id,expires);
  if(room.atlas===titans.ATLAS){
   (room.reservedRig??=new Map()).set(p.id,rig);
   return {room:name,map:room.map,expires,rig,...variant(room)};
  }
  return {room:name,map:room.map,expires};
 }
 function quick(p,map,front=false,operation=0,atlas=0,night=false,rig,sport=0,sector=0,caravan=false){
  if(!maps.has(map))throw Error('unknown_map');
  if(activeRoom(p.id))throw Error('already_in_battle');
  const matches=r=>(r.atlas||0)===atlas&&!!r.night===night&&(r.operation||0)===operation&&
   (r.sport||0)===sport&&(r.sector||0)===sector&&!!r.caravan===caravan&&!!r.front===front&&r.map===map&&listed(r);
  const own=reservation(p.id);if(own&&matches(own[1]))return reserve(own[0],p,rig);
  const candidates=[...rooms].filter(([,r])=>!operation&&matches(r)&&canJoin(r,p.id));
  candidates.sort((a,b)=>Number(a[1].started)-Number(b[1].started)||occupancy(b[1])-occupancy(a[1]));
  if(candidates.length)return reserve(candidates[0][0],p,rig);
  if(rooms.size>=64)throw Error('server_busy');
  const name=(front?'cup-':'sw-')+crypto.randomBytes(5).toString('hex');
  rooms.set(name,{...(front?{atlas,night,...variant({atlas,sport,sector,caravan}),operation,front:true,teamBattle:true,mode:"ctf",serial:0,scores:[0,0],seats:new Map()}:{}),id:crypto.randomUUID(),map,players:new Map(),reservations:new Map(),elapsed:0,started:false,finished:false,shots:[],projectiles:[]});
  return reserve(name,p,rig);
 }
 const mutual=(p,q)=>q&&q.id!==p.id&&!(q.bannedUntil>clock())&&(p.friends||[]).includes(q.id)&&(q.friends||[]).includes(p.id);
 function snapshot(p,accounts,group){
  const own=reservation(p.id);
  const assigned=[...rooms.values()].find(r=>r.closed&&!r.finished&&
    (r.seats?.get(p.id)?.until>clock()||humanPlayers(r).some(member=>member.accountId===p.id)));
  return {
   groupSize:group.length,
   online:[...rooms.values()].filter(listed).reduce((n,r)=>n+humanPlayers(r).filter(m=>!m.disconnectedUntil).length,0),
   privateMatch:assigned?{map:assigned.map,mode:assigned.mode}:null,
   rooms:[...rooms].filter(([,r])=>!r.operation&&listed(r)).slice(0,64).map(([name,r])=>({name,map:r.map,players:humanPlayers(r).filter(m=>!m.disconnectedUntil).length,
    ...variant(r),free:Math.max(0,capacity(r)-occupancy(r)),
    needed:group.filter(id=>!r.reservations?.has(id)&&!humanPlayers(r).some(m=>m.accountId===id)).length,
    reserved:occupancy(r)-humanPlayers(r).length,capacity:capacity(r),front:!!r.front,atlas:r.atlas,night:r.night,available:Math.max(0,capacity(r)-occupancy(r,p.id)),started:!!r.started,remaining:Math.max(0,180-r.elapsed)})),
   invitations:[...invitations].filter(([,i])=>i.to===p.id&&mutual(p,accounts.find(q=>q.id===i.from))).map(([id,i])=>({id,from:accounts.find(q=>q.id===i.from).name,room:i.room,map:rooms.get(i.room).map,...variant(rooms.get(i.room)),expires:i.expires})),
   friends:accounts.filter(q=>mutual(p,q)).map(q=>({id:q.id,name:q.name,busy:!!activeRoom(q.id)})),
   reservation:own?{...variant(own[1]),...(own[1].reservedRig?{rig:own[1].reservedRig.get(p.id)}:{}),...(own[1].atlas?{atlas:own[1].atlas,night:own[1].night}:{}),...(own[1].operation?{operation:own[1].operation}:{}),room:own[0],map:own[1].map,expires:own[1].reservations.get(p.id)}:null,
  };
 }
 function handle(p,m,accounts,group=[p.id]){
  cleanup();let joined;
  switch(m.action||'list'){
   case 'list':break;
   case 'atlas':
    if(!Number.isInteger(m.atlas)||m.atlas<1||m.atlas>titans.ATLAS)throw Error('unknown_atlas');
    if(m.atlas===titans.ATLAS&&!titans.valid(m.rig))throw Error('unknown_rig');
    validateVariant(m,m.atlas);
    joined=quick(p,'HeliosBattle',true,0,m.atlas,m.night===true,m.rig,m.sport,m.sector,m.caravan);break;
   case 'iron':
    if(!Number.isInteger(m.operation)||m.operation<1||m.operation>5||!Object.hasOwn(cup.sectors,m.map))throw Error('unknown_operation');
    joined=quick(p,m.map,true,m.operation);break;
   case 'cup':if(!Object.hasOwn(cup.sectors,m.map))throw Error('unknown_map');joined=quick(p,m.map,true);break;
   case 'quick':joined=quick(p,m.map);break;
   case 'join':{
    const room=rooms.get(m.room);
    if(!room)throw Error('room_unavailable');
    validateVariant(m,room.atlas,room.sport);
    if(m.sport!==undefined&&m.sport!==(room.sport??0)||m.sector!==undefined&&m.sector!==(room.sector??0)||
       m.caravan!==undefined&&m.caravan!==!!room.caravan)
     throw Error('room_unavailable');
    joined=reserve(m.room,p,m.rig);break;
   }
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
    if(invite.heldByInvite)unreserve(rooms.get(invite.room),p.id);
    invitations.delete(m.id);break;
   }
   default:throw Error('unknown_action');
  }
  return {...snapshot(p,accounts,group),joined,serverTime:clock()};
 }
 return {handle,cleanup,canJoin,consume(room,id){unreserve(room,id);for(const [key,i]of invitations)if(i.to===id)invitations.delete(key);}};
}
module.exports={createLobby,CAPACITY,LEASE_MS};
