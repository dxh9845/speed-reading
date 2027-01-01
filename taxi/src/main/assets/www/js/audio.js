// Every sound is synthesised, including the (original) soundtrack.
let ctx, master, music, sfx, engine, noiseBuf, step = 0, nextT = 0, timer = 0;
const hz = n => 440 * 2 ** ((n - 69) / 12);

export function startAudio(opts) {
  if (ctx) { ctx.resume(); return; }
  const C = self.AudioContext || self.webkitAudioContext;
  if (!C) return;
  ctx = new C();
  master = ctx.createDynamicsCompressor(); master.connect(ctx.destination);
  music = ctx.createGain(); sfx = ctx.createGain(); music.connect(master); sfx.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const f = ctx.createBiquadFilter(), g = ctx.createGain(), a = ctx.createOscillator(), b = ctx.createOscillator();
  a.type = 'sawtooth'; b.type = 'square'; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0;
  a.connect(f); b.connect(f); f.connect(g); g.connect(sfx); a.start(); b.start();
  const s = ctx.createBufferSource(), sf = ctx.createBiquadFilter(), sg = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; sf.type = 'bandpass'; sf.frequency.value = 1500; sf.Q.value = 3; sg.gain.value = 0;
  s.connect(sf); sf.connect(sg); sg.connect(sfx); s.start();
  engine = { f, g, a, b, sg };
  setVolumes(opts); nextT = ctx.currentTime + 0.1; timer = setInterval(sequence, 40);
}
export function setVolumes(o) { if (ctx) { music.gain.value = o.music ? 0.5 : 0; sfx.gain.value = o.sfx ? 0.8 : 0; } }
export const suspendAudio = () => ctx && ctx.suspend();
export const resumeAudio = () => ctx && ctx.resume();

export function engineSound(speed, throttle, skid, boost, on) {
  if (!engine) return;
  const v = Math.abs(speed), gear = Math.min(4, Math.floor(v / 9)), rev = (v - gear * 9) / 9, t = ctx.currentTime;
  const n = 48 + Math.min(1, rev) * 55 + gear * 7 + (boost ? 25 : 0);
  engine.a.frequency.setTargetAtTime(n, t, 0.05); engine.b.frequency.setTargetAtTime(n / 2, t, 0.05);
  engine.f.frequency.setTargetAtTime(260 + v * 16 + (throttle ? 260 : 0), t, 0.08);
  engine.g.gain.setTargetAtTime(on ? 0.1 : 0, t, 0.08); engine.sg.gain.setTargetAtTime(on ? Math.min(0.22, skid) : 0, t, 0.05);
}

function tone(type, from, to, dur, vol, t = ctx.currentTime, out = sfx) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur);
}
function hiss(freq, dur, vol, t = ctx.currentTime, out = sfx) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = freq > 4000 ? 'highpass' : 'lowpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, dur);
}

export function play(name, k = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime, run = (ns, gap, type = 'triangle') => ns.forEach((n, i) => tone(type, hz(n), hz(n), 0.22, 0.25, t + i * gap));
  ({
    pickup: () => run([67, 72, 76], 0.07), drop: () => run([72, 76, 79, 84, 88], 0.07), fail: () => run([60, 56, 51], 0.14, 'sawtooth'),
    near: () => tone('sine', 700 + k * 90, 1300 + k * 90, 0.16, 0.2), stunt: () => run([79, 84], 0.05), tick: () => tone('square', 1100, 1100, 0.05, 0.1),
    crash: () => { hiss(900, 0.35, Math.min(0.9, k / 25)); tone('square', 130, 38, 0.25, 0.35); }, crate: () => { hiss(2500, 0.12, 0.3); tone('triangle', 260, 120, 0.1, 0.3); },
    land: () => { hiss(500, 0.2, 0.5); tone('sine', 110, 45, 0.18, 0.5); }, boost: () => { hiss(3000, 0.5, 0.25); tone('sawtooth', 160, 520, 0.4, 0.1); },
    hop: () => tone('sine', 220, 520, 0.16, 0.3), launch: () => { hiss(1800, 0.5, 0.4); tone('sawtooth', 90, 300, 0.35, 0.16); },
    horn: () => { tone('square', 392, 392, 0.22, 0.08); tone('square', 494, 494, 0.22, 0.08); },
  })[name]?.();
}

/** A few mumbled syllables. Small people sound higher; cross ones growl downwards. */
export function babble(pitch, cross) {
  if (!ctx || ctx.state !== 'running') return;
  for (let i = 0, n = 3 + Math.floor(Math.random() * 3); i < n; i++) { const f = pitch * (0.85 + Math.random() * 0.35); tone(cross ? 'sawtooth' : 'triangle', f, f * (cross ? 0.72 : 1.18), 0.09, cross ? 0.09 : 0.2, ctx.currentTime + i * 0.105); }
}

// Soundtrack: a sixteen-step groove over four chords, with the lead line
// improvised from the chord each bar so it never loops exactly.
const CHORDS = [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [57, 60, 64, 67]], BASS = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
let lead = [];
function sequence() {
  if (!ctx || ctx.state !== 'running') return;
  if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime;
  while (nextT < ctx.currentTime + 0.15) {
    const s = step % 16, bar = Math.floor(step / 16), ch = CHORDS[Math.floor(bar / 2) % 4], t = nextT;
    if (s === 0) lead = Array.from({ length: 16 }, (_, i) => (Math.random() < (i % 4 === 2 ? 0.7 : 0.28) && bar % 8 > 1 ? ch[Math.floor(Math.random() * 4)] + 24 : 0));
    if (s % 4 === 0) tone('sine', 130, 42, 0.16, 0.55, t, music);
    if (s % 8 === 4) hiss(3600, 0.13, 0.28, t, music);
    if (s % 2) hiss(8000, 0.04, 0.12, t, music);
    if (BASS[s]) tone('sawtooth', hz(ch[0] - 12), hz(ch[0] - 12), 0.15, 0.22, t, music);
    if (s % 8 === 3 || s % 8 === 6) ch.forEach(n => tone('triangle', hz(n + 12), hz(n + 12), 0.12, 0.07, t, music));
    if (lead[s]) tone('square', hz(lead[s]), hz(lead[s]), 0.14, 0.05, t, music);
    step++; nextT += 60 / 144 / 4;
  }
}
