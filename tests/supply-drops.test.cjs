const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const supply=require('../network/supply-drops.cjs'),{createAdmin}=require('../network/admin.cjs'),{geometry}=require('../network/geometry.cjs');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'tanki-supply-'));
fs.writeFileSync(path.join(directory,'players.json'),JSON.stringify({players:[{id:'p',balance:0,revision:0}],events:[]}));
const admin=createAdmin({directory,paints:{}}),data={nav:[-50,0,-50,50,0,-50,0,0,50]},map=geometry(data);
const p={id:'p',accountId:'p',hp:150,x:0,y:0,z:0,ws:{readyState:1},moduleSlots:[0,7,3,5],moduleReady:Array(17).fill(0)};
const room={id:'test',started:true,elapsed:10,players:new Map([['p',p]])};
supply.tick(room,data,map,admin.collectDrop);assert.equal(room.drops.length,1);assert(supply.packet(room)[0].falling);
let d=room.drops[0];p.x=d.x;p.z=d.z;supply.tick(room,data,map,admin.collectDrop);assert.equal(room.drops.length,1,'no pickup in air');
room.elapsed=d.land;p.hp=0;supply.tick(room,data,map,admin.collectDrop);assert.equal(room.drops.length,1,'dead cannot collect');
p.hp=150;p.disconnectedUntil=999;supply.tick(room,data,map,admin.collectDrop);assert.equal(room.drops.length,1,'disconnected cannot collect');delete p.disconnectedUntil;
supply.tick(room,data,map,admin.collectDrop);assert.equal(room.drops.length,0);assert.equal(admin.collectDrop(room,p,d),false,'removed crate cannot reward again');
for(let n=0;n<30;n++){
 room.elapsed=room.nextDrop;supply.tick(room,data,map,admin.collectDrop);assert.equal(room.drops.length,1);d=room.drops[0];
 p.x=d.x;p.z=d.z;room.elapsed=d.land;p.moduleReady[7]=room.elapsed+100;
 supply.tick(room,data,map,admin.collectDrop);assert.equal(room.drops.length,0);
 if(d.kind===1)assert.equal(p.moduleReady[7],room.elapsed);
}
const saved=JSON.parse(fs.readFileSync(path.join(directory,'players.json'))).players[0];assert.equal(saved.balance,275);assert.equal(saved.modules.blueprints.reduce((a,b)=>a+b,0),30);assert.equal(saved.revision,31);
room.finished=true;room.elapsed+=100;supply.tick(room,data,map,admin.collectDrop);assert.equal(room.drops.length,0);
// Two competing humans: exactly one claimant; geometry blocks through-wall pickup.
room.finished=false;room.nextDrop=Infinity;room.drops=[{id:'race',kind:0,amount:25,x:p.x,y:p.y,z:p.z,land:0,expires:9999}];room.players.set('q',{...p,id:'q',accountId:'q'});let claims=0;
supply.tick(room,data,{...map,cast:()=>({distance:0})},()=>{claims++;return true;});assert.equal(claims,1);
room.drops=[{id:'wall',kind:0,amount:25,x:p.x+2,y:p.y,z:p.z,land:0,expires:9999}];
supply.tick(room,data,{...map,cast:()=>({distance:0})},()=>{claims++;return true;});assert.equal(claims,1);assert.equal(room.drops.length,1);
console.log('PASS: landing, dead/disconnected, 31 unlimited pickups, persistent crystals/blueprints, recharge, duplicate, race, wall, finish');
