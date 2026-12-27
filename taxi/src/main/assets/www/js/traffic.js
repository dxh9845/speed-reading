// Cars that mostly obey the rules, and pedestrians with excellent reflexes.
import * as T from '../vendor/three.min.js';
import { N, S, ROAD, LANE, HALF, node, heightAt, baseHeight, rng } from './citymap.js';
import { trafficGeometries, vertexLambert } from './models.js';
import { inventWalker } from './people.js';
import { figureGeometry } from './figure.js';

const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // +z, +x, -z, -x as [dx, dz]
const COLORS = ['#7fb7d6', '#f2d3b1', '#9ad1a8', '#d98ab0', '#b9a3e3', '#f0a070', '#e8e4f0', '#6f86c9'];
const HP = Math.PI / 2, M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), ONE = new T.Vector3(1, 1, 1), SIZE = new T.Vector3(), E = new T.Euler();

export function createTraffic(scene, count = 54, walkers = 70) {
  const R = rng(77), geos = trafficGeometries(), cars = [], people = [];
  const meshes = geos.map(g => { const m = new T.InstancedMesh(g, vertexLambert(), count); m.count = 0; m.frustumCulled = false; scene.add(m); return m; });
  // A dozen different walkers each launch, a few of each.
  const KINDS = 12, crowd = Array.from({ length: KINDS }, () => { const l = inventWalker(), m = new T.InstancedMesh(figureGeometry(l, false).body, vertexLambert(), Math.ceil(walkers / KINDS)); m.size = l.height; m.frustumCulled = false; scene.add(m); return m; });

  const inside = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
  const exits = (i, j, d) => [d, (d + 1) % 4, (d + 3) % 4].filter(k => inside(i + DIR[k][0], j + DIR[k][1]));
  // Right of travel for direction (dx, dz) is (-dz, dx).
  const lane = (c, i, j, d, s) => {
    const [dx, dz] = DIR[d];
    return [node(i) + dx * s - dz * LANE, node(j) + dz * s + dx * LANE];
  };
  function plan(c) {
    const ni = c.i + DIR[c.d][0], nj = c.j + DIR[c.d][1], o = exits(ni, nj, c.d);
    c.next = o[Math.floor(R() * o.length)];
  }
  for (let k = 0; k < count; k++) {
    let i, j, d;
    do { i = Math.floor(R() * N); j = Math.floor(R() * N); d = Math.floor(R() * 4); } while (!inside(i + DIR[d][0], j + DIR[d][1]));
    const type = k % 3, c = { type, slot: meshes[type].count++, i, j, d, s: ROAD + R() * (S - ROAD * 2), turn: 0, speed: 0, cruise: 9 + R() * 4, bump: 0, hx: 0, hz: 0, spin: 0, lift: 0, wait: 0, passed: 0, heading: 0, x: 0, z: 0, y: 0 };
    meshes[type].setColorAt(c.slot, new T.Color(COLORS[Math.floor(R() * COLORS.length)]));
    plan(c); track(c); cars.push(c);
  }

  function track(c) {
    let x, z, h;
    if (c.turn > 0) {
      const ni = c.i + DIR[c.d][0], nj = c.j + DIR[c.d][1], t = Math.min(1, c.turn / c.turnLen), a = lane(c, c.i, c.j, c.d, S - ROAD), b = lane(c, ni, nj, c.next, ROAD);
      if (c.d === c.next) { x = a[0] + (b[0] - a[0]) * t; z = a[1] + (b[1] - a[1]) * t; h = Math.atan2(...DIR[c.d]); }
      else {
        const m = DIR[c.d][0] ? [b[0], a[1]] : [a[0], b[1]], u = 1 - t;
        x = u * u * a[0] + 2 * u * t * m[0] + t * t * b[0]; z = u * u * a[1] + 2 * u * t * m[1] + t * t * b[1];
        h = Math.atan2(u * (m[0] - a[0]) + t * (b[0] - m[0]), u * (m[1] - a[1]) + t * (b[1] - m[1]));
      }
    } else { [x, z] = lane(c, c.i, c.j, c.d, c.s); h = Math.atan2(...DIR[c.d]); }
    c.x = x; c.z = z; c.heading = h;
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
    let want = c.bump > 0 ? 0 : c.turn > 0 && c.next !== c.d ? 6 : c.cruise;
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    const ahead = (o, same) => {
      const dx = o.x - c.x, dz = o.z - c.z, f = dx * fx + dz * fz;
      if (f < 0.5 || f > 13 || Math.abs(dx * fz - dz * fx) > 2.2) return;
      if (same && Math.cos(o.heading - c.heading) < 0.3) return;
      want = Math.min(want, Math.max(0, (f - 6) * 1.6));
    };
    if (c.bump <= 0) {
      for (const o of cars) if (o !== c && Math.abs(o.x - c.x) < 14 && Math.abs(o.z - c.z) < 14 && c.wait < 4) ahead(o, true);
      ahead(cab, false);
      c.wait = want < 0.5 ? c.wait + dt : want > 4 ? 0 : c.wait;
    }
    c.speed += Math.max(-24 * dt, Math.min(7 * dt, want - c.speed));
    if (c.turn > 0) {
      c.turn += c.speed * dt;
      if (c.turn >= c.turnLen) { c.i += DIR[c.d][0]; c.j += DIR[c.d][1]; c.d = c.next; c.s = ROAD + c.turn - c.turnLen; c.turn = 0; plan(c); }
    } else if ((c.s += c.speed * dt) >= S - ROAD) {
      const right = c.next === (c.d + 3) % 4;
      c.turnLen = c.next === c.d ? ROAD * 2 : right ? 7.2 : 21; c.turn = 0.01;
    }
    track(c); c.x += c.ox; c.z += c.oz; c.y = heightAt(c.x, c.z) + c.lift;
  }
  for (const c of cars) c.ox = c.oz = c.or = c.vl = 0;

  for (let k = 0; k < walkers; k++) {
    const i = Math.floor(R() * (N - 1)), j = Math.floor(R() * (N - 1));
    people.push({ i, j, s: R() * 4, v: (R() < 0.5 ? -1 : 1) * (1 + R()) / (S - 22), hop: 0, face: 0, ox: 0, oz: 0, dx: 0, dz: 0, x: 0, z: 0 });
  }
  function stepPerson(p, dt, cab, on) {
    p.s = (p.s + p.v * dt + 4) % 4;
    const e = Math.floor(p.s), t = (p.s - e) * (S - 22) + 11, x0 = node(p.i), z0 = node(p.j);
    const [x, z] = [[t, 11], [S - 11, t], [S - t, S - 11], [11, S - t]][e];
    p.face = [HP, 0, -HP, Math.PI][e] + (p.v < 0 ? Math.PI : 0);
    p.x = x0 + x + p.ox; p.z = z0 + z + p.oz;
    const dx = p.x - cab.x, dz = p.z - cab.z, d = Math.hypot(dx, dz), v = Math.hypot(cab.vx, cab.vz);
    if (p.hop <= 0 && v > (cab.honk ? 1 : 6) && d < (cab.honk ? 16 : 4 + v * 0.16) && dx * cab.vx + dz * cab.vz > 0) {
      const side = Math.sign(dx * cab.vz - dz * cab.vx) || 1;   // whichever side is already closer
      p.dx = side * cab.vz / v * 9; p.dz = -side * cab.vx / v * 9; p.hop = 0.6; if (d < 7) on('dodge');
    }
    if (p.hop > 0) { p.hop -= dt; p.ox += p.dx * dt; p.oz += p.dz * dt; }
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

  return {
    cars, people, draw,
    step(dt, cab, on) {
      for (const c of cars) stepCar(c, dt, cab);
      for (const p of people) stepPerson(p, dt, cab, on);
    },
    /** Cab against traffic: two circles each. Reports 'crash' and 'near'. */
    contact(cab, time, on) {
      const v = Math.hypot(cab.vx, cab.vz);
      for (const c of cars) {
        const dx = c.x - cab.x, dz = c.z - cab.z, d = Math.hypot(dx, dz);
        if (c.near && time - c.near > 0.3) { c.near = 0; on('near', c); }
        if (d > 9 || Math.abs(cab.y - c.y) > 2.2) continue;
        let hit = null;
        for (const a of [1.2, -1.2]) for (const b of [1.2, -1.2]) {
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
