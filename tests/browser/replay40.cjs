'use strict';
// Browser HUD driven by deterministic state packets. No server or Unity renderer required.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../../Assets/WebGLTemplates/TankiGarage');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const [width,height] of [[1280,720],[844,390],[390,844]]){
   const page=await browser.newPage({viewport:{width,height}}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('http://local.test/**',r=>r.fulfill({contentType:'text/html',body:'<html lang="ru"><meta name="viewport" content="width=device-width"><body class="in-game"><canvas tabindex="0" id="unity-canvas"></canvas></body></html>'}));
   await page.goto('http://local.test/');
   for(const name of ['interface.css','pilot.css'])await page.addStyleTag({path:path.join(root,name)});
   await page.addScriptTag({path:path.join(root,'pilot.js')});
   await page.evaluate(()=>{
    window.join=(id,observer=false)=>wardenPilot.packet({type:'welcome',map:'arena',id,observer});
    window.frame=(tick,cup,scores=[1,0],finished=false,dead=false)=>{
     const players=['a','b','c','d'].map((id,i)=>({id,x:3*i+tick/30,z:i,team:i%2,aim:0,hp:dead&&i<2?0:100}));
     wardenPilot.packet({type:'state',match:window.testMatch||'test',started:true,teamBattle:true,remaining:150,players,tick,
      cup:{atlas:8,sport:2,zone:{x:5,z:2},blueInside:2,redInside:1,owner:-1,...cup},scores,finished});
     wardenDials(1,100,100,50,50,0,'','','','','',[]);
     return document.querySelector('.sw-task').textContent;
    };
   });
   for(const side of ['a','b']){
    const stages=await page.evaluate(id=>{
     join(id);
     const s=id==='a'?1:-1;
     return [frame(1,{progress:s*.75}),frame(6,{progress:-s*.75}),frame(11,{contested:true,caravan:true,stage:2}),
      frame(16,{zoneBlock:'wall'}),frame(21,{zoneBlock:'air'}),frame(26,{zoneBlock:'height'}),
      frame(31,{caravan:true,stage:2,moveIn:4.8,nextZone:{x:8,z:0}})];
    },side);
    assert.match(stages[0],side==='a'?/2 > 1/:/1 < 2/);
    for(const [i,rx] of [/Снять контроль 25%/,/Закрепиться 75%/,/Спор/,/Мешает стена/,/Приземлитесь/,/Другой ярус/,/Переезд 5 с · 7 м/].entries()){
     if(i===6&&side==='b')assert.match(stages[i],/Переезд 5 с/);
     else assert.match(stages[i],rx);
    }
   }
   for(const id of ['a','b','observer']){
    await page.evaluate(id=>{
     join(id,id==='observer');
     for(let tick=1;tick<700;tick++)frame(tick,{sport:3,champions:['a','b']},[2,2]);
     const cup={sport:3,champions:['c','d'],lastLeaders:['a','b'],leaderLosses:[true,true]};
     frame(700,cup,[3,3],true,true);frame(701,cup,[3,3],true,true);
    },id);
    const details=page.locator('.pilot-comms');
    await details.locator('summary').click();
    const panel=details.locator('.replay40'),slider=panel.locator('input');
    assert.ok(Number(await slider.getAttribute('max'))<=121);
    assert.match(await panel.innerText(),/Ничья · 3 – 3/);
    assert.match(await panel.innerText(),/Оба лидера выбыли №1 \+ №2 · Лидеры №3 \/ №4/);
    assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    await slider.fill('0');
    assert.match(await panel.innerText(),/2 – 2/);
    assert.doesNotMatch(await panel.innerText(),/Оба лидера/);
    await panel.locator('button').click();
    await page.waitForFunction(()=>+document.querySelector('.replay40 input').value>0);
    await panel.locator('button').click();
    assert.match(await panel.locator('button').innerText(),/Пуск/);
   }
   await page.evaluate(()=>{join('a');frame(2,{sport:1},[0,0]);frame(7,{sport:1,relayAssist:1},[1,0],true);});
   await page.locator('.pilot-comms summary').click();
   assert.match(await page.locator('.replay40 output').innerText(),/Ваша помощь/);
   assert.equal(await page.evaluate(()=>wardenPilot.debrief().querySelectorAll('.replay40').length),1);
   await page.evaluate(()=>{join('b');frame(1,{sport:0});});
   assert.equal(await page.locator('.replay40').count(),0);
   await page.evaluate(()=>{
    join('a');window.testMatch='return-drill';
    for(let t=0;t<=200;t+=5)frame(t,{sport:0,tiles:[0,-5,4,2,2,4,0,1],broken:t>10?2:0,
     events:[{id:1,team:1,kind:'take',age:(t-5)/20},{id:2,team:1,kind:'drop',age:(t-160)/20},
      {id:3,team:1,kind:'return',age:(t-160)/20}].filter(e=>e.age>=0),
     roles:{pass:{id:4,at:3},assist:{id:5,at:4}},escortMs:1500},[1,0],t===200);
   });
   const result=page.locator('.pilot-comms'),replay=result.locator('.replay40');
   await result.locator('summary').click();
   assert.match(await result.innerText(),/Сопровождение 1\.50/);
   assert.match(await result.innerText(),/Пас 3\.0/);
   assert.match(await result.innerText(),/Помощь 4\.0/);
   for(const [name,index] of [['Перехват','0'],['Возврат','20'],['Потеря','20']]){
    const button=replay.locator('button').filter({hasText:name});
    assert.equal(await button.count(),1);
    await button.click();assert.equal(await replay.locator('input').inputValue(),index);
   }
   await replay.getByText('За танком',{exact:true}).click();
   for(const [index,range] of [[2,'3.6'],[3,'3.6'],[4,'5.1'],[10,'10.0'],[2,'3.6']]){
    await replay.locator('input').fill(String(index));
    assert((await replay.locator('output').innerText()).includes('Камера '+range));
   }
   await replay.getByText('Обзор',{exact:true}).click();
   assert.doesNotMatch(await replay.locator('output').innerText(),/Камера/);
   assert(await replay.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('HUD, team replay, observer, assist, reset OK',width,height);
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
