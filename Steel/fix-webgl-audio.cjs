// Unity 2021.3 WebAudio estimates loop position with modulo (loopEnd-loopStart).
// WebAudio's loopEnd=0 means buffer duration, not an empty loop. Unity's
// calculation produces NaN for runtime AudioClips when a channel is virtualized.
function fixLoopPosition(source) {
  const marker = '// TANKI_WEB_AUDIO_LOOP_DURATION';
  if (source.includes(marker)) return source;
  const original = /if\s*\(source\.loop\s*&&\s*t\s*>=\s*source\.loopStart\)\s*\{\s*t\s*=\s*\(t\s*-\s*source\.loopStart\)\s*%\s*\(source\.loopEnd\s*-\s*source\.loopStart\)\s*\+\s*source\.loopStart;?\s*\}/g;
  let replacements = 0;
  const patched = source.replace(original, () => {
    replacements++;
    return `${marker}
  var loopEnd = source.loopEnd > 0 ? source.loopEnd : (source.buffer ? source.buffer.duration : 0);
  var loopLength = loopEnd - source.loopStart;
  if (source.loop && loopLength > 0 && t >= source.loopStart) {
   t = (t - source.loopStart) % loopLength + source.loopStart;
  }`;
  });
  if (replacements !== 1) throw new Error('Unity audio runtime changed: review loop-position workaround before packaging');
  return patched;
}
module.exports = { fixLoopPosition };
