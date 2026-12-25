'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../Assets/TankiIntegration/Runtime/Resources');
const mask=fs.readFileSync(path.join(root,'ZoneWeather.bytes'));
const size=512;
function at(x,y,c){return mask[4*(x+y*size)+c]}
test('Zone weather is linear RGBA32 with sparse fractures and separate directional runoff',()=>{
 assert.equal(mask.length,size*size*4);
 let cracks=0,dx=0,dy=0;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  if(at(x,y,2)>128)cracks++;
  dx+=Math.abs(at(x,y,3)-at((x+1)%size,y,3));
  dy+=Math.abs(at(x,y,3)-at(x,(y+1)%size,3));
 }
 assert(cracks>size*size*.003 && cracks<size*size*.12);
 assert(dx>dy*2,'Runoff must be elongated vertically');
});
test('Repeated weather tile has no systematic colour step along either boundary',()=>{
 for(let c=0;c<4;c++)for(const vertical of [false,true]){
  let sum=0,edge=0;
  for(let i=0;i<size;i++){
   const sample=k=>vertical?at(i,k,c):at(k,i,c);
   edge+=Math.abs(sample(0)-sample(size-1));
   for(let j=1;j<size;j++)sum+=Math.abs(sample(j)-sample(j-1));
  }
  assert(sum>0);
  assert(edge<3*sum/(size-1),'Unexpected step on channel '+c);
 }
});
