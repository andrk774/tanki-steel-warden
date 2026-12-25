'use strict';
const V={add:(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z}),sub:(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}),mul:(a,s)=>({x:a.x*s,y:a.y*s,z:a.z*s}),dot:(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,cross:(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})};
V.length=a=>Math.hypot(a.x,a.y,a.z);V.unit=a=>V.mul(a,1/(V.length(a)||1));
const up={x:0,y:1,z:0};
function sphere(o,d,c,r){const q=V.sub(o,c),b=V.dot(q,d),cc=V.dot(q,q)-r*r;if(cc<=0)return 0;const h=b*b-cc;if(h<0)return Infinity;const t=-b-Math.sqrt(h);return t>=0?t:Infinity;}
function capsule(o,d,a,b,r){
 const ba=V.sub(b,a),oa=V.sub(o,a),bb=V.dot(ba,ba);if(bb<1e-9)return sphere(o,d,a,r);
 const bd=V.dot(ba,d),bo=V.dot(ba,oa),A=bb-bd*bd,B=bb*V.dot(d,oa)-bo*bd,C=bb*V.dot(oa,oa)-bo*bo-r*r*bb,h=B*B-A*C;
 const axis=V.add(a,V.mul(ba,Math.max(0,Math.min(1,bo/bb))));if(V.length(V.sub(o,axis))<=r)return 0;
 let t=Infinity;if(h>=0&&Math.abs(A)>1e-9){const n=(-B-Math.sqrt(h))/A,y=bo+n*bd;if(n>=0&&y>0&&y<bb)t=n;}
 return Math.min(t,sphere(o,d,a,r),sphere(o,d,b,r));
}
function geometry(data){
 const index=new Map(),navIndex=new Map(),boundaries=new Map(),edgeIndex=new Map();
 function addIndex(map,item,a,b,c=a,r=0){for(let x=Math.floor((Math.min(a.x,b.x,c.x)-r)/16);x<=Math.floor((Math.max(a.x,b.x,c.x)+r)/16);x++)for(let z=Math.floor((Math.min(a.z,b.z,c.z)-r)/16);z<=Math.floor((Math.max(a.z,b.z,c.z)+r)/16);z++){const k=x+','+z;if(!map.has(k))map.set(k,[]);map.get(k).push(item);}}
 const point=(t,i)=>({x:t[i],y:t[i+1],z:t[i+2]});
 function triangles(values,target){const all=[];for(let i=0;i<values.length;i+=9){const t={a:point(values,i),b:point(values,i+3),c:point(values,i+6)};// Conservative bounds include the barycentric tolerance used by inside().
 const pad=1e-5+4e-6*Math.max(Math.abs(t.b.x-t.a.x),Math.abs(t.c.x-t.a.x),Math.abs(t.b.z-t.a.z),Math.abs(t.c.z-t.a.z));
 t.left=Math.min(t.a.x,t.b.x,t.c.x)-pad;t.right=Math.max(t.a.x,t.b.x,t.c.x)+pad;
 t.near=Math.min(t.a.z,t.b.z,t.c.z)-pad;t.far=Math.max(t.a.z,t.b.z,t.c.z)+pad;
 t.n=V.unit(V.cross(V.sub(t.b,t.a),V.sub(t.c,t.a)));all.push(t);addIndex(target,t,t.a,t.b,t.c);}return all;}
 triangles(data.walls||[],index);const nav=triangles(data.nav,navIndex);
 const key=p=>[p.x,p.y,p.z].map(v=>Math.round(v*10000)).join(',');
 for(const t of nav)for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){const k=[key(a),key(b)].sort().join('|');if(boundaries.has(k))boundaries.delete(k);else boundaries.set(k,{a,b});}
 for(const edge of boundaries.values())addIndex(edgeIndex,edge,edge.a,edge.b);
 for(const s of data.spheres||[])addIndex(index,{sphere:s},s.center,s.center,s.center,s.radius);
 for(const s of data.capsules||[])addIndex(index,{capsule:s},s.a,s.b,s.a,s.radius);
 // Queries are synchronous. Keep the original cell order for equal-distance hits.
 const empty=[],scratch=[];
 let stamp=0;
 function candidates(map,a,b,r=0){
  const x0=Math.floor((Math.min(a.x,b.x)-r)/16),x1=Math.floor((Math.max(a.x,b.x)+r)/16);
  const z0=Math.floor((Math.min(a.z,b.z)-r)/16),z1=Math.floor((Math.max(a.z,b.z)+r)/16);
  if(x0===x1&&z0===z1)return map.get(x0+','+z0)||empty;
  stamp++;scratch.length=0;
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
   for(const t of map.get(x+','+z)||empty)if(t.stamp!==stamp){t.stamp=stamp;scratch.push(t);}
  }
  return scratch;
 }
 function sample(x,z,y){let best=null,delta=Infinity;for(const t of navIndex.get(Math.floor(x/16)+','+Math.floor(z/16))||[]){const {a,b,c}=t,den=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(den)<1e-9)continue;const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/den,v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/den,w=1-u-v;if(Math.min(u,v,w)<-1e-5)continue;const h=u*a.y+v*b.y+w*c.y;if(Math.abs(h-y)<delta){delta=Math.abs(h-y);best={height:h,normal:t.n.y<0?V.mul(t.n,-1):t.n};}}return best;}
 function inside(p,t){const a=V.sub(t.b,t.a),b=V.sub(t.c,t.a),v=V.sub(p,t.a),aa=V.dot(a,a),ab=V.dot(a,b),bb=V.dot(b,b),va=V.dot(v,a),vb=V.dot(v,b),den=aa*bb-ab*ab;if(den<1e-12)return false;const u=(bb*va-ab*vb)/den,w=(aa*vb-ab*va)/den;return u>=-1e-6&&w>=-1e-6&&u+w<=1.000001;}
 function cast(o,d,range,r=0){let distance=range,normal=null;const end=V.add(o,V.mul(d,range));
  const left=Math.min(o.x,end.x)-r,right=Math.max(o.x,end.x)+r,near=Math.min(o.z,end.z)-r,far=Math.max(o.z,end.z)+r;
  for(const t of candidates(index,o,end,r)){
  if(t.a&&(left>t.right||right<t.left||near>t.far||far<t.near))continue;
  let hit=Infinity,n=up;
  if(t.sphere){hit=sphere(o,d,t.sphere.center,t.sphere.radius+r);n=V.unit(V.sub(V.add(o,V.mul(d,hit)),t.sphere.center));}
  else if(t.capsule){const s=t.capsule;hit=capsule(o,d,s.a,s.b,s.radius+r);const p=V.add(o,V.mul(d,hit)),ba=V.sub(s.b,s.a);n=V.unit(V.sub(p,V.add(s.a,V.mul(ba,Math.max(0,Math.min(1,V.dot(V.sub(p,s.a),ba)/V.dot(ba,ba)))))));}
  else {
   n=t.n;const denom=V.dot(n,d),height=V.dot(n,V.sub(o,t.a));
   if(r>0&&Math.abs(height)<=r&&inside(V.sub(o,V.mul(n,height)),t))hit=0;
   if(Math.abs(denom)>1e-9)for(const side of r>0?[-r,r]:[0]){const at=(side-height)/denom;if(at>=0&&inside(V.sub(V.add(o,V.mul(d,at)),V.mul(n,side)),t))hit=Math.min(hit,at);}
   if(r>0)hit=Math.min(hit,capsule(o,d,t.a,t.b,r),capsule(o,d,t.b,t.c,r),capsule(o,d,t.c,t.a,r));
  }
  if(hit>=0&&hit<distance){distance=hit;normal=V.dot(n,d)>0?V.mul(n,-1):n;}
 }return {distance,normal};}
 function navHit(p,dx,dz){let fraction=1,edge=null;const end={x:p.x+dx,y:p.y,z:p.z+dz};for(const e of candidates(edgeIndex,p,end)){const ex=e.b.x-e.a.x,ez=e.b.z-e.a.z,den=dx*ez-dz*ex;if(Math.abs(den)<1e-10)continue;const ax=e.a.x-p.x,az=e.a.z-p.z,t=(ax*ez-az*ex)/den,u=(ax*dz-az*dx)/den;if(t>=0&&t<=fraction&&u>=0&&u<=1&&Math.abs(e.a.y+(e.b.y-e.a.y)*u-p.y)<.85){fraction=t;edge=e;}}return {fraction,edge};}
 function move(p,dx,dz,slide=true){
  const hit=navHit(p,dx,dz),len=Math.hypot(dx,dz);let f=hit.edge?Math.max(0,hit.fraction-.04/(len||1)):1;
  let x=p.x+dx*f,z=p.z+dz*f,h=sample(x,z,p.y);
  if(!h||Math.abs(h.height-p.y)>.8){let lo=0,hi=f;for(let i=0;i<12;i++){const m=(lo+hi)/2,q=sample(p.x+dx*m,p.z+dz*m,p.y);if(q&&Math.abs(q.height-p.y)<=.8)lo=m;else hi=m;}f=Math.max(0,lo-.04/(len||1));x=p.x+dx*f;z=p.z+dz*f;h=sample(x,z,p.y);}
  const result={x,y:h?h.height:p.y,z};
  if(hit.edge&&slide){const tangent=V.unit({x:hit.edge.b.x-hit.edge.a.x,y:0,z:hit.edge.b.z-hit.edge.a.z}),dot=(dx*tangent.x+dz*tangent.z)*(1-f);return move(result,tangent.x*dot,tangent.z*dot,false);}
  return result;
 }
 // Static geometry only. Reuse the ground normal for stationary chassis.
 const lastSupport=new WeakMap();
 function support(p,yaw){
  const prev=lastSupport.get(p);
  if(prev&&prev.x===p.x&&prev.y===p.y&&prev.z===p.z&&prev.yaw===yaw)return prev.normal;
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  const points=[],normals=[];for(const x of [-1.05,1.05])for(const z of [-1.55,1.55]){const pos={x:p.x+x*cos+z*sin,y:p.y+2,z:p.z-x*sin+z*cos},hit=cast(pos,{x:0,y:-1,z:0},4.5);let y=pos.y-hit.distance,n=hit.normal;if(!n){const f=sample(pos.x,pos.z,p.y);if(f){y=f.height;n=f.normal;}}if(n&&n.y>=.65&&Math.abs(y-p.y)<=1.4){points.push({...pos,y});normals.push(n);}}
  let sum={x:0,y:0,z:0};if(points.length>=3)for(let a=0;a<points.length-2;a++)for(let b=a+1;b<points.length-1;b++)for(let c=b+1;c<points.length;c++){let n=V.cross(V.sub(points[b],points[a]),V.sub(points[c],points[a]));if(n.y<0)n=V.mul(n,-1);sum=V.add(sum,n);}
  if(V.length(sum)<1e-5||V.unit(sum).y<.65)sum=normals.reduce(V.add,{x:0,y:0,z:0});const normal=V.length(sum)>1e-5?V.unit(sum):up;
  lastSupport.set(p,{x:p.x,y:p.y,z:p.z,yaw,normal});
  return normal;
 }
 return {floor:(x,z,y)=>sample(x,z,y)?.height??null,sample,cast,wallDistance:(o,d,r)=>cast(o,d,r).distance,move,support};
}
module.exports={geometry,V,sphere,capsule};
