// Run with: node --test taxi/webtest/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
const js = '../src/main/assets/www/js/';
const map = await import(js + 'citymap.js'), car = await import(js + 'vehicle.js'), rules = await import(js + 'rules.js');
const people = await import(js + 'people.js');
const { N, S, node, HALF } = map, city = map.buildCity();
const drive = (c, input, seconds, on) => { for (let t = 0; t < seconds; t += 1 / 120) car.stepCab(c, input, 1 / 120, city, on); return c; };
const straight = { steer: 0, gas: true };

test('the town has twelve landmarks with reachable stops', () => {
  assert.equal(city.landmarks.length, 12);
  for (const l of city.landmarks) { assert.ok(map.onRoad(l.stop.x, l.stop.z), l.name); assert.equal(map.collide(city, l.stop.x, l.y, l.stop.z, 2), null, l.name); }
});
test('roads are free of solid scenery', () => {
  for (let i = 0; i < N; i++) for (let s = -HALF; s <= HALF; s += 3) for (const o of [-6, 0, 6]) {
    assert.equal(map.collide(city, node(i) + o, 0, s, 1.2), null); assert.equal(map.collide(city, s, 0, node(i) + o, 1.2), null);
  }
});
test('routes stay on roads and end at the stop', () => {
  const R = map.rng(1);
  for (let k = 0; k < 400; k++) {
    const x = (R() - 0.5) * HALF * 2, z = (R() - 0.5) * HALF * 2, goal = city.landmarks[k % 12].stop, r = map.route(x, z, R() * 6, goal), p = r.points;
    assert.deepEqual([p.at(-1).x, p.at(-1).z], [goal.x, goal.z]);
    for (let i = 1; i < p.length; i++) {
      const hop = Math.abs(p[i].x - p[i - 1].x) > 0.01 && Math.abs(p[i].z - p[i - 1].z) > 0.01;
      assert.ok(!hop || i === 1, 'only the hop onto the first road may be diagonal');
      if (i > 1) assert.ok(map.onRoad((p[i].x + p[i - 1].x) / 2, (p[i].z + p[i - 1].z) / 2));
    }
    const direct = Math.abs(x - goal.x) + Math.abs(z - goal.z);
    assert.ok(r.length < direct + S * 2 + 40, `detour ${r.length} vs ${direct}`);
  }
});
test('the cab reaches top speed, and Glow goes faster', () => {
  const c = drive(car.createCab(node(0), node(0), 0), straight, 6); assert.ok(c.speed > 28 && c.speed <= car.MAX + 1, `${c.speed}`);
  const b = car.createCab(node(0), node(0), 0); b.glow = 1; drive(b, { ...straight, boost: true }, 2.5); assert.ok(b.speed > 38, `${b.speed}`);
});
test('the throttle is analogue, and braking on through zero reverses', () => {
  const at = gas => drive(car.createCab(node(0), node(0), 0), { steer: 0, gas }, 8).speed;
  assert.equal(at(0), 0); assert.ok(Math.abs(at(0.5) - 17) < 2.5, `${at(0.5)}`); assert.ok(at(0.25) < at(0.5) && at(0.5) < at(1));
  const c = car.createCab(node(0), node(2), 0); drive(c, { steer: 0, brake: 1 }, 2); assert.ok(c.speed < -10);
});
test('steering right turns right, and braking stops', () => {
  const c = drive(car.createCab(node(0), node(1), 0), { steer: 1, gas: true }, 0.8); assert.ok(c.x < node(0), 'facing +z, right is -x');
  const d = drive(car.createCab(node(0), node(0), 0), straight, 4), v = d.speed; drive(d, { steer: 0, brake: true }, 0.9); assert.ok(v > 25 && d.speed < 2);
});
test('drifting slides more than gripping', () => {
  const slip = drift => { const c = drive(car.createCab(node(0), node(0), 0), straight, 4); drive(c, { steer: -1, gas: true, drift }, 0.5); return c.slip; };
  assert.ok(slip(true) > slip(false) * 1.8);
});
test('a park ramp gives real air time', () => {
  const r = map.ramps[1]; let air = 0;
  for (const q of map.ramps) { const c = car.createCab(q.x - q.dx * 34, q.z - q.dz * 34, Math.atan2(q.dx, q.dz)); c.vx = q.dx * 30; c.vz = q.dz * 30; drive(c, straight, 2.5, (e, v) => { if (e === 'land') air = Math.max(air, v); }); }
  assert.ok(r && air > 0.6, `${air}`);
});
test('the cab never escapes town or enters a building', () => {
  const R = map.rng(9), c = car.createCab(node(3), node(3), 0); let input = straight;
  for (let k = 0; k < 120 * 240; k++) {
    if (k % 90 === 0) { input = { steer: R() * 2 - 1, gas: R() < 0.85, brake: R() < 0.12, drift: R() < 0.3, boost: R() < 0.3 }; c.glow = 1; }
    car.stepCab(c, input, 1 / 120, city);
    assert.ok(Number.isFinite(c.x + c.y + c.z + c.vx + c.heading)); assert.ok(Math.abs(c.x) <= map.LIMIT && Math.abs(c.z) <= map.LIMIT);
    for (const cell of city.cells) for (const b of cell.boxes) assert.ok(!(c.x > b.x0 && c.x < b.x1 && c.z > b.z0 && c.z < b.z1 && c.y < b.top), 'inside a building');
  }
});
test('combos multiply, expire and reset', () => {
  const c = rules.createCombo(); for (let i = 0; i < 6; i++) c.add(); assert.equal(c.mult, 3); c.tick(5); assert.equal(c.count, 0);
  assert.ok(rules.dropBonus(9, 10).tip > rules.dropBonus(1, 10).tip); assert.ok(rules.pickupTime(300, 20) < rules.pickupTime(300, 0));
});
test('passengers are varied, and those waiting together never share a role', () => {
  const R = map.rng(4), all = Array.from({ length: 400 }, () => people.inventPerson(R));
  assert.ok(new Set(all.map(p => p.name)).size > 330); assert.ok(new Set(all.map(p => p.bit)).size > 60);
  assert.ok(new Set(all.map(p => JSON.stringify(p.look))).size === 400);
  const group = []; while (group.length < 14) group.push(people.inventPerson(R, group));
  assert.equal(new Set(group.map(p => p.role)).size, 14);
});
