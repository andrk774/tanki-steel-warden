'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const cup=require('../network/cup.cjs');
const mobility=require('../network/mobility.cjs');
const atlas=require('../network/atlas.cjs');
const rules=require('./fixtures/arena-rules.json');

function field(sector=0,atlas=8){
 const r={atlas,sector,sport:0,map:'HeliosBattle',front:true,serial:0,mode:'ctf',teamBattle:true,
  players:new Map(),started:true,shots:[],projectiles:[],scores:[0,0],elapsed:10};
 const ctx=cup.atlasArena(r,rules);
 cup.setup(r,ctx);
 function add(x,z,team=0,hull='Wasp',rig=1,gun='Smoky'){
  const id=String(r.players.size);
  const p={id,accountId:id,hull,gun,team,rig,kills:0,deaths:0,assists:0,lastInput:0,moduleSlots:[]};
  assert(ctx.sim.spawn(p,r));r.players.set(id,p);
  Object.assign(p,{x,y:240,z,yaw:0,desiredAim:0,aim:0});
  return p;
 }
 const packet=p=>ctx.sim.packet(r,p).players;
 function step(n=1){
  for(let i=0;i<n;i++){
   r.shots.length=0;ctx.sim.tick(r,.05,0);ctx.step(.05);
  }
 }
 return {r,ctx,add,packet,step,use:(p,key)=>mobility.use(r,p,ctx,key)};
}

test('skills validate membership, match state and cooldowns, including pilots without modules',()=>{
 const {r,ctx,add,packet,use}=field();
 const p=add(0,0),q=add(0,8,1);
 for(const skill of ['invalid','__proto__',null,['jump'],1])assert.equal(use(p,skill),false);
 assert.equal(use({...p},'jump'),false);
 r.started=false;assert.equal(use(p,'jump'),false);r.started=true;
 p.disconnectedUntil=10;assert.equal(use(p,'jump'),false);delete p.disconnectedUntil;
 assert.equal(use(p,'shield'),true);assert.equal(use(p,'shield'),false);
 const [a,b]=packet(p);
 assert.deepEqual(a.skillCooldowns,[0,16,0,0]);assert.equal(a.barrier,4);
 assert.equal(b.skillCooldowns,undefined);assert.equal(packet(q)[0].barrier,4);
 p.hp=0;assert.equal(use(p,'drone'),false);
 assert.equal(packet(p)[0].barrier,0);
 assert(ctx.sim.spawn(p,r));assert.equal(packet(p)[0].barrier,0);
 assert.equal(use(p,'shield'),false);
 r.elapsed+=16;assert.equal(use(p,'shield'),true);
 r.finished=true;assert.equal(use(p,'drone'),false);
 const old=field(0,1),t=old.add(0,0);
 assert.equal(old.use(t,'jump'),false);assert.equal(old.packet(t)[0].skillCooldowns,undefined);
});

test('jet clears the void and low gravity extends the arc without perpetual flight',()=>{
 function run(sector){
  const {add,use,step}=field(sector),p=add(-11,17);
  p.yaw=Math.PI/2;p.speed=10;p.drive=1;
  assert(use(p,'jump'));assert(!use(p,'jump'));
  let apex=0,n=0;
  while(p.jump&&n++<50){step();apex=Math.max(apex,p.y);}
  assert(p.x>=8);assert.equal(p.y,240);assert(!p.jump&&!p.falling);
  return {apex,n};
 }
 const earth=run(0),moon=run(3);
 assert(earth.apex>245&&moon.apex>earth.apex&&moon.n>earth.n);
 const {add,use,step}=field(),p=add(0,0);
 p.speed=9;p.drive=1;assert(use(p,'jump'));
 step(30);assert(p.falling>0);step(20);
 assert.equal(p.hp,0);assert.equal(p.deaths,1);
});

test('air movement respects foundry roofs, tall obstacles, and destructible perches',()=>{
 const {r,ctx,add,use,step}=field();
 const p=add(0,-atlas.layout(8).lane);
 assert(use(p,'jump'));step(12);assert(p.y<=244.8);step(20);
 assert.equal(p.y,240);assert(!p.jump);
 Object.assign(p,{x:36,z:-29,speed:10,drive:1});
 r.elapsed+=7;assert(use(p,'jump'));step(26);
 assert(p.z< -25&&p.y===240);
 Object.assign(p,{x:20,z:0,yaw:Math.PI/2,speed:7,drive:0});
 r.elapsed+=7;assert(use(p,'jump'));step(22);
 assert.equal(p.y,243);assert(p.perch&&!p.jump);
 p.speed=0;
 const b={x:27,y:242,z:0};
 r.shots.push({impact:true,b},{impact:true,b});
 // A destroyed support must release a stationary tank too.
 // Trigger the collapse before the next physics step clears the shot queue.
 ctx.step(.05);step(16);assert.equal(p.y,240);assert(!p.perch);
});

test('downward firing lifts a hull, and in-air recoil redirects a jet without resetting it',()=>{
 const {add,use,step}=field();
 const p=add(0,0);
 Object.assign(p,{pitch:-.52,cooldown:0,fire:true});
 step();assert(p.jump);p.fire=false;
 step(5);assert(p.z<0&&p.y>240);
 step(15);assert.equal(p.y,240);assert(!p.jump);
 Object.assign(p,{z:0,pitch:0,cooldown:0,fire:true,drive:1,speed:8});
 assert(use(p,'jump'));
 const vx=p.jump.vz;
 step();assert(p.jump.vz<vx-2);
 assert.equal(p.skillReady[0]>0,true);
});

test('barrier intercepts damage, EMP checks teams, line of sight and anti-chain grace',()=>{
 const {r,ctx,add,packet,use,step}=field();
 const p=add(20,0),t=add(12,0,1),behind=add(33,0,1),friend=add(19,5),far=add(-5,0,1);
 const hit=()=>ctx.sim.damage(r,t,p,50,{x:0,y:0,z:1});
 t.moduleSlots=[3];t.charge=.5;t.charging=true;
 assert(use(t,'shield')&&use(t,'drone'));hit();assert.equal(t.shield,t.maxShield);
 assert(use(p,'emp'));hit();assert.equal(t.shield,t.maxShield-50);
 const state=packet(t)[1];
 assert.equal(state.barrier,0);assert.equal(state.combatDrone,0);
 assert.equal(state.emp,3);assert(!t.charging);
 assert(!use(t,'jump'));assert(!ctx.sim.activate(r,t,0));
 for(const q of [friend,behind,far])assert.equal(q.empUntil,0);
 t.fire=true;t.cooldown=0;
 step(45);assert(!t.shotsFired);
 assert(use(friend,'emp'));assert.equal(t.empUntil,13);
 step(16);assert(t.shotsFired>0);assert(use(t,'jump'));
});

test('combat drone respects cover, attacks once per burst, credits a single kill then expires',()=>{
 const {r,add,use,step}=field();
 const p=add(20,0),behind=add(34,0,1),ally=add(17,6);
 assert(use(p,'drone'));step();
 assert(!r.shots.length);assert.equal(behind.shield,behind.maxShield);
 const t=add(12,0,1);
 t.shield=0;t.hp=10;t.lastHit=r.elapsed;
 step(15);
 assert.equal(t.hp,0);assert.equal(t.deaths,1);assert.equal(p.kills,1);
 assert.equal(r.shots.length,1);assert.equal(r.shots[0].drone,true);
 assert.equal(ally.shield,ally.maxShield);assert.deepEqual(r.scores,[0,0]);
 step(12);assert.equal(p.killXP,10);
 r.elapsed+=10;step();assert(!r.shots.length);
});

test('mass and grip affect acceleration, braking, lean and drift',()=>{
 const stats=(sector,rig)=>{
  const {add,step}=field(sector),p=add(0,-5,0,'Wasp',rig);
  p.drive=1;step();const first=p.speed;step(5);const speed=p.speed;
  p.speed=8;p.turn=1;step(5);
  const {roll,driftSpeed}=p;
  p.drive=-1;p.speed=6;step();
  return {first,speed,roll,driftSpeed,brake:p.speed};
 };
 const dry=stats(0,1),ice=stats(1,1),heavy=stats(0,2);
 assert(dry.first<dry.speed/6&&dry.speed>heavy.speed);
 assert(ice.speed<dry.speed&&ice.brake>dry.brake);
 assert(dry.roll>0&&ice.driftSpeed<dry.driftSpeed);
});

test('a heavy flank ram flips a light rig and cannot leave a pilot permanently stuck',()=>{
 for(const action of ['drive','wait','jet']){
  const {r,add,step,use,packet}=field();
  const ram=add(-4,0,0,'Mammoth',2),p=add(0,0,1);
  ram.yaw=Math.PI/2;ram.drive=1;ram.speed=9;
  step();assert(p.flipped);ram.drive=0;
  p.cooldown=0;p.fire=true;
  step(8);assert.equal(Math.abs(packet(p)[1].roll),180);assert(!p.shotsFired);
  if(action==='jet')assert(use(p,'jump'));
  else if(action==='drive'){p.drive=1;step(16);}
  else step(78);
  assert(!p.flipped);assert(Math.abs(p.roll)<1);
  assert.equal(r.scores[1],0);
 }
});

test('guest transport accepts only skill names and preserves cooldowns on a resumed seat',t=>{
 const {EventEmitter}=require('node:events');
 const {attachArena}=require('../network/arena.cjs');
 const map='HeliosBattle',server=new EventEmitter();
 const arena=attachArena(server,{rules,lazyMaps:true,maps:{[map]:{walls:[],nav:[],spawns:[]}}});
 t.after(()=>server.emit('close'));
 const account={id:'guest',inventory:['Wasp','Smoky']};
 const {room}=arena.lobby.handle(account,{action:'atlas',atlas:8,night:false,rig:1},[account]).joined;
 const game=arena.rooms.get(room);
 function connect(){
  let welcome;
  const socket=Object.assign(new EventEmitter(),{account,authValid:()=>true,readyState:1,bufferedAmount:0,
   send(msg){const frame=JSON.parse(msg);if(frame.type==='welcome')welcome=frame;}});
  const send=msg=>socket.emit('message',JSON.stringify(msg),false);
  arena.wss.emit('connection',socket);
  send({type:'join',protocol:2,map,room,hull:'Wasp',gun:'Smoky'});
  return {socket,send,welcome};
 }
 const {socket,send,welcome}=connect(),p=game.players.get(welcome.id);
 assert.equal(welcome.developer,false);
 const jump={type:'skill',skill:'jump',velocity:123456,target:{x:1000,y:1000,z:1000}};
 send(jump);assert(!p.jump);
 game.started=true;game.elapsed=10;
 send(jump);assert.equal(p.jump.velocity,16);assert.equal(p.skillReady[0],17);
 socket.readyState=3;socket.emit('close',1006);
 const resume=connect();
 assert.equal(resume.welcome.id,p.id);assert.equal(resume.welcome.resumed,true);
 game.elapsed=11;resume.send(jump);assert.equal(p.skillReady[0],17);
 resume.send({type:'skill',skill:'shield',duration:999});assert.equal(p.barrierUntil,15);
 resume.socket.emit('close',1000);
});

test('a jet pilot cannot leave floating mines, turrets or traps over the crossing',()=>{
 const {r,ctx,add,use,step}=field(3),p=add(0,0);
 p.moduleSlots=[0,8,12,14];
 assert(use(p,'jump'));step(12);
 assert(p.y>244);
 for(let k=0;k<4;k++)assert.equal(ctx.sim.activate(r,p,k),false);
 assert.equal(r.devices?.length||0,0);
 step(30);assert.equal(p.y,240);
 assert.equal(ctx.sim.activate(r,p,0),true);
 assert.equal(r.devices[0].y,240);
 assert.equal(ctx.sim.packet(r,p).devices[0].owner,p.id);
});

test('CPU pilots spend a shared action budget and use the same timed abilities',()=>{
 const {r,ctx,add}=field();
 const first=add(-6,0),second=add(-5,4),enemy=add(5,0,1);
 Object.assign(first,{bot:true,botIndex:1,protectedUntil:0});
 Object.assign(second,{bot:true,botIndex:4,protectedUntil:0});
 enemy.protectedUntil=0;
 cup.steer(r,ctx,0);
 assert(first.combatUntil>r.elapsed);
 assert.equal(second.combatUntil,0);
 first.hp=0;
 r.elapsed+=1;
 cup.steer(r,ctx,1);
 assert.equal(second.combatUntil,0);
 r.elapsed+=5;enemy.barrierUntil=r.elapsed+3;
 cup.steer(r,ctx,2);
 assert.equal(enemy.barrierUntil,0);
 assert(enemy.empUntil>r.elapsed);
});
