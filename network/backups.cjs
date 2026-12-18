const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {digest,verified}=require('./storage.cjs');
function backups(directory){
 const folder=path.join(directory,'backups');fs.mkdirSync(folder,{recursive:true,mode:0o700});
 const names=()=>fs.readdirSync(folder).filter(n=>/^backup-\d{13}-[a-f0-9]{8}\.json$/.test(n)).sort().reverse();
 return {
  list:()=>names().map(id=>({id,bytes:fs.statSync(path.join(folder,id)).size})),
  create:db=>{
   const id='backup-'+Date.now()+'-'+crypto.randomBytes(4).toString('hex')+'.json';
   const file=path.join(folder,id);
   // A partially written archive must never appear in the restore list.
   fs.writeFileSync(file+'.tmp',JSON.stringify(db),{flag:'wx',mode:0o600,flush:true});
   fs.writeFileSync(file+'.sha256',digest(fs.readFileSync(file+'.tmp')),{mode:0o600,flag:'wx',flush:true});
   fs.renameSync(file+'.tmp',file);
   for(const old of names().filter(name=>name!==id).slice(9)){
    fs.unlinkSync(path.join(folder,old));
    fs.rmSync(path.join(folder,old+'.sha256'),{force:true});
   }
   return id;
  },
  read:id=>{if(!names().includes(id))throw Error('Backup not found');return verified(path.join(folder,id));}
 };
}
module.exports=backups;
