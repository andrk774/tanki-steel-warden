const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { pipeline } = require('node:stream/promises');
const { fixLoopPosition } = require('./fix-webgl-audio.cjs');
async function pack() {
  const root = path.join(__dirname, 'Builds', fs.existsSync(path.join(__dirname,'Builds/WebGLStaging/index.html'))?'WebGLStaging':'WebGL', 'Build');
  require('./size-webgl.cjs')(root);
  const files = fs.readdirSync(root).filter(name => /\.(data|wasm|js)$/.test(name));
  const report = [];
  for (const name of files) {
    const file = path.join(root, name), target = file + '.gz';
    if (name.endsWith('.framework.js')) {
      const source = fs.readFileSync(file, 'utf8');
      const patched = fixProbe(fixLoopPosition(source));
      if (patched !== source) fs.writeFileSync(file, patched);
    }
    const fresh = sidecar => fs.existsSync(sidecar) && fs.statSync(sidecar).mtimeMs >= fs.statSync(file).mtimeMs;
    if (!fresh(target)) {
      await pipeline(fs.createReadStream(file), zlib.createGzip({ level: 6 }), fs.createWriteStream(target + '.tmp'));
      fs.renameSync(target + '.tmp', target);
    }
    if (!fresh(file + '.br')) {
      await pipeline(fs.createReadStream(file), zlib.createBrotliCompress({params:{[zlib.constants.BROTLI_PARAM_QUALITY]:9}}), fs.createWriteStream(file + '.br.tmp'));
      fs.renameSync(file + '.br.tmp', file + '.br');
    }
    report.push({ name, original: fs.statSync(file).size, gzip: fs.statSync(target).size, brotli: fs.statSync(file + '.br').size });
  }
  fs.writeFileSync(path.join(__dirname, 'Builds', 'compression-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
}
if (require.main === module) pack().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { pack, fixProbe, cacheSamples };
// Skip magenta fallback reflections in headless WebGL battle scenes only.
function fixProbe(s){
 s=cacheSamples(s);
 const from='function _glUniform4fv(location,count,value){';
 if(!s.includes(from))throw Error('Expected Unity WebGL2 binding missing');
 if(s.includes('/*BattleProbe*/'))return s;
 return s.replace(from,from+'/*BattleProbe*/if(count===1&&HEAPF32[value>>2]>30&&GLctx.currentProgram){var probe=GLctx.currentProgram.uniformArrayNamesById[location];if((probe==="unity_SpecCube0_HDR"||probe==="unity_SpecCube1_HDR")&&/Battle$/.test(document.body.dataset.tankiScene)){GLctx.uniform4f(webglGetUniformLocation(location),0,1,0,0);return}}');
}

// ANGLE may drain the GPU queue on every GL_SAMPLES request. Cache the last
// complete draw framebuffer's sample count in this Unity binding only. Never
// infer a count from quality presets or reuse it across framebuffer changes.
function cacheSamples(source) {
 const get='var result=GLctx.getParameter(name_);';
 if(!source.includes(get)||source.includes('/*WardenSamples*/'))return source;
 const operations=[
  'CompressedTexImage2D','CompressedTexImage3D','CopyTexImage2D',
  'DeleteFramebuffers','DeleteRenderbuffers','DeleteTextures',
  'FramebufferRenderbuffer','FramebufferTexture2D','FramebufferTextureLayer',
  'GenerateMipmap','RenderbufferStorage','RenderbufferStorageMultisample',
  'TexImage2D','TexImage3D','TexStorage2D','TexStorage3D'
 ];
 const changes=new RegExp('function _gl('+operations.join('|')+')\\([^)]*\\)\\{','g');
 // Leave other engine bindings alone if any invalidation hook is missing.
 if(new Set(Array.from(source.matchAll(changes),m=>m[1])).size!==operations.length)return source;
 return source.replace(changes,'$&GLctx.wardenFbo=null;').replace(get,`/*WardenSamples*/var result;
 if(name_===32937&&!GLctx.isContextLost()){
  var drawFbo=GLctx.getParameter(36006);
  if(drawFbo&&drawFbo===GLctx.wardenFbo) result=GLctx.wardenSamples;
  else {
   result=GLctx.getParameter(name_);
   if(drawFbo&&typeof result==="number"){
    GLctx.wardenFbo=drawFbo;
    GLctx.wardenSamples=result;
   }
  }
 }else result=GLctx.getParameter(name_);`);
}
