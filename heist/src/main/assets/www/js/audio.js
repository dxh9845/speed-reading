// Everything you hear is synthesised: a sneaky jazz trio that speeds up when you're chased.
let ac, out, noise, timer, step = 0, next = 0, mood = 0, on = true;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export function startAudio() {
  if (ac) { if (ac.state === 'suspended' && on) ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); out = ac.createGain(); out.gain.value = on ? 0.5 : 0;
  const comp = ac.createDynamicsCompressor(); out.connect(comp).connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  next = ac.currentTime + 0.1; timer = setInterval(schedule, 40);
}
export function setSound(v) { on = v; if (out) out.gain.value = v ? 0.5 : 0; }
export function pauseAudio(p) { if (!ac) return; if (p) ac.suspend(); else { ac.resume(); } }
export const setMood = (m) => { mood = m; };

function tone(f, t, len, vol, type = 'triangle', slide = 0, cut = 0) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  let n = o; if (cut) { const b = ac.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = cut; o.connect(b); n = b; }
  n.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05);
}
function hiss(t, len, vol, freq, type = 'highpass') {
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = type; b.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 0.5, len + 0.05);
}
// Two-bar phrases in D minor, eight swung quavers a bar. Zero is a rest.
const BASS = [[38, 0, 41, 0, 45, 0, 44, 43], [38, 0, 36, 0, 33, 0, 36, 37], [43, 0, 46, 0, 50, 0, 49, 48], [45, 0, 43, 0, 41, 0, 40, 39]];
const VIBES = [[0, 0, 0, 74, 0, 77, 0, 0], [0, 76, 0, 0, 74, 0, 0, 0], [0, 0, 0, 79, 0, 82, 0, 81], [0, 0, 80, 79, 0, 0, 0, 0]];
function schedule() {
  if (ac.state !== 'running') return;
  if (next < ac.currentTime - 0.3) next = ac.currentTime + 0.05;
  while (next < ac.currentTime + 0.15) {
    const bpm = [92, 112, 168][mood], q = 60 / bpm / 2, e = step % 8, bar = Math.floor(step / 8) % 4, t = next;
    const b = BASS[bar][e] || (mood === 2 ? BASS[bar][e - 1] + 12 : 0);
    if (b) { tone(hz(b), t, 0.38, 0.34, 'triangle', 0.985, 700); tone(hz(b + 12), t, 0.09, 0.08, 'sine'); }
    const v = VIBES[bar][e];
    if (v && (mood || Math.floor(step / 32) % 2)) { tone(hz(v), t, 1.1, 0.07, 'sine'); tone(hz(v + 12), t, 0.5, 0.025, 'sine'); }
    hiss(t, 0.05, e % 2 ? 0.05 : 0.025, 7000); if (e === 2 || e === 6) hiss(t, 0.14, 0.05, 2200, 'bandpass');
    if (mood === 1 && e % 4 === 0) tone(62, t, 0.16, 0.25, 'sine', 0.6);
    if (mood === 2) { if (e % 2 === 0) tone(95, t, 0.16, 0.42, 'sine', 0.45); if (e === 2 || e === 6) hiss(t, 0.12, 0.2, 1500); if (e === 0 || e === 3) for (const n of [62, 65, 69]) tone(hz(n), t, 0.16, 0.05, 'sawtooth', 1, 1800); }
    next += q * (e % 2 ? 0.76 : 1.24); step++;
  }
}
const FX = {
  jump: (t) => tone(300, t, 0.14, 0.14, 'triangle', 1.8), jump2: (t) => { tone(420, t, 0.16, 0.14, 'triangle', 1.9); hiss(t, 0.1, 0.06, 1800); },
  leap: (t) => { tone(360, t, 0.3, 0.13, 'triangle', 2.2); hiss(t, 0.22, 0.06, 1200, 'bandpass'); }, glide: (t) => { hiss(t, 0.16, 0.25, 700, 'bandpass'); hiss(t + 0.05, 0.4, 0.06, 500, 'bandpass'); },
  land: (t) => tone(110, t, 0.1, 0.22, 'sine', 0.5), step: (t) => hiss(t, 0.05, 0.07, 900, 'bandpass'), tiptoe: (t) => tone(hz([74, 77, 81][Math.floor(Math.random() * 3)]), t, 0.1, 0.05, 'triangle'),
  grab: (t) => { tone(880, t, 0.12, 0.1, 'sine'); tone(1320, t + 0.05, 0.16, 0.08, 'sine'); }, swipe: (t) => hiss(t, 0.16, 0.2, 1400, 'bandpass'),
  thump: (t) => { tone(150, t, 0.2, 0.5, 'square', 0.4, 900); hiss(t, 0.12, 0.3, 800, 'bandpass'); }, hurt: (t) => { tone(500, t, 0.25, 0.25, 'sawtooth', 0.4, 2000); tone(90, t, 0.2, 0.4, 'sine', 0.5); },
  coin: (t) => { tone(1175, t, 0.07, 0.09, 'square', 1, 4000); tone(1568, t + 0.06, 0.18, 0.09, 'square', 1, 4000); }, lift: (t) => { tone(988, t, 0.1, 0.1, 'sine'); tone(1480, t + 0.07, 0.2, 0.1, 'sine'); },
  prize: (t) => [74, 77, 81, 86].forEach((n, i) => tone(hz(n), t + i * 0.09, 0.35, 0.13)), fanfare: (t) => [62, 65, 69, 74, 69, 74, 77, 81].forEach((n, i) => tone(hz(n), t + i * 0.13, 0.5, 0.16, 'sawtooth', 1, 2400)),
  suspect: (t) => { tone(hz(68), t, 0.16, 0.12, 'sawtooth', 1, 1600); tone(hz(74), t + 0.14, 0.3, 0.12, 'sawtooth', 1.06, 1600); }, spotted: (t) => [62, 68, 74, 80].forEach((n) => tone(hz(n), t, 0.55, 0.12, 'sawtooth', 1, 3000)),
  shutter: (t) => { hiss(t, 0.05, 0.4, 3000); hiss(t + 0.09, 0.07, 0.3, 2000); }, zap: (t) => { tone(1600, t, 0.4, 0.14, 'sawtooth', 0.1); hiss(t, 0.35, 0.3, 2500); }, smoke: (t) => hiss(t, 0.7, 0.4, 500, 'lowpass'),
  bounce: (t) => { tone(150, t, 0.34, 0.4, 'sine', 2.8); tone(300, t + 0.02, 0.26, 0.12, 'triangle', 2.4); hiss(t, 0.08, 0.15, 600, 'bandpass'); }, roll: (t) => hiss(t, 0.3, 0.22, 420, 'bandpass'),
  clang: (t) => { for (const f of [820, 1240, 1870]) tone(f, t, 0.35, 0.1, 'square', 0.98, 5000); hiss(t, 0.05, 0.3, 4000); }, counter: (t) => { tone(1500, t, 0.3, 0.16, 'triangle', 0.6); tone(120, t, 0.25, 0.5, 'sine', 0.5); hiss(t, 0.1, 0.3, 2500); },
  windup: (t) => tone(520, t, 0.16, 0.13, 'sawtooth', 1.7, 2600), whistle: (t) => { for (let k = 0; k < 3; k++) { tone(2300, t + k * 0.13, 0.11, 0.12, 'sine', 1.12); } }, glass: (t) => { for (let k = 0; k < 6; k++) tone(1800 + Math.random() * 2600, t + k * 0.035, 0.16, 0.06, 'triangle'); hiss(t, 0.2, 0.3, 4000); },
  pebble: (t) => { tone(900, t, 0.05, 0.16, 'square', 0.7, 3000); tone(700, t + 0.1, 0.05, 0.1, 'square', 0.7, 3000); }, toss: (t) => hiss(t, 0.14, 0.12, 1600, 'bandpass'), rustle: (t) => { hiss(t, 0.16, 0.2, 1100, 'bandpass'); hiss(t + 0.12, 0.14, 0.14, 1500, 'bandpass'); }, dive: (t) => tone(900, t, 0.4, 0.1, 'triangle', 0.35),
  slam: (t) => { tone(95, t, 0.3, 0.6, 'sine', 0.4); hiss(t, 0.2, 0.35, 500, 'lowpass'); }, swipe2: (t) => hiss(t, 0.16, 0.22, 1900, 'bandpass'), swipe3: (t) => { hiss(t, 0.26, 0.26, 1000, 'bandpass'); tone(240, t, 0.2, 0.1, 'triangle', 1.8); },
  kick: (t) => { tone(190, t, 0.1, 0.3, 'sine', 0.6); tone(430, t + 0.02, 0.18, 0.13, 'triangle', 2); }, dash: (t) => { hiss(t, 0.22, 0.3, 1500, 'bandpass'); tone(520, t, 0.16, 0.08, 'triangle', 2); }, wallrun: (t) => { hiss(t, 0.25, 0.18, 800, 'bandpass'); tone(330, t, 0.2, 0.08, 'triangle', 1.5); },
  press: (t) => { tone(70, t, 0.22, 0.5, 'sine', 0.5); hiss(t, 0.1, 0.25, 1200, 'bandpass'); }, steam: (t) => hiss(t, 0.5, 0.18, 2600), bell: (t) => { for (let k = 0; k < 4; k++) tone(1046, t + k * 0.15, 0.13, 0.12, 'sine', 0.99); }, boom: (t) => { tone(80, t, 0.5, 0.7, 'sine', 0.35); hiss(t, 0.45, 0.45, 600, 'lowpass'); },
  flare: (t) => [81, 86, 93].forEach((n, i) => tone(hz(n), t + i * 0.05, 0.25, 0.11, 'sine')), alarm: (t) => { for (let k = 0; k < 3; k++) tone(660, t + k * 0.2, 0.17, 0.14, 'square', 1.3, 2200); },
  talk: (t) => { for (let i = 0; i < 4; i++) tone(330 + Math.random() * 220, t + i * 0.07, 0.06, 0.06, 'square', 1, 1500); }, tick: (t) => tone(1200, t, 0.04, 0.08, 'square'),
};
export function sfx(name) { if (ac && on && ac.state === 'running' && FX[name]) FX[name](ac.currentTime); }
