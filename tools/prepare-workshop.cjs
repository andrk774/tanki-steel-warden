// Convert the local, uncompressed GLB collection to Unity editor inputs.
// No URLs, authentication data or game files are requested from the network.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const project = path.resolve(__dirname, '..');
assert(process.argv[2], 'Usage: node tools/prepare-workshop.cjs <Models directory>');
const source = path.resolve(process.argv[2]);
const dest = path.join(project,'Library/WorkshopImport');
fs.mkdirSync(dest,{recursive:true});
const entries = JSON.parse(fs.readFileSync(path.join(source,'catalog.json'),'utf8'));
const times = (n,f) => Array.from({length:n},(_,i)=>f(i));
function geometry(id) {
  assert(/^(Hull|Turret|Garage|Other)_\d{4}(_\w+)?$/.test(id));
  const file = fs.readFileSync(path.join(source,id,id+'.glb'));
  assert.equal(file.toString('ascii',0,4),'glTF');
  const end = 20+file.readUInt32LE(12);
  const gl = JSON.parse(file.toString('utf8',20,end));
  function read(i) {
    const a=gl.accessors[i],v=gl.bufferViews[a.bufferView],width={VEC3:3,VEC2:2,SCALAR:1}[a.type];
    assert(!v.byteStride && width && [5126,5123].includes(a.componentType));
    const start=end+8+(v.byteOffset||0)+(a.byteOffset||0);
    return times(a.count*width,k=>a.componentType===5126?file.readFloatLE(start+k*4):file.readUInt16LE(start+k*2));
  }
  // Flatten static transforms and mirror glTF's -Z forward into Unity's +Z.
  const mul=(a,b)=>times(16,i=>{
    const j=i%4,k=i-j;
    return a[j]*b[k]+a[j+4]*b[k+1]+a[j+8]*b[k+2]+a[j+12]*b[k+3];
  });
  const parts=[],markers=[];
  function visit(i,parent) {
    const n=gl.nodes[i],m=parent?mul(parent,n.matrix):n.matrix;
    function vector(x,y,z,w) {
      return times(3,k=>(k===2?-1:1)*(m[k]*x+m[k+4]*y+m[k+8]*z+m[k+12]*w));
    }
    if(/^(mount|muzzle.*)$/.test(n.name))markers.push({name:n.name,pos:vector(0,0,0,1)});
    if(n.mesh!=null && !/^(cam0|cam_t0|shell|emptyshell|rkt)$/i.test(n.name)){
      for (const [slot,p] of gl.meshes[n.mesh].primitives.entries()) {
        const a=p.attributes, pos=read(a.POSITION),uv=read(a.TEXCOORD_0);
        const normals=a.NORMAL==null?[]:read(a.NORMAL);
        const idx=read(p.indices);
        // Split submeshes so the two track materials can move independently.
        const remap=new Map(),points=[],tex=[],dirs=[],triangles=[];
        for(let j=0;j<idx.length;j++) {
          const k=idx[j+(j%3===1?1:j%3===2?-1:0)];
          if(!remap.has(k)) {
            remap.set(k,remap.size);
            points.push(...vector(...pos.slice(k*3,k*3+3),1));
            if(normals.length)dirs.push(...vector(...normals.slice(k*3,k*3+3),0));
            tex.push(uv[2*k],1-uv[2*k+1]);
          }
          triangles.push(remap.get(k));
        }
        const belt=n.name==='hull'&&slot>0;
        const name=belt?(points[0]<0?'Left belt':'Right belt'):n.name;
        const material=gl.materials[p.material].name;
        const image=id.startsWith('Garage')?material.replace('.webp',''):belt?'tracks':'lightmap';
        assert(/^[a-z0-9_]+$/.test(image));
        parts.push({name,image,points,tex,dirs,triangles});
      }
    }
    for(const child of n.children||[])visit(child,m);
  }
  visit(0);
  return {id,markers,parts};
}
async function prepare(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage();
    await page.route('**/*',route=>route.abort());
    for (const {id} of entries) {
      const model=geometry(id);
      const files=[...new Set(model.parts.map(p=>p.image))];
      for(const name of files){
        const data=fs.readFileSync(path.join(source,id,'Textures',name+'.webp')).toString('base64');
        const png=await page.evaluate(async ({data,max})=>{
          const img=new Image();
          img.src='data:image/webp;base64,'+data;
          await img.decode();
          const c=document.createElement('canvas'),s=Math.min(1,max/Math.max(img.width,img.height));
          c.width=Math.round(s*img.width);c.height=Math.round(s*img.height);
          const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(img,0,0,c.width,c.height);
          return c.toDataURL('image/png').split(',')[1];
        },{data,max:name==='gar1'?2048:id.startsWith('Garage')?1024:512});
        fs.writeFileSync(path.join(dest,id+'_'+name+'.png'),Buffer.from(png,'base64'));
      }
      fs.writeFileSync(path.join(dest,id+'.json'),JSON.stringify(model));
    }
    const ids=entries.map(r=>r.id).sort();
    assert.equal(new Set(ids).size,28);
    fs.writeFileSync(path.join(dest,'manifest.json'),JSON.stringify({ids}));
    console.log('Prepared '+ids.length+' local models in '+dest);
  } finally {await browser.close();}
}
prepare().catch(e=>{console.error(e);process.exitCode=1;});
