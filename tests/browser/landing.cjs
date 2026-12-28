'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {fixture}=require('../helpers/server.cjs');

async function touchRendering(browser,url,cores){
  const phone=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:3});
  await phone.addInitScript(count=>{
    for(const field of ['hardwareConcurrency','deviceMemory'])
      Object.defineProperty(navigator,field,{value:count});
  },cores);
  await phone.goto(url);
  const size=()=>phone.locator('#unity-canvas').evaluate(c=>[c.width,c.height,innerWidth,innerHeight]);
  const ratio=cores<=4?.82:.9;
  const expected=[Math.round(844*ratio),Math.round(390*ratio)];
  assert.deepEqual(await size(),[...expected,844,390]);
  assert.deepEqual(await phone.evaluate(()=>wardenPilot.read().slice(12,17)),[60,1,0,140,1]);
  await phone.evaluate(()=>{
    const c=document.querySelector('#unity-canvas');
    c.width=440;c.height=205; // stand in for Unity's adaptive framebuffer
    for(let i=0;i<8;i++)window.dispatchEvent(new Event('resize'));
  });
  await phone.waitForTimeout(260);
  assert.deepEqual(await size(),[440,205,844,390]);
  await phone.setViewportSize({width:390,height:844});
  await phone.waitForFunction(w=>document.querySelector('#unity-canvas').width===w,expected[1],{timeout:4000});
  assert.deepEqual(await size(),[expected[1],expected[0],390,844]);
  await phone.setViewportSize({width:844,height:390});
  await phone.waitForFunction(w=>document.querySelector('#unity-canvas').width===w,expected[0],{timeout:4000});
  await phone.evaluate(()=>{
    document.querySelector('#tanki-landing').remove();
    document.querySelector('#unity-canvas').inert=false;
    document.body.classList.add('in-game');
    document.body.dataset.tankiScene='StationBattle';
    window.dispatchEvent(new Event('tanki-scene'));
  });
  const rect=await phone.locator('.pilot-touch .drive').boundingBox();
  const mouse=phone.mouse;
  await mouse.move(rect.x+rect.width*.5,rect.y+rect.height*.5);
  await mouse.down();
  await mouse.move(rect.x+rect.width*.5,rect.y+rect.height*.1,{steps:8});
  assert(await phone.evaluate(()=>wardenPilot.read()[0]>.65));
  await mouse.up();
  assert.equal(await phone.evaluate(()=>wardenPilot.read()[0]),0);
  const mod=await phone.locator('.pilot-touch .mod0').boundingBox();
  await mouse.move(mod.x+mod.width*.5,mod.y+mod.height*.5);
  await mouse.down();
  assert.equal(await phone.evaluate(()=>wardenPilot.read()[3]&1),1);
  await mouse.move(mod.x+mod.width*.6,mod.y+mod.height*.5,{steps:4});
  assert.equal(await phone.evaluate(()=>wardenPilot.read()[3]&1),0);
  await mouse.up();
  await phone.close();
  console.log('PASS adaptive canvas, rotation, drive and single module tap',cores,expected);
}
(async()=>{
  const f=await fixture({web:true});const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
  try {
    for(const cores of [4,8])await touchRendering(browser,f.url,cores);
    for(const width of [390,768,844,1280]) {
      const page=await browser.newPage({viewport:{width,height:width===844?390:900},reducedMotion:'reduce'});const errors=[],buildRequests=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/Build/'))buildRequests.push(r.url());});
      await page.goto(f.url);await page.locator('.sw-hero img').waitFor();
      assert.equal(await page.title(),'Steel Warden — Играть');
      if(width===844){
        const play=await page.locator('.sw-hero [data-play]').boundingBox();
        assert(play&&play.y>=0&&play.y+play.height<=390,'Landscape CTA must be above the fold');
      }
      await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement.className),'sw-skip');
      assert.equal(await page.locator('.sw-mode-grid article').count(),5);
      assert(await page.locator('.sw-hero img').evaluate(i=>i.complete&&i.naturalWidth>0));
      assert(await page.locator('#tanki-landing').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'no horizontal overflow '+width);
      const gallery=page.locator('.sw39-gallery');
      await page.locator('.sw39-link').click();
      assert.equal(await gallery.locator('select option').count(),31);
      const keys=await gallery.locator('option').evaluateAll(opts=>opts.map(o=>o.value));
      assert.equal(new Set(keys).size,31);
      for(const key of width===1280?keys:['StationBattle','Sector3']){
        await gallery.locator('select').selectOption(key);
        const effect=gallery.locator('.sw39-effect img');
        assert.equal(await effect.getAttribute('data-grade'),key);
        assert(await effect.evaluate(async img=>{await img.decode();return img.naturalWidth>0&&getComputedStyle(img).filter!=='none';}));
        assert.equal(await gallery.locator('.sw39-air').getAttribute('data-wind'),null);
      }
      assert(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'comparison overflow '+width);
      await gallery.locator('input').fill('72');
      assert.equal(await gallery.locator('.sw39-stage').evaluate(el=>el.style.getPropertyValue('--split')),'72%');
      await gallery.locator('.sw39-options button').first().click();
      assert.equal(await gallery.locator('.sw39-effect img').getAttribute('data-grade'),null);
      await gallery.locator('.sw39-options button').last().click();
      await gallery.locator('.sw39-apply').click();
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warden.pilot.3')).cinema),2);
      await page.getByRole('button',{name:'EN',exact:true}).click();
      assert.equal(await page.locator('html').getAttribute('lang'),'en');
      assert.match(await page.locator('#sw-modes h2').textContent(),/Every battle/);
      await page.goto(f.url+'?cinema=StationBattle');
      if(!await gallery.isVisible())await page.reload();
      await gallery.waitFor({timeout:6000});
      assert.equal(await gallery.locator('select').inputValue(),'StationBattle');
      assert.equal(await page.evaluate(()=>wardenPilot.pref.cinema),2);
      await page.keyboard.press('Escape');await gallery.waitFor({state:'hidden'});
      console.log('PASS v39 map comparison, responsive slider, persistence, reduced motion '+width);
      assert.equal(await page.locator('html').getAttribute('lang'),'en');
      await page.getByRole('button',{name:'RU',exact:true}).click();
      await page.locator('video').evaluate(v=>v.load());await page.waitForFunction(()=>document.querySelector('video').readyState>=1);
      assert(Math.abs(await page.locator('video').evaluate(v=>v.duration)-14)<.2);
      assert.equal(buildRequests.length,0,'Unity remains lazy');
      if(process.env.SW_SCREENSHOT_DIR){fs.mkdirSync(process.env.SW_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.SW_SCREENSHOT_DIR,'landing-'+width+'.png'),fullPage:true});}
      await page.route('**/auth.js',route=>route.abort());
      await page.locator('[data-play]').first().click();await page.locator('.sw-load-error:not([hidden])').waitFor();
      assert(await page.locator('[data-play]').first().isEnabled());
      await page.unroute('**/auth.js');await page.locator('[data-play]').first().click();
      await page.waitForFunction(()=>!document.getElementById('tanki-landing'));
      if(process.env.SW_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.SW_SCREENSHOT_DIR,'auth-'+width+'.png')});
      assert(await page.locator('#auth-overlay').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'sign-in overflow '+width);
      assert.equal(buildRequests.length,0,'sign-in does not load Unity');
      assert.deepEqual(errors,[]);await page.close();
      console.log('PASS landing '+width+': RU/EN, overflow, real images/video, lazy Unity, sign-in retry');
    }
  } finally {await browser.close();await f.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
