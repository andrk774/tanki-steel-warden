'use strict';
// Exercise the shared collision export and the real acceleration, turn and skid rules.
const assert = require('node:assert/strict');
const {geometry} = require('../network/geometry.cjs');
const {createSimulation, wrap} = require('../network/simulation.cjs');
const data = require('../Builds/arena-BreakwaterBattle.json');
const rules = require('../Builds/arena-rules.json');
const map = geometry(data);
for (const hull of ['Wasp','Mammoth']) for (const sign of [1,-1]) {
  const sim = createSimulation(data,map,rules);
  const room = {id:'pads',map:'BreakwaterBattle',practice:true,players:new Map(),scores:[0,0],
    seats:new Map(),elapsed:0,started:true,finished:false,shots:[],projectiles:[]};
  const p = {id:'1',accountId:'test',team:0,hull,gun:'Smoky',kills:0,deaths:0,lastInput:0};
  assert(sim.spawn(p,room));
  room.players.set(p.id,p);
  const x = -11.5*sign, z = -6*sign;
  Object.assign(p,{x,z,y:map.floor(x,z,0),yaw:sign===1?0:Math.PI,speed:0});
  assert.notEqual(p.y,null);
  let ticks=0;
  const step=(drive,turn)=>{
    p.drive=drive; p.turn=turn; p.lastInput=++ticks*50;
    sim.tick(room,.05,p.lastInput);
    assert(p.hp>0 && Number.isFinite(p.x) && Math.abs(p.y)<.3, hull+' left the deck');
    assert(ticks<700,hull+' stalled at '+[p.x,p.z]);
  };
  while (p.z*sign< -1.6) step(.21,0);
  while (Math.abs(p.speed)>.01) step(0,0);
  assert(Math.abs(p.z)<2,hull+' missed the pad');
  const goal = Math.PI/2*sign;
  while (Math.abs(wrap(goal-p.yaw))>.02 || Math.abs(p.turnSpeed)>1)
    step(0,Math.max(-.6,Math.min(.6,wrap(goal-p.yaw)*1.6-p.turnSpeed*.005)));
  while (p.x*sign<11.5) {
    const yaw = goal + sign*Math.atan2(p.z,6);
    step(.23,Math.max(-.3,Math.min(.3,wrap(yaw-p.yaw)*1.4-p.turnSpeed*.005)));
    assert(Math.abs(p.z)<2.5,hull+' left the marked approach');
  }
  assert(Math.abs(p.z)<.5);
  console.log('PASS', hull, sign===1?'eastbound':'westbound',ticks,'ticks');
}
