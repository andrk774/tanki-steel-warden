'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

test('Smoky slide separates whole triangles while the bearing stays fixed',()=>{
 const dir=path.join(__dirname,'../Assets/TankiIntegration/Generated/WardenHero');
 for(const [name,cut] of [['Satin blue steel',.95],['Machined edges',1.45],['Recesses',1.45]]){
  const asset=fs.readFileSync(path.join(dir,'Smoky-'+name+'.asset'),'utf8');
  assert.match(asset,/m_IsReadable: 1/);
  assert.match(asset,/m_IndexFormat: 1/);
  const data=Buffer.from(asset.match(/_typelessdata: (\w+)/)[1],'hex');
  const indices=Buffer.from(asset.match(/m_IndexBuffer: (\w+)/)[1],'hex');
  const stride=data.length/Number(asset.match(/m_VertexCount: (\d+)/)[1]);
  const front=i=>data.readFloatLE(stride*indices.readUInt32LE(i)+8)>cut;
  let moving=0;
  for(let i=0;i<indices.length;i+=12){
   assert.equal(front(i),front(i+4),name);
   assert.equal(front(i),front(i+8),name);
   if(front(i))moving++;
  }
  assert.ok(moving>0&&moving<indices.length/12,name);
 }
});
