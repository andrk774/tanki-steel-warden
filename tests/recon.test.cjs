'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs'),path=require('node:path');
const {layout}=require('../network/atlas.cjs');
const asset=name=>fs.readFileSync(path.join(__dirname,'../Assets',name),'utf8');
const lobby=asset('WebGLTemplates/TankiGarage/lobby.js');

test('Recon matches all server layouts and marks rugby and siege at the origin',()=>{
 const atlas=JSON.parse(lobby.match(/const atlasLayouts=(.*);/)[1]);
 const titan=JSON.parse(lobby.match(/const titanLayouts=([^;]+);/)[1].replace('atlasLayouts[7]',JSON.stringify(atlas[7])));
 const src=lobby.slice(lobby.indexOf('function plan26('),lobby.indexOf('  for(let n=1;n<=7;n++){',lobby.indexOf('function plan26(')));
 const draw=new Function('el','atlasLayouts','titanLayouts','accents','terrainColors','titanName','atlasLabel',src+'\nreturn plan26;');
 const arcs=[],covers=[];
 const pen={};
 for(const name of ['scale','translate','fillRect','strokeRect','beginPath','moveTo','lineTo','stroke','fill','arc','save','restore','fillText','rect','clip']){
  pen[name]=(...args)=>{
   for(const p of args.slice(name==='fillText'?1:0))assert.ok(Number.isFinite(p),name);
   if(name==='arc')arcs.push(args.slice(0,3));
   if(name==='rect')covers.push(args);
  };
 }
 const el=()=>({setAttribute(key,value){this[key]=value;},getContext(){return pen;}});
 const plan=draw(el,atlas,titan,[],[],()=> 'Titans',()=> 'CTF');
 let tilesSeen=0,variants=0;
 for(let n=1;n<=8;n++)for(let zone=0;zone<(n===8?4:1);zone++){
  const tiles=n===8?titan[zone]:atlas[n-1];
  assert.deepEqual(tiles,layout(n,zone).tiles);
  tilesSeen+=tiles.length;
  for(let mode=0;mode<(n===8?4:1);mode++)for(const scale of [1,2]){
   arcs.length=covers.length=0;
   const canvas=plan(n,zone,mode,scale);
   assert.equal(canvas.width,320*scale);
   assert.equal(canvas.height,240*scale);
   assert.ok(canvas['aria-label']);
   const markers=arcs.filter(([x,z])=>z===0);
   const expected=[[-46,0,4],[46,0,4]];
   if(mode===1||mode===2)expected.push([0,0,mode===1?4:8]);
   assert.deepEqual(markers,expected);
   const solids=mode===2&&scale>1?tiles.filter(t=>[1,2,8].includes(t[4])):[];
   assert.deepEqual(covers,solids.map(([x,z,w,d])=>[x-w/2,z-d/2,w,d]));
   variants++;
  }
 }
 assert.equal(tilesSeen,336);assert.equal(variants,46);
});
test('Weekly recommendations rotate on Monday UTC and cover all 16 pairings',()=>{
 const week=new Function(lobby.slice(lobby.indexOf('function weeklyOperation('),lobby.indexOf('  const scoutBar='))+'\nreturn weeklyOperation;')();
 const start=Date.UTC(2024,0,1),period=7*86400000,seen=new Set();
 for(let i=0;i<16;i++){
  const t=start+i*period,op=week(t);
  assert.deepEqual(week(t+period-1),op);
  assert.equal(op.sector,i%4);
  assert.ok(op.sport>=0&&op.sport<=3);
  seen.add(op.sector*4+op.sport);
 }
 assert.equal(seen.size,16);assert.deepEqual(week(start),week(start+16*period));
});
test('Terrain transitions use existing samples and preserve both endpoints',()=>{
 const code=asset('TankiIntegration/Shaders/Verge.cginc');
 assert.doesNotMatch(code,/tex2D|sampler|_Time/);
 assert.match(code,/coverage \+ coverage \* \(1 - coverage\) \* relief/);
 for(const relief of [-.75,0,.75]){
  let last=-1;
  for(let i=0;i<=256;i++){
   const a=i/256,value=a+a*(1-a)*relief;
   assert.ok(value>last&&value>=0&&value<=1);last=value;
   if(i===0||i===256)assert.equal(value,a);
  }
 }
});
