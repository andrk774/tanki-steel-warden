'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test');
const runtime=path.join(__dirname,'../Assets/TankiIntegration/Runtime/Resources');
const files=fs.readdirSync(runtime).filter(f=>/^Steel35(Cupola|Bore|Hull|Bogey)\d*\.bytes$/.test(f));
test('Steel35 mesh inventory',()=>assert.equal(files.length,25));
for(const base of files){
 test(base+': three complete meshes in distance order',()=>{
   const bytes=fs.readFileSync(path.join(runtime,base));
   let p=0,previous=Infinity;
   for(let lod=0;lod<3;lod++){
     const count=bytes.readInt32LE(p),indices=bytes.readInt32LE(p+4);p+=8;
     assert(count>=3&&count<65536&&indices>=3&&indices<=previous);
     previous=indices;assert.equal(indices%3,0);
     const points=[];
     for(let i=0;i<count;i++,p+=16){
       points.push([0,2,4].map(k=>bytes.readInt16LE(p+k)));
       const n=[6,8,10].map(k=>bytes.readInt16LE(p+k)/32767);
       assert(Math.abs(Math.hypot(...n)-1)<.0001);
     }
     for(let j=0;j<indices;j+=3,p+=6){
       const [a,b,c]=[0,2,4].map(k=>points[bytes.readUInt16LE(p+k)]);
       assert(a&&b&&c);
       const x=b.map((v,i)=>v-a[i]),y=c.map((v,i)=>v-a[i]);
       assert(x.some((v,i)=>v*y[(i+1)%3]!==y[i]*x[(i+1)%3]),'quantization collapsed a triangle');
     }
     if(base.startsWith('Steel35Bore')){
       const tip=Math.max(...points.map(q=>q[2]))/8000;
       assert(Math.abs(tip-3.629)<.015,'socket at '+tip);
     }
   }
   assert(previous<bytes.readInt32LE(4));
   assert.equal(p,bytes.length);
 });
}
