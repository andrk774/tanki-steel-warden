'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createServer } = require('../../serve-webgl.cjs');
const rules = require('../fixtures/arena-rules.json');
const map = { nav: [-150,0,-150,150,0,-150,150,0,150,-150,0,-150,150,0,150,-150,0,150], walls: [], spawns: Array.from({length:9}, (_,i) => ({x:(i%3-1)*40,y:0,z:(Math.floor(i/3)-1)*40})) };
async function fixture({web=false}={}) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'steel-warden-test-'));
  const root=path.join(directory,'web'); fs.mkdirSync(root);
  if(web) {
    fs.cpSync(path.join(__dirname,'../../Assets/WebGLTemplates/TankiGarage'),root,{recursive:true});
    const index=path.join(root,'index.html');
    fs.writeFileSync(index,fs.readFileSync(index,'utf8').replace(/\{\{\{ (?:DATA_FILENAME|FRAMEWORK_FILENAME|CODE_FILENAME|LOADER_FILENAME) \}\}\}/g,'fixture-unity.js').replace(/\{\{\{ JSON.stringify\([^)]+\) \}\}\}/g,'"test"'));
  } else fs.writeFileSync(path.join(root,'index.html'),'Fixture');
  const server=createServer({root,admin:{directory:path.join(directory,'accounts'),paints:{}},arena:{rules,maps:{SandboxBattle:map,FoundryBattle:map,QuarryBattle:map}}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  async function request(route,body,cookie) {
    const res=await fetch(url+route,{method:body===undefined?'GET':'POST',headers:{...(body!==undefined?{'Content-Type':'application/json',Origin:url}:{}),...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
    return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
  }
  return {server,url,request,directory,async close(){for(const ws of server.arena.wss.clients)ws.terminate();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));fs.rmSync(directory,{recursive:true,force:true});}};
}
module.exports={fixture,map,rules};
