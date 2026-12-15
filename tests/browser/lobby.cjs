'use strict';
// Real HTTP/auth/lobby endpoints. The Unity engine boundary is explicitly stubbed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{fixture}=require('../helpers/server.cjs');
const unityFixture=`window.createUnityInstance=async()=>{
 const instance={SendMessage(target,method,payload){if(method==='OnLobbyJoin'){window.joined=JSON.parse(payload);window.tankiLobbyResult(true,'');document.body.dataset.tankiScene=window.joined.map;window.dispatchEvent(new CustomEvent('tanki-scene',{detail:window.joined.map}));}},Quit(){return Promise.resolve();}};
 setTimeout(()=>{window.tankiGarageTarget='Fixture Garage';document.body.dataset.tankiScene='Garage';window.dispatchEvent(new Event('tanki-garage-ready'));window.dispatchEvent(new CustomEvent('tanki-startup',{detail:{state:'garage-ready'}}));},100);return instance;
};`;
(async()=>{
 const f=await fixture({web:true}),browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
 try{
  const a=await browser.newContext({viewport:{width:1280,height:900}}),b=await browser.newContext({viewport:{width:390,height:844}});
  for(const [ctx,username]of [[a,'roomalpha'],[b,'roombeta']]){const r=await ctx.request.post(f.url+'/auth/register',{data:{username,password:'local-test-password'}});assert.equal(r.status(),200);}
  await a.request.post(f.url+'/player/friends',{data:{action:'add',username:'roombeta'}});
  await b.request.post(f.url+'/player/friends',{data:{action:'accept',username:'roomalpha'}});
  const errors=[];
  async function open(ctx,english){
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
   if(english)await p.addInitScript(()=>localStorage.setItem('tanki.language','en'));
   await p.route('**/Build/fixture-unity.js',r=>r.fulfill({contentType:'application/javascript',body:unityFixture}));
   await p.goto(f.url);await p.locator('[data-play]').first().click();await p.locator('.sw-lobby-launcher:not([hidden])').waitFor();
   await p.locator('.sw-lobby-launcher').click();await p.locator('.sw-lobby').waitFor();
   await p.waitForFunction(()=>!document.querySelector('.sw-lobby-controls button').disabled);return p;
  }
  const host=await open(a,false),guest=await open(b,true);
  await host.getByLabel('Карта',{exact:true}).selectOption('QuarryBattle');
  await host.getByRole('button',{name:'Быстрый бой',exact:true}).click();await host.locator('.sw-lobby-selected h3').waitFor();
  await host.getByRole('button',{name:'Пригласить',exact:true}).click();await host.getByRole('status').filter({hasText:'Приглашение отправлено'}).waitFor();
  await guest.getByRole('button',{name:'Refresh',exact:true}).click();await guest.getByRole('button',{name:'Accept',exact:true}).waitFor();
  await guest.getByRole('button',{name:'Accept',exact:true}).click();await guest.locator('.sw-lobby-selected h3').waitFor();
  for(const [p,width]of [[host,1280],[guest,390]]){
   assert(await p.locator('.sw-lobby').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'dialog overflow '+width);
   if(process.env.SW_SCREENSHOT_DIR){fs.mkdirSync(process.env.SW_SCREENSHOT_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.SW_SCREENSHOT_DIR,'lobby-'+width+'.png')});}
  }
  await host.getByRole('button',{name:'Войти в бой',exact:true}).click();await host.waitForFunction(()=>!!window.joined);
  await guest.getByRole('button',{name:'Enter battle',exact:true}).click();await guest.waitForFunction(()=>!!window.joined);
  const one=await host.evaluate(()=>window.joined),two=await guest.evaluate(()=>window.joined);
  assert.equal(one.room,two.room);assert.equal(one.map,'QuarryBattle');assert.equal(two.map,one.map);
  assert.equal(await guest.locator('.sw-lobby-launcher').isVisible(),false);assert.deepEqual(errors,[]);
  console.log('PASS RU/EN lobby, real accounts, quick match, friend invitation, same-room handoff, 390/1280; Unity boundary stubbed');
 }finally{await browser.close();await f.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
