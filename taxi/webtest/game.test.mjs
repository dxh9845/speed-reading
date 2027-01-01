// Run with: node --test taxi/webtest/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
const js = '../src/main/assets/www/js/';
const map = await import(js + 'citymap.js'), car = await import(js + 'vehicle.js'), rules = await import(js + 'rules.js');
const people = await import(js + 'people.js');
const { MAPS } = await import(js + 'maps.js');
const TOWNS = [...MAPS.filter(m => m.id !== 'uncharted').map(m => [m.id, 1]), ...Array.from({ length: 25 }, (_, k) => ['uncharted', k * 37 + 1])];
const drive = (c, input, seconds, on, city = flat) => { for (let t = 0; t < seconds; t += 1 / 120) car.stepCab(c, input, 1 / 120, city, on); return c; };
const straight = { steer: 0, gas: true };
// A featureless plain for handling tests.
const flat = { E: 2000, G: 4, n: 1001, ramps: [], edges: [], solid: new Map(), height: new Float32Array(1002001), edge: new Float32Array(1002001).fill(17), drive: new Float32Array(1002001).fill(50) };
const node = () => 0;
const onFlat = (name, f) => test(name, () => { map.useCity(flat); f(); });

for (const [id, seed] of TOWNS) test(`${id} ${seed}: sound roads, clear lanes, good routes`, () => {
  const city = map.buildCity(id, seed), R = map.rng(3);
  assert.deepEqual(map.faults(city), []);
  assert.ok(city.landmarks.length >= 10, `${city.landmarks.length} landmarks`); assert.ok(city.ramps.length >= 4, `${city.ramps.length} ramps`); assert.ok(city.buildings.length > 50);
  for (const e of city.edges) for (let s = 0; s <= e.len; s += 5) for (const o of [-0.6, 0, 0.6]) { const p = map.beside(e, s, o * e.w); assert.equal(map.collide(city, p.x, 0, p.z, 1.2), null, `road ${e.i} at ${s}`); }
  assert.ok(city.shortcuts.length >= 6, `${city.shortcuts.length} shortcuts`); assert.ok(city.ramps.filter(q => q.road).length >= 5);
  for (const q of city.shortcuts) for (let u = -q.len / 2; u < q.len / 2; u += 3) for (const o of [-2.5, 0, 2.5]) { const x = q.x + q.dx * u - q.dz * o, z = q.z + q.dz * u + q.dx * o; assert.equal(map.collide(city, x, 0, z, 1.2), null, 'clear alley'); assert.ok(map.landAt(city, x, z) > 0); }
  let steep = 0; for (const e of city.edges) for (let s = 2; s < e.len - 2; s += 3) { const a = map.pose(e, s - 2), b = map.pose(e, s + 2); steep = Math.max(steep, Math.abs(map.baseHeight(b.x, b.z) - map.baseHeight(a.x, a.z)) / 4); }
  assert.ok(steep < 0.6, `gradient ${steep}`);
  const stops = [...city.landmarks.map(l => l.stop), ...Array.from({ length: 80 }, () => map.randomStop(city, R))];
  for (const q of stops) for (const t of city.ramps) if (t.road || q.e === undefined) assert.ok(Math.hypot(t.x - q.x, t.z - q.z) > 17, 'room to stop');
  const shut = map.roadworks(city, 3, R); assert.ok(city.edges.filter(e => e.closed).length > 0 && shut.length > 0);
  for (let k = 0; k < 60; k++) {
    const from = map.randomStop(city, R), goal = city.landmarks[k % city.landmarks.length].stop, r = map.route(city, from.x, from.z, R() * 6, goal), p = r.points;
    assert.deepEqual([p.at(-1).x, p.at(-1).z], [goal.x, goal.z]); assert.ok(r.length < 2600, `${r.length}`);
    for (let i = 1; i < p.length; i++) { assert.ok(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z) < 16); assert.ok(map.roadEdge(city, p[i].x, p[i].z) < 1.5, 'on the road'); }
  }
});
test('routes go round roadworks', () => {
  const city = map.buildCity('wickport'), R = map.rng(8); map.roadworks(city, 4, R); let through = 0;
  for (let k = 0; k < 200; k++) { const a = map.randomStop(city, R), g = city.landmarks[k % 12].stop; for (const p of map.route(city, a.x, a.z, 0, g).points) { const q = map.nearest(city, p.x, p.z); if (q.e.closed && q.d < 0.1 && q.s > 30 && q.s < q.e.len - 30) through++; } }
  assert.equal(through, 0);
});
onFlat('the cab reaches top speed, and Glow goes faster', () => {
  const c = drive(car.createCab(node(0), node(0), 0), straight, 6); assert.ok(c.speed > 28 && c.speed <= car.MAX + 1, `${c.speed}`);
  const b = car.createCab(node(0), node(0), 0); b.glow = 1; drive(b, { ...straight, boost: true }, 2.5); assert.ok(b.speed > 38, `${b.speed}`);
});
onFlat('the throttle is analogue, and braking on through zero reverses', () => {
  const at = gas => drive(car.createCab(node(0), node(0), 0), { steer: 0, gas }, 8).speed;
  assert.equal(at(0), 0); assert.ok(Math.abs(at(0.5) - 17) < 2.5, `${at(0.5)}`); assert.ok(at(0.25) < at(0.5) && at(0.5) < at(1));
  const c = car.createCab(node(0), node(2), 0); drive(c, { steer: 0, brake: 1 }, 2); assert.ok(c.speed < -10);
});
onFlat('steering right turns right, and braking stops', () => {
  const c = drive(car.createCab(node(0), node(1), 0), { steer: 1, gas: true }, 0.8); assert.ok(c.x < node(0), 'facing +z, right is -x');
  const d = drive(car.createCab(node(0), node(0), 0), straight, 4), v = d.speed; drive(d, { steer: 0, brake: true }, 0.9); assert.ok(v > 25 && d.speed < 2);
});
onFlat('drifting slides more than gripping', () => {
  const slip = drift => { const c = drive(car.createCab(node(0), node(0), 0), straight, 4); drive(c, { steer: -1, gas: true, drift }, 0.5); return c.slip; };
  assert.ok(slip(true) > slip(false) * 1.8);
});
onFlat('loose dirt slides more than tarmac', () => {
  const slip = kind => { map.useCity({ ...flat, edge: flat.edge }); const c = drive(car.createCab(0, 0, 0), straight, 4), road = { kind, pts: [{ x: 0, z: 0, tx: 0, tz: 1 }, { x: 0, z: 900, tx: 0, tz: 1 }], step: 900, len: 900 }; c.feel = 0; drive(c, { steer: -1, gas: true }, 0.5, undefined, { ...flat, edge: new Float32Array(1002001).fill(-3), edges: [road] }); return c.slip; };
  assert.ok(slip('dirt') > slip('street') * 1.3);
});
for (const { id } of MAPS) test(`${id}: ramps fly, and a wild driver never escapes`, () => {
  const city = map.buildCity(id, 5), R = map.rng(9); let air = 0;
  for (const q of city.ramps) { const c = car.createCab(q.x - q.dx * 14, q.z - q.dz * 14, Math.atan2(q.dx, q.dz)); c.vx = q.dx * 30; c.vz = q.dz * 30; drive(c, straight, 2, (e, v) => { if (e === 'land') air = Math.max(air, v); }, city); }
  assert.ok(air > 0.5, `${air}`);
  const s = map.randomStop(city, R), c = car.createCab(s.x, s.z, 0); let input = straight;
  for (let k = 0; k < 120 * 150; k++) {
    if (k % 90 === 0) { input = { steer: R() * 2 - 1, gas: R() < 0.85, brake: R() < 0.12, drift: R() < 0.3, boost: R() < 0.3 }; c.glow = 1; }
    car.stepCab(c, input, 1 / 120, city); assert.ok(Number.isFinite(c.x + c.y + c.z + c.vx + c.heading));
    if (k % 6 === 0) { assert.ok(!map.inBuilding(city, c.x, c.y + 0.51, c.z) || c.y > 4, 'inside a building'); const p = map.nearest(city, c.x, c.z); assert.ok(map.landAt(city, c.x, c.z) > -1 || p.d < p.e.w + 5, 'in the sea'); }
  }
});
test('combos multiply, expire and reset', () => {
  const c = rules.createCombo(); for (let i = 0; i < 6; i++) c.add(); assert.equal(c.mult, 3); c.tick(5); assert.equal(c.count, 0);
  assert.ok(rules.dropBonus(9, 10).tip > rules.dropBonus(1, 10).tip); assert.ok(rules.pickupTime(300, 20) < rules.pickupTime(300, 0));
});
test('passengers are varied, and those waiting together never share a role', () => {
  const R = map.rng(4), all = Array.from({ length: 400 }, () => people.inventPerson(R));
  assert.ok(new Set(all.map(p => p.name)).size > 330); assert.ok(new Set(all.map(p => p.need('the Pier'))).size > 45);
  for (const p of all) { assert.ok(p.need('the Pier').length < 76 && !p.need('the Pier').includes('{')); for (const t of [p.ouch, p.love, p.bye]) assert.ok(t.length > 5); }
  assert.ok(new Set(all.map(p => JSON.stringify(p.look))).size === 400);
  const group = []; while (group.length < 14) group.push(people.inventPerson(R, group));
  assert.equal(new Set(group.map(p => p.role)).size, 14);
});

onFlat('a hop clears a car, and lighter cabs hop higher', () => {
  const top = hop => { const c = Object.assign(car.createCab(0, 0, 0), { hop }); let y = 0; for (let t = 0; t < 1.2; t += 1 / 120) { car.stepCab(c, { steer: 0, gas: 1, hop: t < 0.1 }, 1 / 120, flat); y = Math.max(y, c.y); } assert.ok(c.grounded); return y; };
  assert.ok(top(1) > 1.9 && top(1) < 3, `${top(1)}`); assert.ok(top(1.18) > top(1));
});
test('moods: hits hurt careful people most, stunts please thrill-seekers, tips follow', () => {
  const hit = t => rules.moodAfterHit(65, t, 15); assert.ok(hit('careful') < hit('easy') && hit('easy') < hit('thrill'));
  let m = 65, n = 0; while (m > 0) { m = rules.moodAfterHit(m, 'easy', 20); n++; } assert.ok(n >= 3 && n <= 5, `${n} hard hits`);
  assert.ok(rules.moodAfterStunt(50, 'thrill') > rules.moodAfterStunt(50, 'careful')); assert.ok(rules.moodTip(90) > rules.moodTip(10));
});
test('jobs pay only when the terms are met', () => {
  assert.equal(rules.jobPay({ job: 'smooth', hits: 1 }), 1); assert.ok(rules.jobPay({ job: 'smooth', hits: 0 }) > 1);
  assert.equal(rules.jobPay({ job: 'stunts', stunts: 1, want: 2 }), 1); assert.ok(rules.jobPay({ job: 'stunts', stunts: 2, want: 2 }) > 1); assert.equal(rules.jobPay({ job: 'rush' }), 2);
  const R = map.rng(2), seen = new Set(Array.from({ length: 300 }, () => rules.pickJob(R))); assert.equal(seen.size, 5);
});
