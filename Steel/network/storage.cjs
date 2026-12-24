'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');

function migrate(data){
 if(!Array.isArray(data?.players)||!Array.isArray(data.events)||![undefined,1,2].includes(data.schemaVersion))
  throw Error('Unsupported player data');
 const ids=new Set();
 for(const p of data.players){
  if(!p?.id||ids.has(p.id))throw Error('Invalid or duplicate player');
  ids.add(p.id);
 }
 data.schemaVersion=2;
 data.settlements??={};
 return data;
}
function atomic(file,text){
 const tmp=file+'.tmp';
 fs.writeFileSync(tmp,text,{mode:0o600,flush:true});
 fs.renameSync(tmp,file);
}
// Preserve references held by active matches and parties on rollback.
function restore(target,source){
 const players=new Map(target.players.map(p=>[p.id,p]));
 for(const p of source.players){
  const old=players.get(p.id);
  if(!old)continue;
  for(const k of Object.keys(old))delete old[k];
  Object.assign(old,p);
 }
 for(const k of Object.keys(target))delete target[k];
 Object.assign(target,source);
 target.players=source.players.map(p=>players.get(p.id)||p);
}
function openStore(directory,mode){
 fs.mkdirSync(directory,{recursive:true,mode:0o700});
 const guard=new DatabaseSync(path.join(directory,'writer.lock.sqlite'));
 let sql;
 function close(){sql?.close();guard.close();}
 try{
  try{guard.exec('BEGIN IMMEDIATE');}catch{throw Error('Profile directory already in use');}
  const json=path.join(directory,'players.json'),file=path.join(directory,'players.sqlite');
  const sqlite=fs.existsSync(file)||mode==='sqlite';
  if(mode==='json'&&sqlite)throw Error('Existing SQLite database. Export to another directory first.');
  if(sqlite){
   sql=new DatabaseSync(file);
   sql.exec('PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS snapshots(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL)');
  }
  const stored=sql?.prepare('SELECT body FROM snapshots WHERE id=1').get();
  const db=migrate(stored?JSON.parse(stored.body):fs.existsSync(json)?JSON.parse(fs.readFileSync(json,'utf8')):{players:[],events:[]});
  let committed=JSON.stringify(db);
  function write(text){
   if(!sql)return atomic(json,text);
   sql.exec('BEGIN IMMEDIATE');
   try{
    sql.prepare('INSERT OR REPLACE INTO snapshots VALUES(1,?)').run(text);
    sql.exec('COMMIT');
   }catch(e){sql.exec('ROLLBACK');throw e;}
  }
  if(sql&&!stored)write(committed);
  return {db,close,mode:sqlite?'sqlite':'json',
   checkpoint(){committed=JSON.stringify(db);},
   save(){
    try{const next=JSON.stringify(db);write(next);committed=next;}
    catch(e){restore(db,JSON.parse(committed));throw Error('Could not persist profiles',{cause:e});}
   }
  };
 }catch(e){close();throw e;}
}
function exportData(db,file){
 const text=JSON.stringify(db);
 fs.writeFileSync(file,text,{flag:'wx',mode:0o600,flush:true});
 fs.writeFileSync(file+'.sha256',digest(text),{flag:'wx',mode:0o600});
}
function verified(file){
 const bytes=fs.readFileSync(file);
 if(digest(bytes)!==fs.readFileSync(file+'.sha256','utf8').trim())throw Error('Checksum mismatch');
 return migrate(JSON.parse(bytes));
}
function recover(file,directory){
 const db=verified(file);
 fs.mkdirSync(directory,{recursive:true,mode:0o700});
 if(fs.readdirSync(directory).length)throw Error('Restore target must be empty');
 fs.writeFileSync(path.join(directory,'players.json'),JSON.stringify(db),{flag:'wx',mode:0o600,flush:true});
 const test=openStore(directory);
 try{if(JSON.stringify(test.db)!==JSON.stringify(db))throw Error('Restore verification failed');return test.db.players.length;}
 finally{test.close();}
}
module.exports={openStore,migrate,exportData,verified,recover,digest};
