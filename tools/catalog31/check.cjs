const {chromium}=require('playwright'),assert=require('assert')
;(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true})
const errors=[];p.on('pageerror',e=>{console.log(e);errors.push(e)});p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))errors.push(r.url())})
await p.goto('http://localhost:8171/');await p.screenshot({path:'./home.png'});await p.locator('a[href="catalog/"]').click();await p.waitForURL('**/catalog/')
await p.waitForSelector('#info:not(:empty)',{timeout:30000})
await p.click('#auto')
for(let i=1;i<=63;i++){
 await p.locator('nav button[value="'+i+'"]').click()
 await p.waitForFunction(()=>document.querySelector('#status').textContent==='',null,{timeout:30000})
 if([1,18,52,63].includes(i)){await p.waitForTimeout(1300);await p.screenshot({path:'./'+i+'.png'})}
}
assert.equal(await p.locator('#quality').getAttribute('aria-pressed'),'true')
await p.tap('#quality')
await p.waitForFunction(()=>document.querySelector('#status').textContent==='')
assert.equal(await p.locator('#quality').getAttribute('aria-pressed'),'false')
await p.tap('#scan');await p.tap('#build');await p.fill('#query','Titan');assert.equal(await p.locator('nav button').count(),1)
await p.setViewportSize({width:844,height:390});await p.waitForTimeout(1100);await p.screenshot({path:'./land.png'})
console.log(errors);assert(!errors.length);console.log('63 OK')
}finally{await b.close()}
})()
