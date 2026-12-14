// Tiny WebAudio synth: lantern chimes, splashes and thuds. No audio files.
let ctx = null, enabled = true;
export function setSound(on) { enabled = on; }
export function soundOn() { return enabled; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!enabled) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, gain = 0.1, delay = 0) {
  if (!enabled) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  const g = a.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}
export const sfx = {
  select() { tone(880, 0.09, 'sine', 0.06); tone(1320, 0.12, 'sine', 0.04, null, 0.05); },
  move() { noise(0.16, 0.05); tone(330, 0.12, 'triangle', 0.05, 440); },
  hit() { noise(0.18, 0.16); tone(160, 0.2, 'square', 0.07, 70); },
  crit() { noise(0.25, 0.2); tone(1200, 0.25, 'sawtooth', 0.06, 300); },
  miss() { noise(0.12, 0.06); tone(700, 0.14, 'sine', 0.05, 380); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, null, i * 0.09)); },
  ability() { tone(440, 0.3, 'triangle', 0.1, 990); noise(0.3, 0.06, 0.05); },
  death() { tone(392, 0.5, 'triangle', 0.1, 98); noise(0.4, 0.08); },
  turn() { tone(659, 0.16, 'sine', 0.07); tone(988, 0.22, 'sine', 0.07, null, 0.12); },
  wave() { noise(0.7, 0.22); tone(90, 0.7, 'sine', 0.14, 45); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.16)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.1, null, i * 0.2)); },
};
