'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {fixture}=require('../helpers/server.cjs');

// Post-deployment check, deliberately isolated from offline source tests.
// Guest progress stays in the temporary browser profile.
async function published39(){
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const url='https://andrk774.github.io/tanki-steel-warden/?v=39.0-cinema&cinema=StationBattle';
  const p=await browser.newPage({viewport:{width:960,height:600}});
  p.setDefaultTimeout(35000);
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message.slice(0,240))});
  p.on('console',m=>{if(/SANDBOX_STARTED|Map choice|Exception|ERROR|TANKI_GARAGE_READY|FRONT_VIEW|WARDEN_V25|WebGL context lost/i.test(m.text()))console.log('Unity',m.text().slice(0,180))});
  p.on('response',r=>{if(r.status()>=400||r.url().includes('/Build/'))console.log('HTTP',r.status(),new URL(r.url()).pathname)});
  try{
    await p.goto(url,{waitUntil:'domcontentloaded'});
    const dialog=p.locator('dialog.sw39-gallery[open]');
    await dialog.waitFor();
    const view=dialog.locator('select');
    assert.equal(await view.inputValue(),'StationBattle');
    assert.equal(await view.locator('option').count(),31);
    for(const [width,height] of [[390,844],[844,390],[960,600]]){
      await p.setViewportSize({width,height});
      assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      for(const key of ['VolcanoBattle','Sector3','StationBattle']){
        await view.selectOption(key);
        const pic=dialog.locator('.sw39-effect img');
        await pic.evaluate(i=>i.decode());
        assert.equal(await pic.getAttribute('data-grade'),key);
        assert(await pic.evaluate(i=>i.naturalWidth>0&&getComputedStyle(i).filter!=='none'));
      }
      await dialog.locator('input').fill('20');
      const before=await dialog.locator('.sw39-stage').screenshot({animations:'disabled'});
      await dialog.locator('input').fill('84');
      const after=await dialog.locator('.sw39-stage').screenshot({animations:'disabled'});
      assert(before.length>5000&&!before.equals(after));
      console.log('PASS public v39 comparison',width,height,before.length,after.length);
    }
    await dialog.locator('.sw39-apply').click();
    assert.equal(await p.evaluate(()=>window.wardenPilot.pref.cinema),2);
    await p.setViewportSize({width:600,height:338});
    await p.locator('.sw-hero [data-play]').click();
    const hud=p.locator('#steel-hangar');
    await hud.waitFor({timeout:150000});
    console.log('PASS published real Unity hangar',await hud.locator('.map').innerText());
    await p.evaluate(()=>{
      const map=document.querySelector('#steel-hangar .map');
      const previous=map.querySelector('[data-action=previous]');
      let attempts=0,last='',next=0;
      function cycle(){
        const key=map.style.backgroundImage;
        if(key.includes('StationBattle')||attempts>=23)return;
        if(last!==key||performance.now()>=next){
          console.log('Map choice',key);
          last=key;next=performance.now()+15000;attempts++;previous.click();
        }
        setTimeout(cycle,420);
      }
      cycle();
    });
    await p.waitForFunction(()=>document.querySelector('#steel-hangar .map').style.backgroundImage.includes('StationBattle'),null,{polling:400,timeout:150000});
    assert(await hud.locator('.map').evaluate(m=>m.style.backgroundImage.includes('StationBattle')));
    console.log('PASS North Station selected in published hangar');
    await hud.locator('[data-action=play]').evaluate(b=>b.click());
    await p.waitForFunction(()=>document.body.dataset.tankiScene==='StationBattle',null,{polling:400,timeout:150000});
    console.log('PASS North Station loaded',await p.evaluate(()=>document.body.innerText.slice(0,250)));
    await p.locator('#unity-canvas').focus();
    // Click НАЧАТЬ БОЙ inside Unity's 1600x900 virtual viewport after the briefing renders.
    await p.waitForTimeout(2200);
    const area=await p.locator('#unity-canvas').boundingBox();
    for(let i=0;i<3;i++){
      if(await p.evaluate(()=>!!window.wardenMetrics?.fps||!document.querySelector('.sw-instruments').hidden))break;
      await p.mouse.move(area.x+area.width*616/1600,area.y+area.height*593/900);
      await p.mouse.down();await p.waitForTimeout(400);await p.mouse.up();
      await p.waitForTimeout(4700);
    }
    console.log('Published station after briefing',await p.evaluate(()=>[document.body.dataset.tankiScene,document.body.innerText.slice(0,160),window.wardenMetrics]));
    await p.waitForFunction(()=>window.wardenMetrics?.fps>0,null,{polling:400,timeout:95000});
    console.log('Published station diagnostic',await p.evaluate(()=>[document.body.dataset.tankiScene,window.wardenMetrics,document.querySelector('#unity-canvas').dataset.grade]));
    // Software WebGL is expected to adapt down. Exercise all three choices explicitly.
    const variants=await p.evaluate(()=>{
      const c=document.querySelector('#unity-canvas'),air=document.querySelector('.sw39-live');
      return [2,1,0].map(tier=>{
        Object.assign(wardenPilot.pref,{cinema:tier,adaptive:false});
        dispatchEvent(new Event('pilot-settings'));
        return [c.dataset.grade||'',!air.hidden,getComputedStyle(c).filter!=='none'];
      });
    });
    console.log('Published station graphics',variants);
    assert.deepEqual(variants,[['StationBattle',true,true],['StationBattle',false,true],['',false,false]]);
    assert.deepEqual(errors,[]);
    console.log('PASS public WebGL station, three tiers, software GPU only');
  }catch(e){
    console.log('Last visible state',await p.evaluate(()=>[document.body.dataset.tankiScene,document.body.innerText.slice(0,400)]).catch(()=>null));
    throw e;
  }finally{await browser.close()}
}

(async()=>{
  await published39();
  const f=await fixture({web:true});const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
  try {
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
