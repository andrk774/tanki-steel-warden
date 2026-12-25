'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const base=path.join(__dirname,'../Assets/TankiIntegration');

function readMeshes(id){
 const data=fs.readFileSync(path.join(base,'Runtime/Resources','Warden'+id+'.bytes'));
 const format=data.toString('ascii',0,4);
 const fields={
  SW01:['body','tower','gun','wheel','shoe','hatch','arm'],
  SW02:['body','wheel','shoe','arm'],
  SW03:['tower','gun','hatch']
 };
 assert(fields[format],id);
 let offset=4;
 const meshes={};
 if(format==='SW03'){
  meshes.barrels=data.readUInt8(4);
  meshes.tip=data.readFloatLE(5);
  offset=9;
 }
 for(const part of fields[format]){
  const count=data.readUInt32LE(offset),indices=data.readUInt32LE(offset+4);
  offset+=8;
  assert(count>0 && count<65536 && indices>0 && indices%3===0,part);
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
  const surfaces=new Set();
  for(let i=0;i<count;i++,offset+=25){
   let normal=0;
   for(let j=0;j<3;j++){
    const value=data.readFloatLE(offset+j*4);
    assert(Number.isFinite(value));
    min[j]=Math.min(min[j],value);
    max[j]=Math.max(max[j],value);
    normal+=data.readFloatLE(offset+12+j*4)**2;
   }
   assert(Math.abs(normal-1)<.001,part+' normals');
   const surface=data[offset+24];
   assert(surface<(format==='SW01'?8:11));
   surfaces.add(surface);
  }
  for(let i=0;i<indices;i++,offset+=2)assert(data.readUInt16LE(offset)<count,part);
  meshes[part]={min,max,surfaces};
 }
 assert.equal(offset,data.length);
 return meshes;
}

for(const [id,pads,tip,paint] of [['Hunter',49,2.89,0],['Titan',51,2.93,1]]){
 test(id+' Blender meshes align with the drive, bearing and gun',()=>{
  const m=readMeshes(id);
  const prefab=fs.readFileSync(path.join(base,'Generated/GarageParts/Resources/GarageParts',id+'.prefab'),'utf8');
  const loops=[...prefab.matchAll(/  halfLength: (.+)\n  radius: (.+)\n  centerHeight: (.+)/g)];
  assert.equal(loops.length,2);
  assert.equal(prefab.match(/m_Name: Track shoe/g).length,2*pads);
  assert(m.body.surfaces.has(paint) && m.tower.surfaces.has(paint));
  assert(m.body.surfaces.has(6) && m.body.surfaces.has(7));
  assert(Math.abs(m.gun.max[2]-tip)<.01);
  for(const [,half,radius,center] of loops){
   const pitch=(4*half+2*Math.PI*radius)/pads;
   const gap=pitch-(m.shoe.max[2]-m.shoe.min[2]);
   assert(gap>0 && gap<.015,'link clearance');
   assert(Math.abs(+radius+m.shoe.min[1]-m.wheel.max[1])<.0001,'wheel touches inner rail');
   assert(Math.abs(center-radius-m.shoe.max[1]-.0625)<.0001,'original ground clearance');
   assert(m.wheel.max[0]<m.shoe.max[0]);
  }
  assert.equal(m.arm.min[2],0);
  assert.equal(m.arm.max[2],1);
 });
}

const rules=require('./fixtures/arena-rules.json');
const clearance=require('../Assets/TankiIntegration/Runtime/Resources/WardenClearance.json').pairs;
const prefab=id=>fs.readFileSync(path.join(base,'Generated/GarageParts/Resources/GarageParts',id+'.prefab'),'utf8');

for(const {name} of rules.hulls){
 test(name+' chassis meets its axle, tread and mounting constraints',()=>{
  const data=prefab(name),m=readMeshes(name);
  const pads=data.match(/m_Name: Track shoe/g).length/2;
  const half=Number(data.match(/halfLength: ([\d.]+)/)[1]);
  const pitch=(half*4+2*Math.PI*.43)/pads;
  const radius=m.wheel.max[1];
  assert.equal(data.match(/m_Name: Road wheel/g).length,12);
  assert.equal(data.match(/m_Name: mount_point/g).length,1);
  assert(m.body && m.arm && radius>.28 && radius<=.33501);
  // The two original kits retain their original wheel spacing.
  if(name!=='Hunter' && name!=='Titan')assert(2*radius<2*half/5);
  const axle=.54+(radius-.335);
  assert(Math.abs((axle-radius)-(.54-.43-m.shoe.min[1]))<.0001);
  assert(Math.abs(.54-.43-m.shoe.max[1]-.0625)<.0001);
  assert(Math.abs(pitch-(m.shoe.max[2]-m.shoe.min[2]))<.016);
  assert(m.wheel.max[0]<m.shoe.max[0]);
  const row=clearance.filter(pair=>pair.body===name);
  assert.deepEqual(row.map(p=>p.weapon).sort(),rules.weapons.map(w=>w.name).sort());
  assert(row.every(p=>p.degrees>0 && p.degrees<=12));
 });
}

for(const {name} of rules.weapons){
 test(name+' barrel count, flash origin and turret bearing',()=>{
  const data=prefab(name);
  const source=({Twins:'Hunter',Smoky:'Titan'})[name]||name;
  const m=readMeshes(source);
  const count=name==='Smoky'?1:data.match(/m_Name: Cannon barrel/g).length;
  assert.equal(m.barrels??(name==='Twins'?2:1),count);
  assert(m.tower.min[1]>=-.001 && m.tower.min[1]<.015);
  assert(m.hatch && m.gun.min[2]<1);
  const anchor=data.match(/m_Name: muzzle_point\n[\s\S]*?m_LocalPosition: \{x: 0, y: [^,]+, z: ([\d.]+)/);
  const tip=anchor?Number(anchor[1]):({Twins:2.89,Firebird:2.19,Railgun:3.69,'M65 Vulcan':2.89})[name];
  assert(Math.abs(m.gun.max[2]-tip)<.03);
  if(m.tip)assert(Math.abs(m.tip-tip)<.001);
 });
}
