"use strict";
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {attachArena,allowedHost}=require('./network/arena.cjs');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.wasm':'application/wasm','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.gif':'image/gif','.mp4':'video/mp4','.ico':'image/x-icon','.json':'application/json'};
function encodingQuality(header,name){const items=String(header||'').toLowerCase().split(',').map(v=>v.trim().split(';')),found=items.find(v=>v[0]===name)||items.find(v=>v[0]==='*');if(!found)return name==='identity'?1:0;const q=found.slice(1).map(v=>v.trim()).find(v=>v.startsWith('q='));return q?Math.max(0,Math.min(1,Number(q.slice(2))||0)):1;}
function createServer(options={}){
 const publicOrigin=options.publicOrigin||process.env.TANKI_PUBLIC_ORIGIN;
 if(publicOrigin&&(!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/.test(publicOrigin)))throw Error('TANKI_PUBLIC_ORIGIN must be an HTTPS origin without a path');
 const root=fs.realpathSync(options.root||path.join(__dirname,'Builds/WebGL'));
 const control=require('./network/admin.cjs').createAdmin({...options.admin,publicOrigin});
 const server=http.createServer(async(req,res)=>{
  const end=(code,text='')=>{res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8'});res.end(text);};
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  if(!(publicOrigin?req.headers.host===new URL(publicOrigin).host:allowedHost(req.headers.host,server.address()?.port))){end(403);return;}
  if(publicOrigin&&req.url.split('?')[0].startsWith('/admin')){end(404);return;}
  if(await control.handle(req,res,server.arena))return;
  if(req.method!=='GET'&&req.method!=='HEAD'){res.setHeader('Allow','GET, HEAD');end(405);return;}
  if(req.url==='/operations/today'){
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
   res.end(JSON.stringify(require('./network/solo.cjs').contractAt()));return;
  }
  let file;
  try{
   // Reject Windows alternate streams and backslashes before URL normalization.
   const raw=decodeURIComponent(req.url.split('?')[0]);if(!raw.startsWith('/')||/[\\:\x00-\x1f]/.test(raw)||raw.split('/').includes('..'))throw Error();
   file=path.resolve(root,'.'+(raw==='/'?'/index.html':raw));if(!file.startsWith(root+path.sep))throw Error();
  }catch{end(400);return;}
  try{
   file=await fs.promises.realpath(file);if(!file.startsWith(root+path.sep)){end(403);return;}
   const stat=await fs.promises.stat(file);if(!stat.isFile()){end(404);return;}
   let selected=file,selectedStat=stat,encoding='identity';
   const choices=['br','gzip'].sort((a,b)=>encodingQuality(req.headers['accept-encoding'],b)-encodingQuality(req.headers['accept-encoding'],a));
   for(const candidate of choices){if(encodingQuality(req.headers['accept-encoding'],candidate)<=0)continue;try{const compressed=await fs.promises.realpath(file+(candidate==='br'?'.br':'.gz'));if(!compressed.startsWith(root+path.sep))continue;const s=await fs.promises.stat(compressed);if(s.isFile()&&s.mtimeMs>=stat.mtimeMs){selected=compressed;selectedStat=s;encoding=candidate;break;}}catch{}}
   if(encoding==='identity'&&encodingQuality(req.headers['accept-encoding'],'identity')<=0){end(406);return;}
   const etag='"'+selectedStat.size.toString(16)+'-'+Math.floor(selectedStat.mtimeMs).toString(16)+'-'+encoding+'"';
   const immutable=/^release-[a-f0-9]+[\\/]/.test(path.relative(root,file));
   const headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':immutable?'public, max-age=31536000, immutable':'no-cache','Vary':'Accept-Encoding',ETag:etag};
   if(encoding!=='identity')headers['Content-Encoding']=encoding;
   if((req.headers['if-none-match']||'').split(/,\s*/).includes(etag)){res.writeHead(304,headers);res.end();return;}
   headers['Content-Length']=selectedStat.size;res.writeHead(200,headers);if(req.method==='HEAD'){res.end();return;}
   const stream=fs.createReadStream(selected);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
  }catch{if(!res.headersSent)end(404,'Not found');else res.destroy();}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=40;
 server.once('close',control.close);
 try{if(options.arena!==false)server.arena=attachArena(server,{...(options.arena||{}),publicOrigin,authenticate:control.authenticate,settle:control.settle,collectDrop:control.collectDrop});}catch(e){control.close();throw e;}
 // Separate loopback-only admin listener shares the same in-memory store.
 if(publicOrigin){
  server.adminServer=http.createServer(async(req,res)=>{
   const port=server.adminServer.address()?.port;
   if(!allowedHost(req.headers.host,port)||!['/admin','/admin/','/admin/app.js','/admin/support.js','/admin/api'].includes(req.url.split('?')[0])||(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)){res.writeHead(403);res.end();return;}
   // Origin was checked against this private listener, not the public game origin.
   delete req.headers.origin;res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');await control.handle(req,res,server.arena);
  });
  server.adminServer.requestTimeout=15000;server.adminServer.headersTimeout=10000;
  server.on('close',()=>{if(server.adminServer.listening)server.adminServer.close();});
 }
 return server;
}
if(require.main===module){const server=createServer();server.on('error',e=>{console.error(e.message);process.exitCode=1;});server.listen(8090,'127.0.0.1',()=>console.log('Tanki Unity: http://127.0.0.1:8090/'));if(server.adminServer)server.adminServer.listen(8091,'127.0.0.1');}
module.exports={createServer,encodingQuality};
