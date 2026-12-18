'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const base=path.join(__dirname,'../Assets/TankiIntegration');
const parts=path.join(base,'Generated/GarageParts/Resources/GarageParts');
const workshop=path.join(base,'LocalWorkshop/Resources/LocalWorkshop');
const names=(directory,id)=>[...fs.readFileSync(path.join(directory,id+'.prefab'),'utf8')
 .matchAll(/^  m_Name: (.+)$/gm)].map(m=>m[1]);

test('all playable hulls expose paired tracks and all guns have slides or split meshes',()=>{
 const rules=require('./fixtures/arena-rules.json');
 for(const {name} of rules.hulls){
  const partsList=names(parts,name);
  for(const side of ['Left','Right'])assert(partsList.includes(side+' track loop'),name);
  assert.equal(partsList.filter(s=>s==='Road wheel').length,12,name);
  assert(partsList.filter(s=>s==='Track shoe').length>60,name);
 }
 for(const {name} of rules.weapons){
  const partsList=names(parts,name);
  if(name==='Smoky'){assert(partsList.includes('muzzle_point'));continue;}
  const count=['M65 Vulcan','T05'].includes(name)?6:['Twins','T02','T06'].includes(name)?2:1;
  assert.equal(partsList.filter(s=>s==='Cannon barrel').length,count,name);
 }
});

test('workshop wheel pivots are paired, have physical radii and lie on their belt side',()=>{
 const {ids}=require(path.join(workshop,'manifest.json'));
 const data=path.join(base,'LocalWorkshop/Data');
 const files=fs.readdirSync(data);
 for(const id of ids.filter(x=>x.startsWith('Hull_')||x.startsWith('Turret_'))){
  const partsList=names(workshop,id);
  if(id.startsWith('Turret_')){assert(partsList.includes('muzzle_point'),id);continue;}
  assert(partsList.includes('mount'),id);
  const wheels=partsList.filter(s=>/^[lr]wheel_/.test(s));
  for(const side of ['Left','Right'])assert.equal(partsList.includes(side+' belt'),wheels.length>0,id);
  let verified=0;
  for(const file of files.filter(x=>x.startsWith(id+'_')&&x.endsWith('.asset'))){
   const mesh=fs.readFileSync(path.join(data,file),'utf8');
   const wheel=mesh.match(/m_Name: ([lr]wheel_\w+)/)?.[1];
   if(!wheel)continue;
   const left=wheel.startsWith('l');
   assert(wheels.includes((left?'r':'l')+wheel.slice(1)),id);
   const x=Number(mesh.match(/m_Center: \{x: ([^,]+)/)[1]);
   const radius=Number(mesh.match(/m_Extent: \{x: [^,]+, y: ([^,]+)/)[1]);
   assert((left?x<0:x>0)&&radius>.01,id+' '+wheel);
   verified++;
  }
  assert.equal(verified,wheels.length,id);
 }
});
