'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createAdmin}=require('../network/admin.cjs');

function setup(t){
 const root=fs.realpathSync(os.tmpdir());
 const directory=fs.mkdtempSync(path.join(root,'warden-career-'));
 t.after(()=>{
  if(path.dirname(fs.realpathSync(directory))===root && path.basename(directory).startsWith('warden-career-'))
   fs.rmSync(directory,{recursive:true,force:true});
 });
 const file=path.join(directory,'players.json');
 fs.writeFileSync(file,JSON.stringify({events:[],players:['a','b'].map(id=>({id,name:id,username:id,revision:1,balance:100}))}));
 const control=createAdmin({directory,paints:{}});
 const load=()=>JSON.parse(fs.readFileSync(file,'utf8')).players;
 return {control,load};
}
function pilot(id,team){return {accountId:id,kills:2,deaths:1,activeSeconds:90,team};}
test('Solo history counts a defeat, ignores a short round, pays each victory once',t=>{
 const {control,load}=setup(t);
 const round=(victory,time)=>({id:'test',finished:true,solo:0,difficulty:1,victory,players:new Map([[1,{...pilot('a',0),activeSeconds:time}]])});
 control.settle(round(true,10));assert.equal(load()[0].career,undefined);
 control.settle(round(false,42));assert.equal(load()[0].balance,100);
 const win=round(true,50);control.settle(win);control.settle(win);
 const [a,b]=load();
 assert.deepEqual(a.career,{battles:2,wins:1,kills:4,deaths:2});
 assert.equal(a.balance,250);assert.equal(b.career,undefined);
});
test('Two account histories use team scores, skip training and private matches',t=>{
 const {control,load}=setup(t);
 const room={id:'match',teamBattle:true,scores:[2,5],elapsed:181,finished:true,players:new Map([[1,pilot('a',0)],[2,pilot('b',1)]])};
 control.settle({...room,practice:true});control.settle({...room,closed:true});
 assert.equal(load()[0].career,undefined);
 control.settle(room);control.settle(room);
 const [a,b]=load();
 assert.deepEqual(a.career,{battles:1,wins:0,kills:2,deaths:1});
 assert.deepEqual(b.career,{battles:1,wins:1,kills:2,deaths:1});
});
