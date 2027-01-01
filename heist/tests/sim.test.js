// Headless checks of the rules and the level. Run: cd heist/tests && npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLevel, removeTagged } from '../src/main/assets/www/js/level.js';
import { Player } from '../src/main/assets/www/js/player.js';
import { makeGuards, rebuildNav } from '../src/main/assets/www/js/guards.js';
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
  for (const k of ['coins', 'feathers', 'fuses', 'spires']) for (const o of l[k]) { const b = inside(o); assert.ok(!b, `${k} at ${o.x},${o.y},${o.z} is in a ${b?.kind}`); }
  for (const k of ['spawn', 'safehouse', 'tower', 'inside', 'eggRoom']) assert.ok(!inside(l[k]), k);
  for (const c of l.coins) assert.ok(c.y - floorAt(c.x, c.y + 0.1, c.z, l.boxes) < 0.2, `coin ${c.x},${c.y},${c.z} floats`);
});
test('guards complete their patrols', () => {
  const l = buildLevel(), gs = makeGuards(l, () => {}), far = { x: 0, y: 60, z: 0, noise: 0 };
  for (const g of gs) {
    for (const [x, z] of g.def.pts) assert.ok(g.nav.walkable(x, z), `waypoint ${x},${z} y${g.y} blocked`);
    const hit = new Set(); for (let t = 0; t < 120; t += DT) { g.update(DT, far, false); hit.add(g.wp); }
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
  for (let t = 0; t < 12; t += DT) g.update(DT, { x: 0, y: 60, z: 0, noise: 0 }, true);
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
