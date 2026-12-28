'use strict';
// Local, licensed runner. Never publish a partially built client.
const {spawnSync,execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const editor=process.env.UNITY_EDITOR||'/workspace/Unity/2021.3.21f1/unity';
const target=path.resolve(process.argv[2]||'Builds/verified-'+Date.now());
if(fs.existsSync(target))throw Error('Choose a new release directory');
const folders=['Assets','Packages','ProjectSettings','network','scripts','tests','tools/vanguard'];
const sources=[...folders,'LICENSE','THIRD_PARTY_NOTICES.md','package.json','package-lock.json',
 'serve-webgl.cjs','fix-webgl-audio.cjs','pack-webgl.cjs','size-webgl.cjs','publish-webgl.cjs'];
for(const src of folders){
 const relative=path.relative(path.resolve(src),target);
 if(relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative))throw Error('Release directory overlaps sources');
}
function run(cmd,args,cwd=process.cwd()){
 const p=spawnSync(cmd,args,{cwd,stdio:'inherit'});
 if(p.error||p.status!==0)throw p.error||Error(cmd+' failed, exit '+p.status);
}
run('git',['lfs','fsck','--objects','HEAD']);
// Identify the inputs before staging. A checkout can move during a long Unity build.
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const revision=git('status','--porcelain','--',...sources)?'uncommitted':git('rev-parse','HEAD');
const version=spawnSync(editor,['-version'],{encoding:'utf8'});
if(version.status!==0||!version.stdout.includes('2021.3.21f1'))throw Error('Set UNITY_EDITOR to Unity 2021.3.21f1');
fs.mkdirSync(target,{recursive:true});
for(const src of sources){
 fs.cpSync(src,path.join(target,src),{recursive:true,filter:f=>!f.split(path.sep).includes('node_modules')});
}
run(editor,['-batchmode','-nographics','-quit','-buildTarget','WebGL','-projectPath',target,
 '-executeMethod','TankiIntegration.Editor.ModeValidation.Build','-logFile',path.join(target,'build.log')],target);
if(!fs.readFileSync(path.join(target,'build.log'),'utf8').includes('TANKI_WEBGL_BUILD_OK'))throw Error('Build not confirmed');
const report=require('./verify-player.cjs')(target);
const npm=process.platform==='win32'?'npm.cmd':'npm';
run(npm,['ci','--ignore-scripts'],target);
run(npm,['ci','--ignore-scripts','--prefix','network'],target);
for(const file of ['pack-webgl.cjs','publish-webgl.cjs'])run(process.execPath,[file],target);
run(process.execPath,['scripts/spawns.cjs','--export'],target);
for(const check of ['scripts/check-supplies.cjs','scripts/check-frontiers.cjs','tests/browser/game.cjs'])run(process.execPath,[check],target);
fs.writeFileSync(path.join(target,'VERIFIED.txt'),[
 'Steel Warden WebGL · Unity 2021.3.21f1',
 'Source commit '+revision,
 'Unity errors '+report.errors+' · warnings '+report.warnings+' · bytes '+report.bytes,
 'Build and game smoke tests completed '+new Date().toISOString(),''
].join('\n'));
console.log('Verified local release',target);
