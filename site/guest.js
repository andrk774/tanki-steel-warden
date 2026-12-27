const guestPilot={"rank": {"level": 1, "ru": "\u041a\u0443\u0440\u0441\u0430\u043d\u0442", "en": "Cadet", "xp": 0, "start": 0, "next": 100}, "assists": 0, "captures": 0, "trainingCompleted": true, "id": "guest-v38", "career": {"battles": 0, "wins": 0, "kills": 0, "deaths": 0}, "avatar": 1, "beta": false, "league": 0, "rating": 0, "name": "\u0413\u043e\u0441\u0442\u044c", "role": "player", "bannedUntil": 0, "mutedUntil": 0, "balance": 0, "tankcoins": 0, "premiumUntil": 0, "cosmetics": [], "containers": {"paint": 0}, "availablePaints": [], "paintOdds": [], "revision": 0, "inventory": ["Wasp", "Hornet", "Hunter", "Viking", "Dictator", "Titan", "Mammoth", "H01", "H02", "H03", "H04", "H05", "H06", "Smoky", "Twins", "Railgun", "Firebird", "M65 Vulcan", "T01", "T02", "T03", "T04", "T05", "T06"], "upgrades": [], "loadout": {"hull": "Titan", "gun": "T01", "paint": ""}, "modules": {"levels": [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], "blueprints": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "slots": [0, 7, 3, 5, 15, 16]}, "lastSeen": "2026-12-22T04:43:04.776Z", "online": true},guestParts={"hull": ["Wasp", "Hornet", "Hunter", "Viking", "Dictator", "Titan", "Mammoth", "H01", "H02", "H03", "H04", "H05", "H06"], "gun": ["Smoky", "Twins", "Railgun", "Firebird", "M65 Vulcan", "T01", "T02", "T03", "T04", "T05", "T06"]};
(()=>{const factories={"./arena.cjs":function(module,require){
'use strict';
const cup=require('./cup.cjs');
const round=require('./round.cjs');
const points=require('./control-points.cjs');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {WebSocketServer,WebSocket}=require('ws');
const {geometry}=require('./geometry.cjs');
const {createSimulation,clamp,wrap}=require('./simulation.cjs');
const {MAPS,advanceTeams,canWatch,participant,league}=require('./matchmaking.cjs');
function roster(room){
 return {type:'roster',players:[...room.players.values()].map(p=>({
  id:p.id,name:p.name||p.id,hull:p.hull,gun:p.gun,kills:p.kills,assists:p.assists||0,captures:p.captures||0,deaths:p.deaths,
  team:p.team,modules:p.moduleSlots||[],livery:p.livery,league:p.league||0,away:!!p.disconnectedUntil,avatar:p.avatar
 }))};
}
const developer=require('./developer.cjs');
const solo=require('./solo.cjs');
const training=require('./training.cjs');
function allowedHost(host,port){return typeof host==='string'&&['127.0.0.1:'+port,'localhost:'+port,'[::1]:'+port].includes(host.toLowerCase());}
function attachArena(server,options={}){
 const base=options.base||path.join(__dirname,'../Builds'),rules=options.rules||JSON.parse(fs.readFileSync(path.join(base,'arena-rules.json'),'utf8'));
 // WebGL guests only need the current battlefield. Keep server startup validation eager.
 const maps=new Map();
 for(const name of MAPS){
  let ctx;
  function build(){
   if(ctx)return ctx;
   const data=options.maps?.[name]||JSON.parse(fs.readFileSync(path.join(base,'arena-'+name+'.json'),'utf8'));
   const map=geometry(data);
   return ctx={data,map,sim:createSimulation(data,map,rules)};
  }
  maps.set(name,options.lazyMaps?{
   get data(){return build().data;},get map(){return build().map;},get sim(){return build().sim;}
  }:build());
 }
 const cupMaps=new Map(),atlasMaps=new WeakMap();
 function contextFor(r){
  if(!r.front)return maps.get(r.map);
  if(r.atlas){
   if(!atlasMaps.has(r))atlasMaps.set(r,cup.atlasArena(r,rules));
   return atlasMaps.get(r);
  }
  if(!cupMaps.has(r.map))cupMaps.set(r.map,cup.arena(r.map,maps.get(r.map).data,rules));
  return cupMaps.get(r.map);
 }
 const rooms=new Map(),wss=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
 const lobby=require('./lobby.cjs').createLobby(rooms,maps);
 const send=(ws,message)=>{if(ws.readyState!==WebSocket.OPEN)return;if(ws.bufferedAmount>262144){ws.terminate();return;}ws.send(JSON.stringify(message));};
 server.on('upgrade',(req,socket,head)=>{
  const port=server.address()?.port;
  if((options.authenticate&&!options.authenticate(req))||req.url!=='/arena'||!(options.publicOrigin?req.headers.host===new URL(options.publicOrigin).host:allowedHost(req.headers.host,port))||(req.headers.origin&&req.headers.origin!==(options.publicOrigin||'http://'+req.headers.host))||wss.clients.size>=32){socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;}
  wss.handleUpgrade(req,socket,head,ws=>{ws.account=options.authenticate?.(req);ws.authValid=()=>!options.authenticate||!!options.authenticate(req);wss.emit('connection',ws);});
 });
 wss.on('connection',ws=>{
  let observer=null;
  let player=null,room=null,lastToken=performance.now(),tokens=60;ws.alive=true;ws.on('pong',()=>{ws.alive=true;});
  const timeout=setTimeout(()=>{if(!player&&!observer)ws.terminate();},5000);
  const reject=reason=>{ws.close(1008,reason);setTimeout(()=>{if(ws.readyState!==WebSocket.CLOSED)ws.terminate();},500);};
  ws.on('message',(buffer,binary)=>{
   if(ws.readyState!==WebSocket.OPEN)return;
   if(!ws.authValid()){reject('Session expired');return;}
   const now=performance.now();tokens=Math.min(60,tokens+(now-lastToken)*.04);lastToken=now;if(--tokens<0){reject('Rate limit');return;}
   let m;try{if(binary)throw Error();m=JSON.parse(buffer.toString());if(!m||Array.isArray(m)||typeof m!=='object')throw Error();}catch{reject('Invalid JSON object');return;}
   if(m.type==='ping'&&(player||observer)&&Number.isFinite(m.sent)){send(ws,{type:'pong',sent:m.sent});return;}
   if(observer){reject('Read only');return;}
   if(m.type==='join'&&!player){
    if(m.revision!==undefined&&m.revision!==3){reject('Client update required');return;}
    if(m.watch!==undefined){
     const r=rooms.get(m.room),friend=r&&[...r.players.values()].find(p=>p.ws.account?.username===m.watch);
     if(m.protocol!==2||!r||m.map!==r.map||!friend||participant(rooms,ws.account?.id)||!canWatch(ws.account,r,friend)){
      reject('Spectator unavailable');return;
     }
     clearTimeout(timeout);observer={ws,friend};(r.observers??=new Set()).add(observer);
     ws.once('close',()=>r.observers.delete(observer));
     send(ws,{type:'welcome',revision:3,canPaint:true,observer:true,id:friend.id,protocol:2,room:m.room,map:r.map});
     send(ws,roster(r));return;
    }
    const sim=maps.get(m.map)?.sim;
    if(m.solo!==undefined&&(!Number.isInteger(m.solo)||![0,1,2,5,6,7,8,9].includes(m.solo)||!Number.isInteger(m.difficulty)||m.difficulty<0||m.difficulty>2||m.practice)){reject('Invalid solo operation');return;}
    if(m.protocol!==2||typeof m.room!=='string'||!/^[-A-Za-z0-9_]{1,24}$/.test(m.room)||!sim||!sim.hulls.has(m.hull)||!sim.weapons.has(m.gun)){reject('Invalid protocol, map or loadout');return;}
    if(ws.account&&(!ws.account.inventory.includes(m.hull)||!ws.account.inventory.includes(m.gun))){reject('Equipment is not owned');return;}
    const previous=ws.account&&[...rooms.values()].flatMap(r=>[...r.players.values()].filter(p=>p.accountId===ws.account.id).map(p=>({r,p})))[0];
    if(previous){
     const {r,p}=previous;
     if(r===rooms.get(m.room)&&r.map===m.map&&p.disconnectedUntil>now&&p.ws.readyState!==WebSocket.OPEN){
      room=r;player=p;player.ws=ws;player.disconnectedUntil=0;player.lastInput=now;clearTimeout(timeout);
      send(ws,{type:'welcome',revision:3,canPaint:true,protocol:2,id:p.id,room:m.room,map:r.map,practice:!!r.practice,resumed:true,developer:r.atlas!==8&&developer.permitted(ws.account,r)});return;
     }
     reject('Account already in battle');return;
    }
    let candidate=rooms.get(m.room);
    const seat=candidate?.seats?.get(ws.account?.id);
    if((candidate?.front||m.room.startsWith('cup-'))&&(!candidate?.front||!ws.account||!(candidate.reservations?.get(ws.account.id)>Date.now()))){reject('Cup reservation required');return;}
    if((candidate?.teamBattle&&!candidate.front||m.room.startsWith('mm-'))&&(!seat||seat.until<=Date.now()||m.solo!==undefined)){
     reject('Reservation required');return;
    }
    if(candidate&&(candidate.solo!==undefined||m.solo!==undefined)){reject('Private solo operation');return;}
    const practice=m.practice===true;
    if(practice&&ws.account?.role!=='owner'){reject('Owner required for practice');return;}
    if(candidate&&!!candidate.practice!==practice){reject('Room type mismatch');return;}
    lobby.cleanup();candidate=rooms.get(m.room);
    if(candidate&&(!lobby.canJoin(candidate,ws.account?.id)||candidate.finished||candidate.map!==m.map)){send(ws,{type:'error',message:'Room full, finished or uses another map.'});reject('Room unavailable');return;}
    room=candidate||{id:crypto.randomUUID(),practice,solo:m.solo,map:m.map,players:new Map(),elapsed:0,started:false,finished:false,shots:[],projectiles:[]};
    const level=part=>Math.max(0,Math.min(3,ws.account?.upgrades?.find(u=>u.part===part)?.level||0));
    player={id:crypto.randomBytes(8).toString('hex'),accountId:ws.account?.id,activeSeconds:0,hull:m.hull,gun:m.gun,hullLevel:level(m.hull),gunLevel:level(m.gun),ws,kills:0,assists:0,captures:0,startXP:ws.account?.xp||0,matchXP:0,deaths:0,lastInput:now,hp:0,moduleSlots:ws.account?.modules?.slots.slice(),moduleLevels:ws.account?.modules?.levels.slice()};
    if(!(room.front?cup.join(room,player,contextFor(room)):sim.spawn(player,room))){player=null;reject('No free spawn');return;}
    player.name=ws.account?.name;player.league=league(ws.account);player.avatar=ws.account?.avatar;
    if(seat){player.team=seat.team;room.seats.delete(player.accountId);player.protectedUntil=room.elapsed+2;}
    room.players.set(player.id,player);
    lobby.consume(room,ws.account?.id);
    if(room.front)cup.fill(room,contextFor(room).sim);
    if(room.mode==='points'&&!room.points)points.install(room,maps.get(m.map).data,sim);
    if(room.solo===7)training.install(room,player);
    else if(room.solo!==undefined){try{solo.install(room,sim,maps.get(m.map).data,m.difficulty);}catch{room=null;player=null;reject('Solo map unavailable');return;}}
    rooms.set(m.room,room);clearTimeout(timeout);send(ws,{type:'welcome',revision:3,canPaint:true,protocol:2,id:player.id,room:m.room,map:m.map,practice:!!room.practice,developer:room.atlas!==8&&developer.permitted(ws.account,room)});return;
   }
   if(m.type==='livery'&&player){
    // Only this socket's pilot, never an account or an ID supplied by the client.
    // Two paint series for the equipped parts followed by 17 module finishes.
    if(typeof m.livery==='string'&&/^[0-9]{19}$/.test(m.livery)&&Object.keys(m).length===2)
     player.livery=m.livery==='0000000000000000000'?undefined:m.livery;
    return;
   }
   if(m.type==='rematch'&&player){if(room.front)return;round.vote(room,player,maps.get(room.map));return;}
   if(m.type==='signal'&&player){
    if(room.teamBattle&&room.started&&!room.finished&&room.points?.[m.point]&&Number.isInteger(m.point)
       &&now>=(player.nextSignal||0)&&['defend','attack','help'].includes(m.kind)){
     player.nextSignal=now+3000;
     for(const ally of room.players.values())if(ally.team===player.team&&!ally.disconnectedUntil)
      send(ally.ws,{type:'signal',point:m.point,kind:m.kind,name:player.name});
    }
    return;
   }
   if(m.type==='skill'&&player){if(room.atlas===8)require('./mobility.cjs').use(room,player,contextFor(room),m.skill);return;}
   if(m.type==='pass'&&player){if(room.atlas===8)require('./rebirth.cjs').pass(room,player,contextFor(room));return;}
   if(m.type==='developer'&&player&&room.atlas!==8){const result=developer.command(ws.account,room,player,m,maps.get(room.map).map,now);send(ws,{type:'developer-result',...result});return;}
   if(m.type==='repeat-step'&&player&&room.solo===7){training.repeat(room,player,m.step,contextFor(room).map);return;}
   if(m.type==='module'&&player&&Number.isInteger(m.slot)&&m.slot>=0&&m.slot<4){const id=player.moduleSlots?.[m.slot];
    if(contextFor(room).sim.activate(room,player,m.slot))player.moduleActivations=(player.moduleActivations||0)+1;
    else{
     const left=Math.ceil((player.moduleReady?.[id]||0)-room.elapsed);
     const reason=room.finished?'Матч завершён':!room.started?'Дождитесь старта':player.hp<=0?'Дождитесь возрождения':
      room.atlas===8&&player.empUntil>room.elapsed?'Модули отключены ЭМИ':
      room.atlas===8&&player.flipped?'Сначала поднимите машину':
      room.atlas===8&&(player.falling||player.flight||(player.jump||player.perch)&&[0,8,12,14].includes(id))?'Для установки нужна земля':
      left>0?'Перезарядка · '+left+' с':'Лимит устройств';
     send(ws,{type:'notice',message:reason});
    }
    return;}
   if(m.type==='input'&&player&&[m.drive,m.turn,m.aim,m.pitch].every(v=>Number.isFinite(v)&&Math.abs(v)<10000)&&typeof m.fire==='boolean'){
    player.drive=clamp(m.drive,-1,1);player.turn=clamp(m.turn,-1,1);player.desiredAim=wrap(m.aim);player.pitch=clamp(m.pitch,-.6,.6);player.fire=m.fire;player.lastInput=now;return;
   }
   reject('Invalid message');
  });
  ws.on('close',code=>{clearTimeout(timeout);if(room&&player&&player.ws===ws){
   player.drive=player.turn=player.speed=0;player.fire=false;
   if(code!==1000&&code!==1008&&ws.authValid())player.disconnectedUntil=performance.now()+30000;
   else room.players.delete(player.id);
   if(!room.players.size&&!room.seats?.size&&!room.reservations?.size){
    for(const o of room.observers||[])o.ws.close(1000,'Match ended');
    for(const [name,r]of rooms)if(r===room)rooms.delete(name);
   }
  }});ws.on('error',()=>{});
 });
 // Bound catch-up work under overload. Time follows the monotonic server clock,
 // never client timestamps; a stalled process cannot produce an unbounded burst.
 let previous=performance.now(),accumulator=0,ticks=0,maxTickMs=0;
 const timer=setInterval(()=>{
  const start=performance.now(),now=start;accumulator+=Math.min(.25,(now-previous)/1000);previous=now;
  lobby.cleanup();
  while(accumulator>=.05){accumulator-=.05;ticks++;for(const room of rooms.values()){
   for(const p of room.players.values()){
    if(p.bot)continue;
    if(p.disconnectedUntil){if(now>=p.disconnectedUntil||!p.ws.authValid())room.players.delete(p.id);continue;}
    if(!p.ws.authValid())p.ws.terminate();
   }
   if(room.seats)for(const [id,seat] of room.seats)if(seat.until<=Date.now())room.seats.delete(id);
   if(![...room.players.values()].some(p=>!p.bot)){
    if(room.seats?.size||room.reservations?.size)continue;
    for(const o of room.observers||[])o.ws.close(1000,'Match ended');
    for(const [name,r]of rooms)if(r===room)rooms.delete(name);continue;}
   const context=contextFor(room);
   if(room.front&&!room.finished){
    if(room.players.size<cup.capacity(room))cup.fill(room,context.sim);
    cup.steer(room,context,now);
   }
   if(room.solo!==undefined&&room.solo!==7&&!room.finished)solo.steer(room,context.map,now,context.sim);
   context.sim.tick(room,.05,now);
   if(room.mode==='points'){
    points.advance(room,context.sim,.05);
    if(room.finished&&!room.rewardSettled)points.finalize(room);
   }
   if(room.front)cup.advance(room,context,.05);else advanceTeams(room);
   if(room.solo===7)training.advance(room,[...room.players.values()].find(p=>!p.bot),context.map);
   else if(room.solo!==undefined)solo.advance(room,context.sim,.05);
   if(room.solo!==7)require('./supply-drops.cjs').tick(room,context.data,context.map,(...args)=>{
    try{return options.collectDrop?.(...args);}catch{console.error('Drop deferred');return false;}
   });
   if(room.started&&!room.finished)for(const p of room.players.values())if(!p.bot&&!p.disconnectedUntil&&p.hp>0&&now-p.lastInput<500&&(p.onObjective||Math.abs(p.drive)>.1||Math.abs(p.turn)>.1||p.fire))p.activeSeconds+=.05;
   if(room.finished){
    round.finish(room);
    if(!room.retryAt||now>=room.retryAt){
     try{options.settle?.(room);}catch{room.retryAt=now+3000;console.error('Settlement deferred');}
    }
   }
  }}
  for(const room of rooms.values()){
   const table=room.lastRosterSize!==room.players.size||!room.nextRoster||room.nextRoster<=now;
   const board=table?roster(room):null;
   if(table){room.nextRoster=now+1000;room.lastRosterSize=room.players.size;}
   for(const p of room.players.values()){
    if(p.bot||p.disconnectedUntil)continue;
    // On a slow guest device there may be several ticks between input frames.
    // Skip the complete player/ability projection, but retain a bounded FX queue.
    const ready=!room.front||p.sentInput!==p.lastInput||!p.sentAt||now-p.sentAt>=500;
    if(room.front&&!room.observers?.size&&!room.observers?.length&&(!ready||p.ws.bufferedAmount>=65536)){
     if(room.shots.length){
      const queue=p.pendingFx??=[];
      for(const shot of room.shots)queue.push(shot);
      if(queue.length>12)queue.splice(0,queue.length-12);
     }
     if(board&&p.ws.bufferedAmount<65536)send(p.ws,board);
     continue;
    }
    const packet=contextFor(room).sim.packet(room,p);
    if(room.front)packet.cup=cup.packet(room,p);
    packet.tick=ticks;packet.match=room.id;
    packet.activeSeconds=Math.floor(p.activeSeconds||0);
    packet.requiredSeconds=options.guestLeague&&room.atlas===8?10:room.practice||room.closed||room.solo===7?0:room.solo===undefined?60:30;
    if(room.finished){
     if(options.onRoundEnd&&!room.summarySent){
      room.summarySent=true;
      options.onRoundEnd({match:room.id,atlas:room.atlas,sport:room.sport||0,sector:room.sector||0,activeSeconds:Math.floor(p.activeSeconds||0),won:room.scores?.[p.team]>room.scores?.[1-p.team],draw:!!room.draw,xp:Math.max(0,Math.floor(p.matchXP||0)),kills:p.kills||0,captures:p.captures||0});
     }
     packet.captureLog=room.captureLog;
     packet.rematch=!room.front&&round.canRepeat(room);
     packet.votes=[...room.players.values()].filter(t=>t.repeat).length;
     packet.voted=!!p.repeat;
    }
    // Pace large CTF snapshots to the receiving game's input frames.
    // A slow renderer still receives fresh state twice per second.
    if(!room.front || p.ws.bufferedAmount<65536){
     if(ready){
      if(p.pendingFx?.length){
       send(p.ws,{...packet,shots:p.pendingFx.concat(packet.shots)});
       p.pendingFx.length=0;
      }else send(p.ws,packet);
      if(room.front){p.sentInput=p.lastInput;p.sentAt=now;}
     }
     if(board)send(p.ws,board);
    }
    for(const o of room.observers||[])if(o.friend===p){
     if(!o.ws.authValid()||!canWatch(o.ws.account,room,p)&&!room.finished){o.ws.close(1000,'Viewing ended');continue;}
     send(o.ws,packet);if(board)send(o.ws,board);
     if(room.finished)o.ws.close(1000,'Match ended');
    }
   }
   for(const o of room.observers||[])if(!room.players.has(o.friend.id)||o.friend.disconnectedUntil)o.ws.close(1000,'Friend left');
   room.shots.length=0;
  }
  maxTickMs=Math.max(maxTickMs,performance.now()-start);
 },50);
 const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},10000);
 server.on('close',()=>{clearInterval(timer);clearInterval(heartbeat);for(const ws of wss.clients)ws.terminate();wss.close();});
 return {rooms,maps,rules,wss,lobby,stats:()=>({ticks,maxTickMs,connections:wss.clients.size,rooms:rooms.size})};
}
module.exports={attachArena,geometry,allowedHost};

},
"./cup.cjs":function(module,require){
'use strict';
const {geometry}=require('./geometry.cjs');
const {createSimulation,wrap}=require('./simulation.cjs');
const rebirth=require('./rebirth.cjs');
const mobility=require('./mobility.cjs');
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
 if(r.sport)rebirth.setup(r,ctx);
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
 const bot=side.filter(t=>t.bot).sort((a,b)=>Number(rebirth.marked(r,a))-Number(rebirth.marked(r,b)))[0];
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
// Limit simultaneous bot effects on mobile. A team spends one tactical action
// every five seconds at most. Pilots keep independent cooldowns through respawns.
function tactics(r,p,seen,ctx){
 if(!r.started||r.elapsed<9||r.finished||p.empUntil>r.elapsed)return;
 const next=r.botTactics??=[0,0];
 if(next[p.team]>r.elapsed)return;
 let action;
 if(p.flipped)action='jump';
 else if(seen){
  const range=dist(p,seen);
  if(range<17&&(seen.barrierUntil>r.elapsed||seen.combatUntil>r.elapsed))action='emp';
  else if(p.protectedUntil<=r.elapsed&&(p.carrier||p.hp<p.maxHP*.52))action='shield';
  else if(range<24&&p.botIndex%3===1)action='drone';
 }
 if(action&&mobility.use(r,p,ctx,action))next[p.team]=r.elapsed+5;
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
   const score=Math.sqrt(d)+(t.shield?6:0)+9*t.hp/(t.maxHP||t.hp)-(t.carrier||t.medic||t.boss||r.champions?.[t.team]===t.id?14:0);
   if(score<best&&ctx.sim.visiblePoint(bot,{...t,y:t.y+1.2})){seen=t;best=score;}
  }
  if(r.atlas===titans.ATLAS)tactics(r,bot,seen,ctx);
  const lastSeen=remember(bot,seen,r.elapsed);
  const carrying=(r.ball||foe).bearer===bot.id;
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
  if(r.atlas&&!r.sport&&!(bot.padReady>r.elapsed)){
   const sign=Math.sign(bot.x);
   const returnRoute=carrying&&sign!==Math.sign(own.home.x)&&Math.abs(bot.x)>29;
   const raidRoute=!foe.bearer&&!defend&&!rescue&&!guard&&bot.botIndex%4===2&&sign===Math.sign(own.home.x);
   if(returnRoute||raidRoute)goal={x:sign*49,y:own.home.y,z:-41};
  }
  if(r.sport)goal=rebirth.goal(r,bot,seen);
  let step=ctx.path(bot,goal)||goal;
  if(carrying && dist(bot,goal)<6)step=goal;
  let dx=step.x-bot.x,dz=step.z-bot.z;
  for(const t of players)if(t!==bot&&t.hp>0&&dist(t,bot)<6){
   const yieldWay=bot.medic ? .05 : (t.medic || (r.operation&&!t.bot) || (r.ball||foe).bearer===t.id) ? 3 : .35;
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
function advance(r,ctx,dt){
 if(!r.started||r.finished)return;
 if(r.atlas)ctx.step(dt);
 if(r.operation)return iron.advance(r,ctx,dt);
 const live=[...r.players.values()].filter(rebirth.grounded);
 const near=(t,p)=>dist(t,p)<3.8&&Math.abs(t.y-p.y)<2&&ctx.sim.visiblePoint(t,{...p,y:p.y+1.2});
 rebirth.advance(r,ctx,dt,live,near);
 if(r.finished)return;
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
 if(r.atlas)return {title:atlas.names[r.atlas],atlas:r.atlas,night:r.night,...r.field,...rebirth.packet(r,p),
  flags:r.flags,walls:[],gold:r.gold||null,drone:p?.wing||0,boost:p?.wing?Math.max(0,p.wingUntil-r.elapsed):0,
  weather:.5-.5*Math.cos(r.elapsed*.107+(r.atlas===4?2:0))};
 return {title:sectors[r.map].title,...iron.packet(r,p),...rebirth.packet(r,p),flags:r.flags,walls:r.walls,gold:r.gold||null,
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

},
"./geometry.cjs":function(module,require){
'use strict';
const V={add:(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z}),sub:(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}),mul:(a,s)=>({x:a.x*s,y:a.y*s,z:a.z*s}),dot:(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,cross:(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})};
V.length=a=>Math.hypot(a.x,a.y,a.z);V.unit=a=>V.mul(a,1/(V.length(a)||1));
const up={x:0,y:1,z:0};
function sphere(o,d,c,r){const q=V.sub(o,c),b=V.dot(q,d),cc=V.dot(q,q)-r*r;if(cc<=0)return 0;const h=b*b-cc;if(h<0)return Infinity;const t=-b-Math.sqrt(h);return t>=0?t:Infinity;}
function capsule(o,d,a,b,r){
 const ba=V.sub(b,a),oa=V.sub(o,a),bb=V.dot(ba,ba);if(bb<1e-9)return sphere(o,d,a,r);
 const bd=V.dot(ba,d),bo=V.dot(ba,oa),A=bb-bd*bd,B=bb*V.dot(d,oa)-bo*bd,C=bb*V.dot(oa,oa)-bo*bo-r*r*bb,h=B*B-A*C;
 const axis=V.add(a,V.mul(ba,Math.max(0,Math.min(1,bo/bb))));if(V.length(V.sub(o,axis))<=r)return 0;
 let t=Infinity;if(h>=0&&Math.abs(A)>1e-9){const n=(-B-Math.sqrt(h))/A,y=bo+n*bd;if(n>=0&&y>0&&y<bb)t=n;}
 return Math.min(t,sphere(o,d,a,r),sphere(o,d,b,r));
}
function geometry(data){
 const index=new Map(),navIndex=new Map(),boundaries=new Map(),edgeIndex=new Map();
 function addIndex(map,item,a,b,c=a,r=0){for(let x=Math.floor((Math.min(a.x,b.x,c.x)-r)/16);x<=Math.floor((Math.max(a.x,b.x,c.x)+r)/16);x++)for(let z=Math.floor((Math.min(a.z,b.z,c.z)-r)/16);z<=Math.floor((Math.max(a.z,b.z,c.z)+r)/16);z++){const k=x+','+z;if(!map.has(k))map.set(k,[]);map.get(k).push(item);}}
 const point=(t,i)=>({x:t[i],y:t[i+1],z:t[i+2]});
 function triangles(values,target){const all=[];for(let i=0;i<values.length;i+=9){const t={a:point(values,i),b:point(values,i+3),c:point(values,i+6)};// Conservative bounds include the barycentric tolerance used by inside().
 const pad=1e-5+4e-6*Math.max(Math.abs(t.b.x-t.a.x),Math.abs(t.c.x-t.a.x),Math.abs(t.b.z-t.a.z),Math.abs(t.c.z-t.a.z));
 t.left=Math.min(t.a.x,t.b.x,t.c.x)-pad;t.right=Math.max(t.a.x,t.b.x,t.c.x)+pad;
 t.near=Math.min(t.a.z,t.b.z,t.c.z)-pad;t.far=Math.max(t.a.z,t.b.z,t.c.z)+pad;
 t.n=V.unit(V.cross(V.sub(t.b,t.a),V.sub(t.c,t.a)));all.push(t);addIndex(target,t,t.a,t.b,t.c);}return all;}
 triangles(data.walls||[],index);const nav=triangles(data.nav,navIndex);
 const key=p=>[p.x,p.y,p.z].map(v=>Math.round(v*10000)).join(',');
 for(const t of nav)for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){const k=[key(a),key(b)].sort().join('|');if(boundaries.has(k))boundaries.delete(k);else boundaries.set(k,{a,b});}
 for(const edge of boundaries.values())addIndex(edgeIndex,edge,edge.a,edge.b);
 for(const s of data.spheres||[])addIndex(index,{sphere:s},s.center,s.center,s.center,s.radius);
 for(const s of data.capsules||[])addIndex(index,{capsule:s},s.a,s.b,s.a,s.radius);
 // Queries are synchronous. Keep the original cell order for equal-distance hits.
 const empty=[],scratch=[];
 let stamp=0;
 function candidates(map,a,b,r=0){
  const x0=Math.floor((Math.min(a.x,b.x)-r)/16),x1=Math.floor((Math.max(a.x,b.x)+r)/16);
  const z0=Math.floor((Math.min(a.z,b.z)-r)/16),z1=Math.floor((Math.max(a.z,b.z)+r)/16);
  if(x0===x1&&z0===z1)return map.get(x0+','+z0)||empty;
  stamp++;scratch.length=0;
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
   for(const t of map.get(x+','+z)||empty)if(t.stamp!==stamp){t.stamp=stamp;scratch.push(t);}
  }
  return scratch;
 }
 function sample(x,z,y){let best=null,delta=Infinity;for(const t of navIndex.get(Math.floor(x/16)+','+Math.floor(z/16))||[]){const {a,b,c}=t,den=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(den)<1e-9)continue;const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/den,v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/den,w=1-u-v;if(Math.min(u,v,w)<-1e-5)continue;const h=u*a.y+v*b.y+w*c.y;if(Math.abs(h-y)<delta){delta=Math.abs(h-y);best={height:h,normal:t.n.y<0?V.mul(t.n,-1):t.n};}}return best;}
 function inside(p,t){const a=V.sub(t.b,t.a),b=V.sub(t.c,t.a),v=V.sub(p,t.a),aa=V.dot(a,a),ab=V.dot(a,b),bb=V.dot(b,b),va=V.dot(v,a),vb=V.dot(v,b),den=aa*bb-ab*ab;if(den<1e-12)return false;const u=(bb*va-ab*vb)/den,w=(aa*vb-ab*va)/den;return u>=-1e-6&&w>=-1e-6&&u+w<=1.000001;}
 function cast(o,d,range,r=0){let distance=range,normal=null;const end=V.add(o,V.mul(d,range));
  const left=Math.min(o.x,end.x)-r,right=Math.max(o.x,end.x)+r,near=Math.min(o.z,end.z)-r,far=Math.max(o.z,end.z)+r;
  for(const t of candidates(index,o,end,r)){
  if(t.a&&(left>t.right||right<t.left||near>t.far||far<t.near))continue;
  let hit=Infinity,n=up;
  if(t.sphere){hit=sphere(o,d,t.sphere.center,t.sphere.radius+r);n=V.unit(V.sub(V.add(o,V.mul(d,hit)),t.sphere.center));}
  else if(t.capsule){const s=t.capsule;hit=capsule(o,d,s.a,s.b,s.radius+r);const p=V.add(o,V.mul(d,hit)),ba=V.sub(s.b,s.a);n=V.unit(V.sub(p,V.add(s.a,V.mul(ba,Math.max(0,Math.min(1,V.dot(V.sub(p,s.a),ba)/V.dot(ba,ba)))))));}
  else {
   n=t.n;const denom=V.dot(n,d),height=V.dot(n,V.sub(o,t.a));
   if(r>0&&Math.abs(height)<=r&&inside(V.sub(o,V.mul(n,height)),t))hit=0;
   if(Math.abs(denom)>1e-9)for(const side of r>0?[-r,r]:[0]){const at=(side-height)/denom;if(at>=0&&inside(V.sub(V.add(o,V.mul(d,at)),V.mul(n,side)),t))hit=Math.min(hit,at);}
   if(r>0)hit=Math.min(hit,capsule(o,d,t.a,t.b,r),capsule(o,d,t.b,t.c,r),capsule(o,d,t.c,t.a,r));
  }
  if(hit>=0&&hit<distance){distance=hit;normal=V.dot(n,d)>0?V.mul(n,-1):n;}
 }return {distance,normal};}
 function navHit(p,dx,dz){let fraction=1,edge=null;const end={x:p.x+dx,y:p.y,z:p.z+dz};for(const e of candidates(edgeIndex,p,end)){const ex=e.b.x-e.a.x,ez=e.b.z-e.a.z,den=dx*ez-dz*ex;if(Math.abs(den)<1e-10)continue;const ax=e.a.x-p.x,az=e.a.z-p.z,t=(ax*ez-az*ex)/den,u=(ax*dz-az*dx)/den;if(t>=0&&t<=fraction&&u>=0&&u<=1&&Math.abs(e.a.y+(e.b.y-e.a.y)*u-p.y)<.85){fraction=t;edge=e;}}return {fraction,edge};}
 function move(p,dx,dz,slide=true){
  const hit=navHit(p,dx,dz),len=Math.hypot(dx,dz);let f=hit.edge?Math.max(0,hit.fraction-.04/(len||1)):1;
  let x=p.x+dx*f,z=p.z+dz*f,h=sample(x,z,p.y);
  if(!h||Math.abs(h.height-p.y)>.8){let lo=0,hi=f;for(let i=0;i<12;i++){const m=(lo+hi)/2,q=sample(p.x+dx*m,p.z+dz*m,p.y);if(q&&Math.abs(q.height-p.y)<=.8)lo=m;else hi=m;}f=Math.max(0,lo-.04/(len||1));x=p.x+dx*f;z=p.z+dz*f;h=sample(x,z,p.y);}
  const result={x,y:h?h.height:p.y,z};
  if(hit.edge&&slide){const tangent=V.unit({x:hit.edge.b.x-hit.edge.a.x,y:0,z:hit.edge.b.z-hit.edge.a.z}),dot=(dx*tangent.x+dz*tangent.z)*(1-f);return move(result,tangent.x*dot,tangent.z*dot,false);}
  return result;
 }
 // Static geometry only. Reuse the ground normal for stationary chassis.
 const lastSupport=new WeakMap();
 function support(p,yaw){
  const prev=lastSupport.get(p);
  if(prev&&prev.x===p.x&&prev.y===p.y&&prev.z===p.z&&prev.yaw===yaw)return prev.normal;
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  const points=[],normals=[];for(const x of [-1.05,1.05])for(const z of [-1.55,1.55]){const pos={x:p.x+x*cos+z*sin,y:p.y+2,z:p.z-x*sin+z*cos},hit=cast(pos,{x:0,y:-1,z:0},4.5);let y=pos.y-hit.distance,n=hit.normal;if(!n){const f=sample(pos.x,pos.z,p.y);if(f){y=f.height;n=f.normal;}}if(n&&n.y>=.65&&Math.abs(y-p.y)<=1.4){points.push({...pos,y});normals.push(n);}}
  let sum={x:0,y:0,z:0};if(points.length>=3)for(let a=0;a<points.length-2;a++)for(let b=a+1;b<points.length-1;b++)for(let c=b+1;c<points.length;c++){let n=V.cross(V.sub(points[b],points[a]),V.sub(points[c],points[a]));if(n.y<0)n=V.mul(n,-1);sum=V.add(sum,n);}
  if(V.length(sum)<1e-5||V.unit(sum).y<.65)sum=normals.reduce(V.add,{x:0,y:0,z:0});const normal=V.length(sum)>1e-5?V.unit(sum):up;
  lastSupport.set(p,{x:p.x,y:p.y,z:p.z,yaw,normal});
  return normal;
 }
 return {floor:(x,z,y)=>sample(x,z,y)?.height??null,sample,cast,wallDistance:(o,d,r)=>cast(o,d,r).distance,move,support};
}
module.exports={geometry,V,sphere,capsule};

},
"./simulation.cjs":function(module,require){
'use strict';
// Authoritative, fixed-step simulation. All tunable equipment values are exported
// from BattleRules by Unity; clients send controls, never health or hit results.
const iron=require('./iron.cjs');
const titans=require('./titans.cjs');
const mobility=require('./mobility.cjs');
const {V,capsule}=require('./geometry.cjs');
const {weaponBase}=require('./equipment-series.cjs');
const progression=require('./progression.cjs');
const points=require('./control-points.cjs');
const modules=require('./combat-modules.cjs');
const developer=require('./developer.cjs');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const approach=(a,b,s)=>a+clamp(b-a,-s,s),rad=Math.PI/180;
// Object bits 0..11 correspond to Checkpoints, 12..19 to ZoneProps.
const scenery=Array.from({length:12},(_,i)=>[(i<6?-1:1)*(i%3?43:48),-35+(i%6)*14,i%3?.86:2.65])
 .concat([[-32,-12,1.6],[32,12,1.6],[-16,38,2],[16,-38,2],[-36,12,2.4],[36,-12,2.4],[-16,-48,4],[16,48,4],[42,45,4.7],[-42,-45,4.7]]);
// Match SandboxBattle.GroundGrip. Both tracks sample the map independently.
function groundGrip(map,x){
 const a=Math.abs(x);
 if(map==='StationBattle')return .72+.28*clamp((a-2)/3,0,1);
 if(map==='MesaBattle')return 1-.34*clamp((a-34)/9,0,1);
 if(map==='BreakwaterBattle')return .55+.32*clamp((a-10)/4,0,1);
 if(map==='PolarBattle'||map==='AuroraBattle'||map==='GlacierBattle')return .55+.32*clamp((a-10)/4,0,1);
 if(map==='PripyatBattle'||map==='ChernobylBattle')return 1-.27*clamp((a-28)/4,0,1);
 return 1;
}
function zone(room){return room.map==='ChernobylBattle'||room.map==='PripyatBattle';}
// Segment/box intersection. The shot can graze a corner or pass above the prop.
function breakPath(room,a,b,reach){
 if(!zone(room)||room.warming||!a||!b)return;
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 for(let i=0;i<scenery.length;i++){
  if(room.rubble&(1<<i))continue;
  const [x,z,h]=scenery[i];
  const rx=(i>=20?2.24:i>=18?4:i>=16?2.4:i>=12?1.05:i%3?.41:1.3)+reach;
  const rz=(i>=20?1.98:i>=18?.9:i>=16?.32:i>=12?2.2:1.3)+reach;
  let lo=0,hi=1;
  function interval(origin,d,min,max){
   if(Math.abs(d)<1e-8)return origin>=min&&origin<=max;
   const u=(min-origin)/d,v=(max-origin)/d;
   lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
   return hi>=lo;
  }
  if(!interval(a.x,dx,x-rx,x+rx)||!interval(a.z,dz,z-rz,z+rz)||!interval(a.y,dy,-reach-.2,h+reach))continue;
  // Leave the span open below the walkway, except at its two pillars.
  if((i===18||i===19) && reach<3){
   const maxY=Math.max(a.y+dy*lo,a.y+dy*hi);
   const edge=Math.max(Math.abs(a.x+dx*lo-x),Math.abs(a.x+dx*hi-x));
   if(maxY<3-reach && edge<3.38-reach)continue;
  }
  room.rubble=(room.rubble||0)|(1<<i);
 }
}
// Squared diameter of the circle enclosing a 3.2 x 4.6 hull, rounded up.
function nearHull(a,b){
 const x=a.x-b.x,z=a.z-b.z;
 return x*x+z*z<=(a.scale||b.scale?51:31.401);
}
function contact(a,b){
 if(!nearHull(a,b))return null;
 if(Math.abs(a.y-b.y)>2.1)return null;
 const ar={x:Math.cos(a.yaw),y:0,z:-Math.sin(a.yaw)},af={x:Math.sin(a.yaw),y:0,z:Math.cos(a.yaw)},br={x:Math.cos(b.yaw),y:0,z:-Math.sin(b.yaw)},bf={x:Math.sin(b.yaw),y:0,z:Math.cos(b.yaw)},d=V.sub(a,b);
 let depth=Infinity,result=null;
 for(const axis of [ar,af,br,bf]){const overlap=1.6*((a.scale||1)*Math.abs(V.dot(ar,axis))+(b.scale||1)*Math.abs(V.dot(br,axis)))+2.3*((a.scale||1)*Math.abs(V.dot(af,axis))+(b.scale||1)*Math.abs(V.dot(bf,axis)))-Math.abs(V.dot(d,axis));if(overlap<=0)return null;if(overlap<depth){depth=overlap;result=V.mul(axis,V.dot(d,axis)>=0?overlap:-overlap);}}
 return result;
}
// Unity's tank collider is an upright 3.2 x 2.2 x 4.6 box. Swept spheres use
// face planes plus rounded edges, not an expanded box with false corner hits.
function tankHit(o,d,p,r=0){
 if(p.scale){
  const scaled=V.add(p,V.mul(V.sub(o,p),1/p.scale));
  return p.scale*tankHit(scaled,d,{x:p.x,y:p.y,z:p.z,yaw:p.yaw},r/p.scale);
 }
 const q=V.sub(o,{x:p.x,y:p.y+1.1,z:p.z}),c=Math.cos(p.yaw),s=Math.sin(p.yaw),origin=[q.x*c-q.z*s,q.y,q.x*s+q.z*c],dir=[d.x*c-d.z*s,d.y,d.x*s+d.z*c],half=[1.6+r,1.1+r,2.3+r];let lo=0,hi=Infinity;
 for(let i=0;i<3;i++){if(Math.abs(dir[i])<1e-9){if(Math.abs(origin[i])>half[i])return Infinity;continue;}let a=(-half[i]-origin[i])/dir[i],b=(half[i]-origin[i])/dir[i];if(a>b)[a,b]=[b,a];lo=Math.max(lo,a);hi=Math.min(hi,b);if(lo>hi)return Infinity;}if(r===0)return lo;
 const h=[1.6,1.1,2.3],point=a=>({x:a[0],y:a[1],z:a[2]});let nearest=Infinity;
 if(Math.hypot(...origin.map((v,i)=>Math.max(0,Math.abs(v)-h[i])))<=r)return 0;
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){if(Math.abs(dir[axis])<1e-9)continue;const t=(sign*(h[axis]+r)-origin[axis])/dir[axis];if(t>=0&&origin.every((v,i)=>i===axis||Math.abs(v+dir[i]*t)<=h[i]+1e-9))nearest=Math.min(nearest,t);}
 for(let axis=0;axis<3;axis++)for(const u of [-1,1])for(const v of [-1,1]){const a=[0,0,0],b=[0,0,0];a[axis]=-h[axis];b[axis]=h[axis];a[(axis+1)%3]=b[(axis+1)%3]=u*h[(axis+1)%3];a[(axis+2)%3]=b[(axis+2)%3]=v*h[(axis+2)%3];nearest=Math.min(nearest,capsule(point(origin),point(dir),point(a),point(b),r));}
 return nearest;
}
function createSimulation(data,map,rules){
 const hulls=new Map(rules.hulls.map(h=>[h.name,h])),weapons=new Map(rules.weapons.map(w=>[w.name,w])),layouts=new Map(rules.layouts.map(l=>[l.hull+'|'+l.gun,l]));let boltId=0;
 const abilities=modules.createModules(map,damage);
 function spawn(p,room){

  const live=[...room.players.values()].filter(o=>o!==p&&o.hp>0),choices=data.spawns.filter(s=>live.every(o=>Math.hypot(s.x-o.x,s.z-o.z)>8));if(!choices.length)return false;
  const dist=s=>Math.min(1e6,...live.map(o=>Math.hypot(s.x-o.x,s.z-o.z)));// Prefer cover from nearby enemies, but keep a fallback on crowded maps.
  const risk=s=>live.filter(o=>(!room.teamBattle&&room.solo===undefined||o.team!==p.team)
   &&Math.hypot(o.x-s.x,o.z-s.z)<32&&visiblePoint(o,{...s,y:s.y+1})).length;
  if(room.front){
   const home=room.flags[p.team].home;
   const away=room.flags[1-p.team].home;
   const score=s=>{
    const own=Math.hypot(s.x-home.x,s.z-home.z);
    const enemy=Math.hypot(s.x-away.x,s.z-away.z);
    return own+risk(s)*24+(enemy<own?120:0)+(enemy<10?500:0);
   };
   choices.sort((a,b)=>score(a)-score(b));
  }else choices.sort((a,b)=>risk(a)-risk(b)||dist(b)-dist(a));
  // The recovery vehicle starts on the marked pad, protected from spawn overlap.
  if(p.medic&&live.every(t=>Math.hypot(t.x-room.iron.base.x,t.z-room.iron.base.z)>6))
   choices.unshift(room.iron.base);
  p.flight=null;p.falling=0;p.padReady=0;p.contact=null;p.jump=null;p.warp=(p.warp||0)+1;
  p.moduleEnds=Array(17).fill(0);p.empUntil=p.slowUntil=0;
  p.lastEnemy=null;p.stuckSample=null;p.reverseUntil=0;const h=hulls.get(p.hull);
  p.contributions?.clear();
  Object.assign(p,choices[0],{carrier:false,engineUntil:0,trackUntil:0,jamUntil:0,jamReady:0,glance:0,droneUntil:0,yaw:0,aim:0,desiredAim:0,pitch:0,hp:h.hp*(1+.08*(p.hullLevel||0)),maxHP:h.hp*(1+.08*(p.hullLevel||0)),shield:h.shield,maxShield:h.shield,maxSpeed:h.speed*(1+.02*(p.hullLevel||0)),mass:h.mass,speed:0,driftSpeed:0,turnSpeed:0,drive:0,turn:0,fire:false,cooldown:1,reloadDuration:1,charge:0,charging:false,respawn:0,lastHit:-20,impact:{x:0,y:0,z:0},normal:{x:0,y:1,z:0},barrel:0});if(room.operation)iron.spawn(p);
  if(room.atlas===titans.ATLAS){titans.spawn(p);mobility.spawn(p);}
  if(room.atlas)p.yaw=p.aim=p.desiredAim=Math.atan2(-p.x,-p.z);
  return true;
 }
 function trace(room,o,d,range,owner,r=0){let distance=map.cast(o,d,range,r).distance,victim=null;for(const p of room.players.values()){if(p===owner||p.hp<=0)continue;const hit=tankHit(o,d,p,r);if(hit<distance){distance=hit;victim=p;}}return {distance,victim,point:V.add(o,V.mul(d,distance)),impact:distance<range};}
 function damage(room,p,owner,amount,dir,drone=false){
  const titan=room.atlas===titans.ATLAS;
  if(titan&&p.barrierUntil>room.elapsed)return;
  if(room.warming||room.finished||p.hp<=0||modules.active(p,2,room.elapsed)||(room.solo!==undefined||room.teamBattle)&&p.team===owner.team||p.protectedUntil>room.elapsed)return;
  const source=drone?null:weaponBase(owner.gun);
  if(!drone&&(zone(room)||room.front)&&p.shield<=0&&amount>0){
   // A heavy frontal hit can seize the turret ring. Never chain-stun one player.
   const facing=dir.x*Math.sin(p.aim)+dir.z*Math.cos(p.aim);
   if(facing<-.76&&source==='Railgun'&&room.elapsed>=(p.jamReady||0)){
    p.jamUntil=room.elapsed+1.6;p.jamReady=room.elapsed+8;
   }
   const along=dir.x*Math.sin(p.yaw)+dir.z*Math.cos(p.yaw);
   if(Math.abs(along)<.16 && source==='Smoky'){
    amount*=.68;p.glance=(p.glance||0)+1;
   }
   if(along>.65)p.engineUntil=room.elapsed+3;
   else if(Math.abs(along)<.65)p.trackUntil=room.elapsed+2.4;
  }
  if(p.boss&&dir.x*Math.sin(p.yaw)+dir.z*Math.cos(p.yaw)>.5)amount*=1.65;
  amount*=modules.reduction(p,room.elapsed);p.lastHit=room.elapsed;p.incomingYaw=Math.atan2(-dir.x,-dir.z);const before=p.hp,absorbed=Math.min(p.shield,amount);p.shield-=absorbed;p.hp=Math.max(0,p.hp-amount+absorbed);progression.track(room,p,owner,before-p.hp);
  const strength=source==='Railgun'?2.5:source==='Smoky'?1.4:.15;
  if(titan&&!drone)mobility.tip(room,p,dir,strength*2.1/p.mass);
  p.impact=V.add(p.impact,V.mul(V.unit({x:dir.x,y:0,z:dir.z}),strength/p.mass));if(V.length(p.impact)>3)p.impact=V.mul(V.unit(p.impact),3);if(p.hp===0){breakPath(room,p,p,p.boss?9:4.4);p.charge=0;p.charging=false;p.deaths++;p.respawn=room.solo>=5?5:3;p.fire=false;p.speed=0;owner.kills++;if(room.solo===5||room.teamBattle&&room.mode!=='points'&&room.mode!=='ctf')room.scores[owner.team]++;}}
 function rotate(v,angle){return {x:v.x*Math.cos(angle)+v.z*Math.sin(angle),y:v.y,z:-v.x*Math.sin(angle)+v.z*Math.cos(angle)};}
 function muzzle(p){const layout=layouts.get(p.hull+'|'+p.gun),pivot=V.add(p,rotate(V.mul(layout.pivot,p.scale||1),p.yaw));let offset=rotate(V.mul(layout.muzzle,p.scale||1),p.aim);const side=weaponBase(p.gun)==='Twins'?(p.barrel%2===0?-1:1):0;
  if(side)offset=V.add(offset,rotate({x:side*.22,y:0,z:0},p.aim));
  return {pivot,origin:V.add(pivot,offset),side};}
 // Preview and launch must test the same barrel, including the plasma envelope.
 function clearance(m){
  const delta=V.sub(m.origin,m.pivot),length=V.length(delta),direction=V.unit(delta);
  const hit=map.cast(m.pivot,direction,length,m.side?rules.projectileRadius:0);
  return hit.distance<length?V.add(m.pivot,V.mul(direction,hit.distance)):null;
 }
 function fire(room,p){
  p.shotsFired=(p.shotsFired||0)+1;
  if(p.moduleEnds)p.moduleEnds[1]=0;
  const w=weapons.get(p.gun),d={x:Math.sin(p.aim)*Math.cos(p.pitch),y:Math.sin(p.pitch),z:Math.cos(p.aim)*Math.cos(p.pitch)},m=muzzle(p),block=clearance(m);
  if(m.side)p.barrel++;
  p.reloadDuration=p.cooldown=Math.max(.1,w.reload*(p.boss?1.2-.19*room.iron.phase:1)*modules.reload(p,room.elapsed)-(weaponBase(p.gun)==='Railgun'?rules.railCharge:0));p.charge=0;p.charging=false;
  if(block){room.shots.push({id:p.id,gun:p.gun,side:m.side,a:m.pivot,b:block,impact:true});return;}
  if(room.atlas===titans.ATLAS)mobility.recoil(p,d);
  if(weaponBase(p.gun)==='Twins'){
   if(room.projectiles.length<64)room.projectiles.push({id:String(++boltId),owner:p,position:m.origin,direction:d,remaining:w.range,damage:w.damage*(1+.06*(p.gunLevel||0))*modules.damageScale(p,room.elapsed)*(p.botDamage||1)});
   room.shots.push({id:p.id,gun:p.gun,side:m.side,a:m.origin,b:m.origin,impact:false,launch:true});return;
  }
  const hit=trace(room,m.origin,d,w.range,p);
  if(weaponBase(p.gun)==='Firebird'){
   for(const target of room.players.values()){
    if(target===p||target.hp<=0)continue;const delta=V.sub({x:target.x,y:target.y+1.4,z:target.z},m.origin),distance=V.length(delta),direction=V.unit(delta);if(distance>w.range||V.dot(direction,d)<Math.cos(12*rad))continue;
    if(trace(room,m.origin,direction,distance+.01,p).victim===target)damage(room,target,p,w.damage*(1+.06*(p.gunLevel||0))*modules.damageScale(p,room.elapsed)*(p.botDamage||1)*(1-.55*clamp(distance/w.range,0,1)),direction);
   }
  }else if(hit.victim)damage(room,hit.victim,p,w.damage*(1+.06*(p.gunLevel||0))*modules.damageScale(p,room.elapsed)*(p.botDamage||1),d);
  room.shots.push({id:p.id,gun:p.gun,a:m.origin,b:hit.point,impact:hit.impact});
 }
 function visiblePoint(tank,point){
  const from={x:tank.x,y:tank.y+1,z:tank.z},delta=V.sub(point,tank),distance=V.length(delta);
  return distance<.01||map.cast(from,V.unit(delta),distance).distance>=distance-.01;
 }
 function warmup(room,dt){
  const all=[...room.players.values()],live=all.filter(p=>!p.disconnectedUntil);
  const ready=room.teamBattle?!room.seats?.size&&live.some(p=>p.team===0)&&live.some(p=>p.team===1):live.length>=2;
  room.warming=true;
  if(!ready){room.countdown=null;return;}
  room.countdown=(room.countdown??10)-dt;
  if(room.countdown>1e-7)return;
  room.countdown=0;room.warming=false;room.started=true;room.elapsed=0;
  room.projectiles.length=room.shots.length=0;room.devices=[];
  if(room.scores)room.scores.fill(0);
  for(const p of all)p.hp=0;
  for(const p of all){
   Object.assign(p,{kills:0,assists:0,captures:0,deaths:0,matchXP:0,activeSeconds:0,moduleReady:[],protectedUntil:room.teamBattle?2:0});
   if(spawn(p,room))p.cooldown=0;else p.respawn=.05;
  }
 }
 function push(p,dt,titan){
  const speed=V.length(p.impact);
  if(speed<=.001)return;
  const step=Math.min(dt,speed/6),travel=step*(1-3*step/speed);
  const dx=p.impact.x*travel,dz=p.impact.z*travel;
  Object.assign(p,titan?mobility.move(map,p,dx,dz):map.move(p,dx,dz));
  p.impact=V.mul(V.unit(p.impact),Math.max(0,speed-6*dt));
 }
 function drive(room,p,players,dt,titan){
   const oldSpeed=p.speed,normal=titan&&p.perch?{x:0,y:1,z:0}:map.support(p,p.yaw);p.normal=V.unit(V.add(V.mul(p.normal,Math.exp(-8*dt)),V.mul(normal,1-Math.exp(-8*dt))));
   if(titan&&p.flipped){
    mobility.suspension(room,p,dt,oldSpeed);
    push(p,dt,titan);
    return;
   }
   const offsetX=1.25*Math.cos(p.yaw);
   const surfaceAt=titan?mobility.grip:groundGrip,terrain=titan?room.sector:room.atlas===4?'PolarBattle':room.map;
   const leftGrip=surfaceAt(terrain,p.x-offsetX),rightGrip=surfaceAt(terrain,p.x+offsetX);
   const surface=(leftGrip+rightGrip)*.5;
   const grip=clamp(p.normal.y,.65,1)*surface,slope=Math.sin(p.yaw)*p.normal.x+Math.cos(p.yaw)*p.normal.z,slopeFactor=clamp(1+slope*Math.sign(p.drive)*.65,.65,1.12),turnLoad=1-.14*clamp(Math.abs(p.turnSpeed)*Math.sqrt(p.mass)/rules.turnSlow,0,1)**2,
         target=p.drive*(p.carrier?1.2:1)*(p.wing===2?1.28:1)*(p.engineUntil>room.elapsed?.68:1)*p.maxSpeed*turnLoad*(p.drive<0?rules.reverse:1)*slopeFactor*(modules.active(p,5,room.elapsed)?1+.4*modules.power(p,5):1)*(p.slowUntil>room.elapsed?.4:1);
   const braking=p.drive!==0&&Math.sign(p.drive)!==Math.sign(p.speed)&&Math.abs(p.speed)>.1;
   // Same combined traction and grade response as BattleTank.
   const lateral=clamp(Math.abs(p.turnSpeed*p.speed)*rad/9.81,0,1);
   const traction=grip*Math.sqrt(1-.36*lateral*lateral);
   // A short throttle ramp gives heavy rigs more inertia. Brake input
   // bypasses the ramp so reversing still arrests both tracks promptly.
   if(titan)p.throttle=braking?0:approach(p.throttle,Math.abs(p.drive),dt*3.6/Math.sqrt(p.mass));
   const rate=braking?rules.braking:p.drive===0?rules.coasting:rules.acceleration*(titan ? .35+.65*p.throttle : 1);
   const grade=clamp(slope*Math.sign(p.speed),-.35,.35);
   const resistance=braking||p.drive===0?1-grade*.8:1;
   p.speed=approach(p.speed,braking?0:target,dt*rate*resistance*traction/Math.sqrt(p.mass));
   const steer=(p.trackUntil>room.elapsed?.55:1)*(rules.turnSlow+(rules.turnFast-rules.turnSlow)*clamp(Math.abs(p.speed)/p.maxSpeed,0,1))/Math.sqrt(p.mass);
   p.turnSpeed=approach(p.turnSpeed,p.turn*steer+(leftGrip-rightGrip)*p.speed*3,dt*(p.turn===0?rules.turnBraking:rules.turnAcceleration)*grip/Math.sqrt(p.mass));p.yaw=wrap(p.yaw+p.turnSpeed*rad*dt);
   push(p,dt,titan);
   if(titan&&p.jump)return;
   const skid=clamp(-p.turnSpeed*rad*p.speed*((titan?1.12:1)-surface)*.52,-2.8,2.8);
   p.driftSpeed=skid+((p.driftSpeed||0)-skid)*Math.exp(-(3+6*surface)*dt);
   const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw);
   const dx=(sin*p.speed+cos*p.driftSpeed)*dt,dz=(cos*p.speed-sin*p.driftSpeed)*dt;
   const next=titan?mobility.move(map,p,dx,dz):map.move(p,dx,dz);
   const hullPose={...next,scale:p.scale,yaw:p.yaw};
   const obstacle=players.find(o=>o!==p&&o.hp>0&&nearHull(hullPose,o)&&Math.hypot(next.x-o.x,next.z-o.z)<Math.hypot(p.x-o.x,p.z-o.z)&&contact(hullPose,o));
   if(obstacle){
    // Project closing velocity onto the contact normal. No lateral impulse when separating.
    if(room.front){
     const n=V.unit({x:obstacle.x-p.x,y:0,z:obstacle.z-p.z});
     const closing=(sin*p.speed+cos*p.driftSpeed-Math.sin(obstacle.yaw)*obstacle.speed)*n.x+
        (cos*p.speed-sin*p.driftSpeed-Math.cos(obstacle.yaw)*obstacle.speed)*n.z;
     if(titan)mobility.collision(room,p,obstacle,n,closing);
     else{
      const push=Math.min(3.6,Math.max(0,closing)*p.mass/(p.mass+obstacle.mass));
      obstacle.impact=V.add(obstacle.impact,V.mul(n,push));
      if(V.length(obstacle.impact)>4)obstacle.impact=V.mul(V.unit(obstacle.impact),4);
     }
    }
    if(!titan||!room.front)p.driftSpeed=p.speed=0;
   }
   else{
    if(titan){
     // Blocking one track removes only the lost component of velocity.
     const loss={x:(p.x+dx-next.x)/dt,y:0,z:(p.z+dz-next.z)/dt};
     if(V.length(loss)>.01){
      p.speed-=sin*loss.x+cos*loss.z;
      p.driftSpeed-=cos*loss.x-sin*loss.z;
      mobility.tip(room,p,V.unit(loss),-V.length(loss));
     }
    }
    if(Math.hypot(next.x-p.x,next.z-p.z)<.0001)p.driftSpeed=p.speed=0;
    Object.assign(p,next);
   }
   if(titan)mobility.suspension(room,p,dt,oldSpeed);
 }
 function tick(room,dt,now){
  if(room.finished)return;
  if(!room.started){
   if(room.practice)room.started=true;
   else if(room.solo===undefined){warmup(room,dt);if(room.started)return;}
   else return;
  }
  if(room.started)room.elapsed+=dt;
  if(room.elapsed>=(room.limit||180)){if(room.operation)iron.finish(room,false);else room.finished=true;room.projectiles.length=0;return;}
  const players=[...room.players.values()],titan=room.atlas===titans.ATLAS;
  for(const p of players){
   if(p.hp<=0){if(p.boss||p.medic||room.operation===1&&p.team)continue;if(room.solo!==undefined&&room.solo!==5&&room.solo!==6&&room.solo!==7)continue;p.respawn-=dt;if(p.respawn<=0&&spawn(p,room)){if(room.solo>=5||room.teamBattle){p.protectedUntil=room.elapsed+2;if(p.bot&&!room.front)require('./solo.cjs').tune(p,room.difficulty);}}continue;}
   if(p.falling||p.flight){p.cooldown-=dt;continue;}
   if(!(titan&&p.jump?.jet)&&developer.step(p,map,dt))continue;
   if(now-p.lastInput>500){p.drive=p.turn=0;p.fire=false;}
   if(!(p.jamUntil>room.elapsed))p.aim=wrap(p.aim+clamp(wrap(p.desiredAim-p.aim),-rules.turretSpeed*rad*dt,rules.turretSpeed*rad*dt));
   if(titan&&p.jump?.jet)mobility.air(room,p,map,dt);
   else drive(room,p,players,dt,titan);
   if(!(titan&&p.empUntil>room.elapsed)&&room.elapsed-p.lastHit>rules.shieldDelay)p.shield=Math.min(p.maxShield,p.shield+p.maxShield*rules.shieldRate*dt);
   p.cooldown-=dt;
   if(titan&&(p.flipped||p.falling)){p.charge=0;p.charging=false;continue;}
   if(!p.fire||p.empUntil>room.elapsed){p.charge=0;p.charging=false;}
   if(p.fire&&!(p.empUntil>room.elapsed)&&p.cooldown<=0&&Math.abs(wrap(p.desiredAim-p.aim))<=12*rad){
    if(weaponBase(p.gun)==='Railgun'){if(!p.charging){p.charging=true;p.charge=0;}else p.charge+=dt;if(p.charge+1e-8<rules.railCharge)continue;}
    fire(room,p);
   }
  }
  if(zone(room)&&!room.warming){
   for(const p of players)if(p.hp>0&&!p.jump)breakPath(room,p,p,1.48);
   for(const s of room.shots)if(!s.launch)breakPath(room,s.a,s.b,.08);
  }
  abilities.tick(room,dt);
  if(titan)mobility.drones(room,trace,damage);
  for(let a=0;a<players.length;a++)for(let b=a+1;b<players.length;b++){const p=players[a],q=players[b];if(p.hp<=0||q.hp<=0||p.jump||q.jump||p.falling||q.falling||p.flight||q.flight)continue;const delta=contact(p,q);if(!delta)continue;const step=V.mul(delta,Math.min(1,dt*6)),weight=q.mass/(p.mass+q.mass);Object.assign(p,map.move(p,step.x*weight,step.z*weight));Object.assign(q,map.move(q,-step.x*(1-weight),-step.z*(1-weight)));}
  for(let i=room.projectiles.length-1;i>=0;i--){const bolt=room.projectiles[i],distance=Math.min(bolt.remaining,rules.projectileSpeed*dt),hit=trace(room,bolt.position,bolt.direction,distance,bolt.owner,rules.projectileRadius);breakPath(room,bolt.position,hit.point,.22);if(hit.impact){if(hit.victim)damage(room,hit.victim,bolt.owner,bolt.damage??weapons.get('Twins').damage,bolt.direction);room.shots.push({id:bolt.owner.id,gun:'Twins',a:bolt.position,b:hit.point,impact:true,impactOnly:true});room.projectiles.splice(i,1);}else{bolt.position=hit.point;bolt.remaining-=distance;if(bolt.remaining<=0)room.projectiles.splice(i,1);}}
 }
 // Mirror the local ring priority using authoritative timers, without exposing
 // another pilot's equipment cooldowns. 0/absent means no painted active ring.
 function aura(p,now){
  if(!p.livery||p.hp<=0||!p.moduleEnds)return;
  for(let i=0;i<15;i++)if(p.moduleEnds[i]>now&&p.livery[i+2]!=='0')return i+1;
 }
 function packet(room,viewer){
  const preview=viewer&&viewer.hp>0&&!viewer.bot?muzzle(viewer):null;
  return {rubble:room.rubble||0,obstructed:!!(preview&&clearance(preview)),nextSide:preview?.side||0,
   flanks:room.training?.flanks,
   incomingYaw:viewer?.incomingYaw||0,drill:!!room.drill,coverStage:room.training?.firingPosition?2:room.training?.cover?1:0,warming:!!room.warming,countdown:Math.max(0,Math.ceil((room.countdown||0)-1e-7)),progress:progression.packet(room,viewer),trainingStep:room.training?.step??-1,reward:room.rewardResults?.get(viewer?.id),type:'state',protocol:2,teamBattle:!!room.teamBattle,closed:!!room.closed,mercy:room.mercyAt?Math.max(0,Math.ceil(room.mercyAt-room.elapsed)):0,drops:require('./supply-drops.cjs').packet(room),lastDrop:viewer?.lastDrop,map:room.map,started:room.started,finished:room.finished,remaining:Math.max(0,(room.limit||180)-room.elapsed),solo:room.solo!==undefined,contract:room.contract,victory:!!room.victory,award:viewer?.award||room.award||0,wave:room.wave||1,hold:room.hold||0,objective:room.objective,points:room.points,scores:room.scores,draw:!!room.draw,
   // A device can remain visible while its owner is cloaked.
   devices:(room.devices||[]).map(d=>({id:d.id,kind:d.kind,owner:d.owner,x:d.x,y:d.y,z:d.z,
    finish:Number(room.players.get(d.owner)?.livery?.[d.kind+2])||undefined})),
   // No intermediate key/value arrays in the 20 Hz replication path.
   players:[...room.players.values()].filter(p=>!viewer||p===viewer||!modules.active(p,1,room.elapsed)||modules.active(viewer,9,room.elapsed)).map(p=>({
    id:p.id,name:p.name,hull:p.hull,gun:p.gun,livery:p.livery,aura:aura(p,room.elapsed),team:p.team,x:p.x,y:p.y,
    z:p.z,yaw:p.yaw,aim:p.aim,pitch:p.pitch,hp:p.hp,maxHP:p.maxHP,shield:p.shield,
    maxShield:p.maxShield,maxSpeed:p.maxSpeed,speed:p.speed,kills:p.kills,assists:p.assists,captures:p.captures,deaths:p.deaths,
    respawn:p.respawn,charge:p.charge,warp:p.warp,
    ...(room.atlas===titans.ATLAS?mobility.packet(room,p,viewer):{}),
    bearing:p.incomingYaw||0,engine:p.engineUntil>room.elapsed,track:p.trackUntil>room.elapsed,jammed:p.hp>0&&p.jamUntil>room.elapsed,
    glance:p.glance||0,droneSeconds:p.hp>0&&p.droneUntil>room.elapsed?p.droneUntil-room.elapsed:undefined,
    protection:p.hp>0?Math.max(0,(p.protectedUntil||0)-room.elapsed):0,
    reloadProgress:p===viewer?clamp(1-p.cooldown/(p.reloadDuration||1),0,1):undefined,
    moduleSlots:p===viewer?p.moduleSlots:undefined,moduleCooldowns:p===viewer?p.moduleSlots?.slice(0,4).map(id=>Math.max(0,(p.moduleReady?.[id]||0)-room.elapsed)):undefined,
    moduleActive:p===viewer?p.moduleSlots?.slice(0,4).map(id=>Math.max(0,(p.moduleEnds?.[id]||0)-room.elapsed)):undefined
   })),shots:room.shots,projectiles:room.projectiles.map(b=>({id:b.id,position:b.position}))};}
 return {captureSites:name=>points.captureSites(map,name),visiblePoint,spawn,tick,packet,trace,damage,hulls,weapons,muzzleHeight:p=>{const l=layouts.get(p.hull+'|'+p.gun);return p.y+(l.pivot.y+l.muzzle.y)*(p.scale||1);},activate(r,p,slot){
  if(r.atlas===titans.ATLAS){
   if(p.empUntil>r.elapsed||p.flipped||p.falling||p.flight)return false;
   // Devices move on the navigation surface and cannot attach to a flying rig or a removable wall.
   if((p.jump||p.perch)&&[0,8,12,14].includes(p.moduleSlots?.[slot]))return false;
  }
  return abilities.activate(r,p,slot);
 }};
}
module.exports={groundGrip,createSimulation,contact,tankHit,wrap,clamp};

},
"./iron.cjs":function(module,require){
'use strict';
// One human commander per operation. Bot decisions and objectives use simulation time.
const titles=['','Последний рубеж','Железный гигант','Красная зона','Ночная операция','Эвакуация'];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const center={x:0,y:0,z:0};
const sizes=[null,[4,3],[4,3],[6,6],[4,6],[4,4]];
function setup(r,ctx){
 const [base,exit]=ctx.bases;
 r.iron={base,exit,station:100,wave:1,progress:0,scan:0,radius:64,phase:1,control:[0,0],nextPulse:0,
  beacons:[base,exit]};
 r.countdown=4;
}
function size(r,side){
 if(!r.iron)return 10;
 return sizes[r.operation][side]+(r.operation===1&&side?r.iron.wave-1:0);
}
function equip(r,b,n){
 if(!n&&b.team===1&&r.operation===2)
  Object.assign(b,{id:'warden25',name:'ГРОМ • МК-V',hull:'Titan',gun:'Smoky',boss:true,scale:1.54,botDamage:1.18});
 if(n===1&&!b.team&&r.operation===5)
  Object.assign(b,{id:'medic25',name:'Ремонтный тягач',hull:'Titan',gun:'Smoky',medic:true});
}
function spawn(p){
 if(p.boss||p.medic){
  p.hp=p.maxHP=p.boss?2200:2100;
  p.maxSpeed=p.boss?5.2:4.3;p.mass=p.boss?5.7:3.6;
  p.shield=p.maxShield=p.medic?300:0;
 }
}
function finish(r,win){
 r.finished=true;r.projectiles.length=0;
 r.scores=win?[1,0]:[0,1];
}
function goal(r,b,players,seen,goal){
 const i=r.iron,ally=!b.team,hero=players.find(p=>!p.bot);
 if(!i)return goal;
 switch(r.operation){
  case 1:return ally&&seen&&dist(seen,i.base)<19?seen:i.base;
  case 2:{
   const boss=r.players.get('warden25');
   if(!boss)return goal;
   if(b.boss)return seen&&dist(seen,b)<13?b:seen||i.base;
   return ally?boss:dist(boss,b)>12?boss:seen||i.base;
  }
  case 3:return dist(b,center)>i.radius*.77?center:seen&&dist(seen,center)<i.radius?seen:center;
  case 4:return ally?(seen||i.beacons[i.scan]||i.exit):seen||i.beacons[i.scan]||i.exit;
  case 5:{
   const truck=r.players.get('medic25');
   if(!truck)return goal;
   if(b.medic)return hero?.hp>0&&dist(hero,b)<=18?i.exit:b;
   if(ally)return seen||i.exit;
   // Ambush from alternating sides. Avoid parking directly across the tow route.
   if(seen&&dist(truck,b)<16)return b;
   return {x:truck.x+(b.botIndex%2?9:-9),y:truck.y,z:truck.z+(b.botIndex%3?9:-9)};
  }
 }
 return goal;
}
function advance(r,ctx,dt){
 const i=r.iron,all=[...r.players.values()],live=all.filter(p=>p.hp>0),hero=all.find(p=>!p.bot);
 if(!hero)return;
 const foes=live.filter(p=>p.team===1);
 switch(r.operation){
  case 1:{
   const breach=foes.filter(p=>dist(p,i.base)<7).length;
   i.station=Math.max(0,i.station-breach*dt*1.65);
   if(i.station<=0)return finish(r,false);
   if(!foes.length&&all.some(p=>p.team)){
    if(i.wave>=3)return finish(r,true);
    i.wave++;
    for(const p of all)if(p.team){p.respawn=0;ctx.sim.spawn(p,r);}
   }
   break;
  }
  case 2:{
   const b=r.players.get('warden25');
   if(!b)break;
   if(b.hp<=0)return finish(r,true);
   i.phase=b.hp>b.maxHP*.6?1:b.hp>b.maxHP*.25?2:3;
   b.maxSpeed=4+i.phase;b.botDamage=1+i.phase*.17;
   if(i.phase>1&&r.elapsed>=i.nextPulse){
    i.nextPulse=r.elapsed+(i.phase===2?10:6);
    for(const t of live)if(!t.team&&dist(b,t)<12&&ctx.sim.visiblePoint(b,{...t,y:t.y+1})){
     const d=Math.max(.1,dist(t,b));
     ctx.sim.damage(r,t,b,35,{x:(t.x-b.x)/d,y:0,z:(t.z-b.z)/d});
     t.slowUntil=r.elapsed+1.4;
    }
   }
   break;
  }
  case 3:{
   i.radius=Math.max(10,64-r.elapsed*.41);
   const count=[0,0];
   for(const p of live){
    const d=dist(p,center);
    if(d<=i.radius){count[p.team]++;continue;}
    p.lastHit=r.elapsed;
    p.hp=Math.max(0,p.hp-dt*Math.min(24,5+(d-i.radius)*.8));
    if(!p.hp){p.deaths++;p.fire=false;p.respawn=3;p.speed=0;}
   }
   if(count[0]!==count[1])i.control[Number(count[1]>count[0])]+=dt;
   if(Math.max(...i.control)>=55||r.elapsed>=179.9)return finish(r,i.control[0]>i.control[1]);
   break;
  }
  case 4:
   if(hero.hp>0&&dist(hero,i.beacons[i.scan])<6)i.progress+=dt;
   else i.progress=Math.max(0,i.progress-dt*.6);
   if(i.progress>=4){i.scan++;i.progress=0;if(i.scan===2)return finish(r,true);}
   break;
  case 5:{
   const truck=r.players.get('medic25');
   if(!truck)break;
   if(truck.hp<=0)return finish(r,false);
   if(dist(truck,i.exit)<6&&hero.hp>0&&dist(hero,truck)<=18)return finish(r,true);
   if(hero.hp>0&&dist(hero,truck)<9){hero.hp=Math.min(hero.maxHP,hero.hp+dt*6);truck.hp=Math.min(truck.maxHP,truck.hp+dt*7);}
   break;
  }
 }
 if(r.elapsed>=179.9)finish(r,false);
}
function packet(r,p){
 const i=r.iron,operation=r.operation;
 if(!i)return {};
 let waypoint=i.base,task='',report='',radius=0;
 const pct=t=>t?Math.ceil(t.hp*100/t.maxHP):0;
 if(operation===1){task='Защитите станцию';report='Волна '+i.wave+'/3 · '+Math.ceil(i.station)+'%';}
 if(operation===2){
  const b=r.players.get('warden25');
  waypoint=b||i.exit;report='Фаза '+i.phase+' · '+pct(b)+'%';
  task=i.phase>1&&b&&dist(b,p)<12?'Отойдите от босса':'Уничтожьте Гром';
 }
 if(operation===3){
  waypoint=center;radius=i.radius;task='В круг • R '+Math.ceil(radius)+' м';
  report=i.control.map(Math.floor).join(' : ')+' / 55';
 }
 if(operation===4){task='Маяк '+Math.min(2,i.scan+1)+'/2';waypoint=i.beacons[i.scan]||i.exit;report='Взлом '+Math.floor(i.progress*25)+'%';}
 if(operation===5){
  const t=r.players.get('medic25');waypoint=t||i.base;
  task=t&&dist(t,p)<=18?'Прикрывайте тягач':'К тягачу • до 18 м';
  report=pct(t)+'% · '+Math.ceil(dist(waypoint,i.exit))+' м до выхода';
 }
 return {operation,title:titles[operation],waypoint:{x:waypoint.x,y:waypoint.y,z:waypoint.z},task,report,radius};
}
module.exports={setup,size,equip,spawn,finish,goal,advance,packet};

},
"./titans.cjs":function(module,require){
'use strict';
// The rig is part of a match seat, not a permanent change to a pilot's loadout.
const ATLAS=8, TEAM_SIZE=6, WALKER=1, HEAVY=2;
const valid=rig=>rig===WALKER||rig===HEAVY;

function equipBot(bot,team){
 // Keep a mix of classes as people take over available seats.
 const walkers=team.filter(p=>p.rig===WALKER).length;
 bot.rig=2*walkers<=team.length?WALKER:HEAVY;
 bot.name=(bot.rig===WALKER?'Шагоход ':'Тяжёлый ')+bot.botIndex;
}

function spawn(p){
 // Base stats, including upgrades, have just been reset by the simulation.
 if(p.rig===HEAVY){
  p.hp=p.maxHP=Math.round(p.maxHP*1.55);
  p.maxSpeed*=.8;
  p.mass*=1.45;
 }else{
  p.maxSpeed*=1.12;
  p.mass*=.85;
 }
 p.repair=0;
 p.repairSupply=p.maxHP*.25;
}

function drones(room,dt){
 for(const p of room.players.values()){
  p.repair=0;
  if(p.hp<=0||p.hp>=p.maxHP||p.disconnectedUntil||p.falling||p.flight||p.jump||p.flipped||p.carrier||
     p.empUntil>room.elapsed||room.elapsed-p.lastHit<5||p.repairSupply<=0)continue;
  const amount=Math.min(p.maxHP*.02*dt,p.maxHP-p.hp,p.repairSupply);
  p.hp=Math.min(p.maxHP,p.hp+amount);
  p.repairSupply-=amount;
  p.repair=1;
 }
}
module.exports={ATLAS,TEAM_SIZE,WALKER,HEAVY,valid,equipBot,spawn,drones};

},
"./mobility.cjs":function(module,require){
'use strict';
// Titan abilities, impulses and suspension. All timers use simulation seconds.
// The client only chooses the ability, never a target, strength or destination.
const {V}=require('./geometry.cjs');
const {active}=require('./combat-modules.cjs');
const {weaponBase}=require('./equipment-series.cjs');
const {ATLAS}=require('./titans.cjs');
const skills=['jump','shield','emp','drone'],cooldowns=[7,16,18,22];
const rad=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const approach=(from,to,delta)=>from+clamp(to-from,-delta,delta);
const alive=(r,p)=>r.started&&!r.finished&&p.hp>0&&!p.disconnectedUntil&&!p.flight&&!p.falling;

function spawn(p){
 // Cooldowns belong to the seat and survive death. Active effects do not.
 p.skillReady??=[0,0,0,0];
 p.barrierUntil=p.pulseUntil=p.combatUntil=p.empSafe=0;
 p.perch=null;p.roll=p.nose=p.throttle=p.tiltVelocity=0;
 p.flipped=false;p.flipLock=0;
}

function packet(r,p,viewer){
 const remaining=end=>Math.max(0,(end||0)-r.elapsed);
 const effect=end=>p.hp>0&&!r.finished?remaining(end):0;
 return {rig:p.rig,repair:r.finished?0:p.repair,
  roll:p.roll,nose:p.nose,jet:!!(p.hp>0&&p.jump?.jet),flipped:!!(p.hp>0&&p.flipped),
  barrier:effect(p.barrierUntil),emp:effect(p.empUntil),pulse:effect(p.pulseUntil),
  combatDrone:effect(p.combatUntil),skillLocked:p===viewer?!!(p.falling||p.flight):undefined,
  skillCooldowns:p===viewer?p.skillReady?.map(remaining):undefined};
}

function recover(r,p){
 p.flipped=false;p.roll=p.nose=p.tiltVelocity=0;
 p.flipLock=r.elapsed+2;
}
function launch(p,velocity,boost){
 const forward=p.speed+Math.sign(p.drive)*boost;
 const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
 p.jump={jet:true,velocity,vx:s*forward+c*p.driftSpeed,vz:c*forward-s*p.driftSpeed};
 p.perch=null;
}
function pulse(r,p,map){
 p.pulseUntil=r.elapsed+.8;
 for(const t of r.players.values()){
  if(t===p||t.team===p.team||!alive(r,t)||t.protectedUntil>r.elapsed||t.empSafe>r.elapsed)continue;
  const delta=V.sub(t,p),d=V.length(delta);
  if(d>18||map.cast({x:p.x,y:p.y+1,z:p.z},V.unit(delta),d).distance<d-.01)continue;
  t.empUntil=Math.max(t.empUntil||0,r.elapsed+3);
  t.empSafe=t.empUntil+3;
  t.barrierUntil=t.combatUntil=0;
  t.charge=0;t.charging=false;
 }
}
function use(r,p,ctx,skill){
 const slot=skills.indexOf(skill);
 if(r.atlas!==ATLAS||slot<0||!alive(r,p)||r.players.get(p.id)!==p||
    p.empUntil>r.elapsed||p.skillReady[slot]>r.elapsed||p.flipped&&slot!==0)return false;
 switch(skill){
  case 'jump':
   if(p.jump)return false;
   if(p.flipped)recover(r,p);
   else launch(p,16,5);
   break;
  case 'shield':p.barrierUntil=r.elapsed+4;break;
  case 'emp':pulse(r,p,ctx.map);break;
  case 'drone':p.combatUntil=r.elapsed+9;p.nextBurst=r.elapsed;break;
 }
 p.skillReady[slot]=r.elapsed+cooldowns[slot];
 return true;
}

// Shoot from the actual drone mount. Trace against both terrain and every hull,
// so a nearer ally or another vehicle occludes the target.
function drones(r,trace,damage){
 for(const p of r.players.values()){
  if(!(p.combatUntil>r.elapsed)||p.nextBurst>r.elapsed||!alive(r,p)||p.empUntil>r.elapsed||p.flipped)continue;
  p.nextBurst=r.elapsed+.75;
  const a={x:p.x,y:p.y+3.5,z:p.z};
  let range=26,target=null;
  for(const t of r.players.values()){
   if(t===p||p.team===t.team||!alive(r,t)||active(t,1,r.elapsed)||t.protectedUntil>r.elapsed)continue;
   const delta=V.sub({x:t.x,y:t.y+1,z:t.z},a),distance=V.length(delta);
   if(distance>=range||distance<.01)continue;
   const dir=V.unit(delta),hit=trace(r,a,dir,distance,p);
   if(hit.victim===t){target={t,dir,b:hit.point};range=distance;}
  }
  if(!target)continue;
  const {t,dir,b}=target;
  damage(r,t,p,14*(p.botDamage||1),dir,true);
  r.shots.push({id:p.id,gun:'Smoky',a,b,impact:true,device:true,drone:true});
 }
}

// Independent track samples. The dock is slickest in the crossing and the
// quarry has loose shoulders. The Moon has less normal force on both tracks.
function grip(sector,x){
 const a=Math.abs(x);
 if(sector===1)return .56+.27*clamp((a-10)/8,0,1);
 if(sector===2)return .94-.29*clamp((a-28)/16,0,1);
 return sector===3 ? .74 : 1;
}

function recoil(p,d){
 const base=weaponBase(p.gun);
 const kick=(base==='Railgun'?5.8:base==='Smoky'?3.4:base==='Twins'?.65:.16)/Math.sqrt(p.mass);
 // A downward cannon blast can lift a grounded vehicle. Firing while jetting
 // redirects its real lateral velocity without resetting the ballistic arc.
 if(!p.jump&&d.y<-.34&&(base==='Smoky'||base==='Railgun'))launch(p,6,0);
 if(p.jump){
  const j=p.jump;
  j.vx-=d.x*kick;j.vz-=d.z*kick;
  j.velocity=clamp(j.velocity-d.y*kick,-32,19);
 }else{
  p.impact.x-=d.x*kick*.42;p.impact.z-=d.z*kick*.42;
 }
 p.nose+=kick*.8;
}

function tip(r,p,dir,impulse){
 if(!r.started||p.flipped||p.flight||p.falling||p.jump||p.flipLock>r.elapsed)return;
 const side=(dir.x*Math.cos(p.yaw)-dir.z*Math.sin(p.yaw))*impulse;
 p.tiltVelocity=clamp(p.tiltVelocity-side*21,-140,140);
 if(Math.abs(side)<4.9||p.barrierUntil>r.elapsed||p.protectedUntil>r.elapsed)return;
 p.flipped=true;p.tipSign=-Math.sign(side);p.recovery=0;
 p.speed=p.driftSpeed=p.throttle=p.turnSpeed=p.charge=0;
 p.charging=false;
}

function suspension(r,p,dt,oldSpeed){
 if(p.flipped){
  // Roll onto the roof before allowing the tracks to rock the chassis back.
  if(p.recovery===0&&Math.abs(p.roll)<180){
   p.roll=approach(p.roll,p.tipSign*180,480*dt);
  }else{
   p.recovery+=dt*(Math.max(Math.abs(p.drive),Math.abs(p.turn))>.2?1.4:.28);
   p.roll=p.tipSign*180*(1-clamp((p.recovery-.55)/.45,0,1));
   if(p.recovery>=1)recover(r,p);
  }
  return;
 }
 const s=Math.sin(p.yaw),c=Math.cos(p.yaw),n=p.normal;
 const bank=-Math.atan2(n.x*c-n.z*s,n.y)/rad;
 const lean=bank+clamp(p.turnSpeed*rad*p.speed*.74/Math.sqrt(p.mass),-10,10);
 p.tiltVelocity+=(lean-p.roll)*85*dt;
 p.tiltVelocity*=Math.exp(-12*dt);
 p.roll=clamp(p.roll+p.tiltVelocity*dt,-28,28);
 const pitch=-Math.atan2(n.x*s+n.z*c,n.y)/rad+clamp((p.speed-oldSpeed)*.54/dt,-6,5);
 p.nose+=(pitch-p.nose)*(1-Math.exp(-8*dt));
}

function collision(r,p,q,n,closing){
 // A single inelastic impulse, shared in inverse proportion to mass.
 const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
 closing-=V.dot(n,q.impact)+q.driftSpeed*(Math.cos(q.yaw)*n.x-Math.sin(q.yaw)*n.z);
 if(closing<=0)return;
 const impulse=1.1*closing*p.mass*q.mass/(p.mass+q.mass);
 // Keep the tangential component so a glancing ram slides along the hull.
 p.speed-=(s*n.x+c*n.z)*impulse/p.mass;
 p.driftSpeed=clamp(p.driftSpeed-(c*n.x-s*n.z)*impulse/p.mass,-5,5);
 const kick=impulse/q.mass;
 q.impact=V.add(q.impact,V.mul(n,kick));
 if(V.length(q.impact)>7)q.impact=V.mul(V.unit(q.impact),7);
 tip(r,q,n,kick);tip(r,p,n,-impulse/p.mass);
}

// Swept vertical bounds for the Atlas map. Ramps and decks are sampled from
// floor(), while removable boxes and roofs use the current rebuilt tile set.
const baseY=240;
function bounds(map,x,z,y){
 let floor=map.floor(x,z,y),ceiling=Infinity,blocked=false,perch=null;
 function check(t){
  if(Math.abs(x-t[0])>t[2]/2+1.75||Math.abs(z-t[1])>t[3]/2+1.75)return;
  const bottom=baseY+t[6],top=bottom+t[5];
  if(y>=top-.001){
   if(floor==null||top>floor){floor=top;perch=t;}
  }else if(y+2.2<=bottom+.001)ceiling=Math.min(ceiling,bottom-2.2);
  else blocked=true;
 }
 for(const t of map.blocks||[])check(t);
 for(const t of map.roofs||[])check(t);
 if(floor!=null&&floor>y+.81)blocked=true;
 return {floor,ceiling,blocked,perch};
}

function move(map,p,dx,dz){
 if(!p.perch)return map.move(p,dx,dz);
 for(const [x,z] of [[p.x+dx,p.z+dz],[p.x+dx,p.z],[p.x,p.z+dz]]){
  const b=bounds(map,x,z,p.y);
  if(b.blocked)continue;
  if(b.floor==null||b.floor<p.y-.81){
   launch(p,0,0);
   return {x,y:p.y,z};
  }
  p.perch=b.perch;
  return {x,y:b.floor,z};
 }
 return {x:p.x,y:p.y,z:p.z};
}

function air(r,p,map,dt){
 const j=p.jump,gravity=r.sector===3?17:25;
 p.turnSpeed=approach(p.turnSpeed,38*p.turn,dt*112);
 const heading=p.yaw+p.turnSpeed*rad*dt,s=Math.sin(heading),c=Math.cos(heading);
 p.yaw=Math.atan2(s,c);
 j.vx+=p.impact.x+s*p.drive*dt*2;
 j.vz+=p.impact.z+c*p.drive*dt*2;
 p.impact={x:0,y:0,z:0};
 const limit=Math.min(1,24/(Math.hypot(j.vx,j.vz)||1));
 j.vx*=limit;j.vz*=limit;
 const x=p.x+j.vx*dt,z=p.z+j.vz*dt;
 if(!bounds(map,x,p.z,p.y).blocked)p.x=x;
 else j.vx=0;
 const b=bounds(map,p.x,z,p.y);
 if(!b.blocked)p.z=z;
 else j.vz=0;
 const support=b.blocked?bounds(map,p.x,p.z,p.y):b;
 p.y+=dt*(j.velocity-.5*gravity*dt);
 j.velocity-=gravity*dt;
 if(p.y>=support.ceiling){p.y=support.ceiling;j.velocity=Math.min(0,j.velocity);}
 p.speed=j.vx*s+j.vz*c;
 p.driftSpeed=clamp(j.vx*c-j.vz*s,-5,5);
 p.roll*=Math.exp(-3*dt);
 p.nose=clamp(j.velocity*.7,-14,14);
 if(support.floor!=null&&p.y<=support.floor){
  p.y=support.floor;p.perch=support.perch;
  p.jump=null;p.padReady=r.elapsed+.35;
 }else if(support.floor==null&&p.y<baseY){
  // Hand off to the same pit/fall path as driving off a bridge.
  p.jump=null;p.falling=dt;
 }
}
module.exports={spawn,packet,use,drones,grip,recoil,tip,suspension,collision,move,air};

},
"./combat-modules.cjs":function(module,require){
const cooldown=[18,24,30,35,28,22,28,25,16,20,30,32,35,24,28,0,0];
const duration=[15,7,4,1,1,6,8,8,25,10,4,7,15,6,25,0,0];
const active=(p,id,now)=>(p.moduleEnds?.[id]||0)>now;
const power=(p,id)=>1+.1*((p.moduleLevels?.[id]||1)-1);
const damageScale=(p,now)=>active(p,7,now)?1+.3*power(p,7):1;
const reduction=(p,now)=>(p.moduleSlots?.[5]===16?1-.05*power(p,16):1)*(active(p,6,now)?1-.4*power(p,6):1)*(active(p,11,now)?.65:1);
const reload=(p,now)=>(p.moduleSlots?.[4]===15?1-.05*power(p,15):1)*(active(p,13,now)?.5:1);
function createModules(map,damage){
 let serial=0;
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 const clear=(a,b)=>{const o={x:a.x,y:a.y+1,z:a.z},v={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},d=Math.hypot(v.x,v.y,v.z);return d<.01||map.cast(o,{x:v.x/d,y:v.y/d,z:v.z/d},d).distance>=d-.1;};
 function activate(room,p,slot){
  if(!room.started||room.finished||p.hp<=0||!Number.isInteger(slot)||slot<0||slot>3||!p.moduleSlots)return false;
  const id=p.moduleSlots[slot],now=room.elapsed,k=power(p,id);p.moduleReady??=Array(17).fill(0);p.moduleEnds??=Array(17).fill(0);
  if(!Number.isInteger(id)||id<0||id>=15||p.moduleReady[id]>now)return false;
  if([0,8,12,14].includes(id)){
   room.devices??=[];if(room.devices.length>=64||room.devices.filter(d=>d.owner===p.id).length>=8)return false;
   const position=map.move(p,-Math.sin(p.yaw)*3,-Math.cos(p.yaw)*3);room.devices.push({id:String(++serial),kind:id,owner:p.id,...position,expires:now+duration[id]*k,next:0,power:k});
  }else if(id===3)p.hp=Math.min(p.maxHP,p.hp+p.maxHP*.35*k);
  else if(id===4)p.shield=Math.min(p.maxShield,p.shield+p.maxShield*.6*k);
  else if(id===10){for(const target of room.players.values())if(target!==p&&(!room.teamBattle&&room.solo===undefined||target.team!==p.team)&&target.hp>0&&distance(p,target)<18&&clear(p,target))target.empUntil=now+4*k;}
  if(id===13)p.cooldown=0;
  p.moduleReady[id]=now+cooldown[id]/k;p.moduleEnds[id]=now+duration[id]*k;return true;
 }
 function tick(room,dt){
  const now=room.elapsed;room.devices??=[];
  for(let i=room.devices.length-1;i>=0;i--){const device=room.devices[i],owner=room.players.get(device.owner);if(!owner||device.expires<=now){room.devices.splice(i,1);continue;}
   let target=null,best=device.kind===12?30:device.kind===0?100:4;
   for(const p of room.players.values()){if(p===owner||(room.teamBattle||room.solo!==undefined)&&p.team===owner.team||p.hp<=0||active(p,1,now))continue;const d=distance(device,p);if(d<best&&clear(device,p)){best=d;target=p;}}
   if(!target)continue;
   if(device.kind===0&&best>3.5){const dx=target.x-device.x,dz=target.z-device.z;Object.assign(device,map.move(device,dx/best*11*dt,dz/best*11*dt));continue;}
   if(device.kind===12){if(now<device.next)continue;device.next=now+1;damage(room,target,owner,18*device.power,{x:target.x-device.x,y:0,z:target.z-device.z});room.shots.push({id:owner.id,gun:'Smoky',a:{x:device.x,y:device.y+1,z:device.z},b:{x:target.x,y:target.y+1,z:target.z},impact:true,device:true});continue;}
   for(const p of room.players.values())if(p!==owner&&(!room.teamBattle&&room.solo===undefined||p.team!==owner.team)&&p.hp>0&&distance(device,p)<7&&clear(device,p)){
    if(device.kind===14)p.slowUntil=now+5*device.power;
    else damage(room,p,owner,100*device.power*(1-.7*distance(device,p)/7),{x:p.x-device.x,y:0,z:p.z-device.z});
   }
   room.shots.push({id:owner.id,gun:'Smoky',a:device,b:device,impact:true,impactOnly:true});room.devices.splice(i,1);
  }
 }
 return {activate,tick};
}
module.exports={createModules,active,power,damageScale,reduction,reload};

},
"./equipment-series.cjs":function(module,require){
'use strict';
const hulls=['H01','H02','H03','H04','H05','H06'],guns=['T01','T02','T03','T04','T05','T06'];
const weaponBase=id=>({T01:'Smoky',T02:'Twins',T03:'Railgun',T04:'Firebird',T05:'M65 Vulcan',T06:'Twins'}[id]||id);
module.exports={hulls,guns,weaponBase};

},
"./progression.cjs":function(module,require){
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

},
"./control-points.cjs":function(module,require){
'use strict';
const {award}=require('./progression.cjs');
const radius=8, goal=100;
const {destination}=require('./developer.cjs');
// World metres, ordered west to east. The same anchors are used in offline BattleTeams.
const layouts={
 AuroraBattle:[[-32,1],[0,0],[32,-1]],
 GlacierBattle:[[-32,-2],[0,0],[32,2]],
 SandboxBattle:[[-24,10],[0,0],[30,-8]],
 FoundryBattle:[[-30,12],[0,0],[30,12]],
 PolarBattle:[[-32,0],[0,0],[32,0]],
 RuinsBattle:[[-32,-3],[0,0],[32,3]],
 ForestBattle:[[-32,3],[0,0],[32,-3]],
 VolcanoBattle:[[-32,0],[0,0],[32,0]],
 PortBattle:[[-32,-1],[0,0],[32,1]],
 HeliosBattle:[[-32,-2],[0,0],[32,2]],
 LockBattle:[[-32,2],[0,0],[32,-2]],
 PripyatBattle:[[-32,-1],[0,0],[32,1]],
 StationBattle:[[-32,-2],[0,0],[32,2]],
 BreakwaterBattle:[[-32,2],[0,0],[32,-2]],
 MesaBattle:[[-32,-1],[0,0],[32,1]],
 ChernobylBattle:[[-32,1],[0,0],[32,-1]],
 NeonBattle:[[-32,3],[0,0],[32,-3]],
 QuarryBattle:[[-24,-18],[0,0],[24,14]]
};
const sites=new WeakMap();
function captureSites(map,name){
 if(!sites.has(map))sites.set(map,new Map());
 const cache=sites.get(map);
 if(cache.has(name))return cache.get(name);
 // Validate the complete tank footprint, including side clearance, on the actual arena mesh.
 const empty={players:new Map()},tank={yaw:0};
 const offsets=[];
 for(let x=-8;x<=8;x+=2)for(let z=-8;z<=8;z+=2)offsets.push({x,z,d:x*x+z*z});
 offsets.sort((a,b)=>a.d-b.d);
 const selected=(layouts[name]||layouts.SandboxBattle).map(([cx,cz])=>{
  for(const d of offsets){
   const x=cx+d.x,z=cz+d.z,y=map.floor(x,z,3);
   if(y===null)continue;
   const p=destination(map,empty,tank,{x,y,z});
   if(p)return p;
  }
 });
 cache.set(name,selected);return selected;
}
function install(room,data,sim){
 const preferred=sim?.captureSites?.(room.map);
 room.points=[];
 for(const [x,z] of layouts[room.map]||layouts.SandboxBattle){
  const distance=p=>Math.hypot(p.x-x,p.z-z);
  const gap=p=>Math.min(...room.points.map(q=>Math.hypot(p.x-q.p.x,p.z-q.p.z)));
  const candidates=data.spawns.filter(p=>gap(p)>=2*radius);
  const desired=preferred?.[room.points.length];
  const site=desired&&gap(desired)>=2*radius?desired:candidates.length?candidates.sort((a,b)=>distance(a)-distance(b))[0]:
   data.spawns.slice().sort((a,b)=>gap(b)-gap(a))[0];
  room.points.push({p:{x:site.x,y:site.y,z:site.z},control:0,owner:-1,lastOwner:-1,blue:0,red:0});
 }
}
function advance(room,sim,dt){
 if(!room.started||room.finished)return;
 const tanks=[...room.players.values()];
 for(const tank of tanks)tank.onObjective=false;
 for(const point of room.points){
  const inside=tanks.filter(t=>t.hp>0&&!t.disconnectedUntil&&
    Math.hypot(t.x-point.p.x,t.y-point.p.y,t.z-point.p.z)<radius&&sim.visiblePoint(t,point.p));
  point.blue=inside.filter(t=>t.team===0).length;
  point.red=inside.length-point.blue;
  for(const t of inside){
   if(t.moduleEnds)t.moduleEnds[1]=0;
   if(point.owner!==t.team||point.blue&&point.red)t.onObjective=true;
  }
  const advantage=Math.max(-2,Math.min(2,point.blue-point.red));
  // Unfinished neutral captures lose progress after six uninterrupted empty seconds.
  const abandoned=!inside.length&&point.owner===-1&&point.control!==0;
  const before=point.vacant||0;
  point.vacant=abandoned?before+dt:0;
  const decay=Math.min(dt,Math.max(0,point.vacant-6))/12;
  const next=abandoned?Math.sign(point.control)*Math.max(0,Math.abs(point.control)-decay)
                       :point.control+advantage*dt/8;
  point.control=Math.abs(next)<1e-7?0:Math.abs(next)>=1-1e-7?Math.sign(next):next;
  if(point.owner===0&&point.control<=0||point.owner===1&&point.control>=0)point.owner=-1;
  if(Math.abs(point.control)===1){
   point.owner=point.control>0?0:1;
   if(point.owner!==point.lastOwner){
    for(const t of inside)if(t.team===point.owner){
     t.captures=(t.captures||0)+1;
     award(room,t,point.lastOwner===-1?5:10,'pointXP');
    }
    (room.captureLog??=[]).push({at:Math.round(room.elapsed*10)/10,point:room.points.indexOf(point),owner:point.owner,blue:point.blue,red:point.red});
    if(room.captureLog.length>24)room.captureLog.shift();
    point.lastOwner=point.owner;
   }
  }
  if(point.owner!==-1&&!(point.blue&&point.red)){
   room.scores[point.owner]=Math.min(goal,Math.round((room.scores[point.owner]+dt)*1e6)/1e6);
  }
 }
 if(room.scores.some(score=>score>=goal)){
  room.early=true;room.finished=true;room.projectiles.length=0;
 }
}
function finalize(room){
 room.scores=room.scores.map(Math.floor);
 room.draw=room.scores[0]===room.scores[1];
}
module.exports={install,advance,finalize,captureSites};

},
"./developer.cjs":function(module,require){
'use strict';
// Movement abilities are available to every authenticated participant.
function permitted(account,room){return !!account&&!(account.bannedUntil>Date.now())&&!!room&&!room.finished;}
function destination(map,room,p,target){
 if(!target||!['x','y','z'].every(k=>Number.isFinite(target[k])&&Math.abs(target[k])<=10000))return null;
 const floor=map.sample(target.x,target.z,target.y);
 if(!floor||Math.abs(floor.height-target.y)>2||floor.normal.y<.65)return null;
 const point={x:target.x,y:floor.height,z:target.z};
 if([...room.players.values()].some(q=>q!==p&&q.hp>0&&Math.abs(q.y-point.y)<3&&Math.hypot(q.x-point.x,q.z-point.z)<6))return null;
 // Check all footprint samples for ledges and wall/ceiling occupancy.
 for(const x of [-1.6,0,1.6])for(const z of [-2.3,0,2.3]){
  const dx=x*Math.cos(p.yaw)+z*Math.sin(p.yaw),dz=-x*Math.sin(p.yaw)+z*Math.cos(p.yaw);
  const h=map.floor(point.x+dx,point.z+dz,point.y);
  if(h===null||Math.abs(h-point.y)>.8)return null;
  const length=Math.hypot(dx,dz);
  if(length&&map.cast({x:point.x,y:point.y+1.1,z:point.z},{x:dx/length,y:0,z:dz/length},length+.35,.25).distance<length+.35)return null;
  if(map.cast({x:point.x+dx,y:point.y+.3,z:point.z+dz},{x:0,y:1,z:0},2.2,.2).distance<2.2)return null;
 }
 return point;
}
function command(account,room,p,m,map,now){
 if(!permitted(account,room)||!room.started)return {ok:false,message:'Дождитесь начала боя.'};
 if(p.hp<=0||p.jump||now<(p.devNext||0))return {ok:false,message:'Дождитесь приземления или перезарядки команды.'};
 if(m.action==='jump'){p.jump={ground:p.y,velocity:8};p.speed=p.turnSpeed=p.drive=p.turn=0;p.fire=false;}
 else if(m.action==='teleport'){
  const next=destination(map,room,p,m.point);if(!next)return {ok:false,message:'Точка занята или находится вне проезжей поверхности.'};
  Object.assign(p,next,{speed:0,turnSpeed:0,drive:0,turn:0,fire:false,charge:0,charging:false,impact:{x:0,y:0,z:0}});
  p.warp=(p.warp||0)+1;
 }else return {ok:false,message:'Неизвестная команда.'};
 p.devNext=now+1500;return {ok:true,message:m.action==='jump'?'Прыжок':'Телепорт выполнен'};
}
function step(p,map,dt){
 const jump=p.jump;if(!jump)return false;
 jump.velocity-=18*dt;let dy=jump.velocity*dt;
 if(dy>0){for(const x of [-1.6,0,1.6])for(const z of [-2.3,0,2.3]){
  const hit=map.cast({x:p.x+x,y:p.y+2.2,z:p.z+z},{x:0,y:1,z:0},dy+.1,.08);
  if(hit.distance<dy+.1){dy=Math.max(0,hit.distance-.1);jump.velocity=0;}
 }}
 p.y+=dy;p.speed=p.turnSpeed=0;p.fire=false;
 if(p.y<=jump.ground){p.y=jump.ground;p.jump=null;}
 return true;
}
module.exports={permitted,destination,command,step};

},
"./solo.cjs":function(module,require){
'use strict';
const points=require('./control-points.cjs');
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function contractAt(now=Date.now()){
 const day=Math.floor(now/86400000);
 return {contract:day%2?'armor':'tempo',ends:(day+1)*86400000,bonus:45};
}
function install(room,sim,data,difficulty){
 room.started=true;room.wave=1;room.hold=0;room.difficulty=difficulty;room.limit=room.solo===8?90:room.solo===9?150:300;
 // Keep the same daily contract through midnight and settlement retries.
 if(room.solo===8||room.solo===9)room.contract=contractAt().contract;
 const human=[...room.players.values()].find(p=>!p.bot);human.team=0;room.objective={x:human.x,y:human.y,z:human.z};room.scores=[0,0];
 if(room.solo===6)points.install(room,data,sim);
 for(let i=0;i<(room.solo===5||room.solo===6?5:3);i++){
  const p={id:'bot-'+i+'-'+room.id,bot:true,hull:['Hunter','Viking','Titan'][i%3],gun:['Smoky','Twins','Railgun'][i%3],kills:0,deaths:0,lastInput:0,hp:0,ws:{readyState:3},moduleSlots:[],moduleLevels:[],botIndex:i};
  p.team=i<3?1:0;
  if(!sim.spawn(p,room))throw Error('No free solo spawn');room.players.set(p.id,p);tune(p,difficulty);
 }
}
function tune(p,difficulty){p.hp=p.maxHP=(140+p.botIndex*25)*[.8,1,1.2][difficulty];p.shield=p.maxShield=0;p.maxSpeed=5.5;p.botDamage=[.65,.85,1][difficulty];}
function steer(room,map,now,sim){
 const human=[...room.players.values()].find(p=>!p.bot);if(!human)return;
 for(const bot of room.players.values())if(bot.bot&&bot.hp>0){
  const enemies=[...room.players.values()].filter(p=>p.team!==bot.team&&p.hp>0&&!(p.moduleEnds?.[1]>room.elapsed));
  const detected=enemies.sort((a,b)=>Math.hypot(a.x-bot.x,a.z-bot.z)-Math.hypot(b.x-bot.x,b.z-bot.z))[0];
  if(detected)bot.lastEnemy={x:detected.x,y:detected.y,z:detected.z,until:now+3000};
  const target=detected||(bot.lastEnemy?.until>now?bot.lastEnemy:null);
  if(!target){bot.drive=bot.turn=0;bot.fire=false;continue;}
  const dx=target.x-bot.x,dz=target.z-bot.z,d=Math.hypot(dx,dz)||1;
  bot.lastInput=now;bot.desiredAim=Math.atan2(dx,dz);bot.pitch=Math.atan2(target.y+1.1-(sim?sim.muzzleHeight(bot):bot.y+2.4),Math.max(1,d-3));
  const visible=map.cast({x:bot.x,y:bot.y+1.2,z:bot.z},{x:dx/d,y:(target.y-bot.y)/d,z:dz/d},d).distance>=d-3;
  bot.fire=enemies.length>0&&target.hp>0&&target.team!==bot.team&&visible&&d<95&&Math.abs(wrap(bot.aim-bot.desiredAim))<.15;
  const goal=room.solo===6?room.points[bot.botIndex%3].p:target;
  if((room.solo===6?Math.hypot(goal.x-bot.x,goal.y-bot.y,goal.z-bot.z)<6&&sim.visiblePoint(bot,goal):visible&&d<24)){bot.drive=0;bot.turn=0;continue;}
  if(!bot.stuckSample||now-bot.stuckSample.time>1400){
   const old=bot.stuckSample;
   if(old&&bot.drive>0&&Math.hypot(old.x-bot.x,old.z-bot.z)<.75)bot.reverseUntil=now+850;
   bot.stuckSample={time:now,x:bot.x,z:bot.z};
  }
  if(bot.reverseUntil>now){bot.drive=-1;bot.turn=bot.botIndex%2?-1:1;continue;}
  // Local obstacle avoidance: compare traversable headings toward the target.
  const desired=Math.atan2(goal.x-bot.x,goal.z-bot.z);let best=-Infinity,heading=desired;
  for(const offset of [0,.55,-.55,1.1,-1.1,1.8,-1.8,Math.PI]){
   const angle=desired+offset,n=map.move(bot,Math.sin(angle)*5,Math.cos(angle)*5),travel=Math.hypot(n.x-bot.x,n.z-bot.z);
   const crowd=[...room.players.values()].filter(q=>q!==bot&&q.hp>0&&q.team===bot.team)
    .reduce((cost,q)=>cost+Math.max(0,9-Math.hypot(q.x-n.x,q.z-n.z)),0);
   const score=-2*crowd-Math.hypot(goal.x-n.x,goal.z-n.z)+(travel<2?-20:0)+.1*travel;
   if(score>best){best=score;heading=angle;}
  }
  const error=wrap(heading-bot.yaw);bot.turn=Math.max(-1,Math.min(1,error*2));bot.drive=Math.abs(error)<1.1?1:0;
 }
}
function finish(room,victory){room.finished=true;room.victory=victory;room.projectiles.length=0;}
function advance(room,sim,dt){
 if(room.solo===5||room.solo===6){
  if(room.solo===6){points.advance(room,sim,dt);if(room.finished)points.finalize(room);}
  if(room.finished||room.scores.some(s=>s>=(room.solo===5?10:100))){room.draw=Math.floor(room.scores[0])===Math.floor(room.scores[1]);finish(room,!room.draw&&room.scores[0]>room.scores[1]);}return;
 }
 if(room.finished)return;const human=[...room.players.values()].find(p=>!p.bot);if(!human)return;
 if(human.hp<=0){finish(room,false);return;}
 const bots=[...room.players.values()].filter(p=>p.bot),alive=bots.filter(p=>p.hp>0);
 if(room.solo===2){
  const near=p=>Math.hypot(p.x-room.objective.x,p.z-room.objective.z)<18;
  if(near(human)&&!alive.some(near))room.hold+=dt;
  if(room.hold>=90){finish(room,true);return;}
 }
 if(!alive.length){
  if(room.solo===0||room.solo===8||room.solo===9&&room.wave>=2||room.solo===1&&room.wave>=3){finish(room,true);return;}
  room.nextWave??=room.elapsed+5;
  if(room.elapsed>=room.nextWave){
   for(const bot of bots){
    if(!sim.spawn(bot,room)){
     // Never count a missing reinforcement as a kill or a cleared wave.
     for(const other of bots)other.hp=0;
     room.nextWave=room.elapsed+1;
     return;
    }
    tune(bot,room.difficulty);
   }
   room.wave++;
   if(room.solo!==9){
    human.hp=Math.min(human.maxHP,human.hp+human.maxHP*.25);
    human.shield=human.maxShield;
   }
   room.nextWave=null;
  }
 }
}
module.exports={contractAt,install,steer,advance,tune};

},
"./supply-drops.cjs":function(module,require){
'use strict';
const crypto=require('node:crypto');
// A recovery drone is match-only. It never changes the account or the normal reward sequence.
function droneTick(room,map){
 const now=room.elapsed;
 for(const p of room.players.values()){
  if(!p.droneUntil)continue;
  if(p.hp<=0){p.droneUntil=0;continue;}
  while(p.nextPulse<=now+1e-7 && p.nextPulse<=p.droneUntil+1e-7){
   p.shield=Math.min(p.maxShield,p.shield+.1*p.maxShield);
   p.nextPulse+=2;
  }
  if(now>=p.droneUntil)p.droneUntil=0;
 }
 room.nextDrone??=6;
 if(now<room.nextDrone||room.drops.length>=6||room.drops.some(d=>Math.hypot(d.x,d.z)<5))return;
 const floor=map.sample(0,0,0);
 if(!floor||map.cast({x:0,y:floor.height+1,z:0},{x:0,y:1,z:0},18,.6).distance<18)return;
 room.drops.push({id:crypto.randomUUID(),kind:3,x:0,y:floor.height,z:0,land:now+5,expires:now+35,amount:12});
 room.nextDrone=now+45;
}
// Authored combat envelope (metres). Sampling a fixed lattice avoids weighting
// outer scenery by mesh density. Test the same footprint as a tank relocation.
const {destination}=require('./developer.cjs');
const supplyCache=new WeakMap();
function supplySites(data,map){
 if(supplyCache.has(map))return supplyCache.get(map);
 const sites=[],room={players:new Map()},tank={yaw:0};
 const starts=data.spawns||[];
 for(let i=-4;i<=4;i++)for(let j=-3;j<=3;j++){
  const x=i*11,z=j*11;
  if(starts.length){
   const distance=Math.min(...starts.map(s=>Math.hypot(x-s.x,z-s.z)));
   if(distance<7||distance>72)continue;
  }
  const floor=map.sample(x,z,0);
  if(!floor)continue;
  const point=destination(map,room,tank,{x,y:floor.height,z});
  if(!point)continue;
  if(map.cast({x,y:point.y+1,z},{x:0,y:1,z:0},18,.6).distance<18)continue;
  sites.push(point);
 }
 supplyCache.set(map,sites);
 return sites;
}
// No per-player collection quota. Bound only the unclaimed objects on the map.
function tick(room,data,map,reward){
 if(!room.started||room.finished||room.practice||room.closed)return;
 room.drops??=[];room.nextDrop??=10;room.dropSequence??=0;
 room.drops=room.drops.filter(d=>room.elapsed<d.expires);
 const droneMap=room.map==='HeliosBattle'||room.map==='LockBattle';
 if(droneMap)droneTick(room,map);
 if(!room.front&&room.elapsed>=room.nextDrop&&room.drops.length<6){
  room.nextDrop=room.elapsed+12;
  const sites=supplySites(data,map);
  // Reservoir sampling is uniform over the free cells, even on a crowded arena.
  let chosen=null,count=0;
  for(const point of sites){
   const {x,z}=point;
   if(droneMap&&Math.hypot(x,z)<5)continue;
   if(room.drops.some(d=>Math.hypot(d.x-x,d.z-z)<5))continue;
   if(crypto.randomInt(++count)===0)chosen=point;
  }
  if(chosen){
   const {x,y,z}=chosen;
   const kind=room.dropSequence++%3;
   room.drops.push({id:crypto.randomUUID(),kind,x,y,z,land:room.elapsed+5,expires:room.elapsed+65,module:crypto.randomInt(17),amount:kind===0?25:kind===2?3:1});
  }
 }
 for(const d of [...room.drops]){
  if(room.elapsed<d.land)continue;
  for(const p of room.players.values()){
   if(p.bot||p.disconnectedUntil||!p.accountId||p.hp<=0||p.ws?.readyState!==1)continue;
   const dx=d.x-p.x,dz=d.z-p.z,dy=d.y-p.y,len=Math.hypot(dx,dz);
   if(len>3||Math.abs(dy)>1.8)continue;
   if(len>.01&&map.cast({x:p.x,y:p.y+1,z:p.z},{x:dx/len,y:dy/len,z:dz/len},len).distance<len-.1)continue;
   if(d.kind===1){
    const slots=p.moduleSlots?.slice(0,4);if(!slots?.length)continue;
    d.module=slots.reduce((best,id)=>(p.moduleReady?.[id]||0)>(p.moduleReady?.[best]||0)?id:best,slots[0]);
   }
   if(d.kind===3){
    if(!droneMap||p.droneUntil>room.elapsed||!(p.maxShield>0))continue;
    p.droneUntil=room.elapsed+d.amount;p.nextPulse=room.elapsed+2;
   }else if(!reward?.(room,p,d))continue;
   if(d.kind===1){p.moduleReady??=Array(17).fill(0);p.moduleReady[d.module]=room.elapsed;}
   p.lastDrop={id:d.id,kind:d.kind,module:d.module,amount:d.amount};
   room.drops.splice(room.drops.indexOf(d),1);break;
  }
 }
}
function packet(room){return (room.drops||[]).map(d=>({id:d.id,kind:d.kind,module:d.module,amount:d.amount,x:d.x,y:d.y+Math.max(0,d.land-room.elapsed)*3,z:d.z,falling:room.elapsed<d.land}));}
module.exports={tick,packet,supplySites};

},
"./rebirth.cjs":function(module,require){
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

},
"./atlas.cjs":function(module,require){
'use strict';
const {geometry}=require('./geometry.cjs');
const {createSimulation}=require('./simulation.cjs');
// A self-contained battlefield above the host scene. All dimensions are metres.
// x,z,width,depth,kind,height,base elevation relative to Y,breakable bit.
const Y=240;
const names=['','Песчаный рубеж','Промзона','Цитадель','Арктика','Мегаполис','Припять','Вулкан','Литейный цех'];
const plans=[
 [],
 [[17,-12,8,4,4],[37,15,4,14,6],[42,-18,10,3,3],[55,4,5,10,6]],
 [[18,11,14,3,4],[39,-11,12,3,5],[50,18,4,15,9],[56,-22,4,9,8],[32,31,4,6,9]],
 [[16,-10,6,6,9],[16,10,6,6,9],[34,17,4,17,7],[34,-17,4,17,7],[54,0,6,8,14]],
 [[19,-16,5,6,4],[36,8,5,6,5],[54,-8,5,6,4],[42,29,10,4,6]],
 [[18,10,5,6,15],[30,-11,6,7,19],[46,11,7,8,18],[53,-13,7,6,16],[55,31,6,8,11]],
 [[21,-13,15,4,9],[38,12,4,12,13],[44,-21,4,14,9],[56,10,5,13,7],[32,32,9,5,4]],
 [[22,14,6,4,4],[39,-8,6,7,7],[51,21,6,7,6],[56,-31,5,7,9]],
 // Twin furnaces. The gantry, a roofed casting line and the broad central
 // transfer platform remain separate lanes even when every shutter opens.
 [[18,-11,9,4,5],[36,-18,6,11,12],[33,20,5,8,7],[54,12,7,4,4],[57,-16,4,8,9]]
];
const inside=(t,x,z,pad=0)=>Math.abs(t[0]-x)<=t[2]/2+pad&&Math.abs(t[1]-z)<=t[3]/2+pad;
const terrains=[
 {title:'Литейный цех',lane:28,width:18,cover:plans[8]},
 {title:'Северный док',lane:32,width:22,cover:[[19,-16,12,4,5],[38,13,4,18,8],[47,-20,12,4,5],[56,23,4,10,6],[34,-36,4,7,5]]},
 {title:'Янтарный карьер',lane:26,width:16,cover:[[14,-11,6,5,8],[28,-16,8,5,4],[35,23,6,12,10],[47,10,11,4,4],[53,-16,6,14,8],[19,40,11,5,5]]},
 {title:'Нулевая орбита',lane:30,width:20,cover:[[18,-15,5,7,11],[29,14,5,8,10],[40,31,12,5,6],[42,-16,6,5,14],[53,14,6,5,14],[58,-33,5,12,6]]}
];
function layout(n,sector=0){
 if(!Number.isInteger(n)||!names[n])throw Error('unknown_atlas');
 const terrain=n===8?terrains[sector]:null;
 if(n===8&&!terrain)throw Error("unknown_sector");
 const lane=terrain?.lane??[0,24,28,26,30,22,24,28,28][n],width=terrain?.width??[0,14,12,18,20,12,16,14,18][n];
 const tiles=[[0,0,16,width,0,1,-1,-1],[0,-lane,16,14,0,1,-1,-1],
  [0,-lane,26,14,5,1,7,-1],[0,lane,16,12,3,1,5,0]];
 for(const s of [-1,1]){
  tiles.push([36*s,0,56,96,0,1,-1,-1],[18*s,lane,20,12,4,6,0,-1],
    [27*s,0,2,8,2,3,0,s<0?1:2],[16*s,12,6,5,6,0,0,-1],
    [49*s,-41,6,6,7,0,0,-1],[10*s,lane-6,3,3,2,4,0,s<0?3:4]);
  if(n===8)tiles.push([34*s,-8,3,8,2,4,0,s<0?5:6]);
  for(const z of [-lane-7,-lane+7])tiles.push([9*s,z,5,2,8,7,0,-1]);
  for(const [x,z,w,d,h] of terrain?.cover??plans[n]){
   const px=Math.abs(z-12)<d/2+3&&x-w/2<22?Math.ceil(23+w/2):x;
   tiles.push([px*s,z,w,d,1,h,0,-1]);
  }
 }
 return {lane,width,tiles};
}
function arena(r,rules,routes,faces){
 const {lane,width,tiles}=layout(r.atlas,r.sector);
 const state=r.field={broken:0,strike:0,rockX:0,rockZ:0,eta:12,hitX:0,hitZ:0,tiles:tiles.flat()};
 // Repeated ticks can see the same event before the outbound snapshot.
 // A single shot may weaken a structure or destroy it, never both.
 const foundry=r.atlas===8,processed=foundry?new WeakSet():null;
 if(foundry){state.cracked=0;state.title=terrains[r.sector||0].title;}
 const solid=t=>t[7]<0||!(state.broken&(1<<t[7]));
 const blocks=tiles.filter(t=>[1,2,8].includes(t[4]));
 const pads=tiles.filter(t=>t[4]===6||t[4]===7);
 const bases=[-1,1].map(s=>({x:46*s,y:Y,z:0}));
 const data={spawns:[],nav:[],walls:[]};
 function floor(x,z){
  if(Math.abs(x)>64||Math.abs(z)>48)return null;
  if(Math.abs(z-lane)<=6&&Math.abs(x)<=28){
   if(Math.abs(x)<8&&(state.broken&1))return null;
   return Y+Math.min(6,(28-Math.abs(x))*.3);
  }
  if(Math.abs(x)<8&&Math.abs(z)>width/2&&Math.abs(z+lane)>7)return null;
  return Y;
 }
 const free=(x,z)=>!blocks.some(t=>solid(t)&&inside(t,x,z,1.75));
 for(const s of [-1,1])for(const x of [36,47,59])for(const z of [-36,-24,-12,0,12,24,36]){
  if(free(x*s,z))data.spawns.push({x:x*s,y:Y,z});
 }
 let mesh;
 const map={floor,sample(x,z){const height=floor(x,z);return height==null?null:{height,normal:map.support({x,z})};},cast:(...args)=>mesh.cast(...args),wallDistance:(...args)=>mesh.wallDistance(...args),
  support(p){const a=Math.abs(p.x);if(Math.abs(p.z-lane)<=6&&a>8&&a<28)return {x:Math.sign(p.x)*.28735,y:.95783,z:0};return {x:0,y:1,z:0};},
  move(p,dx,dz,slide=true){
   if(p.flight||p.falling)return {x:p.x,y:p.y,z:p.z};
   for(const [x,z] of slide?[[p.x+dx,p.z+dz],[p.x+dx,p.z],[p.x,p.z+dz]]:[[p.x+dx,p.z+dz]]){
    const y=floor(x,z);
    if(!free(x,z))continue;
    if(y==null){
     if(p.hp>0&&!p.bot&&r.started)return {x,y:p.y,z};
     continue;
    }
    if(Math.abs(y-p.y)<.81)return {x,y,z};
   }
   return {x:p.x,y:p.y,z:p.z};
  }};
 const ctx={bases,data,map,walls:[],sim:createSimulation(data,map,rules)};
 function rebuild(){
  const walls=[];
  for(const t of tiles){
   const [x,z,w,d,k,h,y]=t;
   if(!solid(t)||k===6||k===7)continue;
   if(k===4){
    const a=x-w/2,b=x+w/2,l=z-d/2,u=z+d/2,ya=floor(a,z),yb=floor(b,z);
    walls.push(a,ya,l,a,ya,u,b,yb,u,a,ya,l,b,yb,u,b,yb,l);
   }else faces(walls,{p:{x,y:Y+y+h/2,z},size:{x:w,y:h,z:d}});
  }
  mesh=geometry({walls,nav:[]});
  map.blocks=blocks.filter(solid);map.roofs=tiles.filter(t=>t[4]===5&&solid(t));
  const path=routes(map,map.blocks.map(([x,z,w,d])=>({p:{x,z},size:{x:w,z:d}})));
  ctx.path=path;ctx.patrols=bases.map(path.patrol);ctx.drops=[{p:{x:0,y:Y,z:0}},{p:{x:0,y:Y,z:-lane}}];
  if(!(state.broken&1))ctx.drops.push({p:{x:0,y:Y+6,z:lane}});
 }
 rebuild();
 function eliminate(p){
  p.hp=0;p.deaths++;p.respawn=3;p.speed=0;p.fire=false;p.charge=0;p.charging=false;
  p.falling=p.flight=null;
 }
 ctx.step=dt=>{
  let changed=false;
  for(const hit of r.shots){
   if(!hit.impact||hit.drone||processed?.has(hit))continue;
   if(processed)processed.add(hit);
   const b=hit.b;
   for(const t of tiles)if(t[7]>=0&&solid(t)&&inside(t,b.x,b.z,.55)&&b.y>=Y+t[6]-.55&&b.y<=Y+t[6]+t[5]+.55){
    // The deck and either pier share their damage and fail together.
    const bit=1<<t[7],mask=(bit&25)?25:bit;
    if(foundry&&!(state.cracked&mask)){
     state.cracked|=mask;
     break;
    }
    state.broken|=mask;
    changed=true;
    if(foundry)break;
   }
  }
  if(changed)rebuild();
  if(r.atlas===7){
   state.eta-=dt;
   if(state.eta<=0){
    state.strike++;state.hitX=state.rockX;state.hitZ=state.rockZ;
    for(const t of r.players.values())if(t.hp>0&&Math.hypot(t.x-state.hitX,t.z-state.hitZ)<6){
     t.hp-=85;if(t.hp<=0)eliminate(t);
    }
    state.eta=12;state.rockX=[0,34,-36,0][state.strike%4];state.rockZ=state.strike%4===3?-lane:0;
   }
  }
  for(const p of r.players.values()){
   if(p.hp<=0||p.jump||p.perch)continue;
   if(p.flight){
    const f=p.flight,t=Math.min(1,(r.elapsed-f.start)/1.4);
    p.x=f.from*(1-2*t);p.y=Y+24*t*(1-t);p.z=12;
    if(t===1){p.flight=null;p.padReady=r.elapsed+3;}
    continue;
   }
   if(p.falling||floor(p.x,p.z)==null){
    p.falling=(p.falling||0)+dt;p.y-=28*p.falling*dt;p.speed=0;p.fire=false;
    if(p.falling>.88)eliminate(p);
    continue;
   }
   if(p.padReady>r.elapsed||Math.abs(p.speed)<2)continue;
   for(const t of pads)if(inside(t,p.x,p.z)){
    if(t[4]===6&&p.x*p.speed*Math.sin(p.yaw)<0){
     p.flight={from:p.x,start:r.elapsed};p.impact={x:0,y:0,z:0};
    }else if(t[4]===7){
     p.x=-p.x;p.z=-37;p.warp++;p.padReady=r.elapsed+5;
    }
   }
  }
 };
 return ctx;
}
module.exports={names,layout,arena};

},
"./round.cjs":function(module,require){
'use strict';
const {randomUUID}=require('node:crypto');
const points=require('./control-points.cjs');
function canRepeat(room){
 return room.finished&&room.rewardSettled&&!room.practice&&room.solo===undefined&&room.players.size>=2&&
  room.players.size===room.finalSize&&[...room.players.values()].every(p=>!p.bot&&!p.disconnectedUntil&&p.ws.readyState===1);
}
function vote(room,p,context){
 if(!canRepeat(room))return;
 p.repeat=true;
 if(![...room.players.values()].every(t=>t.repeat))return;
 // Keep socket and player references stable. Build the entire next round before switching.
 const next={id:randomUUID(),map:room.map,mode:room.mode,climate:room.climate,league:room.league,closed:room.closed,
  teamBattle:room.teamBattle,players:new Map(),observers:room.observers,seats:new Map(),reservations:new Map(),
  elapsed:0,scores:[0,0],started:false,finished:false,shots:[],projectiles:[]};
 for(const prev of room.players.values()){
  const tank={};
  for(const k of ['id','accountId','ws','name','avatar','league','hull','gun','livery','hullLevel','gunLevel','team','moduleSlots','moduleLevels','lastInput'])tank[k]=prev[k];
  Object.assign(tank,{activeSeconds:0,matchXP:0,startXP:prev.ws.account?.xp||0,kills:0,assists:0,deaths:0,captures:0,warp:prev.warp});
  if(!context.sim.spawn(tank,next))return;
  next.players.set(tank.id,tank);
 }
 if(next.mode==='points')points.install(next,context.data,context.sim);
 for(const tank of room.players.values()){
  const fresh=next.players.get(tank.id);
  for(const k of Object.keys(tank))delete tank[k];
  next.players.set(fresh.id,Object.assign(tank,fresh));
 }
 for(const k of Object.keys(room))delete room[k];
 Object.assign(room,next);
}
function finish(room){
 if(room.finalSize!==undefined)return;
 room.finalSize=room.players.size;
 if(room.solo!==undefined)return;
 if(room.teamBattle)room.draw=room.scores[0]===room.scores[1];
 else{
  const best=Math.max(...[...room.players.values()].map(p=>p.kills));
  room.draw=[...room.players.values()].filter(p=>p.kills===best).length>1;
 }
}
module.exports={vote,canRepeat,finish};

},
"./matchmaking.cjs":function(module,require){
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

},
"./training.cjs":function(module,require){
'use strict';
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
function checkpoint(room,p,step){
  room.training={step,x:p.x,z:p.z,aim:p.aim,shots:p.shotsFired||0,modules:p.moduleActivations||0};
}
function install(room,p){room.started=true;room.limit=600;room.difficulty=0;p.team=0;checkpoint(room,p,0);}
// Plan two short, driveable legs using the same terrain query as real movement.
function fork(p,map){
 if(!map?.move)return;
 const leg=(start,angle,n)=>{
   const x=Math.sin(angle),z=Math.cos(angle);
   let at=start;
   for(let i=0;i<n;i++){
     const next=map.move(at,x,z,false);
     if(!next||Math.hypot(next.x-at.x-x,next.z-at.z-z)>.05)return;
     at=next;
   }
   return {x:at.x,y:at.y,z:at.z};
 };
 for(const n of [9,6]){
  for(const turn of [0,1,-1,2,-2,3,-3,4]){
   const heading=p.yaw+turn*Math.PI/4;
   const paths=[];
   for(const side of [-1,1]){
    const gate=leg(p,heading+side*Math.PI/4,n);
    const ring=gate&&leg(gate,heading,n);
    if(ring)paths.push({gate,ring});
   }
   if(paths.length===2)return paths;
  }
 }
}
function advance(room,p,map){
  if(room.finished||!p||!room.training)return;
  const t=room.training;
  if(room.drill&&t.step===5){
    const inside=q=>Math.abs(p.y-q.y)<2&&Math.hypot(p.x-q.x,p.z-q.z)<=3;
    if(t.flanks.length===2){
      const chosen=t.flanks.find(path=>inside(path.gate));
      if(chosen)t.flanks=[chosen];
    }else if(inside(t.flanks[0].ring)){
      room.drill=false;
      checkpoint(room,p,room.returnStep);
    }
    return;
  }
  if(t.step===4&&!t.cover){
    t.shots=p.shotsFired||0;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      if(map.wallDistance({x:p.x,y:p.y+1,z:p.z},{x:Math.sin(a),y:0,z:Math.cos(a)},5)<5){
        t.cover={x:p.x,z:p.z};break;
      }
    }
    return;
  }
  if(t.step===4&&(p.shotsFired||0)>t.shots&&!t.firingPosition){
    t.shots=p.shotsFired;
    if(Math.hypot(p.x-t.cover.x,p.z-t.cover.z)>=3)t.firingPosition={x:p.x,z:p.z};
  }
  const done=t.step===0?Math.hypot(p.x-t.x,p.z-t.z)>=8:
    t.step===1?Math.abs(angle(p.aim-t.aim))>=Math.PI/4:
    t.step===2?(p.shotsFired||0)>t.shots:
    t.step===3?(p.moduleActivations||0)>t.modules:
    t.step===4&&t.firingPosition&&Math.hypot(p.x-t.firingPosition.x,p.z-t.firingPosition.z)>=8;
  if(!done)return;
  if(room.drill){room.drill=false;checkpoint(room,p,room.returnStep);return;}
  checkpoint(room,p,t.step+1);
  if(room.training.step===4){room.finished=true;room.victory=true;room.projectiles.length=0;}
}
module.exports={install,advance};

// A drill cannot advance the mandatory training checkpoints.
function repeat(room,p,step,map){
 if(step===-1&&room.drill&&!room.finished){
   room.drill=false;checkpoint(room,p,room.returnStep);return;
 }
 if(room.finished||room.drill||!Number.isInteger(step)||step<0||step>5)return;
 if(step===5){
   if(room.map!=='SandboxBattle'||room.training.step!==3)return;
   const flanks=fork(p,map);
   if(!flanks)return;
   room.returnStep=3;
   room.drill=true;
   checkpoint(room,p,5);
   room.training.flanks=flanks;
   return;
 }
 if(step>room.training.step&&step!==4)return;
 room.returnStep=room.training.step;
 room.drill=true;
 checkpoint(room,p,step);
 if(step===3)p.moduleReady=Array(17).fill(0);
}
module.exports.repeat=repeat;

},
"./lobby.cjs":function(module,require){
'use strict';
const crypto=require('node:crypto');
const cup=require("./cup.cjs");
const titans=require('./titans.cjs');
const capacity=r=>r.operation?1:r.front?cup.capacity(r):CAPACITY;
const CAPACITY=8,LEASE_MS=120000;
const variant=r=>r.atlas===titans.ATLAS?{sport:r.sport??0,sector:r.sector??0}:{};
function validateVariant(m,atlas){
 for(const key of ['sport','sector']){
  const id=m[key];
  if(id!==undefined&&(!Number.isInteger(id)||id<0||id>(atlas===titans.ATLAS?3:0)))throw Error('unknown_'+key);
 }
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
 function quick(p,map,front=false,operation=0,atlas=0,night=false,rig,sport=0,sector=0){
  if(!maps.has(map))throw Error('unknown_map');
  if(activeRoom(p.id))throw Error('already_in_battle');
  const matches=r=>(r.atlas||0)===atlas&&!!r.night===night&&(r.operation||0)===operation&&
   (r.sport||0)===sport&&(r.sector||0)===sector&&!!r.front===front&&r.map===map&&listed(r);
  const own=reservation(p.id);if(own&&matches(own[1]))return reserve(own[0],p,rig);
  const candidates=[...rooms].filter(([,r])=>!operation&&matches(r)&&canJoin(r,p.id));
  candidates.sort((a,b)=>Number(a[1].started)-Number(b[1].started)||occupancy(b[1])-occupancy(a[1]));
  if(candidates.length)return reserve(candidates[0][0],p,rig);
  if(rooms.size>=64)throw Error('server_busy');
  const name=(front?'cup-':'sw-')+crypto.randomBytes(5).toString('hex');
  rooms.set(name,{...(front?{atlas,night,...variant({atlas,sport,sector}),operation,front:true,teamBattle:true,mode:"ctf",serial:0,scores:[0,0],seats:new Map()}:{}),id:crypto.randomUUID(),map,players:new Map(),reservations:new Map(),elapsed:0,started:false,finished:false,shots:[],projectiles:[]});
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
    joined=quick(p,'HeliosBattle',true,0,m.atlas,m.night===true,m.rig,m.sport,m.sector);break;
   case 'iron':
    if(!Number.isInteger(m.operation)||m.operation<1||m.operation>5||!Object.hasOwn(cup.sectors,m.map))throw Error('unknown_operation');
    joined=quick(p,m.map,true,m.operation);break;
   case 'cup':if(!Object.hasOwn(cup.sectors,m.map))throw Error('unknown_map');joined=quick(p,m.map,true);break;
   case 'quick':joined=quick(p,m.map);break;
   case 'join':{
    const room=rooms.get(m.room);
    if(!room)throw Error('room_unavailable');
    validateVariant(m,room.atlas);
    if(m.sport!==undefined&&m.sport!==(room.sport??0)||m.sector!==undefined&&m.sector!==(room.sector??0))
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

},
"./league38.cjs":function(module,require){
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
 if(atlas!==ATLAS||!index(sport)||!index(sector)||!Number.isFinite(activeSeconds)||activeSeconds<10||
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
  if(!room.finished||!room.started||!room.front||room.atlas!==ATLAS||room.practice||settled.has(room))return;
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

}};
class Bus {
 constructor(){this.h={};this.clients=new Set()}
 on(k,f){(this.h[k]??=[]).push(f)}
 emit(k,...args){for(const f of this.h[k]||[])f(...args)}
}
const modules={'node:fs':{},'node:path':{},ws:{WebSocketServer:Bus,WebSocket:{OPEN:1}},'node:crypto':{
 randomUUID:()=>crypto.randomUUID(),randomInt:n=>Math.floor(Math.random()*n),
 randomBytes:n=>({toString:()=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('')})}};
function require(key){
 if(!modules[key]){const m={exports:{}};modules[key]=m.exports;factories[key](m,require);modules[key]=m.exports}
 return modules[key]
}
const __dirname='',native=globalThis.fetch.bind(globalThis);
let loading,sandboxLoad,records;
async function json(path){
 const res=await native(path);
 if(!res.ok)throw Error(path+' HTTP '+res.status);
 return res.json();
}
function arena(){
 return loading??=json('maps.json?v=38').then(maps=>{
  records=maps;
  return require('./arena.cjs').attachArena(new Bus(),{base:'/',maps,rules:maps.rules,lazyMaps:true,guestLeague:true,
   onRoundEnd:roundEnd});
 }).catch(e=>{loading=null;throw e});
}
function sandbox(){
 return sandboxLoad??=Promise.all([arena(),json('sandbox.json?v=38')]).then(([,data])=>{
  records.SandboxBattle=data;
 }).catch(e=>{sandboxLoad=null;throw e});
}
// Guest simulation runs off the rendering thread when dedicated workers are
// available. The bundled script is also the worker entry, with the same rules,
// seat reservations and socket protocol as the single-thread fallback.
const background=typeof document==='undefined';
const sourceURL=background?null:document.currentScript?.src;
let boot,serial=0;
const sockets=new Map(),requests=new Map();
function simulation(){
 if(background||!sourceURL||typeof Worker!=='function'||navigator.hardwareConcurrency<3)return Promise.resolve(null);
 if(boot)return boot;
 boot=new Promise(resolve=>{
  let worker,ready=false;
  function unavailable(){
   clearTimeout(timer);worker?.terminate();
   if(!ready){resolve(null);return;}
   boot=null;
   for(const waiter of requests.values())waiter.reject(Error('Guest worker stopped'));
   requests.clear();
   for(const client of sockets.values())client.finish(1011,'Guest worker stopped');
  }
  const timer=setTimeout(unavailable,12000);
  try{worker=new Worker(sourceURL,{name:'Steel Warden simulation'});}
  catch{unavailable();return;}
  worker.onerror=unavailable;
  worker.onmessage=({data:m})=>{
   if(m.type==='ready'){clearTimeout(timer);ready=true;resolve(worker);return;}
   if(m.type==='result'){
    const waiter=requests.get(m.id);requests.delete(m.id);
    if(m.error)waiter?.reject(Error(m.error));else waiter?.resolve(m.body);
   }else if(m.type==='summary')roundEnd(m.body);
   else{
    const client=sockets.get(m.id);if(!client)return;
    if(m.type==='open'){client.readyState=1;client.onopen?.({});}
    if(m.type==='close')client.finish(m.code,m.reason);
    if(m.type==='data'&&client.readyState===1)client.onmessage?.({data:m.data});
   }
  };
 });
 return boot;
}
function roundEnd(detail){
 if(background)postMessage({type:'summary',body:detail});
 else window.dispatchEvent(new CustomEvent('warden-round-end',{detail}));
}
async function requestLobby(body){
 const worker=await simulation();
 if(!worker)return (await arena()).lobby.handle(guestPilot,body,[guestPilot]);
 return new Promise((resolve,reject)=>{
  const id=++serial;
  requests.set(id,{resolve,reject});
  worker.postMessage({type:'lobby',id,body,pilot:guestPilot});
 });
}
async function warm(type){
 const worker=await simulation();
 if(worker)worker.postMessage({type});
 else await (type==='sandbox'?sandbox():arena());
}
function serve(){
 globalThis.onmessage=async({data:m})=>{
  const id=m.id;
  if(m.pilot)Object.assign(guestPilot,m.pilot);
  if(m.type==='lobby'){
   try{postMessage({type:'result',id,body:await requestLobby(m.body)});}
   catch(e){postMessage({type:'result',id,error:e.message});}
  }else if(m.type==='connect'){
   const socket=new GuestSocket(m.url);
   sockets.set(id,socket);
   socket.onopen=()=>postMessage({type:'open',id});
   socket.onmessage=e=>postMessage({type:'data',id,data:e.data});
   socket.onclose=e=>{sockets.delete(id);postMessage({type:'close',id,...e});};
  }else if(m.type==='input')sockets.get(id)?.send(m.data);
  else if(m.type==='stop')sockets.get(id)?.close(m.code,m.reason);
  else if(m.type==='warm'||m.type==='sandbox')warm(m.type).catch(console.warn);
 };
 postMessage({type:'ready'});
}
if(!background){
 window.addEventListener('warden-sandbox',()=>warm('sandbox').catch(console.warn));
 document.addEventListener('click',e=>{if(e.target.closest('[data-play]'))warm('warm').catch(console.warn)});
}
const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
if(!background)window.fetch=async (input,opts={})=>{
 const path=new URL(input.url||input,location.href).pathname;
 if(path==='/auth/me'||path==='/player/sync')return respond(guestPilot);
 if(path==='/player/action'){
  const {category,item,revision}=JSON.parse(opts.body||'{}');
  if(revision!==guestPilot.revision||!Object.hasOwn(guestParts,category)||!guestParts[category].includes(item))
   return respond({error:'В гостевой игре доступны корпуса и пушки'},400);
  guestPilot.loadout[category]=item;
  guestPilot.revision++;
  return respond(guestPilot);
 }
 if(path==='/operations/today')return respond(require('./solo.cjs').contractAt());
 if(path==='/player/lobby'){
  try{return respond(await requestLobby(JSON.parse(opts.body||'{}')))}
  catch(e){console.warn(e);return respond({error:e.message},400)}
 }
 if(/^\/(player|auth|operations)\//.test(path))return respond({error:'Отключено в гостевой версии'},403);
 return native(input,opts)
};
const Native=globalThis.WebSocket;
class GuestSocket{
 static OPEN=1;
 constructor(url,...args){
  if(new URL(url).pathname!='/arena')return new Native(url,...args);
  this.readyState=0;this.bufferedAmount=0;
  simulation().then(async worker=>{
   if(this.readyState!==0)return;
   if(worker){
    this.remote=worker;this.id=++serial;sockets.set(this.id,this);
    worker.postMessage({type:'connect',id:this.id,pilot:guestPilot,url:String(url)});
    return;
   }
   const {wss}=await arena();
   if(this.readyState!==0)return;
   const peer=this.peer=new Bus();
   Object.assign(peer,{account:guestPilot,authValid:()=>true,readyState:1,bufferedAmount:0,
    send:data=>queueMicrotask(()=>{if(this.readyState===1)this.onmessage?.({data})}),
    terminate:()=>this.close(1000),close:(code,reason)=>this.close(code,reason),ping:()=>peer.emit('pong')});
   this.connect=()=>wss.emit('connection',peer);this.readyState=1;this.onopen?.({});
  }).catch(e=>{console.warn(e);this.close(1011,'Arena unavailable')});
 }
 send(data){
  if(this.readyState!==1)return;
  if(this.remote){this.remote.postMessage({type:'input',id:this.id,data});return;}
  if(this.pending){this.pending.push(data);return;}
  if(!this.joined){
   this.joined=true;
   const first=JSON.parse(data);
   if(first.type==='join'&&first.map==='SandboxBattle'&&!records.SandboxBattle){
    this.pending=[data];
    sandbox().then(()=>{
     const queue=this.pending;this.pending=null;
     if(this.readyState!==1)return;
     this.connect();
     for(const msg of queue)if(this.readyState===1)this.peer.emit('message',msg,false);
    }).catch(e=>{console.warn(e);this.close(1011,'Sandbox unavailable')});
    return;
   }
   this.connect();
  }
  this.peer.emit('message',data,false);
 }
 close(code=1000,reason=''){
  if(this.readyState===3)return;
  if(this.remote)this.remote.postMessage({type:'stop',id:this.id,code,reason});
  this.finish(code,reason);
 }
 finish(code,reason){
  if(this.readyState===3)return;
  this.readyState=3;
  if(this.remote)sockets.delete(this.id);
  if(this.peer){this.peer.readyState=3;this.peer.emit('close',code)}queueMicrotask(()=>this.onclose?.({code,reason}))
 }
}

if(background){serve();return;}
window.wardenLeagueRules=require('./league38.cjs');
window.WebSocket=GuestSocket;

// Match totals are local to this guest round. Never grant account currency here.
;(()=>{
 let timer,notice
 function dismiss(){clearTimeout(timer);notice?.remove();notice=null}
 window.addEventListener('tanki-scene',dismiss)
 window.addEventListener('warden-round-end',({detail:{xp,kills,captures}})=>{
  dismiss()
  const en=document.documentElement.lang==='en'
  notice=document.createElement('div')
  notice.id='warden-summary';notice.role='status'
  notice.textContent=(en?'Round':'За бой')+'   +'+xp+' XP    /    '+(en?'Kills ':'Подбито ')+kills+'    /    '+(en?'Captures ':'Захваты ')+captures
  document.body.append(notice)
  timer=setTimeout(dismiss,3600)
 })
})()

})();