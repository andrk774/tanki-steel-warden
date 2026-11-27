// Checks the prepared Git index without printing possible secret contents.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
const files=cp.execFileSync('git',['ls-files','-z'],{cwd:root,maxBuffer:20*1024*1024}).toString().split('\0').filter(Boolean);
if(!files.length)throw Error('Stage repository files before running this check.');
const failures=[];let bytes=0;
for(const file of files){
 if(/(^|\/)(Library|Builds?|Logs|UserSettings|node_modules|ReferenceSources|backups)(\/|$)/i.test(file)||/(^|\/)(admin-password\.txt|players\.json(?:\..*)?|\.env(?:\..*)?)$/i.test(file)&&!file.endsWith('.env.example'))failures.push('Private/generated path: '+file);
 const full=path.join(root,file),size=fs.statSync(full).size;bytes+=size;
 if(size>90*1024*1024){const attr=cp.execFileSync('git',['check-attr','filter','--',file],{cwd:root}).toString();if(!attr.trim().endsWith(': lfs'))failures.push('Large file without LFS: '+file);}
 if(size<2000000&&/\.(cjs|js|cs|json|txt|md|yml|yaml|config|xml)$/.test(file)){
  const value=fs.readFileSync(full,'utf8');
  if(/-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,}|AKIA[0-9A-Z]{16}|sk-proj-[A-Za-z0-9_-]{30,}/.test(value))failures.push('Potential credential: '+file);
 }
}
console.log(JSON.stringify({files:files.length,workingTreeMiB:Math.round(bytes/1048576),failures},null,2));
if(failures.length)process.exitCode=1;
