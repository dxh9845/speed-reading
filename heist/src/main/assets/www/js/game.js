import * as THREE from '../lib/three.module.min.js';
import { buildLevel, removeTagged, lightAt } from './level.js';
import { raycast, floorAt } from './physics.js';
import { Player } from './player.js';
import { makeGuards, makeNoise, rebuildNav } from './guards.js';
import { buildCity, FOG, MOON } from './city.js';
import { radial, toon } from './toon.js';
import * as Model from './models.js';
import { Input } from './input.js';
import { startAudio, setSound, pauseAudio, setMood, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- saved progress ----------
const KEY = 'magpie.v1';
const FRESH = { stage: 0, coins: 0, feathers: [], up: {}, sens: 1, sound: true, best: 0, scheme: '', free: true };
let save = { ...FRESH };
try { save = { ...save, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* private mode: play without saving */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* ignore */ } };
let hasSave = save.stage > 0 || save.coins > 0;

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: devicePixelRatio < 2.5, powerPreference: 'high-performance' });
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(FOG, 45, 190);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
scene.add(new THREE.HemisphereLight(0x9fd8de, 0x6b4a52, 1.5));
const sun = new THREE.DirectionalLight(0xffd2a0, 2.3); sun.position.set(-0.7, 0.9, 0.55); scene.add(sun);
let quality = Math.min(devicePixelRatio, 2);
function resize() {
  renderer.setPixelRatio(quality); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; baseFov = camera.aspect < 1 ? 74 : 58; camera.updateProjectionMatrix();
}
let baseFov = 58;
addEventListener('resize', resize); resize();

const input = new Input($('zone'), $('stick'), $('knob')); input.sens = save.sens; useScheme(save.scheme || 'buttons');
let level, city, player, guards, rigs = [], thief, egg, fuses, plumes, coinMesh, coins, puffs;
let world; // everything rebuilt by load()
const shadowTex = radial([[0, 'rgba(4,16,20,.75)'], [0.6, 'rgba(4,16,20,.45)'], [1, 'rgba(4,16,20,0)']]);
const laserMat = new THREE.MeshBasicMaterial({ color: 0xff4a3a, fog: false });
let lasers = [], shadow, signs = [], rocks = [], ghost, ghostAt = null;
let stopT = 0, slowT = 0, tossCool = 0, danger = false, light = 1;

// ---------- run state ----------
let mode = 'title'; // title | play | talk | scope | panel | dead
let stage = 0, t = 0, smoke = 0, hide = 0, escapeT = 0, luck = 0, shake = 0, fade = 0;
let photosDone = [], keys = 0, run = { time: 0, seen: 0, lifts: 0, hits: 0 };
const cam = { yaw: 0, pitch: 0.3, dist: 6.5, x: 0, y: 0, z: 0, scopeYaw: 0, scopePitch: 0, lock: 0 };

function load() {
  if (world) { scene.remove(world); world.traverse((o) => { if (o.geometry && !o.isSprite) o.geometry.dispose(); }); }
  world = new THREE.Group(); scene.add(world);
  level = buildLevel();
  const host = { add: (...o) => world.add(...o), userData: {} };
  city = buildCity(level, host); city.sky = host.userData.sky;
  player = new Player(level, onPlayer); guards = makeGuards(level, onGuard);
  thief = Model.makeThief(); world.add(thief.root);
  rigs = guards.map((g) => { const m = Model.makeHound(g.range, g.type, g.t.scale); world.add(m.root); return m; });
  signs = guards.map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex['?'], depthTest: false, transparent: true, fog: false })); s.scale.set(1, 1, 1); s.renderOrder = 5; world.add(s); return s; });
  // A faint outline marks where the guards last saw you. Get away from it.
  ghost = Model.makeThief().root; const gm = new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.16, depthWrite: false, fog: false });
  ghost.traverse((o) => { if (o.isMesh) o.material = gm; }); ghost.visible = false; world.add(ghost); ghostAt = null; rocks = [];
  egg = Model.makeEgg(); egg.position.set(level.egg.x, level.egg.y, level.egg.z); world.add(egg);
  fuses = level.fuses.map((f) => { const m = Model.makeFuse(); m.position.set(f.x, f.y, f.z); world.add(m); return { ...f, mesh: m, dead: false }; });
  plumes = level.feathers.filter((f) => !save.feathers.includes(f.id)).map((f) => { const m = Model.makeFeather(); m.position.set(f.x, f.y, f.z); world.add(m); return { ...f, mesh: m }; });
  coins = level.coins.map((c) => ({ ...c, on: true }));
  coinMesh = new THREE.InstancedMesh(Model.coinGeo(), toon, coins.length); coinMesh.frustumCulled = false; world.add(coinMesh);
  lasers = level.lasers.map((l) => { const m = new THREE.Mesh(new THREE.BoxGeometry(l.x1 - l.x0, 0.07, 0.07), laserMat); world.add(m); return { ...l, mesh: m }; });
  shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, fog: false })); world.add(shadow);
  puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial(), 90); puffs.frustumCulled = false; puffs.bits = []; world.add(puffs);
  run = { time: 0, seen: 0, lifts: 0, hits: 0 };
  applyUpgrades();
}
const signTex = {};
for (const [k, c] of [['?', '#ffb648'], ['!', '#ff4a3a'], ['!!', '#ffffff'], ['key', '#f2b632']]) {
  const q = document.createElement('canvas'); q.width = q.height = 96; const g = q.getContext('2d'); g.lineJoin = g.lineCap = 'round';
  const path = () => { g.beginPath(); g.arc(32, 48, 15, 0, 7); g.moveTo(47, 48); g.lineTo(84, 48); g.lineTo(84, 62); g.moveTo(70, 48); g.lineTo(70, 60); };
  if (k === 'key') { for (const [w, s] of [[20, '#10222a'], [10, c]]) { g.lineWidth = w; g.strokeStyle = s; path(); g.stroke(); } }
  else { g.font = '900 84px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 16; g.strokeStyle = '#10222a'; g.strokeText(k, 48, 52); g.fillStyle = c; g.fillText(k, 48, 52); }
  signTex[k] = new THREE.CanvasTexture(q); signTex[k].colorSpace = THREE.SRGBColorSpace;
}
function applyUpgrades() {
  player.maxHp = save.up.pip ? 6 : 4; player.soft = !!save.up.boots;
  player.hp = player.maxHp; smoke = save.up.smoke ? 3 : 0; hud();
}

// ---------- the job, step by step ----------
const inMuseum = () => Math.abs(player.x) < 10 && player.z < -16 && player.z > -56 && player.y < 7;
const near = (o, r = 1.6) => Math.hypot(o.x - player.x, o.z - player.z) < r && Math.abs(o.y - player.y) < 2;
const STAGES = [
  { goal: 'Climb to the top of the clock tower', resume: 0,
    talk: ['Evening, Wren. Bramble here, watching from the van. The Baron has the Moonstone locked up in his museum, and tonight we take it back.',
      'First I need eyes on the place. Get to the top of the clock tower, just to the east. Follow the gold marker.',
      'See those mint-green sparkles? That means you can climb it, balance on it or swing from it. Push towards one and jump, and your instincts do the rest.'],
    marks: () => [level.tower], update() { if (near(level.tower, 3)) go(1); } },
  { goal: 'Photograph three weak points', resume: 0,
    talk: ['Lovely view. Use your spyglass and hold it steady on each target: the skylight, the front door and a rooftop fuse box.'],
    enter() { photosDone = []; startScope(); }, marks: () => [], update() { if (mode === 'play') startScope(); } },
  { goal: () => `Lift keys from the marked guards: ${keys} of 3`, resume: 2,
    talk: ['Got them. The alarm panel needs three keys, and three hounds on street patrol are carrying them.',
      () => (save.scheme === 'buttons' ? 'Turn on Sneak, creep' : 'Push the stick gently to sneak, creep') + ' up behind a hound and lift from their pocket. Stay out of their lantern light, and out of the street lamps. They barely see you in shadow.',
      'Nosy one in the way? Toss a pebble to draw them off, or climb in a bin until they pass. You can break the lamps, too, but they will hear it.',
      "Don't whack the ones with keys. They go down on top of their pockets, and you'd have to wait for them to get up again."],
    enter() { keys = 0; for (const g of guards) if (g.def.key) { g.hasKey = true; g.lifted = 0; } },
    marks: () => guards.filter((g) => g.def.key && g.hasKey && g.awake), update() { if (keys >= 3) go(3); } },
  { goal: () => `Smash the rooftop fuse boxes: ${fuses.filter((f) => f.dead).length} of 3`, resume: 3,
    talk: ['Light fingers, as ever. Now the lasers on that skylight. They run off three rooftop fuse boxes, each with a guard.',
      'Give each box a good whack with your umbrella. The big ones in helmets block from the front: tap Whack just as they swing to counter, or dodge and hit them from behind.'],
    marks: () => fuses.filter((f) => !f.dead), update() { if (fuses.every((f) => f.dead)) go(4); } },
  { goal: 'Drop in through the museum skylight', resume: 4,
    talk: ["That's the grid down and the skylight open. Get onto the museum roof and drop in. Your umbrella will give you a soft landing."],
    enter() { openSkylight(); }, marks: () => [level.skylight], update() { if (inMuseum() && player.grounded) go(5); } },
  { goal: 'Reach the Moonstone at the far end', resume: 4,
    talk: ["You're in. Three hounds and moving lasers between you and the Moonstone. Time your jumps, and use the display cases."],
    enter() { openSkylight(); }, marks: () => [level.egg],
    update() { if (near(level.egg, 1.9)) go(6); } },
  { goal: 'Get back to the safehouse roof', resume: 4,
    talk: ["You've got it! And there goes the alarm. I've sprung the front door. Run, Wren! Back to the safehouse roof before they seal the city!"],
    enter() {
      egg.visible = false; sfx('prize'); openSkylight(); removeTagged(level, 'door'); city.door.visible = false; rebuildNav(level, guards); startEscape();
    },
    marks: () => [level.safehouse],
    update(dt) {
      const was = Math.ceil(escapeT); escapeT -= dt; if (escapeT < 10 && Math.ceil(escapeT) !== was) sfx('tick');
      if (near(level.safehouse, 3)) finish(); else if (escapeT <= 0) { pop('Too slow!', player); die(); }
    } },
  { goal: 'The city is yours. Find the last feathers, or replay the job from the pause menu', resume: 7, talk: [], enter() { openSkylight(); egg.visible = false; }, marks: () => [], update() {} },
];
function startEscape() { escapeT = 100; for (const g of guards) { g.wake = 1.5; if (g.def.inside) { g.reset(); g.spot(player); } } }
function openSkylight() { removeTagged(level, 'skylight'); city.skylight.visible = city.grid.visible = false; }
function go(n, quiet) {
  stage = n; const s = STAGES[n];
  save.stage = s.resume; store(); hasSave = true;
  if (!quiet && n) sfx('prize');
  s.enter?.(); hud(); if (s.talk.length) say(s.talk);
}
function finish() {
  const secs = Math.round(run.time), score = Math.max(0, 100 - run.seen * 6 - run.hits * 4 - Math.max(0, secs - 600) / 20 + run.lifts);
  const rank = score >= 90 ? 'Phantom' : score >= 70 ? 'Cat burglar' : score >= 45 ? 'Second-storey bird' : 'Smash and grab';
  save.coins += 150; go(7, true); sfx('fanfare'); setMood(0);
  panel('The Moonstone is ours', `<div class="stats"><div><b>${rank}</b>your rank</div><div><b>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</b>time this session</div><div><b>${run.seen}</b>times spotted</div><div><b>${save.feathers.length} of 15</b>feathers</div></div><p>Bramble pays out 150 coins. The Baron is going to be livid.</p>`,
    [['Keep exploring', closePanel, 'go'], ['Play the job again', replay]]);
}
function replay() { save.stage = 0; store(); load(); closePanel(); begin(); }
function begin() {
  const s = save.stage; player.place(level.spawn); cam.yaw = 0; cam.pitch = 0.3; for (const g of guards) { g.reset(); g.wake = 1; }
  go(s, true);
}

// ---------- dialogue and panels ----------
let lines = [], after = null;
function say(list, then) { lines = [...list]; after = then; mode = 'talk'; input.clear(); document.body.classList.add('calm'); nextLine(); }
function nextLine() {
  if (!lines.length) { $('talk').hidden = true; document.body.classList.remove('calm'); mode = 'play'; if (after) { const f = after; after = null; f(); } return; }
  const l = lines.shift(); $('line').textContent = typeof l === 'function' ? l() : l; $('talk').hidden = false; sfx('talk');
}
$('talk').addEventListener('click', () => { if (mode === 'talk') nextLine(); });
function panel(title, body, menu) {
  mode = 'panel'; input.clear(); $('pTitle').textContent = title; $('pBody').innerHTML = body; $('pMenu').replaceChildren(...menu.map(([label, fn, cls]) => { const b = document.createElement('button'); b.textContent = label; b.className = cls || ''; b.onclick = fn; return b; }));
  $('panel').hidden = false; $('pBody').scrollTop = 0;
}
let back = 'play';
let closing = null; // runs once when the panel shuts
function closePanel() { $('panel').hidden = true; mode = back; input.clear(); const f = closing; closing = null; f?.(); }
const SCHEMES = {
  buttons: ['Buttons', 'Stick on the left, Jump, Whack and Sneak on the right. Slide off any button to look.',
    '<circle cx="24" cy="38" r="11"/><circle class="f" cx="28" cy="34" r="5"/><circle class="f" cx="98" cy="42" r="8"/><circle class="f" cx="80" cy="45" r="6"/><circle class="f" cx="86" cy="29" r="6"/>'],
  swipe: ['Swipe', 'Stick on the left. On the right, tap to jump and drag to look. Push gently to sneak.',
    '<circle cx="24" cy="38" r="11"/><circle class="f" cx="28" cy="34" r="5"/><circle class="f" cx="86" cy="36" r="5"/><circle cx="86" cy="36" r="10"/><path d="M70 20h32M75 15l-5 5 5 5M97 15l5 5-5 5"/>'],
  thumb: ['One thumb', 'Steer from anywhere. Wren jumps, glides and leaps alone. Tap to jump, lift or whack.',
    '<circle cx="60" cy="38" r="12"/><circle class="f" cx="65" cy="32" r="5"/><path d="M28 24q32-26 64 0M84 23l8 1 1-8"/>'],
};
const HELP = {
  buttons: { look: 'Left thumb steers. Drag the right side to look, even starting from a button.', jump: 'Tap Jump twice for a double jump. Hold it on the way down to glide.', sneak: 'Tap Sneak for quiet feet. Hounds hear you run.', hit: 'From behind, tap Lift for coins or Whack for a silent knock-out.', dodge: 'Sneak becomes Dodge when you are chased.' },
  swipe: { look: 'Left thumb steers. Drag the right side to look.', jump: 'Tap the right side to jump. Tap again in the air to double jump, and keep holding to glide.', sneak: 'Push the stick gently. The ring turns green. Hounds hear you run.', hit: 'Lift and Whack buttons appear when a target is in range. From behind, a whack is silent.', dodge: 'Flick either thumb to dodge.' },
  thumb: { look: 'Drag anywhere to steer. The camera follows, or a second finger drags it.', jump: 'Keep pushing and Wren jumps gaps, glides and leaps from spires. Tap to jump yourself.', sneak: 'Push gently. The ring turns green, and you stop at edges instead of leaping.', hit: 'Tap when close to a hound: it lifts from behind, and whacks otherwise.', dodge: 'Flick to dodge.' },
};
function howTo() {
  const h = HELP[save.scheme || 'buttons'];
  return `<div class="list"><div><b>Move and look</b>${h.look}</div><div><b>Jump and glide</b>${h.jump}</div><div><b>Climb everything</b>Pipes, wires, spires and hooks glint green. Aim at one and jump. You grab on by yourself.</div><div><b>Sneak</b>${h.sneak}</div>
<div><b>Lift and whack</b>${h.hit}</div><div><b>Fight back</b>Three quick whacks make a combo. Whack as a guard flashes white to counter. ${h.dodge} Whack in mid-air to dive onto a guard below.</div><div><b>Use the shadows</b>Hide in bins, hay and urns. Toss pebbles to lure guards. Break street lamps for darkness. Found bodies raise the alarm, so stash them in a bin.</div><div><b>Bounce</b>Shop awnings are springy. Hold Jump for extra height.</div><div><b>Stay healthy</b>Every ten coins you pick up mends a feather. The safehouse heals you fully and sells gear.</div><div><b>Keyboard</b>WASD and Space. Arrows or mouse drag look. Shift sneaks, E acts, F whacks, X dodges, R tosses.</div></div>`;
}
function useScheme(s) {
  input.setScheme(s); document.body.dataset.scheme = s;
  try { globalThis.Shell?.allowPortrait(s === 'thumb'); } catch { /* only in the Android app */ }
}
function chooseScheme(done, onClose) {
  const now = save.scheme || 'buttons';
  panel('How do you want to play?', `<div class="schemes">${Object.entries(SCHEMES).map(([id, [n, d, art]]) => `<button data-scheme="${id}" aria-pressed="${id === now}"><svg viewBox="0 0 120 60"><rect x="2" y="2" width="116" height="56" rx="9"/>${art}</svg><b>${n}</b>${d}</button>`).join('')}</div>`,
    [['Done', () => { save.scheme ||= 'buttons'; store(); done(); }, 'go'], [`Free running: ${save.free || now === 'thumb' ? 'on' : 'off'}`, () => { save.free = !save.free; store(); chooseScheme(done, onClose); }]]);
  $('pMenu').lastChild.disabled = now === 'thumb'; $('pMenu').lastChild.title = 'Jump gaps and vault obstacles without pressing anything';
  if (onClose) closing = onClose;
  for (const b of document.querySelectorAll('.schemes [data-scheme]')) b.onclick = () => { save.scheme = b.dataset.scheme; store(); useScheme(save.scheme); chooseScheme(done, onClose); };
}
function pause() {
  if (mode !== 'play' && mode !== 'scope') return;
  back = mode; pauseAudio(true); showPause();
}
function showPause() {
  panel('Paused', `<label>Camera speed<input type="range" id="sens" min="0.4" max="2" step="0.1" value="${save.sens}"></label>${howTo()}`,
    [['Resume', resume, 'go'], ['Controls', () => chooseScheme(showPause)], [`Sound: ${save.sound ? 'on' : 'off'}`, (e) => { save.sound = !save.sound; setSound(save.sound); store(); e.target.textContent = `Sound: ${save.sound ? 'on' : 'off'}`; }],
      ['Back to safehouse', () => { resume(); mode = 'play'; $('scope').hidden = true; document.body.classList.remove('calm', 'spy'); begin(); }], ...(stage === 7 ? [['Play the job again', () => { resume(); replay(); }]] : [])]);
  $('sens').oninput = (e) => { save.sens = input.sens = +e.target.value; store(); };
}
function resume() { pauseAudio(false); closePanel(); }
globalThis.magpieBack = () => { if (mode === 'panel' && back !== 'title') { resume(); return true; } if (mode === 'play' || mode === 'scope') { pause(); return true; } if (mode === 'panel') { closePanel(); return true; } return mode === 'talk'; };
const WARES = [['boots', 'Felt-soled boots', 'Hounds only hear you from half as far.', 120], ['smoke', 'Smoke pellets', 'Three a visit. Drop one to vanish mid-chase.', 150], ['pip', 'Padded waistcoat', 'Two extra feathers of health.', 200]];
function shop() {
  back = 'play'; player.hp = player.maxHp; smoke = save.up.smoke ? 3 : 0; hud();
  const gold = save.feathers.length >= 15;
  for (const g of guards) if (g.alert) g.calm();
  panel('Safehouse', `<p>You're patched up. ${gold ? 'All 15 feathers found. The night wind carries you: glides barely drop.' : `Find all 15 teal feathers and your glide gets much longer. You have ${save.feathers.length}.`}</p>` + WARES.map(([id, n, d, c]) => `<div class="ware"><span><b>${n}</b>${d}</span><button data-ware="${id}" ${save.up[id] || save.coins < c ? 'disabled' : ''}>${save.up[id] ? 'Owned' : c + ' coins'}</button></div>`).join(''), [['Back to the roofs', closePanel, 'go']]);
  for (const b of document.querySelectorAll('[data-ware]')) b.onclick = () => { const w = WARES.find((q) => q[0] === b.dataset.ware); save.coins -= w[3]; save.up[w[0]] = 1; store(); applyUpgrades(); sfx('prize'); shop(); };
}

// ---------- HUD ----------
function hud() {
  const s = STAGES[stage];
  $('hp').innerHTML = Array.from({ length: player.maxHp }, (_, i) => `<svg class="${i < player.hp ? '' : 'off'}" viewBox="0 0 24 32"><path d="M12 31V12M12 25C3 20 3 9 13 2c8 8 7 18-1 23Z"/></svg>`).join('');
  $('coins').textContent = save.coins; $('plumes').textContent = save.feathers.length;
  $('goal').textContent = typeof s.goal === 'function' ? s.goal() : s.goal;
  $('smokeBtn').hidden = !save.up.smoke; $('smokeN').textContent = smoke;
}
const v3 = new THREE.Vector3();
function project(x, y, z) { v3.set(x, y, z).project(camera); const behind = v3.z > 1; return { x: (v3.x * 0.5 + 0.5) * innerWidth, y: (-v3.y * 0.5 + 0.5) * innerHeight, behind }; }
function pop(text, o) {
  const q = project(o.x, o.y + 2, o.z); if (q.behind) return;
  const e = document.createElement('div'); e.className = 'pop'; e.textContent = text; e.style.transform = `translate(${q.x}px,${q.y}px) translate(-50%,-50%)`;
  $('pops').append(e); setTimeout(() => e.remove(), 900);
}
const markEls = [0, 1, 2].map(() => { const e = document.createElement('div'); e.className = 'mark'; e.innerHTML = '<i></i><span></span>'; $('marks').append(e); return e; });
function drawMarks() {
  const list = mode === 'play' ? STAGES[stage].marks() : [];
  markEls.forEach((e, i) => {
    const o = list[i]; e.hidden = !o; if (!o) return;
    const q = project(o.x, o.y + 2.2, o.z), m = 54; let { x, y } = q;
    if (q.behind) { x = innerWidth - x; y = innerHeight - 90; }
    e.style.transform = `translate(${clamp(x, m, innerWidth - m).toFixed(1)}px,${clamp(y, 120, innerHeight - 60).toFixed(1)}px)`;
    e.lastChild.textContent = Math.round(Math.hypot(o.x - player.x, o.y - player.y, o.z - player.z)) + ' m';
  });
}
const senses = [0, 1, 2].map(() => { const e = document.createElement('div'); e.innerHTML = '<i></i>'; e.hidden = true; $('sense').append(e); return e; });
function flash(red) { const f = $('flash'); f.className = red ? 'red' : ''; void f.offsetWidth; f.classList.add('go'); }
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* unsupported */ } };

// ---------- events from the simulation ----------
function onPlayer(e, arg) {
  if (e === 'hurt') { sfx('hurt'); flash(true); buzz(60); shake = 0.35; run.hits++; hud(); if (player.hp <= 0) die(); return; }
  if (e === 'swipe') return swing(arg);
  if (e === 'takedown') { arg.fall(); pop('Shh…', arg); return; }
  if (e === 'hide' || e === 'unhide') { sfx('rustle'); const k = level.hides.indexOf(arg); city.bins[k].userData.wob = 0.5; burst(player, arg.kind === 'hay' ? 0xe3b95c : 0x9fb5a8, 8, 2); return; }
  sfx(e);
  if (e === 'bounce') { city.awnings[arg.n].userData.v = -7; burst(player, 0xf6ead2, 8, 3); buzz(20); }
  if (e === 'slam') {
    shake = 0.3; stopT = 0.05; buzz(40); burst(player, 0xd8cdb4, 14, 4);
    for (const g of guards) if (g.awake && Math.hypot(g.x - player.x, g.z - player.z) < 2.1 && Math.abs(g.y - player.y) < 1.5) g.strike(player, 2, 8);
  }
  if (e === 'land') burst(player, 0xd8cdb4, 5, 1.5);
  if (e === 'roll') burst(player, 0xd8cdb4, 6, 2);
  if (e === 'jump2') burst(player, 0xf8efdc, 6, 2);
}
// One whack button, and the situation decides: takedown, grab from a bin, dive, counter or combo.
function swing(n) {
  const cancel = () => { player.attackT = player.comboT = 0; player.noise = 0; };
  const mark = player.grounded && guards.filter((g) => g.behind(player, 2.4)).sort((a, b) => dist(a) - dist(b))[0];
  if (mark) { cancel(); mark.stun = 0.7; player.startTakedown(mark); sfx('roll'); return; }
  if (!player.grounded && player.state === 'move') {
    const below = guards.filter((g) => g.awake && player.y - g.y > 1.6 && dist(g) < 4.5).sort((a, b) => dist(a) - dist(b))[0];
    if (below) { cancel(); player.startDive(below); return; }
  }
  sfx(n > 1 ? 'swipe' + n : 'swipe');
  const foe = guards.find((g) => g.awake && g.wind > 0 && !g.throwing && dist(g) < 3.3 && Math.abs(g.y - player.y) < 1.8);
  const o = foe || target(3.4);
  if (o) {
    const dx = o.x - player.x, dz = o.z - player.z, d = Math.hypot(dx, dz) || 1; player.yaw = Math.atan2(dx, dz);
    if (player.grounded && d > 1.2) { const v = Math.min(13, (d - 1) * 9); player.vx = (dx / d) * v; player.vz = (dz / d) * v; }
  }
  if (foe) { foe.countered(player); player.hurtT = Math.max(player.hurtT, 0.01); sfx('counter'); slowT = 0.4; shake = 0.2; buzz(50); pop('Counter!', foe); burst(foe, 0xffffff, 14, 5); return; }
  hitAt = 0.09; hitN = n;
}
const dist = (o) => Math.hypot(o.x - player.x, o.z - player.z);
let hitAt = 0, hitN = 1;
function onGuard(e, g, arg) {
  const close = dist(g) < 26;
  if (e === 'spotted') { sfx('spotted'); run.seen++; buzz(40); pop('Oi!', g); }
  if (e === 'suspect' && close) sfx('suspect');
  if (e === 'whistle' && close) { sfx('whistle'); pop('Fweeet!', g); }
  if (e === 'body') { sfx('suspect'); pop('Man down!', g); }
  if (e === 'rummage' && close) { sfx('rustle'); city.bins[level.hides.indexOf(arg)].userData.wob = 0.6; }
  if (e === 'found') { pop('Gotcha!', g); if (player.state === 'hidden') player.leaveHide(Math.sin(player.yaw), Math.cos(player.yaw)); player.hurt(g.x, g.z); }
  if (e === 'windup' && close) sfx('windup');
  if (e === 'miss') { sfx('swipe'); if (player.state === 'roll' && dist(g) < 3.5) { pop('Dodged', player); slowT = 0.25; } }
  if (e === 'hit' && mode === 'play') { if (player.state === 'roll') { pop('Dodged', player); slowT = 0.25; } else player.hurt(g.x, g.z); }
  if (e === 'block') { sfx('clang'); shake = 0.12; pop('Clang!', g); player.attackT = 0.35; player.comboT = 0; player.vx = (player.x - g.x) * 5; player.vz = (player.z - g.z) * 5; }
  if (e === 'struck') { sfx('thump'); stopT = 0.06; buzz(20); burst(g, 0xf0664a, 8, 3); }
  if (e === 'ko') { sfx('thump'); stopT = g.stashed ? 0 : 0.09; shake = 0.15; if (!g.stashed && player.state !== 'takedown') pop('Thwack!', g); burst(g, 0xf2b632, 16, 4); gain(10); }
  if (e === 'throw') {
    const y0 = g.y + 1.9, d = Math.max(1, dist(g)), T = d / 15, m = Model.makePebble(); m.scale.setScalar(1.5); world.add(m);
    const tx = player.x + player.vx * T * 0.7, tz = player.z + player.vz * T * 0.7, ty = player.y + 0.9;
    rocks.push({ m, foe: true, x: g.x, y: y0, z: g.z, vx: (tx - g.x) / T, vy: (ty - y0) / T + 6 * T, vz: (tz - g.z) / T, g: 12, t: 2.2 }); sfx('toss');
  }
}
function toss() {
  if (tossCool > 0 || mode !== 'play' || !['move', 'wire', 'spire'].includes(player.state)) return;
  tossCool = 0.9; const sx = Math.sin(player.yaw), sz = Math.cos(player.yaw);
  const d = Math.max(1, raycast(player.x, player.y + 1.3, player.z, sx, 0, sz, 10, level.boxes) - 0.4), T = 0.65, x = player.x + sx * d, z = player.z + sz * d;
  const y = floorAt(x, player.y + 1.3, z, level.boxes), m = Model.makePebble(); world.add(m);
  rocks.push({ m, x: player.x, y: player.y + 1.2, z: player.z, vx: (sx * d) / T, vy: (y - player.y - 1.2) / T + 9 * T, vz: (sz * d) / T, g: 18, t: 3 }); sfx('toss');
}
function moveRocks(dt) {
  for (const o of rocks) {
    o.t -= dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.vy -= o.g * dt; o.m.position.set(o.x, o.y, o.z); o.m.rotation.x += dt * 9;
    if (o.foe && dist(o) < 0.7 && o.y > player.y - 0.1 && o.y < player.y + 1.7 && player.state !== 'roll' && player.state !== 'hidden') { player.hurt(o.x - o.vx, o.z - o.vz); o.t = 0; }
    const f = floorAt(o.x, o.y + 0.5, o.z, level.boxes), wall = level.boxes.some((b) => o.x > b.x0 && o.x < b.x1 && o.z > b.z0 && o.z < b.z1 && o.y > b.y0 && o.y < b.y1);
    if (o.y <= f + 0.05 || wall) { o.t = 0; burst(o, 0xb9c2c4, 5, 1.5); if (!o.foe) { sfx('pebble'); pop('Tik', { x: o.x, y: o.y - 1.5, z: o.z }); makeNoise(guards, o.x, f, o.z, 12); } }
    if (o.t <= 0) world.remove(o.m);
  }
  rocks = rocks.filter((o) => o.t > 0);
}
function target(r) {
  let best = null, bd = r;
  for (const o of [...guards.filter((g) => g.awake), ...fuses.filter((f) => !f.dead)]) { const d = Math.hypot(o.x - player.x, o.z - player.z); if (d < bd && Math.abs(o.y - player.y) < 1.8) { bd = d; best = o; } }
  return best || level.lamps.find((q) => q.on && dist(q) < 1.9 && player.y < 1.5) || null;
}
function strike() {
  if (mode !== 'play') return;
  const reach = (o, r) => { const dx = o.x - player.x, dz = o.z - player.z, d = Math.hypot(dx, dz); return d < r && Math.abs(o.y - player.y) < 1.8 && (d < 0.9 || Math.abs(wrap(Math.atan2(dx, dz) - player.yaw)) < 1.2); };
  // The third hit sweeps everyone in front.
  const hit = guards.filter((g) => g.awake && reach(g, hitN === 3 ? 2.9 : 2.5)).sort((a, b) => dist(a) - dist(b)).slice(0, hitN === 3 ? 9 : 1);
  if (hit.length) { for (const g of hit) g.strike(player, hitN === 3 ? 2 : 1, hitN === 3 ? 10 : 4); return; }
  for (const f of fuses) if (!f.dead && reach(f, 2.4)) {
    f.dead = true; f.mesh.rotation.z = 0.3; f.mesh.scale.y = 0.7; sfx('zap'); shake = 0.25; buzz(50); pop('Zzzap!', f); burst(f, 0xa8fff0, 24, 5); hud(); return;
  }
  const k = level.lamps.findIndex((q) => q.on && reach(q, 2.2));
  if (k >= 0) { level.lamps[k].on = false; city.lampOff(k); sfx('glass'); burst({ ...level.lamps[k], y: 3.2 }, 0xffe08a, 16, 3); makeNoise(guards, level.lamps[k].x, 0, level.lamps[k].z, 11); }
}
function gain(n) { save.coins += n; hud(); store(); }
function burst(o, color, n, speed) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = speed * (0.4 + Math.random() * 0.6); puffs.bits.push({ x: o.x, y: o.y + 0.3 + Math.random() * 0.8, z: o.z, vx: Math.cos(a) * s, vy: s * (0.3 + Math.random() * 0.7), vz: Math.sin(a) * s, t: 0.6, c: color }); }
  puffs.bits = puffs.bits.slice(-90);
}
function die() {
  if (mode === 'dead') return;
  mode = 'dead'; player.hp = 0; input.clear(); save.coins = Math.floor(save.coins * 0.9); store(); setMood(0);
  setTimeout(() => $('flash').className = 'dark', 900);
  setTimeout(() => {
    player.hp = player.maxHp; smoke = save.up.smoke ? 3 : 0; $('flash').className = '';
    for (const g of guards) g.reset();
    player.place(stage === 6 ? level.eggRoom : stage === 5 ? level.inside : level.spawn);
    cam.yaw = stage === 6 ? Math.PI : 0; cam.pitch = 0.3;
    if (stage === 6) startEscape();
    mode = 'play'; hud();
  }, 1500);
}
function useSmoke() {
  if (!save.up.smoke || smoke <= 0 || mode !== 'play') return;
  smoke--; hide = 3.5; sfx('smoke'); burst(player, 0xb9cfcd, 45, 5); for (const g of guards) if (Math.hypot(g.x - player.x, g.z - player.z) < 22) g.calm(); hud();
}

// ---------- spyglass ----------
let aimT = 0;
function startScope() { mode = 'scope'; $('scope').hidden = false; document.body.classList.add('calm', 'spy'); player.place(level.tower); cam.scopeYaw = 0.5; cam.scopePitch = -0.15; aimT = 0; }
function updateScope(dt) {
  cam.scopeYaw = clamp(cam.scopeYaw - input.lookX * 0.35 - input.x * dt * 0.5, -0.6, 1.6); cam.scopePitch = clamp(cam.scopePitch - input.lookY * 0.35 + input.y * dt * 0.4, -0.6, 0.3); input.lookX = input.lookY = 0;
  const eye = { x: player.x, y: player.y + 1.6, z: player.z };
  camera.position.set(eye.x, eye.y, eye.z); camera.rotation.set(cam.scopePitch, cam.scopeYaw, 0, 'YXZ');
  camera.fov += (22 - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  let on = null;
  level.photos.forEach((p, i) => { if (photosDone[i]) return; v3.set(p.x - eye.x, p.y - eye.y, p.z - eye.z).normalize(); const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); if (v3.angleTo(f) < 0.05) on = i; });
  aimT = on === null ? 0 : aimT + dt; document.querySelector('#scope .ring').className = on === null ? 'ring' : 'ring on';
  const left = level.photos.filter((_, i) => !photosDone[i]);
  $('scopeHint').textContent = on !== null ? 'Hold steady' : 'Drag to look. Still to find: ' + left.map((p) => p.name.toLowerCase()).join(', ');
  markEls.forEach((e, i) => { const p = left[i]; e.hidden = !p; if (!p) return; const q = project(p.x, p.y, p.z); e.style.transform = `translate(${clamp(q.behind ? -99 : q.x, 50, innerWidth - 50)}px,${clamp(q.y, 60, innerHeight - 70)}px)`; e.lastChild.textContent = ''; });
  if (aimT > 0.8) { photosDone[on] = true; aimT = 0; sfx('shutter'); flash(); if (photosDone.filter(Boolean).length === 3) { $('scope').hidden = true; mode = 'play'; document.body.classList.remove('calm', 'spy'); go(2); } }
}

// ---------- per-frame ----------
function step(dt, first) {
  const sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
  const i = { mx: cos * input.x - sin * input.y, mz: -sin * input.x - cos * input.y, jump: input.jump, jumpP: first.jump, attackP: first.attack, rollP: first.dodge, rx: first.rx, rz: first.rz, sneak: input.sneak || input.soft, free: save.free, auto: save.scheme === 'thumb' };
  player.update(dt, i);
  if (player.glide && save.feathers.length >= 15) player.vy = Math.max(player.vy, -0.9);
  player.x = clamp(player.x, -63.5, 63.5); player.z = clamp(player.z, -63.5, 63.5);
  if (hitAt > 0 && (hitAt -= dt) <= 0) strike();
  if (first.attack && player.state === 'hidden') { const g = guards.find(grabbable); if (g) { g.fall(true); g.x = player.x; g.z = player.z; pop('Yoink!', player); sfx('rustle'); city.bins[level.hides.indexOf(player.on)].userData.wob = 0.9; } }
  for (const g of guards) g.update(dt, player, hide > 0 || player.state === 'hidden');
  moveRocks(dt);
}
const grabbable = (g) => g.awake && !g.alert && dist(g) < 2.5 && Math.abs(g.y - player.y) < 1;
function world2(dt) {
  run.time += dt; hide = Math.max(0, hide - dt);
  // pickups
  for (const c of coins) if (c.on && Math.abs(c.x - player.x) < 1 && Math.abs(c.z - player.z) < 1 && Math.abs(c.y + 0.3 - player.y - 0.5) < 1.3) { c.on = false; sfx('coin'); gain(5); if (++luck % 10 === 0 && player.hp < player.maxHp) { player.hp++; hud(); pop('Mended', player); } }
  for (const f of plumes) if (f.mesh.visible && Math.hypot(f.x - player.x, f.y - player.y, f.z - player.z) < 1.5) {
    f.mesh.visible = false; save.feathers.push(f.id); sfx('prize'); burst(f, 0x57d6c4, 14, 3); gain(20); pop(`Feather ${save.feathers.length} of 15`, player); if (save.feathers.length === 15) pop('Long glide!', player);
  }
  for (const l of lasers) {
    l.cy = l.y + Math.sin(t * l.w + l.p) * l.ay; l.cz = l.z + Math.sin(t * l.w + l.p) * l.az;
    if (stage < 7 && player.x > l.x0 && player.x < l.x1 && Math.abs(player.z - l.cz) < 0.4 && l.cy > player.y && l.cy < player.y + (player.sneak ? 1 : 1.4) && player.hurt(player.x, l.cz + (player.z > l.cz ? -1 : 1))) { sfx('zap'); for (const g of guards) if (g.def.inside) g.suspect(player.x, player.z); }
  }
  // contextual action
  let act = null;
  const g = guards.find((q) => q.liftable(player));
  if (g) act = ['Lift', () => { g.lifted++; run.lifts++; sfx('lift'); buzz(15); const n = g.lifted * 5; gain(n); if (g.lifted >= 3 && g.hasKey && stage === 2) { g.hasKey = false; keys++; hud(); pop('Key!', player); sfx('prize'); } else pop(`+${n}`, player); }];
  else if (player.state === 'hidden') act = ['Climb out', () => player.leaveHide(Math.sin(player.yaw), Math.cos(player.yaw))];
  else if (player.grounded && player.state === 'move') {
    const body = guards.find((q) => q.state === 'ko' && !q.stashed && dist(q) < 2 && Math.abs(q.y - player.y) < 1), bin = level.hides.filter((q) => Math.abs(q.y - player.y) < 1.3 && dist(q) < (body ? 7 : 1.7)).sort((a, b) => dist(a) - dist(b))[0];
    if (body && bin) act = ['Stash body', () => { body.stashed = true; body.x = bin.x; body.z = bin.z; sfx('rustle'); city.bins[level.hides.indexOf(bin)].userData.wob = 0.8; burst(player, 0xb9cfcd, 10, 2); pop('Out of sight', player); }];
    else if (bin) act = ['Hide', () => player.enterHide(bin)];
  }
  if (!act && near(level.safehouse, 2.4) && player.grounded && stage !== 6) act = ['Safehouse', shop];
  $('actBtn').hidden = !act; if (act && $('actBtn').textContent !== act[0]) $('actBtn').textContent = act[0];
  if (input.take('action') && act) act[1]();
  if (input.take('smoke')) useSmoke();
  tossCool = Math.max(0, tossCool - dt); if (input.take('toss')) toss();
  danger = guards.some((q) => q.alert && dist(q) < 11 && Math.abs(q.y - player.y) < 3) && player.state !== 'hidden'; input.danger = danger;
  light = player.state === 'hidden' ? 0 : lightAt(level, player.x, player.y, player.z);
  const L = $('lit'), txt = player.state === 'hidden' ? 'Hidden' : light < 0.5 ? 'In shadow' : 'In the light'; if (L.textContent !== txt) { L.textContent = txt; L.className = light < 0.5 ? 'dark' : ''; }
  // Remember where they last had eyes on you.
  const eyes = guards.some((q) => q.alert && q.timer > 4.4); if (eyes) ghostAt = { x: player.x, y: player.y, z: player.z, yaw: player.yaw };
  const hunting = guards.some((q) => q.alert || q.state === 'search'); if (!hunting) ghostAt = null;
  ghost.visible = !!ghostAt && !eyes && dist(ghostAt) > 2; if (ghost.visible) { ghost.position.set(ghostAt.x, ghostAt.y, ghostAt.z); ghost.rotation.y = ghostAt.yaw; }
  if (mode === 'play') STAGES[stage].update(dt);
  const close = (q) => Math.hypot(q.x - player.x, q.z - player.z) < 30;
  const seen = guards.some((q) => q.alert && close(q)), warn = guards.some((q) => (q.state === 'suspect' || q.state === 'search' || q.state === 'tend' || q.detect > 0.15) && close(q));
  $('eye').className = seen ? 'seen' : warn ? 'warn' : ''; setMood(seen || stage === 6 ? 2 : warn || stage === 5 ? 1 : 0);
}
function updateCamera(dt) {
  if (mode === 'title') {
    const a = Math.atan2(-MOON.x, -MOON.z) + Math.sin(t * 0.25) * 0.1, d = camera.aspect < 1 ? 6.2 : 4.4;
    camera.position.set(player.x + Math.sin(a) * d, player.y - 0.45, player.z + Math.cos(a) * d);
    const side = camera.aspect < 1 ? 0 : 1.1;
    camera.lookAt(player.x - Math.cos(a) * side, player.y + (camera.aspect < 1 ? 1 : 0.95), player.z + Math.sin(a) * side);
    camera.fov = baseFov; camera.updateProjectionMatrix(); return;
  }
  const ease = 1 - Math.exp(-dt * 30), lx = input.lookX * ease, ly = input.lookY * ease; // smooths uneven touch events
  cam.yaw -= lx; cam.pitch = clamp(cam.pitch + ly, -0.55, 1.25); input.lookX -= lx; input.lookY -= ly;
  // The camera drifts round behind you unless you've just moved it yourself.
  if (mode === 'play' && performance.now() - input.lastLook > 900) cam.yaw -= input.x * dt * (input.y < -0.5 ? 0.6 : 1) * (save.scheme === 'thumb' ? 2.1 : save.scheme === 'swipe' ? 1.5 : 1.25);
  const k = 1 - Math.exp(-dt * 14), ky = 1 - Math.exp(-dt * (player.grounded ? 9 : 14));
  if (Math.hypot(player.x - cam.x, player.z - cam.z) > 15) { cam.x = player.x; cam.y = player.y; cam.z = player.z; }
  cam.x += (player.x - cam.x) * k; cam.y += (player.y - cam.y) * ky; cam.z += (player.z - cam.z) * k;
  const ty = cam.y + (player.state === 'hidden' ? 2.1 : 1.45), cp = Math.cos(cam.pitch), dx = Math.sin(cam.yaw) * cp, dy = Math.sin(cam.pitch), dz = Math.cos(cam.yaw) * cp;
  const want = inMuseum() ? 5.2 : camera.aspect < 1 ? 7.5 : 6.4;
  const hit = Math.max(0.9, raycast(cam.x, ty, cam.z, dx, dy, dz, want + 0.35, level.boxes) - 0.35);
  cam.dist = hit < cam.dist ? hit : cam.dist + (hit - cam.dist) * (1 - Math.exp(-dt * 5));
  shake = Math.max(0, shake - dt); const q = shake * 0.5;
  camera.position.set(cam.x + dx * cam.dist + (Math.random() - 0.5) * q, Math.max(0.3, ty + dy * cam.dist + (Math.random() - 0.5) * q), cam.z + dz * cam.dist);
  camera.lookAt(cam.x, ty, cam.z);
  const fov = baseFov + (player.glide || player.assist ? 6 : 0); camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix();
}
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
function draw(dt) {
  Model.animateThief(thief, player, dt, t);
  if (mode === 'scope') thief.root.visible = false;
  guards.forEach((g, i) => {
    const far = Math.hypot(g.x - camera.position.x, g.z - camera.position.z) > 75, m = rigs[i], s = signs[i];
    m.root.visible = !far && !g.stashed; s.visible = false; if (far || g.stashed) return;
    Model.animateHound(m, g, dt, t); const ink = Math.hypot(g.x - camera.position.x, g.z - camera.position.z) < 28; for (const o of m.inks) o.visible = ink;
    const key = stage === 2 && g.def.key && g.hasKey, kind = g.wind > 0 ? '!!' : g.alert ? '!' : g.state === 'suspect' || g.state === 'search' || g.state === 'tend' ? '?' : key ? 'key' : g.detect > 0.05 ? '?' : null;
    if (kind && g.awake) { s.visible = true; s.material.map = signTex[kind]; s.position.set(g.x, g.y + 1.9 * g.t.scale + 0.85 + Math.sin(t * 5) * 0.06, g.z); const z = kind === '!!' ? 1.3 + Math.sin(t * 30) * 0.25 : kind === '?' && g.state === 'patrol' ? 0.35 + g.detect : 0.9; s.scale.set(z, z, 1); }
  });
  const f = floorAt(player.x, player.y + 0.1, player.z, level.boxes, 0.1), h = player.y - f;
  shadow.visible = mode !== 'scope' && f > -50 && player.state !== 'hidden'; shadow.position.set(player.x, f + 0.05, player.z); shadow.scale.setScalar(clamp(1.1 - h * 0.03, 0.6, 1.1));
  q4.setFromAxisAngle(up, t * 3);
  coins.forEach((c, i) => { const on = c.on ? 1 : 0; coinMesh.setMatrixAt(i, m4.compose(v3.set(c.x, c.y + Math.sin(t * 3 + i) * 0.06, c.z), q4, s3.setScalar(on))); }); coinMesh.instanceMatrix.needsUpdate = true;
  for (const p of plumes) { p.mesh.rotation.y = t * 2; p.mesh.position.y = p.y + Math.sin(t * 2 + p.id) * 0.12; }
  for (const l of lasers) { l.mesh.visible = stage < 7; l.mesh.position.set((l.x0 + l.x1) / 2, l.cy ?? l.y, l.cz ?? l.z); }
  egg.rotation.y = t;
  const b = puffs.bits; for (const p of b) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 7 * dt; }
  puffs.bits = b.filter((p) => p.t > 0); puffs.bits.forEach((p, i) => { puffs.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), q4, s3.setScalar(p.t * 1.6))); puffs.setColorAt(i, col.set(p.c)); });
  puffs.count = puffs.bits.length; puffs.instanceMatrix.needsUpdate = true; if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
  city.glints.t.value = t; city.glints.px.value = innerHeight * quality * 0.9; city.sky.position.copy(camera.position);
  // Arcs round the screen centre point to anyone who is noticing you.
  const noticing = mode === 'play' ? guards.filter((g) => g.awake && !g.alert && g.detect > 0.06 && dist(g) < 25).sort((a, b) => b.detect - a.detect) : [];
  senses.forEach((e, i) => { const g = noticing[i]; e.hidden = !g; if (g) { const a = wrap(Math.atan2(g.x - player.x, g.z - player.z) - cam.yaw - Math.PI); e.style.transform = `rotate(${(-a).toFixed(3)}rad)`; e.style.opacity = 0.35 + g.detect * 0.65; e.firstChild.style.width = 20 + g.detect * 70 + 'px'; } });
  const sb = danger ? 'Dodge' : 'Sneak'; if ($('sneakBtn').textContent !== sb) { $('sneakBtn').textContent = sb; $('sneakBtn').classList.toggle('dodge', danger); }
  const foe = target(3.2), ht = player.state === 'hidden' ? 'Grab' : foe && foe.behind?.(player, 2.4) ? 'Knock out' : foe && foe.on ? 'Smash' : 'Whack'; if ($('hitBtn').textContent !== ht) $('hitBtn').textContent = ht;
  $('hitBtn').hidden = save.scheme !== 'buttons' && !!save.scheme && !foe && !(player.state === 'hidden' && guards.some(grabbable));
  $('sneakBtn').classList.toggle('lit', input.sneak);
  const c = $('clock'); c.hidden = stage !== 6 || mode === 'title'; if (!c.hidden) { c.textContent = Math.max(0, Math.ceil(escapeT)); c.className = escapeT < 15 ? 'low' : ''; }
}
let last = 0, slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.25, (now - last) / 1000 || 0.016); last = now;
  const dt = Math.min(raw, 0.05); t += dt; let gdt = dt;
  input.poll(dt);
  if (input.take('pause')) { if (mode === 'panel' && back !== 'title' && !$('panel').hidden) resume(); else pause(); }
  if (input.take('next') && mode === 'talk') nextLine();
  if (mode === 'talk' && input.take('jump')) { input.jump = false; nextLine(); }
  input.lookOnly = mode === 'scope';
  if (mode === 'play') {
    if (input.take('smart')) input.pressed.add(player.state === 'hidden' ? (guards.some((g) => grabbable(g)) ? 'attack' : 'jump') : guards.some((g) => g.liftable(player)) ? 'action' : player.grounded && target(2.9) ? 'attack' : 'jump');
    const first = { jump: input.take('jump'), attack: input.take('attack'), dodge: input.take('dodge') && (danger || save.scheme === 'buttons' || input.keys.has('KeyX')) };
    if (input.flick && first.dodge) { const [fx, fy] = input.flick, sn = Math.sin(cam.yaw), cs = Math.cos(cam.yaw); first.rx = cs * fx - sn * fy; first.rz = -sn * fx - cs * fy; input.lookX = input.lookY = 0; } input.flick = null;
    // Impacts freeze for a beat, counters and dodges run in slow motion.
    const pace = stopT > 0 ? 0.06 : slowT > 0 ? 0.35 : 1, sim = dt * pace, n = Math.max(1, Math.ceil(sim / (1 / 60))); stopT = Math.max(0, stopT - dt); slowT = Math.max(0, slowT - dt);
    gdt = sim;
    for (let i = 0; i < n && mode === 'play'; i++) { step(sim / n, first); first.jump = first.attack = first.dodge = false; }
    input.airborne = player.state === 'move' && !player.grounded;
    if (mode === 'play') world2(dt);
  } else if (mode === 'dead') player.update(dt, { mx: 0, mz: 0, jump: false, jumpP: false, attackP: false, sneak: false });
  if (mode === 'scope') updateScope(dt); else if (mode !== 'panel' || back !== 'scope') { updateCamera(dt); drawMarks(); }
  draw(mode === 'panel' ? 0 : gdt); city.animate(t, Math.min(dt, 0.033)); renderer.render(scene, camera);
  // Trade resolution for smoothness on slower phones.
  slow += raw; if (++frames === 60) { if (slow / 60 > 0.024 && quality > 0.8 && !document.hidden) { quality = Math.max(0.8, quality * 0.82); resize(); } slow = frames = 0; }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); pauseAudio(true); } else if (mode !== 'panel') pauseAudio(false); });

function start() {
  startAudio(); setSound(save.sound); $('title').hidden = true; $('hud').hidden = false; back = 'play'; mode = 'play';
  if (save.scheme) begin(); else chooseScheme(closePanel, () => { save.scheme ||= 'buttons'; store(); begin(); });
}
$('play').onclick = start;
$('again').onclick = () => { save = { ...FRESH, sens: save.sens, sound: save.sound, scheme: save.scheme, free: save.free, up: {}, feathers: [] }; store(); load(); start(); };
$('how').onclick = () => { back = 'title'; panel('How to play', howTo(), [['Got it', closePanel, 'go']]); };

load();
player.place(level.spires[4]); player.state = 'spire'; player.on = level.spires[4]; player.yaw = Math.atan2(-MOON.x, -MOON.z) + 0.75;
$('load').hidden = true; if (hasSave) { $('play').textContent = 'Continue'; $('again').hidden = false; }
requestAnimationFrame(frame);

// Handles for the automated play-through.
if (location.search === '?test') globalThis.game = { get s() { return { mode, stage, player, guards, level, save, fuses, keys, cam, run, input, renderer, camera, escapeT, city, light, rocks, danger }; }, go, step: frame };
