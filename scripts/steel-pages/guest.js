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
