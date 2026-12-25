import {tank,tile} from './castings.js'
import * as T from 'three'
import {gsap} from 'gsap'
const $=s=>document.querySelector(s), canvas=$('canvas'),status=$('#status')
const small=matchMedia('(pointer:coarse)').matches, calm=matchMedia('(prefers-reduced-motion:reduce)').matches
const partOnly=new URLSearchParams(location.search).has('part')
let lite=small&&!partOnly
const quality=$('#quality')
function updateQuality(){
 quality.setAttribute('aria-pressed',String(lite))
 quality.textContent=lite?'Лёгкий режим':'Высокое качество'
}
updateQuality()
quality.onclick=()=>{lite=!lite;updateQuality();resize();if(id)show(id)}
const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.05,50),rig=new T.Group()
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:!small||partOnly,preserveDrawingBuffer:partOnly})
renderer.shadowMap.type=T.PCFSoftShadowMap
scene.add(rig,new T.HemisphereLight(0xe9f6ff,0x72655a,1.04))
for(const [x,y,z,c,p] of [[4,6,3,0xffe8c4,3.65],[-3,2,-4,0x84ddff,3.55],[3,2,-4,0xff9c51,2.38]]){
 const light=new T.DirectionalLight(c,p); light.position.set(x,y,z);scene.add(light)
 if(y===6){
  light.castShadow=true
  Object.assign(light.shadow.camera,{left:-1.9,right:1.9,bottom:-1.9,top:1.9,near:4,far:12})
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.mapSize.set(1024,1024);light.shadow.normalBias=.005;light.shadow.bias=-.00018
 }
}
const base=new T.Group();scene.add(base)
base.visible=!partOnly
const shadow=document.createElement('canvas');shadow.width=shadow.height=128
const ctx=shadow.getContext('2d'),ramp=ctx.createRadialGradient(64,64,0,64,64,64)
ramp.addColorStop(0,'#000b');ramp.addColorStop(.52,'#0008');ramp.addColorStop(1,'#0000')
ctx.fillStyle=ramp;ctx.fillRect(0,0,128,128)
const contact=new T.Mesh(new T.PlaneGeometry(2.9,2.9),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadow),transparent:true,depthWrite:false}))
contact.rotation.x=-Math.PI/2;contact.position.y=.006;base.add(contact)
const shade=new T.Mesh(new T.PlaneGeometry(6,6),new T.ShadowMaterial({opacity:.36,depthWrite:false}))
shade.rotation.x=-Math.PI/2;shade.receiveShadow=true;base.add(shade)
const grid=new T.GridHelper(12,36,0x64828b,0x45626d)
grid.material.transparent=true;grid.material.opacity=.35;base.add(grid)
for(const r of [1.48,1.53]){
 const ring=new T.Mesh(new T.RingGeometry(r,r+.009,96),new T.MeshBasicMaterial({color:0x7fb4be}))
 ring.rotation.x=-Math.PI/2;base.add(ring)
}
const beam=new T.Mesh(new T.PlaneGeometry(3.5,3.5),new T.MeshBasicMaterial({color:0x24f5ff,side:T.DoubleSide,transparent:true,opacity:.23,depthWrite:false}))
beam.rotation.x=-Math.PI/2;beam.visible=false;scene.add(beam)
let zoom=1,pinch=0
const fingers=new Map()
let items,id=0,visible=[],seq=0,dirty=true,spin=!calm&&!partOnly,tilt=.32,last=0,motion,scan=false
const invalidate=()=>dirty=true
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight
 renderer.setPixelRatio(Math.min(devicePixelRatio,lite?1.25:1.8,Math.sqrt(1450000/(w*h))))
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();invalidate()
}
new ResizeObserver(resize).observe(canvas);resize()
function frame(now){
 requestAnimationFrame(frame)
 if(document.hidden||(!dirty&&!spin&&(!scan||calm))||now-last<(small?32:15))return
 if(spin)rig.rotation.y+=Math.min(64,now-last)*.00038
 if(scan)beam.position.y=calm?0:1.26*Math.sin(now*.002)
 last=now;dirty=false
 const dist=(partOnly?3.37:Math.min(5.55,4.97+Math.max(0,camera.aspect-1)*.63))/Math.min(1,camera.aspect)
 camera.zoom=zoom;camera.updateProjectionMatrix()
 camera.position.set(0,dist*Math.sin(tilt),dist*Math.cos(tilt));camera.lookAt(0,0,0)
 renderer.render(scene,camera)
}
requestAnimationFrame(frame)
function toggleSpin(v){spin=v;$('#auto').setAttribute('aria-pressed',v)}
toggleSpin(spin)
$('#auto').onclick=()=>toggleSpin(!spin)
function distance(){
 const [a,b]=fingers.values()
 return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
}
function magnify(factor){zoom=T.MathUtils.clamp(zoom*factor,.75,2.65);invalidate()}
canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0012))}
canvas.ondblclick=()=>{zoom=1;tilt=.35;invalidate()}
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e)
 if(fingers.size===2)pinch=distance()
 toggleSpin(false)
}
canvas.onlostpointercapture=e=>fingers.delete(e.pointerId)
canvas.onpointermove=e=>{
 const previous=fingers.get(e.pointerId)
 if(!previous)return
 fingers.set(e.pointerId,e)
 if(fingers.size===2){
  const d=distance()
  magnify(d/pinch);pinch=d;return
 }
 rig.rotation.y+=(e.clientX-previous.clientX)*.012
 tilt=T.MathUtils.clamp(tilt+(e.clientY-previous.clientY)*.009,-.3,1.4)
 invalidate()
}
const wire=new T.MeshBasicMaterial({wireframe:true,color:0x88e6ff})
function scanner(v){
 scan=beam.visible=v;$('#scan').setAttribute('aria-pressed',v)
 rig.traverse(m=>{
  if(!m.isMesh)return
  m.userData.finish??=m.material
  m.material=v?wire:m.userData.finish
 })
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
 const mobile=lite,path=(mobile?'mobile/':'')+i+'-'+k
 const bytes=await (await get(path+'.bin')).arrayBuffer(),[n,m]=new Uint32Array(bytes,0,2)
 const texture=await new T.TextureLoader().loadAsync((mobile?'mobile/'+i:path)+'.webp');texture.colorSpace=T.SRGBColorSpace
 const geometry=new T.BufferGeometry(),a=new T.InterleavedBuffer(new Int16Array(bytes,8,n*8),8)
 for(const [key,size,start] of [['position',3,0],['normal',3,3],['uv',2,6]])geometry.setAttribute(key,new T.InterleavedBufferAttribute(a,size,start,true))
 geometry.setIndex(new T.BufferAttribute(new Uint16Array(bytes,8+16*n,m),1))
 if(mobile){
  const ao=new Uint8Array(bytes,8+16*n+2*m,n),colors=new Uint8Array(3*n)
  for(let j=0;j<n;j++)colors.fill(51+Math.round(.8*ao[j]),j*3,j*3+3)
  geometry.setAttribute('color',new T.BufferAttribute(colors,3,true))
 }
 const options={map:texture,side:T.DoubleSide,vertexColors:mobile}
 const mat=mobile?new T.MeshLambertMaterial(options):new T.MeshStandardMaterial({...options,metalness:i===18||i>58?.27:.045,roughness:.72})
 const grit=await tile(i<=18||i>58?'Alloy':i<=38?'Cladding':'Slab')
 mat.onBeforeCompile=shader=>{
  shader.uniforms.grit={value:grit}
  shader.vertexShader='varying vec2 wearUV; varying float snow36;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 a=abs(normal);vec3 p=position*2.65;
   snow36=clamp(1.62*normal.y-.31+position.y*.28,0.,1.);
   wearUV=a.y>.64?p.xz:a.z>a.x?p.xy:p.zy;
  `)
  shader.fragmentShader='varying vec2 wearUV; varying float snow36;uniform sampler2D grit;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec3 detail=texture2D(grit,wearUV).rgb;
   diffuseColor.rgb*=clamp(1.+(detail-${i>38&&i<=58?'.55':'.38'})*1.38,.48,1.54);
   float frost=snow36*clamp(.45+detail.g,0.,1.);
   diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.82,.93,1.06),vec3(.60,.76,.89)*(.58+.58*detail.g),frost);
  `)
 }
 mat.customProgramCacheKey=()=>i>38&&i<=58?'slab':'steel'
 const mesh=new T.Mesh(geometry,mat)
 mesh.scale.set(...scale);mesh.position.y=dy;mesh.userData.texture=texture
 return mesh
}
function release(root){
 root.traverse(m=>{
  if(!m.isMesh)return
  m.userData.texture?.dispose();m.geometry.dispose()
  if(m.isInstancedMesh)m.dispose()
  const mat=m.userData.finish||m.material
  if(mat!==wire)mat.dispose()
 })
}
async function show(i){
 const token=++seq;id=i;status.textContent='Загрузка…';$('#info').textContent=''
 $('h1').textContent=items[i-1].name;$('#number').textContent='АНГАР   /   '+String(i).padStart(2,'0')+'   ·   63'
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',+b.value===i)
 let args=[[i,0,items[i-1].scale,0]]
 if(i===18)args.push([18,1,[2.46,1.37,2.15],1.24])
 else if(i===52)args.push([52,1,[6,5,11],-1])
 let meshes=[]
 try{
  if(i<=17)meshes=await tank(i,lite,partOnly)
  else{
   const result=await Promise.allSettled(args.map(a=>load(...a)))
   meshes=result.filter(x=>x.status==='fulfilled').map(x=>x.value)
   if(meshes.length!==args.length)throw result.find(r=>r.status==='rejected').reason
  }
 }catch(e){
  console.error(e);meshes.forEach(release)
  if(token===seq)status.textContent='Ошибка загрузки. Выберите модель ещё раз.'
  return
 }
 if(seq!==token){meshes.forEach(release);return}
 motion?.kill();rig.children.forEach(release);rig.clear();rig.scale.setScalar(1);rig.rotation.y=0
 rig.add(...meshes);zoom=1
 renderer.shadowMap.enabled=shade.visible=!lite
 rig.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=!lite})
 const box=new T.Box3().setFromObject(rig,true),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
 const s=(partOnly?2.53:2.57)/Math.max(Math.hypot(size.x,size.z),size.y,.01)
 for(const m of meshes){m.position.sub(center);m.userData.y=m.position.y}
 base.position.y=(box.min.y-center.y)*s-.02
 rig.scale.setScalar(s);rig.rotation.y=partOnly?-.98:-.78;tilt=.35;scanner(false)
 let triangles=0
 rig.traverse(m=>{if(m.isMesh)triangles+=m.geometry.index.count/3*(m.isInstancedMesh?m.count:1)})
 $('#info').textContent=(i<8?'С башней Smoky · ':i<18?'На корпусе Titan · ':'')+triangles.toLocaleString('ru')+' треуг. в сцене'
 status.textContent=''
 if(!partOnly&&!calm)assemble()
 invalidate()
}
function list(){
 const q=$('#query').value.trim().toLowerCase(),g=$('#group').selectedIndex
 const nav=$('nav');nav.replaceChildren();visible=[]
 items.forEach(({name},j)=>{
 const i=j+1
 if((g&&g!==1+[7,17,18,38,52,58].filter(n=>i>n).length)||!name.toLowerCase().includes(q))return
 visible.push(i)
 const b=document.createElement('button'),idx=document.createElement('span')
 b.value=i;idx.textContent=String(i).padStart(2,'0');b.append(idx)
 if(i<=17){
  const img=new Image()
  img.loading='lazy';img.decoding='async';img.alt=''
  img.src='../media/parts/'+encodeURIComponent(name.replaceAll(' ','-'))+'.webp'
  b.append(img)
 }
 b.append(name);b.onclick=()=>show(i);nav.append(b)
 })
 for(const el of [$('#prev'),$('#next')])el.disabled=visible.length<2
 if(!visible.length)nav.textContent='Нет совпадений'
 else if(!visible.includes(id))show(visible[0])
 else nav.querySelector('[value="'+id+'"]').setAttribute('aria-pressed',true)
}
$('#query').oninput=list;$('#group').onchange=list
for(const d of [-1,1])$(d<0?'#prev':'#next').onclick=()=>{
 show(visible[(visible.indexOf(id)+d+visible.length)%visible.length]);$('nav [aria-pressed=true]').scrollIntoView({block:'nearest'})}
get('models.json').then(r=>r.json()).then(data=>{items=data;list()}).catch(()=>status.textContent='Каталог недоступен')
