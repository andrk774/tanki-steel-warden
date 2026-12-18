'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),z=require('node:zlib');
const {openStore,recover,exportData}=require('../network/storage.cjs');
const {createAdmin}=require('../network/admin.cjs');
const {fixture}=require('./helpers/server.cjs'),{client}=require('./helpers/client.cjs');
const temp=t=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'warden-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
for(const mode of ['json','sqlite'])test(mode+' migration, single writer, checksum, isolated restore and idempotent settlement',t=>{
 const dir=temp(t),options={directory:dir,paints:{},storage:mode};
 fs.writeFileSync(path.join(dir,'players.json'),JSON.stringify({players:[{id:'a',revision:0,balance:12}],events:[]}));
 const round=()=>({id:'unique',finished:true,solo:0,difficulty:1,victory:true,players:new Map([['tank',{id:'tank',accountId:'a',kills:1,deaths:0,activeSeconds:65}]])});
 for(let n=0;n<2;n++){
  const control=createAdmin(options);
  try{assert.throws(()=>openStore(dir),/already in use/);control.settle(round());}finally{control.close();}
 }
 const store=openStore(dir),file=path.join(dir,'export.json');
 try{
  assert.equal(store.mode,mode);
  assert.equal(store.db.players[0].balance,162);
  assert.equal(store.db.players[0].career.battles,1);
  exportData(store.db,file);
  assert.equal(recover(file,path.join(dir,'restored')),1);
  assert.throws(()=>recover(file,dir),/empty/);
  fs.appendFileSync(file,' ');assert.throws(()=>recover(file,path.join(dir,'damaged')),/Checksum/);
 }finally{store.close();}
});
test('a failed write restores the active player object and its balance',t=>{
 const dir=temp(t),store=openStore(dir);
 try{
  const player={id:'a',balance:11};store.db.players.push(player);store.save();
  fs.mkdirSync(path.join(dir,'players.json.tmp'));
  player.balance=0;assert.throws(()=>store.save(),/persist/);
  assert.equal(store.db.players[0],player);assert.equal(player.balance,11);
 }finally{store.close();}
});
test('Brotli, conditional requests, compressed cache invalidation',async t=>{
 const f=await fixture();t.after(()=>f.close());
 const file=path.join(f.directory,'web/index.html');
 fs.writeFileSync(file+'.br',z.brotliCompressSync(Buffer.from('Fixture')));
 const headers={'Accept-Encoding':'br'};
 const first=await fetch(f.url,{headers});assert.equal(first.headers.get('content-encoding'),'br');assert.equal(await first.text(),'Fixture');
 headers['If-None-Match']=first.headers.get('etag');assert.equal((await fetch(f.url,{headers})).status,304);
 fs.writeFileSync(file,'Second build');fs.utimesSync(file,new Date(),new Date(Date.now()+2000));
 const updated=await fetch(f.url,{headers});assert.equal(updated.status,200);assert.equal(await updated.text(),'Second build');
});
async function join(f,name,opts){
 const a=await f.request('/auth/register',{username:name,password:'local-test-password'});
 const c=await client(f,a.cookie,{revision:3,...opts});await c.wait(p=>p.type==='welcome'&&p.revision===3);return c;
}
test('last human leaving a solo operation removes bots and room',async t=>{
 const f=await fixture();t.after(()=>f.close());
 const c=await join(f,'soloexit',{solo:0,difficulty:1});await c.wait(p=>p.players?.length===4);
 await c.close();for(let n=0;n<50&&f.server.arena.rooms.size;n++)await pause(10);
 assert.equal(f.server.arena.rooms.size,0);
});
test('repeat requires everyone, starts a new match, does not carry kills',async t=>{
 const f=await fixture();t.after(()=>f.close());
 const a=await join(f,'alpha8',{}),b=await join(f,'beta8',{});
 const room=f.server.arena.rooms.get('test'),id=room.id;
 room.started=true;room.elapsed=179.99;room.players.values().next().value.kills=4;
 await a.wait(p=>p.rematch);
 a.send({type:'rematch'});await b.wait(p=>p.votes===1);assert.equal(room.id,id);
 b.send({type:'rematch'});const fresh=await a.wait(p=>p.warming&&p.match!==id);
 assert.equal(fresh.players.length,2);assert(fresh.players.every(p=>p.kills===0));await a.close();await b.close();
});
test('delayed commands at simulated 150 and 300 ms RTT, monotonic ticks and recovery',async t=>{
 const f=await fixture();t.after(()=>f.close());
 const c=await join(f,'lagcheck',{});
 for(const rtt of [150,300]){
  const state=await c.wait(p=>p.tick>0);await pause(rtt/2);
  c.send({type:'ping',sent:rtt});await c.wait(p=>p.type==='pong'&&p.sent===rtt);
  const drive=rtt===150?1:-1;
  c.send({type:'input',drive,turn:0,aim:0,pitch:0,fire:false});
  const next=await c.wait(p=>p.tick>state.tick&&p.players[0].speed*drive>0);await pause(rtt/2);
  assert(next.tick>state.tick);c.packets.length=0;
 }
 await c.close();
});

test('a drill restores the saved checkpoint without granting training credit',()=>{
 const training=require('../network/training.cjs');
 const room={projectiles:[]},p={x:0,z:0,aim:0};training.install(room,p);
 training.repeat(room,p,4);
 training.advance(room,p,{wallDistance:()=>5});assert(!room.training.cover);
 training.advance(room,p,{wallDistance:()=>4});assert(room.training.cover);
 p.shotsFired=1;training.advance(room,p);
 p.z=9;training.advance(room,p);assert.equal(room.drill,true);
 p.shotsFired++;training.advance(room,p);p.z=17;training.advance(room,p);
 assert.equal(room.training.step,0);assert.equal(room.drill,false);assert(!room.victory);
});
test('bots lose contact with cloaked players instead of tracking their hidden coordinates',()=>{
 const {steer}=require('../network/solo.cjs');
 const human={id:'a',hp:5,x:10,y:0,z:12,team:0},bot={id:'b',hp:9,bot:true,x:0,y:0,z:0,yaw:0,aim:0,team:1};
 const room={players:new Map([['a',human],['b',bot]]),elapsed:0,solo:0};
 const map={cast:()=>({distance:100})};
 steer(room,map,10);const aim=bot.desiredAim;
 human.moduleEnds=[0,10];human.x=-12;steer(room,map,500);
 assert.equal(bot.desiredAim,aim);assert(!bot.fire);
 steer(room,map,4000);assert.equal(bot.drive,0);
});
test('invitations pause for an hour and public ranking is opt-in',async t=>{
 const f=await fixture();t.after(()=>f.close());
 const a=await f.request('/auth/register',{username:'inviter',password:'test-password'});
 const b=await f.request('/auth/register',{username:'receiver',password:'test-password'});
 await f.request('/player/friends',{action:'add',username:'receiver'},a.cookie);
 await f.request('/player/friends',{action:'accept',username:'inviter'},b.cookie);
 const profile=await f.request('/player/sync',{pilot:'settings',listed:false,quiet:true},b.cookie);
 assert.equal(profile.data.quiet,true);assert.deepEqual(profile.data.board,[]);
 const response=await f.request('/player/lobby',{action:'invite',friendId:b.data.id,map:'SandboxBattle'},a.cookie);
 assert.equal(response.data.error,'friend_busy');
});
