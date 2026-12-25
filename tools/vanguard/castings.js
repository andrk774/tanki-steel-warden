// Shared with Unity's Forge27.CastingData. Only download the selected level.
import * as T from 'three'

const surfaces=new Map()
export function tile(id){
 if(!surfaces.has(id)){
  const request=new T.TextureLoader().loadAsync('steel/'+id+'.jpg').then(s=>{
   s.wrapS=s.wrapT=T.MirroredRepeatWrapping
   return s
  }).catch(e=>{surfaces.delete(id);throw e})
  surfaces.set(id,request)
 }
 return surfaces.get(id)
}
function enamel(lacquer,alloy){
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.23})
 mat.onBeforeCompile=shader=>{
  shader.uniforms.paintMask={value:lacquer}
  shader.uniforms.steelMask={value:alloy}
  shader.vertexShader='attribute float kind;varying vec3 swUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 a=abs(normal);
    swUV=vec3((a.y>.64?position.xz:a.z>a.x?position.xy:position.zy)*.56,kind);
  `)
  shader.fragmentShader='uniform sampler2D paintMask,steelMask; varying vec3 swUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 grain=texture2D(paintMask,swUV.xy).rgb;
    vec3 steel=texture2D(steelMask,swUV.xy*1.45).rgb;
    vec3 paint=diffuseColor.rgb*clamp(.93+(grain.g-.42)*4.2,.31,1.84);
    paint=mix(paint,vec3(.12,.044,.016),clamp((grain.r-grain.g-.063)*5.6,0.,.84));
    paint=mix(paint,vec3(.22,.245,.275)*(.55+steel.r),smoothstep(.34,.54,grain.b));
    diffuseColor.rgb=mix(diffuseColor.rgb*clamp(.37+1.57*steel,.37,1.6),paint,step(.84,swUV.z));
  `).replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    totalEmissiveRadiance+=diffuseColor.rgb*2.6*step(.04,swUV.z)*(1.-step(.47,swUV.z));
  `)
 }
 return mat
}
async function casting(name,lite,mat){
 const r=await fetch('steel/'+name+(lite?'-1':'-0')+'.bin')
 if(!r.ok)throw Error(name)
 const bytes=await r.arrayBuffer(),data=new DataView(bytes)
 const n=data.getUint32(0,true),count=data.getUint32(4,true)
 if(n<3||n>65535||count%3||bytes.byteLength!==8+16*n+count*2)throw Error(name)
 const pos=new Float32Array(n*3),normal=new Float32Array(n*3),rgb=new Float32Array(n*3),kind=new Uint8Array(n)
 const color=new T.Color()
 for(let i=0,o=8;i<n;i++,o+=16){
  for(let j=0;j<3;j++){
   pos[i*3+j]=data.getInt16(o+2*j,true)/8000
   normal[i*3+j]=data.getInt16(o+6+2*j,true)/32767
  }
  color.setRGB(data.getUint8(o+12)/255,data.getUint8(o+13)/255,data.getUint8(o+14)/255,T.SRGBColorSpace).toArray(rgb,i*3)
  kind[i]=data.getUint8(o+15)
 }
 const geo=new T.BufferGeometry()
 for(const [key,v] of Object.entries({position:pos,normal,color:rgb}))geo.setAttribute(key,new T.BufferAttribute(v,3))
 geo.setAttribute('kind',new T.BufferAttribute(kind,1,true))
 geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes,8+16*n,count),1))
 return new T.Mesh(geo,mat)
}
function undercarriage(group,wheel,length,lite,alloy){
 const wheels=new T.InstancedMesh(wheel.geometry,wheel.material,10)
 const along=lite?12:20,end=lite?5:8,span=1.87*length,r=.468
 const pad=new T.BoxGeometry(.624,.11,2*span/along*.965)
 const tread=new T.MeshStandardMaterial({color:0x687480,metalness:.49,roughness:.49})
 tread.onBeforeCompile=shader=>{
  shader.uniforms.steelMask={value:alloy}
  shader.vertexShader='varying vec2 vPad;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vPad=uv;')
  shader.fragmentShader='varying vec2 vPad; uniform sampler2D steelMask;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 z=abs(vPad-.5);
   float ridge=1.-smoothstep(.07,.15,z.y);
   float rim=smoothstep(.36,.43,z.x);
   vec2 pin=z-vec2(.39,.21);
   float bolt=1.-smoothstep(.003,.007,dot(pin,pin));
   diffuseColor.rgb*=texture2D(steelMask,vPad*vec2(.63,.19)).rgb*(.82+2.74*ridge+1.19*rim+3.2*bolt);
  `)
 }
 const links=new T.InstancedMesh(pad,tread,4*(along+end))
 const part=new T.Object3D()
 let k=0,u=0
 for(const x of [-1.455,1.455]){
  for(let j=-2;j<=2;j++){
   part.position.set(x,.533,j*span*.5)
   part.rotation.set(0,0,0)
   part.scale.setScalar(Math.min(1.19,span/.68*.5));part.updateMatrix()
   wheels.setMatrixAt(u++,part.matrix)
  }
  function add(y,z,angle,stretch=1){
   part.position.set(x,y+.533,z);part.rotation.x=angle
   part.scale.set(1,1,stretch);part.updateMatrix();links.setMatrixAt(k++,part.matrix)
  }
  for(const s of [-1,1]){
   for(let j=0;j<along;j++)add(s*r,span*((j+.5)*2/along-1),0)
   for(let j=0;j<end;j++){
    const a=(j+.5)*Math.PI/end
    add(r*Math.cos(a),s*(span+r*Math.sin(a)),s*a,Math.PI*r*along/(2*span*end))
   }
  }
 }
 group.add(wheels,links)
}
export async function tank(id,lite,partOnly=false){
 const hull=id<=7?id:6,gun=id<=7?8:id,length=.813+hull*.0175,mount=1.735
 const twin=gun===9||gun===14
 const muzzle=[2.93,2.89,3.69,2.19,2.89,2.9,2.9,3.7,2.2,2.9][gun-8]
 const [lacquer,alloy]=await Promise.all([tile('Lacquer'),tile('Alloy')])
 const mat=enamel(lacquer,alloy)
 const [body,wheel,tower,bore]=await Promise.all([
  hull===3?'VanguardBody':hull===6?'VanguardHeavy':'Steel35Hull'+hull,'Steel35Bogey',
  'Steel35Cupola'+gun,
  gun===8?'VanguardBarrel':'Steel35Bore'+gun
 ].map(name=>casting(name,lite,mat)))
 const ground=new T.Group(),arm=new T.Group(),gunGroup=new T.Group()
 body.scale.z=length
 ground.add(body);undercarriage(ground,wheel,length,lite,alloy)
 arm.add(tower)
 for(const x of twin?[-.32,.32]:[0]){
  const tube=bore.clone()
  tube.scale.set(twin?.73:1,twin?.73:1,(muzzle-.72)/3.629)
  tube.position.set(x,gun===8?.53:.48,.72);gunGroup.add(tube)
 }
 for(const o of [arm,gunGroup])o.position.set(0,mount,-.273*length)
 return partOnly?(id<=7?[ground]:[arm,gunGroup]):[ground,arm,gunGroup]
}
