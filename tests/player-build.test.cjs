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

test('The isolated release includes legal documents and model catalogue tools',()=>{
 const builder=fs.readFileSync(path.join(__dirname,'../scripts/build-game.cjs'),'utf8');
 for(const source of ['LICENSE','THIRD_PARTY_NOTICES.md','tools/vanguard']){
  assert.ok(builder.includes("'"+source+"'"),source);
 }
});

test('Pages binds version and hashes to the tested player, never to a stale release',t=>{
 const {spawnSync}=require('node:child_process');
 const {createHash}=require('node:crypto');
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'warden-manifest-'));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const source=path.resolve(__dirname,'..'),release='release-1234567890abcdef',revision='a'.repeat(40);
 const write=(name,content)=>{
  const full=path.join(temp,name);
  fs.mkdirSync(path.dirname(full),{recursive:true});
  fs.writeFileSync(full,content);
 };
 const copy=(name,dest=name)=>write(dest,fs.readFileSync(path.join(source,name)));
 for(const name of ['LICENSE','THIRD_PARTY_NOTICES.md','scripts/verify-player.cjs',
  'scripts/steel-pages/build.py','scripts/steel-pages/guest.js','scripts/steel-pages/profile.json'])copy(name);
 for(const name of ['auth.js','briefing.js','landing.js','lobby.js','lobby.css','pilot.js','pilot.css']){
  copy('Assets/WebGLTemplates/TankiGarage/'+name,'Builds/WebGL/'+name);
 }
 for(const name of ['arena.cjs','league38.cjs'])write('network/'+name,'module.exports={};');
 for(const name of ['rules','SandboxBattle','StationBattle'])write('Builds/arena-'+name+'.json','{}');
 write('VERIFIED.txt','Source commit '+revision+'\n');
 const stage='Builds/WebGLStaging',live='Builds/WebGL/'+release;
 const loader=release+'/Build/WebGLStaging.loader.js';
 const template=fs.readFileSync(path.join(source,'Assets/WebGLTemplates/TankiGarage/index.html'),'utf8');
 write('Builds/WebGL/index.html',template
  .replace('{{{ JSON.stringify(PRODUCT_VERSION) }}}','"39.0.1"')
  .replace('Build/{{{ LOADER_FILENAME }}}',loader)
  .replace('src="pilot.js"','src="pilot.js?v=39.0-cinema"'));
 write(stage+'/index.html','fixture');
 for(const dir of [stage,live]){
  for(const ext of ['data','framework.js','loader.js','wasm'])write(dir+'/Build/WebGLStaging.'+ext,'test '+ext);
 }
 const run=(name,env={})=>{
  const site=path.join(temp,name);
  fs.mkdirSync(site);
  const result=spawnSync(process.platform==='win32'?'python':'python3',['scripts/steel-pages/build.py',site],{
   cwd:temp,encoding:'utf8',env:{...process.env,WARDEN_SOURCE_COMMIT:'',...env}
  });
  if(result.status!==0)throw result.error||Error(result.stderr);
  return JSON.parse(fs.readFileSync(path.join(site,'version.json'),'utf8'));
 };
 assert.equal(run('unverified').unitySourceCommit,null);
 write('Builds/mode-validation.json',JSON.stringify({status:'PASS',checks:16}));
 write('Builds/build-result.json',JSON.stringify({result:'Failed',errors:1,bytes:27}));
 assert.throws(()=>run('failed'),/Unity WebGL build did not pass/);
 write('Builds/build-result.json',JSON.stringify({result:'Succeeded',errors:0,bytes:27}));
 const manifest=run('valid');
 assert.equal(manifest.release,release);assert.equal(manifest.version,'39.0.1');
 for(const key of ['sourceCommit','unitySourceCommit','webUiSourceCommit'])assert.equal(manifest[key],revision);
 const read=name=>fs.readFileSync(path.join(temp,'valid',name));
 const html=read('index.html').toString();
 const assets=Array.from(html.matchAll(/(?:href|src)="([^"]+\.(?:css|js)(?:\?[^"]*)?)"/g),m=>m[1]);
 assert.ok(assets.includes('guest.js?v=39.0.1')&&assets.includes('pilot.css?v=39.0.1'));
 for(const asset of assets)assert.ok(asset.endsWith('?v=39.0.1'),asset);
 assert.ok(html.includes("loader.src='"+loader+"'"));
 for(const [file,url] of [['landing.js','auth.js'],['auth.js','hangar.js'],['auth.js','hangar.css'],
  ['auth.js','lobby.js'],['lobby.js','lobby.css'],['lan-lobby.js','lobby.css'],['lan-landing.js','landing.css']]){
  assert.ok(read(file).toString().includes(url+'?v=39.0.1'),url);
 }
 for(const name of ['pilot.js','guest.js','index.html',loader]){
  assert.equal(manifest.sha256[name],createHash('sha256').update(read(name)).digest('hex'));
 }
 assert.throws(()=>run('wrong-source',{WARDEN_SOURCE_COMMIT:'f'.repeat(40)}),/conflicts with VERIFIED/);
 write(live+'/Build/WebGLStaging.wasm','stale');
 assert.throws(()=>run('stale'),/differs from verified Unity output/);
});
