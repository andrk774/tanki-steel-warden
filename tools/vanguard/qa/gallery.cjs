const {chromium}=require('playwright'),assert=require('assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},locale:'ru-RU',hasTouch:true,isMobile:true});
 const errors=[];
 p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(-320))})
 p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(process.argv[2]+'catalog/');
 await p.waitForFunction(()=>document.querySelectorAll('nav button').length===63);
 await p.waitForFunction(()=>!document.querySelector('#status').textContent);
 await p.waitForTimeout(2100);
 await p.screenshot({path:'catalog-phone.png'});
 const n=await p.evaluate(async()=>{
  const elements=Array.from(document.querySelectorAll('nav button'));
  let complete=0;
  for(const el of elements){
    el.click();
    const status=document.getElementById('status'), until=performance.now()+12000;
    while(status.textContent&&performance.now()<until){if(status.textContent.includes('Ошибка'))break;await new Promise(resolve=>setTimeout(resolve,45))}
    if(status.textContent||el.getAttribute('aria-pressed')!=='true'||!document.getElementById('info').textContent)throw Error('model '+el.value+' '+status.textContent);
    complete++;
  }
  return complete;
 });
 assert.equal(n,63);console.log('catalog',n);
 await p.locator('header .studio').click();
 await p.waitForSelector('#turret');
 await p.waitForTimeout(1150);await p.screenshot({path:'stand-phone.png'});
 await p.locator('#turret').fill('21');
 await p.locator('#gun').fill('11');
 await p.waitForFunction(()=>document.querySelector('#ang').textContent.includes('21')&&document.querySelector('#elev').textContent.includes('11'));
 await p.locator('#home').click();
 await p.waitForFunction(()=>document.querySelector('#turret').value==='0');
 console.log('3D controls, reset',errors);assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.log(e);process.exitCode=1});
