'use strict';
const {WebSocket}=require('../../network/node_modules/ws');
async function client(f,cookie,join){
  const ws=new WebSocket(f.url.replace('http','ws')+'/arena',{headers:{Cookie:cookie,Origin:f.url}});
  const packets=[],waiters=[];let closed=false;
  ws.on('message',data=>{const p=JSON.parse(data);packets.push(p);if(packets.length>100)packets.shift();for(const w of [...waiters])if(w.predicate(p)){clearTimeout(w.timer);waiters.splice(waiters.indexOf(w),1);w.resolve(p);}});
  ws.on('close',()=>{closed=true;});ws.on('error',()=>{});
  await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  function send(message){ws.send(JSON.stringify(message));}
  const wait=(predicate,timeout=5000)=>{
    const p=packets.find(predicate);if(p)return Promise.resolve(p);
    return new Promise((resolve,reject)=>{const w={predicate,resolve,timer:setTimeout(()=>{waiters.splice(waiters.indexOf(w),1);reject(Error('Packet timeout; closed='+closed));},timeout)};waiters.push(w);});
  };
  send({type:'join',protocol:2,hull:'Wasp',gun:'Smoky',map:'SandboxBattle',room:'test',...join});
  return {ws,send,wait,packets,async close(){if(closed)return;await new Promise(resolve=>{ws.once('close',resolve);ws.close(1000);});}};
}
module.exports={client};
