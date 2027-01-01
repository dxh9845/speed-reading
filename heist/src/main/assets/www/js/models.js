// Characters built from simple shapes, and their procedural animation.
import * as THREE from '../lib/three.module.min.js';
import { Builder, shapes as S, glow, inked } from './toon.js';

const joint = (parent, mesh, x, y, z) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
const INK = 0x1b2b38, WHITE = 0xf8f1e2, TEAL = 0x1fa39a, GOLD = 0xf2b632, CORAL = 0xf0664a, LEG = 0x5b6a72;

// Wren Pica, a magpie with a hooked umbrella.
export function makeThief() {
  const root = new THREE.Group(), body = joint(root, new THREE.Group(), 0, 0.62, 0);
  body.add(new Builder()
    .add(S.ball, INK, [0, 0.16, 0], [0.27, 0.36, 0.23]).add(S.ball, WHITE, [0, 0.07, 0.06], [0.22, 0.25, 0.2])
    .add(S.tube, 0x8c5a2b, [0, -0.06, 0.02], [0.255, 0.07, 0.235]).add(S.box, GOLD, [0, -0.06, 0.255], [0.11, 0.1, 0.04])
    .add(S.tube, CORAL, [0, 0.46, 0], [0.19, 0.12, 0.18]).add(S.ball, 0x8c5a2b, [0.25, -0.12, 0], [0.09, 0.12, 0.12]).mesh());
  const head = joint(body, new Builder()
    .add(S.ball, INK, [0, 0.2, 0], [0.27, 0.26, 0.26]).add(S.cone, 0x3b4b55, [0, 0.13, 0.36], [0.085, 0.36, 0.08], [Math.PI / 2 + 0.12, 0, 0])
    .add(S.ball, TEAL, [0, 0.235, 0.1], [0.262, 0.1, 0.2]).add(S.ball, WHITE, [-0.1, 0.24, 0.235], [0.08, 0.1, 0.06]).add(S.ball, WHITE, [0.1, 0.24, 0.235], [0.08, 0.1, 0.06])
    .add(S.low, 0x0c171c, [-0.09, 0.24, 0.285], [0.032, 0.05, 0.02]).add(S.low, 0x0c171c, [0.09, 0.24, 0.285], [0.032, 0.05, 0.02])
    .add(S.cone, INK, [0, 0.47, -0.1], [0.07, 0.28, 0.05], [-0.7, 0, 0]).add(S.cone, TEAL, [0.06, 0.45, -0.14], [0.05, 0.24, 0.04], [-1, 0, -0.3]).mesh(), 0, 0.5, 0);
  const tail = joint(body, new Builder()
    .add(S.box, INK, [0, 0, -0.34], [0.15, 0.04, 0.72]).add(S.box, TEAL, [-0.1, -0.01, -0.28], [0.11, 0.035, 0.58], [0, 0.2, 0]).add(S.box, TEAL, [0.1, -0.01, -0.28], [0.11, 0.035, 0.58], [0, -0.2, 0]).mesh(), 0, -0.05, -0.18);
  const scarf = joint(body, new Builder().add(S.box, CORAL, [0, 0, -0.26], [0.13, 0.03, 0.52]).add(S.box, CORAL, [0.07, -0.03, -0.2], [0.1, 0.03, 0.4], [0, -0.3, 0]).mesh(), 0.05, 0.47, -0.14);
  const arm = (s) => joint(body, new Builder().add(S.ball, INK, [0, -0.15, 0], [0.075, 0.21, 0.09]).add(S.ball, WHITE, [s * 0.02, -0.07, 0], [0.08, 0.09, 0.1]).add(S.ball, INK, [0, -0.36, 0], [0.085, 0.09, 0.085]).mesh(), s * 0.28, 0.34, 0);
  const leg = (s) => joint(body, new Builder().add(S.tube, LEG, [0, -0.2, 0], [0.05, 0.4, 0.05]).add(S.ball, 0x8c3f38, [0, -0.5, 0.05], [0.095, 0.1, 0.17]).add(S.tube, 0x8c3f38, [0, -0.4, 0], [0.085, 0.12, 0.085]).mesh(), s * 0.12, -0.05, 0);
  const armL = arm(1), armR = arm(-1), legL = leg(1), legR = leg(-1);

  // Umbrella: folded it is a cane, open it is a parachute.
  const brolly = joint(armR, new THREE.Group(), 0, -0.38, 0);
  const hook = new THREE.TorusGeometry(0.11, 0.028, 6, 12, Math.PI * 1.1);
  const shaft = (b) => b.add(S.tube, 0x8c5a2b, [0, 0, 0.35], [0.026, 1.1, 0.026], [Math.PI / 2, 0, 0]).add(hook, GOLD, [0, -0.11, -0.2], [1, 1, 1], [0, Math.PI / 2, 0]);
  const shut = shaft(new Builder()).add(S.cone, TEAL, [0, 0, 0.55], [0.085, 0.75, 0.085], [Math.PI / 2, 0, 0]).mesh();
  const dome = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const openB = shaft(new Builder());
  for (let k = 0; k < 8; k++) openB.add(new THREE.SphereGeometry(1, 1, 4, (k * Math.PI) / 4, Math.PI / 4, 0, Math.PI * 0.42), k & 1 ? WHITE : TEAL, [0, 0, 0.35], [0.98, 0.6, 0.98], [Math.PI / 2, 0, 0]);
  const open = openB.mesh(); open.add(new THREE.Mesh(dome.clone().scale(0.96, 0.58, 0.96).rotateX(Math.PI / 2).translate(0, 0, 0.35), new THREE.MeshBasicMaterial({ color: 0x14595a, side: THREE.BackSide })));
  brolly.add(shut, open);
  return { root, body, head, tail, scarf, armL, armR, legL, legR, brolly, shut, open, goldMat: null };
}

const mix = (a, b, k) => a + (b - a) * k;
export function animateThief(m, p, dt, t) {
  const k = Math.min(1, dt * 14), sp = Math.hypot(p.vx, p.vz);
  const pose = { lean: 0, turn: 0, y: 0.62, headX: 0, tail: 0.25, aL: 0.15, aR: 0.15, zL: 0.25, zR: -0.25, lL: 0, lR: 0, br: 0.3 };
  const cyc = (m.cycle = (m.cycle || 0) + dt * (p.sneak ? 7 : 2.4 + sp * 1.35)), s = Math.sin(cyc);
  const open = p.glide;
  if (p.state === 'move') {
    if (p.grounded) {
      if (sp < 0.4) Object.assign(pose, { y: 0.62 + Math.sin(t * 2.4) * 0.012, headX: Math.sin(t * 0.8) * 0.06, lean: p.sneak ? 0.35 : 0 });
      else if (p.sneak) Object.assign(pose, { lean: 0.55, y: 0.52 + Math.abs(s) * 0.05, headX: -0.45, aL: -1.1 + s * 0.25, aR: -0.9 - s * 0.25, lL: -s * 0.75, lR: s * 0.75, tail: 0.5, br: 0.6 });
      else Object.assign(pose, { lean: 0.28, y: 0.6 + Math.abs(s) * 0.09, aL: s * 1.05, aR: -s * 0.8, lL: -s * 1.05, lR: s * 1.05, headX: -0.15, tail: 0.1, br: 0.9 });
    } else if (open) Object.assign(pose, { aR: -3.05, zR: 0.12, aL: 0.5, lL: 0.35 + Math.sin(t * 5) * 0.12, lR: 0.6, lean: 0.12, br: 1.5, tail: 0.4 });
    else if (p.vy > 0) Object.assign(pose, { lean: 0.15, aL: -2.3, aR: -1.6, lL: -1.1, lR: 0.5, tail: -0.5, br: 0.5 });
    else Object.assign(pose, { lean: 0.1, aL: -1.5, aR: -1.5, zL: 1.3, zR: -1.3, lL: -0.5, lR: 0.3, tail: 0.9 });
  } else if (p.state === 'spire') Object.assign(pose, { y: 0.42, lean: 0.5 + Math.sin(t * 2) * 0.05, headX: -0.4, aL: 0.3, zL: 1.2 + Math.sin(t * 3) * 0.1, zR: -1.2 + Math.sin(t * 3) * 0.1, lL: -1.3, lR: -1.1, tail: 0.3 });
  else if (p.state === 'wire') { const w = Math.abs(p.walk || 0) > 0.2 ? Math.sin(t * 9) : 0; Object.assign(pose, { turn: Math.sin(t * 2.5) * 0.08, aL: 0, aR: 0, zL: 1.45 + Math.sin(t * 3) * 0.12, zR: -1.45 + Math.sin(t * 3) * 0.12, lL: w * 0.6, lR: -w * 0.6, y: 0.6, br: 0 }); }
  else if (p.state === 'pipe') { const w = Math.sin(p.y * 4); Object.assign(pose, { aL: -2.5 + w * 0.5, aR: -2.5 - w * 0.5, lL: -0.9 - w * 0.5, lR: -0.9 + w * 0.5, headX: -0.4, zL: 0, zR: 0, br: 2.6 }); }
  else if (p.state === 'swing') Object.assign(pose, { lean: -p.ang * 0.9, aR: -3.1, aL: -2.8, zL: 0, zR: 0, lL: -0.5 - p.spin * 0.12, lR: -0.2 - p.spin * 0.12, br: -1.5, y: 0.75 });
  if (p.attackT > 0) { const q = 1 - p.attackT / 0.38; Object.assign(pose, { aR: mix(-2.9, 0.5, q), zR: mix(0.9, -0.9, q), turn: mix(0.9, -0.9, q), lean: 0.35, br: -0.2 }); }
  if (p.hp <= 0) Object.assign(pose, { lean: -1.5, y: 0.25, aL: -1.5, aR: -1.5 });
  const to = (o, a, v, r = k) => (o.rotation[a] = mix(o.rotation[a], v, r));
  m.body.position.y = mix(m.body.position.y, pose.y, k);
  to(m.body, 'x', pose.lean); to(m.body, 'y', pose.turn, p.attackT > 0 ? 1 : k); to(m.head, 'x', pose.headX);
  to(m.armL, 'x', pose.aL); to(m.armL, 'z', pose.zL); to(m.armR, 'x', pose.aR, p.attackT > 0 ? 1 : k); to(m.armR, 'z', pose.zR);
  to(m.legL, 'x', pose.lL - pose.lean); to(m.legR, 'x', pose.lR - pose.lean); to(m.tail, 'x', pose.tail); to(m.brolly, 'x', pose.br);
  m.scarf.rotation.x = mix(m.scarf.rotation.x, Math.min(0.2, -0.9 + sp * 0.1) + p.vy * -0.04 + Math.sin(t * 11) * 0.06, k); m.scarf.rotation.y = Math.sin(t * 6) * 0.15;
  m.open.visible = open; m.shut.visible = !open;
  m.root.position.set(p.x, p.y, p.z); m.root.rotation.y = p.yaw;
  m.root.visible = p.hurtT <= 0 || p.hp <= 0 || Math.sin(t * 40) > -0.3;
}

// The Baron's hounds share one set of geometry.
let houndGeo;
function houndParts() {
  const COAT = 0x8e3442, FUR = 0xc08a55, DARK = 0x5d2230;
  const b = {};
  b.body = new Builder().add(S.taper, COAT, [0, 0.28, 0], [0.5, 1, 0.42]).add(S.taper, DARK, [0, -0.3, 0], [0.53, 0.3, 0.45]).add(S.tube, 0x3a2a22, [0, -0.02, 0], [0.5, 0.12, 0.43])
    .add(S.low, GOLD, [0, 0.2, 0.41], [0.05, 0.05, 0.03]).add(S.low, GOLD, [0, 0.42, 0.37], [0.05, 0.05, 0.03]).add(S.box, GOLD, [0, -0.02, 0.43], [0.16, 0.14, 0.04])
    .add(S.box, GOLD, [-0.43, 0.68, 0], [0.3, 0.07, 0.32]).add(S.box, GOLD, [0.43, 0.68, 0], [0.3, 0.07, 0.32]).geometry();
  b.head = new Builder().add(S.ball, FUR, [0, 0.2, 0], [0.3, 0.29, 0.29]).add(S.ball, 0xe0b683, [0, 0.1, 0.28], [0.19, 0.15, 0.2]).add(S.low, 0x1a1414, [0, 0.19, 0.46], [0.075, 0.055, 0.05])
    .add(S.ball, 0x7a4f2c, [-0.3, 0.1, -0.02], [0.08, 0.26, 0.14], [0, 0, -0.25]).add(S.ball, 0x7a4f2c, [0.3, 0.1, -0.02], [0.08, 0.26, 0.14], [0, 0, 0.25])
    .add(S.ball, WHITE, [-0.11, 0.28, 0.24], [0.065, 0.06, 0.05]).add(S.ball, WHITE, [0.11, 0.28, 0.24], [0.065, 0.06, 0.05]).add(S.low, 0x1a1414, [-0.1, 0.27, 0.285], [0.027, 0.03, 0.02]).add(S.low, 0x1a1414, [0.1, 0.27, 0.285], [0.027, 0.03, 0.02])
    .add(S.taper, DARK, [0, 0.53, -0.02], [0.28, 0.28, 0.28]).add(S.tube, GOLD, [0, 0.42, -0.02], [0.29, 0.05, 0.29]).add(S.box, 0x2a1a1c, [0, 0.4, 0.26], [0.34, 0.04, 0.2], [0.25, 0, 0]).geometry();
  const arm = () => new Builder().add(S.ball, COAT, [0, -0.24, 0], [0.13, 0.33, 0.14]).add(S.ball, WHITE, [0, -0.55, 0], [0.12, 0.12, 0.12]);
  b.armL = arm().add(S.box, 0x2c4a50, [0, -0.72, 0.08], [0.2, 0.26, 0.2]).add(S.box, 0xffe9b0, [0, -0.72, 0.19], [0.13, 0.17, 0.02]).add(S.cone, GOLD, [0, -0.55, 0.08], [0.15, 0.12, 0.15]).geometry();
  b.armR = arm().add(S.tube, 0x3a2a22, [0, -0.58, 0.3], [0.05, 0.8, 0.05], [Math.PI / 2, 0, 0]).geometry();
  b.leg = new Builder().add(S.tube, 0x33475a, [0, -0.15, 0], [0.13, 0.34, 0.13]).add(S.ball, 0x1f1714, [0, -0.36, 0.06], [0.15, 0.11, 0.23]).geometry();
  return b;
}
export function makeHound(range) {
  houndGeo ||= houndParts();
  const g = houndGeo, root = new THREE.Group(), body = joint(root, inked(g.body), 0, 0.85, 0);
  const rig = { root, body, head: joint(body, inked(g.head), 0, 0.78, 0.03), armL: joint(body, inked(g.armL), 0.52, 0.62, 0), armR: joint(body, inked(g.armR), -0.52, 0.62, 0), legL: joint(root, inked(g.leg), 0.2, 0.44, 0), legR: joint(root, inked(g.leg), -0.2, 0.44, 0) };
  // Lantern light: a fan on the floor showing exactly what the guard can see, plus a soft beam.
  const fan = new THREE.CircleGeometry(range, 20, Math.PI / 2 - 0.62, 1.24).rotateX(-Math.PI / 2).rotateY(Math.PI);
  const fade = []; const a = fan.attributes.position;
  for (let i = 0; i < a.count; i++) { const v = 1 - Math.hypot(a.getX(i), a.getZ(i)) / range; fade.push(v * 0.9 + 0.12, v * 0.9 + 0.12, v * 0.9 + 0.12); }
  fan.setAttribute('color', new THREE.Float32BufferAttribute(fade, 3));
  rig.lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffc85a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  rig.fan = joint(root, new THREE.Mesh(fan, rig.lampMat), 0, 0.09, 0);
  const len = range * 0.55, beam = new THREE.ConeGeometry(len * 0.5, len, 14, 1, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2 + 0.16);
  const bc = []; const bp = beam.attributes.position; for (let i = 0; i < bp.count; i++) { const v = Math.max(0, 0.45 - bp.getZ(i) / len * 0.45); bc.push(v, v, v); }
  beam.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  rig.beam = joint(root, new THREE.Mesh(beam, rig.lampMat), 0.5, 0.85, 0.3);
  rig.cycle = Math.random() * 6;
  return rig;
}
const CALM = new THREE.Color(0xffc85a), WARY = new THREE.Color(0xff9a3c), ANGRY = new THREE.Color(0xff3b30);
export function animateHound(m, g, dt, t) {
  const k = Math.min(1, dt * 10), ko = g.state === 'ko';
  m.cycle += dt * (g.speed * 2.1 + 0.001);
  const s = g.speed > 0.1 ? Math.sin(m.cycle) : 0, run = g.speed > 4 ? 1 : 0;
  m.root.position.set(g.x, g.y, g.z); m.root.rotation.y = g.yaw;
  m.body.rotation.x = mix(m.body.rotation.x, ko ? -1.45 : g.wind > 0 ? -0.3 : g.rest > 0.5 ? 0.5 : run * 0.22, k);
  m.body.position.y = mix(m.body.position.y, ko ? 0.35 : 0.85 + Math.abs(s) * 0.05, k); m.body.rotation.z = s * 0.06;
  m.head.rotation.y = g.state === 'search' ? Math.sin(t * 4) * 0.7 : g.state === 'patrol' ? Math.sin(t * 0.9 + g.x) * 0.25 : 0;
  m.armL.rotation.x = mix(m.armL.rotation.x, ko ? 0 : -0.9, k);
  m.armR.rotation.x = mix(m.armR.rotation.x, g.wind > 0 ? -2.8 : g.rest > 0.5 ? 0.3 : run ? -1.8 + s * 0.3 : s * 0.5, Math.min(1, dt * 16));
  m.legL.rotation.x = ko ? -1.3 : s * (0.5 + run * 0.4); m.legR.rotation.x = ko ? -1.3 : -s * (0.5 + run * 0.4);
  m.fan.visible = m.beam.visible = !ko && g.stun <= 0;
  m.lampMat.opacity = g.alert ? 0.26 : 0.55;
  m.lampMat.color.lerp(g.alert ? ANGRY : g.state === 'patrol' ? CALM : WARY, k);
}

export function makeEgg() {
  const g = new THREE.Group();
  g.add(new Builder().add(S.ball, 0xc9fff2, [0, 0.45, 0], [0.3, 0.42, 0.3]).mesh(true, glow), new Builder().add(S.ring, GOLD, [0, 0.45, 0], [0.31, 0.31, 0.6], [Math.PI / 2, 0, 0]).add(S.taper, GOLD, [0, 0.06, 0], [0.24, 0.14, 0.24]).mesh());
  return g;
}
export const makeFuse = () => new Builder().add(S.box, 0x3d6a74, [0, 0.8, 0], [1.1, 1.5, 0.6]).add(S.box, GOLD, [0, 0.9, 0.31], [0.8, 0.9, 0.05]).add(S.cone, CORAL, [0, 0.92, 0.35], [0.24, 0.45, 0.04]).add(S.box, GOLD, [0, 0.9, -0.31], [0.8, 0.9, 0.05]).add(S.cone, CORAL, [0, 0.92, -0.35], [0.24, 0.45, 0.04]).add(S.tube, 0x2c4a50, [0.35, 1.7, 0], [0.06, 0.5, 0.06]).add(S.tube, 0x2c4a50, [-0.35, 1.7, 0], [0.06, 0.5, 0.06]).mesh();
export const makeFeather = () => new Builder().add(S.ball, TEAL, [0, 0.3, 0], [0.13, 0.36, 0.03], [0, 0, 0.2]).add(S.tube, WHITE, [0.03, 0.1, 0], [0.015, 0.6, 0.02], [0, 0, 0.2]).mesh();
export const coinGeo = () => new Builder().add(S.tube, GOLD, [0, 0.45, 0], [0.22, 0.06, 0.22], [Math.PI / 2, 0, 0]).add(S.tube, 0xffe08a, [0, 0.45, 0], [0.14, 0.08, 0.14], [Math.PI / 2, 0, 0]).geometry();
