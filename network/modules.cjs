'use strict';
const count=17;
const groups=[[0,7,8,10,12,13],[0,7,8,10,12,13],[1,2,3,4,5,6,9,11,14],[1,2,3,4,5,6,9,11,14],[15],[16]];
function initialize(p){
 if(!p.modules)p.modules={levels:Array(count).fill(1),blueprints:Array(count).fill(0),slots:[0,7,3,5,15,16]};
 const m=p.modules;
 for(const key of ['levels','blueprints'])if(!Array.isArray(m[key]))m[key]=[];
 for(let i=0;i<count;i++){m.levels[i]=Number.isInteger(m.levels[i])?Math.max(1,Math.min(5,m.levels[i])):1;m.blueprints[i]=Number.isInteger(m.blueprints[i])?Math.max(0,m.blueprints[i]):0;}
 if(!Array.isArray(m.slots)||m.slots.length!==6)m.slots=[0,7,3,5,15,16];
}
function transact(p,category,item){
 initialize(p);const m=p.modules;
 if(category==='module-equip'){
  const [slot,id]=String(item).split(':').map(Number);
  if(!Number.isInteger(slot)||!Number.isInteger(id)||!groups[slot]?.includes(id))throw Error('Несовместимый слот модуля');
  if(m.slots.some((value,index)=>value===id&&index!==slot))throw Error('Модуль уже установлен');m.slots[slot]=id;
 }else if(category==='module-upgrade'){
  const id=Number(item);if(!Number.isInteger(id)||id<0||id>=count)throw Error('Неизвестный модуль');
  const level=m.levels[id];if(level>=5)throw Error('Максимальный уровень');
  if(m.blueprints[id]<level*10||p.balance<level*150)throw Error('Недостаточно чертежей или кристаллов');
  m.blueprints[id]-=level*10;p.balance-=level*150;m.levels[id]++;
 }else if(category==='module-blueprints'){
  const id=Number(item);if(!Number.isInteger(id)||id<0||id>=count)throw Error('Неизвестный модуль');
  if(p.balance<100)throw Error('Недостаточно кристаллов');p.balance-=100;m.blueprints[id]+=5;
 }else return false;
 p.revision++;return true;
}
module.exports={initialize,transact,groups};
