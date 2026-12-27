'use strict';
// Real HTTP/auth/lobby endpoints. The Unity engine boundary is explicitly stubbed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{fixture}=require('../helpers/server.cjs');
const unityFixture=`window.createUnityInstance=async()=>{
 const instance={SendMessage(target,method,payload){if(method==='EnterMatch')window.squadEntry=JSON.parse(payload);if(method==='OnLobbyJoin'){window.joined=JSON.parse(payload);window.tankiLobbyResult(true,'');document.body.dataset.tankiScene=window.joined.map;window.dispatchEvent(new CustomEvent('tanki-scene',{detail:window.joined.map}));}},Quit(){return Promise.resolve();}};
 setTimeout(()=>{window.tankiGarageTarget='Fixture Garage';document.body.dataset.tankiScene='Garage';window.dispatchEvent(new Event('tanki-garage-ready'));window.dispatchEvent(new CustomEvent('tanki-startup',{detail:{state:'garage-ready'}}));},100);return instance;
};`;
(async()=>{
 const maps=Object.fromEntries(require('../../network/matchmaking.cjs').MAPS.map(name=>[name,require('../../scripts/spawns.cjs').source(name)]));
 const f=await fixture({web:true,maps}),browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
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
   await p.waitForFunction(()=>typeof window.wardenHangar==='function'&&getComputedStyle(document.querySelector('#steel-hangar')).getPropertyValue('--loaded'));
   assert(await p.evaluate(()=>{
    window.cameraCommands=[];
    window.loopEvents=[];
    window.unityInstance.Module={
     pauseMainLoop(){window.loopEvents.push('pause')},
     resumeMainLoop(){window.loopEvents.push('resume')}
    };
    const original=window.unityInstance.SendMessage;
    window.unityInstance.SendMessage=(target,method,command)=>{
     if(method==='HangarAction')window.cameraCommands.push(command);
     else original(target,method,command);
    };
    return window.wardenHangar(JSON.stringify({name:'Pilot',module:'Repair',crystals:2400,hull:'Hunter',gun:'Smoky',map:'SandboxBattle',title:'Sandbox',index:0,total:3,version:'0.3',armor:100,speed:10,shield:50}));
   }));
   const save=async(name,locator=p)=>{
    if(!process.env.SW_SCREENSHOT_DIR)return;
    fs.mkdirSync(process.env.SW_SCREENSHOT_DIR,{recursive:true});
    await locator.screenshot({path:path.join(process.env.SW_SCREENSHOT_DIR,name+'-'+p.viewportSize().width+'.png')});
   };
   await p.evaluate(()=>{
    window.LibraryManager={library:{}};window.mergeInto=Object.assign;window.UTF8ToString=s=>s;
   });
   await p.addScriptTag({content:fs.readFileSync(path.join(__dirname,'../../Assets/Plugins/WebGL/TankiLocale.jslib'),'utf8')});
   for(const key of Object.keys(maps)){
    await p.evaluate(k=>LibraryManager.library.WardenDeploy(k,.42),key);
    assert.equal(await p.locator('#sw-deploy progress').evaluate(x=>x.value),42);
    await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,280)));
    await save('deploy-'+key);
   }
   await p.evaluate(()=>LibraryManager.library.WardenDeploy('QuarryBattle',-1));
   assert(await p.locator('#sw-deploy').isHidden());
   await p.evaluate(()=>{
    const schedule=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>ms===45000?(window.stall=fn,0):schedule(fn,ms,...args);
    window.wardenDeploy('SandboxBattle',0);
    window.setTimeout=schedule;
    window.stall();
   });
   assert(await p.locator('#sw-deploy [data-retry]').isVisible());
   assert.equal(await p.locator('#sw-deploy progress').getAttribute('value'),null);
   await p.evaluate(()=>window.wardenDeploy('SandboxBattle',.55));
   assert(await p.locator('#sw-deploy aside').isHidden());
   await p.evaluate(()=>window.wardenDeploy('SandboxBattle',-1));
   await save('hangar');
   await p.locator('.wd-contract').click();
   const ops=p.locator('.sw-operations');
   await ops.locator('[data-ready]').waitFor();
   await ops.locator('img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
   assert(await ops.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
   await save('operations',ops);
   await ops.locator('.op-raid').click();
   assert(await ops.isHidden());
   assert.deepEqual(await p.evaluate(()=>cameraCommands.splice(0)),['raid']);
   await p.locator('.wd-contract').click();await p.keyboard.press('Escape');
   await ops.waitFor({state:'hidden'});
   await p.locator('#steel-hangar .identity').click();
   const profile=p.locator('.design-drawer.dossier');
   await profile.waitFor();
   assert(await profile.locator('.wd-badges progress').count()>=4);
   assert(await profile.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
   assert.equal(await profile.locator('.pilot-goals progress').count(),3);
   await save('profile',profile);
   await p.keyboard.press('Shift+Tab');
   assert(await profile.locator('.open-squad').evaluate(n=>n===document.activeElement));
   await p.keyboard.press('Tab');
   assert(await profile.locator('.close-design').evaluate(n=>n===document.activeElement));
   await p.keyboard.press('Escape');
   assert(await p.locator('#steel-hangar .identity').evaluate(n=>n===document.activeElement));
   await p.locator('#steel-hangar .atelier').click();
   await p.locator('.wd-library summary').click();
   assert.equal(await p.locator('#wd-preset option').count(),3);
   await p.locator('#wd-number').fill('017');
   await p.locator('.wd-store').click();
   await p.locator('#wd-number').fill('019');
   await p.locator('#wd-preset').selectOption('2');
   assert(await p.locator('.wd-recall').isDisabled());
   await p.locator('#wd-preset').selectOption('1');await p.locator('.wd-recall').click();
   assert.equal(await p.locator('#wd-number').inputValue(),'017');
   assert(await p.locator('.wd-library').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await p.locator('.design-drawer .discard').click();
   await p.evaluate(()=>window.cameraCommands.splice(0));
   await p.locator('#steel-hangar .studio').click();
   const bar=p.locator('.sw-camera');
   await bar.waitFor();
   assert(await bar.evaluate(node=>[...node.children].every(button=>{
    const box=button.getBoundingClientRect();
    return box.width>0&&box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight;
   })));
   if(process.env.SW_SCREENSHOT_DIR){
    fs.mkdirSync(process.env.SW_SCREENSHOT_DIR,{recursive:true});
    await bar.screenshot({path:path.join(process.env.SW_SCREENSHOT_DIR,'camera-'+p.viewportSize().width+'.png')});
   }
   const presets=['front','side','rear','top','tracks','gun','rotate','closer','farther','reset'];
   for(const key of presets){
    await bar.locator('.camera-'+key).click();
    if(key==='rotate'||key==='closer')assert.equal(await bar.locator('.camera-rotate').getAttribute('aria-pressed'),'true');
   }
   assert.equal(await bar.locator('.camera-rotate').getAttribute('aria-pressed'),'false');
   await bar.locator('.camera-exit').click();
   assert(await bar.isHidden());
   assert.deepEqual(await p.evaluate(()=>cameraCommands),['style:inspect',...presets.map(k=>'style:camera:'+k),'style:exit']);
   await p.locator('#steel-hangar .studio').click();await p.keyboard.press('Escape');
   assert(await bar.isHidden());
   await p.evaluate(()=>{
    window.fixtureGarage=window.tankiGarageTarget;
    LibraryManager.library.WardenDeploy('QuarryBattle',.9);
    LibraryManager.library.TankiSceneChanged('QuarryBattle');
   });
   assert(await p.locator('#sw-deploy').isHidden());
   const scenes=await p.evaluate(()=>{
    const scene=LibraryManager.library.TankiSceneChanged;
    const prefs=wardenPilot.pref,original={...prefs};
    const surface=document.querySelector('#unity-canvas'),air=document.querySelector('.sw39-live');
    const save=()=>window.dispatchEvent(new Event('pilot-settings'));
    Object.assign(prefs,{fps:60,cinema:2,adaptive:true,diagnostics:false,night:false,thermal:false,motion:100});
    save();const results=[];
    const draw=()=>{
     wardenDials(1,100,100,0,50,.5,'Gun','OK','Map','Task','2:00',[-1,-1,-1,-1]);
    };
    const state=()=>[surface.dataset.grade||'',!air.hidden,air.dataset.wind||''];
    scene('StationBattle');draw();results.push(state());
    if(LibraryManager.library.WardenCinema()!==6)throw Error('Expected cinema + animation');
    window.wardenMetrics={fps:39};draw();draw();results.push(state());
    window.wardenMetrics={fps:38};draw();results.push(state());
    window.wardenMetrics={fps:18};draw();results.push(state());
    for(let i=0;i<12;i++){window.wardenMetrics={fps:60};draw();}
    results.push(state());
    prefs.thermal=true;save();results.push(state());
    prefs.thermal=false;prefs.night=true;save();results.push(state());
    prefs.night=false;prefs.motion=0;save();results.push(state());
    if(LibraryManager.library.WardenCinema()!==2)throw Error('Expected static cinema');
    prefs.motion=100;save();scene('HeliosBattle');
    for(let i=1;i<=11;i++){
     const cup=i<8?{atlas:i}:{atlas:8,sector:i-8};
     wardenPilot.packet({type:'state',players:[],cup,tick:i});
     draw();results.push(surface.dataset.grade);
    }
    scene('Garage');results.push(state());
    Object.assign(prefs,original);save();scene('QuarryBattle');
    return results;
   });
   const snow=['StationBattle',true,'snow'],off=['',false,''];
   assert.deepEqual(scenes,[snow,snow,['StationBattle',false,''],off,snow,off,off,['StationBattle',true,''],
    ...Array.from({length:7},(_,i)=>'Atlas'+(i+1)),'Sector0','Sector1','Sector2','Sector3',off]);
   console.log('PASS v39 optics, adaptive tiers, snow, Atlas and Titans, garage reset '+p.viewportSize().width);
   // The transport is simulated here. Exercise real DOM, capture and storage.
   const compass=await p.evaluate(()=>{
    const me={id:'mine',x:0,z:0,aim:0,hp:100,team:0,kills:0,deaths:0,assists:0,captures:0};
    const own={home:{x:0,z:-12},pos:{x:10,z:0},bearer:'enemy',reset:0};
    const rival={home:{x:0,z:12},pos:{x:-7,z:0},bearer:'mine',reset:0};
    const state={type:'state',match:'ctf-test',players:[me],scores:[1,1],started:true,cup:{atlas:1,sport:0,flags:[own,rival]}};
    const packet=wardenPilot.packet;
    packet({type:'welcome',id:'mine',map:'QuarryBattle'});
    const draw=()=>{
     packet(state);wardenDials(1,100,100,0,50,.5,'Gun','OK','Map','Task','2:00',[-1,-1,-1,-1]);
     const arrow=document.querySelector('.target38');
     return [document.querySelector('.sw-task b').textContent,document.querySelector('.sw-task span').textContent,
      getComputedStyle(arrow).display,arrow.style.transform];
    };
    const result=[draw()];own.bearer='';own.reset=3.4;result.push(draw());
    own.reset=0;rival.bearer='friend';me.kills=3;me.assists=2;result.push(draw());
    state.cup=null;result.push(draw());
    state.finished=true;draw();draw();
    const journal=Object.keys(localStorage).find(k=>k.startsWith('warden.debrief.1.')&&!k.endsWith('.goals'));
    const rows=JSON.parse(localStorage.getItem(journal));
    const journalPanel=wardenPilot.debrief();
    const goals=Array.from(journalPanel.querySelectorAll('progress'),n=>n.value);
    result.push([rows.length,rows[0].k,rows[0].a,rows[0].best,...goals]);
    localStorage.removeItem(journal);
    localStorage.removeItem(journal+'.goals');
    return result;
   });
   assert.match(compass[0][0],/Сдача закрыта|Base locked/);
   assert.equal(compass[0][3],'rotate(90deg)');
   assert.match(compass[1][1],/4[сs]/);assert.match(compass[2][1],/Прикройте|Escort/);
   assert.equal(compass[3][2],'none');assert.deepEqual(compass[4],[1,3,2,3,3,2,0]);
   await p.evaluate(()=>{
    const c=document.querySelector('#unity-canvas');
    c.width=180;c.height=100;const g=c.getContext('2d');
    window.drawForCapture=()=>{g.fillStyle='#e97530';g.fillRect(0,0,180,100);window.drawTest=requestAnimationFrame(drawForCapture);};
    window.drawForCapture();
    document.querySelector('.pilot-camera').click();
   });
   await p.locator('#warden-clip a[download$=".png"]').waitFor({timeout:7000});
   assert.deepEqual(await p.evaluate(async()=>{
    cancelAnimationFrame(window.drawTest);
    const blob=await (await fetch(document.querySelector('#warden-clip a').href)).blob();
    const img=await createImageBitmap(blob),canvas=document.createElement('canvas');
    const g=canvas.getContext('2d');g.drawImage(img,0,0);
    return [img.width,img.height,...g.getImageData(20,20,1,1).data];
   }),[180,100,233,117,48,255]);
   await p.locator('#warden-clip button').click();
   console.log('PASS flag priority, module HUD, debrief deduplication and PNG capture '+p.viewportSize().width);
   await p.evaluate(()=>{LibraryManager.library.TankiSceneChanged('Garage');LibraryManager.library.TankiGarageReady(window.fixtureGarage);});
   await p.evaluate(()=>window.wardenHangar(''));
   await p.locator('.sw-lobby-launcher').click();await p.locator('.sw-lobby').waitFor();
   assert.deepEqual(await p.evaluate(()=>window.loopEvents),['pause']);
   await p.waitForFunction(()=>!document.querySelector('.sw-lobby-controls button').disabled);return p;
  }
  const host=await open(a,false),guest=await open(b,true);
  console.log('PASS deployment, profile focus, inspection toolbar RU/EN, six angles and orbit, zoom, reset, exit and Escape; Unity receiver stubbed');
  await host.getByText('Управление в бою',{exact:true}).focus();
  await host.keyboard.press('Enter');
  await host.locator('.sw-guide kbd').first().waitFor();
  await host.locator('.sw-guide .pilot-open').click();
  await host.locator('.bind').first().click();
  await host.keyboard.press('KeyS');
  assert.match(await host.locator('.pilot-panel [role=status]').innerText(),/занята/);
  await host.keyboard.press('KeyI');
  assert.equal(await host.locator('.bind').first().innerText(),'I');
  await host.getByRole('button',{name:'Сброс клавиш'}).click();
  await host.getByRole('button',{name:'Техника',exact:true}).click();
  const hullA=host.getByLabel('Корпус A',{exact:true});
  await hullA.waitFor();
  assert.equal(await hullA.inputValue(),'Wasp');
  await host.locator('.pilot-all summary').first().click();
  await host.locator('.pilot-all table').getByText('Wasp',{exact:true}).waitFor();
  await host.getByRole('button',{name:'Графика',exact:true}).click();
  await host.locator('.comparison canvas').waitFor();
  const effects=host.locator('.sw39-tools .sw39-options button');
  assert.equal(await effects.count(),3);
  for(const quality of [2,0,1]){
    await effects.nth(quality).click();assert.equal(await effects.nth(quality).getAttribute('aria-pressed'),'true');
    assert.equal(await host.evaluate(()=>JSON.parse(localStorage.getItem('warden.pilot.3')).cinema),quality);
  }
  if(process.env.SW_SCREENSHOT_DIR){fs.mkdirSync(process.env.SW_SCREENSHOT_DIR,{recursive:true});await host.screenshot({path:path.join(process.env.SW_SCREENSHOT_DIR,'pilot.png')});}
  await host.keyboard.press('Escape');
  await host.getByText('Управление в бою',{exact:true}).click();
  let release,started;
  const gate=new Promise(resolve=>release=resolve),loading=new Promise(resolve=>started=resolve);
  await host.route('**/player/lobby',async route=>{started();await gate;await route.continue();},{times:1});
  await host.getByRole('button',{name:'Обновить',exact:true}).click();
  await loading;
  await host.evaluate(()=>document.documentElement.lang='en');
  await host.getByText('Battle controls',{exact:true}).waitFor();
  release();
  await host.waitForFunction(()=>!document.querySelector('.sw-lobby-controls button').disabled);
  await host.getByRole('button',{name:'Quick match',exact:true}).waitFor();
  await host.evaluate(()=>document.documentElement.lang='ru');
  await host.locator('.pilot-map b').first().waitFor({state:'attached'});
  assert.equal(await host.locator('.pilot-map b').count(),3);
  await host.getByText('Управление в бою',{exact:true}).click();
  for(const page of [host,guest]){
   const dialog=page.locator('.sw-lobby');
   const recon=page.locator('.sw-scout');
   await dialog.locator('.sw-scout-bar button').first().click();
   await recon.waitFor();
   assert.equal(await recon.locator('option').count(),31);
   assert.equal(await recon.locator('canvas').evaluate(c=>c.width),640);
   assert(await recon.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
   await recon.locator('.swap').click();
   await recon.locator('img').evaluate(img=>img.decode());
   await recon.locator('select').selectOption({index:30});
   assert.equal(await recon.locator('img').getAttribute('src'),'media/fronts/Level2.webp');
   await recon.locator('img').evaluate(img=>img.decode());
   await recon.locator('nav button').last().click();
   await recon.locator('.swap').click();
   await page.keyboard.press('Escape');
   await recon.waitFor({state:'detached'});
   assert(await dialog.isVisible());
   await dialog.locator('.sw-scout-bar button').last().click();
   await recon.locator('select').selectOption({index:2});
   await recon.locator('.use-sector').click();
   await recon.waitFor({state:'detached'});
   assert.equal(await dialog.locator('button[data-sector="2"]').getAttribute('aria-pressed'),'true');
   assert.equal(await dialog.locator('.sw-lobby-selected h3').count(),0);
   const views=await dialog.locator('button .arena-view').evaluateAll(cards=>Promise.all(cards.map(async card=>{
    const img=card.querySelector('img');
    img.loading='eager';
    await img.decode();
    const {atlas,sector}=card.closest('button').dataset;
    return [atlas?'Atlas'+atlas:'Sector'+sector,img.getAttribute('src'),!!card.querySelector('canvas.atlas-map')];
   })));
   assert.equal(new Set(views.map(v=>v[0])).size,11);
   for(const [id,src,hasPlan] of views){
    assert.equal(src,'media/fronts/'+id+'.webp');
    assert.ok(hasPlan,id);
   }
   await dialog.locator('details').last().locator('summary').click();
   for(const map of require('../../network/matchmaking.cjs').MAPS){
    await dialog.locator('.sw-lobby-controls select').selectOption(map);
    await dialog.locator('.pilot-map img').evaluate(img=>img.decode());
    const buttons=dialog.locator('.pilot-map button');
    await buttons.nth(1).click();
    assert.match(await dialog.locator('.terrain-card output strong').innerText(),['SandboxBattle','FoundryBattle','QuarryBattle'].includes(map)?/^B.*3 /:/^B.*0 /);
    await buttons.last().click();
    assert.equal(await buttons.last().getAttribute('aria-pressed'),'true');
    assert.match(await dialog.locator('.terrain-card output').innerText(),/^C/);
    assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    if(process.env.SW_SCREENSHOT_DIR){
     await dialog.locator('.terrain-card').screenshot({path:path.join(process.env.SW_SCREENSHOT_DIR,map+'-'+page.viewportSize().width+'.png')});
    }
   }
   await dialog.locator('details').last().locator('summary').click();
  }
  // Local clock ahead by an hour must not invalidate a server reservation.
  await guest.evaluate(()=>{const now=Date.now;Date.now=()=>now()+3600000;});
  await host.getByLabel('Карта',{exact:true}).selectOption('QuarryBattle');
  await host.getByRole('button',{name:'Быстрый бой',exact:true}).click();await host.locator('.sw-lobby-selected h3').waitFor();
  await host.getByRole('button',{name:'Пригласить',exact:true}).click();await host.getByRole('status').filter({hasText:'Приглашение отправлено'}).waitFor();
  await guest.getByRole('button',{name:'Refresh',exact:true}).click();await guest.getByRole('button',{name:'Accept',exact:true}).waitFor();
  await guest.getByRole('button',{name:'Accept',exact:true}).click();await guest.locator('.sw-lobby-selected h3').waitFor();
  for(const [p,width]of [[host,1280],[guest,390]]){
   assert(await p.locator('.sw-lobby-controls button').first().isHidden());
   assert.match(await p.locator('.sw-server-info').textContent(),/\d+ (мс|ms)/);
   assert.equal(await p.locator('.sw-match-card').count(),1);
   const card=p.locator('.sw-match-card').first();
   await card.locator('img').evaluate(image=>image.decode());
   assert.equal(await card.locator('img').getAttribute('src'),'media/fronts/QuarryBattle.webp');
   assert.equal(await card.locator('meter').evaluate(m=>m.max),8);
   if(process.env.SW_SCREENSHOT_DIR)await card.screenshot({path:path.join(process.env.SW_SCREENSHOT_DIR,'match-'+width+'.png')});
   assert.match(await p.locator('.sw-countdown').textContent(),/\d:\d{2}/);
   assert(await p.locator('.sw-lobby').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'dialog overflow '+width);
   if(process.env.SW_SCREENSHOT_DIR){fs.mkdirSync(process.env.SW_SCREENSHOT_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.SW_SCREENSHOT_DIR,'lobby-'+width+'.png')});}
  }
  await host.evaluate(()=>{window.savedSend=window.unityInstance.SendMessage;window.unityInstance.SendMessage=()=>{};});
  await host.locator('.sw-enter').click();
  await host.keyboard.press('Escape');
  await host.locator('.sw-lobby-launcher').click();
  await host.waitForFunction(()=>!document.querySelector('.sw-enter')?.disabled);
  await host.evaluate(()=>{window.unityInstance.SendMessage=window.savedSend;});
  await host.getByRole('button',{name:'Войти в бой',exact:true}).click();await host.waitForFunction(()=>!!window.joined);
  await guest.getByRole('button',{name:'Enter battle',exact:true}).click();await guest.waitForFunction(()=>!!window.joined);
  assert.deepEqual(await host.evaluate(()=>window.loopEvents),['pause','resume','pause','resume']);
  assert.deepEqual(await guest.evaluate(()=>window.loopEvents),['pause','resume']);
  const one=await host.evaluate(()=>window.joined),two=await guest.evaluate(()=>window.joined);
  assert.equal(one.room,two.room);assert.equal(one.map,'QuarryBattle');assert.equal(two.map,one.map);
  // Reload from a stalled scene. A held place must be revalidated, never recreated.
  await host.evaluate(r=>{
   const schedule=window.setTimeout;
   window.setTimeout=(fn,ms,...args)=>ms===45000?(window.stall=fn,0):schedule(fn,ms,...args);
   window.wardenDeploy(r.map,.42,r.room,3);window.setTimeout=schedule;window.stall();
  },one);
  await Promise.all([host.waitForEvent('load'),host.locator('[data-retry]').click()]);
  await host.waitForFunction(()=>window.joined?.room);
  assert.equal(await host.evaluate(()=>window.joined.room),one.room);
  assert.equal(await host.evaluate(()=>sessionStorage.getItem('warden.deploy.once')),null);
  console.log('PASS single-use deployment retry and server-confirmed reservation');
  // Exercise the shipped WebGL socket glue in Chromium. Only the Emscripten string
  // conversion and Unity receiver are substituted. Transport and server are real.
  for(const p of [host,guest]){
   await p.evaluate(()=>{
    window.LibraryManager={library:{}};window.mergeInto=Object.assign;window.UTF8ToString=s=>s;
    window.SendMessage=(_,method,json)=>{
     if(method==='OnArenaPacket'){const packet=JSON.parse(json);if(packet.type==='state')window.arenaState=packet;}
    };
    document.body.dataset.tankiScene=window.joined.map;
    window.dispatchEvent(new Event('tanki-scene'));
   });
   await p.addScriptTag({content:fs.readFileSync(path.join(__dirname,'../../Assets/Plugins/WebGL/TankiArena.jslib'),'utf8')});
   await p.evaluate(()=>LibraryManager.library.ArenaConnect('target',joined.room,'Wasp','Smoky',joined.map,0,-1,0));
  }
  await Promise.all([host,guest].map(p=>p.waitForFunction(()=>window.arenaState?.players.length===2)));
  assert.equal(await host.evaluate(()=>arenaState.match),await guest.evaluate(()=>arenaState.match));
  const originalMatch=await host.evaluate(()=>arenaState.match);
  await host.evaluate(()=>{
   window.originalSocket=window.tankiArena;
   window.originalSocket.close(4001,'test interruption');
  });
  await host.waitForFunction(()=>typeof window.wardenRetryNow==='function');
  await host.evaluate(()=>{
   window.arenaState=null;
   LibraryManager.library.ArenaRetry();
   LibraryManager.library.ArenaRetry();
  });
  await host.waitForFunction(()=>window.tankiArena!==window.originalSocket&&window.arenaState?.players.length===2);
  assert.equal(await host.evaluate(()=>arenaState.match),originalMatch);
  assert.equal(await host.evaluate(()=>window.wardenRetryNow),null);
  console.log('PASS WebSocket reconnect to the same match without duplicate players');
  await guest.evaluate(()=>{
   wardenPilot.pref.touch=true;wardenPilot.pref.left=true;
   window.dispatchEvent(new Event('tanki-scene'));
  });
  for(const [width,height] of [[390,844],[844,390],[320,568]]){
   await guest.setViewportSize({width,height});
   assert(await guest.locator('.pilot-touch button').evaluateAll(buttons=>buttons.every(b=>{
    const r=b.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;
   })));
  }
  await host.locator('#unity-canvas').focus();
  await host.keyboard.down('w');assert.equal(await host.evaluate(()=>wardenPilot.read()[0]),1);
  await host.keyboard.down('Shift');
  assert.equal(await host.evaluate(()=>wardenPilot.read()[0]),.45);
  await host.keyboard.up('Shift');
  await host.keyboard.press('F2');
  assert.equal(await host.evaluate(()=>wardenPilot.read()[3]&32),32);
  assert.equal(await host.evaluate(()=>wardenPilot.read()[3]&32),0);
  assert(await host.evaluate(()=>{
   window.HEAPF32=new Float32Array(19);HEAPF32[18]=123;
   LibraryManager.library.WardenFocus(1);
   LibraryManager.library.WardenPoll(0);
   return HEAPF32[18]===123&&(HEAPF32[3]&64)===64&&JSON.parse(localStorage.getItem('warden.pilot.3')).focus;
  }));
  await host.keyboard.up('w');assert.equal(await host.evaluate(()=>wardenPilot.read()[0]),0);
  await guest.waitForFunction(()=>document.querySelector('.pilot-net').textContent.includes('#'));
  await host.evaluate(()=>LibraryManager.library.ArenaClose());
  await guest.evaluate(()=>LibraryManager.library.ArenaClose());
  console.log('PASS '+Object.keys(maps).length+' terrain maps, point heights, precision steering, F2, input and real WebSocket bridge, touch bounds 320/390/844');
  assert.equal(await guest.locator('.sw-lobby-launcher').isVisible(),false);assert.deepEqual(errors,[]);
  // Returning to the garage must suppress automatic re-entry for this squad seat.
  await host.route('**/player/squad',async route=>{
   const response=await route.fetch(),data=await response.json();
   await route.fulfill({response,json:{...data,entry:{map:'SandboxBattle',room:'held-squad'}}});
  });
  await host.evaluate(()=>{
   window.wardenEntry={room:'held-squad'};
   const schedule=window.setTimeout;
   window.setTimeout=(fn,ms,...args)=>ms===45000?(window.stall=fn,0):schedule(fn,ms,...args);
   window.wardenDeploy('SandboxBattle',.16);window.setTimeout=schedule;window.stall();
  });
  await Promise.all([host.waitForEvent('load'),host.locator('[data-back]').click()]);
  await host.waitForFunction(()=>document.body.dataset.tankiScene==='Garage');
  await host.evaluate(()=>document.querySelector('.sw-launch').click());
  const resume=host.getByRole('button',{name:'Вернуться в бой',exact:true});
  await resume.waitFor({timeout:8000});
  assert.equal(await host.evaluate(()=>window.squadEntry),undefined);
  await resume.click();
  await host.waitForFunction(()=>window.squadEntry?.room==='held-squad',null,{timeout:8000});
  assert.deepEqual(errors,[]);
  console.log('PASS squad seat waits for explicit resume after returning to garage');
  console.log('PASS RU/EN lobby, real accounts, quick match, friend invitation, same-room handoff, 390/1280; Unity boundary stubbed');
 }finally{await browser.close();await f.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
