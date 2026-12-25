'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fix=require('../scripts/fix-web-audio.cjs');
const original='if(source.loop){t=(t-source.loopStart)%(source.loopEnd-source.loopStart)+source.loopStart}this.source.start(startTime,startOffset);return t';
test('WebGL full buffer loop and custom region survive pause, missing times are finite',()=>{
 const code=fix(original);assert.equal(fix(code),code);
 const channel={source:{start(a,b){assert.equal(a,7);assert.equal(b,0)}}};
 const position=new Function('source','t','startTime','startOffset','WEBAudio',code);
 for(const [end,duration,expected] of [[0,3,2],[2,5,1],[0,0,5]]){
  assert.equal(position.call(channel,{loop:true,loopStart:0,loopEnd:end,buffer:{duration}},5,NaN,Infinity,{audioContext:{currentTime:7}}),expected);
 }
});
