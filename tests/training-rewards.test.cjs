'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./helpers/server.cjs'),{client}=require('./helpers/client.cjs');
const training=require('../network/training.cjs'),{quote}=require('../network/rewards.cjs');
test('training advances ordered checkpoints and does not count earlier actions',()=>{
 const room={projectiles:[]},p={x:0,z:0,aim:0,shotsFired:10,moduleActivations:10};training.install(room,p);
 training.advance(room,p);assert.equal(room.training.step,0);
 p.x=8;training.advance(room,p);assert.equal(room.training.step,1);
 p.aim=1;training.advance(room,p);assert.equal(room.training.step,2);
 training.advance(room,p);assert.equal(room.training.step,2);
 p.shotsFired++;training.advance(room,p);assert.equal(room.training.step,3);
 training.advance(room,p);assert.equal(room.training.step,3);
 p.moduleActivations++;training.advance(room,p);assert.equal(room.training.step,4);assert(room.finished&&room.victory);
});
test('flank drill locks the selected route and cannot award progress or skip a module',()=>{
 for(const side of [0,1]){
  const map={move:(p,x,z)=>({x:p.x+x,y:p.y,z:p.z+z})};
  const room={map:'SandboxBattle',projectiles:[]},p={x:0,y:0,z:0,yaw:0,aim:0};
  training.install(room,p);
  training.repeat(room,p,5,map);assert(!room.drill);
  p.z=10;training.advance(room,p);p.aim=1;training.advance(room,p);p.shotsFired=1;training.advance(room,p);
  training.repeat(room,p,5,{move:p=>p});assert(!room.drill);
  training.repeat(room,p,5,map);
  const routes=room.training.flanks;
  assert.equal(routes.length,2);
  Object.assign(p,routes[side].ring);training.advance(room,p);
  assert.equal(room.training.flanks.length,2);
  Object.assign(p,routes[side].gate);training.advance(room,p);
  assert.deepEqual(room.training.flanks,[routes[side]]);
  Object.assign(p,routes[1-side].ring);training.advance(room,p);assert(room.drill);
  p.moduleActivations=1;Object.assign(p,routes[side].ring);training.advance(room,p);
  training.advance(room,p);
  assert(!room.drill&&!room.finished&&!room.training.flanks);assert.equal(room.training.step,3);
  training.repeat(room,p,5,map);training.repeat(room,p,-1);
  assert.equal(room.training.step,3);assert(!room.drill);
 }
});
test('reward explanations match solo, multiplayer, premium and no-award rules',()=>{
 const profile={balance:100},p={id:'p',accountId:'a',activeSeconds:60,kills:2};
 const solo={solo:0,difficulty:0,victory:true,finished:true};
 assert.equal(quote(solo,p,profile).award,120);
 assert.equal(quote({...solo,solo:1,difficulty:2},p,profile).award,455);
 assert.equal(quote({...solo,victory:false},p,profile).reason,'victory_required');
 assert.equal(quote(solo,{...p,activeSeconds:29},profile).reason,'activity_required');
 assert.equal(quote({...solo,solo:7},p,profile).reason,'training');
 assert.equal(quote({...solo,practice:true},p,profile).reason,'practice');
 const room={finished:true,elapsed:180},players=[p,{accountId:'b',kills:1}];
 assert.deepEqual(quote(room,p,profile,players),{award:170,base:50,bonus:120,multiplier:1,activeSeconds:60,requiredSeconds:60,reason:'complete'});
 assert.equal(quote(room,p,{...profile,premiumUntil:Date.now()+10000},players).award,425);
 assert.equal(quote(room,p,profile,[p]).reason,'participants_required');
 assert.equal(quote(room,{...p,activeSeconds:59},profile,players).reason,'activity_required');
 assert.equal(quote({...room,elapsed:20},p,profile,players).reason,'unfinished');
 assert.equal(quote(room,p,{balance:1999999995},players).award,5);
 assert.equal(quote(room,p,{balance:1999999995},players).reason,'balance_cap');
});
test('ordinary account completes training through real movement, firing and module; no crystals',async()=>{
 const f=await fixture();let c,timer;
 try {
  const account=await f.request('/auth/register',{username:'newpilot',password:'local-test-password'});assert.equal(account.status,200);
  c=await client(f,account.cookie,{room:'training',solo:7,difficulty:0});await c.wait(p=>p.type==='welcome');
  let input={type:'input',drive:1,turn:0,aim:0,pitch:0,fire:false};timer=setInterval(()=>c.send(input),50);
  await c.wait(p=>p.type==='state'&&p.trainingStep===1,8000);
  input={...input,drive:0,aim:Math.PI/2};await c.wait(p=>p.type==='state'&&p.trainingStep===2);
  input={...input,fire:true};await c.wait(p=>p.type==='state'&&p.trainingStep===3);
  input={...input,fire:false};c.send({type:'repeat-step',step:5});
  const fork=await c.wait(p=>p.type==='state'&&p.trainingStep===5&&p.drill);
  assert.equal(fork.flanks.length,2);
  c.send({type:'repeat-step',step:-1});
  await c.wait(p=>p.type==='state'&&p.trainingStep===3&&!p.drill&&!p.flanks);
  c.send({type:'module',slot:2});
  const complete=await c.wait(p=>p.type==='state'&&p.finished);assert.equal(complete.trainingStep,4);assert.equal(complete.reward.reason,'training');assert.equal(complete.reward.award,0);
  const profile=await f.request('/auth/me',undefined,account.cookie);assert.equal(profile.data.trainingCompleted,true);assert.equal(profile.data.balance,0);
  const room=f.server.arena.rooms.get('training');assert.equal(room.players.size,1);assert.equal(room.rewardResults.size,1);
 } finally {clearInterval(timer);if(c)await c.close();await f.close();}
});
test('settled multiplayer reward reaches the profile once and matches the packet breakdown',async()=>{
 const f=await fixture();const clients=[];
 try {
  const accounts=[];
  for(const username of ['rewardone','rewardtwo']){
   const account=await f.request('/auth/register',{username,password:'local-test-password'});accounts.push(account);
   const c=await client(f,account.cookie,{room:'rewards'});clients.push(c);await c.wait(p=>p.type==='welcome');
  }
  await clients[0].wait(p=>p.type==='state'&&p.warming&&p.countdown>0);
  f.server.arena.rooms.get('rewards').countdown=.05;
  await clients[0].wait(p=>p.type==='state'&&p.started);
  // Fixture acceleration avoids waiting three minutes; no public settlement endpoint.
  const room=f.server.arena.rooms.get('rewards');let i=0;
  for(const p of room.players.values()){p.activeSeconds=70;p.kills=i++===0?2:1;}
  room.elapsed=179.99;
  const state=await clients[0].wait(p=>p.type==='state'&&p.finished);
  assert.equal(state.reward.award,170);assert.equal(state.reward.base,50);assert.equal(state.reward.bonus,120);
  let profile=await f.request('/auth/me',undefined,accounts[0].cookie);assert.equal(profile.data.balance,170);const revision=profile.data.revision;
  clients[0].packets.length=0;await clients[0].wait(p=>p.type==='state'&&p.finished);
  profile=await f.request('/auth/me',undefined,accounts[0].cookie);assert.equal(profile.data.balance,170);assert.equal(profile.data.revision,revision);
  assert.equal((await f.request('/auth/me',undefined,accounts[1].cookie)).data.balance,60);
 }finally{for(const c of clients)await c.close();await f.close();}
});

for(const mode of [8,9])test('solo '+mode+' sends contract and settles the bonus once via WebSocket',async()=>{
 const f=await fixture();let c;
 try{
  const a=await f.request('/auth/register',{username:'contract'+mode,password:'local-test-password'});
  const name='contract-'+mode;
  c=await client(f,a.cookie,{room:name,solo:mode,difficulty:1});
  await c.wait(p=>p.type==='welcome');
  const first=await c.wait(p=>p.type==='state'&&p.started);
  assert(['tempo','armor'].includes(first.contract));
  assert.equal(first.players.length,4);
  const room=f.server.arena.rooms.get(name);
  // Fast-forward only this private fixture. The public client never supplies the outcome.
  const pilot=[...room.players.values()].find(p=>!p.bot);
  pilot.activeSeconds=40;room.elapsed=40;
  const clear=()=>{for(const bot of room.players.values())if(bot.bot)bot.hp=0;};
  clear();
  if(mode===9){
   await c.wait(p=>p.type==='state'&&room.nextWave>0);
   room.elapsed+=6;
   await c.wait(p=>p.type==='state'&&p.wave===2);
   clear();
  }
  const result=await c.wait(p=>p.type==='state'&&p.finished&&p.reward);
  assert.equal(result.reward.bonus,45);
  assert.equal(result.reward.award,(mode===8?190:285)+45);
  await c.wait(p=>p.type==='state'&&p.tick>result.tick);
  const profile=await f.request('/auth/me',undefined,a.cookie);
  assert.equal(profile.data.balance,result.reward.award);
 }finally{if(c)await c.close();await f.close();}
});

test('both flag return routes require the selected gate then base and restore the training step',()=>{
 for(const side of [0,1])for(const intercept of [true,false]){
  const map={move:(p,x,z)=>({x:p.x+x,y:p.y,z:p.z+z})};
  const room={map:'SandboxBattle',projectiles:[],elapsed:0},p={x:0,y:0,z:0,yaw:0,aim:0};
  training.install(room,p);
  const move=point=>{room.elapsed+=1;Object.assign(p,point);training.advance(room,p,map);};
  move({z:10});move({aim:1});move({shotsFired:1});
  training.repeat(room,p,5,map,true);
  const path=room.training.flanks[side];move(path.gate);move(path.gate);
  assert.equal(room.training.flankResult.visible,!side);
  move(path.ring);
  assert(room.training.flankResult.returning);move(path.origin);assert(room.drill);
  move(path.gate);
  const {sentry}=room.training.flankResult;
  if(intercept)move(sentry);
  else move({x:sentry.x+4,y:sentry.y,z:sentry.z});
  move(path.origin);
  assert.equal(room.training.flankResult.tagged,intercept);
  assert(!room.drill);assert.equal(room.training.step,3);
  const result=room.training.flankResult;assert(result.done&&result.back>0);assert(result.sentry);
 }
});
