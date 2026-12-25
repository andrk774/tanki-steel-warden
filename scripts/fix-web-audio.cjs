'use strict';
// Unity 2021 WebGL uses loopEnd=0 for "end of buffer". Modulo zero
// corrupts the pause offset and prevents AudioBufferSourceNode.start().
module.exports=function fixWebAudio(script){
 const wrap='t=(t-source.loopStart)%(source.loopEnd-source.loopStart)+source.loopStart';
 if(!script.includes(wrap))return script;
 const start='this.source.start(startTime,startOffset);';
 if(!script.includes(start))throw Error('Review WebAudio channel implementation');
 return script.replace(wrap,
  'var span=(source.loopEnd>source.loopStart?source.loopEnd:(source.buffer&&source.buffer.duration))-source.loopStart;if(span>0)t=(t-source.loopStart)%span+source.loopStart')
  .replace('if(curPosition>=0){source.playbackStartTime=', 'if(curPosition>=0&&newPitch>0){source.playbackStartTime=')
  .replace(start,'if(!Number.isFinite(startTime))startTime=WEBAudio.audioContext.currentTime;if(!Number.isFinite(startOffset))startOffset=0;'+start);
};
