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
  const reject=reason=>{ws.close(1008,reason);setTimeout(()=>{if(ws.readyState!==WebSocket.CLOSED)ws.terminate();},500).unref();};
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
   if(m.type==='repeat-step'&&player&&room.solo===7){training.repeat(room,player,m.step,contextFor(room).map,m.returnTrip===true);return;}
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
    if(now-p.lastInput>15000||!p.ws.authValid())p.ws.terminate();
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
    packet.requiredSeconds=options.guestLeague&&room.atlas===8?(room.caravan?0:10):room.practice||room.closed||room.solo===7?0:room.solo===undefined?60:30;
    if(room.finished){
     if(options.onRoundEnd&&!room.summarySent){
      room.summarySent=true;
      options.onRoundEnd({match:room.id,atlas:room.atlas,sport:room.sport||0,sector:room.sector||0,...(room.caravan?{caravan:true}:{}),activeSeconds:Math.floor(p.activeSeconds||0),won:room.scores?.[p.team]>room.scores?.[1-p.team],draw:!!room.draw,xp:Math.max(0,Math.floor(p.matchXP||0)),kills:p.kills||0,captures:p.captures||0});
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
