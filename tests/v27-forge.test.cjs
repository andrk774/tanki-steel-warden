'use strict';
const fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
const folder=path.join(__dirname,'../Assets/TankiIntegration/Runtime/Resources/Forge27');
const keys=Array.from({length:63},(_,i)=>i+1).flatMap(n=>[18,52].includes(n)?[n+'_0',n+'_1']:[n+'_0']);
test('All 63 exports, two extra moving parts and the Forge shader are included',()=>{
 assert.equal(fs.readdirSync(folder).filter(x=>x.endsWith('.bytes')).length,65);
 assert.ok(fs.existsSync(path.join(folder,'Finish27.shader')));
});
for(const key of keys)test('Forge '+key+' has three valid indexed meshes, normalized bounds, UVs and albedo',()=>{
 const b=fs.readFileSync(path.join(folder,'p'+key+'.bytes'));
 assert.equal(b.toString('ascii',0,4),'SW29');
 let p=8+b.readUInt32LE(4);
 assert.equal(b.readUInt16BE(8),0xffd8);assert.equal(b.readUInt16BE(p-2),0xffd9);
 let previous=Infinity;
 for(let lod=0;lod<3;lod++){
  const n=b.readInt32LE(p),indices=b.readInt32LE(p+4);p+=8;
  assert.ok(n>3&&n<65536&&indices>0&&indices%3===0&&indices<previous);
  previous=indices;
  const lo=[32767,32767,32767],hi=[-32767,-32767,-32767];
  for(let j=0;j<n;j++,p+=16){
   for(let k=0;k<3;k++){const a=b.readInt16LE(p+2*k);lo[k]=Math.min(a,lo[k]);hi[k]=Math.max(a,hi[k])}
   assert.ok(b.readInt16LE(p+12)>=0&&b.readInt16LE(p+14)>=0);
  }
  for(let k=0;k<3;k++)assert.ok(hi[k]-lo[k]>=32766);
  const base=p-16*n;
  let panel=0;
  for(let j=0;j<n;j++){const code=b[p++];assert.ok(code>=149||(code>=1&&code<=6));if(code<149)panel++;}
  assert.equal(panel>0,lod===0&&Number(key.split('_')[0])<=18);
  const xyz=(off,k)=>b.readInt16LE(base+16*b.readUInt16LE(off)+2*k);
  for(let j=0;j<indices;j+=3,p+=6){
   for(let k=0;k<6;k+=2)assert.ok(b.readUInt16LE(p+k)<n);
   const x=xyz(p,0),y=xyz(p,1),z=xyz(p,2);
   const a=xyz(p+2,0)-x,c=xyz(p+2,1)-y,d=xyz(p+2,2)-z;
   const e=xyz(p+4,0)-x,f=xyz(p+4,1)-y,g=xyz(p+4,2)-z;
   assert.ok(c*g!==d*f||d*e!==a*g||a*f!==c*e,'zero area at LOD '+lod+' triangle '+j/3);
  }
 }
 assert.equal(p,b.length);
});
