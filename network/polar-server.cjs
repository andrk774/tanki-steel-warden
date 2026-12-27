'use strict';
// Single-origin guest server for the packaged WebGL build. No accounts or persistent store.
const fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {randomUUID,randomBytes}=require('node:crypto');
const {networkInterfaces}=require('node:os');
const {attachArena}=require('./arena.cjs');
const {createLeague}=require('./league38.cjs');
const {guns,hulls}=require('./economy.cjs');
const profile=require('../scripts/steel-pages/profile.json');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css',
 '.wasm':'application/wasm','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp',
 '.svg':'image/svg+xml','.mp4':'video/mp4','.json':'application/json','.ico':'image/x-icon'};
function networks(){
 return Object.values(networkInterfaces()).flat().filter(x=>x.family==='IPv4'&&!x.internal&&
   /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address)).map(x=>x.address);
}
function createPolar(root,origin){
 root=fs.realpathSync(root);
 const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
 const maps=read('maps.json');
 maps.SandboxBattle=read('sandbox.json');
 const sessions=new Map();
 const league=createLeague(id=>{
  for(const room of server.arena.rooms.values())
   if(!room.finished)for(const p of room.players.values())if(p.accountId===id)return true;
  return false;
 });
 function expire(){
  const now=Date.now();
  for(const [key,s] of sessions)if(s.until<=now){
   league.forget(s.player.id);
   sessions.delete(key);
  }
 }
 const base=new URL(origin);
 if(base.origin!==origin||!['http:','https:'].includes(base.protocol))throw Error('Expected an origin without a path');
 function authenticate(req){
  const key=/(?:^|;\s*)sw36=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
  const session=sessions.get(key);
  if(session&&session.until>Date.now()){
   session.until=Date.now()+3600000;
   return session.player;
  }
 }
 function allocate(res){
  expire();
  if(sessions.size>=128)return;
  const token=randomBytes(24).toString('hex'),id=randomUUID(),name='Пилот '+id.slice(0,5);
  const player={...structuredClone(profile),id,username:id,name,role:'player',trainingCompleted:true,
    online:true,inventory:[...hulls,...guns],loadout:{hull:'Titan',gun:'T01',paint:''}};
  sessions.set(token,{player,until:Date.now()+3600000});
  league.register(player);
  res.setHeader('Set-Cookie','sw36='+token+'; Path=/; HttpOnly; SameSite=Strict'+(base.protocol==='https:'?'; Secure':''));
  return player;
 }
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('X-Frame-Options','DENY');
  const send=(status,o)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
  try{
   if(req.headers.host!==base.host||req.headers.origin&&req.headers.origin!==origin)return send(403,{error:'origin'});
   let file=decodeURIComponent(req.url.split('?')[0]);
   if(file==='/')file='/index.html';
   if(file==='/catalog/')file='/catalog/index.html';
   let p=authenticate(req);
   if(file==='/guest.js'&&req.method==='GET'){
    p=p||allocate(res);
    if(!p)return send(503,{error:'server_busy'});
    res.writeHead(200,{'Content-Type':types['.js']});
    res.end('const guestPilot='+JSON.stringify(p)+';window.polarNetwork=true;');
    return;
   }
   if(/^\/(auth|player|operations)\//.test(file)){
    if(!p)return send(401,{error:'login_required'});
    if(file==='/auth/me'||file==='/player/sync')return send(200,p);
    if(file==='/operations/today')return send(200,require('./solo.cjs').contractAt());
    if(req.method!=='POST'||req.headers.origin!==origin)return send(403,{error:'origin'});
    let input='';
    req.setEncoding('utf8');
    for await(const chunk of req){input+=chunk;if(input.length>2048)return send(413,{error:'size'});}
    const body=JSON.parse(input);
    if(file==='/player/league'){
     expire();
     try{return send(200,league.handle(p,body));}
     catch(e){return send(400,{error:e.message});}
    }
    if(file==='/player/action'){
     const {category,item,revision}=body;
     if(revision!==p.revision||!(category==='hull'?hulls:category==='gun'?guns:[]).includes(item))
       return send(400,{error:'В гостевой игре доступны корпуса и пушки'});
     p.loadout[category]=item;p.revision++;
     return send(200,p);
    }
    if(file!=='/player/lobby')return send(404,{error:'unsupported'});
    if(!['list','quick','cup','join','leave','atlas','iron'].includes(body.action||'list'))return send(400,{error:'unknown_action'});
    try{return send(200,server.arena.lobby.handle(p,body,[p]))}
    catch(e){return send(400,{error:e.message})}
   }
   if(!['GET','HEAD'].includes(req.method))return send(405,{});
   if(!file.startsWith('/')||file.includes('..')||/[\\:\x00-\x1f]/.test(file))return send(400,{});
   if(file==='/lobby.js')file='/lan-lobby.js';
   if(file==='/landing.js')file='/lan-landing.js';
   const disk=await fs.promises.realpath(path.join(root,file));
   if(!disk.startsWith(root+path.sep))return send(403,{});
   const stat=await fs.promises.stat(disk);
   if(!stat.isFile())return send(404,{});
   res.setHeader('Content-Length',stat.size);
   res.setHeader('Content-Type',types[path.extname(disk)]||'application/octet-stream');
   res.setHeader('Cache-Control','no-cache');
   if(req.method==='HEAD')return res.end();
   const stream=fs.createReadStream(disk);
   stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
  }catch(e){if(!res.headersSent)send(e.code==='ENOENT'?404:400,{error:'request'});}
 });
 server.requestTimeout=10000;server.headersTimeout=8000;
 server.arena=attachArena(server,{publicOrigin:origin,authenticate,maps,rules:maps.rules,lazyMaps:true,guestLeague:true,settle:league.settle});
 return server;
}
if(require.main===module){
 const lan=process.argv.includes('--lan');
 const host=lan?networks()[0]:'127.0.0.1';
 if(!host)throw Error('Подключитесь к локальной сети Wi-Fi.');
 const port=Number(process.env.PORT||8090),origin='http://'+host+':'+port;
 const game=createPolar(path.join(__dirname,'site'),origin);
 game.listen(port,host,()=>console.log('Steel Warden v38.1 · Возрождение / Rebirth   '+origin+'/    Ctrl+C'));
}
module.exports={createPolar};
