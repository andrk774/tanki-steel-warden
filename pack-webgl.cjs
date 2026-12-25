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
module.exports = { pack, fixProbe };
// Skip magenta fallback reflections in headless WebGL battle scenes only.
function fixProbe(s){
 const from='function _glUniform4fv(location,count,value){';
 if(!s.includes(from))throw Error('Expected Unity WebGL2 binding missing');
 if(s.includes('/*BattleProbe*/'))return s;
 return s.replace(from,from+'/*BattleProbe*/if(count===1&&HEAPF32[value>>2]>30&&GLctx.currentProgram){var probe=GLctx.currentProgram.uniformArrayNamesById[location];if((probe==="unity_SpecCube0_HDR"||probe==="unity_SpecCube1_HDR")&&/Battle$/.test(document.body.dataset.tankiScene)){GLctx.uniform4f(webglGetUniformLocation(location),0,1,0,0);return}}');
}
