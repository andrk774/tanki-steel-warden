'use strict';
// node tools/vanguard/qa/rebirth38.cjs <local Pages URL> [<local LAN URL>]
// Four isolated pilots play four rounds each without booting Unity. The
// generated guest script selects its worker or the LAN transport as usual.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {layout}=require('../../../network/atlas.cjs');
const urls=process.argv.slice(2);
assert(urls.length,'Supply at least one locally served WebGL URL');

async function enter({sector,sport,rig,night}){
 async function lobby(body){
  const res=await fetch('/player/lobby',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await res.json();
  if(!res.ok)throw Error('Lobby HTTP '+res.status+' '+data.error);
  return data;
 }
 const {reservation:seat}=await lobby({action:'atlas',atlas:8,sector,sport,rig,night});
 const listing=await lobby({action:'list'});
 const room=listing.rooms.find(r=>r.name===seat.room);
 if(!room||listing.reservation?.room!==seat.room)throw Error('Seat missing from room list');
 for(const r of [seat,room,listing.reservation]){
  if(r.atlas!==8||r.sector!==sector||r.sport!==sport||r.night!==night)throw Error('Wrong reservation or room');
 }
 if(seat.rig!==rig||room.capacity!==12)throw Error('Wrong rig or capacity');
 return new Promise((resolve,reject)=>{
  const url=new URL('/arena',location.href);
  url.protocol=location.protocol==='https:'?'wss:':'ws:';
  const socket=new WebSocket(url.href),send=message=>socket.send(JSON.stringify(message));
  let id,initial,skills,result;
  const timeout=setTimeout(()=>{
   reject(Error('Timed out waiting for '+(!id?'welcome':!initial?'start':!result?'skills':'close')));
   socket.close(1000);
  },25000);
  socket.onopen=()=>send({type:'join',protocol:2,revision:3,map:seat.map,room:seat.room,hull:'Titan',gun:'T01'});
  socket.onmessage=e=>{
   const frame=JSON.parse(e.data);
   if(frame.type==='welcome')id=frame.id;
   if(frame.type!=='state'||!frame.started||!id||result)return;
   const me=frame.players.find(p=>p.id===id);
   if(!me)return;
   if(!initial){
    initial=frame;
    skills=['shield','drone','emp','jump'];
    for(const skill of skills)send({type:'skill',skill});
    send({type:'input',drive:0,turn:0,aim:me.aim,pitch:0,fire:false});
   }else if(me.skillCooldowns?.length===skills.length&&me.skillCooldowns.every(t=>t>0)){
    result={id,cup:initial.cup,players:initial.players.map(({id,team,rig})=>({id,team,rig})),
     scores:initial.scores,jet:me.jet,shield:me.barrier,emp:me.pulse,drone:me.combatDrone};
    socket.close(1000);
   }
  };
  socket.onclose=e=>{
   clearTimeout(timeout);
   if(!result||e.code!==1000)reject(Error('Arena disconnected '+e.code+' '+e.reason));
   else resolve(result);
  };
 });
}

function verify(state,{sector,sport,rig,night}){
 const {cup,players,id}=state;
 assert.equal(cup.atlas,8);assert.equal(cup.sector,sector);assert.equal(cup.sport,sport);
 assert.equal(cup.night,night);
 assert.deepEqual(cup.tiles,layout(8,sector).tiles.flat());
 assert.equal(players.length,12);assert.equal(new Set(players.map(p=>p.id)).size,12);
 for(const team of [0,1])assert.equal(players.filter(t=>t.team===team).length,6);
 assert.equal(players.find(t=>t.id===id)?.rig,rig);
 assert.deepEqual(state.scores,[0,0]);
 assert.equal(cup.flags.length,2);
 const centre={x:0,y:240,z:0};
 if(sport===0)assert(cup.flags.every(f=>f.home&&f.pos&&!f.bearer));
 if(sport===1)assert.deepEqual(cup.ball.home,centre);
 if(sport===2){assert.deepEqual(cup.zone,centre);assert.equal(cup.owner,-1);assert.equal(cup.radius,8);}
 if(sport===3)for(const team of [0,1])
  assert(players.some(p=>p.team===team&&p.id===cup.champions[team]));
 assert(state.jet&&state.shield>0&&state.emp>0&&state.drone>0,'Missing live skill effect');
}

async function check(browser,url,sector){
 const page=await browser.newPage({locale:'ru-RU'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4}));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const lan=await page.evaluate(()=>!!window.polarNetwork);
  const mode=lan?'LAN':'guest';
  for(let sport=0;sport<4;sport++){
   const options={sector,sport,rig:1+(sport+sector)%2,night:!!(sector%2)};
   try{
    const state=await page.evaluate(enter,options);
    verify(state,options);
    assert.deepEqual(errors,[]);
    console.log('PASS',mode,state.cup.title,'sport',sport,'6+6, rig',options.rig,'jet, shield, EMP, drone');
   }catch(e){throw Error(mode+' sector '+sector+', sport '+sport+' — '+e.message,{cause:e});}
  }
  if(!lan)assert(page.workers().some(w=>w.url().includes('guest.js')),'Missing guest simulation worker');
 }finally{await page.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
 try{
  for(const url of urls)await Promise.all([0,1,2,3].map(i=>check(browser,url,i)));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
