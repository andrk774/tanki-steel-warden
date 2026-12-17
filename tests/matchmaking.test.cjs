'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLobby, advanceTeams, canWatch, league } = require('../network/matchmaking.cjs');
const community = require('../network/community.cjs');
function setup(){
  let time = 0;
  const rooms = new Map();
  const players = ['alpha','beta','charlie','delta','echo'].map((name, i) =>
    ({id: String(i), name, username: name, friends: [], containers: {paint:0}, revision:0}));
  const db = { players };
  const lobby = createLobby(db, () => time);
  const act = (index, action = 'list', extra = {}) => lobby.handle(players[index],
    {action, map:'QuarryBattle', climate:'winter', ...extra}, rooms);
  const invite = () => {
    players[0].friends.push('1');
    players[1].friends.push('0');
    act(0, 'invite', {username:'beta'});
  };
  const tick = ms => { time += ms; lobby.pump(rooms); };
  return {db, players, rooms, invite, act, lobby, tick};
}
test('a lone inviter can leave and invalidates the invitation', () => {
  const {invite,act} = setup();
  invite();
  assert.equal(act(1).invite,'alpha');
  assert.equal(act(0,'leave').group,false);
  assert.ok(!act(1).invite);
  assert.throws(()=>act(1,'accept'));
  assert.equal(league(undefined),0);
});
test('private sessions require the leader, distribute friends and exclude observers', () => {
  const {invite,act,rooms,players} = setup();
  assert.throws(()=>act(0,'private'));
  invite(); act(1,'accept');
  assert.throws(()=>act(1,'private'));
  assert.throws(()=>act(0,'queue',{map:'FoundryBattle'}));
  const {entry} = act(0,'private');
  assert.equal(entry.room,act(1).entry.room);
  assert.ok(entry.closed);
  assert.ok(!act(2).entry);
  const r = rooms.get(entry.room);
  assert.deepEqual([...r.seats.values()].map(s=>s.team),[0,1]);
  assert.equal(canWatch(players[1],r,{accountId:'0',ws:{account:players[0]}}),false);
});
test('a queued pair stays together when two single players arrive', () => {
  const {act,invite,tick,rooms} = setup();
  invite(); act(1,'accept'); act(0,'queue'); act(2,'queue'); act(3,'queue');
  tick(8000);
  const r=rooms.get(act(0).entry?.room);
  assert.ok(r);
  assert.deepEqual(['0','1','2','3'].map(id=>r.seats.get(id).team),[0,0,1,1]);
  assert.equal(rooms.size,1);
});
test('broader league search, reserved slots, cancellation and queue timeout', () => {
  const {players,act,tick,rooms} = setup();
  players[1].rating=200;
  act(0,'queue'); act(1,'queue');
  tick(7999); assert.equal(rooms.size,0);
  tick(1); const entry=act(0).entry;
  const r=rooms.get(entry.room);
  assert.equal(r.seats.get('0').until,53000);
  r.seats.delete('0'); r.players.set('p',{accountId:'0',team:0,disconnectedUntil:12345});
  act(2,'queue'); act(3,'queue');
  assert.equal(r.seats.get('2').team,0);
  assert.equal(r.seats.get('3').team,1);
  const night={map:'SandboxBattle',climate:'night'};
  act(4,'queue',night); act(4,'cancel'); assert.ok(!act(4).queued);
  act(4,'queue',night);tick(31000);assert.ok(!act(4).queued);
});
test('the thirty second lead timer is reset if the score gap narrows', () => {
  const r={started:true,teamBattle:true,elapsed:20,scores:[1,11],projectiles:[1]};
  advanceTeams(r);assert.equal(r.mercyAt,50);
  r.elapsed=49;r.scores[0]++;advanceTeams(r);assert.equal(r.mercyAt,undefined);
  r.elapsed=51;r.scores[1]++;advanceTeams(r);
  r.elapsed=80.9;advanceTeams(r);assert.ok(!r.finished);
  r.elapsed=81;advanceTeams(r);assert.ok(r.finished&&r.early);assert.equal(r.projectiles.length,0);
});
test('friend messages, room and team channels follow membership', () => {
  const {invite,act,db,lobby,rooms,players}=setup();
  const channel=(index,channel,username)=>community.channel(db,lobby,rooms,players[index],{channel,username});
  invite();act(1,'accept');
  assert.equal(channel(0,'direct','beta'),channel(1,'direct','alpha'));
  assert.equal(channel(0,'party'),channel(1,'party'));
  assert.throws(()=>channel(2,'direct','alpha'));
  const r={id:'test',teamBattle:true,players:new Map()};
  rooms.set('test',r);
  players.slice(0,2).forEach((p,i)=>r.players.set(p.id,{accountId:p.id,team:i,ws:{account:p}}));
  assert.equal(channel(0,'battle'),channel(1,'battle'));
  assert.notEqual(channel(0,'team'),channel(1,'team'));
  assert.throws(()=>channel(2,'battle'));
  assert.ok(canWatch(players[1],r,r.players.get('0')));
  r.players.get('0').disconnectedUntil=3333;
  assert.throws(()=>channel(0,'team'));
  assert.ok(!canWatch(players[1],r,r.players.get('0')));
});
test('community reward is restricted to contributors and can only be collected once', () => {
  const {db,players}=setup();
  const p=players[0];
  community.contribute(db,p);
  assert.throws(()=>community.claim(db,p));
  for(let i=1;i<20;i++)community.contribute(db,players[i%2]);
  assert.throws(()=>community.claim(db,players[3]));
  community.claim(db,p);
  assert.equal(p.containers.paint,community.quest(db,p).festive?2:1);
  assert.throws(()=>community.claim(db,p));
});
test('points and kills queues stay separate, including after expansion',()=>{
 const {act,tick,rooms}=setup();
 assert.throws(()=>act(0,'queue',{mode:'unknown'}));
 assert.equal(act(0,'queue',{mode:'points'}).queued.mode,'points');
 act(1,'queue');tick(9000);assert.equal(rooms.size,0);
 assert.equal(act(2,'queue',{mode:'points'}).entry.mode,'points');
 assert.equal(act(0).entry.room,act(2).entry.room);
 assert.equal(act(3,'queue').entry.mode,'kills');assert.equal(rooms.size,2);
});
