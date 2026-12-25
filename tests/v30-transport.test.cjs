const {test}=require('node:test'), assert=require('node:assert/strict');
const vm=require('node:vm'), fs=require('node:fs'),path=require('node:path');
const bridge=fs.readFileSync(path.join(__dirname,'../Assets/Plugins/WebGL/TankiArena.jslib'),'utf8');
function harness(){
 let now=0, tick;
 const frames=[], timers=new Map(), calls=[], api={}, document={hidden:false};
 const window={wardenPilot:{packet(){}}};
 class Socket{
  readyState=1;bufferedAmount=0;out=[];
  send(s){this.out.push(JSON.parse(s))}
  receive(type){this.onmessage({data:JSON.stringify({type,revision:3})})}
  close(code){this.code=code;this.readyState=3;this.onclose?.({code})}
 }
 vm.runInNewContext(bridge,{window,requestAnimationFrame:fn=>frames.push(fn),WebSocket:Socket,document,location:{protocol:'https:',host:'localhost'},
  UTF8ToString:s=>s,performance:{now:()=>now},mergeInto:Object.assign,LibraryManager:{library:api},
  SendMessage:(target,key,value)=>calls.push([key,value]),setInterval:f=>tick=f,clearInterval:()=>{},
  setTimeout:(f,n)=>{timers.set(f,n);return f},clearTimeout:f=>timers.delete(f)});
 api.ArenaConnect('Battle','demo','Titan','Smoky','PripyatBattle',1,-1,0);
 assert.ok(!window.tankiArena);
 frames.shift()();
 assert.ok(!window.tankiArena);
 frames.shift()();
 const socket=window.tankiArena;socket.onopen();socket.receive('welcome');calls.length=0;
 return {api,document,window,socket,calls,timers,advance(n=1,ms=1500){for(let i=0;i<n;i++){now+=ms;tick()}}};
}
test('slow rendering, background tabs and normal heartbeats do not signal a dead transport',()=>{
 const h=harness();h.advance(3,7800);h.document.hidden=true;h.advance(20);h.document.hidden=false;
 for(let i=0;i<15;i++){h.advance(2);h.socket.receive('pong')}
 assert.equal(h.socket.readyState,1);assert.deepEqual(h.calls,[]);
});
test('brief silence warns once and a state packet restores the previous HUD',()=>{
 const h=harness();h.advance(6);h.socket.receive('state');
 assert.deepEqual(h.calls.slice(0,2),[['OnArenaStall','1'],['OnArenaStall','0']]);
 assert.equal(h.calls[2][0],'OnArenaPacket');assert.equal(h.socket.readyState,1);
});
test('unresponsive open socket closes and existing retry re-joins same room',()=>{
 const h=harness();h.advance(8);
 assert.equal(h.socket.code,4001);assert.deepEqual(h.calls.at(-1),['OnArenaClosed','retry:30']);
 h.api.ArenaRetry();const next=h.window.tankiArena;assert.notEqual(next,h.socket);
 next.onopen();assert.deepEqual(next.out[0],h.socket.out[0]);next.receive('welcome');
 assert.equal(h.timers.size,0);h.socket.receive('state');assert.equal(h.calls.length,3);
 h.api.ArenaClose();h.advance(9);assert.equal(h.window.tankiArena,null);
});
test('return to the garage explicitly releases the arena slot with a normal close',()=>{
 const h=harness();
 h.api.ArenaClose();
 assert.equal(h.socket.code,1000);
 assert.equal(h.window.tankiArena,null);
 assert.equal(h.timers.size,0);
 assert.equal(h.calls.length,0);
});
test('normal room exit does not arm a reconnect',()=>{
 const h=harness();h.socket.close(1000);h.api.ArenaRetry();assert.equal(h.timers.size,0);
});
