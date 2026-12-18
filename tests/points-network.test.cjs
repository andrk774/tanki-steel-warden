'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./helpers/server.cjs'),{client}=require('./helpers/client.cjs');

test('two public squad clients see the same capture, final score and persisted pilot XP',async()=>{
 const f=await fixture(),clients=[];
 try{
  const accounts=[];
  for(const username of ['pointalpha','pointbravo']){
   const account=await f.request('/auth/register',{username,password:'local-test-password'});
   accounts.push(account);
   const response=await f.request('/player/squad',{action:'queue',map:'SandboxBattle',climate:'day',mode:'points'},account.cookie);
   assert.equal(response.status,200);
  }
  for(const account of accounts){
   const {entry}=(await f.request('/player/squad',{action:'list'},account.cookie)).data;
   assert.equal(entry.mode,'points');
   const c=await client(f,account.cookie,{room:entry.room,map:entry.map});
   clients.push(c);await c.wait(p=>p.type==='welcome');
  }
  const [a,b]=clients;
  const waiting=await a.wait(p=>p.type==='state'&&p.warming&&p.countdown>0);
  assert.equal(waiting.points.length,3);assert.equal(waiting.progress.xp,0);
  // Shorten timers and position the tanks only inside the private test fixture.
  const [room]=f.server.arena.rooms.values();room.countdown=.05;
  await b.wait(p=>p.type==='state'&&p.started);
  const players=[...room.players.values()],p=players[0];
  assert.notEqual(p.team,players[1].team);
  a.send({type:'signal',point:1,kind:'help'});
  await a.wait(s=>s.type==='signal'&&s.point===1&&s.kind==='help');
  Object.assign(p,room.points[1].p);room.points[1].control=p.team===0?.99:-.99;
  const captured=s=>s.type==='state'&&s.points?.[1].owner===p.team;
  const state=await a.wait(captured);await b.wait(captured);
  assert(!b.packets.some(s=>s.type==="signal"));
  assert.equal(state.progress.earned,5);assert.equal(state.progress.pointXP,5);
  assert.equal(state.progress.awarded,0);
  const profile=i=>f.request('/auth/me',undefined,accounts[i].cookie).then(r=>r.data);
  assert.equal((await profile(0)).rank.xp,0);
  for(const t of players)t.activeSeconds=75;
  room.elapsed=90;room.scores[p.team]=99.95;
  const [win,loss]=await Promise.all(clients.map(c=>c.wait(s=>s.type==='state'&&s.finished)));
  assert.deepEqual(win.scores,loss.scores);assert.equal(win.scores[p.team],100);
  assert.equal(win.progress.awarded,5);assert.equal(loss.progress.awarded,0);
  const saved=await profile(0);assert.equal(saved.rank.xp,5);assert.equal(saved.captures,1);
  assert.equal(saved.rating,25);assert.equal((await profile(1)).rank.xp,0);
 }finally{
  for(const c of clients)await c.close();
  await f.close();
 }
});
