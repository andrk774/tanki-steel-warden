'use strict';
// One human commander per operation. Bot decisions and objectives use simulation time.
const titles=['','Последний рубеж','Железный гигант','Красная зона','Ночная операция','Эвакуация'];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const center={x:0,y:0,z:0};
const sizes=[null,[4,3],[4,3],[6,6],[4,6],[4,4]];
function setup(r,ctx){
 const [base,exit]=ctx.bases;
 r.iron={base,exit,station:100,wave:1,progress:0,scan:0,radius:64,phase:1,control:[0,0],nextPulse:0,
  beacons:[base,exit]};
 r.countdown=4;
}
function size(r,side){
 if(!r.iron)return 10;
 return sizes[r.operation][side]+(r.operation===1&&side?r.iron.wave-1:0);
}
function equip(r,b,n){
 if(!n&&b.team===1&&r.operation===2)
  Object.assign(b,{id:'warden25',name:'ГРОМ • МК-V',hull:'Titan',gun:'Smoky',boss:true,scale:1.54,botDamage:1.18});
 if(n===1&&!b.team&&r.operation===5)
  Object.assign(b,{id:'medic25',name:'Ремонтный тягач',hull:'Titan',gun:'Smoky',medic:true});
}
function spawn(p){
 if(p.boss||p.medic){
  p.hp=p.maxHP=p.boss?2200:2100;
  p.maxSpeed=p.boss?5.2:4.3;p.mass=p.boss?5.7:3.6;
  p.shield=p.maxShield=p.medic?300:0;
 }
}
function finish(r,win){
 r.finished=true;r.projectiles.length=0;
 r.scores=win?[1,0]:[0,1];
}
function goal(r,b,players,seen,goal){
 const i=r.iron,ally=!b.team,hero=players.find(p=>!p.bot);
 if(!i)return goal;
 switch(r.operation){
  case 1:return ally&&seen&&dist(seen,i.base)<19?seen:i.base;
  case 2:{
   const boss=r.players.get('warden25');
   if(!boss)return goal;
   if(b.boss)return seen&&dist(seen,b)<13?b:seen||i.base;
   return ally?boss:dist(boss,b)>12?boss:seen||i.base;
  }
  case 3:return dist(b,center)>i.radius*.77?center:seen&&dist(seen,center)<i.radius?seen:center;
  case 4:return ally?(seen||i.beacons[i.scan]||i.exit):seen||i.beacons[i.scan]||i.exit;
  case 5:{
   const truck=r.players.get('medic25');
   if(!truck)return goal;
   if(b.medic)return hero?.hp>0&&dist(hero,b)<=18?i.exit:b;
   if(ally)return seen||i.exit;
   // Ambush from alternating sides. Avoid parking directly across the tow route.
   if(seen&&dist(truck,b)<16)return b;
   return {x:truck.x+(b.botIndex%2?9:-9),y:truck.y,z:truck.z+(b.botIndex%3?9:-9)};
  }
 }
 return goal;
}
function advance(r,ctx,dt){
 const i=r.iron,all=[...r.players.values()],live=all.filter(p=>p.hp>0),hero=all.find(p=>!p.bot);
 if(!hero)return;
 const foes=live.filter(p=>p.team===1);
 switch(r.operation){
  case 1:{
   const breach=foes.filter(p=>dist(p,i.base)<7).length;
   i.station=Math.max(0,i.station-breach*dt*1.65);
   if(i.station<=0)return finish(r,false);
   if(!foes.length&&all.some(p=>p.team)){
    if(i.wave>=3)return finish(r,true);
    i.wave++;
    for(const p of all)if(p.team){p.respawn=0;ctx.sim.spawn(p,r);}
   }
   break;
  }
  case 2:{
   const b=r.players.get('warden25');
   if(!b)break;
   if(b.hp<=0)return finish(r,true);
   i.phase=b.hp>b.maxHP*.6?1:b.hp>b.maxHP*.25?2:3;
   b.maxSpeed=4+i.phase;b.botDamage=1+i.phase*.17;
   if(i.phase>1&&r.elapsed>=i.nextPulse){
    i.nextPulse=r.elapsed+(i.phase===2?10:6);
    for(const t of live)if(!t.team&&dist(b,t)<12&&ctx.sim.visiblePoint(b,{...t,y:t.y+1})){
     const d=Math.max(.1,dist(t,b));
     ctx.sim.damage(r,t,b,35,{x:(t.x-b.x)/d,y:0,z:(t.z-b.z)/d});
     t.slowUntil=r.elapsed+1.4;
    }
   }
   break;
  }
  case 3:{
   i.radius=Math.max(10,64-r.elapsed*.41);
   const count=[0,0];
   for(const p of live){
    const d=dist(p,center);
    if(d<=i.radius){count[p.team]++;continue;}
    p.lastHit=r.elapsed;
    p.hp=Math.max(0,p.hp-dt*Math.min(24,5+(d-i.radius)*.8));
    if(!p.hp){p.deaths++;p.fire=false;p.respawn=3;p.speed=0;}
   }
   if(count[0]!==count[1])i.control[Number(count[1]>count[0])]+=dt;
   if(Math.max(...i.control)>=55||r.elapsed>=179.9)return finish(r,i.control[0]>i.control[1]);
   break;
  }
  case 4:
   if(hero.hp>0&&dist(hero,i.beacons[i.scan])<6)i.progress+=dt;
   else i.progress=Math.max(0,i.progress-dt*.6);
   if(i.progress>=4){i.scan++;i.progress=0;if(i.scan===2)return finish(r,true);}
   break;
  case 5:{
   const truck=r.players.get('medic25');
   if(!truck)break;
   if(truck.hp<=0)return finish(r,false);
   if(dist(truck,i.exit)<6&&hero.hp>0&&dist(hero,truck)<=18)return finish(r,true);
   if(hero.hp>0&&dist(hero,truck)<9){hero.hp=Math.min(hero.maxHP,hero.hp+dt*6);truck.hp=Math.min(truck.maxHP,truck.hp+dt*7);}
   break;
  }
 }
 if(r.elapsed>=179.9)finish(r,false);
}
function packet(r,p){
 const i=r.iron,operation=r.operation;
 if(!i)return {};
 let waypoint=i.base,task='',report='',radius=0;
 const pct=t=>t?Math.ceil(t.hp*100/t.maxHP):0;
 if(operation===1){task='Защитите станцию';report='Волна '+i.wave+'/3 · '+Math.ceil(i.station)+'%';}
 if(operation===2){
  const b=r.players.get('warden25');
  waypoint=b||i.exit;report='Фаза '+i.phase+' · '+pct(b)+'%';
  task=i.phase>1&&b&&dist(b,p)<12?'Отойдите от босса':'Уничтожьте Гром';
 }
 if(operation===3){
  waypoint=center;radius=i.radius;task='В круг • R '+Math.ceil(radius)+' м';
  report=i.control.map(Math.floor).join(' : ')+' / 55';
 }
 if(operation===4){task='Маяк '+Math.min(2,i.scan+1)+'/2';waypoint=i.beacons[i.scan]||i.exit;report='Взлом '+Math.floor(i.progress*25)+'%';}
 if(operation===5){
  const t=r.players.get('medic25');waypoint=t||i.base;
  task=t&&dist(t,p)<=18?'Прикрывайте тягач':'К тягачу • до 18 м';
  report=pct(t)+'% · '+Math.ceil(dist(waypoint,i.exit))+' м до выхода';
 }
 return {operation,title:titles[operation],waypoint:{x:waypoint.x,y:waypoint.y,z:waypoint.z},task,report,radius};
}
module.exports={setup,size,equip,spawn,finish,goal,advance,packet};
