'use strict';
// Both the Pages simulation and the LAN host use these rules. The HTTP handler
// exposes membership and standings only. Scores come from completed matches.
const {ATLAS}=require('./titans.cjs');
const empty=()=>[0,0,0,0];
const sum=values=>values.reduce((a,b)=>a+b,0);
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const index=n=>Number.isInteger(n)&&n>=0&&n<4;
const validName=s=>typeof s==='string'&&/^[A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9 -]{2,19}$/.test(s);
function clanName(value){
 const name=typeof value==='string'?value.trim().replace(/ +/g,' '):'';
 if(!validName(name))throw Error('invalid_name');
 return name;
}
function pilot(){
 return {points:0,played:0,wins:0,best:empty(),clan:'',contribution:empty(),history:[]};
}
function record(p,result){
 const {match,atlas,sport=0,sector=0,activeSeconds,won,draw}=result;
 if(result.caravan||atlas!==ATLAS||!index(sport)||!index(sector)||!Number.isFinite(activeSeconds)||activeSeconds<10||
    typeof match!=='string'||!match||match.length>64||p.history.some(r=>r.match===match))return;
 const points=(won?30:draw?15:5)+2*Math.min(count(result.kills),10)+5*Math.min(count(result.captures),3);
 p.points+=points;
 p.played++;
 if(won)p.wins++;
 p.best[sport]=Math.max(p.best[sport],points);
 if(p.clan)p.contribution[sport]=Math.max(p.contribution[sport],points);
 p.history.unshift({match,sport,sector,points,won:!!won,draw:!!draw});
 p.history.length=Math.min(p.history.length,12);
 return true;
}
function personal(p){
 return {...p,cup:sum(p.best),best:[...p.best],contribution:[...p.contribution],history:p.history.map(r=>({...r}))};
}
function membership(p,body,clans){
 if(body.action==='leave'){
  if(!p.clan)throw Error('no_clan');
  p.clan='';
  p.contribution=empty();
  return;
 }
 if(body.action!=='join'&&body.action!=='create')throw Error('unknown_action');
 if(p.clan)throw Error('already_member');
 const name=clanName(body.name);
 const existing=clans.find(c=>c.name.toLowerCase()===name.toLowerCase());
 if(body.action==='create'&&existing)throw Error('name_taken');
 if(body.action==='join'&&!existing)throw Error('missing_clan');
 p.clan=existing?.name||name;
}
function createLeague(inBattle=()=>false){
 const players=new Map(),settled=new WeakSet();
 function register(account){
  players.set(account.id,{...pilot(),name:account.name});
 }
 function clubs(){
  const groups=new Map();
  for(const p of players.values()){
   if(!p.clan)continue;
   if(!groups.has(p.clan))groups.set(p.clan,{name:p.clan,members:0,points:0});
   const group=groups.get(p.clan);
   group.members++;
   group.points+=sum(p.contribution);
  }
  return [...groups.values()].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
 }
 function handle(account,body){
  const p=players.get(account.id);
  if(!p)throw Error('login_required');
  if(body?.action!=='board'){
   if(inBattle(account.id))throw Error('in_battle');
   membership(p,body||{},clubs());
  }
  const pilots=[];
  for(const q of players.values()){
   if(!q.played&&q!==p&&(!p.clan||p.clan!==q.clan))continue;
   pilots.push({name:q.name,self:q===p,clan:q.clan,played:q.played,points:q.points,cup:sum(q.best),
    events:q.best.filter(Boolean).length,contribution:sum(q.contribution)});
  }
  return {me:personal(p),clans:clubs(),pilots};
 }
 function settle(room){
  if(!room.finished||!room.started||!room.front||room.atlas!==ATLAS||room.practice||room.caravan||settled.has(room))return;
  settled.add(room);
  for(const tank of room.players.values()){
   const p=players.get(tank.accountId);
   if(!p||tank.bot||tank.disconnectedUntil||![0,1].includes(tank.team))continue;
   const [a,b]=room.scores;
   record(p,{match:room.id,atlas:room.atlas,sport:room.sport,sector:room.sector,
    activeSeconds:tank.activeSeconds,won:tank.team===0?a>b:b>a,draw:a===b,kills:tank.kills,captures:tank.captures});
  }
 }
 return {register,forget:id=>players.delete(id),settle,handle};
}

// No network or accounts on Pages. Persist one pilot and their personal club.
// Read before each change so a round in another tab is reflected on reopening.
function createSolo(storage){
 const key='warden.league.38';
 let p=pilot(),saved=!!storage;
 function read(){
  if(!saved)return;
  try{
   const raw=JSON.parse(storage.getItem(key));
   p=pilot();
   if(!raw)return;
   for(const k of ['played','wins','points'])p[k]=count(raw[k]);
   if(validName(raw.clan))p.clan=raw.clan;
   const scores=values=>empty().map((_,i)=>Math.min(count(values?.[i]),65));
   p.best=scores(raw.best);
   if(p.clan)p.contribution=scores(raw.contribution);
   if(Array.isArray(raw.history))p.history=raw.history.filter(r=>r&&index(r.sport)&&index(r.sector)&&
     typeof r.match==='string'&&count(r.points)>0&&r.points<=65).slice(0,12);
  }catch(e){
   if(e instanceof SyntaxError)p=pilot();
   else saved=false;
  }
 }
 function write(){
  if(saved)try{storage.setItem(key,JSON.stringify(p));}catch{saved=false;}
 }
 function handle(body){
  read();
  if(body.action!=='board'){
   if(!['create','leave'].includes(body.action))throw Error('unknown_action');
   membership(p,body,[]);
   write();
  }
  return {me:personal(p),saved};
 }
 function finish(result){
  read();
  if(result&&record(p,result))write();
 }
 return {handle,finish};
}
module.exports={createLeague,createSolo};
