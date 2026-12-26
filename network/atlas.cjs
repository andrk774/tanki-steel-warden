'use strict';
const {geometry}=require('./geometry.cjs');
const {createSimulation}=require('./simulation.cjs');
// A self-contained battlefield above the host scene. All dimensions are metres.
// x,z,width,depth,kind,height,base elevation relative to Y,breakable bit.
const Y=240;
const names=['','Песчаный рубеж','Промзона','Цитадель','Арктика','Мегаполис','Припять','Вулкан','Литейный цех'];
const plans=[
 [],
 [[17,-12,8,4,4],[37,15,4,14,6],[42,-18,10,3,3],[55,4,5,10,6]],
 [[18,11,14,3,4],[39,-11,12,3,5],[50,18,4,15,9],[56,-22,4,9,8],[32,31,4,6,9]],
 [[16,-10,6,6,9],[16,10,6,6,9],[34,17,4,17,7],[34,-17,4,17,7],[54,0,6,8,14]],
 [[19,-16,5,6,4],[36,8,5,6,5],[54,-8,5,6,4],[42,29,10,4,6]],
 [[18,10,5,6,15],[30,-11,6,7,19],[46,11,7,8,18],[53,-13,7,6,16],[55,31,6,8,11]],
 [[21,-13,15,4,9],[38,12,4,12,13],[44,-21,4,14,9],[56,10,5,13,7],[32,32,9,5,4]],
 [[22,14,6,4,4],[39,-8,6,7,7],[51,21,6,7,6],[56,-31,5,7,9]],
 // Twin furnaces. The gantry, a roofed casting line and the broad central
 // transfer platform remain separate lanes even when every shutter opens.
 [[18,-11,9,4,5],[36,-18,6,11,12],[33,20,5,8,7],[54,12,7,4,4],[57,-16,4,8,9]]
];
const inside=(t,x,z,pad=0)=>Math.abs(t[0]-x)<=t[2]/2+pad&&Math.abs(t[1]-z)<=t[3]/2+pad;
const terrains=[
 {title:'Литейный цех',lane:28,width:18,cover:plans[8]},
 {title:'Северный док',lane:32,width:22,cover:[[19,-16,12,4,5],[38,13,4,18,8],[47,-20,12,4,5],[56,23,4,10,6],[34,-36,4,7,5]]},
 {title:'Янтарный карьер',lane:26,width:16,cover:[[14,-11,6,5,8],[28,-16,8,5,4],[35,23,6,12,10],[47,10,11,4,4],[53,-16,6,14,8],[19,40,11,5,5]]},
 {title:'Нулевая орбита',lane:30,width:20,cover:[[18,-15,5,7,11],[29,14,5,8,10],[40,31,12,5,6],[42,-16,6,5,14],[53,14,6,5,14],[58,-33,5,12,6]]}
];
function layout(n,sector=0){
 if(!Number.isInteger(n)||!names[n])throw Error('unknown_atlas');
 const terrain=n===8?terrains[sector]:null;
 if(n===8&&!terrain)throw Error("unknown_sector");
 const lane=terrain?.lane??[0,24,28,26,30,22,24,28,28][n],width=terrain?.width??[0,14,12,18,20,12,16,14,18][n];
 const tiles=[[0,0,16,width,0,1,-1,-1],[0,-lane,16,14,0,1,-1,-1],
  [0,-lane,26,14,5,1,7,-1],[0,lane,16,12,3,1,5,0]];
 for(const s of [-1,1]){
  tiles.push([36*s,0,56,96,0,1,-1,-1],[18*s,lane,20,12,4,6,0,-1],
    [27*s,0,2,8,2,3,0,s<0?1:2],[16*s,12,6,5,6,0,0,-1],
    [49*s,-41,6,6,7,0,0,-1],[10*s,lane-6,3,3,2,4,0,s<0?3:4]);
  if(n===8)tiles.push([34*s,-8,3,8,2,4,0,s<0?5:6]);
  for(const z of [-lane-7,-lane+7])tiles.push([9*s,z,5,2,8,7,0,-1]);
  for(const [x,z,w,d,h] of terrain?.cover??plans[n]){
   const px=Math.abs(z-12)<d/2+3&&x-w/2<22?Math.ceil(23+w/2):x;
   tiles.push([px*s,z,w,d,1,h,0,-1]);
  }
 }
 return {lane,width,tiles};
}
function arena(r,rules,routes,faces){
 const {lane,width,tiles}=layout(r.atlas,r.sector);
 const state=r.field={broken:0,strike:0,rockX:0,rockZ:0,eta:12,hitX:0,hitZ:0,tiles:tiles.flat()};
 // Repeated ticks can see the same event before the outbound snapshot.
 // A single shot may weaken a structure or destroy it, never both.
 const foundry=r.atlas===8,processed=foundry?new WeakSet():null;
 if(foundry){state.cracked=0;state.title=terrains[r.sector||0].title;}
 const solid=t=>t[7]<0||!(state.broken&(1<<t[7]));
 const blocks=tiles.filter(t=>[1,2,8].includes(t[4]));
 const pads=tiles.filter(t=>t[4]===6||t[4]===7);
 const bases=[-1,1].map(s=>({x:46*s,y:Y,z:0}));
 const data={spawns:[],nav:[],walls:[]};
 function floor(x,z){
  if(Math.abs(x)>64||Math.abs(z)>48)return null;
  if(Math.abs(z-lane)<=6&&Math.abs(x)<=28){
   if(Math.abs(x)<8&&(state.broken&1))return null;
   return Y+Math.min(6,(28-Math.abs(x))*.3);
  }
  if(Math.abs(x)<8&&Math.abs(z)>width/2&&Math.abs(z+lane)>7)return null;
  return Y;
 }
 const free=(x,z)=>!blocks.some(t=>solid(t)&&inside(t,x,z,1.75));
 for(const s of [-1,1])for(const x of [36,47,59])for(const z of [-36,-24,-12,0,12,24,36]){
  if(free(x*s,z))data.spawns.push({x:x*s,y:Y,z});
 }
 let mesh;
 const map={floor,sample(x,z){const height=floor(x,z);return height==null?null:{height,normal:map.support({x,z})};},cast:(...args)=>mesh.cast(...args),wallDistance:(...args)=>mesh.wallDistance(...args),
  support(p){const a=Math.abs(p.x);if(Math.abs(p.z-lane)<=6&&a>8&&a<28)return {x:Math.sign(p.x)*.28735,y:.95783,z:0};return {x:0,y:1,z:0};},
  move(p,dx,dz,slide=true){
   if(p.flight||p.falling)return {x:p.x,y:p.y,z:p.z};
   for(const [x,z] of slide?[[p.x+dx,p.z+dz],[p.x+dx,p.z],[p.x,p.z+dz]]:[[p.x+dx,p.z+dz]]){
    const y=floor(x,z);
    if(!free(x,z))continue;
    if(y==null){
     if(p.hp>0&&!p.bot&&r.started)return {x,y:p.y,z};
     continue;
    }
    if(Math.abs(y-p.y)<.81)return {x,y,z};
   }
   return {x:p.x,y:p.y,z:p.z};
  }};
 const ctx={bases,data,map,walls:[],sim:createSimulation(data,map,rules)};
 function rebuild(){
  const walls=[];
  for(const t of tiles){
   const [x,z,w,d,k,h,y]=t;
   if(!solid(t)||k===6||k===7)continue;
   if(k===4){
    const a=x-w/2,b=x+w/2,l=z-d/2,u=z+d/2,ya=floor(a,z),yb=floor(b,z);
    walls.push(a,ya,l,a,ya,u,b,yb,u,a,ya,l,b,yb,u,b,yb,l);
   }else faces(walls,{p:{x,y:Y+y+h/2,z},size:{x:w,y:h,z:d}});
  }
  mesh=geometry({walls,nav:[]});
  map.blocks=blocks.filter(solid);map.roofs=tiles.filter(t=>t[4]===5&&solid(t));
  const path=routes(map,map.blocks.map(([x,z,w,d])=>({p:{x,z},size:{x:w,z:d}})));
  ctx.path=path;ctx.patrols=bases.map(path.patrol);ctx.drops=[{p:{x:0,y:Y,z:0}},{p:{x:0,y:Y,z:-lane}}];
  if(!(state.broken&1))ctx.drops.push({p:{x:0,y:Y+6,z:lane}});
 }
 rebuild();
 function eliminate(p){
  p.hp=0;p.deaths++;p.respawn=3;p.speed=0;p.fire=false;p.charge=0;p.charging=false;
  p.falling=p.flight=null;
 }
 ctx.step=dt=>{
  let changed=false;
  for(const hit of r.shots){
   if(!hit.impact||hit.drone||processed?.has(hit))continue;
   if(processed)processed.add(hit);
   const b=hit.b;
   for(const t of tiles)if(t[7]>=0&&solid(t)&&inside(t,b.x,b.z,.55)&&b.y>=Y+t[6]-.55&&b.y<=Y+t[6]+t[5]+.55){
    // The deck and either pier share their damage and fail together.
    const bit=1<<t[7],mask=(bit&25)?25:bit;
    if(foundry&&!(state.cracked&mask)){
     state.cracked|=mask;
     break;
    }
    state.broken|=mask;
    changed=true;
    if(foundry)break;
   }
  }
  if(changed)rebuild();
  if(r.atlas===7){
   state.eta-=dt;
   if(state.eta<=0){
    state.strike++;state.hitX=state.rockX;state.hitZ=state.rockZ;
    for(const t of r.players.values())if(t.hp>0&&Math.hypot(t.x-state.hitX,t.z-state.hitZ)<6){
     t.hp-=85;if(t.hp<=0)eliminate(t);
    }
    state.eta=12;state.rockX=[0,34,-36,0][state.strike%4];state.rockZ=state.strike%4===3?-lane:0;
   }
  }
  for(const p of r.players.values()){
   if(p.hp<=0||p.jump||p.perch)continue;
   if(p.flight){
    const f=p.flight,t=Math.min(1,(r.elapsed-f.start)/1.4);
    p.x=f.from*(1-2*t);p.y=Y+24*t*(1-t);p.z=12;
    if(t===1){p.flight=null;p.padReady=r.elapsed+3;}
    continue;
   }
   if(p.falling||floor(p.x,p.z)==null){
    p.falling=(p.falling||0)+dt;p.y-=28*p.falling*dt;p.speed=0;p.fire=false;
    if(p.falling>.88)eliminate(p);
    continue;
   }
   if(p.padReady>r.elapsed||Math.abs(p.speed)<2)continue;
   for(const t of pads)if(inside(t,p.x,p.z)){
    if(t[4]===6&&p.x*p.speed*Math.sin(p.yaw)<0){
     p.flight={from:p.x,start:r.elapsed};p.impact={x:0,y:0,z:0};
    }else if(t[4]===7){
     p.x=-p.x;p.z=-37;p.warp++;p.padReady=r.elapsed+5;
    }
   }
  }
 };
 return ctx;
}
module.exports={names,layout,arena};
