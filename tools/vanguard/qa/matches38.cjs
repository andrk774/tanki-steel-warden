'use strict';
// Run each arena and game mode to completion on a headless 20 Hz server.
const assert=require('node:assert/strict');
const cup=require('../../../network/cup.cjs');
const rules=require('../../../tests/fixtures/arena-rules.json');
for(let sector=0;sector<4;sector++)for(let sport=0;sport<4;sport++){
 const r={atlas:8,sport,sector,map:'HeliosBattle',front:true,serial:0,mode:'ctf',teamBattle:true,
  scores:[0,0],elapsed:0,players:new Map(),started:true,shots:[],projectiles:[],limit:180};
 const ctx=cup.atlasArena(r,rules);
 cup.setup(r,ctx);cup.fill(r,ctx.sim);
 let tick=0,bursts=0;
 while(!r.finished&&tick<=20*r.limit){
  r.shots.length=0;
  cup.steer(r,ctx,50*tick);
  ctx.sim.tick(r,.05,50*tick++);
  cup.advance(r,ctx,.05);
  for(const t of r.players.values()){
   assert(Number.isFinite(t.hp+t.y+t.x+t.z+t.roll+t.nose),'Invalid state for '+t.id+' at tick '+tick);
  }
  bursts+=r.shots.filter(s=>s.drone).length;
 }
 assert(r.finished,'Match timed out');
 assert.deepEqual([0,1].map(i=>[...r.players.values()].filter(p=>p.team===i).length),[6,6]);
 assert(r.scores.every(n=>Number.isInteger(n)&&n>=0));
 assert(r.scores.some(n=>n>0),'No objective progress on sector '+sector+', sport '+sport);
 console.log(JSON.stringify({sector,sport,n:r.players.size,scores:r.scores,seconds:Math.round(r.elapsed),bursts}));
}
