import * as T from '../vendor/three.min.js';
import { buildCity, layout, heightAt, baseHeight, route, randomStop, inBuilding, beside, landAt, roadworks } from './citymap.js';
import { MAPS, THEMES, defineMap } from './maps.js';
import { createCab, stepCab } from './vehicle.js';
import * as rules from './rules.js';
import { buildScenery, sign } from './scenery.js';
import { cabModel, vertexLambert } from './models.js';
import { inventPerson } from './people.js';
import { createFigure } from './figure.js';
import { createTraffic } from './traffic.js';
import { createInput } from './input.js';
import { startAudio, setVolumes, suspendAudio, resumeAudio, engineSound, play, babble } from './audio.js';

const $ = s => document.querySelector(s), body = document.body;
const pick = a => a[Math.floor(Math.random() * a.length)];
const buzz = ms => { try { if (opt.haptics) navigator.vibrate?.(ms); } catch { /* not supported */ } };

// ---- saved options ---------------------------------------------------------
const store = { get(k) { try { return JSON.parse(localStorage.getItem('lantern.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('lantern.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const opt = { autoGas: false, steering: 1, stick: true, music: true, sfx: true, haptics: true, lefty: false, high: true, ...store.get('options') };
// Best scores are kept per town and per way of playing.
const bestKey = () => 'best.' + where + (mode.id === 'shift' ? '' : '.' + mode.id);
const best = (k = bestKey()) => store.get(k) || (k === 'best.wickport' && store.get('best')) || 0;
let mode = rules.MODES.find(m => m.id === store.get('mode')) || rules.MODES[0], spec = rules.CABS.find(c => c.id === store.get('cab')) || rules.CABS[0];
let where = MAPS.some(m => m.id === store.get('map')) ? store.get('map') : 'wickport', seed = store.get('seed') || 5;
const OPTIONS = [['autoGas', 'Auto gas'], ['music', 'Music'], ['sfx', 'Sound'], ['haptics', 'Vibration'], ['lefty', 'Swap sides'], ['high', 'Shadows']];
function layoutButton() {
  const b = document.createElement('button'); b.textContent = `Controls: ${opt.stick ? 'stick' : 'pedals'}`;
  b.onclick = () => { opt.stick = !opt.stick; store.set('options', opt); applyOptions(); }; return b;
}
function steeringButton() {
  const b = document.createElement('button'); b.textContent = `Steering: ${['gentle', 'normal', 'quick'][opt.steering]}`;
  b.onclick = () => { opt.steering = (opt.steering + 1) % 3; store.set('options', opt); applyOptions(); }; return b;
}
function applyOptions() {
  body.dataset.autogas = +opt.autoGas; body.dataset.stick = +opt.stick; input.stick = opt.stick; input.sensitivity = [0.7, 1, 1.45][opt.steering]; body.dataset.lefty = +opt.lefty; setVolumes(opt);
  document.querySelectorAll('.opts').forEach(d => d.replaceChildren(...OPTIONS.map(([k, label]) => {
    const b = document.createElement('button'); b.textContent = `${label}: ${opt[k] ? 'on' : 'off'}`;
    b.onclick = () => { opt[k] = !opt[k]; store.set('options', opt); applyOptions(); }; return b;
  }), steeringButton(), layoutButton()));
  if (sun && sun.castShadow !== opt.high) { sun.castShadow = opt.high; renderer.shadowMap.needsUpdate = true; }
}

// ---- scene -----------------------------------------------------------------
let sun, renderer;
renderer = new T.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' });
const scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 1, 0.5, 1800);
scene.fog = new T.Fog('#fff', 110, 640);
const hemi = new T.HemisphereLight(); sun = new T.DirectionalLight(); sun.castShadow = opt.high; scene.add(hemi);
Object.assign(sun.shadow.camera, { left: -400, right: 400, top: 330, bottom: -330, near: 10, far: 900 });
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.5; scene.add(sun, sun.target);
// The town never moves, so its shadows are rendered once and reused.
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;

let model;
function setCab(c) {
  if (model) { scene.remove(model.group); model.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
  spec = c; store.set('cab', c.id); model = cabModel(c); scene.add(model.group); if (cab) tune(cab);
}
const tune = c => Object.assign(c, { top: spec.top, accel: spec.accel, hold: spec.grip, hop: spec.hop });
let city, sky, traffic, world, theme, crates = [];
/** Swaps in a town, freeing the last one. */
function loadMap(id, n = seed) {
  if (world) { scene.remove(world); const seen = new Set(); world.traverse(o => { for (const x of [o.geometry, o.material, o.material?.map, o.material?.emissiveMap]) if (x && !seen.has(x)) { seen.add(x); x.dispose(); } o.isInstancedMesh && o.dispose(); }); }
  where = id; if (id === 'uncharted') { seed = n; store.set('seed', seed); } store.set('map', where);
  city = buildCity(id, seed); theme = THEMES[city.def.theme]; world = new T.Group(); scene.add(world);
  ({ sky } = buildScenery(world, city, theme)); traffic = createTraffic(world, city);
  scene.fog.color.set(theme.fog); hemi.color.set(theme.hemi[0]); hemi.groundColor.set(theme.hemi[1]); hemi.intensity = theme.hemi[2];
  sun.color.set(theme.sun[0]); sun.intensity = theme.sun[1]; sun.position.set(...theme.sun[2]).multiplyScalar(1.35); beam.material.opacity = theme.beams; const pale = !theme.stars; // glow is invisible on a bright sky, so blend normally (1) there
  columns.material.blending = pale ? 1 : T.AdditiveBlending; columns.material.opacity = pale ? 0.3 : 0.2; columns.material.needsUpdate = true; renderer.shadowMap.needsUpdate = true;
  drawBase(); newCrates([]); cab = startCab();
}
const newCrates = barriers => { crates = [...city.crates, ...barriers].slice(0, CRATES).map(c => ({ ...c, y: baseHeight(c.x, c.z) + 0.6, vx: 0, vy: 0, vz: 0, r: 0, out: 0 })); crates.forEach((c, i) => crateMesh.setColorAt(i, C.set(c.barrier ? (i % 2 ? '#fff0e0' : '#ff5a3d') : '#e0a060'))); crateMesh.instanceColor.needsUpdate = true; };
/** Begin in lane on a good long open road. */
function startCab() { const e = city.edges.filter(q => !q.closed && q.kind !== 'dirt' && landAt(city, q.pts[4].x, q.pts[4].z) > 4).reduce((a, q) => (q.len > a.len ? q : a)), p = beside(e, e.cutA + 6, e.w / 2); return tune(createCab(p.x, p.z, Math.atan2(p.tx, p.tz))); }
const input = createInput(document);

const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), SC = new T.Vector3(), E = new T.Euler(), C = new T.Color();
const flat = (color, o = {}) => new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, ...o });
const instanced = (geo, mat, n) => { const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); for (let i = 0; i < n; i++) m.setColorAt(i, C.set('#fff')); scene.add(m); return m; };
const place = (m, i, x, y, z, sx, sy = sx, sz = sx, ry = 0, rx = 0) => m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, 0, 'YXZ')), SC.set(sx, sy, sz)));

const shadow = new T.Mesh(new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2), flat('#1c1430', { opacity: 0.42 })); shadow.renderOrder = 1; scene.add(shadow);
const beam = new T.Mesh(new T.PlaneGeometry(9, 15).rotateX(-Math.PI / 2), flat('#ffe2a8', { blending: T.AdditiveBlending, map: (() => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; const k = g.createRadialGradient(32, 40, 2, 32, 36, 30); k.addColorStop(0, '#fff'); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
})(), polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -9 })); beam.renderOrder = 2; scene.add(beam);
const WAITING = 14, CRATES = 260;
const rings = instanced(new T.RingGeometry(5.2, 6.2, 28).rotateX(-Math.PI / 2), flat('#fff', { opacity: 0.9, side: T.DoubleSide }), WAITING + 1);
const columns = instanced(new T.CylinderGeometry(5.7, 5.7, 1, 20, 1, true).translate(0, 0.5, 0), flat('#fff', { opacity: 0.2, side: T.DoubleSide, fog: false }), WAITING + 1);

// Every waiting passenger is a one-off mesh, built when they turn up.
const skinMat = vertexLambert(), figures = new Map();
/** Everyone in a party, with room to stand. */
const party = f => [f, ...f.pals].map((p, i) => [p.who, { ...f.stop, wx: f.stop.wx - f.stop.ax * i * 1.9, wz: f.stop.wz - f.stop.az * i * 1.9 }, i ? 'plain' : f.job]);
function drawPeople() {
  const here = G?.ride ? [] : (G?.fares || []).flatMap(party);
  if (G?.leaving && time < G.leaving.until) here.push([G.leaving.who, G.leaving.stop, 'plain']);
  const keep = new Set(here.map(h => h[0])); (G?.fares || []).forEach(f => party(f).forEach(h => keep.add(h[0])));
  for (const [who, f] of figures) { f.group.visible = false; if (f.sign) f.sign.visible = false; if (!keep.has(who)) { scene.remove(f.group); f.dispose(); if (f.sign) { scene.remove(f.sign); f.sign.material.map.dispose(); f.sign.material.dispose(); } figures.delete(who); } }
  for (const [who, s, job] of here) {
    let f = figures.get(who); if (!f) { figures.set(who, f = createFigure(who.look, skinMat)); scene.add(f.group); const j = rules.JOBS[job]; if (j.sign) { f.sign = sign(j.sign, j.color, 11); scene.add(f.sign); } }
    const y = baseHeight(s.wx, s.wz); f.group.visible = true; f.group.rotation.y = Math.atan2(cab.x - s.wx, cab.z - s.wz); f.group.position.set(s.wx, y + f.pose(time), s.wz);
    if (f.sign && job !== 'plain') { f.sign.visible = true; f.sign.position.set(s.wx, y + 6, s.wz); }
  }
}
/** Photographs the passenger for the fare card, using the game's own renderer. */
const studio = new T.Scene(), lens = new T.PerspectiveCamera(30, 1, 0.1, 30); studio.add(new T.HemisphereLight('#ffffff', '#a58fc0', 3.2));
{ const key = new T.DirectionalLight('#ffe0b8', 2.2); key.position.set(2, 3, 4); studio.add(key); }
function snap(group, canvas, back) {
  const g = canvas.getContext('2d'), { width: W, height: H } = canvas; studio.add(group); lens.aspect = W / H; lens.updateProjectionMatrix();
  renderer.setViewport(0, 0, W / scale, H / scale); renderer.setClearColor(back, 1); renderer.clear(); renderer.render(studio, lens);
  g.drawImage(renderer.domElement, 0, renderer.domElement.height - H, W, H, 0, 0, W, H);
  renderer.setViewport(0, 0, innerWidth, innerHeight); studio.remove(group);
}
function portrait(who) {
  const f = createFigure(who.look, skinMat), k = f.group.scale.x;
  f.pose(0); f.group.rotation.y = 0.25; lens.position.set(0, 2.2 * k, 5 * k * 0.75); lens.lookAt(0, 2.02 * k, 0); snap(f.group, $('#fare .face'), who.look.accent); f.dispose();
}
function cabPhoto() {
  const m = cabModel(spec); m.group.rotation.y = 0.7; lens.position.set(0, 4.2, 11); lens.lookAt(0, 1.55, 0); snap(m.group, $('#cab canvas'), '#4a3d78'); m.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
}
const crateMesh = instanced(new T.BoxGeometry(1.2, 1.2, 1.2), new T.MeshLambertMaterial(), CRATES);
const TRAIL = 22;
const arrow = (() => { // a chevron lying on the road, pointing +z
  const g = new T.BufferGeometry(), v = [[0, 1.3], [1.5, -0.3], [1.5, -1.3], [0, 0.3], [-1.5, -1.3], [-1.5, -0.3]], f = [0, 1, 3, 1, 2, 3, 0, 3, 5, 5, 3, 4];
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(f.flatMap(i => [v[i][0], 0, v[i][1]])), 3)); return g;
})();
const trail = instanced(arrow, flat('#ffd98a', { side: T.DoubleSide, opacity: 0.95, fog: false }), TRAIL);

// Particles and skid marks are fixed-size pools.
const PUFFS = 110, puffs = Array.from({ length: PUFFS }, () => ({ life: 0 })), puffMesh = instanced(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial(), PUFFS);
let puffAt = 0;
function puff(x, y, z, vx, vy, vz, size, life, color, grav = 0) {
  const p = puffs[puffAt]; Object.assign(p, { x, y, z, vx, vy, vz, size, life, max: life, grav }); puffMesh.setColorAt(puffAt, C.set(color)); puffMesh.instanceColor.needsUpdate = true; puffAt = (puffAt + 1) % PUFFS;
}
const burst = (x, y, z, n, colors, power = 6, size = 0.3) => { for (let i = 0; i < n; i++) puff(x, y, z, (Math.random() - 0.5) * power * 2, Math.random() * power + 2, (Math.random() - 0.5) * power * 2, size, 0.5 + Math.random() * 0.6, pick(colors), 14); };
const SKIDS = 260, skidPos = new Float32Array(SKIDS * 18), skidGeo = new T.BufferGeometry(); skidGeo.setAttribute('position', new T.BufferAttribute(skidPos, 3).setUsage(T.DynamicDrawUsage));
const skids = new T.Mesh(skidGeo, flat('#1d1533', { opacity: 0.5, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); skids.frustumCulled = false; scene.add(skids);
let skidAt = 0; const lastSkid = [null, null];
function skid(k, x, z) {
  const a = lastSkid[k]; if (!a) { lastSkid[k] = { x, z }; return; }
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); if (d < 0.7) return;
  if (d < 4) {
    const nx = dz / d * 0.16, nz = -dx / d * 0.16, v = [[a.x - nx, a.z - nz], [a.x + nx, a.z + nz], [x + nx, z + nz], [x - nx, z - nz]];
    [0, 1, 2, 0, 2, 3].forEach((i, n) => skidPos.set([v[i][0], heightAt(...v[i]) + 0.09, v[i][1]], skidAt * 18 + n * 3)); skidAt = (skidAt + 1) % SKIDS; skidGeo.attributes.position.needsUpdate = true;
  }
  lastSkid[k] = { x, z };
}

// ---- game state ------------------------------------------------------------
let state = 'load', cab, time = 0, shake = 0, G;
const combo = rules.createCombo();
const setState = s => { state = body.dataset.state = s; input.clear(); if (s !== 'play') engineSound(0, 0, 0, 0, false); };

function newFare(taken = [], job = rules.pickJob()) {
  const met = taken.flatMap(f => [f.who, ...f.pals.map(p => p.who)]), someone = () => { const who = inventPerson(Math.random, met, rules.JOBS[job].temper); met.push(who); return who; };
  for (let tries = 0; ; tries++) {
    const stop = randomStop(city), goal = pick(city.landmarks);
    if (tries < 60 && (taken.some(f => Math.hypot(f.stop.x - stop.x, f.stop.z - stop.z) < 50) || Math.hypot(stop.x - cab.x, stop.z - cab.z) < 30)) continue;
    const d = route(city, stop.x, stop.z, 0, goal.stop).length; if (d < 110) continue;
    const q = beside(stop.e, stop.s, 0), pals = [];
    Object.assign(stop, { ax: q.tx, az: q.tz });
    if (job === 'group') for (let n = 1 + Math.floor(Math.random() * 2), at = goal, k = 0; pals.length < n && k < 30; k++) {
      const g = pick(city.landmarks), far = g === goal || pals.some(p => p.goal === g) ? 0 : route(city, at.stop.x, at.stop.z, 0, g.stop).length;
      if (far > 90) { pals.push({ who: someone(), goal: g, dist: far }); at = g; }
    }
    return { stop, goal, dist: d, cls: rules.classOf(d), who: someone(), job, pals };
  }
}
function reset() {
  const barriers = roadworks(city, 2 + Math.round(city.edges.length / 40)); cab = startCab(); traffic.reroute(cab);
  G = { mode: mode.id, rule: mode, timed: mode.clock > 0, clock: mode.clock, angry: 0, say: null, mood: 0, rev: 0, launched: 0, alley: 0, cash: 0, done: 0, fares: [], ride: null, board: 0, path: null, pathT: 0, driftT: 0, airT: 0, bestCombo: 0, stunts: 0, tips: 0, tick: 0, end: 0 };
  // Always leave one easy fare just up the road.
  if (mode.fares) {
  const first = newFare([], 'plain'); let near = 1e9;
  for (let k = 0; k < 60; k++) { const q = randomStop(city), d = route(city, cab.x, cab.z, cab.heading, q).length + (q.e.closed ? 999 : 0); if (d > 55 && d < near) { near = d; first.stop = Object.assign(q, { ax: 0, az: 0 }); } }
  first.dist = route(city, first.stop.x, first.stop.z, 0, first.goal.stop).length; first.cls = rules.classOf(first.dist);
  G.fares.push(first); while (G.fares.length < WAITING) G.fares.push(newFare(G.fares));
  }
  newCrates(barriers);
  combo.reset(); skidPos.fill(0); skidGeo.attributes.position.needsUpdate = true; camPos = null; hintFor = 9;
  $('#pops').replaceChildren(); $('#quip').hidden = true; $('#fare').hidden = true; $('#best').textContent = best() ? `Best $${best()}` : '';
  startAudio(opt); setState('play');
}
/** Something a passenger says out loud once they are out of the cab. */
function quip(text, cross = false) { const q = $('#quip'); q.textContent = `“${text}”`; q.className = cross ? 'cross' : ''; q.hidden = false; clearTimeout(quip.t); quip.t = setTimeout(() => { q.hidden = true; }, 2600); }
function pop(text, color = '#fff0d9', big = false) {
  if (big) document.querySelectorAll('#pops .lg').forEach(p => p.remove());
  const p = document.createElement('p'); p.textContent = text; p.style.color = color; if (big) p.className = 'lg';
  p.style.top = (big ? -18 : 28 + $('#pops').querySelectorAll('p:not(.lg)').length % 3 * 30) + 'px';
  $('#pops').append(p); setTimeout(() => p.remove(), big ? 1900 : 1100);
}
const say = (text, secs = 3, cross = false) => { G.say = { text, until: time + secs }; if (opt.sfx && G.ride) babble(G.ride.pitch, cross); };
function stunt(name, value) {
  const mult = combo.add(), r = G.ride; G.stunts++; G.bestCombo = Math.max(G.bestCombo, combo.count);
  cab.glow = Math.min(1, cab.glow + 0.07 + value * 0.01);
  let label = name;
  if (r) {
    const tip = Math.round(value * mult), was = r.mood; r.tips += tip; r.stunts++; label += ` +$${tip}`; r.mood = rules.moodAfterStunt(r.mood, r.who.temper);
    if (r.job === 'stunts' && r.stunts === r.want) { pop('Stunts done!', '#ffc46b', true); play('pickup'); }
    if (time > r.talk && (r.who.temper === 'thrill' || was < 75) && Math.random() < 0.6) { r.talk = time + 5; say(r.who.love); }
  } else if (!G.rule.fares) { const won = Math.round(value * mult); G.cash += won; label += ` +$${won}`; }
  pop(label, '#3fe0c5'); play('near', Math.min(6, combo.count));
}
/** Passengers feel every knock, and hitting another car is the worst. */
function upset(v, car) {
  const r = G.ride; if (!r || v < 6 || time < r.sore) return;
  r.sore = time + 0.7; r.hits++; r.mood = rules.moodAfterHit(r.mood, r.who.temper, v * (car ? 1.2 : 0.8) * spec.soft);
  if (r.job === 'smooth' && r.hits === 1) pop('Smooth ride lost', '#ff8f7d');
  if (r.mood > 0) { r.talk = time + 3; say(r.who.ouch, 3, true); return; }
  walkOut(pick(rules.BAIL)); G.angry++;
}
/** The ride ends here and nobody pays. */
function walkOut(line) {
  const { who } = G.ride, side = { x: cab.x, z: cab.z, wx: cab.x - Math.cos(cab.heading) * 3.4, wz: cab.z + Math.sin(cab.heading) * 3.4 };
  say(line, 3, true); G.ride = null; G.leaving = { who, stop: side, until: time + 5 }; $('#fare').hidden = true; quip(line, true); pop('No pay', '#ff8f7d', true); play('fail'); combo.reset();
}
function crash(v, car = false) {
  if (v < 5) return;
  shake = Math.min(1, v / 26); play('crash', v); buzz(Math.min(90, v * 4));
  const fx = Math.sin(cab.heading), fz = Math.cos(cab.heading); burst(cab.x + fx * 2, cab.y + 1, cab.z + fz * 2, 8, ['#ffd98a', '#ff9a6a'], 6, 0.16);
  if (v > 9) { if (combo.count > 2) pop('Combo lost', '#ff8f7d'); combo.reset(); }
  upset(v, car);
}
/** Hold Drift while stopped to wind up, let go to shoot off the line. True while winding up. */
function launch(raw, dt) {
  const still = cab.grounded && Math.abs(cab.speed) < 3 && !raw.brake;
  if (raw.drift && (still || G.rev > 0) && cab.grounded && !raw.brake) {
    G.rev += dt; cab.vx *= Math.exp(-12 * dt); cab.vz *= Math.exp(-12 * dt); shake = Math.max(shake, 0.16);
    if (Math.random() < dt * 40) { const k = Math.random() < 0.5 ? 1 : -1; puff(cab.x - Math.sin(cab.heading) * 1.6 + Math.cos(cab.heading) * k, cab.y + 0.3, cab.z - Math.cos(cab.heading) * 1.6 - Math.sin(cab.heading) * k, 0, 1.6, 0, 0.6, 0.6, G.rev > 0.45 ? '#ffc46b' : '#d8c4d4'); }
    return true;
  }
  if (G.rev > 0.45 && !raw.drift && !raw.brake) {
    if (G.board > 0) return true;                       // still climbing in: go the moment they sit down
    const v = 23 * Math.min(1.15, spec.accel); cab.vx = Math.sin(cab.heading) * v; cab.vz = Math.cos(cab.heading) * v; pop('Launch!', '#ffc46b'); play('launch'); buzz(40); shake = 0.35;
  }
  G.rev = 0; return false;
}
function step(dt) {
  time += dt;
  const locked = G.board > 0, raw = self.__dev.drive?.() || input.read(opt.autoGas), cmd = launch(raw, dt) || locked ? { steer: 0, gas: 0, brake: 0 } : raw, was = cab.boosting;
  if (locked) { cab.vx *= Math.exp(-14 * dt); cab.vz *= Math.exp(-14 * dt); }
  if (G.mode === 'free') cab.glow = Math.min(1, cab.glow + dt * 0.05);
  if (raw.horn && !cab.honk) play('horn'); cab.honk = !!raw.horn; lookBack = !!raw.look; throttle = cmd.gas;
  stepCab(cab, cmd, dt, city, (e, v) => {
    if (e === 'hit') crash(v);
    else if (e === 'hop') { play('hop'); G.hopped = true; }
    else { play('land'); buzz(25); shake = Math.max(shake, 0.25); for (let i = 0; i < 6; i++) puff(cab.x, cab.y + 0.2, cab.z, (Math.random() - 0.5) * 9, 1, (Math.random() - 0.5) * 9, 0.6, 0.5, '#c9aeb0'); if (v > (G.hopped ? 1.3 : 0.55)) stunt(v > 1.1 ? 'Sky high!' : 'Air time', Math.round(v * 4)); G.hopped = false; }
  });
  if (cab.boosting && !was) { play('boost'); buzz(20); }
  traffic.step(dt, cab, () => {});
  traffic.contact(cab, time, (e, v) => { if (e === 'crash') { crash(v, true); play('horn'); } else if (e === 'over') stunt('Right over!', 5); else stunt('Close one', 2); });

  if (cab.drifting && cab.slip > 0.16) G.driftT += dt;
  else { if (G.driftT > 0.55) stunt(G.driftT > 1.4 ? 'Long drift' : 'Drift', Math.round(1 + G.driftT * 3)); G.driftT = 0; }
  combo.tick(dt);
  if (time > G.alley && Math.abs(cab.speed) > 14) for (const q of city.shortcuts) if (Math.hypot(q.x - cab.x, q.z - cab.z) < 6) { G.alley = time + 6; stunt('Shortcut', 3); }

  const v = Math.hypot(cab.vx, cab.vz);
  for (const c of crates) {
    if (!c.out && Math.hypot(c.x - cab.x, c.z - cab.z) < 2 && Math.abs(c.y - cab.y) < 2 && v > 2) {
      c.out = 1; c.vx = cab.vx * 1.1 + (Math.random() - 0.5) * 8; c.vz = cab.vz * 1.1 + (Math.random() - 0.5) * 8; c.vy = 5 + v * 0.2; play('crate'); cab.glow = Math.min(1, cab.glow + 0.02);
    }
    if (c.out && c.out < 4) {
      c.out += dt; c.vy -= 22 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += dt * 9;
      const g = heightAt(c.x, c.z) + 0.6; if (c.y < g) { c.y = g; c.vy = Math.abs(c.vy) * 0.4; c.vx *= 0.7; c.vz *= 0.7; }
    }
  }
  if (cab.grounded && (cab.slip > 0.16 || (cmd.brake > 0.5 && cab.speed > 9))) {
    for (const k of [0, 1]) { const o = k ? 0.95 : -0.95, x = cab.x - Math.sin(cab.heading) * 1.35 - Math.cos(cab.heading) * o, z = cab.z - Math.cos(cab.heading) * 1.35 + Math.sin(cab.heading) * o; skid(k, x, z); if (Math.random() < dt * 26) puff(x, cab.y + 0.3, z, 0, 1.5, 0, 0.55, 0.6, '#d8c4d4'); }
  } else lastSkid[0] = lastSkid[1] = null;
  if (cab.boosting && Math.random() < dt * 70) puff(cab.x - Math.sin(cab.heading) * 2.4, cab.y + 0.6, cab.z - Math.cos(cab.heading) * 2.4, -cab.vx * 0.1, 1, -cab.vz * 0.1, 0.4, 0.35, pick(['#ffc46b', '#ff8a5c', '#fff2c0']));
  shake = Math.max(0, shake - dt * 2.2);
  if (G.timed) clocks(dt);
  if (G.rule.fares) passengers(dt);
}
function clocks(dt) {
  if (G.board <= 0) G.clock = Math.max(0, G.clock - dt);
  if (G.clock < 10 && Math.ceil(G.clock) !== G.tick) { G.tick = Math.ceil(G.clock); if (G.tick) play('tick'); }
  if (G.clock <= 0) { G.end += dt; if (G.end > 0.4) finish(); }
}
/** Sets off with one passenger; `rest` are friends still waiting for their own stops. */
function startLeg(f, rest, first = true) {
  const wait = Math.round(rules.patience(f.dist, G.done) * (rules.JOBS[f.job].time || 1)), add = G.rule.add ? rules.pickupTime(f.dist, G.done) : 0;
  const kid = f.who.look.height; G.ride = { ...f, rest, size: first ? 1 + rest.length : f.size, wait, left: wait, tips: 0, mood: 65, hits: 0, stunts: 0, want: rules.stuntsWanted(f.dist), sore: 0, talk: time + 5, pitch: 260 / kid ** 2 * (0.85 + Math.random() * 0.3) };
  G.clock += add; G.board = 0.7; G.path = null; target = f.goal.stop; play('pickup'); buzz(30); pop(add ? `+${add}s` : first ? 'All aboard' : 'Next stop', '#ffc46b', true); $('#fare').hidden = false; portrait(f.who);
  const name = f.goal.name; $('#fare b').textContent = name; say(f.who.need(/Beach$/.test(name) ? name : 'the ' + name), 6);
}
/** One line on how the job is going. */
function jobNote(r) {
  if (r.size > 1) return r.rest.length ? `${r.who.name}, then ${r.rest.length} more` : `${r.who.name}, last of the group`;
  if (r.job === 'smooth') return r.hits ? 'Smooth ride bonus lost' : 'No crashes: 60% bonus';
  if (r.job === 'stunts') return r.stunts >= r.want ? 'Stunts done: 60% bonus' : `Stunts ${r.stunts} of ${r.want}: 60% bonus`;
  return r.job === 'rush' ? 'In a rush: double pay' : `${r.who.name}, ${r.who.role}`;
}
let target = null, lookBack = false, throttle = 0;
function passengers(dt) {
  if (G.board > 0) { if ((G.board -= dt) <= 0) G.board = 0; return; }
  const slow = Math.abs(cab.speed) < 4.5 && cab.grounded, near = s => Math.hypot(s.x - cab.x, s.z - cab.z);
  const r = G.ride;
  if (!r) {
    target = null; let d = 1e9; for (const f of G.fares) { const q = near(f.stop); if (q < d) { d = q; target = f.stop; } }
    const f = G.fares.find(k => near(k.stop) < 7);
    if (f && slow) { G.fares[G.fares.indexOf(f)] = newFare(G.fares); startLeg(f, f.pals); }
    return;
  }
  target = r.goal.stop;
  if (G.timed) r.left -= dt;
  if (r.mood < 65 && time > r.sore + 2) r.mood = Math.min(65, r.mood + dt * 1.5);   // calm driving is forgiven
  if (r.left <= 0) { walkOut(pick(rules.SAD)); return; }
  if (near(target) < 7.5 && slow) {
    const b = rules.dropBonus(r.left, r.wait), won = rules.jobDone(r), last = r.size > 1 && !r.rest.length ? r.size * 8 : 0;
    const pay = Math.round(rules.farePrice(r.dist) * b.tip * rules.moodTip(r.mood) * rules.jobPay(r)) + r.tips + last;
    G.cash += pay; G.tips += r.tips; G.done++; if (G.rule.add) G.clock += b.time; G.ride = null; G.board = 0.7; $('#fare').hidden = true; play('drop'); buzz([30, 40, 60]);
    pop(`${last ? 'Whole group!' : won ? 'Job done!' : b.word} $${pay}`, '#ffc46b', true); quip(r.mood < 30 ? 'I am not riding with you again.' : r.who.bye, r.mood < 30); G.leaving = { who: r.who, stop: target, until: time + 5 }; burst(cab.x, cab.y + 2.5, cab.z, 26, ['#ff6b57', '#3fe0c5', '#ffd98a', '#f78fb3'], 8, 0.24);
    const [next, ...rest] = r.rest; if (next) startLeg({ ...next, job: 'group', size: r.size, cls: rules.classOf(next.dist), pals: [], stop: target }, rest, false);
  }
}
function finish() {
  const record = G.timed && G.cash > best(); if (record) store.set(bestKey(), G.cash);
  $('#total').textContent = `$${G.cash}`; $('#rank').textContent = rules.rankFor(G.cash) + (record ? ', and a new best' : '');
  $('#stats').innerHTML = [...(G.rule.fares ? [['Fares', G.done], ['Tips', `$${G.tips}`], ['Walked out', G.angry]] : []), ['Stunts', G.stunts], ['Longest combo', G.bestCombo]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  setState('over'); play('drop');
}

// ---- drawing ---------------------------------------------------------------
let camPos = null, camHead = 0, spin = 0;
const look = new T.Vector3();
function drawCab(dt) {
  const fx = Math.sin(cab.heading), fz = Math.cos(cab.heading), g = model.group;
  const h = (a, b) => heightAt(cab.x + fx * a - fz * b, cab.z + fz * a + fx * b), k = Math.min(1, dt * 14);
  const pitch = cab.grounded ? -Math.atan2(h(1.4, 0) - h(-1.4, 0), 2.8) : -cab.vy * 0.018, roll = cab.grounded ? -Math.atan2(h(0, 0.9) - h(0, -0.9), 1.8) : 0;
  drawCab.p = (drawCab.p || 0) + (pitch - (drawCab.p || 0)) * k; drawCab.r = (drawCab.r || 0) + (roll - (drawCab.r || 0)) * k;
  g.position.set(cab.x, cab.y, cab.z); g.quaternion.setFromEuler(E.set(drawCab.p, cab.heading, drawCab.r, 'YXZ'));
  const lean = cab.steer * Math.min(1, Math.abs(cab.speed) / 20); model.body.rotation.z += ((cab.drifting ? 0.11 : 0.06) * lean - model.body.rotation.z) * k;
  const dive = cab.boosting ? -0.05 : 0; model.body.rotation.x += (dive - model.body.rotation.x) * k; model.body.position.y = Math.sin(time * 40) * 0.012;
  spin += cab.speed * dt / 0.46; for (const w of model.wheels) { w.m.rotation.x = spin % 6.283; if (w.front) w.p.rotation.y = -cab.steer * 0.45; }
  model.lantern.material.color.set(G?.ride ? '#ff8a5c' : '#ffd98a').multiplyScalar(0.8 + cab.glow * 0.5);
  const gy = heightAt(cab.x, cab.z), up = cab.y - gy, s = Math.max(0.4, 1 - up * 0.08);
  { const bx = cab.x + fx * 9, bz = cab.z + fz * 9; beam.position.set(bx, heightAt(bx, bz) + 0.3, bz); beam.quaternion.setFromEuler(E.set(-Math.atan2(h(14, 0) - h(4, 0), 10), cab.heading + Math.PI, 0, 'YXZ')); beam.visible = theme.beams > 0 && cab.grounded; }
  shadow.position.set(cab.x, gy + 0.12, cab.z); shadow.scale.set(1.45 * s, 1, 2.7 * s); shadow.quaternion.setFromEuler(E.set(-Math.atan2(h(1.4, 0) - h(-1.4, 0), 2.8), cab.heading, 0, 'YXZ'));
}
function drawCamera(dt) {
  if (state === 'menu') {
    const a = performance.now() / 16000, r = city.E * 0.62, x = Math.sin(a) * r, z = Math.cos(a) * r; camera.position.set(x, Math.max(105, baseHeight(x, z) + 60), z); look.set(0, 0, 0); camera.lookAt(look); setFov(52); return;
  }
  const v = Math.hypot(cab.vx, cab.vz), back = 9.2 + v * 0.045;
  let diff = cab.heading - camHead; if (v > 8 && cab.speed > 0) diff = Math.atan2(cab.vx, cab.vz) - camHead;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff)); if (!camPos) { camHead = cab.heading; diff = 0; }
  camHead += diff * Math.min(1, dt * 5.5);
  const view = camHead + (lookBack ? Math.PI : 0), sx = Math.sin(view), sz = Math.cos(view); let r = back;
  for (let q = 2; q <= back; q += 0.6) if (inBuilding(city, cab.x - sx * q, cab.y + 3, cab.z - sz * q)) { r = Math.max(2.5, q - 0.6); break; }
  const x = cab.x - sx * r, z = cab.z - sz * r, y = Math.max(cab.y + 4.1 + (back - r) * 0.25, heightAt(x, z) + 2.2);
  if (!camPos) camPos = new T.Vector3(x, y, z); camPos.x = x; camPos.z = z; camPos.y += (y - camPos.y) * Math.min(1, dt * 9);
  const j = shake * shake * 0.9; camera.position.set(camPos.x + (Math.random() - 0.5) * j, camPos.y + (Math.random() - 0.5) * j, camPos.z + (Math.random() - 0.5) * j);
  look.set(cab.x + sx * 7, cab.y + 1.7, cab.z + sz * 7); camera.lookAt(look); setFov(60 + v * 0.3 + (cab.boosting ? 7 : 0), dt);
}
function setFov(f, dt = 1) {
  if (camera.aspect < 1) f += 14; const n = camera.fov + (f - camera.fov) * Math.min(1, dt * 6);
  if (Math.abs(n - camera.fov) > 0.01) { camera.fov = n; camera.updateProjectionMatrix(); }
}
function drawMarkers() {
  const busy = !!G?.ride, list = busy ? [] : G?.fares || [];
  for (let i = 0; i <= WAITING; i++) {
    const f = i < WAITING ? list[i] : null, s = f ? f.stop : i === WAITING && busy ? G.ride.goal.stop : null;
    if (!s) { for (const m of [rings, columns]) place(m, i, 0, -90, 0, 0.001); continue; }
    const y = heightAt(s.x, s.z), pulse = 1 + Math.sin(time * 4 + i) * 0.05; C.set(f ? f.cls.color : '#ffc46b');
    place(rings, i, s.x, y + 0.35, s.z, pulse); place(columns, i, s.x, y, s.z, pulse, f ? 14 : 60, pulse); rings.setColorAt(i, C); columns.setColorAt(i, C);
  }
  for (const m of [rings, columns]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
}
function drawTrail(dt) {
  let k = 0;
  if (G?.ride) {
    if ((G.pathT -= dt) <= 0 || !G.path) { G.path = route(city, cab.x, cab.z, cab.heading, G.ride.goal.stop); G.pathT = 0.2; }
    const pts = G.path.points, gap = 6.5, flow = (time * 9) % gap; let need = 9 + flow, run = 0;
    for (let i = 1; i < pts.length && k < TRAIL; i++) {
      const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / d, dz = (b.z - a.z) / d;
      while (need <= run + d && k < TRAIL) {
        const q = need - run, x = a.x + dx * q, z = a.z + dz * q, slope = Math.atan2(baseHeight(x + dx, z + dz) - baseHeight(x - dx, z - dz), 2);
        place(trail, k++, x, baseHeight(x, z) + 0.45, z, 1.1, 1.1, 1.1, Math.atan2(dx, dz), -slope); need += gap;
      }
      run += d;
    }
  }
  while (k < TRAIL) place(trail, k++, 0, -90, 0, 0.001);
  trail.instanceMatrix.needsUpdate = true;
}
function drawBits(dt) {
  puffs.forEach((p, i) => {
    if (p.life <= 0) { place(puffMesh, i, 0, -90, 0, 0.001); return; }
    p.life -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; place(puffMesh, i, p.x, p.y, p.z, Math.max(0.001, p.size * Math.sin(Math.max(0, p.life / p.max) * 2.6 + 0.5)), undefined, undefined, i + time * 4);
  }); puffMesh.instanceMatrix.needsUpdate = true;
  crates.forEach((c, i) => place(crateMesh, i, c.x, c.out >= 4 ? -90 : c.y, c.z, c.barrier ? 1.6 : 1, 1, c.barrier ? 0.5 : 1, c.barrier ? c.turn + c.r : c.r + i, c.r * 0.7));
  for (let i = crates.length; i < CRATES; i++) place(crateMesh, i, 0, -90, 0, 0.001); crateMesh.instanceMatrix.needsUpdate = true;
}

// ---- HUD -------------------------------------------------------------------
const mapCtx = $('#map').getContext('2d'), mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 264;
const mp = v => 132 + v / (city.E - 50) * 126;
function drawBase() {
  const g = mapBase.getContext('2d'), q = 264 / 66; g.clearRect(0, 0, 264, 264); g.fillStyle = '#2f2550d0'; g.beginPath(); g.roundRect(0, 0, 264, 264, 34); g.fill();
  g.fillStyle = '#6f5f9a70'; for (let i = 0; i < 66; i++) for (let j = 0; j < 66; j++) if (landAt(city, ((i + 0.5) * q - 132) / 126 * (city.E - 50), ((j + 0.5) * q - 132) / 126 * (city.E - 50)) > 0) g.fillRect(i * q, j * q, q + 0.3, q + 0.3);
  drawRoads(g, city.edges, mp, 1);
  g.strokeStyle = '#3fe0c5'; g.lineWidth = 4; g.setLineDash([3, 7]); for (const q of city.shortcuts) { g.beginPath(); g.moveTo(mp(q.a.x), mp(q.a.z)); g.lineTo(mp(q.b.x), mp(q.b.z)); g.stroke(); } g.setLineDash([]);
}
function drawRoads(g, edges, f, k) { g.lineCap = g.lineJoin = 'round'; for (const e of edges) { g.strokeStyle = e.kind === 'dirt' ? '#c0905f' : '#b7a8dc'; g.lineWidth = e.w * 0.75 * k; g.beginPath(); e.pts.forEach((p, i) => (i % 2 && i < e.pts.length - 1 ? 0 : g[i ? 'lineTo' : 'moveTo'](f(p.x), f(p.z)))); g.stroke(); } }
/** The passenger's face: green and grinning down to red and scowling. */
function drawMood(m) {
  const tier = m >= 80 ? 3 : m >= 50 ? 2 : m >= 25 ? 1 : 0, c = $('#mood'); if (+c.dataset.tier === tier) return; c.dataset.tier = tier; c.setAttribute('aria-label', ['Furious', 'Annoyed', 'Content', 'Thrilled'][tier]);
  const g = c.getContext('2d'); g.clearRect(0, 0, 72, 72); g.fillStyle = ['#ff6b57', '#ffa85c', '#ffd98a', '#3fe0c5'][tier]; g.beginPath(); g.arc(36, 36, 33, 0, 7); g.fill();
  g.strokeStyle = g.fillStyle = '#2f2550'; g.lineWidth = 6; g.lineCap = 'round'; for (const k of [-1, 1]) { g.beginPath(); g.arc(36 + k * 12, 30, 5, 0, 7); g.fill(); if (!tier) { g.beginPath(); g.moveTo(36 + k * 21, 15); g.lineTo(36 + k * 7, 22); g.stroke(); } }
  g.beginPath(); g.moveTo(21, [54, 51, 46, 43][tier]); g.quadraticCurveTo(36, [40, 45, 55, 64][tier], 51, [54, 51, 46, 43][tier]); if (tier === 3) { g.closePath(); g.fill(); } g.stroke();
}
let hudT = 0, hintFor = 0; const shown = {};
const put = (sel, v) => { if (shown[sel] !== v) { shown[sel] = v; $(sel).textContent = v; } };
function drawHud(dt) {
  if ((hudT -= dt) > 0) return; hudT = 0.06;
  put('#cash b', `$${G.cash}`); put('#clock', G.timed ? (G.clock > 99 ? `${Math.floor(Math.ceil(G.clock) / 60)}:${String(Math.ceil(G.clock) % 60).padStart(2, '0')}` : String(Math.ceil(G.clock))) : '∞'); $('#clock').classList.toggle('low', G.timed && G.clock < 10);
  $('#glow').style.strokeDasharray = `${cab.glow * 100} 100`; $('#combo').hidden = combo.count < 2; put('#combo', `Combo ${combo.count}, ${G.rule.fares ? 'tips ' : ''}×${combo.mult}`);
  if (G.ride) { put('#fare em', G.timed ? String(Math.ceil(G.ride.left)) : ''); put('#fare span', G.say && time < G.say.until ? `“${G.say.text}”` : jobNote(G.ride)); drawMood(G.ride.mood); $('#fare .bar i').style.transform = `scaleX(${G.ride.left / G.ride.wait})`; $('#fare .bar i').style.background = G.ride.left / G.ride.wait > 0.3 ? '#3fe0c5' : '#ff6b57'; }
  hintFor -= 0.06; put('#hint', !G.rule.fares ? (G.stunts < 3 ? 'Jump, drift and squeeze past traffic. Chain stunts to multiply your score.' : '') : G.done || G.ride ? (hintFor > 0 && G.ride && !G.done ? 'Follow the lantern trail. Crashes upset your passenger.' : '') : `${opt.stick ? 'Push the stick up to drive.' : 'Press Gas to drive.'} Stop in a ring to pick someone up.`);
  if (G.ride && !shown.ride) { hintFor = 6; } shown.ride = !!G.ride;
  const g = mapCtx; g.clearRect(0, 0, 264, 264); g.drawImage(mapBase, 0, 0); g.strokeStyle = '#ff5a3d'; g.lineWidth = 6; for (const e of city.edges) if (e.closed) { const p = e.pts[e.pts.length >> 1], x = mp(p.x), y = mp(p.z); g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); }
  if (G.ride) {
    g.strokeStyle = '#ffd98a'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); (G.path?.points || []).forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](mp(p.x), mp(p.z))); g.stroke();
    g.fillStyle = '#ff6b57'; g.beginPath(); g.arc(mp(G.ride.goal.stop.x), mp(G.ride.goal.stop.z), 11, 0, 7); g.fill();
  } else for (const f of G.fares) { g.fillStyle = f.cls.color; g.beginPath(); g.arc(mp(f.stop.x), mp(f.stop.z), 7, 0, 7); g.fill(); }
  g.save(); g.translate(mp(cab.x), mp(cab.z)); g.rotate(-cab.heading); g.fillStyle = '#fff'; g.strokeStyle = '#2f2550'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 15); g.lineTo(10, -11); g.lineTo(0, -5); g.lineTo(-10, -11); g.closePath(); g.stroke(); g.fill(); g.restore();
}

// ---- main loop -------------------------------------------------------------
let scale = Math.min(devicePixelRatio || 1, 2), slow = 0, fast = 0, acc = 0, last = 0;
function resize() { renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
/** Trades resolution for frame rate on slower phones. */
function adapt(dt) {
  if (dt > 0.024) { slow++; fast = 0; } else { fast++; slow = Math.max(0, slow - 0.5); }
  const cap = Math.min(devicePixelRatio || 1, 2);
  if (slow > 50 && scale > 0.6) { scale = Math.max(0.6, scale * 0.85); slow = 0; resize(); } else if (fast > 900 && scale < cap) { scale = Math.min(cap, scale * 1.1); fast = 0; resize(); }
}
const H = 1 / 120;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (state === 'paused' || state === 'load') return;
  if (state === 'play') { adapt(dt); acc += dt; while (acc >= H && state === 'play') { step(H); acc -= H; } }
  else if (state === 'menu') { time += dt; traffic.step(Math.min(dt, 0.05), { x: 999, z: 999, vx: 0, vz: 0 }, () => {}); }
  traffic.draw(time); drawCab(dt); drawCamera(dt); drawMarkers(); drawPeople(); drawTrail(dt); drawBits(dt); sky.position.copy(camera.position);
  if (state === 'play') { drawHud(dt); engineSound(cab.speed, throttle, cab.grounded ? cab.slip * 0.4 : 0, cab.boosting, true); }
  renderer.render(scene, camera);
}

const menu = () => { G = null; setState('menu'); drawCards(); };
/** Shows the loading note, lets it paint, then does the heavy lifting. */
function travel(id, n) { $('#loading').textContent = id === 'uncharted' ? 'Surveying a new town' : `Driving to ${defineMap(id).name}`; setState('load'); setTimeout(() => { loadMap(id, n); menu(); }, 60); }
const cards = $('#maps');
function drawCards() {
  cards.replaceChildren(...MAPS.map(({ id }) => {
    const here = id === where, def = here ? city.def : defineMap(id, seed), b = document.createElement('button'), c = document.createElement('canvas'), t = document.createElement('b'), n = document.createElement('span'), g = c.getContext('2d'); c.width = 176; c.height = 104;
    const edges = here ? city.edges : layout(def).edges, m = 1.06 * Math.max(...edges.flatMap(e => e.pts.map(p => Math.max(Math.abs(p.x), Math.abs(p.z)))));
    g.translate(88, 52); drawRoads(g, edges, v => v / m * 50, 0.42);
    const got = best(bestKey().replace('best.' + where, 'best.' + id));
    t.textContent = id === 'uncharted' ? 'Uncharted' : def.name; n.textContent = id === 'uncharted' && here ? 'Tap for a new town' : got ? `Best $${got}` : 'No score yet';
    b.append(c, t, n); b.className = here ? 'here' : ''; b.setAttribute('aria-pressed', here); b.onclick = () => { if (id === 'uncharted' && here) travel(id, 1 + Math.floor(Math.random() * 1e6)); else if (!here) travel(id); }; return b;
  }));
  $('#blurb').textContent = `${city.def.name}. ${city.def.blurb}`; $('#mode b').textContent = mode.name; $('#cab b').textContent = spec.name; cabPhoto();
}
const after = (list, x) => list[(list.indexOf(x) + 1) % list.length];
$('#mode').onclick = () => { mode = after(rules.MODES, mode); store.set('mode', mode.id); drawCards(); $('#blurb').textContent = `${mode.name}. ${mode.about}.`; };
$('#cab').onclick = () => { setCab(after(rules.CABS, spec)); drawCards(); $('#blurb').textContent = `${spec.name}. ${spec.about}.`; };
const pause = () => { if (state === 'play') { setState('paused'); suspendAudio(); } };
const resume = () => { resumeAudio(); last = performance.now(); setState('play'); };
$('#start').onclick = $('#again').onclick = reset;
$('#pause').onclick = pause; $('#resume').onclick = resume; $('#quit').onclick = () => { resumeAudio(); finish(); }; $('#home').onclick = menu; $('#settings').onclick = () => $('#menu').classList.toggle('open');
addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') state === 'play' ? pause() : state === 'paused' && resume(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); suspendAudio(); } else if (state !== 'paused') resumeAudio(); });
// Called by the Android shell. back() returns false when the app should close.
self.LanternCab = { pause, back() { if (state === 'play') pause(); else if (state === 'paused' || state === 'over') menu(); else return false; return true; } };
// Hooks for the browser tests: `drive` replaces player input.
self.__dev = { drive: null, get cab() { return cab; }, get G() { return G; }, get city() { return city; }, get traffic() { return traffic; }, renderer, loadMap, menu, get state() { return state; }, step, route: (...a) => route(city, ...a) };

setCab(spec); applyOptions(); resize(); loadMap(where); menu(); requestAnimationFrame(frame);
