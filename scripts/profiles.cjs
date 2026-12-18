'use strict';
const {openStore,exportData,recover,verified}=require('../network/storage.cjs');
const [op,src,dst]=process.argv.slice(2);
if(op==='verify'&&src)console.log('Profiles:',verified(src).players.length);
else if(op==='restore'&&src&&dst)console.log('Restored:',recover(src,dst));
else if(op==='export'&&src&&dst&&require('node:fs').existsSync(src)){
 const store=openStore(src);
 try{exportData(store.db,dst);console.log('Exported:',verified(dst).players.length);}finally{store.close();}
}else throw Error('profiles.cjs export DIR FILE | verify FILE | restore FILE NEW_DIR');
