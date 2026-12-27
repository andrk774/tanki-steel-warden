'use strict';
const fs=require('node:fs'),path=require('node:path');
module.exports=function verifyPlayer(project){
 const output=path.join(project,'Builds');
 const read=name=>JSON.parse(fs.readFileSync(path.join(output,name),'utf8').replace(/^\uFEFF/,''));
 const modes=read('mode-validation.json'),report=read('build-result.json');
 if(modes.status!=='PASS'||!Number.isInteger(modes.checks)||modes.checks<16)
  throw Error('Unity gameplay checks incomplete');
 if(report.result!=='Succeeded'||report.errors!==0||!(report.bytes>0))
  throw Error('Unity WebGL build did not pass, errors='+report.errors);
 const stage=path.join(output,'WebGLStaging'),build=path.join(stage,'Build');
 const present=name=>fs.existsSync(name)&&fs.statSync(name).isFile()&&fs.statSync(name).size>0;
 const valid=fs.readdirSync(build).some(name=>{
  if(!name.endsWith('.loader.js'))return false;
  const base=path.join(build,name.slice(0,-'.loader.js'.length));
  return ['.loader.js','.framework.js','.wasm','.data'].every(ext=>present(base+ext));
 });
 if(!valid||!present(path.join(stage,'index.html')))throw Error('Incomplete WebGL player');
 return report;
};
