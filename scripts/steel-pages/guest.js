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
const __dirname='',native=window.fetch.bind(window);
let loading,sandboxLoad,records;
async function json(path){
 const res=await native(path);
 if(!res.ok)throw Error(path+' HTTP '+res.status);
 return res.json();
}
function arena(){
 return loading??=json('maps.json?v=36').then(maps=>{
  records=maps;
  return require('./arena.cjs').attachArena(new Bus(),{base:'/',maps,rules:maps.rules,lazyMaps:true,
   onRoundEnd:detail=>window.dispatchEvent(new CustomEvent('warden-round-end',{detail}))});
 }).catch(e=>{loading=null;throw e});
}
function sandbox(){
 return sandboxLoad??=Promise.all([arena(),json('sandbox.json?v=36')]).then(([,data])=>{
  records.SandboxBattle=data;
 }).catch(e=>{sandboxLoad=null;throw e});
}
window.addEventListener('warden-sandbox',()=>sandbox().catch(console.warn));
document.addEventListener('click',e=>{if(e.target.closest('[data-play]'))arena().catch(console.warn)});
const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
window.fetch=async (input,opts={})=>{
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
  const sim=await arena();
  try{return respond(sim.lobby.handle(guestPilot,JSON.parse(opts.body||'{}'),[guestPilot]))}
  catch(e){console.warn(e);return respond({error:e.message},400)}
 }
 if(/^\/(player|auth|operations)\//.test(path))return respond({error:'Отключено в гостевой версии'},403);
 return native(input,opts)
};
const Native=window.WebSocket;
window.WebSocket=class GuestSocket{
 static OPEN=1;
 constructor(url,...args){
  if(new URL(url).pathname!='/arena')return new Native(url,...args);
  this.readyState=0;this.bufferedAmount=0;
  arena().then(({wss})=>{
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
 close(code=1000,reason=''){if(this.readyState===3)return;this.readyState=3;if(this.peer){this.peer.readyState=3;this.peer.emit('close',1000)}queueMicrotask(()=>this.onclose?.({code,reason}))}
}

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
