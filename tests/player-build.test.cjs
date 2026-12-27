'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const verify=require('../scripts/verify-player.cjs');
test('The release gate blocks incomplete or failed Unity output before packing',t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'warden-verify-'));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const root=path.join(temp,'Builds'),stage=path.join(root,'WebGLStaging'),bin=path.join(stage,'Build');
 fs.mkdirSync(bin,{recursive:true});
 const write=(file,data)=>fs.writeFileSync(path.join(root,file),JSON.stringify(data));
 const report={result:'Succeeded',errors:0,warnings:2,bytes:5};
 write('mode-validation.json',{status:'PASS',checks:16});write('build-result.json',report);
 fs.writeFileSync(path.join(stage,'index.html'),'test');
 for(const ext of ['loader.js','framework.js','wasm','data'])fs.writeFileSync(path.join(bin,'test.'+ext),'test');
 assert.deepEqual(verify(temp),report);
 write('build-result.json',{...report,errors:1});assert.throws(()=>verify(temp),/errors=1/);
 write('build-result.json',report);
 fs.renameSync(path.join(bin,'test.wasm'),path.join(bin,'old.wasm'));
 assert.throws(()=>verify(temp),/Incomplete/);
 write('mode-validation.json',{status:'PASS',checks:15});
 assert.throws(()=>verify(temp),/checks incomplete/);
});
test('All local dependencies of WebGL packing are staged by the release tool',()=>{
 const builder=fs.readFileSync(path.join(__dirname,'../scripts/build-game.cjs'),'utf8');
 const packer=fs.readFileSync(path.join(__dirname,'../pack-webgl.cjs'),'utf8');
 for(const [,module] of packer.matchAll(/require\(['"]\.\/([^'"]+\.cjs)['"]\)/g)){
  assert.ok(builder.includes("'"+module+"'"),module);
 }
});
