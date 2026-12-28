'use strict';
// Local HTTP server, accounts and lobby. Only the Unity receiver is stubbed.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {fixture}=require('../helpers/server.cjs');

const unityFixture=`window.createUnityInstance=async()=>{
  window.trials=[];
  setTimeout(()=>{
    window.tankiGarageTarget='Test Garage';
    document.body.dataset.tankiScene='Garage';
    window.dispatchEvent(new Event('tanki-garage-ready'));
    window.dispatchEvent(new CustomEvent('tanki-startup',{detail:{state:'garage-ready'}}));
  },100);
  return {SendMessage(target,method,data){
    if(method==='OnTrial')window.trials.push({target,kit:JSON.parse(data)});
  },Quit(){return Promise.resolve();}};
};`;

async function check(p,url,english){
  const t=(ru,en)=>english?en:ru;
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const signup=await p.request.post(url+'/auth/register',{data:{username:t('tacticsdesk','tacticsmobile'),password:'local-test-password'}});
  assert.equal(signup.status(),200);
  await p.addInitScript(lang=>localStorage.setItem('tanki.language',lang),t('ru','en'));
  await p.route('**/Build/fixture-unity.js',r=>r.fulfill({contentType:'application/javascript',body:unityFixture}));
  await p.goto(url);
  await p.locator('[data-play]').first().click();
  await p.locator('.sw-lobby-launcher').click();

  const lobby=p.locator('.sw-lobby'),caravan=lobby.locator('.convoy-mode');
  const siege=lobby.locator('.titan-modes [data-sport="2"]'),objective=lobby.locator('.titan-objective');
  const selection=lobby.locator('.sw-lobby-selected');
  const action=async(button,action)=>{
    const [response]=await Promise.all([
      p.waitForResponse(r=>r.url()===url+'/player/lobby'&&r.request().postDataJSON()?.action===action),
      button.click()
    ]);
    assert.equal(response.status(),200);
    return {body:response.request().postDataJSON(),data:await response.json()};
  };
  const rig=lobby.locator('.rigs [data-rig="1"]');
  const cancel=async()=>{
    await action(selection.getByRole('button',{name:t('Отменить выбор','Cancel selection')}),'leave');
    await caravan.waitFor();
  };
  assert.equal(await caravan.getAttribute('aria-pressed'),'false');
  await caravan.click();
  await lobby.locator('.titan-sectors [data-sector="1"]').click();
  assert.equal(await caravan.getAttribute('aria-pressed'),'true');
  assert.equal(await lobby.locator('.titan-modes [aria-pressed="true"]').count(),0);
  assert.match(await objective.innerText(),t(/Караван.*4 с.*8 с.*5 захватов.*Вне лиги/,/Caravan.*4 s.*8 s.*5 captures.*Unranked/));
  const moving=await action(rig,'atlas');
  assert.deepEqual(moving.body,{action:'atlas',atlas:8,rig:1,sector:1,sport:2,caravan:true,night:false});
  assert.equal(moving.data.reservation.caravan,true);
  await selection.getByText(t(/Северный док · Караван/,/North Dock · Caravan/)).waitFor();
  await cancel();

  // Siege shares sport 2 with Caravan. Switching must remove the variant flag.
  await caravan.click();
  await siege.click();
  assert.equal(await caravan.getAttribute('aria-pressed'),'false');
  assert.equal(await siege.getAttribute('aria-pressed'),'true');
  assert.match(await objective.innerText(),t(/60 очков/,/60 to win/));
  const standard=await action(rig,'atlas');
  assert.deepEqual(standard.body,{action:'atlas',atlas:8,rig:1,sector:1,sport:2,night:false});
  assert(!('caravan' in standard.data.reservation));
  await selection.getByText(t(/Северный док · Осада/,/North Dock · Siege/)).waitFor();
  await cancel();

  await lobby.getByText(t('Управление в бою','Battle controls'),{exact:true}).press('Enter');
  await lobby.locator('.sw-guide[open] .pilot-open').press('Enter');
  const panel=p.locator('.pilot-panel');
  await panel.getByRole('button',{name:t('Техника','Equipment'),exact:true}).click();
  const kit={hullA:'Hunter',gunA:'Railgun',hullB:'Titan',gunB:'Twins'};
  for(const letter of ['A','B']){
    await panel.getByLabel(t('Корпус ','Hull ')+letter,{exact:true}).selectOption(kit['hull'+letter]);
    await panel.getByLabel(t('Орудие ','Weapon ')+letter,{exact:true}).selectOption(kit['gun'+letter]);
  }
  const range=panel.locator('.pilot-range');
  assert.match(await range.innerText(),t(/Полигон.*30 с.*две мишени/,/Firing range.*30 s.*two targets/));
  await range.click();
  assert.deepEqual(await p.evaluate(()=>window.trials),[{target:'Test Garage',kit:{...kit,range:true}}]);
  assert.equal(await p.locator('dialog[open]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS Caravan, reset to Siege, firing range A/B handoff · '+t('RU','EN')+' '+p.viewportSize().width);
}

(async()=>{
  const f=await fixture({web:true});
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
    for(const width of [1280,390]){
      const p=await browser.newPage({viewport:{width,height:900}});
      await check(p,f.url,width===390);
      await p.close();
    }
  }finally{await browser?.close();await f.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
