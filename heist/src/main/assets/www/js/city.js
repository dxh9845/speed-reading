// Turns level data into the dusk-lit city you see.
import * as THREE from '../lib/three.module.min.js';
import { Builder, shapes as S, toon, glow, radial, inked } from './toon.js';
import { wireAt } from './player.js';

const WALLS = [0xa8604e, 0x3f7273, 0xb98a55, 0x7c4658, 0x5f7f6c, 0xc27a5a];
const ROOFS = [0x35505a, 0x6b3b42, 0x3d4a5c, 0x50404f];
const LIT = [0xffd27a, 0xffb95c, 0xffe3a1], INK = 0x14262b;
export const FOG = 0x2d5a66;

export function buildCity(level, scene) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const solid = new Builder(), lights = new Builder(), lines = [];
  const deep = new THREE.Color(0x1d3b46);
  const grime = (y, c) => c.lerp(deep, 0.55 * (1 - Math.min(1, Math.max(0, y / 10)))); // streets sink into teal shadow
  const box = (b, color, tint) => solid.add(S.box, color, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2], [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0], [0, 0, 0], tint);
  const line = (...p) => lines.push(...p);
  const edges = ({ x0, y0, z0, x1, y1, z1 }) => {
    for (const y of [y0, y1]) { line(x0, y, z0, x1, y, z0); line(x1, y, z0, x1, y, z1); line(x1, y, z1, x0, y, z1); line(x0, y, z1, x0, y, z0); }
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) line(x, y0, z, x, y1, z);
  };
  const facade = (b, wall, { step = 3, lit = 0.34 } = {}) => {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2;
    const trim = new THREE.Color(wall).lerp(new THREE.Color(0xf6ead2), 0.45).getHex();
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const half = nx ? hz : hx, k = Math.floor((half * 2 - 1) / 3);
      for (let y = b.y0 + 2; y < b.y1 - 1.3; y += step) for (let q = 0; q < k; q++) {
        const o = (q - (k - 1) / 2) * 3, x = cx + (nx ? nx * (hx + 0.03) : o), z = cz + (nz ? nz * (hz + 0.03) : o);
        if (level.pipes.some((p) => p.nx === nx && p.nz === nz && Math.hypot(p.x - x, p.z - z) < 1.2)) continue;
        const on = rnd() < lit, fx = nx * 0.03, fz = nz * 0.03;
        solid.quad(x, y, z, nx, nz, 1.5, 2, trim);
        (on ? lights : solid).quad(x + fx, y, z + fz, nx, nz, 1.16, 1.66, on ? pick(LIT) : 0x1c3a47);
        solid.quad(x + fx * 2, y, z + fz * 2, nx, nz, 0.09, 1.7, trim); solid.quad(x + fx * 2, y + 0.2, z + fz * 2, nx, nz, 1.2, 0.09, trim);
        solid.add(S.box, trim, [x + nx * 0.1, y - 1.05, z + nz * 0.1], nx ? [0.3, 0.14, 1.8] : [1.8, 0.14, 0.3]);
      }
    }
  };

  // Ground: cobbles with kerbed pavements round each block.
  solid.quad(0, 0.005, 0, 0, 0, 180, 180, 0x35565c);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const plaza = (i === 0 && j === 0), x = i * 24, z = j * 24;
    solid.quad(x, 0.02, z, 0, 0, plaza ? 22 : 18.6, plaza ? 22 : 18.6, plaza ? 0x8a7560 : 0x54747a);
    edges({ x0: x - 9.3, x1: x + 9.3, z0: z - 9.3, z1: z + 9.3, y0: 0.03, y1: 0.03 });
  }
  for (const r of [4, 6.5, 9]) for (let a = 0; a < 40; a++) { const t = (a / 40) * 6.283, u = ((a + 1) / 40) * 6.283; line(Math.cos(t) * r, 0.04, Math.sin(t) * r, Math.cos(u) * r, 0.04, Math.sin(u) * r); }
  for (let k = -60; k <= 60; k += 3) for (const s of [-60, -36, -12, 12, 36, 60]) { line(s - 2.4, 0.03, k, s + 2.4, 0.03, k); line(k, 0.03, s - 2.4, k, 0.03, s + 2.4); }

  const COLORS = { chimney: 0x8d4b40, hut: 0x49646c, museum: 0xd9c19a, mroof: 0x3c6a68, plinth: 0xb7a585, statue: 0x4c8f86, crate: 0x9a6a3c, case: 0x6d3f4b, tower: 0xc98d5e };
  let n = 0;
  for (const b of level.boxes) {
    if (b.kind === 'ground' || b.tag) continue;
    if (b.kind === 'building' || b.kind === 'rim') {
      const wall = WALLS[n++ % WALLS.length], roof = pick(ROOFS);
      box(b, wall, grime); facade(b, wall, b.kind === 'rim' ? { step: 4, lit: 0.2 } : {});
      box({ x0: b.x0 - 0.22, x1: b.x1 + 0.22, z0: b.z0 - 0.22, z1: b.z1 + 0.22, y0: b.y1 - 0.45, y1: b.y1 - 0.01 }, new THREE.Color(wall).lerp(new THREE.Color(0xf6ead2), 0.35).getHex());
      solid.quad((b.x0 + b.x1) / 2, b.y1 + 0.005, (b.z0 + b.z1) / 2, 0, 0, b.x1 - b.x0, b.z1 - b.z0, roof);
      if (b.kind === 'building') {
        for (let k = b.z0 + 2; k < b.z1; k += 2) line(b.x0, b.y1 + 0.02, k, b.x1, b.y1 + 0.02, k);
        // A striped awning over each south-facing shopfront.
        const cx = (b.x0 + b.x1) / 2, stripe = pick([0xf0664a, 0xf2b632, 0x2b8a8c]);
        for (let q = -3; q <= 3; q++) solid.add(S.box, q & 1 ? 0xf6ead2 : stripe, [cx - 1 + q * 0.7, 3.4, b.z1 + 0.6], [0.7, 0.08, 1.4], [0.45, 0, 0]);
        lights.quad(cx - 1, 1.7, b.z1 + 0.07, 0, 1, 4.4, 2.2, 0xffc26a);
      } else continue;
    } else {
      box(b, COLORS[b.kind] ?? 0x888888, b.kind === 'museum' ? (y, c) => c.lerp(deep, 0.35 * (1 - Math.min(1, y / 8))) : undefined);
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (b.kind === 'chimney') { solid.add(S.box, 0xd08a63, [cx, b.y1 - 0.12, cz], [1.7, 0.24, 1.7]); for (const s of [-0.35, 0.35]) solid.add(S.taper, 0xc2694a, [cx + s, b.y1 + 0.25, cz], [0.22, 0.5, 0.22]); }
      if (b.kind === 'hut') lights.quad(cx, b.y0 + 1, b.z1 + 0.02, 0, 1, 0.9, 1.7, 0xffb95c);
      if (b.kind === 'case') { solid.add(S.box, 0xf2b632, [cx, b.y1 - 0.06, cz], [1.95, 0.12, 1.95]); lights.add(S.low, pick([0x7ff0d8, 0xff8f7a, 0xffe08a]), [cx, b.y1 + 0.25, cz], [0.22, 0.22, 0.22]); }
      if (b.kind === 'crate') for (const y of [0.25, 1.05]) solid.add(S.box, 0x6e4526, [cx, y, cz], [b.x1 - b.x0 + 0.08, 0.14, b.z1 - b.z0 + 0.08]);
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

  for (const p of level.pipes) {
    const x = p.x + p.nx * 0.14, z = p.z + p.nz * 0.14;
    solid.add(S.tube, 0xe0a04a, [x, (p.y0 + p.y1) / 2, z], [0.12, p.y1 - p.y0 + 0.5, 0.12]);
    for (let y = p.y0 + 1; y < p.y1; y += 2) solid.add(S.box, 0x8c5a2b, [x, y, z], [0.36, 0.16, 0.36]);
  }
  for (const s of level.spires) {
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

  // Corner street lamps with pools of light.
  const poolTex = radial([[0, 'rgba(255,196,110,.75)'], [0.5, 'rgba(255,170,90,.25)'], [1, 'rgba(255,160,80,0)']]);
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), 32);
  const halo = [], m4 = new THREE.Matrix4(); let lamp = 0;
  for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) for (const s of [0, 1]) {
    const x = i * 24 + (s ? 15 : 9), z = j * 24 + (s ? 15 : 9);
    solid.add(S.tube, 0x223c42, [x, 1.9, z], [0.09, 3.8, 0.09]).add(S.cone, 0x223c42, [x, 4.35, z], [0.42, 0.35, 0.42]);
    lights.add(S.low, 0xffdf9a, [x, 3.95, z], [0.27, 0.32, 0.27]);
    pool.setMatrixAt(lamp++, m4.makeTranslation(x, 0.06, z)); halo.push(x, 3.95, z);
  }
  scene.add(pool);
  scene.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(halo, 3)),
    new THREE.PointsMaterial({ map: poolTex, size: 4.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));

  scene.add(new THREE.Mesh(solid.geometry(), toon), new THREE.Mesh(lights.geometry(), glow));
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

  // Mint glints mark everything that can be climbed, as the player's "thief sense".
  const gp = [];
  for (const s of level.spires) gp.push(s.x, s.y + 0.15, s.z);
  for (const h of level.hooks) gp.push(h.x, h.y, h.z);
  for (const w of level.wires) for (const t of [0.04, 0.35, 0.65, 0.96]) { const q = wireAt(w, t); gp.push(q.x, q.y + 0.1, q.z); }
  for (const p of level.pipes) for (let y = p.y0 + 1.2; y < p.y1; y += 2.6) gp.push(p.x + p.nx * 0.4, y, p.z + p.nz * 0.4);
  const star = document.createElement('canvas'); star.width = star.height = 64;
  const c = star.getContext('2d'); c.fillStyle = '#5ff5cf'; c.beginPath();
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, r = k % 2 ? 6 : 31; c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } c.fill();
  const gm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, map: { value: new THREE.CanvasTexture(star) }, px: { value: 400 } },
    vertexShader: 'uniform float t,px;varying float a;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;float s=.5+.5*sin(t*3.+position.x*2.1+position.z*1.3+position.y);a=s*smoothstep(42.,14.,-v.z);gl_PointSize=px*(.35+.5*s)/-v.z;}',
    fragmentShader: 'uniform sampler2D map;varying float a;void main(){vec4 c=texture2D(map,gl_PointCoord);gl_FragColor=vec4(c.rgb/max(c.a,.01),c.a*a);}',
  });
  const glints = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)), gm);
  glints.frustumCulled = false; scene.add(glints);
  return { skylight, grid, door, glints: gm.uniforms };
}

export const MOON = new THREE.Vector3(-0.42, 0.36, -0.83).normalize();
function buildSky(scene, rnd) {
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
  // Cut-paper skyline beyond the city.
  const far = new Builder();
  for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 60; k++) {
    const a = (k / 60) * 6.283 + ring, r = 190 - ring * 30, h = 26 + rnd() * 22 - ring * 8, w = 14 + rnd() * 10, x = Math.sin(a) * r, z = Math.cos(a) * r;
    far.quad(x, h / 2, z, -Math.sin(a), -Math.cos(a), w, h, ring ? 0x24505c : 0x49606a);
    for (let q = 0; q < 4; q++) far.quad(x * 0.99, 8 + rnd() * (h - 12), z * 0.99, -Math.sin(a), -Math.cos(a), 0.8, 1.2, 0xffc978);
  }
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  const sil = new THREE.Mesh(far.geometry(), mat); sil.renderOrder = -1;
  scene.add(sky, sil); scene.userData.sky = sky;
}
