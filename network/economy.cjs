'use strict';
const series=require('./equipment-series.cjs');
const hulls=['Wasp','Hornet','Hunter','Viking','Dictator','Titan','Mammoth',...series.hulls];
const guns=['Smoky','Twins','Railgun','Firebird','M65 Vulcan',...series.guns];
const prices={Wasp:0,Smoky:0,Hunter:150,Firebird:150,Twins:200,Titan:250,Hornet:250,'M65 Vulcan':250,Dictator:300,Viking:350,Railgun:350,Mammoth:450};
for(const id of [...series.hulls,...series.guns])prices[id]=500;
function initialize(p){
 if(!p.containers||typeof p.containers!=='object'||Array.isArray(p.containers))p.containers={};
 if(!Number.isSafeInteger(p.containers.paint)||p.containers.paint<0)p.containers.paint=0;
 require('./modules.cjs').initialize(p);
 if(!p.inventory){p.inventory=['Wasp','Smoky'];p.upgrades=[];p.loadout={hull:'Wasp',gun:'Smoky',paint:''};}
 // Existing server balances are retained, but client-side migration is closed.
 p.importPending=false;
 if(!Number.isSafeInteger(p.tankcoins)||p.tankcoins<0)p.tankcoins=0;
 if(!Number.isSafeInteger(p.premiumUntil))p.premiumUntil=0;
 if(!Array.isArray(p.cosmetics))p.cosmetics=[];
}
function transact(p,m,paints){
 initialize(p);if(m.revision!==p.revision)throw Error('Профиль изменился. Повторите действие.');
 const category=m.category,item=m.item;
 if(require('./modules.cjs').transact(p,category,item))return;
 if(category==='container'){
  if(item!=='paint')throw Error('Неизвестный контейнер');
  const names=Object.keys(paints);if(!names.length)throw Error('Каталог недоступен');
  const free=p.containers.paint>0;
  if(!free&&p.balance<150)throw Error('Недостаточно кристаллов');
  const reward=require('./cosmetics.cjs').pick(paints),key='paint:'+reward;
  const duplicate=p.inventory.includes(key);if(free)p.containers.paint--;else p.balance-=150;
  if(duplicate)p.balance+=50;else p.inventory.push(key);
  p.lastContainer={paint:reward,duplicate,compensation:duplicate?50:0,source:free?'inventory':'purchase'};p.revision++;return;
 }

 if(category==='premium'||category==='cosmetic'){
  const cost=category==='premium'&&item==='7days'?100:category==='cosmetic'&&item==='gold-name'?50:null;
  if(cost===null)throw Error('Неизвестный товар');
  if(category==='cosmetic'&&p.cosmetics.includes(item))throw Error('Уже приобретено');
  if(p.tankcoins<cost)throw Error('Недостаточно танкоинов');
  p.tankcoins-=cost;
  if(category==='premium')p.premiumUntil=Math.max(Date.now(),p.premiumUntil)+7*86400000;
  else p.cosmetics.push(item);
  p.revision++;return;
 }

 if(!['hull','gun','paint','upgrade'].includes(category)||typeof item!=='string')throw Error('Неверная комплектация');
 if(category==='upgrade'){
  if(!hulls.includes(item)&&!guns.includes(item)||!p.inventory.includes(item))throw Error('Техника не приобретена');
  let u=p.upgrades.find(u=>u.part===item),level=u?.level||0;if(level>=3)throw Error('Максимальный уровень');
  const cost=150*(level+1);if(p.balance<cost)throw Error('Недостаточно кристаллов');
  p.balance-=cost;if(u)u.level++;else p.upgrades.push({part:item,level:1});
 }else{
  const valid=category==='hull'?hulls.includes(item):category==='gun'?guns.includes(item):item===''||Object.hasOwn(paints,item);
  if(!valid)throw Error('Неизвестная деталь');
  const key=category==='paint'?'paint:'+item:item;
  if(item!==''&&!p.inventory.includes(key)){
   const price=category==='paint'?paints[item]:prices[item];
   if(!Number.isInteger(price)||price<0||p.balance<price)throw Error('Недостаточно кристаллов');
   p.balance-=price;p.inventory.push(key);
  }
  p.loadout[category]=item;
 }
 p.revision++;
}
module.exports={initialize,transact,hulls,guns};
