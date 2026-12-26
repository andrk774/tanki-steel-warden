'use strict';
const {award}=require('./progression.cjs');
const {ATLAS}=require('./titans.cjs');
const RUGBY=1,SIEGE=2,JUGGERNAUT=3;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),pos=({x,y,z})=>({x,y,z});
const grounded=p=>p.hp>0&&!p.disconnectedUntil&&!p.jump&&!p.falling&&!p.flight&&!p.flipped;
const reveal=p=>{if(p.moduleEnds)p.moduleEnds[1]=0;};

function setup(r,ctx){
 const home=ctx.drops[0].p;
 if(r.sport===RUGBY)r.ball={home,pos:home,bearer:'',reset:0};
 if(r.sport===SIEGE)r.siege={zone:home,owner:-1,progress:0,contested:false,held:[0,0]};
 if(r.sport===JUGGERNAUT)r.champions=['',''];
}
function packet(r,p){
 const out={passTo:p?.carrier&&!r.finished?p.passTo||'':''};
 if(r.atlas===ATLAS)Object.assign(out,{sport:r.sport??0,sector:r.sector??0});
 if(r.ball)out.ball=r.ball;
 if(r.siege){
  const {zone,owner,progress,contested}=r.siege;
  Object.assign(out,{zone,owner,progress,contested,radius:8});
 }
 if(r.champions)out.champions=r.champions;
 return out;
}
function finish(r){
 r.finished=true;r.early=true;r.projectiles.length=0;
}
function marked(r,p){
 return r.ball?.bearer===p.id||r.champions?.[p.team]===p.id||r.flags.some(f=>f.bearer===p.id);
}

// A relay is private to one object and one possession. Only credit a player
// for gaining new ground, even when teammates pass the same flag back and forth.
const relays=new WeakMap();
function reset(f){relays.delete(f);f.pos=f.home;f.bearer='';f.reset=0;}
function destination(r,p){return r.flags[r.ball?1-p.team:p.team].home;}
function carry(f,p){
 f.bearer=p.id;f.reset=0;f.pos=pos(p);
 p.carrier=p.onObjective=true;reveal(p);
}
function progress(f,point){
 const relay=relays.get(f);
 if(!relay)return;
 const remaining=dist(point,relay.target);
 if(relay.best-remaining>=5)relay.contributors.add(f.bearer);
 relay.best=Math.min(relay.best,remaining);
}
function target(r,p,ctx){
 if(!r.front||r.operation||!r.started||r.finished||!p?.carrier||p.empUntil>r.elapsed||!grounded(p)||r.players.get(p.id)!==p)return;
 const f=r.ball||r.flags[1-p.team];
 if(f.bearer!==p.id||!relays.has(f)||relays.get(f).ready>r.elapsed||!Number.isFinite(p.aim))return;
 // The server picks the closest ally in the 90 degree turret cone. No
 // player ID, aim, target position or hit result comes from the pass command.
 let best,range=24;
 for(const q of r.players.values()){
  if(q===p||q.team!==p.team||q.carrier||!grounded(q))continue;
  const d=dist(p,q);
  if(d>range||Math.sin(p.aim)*(q.x-p.x)+Math.cos(p.aim)*(q.z-p.z)<d*Math.SQRT1_2)continue;
  if(!ctx.sim.visiblePoint(p,{x:q.x,y:q.y+1.2,z:q.z}))continue;
  best=q;range=d;
 }
 return best;
}
function transfer(r,p,q){
 const f=r.ball||r.flags[1-p.team];
 progress(f,q);
 relays.get(f).ready=r.elapsed+1;
 p.carrier=p.onObjective=false;p.passTo=q.passTo='';
 carry(f,q);
}
function pass(r,p,ctx){
 const q=target(r,p,ctx);
 if(!q)return false;
 transfer(r,p,q);
 return true;
}

function possession(r,ctx,dt,live,near){
 const objects=r.ball?[r.ball]:r.flags;
 for(const [i,f] of objects.entries()){
  if(f.bearer){
   const p=r.players.get(f.bearer);
   if(!p||p.hp<=0||p.disconnectedUntil||p.falling){
    if(r.atlas&&ctx.map.floor(f.pos.x,f.pos.z)==null){reset(f);continue;}
    progress(f,f.pos);
    f.bearer='';f.reset=r.atlas?5:8;continue;
   }
   // A runner in flight keeps possession but cannot pass or score.
   carry(f,p);continue;
  }
  if(f.reset>0){
   f.reset-=dt;
   if(f.reset<=1e-7||!r.ball&&live.some(t=>t.team===i&&near(t,f.pos))){reset(f);continue;}
  }
  const thief=live.find(t=>(r.ball||t.team!==i)&&near(t,f.pos));
  if(!thief)continue;
  const goal=destination(r,thief);
  if(relays.get(f)?.target!==goal)relays.set(f,{target:goal,best:dist(f.pos,goal),contributors:new Set()});
  carry(f,thief);
  if(thief.relayAt==null||r.elapsed-thief.relayAt>24){
   thief.relayAt=r.elapsed;thief.protectedUntil=Math.max(thief.protectedUntil||0,r.elapsed+3);
   thief.shield=Math.min(thief.maxShield,thief.shield+(r.atlas?130:45));
  }
 }
 for(const f of objects)if(f.bearer){
  const p=r.players.get(f.bearer),home=r.flags[p.team];
  if(!grounded(p))continue;
  const goal=destination(r,p);
  if((r.ball||!home.bearer&&!home.reset)&&near(p,goal)){
   p.carrier=false;
   r.scores[p.team]++;p.captures=(p.captures||0)+1;
   for(const id of relays.get(f)?.contributors||[]){
    const helper=r.players.get(id);
    if(helper&&helper!==p&&helper.team===p.team){
     helper.assists=(helper.assists||0)+1;
     award(r,helper,7,'assistXP');
    }
   }
   award(r,p,25,'pointXP');reset(f);
   if(r.scores[p.team]>=3)return finish(r);
   continue;
  }
  if(p.bot&&r.atlas!==ATLAS)continue;
  const q=target(r,p,ctx);
  if(p.bot&&q&&dist(q,goal)+5<dist(p,goal))transfer(r,p,q);
  else p.passTo=q?.id||'';
 }
}

function siege(r,dt,live){
 const s=r.siege,inside=live.filter(p=>dist(p,s.zone)<=8&&Math.abs(p.y-s.zone.y)<2);
 for(const p of inside){p.onObjective=true;reveal(p);}
 const balance=inside.reduce((n,p)=>n+(p.team?1:-1),0);
 s.contested=inside.length>0&&balance===0;
 if(!balance)return;
 const team=Number(balance>0);
 const side=team?1:-1;
 if(s.progress!==side){
  const next=s.progress+side*dt/4;
  s.progress=Math.abs(next)<1e-7?0:Math.abs(next)>=1-1e-7?side:next;
  if(s.owner!==team&&s.progress*side>=0)s.owner=-1;
  if(s.progress===side&&s.owner!==team){
   s.owner=team;
   for(const p of inside)if(p.team===team){p.captures=(p.captures||0)+1;award(r,p,10,'pointXP');}
  }
  return;
 }
 s.held[team]+=dt;
 r.scores[team]=Math.min(60,Math.floor(s.held[team]+1e-7));
 if(r.scores[team]>=60)finish(r);
}

function juggernaut(r,live){
 for(const team of [0,1]){
  const leader=r.players.get(r.champions[team]);
  if(leader?.hp>0){reveal(leader);continue;}
  // A bot replaced by a late joiner is not a kill. Resolve both teams
  // before checking for victory so simultaneous knockouts can draw.
  if(leader)r.scores[1-team]++;
  r.champions[team]='';
  const next=live.filter(p=>p.team===team).sort((a,b)=>
   (a.turnsAsChampion||0)-(b.turnsAsChampion||0)||Number(a.bot||false)-Number(b.bot||false)||b.hp-a.hp)[0];
  if(!next)continue;
  next.turnsAsChampion=(next.turnsAsChampion||0)+1;
  r.champions[team]=next.id;next.hp*=2;next.maxHP*=2;reveal(next);
 }
 if(r.scores.some(n=>n>=3))finish(r);
}
function advance(r,ctx,dt,live,near){
 for(const p of r.players.values()){p.onObjective=p.carrier=false;p.passTo='';}
 if(r.siege)return siege(r,dt,live);
 if(r.champions)return juggernaut(r,live);
 possession(r,ctx,dt,live,near);
}

function goal(r,bot,seen){
 const team=bot.team,foe=r.flags[1-team].home,own=r.flags[team].home;
 if(r.siege){
  const {zone}=r.siege;
  // Spread across the deck instead of queuing behind the first hull.
  const k=bot.botIndex%6;
  return {x:zone.x+(team?1:-1)*(k<3?0:4),y:zone.y,z:zone.z+(k%3-1)*4};
 }
 if(r.champions){
  const ally=r.players.get(r.champions[team]),enemy=r.players.get(r.champions[1-team]);
  if(bot===ally&&seen&&dist(bot,seen)<18)return bot;
  if(bot!==ally&&ally&&bot.botIndex%3===0)return dist(bot,ally)>9?ally:seen||bot;
  return enemy||seen||foe;
 }
 if(r.ball){
  const runner=r.players.get(r.ball.bearer);
  if(bot===runner)return foe;
  if(runner?.team===team){
   // Two passing lanes ahead of the ball, with the rest screening the way.
   if(bot.botIndex%3===0)return seen||foe;
   return {x:runner.x+(team?-9:9),y:runner.y,z:runner.z+(bot.botIndex%2?5:-5)};
  }
  if(bot.botIndex%6===0&&dist(bot,own)>12)return own;
  return r.ball.pos;
 }
 return foe;
}
module.exports={setup,packet,grounded,marked,pass,advance,goal};
