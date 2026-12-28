'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const training=require('../network/training.cjs');
const {createSimulation,wrap,clamp}=require('../network/simulation.cjs');
const {geometry}=require('../network/geometry.cjs');
const rules=require('./fixtures/arena-rules.json');

function scene(hull='Wasp'){
  const terrain={nav:[-80,0,-80,80,0,-80,80,0,80,-80,0,-80,80,0,80,-80,0,80],walls:[],spawns:[{x:0,y:0,z:0}]};
  const map=geometry(terrain),sim=createSimulation(terrain,map,rules);
  const p={id:'pilot',hull,gun:'Smoky',kills:0,deaths:0,assists:0,shotsFired:0,moduleActivations:0,moduleSlots:[],lastInput:0};
  const room={map:'SandboxBattle',solo:7,players:new Map(),projectiles:[],shots:[],elapsed:0};
  assert(sim.spawn(p,room));
  room.players.set(p.id,p);
  training.install(room,p);
  p.z=8;training.advance(room,p,map);
  p.aim=1;training.advance(room,p,map);
  p.shotsFired++;training.advance(room,p,map);
  assert.equal(room.training.step,3);
  return {room,p,map,sim};
}

function drive(hull,side){
  const {room,p,map,sim}=scene(hull);
  training.repeat(room,p,5,map);
  const routes=sim.packet(room,p).flanks;
  assert.equal(routes.length,2);
  assert.deepEqual(routes[0].carrier,routes[1].carrier);
  const path=routes[Number(side)];
  // Steer both hulls through the actual acceleration, turn and braking code.
  for(let frame=0;frame<500&&room.drill;frame++){
    const goal=room.training.flanks.length===2?path.gate:path.ring;
    const error=wrap(Math.atan2(goal.x-p.x,goal.z-p.z)-p.yaw);
    p.turn=clamp(error*2,-1,1);
    p.drive=Math.abs(error)<.27 ? .48 : 0;
    sim.tick(room,.05,0);
    training.advance(room,p,map);
  }
  const state=sim.packet(room,p),result=state.flankResult;
  assert(!state.drill&&!state.finished);
  assert.equal(state.trainingStep,3);
  assert(result.done&&result.seconds>0&&result.exposed<=result.seconds);
  assert.equal(result.side,side);
  assert.equal(p.hp,p.maxHP);
  return result;
}

for(const hull of ['Wasp','Mammoth']){
  test('carrier drill on '+hull+': the longer route reduces exposure',t=>{
    const direct=drive(hull,false),flank=drive(hull,true);
    for(const result of [direct,flank])
      t.diagnostic(hull+' '+(result.side?'B':'A')+' exposed '+result.exposed.toFixed(2)+' s, met at '+result.seconds.toFixed(2)+' s');
    assert(direct.seconds<flank.seconds);
    assert(direct.exposed>flank.exposed);
  });
}

test('a blocked flank moves the drill to an open side, fully blocked ground keeps the lesson',()=>{
  const {room,p,map}=scene();
  training.repeat(room,p,5,{...map,move:at=>at});
  assert(!room.drill);
  assert.equal(room.training.step,3);
  training.repeat(room,p,5,{...map,move(at,dx,dz,slide){
    return at.x+dx<0?at:map.move(at,dx,dz,slide);
  }});
  const [a,b]=room.training.flanks;
  assert.equal(a.gate.x,0);
  assert(b.gate.x>0&&b.ring.x>0&&b.carrier.x>0);
});

test('carrier clock excludes idle time, cover breaks sight and cancellation clears all counters',()=>{
  const {room,p,map}=scene();
  training.repeat(room,p,5,map);
  const result=room.training.flankResult;
  room.elapsed=3;training.advance(room,p,map);
  assert.equal(result.seconds,0);
  p.z++;room.elapsed=4;training.advance(room,p,{...map,wallDistance:()=>0});
  assert.equal(result.visible,false);
  assert.equal(result.exposed,0);
  p.z++;room.elapsed=5;training.advance(room,p,map);
  assert.equal(result.visible,true);
  assert.equal(result.exposed,1);
  assert.equal(result.seconds,2);
  training.repeat(room,p,-1,map);
  assert.equal(room.training.flankResult,undefined);
  assert.equal(room.training.step,3);
  assert(!room.drill);
});
