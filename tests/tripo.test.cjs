'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const resource = name => readFileSync('Assets/TankiIntegration/Runtime/Resources/' + name);
for (const id of ['Hunter','Titan']) {
  test(id + ' UV seams preserve every SW01 triangle and its palette', () => {
    const src = resource('Warden'+id+'.bytes');
    const uv = resource('Tripo'+id+'.bytes');
    assert.equal(src.toString('ascii',0,4),'SW01');
    assert.equal(uv.toString('ascii',0,4),'UV01');
    assert.deepEqual(uv.subarray(4,36), createHash('sha256').update(src).digest());
    let a = 4, b = 36;
    for (const part of ['armor','tower','tube','wheel','shoe','hatch','arm']) {
      const n = src.readUInt32LE(a), k = src.readUInt32LE(a+4);
      const split = uv.readUInt32LE(b);
      a += 8 + n*25;
      b += 4;
      assert.ok(split > 0 && split <= 65535,part);
      const ids = Array.from({length:split},(_,i)=>uv.readUInt16LE(b+2*i));
      assert.ok(ids.every(j=>j<n),part);
      b += split*2;
      for(let i=0;i<split*2;i++,b+=4) {
        const x = uv.readFloatLE(b);
        assert.ok(x>=0 && x<=1,part);
      }
      for(let i=0;i<k;i++,a+=2,b+=2)
        assert.equal(ids[uv.readUInt16LE(b)],src.readUInt16LE(a),part);
    }
    assert.equal(a,src.length);
    assert.equal(b,uv.length);
  });
  test(id+' paired color and packed linear surface maps',()=>{
    for (const kind of ['Color','Surface']) {
      const name = 'Tripo'+id+kind+'.png';
      const png = resource(name);
      assert.equal(png.readUInt32BE(16),2048);
      assert.equal(png.readUInt32BE(20),2048);
      assert.equal(png[25],kind==='Color'?2:6);
      const meta = resource(name+'.meta').toString();
      assert.ok(meta.includes('sRGBTexture: '+(kind==='Color'?1:0)));
      assert.match(meta,/maxTextureSize: 2048/);
    }
  });
}
