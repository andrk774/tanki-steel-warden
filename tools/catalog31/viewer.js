import * as T from 'three'
import {gsap} from 'gsap'
const $=s=>document.querySelector(s), canvas=$('canvas'),status=$('#status')
const small=matchMedia('(pointer:coarse)').matches, calm=matchMedia('(prefers-reduced-motion:reduce)').matches
let lite=small
const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.05,50),rig=new T.Group()
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:!small})
scene.add(rig,new T.HemisphereLight(0xe9f6ff,0xb5a695,1.65))
for(const [x,y,z,c,p] of [[4,6,3,0xffe8bb,2.3],[-3,2,-4,0x84eaff,3.4]]){
 const light=new T.DirectionalLight(c,p); light.position.set(x,y,z);scene.add(light)
}
const base=new T.Group();scene.add(base)
const grid=new T.GridHelper(12,36,0x64828b,0x45626d)
grid.material.transparent=true;grid.material.opacity=.35;base.add(grid)
for(const r of [1.48,1.53]){
 const ring=new T.Mesh(new T.RingGeometry(r,r+.009,96),new T.MeshBasicMaterial({color:0x7fb4be}))
 ring.rotation.x=-Math.PI/2;base.add(ring)
}
const beam=new T.Mesh(new T.PlaneGeometry(3.5,3.5),new T.MeshBasicMaterial({color:0x24f5ff,side:T.DoubleSide,transparent:true,opacity:.23,depthWrite:false}))
beam.rotation.x=-Math.PI/2;beam.visible=false;scene.add(beam)
let items,id=0,visible=[],seq=0,dirty=true,spin=!calm,tilt=.32,drag,last=0,motion,scan=false
const invalidate=()=>dirty=true
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight
 renderer.setPixelRatio(Math.min(devicePixelRatio,lite?1:small?1.15:1.7,Math.sqrt(1450000/(w*h))))
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();invalidate()
}
new ResizeObserver(resize).observe(canvas);resize()
function frame(now){
 requestAnimationFrame(frame)
 if(document.hidden||(!dirty&&!spin&&(!scan||calm))||now-last<(small?32:15))return
 if(spin)rig.rotation.y+=Math.min(64,now-last)*.00038
 if(scan)beam.position.y=calm?0:1.26*Math.sin(now*.002)
 last=now;dirty=false
 const dist=5.9/Math.min(1,camera.aspect)
 camera.position.set(0,dist*Math.sin(tilt),dist*Math.cos(tilt));camera.lookAt(0,0,0)
 renderer.render(scene,camera)
}
requestAnimationFrame(frame)
function toggleSpin(v){spin=v;$('#auto').setAttribute('aria-pressed',v)}
toggleSpin(spin)
$('#auto').onclick=()=>toggleSpin(!spin)
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];toggleSpin(false)}
canvas.onlostpointercapture=()=>drag=null
canvas.onpointermove=e=>{if(!drag)return
 rig.rotation.y+=(e.clientX-drag[0])*.012;tilt=T.MathUtils.clamp(tilt+(e.clientY-drag[1])*.009,-.3,1.4)
 drag=[e.clientX,e.clientY];invalidate()}
function scanner(v){
 scan=beam.visible=v;$('#scan').setAttribute('aria-pressed',v)
 rig.children.forEach(m=>{m.material.wireframe=v;m.material.color.set(v?0x77ffff:0xffffff);m.material.map=v?null:m.userData.texture;m.material.needsUpdate=true})
 invalidate()
}
$('#scan').onclick=()=>scanner(!scan)
function assemble(){
 motion?.kill();motion=gsap.timeline({onUpdate:invalidate})
 rig.children.forEach((m,j)=>motion.fromTo(m.position,{y:m.userData.y+(j?2:-1.1)},{y:m.userData.y,duration:calm?0:.82,ease:'power3.out'},calm?0:j*.26))
}
$('#build').onclick=assemble
async function get(path){let r=await fetch(path);if(!r.ok)throw Error(path);return r}
async function load(i,k,scale,dy){
 const mobile=lite
 const path=(mobile?'mobile/':'')+i+'-'+k
 const bytes=await (await get(path+'.bin')).arrayBuffer(),[n,m]=new Uint32Array(bytes,0,2)
 const texture=await new T.TextureLoader().loadAsync((mobile?'mobile/'+i:path)+'.webp');texture.colorSpace=T.SRGBColorSpace
 const geometry=new T.BufferGeometry(),a=new T.InterleavedBuffer(new Int16Array(bytes,8,n*8),8)
 for(const [key,size,start] of [['position',3,0],['normal',3,3],['uv',2,6]])geometry.setAttribute(key,new T.InterleavedBufferAttribute(a,size,start,true))
 geometry.setIndex(new T.BufferAttribute(new Uint16Array(bytes,8+16*n,m),1))
 if(mobile){
  const ao=new Uint8Array(bytes,8+16*n+2*m,n),colors=new Uint8Array(3*n)
  for(let j=0;j<n;j++)colors.fill(Math.round(51+ao[j]*.8),j*3,j*3+3)
  geometry.setAttribute('color',new T.BufferAttribute(colors,3,true))
 }
 const mesh=new T.Mesh(geometry,mobile?new T.MeshLambertMaterial({map:texture,side:T.DoubleSide,vertexColors:true}):new T.MeshStandardMaterial({map:texture,side:T.DoubleSide,metalness:i<=18?.26:.04,roughness:.68}))
 mesh.scale.set(...scale);mesh.position.y=dy;mesh.userData.texture=texture
 return mesh
}
function release(m){m.userData.texture.dispose();m.geometry.dispose();m.material.dispose()}
async function show(i){
 const token=++seq;id=i;status.textContent='Загрузка…';$('#info').textContent=''
 $('h1').textContent=items[i-1].name;$('#number').textContent='АНГАР   /   '+String(i).padStart(2,'0')+'   ·   63'
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',+b.value===i)
 let args=[[i,0,items[i-1].scale,0]]
 if(i<=7)args.push([8,0,items[7].scale,1.04])
 else if(i<=17)args.unshift([6,0,items[5].scale,-1.04])
 else if(i===18)args.push([18,1,[2.46,1.37,2.15],1.24])
 else if(i===52)args.push([52,1,[6,5,11],-1])
 const result=await Promise.allSettled(args.map(a=>load(...a)))
 const meshes=result.filter(x=>x.status==='fulfilled').map(x=>x.value)
 if(seq!==token||meshes.length!==args.length){
  meshes.forEach(release);if(token===seq)status.textContent='Ошибка загрузки. Выберите модель ещё раз.';return
 }
 motion?.kill();rig.children.forEach(release);rig.clear();rig.scale.setScalar(1);rig.rotation.y=0
 rig.add(...meshes)
 const box=new T.Box3().setFromObject(rig,true),center=box.getCenter(new T.Vector3()),s=1.36/box.getBoundingSphere(new T.Sphere()).radius
 for(const m of meshes){m.position.sub(center);m.userData.y=m.position.y}
 base.position.y=(box.min.y-center.y)*s-.02
 rig.scale.setScalar(s);rig.rotation.y=-.68;tilt=.32;scanner(false)
 $('#info').textContent=(i<8?'С башней Smoky · ':i<18?'На корпусе Titan · ':'')+meshes.reduce((a,m)=>a+m.geometry.index.count/3,0).toLocaleString('ru')+' треуг. в сцене'
 status.textContent='';assemble();invalidate()
}
function list(){
 const q=$('#query').value.trim().toLowerCase(),g=$('#group').selectedIndex
 const nav=$('nav');nav.replaceChildren();visible=[]
 items.forEach(({name},j)=>{
 const i=j+1
 if((g&&g!==1+[7,17,18,38,52,58].filter(n=>i>n).length)||!name.toLowerCase().includes(q))return
 visible.push(i);let b=document.createElement('button');b.value=i;b.innerHTML='<span>'+String(i).padStart(2,'0')+'</span>'+name;b.onclick=()=>show(i);nav.append(b)
 })
 for(const el of [$('#prev'),$('#next')])el.disabled=visible.length<2
 if(!visible.length)nav.textContent='Нет совпадений'
 else if(!visible.includes(id))show(visible[0])
 else nav.querySelector('[value="'+id+'"]').setAttribute('aria-pressed',true)
}
const quality=$('#quality')
function label(){
 quality.textContent=lite?'Лёгкий режим':'Все детали'
 quality.setAttribute('aria-pressed',String(lite))
}
label()
quality.onclick=()=>{lite=!lite;label();resize();if(id)show(id)}
$('#query').oninput=list;$('#group').onchange=list
for(const d of [-1,1])$(d<0?'#prev':'#next').onclick=()=>{
 show(visible[(visible.indexOf(id)+d+visible.length)%visible.length]);$('nav [aria-pressed=true]').scrollIntoView({block:'nearest'})}
get('models.json').then(r=>r.json()).then(data=>{items=data;list()}).catch(()=>status.textContent='Каталог недоступен')
