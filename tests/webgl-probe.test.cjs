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
