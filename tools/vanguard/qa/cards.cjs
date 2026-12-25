'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11','--ignore-gpu-blocklist','--disable-gpu-watchdog']})
 const base=process.argv[2],root='Assets/WebGLTemplates/TankiGarage/media/parts'
 fs.mkdirSync(root,{recursive:true})
 try{
 const errors=[]
 const p=await browser.newPage({viewport:{width:1240,height:740},locale:'ru-RU',reducedMotion:'reduce'})
 p.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-400));errors.push('console')}})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 async function load(id){
  await p.locator('nav [value="'+id+'"]').evaluate(a=>a.click())
  await p.waitForFunction(()=>!document.getElementById('status').textContent)
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))))
 }
 await p.goto(base+'catalog/?part=1')
 await p.addStyleTag({content:'main{width:800px!important;height:500px!important;position:fixed!important;inset:0!important}canvas{width:800px!important;height:500px!important}'})
 const parts=[]
 for(let id=1;id<=17;id++){
  await load(id)
  const [img,name]=await p.evaluate(()=>[document.querySelector('canvas').toDataURL('image/webp',.91),document.querySelector('h1').textContent.replaceAll(' ','-')])
  assert.match(name,/^[0-9A-Za-z-]+$/)
  const buffer=Buffer.from(img.split(',')[1],'base64')
  assert(buffer.length>2000,name+' '+buffer.length)
  fs.writeFileSync(path.join(root,name+'.webp'),buffer);parts.push(name)
  console.log(name,buffer.length)
 }
 for(const [i,id] of [1,3,7,2,6,4,9].entries())fs.copyFileSync(path.join(root,parts[id-1]+'.webp'),path.join(root,i===6?'T06.webp':'H0'+(i+1)+'.webp'))
 await p.goto(base+'catalog/')
 await p.waitForFunction(()=>document.querySelectorAll('nav button').length===63)
 for(const id of [12,7,10,23,53]){
  await load(id)
  await p.screenshot({path:'model-'+id+'.png'})
 }
 await p.locator('#scan').click()
 await p.locator('#build').click()
 await p.locator('#scan').click()
 await p.locator('#quality').click()
 await load(12)
 await p.waitForSelector('#quality[aria-pressed=true]')
 await p.screenshot({path:'model-12-low.png'})
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
