// Turns level data into the dusk-lit city you see.
import * as THREE from '../lib/three.module.min.js';
import { Builder, shapes as S, toon, glow, radial, inked } from './toon.js';
import { wireAt } from './player.js';
import { district } from './level.js';

const QUARTER = {
  old: { walls: [0xa8604e, 0xb98a55, 0x7c4658, 0x5f7f6c, 0xc27a5a], roofs: [0x35505a, 0x6b3b42, 0x3d4a5c, 0x50404f], street: 0x54747a, lit: 0.34 },
  docks: { walls: [0x4f7f8c, 0xb5523f, 0x8f9a8c], roofs: [0x3a4f57, 0x5a4a44], street: 0x6f7468, lit: 0.45 },
  works: { walls: [0x8a4a3c, 0x6e5a58], roofs: [0x3b3f48, 0x4a3b3b], street: 0x4f5a60, lit: 0.6 },
  lantern: { walls: [0xa33b3b, 0xd8a24a, 0x2f6e68], roofs: [0x23564f, 0x6a2432], street: 0x7a5a52, lit: 0.6, frame: 0x5a1f28 },
};
const RIM = [0xa8604e, 0x3f7273, 0xb98a55, 0x7c4658];
const LIT = [0xffd27a, 0xffb95c, 0xffe3a1], INK = 0x14262b;
export const FOG = 0x2d5a66;

export function buildCity(level, scene) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const smoke = [], solid = new Builder(), lights = new Builder(), lines = [];
  const deep = new THREE.Color(0x1d3b46);
  const grime = (y, c) => c.lerp(deep, 0.55 * (1 - Math.min(1, Math.max(0, y / 10)))); // streets sink into teal shadow
  const box = (b, color, tint) => solid.add(S.box, color, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2], [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0], [0, 0, 0], tint);
  const line = (...p) => lines.push(...p);
  const edges = ({ x0, y0, z0, x1, y1, z1 }) => {
    for (const y of [y0, y1]) { line(x0, y, z0, x1, y, z0); line(x1, y, z0, x1, y, z1); line(x1, y, z1, x0, y, z1); line(x0, y, z1, x0, y, z0); }
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) line(x, y0, z, x, y1, z);
  };
  // Window shapes per quarter: [width, height, floor spacing, column spacing, first floor height].
  const LOOK = { old: [1.16, 1.66, 3, 3, 2], docks: [1.5, 0.8, 3.4, 3.6, 5.2], works: [1.3, 2.6, 4, 2.3, 2.4], lantern: [1.9, 1.3, 2.9, 2.9, 2.1] };
  const facade = (b, wall, { step, lit = 0.34, look = 'old', frame } = {}) => {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2;
    const [w, h, gapY, gapX, first] = LOOK[look], trim = frame ?? new THREE.Color(wall).lerp(new THREE.Color(0xf6ead2), 0.45).getHex();
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const half = nx ? hz : hx, k = Math.floor((half * 2 - 1) / gapX);
      for (let y = b.y0 + first; y < b.y1 - h / 2 - 0.45; y += step || gapY) for (let q = 0; q < k; q++) {
        const o = (q - (k - 1) / 2) * gapX, x = cx + (nx ? nx * (hx + 0.03) : o), z = cz + (nz ? nz * (hz + 0.03) : o);
        if (level.pipes.some((p) => p.nx === nx && p.nz === nz && Math.hypot(p.x - x, p.z - z) < w / 2 + 0.6)) continue;
        if (level.awnings.some((a) => a.nx === nx && a.nz === nz && Math.abs(a.y - y) < 1.5 && Math.abs(nx ? a.z - z : a.x - x) < (nx ? a.d : a.w) / 2 + 0.8 && Math.hypot(a.x - x, a.z - z) < 6)) continue;
        const on = rnd() < lit, fx = nx * 0.03, fz = nz * 0.03;
        solid.quad(x, y, z, nx, nz, w + 0.34, h + 0.34, trim);
        (on ? lights : solid).quad(x + fx, y, z + fz, nx, nz, w, h, on ? pick(look === 'lantern' ? [0xffb04f, 0xff8f5a, 0xffd27a] : LIT) : 0x1c3a47);
        for (let m = 1; m < (look === 'lantern' ? 4 : 2); m++) { const off = look === 'lantern' ? (m / 4 - 0.5) * w : 0; solid.quad(x + fx * 2 + (nz ? off : 0), y, z + fz * 2 + (nx ? off : 0), nx, nz, 0.08, h, trim); }
        for (const u of look === 'works' ? [-0.6, 0, 0.6] : [0.2]) solid.quad(x + fx * 2, y + u, z + fz * 2, nx, nz, w, 0.08, trim);
        if (b.kind !== 'rim') solid.add(S.box, trim, [x + nx * 0.1, y - h / 2 - 0.2, z + nz * 0.1], nx ? [0.3, 0.14, w + 0.6] : [w + 0.6, 0.14, 0.3]);
        if (look === 'old' && rnd() < 0.18) { // window box
          solid.add(S.box, 0x7a4a2c, [x + nx * 0.2, y - h / 2, z + nz * 0.2], nx ? [0.36, 0.28, 1.2] : [1.2, 0.28, 0.36]);
          for (const u of [-0.4, 0, 0.4]) solid.add(S.low, pick([0xf0664a, 0xf2b632, 0x6fb06a]), [x + nx * 0.24 + (nz ? u : 0), y - h / 2 + 0.22, z + nz * 0.24 + (nx ? u : 0)], [0.17, 0.15, 0.17]);
        }
      }
    }
  };
  // A triangular roof or gable end, as a prism along an axis.
  const prism = (into, x, y, z, w, l, rise, axis, color) => {
    const g = new THREE.BufferGeometry(), a = w / 2, c = l / 2;
    const v = (p, q, r) => (axis === 'z' ? [p, q, r] : [r, q, -p]);
    const P = [[-a, 0, c], [a, 0, c], [0, rise, c], [-a, 0, -c], [a, 0, -c], [0, rise, -c]].map((p) => v(...p));
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 4, 3, 5, 1, 4, 5, 1, 5, 2, 3, 0, 2, 3, 2, 5].flatMap((i) => P[i]), 3)); g.computeVertexNormals();
    into.add(g, color, [x, y, z]);
  };

  // Ground: cobbles with kerbed pavements round each block.
  solid.quad(13, 0.005, 0, 0, 0, 154, 180, 0x35565c);
  solid.quad(-60, 0.012, 0, 0, 0, 8, 128, 0x7d7a68); // the quay
  solid.add(S.box, 0x8f8a72, [-64, -0.7, 0], [0.8, 1.6, 180]);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const plaza = (i === 0 && j === 0), x = i * 24, z = j * 24;
    solid.quad(x, 0.02, z, 0, 0, plaza ? 22 : 18.6, plaza ? 22 : 18.6, plaza ? 0x8a7560 : i === 2 && j === 1 ? 0x4f7f52 : i === 2 && j === -2 ? 0x9a7f5c : QUARTER[district(i, j)].street);
    edges({ x0: x - 9.3, x1: x + 9.3, z0: z - 9.3, z1: z + 9.3, y0: 0.03, y1: 0.03 });
  }
  for (const r of [4, 6.5, 9]) for (let a = 0; a < 40; a++) { const t = (a / 40) * 6.283, u = ((a + 1) / 40) * 6.283; line(Math.cos(t) * r, 0.04, Math.sin(t) * r, Math.cos(u) * r, 0.04, Math.sin(u) * r); }
  for (let k = -60; k <= 60; k += 3) for (const s of [-60, -36, -12, 12, 36, 60]) { line(s - 2.4, 0.03, k, s + 2.4, 0.03, k); line(k, 0.03, s - 2.4, k, 0.03, s + 2.4); }

  const COLORS = { chimney: 0x8d4b40, hut: 0x49646c, museum: 0xd9c19a, mroof: 0x3c6a68, plinth: 0xb7a585, statue: 0x4c8f86, crate: 0x9a6a3c, case: 0x6d3f4b, tower: 0xc98d5e, trunk: 0x6b4a34, hedge: 0x3f7a4c, pond: 0xb7a585, stall: 0x8a5a36, crane: 0xe0902f, stack: 0x9a5140 };
  let n = 0;
  for (const b of level.boxes) {
    if (b.kind === 'ground' || b.tag) continue;
    if (b.kind === 'slope') continue;
    if (b.kind === 'building' || b.kind === 'rim' || b.kind === 'tier') {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, rim = b.kind === 'rim';
      const look = rim ? 'old' : district(Math.round(cx / 24), Math.round(cz / 24)), q = QUARTER[look];
      const wall = rim ? RIM[n++ % RIM.length] : q.walls[n++ % q.walls.length], roof = pick(q.roofs);
      box(b, wall, grime); facade(b, wall, rim ? { step: 4, lit: 0.2 } : { look, lit: q.lit, frame: q.frame });
      if (look === 'lantern' && !rim) {
        // Sweeping eaves, each a flared slab with upturned corners.
        solid.add(S.box, roof, [cx, b.y1 - 0.18, cz], [w + 1.3, 0.32, w + 1.3]).add(S.box, 0xf2b632, [cx, b.y1 - 0.38, cz], [w + 1, 0.1, w + 1]);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) solid.add(S.cone, 0xf2b632, [cx + sx * (w / 2 + 0.6), b.y1 + 0.1, cz + sz * (w / 2 + 0.6)], [0.16, 0.7, 0.16], [sz * 0.6, 0, -sx * 0.6]);
      } else box({ x0: b.x0 - 0.22, x1: b.x1 + 0.22, z0: b.z0 - 0.22, z1: b.z1 + 0.22, y0: b.y1 - 0.45, y1: b.y1 - 0.01 }, new THREE.Color(wall).lerp(new THREE.Color(0xf6ead2), 0.35).getHex());
      solid.quad(cx, b.y1 + 0.005, cz, 0, 0, w, b.z1 - b.z0, roof);
      if (look === 'docks' && !rim) for (const [nx, nz] of [[1, 0], [0, -1]]) { // big sliding doors and painted bands
        solid.quad(cx + nx * 8.05, 2, cz + nz * 8.05 , nx, nz, 4.4, 4, 0x2f4d57); solid.quad(cx + nx * 8.08, 2, cz + nz * 8.08, nx, nz, 0.15, 4, 0xe8d9b0);
        for (const u of [0.9, 3.1]) solid.quad(cx + nx * 8.08, u, cz + nz * 8.08, nx, nz, 4.4, 0.15, 0xe8d9b0);
      }
      if (rim) continue;
      for (let k = b.z0 + 2; k < b.z1; k += 2) line(b.x0, b.y1 + 0.02, k, b.x1, b.y1 + 0.02, k);
    } else {
      if (b.kind === 'hide') continue;
      if (b.kind !== 'container') box(b, COLORS[b.kind] ?? 0x888888, b.kind === 'museum' ? (y, c) => c.lerp(deep, 0.35 * (1 - Math.min(1, y / 8))) : undefined);
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (b.kind === 'chimney') { solid.add(S.box, 0xd08a63, [cx, b.y1 - 0.12, cz], [1.7, 0.24, 1.7]); for (const s of [-0.35, 0.35]) solid.add(S.taper, 0xc2694a, [cx + s, b.y1 + 0.25, cz], [0.22, 0.5, 0.22]); }
      if (b.kind === 'hut') lights.quad(cx, b.y0 + 1, b.z1 + 0.02, 0, 1, 0.9, 1.7, 0xffb95c);
      if (b.kind === 'case') { solid.add(S.box, 0xf2b632, [cx, b.y1 - 0.06, cz], [1.95, 0.12, 1.95]); lights.add(S.low, pick([0x7ff0d8, 0xff8f7a, 0xffe08a]), [cx, b.y1 + 0.25, cz], [0.22, 0.22, 0.22]); }
      if (b.kind === 'crate') for (const y of [0.25, 1.05]) solid.add(S.box, 0x6e4526, [cx, y, cz], [b.x1 - b.x0 + 0.08, 0.14, b.z1 - b.z0 + 0.08]);
      if (b.kind === 'hedge') for (let k = 0; k < 9; k++) solid.add(S.low, pick([0x4f9058, 0x3f7a4c, 0x62a562]), [b.x0 + rnd() * (b.x1 - b.x0), 1.05 + rnd() * 0.2, b.z0 + rnd() * (b.z1 - b.z0)], [0.5, 0.35, 0.5]);
      if (b.kind === 'pond') { solid.quad(cx, 0.46, cz, 0, 0, 4.4, 4.4, 0x2f8f9a); for (let k = 0; k < 4; k++) solid.quad(cx - 1.4 + rnd() * 2.8, 0.47, cz - 1.4 + rnd() * 2.8, 0, 0, 0.7, 0.6, 0x62a562); }
      if (b.kind === 'stall') {
        for (const sx of [-1.8, 1.8]) for (const sz of [-1.2, 1.2]) solid.add(S.tube, 0x6b4a34, [cx + sx, 1.4, cz + sz], [0.07, 2.8, 0.07]);
        for (let k = 0; k < 9; k++) solid.add(S.low, pick([0xf0664a, 0xf2b632, 0x8fbf5a, 0xe08a3c]), [cx - 1.3 + (k % 5) * 0.65, 1.15, cz - 0.3 + Math.floor(k / 5) * 0.55], [0.24, 0.22, 0.24]);
      }
      if (b.kind === 'container') {
        const c = pick([0xd0603f, 0x2f7f86, 0xe0a63c, 0x5d6fa0]), lx = b.x1 - b.x0 > b.z1 - b.z0; box(b, c);
        for (let u = -2.4; u <= 2.4; u += 0.6) for (const q of [-1, 1]) lx ? solid.add(S.box, c, [cx + u * (b.x1 - b.x0) / 6, (b.y0 + b.y1) / 2, cz + q * 1.32], [0.2, 2.2, 0.1]) : solid.add(S.box, c, [cx + q * 1.32, (b.y0 + b.y1) / 2, cz + u], [0.1, 2.2, 0.2]);
      }
      if (b.kind === 'stack') { solid.add(S.box, 0xf6ead2, [cx, b.y1 - 1, cz], [2.1, 0.6, 2.1]).add(S.box, 0x6a3a30, [cx, b.y1 - 0.1, cz], [2.3, 0.2, 2.3]); smoke.push([cx, b.y1, cz]); }
      if (b.kind === 'tower') {
        facade(b, 0xc98d5e, { step: 30, lit: 1 });
        for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const x = cx + nx * 4.08, z = cz + nz * 4.08, tilt = [nz ? Math.PI / 2 : 0, 0, nx ? Math.PI / 2 : 0];
          solid.add(S.tube, 0x6b3b42, [x, 15.6, z], [2.1, 0.12, 2.1], tilt);
          lights.add(S.tube, 0xffe9b8, [x + nx * 0.06, 15.6, z + nz * 0.06], [1.75, 0.12, 1.75], tilt);
          solid.add(S.box, INK, [x + nx * 0.15, 16.1, z + nz * 0.15], [0.14, 1.2, 0.14]);
          solid.add(S.box, INK, [x + nx * 0.15 + nz * 0.4, 15.6, z + nz * 0.15 - nx * 0.4], nx ? [0.14, 0.14, 0.9] : [0.9, 0.14, 0.14]);
        }
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) solid.add(S.box, 0xe0aa76, [cx + sx * 3.7, 19.3, cz + sz * 3.7], [0.8, 0.8, 0.8]);
      }
    }
    edges(b);
  }

  // Museum dressing: columns, pediment, steps, banners and a lit interior.
  for (const x of [-7.5, -4.5, 4.5, 7.5]) { solid.add(S.tube, 0xf0dcb4, [x, 3.5, -15.6], [0.5, 7, 0.5]); solid.add(S.box, 0xf0dcb4, [x, 6.9, -15.6], [1.3, 0.3, 1.3]); }
  solid.add(S.box, 0xf0dcb4, [0, 7.5, -15.7], [21, 1, 1.6]);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) solid.quad(s * 3.2, 4.6 - k * 0.9, -15.95, 0, 1, 1, 0.9, k & 1 ? 0xf2b632 : 0xa33b3b);
  solid.quad(0, 0.03, -36, 0, 0, 18, 38, 0x7b3340); solid.quad(0, 0.04, -36, 0, 0, 14, 34, 0x9a4450);
  for (const z of [-22, -33, -40, -50]) for (const s of [-1, 1]) lights.quad(s * 8.95, 4.6, z, -s, 0, 1.6, 1.1, 0xffd27a);
  for (const z of [-26, -36.5, -47]) for (const s of [-1, 1]) { solid.quad(s * 8.96, 3, z, -s, 0, 2.6, 2, 0xf2b632); solid.quad(s * 8.92, 3, z, -s, 0, 2.2, 1.6, pick([0x2b8a8c, 0x6b3b42, 0x3d4a5c])); }

  // Bronze statue of the Baron on the plaza.
  solid.add(S.taper, 0x4c8f86, [0, 6.6, 0], [0.75, 2.2, 0.6]).add(S.ball, 0x4c8f86, [0, 8, 0], [0.5, 0.55, 0.5]).add(S.cone, 0x4c8f86, [0, 8.7, 0], [0.45, 0.7, 0.45]);

  for (const g of level.gables) {
    const c = g.glass ? 0x7fd0b4 : 0x8a4a3c;
    prism(g.glass ? lights : solid, g.x, g.y + 0.02, g.z, 15, 15.2, g.rise + 0.35, g.axis, c);
    for (let k = -7; k <= 7; k += g.glass ? 1.75 : 3.5) for (const s of [-1, 1]) { // ribs
      const p = [s * 7.5, g.y + 0.06, k], q = [0, g.y + g.rise + 0.42, k], w = (v) => (g.axis === 'z' ? [g.x + v[0], v[1], g.z + v[2]] : [g.x + v[2], v[1], g.z - v[0]]); line(...w(p), ...w(q));
    }
  }
  // Trees: clumps of leaves with the climbable tip showing above.
  for (const t of level.spires.filter((q) => q.tree)) for (let k = 0; k < 8; k++) { const a = k * 0.9, rr = k ? 1.25 : 0; solid.add(S.ball, [0x4f9058, 0x62a562, 0x3f7a4c, 0xd98a4a][(k + Math.round(t.x)) % 4], [t.x + Math.cos(a) * rr, 5 + (k % 3) * 0.55, t.z + Math.sin(a) * rr], [1.25, 1, 1.25]); }
  for (const [x, z, a] of [[45.5, 24, 1.57], [50.8, 24, 1.57], [44, 38, 0]]) solid.add(S.box, 0x8a5a36, [x, 0.5, z], [1.8, 0.1, 0.5], [0, a, 0]).add(S.box, 0x2c4a50, [x, 0.25, z], [1.4, 0.5, 0.1], [0, a, 0]);
  // Crane trusses, jib cable and cab.
  for (let y = 1; y < 16; y += 2) { line(-57.5, y, 13.02, -55.5, y + 2, 13.02); line(-55.5, y, 13.02, -57.5, y + 2, 13.02); line(-55.48, y, 11, -55.48, y + 2, 13); }
  solid.add(S.box, 0x2f4d57, [-58.8, 15, 12], [2.2, 2, 1.9]); lights.quad(-58.8, 15.2, 13, 0, 1, 1.6, 1, 0xffd27a);
  solid.add(S.tube, 0x10222a, [-62.4, 11.5, 12], [0.05, 9, 0.05]).add(S.box, 0xd0603f, [-62.4, 6.6, 12], [2.4, 1.8, 2.2]);
  // Paper lanterns strung over the lantern quarter, bunting over the market.
  const string = (x0, y0, z0, x1, y1, z1, k, lantern) => {
    for (let q = 0; q <= k; q++) {
      const t = q / k, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t - 4 * t * (1 - t) * 1.1;
      if (q) { const u = (q - 1) / k; line(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - 4 * u * (1 - u) * 1.1, z0 + (z1 - z0) * u, x, y, z); }
      if (q === 0 || q === k) continue;
      if (lantern) { lights.add(S.low, q % 2 ? 0xff6a4a : 0xffb04f, [x, y - 0.5, z], [0.38, 0.45, 0.38]); solid.add(S.tube, 0x5a1f28, [x, y - 0.08, z], [0.2, 0.1, 0.2]); }
      else lights.add(S.low, pick(LIT), [x, y - 0.12, z], [0.1, 0.13, 0.1]);
    }
  };
  for (const z of [42, 48, 54]) string(32, 6.4, z, 40, 6.4, z, 5, true);
  for (const z of [-54, -50]) string(32, 7, z, 40, 6, z, 5, true);
  for (const z of [-4, 4]) string(32, 6.2, z, 40, 6.6, z, 5, true);
  for (const [x0, z0, x1, z1] of [[44, -52, 52, -44], [52, -52, 44, -44], [44, -52, 52, -52], [44, -44, 52, -44]]) string(x0, 4.4, z0, x1, 4.4, z1, 9, false);
  // Washing lines across the old-town streets.
  for (const [x0, z0, x1, z1, y] of [[-16, 20, -8, 20, 5], [8, 42, 16, 40.5, 5.6], [-22, 32, -22, 40, 5]]) {
    line(x0, y, z0, x1, y, z1);
    for (let q = 1; q < 6; q++) { const t = q / 6, along = x1 !== x0; solid.add(S.box, pick([0xf6ead2, 0xf0664a, 0x2b8a8c, 0xf2b632]), [x0 + (x1 - x0) * t, y - 0.55, z0 + (z1 - z0) * t], along ? [0.9, 1.1, 0.04] : [0.04, 1.1, 0.9]); }
  }
  // Harbour: moored boats and a lighthouse out on its rock.
  for (const [x, z, a, c, k] of [[-71, -30, 0.1, 0xb5523f, 1.3], [-72, 36, -0.08, 0x2f7f86, 1.6], [-69.5, 2, 0.05, 0xe0a63c, 0.9], [-92, -62, 0.7, 0x5d6fa0, 2.2]]) {
    const at = (p, q, w) => [x + Math.cos(a) * p * k + Math.sin(a) * w * k, q * k - 1, z - Math.sin(a) * p * k + Math.cos(a) * w * k];
    solid.add(S.box, c, at(0, 0.7, 0), [3.2 * k, 1.5 * k, 9 * k], [0, a, 0]).add(S.cone, c, at(0, 0.7, 5.8), [1.62 * k, 2.8 * k, 0.75 * k], [Math.PI / 2, a, 0, 'YXZ']);
    solid.add(S.box, 0xf6ead2, at(0, 2.2, -2), [2.2 * k, 1.7 * k, 2.8 * k], [0, a, 0]).add(S.tube, 0x6b4a34, at(0, 4.4, 1.4), [0.1 * k, 6 * k, 0.1 * k]); lights.add(S.box, 0xffd27a, at(0, 2.4, -2), [2.26 * k, 0.6 * k, 2 * k], [0, a, 0]);
  }
  solid.add(S.low, 0x4f5a60, [-135, -3, -20], [16, 7, 16]).add(S.taper, 0xf6ead2, [-135, 14, -20], [3, 24, 3]).add(S.taper, 0xd0503f, [-135, 12, -20], [2.95, 5, 2.95]).add(S.cone, 0xd0503f, [-135, 31, -20], [3, 4, 3]); lights.add(S.tube, 0xfff0c0, [-135, 27.5, -20], [2, 3, 2]);

  const { lampOff, awnings, bins, poolTex, add, m4, wobble } = buildProps(level, scene, { solid, lights, rnd, pick });

  // Sea, chimney smoke and fireflies.
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(220, 480).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `uniform float t;varying vec3 w;void main(){float d=distance(w,cameraPosition);
      float a=sin(w.x*.9+t+sin(w.z*.35)*2.)*sin(w.z*1.3-t*.7+sin(w.x*.3)*2.);vec3 c=mix(vec3(.06,.25,.32),vec3(.10,.35,.42),step(.35,a));
      vec3 v=normalize(w-cameraPosition);float g=max(0.,dot(normalize(v*vec3(1.,-1.,1.)),normalize(vec3(-.9,.06,-.25))));
      c=mix(c,vec3(.95,.52,.38),pow(g,6.)*(.25+.5*step(.1,a)));c=mix(c,vec3(.80,.47,.42),smoothstep(70.,210.,d)*.75);gl_FragColor=vec4(c,1.);}`,
  }));
  sea.position.set(-174, -1.1, 0); scene.add(sea);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(9, 90, 12, 1, true).translate(0, -45, 0).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe9b0, opacity: 0.13, side: THREE.DoubleSide, ...add }));
  beam.position.set(-135, 27.5, -20); scene.add(beam);
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshToonMaterial({ color: 0x8a9a9c }), smoke.length * 9); puff.frustumCulled = false; scene.add(puff);
  const flies = []; for (let k = 0; k < 40; k++) flies.push(40 + rnd() * 16, 0.6 + rnd() * 3.5, 16 + rnd() * 16);
  const fly = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(flies, 3)), new THREE.PointsMaterial({ map: poolTex, color: 0xd8ff9a, size: 0.5, ...add })); scene.add(fly);
  const animate = (t, dt) => {
    sea.material.uniforms.t.value = t; beam.rotation.y = t * 0.35;
    smoke.forEach(([x, y, z], i) => { for (let k = 0; k < 9; k++) { const u = (t * 0.12 + k / 9) % 1, s = 0.5 + u * 2; puff.setMatrixAt(i * 9 + k, m4.makeScale(s, s, s).setPosition(x + u * u * 9 + Math.sin(k * 2 + t) * 0.3, y + u * 11, z + Math.cos(k * 3) * u)); } }); puff.instanceMatrix.needsUpdate = true;
    fly.position.set(Math.sin(t * 0.5) * 0.7, Math.sin(t * 0.9) * 0.3, Math.cos(t * 0.4) * 0.7); fly.material.opacity = 0.6 + 0.4 * Math.sin(t * 3);
    wobble(t, dt);
  };

  scene.add(solid.tiles(40, toon), lights.tiles(40, glow));
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x10222a, transparent: true, opacity: 0.5 })));

  // Pieces that open during the heist.
  const sky = new Builder().add(S.box, 0x2c4a50, [0, 7.78, -21.5], [5, 0.3, 5]);
  for (const x of [-1.25, 1.25]) for (const z of [-22.75, -20.25]) sky.quad(x, 7.96, z, 0, 0, 2.1, 2.1, 0x8fe0d8);
  const skylight = sky.mesh(false);
  const bars = new Builder(); for (const k of [-2, -1, 0, 1, 2]) { bars.add(S.box, 0xff5a4a, [k, 8.3, -21.5], [0.06, 0.06, 5]); bars.add(S.box, 0xff5a4a, [0, 8.3, -21.5 + k], [5, 0.06, 0.06]); }
  const grid = bars.mesh(false, glow);
  const door = new Builder().add(S.box, 0x6b3b42, [-1, 2, -16.4], [1.96, 4, 0.5]).add(S.box, 0x6b3b42, [1, 2, -16.4], [1.96, 4, 0.5])
    .add(S.ball, 0xf2b632, [-0.25, 2, -16.1], [0.12, 0.12, 0.12]).add(S.ball, 0xf2b632, [0.25, 2, -16.1], [0.12, 0.12, 0.12]).mesh();
  scene.add(skylight, grid, door);
  buildSky(scene, rnd);

  const glints = buildGlints(level, scene);
  return { skylight, grid, door, glints, lampOff, awnings, bins, animate };
}

// Pipes, spires, wires, hooks, lamps, awnings and hiding places, shared by every chapter.
export function buildProps(level, scene, { solid, lights, rnd, pick }) {
  for (const p of level.pipes) {
    const x = p.x + p.nx * 0.14, z = p.z + p.nz * 0.14;
    solid.add(S.tube, 0xe0a04a, [x, (p.y0 + p.y1) / 2, z], [0.12, p.y1 - p.y0 + 0.5, 0.12]);
    for (let y = p.y0 + 1; y < p.y1; y += 2) solid.add(S.box, 0x8c5a2b, [x, y, z], [0.36, 0.16, 0.36]);
  }
  for (const s of level.spires) {
    if (s.tree) { solid.add(S.cone, 0xf2b632, [s.x, s.y - 0.2, s.z], [0.16, 0.5, 0.16]); continue; }
    const h = s.y - s.base;
    solid.add(S.tube, 0x2c4a50, [s.x, s.base + h / 2 - 0.3, s.z], [0.14, h - 0.5, 0.14]);
    solid.add(S.ball, 0xf2b632, [s.x, s.y - 0.62, s.z], [0.3, 0.3, 0.3]).add(S.cone, 0xf2b632, [s.x, s.y - 0.22, s.z], [0.16, 0.5, 0.16]);
    if (!s.base) { solid.add(S.taper, 0x2c4a50, [s.x, 0.5, s.z], [0.4, 1, 0.4]); for (const q of [-0.6, 0.6]) lights.add(S.low, 0xffd27a, [s.x + q, s.y - 2, s.z], [0.25, 0.3, 0.25]); solid.add(S.box, 0x2c4a50, [s.x, s.y - 1.65, s.z], [1.5, 0.1, 0.1]); }
  }
  const post = (x, y, z, top) => solid.add(S.tube, 0x2c4a50, [x, (y + top) / 2, z], [0.11, top - y, 0.11]);
  const cable = (w, c, r) => {
    const k = 14;
    for (let q = 0; q < k; q++) {
      const a = wireAt(w, q / k), b = wireAt(w, (q + 1) / k), dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz);
      solid.add(S.box, c, [(a.x + b.x) / 2, (a.y + b.y) / 2 - r, (a.z + b.z) / 2], [r, r, l], [-Math.asin(dy / l), Math.atan2(dx, dz), 0, 'YXZ']);
    }
  };
  for (const w of level.wires) { cable(w, 0xf6ead2, 0.07); post(w.ax, w.ay - 0.5, w.az, w.ay + 0.2); post(w.bx, w.by - 0.5, w.bz, w.by + 0.2); }
  for (const h of level.hooks) {
    const d = 5.2, ax = h.axis === 'x';
    const w = { ax: h.x - (ax ? d : 0), az: h.z - (ax ? 0 : d), bx: h.x + (ax ? d : 0), bz: h.z + (ax ? 0 : d), ay: h.y + 0.8, by: h.y + 0.8, sag: 0.35, len: d * 2 };
    cable(w, 0x2c4a50, 0.07); post(w.ax, h.y - 7, w.az, w.ay + 0.2); post(w.bx, h.y - 7, w.bz, w.by + 0.2);
    solid.add(S.ring, 0xf2b632, [h.x, h.y, h.z], [0.38, 0.38, 0.9], [0, ax ? 0 : Math.PI / 2, 0]);
  }

  // Street lamps. Bulb, pool and halo are instanced so that a broken lamp can go dark.
  const poolTex = radial([[0, 'rgba(255,196,110,.75)'], [0.5, 'rgba(255,170,90,.25)'], [1, 'rgba(255,160,80,0)']]);
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }, N = level.lamps.length, m4 = new THREE.Matrix4();
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTex, ...add }), N);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), N), warm = new THREE.Color(0xffdf9a), halo = [];
  level.lamps.forEach(({ x, z }, k) => {
    solid.add(S.tube, 0x223c42, [x, 1.9, z], [0.09, 3.8, 0.09]).add(S.cone, 0x223c42, [x, 4.35, z], [0.42, 0.35, 0.42]).add(S.taper, 0x223c42, [x, 0.3, z], [0.24, 0.6, 0.24]);
    pool.setMatrixAt(k, m4.makeTranslation(x, 0.06, z)); bulbs.setMatrixAt(k, m4.makeTranslation(x, 3.95, z)); bulbs.setColorAt(k, warm); halo.push(x, 3.95, z);
  });
  const haloGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(halo, 3));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({ map: poolTex, size: 4.5, ...add })); pool.frustumCulled = bulbs.frustumCulled = halos.frustumCulled = false;
  scene.add(pool, bulbs, halos);
  const lampOff = (k) => {
    bulbs.setColorAt(k, new THREE.Color(0x24363c)); bulbs.instanceColor.needsUpdate = true;
    pool.setMatrixAt(k, m4.makeScale(0, 0, 0)); pool.instanceMatrix.needsUpdate = true;
    haloGeo.attributes.position.setY(k, -500); haloGeo.attributes.position.needsUpdate = true;
  };

  // Awnings are separate meshes so that they can squash when bounced on.
  const stripes = [0xf0664a, 0xf2b632, 0x2b8a8c, 0x8e5aa0], cache = new Map();
  const awnings = level.awnings.map((a, k) => {
    const wide = a.nx ? a.d : a.w, deep = a.nx ? a.w : a.d, c = stripes[k % 4], key = `${wide},${deep},${c}`;
    if (!cache.has(key)) {
      const b = new Builder(), q = Math.round(wide / 0.7), sw = wide / q, flat = !a.nx && !a.nz;
      for (let i = 0; i < q; i++) { const col = i & 1 ? 0xf6ead2 : c, x = (i - (q - 1) / 2) * sw; b.add(S.box, col, [x, 0, 0], [sw, 0.1, deep], [flat ? 0 : 0.2, 0, 0]); b.add(S.box, col, [x, flat ? -0.18 : -0.35, deep / 2], [sw, 0.36, 0.06]); if (flat) b.add(S.box, col, [x, -0.18, -deep / 2], [sw, 0.36, 0.06]); }
      cache.set(key, b.geometry());
    }
    const m = inked(cache.get(key)); m.position.set(a.x, a.y - 0.12, a.z); m.rotation.y = Math.atan2(a.nx, a.nz); m.userData = { y: a.y - 0.12, v: 0, o: 0 }; scene.add(m);
    if (a.y < 4 && (a.nx || a.nz)) lights.quad(a.x - a.nx * 0.75, 1.7, a.z - a.nz * 0.75, a.nx, a.nz, wide - 0.6, 2.2, pick(LIT));
    return m;
  });
  // Hiding places.
  const bins = level.hides.map((h) => {
    const b = new Builder();
    if (h.kind === 'bin') { b.add(S.taper, 0x3f6f62, [0, 0.5, 0], [0.62, 1, 0.62], [Math.PI, 0, 0]).add(S.tube, 0x2c4a50, [0, 0.75, 0], [0.64, 0.08, 0.64]).add(S.tube, 0x4f8577, [0, 1.03, 0], [0.7, 0.1, 0.7]).add(S.box, 0x2c4a50, [0, 1.13, 0], [0.4, 0.1, 0.1]); }
    else if (h.kind === 'hay') { b.add(S.box, 0x8a5a36, [0, 0.35, 0], [1.4, 0.6, 1.3]); for (let k = 0; k < 9; k++) b.add(S.low, pick([0xe3b95c, 0xd1a144, 0xf0cf7c]), [(k % 3 - 1) * 0.42, 0.8 + rnd() * 0.2, (Math.floor(k / 3) - 1) * 0.4], [0.42, 0.34, 0.42]); }
    else b.add(S.ball, 0x2b8a8c, [0, 0.55, 0], [0.66, 0.55, 0.66]).add(S.tube, 0xf2b632, [0, 0.55, 0], [0.68, 0.1, 0.68]).add(S.taper, 0x2b8a8c, [0, 1.05, 0], [0.5, 0.25, 0.5], [Math.PI, 0, 0]);
    const m = b.mesh(); m.position.set(h.x, h.y, h.z); m.userData.wob = 0; scene.add(m); return m;
  });

  const wobble = (t, dt) => {
    for (const m of awnings) { const u = m.userData; if (!u.o && !u.v) continue; u.v += (-320 * u.o - 11 * u.v) * dt; u.o += u.v * dt; if (Math.abs(u.o) + Math.abs(u.v) < 0.01) u.o = u.v = 0; m.position.y = u.y + u.o; m.scale.set(1 - u.o * 0.2, 1, 1 - u.o * 0.35); }
    for (const m of bins) { const u = m.userData; u.wob = Math.max(0, u.wob - dt); m.rotation.z = Math.sin(t * 34) * u.wob * 0.25; m.scale.y = 1 + Math.sin(t * 28) * u.wob * 0.15; }
  };
  return { lampOff, awnings, bins, poolTex, add, m4, wobble };
}
export function buildGlints(level, scene) {
  // Mint glints mark everything that can be climbed, as the player's "thief sense".
  const gp = [];
  for (const s of level.spires) gp.push(s.x, s.y + 0.15, s.z);
  for (const h of level.hooks) gp.push(h.x, h.y, h.z);
  for (const w of level.wires) for (const t of [0.04, 0.35, 0.65, 0.96]) { const q = wireAt(w, t); gp.push(q.x, q.y + 0.1, q.z); }
  for (const p of level.pipes) for (let y = p.y0 + 1.2; y < p.y1; y += 2.6) gp.push(p.x + p.nx * 0.4, y, p.z + p.nz * 0.4);
  for (const h of level.hides) gp.push(h.x, h.y + 1.5, h.z);
  const star = document.createElement('canvas'); star.width = star.height = 64;
  const c = star.getContext('2d'); c.fillStyle = '#5ff5cf'; c.beginPath();
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, r = k % 2 ? 6 : 31; c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } c.fill();
  const gm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, map: { value: new THREE.CanvasTexture(star) }, px: { value: 400 } },
    vertexShader: 'uniform float t,px;varying float a;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;float s=.5+.5*sin(t*3.+position.x*2.1+position.z*1.3+position.y);a=s*smoothstep(42.,14.,-v.z)*smoothstep(1.5,4.,-v.z);gl_PointSize=px*(.35+.5*s)/-v.z;}',
    fragmentShader: 'uniform sampler2D map;varying float a;void main(){vec4 c=texture2D(map,gl_PointCoord);gl_FragColor=vec4(c.rgb/max(c.a,.01),c.a*a);}',
  });
  const glints = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)), gm);
  glints.frustumCulled = false; scene.add(glints);
  return gm.uniforms;
}

export const MOON = new THREE.Vector3(-0.42, 0.36, -0.83).normalize();
export function buildSky(scene, rnd, skyline = true) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(240, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { m: { value: MOON } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 m;varying vec3 d;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
      void main(){vec3 n=normalize(d);float y=n.y;
        vec3 c=mix(vec3(.98,.50,.34),vec3(.86,.40,.42),smoothstep(-.02,.1,y));
        c=mix(c,vec3(.20,.42,.50),smoothstep(.06,.28,y));c=mix(c,vec3(.05,.17,.24),smoothstep(.22,.75,y));
        float band=sin(n.x*9.+y*40.)*sin(n.z*7.-y*26.);c+=vec3(.16,.07,.04)*smoothstep(.45,.5,band)*smoothstep(.34,.08,y)*step(0.,y);
        vec3 g=floor(n*110.);float s=step(.9975,h(g))*smoothstep(.2,.5,y);c+=s*.75;
        float k=dot(n,m);c+=vec3(1.,.8,.5)*.22*smoothstep(.93,1.,k);
        c=mix(c,vec3(1.,.93,.76),smoothstep(.9935,.9942,k));
        vec3 q=n-m;float cr=smoothstep(.022,.02,length(q-vec3(.03,.03,0.)))+smoothstep(.032,.03,length(q+vec3(.035,.02,0.)));
        c=mix(c,vec3(.96,.83,.62),cr*.6*smoothstep(.9935,.9942,k));
        gl_FragColor=vec4(c,1.);}`,
  }));
  sky.renderOrder = -2; sky.frustumCulled = false;
  scene.add(sky); scene.userData.sky = sky;
  if (!skyline) return;
  // Cut-paper skyline beyond the city.
  const far = new Builder();
  for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 60; k++) {
    const a = (k / 60) * 6.283 + ring, r = 190 - ring * 30, h = 26 + rnd() * 22 - ring * 8, w = 14 + rnd() * 10, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (x < -95 && z > -150 && z < 150) continue; // open sea to the west
    far.quad(x, h / 2, z, -Math.sin(a), -Math.cos(a), w, h, ring ? 0x24505c : 0x49606a);
    for (let q = 0; q < 4; q++) far.quad(x * 0.99, 8 + rnd() * (h - 12), z * 0.99, -Math.sin(a), -Math.cos(a), 0.8, 1.2, 0xffc978);
  }
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  const sil = new THREE.Mesh(far.geometry(), mat); sil.renderOrder = -1;
  scene.add(sil);
}
