'use strict';
// Unity 2021 estimates decoded length as 4x gzip bytes or 5x Brotli bytes.
// Use the actual build lengths for known immutable files, including responses
// where an intermediary transparently decompresses them.
const fs=require('node:fs'),path=require('node:path');
function sizeWebGL(root){
 for(const name of fs.readdirSync(root).filter(f=>f.endsWith('.loader.js'))){
  const loader=path.join(root,name),base=name.slice(0,-'.loader.js'.length);
  const input=fs.readFileSync(loader,'utf8');
  const sizes={};
  for(const suffix of ['.data','.wasm','.framework.js']){
   const sibling=base+suffix;
   if(fs.existsSync(path.join(root,sibling)))sizes[sibling]=fs.statSync(path.join(root,sibling)).size;
  }
  if(!sizes[base+'.data']||!sizes[base+'.wasm'])continue;
  const start='/*sw35size*/',end='/*end35size*/';
  const source=input.replace(/\/\*sw35size\*\/.*?\/\*end35size\*\//,'');
  const needle='l=function(e,t){if(!t)return 0;var t=e.headers.get("Content-Encoding")';
  if(!source.includes(needle))throw Error('Expected Unity 2021 download handler missing');
  const check=start+'var size='+JSON.stringify(sizes)+'[(e.url||"").split(/[?#]/,1)[0].split("/").pop()];if(typeof size==="number")return size;'+end;
  const result=source.replace(needle,'l=function(e,t){'+check+'if(!t)return 0;var t=e.headers.get("Content-Encoding")');
  if(input!==result)fs.writeFileSync(loader,result);
 }
}
module.exports=sizeWebGL;
if(require.main===module)sizeWebGL(process.argv[2]);
