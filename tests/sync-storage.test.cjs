'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {fixture}=require('./helpers/server.cjs'),{client}=require('./helpers/client.cjs');
const register=(f,username)=>f.request('/auth/register',{username,password:'local-test-password'});

test('one revision commits once, survives restart and restores from a snapshot',async t=>{
 const f=await fixture();t.after(()=>f.close());
 const {cookie,data}=await register(f,'persistence');
 const change=()=>f.request('/player/action',{revision:data.revision,category:'hull',item:'Wasp'},cookie);
 const responses=await Promise.all([change(),change()]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const expected=responses.find(r=>r.status===200).data;
 const folder=path.join(f.directory,'accounts'),file=path.join(folder,'players.json');
 const store=require('../network/backups.cjs')(folder);
 const id=store.create(JSON.parse(fs.readFileSync(file,'utf8')));
 assert.ok(store.list().some(b=>b.id===id));
 await f.restart();
 const profile=async()=> (await f.request('/auth/me',undefined,cookie)).data;
 assert.deepEqual(await profile(),{...expected,online:false});
 const changed=await f.request('/player/action',{revision:expected.revision,category:'gun',item:'Smoky'},cookie);
 assert.equal(changed.data.revision,expected.revision+1);
 // Only the isolated test directory is overwritten.
 fs.writeFileSync(file,JSON.stringify(store.read(id)));
 await f.restart();
 assert.deepEqual(await profile(),{...expected,online:false});
});

test('two clients see the same movement and shot; reload belongs to the shooter',async t=>{
 const f=await fixture();t.after(()=>f.close());
 const a=await client(f,(await register(f,'turret')).cookie,{room:'duel'});
 const id=(await a.wait(p=>p.type==='welcome')).id;
 const b=await client(f,(await register(f,'track')).cookie,{room:'duel'});
 const tank=p=>p.players.find(t=>t.id===id);
 await a.wait(p=>p.type==='state'&&p.countdown>0);
 const room=f.server.arena.rooms.get('duel');
 room.countdown=.05;
 // One broadcast can follow multiple 50 ms physics steps. Record the exact
 // firing instant so a busy event loop doesn't invalidate a correct snapshot.
 let first;
 const push=room.shots.push;
 room.shots.push=function(...events){
  if(!first&&events.some(e=>e.id===id)){
   const shooter=room.players.get(id);
   first={time:room.elapsed,cooldown:shooter.cooldown,duration:shooter.reloadDuration};
  }
  return push.apply(this,events);
 };
 const initial=await a.wait(p=>p.type==='state'&&p.started);
 const input={type:'input',drive:1,turn:0,aim:0,pitch:0,fire:true};
 const timer=setInterval(()=>a.send(input),100);
 try{
  const shot=p=>p.type==='state'&&p.started&&p.shots.some(s=>s.id===id);
  const [own,remote]=await Promise.all([a.wait(shot),b.wait(shot)]);
  assert.notEqual(tank(own).z,tank(initial).z);
  assert.equal(tank(own).z,tank(remote).z);
  assert.equal(first.cooldown,first.duration);
  assert.ok(first.duration>0);
  const age=(room.limit||180)-own.remaining-first.time;
  assert.ok(Math.abs(tank(own).reloadProgress-age/first.duration)<1e-8);
  assert.equal(own.tick,remote.tick);
  assert.equal(tank(remote).reloadProgress,undefined);
  assert.ok(tank(await a.wait(p=>p.type==='state'&&p.remaining<own.remaining)).reloadProgress>0);
 }finally{clearInterval(timer);await a.close();await b.close();}
});
