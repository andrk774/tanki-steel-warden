const fs=require('fs'),path=require('path'),crypto=require('crypto');
const base=path.join(__dirname,'Builds'),live=path.join(base,'WebGL');
const source=fs.existsSync(path.join(base,'WebGLStaging','index.html'))?path.join(base,'WebGLStaging'):live;
const build=path.join(source,'Build');
if(source!==live)for(const f of fs.readdirSync(build).filter(f=>f.endsWith(".framework.js"))){
 const file=path.join(build,f),raw=fs.readFileSync(file,"utf8"),fixed=require("./scripts/fix-web-audio.cjs")(raw);
 if(fixed!==raw)fs.writeFileSync(file,fixed);
}
const digest=crypto.createHash('sha256');for(const file of fs.readdirSync(build).filter(f=>/\.(wasm|data|js)$/.test(f)).sort())digest.update(fs.readFileSync(path.join(build,file)));
const name='release-'+digest.digest('hex').slice(0,16),destination=path.join(live,name);
fs.mkdirSync(live,{recursive:true});
if(!fs.existsSync(destination)){fs.mkdirSync(destination);fs.cpSync(build,path.join(destination,'Build'),{recursive:true});if(fs.existsSync(path.join(source,'StreamingAssets')))fs.cpSync(path.join(source,'StreamingAssets'),path.join(destination,'StreamingAssets'),{recursive:true});}
for(const f of fs.readdirSync(source)){if(f==='index.html'||!fs.statSync(path.join(source,f)).isFile())continue;if(source!==live)fs.copyFileSync(path.join(source,f),path.join(live,f));}
for(const dir of ['landing','avatars','media'])if(source!==live&&fs.existsSync(path.join(source,dir)))fs.cpSync(path.join(source,dir),path.join(live,dir),{recursive:true});
let html=fs.readFileSync(path.join(source,'index.html'),'utf8').replace(/(?:release-[a-f0-9]+\/)?Build\//g,name+'/Build/').replace(/streamingAssetsUrl:'[^']*'/g,"streamingAssetsUrl:'"+name+"/StreamingAssets'");
fs.writeFileSync(path.join(live,'index.html.next'),html);fs.renameSync(path.join(live,'index.html.next'),path.join(live,'index.html'));console.log('Published immutable WebGL bundle: '+name);
