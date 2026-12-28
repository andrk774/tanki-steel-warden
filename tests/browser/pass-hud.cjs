'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path');
const script=path.resolve(__dirname,'../../Assets/WebGLTemplates/TankiGarage/skills38.js');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});
 try{
  for(const [width,height] of [[1280,720],[844,390],[390,844],[360,740]]){
   const page=await browser.newPage({viewport:{width,height}});
   await page.setContent('<html lang="ru"><body><canvas id="unity-canvas" tabindex="0"></canvas></body></html>');
   await page.evaluate(touch=>{
    window.wardenPilot={pref:{touch}};
    window.tankiArena={readyState:1,bufferedAmount:0,send:s=>window.sent=s};
   },width<900);
   await page.addScriptTag({path:script});
   const result=await page.evaluate(()=>{
    const entry=document.querySelector('#skills38 .pass');
    const p={id:'a',x:0,z:0,team:0,hp:200,skillCooldowns:[0,0,0,0]};
    const q={id:'b',name:'Player_Long_Name_0123456789',x:8,z:15,team:0,hp:100};
    const frame={type:'state',started:true,cup:{atlas:8,flags:[{bearer:'a'}]},players:[p,q]};
    window.wardenSkills38.packet({type:'welcome',id:'a'});
    window.wardenSkills38.packet(frame);
    const label=entry.querySelector('span'),idleTruncated=label.scrollWidth>label.clientWidth;
    frame.cup.passTo='b';window.wardenSkills38.packet(frame);
    const distance=entry.querySelector('b'),bounds=entry.getBoundingClientRect();
    const visible=distance.getBoundingClientRect().right<=bounds.right && bounds.left>=0 && bounds.top>=0 &&
      bounds.bottom<=window.innerHeight && bounds.right<=window.innerWidth;
    entry.click();
    return {ready:!entry.disabled,dist:distance.innerText,visible,sent:window.sent,idleTruncated};
   });
   assert(!result.idleTruncated,'truncated hint at '+width);
   assert(result.ready && result.visible);
   assert.equal(result.dist,'17 м');
   assert.deepEqual(JSON.parse(result.sent),{type:'pass'});
   console.log('Pass button, hint, long name and distance OK',width,height);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
