const fs=require('fs'),path=require('path'),crypto=require('crypto');
function backups(directory){
 const folder=path.join(directory,'backups');fs.mkdirSync(folder,{recursive:true,mode:0o700});
 const names=()=>fs.readdirSync(folder).filter(n=>/^backup-\d{13}-[a-f0-9]{8}\.json$/.test(n)).sort().reverse();
 return {
  list:()=>names().map(id=>({id,bytes:fs.statSync(path.join(folder,id)).size})),
  create:db=>{const id='backup-'+Date.now()+'-'+crypto.randomBytes(4).toString('hex')+'.json';fs.writeFileSync(path.join(folder,id),JSON.stringify(db),{flag:'wx',mode:0o600});for(const old of names().slice(10))fs.unlinkSync(path.join(folder,old));return id;},
  read:id=>{if(!names().includes(id))throw Error('Backup not found');return JSON.parse(fs.readFileSync(path.join(folder,id),'utf8'));}
 };
}
module.exports=backups;
