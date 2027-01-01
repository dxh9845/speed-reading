// Scenery for the later chapters: the clockwork vault, the night train and the Baron's deck.
import * as THREE from '../lib/three.module.min.js';
import { Builder, shapes as S, toon, glow } from './toon.js';
import { buildProps, buildGlints, buildSky } from './city.js';
import { gantries, CAR } from './stages.js';

const PAINT = {
  vfloor: 0x4c6a74, vwall: 0x3f6470, vbrick: 0x7d5648, vceil: 0x28404a, plate: 0xc98f3a, press: 0x8d9aa0, case: 0x6d3f4b, plinth: 0xb7a585,
  carriage: 0x7c2f3f, flatcar: 0x4a4f58, crate: 0x9a6a3c, container: 0x2f7f86, mast: 0x2c4a50, deck: 0x5a2a4a, safe: 0x3d5a68,
};
const BRASS = 0xd9a441;

function gear(r, teeth, color) {
  const b = new Builder().add(new THREE.CylinderGeometry(1, 1, 1, 24), color, [0, 0, 0], [r, 0.4, r], [Math.PI / 2, 0, 0]).add(S.tube, 0x2c4a50, [0, 0, 0], [r * 0.3, 0.6, r * 0.3], [Math.PI / 2, 0, 0]);
  for (let k = 0; k < teeth; k++) { const a = (k / teeth) * 6.283; b.add(S.box, color, [Math.cos(a) * r, Math.sin(a) * r, 0], [0.5, (r * 3.4) / teeth, 0.4], [0, 0, a]); }
  for (let k = 0; k < 5; k++) { const a = k * 1.2566; b.add(S.tube, 0x22343c, [Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, 0.02], [r * 0.17, 0.42, r * 0.17], [Math.PI / 2, 0, 0]); }
  return b.mesh(false);
}

export function buildSet(level, scene) {
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(rnd() * a.length)];
  const solid = new Builder(), lights = new Builder(), lines = [], line = (...p) => lines.push(...p), moving = new Set(level.movers.map((m) => m.box)), anim = [];
  const edges = ({ x0, y0, z0, x1, y1, z1 }, out = lines) => {
    for (const y of [y0, y1]) out.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0);
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) out.push(x, y0, z, x, y1, z);
  };
  const deep = new THREE.Color(0x0d1c24), vault = level.name === 'vault';
  const gloom = vault ? (y, c) => c.lerp(deep, 0.8 * (1 - Math.min(1, Math.max(0, (y + 12) / 13)))) : undefined;
  for (const b of level.boxes) {
    if (b.kind === 'hide' || moving.has(b)) continue;
    const c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2], d = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0];
    if (b.kind === 'vwall' && d[2] > 60) { for (let z = b.z0; z < b.z1; z += 10) solid.add(S.box, PAINT.vwall, [c[0], c[1], z + 5], [d[0], d[1], 10], [0, 0, 0], gloom); continue; }
    solid.add(S.box, PAINT[b.kind] ?? 0x888888, c, d, [0, 0, 0], gloom); edges(b);
    if (b.kind === 'case') { solid.add(S.box, BRASS, [c[0], b.y1 - 0.06, c[2]], [d[0] + 0.12, 0.12, d[2] + 0.12]); lights.add(S.low, pick([0x7ff0d8, 0xff8f7a, 0xffe08a]), [c[0], b.y1 + 0.24, c[2]], [0.22, 0.22, 0.22]); }
    if (b.kind === 'crate') for (const y of [0.25, 1.05]) solid.add(S.box, 0x6e4526, [c[0], b.y0 + y, c[2]], [d[0] + 0.08, 0.14, d[2] + 0.08]);
    if (b.kind === 'safe') { for (const s of [-1, 1]) solid.add(S.tube, BRASS, [c[0], c[1], c[2] + s * (d[2] / 2 + 0.05)], [0.42, 0.1, 0.42], [Math.PI / 2, 0, 0]).add(S.box, 0x2c4a50, [c[0], c[1], c[2] + s * (d[2] / 2 + 0.12)], [0.7, 0.1, 0.08]); solid.add(S.box, BRASS, [c[0], b.y1 - 0.08, c[2]], [d[0] + 0.1, 0.16, d[2] + 0.1]); }
    if (b.kind === 'vfloor') {
      for (let z = Math.ceil(b.z0 / 3) * 3; z < b.z1; z += 3) line(b.x0, b.y1 + 0.01, z, b.x1, b.y1 + 0.01, z);
      if (d[1] < 3) for (const z of [b.z0 + 0.3, b.z1 - 0.3]) solid.quad(c[0], b.y1 + 0.015, z, 0, 0, d[0], 0.5, BRASS);
    }
    if (b.kind === 'vbrick') for (let y = Math.max(b.y0, 0) + 0.8; y < b.y1; y += 0.8) line(b.x0, y, b.z1 + 0.01, b.x1, y, b.z1 + 0.01);
    if (b.kind === 'container') for (let z = b.z0 + 0.3; z < b.z1; z += 0.6) for (const s of [-1, 1]) solid.add(S.box, PAINT.container, [c[0] + s * (d[0] / 2 + 0.03), c[1], z], [0.1, d[1] - 0.2, 0.2]);
    if (b.kind === 'carriage' || b.kind === 'deck' || b.kind === 'flatcar') dress(b, c, d);
  }
  function dress(b, c, d) {
    const plain = b.kind === 'flatcar', wide = b.kind === 'deck';
    solid.quad(c[0], 0.01, c[2], 0, 0, d[0] - 0.3, d[2] - 0.3, plain ? 0x6b5a48 : wide ? 0x7a4358 : 0x3f4f59);
    solid.add(S.box, BRASS, [c[0], -0.12, c[2]], [d[0] + 0.16, 0.12, d[2] + 0.16]);
    for (let z = b.z0 + 1.5; z < b.z1; z += plain ? 1 : 3) line(b.x0, 0.03, z, b.x1, 0.03, z);
    if (wide) { // a grand carpet, and gold posts round the rail
      solid.quad(0, 0.02, 0, 0, 0, 12, 18, 0xa33b4b); solid.quad(0, 0.03, 0, 0, 0, 10.6, 16.6, 0x8a2f42); solid.add(new THREE.RingGeometry(2.6, 3, 28), BRASS, [0, 0.05, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);
      for (let z = -12; z <= 12; z += 3) for (const s of [-1, 1]) solid.add(S.tube, BRASS, [s * 9.85, 0.4, z], [0.07, 0.8, 0.07]); for (const s of [-1, 1]) solid.add(S.tube, BRASS, [s * 9.85, 0.8, 0], [0.05, 24, 0.05], [Math.PI / 2, 0, 0]);
    }
    for (const s of [-1, 1]) {
      if (!plain) for (let z = b.z0 + 1.6; z < b.z1 - 1; z += 2.1) { solid.quad(s * (d[0] / 2 + 0.02), -1.1, z, s, 0, 1.5, 1.2, BRASS); lights.quad(s * (d[0] / 2 + 0.04), -1.1, z, s, 0, 1.2, 0.9, pick([0xffd27a, 0xffb95c, 0xffe3a1])); }
      for (const z of [b.z0 + 2, b.z0 + 4, b.z1 - 4, b.z1 - 2]) solid.add(S.tube, 0x22343c, [s * (d[0] / 2 - 0.5), -3.5, z], [0.8, 0.3, 0.8], [0, 0, Math.PI / 2]).add(S.tube, BRASS, [s * (d[0] / 2 - 0.3), -3.5, z], [0.3, 0.14, 0.3], [0, 0, Math.PI / 2]);
    }
    if (!wide) solid.add(S.box, 0x22343c, [0, -2.6, b.z0 - 1.75], [0.5, 0.4, 3.5]);
  }
  const props = buildProps(level, scene, { solid, lights, rnd, pick });

  // Platforms and presses.
  const plates = level.movers.map((m) => {
    const b = m.box, w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0, g = new Builder().add(S.box, PAINT[b.kind], [0, -h / 2, 0], [w, h, d]);
    if (m.crush) { g.add(S.box, 0xf2b632, [0, -h + 0.2, 0], [w + 0.06, 0.4, d + 0.06]); for (let k = -2; k <= 2; k++) g.add(S.box, 0x22343c, [k * 1.15, -h + 0.2, 0], [0.45, 0.42, d + 0.1], [0, 0, 0]); for (const s of [-1.6, 1.6]) g.add(S.tube, 0xd3dde0, [s, 3, 0], [0.35, 6, 0.35]); }
    else g.add(S.box, 0x7a4f22, [0, -h / 2, 0], [w + 0.14, h * 0.4, d + 0.14]).add(S.tube, 0x2c4a50, [0, -h - 5, 0], [0.3, 10, 0.3]).add(S.tube, 0x3b5058, [0, 0.01, 0], [Math.min(w, d) * 0.3, 0.04, Math.min(w, d) * 0.3]);
    const mesh = g.mesh(); scene.add(mesh); return { m, mesh };
  });
  anim.push(() => { for (const { m, mesh } of plates) mesh.position.set((m.box.x0 + m.box.x1) / 2, m.box.y1, (m.box.z0 + m.box.z1) / 2); });
  // Spinning beams.
  const hot = new THREE.MeshBasicMaterial({ color: 0xff4a3a, fog: false });
  for (const r of level.rotors) {
    const g = new THREE.Group(); g.position.set(r.x, r.y, r.z); for (let k = 0; k < r.arms; k++) { const a = new THREE.Mesh(new THREE.BoxGeometry(r.len, 0.09, 0.09).translate(r.len / 2, 0, 0), hot); a.rotation.y = (k / r.arms) * Math.PI * 2; g.add(a); }
    scene.add(g); anim.push((t, dt, T) => { g.rotation.y = -T * r.w; });
  }
  // Steam vents.
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshToonMaterial({ color: 0xe6efee, transparent: true, opacity: 0.85 }), Math.max(1, level.vents.length * 15)); puff.frustumCulled = false; puff.visible = level.vents.length > 0; scene.add(puff);
  for (const v of level.vents) { solid.add(S.box, 0x22343c, [v.x, 0.03, v.z], [v.half * 2 - 0.3, 0.08, 0.7]); for (let x = -2; x <= 2; x++) solid.add(S.box, BRASS, [v.x + x, 0.06, v.z], [0.12, 0.08, 0.8]); }
  const m4 = new THREE.Matrix4();
  anim.push((t, dt, T) => { level.vents.forEach((v, i) => { const u = ventAt(v, T); for (let k = 0; k < 15; k++) { const h = ((t * 2.6 + k * 0.37) % 1), s = u === 2 ? 0.25 + h * 0.45 : u === 1 && k < 5 ? 0.09 + h * 0.1 : 0; puff.setMatrixAt(i * 15 + k, m4.makeScale(s, s, s).setPosition(v.x - v.half + 0.3 + (k % 5) * ((v.half * 2 - 0.6) / 4), h * (u === 2 ? 2.6 : 0.5), v.z + Math.sin(k * 5) * 0.15)); } }); puff.instanceMatrix.needsUpdate = true; });

  if (vault) {
    for (const [x, y, z, r, n, side, w] of [[-8.9, -2, -18, 4.5, 20, 1, 0.3], [-8.8, 4.2, -24, 3.2, 14, 1, -0.42], [8.9, 1, -25, 5.5, 24, -1, 0.25], [8.9, 8, -44, 3.6, 16, -1, 0.4], [-8.9, 8, -57, 4, 18, 1, -0.3], [8.9, 8.5, -71, 4, 18, -1, 0.3], [-8.9, 12, -144, 3.4, 16, 1, 0.35], [8.9, 12, -148, 3.8, 18, -1, -0.3]]) {
      const g = gear(r, n, pick([BRASS, 0xb07a34, 0xc98f3a])), h = new THREE.Group(); h.position.set(x, y, z); h.rotation.y = side * Math.PI / 2; h.add(g); scene.add(h); anim.push((t) => { g.rotation.z = t * w; });
    }
    const dial = gear(7.5, 32, 0xb07a34); dial.position.set(0, 13, -156.7); scene.add(dial); anim.push((t) => { dial.rotation.z = Math.floor(t) * 0.196 + Math.min(1, (t % 1) * 8) * 0.196; }); // ticks like a second hand
    for (const z of [2, -8, -36, -47, -52, -62, -67, -78, -82, -135, -153]) for (const s of [-1, 1]) lights.add(S.box, pick([0xffc46a, 0x7fe0d0]), [s * 8.9, (z < -130 ? 7 : 0) + 3.2, z], [0.16, 1.1, 0.5]);
    for (const z of [-95.5, -101, -106.5, -112, -117, -122, -130]) for (const s of [-1, 1]) lights.add(S.box, 0xffb04f, [s * 2.95, 9.6, z], [0.12, 0.7, 0.35]);
    for (const y of [1.5, 4, 6.5, 9]) for (const s of [-1, 1]) lights.add(S.box, 0x7fe0d0, [s * 2.25, y, -87], [0.1, 0.12, 3]);
    scene.background = new THREE.Color(level.mood.fog);
  } else {
    // The country rushing by, in two copies that leapfrog each other.
    buildSky(scene, rnd, false);
    const L = 260, land = new Builder(), lamp = new Builder();
    land.quad(0, -4.4, 0, 0, 0, 7, L, 0x5a544c);
    for (let z = -L / 2; z < L / 2; z += 2.6) land.add(S.box, 0x4a362b, [0, -4.35, z], [5, 0.16, 0.7]);
    for (const s of [-1, 1]) {
      land.add(S.box, 0xb9c2c4, [s * 1.6, -4.15, 0], [0.16, 0.2, L]);
      for (let z = -L / 2; z < L / 2; z += 26) { land.add(S.tube, 0x4a362b, [s * 13, 0, z], [0.18, 9, 0.18]).add(S.box, 0x4a362b, [s * 13, 3.6, z], [2, 0.16, 0.16]); if (s > 0) lamp.add(S.low, 0xffd27a, [s * 13, 4.6, z], [0.35, 0.35, 0.35]); }
      for (let k = 0; k < 34; k++) { const x = s * (18 + rnd() * 55), z = (rnd() - 0.5) * L, h = 3 + rnd() * 6; land.add(S.tube, 0x4a362b, [x, -3.6, z], [0.25, 2, 0.25]).add(S.cone, pick([0x2f6a58, 0x3f7a5c, 0x27584f, 0xb8693f]), [x, h / 2 - 3, z], [h * 0.3, h, h * 0.3]); }
      for (let k = 0; k < 9; k++) land.add(S.low, pick([0x2b5a55, 0x31655c, 0x274d4e]), [s * (55 + rnd() * 40), -7, (k / 9 - 0.5) * L], [26, 9 + rnd() * 12, 22]);
      for (let k = 0; k < 3; k++) { const x = s * (22 + rnd() * 14), z = (k / 3 - 0.35) * L; land.add(S.box, pick([0xa8604e, 0xb98a55, 0x5f7f6c]), [x, -2.4, z], [6, 4, 5]).add(S.pyramid, 0x6b3b42, [x, 1.1, z], [5.2, 3, 4.6], [0, Math.PI / 4, 0]); lamp.quad(x - s * 3.02, -2.2, z, -s, 0, 1.2, 1.2, 0xffd27a); }
    }
    const geo = [land.geometry(), lamp.geometry()], halves = [0, 1].map(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(geo[0], toon), new THREE.Mesh(geo[1], glow)); scene.add(g); return g; });
    const field = new THREE.Mesh(new THREE.PlaneGeometry(460, 460).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2f5a50 })); field.position.set(0, -4.6, -80); scene.add(field);
    anim.push((t, dt, T) => halves.forEach((g, k) => { g.position.z = ((T * CAR.speed + k * L) % (L * 2)) - L - (level.name === 'train' ? 75 : 0); }));
    // Wind streaks sell the speed.
    const streak = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 3.5), new THREE.MeshBasicMaterial({ color: 0xffe9c8, transparent: true, opacity: 0.35, fog: false }), 26); streak.frustumCulled = false; scene.add(streak);
    anim.push((t, dt, T, p) => { for (let k = 0; k < 26; k++) { const a = Math.sin(k * 91.7), b = Math.sin(k * 37.3), z = ((T * 40 + k * 17.3) % 70) - 45; streak.setMatrixAt(k, m4.makeTranslation(p.x + (a > 0 ? 3.2 : -3.2) + a * 6, p.y + 2.2 + b * 2.4, p.z + z)); } streak.instanceMatrix.needsUpdate = true; });
    if (level.gantry) {
      const g = new Builder(); for (const s of [-1, 1]) g.add(S.box, 0x2c4a50, [s * 4.6, -2, 0], [0.5, 16, 0.5]); const posts = g.geometry();
      const bar = new Builder().add(S.box, 0xf2b632, [0, 0.22, 0], [9.2, 0.45, 0.4]); for (let k = -4; k <= 4; k += 2) bar.add(S.box, 0x22343c, [k, 0.22, 0], [0.9, 0.46, 0.42]); const barGeo = bar.geometry(), red = new Builder().add(S.low, 0xff5a4a, [-2.4, 0.8, 0.1], [0.3, 0.3, 0.3]).add(S.low, 0xff5a4a, [2.4, 0.8, 0.1], [0.3, 0.3, 0.3]).geometry();
      const sets = [0, 1].map(() => { const o = new THREE.Group(), q = new THREE.Group(); q.add(new THREE.Mesh(barGeo, toon), new THREE.Mesh(red, glow)); o.add(new THREE.Mesh(posts, toon), q); o.userData.q = q; scene.add(o); return o; });
      anim.push((t, dt, T) => { const list = gantries(T); sets.forEach((o, k) => { o.visible = !!list[k]; if (list[k]) { o.position.z = list[k].z; o.userData.q.position.y = list[k].y; } }); });
      // The engine's tender and chimney ahead of the last carriage.
      const z = level.goal.z - 9; solid.add(S.tube, 0x22343c, [0, -0.4, z], [2.3, 10, 2.3], [Math.PI / 2, 0, 0]).add(S.taper, 0x22343c, [0, 2.9, z - 3], [0.8, 2.4, 0.8], [Math.PI, 0, 0]).add(S.tube, BRASS, [0, 4.1, z - 3], [0.9, 0.2, 0.9]).add(S.ball, BRASS, [0, 2, z + 1], [0.7, 0.7, 0.7]);
      const flag = new Builder().add(S.box, BRASS, [0, 0.04, 0], [3.4, 0.08, 1.6]).add(S.box, 0xa33b4b, [0, 0.06, 0], [3, 0.08, 1.2]).mesh(); flag.position.set(0, 0, level.goal.z); scene.add(flag);
    } else {
      solid.add(S.box, 0x7c2f3f, [0, 0, 27], [7, 5, 12]).add(S.box, BRASS, [0, 2.6, 27], [7.6, 0.3, 12.6]); lights.quad(0, 0.3, 20.97, 0, -1, 2, 3.2, 0xffd27a);
      solid.add(S.tube, 0x22343c, [0, 0, -19], [3, 11, 3], [Math.PI / 2, 0, 0]).add(S.taper, 0x22343c, [0, 4.4, -22], [1.1, 3, 1.1], [Math.PI, 0, 0]);
    }
  }
  scene.add(solid.tiles(40, toon), lights.tiles(40, glow));
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x10222a, transparent: true, opacity: 0.5 })));
  const glints = buildGlints(level, scene);
  return { glints, lampOff: props.lampOff, awnings: props.awnings, bins: props.bins, animate(t, dt, T, p) { props.wobble(t, dt); for (const f of anim) f(t, dt, T, p); } };
}
// 0 quiet, 1 hissing a warning, 2 scalding.
export const ventAt = (v, T) => { const u = (T / v.period + v.phase) % 1; return u < 0.34 ? 2 : u > 0.8 ? 1 : 0; };
