'use strict';
// Draw the central 120 x 72 metres of each Unity navigation mesh, north (+Z) up.
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {source}=require('./spawns.cjs'),{geometry}=require('../network/geometry.cjs');
const points=require('../network/control-points.cjs');
const width=720,height=432,scale=6;
function int(x){const b=Buffer.alloc(4);b.writeUInt32BE(x);return b;}
function chunk(type,bytes){
 const data=Buffer.concat([Buffer.from(type),bytes]);
 return Buffer.concat([int(bytes.length),data,int(zlib.crc32(data))]);
}
function render(map){
 const pixels=Buffer.alloc((width*3+1)*height);
 const sample=(x,y)=>map.floor((x-width/2)/scale,(height/2-y)/scale,3);
 const rows=Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>sample(x,y)));
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const h=rows[y][x],up=rows[Math.max(0,y-2)][x],left=rows[y][Math.max(0,x-2)];
  const edge=h!==null&&(left===null||up===null);
  const contour=h!==null&&Math.floor(h)!==Math.floor(up);
  const grid=x%60===0||y%60===0;
  const v=(grid?12:0)+(contour?16:0)+Math.min(38,Math.max(-12,Math.round(h*9)));
  const rgb=edge?[139,210,195]:h===null?(grid?[24,44,52]:[10,24,32]):[31+v,74+v,80+v];
  pixels.set(rgb,y*(3*width+1)+1+x*3);
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([int(width),int(height),Buffer.from([8,2,0,0,0])])),
  chunk('IDAT',zlib.deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
for(const name of ['SandboxBattle','FoundryBattle','QuarryBattle']){
 const map=geometry(source(name)),sites=points.captureSites(map,name);
 assert(sites.every(Boolean),name+' missing capture site');
 for(const p of sites)assert(sites.every(q=>p===q||Math.hypot(q.x-p.x,q.z-p.z)>16));
 console.log(name,sites.map(p=>[p.x,p.z]));
 const path='Assets/WebGLTemplates/TankiGarage/media/'+name+'-terrain.png';
 const png=render(map);
 if(process.argv.includes('--check'))assert(fs.readFileSync(path).equals(png),name+' stale terrain');
 else fs.writeFileSync(path,png);
}
