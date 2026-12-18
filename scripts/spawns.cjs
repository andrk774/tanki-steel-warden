'use strict';
// Unity 2021.3 NavMesh data, tile format 16. For source checks without an exported server build.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {geometry}=require('../network/geometry.cjs');
function source(name){
 const scene=fs.readFileSync('Assets/Scenes/'+name+'.unity','utf8');
 const file='Assets/TankiIntegration/Generated/Arenas/'+name+' open navigation.asset';
 const guid=fs.readFileSync(file+'.meta','utf8').match(/guid: (\w+)/)[1];
 assert(scene.includes('navigation: {fileID: 23800000, guid: '+guid));
 const rows=scene.match(/spawnPoints:\s*\n((?:\s*- \{x: [^\n]+\n)+)/)[1];
 const spawns=[...rows.matchAll(/x: ([^,]+), y: ([^,]+), z: ([^}]+)/g)].map(([,x,y,z])=>({x:+x,y:+y,z:+z}));
 const b=fs.readFileSync(file),nav=[];
 for(let i=b.indexOf('VAND');i>=0;i=b.indexOf('VAND',i+b.readUInt32LE(i-4))){
  assert.equal(b.readUInt32LE(i+4),16);
  const count=b.readUInt32LE(i+20),v=i+72,poly=v+12*b.readUInt32LE(i+24);
  const detail=poly+32*count,extra=detail+count*12,faces=extra+b.readUInt32LE(i+32)*12;
  for(let n=0;n<count;n++){
   const p=poly+n*32,d=detail+n*12,size=b[p+28];
   const start=faces+8*b.readUInt32LE(d+4),base=extra+12*b.readUInt32LE(d);
   for(let t=0;t<b.readUInt16LE(d+10);t++){
    for(let k=0;k<3;k++){
     const a=b.readUInt16LE(start+8*t+2*k);
     assert(a<size+b.readUInt16LE(d+8));
     const offset=a<size?v+12*b.readUInt16LE(p+2*a):base+12*(a-size);
     nav.push(b.readFloatLE(offset),b.readFloatLE(offset+4),b.readFloatLE(offset+8));
    }
   }
  }
 }
 assert(nav.length&&spawns.length);
 return {spawns,nav};
}
function check(name,data){
 const map=geometry(data);
 for(const p of data.spawns){
  const y=map.floor(p.x,p.z,p.y);
  assert(y!==null&&Math.abs(y-p.y)<.8,JSON.stringify(p));
  const exits=Array.from({length:16},(_,i)=>{
   const angle=i*Math.PI/8;
   let tank={...p};
   for(let step=0;step<16;step++)tank=map.move(tank,.5*Math.cos(angle),.5*Math.sin(angle));
   return Math.hypot(tank.x-p.x,tank.z-p.z);
  });
  assert(Math.max(...exits)>6,'No exit '+JSON.stringify(p));
 }
 console.log(name,data.spawns.length,'spawn exits OK;',data.nav.length/9,'triangles');
}
if(require.main===module)for(const name of ['SandboxBattle','FoundryBattle','QuarryBattle']){
 check(name,process.argv.includes('--export')?JSON.parse(fs.readFileSync('Builds/arena-'+name+'.json')):source(name));
}
module.exports={source,check};
