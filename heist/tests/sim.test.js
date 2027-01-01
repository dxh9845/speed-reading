// Headless checks of the rules and the level. Run: cd heist/tests && npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLevel, removeTagged, lightAt } from '../src/main/assets/www/js/level.js';
import { Player } from '../src/main/assets/www/js/player.js';
import { makeGuards, makeNoise, rebuildNav } from '../src/main/assets/www/js/guards.js';
import { floorAt, NavGrid } from '../src/main/assets/www/js/physics.js';

const DT = 1 / 60;
const idle = { mx: 0, mz: 0, jump: false, jumpP: false, attackP: false, sneak: false };
function run(p, secs, input, until) {
  for (let t = 0; t < secs; t += DT) { p.update(DT, { ...idle, ...(typeof input === 'function' ? input(t, p) : input) }); if (until && until(p)) return true; }
  return false;
}
const place = (p, x, y, z) => p.place({ x, y, z });
const toward = (p, x, z) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1; return { mx: dx / d, mz: dz / d }; };

test('standing still on the safehouse roof is stable', () => {
  const p = new Player(buildLevel()); run(p, 2, {});
  assert.equal(p.y, 8); assert.ok(p.grounded);
});
test('double jump clears a street, and walls stop you', () => {
  const p = new Player(buildLevel()); place(p, 0, 8, 41); 
  run(p, 3, (t) => ({ mz: p.z > 30 ? -1 : 0, jump: t < 1, jumpP: Math.abs(t - 0.05) < DT / 2 || Math.abs(t - 0.6) < DT / 2 }), (q) => q.z < 31.9 && q.grounded);
  assert.equal(p.y, 6);
  place(p, -4, 0, 12); run(p, 3, { mz: 1 }); assert.ok(p.z < 16 && p.y === 0);
});
test('gliding falls slowly', () => {
  const l = buildLevel(), p = new Player(l); place(p, 12, 15, 12); p.grounded = false;
  run(p, 1.5, { jump: true }); assert.ok(p.glide && p.y > 10, `y ${p.y}`);
});
test('every pipe climbs to its roof', () => {
  const l = buildLevel(), p = new Player(l);
  for (const q of l.pipes) {
    place(p, q.x + q.nx * 1.2, q.y0, q.z + q.nz * 1.2);
    run(p, 6, { mx: -q.nx, mz: -q.nz }, (b) => b.y >= q.y1);
    assert.ok(Math.abs(p.y - q.y1) < 0.01, `pipe ${q.x},${q.z} stopped at ${p.y}`);
    run(p, 0.2, {}); assert.ok(p.grounded, `pipe ${q.x},${q.z} top is not standable`);
  }
});
test('every wire can be walked both ways and ends on a roof', () => {
  const l = buildLevel(), p = new Player(l);
  for (const w of l.wires) for (const s of [1, -1]) {
    place(p, (w.ax + w.bx) / 2, (w.ay + w.by) / 2 - w.sag + 0.3, (w.az + w.bz) / 2); p.grounded = false; p.state = 'move';
    run(p, 1, {}, (b) => b.state === 'wire'); assert.equal(p.state, 'wire');
    run(p, 9, { mx: ((w.bx - w.ax) / w.len) * s, mz: ((w.bz - w.az) / w.len) * s }, (b) => b.state !== 'wire');
    run(p, 0.5, {}); assert.ok(p.grounded && p.y > 5, `wire ${w.ax},${w.az} dropped you at y=${p.y}`);
  }
});
test('spires chain across the plaza to the museum roof', () => {
  const l = buildLevel(), p = new Player(l); place(p, 0, 6, 17.2);
  const seen = new Set();
  run(p, 14, (t, q) => ({ mz: -1, jumpP: q.state === 'spire' || (q.grounded && q.y === 6) }), (q) => { if (q.state === 'spire') seen.add(q.on); return q.grounded && q.y === 8; });
  assert.equal(seen.size, 3); assert.ok(p.z < -16, `ended at ${p.z}`);
});
test('every hook can be reached and swings', () => {
  const l = buildLevel(), p = new Player(l);
  for (const h of l.hooks) {
    const ok = [-1, 1].some((s) => {
      const x = h.x + (h.axis === 'x' ? 5 * s : 0), z = h.z + (h.axis === 'z' ? 5 * s : 0);
      const y = floorAt(x, 30, z, l.boxes); place(p, x, y, z);
      return run(p, 3, (t, q) => ({ ...toward(q, h.x, h.z), jumpP: t < DT }), (q) => q.state === 'swing');
    });
    assert.ok(ok, `hook ${h.x},${h.z}`);
  }
});
test('nothing collectable or mission-critical is buried in a wall', () => {
  const l = buildLevel();
  const inside = (o, up = 0.3) => l.boxes.find((b) => o.x > b.x0 && o.x < b.x1 && o.z > b.z0 && o.z < b.z1 && o.y + up > b.y0 && o.y + up < b.y1);
  for (const k of ['coins', 'feathers', 'fuses', 'spires', 'lamps']) for (const o of l[k]) { const b = inside(o); assert.ok(!b, `${k} at ${o.x},${o.y},${o.z} is in a ${b?.kind}`); }
  for (const k of ['spawn', 'safehouse', 'tower', 'inside', 'eggRoom']) assert.ok(!inside(l[k]), k);
  for (const c of l.coins) assert.ok(c.y - floorAt(c.x, c.y + 0.1, c.z, l.boxes) < 0.2, `coin ${c.x},${c.y},${c.z} floats`);
});
test('guards complete their patrols', () => {
  const l = buildLevel(), gs = makeGuards(l, () => {}), far = { x: 0, y: 60, z: 0, noise: 0 };
  for (const g of gs) {
    if (g.type === 'curator') continue; // has his own test
    for (const [x, z] of g.def.pts) assert.ok(g.nav.walkable(x, z), `waypoint ${x},${z} y${g.y} blocked`);
    const hit = new Set(); for (let t = 0; t < 130; t += DT) { g.update(DT, far, false); hit.add(g.wp); }
    assert.equal(hit.size, 4, `guard at ${g.def.pts[0]}`);
  }
});
test('guards spot you in front, not behind, and give up when you vanish', () => {
  const l = buildLevel(), ev = [], g = makeGuards(l, (e) => ev.push(e))[0];
  const p = new Player(l); place(p, g.x, 0, g.z - 5); g.yaw = 0; g.pause = 99;
  for (let t = 0; t < 2; t += DT) g.update(DT, p, false);
  assert.equal(g.state, 'patrol');
  place(p, g.x, 0, g.z + 3); // blocked by nothing, straight ahead
  for (let t = 0; t < 2.5; t += DT) g.update(DT, p, false);
  assert.equal(g.state, 'chase'); assert.ok(ev.includes('windup') || ev.includes('hit') || ev.includes('spotted'));
  for (let t = 0; t < 32; t += DT) g.update(DT, { x: 0, y: 60, z: 0, noise: 0 }, true);
  assert.equal(g.state, 'patrol');
});
test('with the alarm on, the front door leads out to the plaza', () => {
  const l = buildLevel(), gs = makeGuards(l, () => {});
  const before = new NavGrid(0, [-64, -64, 64, 64], l.boxes);
  assert.equal(before.path(3, -50, 0, -10), null);
  removeTagged(l, 'door'); rebuildNav(l, gs);
  assert.ok(gs[13].nav.path(3, -50, 0, -10));
});
test('the open skylight drops you into the museum', () => {
  const l = buildLevel(); removeTagged(l, 'skylight');
  const p = new Player(l); place(p, 0, 9, -21.5); p.grounded = false; run(p, 3, {}); assert.equal(p.y, 0);
});

// Free running: no jump button anywhere below.
test('one thumb: steering alone crosses the plaza by spire', () => {
  const l = buildLevel(), p = new Player(l); place(p, 0, 6, 22);
  const seen = new Set();
  run(p, 14, { mz: -1, auto: true }, (q) => { if (q.state === 'spire') seen.add(q.on); return q.grounded && q.z < -16; });
  assert.equal(seen.size, 3); assert.equal(p.y, 8);
});
test('one thumb: steering alone jumps and glides over a street', () => {
  const l = buildLevel(), p = new Player(l); place(p, -19, 7, 46);
  run(p, 7, { mz: 0, mx: -1, auto: true }, (q) => q.x < -40.5 && q.grounded);
  assert.ok(p.x < -40 && p.y >= 9, `at ${p.x},${p.y}`); // the roof, or the hut on it
});
test('one thumb: hooks swing and release by themselves', () => {
  const l = buildLevel(), p = new Player(l); place(p, 31, 8, 0); let swung = false;
  run(p, 6, { mx: 1, auto: true }, (q) => { swung ||= q.state === 'swing'; return swung && q.grounded; });
  assert.ok(swung); assert.equal(p.y, 12);
});
test('free running steps onto wires and vaults crates, but sneaking stays put', () => {
  const l = buildLevel(), p = new Player(l); place(p, 3, 8, 44);
  assert.ok(run(p, 2, { mx: 1, free: true }, (q) => q.state === 'wire'));
  place(p, -14, 0, 14); assert.ok(run(p, 2, { mx: 1, free: true }, (q) => q.grounded && q.y === 1.3));
  const ev = []; const s = new Player(l, (e) => ev.push(e)); place(s, 0, 8, 41.5); run(s, 0.5, { mz: -1, free: true, sneak: true });
  assert.ok(!ev.includes('jump') && !ev.includes('leap'));
});
test('one thumb: from any roof, running at the next one lands on something climbable', () => {
  const l = buildLevel(), p = new Player(l); let fell = 0, tries = 0;
  for (const b of l.buildings) for (const [mx, mz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = l.buildings.find((o) => o.i === b.i + mx && o.j === b.j + mz); if (!n || n.h - b.h > 3) continue;
    tries++; place(p, b.x + (mz ? -1.5 : 0), b.h, b.z + (mx ? 1.5 : 0));
    const over = (q) => Math.abs(q.x - n.x) < 8.4 && Math.abs(q.z - n.z) < 8.4 && q.grounded && q.y >= n.h - 0.1;
    if (!run(p, 7, { mx, mz, auto: true }, over)) fell++;
  }
  assert.ok(tries > 40 && fell <= tries * 0.1, `${fell} of ${tries} crossings failed`);
});

const ahead = (g, d, extra) => ({ x: g.x + Math.sin(g.yaw) * d, y: g.y, z: g.z + Math.cos(g.yaw) * d, vx: 0, vz: 0, noise: 0, sneak: false, state: 'move', ...extra });
const guardAt = (l, emit, type = 'hound') => { const gs = makeGuards(l, emit), g = gs.find((q) => q.type === type && q.y === 0 && !q.def.inside); g.pause = 99; return [g, gs]; };
const fill = (g, p) => { let t = 0; while (!g.alert && t < 12) { g.pause = 9; g.yaw = 0; g.update(DT, p, false); if (g.state !== 'chase') g.state = 'patrol'; t += DT; } return t; };

test('awnings bounce you up to the rooftops, higher if you hold jump', () => {
  const l = buildLevel(), p = new Player(l), tops = {};
  for (const jump of [false, true]) { const a = l.awnings[0]; place(p, a.x, a.y + 2, a.z); p.grounded = false; let top = 0, hit = 0; p.emit = (e) => { if (e === 'bounce') hit++; }; run(p, 2.5, { jump }, (q) => { if (hit) top = Math.max(top, q.y); return false; }); assert.ok(hit); tops[jump] = top; }
  assert.ok(tops.false > 6 && tops.true > tops.false + 1.5, JSON.stringify(tops));
  for (const a of l.awnings) assert.ok(!l.boxes.some((b) => a.x > b.x0 && a.x < b.x1 && a.z > b.z0 && a.z < b.z1 && a.y + 1 > b.y0 && a.y < b.y1), `awning ${a.x},${a.z} is blocked`);
});
test('shadow hides you: lamps matter, and breaking one helps', () => {
  const l = buildLevel(), q = l.lamps[0]; assert.ok(lightAt(l, q.x, 0, q.z) > 0.9); q.on = false; assert.ok(lightAt(l, q.x, 0, q.z) < 0.5);
  const [g] = guardAt(l, () => {}); g.yaw = 0; const p = ahead(g, 5, { sneak: true });
  const [lit] = [l.lamps.push({ x: p.x, y: 0, z: p.z, on: true })]; const a = fill(g, p); l.lamps[lit - 1].on = false; g.reset(); const b = fill(g, p);
  assert.ok(b > a * 1.5, `lit ${a.toFixed(2)}s, dark ${b.toFixed(2)}s`);
});
test('pebbles lure guards and a scout whistles up the pack', () => {
  const l = buildLevel(), ev = [], [g, gs] = guardAt(l, (e) => ev.push(e)); const far = { x: 0, y: 60, z: 0, noise: 0 };
  makeNoise(gs, g.x + 6, 0, g.z, 9); assert.equal(g.state, 'suspect');
  const x0 = g.x; for (let t = 0; t < 4; t += DT) g.update(DT, far, false); assert.ok(g.x > x0 + 3);
  const s = gs.find((q) => q.type === 'scout' && q.y === 0); gs[0].x = s.x + 20; gs[0].z = s.z; s.spot(ahead(s, 3)); assert.ok(ev.includes('whistle') && gs[0].hurry);
});
test('guards find knocked-out friends and wake them', () => {
  const l = buildLevel(), ev = [], [g, gs] = guardAt(l, (e) => ev.push(e)), m = gs[1] === g ? gs[2] : gs[1]; const far = { x: 0, y: 60, z: 0, noise: 0 };
  Object.assign(m, { x: g.x, z: g.z + 6 }); g.yaw = 0; m.fall(); for (let t = 0; t < 6; t += DT) g.update(DT, far, false);
  assert.ok(ev.includes('body')); assert.ok(m.awake); assert.equal(g.state, 'search');
  m.fall(true); g.reset(); Object.assign(g, { x: m.x, z: m.z - 5, yaw: 0, pause: 9 }); g.update(DT, far, false); assert.equal(g.state, 'patrol', 'stashed bodies stay hidden');
});
test('bins hide you, unless a guard watched you climb in', () => {
  const l = buildLevel(), ev = [], [g] = guardAt(l, (e) => ev.push(e)), p = new Player(l), h = l.hides[0];
  Object.assign(g, { x: h.x + 1.5, z: h.z + 4 }); p.enterHide(h); g.yaw = Math.PI; for (let t = 0; t < 3; t += DT) { g.yaw = Math.PI; g.pause = 9; g.update(DT, p, true); } assert.ok(!g.alert);
  g.state = 'chase'; g.timer = 4.5; g.seen = [h.x, h.z]; for (let t = 0; t < 3; t += DT) g.update(DT, p, true); assert.ok(ev.includes('found'));
  p.update(DT, { ...idle, jumpP: true }); assert.equal(p.state, 'move'); run(p, 1, {}); assert.ok(p.grounded);
});
test('brutes block from the front but not mid-swing; slingers reach rooftops', () => {
  const l = buildLevel(), ev = [], [b, gs] = guardAt(l, (e) => ev.push(e), 'brute'); b.yaw = 0; b.state = 'chase'; const p = ahead(b, 1.5);
  assert.equal(b.strike(p), 'block'); b.wind = 0.3; assert.equal(b.strike(p), 'hit');
  const s = gs.find((g) => g.type === 'slinger'); s.yaw = 0; const up = ahead(s, 6, { y: 8 }); s.state = 'chase'; s.seen = [up.x, up.z]; s.timer = 4; l.boxes.length = 1;
  for (let t = 0; t < 2; t += DT) s.update(DT, up, false); assert.ok(ev.includes('throw'));
});
test('only one guard swings at a time', () => {
  const l = buildLevel(), gs = makeGuards(l, () => {}).slice(0, 4), p = { x: 0, y: 0, z: 12, vx: 0, vz: 0, noise: 0, state: 'move' }; let worst = 0;
  gs.forEach((g, i) => { g.mates = gs; g.t = { ...g.t, throws: false }; g.x = Math.cos(i * 1.5) * 4; g.z = 12 + Math.sin(i * 1.5) * 2.5; g.spot(p); });
  for (let t = 0; t < 10; t += DT) { for (const g of gs) g.update(DT, p, false); worst = Math.max(worst, gs.filter((g) => g.wind > 0).length); } assert.equal(worst, 1);
});
test('combos chain, rolls dodge damage, dives land on target', () => {
  const ev = [], l = buildLevel(), p = new Player(l, (e, a) => ev.push(e + (e === 'swipe' ? a : '')));
  run(p, 1.2, (t) => ({ attackP: Math.round(t / DT) % 9 === 0 })); assert.deepEqual(ev.filter((e) => e.startsWith('swipe')).slice(0, 4), ['swipe1', 'swipe2', 'swipe3', 'swipe1']);
  p.place(l.spawn); p.update(DT, { ...idle, mx: 1, rollP: true }); assert.equal(p.state, 'roll'); assert.equal(p.hurt(0, 0), false); run(p, 0.6, {}); assert.equal(p.state, 'move');
  place(p, 12, 9, 12); p.grounded = false; p.startDive({ x: 14, y: 0, z: 13 }); run(p, 1, {}, (q) => q.grounded); assert.ok(ev.includes('slam') && Math.hypot(p.x - 14, p.z - 13) < 0.6);
});
test('hiding places and waypoints are reachable on foot', () => {
  const l = buildLevel(), gs = makeGuards(l, () => {}), nav = gs[0].nav, inn = gs.find((g) => g.def.inside).nav;
  for (const h of l.hides.filter((q) => !q.y)) assert.ok((h.kind === 'urn' ? inn : nav).path(h.kind === 'urn' ? 0 : 12, h.kind === 'urn' ? -20 : 12, h.x, h.z), `hide ${h.x},${h.z}`);
});

// ---- later chapters, new moves, security and the boss
const js = '../src/main/assets/www/js/';
const { buildVault, buildTrain, buildArena, gantries, press } = await import(js + 'stages.js');
const { Eye, SKILL } = await import(js + 'guards.js');
const { moveBoxes } = await import(js + 'physics.js');

test('later chapters: patrols are walkable and checkpoints are safe ground', () => {
  for (const make of [buildVault, buildTrain, buildArena]) {
    const l = make();
    for (const g of makeGuards(l, () => {})) for (const [x, z] of g.def.pts) assert.ok(g.nav.walkable(x, z), `${l.name} ${g.type} waypoint ${x},${z}`);
    for (const c of l.checks) { const p = new Player(l); p.place(c); run(p, 1, {}); assert.ok(p.grounded && Math.abs(p.y - c.y) < 0.02, `${l.name} checkpoint ${c.z} at y=${p.y}`); }
  }
});
test('wall runs hold height, and a wall kick springs away once per wall', () => {
  const l = buildVault(), ev = [], p = new Player(l, (e) => ev.push(e)); place(p, -2, 7, -112.9);
  run(p, 3, () => ({ mx: -0.25, mz: -1, jumpP: p.grounded && p.z < -118.4 }), (q) => q.state === 'wallrun'); assert.equal(p.state, 'wallrun');
  const y = p.y; run(p, 0.6, { mx: -0.2, mz: -1 }); assert.ok(p.y > y - 0.3 && p.state === 'wallrun');
  p.update(DT, { ...idle, mz: -1, jumpP: true }); assert.ok(p.vx > 3 && p.vy > 8 && ev.includes('kick'));
});
test('the long vault gap cannot be cleared by jumping alone', () => {
  for (const second of [0.4, 0.55, 0.7, 0.8]) {
    const p = new Player(buildVault()); place(p, 0, 7, -116); let off = -1;
    run(p, 4, (t) => { const i = { mz: -1 }; if (off < 0 && p.z < -118.6) { off = t; i.jumpP = true; } else if (Math.abs(t - off - second) < DT / 2) i.jumpP = true; return i; }, (q) => q.y < 0);
    assert.ok(p.y < 1, `cleared with second jump at ${second}`);
  }
});
test('air dash works once per jump, and flow raises top speed until you are hurt', () => {
  const ev = [], p = new Player(buildLevel(), (e) => ev.push(e)); place(p, 0, 8, 52); p.grounded = false; p.vy = 9; p.y = 12;
  run(p, 0.1, { mz: -1, rollP: true }); run(p, 0.2, { mz: -1, rollP: true }); assert.equal(ev.filter((e) => e === 'dash').length, 1);
  const q = p.pace; p.chain(1); assert.ok(p.pace > q); p.hurt(0, 0); assert.equal(p.flow, 0);
});
test('platforms carry you, and presses catch you underneath', () => {
  const l = buildVault(), p = new Player(l), m = l.movers[0]; let T = 0; moveBoxes(l, T, p); place(p, 0, 0, -16.6); let worst = 0;
  for (; T < 6; T += DT) { moveBoxes(l, T, p); p.update(DT, idle); worst = Math.max(worst, Math.abs(p.x - (m.box.x0 + m.box.x1) / 2)); }
  assert.ok(p.grounded && worst < 0.3, `slid ${worst}`);
  let hit = false; for (T = 0; T < 3; T += DT) { place(p, 0, 7, -98); hit ||= !!moveBoxes(l, T, p); } assert.ok(hit); assert.equal(press(0.1, 2.9, 0), 1);
});
test('signal bridges pass over a rolling player but not a standing one', () => {
  const ys = new Set(); for (let T = 0; T < 20; T += 0.05) for (const g of gantries(T)) ys.add(g.y); assert.deepEqual([...ys].sort(), [1.3, 5]);
  const p = new Player(buildTrain()); place(p, 0, 0, -3); p.startRoll({ mx: 0, mz: -1 }); run(p, 0.1, {}); assert.ok(p.h < 1.3);
});
test('the curator walks home if unseen, and notices a careless tail', () => {
  const l = buildLevel(), ev = [], c = makeGuards(l, (e, g) => g.type === 'curator' && ev.push(e)).find((g) => g.type === 'curator'), p = { x: 0, y: 0, z: 0, noise: 0, sneak: false, vx: 0, vz: 0 };
  c.update(DT, p, false); assert.ok(c.stashed && !c.awake); c.start();
  for (let t = 0; t < 140 && !ev.length; t += DT) { p.x = c.x - Math.sin(c.yaw) * 12; p.y = 14; p.z = c.z - Math.cos(c.yaw) * 12; c.update(DT, p, false); } assert.deepEqual(ev, ['home']);
  ev.length = 0; c.start(); c.pause = 0; for (let t = 0; t < 4 && !ev.length; t += DT) { p.y = 0; p.x = c.x + Math.sin(c.yaw) * 4; p.z = c.z + Math.cos(c.yaw) * 4; c.update(DT, p, false); } assert.deepEqual(ev, ['tailed']);
});
test('security lamps see through shadow, sweep away, and can be dazzled', () => {
  const l = buildVault(), ev = [], gs = makeGuards(l, () => {}), e = new Eye({ ...l.eyes[0], sweep: 0 }, l, (x) => ev.push(x)), p = new Player(l); place(p, e.x + Math.sin(e.yaw) * 5, 0, e.z + Math.cos(e.yaw) * 5);
  e.blind = 2; for (let t = 0; t < 1.9; t += DT) e.update(DT, t, p, false, gs); assert.equal(ev.length, 0);
  for (let t = 0; t < 2; t += DT) e.update(DT, t, p, false, gs); assert.deepEqual(ev, ['eye']); assert.ok(gs.some((g) => g.state === 'suspect'));
});
test('the Baron shrugs off blows until he crashes, and falls after three phases', () => {
  const l = buildArena(), ev = [], [b] = makeGuards(l, (e) => ev.push(e)), p = new Player(l); place(p, 0, 0, 8);
  assert.equal(b.strike(p, 1), 'block');
  const until = (f, s = 60) => { for (let t = 0; t < s; t += DT) { p.hp = 4; p.hurtT = 0; p.grounded = true; p.state = 'move'; p.sneak = false; p.noise = 0; p.x = Math.sin(t) * 7; p.z = 6; b.update(DT, p, false); if (f()) return true; } return false; };
  assert.ok(until(() => ev.includes('quake'))); while (b.phase === 1) { assert.ok(until(() => b.open), 'never opened'); b.strike(p, 2); }
  assert.ok(ev.includes('crash'));
  assert.equal(b.phase, 2); assert.equal(b.strike(p, 2), 'block'); for (let k = 0; k < 2; k++) { b.rest = 0; b.yaw = 0; b.state = 'patrol'; place(p, b.x, 0, b.z - 1.5); assert.ok(b.behind(p, 2.4)); b.fall(); }
  assert.equal(b.phase, 3); assert.ok(until(() => ev.includes('bomb'))); while (b.awake) b.bombed(); assert.ok(ev.includes('won'));
});
test('difficulty and alert level sharpen guards', () => {
  const see = (s, h) => { SKILL.see = s; SKILL.heat = h; const g = makeGuards(buildLevel(), () => {})[0], p = { x: g.x, y: 0, z: g.z + 7, sneak: false, noise: 0, vx: 0, vz: 0, hp: 4 }; g.yaw = 0; g.pause = 99; for (let t = 0; t < 1; t += DT) g.update(DT, p, false); return g.alert ? 9 : g.detect; };
  const a = see(0.75, 0), b = see(1.2, 0), c = see(1.2, 3); SKILL.see = 1; SKILL.heat = 0; assert.ok(a < b && b <= c, `${a} ${b} ${c}`);
});
