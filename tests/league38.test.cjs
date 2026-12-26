'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createLeague,createSolo}=require('../network/league38.cjs');
const a={id:'A',name:'Pilot A'},b={id:'B',name:'Pilot B'};
const board={action:'board'},leave={action:'leave'};
function round(id,sport=0){
 return {id,sport,sector:2,atlas:8,front:true,started:true,finished:true,scores:[3,1],players:new Map([
  [a.id,{team:0,accountId:a.id,activeSeconds:20,kills:2,captures:1}],
  [b.id,{team:1,accountId:b.id,activeSeconds:10,kills:3}]
 ])};
}

test('Only server rounds score. Each mode keeps the best result and repeat settlements do nothing',()=>{
 const league=createLeague();
 league.register(a);league.register(b);
 const first=round('one');
 first.finished=false;
 league.settle(first);
 assert.equal(league.handle(a,board).me.played,0);
 first.finished=true;
 league.settle(first);
 league.settle(first);
 const alice=league.handle(a,board);
 assert.deepEqual(alice.me.best,[39,0,0,0]);
 assert.equal(alice.me.points,39);
 assert.equal(alice.me.wins,1);
 assert.equal(alice.pilots.find(q=>q.name===b.name).points,11);
 for(let sport=0;sport<4;sport++){
  const r=round('tie'+sport,sport);
  r.scores=[1,1];
  league.settle(r);
 }
 const final=league.handle(a,{...board,points:999,won:true,score:999});
 assert.deepEqual(final.me.best,[39,24,24,24]);
 assert.equal(final.me.cup,111);
 assert.equal(final.me.points,135);
 assert.equal(final.me.played,5);
 assert.equal(final.me.history[0].draw,true);
 assert.throws(()=>league.handle(a,{action:'settle',points:999}),/unknown_action/);
 assert.throws(()=>league.handle({id:'rogue'},board),/login_required/);
});

test('No rankings for bots, disconnects, short participation, invalid variants, practice or old maps',()=>{
 const league=createLeague();
 league.register(a);league.register(b);
 for(const patch of [{practice:true},{started:false},{front:false},{atlas:7},{sport:-1},{sector:4}])
  league.settle(Object.assign(round('bad'),patch));
 const bots=round('bots');
 bots.players.get('A').bot=true;
 bots.players.get('B').disconnectedUntil=1000;
 league.settle(bots);
 const idle=round('idle');
 idle.players.get('A').activeSeconds=9.99;
 idle.players.get('B').activeSeconds=NaN;
 league.settle(idle);
 for(const p of [a,b])assert.equal(league.handle(p,board).me.played,0);
});

test('Live clan membership and contributions follow sessions. Joining does not transfer earlier scores',()=>{
 let playing=false;
 const league=createLeague(id=>id==='A'&&playing);
 league.register(a);league.register(b);
 league.settle(round('before'));
 for(const name of ['ab','x'.repeat(21),'bad <img>','*****','  ',null,42])
  assert.throws(()=>league.handle(a,{action:'create',name}),/invalid_name/);
 league.handle(a,{action:'create',name:' Гроза  38 '});
 const join={action:'join',name:'гроза 38'};
 assert.throws(()=>league.handle(b,{...join,action:'create'}),/name_taken/);
 assert.throws(()=>league.handle(b,{action:'join',name:'Other'}),/missing_clan/);
 assert.deepEqual(league.handle(b,join).clans,[{name:'Гроза 38',members:2,points:0}]);
 assert.throws(()=>league.handle(a,join),/already_member/);
 playing=true;
 assert.throws(()=>league.handle(a,leave),/in_battle/);
 league.settle(round('after',1));
 playing=false;
 assert.equal(league.handle(a,board).clans[0].points,50);
 assert.equal(league.handle(a,leave).me.cup,78);
 assert.deepEqual(league.handle(b,board).clans,[{name:'Гроза 38',members:1,points:11}]);
 assert.equal(league.handle(a,join).clans[0].points,11);
 league.forget('B');
 assert.equal(league.handle(a,board).clans[0].points,0);
 assert.deepEqual(league.handle(a,leave).clans,[]);
});

test('Pages persists a solo cup, club and bounded history locally without sharing the LAN scores',()=>{
 let raw;
 const storage={getItem:()=>raw||null,setItem:(key,value)=>{raw=value;}};
 const solo=createSolo(storage);
 solo.handle({action:'create',name:'Steel'});
 const result={match:'goal',won:true,atlas:8,sport:1,sector:0,activeSeconds:30,captures:3,kills:29};
 solo.finish(result);
 solo.finish(result);
 const next=createSolo(storage);
 assert.equal(next.handle(board).me.clan,'Steel');
 assert.equal(next.handle(board).me.cup,65);
 assert.equal(next.handle(board).me.played,1);
 assert.deepEqual(next.handle(board).me.contribution,[0,65,0,0]);
 for(let i=0;i<20;i++)next.finish({...result,match:'r'+i,sport:i%4});
 assert.equal(next.handle(board).me.history.length,12);
 assert.equal(next.handle(board).me.cup,260);
 solo.handle(leave);
 assert.deepEqual(next.handle(board).me.contribution,[0,0,0,0]);
 assert.equal(next.handle(board).me.played,21);
 assert.throws(()=>next.handle({action:'join',name:'Steel'}),/unknown_action/);
 raw='broken json';
 next.finish(result);
 assert.equal(next.handle(board).me.cup,65);
 const blocked=createSolo({getItem:()=>null,setItem(){throw Error('quota');}});
 blocked.finish(result);
 assert.equal(blocked.handle(board).saved,false);
 assert.equal(blocked.handle(board).me.points,65);
});

test('Two LAN sessions see the host’s final arena result via the same-origin guest API',async t=>{
 // Use the real request handler and arena callbacks without opening a listening port.
 const fs=require('node:fs'),path=require('node:path');
 const {Readable}=require('node:stream'),{EventEmitter}=require('node:events');
 const {createPolar}=require('../network/polar-server.cjs');
 const rules=require('./fixtures/arena-rules.json');
 const map='HeliosBattle',host='localhost:8090',origin='http://'+host;
 const root=path.join(__dirname,'fixtures');
 const original=fs.readFileSync;
 const read=t.mock.method(fs,'readFileSync',(file,...args)=>{
  if(file===path.join(root,'maps.json'))return JSON.stringify({rules,[map]:{nav:[],walls:[],spawns:[]}});
  if(file===path.join(root,'sandbox.json'))return '{}';
  return original(file,...args);
 });
 const server=createPolar(root,origin);
 read.mock.restore();
 t.after(()=>server.emit('close'));
 function request(url,cookie,body,source=origin){
  return new Promise(resolve=>{
   const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]);
   Object.assign(req,{url,method:body?'POST':'GET',headers:{host,cookie,origin:source}});
   let session,status;
   server.emit('request',req,{
    setHeader(k,v){if(k==='Set-Cookie')session=v.split(';')[0];},
    writeHead(code){status=code;},
    end(value){resolve({status,session,result:session?null:JSON.parse(value)});}
   });
  });
 }
 const call=(key,body,source)=>request('/player/league',key,body,source);
 assert.equal((await call('',board)).status,401);
 const {session:one}=await request('/guest.js');
 const {session:two}=await request('/guest.js');
 assert.equal((await call(one,board,'https://other.invalid')).status,403);
 assert.equal((await call(one,{action:'settle',points:5000})).status,400);
 assert.equal((await call(one,{action:'create',name:'Север'})).status,200);
 assert.equal((await call(two,{action:'join',name:'Север'})).result.clans[0].members,2);
 const {result:account}=await request('/auth/me',one);
 const {result:lobby}=await request('/player/lobby',one,{action:'atlas',atlas:8,night:false,rig:1});
 const {room}=lobby.joined;
 const socket=Object.assign(new EventEmitter(),{account,authValid:()=>true,readyState:1,bufferedAmount:0,
  send(msg){if(JSON.parse(msg).finished)socket.emit('finished');}
 });
 server.arena.wss.emit('connection',socket);
 socket.emit('message',JSON.stringify({type:'join',protocol:2,map,room,hull:'Wasp',gun:'Smoky'}),false);
 t.after(()=>socket.emit('close',1000));
 const game=server.arena.rooms.get(room);
 const player=[...game.players.values()].find(p=>p.accountId===account.id);
 assert.ok(player);
 assert.equal((await call(one,leave)).result.error,'in_battle');
 // Advance to the end of the round. The authoritative simulation settles on its next tick.
 game.started=true;game.elapsed=179.99;game.scores=[2,0];player.activeSeconds=25;
 await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(Error('Missing final state')),2000);
  socket.once('finished',()=>{clearTimeout(timeout);resolve();});
 });
 const view=(await call(two,board)).result;
 assert.equal(view.clans[0].points,30);
 assert.equal(view.me.points,0);
 assert.equal(view.pilots.find(p=>p.name===account.name).cup,30);
});
