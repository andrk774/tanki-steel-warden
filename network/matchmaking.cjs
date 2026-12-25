'use strict';
const {randomUUID,randomBytes}=require('node:crypto');
const MAPS=['SandboxBattle','FoundryBattle','QuarryBattle','PolarBattle','RuinsBattle','ForestBattle','VolcanoBattle','PortBattle','NeonBattle','HeliosBattle','LockBattle','PripyatBattle','ChernobylBattle','StationBattle','BreakwaterBattle','MesaBattle','AuroraBattle','GlacierBattle'];
const capacity=4, reserveMs=45000, expandMs=8000;
function league(p){return Math.min(3,Math.floor((p?.rating||0)/100));}
function participant(rooms,id){
 for(const [name,room] of rooms)for(const player of room.players.values())
  if(id&&player.accountId===id)return {name,room,player};
}
function canWatch(p,r,player){
 return !!(p && !r.closed && !r.practice && r.solo===undefined && !r.finished &&
  player && !player.disconnectedUntil && p.friends?.includes(player.accountId) &&
  player.ws.account?.friends?.includes(p.id));
}
function watchEntry(p,friend,rooms){
 const game=friend&&participant(rooms,friend.id);
 if(!game||!canWatch(p,game.room,game.player))return null;
 const {room,player,name}=game;
 return {map:room.map,room:name,watch:friend.username,climate:room.climate||'day',hull:player.hull,gun:player.gun};
}
function advanceTeams(room){
 if(!room.teamBattle||room.mode==='points'||!room.started||room.finished)return;
 const gap=Math.abs(room.scores[0]-room.scores[1]);
 if(gap<10){delete room.mercyAt;return;}
 room.mercyAt??=room.elapsed+30;
 if(room.elapsed+1e-6>=room.mercyAt){room.finished=true;room.early=true;room.projectiles.length=0;}
}
function counts(room){
 const n=[0,0];
 for(const p of room.players.values())n[p.team]++;
 for(const s of room.seats.values())n[s.team]++;
 return n;
}
function createLobby(db,clock=Date.now){
 const groups=new Map(),invitations=new Map(),queue=new Map(),seen=new Map();
 const groupOf=p=>groups.get(p.id);
 const squad=p=>groupOf(p)?.members||[p];
 const idOf=p=>groupOf(p)?.id;
 function cancel(p){for(const m of squad(p))queue.delete(m.id);}
 function leave(p){
  const g=groupOf(p);cancel(p);
  if(!g)return;
  groups.delete(p.id);g.members=g.members.filter(q=>q!==p);
  if(g.members.length===1)groups.delete(g.members[0].id);
  for(const [id,i] of invitations)if(i.group===g)invitations.delete(id);
 }
 function pending(rooms,p){
  for(const [name,r] of rooms)if(!r.finished&&r.seats?.has(p.id))
   return {room:name,map:r.map,climate:r.climate,closed:r.closed,mode:r.mode};
 }
 function busy(rooms,p){return participant(rooms,p.id)||pending(rooms,p);}
 function createRoom(rooms,q,closed){
  const r={id:randomUUID(),teamBattle:true,closed,mode:q.mode,map:q.map,climate:q.climate,league:q.league,
   players:new Map(),seats:new Map(),scores:[0,0],elapsed:0,started:false,finished:false,shots:[],projectiles:[]};
  rooms.set('mm-'+randomBytes(9).toString('hex'),r);
  return r;
 }
 function seat(room,q,side){
  queue.delete(q.leader.id);
  q.members.forEach((p,index)=>room.seats.set(p.id,{team:side==null?index%2:side,until:clock()+reserveMs}));
 }
 function pump(rooms){
  const now=clock();
  for(const [id,i] of invitations)if(i.until<=now)invitations.delete(id);
  for(const [id,q] of queue)if(q.members.some(m=>now-(seen.get(m.id)??-Infinity)>30000||m.bannedUntil>now||busy(rooms,m)))queue.delete(id);
  const waiting=[...queue.values()].sort((a,b)=>b.members.length-a.members.length||a.since-b.since);
  for(const q of waiting){
   if(!queue.has(q.leader.id))continue;
   const wider=now-q.since>=expandMs;
   const compatible=r=>r.mode===q.mode&&r.map===q.map&&r.climate===q.climate&&(r.league===q.league||wider);
   // Account for clients still loading and for the reconnect grace period.
   let best=null;
   for(const r of rooms.values()){
    if(!r.teamBattle||r.finished||r.closed||r.elapsed>=140||r.mercyAt||!compatible(r))continue;
    const n=counts(r),team=n[0]<=n[1]?0:1;
    if(n[team]+q.members.length>capacity||n[team]+q.members.length>n[1-team]+1)continue;
    if(!best||best.delta<Math.abs(n[0]-n[1]))best={r,team,delta:Math.abs(n[0]-n[1])};
   }
   if(best){seat(best.r,q,best.team);continue;}
   const candidates=waiting.filter(x=>x!==q&&queue.has(x.leader.id)&&compatible(x))
    .sort((a,b)=>Math.abs(a.league-q.league)-Math.abs(b.league-q.league));
   // Allow a party to collect single opponents during its first search window.
   // Once the window expires an incomplete party must not block solo matches.
   if(q.members.length===1 && !wider && waiting.some(group=>
    queue.has(group.leader.id) && group.members.length>1 && compatible(group) &&
    now-group.since<expandMs && group.since<=q.since))continue;
   const pair=candidates.find(x=>x.members.length===q.members.length);
   const opposite=pair?[pair]:wider?candidates.filter(x=>x.members.length===1).slice(0,q.members.length):[];
   if(opposite.reduce((sum,x)=>sum+x.members.length,0)!==q.members.length)continue;
   const r=createRoom(rooms,q,false);
   seat(r,q,0);for(const x of opposite)seat(r,x,1);
  }
 }
 function handle(p,m,rooms){
  const now=clock();seen.set(p.id,now);pump(rooms);
  const g=groupOf(p),leader=g?.members[0]||p;
  const friend=()=>db.players.find(x=>x.username===String(m.username||'').toLowerCase()&&x.username&&p.friends?.includes(x.id)&&x.friends?.includes(p.id));
  const requireLeader=()=>{if(p!==leader)throw Error('Доступно только командиру отряда');};
  const idle=()=>{if(queue.has(leader.id)||squad(p).some(x=>busy(rooms,x)))throw Error('Сначала завершите бой или поиск');};
  switch(m.action||'list'){
   case 'list':break;
   case 'watch':{
    if(busy(rooms,p)||queue.has(leader.id))throw Error('Вы уже в бою или в очереди');
    const entry=watchEntry(p,friend(),rooms);if(!entry)throw Error('Этот бой недоступен для просмотра');
    return {entry};
   }
   case 'invite':{
    requireLeader();idle();const other=friend();
    if(!other||other.quietUntil>now||other.bannedUntil>now||groupOf(other)||busy(rooms,other)||queue.has(other.id))throw Error('Друг недоступен');
    if(g?.members.length>=capacity)throw Error('В отряде уже четыре игрока');
    const group=g||{id:randomUUID(),members:[p]};groups.set(p.id,group);
    invitations.set(other.id,{group,until:now+120000});break;
   }
   case 'decline':invitations.delete(p.id);break;
   case 'accept':{
    const group=invitations.get(p.id)?.group,owner=group?.members[0];
    idle();
    if(g||!owner||groupOf(owner)!==group||group.members.length>=capacity||queue.has(owner.id)||
        !p.friends?.includes(owner.id)||!owner.friends?.includes(p.id)||group.members.some(x=>busy(rooms,x)))
     throw Error('Приглашение недоступно');
    group.members.push(p);groups.set(p.id,group);invitations.delete(p.id);break;
   }
   case 'leave':leave(p);break;
   case 'cancel':cancel(p);break;
   case 'queue':case 'private':{
    requireLeader();idle();
    const members=squad(p).slice();
    if(members.some(x=>now-(seen.get(x.id)??-Infinity)>30000||x.bannedUntil>now))throw Error('Не все участники в ангаре');
    if(!MAPS.includes(m.map)||!['day','night','winter'].includes(m.climate)||m.climate==='winter'&&m.map!=='QuarryBattle')throw Error('Выберите доступную карту');
    if(m.mode!==undefined&&!['points','kills'].includes(m.mode))throw Error('Выберите режим боя');
    const q={members,leader:p,mode:m.mode||'kills',map:m.map,climate:m.climate,since:now,league:Math.max(...members.map(league))};
    if(m.action==='private'){
     if(members.length<2)throw Error('Для закрытого боя нужны хотя бы двое');
     seat(createRoom(rooms,q,true),q,null);
    }else{queue.set(p.id,q);pump(rooms);}
    break;
   }
   default:throw Error('Неизвестное действие');
  }
  const party=squad(p),q=queue.get(party[0].id);
  return {members:party.map(x=>({name:x.name,online:now-(seen.get(x.id)??-Infinity)<=30000,league:league(x),self:x===p})),
   leader:party[0]===p,group:!!groupOf(p),invite:invitations.get(p.id)?.group.members[0].name,
   queued:q?{mode:q.mode,map:q.map,climate:q.climate,seconds:Math.floor((now-q.since)/1000)}:null,entry:pending(rooms,p)};
 }
 return {handle,idOf,pump,leave,squadIds:p=>squad(p).map(member=>member.id)};
}
module.exports={createLobby,advanceTeams,participant,league,canWatch,watchEntry,MAPS};
