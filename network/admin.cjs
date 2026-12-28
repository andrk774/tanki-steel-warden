'use strict';
const progression=require('./progression.cjs');
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');
const derive=require('util').promisify(crypto.scrypt);
const economy=require('./economy.cjs');
const referrals=require('./referrals.cjs');
const hash=s=>crypto.createHash('sha256').update(s).digest();
function createAdmin(options={}){
 const directory=options.directory||process.env.WARDEN_DATA||path.join(process.env.LOCALAPPDATA||os.homedir(),'TankiLocalAdmin');fs.mkdirSync(directory,{recursive:true});
 const passwordFile=path.join(directory,'admin-password.txt');
 if(!fs.existsSync(passwordFile))fs.writeFileSync(passwordFile,crypto.randomBytes(24).toString('base64url'),{mode:0o600,flag:'wx'});
 const passwordHash=hash(fs.readFileSync(passwordFile,'utf8').trim()),file=path.join(directory,'players.json');
 if(fs.existsSync(file)&&!fs.existsSync(file+'.before-accounts.bak'))fs.copyFileSync(file,file+'.before-accounts.bak');
 if(fs.existsSync(file)&&!fs.existsSync(file+'.before-server-economy.bak'))fs.copyFileSync(file,file+'.before-server-economy.bak');
 const storage=require('./storage.cjs').openStore(directory,options.storage||process.env.WARDEN_STORAGE);
 const {db}=storage;
 try{
 for(const p of db.players)economy.initialize(p);
 const {createLobby,watchEntry,league}=require('./matchmaking.cjs');
 const community=require('./community.cjs'),lobby=createLobby(db);
 const backupStore=require('./backups.cjs')(directory);let lastBackup=0;
 const paints=options.paints||Object.fromEntries(JSON.parse(fs.readFileSync(path.join(__dirname,'../Builds/account-catalog.json'),'utf8')).paints.map(p=>[p.name,p.price]));
 const authenticate=req=>{const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('tankiPlayer='))?.slice(12);return token&&db.players.find(p=>p.username&&!(p.bannedUntil>Date.now())&&p.expires>Date.now()&&p.tokenHash===hash(token).toString('hex'));};
 let failed=0,reset=0;const started=Date.now(),seen=new Map();
 const loginAttempts=new Map();let pendingHashes=0;
 async function passwordKey(password,salt){if(pendingHashes>=4)throw Error('Authentication busy');pendingHashes++;try{return await derive(password,salt,64);}finally{pendingHashes--;}}
 const save=()=>{
  storage.save();
  if(Date.now()-lastBackup>86400000){
   try{backupStore.create(db);lastBackup=Date.now();}
   catch{console.error('Automatic backup failed');}
  }
 };
 const event=(action,detail)=>{db.events.unshift({time:new Date().toISOString(),action,...detail});db.events.length=Math.min(db.events.length,1000);};
 const support=require('./support.cjs').createSupport(db,save,event);
 storage.checkpoint();
 // Cosmetics and achievements do not grant currency. Only settled, eligible results count.
 function career(p){
  const stats={};
  for(const key of ['battles','wins','kills','deaths']){
   const value=p.career?.[key];stats[key]=Number.isSafeInteger(value)&&value>=0?value:0;
  }
  return stats;
 }
 function record(p,result,won,room){
  const mode=room.solo!==undefined?'solo':room.mode==='points'?'points':'kills';
  p.history??={};
  const statsMode=p.history[mode]??={wins:0,battles:0};
  statsMode.battles++;if(won)statsMode.wins++;
  const stats=career(p);stats.battles++;if(won)stats.wins++;
  stats.kills+=result.kills||0;stats.deaths+=result.deaths||0;p.career=stats;
  progression.settle(p,result);
 }
 const clean=p=>({rank:progression.rank(p.xp),assists:p.assists||0,captures:p.captures||0,trainingCompleted:!!p.trainingCompleted,id:p.id,career:career(p),avatar:p.avatar||1,beta:!!p.beta,league:league(p),rating:p.rating||0,name:p.name,role:p.role||'player',bannedUntil:p.bannedUntil||0,mutedUntil:p.mutedUntil||0,balance:p.balance,tankcoins:p.tankcoins,premiumUntil:p.premiumUntil,cosmetics:p.cosmetics,containers:p.containers,availablePaints:Object.keys(paints),paintOdds:require('./cosmetics.cjs').odds(paints),lastContainer:p.lastContainer,revision:p.revision,inventory:p.inventory,upgrades:p.upgrades,loadout:p.loadout,modules:p.modules,lastSeen:p.lastSeen,online:Date.now()-(seen.get(p.id)||0)<15000});
 async function body(req){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Error('JSON required');let b='';for await(const part of req){b+=part;if(Buffer.byteLength(b)>4096)throw Error('Payload too large');}const v=JSON.parse(b);if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid body');return v;}
 async function handle(req,res,arena){
  const url=req.url.split('?')[0];if(!['/admin','/admin/','/admin/app.js','/admin/support.js','/admin/api','/player/support','/player/squad','/player/lobby','/player/sync','/player/friends','/player/chat','/player/action','/player/referrals','/auth/me','/auth/login','/auth/register','/auth/logout'].includes(url))return false;
  const reply=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
  if(req.headers.origin&&req.headers.origin!==(options.publicOrigin||'http://'+req.headers.host)){reply(403,{error:'Запрос с другого сайта запрещён'});return true;}
  if(['/admin','/admin/','/admin/app.js','/admin/support.js'].includes(url)){
   if(req.method!=='GET'&&req.method!=='HEAD'){reply(405,{error:'Метод запрещён'});return true;}
   res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',url.endsWith('.js')?'application/javascript; charset=utf-8':'text/html; charset=utf-8');res.end(req.method==='HEAD'?'':fs.readFileSync(path.join(__dirname,'admin',url.endsWith('.js')?path.basename(url):'index.html')));return true;
  }
  try{
   if(url==='/player/lobby'){
    const p=authenticate(req);if(!p){reply(401,{error:'login_required'});return true;}
    if(req.method!=='POST'){reply(405,{error:'post_required'});return true;}
    const m=await body(req);if(!arena?.lobby){reply(503,{error:'server_unavailable'});return true;}
    try{
     const snapshot=arena.lobby.handle(p,m,db.players,lobby.squadIds(p));
     snapshot.leaderboard=require('./cup.cjs').board(db.players);
     snapshot.sites=Object.fromEntries([...arena.maps].map(([name,ctx])=>{
      const preview={map:name};require('./control-points.cjs').install(preview,ctx.data,ctx.sim);
      return [name,preview.points.map(point=>point.p)];
     }));
     reply(200,snapshot);
    }catch(e){reply(409,{error:e.message});}return true;
   }
   if(url==='/player/support'){
    const p=authenticate(req);if(!p){reply(401,{error:'Login required'});return true;}
    if(req.method!=='POST'){reply(405,{error:'POST required'});return true;}
    const m=await body(req);try{reply(200,support.handle(p,m));}catch(e){reply(400,{error:e.message});}return true;
   }
   if(url.startsWith('/auth/')){
    const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('tankiPlayer='))?.slice(12);
    let current=token&&db.players.find(p=>!(p.bannedUntil>Date.now())&&p.tokenHash===hash(token).toString('hex')&&p.expires>Date.now());
    if(url==='/auth/me'&&req.method==='GET'){reply(current?200:401,current?clean(current):{error:'Войдите в аккаунт'});return true;}
    if(req.method!=='POST'){reply(405,{error:'POST required'});return true;}
    if(url==='/auth/logout'){if(current){current.tokenHash=null;seen.delete(current.id);event('Выход',{player:current.id});save();}res.setHeader('Set-Cookie','tankiPlayer=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');reply(200,{ok:true});return true;}
    const m=await body(req);if(typeof m.username!=='string'||! /^[a-zA-Z0-9_]{3,24}$/.test(m.username)||typeof m.password!=='string'||m.password.length<10||m.password.length>128){reply(400,{error:'Логин: 3–24 латинские буквы, цифры или _. Пароль: 10–128 символов.'});return true;}
    const username=m.username.toLowerCase();let p=db.players.find(p=>p.username===username);
    for(const [key,value] of loginAttempts)if(value.until<Date.now())loginAttempts.delete(key);
    const attempt=loginAttempts.get(username)||{count:0,until:Date.now()+60000};
    if(attempt.count>=10||loginAttempts.size>=1024&&!loginAttempts.has(username)){reply(429,{error:'Слишком много попыток. Подождите минуту.'});return true;}attempt.count++;loginAttempts.set(username,attempt);
    if(url==='/auth/register'){
     if(p||db.players.length>=1000){reply(409,{error:'Этот логин недоступен'});return true;}
     let inviter;try{inviter=referrals.resolve(m.referralCode,db.players);}catch(e){reply(400,{error:e.message});return true;}
     const salt=crypto.randomBytes(16).toString('hex'),derived=(await passwordKey(m.password,salt)).toString('hex');
     if(db.players.length>=1000||db.players.some(p=>p.username===username)){reply(409,{error:'Этот логин недоступен'});return true;}
     if(inviter?.bannedUntil>Date.now()){reply(400,{error:'Неверный код приглашения'});return true;}
     const guest=token&&db.players.find(p=>!p.username&&p.tokenHash===hash(token).toString('hex'));
     p=guest||{id:crypto.randomUUID(),balance:0,revision:0,importPending:true};
     referrals.attach(p,inviter);
     if(!guest)db.players.push(p);
     Object.assign(p,{username,name:m.username,salt,passwordHash:derived});economy.initialize(p);event('Регистрация',{player:p.id,name:p.name});
    }else{
     const derived=await passwordKey(m.password,p?.salt||'invalid-account-salt');
     if(!p||!crypto.timingSafeEqual(derived,Buffer.from(p.passwordHash,'hex'))){reply(401,{error:'Неверный логин или пароль'});return true;}
    }
    if(p.bannedUntil>Date.now()){reply(403,{error:'Аккаунт заблокирован'});return true;}
    const key=crypto.randomBytes(32).toString('base64url');p.tokenHash=hash(key).toString('hex');p.expires=Date.now()+7*86400000;p.lastSeen=new Date().toISOString();save();
    res.setHeader('Set-Cookie','tankiPlayer='+key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800'+(options.publicOrigin?'; Secure':''));reply(200,clean(p));return true;
   }
   if(url==='/player/sync'||url==='/player/squad'||url==='/player/friends'||url==='/player/chat'||url==='/player/action'||url==='/player/referrals'){
    if(req.method!=='POST'){reply(405,{error:'POST required'});return true;}
    const m=await body(req);
    const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('tankiPlayer='))?.slice(12);
    let p=token&&db.players.find(p=>p.username&&!(p.bannedUntil>Date.now())&&p.expires>Date.now()&&p.tokenHash===hash(token).toString('hex'));
    if(!p){reply(401,{error:'Войдите в аккаунт'});return true;}
    if(url==='/player/sync'&&m.pilot){
     if(m.pilot==='settings'){
      if(typeof m.listed!=='boolean'||typeof m.quiet!=='boolean'){reply(400,{error:'Invalid settings'});return true;}
      p.listed=m.listed;p.quietUntil=m.quiet?Date.now()+3600000:0;save();
     }
     const mode=['solo','points','kills'].includes(m.mode)?m.mode:'kills';
     const board=db.players.filter(x=>x.listed&&x.username&&x.history?.[mode]&&!(x.bannedUntil>Date.now()))
      .map(x=>({name:x.name,wins:x.history[mode].wins,battles:x.history[mode].battles}))
      .sort((a,b)=>b.wins-a.wins||a.battles-b.battles).slice(0,50);
     reply(200,{board,listed:!!p.listed,quiet:p.quietUntil>Date.now(),purchases:p.purchases||[],
      weapons:arena?.rules?.weapons||[],hulls:arena?.rules?.hulls||[]});return true;
    }
    if(url==='/player/squad'){
     try{
      if(m.action==='claim'){community.claim(db,p);event('Общий квест',{player:p.id});save();}
      if(m.action==='avatar'){
       if(!Number.isInteger(m.avatar)||m.avatar<1||m.avatar>(p.beta?30:29))throw Error('Аватар недоступен');
       p.avatar=m.avatar;save();
      }
      const data=lobby.handle(p,['avatar','claim'].includes(m.action)?{action:'list'}:m,arena.rooms);
      reply(200,{...data,quest:community.quest(db,p),avatar:p.avatar||1,beta:!!p.beta,rating:p.rating||0});
     }catch(e){reply(400,{error:e.message});}
     return true;
    }
    if(url==='/player/referrals'){
     if(Object.keys(m).length){reply(400,{error:'Только просмотр приглашений'});return true;}
     const data=referrals.overview(p,db.players);save();reply(200,data);return true;
    }
    if(url==='/player/chat'){
     db.chat=db.chat||[];const action=m.action||'list';
     let scope;
     try{scope=community.channel(db,lobby,arena?.rooms||new Map(),p,m);}catch(e){reply(403,{error:e.message});return true;}
     const visible=c=>(c.scope||'public')===scope;
     if(action==='send'){
      if(p.mutedUntil>Date.now()){reply(403,{error:'Отправка сообщений временно запрещена'});return true;}
      if(typeof m.text!=='string'||!m.text.trim()||m.text.trim().length>300){reply(400,{error:'Сообщение: от 1 до 300 символов'});return true;}
      if(Date.now()-(p.lastChatAt||0)<2000){reply(429,{error:'Подождите 2 секунды'});return true;}
      p.lastChatAt=Date.now();db.chat.push({scope,avatar:p.avatar||1,id:crypto.randomUUID(),player:p.id,name:p.name,role:p.role||'player',text:m.text.trim(),time:new Date().toISOString()});db.chat=db.chat.slice(-1000);save();
     }else if(action==='delete'){
      if(!['moderator','admin','owner'].includes(p.role)){reply(403,{error:'Недостаточно прав'});return true;}
      const entry=db.chat.find(c=>c.id===m.id&&visible(c));if(!entry){reply(404,{error:'Сообщение не найдено'});return true;}
      db.chat=db.chat.filter(c=>c.id!==m.id);event('Удалено сообщение',{player:p.id,message:m.id});save();
     }else if(action!=='list'){reply(400,{error:'Неизвестное действие'});return true;}
     seen.set(p.id,Date.now());reply(200,{role:p.role||'player',messages:db.chat.filter(visible).slice(-100).map(({player,scope,...entry})=>entry)});return true;
    }
    if(url==='/player/friends'){
     p.friends=p.friends||[];p.requests=p.requests||[];
     const action=m.action||'list';
     if(action!=='list'){
      if(!['add','accept','decline','remove','cancel'].includes(action)){reply(400,{error:'Неизвестное действие'});return true;}
      const other=db.players.find(q=>q.username&&q.username===String(m.username||'').toLowerCase());
      if(!other||other.id===p.id){reply(400,{error:'Игрок не найден или это ваш аккаунт'});return true;}
      other.friends=other.friends||[];other.requests=other.requests||[];
      if(action==='add'){
       if(p.friends.includes(other.id)||other.requests.includes(p.id)){reply(409,{error:'Друг или заявка уже есть'});return true;}
       if(other.requests.length>=100||db.players.filter(q=>(q.requests||[]).includes(p.id)).length>=50){reply(429,{error:'Лимит заявок'});return true;}
       other.requests.push(p.id);
      }else if(action==='accept'){
       if(!p.requests.includes(other.id)){reply(409,{error:'Заявка не найдена'});return true;}
       if(p.friends.length>=100||other.friends.length>=100){reply(400,{error:'Лимит друзей'});return true;}
       if(!p.friends.includes(other.id))p.friends.push(other.id);if(!other.friends.includes(p.id))other.friends.push(p.id);
       p.requests=p.requests.filter(id=>id!==other.id);other.requests=other.requests.filter(id=>id!==p.id);
      }else if(action==='decline')p.requests=p.requests.filter(id=>id!==other.id);
      else if(action==='cancel')other.requests=other.requests.filter(id=>id!==p.id);
      else {p.friends=p.friends.filter(id=>id!==other.id);other.friends=other.friends.filter(id=>id!==p.id);}
      event('Друзья',{player:p.id,operation:action,target:other.id});save();
     }
     const brief=q=>({username:q.username,name:q.name,avatar:q.avatar||1,watchable:!!watchEntry(p,q,arena?.rooms||new Map()),online:Date.now()-(seen.get(q.id)||0)<15000});
     reply(200,{friends:db.players.filter(q=>p.friends.includes(q.id)).map(brief),incoming:db.players.filter(q=>p.requests.includes(q.id)).map(brief),outgoing:db.players.filter(q=>(q.requests||[]).includes(p.id)).map(brief)});return true;
    }
    if(url==='/player/action'){
     if(m.revision!==p.revision){reply(409,{error:'Профиль изменился. Повторите действие.'});return true;}
     const before=p.tankcoins,crystals=p.balance;
     try{economy.transact(p,m,paints);}catch(e){reply(400,{error:e.message});return true;}
     if(before>p.tankcoins||crystals>p.balance){
      p.purchases=[{time:Date.now(),item:m.item,category:m.category,crystals:crystals-p.balance,coins:before-p.tankcoins,balance:p.balance,tankcoins:p.tankcoins},...(p.purchases||[])].slice(0,100);
     }
     if(before!==p.tankcoins)event('Покупка за танкоины',{player:p.id,before,after:p.tankcoins,item:m.item});
     if(m.category==='container')event('Открыт контейнер',{player:p.id,...p.lastContainer});
     event('Оснащение',{player:p.id,category:m.category,item:m.item});
    }
    community.presence(p);seen.set(p.id,Date.now());p.lastSeen=new Date().toISOString();
    // Client balances and claimed victories are deliberately ignored.
    save();reply(200,clean(p));return true;
   }
   if(Date.now()>reset){failed=0;reset=Date.now()+60000;}
   if(failed>=10){reply(429,{error:'Слишком много попыток. Подождите минуту.'});return true;}
   const auth=req.headers.authorization||'';
   if(!auth.startsWith('Bearer ')||!crypto.timingSafeEqual(passwordHash,hash(auth.slice(7)))){failed++;reply(401,{error:'Введите пароль администратора'});return true;}
   if(req.method==='GET'){
    reply(200,{community:community.metrics(db),players:db.players.map(clean),containers:{type:'paint',price:150,duplicateCompensation:50,rewards:require('./cosmetics.cjs').odds(paints)},events:db.events,backups:backupStore.list(),stats:{...arena?.stats(),uptime:Math.floor((Date.now()-started)/1000)},rooms:arena?[...arena.rooms].map(([name,r])=>({name,map:r.map,finished:r.finished,remaining:Math.max(0,180-r.elapsed),players:[...r.players.values()].map(p=>({id:p.id,hull:p.hull,gun:p.gun,kills:p.kills}))})):[]});return true;
   }
   if(req.method!=='POST'){reply(405,{error:'Метод запрещён'});return true;}
   const m=await body(req);
   if(m.action==='ticket'){try{reply(200,support.handle(null,m,true));}catch(e){reply(400,{error:e.message});}return true;}
   if(m.action==='beta'){
    const p=db.players.find(x=>x.id===m.id);
    if(!p||p.revision!==m.revision||typeof m.value!=='boolean'){reply(409,{error:'Обновите список'});return true;}
    p.beta=m.value;if(!p.beta&&p.avatar===30)p.avatar=1;
    p.revision++;event('Участие в тестировании',{player:p.id,value:p.beta});save();reply(200,{ok:true});return true;
   }
   if(m.action==='containers'){
    const p=db.players.find(p=>p.id===m.id);if(!p){reply(404,{error:'Игрок не найден'});return true;}
    if(m.revision!==p.revision){reply(409,{error:'Данные изменились. Обновите список.'});return true;}
    if(m.type!=='paint'||!Number.isSafeInteger(m.delta)||m.delta===0||Math.abs(m.delta)>10000){reply(400,{error:'Укажите изменение от 1 до 10 000 контейнеров'});return true;}
    const before=p.containers.paint,after=before+m.delta;
    if(after<0||after>1000000){reply(400,{error:'Количество должно быть от 0 до 1 000 000'});return true;}
    p.containers.paint=after;p.revision++;
    event('Изменены контейнеры',{player:p.id,name:p.name,type:m.type,before,after});save();reply(200,{ok:true});return true;
   }
   if(m.action==='backup'){const id=backupStore.create(db);event('Резервная копия',{id});save();reply(200,{ok:true,id});return true;}
   if(m.action==='backup-download'){reply(200,{backup:backupStore.read(m.id)});return true;}
   if(['ban','mute','inventory','module-edit'].includes(m.action)){
    const p=db.players.find(p=>p.id===m.id);if(!p){reply(404,{error:'Игрок не найден'});return true;}
    if(m.revision!==p.revision){reply(409,{error:'Обновите список'});return true;}
    if(m.action==='ban'||m.action==='mute'){
     if(!Number.isInteger(m.hours)||m.hours<0||m.hours>8760){reply(400,{error:'Срок: от 0 до 8760 часов'});return true;}
     const field=m.action==='ban'?'bannedUntil':'mutedUntil';event(m.action,{player:p.id,name:p.name,before:p[field]||0,after:m.hours?Date.now()+m.hours*3600000:0});p[field]=m.hours?Date.now()+m.hours*3600000:0;if(m.action==='ban'&&m.hours)p.tokenHash=null;
    }else if(m.action==='inventory'){
     const valid=[...economy.hulls,...economy.guns,...Object.keys(paints).map(n=>'paint:'+n)];
     if(!valid.includes(m.item)||typeof m.grant!=='boolean'||!m.grant&&['Wasp','Smoky'].includes(m.item)){reply(400,{error:'Недопустимое изменение инвентаря'});return true;}
     const before=p.inventory.includes(m.item);if(m.grant&&!before)p.inventory.push(m.item);if(!m.grant){p.inventory=p.inventory.filter(i=>i!==m.item);if(p.loadout.hull===m.item)p.loadout.hull='Wasp';if(p.loadout.gun===m.item)p.loadout.gun='Smoky';if('paint:'+p.loadout.paint===m.item)p.loadout.paint='';}
     event('Инвентарь',{player:p.id,name:p.name,item:m.item,before,after:m.grant});
    }else{
     if(!Number.isInteger(m.module)||m.module<0||m.module>=17||!Number.isInteger(m.level)||m.level<1||m.level>5||!Number.isInteger(m.blueprints)||m.blueprints<0||m.blueprints>1000000){reply(400,{error:'Недопустимые параметры модуля'});return true;}
     event('Модуль',{player:p.id,name:p.name,module:m.module,before:{level:p.modules.levels[m.module],blueprints:p.modules.blueprints[m.module]},after:{level:m.level,blueprints:m.blueprints}});p.modules.levels[m.module]=m.level;p.modules.blueprints[m.module]=m.blueprints;
    }
    p.revision++;save();reply(200,{ok:true});return true;
   }
   if(m.action==='role'){
    const p=db.players.find(p=>p.id===m.id);if(!p){reply(404,{error:'Игрок не найден'});return true;}
    if(!['player','moderator','admin','owner'].includes(m.role)){reply(400,{error:'Неизвестная роль'});return true;}
    if(m.revision!==p.revision){reply(409,{error:'Обновите список'});return true;}
    event('Изменена роль',{player:p.id,name:p.name,before:p.role||'player',after:m.role});p.role=m.role;p.revision++;save();reply(200,{ok:true});return true;
   }
   if(m.action==='tankcoins'){
    const p=db.players.find(p=>p.id===m.id);if(!p){reply(404,{error:'Игрок не найден'});return true;}
    if(!Number.isSafeInteger(m.tankcoins)||m.tankcoins<0||m.tankcoins>2000000000){reply(400,{error:'Танкоины: целое число от 0 до 2000000000'});return true;}
    if(m.revision!==p.revision){reply(409,{error:'Данные изменились. Обновите список.'});return true;}
    event('Изменены танкоины',{player:p.id,name:p.name,before:p.tankcoins,after:m.tankcoins});
    p.tankcoins=m.tankcoins;p.revision++;save();reply(200,{ok:true});return true;
   }
   if(m.action==='balance'){
    const p=db.players.find(p=>p.id===m.id);if(!p){reply(404,{error:'Игрок не найден'});return true;}
    if(!Number.isInteger(m.balance)||m.balance<0||m.balance>2000000000){reply(400,{error:'Баланс: целое число от 0 до 2000000000'});return true;}
    if(m.revision!==p.revision){reply(409,{error:'Данные изменились. Обновите список.'});return true;}
    event('Изменён баланс',{player:p.id,name:p.name,before:p.balance,after:m.balance});p.balance=m.balance;p.importPending=false;p.revision++;save();reply(200,{ok:true});return true;
   }
   const room=arena?.rooms.get(m.room);if(!room){reply(404,{error:'Комната не найдена'});return true;}
   if(m.action==='finish'){room.finished=true;room.projectiles.length=0;event('Матч завершён',{room:m.room});}
   else if(m.action==='kick'){const p=room.players.get(m.id);if(!p){reply(404,{error:'Игрок уже вышел'});return true;}p.ws.close(1008,'Disconnected by administrator');event('Игрок отключён',{room:m.room,player:m.id});}
   else{reply(400,{error:'Неизвестное действие'});return true;}
   save();reply(200,{ok:true});
  }catch(e){reply(400,{error:'Не удалось обработать запрос'});}return true;
 }
 return {handle,authenticate,close:storage.close,collectDrop(room,result,drop){
  if(!room.started||room.finished||room.closed||room.practice||room.solo===7||!room.drops?.includes(drop)||room.elapsed<drop.land)return false;
  const p=db.players.find(p=>p.id===result.accountId);
  if(!p||p.bannedUntil>Date.now())return false;
  economy.initialize(p);
  // Internal server callback only: no client endpoint for claiming a reward.
  if(drop.kind===0)p.balance=Math.min(2000000000,p.balance+drop.amount);
  else if(drop.kind===2)p.modules.blueprints[drop.module]=Math.min(1000000,p.modules.blueprints[drop.module]+drop.amount);
  else if(drop.kind!==1)return false;
  p.revision++;event('Боевой ящик',{player:p.id,match:room.id,drop:drop.id,kind:drop.kind,amount:drop.amount,module:drop.module});save();return true;
 },settle(room){
  if(!room.finished||room.rewardSettled)return;
  const key=room.id&&'match:'+room.id;
  if(key&&db.settlements[key]){
   room.rewardResults=new Map(db.settlements[key]);room.rewardSettled=true;return;
  }
  room.rewardResults=new Map();
  const humans=[...room.players.values()].filter(p=>!p.bot);
  const eligible=humans.filter(p=>p.accountId&&p.activeSeconds>=60&&db.players.some(a=>a.id===p.accountId&&!(a.bannedUntil>Date.now())));
  const rewards=require('./rewards.cjs');
  const ranked=room.solo===undefined&&!room.closed&&!room.practice&&!room.caravan&&(room.elapsed>=180||room.early)
   &&rewards.hasOpponents(room,eligible);
  let changed=false;
  for(const result of humans){
   const p=db.players.find(p=>p.id===result.accountId);
   const reward=rewards.quote(room,result,p,eligible);
   room.rewardResults.set(result.id,reward);
   if(!p||p.bannedUntil>Date.now())continue;
   if(room.solo===7&&room.training?.step===4&&!p.trainingCompleted){p.trainingCompleted=true;p.revision++;changed=true;}
   if(!room.closed&&!room.practice&&room.solo!==undefined&&room.solo!==7&&result.activeSeconds>=30){
    record(p,result,room.victory,room);changed=true;
   }
   if(ranked&&eligible.includes(result)){
    const won=rewards.wonMatch(room,result,eligible);
    if(room.teamBattle&&room.scores[0]!==room.scores[1])p.rating=Math.max(0,(p.rating||0)+(won?25:-10));
    if(room.front)require("./cup.cjs").record(p,result,room);
    record(p,result,won,room);community.contribute(db,p);result.award=reward.award;changed=true;
   }
   if(!reward.award){if(result.xpAward!==undefined)p.revision++;continue;}
   p.balance+=reward.award;p.revision++;changed=true;
   if(room.solo!==undefined)room.award=reward.award;
   event(room.solo!==undefined?'Награда за одиночный бой':'Награда за сетевой бой',{player:p.id,match:room.id,mode:room.solo,award:reward.award});
  }
  if(ranked){
   for(const result of eligible){const p=db.players.find(p=>p.id===result.accountId);if(p)referrals.settle(p,db.players,room,event);}
   changed=true;
  }
  if(changed){
   if(key)db.settlements[key]=[...room.rewardResults];
   try{save();}catch(e){
    for(const p of humans){delete p.xpAward;delete p.award;}
    room.rewardResults.clear();room.award=0;throw e;
   }
  }
  room.rewardSettled=true;
 }};
 }catch(e){storage.close();throw e;}
}
module.exports={createAdmin};
