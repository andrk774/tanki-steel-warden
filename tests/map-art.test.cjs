'use strict';
const fs=require('node:fs'),path=require('node:path'),test=require('node:test');
const assert=require('node:assert/strict'),{layout,names}=require('../network/atlas.cjs');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const runtime=file=>read('Assets/TankiIntegration/Runtime/'+file+'.cs');
const cards=path.join(root,'Assets/WebGLTemplates/TankiGarage/media/fronts');
const frontier=Array.from(runtime('Frontiers').match(/Names=\{([^}]+)/)[1].matchAll(/"([A-Za-z]+Battle)"/g),m=>m[1]);
const scenes=['Level 1','Level 2','SandboxBattle','FoundryBattle','QuarryBattle',...frontier];
test('Each selectable scene has an environment and a separate landscape profile',()=>{
 assert.equal(new Set(scenes).size,20);
 const views=runtime('ArenaVistas'),weather=runtime('ArenaArtDirection');
 for(const scene of scenes){
  assert.ok(views.includes('case "'+scene+'":'),scene);
  if(scene!=='SandboxBattle')assert.ok(weather.includes('case "'+scene+'":'),scene);
 }
 assert.doesNotMatch([views,runtime('Frontage'),runtime('ArenaRidges'),runtime('LegacyGround')].join('\n'),/AddComponent<\w*Collider>|\.AddComponent<Rigidbody>|UnityEngine\.Random\./);
});
test('Atlas apron shader uses the bridge axis from all eleven authoritative layouts',()=>{
 assert.equal(names.length,9);
 for(let n=1;n<=8;n++)for(let sector=0;sector<(n===8?4:1);sector++){
  const {lane,tiles}=layout(n,sector);
  assert.equal(Math.abs(tiles.flat()[9]),lane);
  for(const [, , , ,kind,h,y,bit] of tiles){
   if(kind===0)assert.equal(h+y,0);
   if(kind===2)assert.ok(bit>=0);
  }
 }
});
test('31 distinct WebP views correspond to every scene and Atlas sector',()=>{
 const ids=[...scenes.map(s=>s.replace(' ','')),...Array.from({length:7},(_,i)=>'Atlas'+(i+1)),...Array.from({length:4},(_,i)=>'Sector'+i)];
 const idsSeen=new Set();const bytes=new Set();let total=0;
 for(const name of ids){
  const file=path.join(cards,name+'.webp');
  const body=fs.readFileSync(file);
  assert.equal(body.toString('ascii',8,12),'WEBP',name);
  const guid=fs.readFileSync(file+'.meta','utf8').match(/guid: ([a-f0-9]{32})/)[1];
  idsSeen.add(guid);bytes.add(body.toString('base64'));total+=body.length;
 }
 assert.equal(idsSeen.size,31);assert.equal(bytes.size,31);assert.ok(total<2*1024*1024);
});
