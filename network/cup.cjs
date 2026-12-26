'use strict';
const {geometry}=require('./geometry.cjs');
const {createSimulation,wrap}=require('./simulation.cjs');
const {award}=require('./progression.cjs');
const iron=require('./iron.cjs');
const atlas=require('./atlas.cjs');
const titans=require('./titans.cjs');
const sectors={
 AuroraBattle:{title:'Радар «Аврора»',base:[36,0],cover:[[17,-6,5,3],[46,7,4,3],[17,33,5,3]],grid:true},
 GlacierBattle:{title:'Ледовая переправа',base:[36,0],cover:[[20,5,5,3],[43,-7,4,3],[19,29,5,4]],grid:true},
 StationBattle:{title:'Северная станция',base:[36,0],cover:[[21,6,4,3],[38,-6,3,3],[17,31,6,3]],grid:true},
 BreakwaterBattle:{title:'Ледовый порт',base:[36,0],cover:[[18,-5,4,3],[38,9,3,4],[30,-33,6,3]],grid:true},
 MesaBattle:{title:'Медный каньон',base:[36,0],cover:[[21,-6,4,3],[43,6,4,3],[20,-27,4,3]],grid:true},
 ChernobylBattle:{title:'Энергокольцо',base:[24,0],cover:[[16,8,2,6],[8,28,5,2],[28,4,6,2],[16,16,2,5]]},
 PripyatBattle:{title:'Пятый квартал',base:[0,12],cover:[[6,9,2,5],[20,0,2,6],[12,28,6,2],[28,5,6,2]]},
 PolarBattle:{title:'Ледовый разлом',base:[4,12],cover:[[8,4,2,7],[4,16,6,2],[14,16,2,6],[24,1,7,2]]},
 NeonBattle:{title:'Квартал 07',cover:[[12,0,2,9],[0,18,8,2],[27,29,6,2]]},
 QuarryBattle:{title:'Бархан',cover:[[24,6,2,8],[12,28,7,2],[6,39,2,5]]},
 HeliosBattle:{title:'Луна · Селена',cover:[[22,0,2,7],[6,18,5,2],[12,28,2,6]]}
};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),pos=p=>({x:p.x,y:p.y,z:p.z});
function faces(list,{p,size}){
 const v=Array.from({length:8},(_,i)=>['x','y','z'].map((axis,k)=>p[axis]+(i&(1<<k)?.5:-.5)*size[axis]));
 for(const [a,b,c,d] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])
  list.push(...v[a],...v[b],...v[c],...v[a],...v[c],...v[d]);
}
function across(a,b,wall){
 let start=0,end=1;
 for(const k of ['x','z']){
  const d=b[k]-a[k],r=wall.size[k]*.5+1.85,t=wall.p[k]-a[k];
  if(Math.abs(d)<1e-7){if(Math.abs(t)>r)return false;continue;}
  const x=(t-r)/d,y=(t+r)/d;
  start=Math.max(start,Math.min(x,y));end=Math.min(end,Math.max(x,y));
 }
 return end>=start;
}
function arena(name,data,rules){
 const base=geometry(data),walls=[],triangles=data.walls.slice();
 for(const [x,z,w,d] of sectors[name].cover)for(const sign of [-1,1]){
  const y=base.floor(x*sign,z*sign,0);
  if(y==null)continue;
  const item={p:{x:x*sign,y:y+1.5,z:z*sign},size:{x:w,y:3,z:d}};
  if(data.spawns.some(p=>across(p,p,item)))continue;
  walls.push(item);faces(triangles,item);
 }
 const map=geometry({...data,walls:triangles}),move=map.move;
 map.move=(p,x,z,slide=true)=>{
  const q=move(p,x,z,slide);
  if(!walls.some(w=>across(p,q,w)))return q;
  if(slide)for(const [a,b] of [[x,0],[0,z]]){
   const next=move(p,a,b,false);if(dist(next,p)>.001&&!walls.some(w=>across(p,next,w)))return next;
  }
  return pos(p);
 };
 const [bx,bz]=sectors[name].base||(name==='NeonBattle'?[-9,12]:name==='QuarryBattle'?[0,18]:[18,3]);
 const bases=[-1,1].map(sign=>({x:sign*bx,z:sign*bz,y:map.floor(sign*bx,sign*bz,0)??0}));
 // Derive mirrored, traversable starts on both sides for 10 vs 10.
 if(name==='QuarryBattle'||sectors[name].grid){
  const spawns=[];
  for(let x=sectors[name].grid?20:32;x<=64;x+=12)for(let z=-48;z<=48;z+=12){
   const pair=[-1,1].map(side=>({x:x*side,z:z*side,y:map.floor(x*side,z*side,0)}));
   if(pair.every(p=>p.y!=null&&!walls.some(w=>across(p,p,w))&&
       [[2,0],[-2,0],[0,2],[0,-2]].every(([a,b])=>map.floor(p.x+a,p.z+b,p.y)!=null)))spawns.push(...pair);
  }
  if(sectors[name].grid&&spawns.length<24)throw Error('Insufficient CTF starts for '+name);
  if(spawns.length>=24)data={...data,spawns};
 }
 const path=routes(map,walls);
 const drops=path.neutral(bases);
 return {data,map,walls,bases,patrols:bases.map(path.patrol),sim:createSimulation(data,map,rules),path,drops};
}
// Build one waypoint graph per sector. Reverse breadth-first fields are shared across bots.
function routes(map,walls){
 const nodes=[],lookup=new Map(),cache=new Map(),grid=[];
 for(let x=-60;x<=60;x+=4)for(let z=-56;z<=56;z+=4){
  const y=map.floor(x,z,0),p={x,y,z,edges:[],i:nodes.length};
  if(y==null||walls.some(w=>across(p,p,w)))continue;
  nodes.push(p);grid[((x+60)/4)*29+(z+56)/4]=p;lookup.set(x+','+z,p);
 }
 function reaches(a,b){
  const n=Math.ceil(dist(a,b)/1.8)||1;
  let q=a;
  for(let i=0;i<n;i++)q=map.move(q,(b.x-a.x)/n,(b.z-a.z)/n,false);
  return dist(q,b)<.25&&Math.abs(q.y-b.y)<.7;
 }
 for(const a of nodes)for(const [x,z] of [[4,0],[0,4],[4,4],[4,-4]]){
  const b=lookup.get((a.x+x)+','+(a.z+z));
  if(b&&reaches(a,b)&&reaches(b,a)){a.edges.push(b);b.edges.push(a);}
 }
 function closest(p){
  let at=null,min=Infinity;
  // Exact nearest node: anything outside these five rows/columns is at least 10 m away.
  const col=Math.round((p.x+60)/4),row=Math.round((p.z+56)/4);
  for(let x=Math.max(0,col-2);x<=Math.min(30,col+2);x++)
   for(let z=Math.max(0,row-2);z<=Math.min(28,row+2);z++){
    const n=grid[x*29+z];if(!n||!n.edges.length)continue;
    const d=(p.x-n.x)**2+(p.z-n.z)**2+(p.y-n.y)**2;
    if(d<min){min=d;at=n;}
   }
  if(min<100)return at;
  at=null;min=Infinity;
  for(const n of nodes){const d=(p.x-n.x)**2+(p.z-n.z)**2+(p.y-n.y)**2;if(n.edges.length&&d<min){min=d;at=n;}}
  return at;
 }
 const navigate=(a,b)=>{
  const src=closest(a),dest=closest(b);if(!src||!dest)return null;
  let next=cache.get(dest.i);
  if(!next){
   next=[];next[dest.i]=dest;
   const queue=[dest];
   for(let j=0;j<queue.length;j++)for(const n of queue[j].edges)if(!next[n.i]){next[n.i]=queue[j];queue.push(n);}
   if(cache.size>=48)cache.clear();cache.set(dest.i,next);
  }
  let goal=next[src.i];if(!goal)return null;
  if(dist(a,b)<11&&reaches(a,b))return b;
  for(let j=0;j<2&&goal!==dest&&reaches(a,next[goal.i]);j++)goal=next[goal.i];
  return goal;
 };
 navigate.patrol=base=>{
  const home=closest(base);
  if(!home)return [];
  const lanes=nodes.filter(n=>n.edges.length>=2&&dist(base,n)>=7&&dist(base,n)<=14&&navigate(base,n));
  if(!lanes.length)return [];
  const side=n=>n.z*base.x-n.x*base.z;
  lanes.sort((a,b)=>side(a)-side(b));
  return [lanes[0],home,lanes[lanes.length-1],home].map(pos);
 };
 // Compute shortest traversable distances once per map, never in the tick loop.
 navigate.neutral=bases=>{
  const fields=bases.map(base=>{
   const costs=nodes.map(()=>Infinity),start=closest(base);
   if(!start)return costs;
   costs[start.i]=dist(base,start);
   const queue=[start];
   for(let i=0;i<queue.length;i++){
    const at=queue[i];
    for(const n of at.edges){
     const cost=costs[at.i]+dist(at,n);
     if(cost+.001<costs[n.i]){costs[n.i]=cost;queue.push(n);}
    }
   }
   return costs;
  });
  const candidates=[];
  for(const n of nodes){
   const a=fields[0][n.i],b=fields[1][n.i];
   if(!Number.isFinite(a+b)||Math.min(a,b)<12||Math.max(a,b)>52||Math.abs(a-b)>4)continue;
   if(!bases.every(base=>dist(base,n)>10))continue;
   candidates.push({p:pos(n),costs:[a,b],score:Math.abs(a-b)*5+Math.abs(a+b-48)});
  }
  const picks=[];
  for(const q of candidates.sort((a,b)=>a.score-b.score)){
   if(picks.every(other=>dist(q.p,other.p)>=10))picks.push(q);
   if(picks.length===4)break;
  }
  return picks;
 };
 return navigate;
}
function setup(r,ctx){
 if(r.operation)iron.setup(r,ctx);
 r.flags=ctx.bases.map(home=>({home,pos:home,bearer:'',reset:0}));
 r.walls=ctx.walls;r.nextDrop=15;r.roundSeason=season();r.week=week();r.dropNo=0;
}
function sideSize(r,team){return r.atlas===titans.ATLAS?titans.TEAM_SIZE:iron.size(r,team);}
function capacity(r){return sideSize(r,0)+sideSize(r,1);}
function fill(r,sim){
 if(r.finished)return;
 for(let team=0;team<2;team++){
  const group=[...r.players.values()].filter(p=>p.team===team);
  for(let n=group.length;n<sideSize(r,team);n++){
   const k=++r.serial;
   const bot={id:'cpu'+k,name:'Бот '+k,bot:true,team,hull:['Hunter','Viking','Titan'][k%3],gun:['Smoky','Twins','Railgun'][k%3],kills:0,deaths:0,captures:0,assists:0,lastInput:0,hp:0,ws:{readyState:3},moduleSlots:[],moduleLevels:[],botIndex:k,botDamage:.34};
   if(r.operation)iron.equip(r,bot,n);
   if(r.atlas===titans.ATLAS)titans.equipBot(bot,group);
   if(!sim.spawn(bot,r))break;
   r.players.set(bot.id,bot);group.push(bot);
  }
 }
}
function join(r,p,ctx){
 if(!r.flags)setup(r,ctx);
 const all=[...r.players.values()],humans=all.filter(t=>!t.bot);
 p.team=humans.filter(t=>!t.team).length<=humans.length/2?0:1;
 const side=all.filter(t=>t.team===p.team);
 const bot=side.filter(t=>t.bot).sort((a,b)=>Number(r.flags.some(f=>f.bearer===a.id))-Number(r.flags.some(f=>f.bearer===b.id)))[0];
 if(side.length>=sideSize(r,p.team)&&!bot)return false;
 if(r.atlas===titans.ATLAS){
  p.rig=r.reservedRig?.get(p.accountId);
  if(!titans.valid(p.rig))return false;
 }
 if(bot)r.players.delete(bot.id);
 if(!ctx.sim.spawn(p,r)){if(bot)r.players.set(bot.id,bot);return false;}
 p.protectedUntil=r.elapsed+2;
 return true;
}
function remember(bot,seen,now){
  if(seen)bot.contact={point:pos(seen),expires:now+2};
  if(bot.contact?.expires<=now)bot.contact=null;
  return bot.contact?.point;
}
// Two nearest fit escorts run on opposite shoulders and keep the return lane clear.
function escorts(r,players){
 const tasks=new Map();
 for(const flag of r.flags){
  const runner=r.players.get(flag.bearer);
  if(!runner||runner.hp<=0)continue;
  const home=r.flags[runner.team].home;
  const length=dist(runner,home);
  if(length<9)continue;
  const dx=(home.x-runner.x)/length,dz=(home.z-runner.z)/length;
  const guards=players.filter(t=>t.bot&&t!==runner&&t.team===runner.team&&t.hp>t.maxHP*.36)
   .sort((a,b)=>dist(a,runner)-dist(b,runner)).slice(0,2);
  guards.forEach((t,i)=>{
   const offset=i===0?6:-6;
   tasks.set(t,{x:runner.x+dx*5-offset*dz,z:runner.z+dz*5+offset*dx,runner});
  });
 }
 return tasks;
}
// Guards patrol the two flanks, pause at each post and intercept only visible contacts.
function patrolGoal(bot,posts,home,seen,now){
 if(seen&&dist(home,seen)<18)return dist(bot,seen)<10?bot:seen;
 if(!posts?.length)return home;
 const k=(bot.post||0)%posts.length;
 if(dist(bot,posts[k])<=2){
  if(bot.holdUntil==null)bot.holdUntil=now+2.5;
  if(now>=bot.holdUntil){bot.post=(k+1)%posts.length;bot.holdUntil=null;}
 }
 return posts[bot.post||0];
}
function steer(r,ctx,now){
 const players=[...r.players.values()];
 if(!players.some(p=>p.bot&&p.hp>0&&!(p.nextThink>r.elapsed)))return;
 const guards=escorts(r,players);
 for(const bot of players){
  if(!bot.bot||bot.hp<=0)continue;
  bot.lastInput=now;
  if((bot.nextThink||0)>r.elapsed)continue;
  bot.nextThink=r.elapsed+.19;
  const own=r.flags[bot.team],foe=r.flags[1-bot.team];
  // Only raycast the closest four opponents. A covered target cannot
  // displace a visible one. Stop if the remaining range alone beats the best score.
  const enemies=[];
  for(const t of players){
   if(t.team===bot.team||t.hp<=0||t.moduleEnds?.[1]>r.elapsed)continue;
   const d=(bot.x-t.x)**2+(bot.z-t.z)**2;
   if(r.operation===4&&d>=841)continue;
   let idx=enemies.length;
   while(idx>0&&enemies[idx-1].d>d)idx--;
   if(idx>=4)continue;
   enemies.splice(idx,0,{t,d});if(enemies.length>4)enemies.pop();
  }
  let seen=null,best=Infinity;
  for(const {t,d} of enemies){
   const score=Math.sqrt(d)+(t.shield?6:0)+9*t.hp/(t.maxHP||t.hp)-(t.carrier||t.medic||t.boss?14:0);
   if(score<best&&ctx.sim.visiblePoint(bot,{...t,y:t.y+1.2})){seen=t;best=score;}
  }
  const lastSeen=remember(bot,seen,r.elapsed);
  const carrying=foe.bearer===bot.id;
  const defend=bot.botIndex%7===0;
  const rescue=!!(own.bearer||own.reset)&&bot.botIndex%3===0||defend&&!!own.bearer;
  const screen=!!foe.bearer&&!carrying;
  const flank=ctx.data.spawns[(bot.botIndex*7)%ctx.data.spawns.length];
  let goal=carrying?own.home:rescue?own.pos:defend?own.home:screen?
    (seen||lastSeen||flank):foe.pos;
  if(defend&&!carrying&&!rescue&&!screen)
   goal=patrolGoal(bot,ctx.patrols?.[bot.team],own.home,seen,r.elapsed);
  const guard=guards.get(bot);
  if(guard&&!rescue&&!carrying){
   const y=ctx.map.floor(guard.x,guard.z,guard.runner.y);
   if(y!=null)goal={x:guard.x,y,z:guard.z};
  }
  if(!guard&&!carrying&&!rescue&&r.gold&&dist(bot,r.gold.p)<15)goal=r.gold.p;
  if(!carrying&&!rescue&&seen&&bot.hp<bot.maxHP*.36&&bot.botIndex%2){
   const safe=ctx.data.spawns.filter(s=>dist(bot,s)<30&&!ctx.sim.visiblePoint(seen,{...s,y:s.y+1}));
   safe.sort((a,b)=>dist(a,bot)-dist(b,bot));goal=safe[0]||goal;
  }
  // Divide attackers between indirect and direct routes instead of packing them in one lane.
  if(!screen&&!defend&&!rescue&&!carrying&&goal===foe.pos&&bot.botIndex%3===1&&dist(bot,own.home)<22){
   const sign=bot.botIndex%2?1:-1;
   // Pick a side lane relative to the actual base axis on each map.
   const len=dist(own.home,foe.home)||1;
   const z=sign*20*(foe.home.x-own.home.x)/len,x=-sign*20*(foe.home.z-own.home.z)/len;
   const y=ctx.map.floor(x,z,0);
   if(y!=null)goal={x,y,z};
  }
  if(r.operation)goal=iron.goal(r,bot,players,seen,goal);
  if(!bot.boss&&!bot.medic&&!carrying&&!rescue&&r.operation!==3){
   const wounded=players.find(q=>q!==bot&&q.team===bot.team&&q.hp>0&&q.hp<q.maxHP*.3&&dist(bot,q)<13);
   if(wounded&&bot.botIndex%3===0&&seen)goal={x:wounded.x*.68+seen.x*.32,y:wounded.y,z:wounded.z*.68+seen.z*.32};
   if(bot.hp<bot.maxHP*.28&&seen&&bot.botIndex%2)goal=own.home;
  }
  // During a standoff, shift the attack to recovering our own standard.
  if(r.atlas&&screen&&!guard&&!carrying&&(own.bearer||own.reset))goal=own.pos;
  // Take a rear passage when the central lane is crowded. Exit is on the
  // opposite bank, so the sign test prevents runners turning back.
  if(r.atlas&&!(bot.padReady>r.elapsed)){
   const sign=Math.sign(bot.x);
   const returnRoute=carrying&&sign!==Math.sign(own.home.x)&&Math.abs(bot.x)>29;
   const raidRoute=!foe.bearer&&!defend&&!rescue&&!guard&&bot.botIndex%4===2&&sign===Math.sign(own.home.x);
   if(returnRoute||raidRoute)goal={x:sign*49,y:own.home.y,z:-41};
  }
  let step=ctx.path(bot,goal)||goal;
  if(carrying && dist(bot,goal)<6)step=goal;
  let dx=step.x-bot.x,dz=step.z-bot.z;
  for(const t of players)if(t!==bot&&t.hp>0&&dist(t,bot)<6){
   const yieldWay=bot.medic ? .05 : (t.medic || (r.operation&&!t.bot) || foe.bearer===t.id) ? 3 : .35;
   dx+=(bot.x-t.x)*yieldWay;dz+=(bot.z-t.z)*yieldWay;
  }
  const desired=Math.atan2(dx,dz),err=wrap(desired-bot.yaw);
  bot.turn=Math.max(-1,Math.min(1,err*2));bot.drive=dist(bot,goal)>2&&Math.abs(err)<1.18?1:0;
  if(!bot.sample||r.elapsed-bot.sample.time>1.4){
   if(bot.sample&&bot.drive&&dist(bot,bot.sample)<.65)bot.back=r.elapsed+.8;
   bot.sample={...pos(bot),time:r.elapsed};
  }
  // A supported recovery tractor has a hydraulic ram. Clear a blocked nose
  // only during recovery, so a parked convoy cannot push other tanks.
  if(bot.medic&&goal!==bot&&bot.back>r.elapsed&&(bot.ramReady||0)<=r.elapsed){
   bot.ramReady=r.elapsed+3;
   for(const other of players){
    if(other===bot||other.hp<=0||!other.bot||dist(bot,other)>6)continue;
    const d=Math.max(.1,dist(bot,other));
    const x=(other.x-bot.x)/d,z=(other.z-bot.z)/d;
    if(x*Math.sin(desired)+z*Math.cos(desired)<.15)continue;
    other.impact={x:x*5,y:0,z:z*5};
   }
  }
  if(bot.back>r.elapsed&&!(bot.medic&&goal===bot)){bot.drive=-1;bot.turn=bot.botIndex%2?1:-1;}
  if(bot.medic&&goal===bot){bot.drive=bot.turn=0;}
  if(seen&&bot.gun==='Railgun'&&bot.cooldown>.5&&dist(bot,seen)<28&&!carrying&&!bot.medic)bot.drive=0;
  bot.desiredAim=lastSeen?Math.atan2(lastSeen.x-bot.x,lastSeen.z-bot.z):desired;
  bot.pitch=seen?Math.atan2(seen.y+1.2-ctx.sim.muzzleHeight(bot),Math.max(1,dist(seen,bot)-3)):0;
  bot.fire=!bot.medic&&!!seen&&dist(bot,seen)<85&&Math.abs(wrap(bot.aim-bot.desiredAim))<.18;
 }
}
// Record only new forward progress, once per teammate per successful relay.
const relays=new WeakMap();
function reset(f){relays.delete(f);f.pos=f.home;f.bearer='';f.reset=0;}
function advance(r,ctx,dt){
 if(!r.started||r.finished)return;
 if(r.atlas)ctx.step(dt);
 if(r.operation)return iron.advance(r,ctx,dt);
 const live=[...r.players.values()].filter(t=>t.hp>0&&!t.disconnectedUntil&&!t.jump);
 const near=(t,p)=>dist(t,p)<3.8&&Math.abs(t.y-p.y)<2&&ctx.sim.visiblePoint(t,{...p,y:p.y+1.2});
 for(const p of live){p.onObjective=false;p.carrier=false;}
 for(const [i,f] of r.flags.entries()){
  if(f.bearer){
   const p=r.players.get(f.bearer);
   if(!live.includes(p)){
    if(r.atlas&&ctx.map.floor(f.pos.x,f.pos.z)==null){reset(f);continue;}
    const relay=relays.get(f);
    if(relay){
     const remaining=dist(f.pos,relay.target);
     if(relay.best-remaining>=5)relay.contributors.add(f.bearer);
     relay.best=Math.min(relay.best,remaining);
    }
    f.bearer='';f.reset=r.atlas?5:8;continue;
   }
   f.pos=pos(p);p.onObjective=true;p.carrier=true;
   if(p.moduleEnds)p.moduleEnds[1]=0;
  }else{
   if(f.reset>0){
    f.reset-=dt;
    if(f.reset<=0||live.some(t=>t.team===i&&near(t,f.pos))){reset(f);continue;}
   }
   const thief=live.find(t=>t.team!==i&&near(t,f.pos));
   if(thief){
    const target=r.flags[thief.team].home;
    if(!relays.has(f))relays.set(f,{target,best:dist(f.pos,target),contributors:new Set()});
    thief.carrier=true;
    f.bearer=thief.id;f.reset=0;f.pos=pos(thief);thief.onObjective=true;
    // A fresh theft gives the carrier a short escape window. Throttle repeated pickups by the same player.
    if(thief.relayAt==null||r.elapsed-thief.relayAt>24){
     thief.relayAt=r.elapsed;thief.protectedUntil=Math.max(thief.protectedUntil||0,r.elapsed+3);
     thief.shield=Math.min(thief.maxShield,thief.shield+(r.atlas?130:45));
    }}
  }
 }
 for(const f of r.flags)if(f.bearer){
  const p=r.players.get(f.bearer),home=r.flags[p.team];
  if(!home.bearer&&!home.reset&&near(p,home.home)){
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
   if(r.scores[p.team]>=3){r.finished=true;r.early=true;r.projectiles.length=0;return;}
  }
 }
 if(r.atlas===titans.ATLAS)titans.drones(r,dt);
 if(r.atlas&&r.gold&&ctx.map.floor(r.gold.p.x,r.gold.p.z)==null)r.gold=null;
 if(r.elapsed>=r.nextDrop){
  const spots=ctx.drops||[];
  if(spots.length)r.gold={p:spots[r.dropNo%spots.length].p,high:20,kind:1+r.dropNo%3};
  r.nextDrop+=40;r.dropNo++;
 }
 if(r.gold){
  r.gold.high=Math.max(0,r.gold.high-4*dt);
  const pick=!r.gold.high&&live.find(t=>near(t,r.gold.p));
  if(pick){pick.wing=r.gold.kind;pick.wingUntil=r.elapsed+14;r.gold=null;}
 }
 for(const p of r.players.values()){
  if(p.hp<=0||p.wingUntil<=r.elapsed){p.wing=0;continue;}
  if(p.wing===1)p.hp=Math.min(p.maxHP,p.hp+dt*9);
  if(p.wing===3)p.shield=Math.min(p.maxShield,p.shield+dt*15);
 }
}
function packet(r,p){
 if(r.atlas)return {title:atlas.names[r.atlas],atlas:r.atlas,night:r.night,...r.field,
  flags:r.flags,walls:[],gold:r.gold||null,drone:p?.wing||0,boost:p?.wing?Math.max(0,p.wingUntil-r.elapsed):0,
  weather:.5-.5*Math.cos(r.elapsed*.107+(r.atlas===4?2:0))};
 return {title:sectors[r.map].title,...iron.packet(r,p),flags:r.flags,walls:r.walls,gold:r.gold||null,
  drone:p?.wing||0,boost:p?.wing?Math.max(0,p.wingUntil-r.elapsed):0,weather:.5-.5*Math.cos(r.elapsed*.093)};
}
function season(now=Date.now()){return new Date(now).toISOString().slice(0,7);}
function week(now=Date.now()){return new Date(now-((new Date(now).getUTCDay()+6)%7)*86400000).toISOString().slice(0,10);}
function record(p,t,r){
 const month=r.roundSeason||season(),round=r.week||week();
 if(!p.flagLeague||p.flagLeague.month!==month)p.flagLeague={month,rating:1000,played:0};
 const league=p.flagLeague,won=r.scores[t.team]>r.scores[1-t.team];
 league.played++;league.rating=Math.max(0,league.rating+(r.draw?0:won?20:-12));
 if(!p.flagCup||p.flagCup.round!==round)p.flagCup={round,best:{}};
 const best=p.flagCup.best;
 best[r.map]=Math.max(best[r.map]||0,(won?30:r.draw?10:0)+15*(t.captures||0)+Math.min(10,t.kills));
}
function board(players){
 const month=season(),round=week();
 const rank=players.filter(p=>p.flagLeague?.month===month).map(p=>({name:p.name,value:p.flagLeague.rating})).sort((a,b)=>b.value-a.value).slice(0,5);
 const cup=players.filter(p=>p.flagCup?.round===round).map(p=>({name:p.name,value:Object.values(p.flagCup.best).reduce((a,b)=>a+b,0),maps:Object.keys(p.flagCup.best).length})).sort((a,b)=>b.value-a.value).slice(0,5);
 return {month,round,rank,cup};
}
module.exports={atlasArena:(r,rules)=>atlas.arena(r,rules,routes,faces),capacity,patrolGoal,escorts,remember,sectors,arena,setup,fill,join,steer,advance,packet,record,board,week};
