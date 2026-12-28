const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('focus reset releases pad capture and permits a new pointer without ghost movement',()=>{
 const source=fs.readFileSync('Assets/WebGLTemplates/TankiGarage/pilot.js','utf8');
 const code=source.slice(source.indexOf(' function pad(label'),source.indexOf(" pad('↕"));
 const captures=new Set(),properties=new Map(),moves=[],buttons=[];
 const context={padResets:[],layoutEpoch:0,axis:x=>x,tr:x=>x,canvas:()=>({focus(){}}),
  overlay:{append:b=>buttons.push(b)},el:()=>({setAttribute(){},setPointerCapture:id=>captures.add(id),
   hasPointerCapture:id=>captures.has(id),releasePointerCapture:id=>captures.delete(id),
   getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
   style:{setProperty:(k,v)=>properties.set(k,v),removeProperty:k=>properties.delete(k)}})};
 vm.createContext(context);vm.runInContext(code,context);
 context.pad('move','drive',(x,y)=>moves.push([x,y]),()=>moves.push([0,0]));
 const b=buttons[0],event=id=>({pointerId:id,clientX:75,clientY:0,preventDefault(){}});
 b.onpointerdown(event(1));assert.equal(captures.size,1);
 context.padResets.forEach(reset=>reset());assert.equal(captures.size,0);assert.equal(properties.size,0);
 const count=moves.length;b.onpointermove(event(1));b.onpointerup(event(1));assert.equal(moves.length,count);
 b.onpointerdown(event(2));assert.equal(captures.has(2),true);b.onpointercancel(event(2));
 assert.equal(captures.size,0);assert.deepEqual(moves.at(-1),[0,0]);
});
