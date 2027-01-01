// Cars that mostly obey the rules, and pedestrians with excellent reflexes.
import * as T from '../vendor/three.min.js';
import { heightAt, baseHeight, pose, landAt, rng } from './citymap.js';
import { trafficGeometries, vertexLambert } from './models.js';
import { inventWalker } from './people.js';
import { figureGeometry } from './figure.js';

const COLORS = ['#7fb7d6', '#f2d3b1', '#9ad1a8', '#d98ab0', '#b9a3e3', '#f0a070', '#e8e4f0', '#6f86c9'];
const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), ONE = new T.Vector3(1, 1, 1), SIZE = new T.Vector3(), E = new T.Euler();

export function createTraffic(scene, city, walkers = 110) {
  const count = Math.round(Math.min(130, city.edges.reduce((s, e) => s + e.len, 0) / 48));
  const R = rng(77), geos = trafficGeometries(), cars = [], people = [];
  const meshes = geos.map(g => { const m = new T.InstancedMesh(g, vertexLambert(), count); m.count = 0; m.frustumCulled = false; scene.add(m); return m; });
  // A dozen different walkers each launch, a few of each.
  const KINDS = 12, crowd = Array.from({ length: KINDS }, () => { const l = inventWalker(), m = new T.InstancedMesh(figureGeometry(l, false).body, vertexLambert(), Math.ceil(walkers / KINDS)); m.size = l.height; m.frustumCulled = false; scene.add(m); return m; });

  // A car is on road `e`, heading `dir` along it, `s` metres from where it joined.
  const enter = (e, dir) => (dir > 0 ? e.cutA : e.cutB) + 0.5, leave = (e, dir) => e.len - (dir > 0 ? e.cutB : e.cutA) - 0.5;
  const lane = (e, dir, s) => {
    const p = pose(e, dir > 0 ? s : e.len - s), tx = p.tx * dir, tz = p.tz * dir;
    return { x: p.x - tz * e.w / 2, z: p.z + tx * e.w / 2, tx, tz };
  };
  function plan(c) {                          // choose the next road and shape the turn into it
    const v = c.dir > 0 ? c.e.b : c.e.a, all = city.nodes[v].ends.filter(q => q.e !== c.e), open = all.filter(q => !q.e.closed);
    c.next = (open.length ? open : all.length ? all : city.nodes[v].ends)[Math.floor(R() * (open.length || all.length || 1))];
    const a = lane(c.e, c.dir, leave(c.e, c.dir)), b = lane(c.next.e, c.next.dir, enter(c.next.e, c.next.dir)), k = a.tx * b.tz - a.tz * b.tx, u = ((b.x - a.x) * b.tz - (b.z - a.z) * b.tx) / k;
    const m = Math.abs(k) > 0.15 && u > 0 && u < 60 ? { x: a.x + a.tx * u, z: a.z + a.tz * u } : { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    c.q = [a, m, b]; c.bend = a.tx * b.tx + a.tz * b.tz < 0.9;
    c.turnLen = Math.max(1, (Math.hypot(b.x - a.x, b.z - a.z) + Math.hypot(m.x - a.x, m.z - a.z) + Math.hypot(b.x - m.x, b.z - m.z)) / 2);
  }
  function settle(c) {                        // drop a car somewhere sensible
    do c.e = city.edges[Math.floor(R() * city.edges.length)]; while (c.e.closed);
    c.dir = R() < 0.5 ? 1 : -1; const a = enter(c.e, c.dir), b = leave(c.e, c.dir); c.s = a + R() * (b - a); c.turn = 0; c.ox = c.oz = c.or = c.bump = c.lift = c.vl = c.near = 0; c.over = false; c.speed = 6; plan(c); track(c); c.y = baseHeight(c.x, c.z);
  }
  function track(c) {
    if (c.turn > 0) {
      const [a, m, b] = c.q, t = Math.min(1, c.turn / c.turnLen), u = 1 - t;
      c.x = u * u * a.x + 2 * u * t * m.x + t * t * b.x; c.z = u * u * a.z + 2 * u * t * m.z + t * t * b.z;
      const dx = u * (m.x - a.x) + t * (b.x - m.x), dz = u * (m.z - a.z) + t * (b.z - m.z); if (Math.hypot(dx, dz) > 0.05) c.heading = Math.atan2(dx, dz);
    } else { const p = lane(c.e, c.dir, c.s); c.x = p.x; c.z = p.z; c.heading = Math.atan2(p.tx, p.tz); }
  }
  for (let k = 0; k < count; k++) {
    const type = [0, 1, 0, 4, 2, 0, 3, 0, 1, 4][k % 10], half = type === 3 ? 3.1 : 1.2, c = { type, half, tall: [1.7, 2.5, 2, 3, 2][type], slot: meshes[type].count++, speed: 0, cruise: 9 + R() * 4, hx: 0, hz: 0, spin: 0, wait: 0, passed: 0, heading: 0, tick: k % 8, room: 99 };
    meshes[type].setColorAt(c.slot, new T.Color(COLORS[Math.floor(R() * COLORS.length)])); settle(c); cars.push(c);
  }

  function stepCar(c, dt, cab) {
    if (c.bump > 0) {                       // knocked: slide, spin, then ease back to the lane
      c.bump -= dt; c.hx *= Math.exp(-2.2 * dt); c.hz *= Math.exp(-2.2 * dt); c.spin *= Math.exp(-2 * dt);
      c.ox += c.hx * dt; c.oz += c.hz * dt; c.or += c.spin * dt;
      c.lift = Math.max(0, c.lift + c.vl * dt); c.vl -= 20 * dt;
      if (c.bump <= 0) c.lift = 0;
    } else if (c.ox || c.oz || c.or) {
      const k = Math.exp(-1.6 * dt); c.ox *= k; c.oz *= k; c.or *= k;
      if (Math.hypot(c.ox, c.oz) < 0.05) c.ox = c.oz = c.or = 0;
    }
    let want = c.bump > 0 ? 0 : c.turn > 0 && c.bend ? 6 : c.cruise;
    const top = want, look = (c.tick = (c.tick + 1) % 8) === 0;   // scan the road ahead every eighth step
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    const ahead = (o, same) => {
      const dx = o.x - c.x, dz = o.z - c.z, f = dx * fx + dz * fz;
      if (f < 0.5 || f > 18 || Math.abs(dx * fz - dz * fx) > 2.2) return;
      if (same && Math.cos(o.heading - c.heading) < 0.3) return;
      want = Math.min(want, Math.max(0, (f - 3.6 - c.half - (o.half || 1.2)) * 1.6));
    };
    if (c.bump <= 0 && !look) want = Math.min(want, c.room);
    if (c.bump <= 0 && look) {
      for (const o of cars) if (o !== c && Math.abs(o.x - c.x) < 18 && Math.abs(o.z - c.z) < 18 && c.wait < 4) ahead(o, true);
      ahead(cab, false);
      c.room = want < top ? want : 99;
      c.wait = want < 0.5 ? c.wait + dt * 8 : want > 4 ? 0 : c.wait;
    }
    c.speed += Math.max(-24 * dt, Math.min(7 * dt, want - c.speed));
    if (c.turn > 0) {
      c.turn += c.speed * dt;
      if (c.turn >= c.turnLen) { c.e = c.next.e; c.dir = c.next.dir; c.s = enter(c.e, c.dir) + c.turn - c.turnLen; c.turn = 0; plan(c); }
    } else if ((c.s += c.speed * dt) >= leave(c.e, c.dir)) c.turn = 0.01;
    track(c); c.x += c.ox; c.z += c.oz; c.y = heightAt(c.x, c.z) + c.lift;
  }

  const amble = () => {
    const e = city.edges[Math.floor(R() * city.edges.length)], a = e.cutA + 2, b = Math.max(a + 2, e.len - e.cutB - 2);
    return { e, a, b, side: (R() < 0.5 ? -1 : 1) * (e.w + 2.1), s: a + R() * (b - a), v: (R() < 0.5 ? -1 : 1) * (1 + R()), hop: 0, face: 0, ox: 0, oz: 0, dx: 0, dz: 0, x: 0, z: 0 };
  };
  for (let k = 0; k < walkers; k++) people.push(amble());
  function stepPerson(p, dt, cab, on) {
    p.s += p.v * dt; if (p.s < p.a || p.s > p.b) { p.v = -p.v; p.s = Math.max(p.a, Math.min(p.b, p.s)); }
    const o = pose(p.e, p.s), d0 = Math.sign(p.v); p.face = Math.atan2(o.tx * d0, o.tz * d0);
    p.x = o.x - o.tz * p.side + p.ox; p.z = o.z + o.tx * p.side + p.oz;
    const dx = p.x - cab.x, dz = p.z - cab.z, d = Math.hypot(dx, dz), v = Math.hypot(cab.vx, cab.vz);
    if (p.hop <= 0 && v > (cab.honk ? 1 : 6) && d < (cab.honk ? 16 : 4 + v * 0.16) && dx * cab.vx + dz * cab.vz > 0) {
      const side = Math.sign(dx * cab.vz - dz * cab.vx) || 1;   // whichever side is already closer
      p.dx = side * cab.vz / v * 9; p.dz = -side * cab.vx / v * 9; p.hop = 0.6; if (d < 7) on('dodge');
    }
    if (p.hop > 0) { p.hop -= dt; if (landAt(city, p.x + p.dx * dt, p.z + p.dz * dt) > 1) { p.ox += p.dx * dt; p.oz += p.dz * dt; } }
    else { const k = Math.exp(-0.9 * dt); p.ox *= k; p.oz *= k; }
  }

  const draw = time => {
    for (const c of cars) {
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading), pitch = Math.atan2(baseHeight(c.x - fx * 1.5, c.z - fz * 1.5) - baseHeight(c.x + fx * 1.5, c.z + fz * 1.5), 3);
      Q.setFromEuler(E.set(pitch, c.heading + c.or, c.lift * 0.15, 'YXZ'));
      meshes[c.type].setMatrixAt(c.slot, M.compose(P.set(c.x, c.y, c.z), Q, ONE));
    }
    people.forEach((p, k) => {
      const up = p.hop > 0 ? Math.sin((0.6 - p.hop) / 0.6 * Math.PI) * 1.8 : Math.abs(Math.sin(time * 7 + k)) * 0.12;
      Q.setFromEuler(E.set(p.hop > 0 ? 0.7 : 0, p.face, p.hop > 0 ? 0 : Math.sin(time * 7 + k) * 0.06, 'YXZ'));
      const m = crowd[k % KINDS]; m.setMatrixAt(Math.floor(k / KINDS), M.compose(P.set(p.x, heightAt(p.x, p.z) + up, p.z), Q, SIZE.setScalar(m.size * 1.05)));
    });
    for (const m of [...meshes, ...crowd]) m.instanceMatrix.needsUpdate = true;
  };

  // Life gathers round the cab: whatever is left far behind rejoins nearby, out of sight.
  const NEAR = 200, CROWD = 72, gap = (o, cab) => Math.hypot(o.x - cab.x, o.z - cab.z);
  const unseen = (o, cab) => { const d = gap(o, cab), ahead = (o.x - cab.x) * Math.sin(cab.heading) + (o.z - cab.z) * Math.cos(cab.heading) > 0; return d < NEAR && d > (ahead ? 130 : 55); };
  const clear = c => !cars.some(o => o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 15);
  function gather(c, cab, ok = unseen) {
    if (gap(c, cab) < NEAR + 25 || cars.reduce((n, o) => n + (gap(o, cab) < NEAR), 0) >= CROWD) return;
    for (let k = 0; k < 60; k++) { settle(c); if (ok(c, cab) && clear(c)) return; }
  }
  function stroll(p, cab, ok = unseen) {
    if (gap(p, cab) < NEAR) return;
    for (let k = 0; k < 30; k++) { Object.assign(p, amble()); const o = pose(p.e, p.s); p.x = o.x; p.z = o.z; if (ok(p, cab)) return; }
  }
  let since = 0, turn = 0;
  return {
    cars, people, draw,
    /** A new shift: clear cars out from behind barriers and fill the streets by the start. */
    reroute(cab) {
      for (const c of cars) c.e.closed ? settle(c) : c.turn > 0 || plan(c);
      const close = o => gap(o, cab) < NEAR && gap(o, cab) > 22; for (const c of cars) gather(c, cab, close); for (const p of people) stroll(p, cab, close);
    },
    step(dt, cab, on) {
      if (cab.glow !== undefined && (since += dt) > 0.1) { since = 0; turn++; gather(cars[turn % cars.length], cab); stroll(people[turn % people.length], cab); }
      for (const c of cars) stepCar(c, dt, cab);
      for (const p of people) stepPerson(p, dt, cab, on);
    },
    /** Cab against traffic: two circles each. Reports 'crash' and 'near'. */
    contact(cab, time, on) {
      const v = Math.hypot(cab.vx, cab.vz);
      for (const c of cars) {
        const dx = c.x - cab.x, dz = c.z - cab.z, d = Math.hypot(dx, dz);
        if (c.near && time - c.near > 0.3) { c.near = 0; on('near', c); }
        if (d > 11) continue;
        if (cab.y - c.y > c.tall) { if (d < 2.6 && !c.over) { c.over = true; on('over', c); } continue; }
        if (c.y - cab.y > 2.6) continue;
        if (cab.grounded) c.over = false;
        let hit = null;
        for (const a of [1.2, -1.2]) for (const b of c.half > 2 ? [3.1, 1, -1, -3.1] : [1.2, -1.2]) {
          const nx = c.x + Math.sin(c.heading + c.or) * b - cab.x - Math.sin(cab.heading) * a, nz = c.z + Math.cos(c.heading + c.or) * b - cab.z - Math.cos(cab.heading) * a, q = Math.hypot(nx, nz) || 0.01;
          if (q < 2.25 && (!hit || q < hit.q)) hit = { q, nx: nx / q, nz: nz / q };
        }
        if (hit) {
          const rv = (cab.vx - Math.sin(c.heading) * c.speed) * hit.nx + (cab.vz - Math.cos(c.heading) * c.speed) * hit.nz, push = 2.25 - hit.q;
          cab.x -= hit.nx * push * 0.6; cab.z -= hit.nz * push * 0.6; c.ox += hit.nx * push * 0.5; c.oz += hit.nz * push * 0.5; c.passed = time;
          if (rv > 3) {
            cab.vx -= hit.nx * rv * 0.6; cab.vz -= hit.nz * rv * 0.6;
            c.bump = 1.6; c.hx = hit.nx * rv * 0.9; c.hz = hit.nz * rv * 0.9; c.spin = (R() - 0.5) * rv * 0.4; c.vl = Math.min(7, rv * 0.28); c.speed = 0;
            on('crash', rv);
          }
        } else if (d < 4.6 && v > 16 && c.bump <= 0 && time - c.passed > 3) { c.passed = time; c.near = time; }
        if (hit) c.near = 0;
      }
    },
  };
}
