const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {fixProbe}=require('../pack-webgl.cjs');
test('battle fallback preserves ordinary colors and garage reflections',()=>{
 const code=fixProbe('function _glUniform4fv(location,count,value){return "original"}');
 assert.equal(fixProbe(code),code);
 let call; const names=['unity_SpecCube0_HDR','unity_SpecCube1_HDR','_Color'];
 const dataset={tankiScene:'Garage'}, heap=[34.49];
 const run=vm.runInNewContext(code+';_glUniform4fv',{HEAPF32:heap,document:{body:{dataset}},
 GLctx:{currentProgram:{uniformArrayNamesById:names},uniform4f:(...args)=>{call=args}},webglGetUniformLocation:i=>i});
 assert.equal(run(0,1,0),'original');
 dataset.tankiScene='SandboxBattle';
 for(const i of [0,1]){run(i,1,0);assert.deepEqual(call,[i,0,1,0,0]);}
 assert.equal(run(2,1,0),'original');
 assert.equal(run(0,2,0),'original');
 heap[0]=1;
 assert.equal(run(0,1,0),'original');
});

test('WebGL samples are reused only on the same Unity draw buffer until an attachment or storage change',()=>{
 const {cacheSamples}=require('../pack-webgl.cjs');
 const names=['CompressedTexImage2D','CompressedTexImage3D','CopyTexImage2D',
  'DeleteFramebuffers','DeleteRenderbuffers','DeleteTextures','FramebufferRenderbuffer',
  'FramebufferTexture2D','FramebufferTextureLayer','GenerateMipmap','RenderbufferStorage',
  'RenderbufferStorageMultisample','TexImage2D','TexImage3D','TexStorage2D','TexStorage3D'];
 const getter='function read(name_){var result=GLctx.getParameter(name_);return result}';
 const bindings=names.map(n=>'function _gl'+n+'(x){return x}').join('');
 assert.equal(cacheSamples(getter),getter);
 const code=cacheSamples(getter+bindings);
 assert.equal(cacheSamples(code),code);
 let fbo={},samples=0,calls=0,lost=false;
 const ctx={isContextLost:()=>lost,getParameter:n=>{
  if(n===36006)return fbo;
  if(n!==32937)return n;
  calls++;return samples;
 }};
 const sandbox={GLctx:ctx};vm.runInNewContext(code,sandbox);
 const read=()=>sandbox.read(32937);
 assert.equal(read(),0);assert.equal(read(),0);assert.equal(calls,1);
 assert.equal(sandbox.read(1234),1234);
 for(const key of names){
  assert.equal(sandbox['_gl'+key](17),17);
  samples=samples===0?4:0;
  const prev=calls;
  assert.equal(read(),samples);assert.equal(read(),samples);assert.equal(calls,prev+1,key);
 }
 fbo={};samples=2;assert.equal(read(),2);
 fbo=null;samples=0;assert.equal(read(),0);samples=4;assert.equal(read(),4);
 fbo={};assert.equal(read(),4);lost=true;samples=null;assert.equal(read(),null);
 lost=false;fbo={};samples=0;assert.equal(read(),0);
});
