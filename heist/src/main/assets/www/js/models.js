// Characters built from simple shapes, and their procedural animation.
import * as THREE from '../lib/three.module.min.js';
import { Builder, shapes as S, glow, inked } from './toon.js';

const joint = (parent, mesh, x, y, z) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
const INK = 0x1b2b38, WHITE = 0xf8f1e2, TEAL = 0x1fa39a, GOLD = 0xf2b632, CORAL = 0xf0664a, LEG = 0x5b6a72;

const PIVOT = 0.8; // somersaults turn about the waist
// Wren Pica, a magpie with a hooked umbrella.
export function makeThief() {
  const root = new THREE.Group(), flip = joint(root, new THREE.Group(), 0, PIVOT, 0), body = joint(flip, new THREE.Group(), 0, 0.62 - PIVOT, 0);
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
  // Swoosh left by a swing.
  const arc = new THREE.RingGeometry(0.75, 1.75, 20, 1, 0, 2.5).rotateX(-Math.PI / 2), ap = arc.attributes.position, ac = [];
  for (let i = 0; i < ap.count; i++) { const v = (Math.atan2(-ap.getZ(i), ap.getX(i)) / 2.5) ** 1.5 || 0; ac.push(v, v, v); }
  arc.setAttribute('color', new THREE.Float32BufferAttribute(ac, 3));
  const trail = joint(root, new THREE.Mesh(arc, new THREE.MeshBasicMaterial({ color: 0xfff0c8, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })), 0, 0.85, 0);
  trail.visible = false;
  return { root, flip, trail, body, head, tail, scarf, armL, armR, legL, legR, brolly, shut, open, sq: 1, sqv: 0, bank: 0, yaw: null, idle: 0 };
}

const mix = (a, b, k) => a + (b - a) * k;
export function animateThief(m, p, dt, t) {
  const k = Math.min(1, dt * (p.attackT > 0 || p.state === 'roll' ? 30 : 14)), sp = Math.hypot(p.vx, p.vz);
  const pose = { lean: 0, turn: 0, y: 0.62, headX: 0, headY: 0, tail: 0.25, aL: 0.15, aR: 0.15, zL: 0.25, zR: -0.25, lL: 0, lR: 0, br: 0.3 };
  let wallLean = 0;
  const cyc = (m.cycle = (m.cycle || 0) + dt * (p.sneak ? 7 : 2.4 + sp * 1.35)), s = Math.sin(cyc);
  const open = p.glide;
  if (p.state === 'move') {
    if (p.grounded) {
      m.idle = sp < 0.4 && p.attackT <= 0 ? m.idle + dt : 0;
      const fid = m.idle % 9;
      if (sp < 0.4 && !p.sneak && fid > 5 && fid < 7.5) Object.assign(pose, { lean: -0.05, aR: -1.35, zR: -0.3, br: t * 9 % 6.28, headX: -0.15, turn: 0.25, lL: -0.2 }); // twirls the umbrella
      else if (sp < 0.4) Object.assign(pose, { y: 0.62 + Math.sin(t * 2.4) * 0.012, headX: Math.sin(t * 0.8) * 0.06, lean: p.sneak ? 0.35 : 0 });
      else if (p.sneak) Object.assign(pose, { headY: Math.sin(t * 2.2) * 0.5, lean: 0.55, y: 0.52 + Math.abs(s) * 0.05, headX: -0.45, aL: -1.1 + s * 0.25, aR: -0.9 - s * 0.25, lL: -s * 0.75, lR: s * 0.75, tail: 0.5, br: 0.6 });
      else Object.assign(pose, { lean: 0.28, y: 0.6 + Math.abs(s) * 0.09, aL: s * 1.05, aR: -s * 0.8, lL: -s * 1.05, lR: s * 1.05, headX: -0.15, tail: 0.1, br: 0.9 });
    } else if (open) Object.assign(pose, { aR: -3.05, zR: 0.12, aL: 0.5, lL: 0.35 + Math.sin(t * 5) * 0.12, lR: 0.6, lean: 0.12, br: 1.5, tail: 0.4 });
    else if (p.vy > 0) Object.assign(pose, { lean: 0.15, aL: -2.3, aR: -1.6, lL: -1.1, lR: 0.5, tail: -0.5, br: 0.5 });
    else Object.assign(pose, { lean: 0.1, aL: -1.5, aR: -1.5, zL: 1.3, zR: -1.3, lL: -0.5, lR: 0.3, tail: 0.9 });
  } else if (p.state === 'spire') Object.assign(pose, { y: 0.42, lean: 0.5 + Math.sin(t * 2) * 0.05, headX: -0.4, aL: 0.3, zL: 1.2 + Math.sin(t * 3) * 0.1, zR: -1.2 + Math.sin(t * 3) * 0.1, lL: -1.3, lR: -1.1, tail: 0.3 });
  else if (p.state === 'wire' && Math.abs(p.walk || 0) > 6) Object.assign(pose, { turn: 0.9, y: 0.48, lean: 0.25, aL: -0.4, zL: 1.5, aR: -0.3, zR: -1.3, lL: -0.9, lR: 0.55, br: 0.2, tail: 0.1, headY: -0.7 });
  else if (p.state === 'wire') { const w = Math.abs(p.walk || 0) > 0.2 ? Math.sin(t * 9) : 0; Object.assign(pose, { turn: Math.sin(t * 2.5) * 0.08, aL: 0, aR: 0, zL: 1.45 + Math.sin(t * 3) * 0.12, zR: -1.45 + Math.sin(t * 3) * 0.12, lL: w * 0.6, lR: -w * 0.6, y: 0.6, br: 0 }); }
  else if (p.state === 'pipe') { const w = Math.sin(p.y * 4); Object.assign(pose, { aL: -2.5 + w * 0.5, aR: -2.5 - w * 0.5, lL: -0.9 - w * 0.5, lR: -0.9 + w * 0.5, headX: -0.4, zL: 0, zR: 0, br: 2.6 }); }
  else if (p.state === 'wallrun') { const side = Math.sign(p.wt[0] * p.wn[1] - p.wt[1] * p.wn[0]) || 1, w = Math.sin(t * 17); wallLean = -side * 0.55; Object.assign(pose, { lean: 0.3, lL: -w * 1.1, lR: w * 1.1, aL: w * 0.9, aR: -w * 0.7, zL: 0.6, zR: -0.6, y: 0.62 + Math.abs(w) * 0.06, br: 0.9, tail: 0.1 }); }
  else if (p.state === 'swing') Object.assign(pose, { lean: -p.ang * 0.9, aR: -3.1, aL: -2.8, zL: 0, zR: 0, lL: -0.5 - p.spin * 0.12, lR: -0.2 - p.spin * 0.12, br: -1.5, y: 0.75 });
  else if (p.state === 'roll') Object.assign(pose, { lean: 1.1, y: 0.5, headX: 0.9, aL: -1.7, aR: -1.7, lL: -2, lR: -2, tail: 1.2, br: 2.6 });
  else if (p.state === 'takedown') { const q = p.actT < 0.34; Object.assign(pose, q ? { lean: 0.75, aL: -1.5, aR: -2.2, lL: -0.8, lR: 0.3, br: 0.2, headX: -0.3 } : { lean: -0.1, y: 0.78, aL: -2.6, aR: -2.9, lL: 0.3, lR: -0.5, br: 1 }); }
  if (p.dashT > 0) Object.assign(pose, { lean: 1.25, aL: 0.9, aR: 0.8, lL: 0.6, lR: 0.3, tail: 0, headX: -0.8, br: 0.3 });
  if (p.dive) Object.assign(pose, { lean: 1.5, aR: -2.9, aL: -2.6, zL: 0.2, zR: -0.2, lL: 0.4, lR: 0.15, br: 0, tail: 0.3, headX: -0.9 });
  const atk = p.attackT > 0, q = atk ? 1 - p.attackT / p.swingLen : 0, e = 1 - (1 - Math.min(1, q * 1.5)) ** 3; // whips through, then settles
  if (atk) Object.assign(pose, p.combo === 1 ? { aR: mix(-1.9, -1.2, e), zR: mix(1.4, -1.5, e), turn: mix(0.95, -0.9, e), lean: 0.3, br: -0.1, aL: 0.5, zL: 0.9, lL: -0.7, lR: 0.5 }
    : p.combo === 2 ? { aR: mix(-1.3, -1.7, e), zR: mix(-1.5, 1.3, e), turn: mix(-0.95, 0.9, e), lean: 0.3, br: -0.1, aL: -0.6, zL: 1, lL: 0.5, lR: -0.7 }
    : { aR: mix(-3.3, -0.6, e), zR: 0, turn: 0, lean: mix(-0.25, 0.75, e), br: -0.1, aL: mix(-2.8, -0.4, e), lL: -0.9, lR: 0.7, y: mix(0.85, 0.5, e) });
  if (p.hp <= 0) Object.assign(pose, { lean: -1.5, y: 0.25, aL: -1.5, aR: -1.5 });
  const to = (o, a, v, r = k) => (o.rotation[a] = mix(o.rotation[a], v, r));
  // Springy squash and stretch: flattened by landings, drawn out by take-offs.
  if (p.landT > (m.land || 0)) m.sqv -= 9 * p.landT / 0.26;
  if (p.vy > 8 && !(m.vy > 8)) m.sqv += 5;
  m.land = p.landT; m.vy = p.vy;
  for (let n = 0; n < 2; n++) { m.sqv += ((1 - m.sq) * 320 - m.sqv * 15) * dt / 2; m.sq = Math.max(0.6, Math.min(1.35, m.sq + m.sqv * dt / 2)); }
  m.root.scale.set(1 / Math.sqrt(m.sq), m.sq, 1 / Math.sqrt(m.sq));
  // Somersault on double jumps, bounces and rolls; lean into turns.
  const spin = p.flipT > 0 && p.state === 'move' && !p.glide ? 1 - p.flipT / 0.5 : p.state === 'roll' ? 1 - p.rollT / 0.4 : atk && p.combo === 3 && !p.grounded ? q : 0;
  m.flip.rotation.x = spin > 0 ? spin * Math.PI * 2 : 0;
  const dy = m.yaw === null ? 0 : Math.atan2(Math.sin(p.yaw - m.yaw), Math.cos(p.yaw - m.yaw)); m.yaw = p.yaw;
  m.bank = mix(m.bank, p.grounded && sp > 4 ? Math.max(-0.4, Math.min(0.4, -dy / Math.max(dt, 0.004) * 0.05)) : p.state === 'wallrun' ? wallLean : p.state === 'wire' ? Math.sin(t * 2.7) * 0.1 : 0, Math.min(1, dt * 9)); m.flip.rotation.z = m.bank;
  m.trail.visible = atk && q < 0.75;
  if (m.trail.visible) { m.trail.material.opacity = 0.85 * (1 - q / 0.75); m.trail.rotation.set(p.combo === 3 ? 1.35 : 0.12, p.combo === 3 ? 0 : mix(-0.9, 0.9, e) * (p.combo === 1 ? -1 : 1) - 2.7, p.combo === 3 ? 1.57 : p.combo === 1 ? 0.15 : -0.2, 'YXZ'); m.trail.scale.set(p.combo === 2 ? -1 : 1, 1, 1); }
  m.body.position.y = mix(m.body.position.y, pose.y - PIVOT, k);
  to(m.body, 'x', pose.lean); to(m.body, 'y', pose.turn); to(m.head, 'x', pose.headX); to(m.head, 'y', pose.headY);
  to(m.armL, 'x', pose.aL); to(m.armL, 'z', pose.zL); to(m.armR, 'x', pose.aR); to(m.armR, 'z', pose.zR);
  to(m.legL, 'x', pose.lL - pose.lean); to(m.legR, 'x', pose.lR - pose.lean); to(m.tail, 'x', pose.tail); to(m.brolly, 'x', pose.br, Math.min(1, k * 1.5));
  m.scarf.rotation.x = mix(m.scarf.rotation.x, Math.min(0.2, -0.9 + sp * 0.1) + p.vy * -0.04 + Math.sin(t * 11) * 0.06, k); m.scarf.rotation.y = Math.sin(t * 6) * 0.15;
  m.open.visible = open; m.shut.visible = !open;
  m.root.position.set(p.x, p.y, p.z); m.root.rotation.y = p.yaw;
  m.root.visible = p.state !== 'hidden' && (p.hurtT <= 0 || p.hp <= 0 || Math.sin(t * 40) > -0.3);
}

// The Baron's hounds. Each type has its own build, coat and kit, with geometry shared between guards of a type.
const KIT = {
  hound: { coat: 0x8e3442, dark: 0x5d2230, fur: 0xc08a55, muzzle: 0xe0b683, ear: 0x7a4f2c, w: 1 },
  scout: { coat: 0x2f6f86, dark: 0x1f4a5c, fur: 0xb9b4ac, muzzle: 0xe8e3da, ear: 0x8a8580, w: 0.74 },
  brute: { coat: 0x4a4458, dark: 0x2e2a3a, fur: 0x8a6f5a, muzzle: 0x3b2f2a, ear: 0x4a382c, w: 1.22 },
  curator: { coat: 0x7a5a8c, dark: 0x54406a, fur: 0xd8c3a0, muzzle: 0xf4ead8, ear: 0x8f6f4c, w: 0.8 },
  baron: { coat: 0x4b2a5e, dark: 0x2f1a3e, fur: 0xa8794f, muzzle: 0xead2ae, ear: 0x5d3f29, w: 1.3 },
  slinger: { coat: 0x6f8a3f, dark: 0x465a26, fur: 0xf0e6d2, muzzle: 0xffffff, ear: 0x2f2a28, w: 0.92 },
};
const houndGeo = {};
function houndParts(type) {
  const { coat, dark, fur, muzzle, ear, w } = KIT[type], b = {};
  const body = new Builder().add(S.taper, coat, [0, 0.28, 0], [0.5 * w, 1, 0.42 * w]).add(S.taper, dark, [0, -0.3, 0], [0.53 * w, 0.3, 0.45 * w]).add(S.tube, 0x3a2a22, [0, -0.02, 0], [0.5 * w, 0.12, 0.43 * w])
    .add(S.low, GOLD, [0, 0.2, 0.4 * w], [0.05, 0.05, 0.04]).add(S.low, GOLD, [0, 0.42, 0.36 * w], [0.05, 0.05, 0.04]).add(S.box, GOLD, [0, -0.02, 0.43 * w], [0.16, 0.14, 0.05])
    .add(S.box, GOLD, [-0.43 * w, 0.68, 0], [0.3, 0.07, 0.32]).add(S.box, GOLD, [0.43 * w, 0.68, 0], [0.3, 0.07, 0.32]);
  if (type === 'brute') body.add(S.ball, 0x9aa7ad, [0, 0.33, 0.16], [0.52, 0.46, 0.42]).add(S.ball, 0x9aa7ad, [-0.6, 0.66, 0], [0.27, 0.22, 0.27]).add(S.ball, 0x9aa7ad, [0.6, 0.66, 0], [0.27, 0.22, 0.27]).add(S.low, GOLD, [0, 0.4, 0.56], [0.12, 0.12, 0.06]);
  if (type === 'slinger') body.add(S.box, 0x8a5a36, [0.42, -0.1, 0.08], [0.24, 0.4, 0.44]).add(S.box, 0x8a5a36, [0, 0.3, 0.02], [0.12, 1.15, 0.82], [0, 0, 0.75]).add(S.low, 0x9aa7ad, [0.42, 0.14, 0.1], [0.12, 0.1, 0.15]);
  if (type === 'scout') body.add(S.tube, 0xf0664a, [0, 0.76, 0], [0.27, 0.16, 0.26]).add(S.low, GOLD, [0, 0.6, 0.3], [0.07, 0.09, 0.07]);
  if (type === 'baron') body.add(S.ball, 0xf6ead2, [0, 0.3, 0.3], [0.36, 0.42, 0.3]).add(S.tube, 0xc43b4a, [0, 0.74, 0.1], [0.42, 0.16, 0.42]).add(S.box, 0xc43b4a, [0, 0.3, 0.58], [0.2, 0.75, 0.06], [-0.1, 0, 0]).add(S.ball, GOLD, [-0.66, 0.7, 0], [0.26, 0.14, 0.3]).add(S.ball, GOLD, [0.66, 0.7, 0], [0.26, 0.14, 0.3]).add(S.ball, 0xc9fff2, [0, 0.66, 0.5], [0.11, 0.15, 0.08]);
  if (type === 'curator') body.add(S.box, 0xf6ead2, [0.1, 0.25, 0.37], [0.3, 0.5, 0.05]).add(S.box, 0x8a5a36, [-0.5, -0.05, 0], [0.16, 0.5, 0.5]);
  b.body = body.geometry();
  const long = type === 'scout' ? 1.35 : 1, head = new Builder().add(S.ball, fur, [0, 0.2, 0], [0.3, 0.29, 0.29]).add(S.ball, muzzle, [0, 0.1, 0.26 * long], [type === 'brute' ? 0.25 : 0.17, 0.15, 0.2 * long]).add(S.low, 0x1a1414, [0, 0.19, 0.26 * long + 0.2 * long], [0.075, 0.055, 0.05])
    .add(S.ball, WHITE, [-0.11, 0.28, 0.24], [0.065, 0.06, 0.05]).add(S.ball, WHITE, [0.11, 0.28, 0.24], [0.065, 0.06, 0.05]).add(S.low, 0x1a1414, [-0.1, 0.27, 0.285], [0.027, 0.03, 0.02]).add(S.low, 0x1a1414, [0.1, 0.27, 0.285], [0.027, 0.03, 0.02]);
  for (const q of [-1, 1]) type === 'scout' ? head.add(S.cone, ear, [q * 0.22, 0.5, -0.08], [0.1, 0.36, 0.06], [-0.3, 0, -q * 0.35]) : head.add(S.ball, ear, [q * 0.3, 0.1, -0.02], [0.08, type === 'slinger' ? 0.32 : 0.24, 0.14], [0, 0, q * 0.25]);
  if (type === 'hound') head.add(S.taper, dark, [0, 0.53, -0.02], [0.28, 0.28, 0.28]).add(S.tube, GOLD, [0, 0.42, -0.02], [0.29, 0.05, 0.29]).add(S.box, 0x2a1a1c, [0, 0.4, 0.26], [0.34, 0.04, 0.2], [0.25, 0, 0]);
  if (type === 'baron') head.add(S.tube, 0x1b1424, [0, 0.46, -0.02], [0.44, 0.05, 0.44]).add(S.taper, 0x1b1424, [0, 0.76, -0.02], [0.3, 0.6, 0.3], [Math.PI, 0, 0]).add(S.tube, 0xc43b4a, [0, 0.53, -0.02], [0.27, 0.1, 0.27]).add(S.ring, GOLD, [0.12, 0.28, 0.3], [0.1, 0.1, 0.1]).add(S.ball, muzzle, [-0.17, 0, 0.24], [0.14, 0.19, 0.14]).add(S.ball, muzzle, [0.17, 0, 0.24], [0.14, 0.19, 0.14]).add(S.cone, WHITE, [-0.12, 0.08, 0.42], [0.035, 0.13, 0.035]).add(S.cone, WHITE, [0.12, 0.08, 0.42], [0.035, 0.13, 0.035]);
  if (type === 'curator') head.add(S.ring, GOLD, [-0.11, 0.28, 0.3], [0.09, 0.09, 0.1]).add(S.ring, GOLD, [0.11, 0.28, 0.3], [0.09, 0.09, 0.1]).add(S.tube, 0x54406a, [0, 0.45, 0], [0.33, 0.04, 0.33]).add(S.ball, 0x54406a, [0, 0.48, 0], [0.25, 0.17, 0.25]);
  if (type === 'scout') head.add(S.ball, dark, [0, 0.38, -0.02], [0.27, 0.14, 0.28]).add(S.box, dark, [0, 0.37, 0.27], [0.32, 0.04, 0.22], [0.15, 0, 0]);
  if (type === 'brute') head.add(S.ball, 0x9aa7ad, [0, 0.34, -0.03], [0.33, 0.24, 0.33]).add(S.cone, GOLD, [0, 0.66, -0.03], [0.08, 0.26, 0.08]).add(S.cone, WHITE, [-0.1, 0.05, 0.42], [0.03, 0.1, 0.03]).add(S.cone, WHITE, [0.1, 0.05, 0.42], [0.03, 0.1, 0.03]);
  if (type === 'slinger') head.add(S.tube, dark, [0, 0.43, 0], [0.44, 0.04, 0.44]).add(S.taper, coat, [0, 0.53, 0], [0.25, 0.2, 0.25]).add(S.cone, CORAL, [0.2, 0.66, -0.05], [0.04, 0.3, 0.04], [0, 0, -0.4]);
  b.head = head.geometry();
  const arm = () => new Builder().add(S.ball, coat, [0, -0.24, 0], [0.13 * w, 0.33, 0.14 * w]).add(S.ball, WHITE, [0, -0.55, 0], [0.12, 0.12, 0.12]);
  b.armL = arm().add(S.box, 0x2c4a50, [0, -0.72, 0.08], [0.2, 0.26, 0.2]).add(S.box, 0xffe9b0, [0, -0.72, 0.19], [0.13, 0.17, 0.02]).add(S.cone, GOLD, [0, -0.55, 0.08], [0.15, 0.12, 0.15]).geometry();
  const R = arm();
  if (type === 'brute') R.add(S.tube, 0x6b4a34, [0, -0.58, 0.45], [0.05, 1.1, 0.05], [Math.PI / 2, 0, 0]).add(S.box, 0x9aa7ad, [0, -0.58, 1], [0.34, 0.34, 0.5]);
  else if (type === 'baron') R.add(S.tube, 0x3a2a22, [0, -0.58, 0.5], [0.05, 1.3, 0.05], [Math.PI / 2, 0, 0]).add(S.ball, GOLD, [0, -0.58, 1.2], [0.26, 0.26, 0.26]).add(S.ring, GOLD, [0, -0.58, 0.95], [0.16, 0.16, 0.5]);
  else if (type === 'curator') R.add(S.tube, 0x8a5a36, [0, -0.85, 0.1], [0.03, 0.8, 0.03]);
  else if (type === 'slinger') R.add(S.low, 0x9aa7ad, [0, -0.66, 0.06], [0.13, 0.12, 0.13]); else R.add(S.tube, 0x3a2a22, [0, -0.58, 0.3], [0.05, 0.8, 0.05], [Math.PI / 2, 0, 0]);
  b.armR = R.geometry();
  b.leg = new Builder().add(S.tube, 0x33475a, [0, -0.15, 0], [0.13 * w, 0.34, 0.13 * w]).add(S.ball, 0x1f1714, [0, -0.36, 0.06], [0.15 * w, 0.11, 0.23]).geometry();
  return b;
}
const starGeo = new THREE.OctahedronGeometry(0.09, 0), starMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, fog: false });
export function makeHound(range, type = 'hound', size = 1) {
  const g = (houndGeo[type] ||= houndParts(type)), w = KIT[type].w, root = new THREE.Group(), fig = joint(root, new THREE.Group(), 0, 0, 0), body = joint(fig, inked(g.body), 0, 0.85, 0);
  fig.scale.setScalar(size);
  const rig = { root, fig, size, body, head: joint(body, inked(g.head), 0, 0.78, 0.03), armL: joint(body, inked(g.armL), 0.52 * w, 0.62, 0), armR: joint(body, inked(g.armR), -0.52 * w, 0.62, 0), legL: joint(fig, inked(g.leg), 0.2 * w, 0.44, 0), legR: joint(fig, inked(g.leg), -0.2 * w, 0.44, 0), sq: 1, sqv: 0 };
  rig.stars = joint(root, new THREE.Group(), 0, 1, 0); for (let k = 0; k < 4; k++) joint(rig.stars, new THREE.Mesh(starGeo, starMat), Math.cos(k * 1.57) * 0.45, 0, Math.sin(k * 1.57) * 0.45);
  // Lantern light: a fan on the floor showing how far the guard can see someone in good light, plus a soft beam.
  const fan = new THREE.CircleGeometry(range, 20, Math.PI / 2 - 0.62, 1.24).rotateX(-Math.PI / 2).rotateY(Math.PI);
  const fade = []; const a = fan.attributes.position;
  for (let i = 0; i < a.count; i++) { const v = (1 - Math.hypot(a.getX(i), a.getZ(i)) / range) * 0.9 + 0.12; fade.push(v, v, v); }
  fan.setAttribute('color', new THREE.Float32BufferAttribute(fade, 3));
  rig.lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffc85a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  rig.fan = joint(root, new THREE.Mesh(fan, rig.lampMat), 0, 0.09, 0);
  const len = range * 0.55, beam = new THREE.ConeGeometry(len * 0.5, len, 14, 1, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2 + 0.16);
  const bc = []; const bp = beam.attributes.position; for (let i = 0; i < bp.count; i++) { const v = Math.max(0, 0.45 - bp.getZ(i) / len * 0.45); bc.push(v, v, v); }
  beam.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  rig.beam = joint(root, new THREE.Mesh(beam, rig.lampMat), 0.5, 0.85, 0.3);
  rig.cycle = Math.random() * 6; rig.inks = []; fig.traverse((o) => { if (o.isMesh && o.parent.isMesh) rig.inks.push(o); });
  return rig;
}
const CALM = new THREE.Color(0xffc85a), WARY = new THREE.Color(0xff9a3c), ANGRY = new THREE.Color(0xff3b30);
export function animateHound(m, g, dt, t) {
  const k = Math.min(1, dt * 11), ko = g.state === 'ko', dizzy = g.stun > 0.45, run = g.speed > 3.2 ? 1 : 0;
  m.cycle += dt * (g.speed * (run ? 1.75 : 2.3));
  const s = g.speed > 0.1 ? Math.sin(m.cycle) : 0, brisk = Math.min(1, dt * 20);
  m.root.position.set(g.x, g.y, g.z); m.root.rotation.y = g.yaw;
  if (g.hitT > 0.25 && !(m.hit > 0.25)) m.sqv = -7;
  if (g.startle > 0.2 && !(m.startle > 0.2)) { m.sqv = 6; m.hop = 1; }
  m.hit = g.hitT; m.startle = g.startle; m.hop = Math.max(0, (m.hop || 0) - dt * 3.2);
  m.sqv += ((1 - m.sq) * 260 - m.sqv * 13) * dt; m.sq = Math.max(0.65, Math.min(1.3, m.sq + m.sqv * dt));
  m.fig.scale.set(m.size / Math.sqrt(m.sq), m.size * m.sq, m.size / Math.sqrt(m.sq)); m.fig.position.y = Math.sin(m.hop * Math.PI) * 0.35;
  // Wind-up coils back, the swing whips forward, and a miss leaves them overbalanced.
  const wind = g.wind > 0, swung = g.rest > 0.45 && g.alert && !wind;
  let lean = run * 0.28, twist = s * 0.12, armR = run ? -1.2 + s * 0.6 : s * 0.55, armRz = 0, armL = -0.9 + (run ? -s * 0.3 : 0), y = 0.85 + Math.abs(s) * (run ? 0.1 : 0.05);
  if (wind) { lean = -0.35; twist = g.throwing ? 0.9 : 0.7; armR = g.throwing ? -2.4 : -3; armRz = -0.4; y = 0.78; }
  else if (swung) { lean = 0.65; twist = -0.7; armR = 0.1; y = 0.74; }
  if (g.blockT > 0) { lean = -0.1; armR = -1.6; armRz = 0.9; armL = -1.7; }
  if (dizzy) { lean = Math.sin(t * 5) * 0.16; twist = Math.cos(t * 4) * 0.3; armR = 0.3; armL = 0.2; }
  if (g.hitT > 0) { lean = -0.55; twist = 0.5; armR = 0.9; armL = 0.7; }
  if (ko) { lean = -1.5; twist = 0.15; armR = -2.6; armL = -2.4; y = 0.34; }
  if (g.state === 'tend') lean = 0.35;
  m.body.rotation.x = mix(m.body.rotation.x, lean, swung ? brisk : k); m.body.rotation.y = mix(m.body.rotation.y, twist, swung ? 1 : k); m.body.position.y = mix(m.body.position.y, y, k); m.body.rotation.z = mix(m.body.rotation.z, dizzy ? Math.sin(t * 3.4) * 0.2 : s * 0.06, k);
  const look = g.state === 'search' ? Math.sin(t * 4) * 0.8 : g.state === 'patrol' ? (g.pause > 0 ? Math.sin(t * 2.2) * 0.55 : Math.sin(t * 0.9 + g.def.pts[0][0]) * 0.22) : 0;
  m.head.rotation.y = mix(m.head.rotation.y, look - twist * 0.7, k); m.head.rotation.x = mix(m.head.rotation.x, run ? -0.25 : ko ? 0.3 : g.state === 'search' ? 0.2 : Math.sin(m.cycle * 2) * 0.05, k);
  m.armL.rotation.x = mix(m.armL.rotation.x, armL, k); m.armR.rotation.x = mix(m.armR.rotation.x, armR, swung ? brisk : k); m.armR.rotation.z = mix(m.armR.rotation.z, armRz, k);
  const stride = 0.55 + run * 0.5; m.legL.rotation.x = mix(m.legL.rotation.x, ko ? -1.4 : wind ? -0.4 : s * stride, brisk); m.legR.rotation.x = mix(m.legR.rotation.x, ko ? -1.2 : wind ? 0.5 : -s * stride, brisk);
  m.fan.visible = m.beam.visible = !ko && g.stun <= 0;
  m.stars.visible = (ko && g.timer > 12) || dizzy; if (m.stars.visible) { m.stars.rotation.y = t * 5; m.stars.position.set(ko ? 0 : 0, ko ? 0.75 : 2.15 * m.size, ko ? -1.15 * m.size : 0); }
  m.lampMat.opacity = g.alert ? 0.26 : 0.55;
  m.lampMat.color.lerp(g.alert ? ANGRY : g.state === 'patrol' ? CALM : WARY, k);
}

// A sweeping security lamp and the patch of floor it watches.
export function makeEye(e, floor) {
  const root = new THREE.Group(), head = joint(root, new Builder().add(S.ball, 0x2c4a50, [0, 0, 0], [0.34, 0.34, 0.34]).add(S.tube, GOLD, [0, 0, 0.28], [0.22, 0.26, 0.22], [Math.PI / 2, 0, 0]).add(S.box, 0x2c4a50, [0, 0.36, 0], [0.16, 0.3, 0.16]).mesh(), e.x, e.y, e.z);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x9ff0ff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const lens = joint(head, new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9ff0ff })), 0, 0, 0.36);
  const geo = new THREE.CircleGeometry(e.range, 16, Math.PI / 2 - e.half, e.half * 2).rotateX(-Math.PI / 2).rotateY(Math.PI), a = geo.attributes.position, c = [];
  for (let i = 0; i < a.count; i++) { const v = i ? 0.55 : 0.2; c.push(v, v, v); } geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const fan = joint(root, new THREE.Mesh(geo, mat), e.x, floor + 0.07, e.z);
  // A thin sheet of light from the lens to the far edge of the patch.
  const w = Math.sin(e.half) * e.range, sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -w, floor - e.y, e.range, w, floor - e.y, e.range], 3)); sheet.setAttribute('color', new THREE.Float32BufferAttribute([0.9, 0.9, 0.9, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12], 3));
  const beam = joint(root, new THREE.Mesh(sheet, mat), e.x, e.y, e.z);
  return { root, head, fan, beam, mat, lens };
}
const COOL = new THREE.Color(0x9ff0ff);
export function animateEye(m, e) {
  m.head.rotation.set(0.35, e.yaw, 0, 'YXZ'); m.fan.rotation.y = m.beam.rotation.y = e.yaw; m.fan.visible = m.beam.visible = !e.blind;
  m.mat.color.copy(COOL).lerp(ANGRY, e.hot > 0 ? 1 : Math.min(1, e.detect)); m.lens.material.color.copy(e.blind ? INKY : m.mat.color);
}
const INKY = new THREE.Color(0x24363c);
export const makeBomb = () => new Builder().add(S.ball, 0x1b1424, [0, 0, 0], [0.32, 0.32, 0.32]).add(S.tube, GOLD, [0, 0.32, 0], [0.1, 0.12, 0.1]).add(S.low, CORAL, [0, 0.45, 0], [0.09, 0.12, 0.09]).mesh();
export const makeFlare = () => { const g = new THREE.Group(); g.add(new Builder().add(S.ring, GOLD, [0, 1.3, 0], [1.25, 1.25, 1.3]).mesh(true, glow), new Builder().add(S.ring, CORAL, [0, 1.3, 0], [0.85, 0.85, 1]).mesh(false, glow)); return g; };

export function makeEgg() {
  const g = new THREE.Group();
  g.add(new Builder().add(S.ball, 0xc9fff2, [0, 0.45, 0], [0.3, 0.42, 0.3]).mesh(true, glow), new Builder().add(S.ring, GOLD, [0, 0.45, 0], [0.31, 0.31, 0.6], [Math.PI / 2, 0, 0]).add(S.taper, GOLD, [0, 0.06, 0], [0.24, 0.14, 0.24]).mesh());
  return g;
}
export const makeFuse = () => new Builder().add(S.box, 0x3d6a74, [0, 0.8, 0], [1.1, 1.5, 0.6]).add(S.box, GOLD, [0, 0.9, 0.31], [0.8, 0.9, 0.05]).add(S.cone, CORAL, [0, 0.92, 0.35], [0.24, 0.45, 0.04]).add(S.box, GOLD, [0, 0.9, -0.31], [0.8, 0.9, 0.05]).add(S.cone, CORAL, [0, 0.92, -0.35], [0.24, 0.45, 0.04]).add(S.tube, 0x2c4a50, [0.35, 1.7, 0], [0.06, 0.5, 0.06]).add(S.tube, 0x2c4a50, [-0.35, 1.7, 0], [0.06, 0.5, 0.06]).mesh();
export const makeFeather = () => new Builder().add(S.ball, TEAL, [0, 0.3, 0], [0.13, 0.36, 0.03], [0, 0, 0.2]).add(S.tube, WHITE, [0.03, 0.1, 0], [0.015, 0.6, 0.02], [0, 0, 0.2]).mesh();
export const coinGeo = () => new Builder().add(S.tube, GOLD, [0, 0.45, 0], [0.22, 0.06, 0.22], [Math.PI / 2, 0, 0]).add(S.tube, 0xffe08a, [0, 0.45, 0], [0.14, 0.08, 0.14], [Math.PI / 2, 0, 0]).geometry();

export const makePebble = () => new Builder().add(S.low, 0xb9c2c4, [0, 0, 0], [0.13, 0.11, 0.13]).mesh();
