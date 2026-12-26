'use strict';
// Visit the generated Pages site without instantiating Unity. Exercise the
// production worker, the no-worker fallback and a blocked worker constructor.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.argv[2];
assert(url,'Pass the URL of the locally served WebGL site');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
 try{
  for(const mode of ['worker','unsupported','blocked']){
   const page=await browser.newPage({locale:'ru-RU'});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(mode=>{
    Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4});
    if(mode==='unsupported')window.Worker=undefined;
    if(mode==='blocked')window.Worker=class {constructor(){throw new Error('worker unavailable')}};
   },mode);
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const result=await page.evaluate(async()=>{
    async function reserve(body){
     const res=await fetch('/player/lobby',{method:'POST',body:JSON.stringify(body)});
     if(!res.ok)throw Error('Lobby HTTP '+res.status);
     return (await res.json()).reservation;
    }
    const reservation=await reserve({action:'atlas',atlas:8,night:true,rig:2});
    const follow=await reserve({action:'list'});
    if(!reservation?.room||reservation.room!==follow?.room)throw Error('Seat lost');
    function enter(drop){return new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error('timeout waiting for arena state')),16000);
     const socket=new WebSocket('ws://'+location.host+'/arena');
     let welcome;
     socket.onopen=()=>socket.send(JSON.stringify({type:'join',protocol:2,revision:3,
      map:reservation.map,room:reservation.room,hull:'Titan',gun:'T01'}));
     socket.onmessage=e=>{
      const p=JSON.parse(e.data);
      if(p.type==='welcome')welcome=p;
      if(p.type==='state'&&p.started&&welcome){
       clearTimeout(timeout);
       socket.onclose=()=>resolve({id:welcome.id,resumed:!!welcome.resumed,atlas:p.cup.atlas,night:p.cup.night,
        rig:p.players.find(t=>t.id===welcome.id)?.rig,counts:[0,1].map(team=>p.players.filter(t=>t.team===team).length)});
       if(drop)socket.close(4001,'simulate interrupted transport');else socket.close();
      }
     };
     socket.onclose=e=>{clearTimeout(timeout);reject(Error(e.reason||'unexpected disconnect'))};
    })}
    const first=await enter(true),second=await enter(false);
    return {first,second};
   });
   const {first,second}=result;
   assert(first.id&&first.id===second.id&&second.resumed);
   for(const m of [first,second]){
    assert.equal(m.atlas,8);assert.equal(m.rig,2);assert(m.night);assert.deepEqual(m.counts,[6,6]);
   }
   assert.equal(page.workers().filter(w=>w.url().includes('guest.js')).length,mode==='worker'?1:0);
   assert.deepEqual(errors,[]);
   console.log('PASS',mode,'night, Bastion, 6+6, rejoined same seat');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
