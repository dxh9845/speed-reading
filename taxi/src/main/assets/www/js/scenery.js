// Turns a town into a handful of merged meshes (one draw call each).
import * as T from '../vendor/three.min.js';
import { WALK, baseHeight, beside, landAt, roadEdge, rng } from './citymap.js';

/** Collects coloured primitives and bakes them into one geometry. */
export class Builder {
  /** `low` builds coarser round shapes, for small or distant things. */
  constructor(low = false) { this.low = low; this.p = []; this.n = []; this.c = []; this.u = []; }
  add(geo, m, color) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position, Q = g.attributes.normal, U = g.attributes.uv;
    const v = new T.Vector3(), nm = new T.Matrix3().getNormalMatrix(m), c = new T.Color(color);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(Q, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(c.r, c.g, c.b); this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    return this;
  }
  put(geo, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
    const m = new T.Matrix4().compose(new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
    return this.add(geo, m, color);
  }
  box(x, y, z, w, h, d, color, ry = 0, rx = 0, rz = 0) { return this.put(BOX, x, y, z, w, h, d, color, rx, ry, rz); }
  cyl(x, y, z, r, h, color, r2 = r, seg = 10, rx = 0, ry = 0, rz = 0) {
    return this.put(new T.CylinderGeometry(r2, r, h, this.low ? Math.min(seg, 6) : seg), x, y, z, 1, 1, 1, color, rx, ry, rz);
  }
  ball(x, y, z, r, color, sy = 1, detail = 1) { return this.put(new T.IcosahedronGeometry(1, this.low ? 0 : detail), x, y, z, r, r * sy, r, color); }
  tri(a, b, c, color) {
    const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize(), k = new T.Color(color);
    for (const v of [a, b, c]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); this.u.push(0, 0); }
  }
  quad(a, b, c, d, color, uv) {
    const e1 = new T.Vector3().subVectors(b, a), e2 = new T.Vector3().subVectors(d, a);
    const n = e1.cross(e2).normalize(), k = new T.Color(color), q = [a, b, c, a, c, d], w = [0, 1, 2, 0, 2, 3];
    q.forEach((v, i) => {
      this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b);
      this.u.push(uv ? uv[w[i]][0] : 0, uv ? uv[w[i]][1] : 0);
    });
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(this.u), 2));
    return g;
  }
}
const TENT = new T.ConeGeometry(1, 1, 4);
const BOX = new T.BoxGeometry(1, 1, 1);
const V = (x, y, z) => new T.Vector3(x, y, z);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Land, clipped to the coast, tucked just under the roads. */
function ground(city, theme) {
  const b = new Builder(), { n, G, E, land, edge, height, def } = city, base = {}, R = rng(2);
  for (const k in theme.ground) base[k] = new T.Color(theme.ground[k]);
  const c = new T.Color(), at = o => { const x = o % n * G - E, z = Math.floor(o / n) * G - E; return { x, z, v: land[o], y: (height[o] + baseHeight(x, z)) / 2 - (edge[o] < WALK + 0.6 || city.path[o] ? 0.95 : 0) }; };
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const o = j * n + i, q = [at(o), at(o + n), at(o + n + 1), at(o + 1)]; if (q.every(p => p.v <= 0)) continue;
    const poly = clip(q); if (poly.length < 3) continue;
    const x = q[0].x + G / 2, z = q[0].z + G / 2;
    c.copy(base[def.district(x, z)]); if (land[o] < 13) c.lerp(base.shore, 1 - Math.max(0, land[o]) / 13);
    if (def.crater && Math.hypot(x - def.crater[0], z - def.crater[1]) < def.crater[2]) c.set('#5a3f4a');
    c.multiplyScalar(0.96 + R() * 0.08);
    for (let k = 1; k + 1 < poly.length; k++) b.tri(poly[0], poly[k], poly[k + 1], c);
  }
  return b.geometry();
}
/** Keeps the part of a cell where v > 0; the points where v = 0 are flagged. */
function clip(q) {
  const out = [];
  q.forEach((a, k) => { const b = q[(k + 1) % q.length]; if (a.v > 0) out.push(V(a.x, a.y, a.z)); if (a.v > 0 !== b.v > 0) { const t = a.v / (a.v - b.v), p = V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); p.rim = true; out.push(p); } });
  return out;
}

const SURFACE = { avenue: '#443c5e', street: '#4a4263', lane: '#6a5a72', dirt: '#a3764f' };
/** Asphalt, pavements and paint, as three stacked layers. */
function roads(city) {
  const walk = new Builder(), tar = new Builder(), paint = new Builder();
  const at = (e, s, off, up) => { const p = beside(e, s, off); return V(p.x, baseHeight(p.x, p.z) + up, p.z); };
  const strip = (b, e, s0, s1, o0, o1, up, color) => b.quad(at(e, s0, o0, up), at(e, s0, o1, up), at(e, s1, o1, up), at(e, s1, o0, up), color);
  for (const e of city.edges) {
    const n = e.pts.length - 1, w = e.w, d = e.step, tarmac = SURFACE[e.kind], path = e.kind === 'dirt' ? '#8f8a5c' : '#c9aeb0';
    for (let k = 0; k < n; k++) {
      const s = k * d;
      for (const [a, b] of [[-w, -w / 2], [-w / 2, 0], [0, w / 2], [w / 2, w]]) strip(tar, e, s, s + d, a, b, 0.05, tarmac);
      for (const g of [-1, 1]) { const m = beside(e, s + d / 2, g * (w + 1)); if (roadEdge(city, m.x, m.z) < -0.8) continue; strip(walk, e, s, s + d, g > 0 ? w - 0.1 : -w - WALK, g > 0 ? w + WALK : -w + 0.1, 0.02, path); }
    }
    const from = e.cutA + 3, to = e.len - e.cutB - 3;
    if (e.kind === 'street') for (let s = from; s + 3 < to; s += 6) strip(paint, e, s, s + 3, -0.17, 0.17, 0.09, '#ffd9a0');
    if (e.kind === 'avenue') for (let s = from; s + d < to; s += d) for (const o of [-0.35, 0.35]) strip(paint, e, s, s + d, o - 0.12, o + 0.12, 0.09, '#ffd9a0');
    if (e.kind !== 'dirt') for (const [cut, v] of [[e.cutA, e.a], [e.len - e.cutB, e.b]]) if (city.nodes[v].ends.length > 2) { const s = v === e.a ? cut - 0.6 : cut - 2; for (let o = -w + 1; o < w - 0.6; o += 2) strip(paint, e, s, s + 2.6, o, o + 1, 0.09, '#e9d5d8'); }
  }
  for (const c of city.shortcuts) for (let u = -c.len / 2; u < c.len / 2 - 0.1; u += 3) {
    const e = Math.min(c.len / 2, u + 3), q = (k, v) => { const x = c.x + c.dx * k - c.dz * v, z = c.z + c.dz * k + c.dx * v; return V(x, baseHeight(x, z) + 0.01, z); };
    for (const [a, b] of [[-4, 0], [0, 4]]) walk.quad(q(u, a), q(u, b), q(e, b), q(e, a), '#b98a62');
  }
  for (const n of city.nodes) if (n.ends.length) {   // round off each junction
    const color = SURFACE[n.ends.reduce((a, q) => (q.e.w > a.e.w ? q : a)).e.kind];
    for (const [b, r, up, col] of [[tar, n.r, 0.05, color], [walk, n.r + WALK, 0.02, '#c9aeb0']]) for (let i = 0; i < 20; i++) {
      const p = (k, f) => { const x = n.x + Math.sin(k / 10 * Math.PI) * r * f, z = n.z + Math.cos(k / 10 * Math.PI) * r * f; return V(x, baseHeight(x, z) + up, z); };
      b.tri(p(i, 0), p(i, 0.5), p(i + 1, 0.5), col); b.quad(p(i, 0.5), p(i, 1), p(i + 1, 1), p(i + 1, 0.5), col);
    }
  }
  return [walk, tar, paint].map(b => b.geometry());
}

/** A low wall wherever you could otherwise fall in: coast, canals and bridges. */
function walls(city, extra, glow) {
  const { n, G, E, drive } = city, at = o => { const x = o % n * G - E, z = Math.floor(o / n) * G - E; return { x, z, v: drive[o], y: baseHeight(x, z) }; };
  let lamp = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const o = j * n + i, a = drive[o] > 0, b = drive[o + 1] > 0, c = drive[o + n] > 0, d = drive[o + n + 1] > 0; if (a === b && b === c && c === d) continue;
    const rim = clip([at(o), at(o + n), at(o + n + 1), at(o + 1)]).filter(p => p.rim);
    for (let k = 0; k + 1 < rim.length; k += 2) {
      const [p, q] = [rim[k], rim[k + 1]], mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, bridge = landAt(city, mx, mz) < -2.5, l = Math.hypot(q.x - p.x, q.z - p.z) + 0.25; if (l < 0.4) continue;
      const y = (p.y + q.y) / 2, turn = Math.atan2(-(q.z - p.z), q.x - p.x), low = bridge ? 1.5 : y + 4, tilt = Math.atan2(q.y - p.y, l);
      extra.box(mx, y + (1 - low) / 2, mz, l, 1 + low, 0.6, bridge ? '#b98a94' : '#a98a96', turn, 0, tilt); extra.box(mx, y + 1.05, mz, l, 0.2, 0.9, '#d9b9bd', turn, 0, tilt);
      if (lamp++ % 5 === 0) glow.ball(mx, y + 1.5, mz, 0.38, '#ff9e7a', 1, 0);
    }
  }
  for (const e of city.edges) for (let s = 8; s < e.len; s += 17) { const p = beside(e, s, 0); if (landAt(city, p.x, p.z) < -4) { const y = baseHeight(p.x, p.z), t = Math.atan2(-p.tz, p.tx); extra.box(p.x, (y - 6) / 2, p.z, 2.2, y + 3, e.w * 1.8, '#8a6f86', t); } }
  for (const e of city.edges) for (let s = 0; s + 0.1 < e.len; s += e.step) { // the underside of the deck
    if (landAt(city, beside(e, s, 0).x, beside(e, s, 0).z) > 1) continue;
    const at = (d, o) => { const p = beside(e, d, o); return V(p.x, baseHeight(p.x, p.z) - 0.9, p.z); }, o = e.w + WALK; extra.quad(at(s, -o), at(s + e.step, -o), at(s + e.step, o), at(s, o), '#8a6f86');
  }
}

const PALETTE = {
  tower: ['#7a6f9b', '#5f7f9e', '#a77a8f', '#6d8f97', '#94718f'],
  house: ['#f0a58a', '#e9c39b', '#8fc1b5', '#d98a9b', '#f2d3b1', '#9aa7cf'],
  shed: ['#b8606a', '#5e8a92'], crate: ['#d9824f', '#4f8f9b', '#c95d63'],
};

function buildings(city) {
  const face = new Builder(), extra = new Builder(), glow = new Builder(), R = rng(5);
  for (const q of city.buildings) {
    const pal = PALETTE[q.style], color = pal[Math.floor(q.tint * pal.length)];
    const { y0, top, hw, hd } = q, w = hw * 2, d = hd * 2, h = top - y0, dark = new T.Color(color).multiplyScalar(0.6), ry = Math.atan2(-q.s, q.c);
    const P = (u, y, v) => V(q.x + q.c * u - q.s * v, y, q.z + q.s * u + q.c * v), box = (b, u, y, v, a, e, f, col) => { const p = P(u, y, v); b.box(p.x, y, p.z, a, e, f, col, ry); };
    if (q.style === 'crate') { for (let k = 0; k < 2; k++) box(extra, 0, y0 + h * (k / 2 + 0.25), 0, w, h / 2 - 0.12, d, k ? pal[(Math.floor(q.tint * 9) + 1) % 3] : color); continue; }
    const cu = 3.2 * 8, cv = 3.4 * 8, ou = Math.floor(R() * 8) / 8, ov = Math.floor(R() * 8) / 8;
    const wall = (u0, v0, u1, v1, len) => { const u = Math.max(1, Math.round(len / 3.2)) * 3.2 / cu; face.quad(P(u0, y0, v0), P(u1, y0, v1), P(u1, top, v1), P(u0, top, v0), color, [[ou, ov], [ou + u, ov], [ou + u, ov + h / cv], [ou, ov + h / cv]]); };
    wall(-hw, hd, hw, hd, w); wall(hw, -hd, -hw, -hd, w); wall(hw, hd, hw, -hd, d); wall(-hw, -hd, -hw, hd, d);
    if (q.style === 'house') {
      const rh = 2.6 + R() * 1.6, o = 0.5, roof = ['#6e3f5c', '#4f4a76', '#8a4650'][Math.floor(R() * 3)], side = R() < 0.4;
      const [a, b] = side ? [hd + o, hw + o] : [hw + o, hd + o], Q = (u, y, v) => (side ? P(v, y, -u) : P(u, y, v)), A = Q(-a, top, -b), B = Q(a, top, -b), C = Q(a, top, b), D = Q(-a, top, b), E = Q(0, top + rh, -b), F = Q(0, top + rh, b);
      extra.quad(D, F, E, A, roof); extra.quad(C, B, E, F, roof); extra.tri(D, C, F, color); extra.tri(B, A, E, color);
      if (R() < 0.6) box(extra, w * 0.2, top + rh * 0.7, d * 0.15, 1.1, 2.6, 1.1, dark);
      if (R() < 0.6) box(extra, 0, y0 + 4.2, q.front * (hd + 0.8), w * 0.8, 0.2, 1.8, ['#ff8a5c', '#3fbfae', '#ffe0a3'][Math.floor(R() * 3)]);
      box(extra, w * 0.22, y0 + 2, q.front * (hd + 0.06), 1.5, 3, 0.2, dark);
    } else {
      box(extra, 0, top + 0.35, 0, w + 0.6, 0.7, d + 0.6, dark);
      if (q.style === 'tower') {
        box(extra, 3, top + 2, -3, 6, 3.4, 6, color); const m = P(-4, 0, 4);
        if (h > 34) { extra.cyl(m.x, top + 5, m.z, 0.25, 10, '#4a4263', 0.1, 5); glow.ball(m.x, top + 10, m.z, 0.6, '#ff6b6b', 1, 0); }
        if (R() < 0.6) box(glow, 0, top - 1.2, 0, w + 0.25, 0.5, d + 0.25, ['#3fe0c5', '#ff8fb1', '#ffc46b'][Math.floor(R() * 3)]);
      }
    }
  }
  return { face: face.geometry(), extra, glow };
}

// Each landmark is a silhouette you can recognise from three blocks away.
const BUILD = {
  kettle(b, g) {
    b.cyl(0, 6, 0, 9, 10, '#4fa3a5', 7, 18); b.ball(0, 11, 0, 7, '#5fb8b6', 0.45, 2); b.ball(0, 15, 0, 1.4, '#ffb27a');
    b.cyl(9.5, 9, 0, 1.8, 9, '#4fa3a5', 1, 10, 0, 0, -0.8); b.put(new T.TorusGeometry(6.5, 0.7, 6, 18, Math.PI), 0, 14, 0, 1, 1, 1, '#6e3f5c');
    for (let i = 0; i < 4; i++) g.ball(13 + i * 0.8, 14 + i * 2.2, 0, 0.9 + i * 0.4, '#ffe9dc');
  },
  lighthouse(b, g) {
    for (let i = 0; i < 6; i++) b.cyl(0, 2.5 + i * 5, 0, 6 - i * 0.6, 5, i % 2 ? '#fff0e0' : '#d9506b', 5.4 - i * 0.6, 16);
    b.cyl(0, 31, 0, 4, 1, '#4a4263'); g.cyl(0, 33.5, 0, 2.2, 4, '#fff2a8'); b.cyl(0, 37, 0, 3.4, 3, '#4a4263', 0);
  },
  umbrellas(b, g) {
    [[0, 0, 15, 8], [-7, 5, 9, 5], [7, 4, 11, 5.5], [5, -7, 8, 5], [-6, -6, 12, 5.5]].forEach(([x, z, h, r], i) => {
      const c = ['#ff7f6b', '#3fbfae', '#ffd166', '#b56bd6', '#f78fb3'][i];
      b.cyl(x, h / 2, z, 0.3, h, '#fff0e0', 0.3, 6); b.cyl(x, h, z, r, r * 0.45, c, 0, 8); g.ball(x, h - 1.5, z, 0.6, '#ffe6a0');
    });
    b.box(0, 1.2, 3, 8, 2.4, 3, '#8a4650'); b.box(-3, 1.2, -4, 4, 2.4, 3, '#4f8f9b');
  },
  observatory(b, g) {
    b.cyl(0, 5, 0, 9.5, 10, '#e9d5d8', 9, 20); b.ball(0, 10, 0, 8.8, '#6d78b8', 1, 2);
    b.cyl(3, 18, 3, 1.5, 12, '#4a4263', 1.9, 12, 0.7, 0, -0.7); g.cyl(0, 9.6, 0, 9.3, 0.5, '#8fe3ff', 9.3, 20);
  },
  balloon(b, g) {
    b.box(0, 2, 0, 12, 4, 8, '#8a4650'); b.box(0, 7.5, 0, 3, 2.4, 3, '#cf9b5f');
    for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) b.cyl(x * 1.6, 12, z * 1.6, 0.08, 7, '#fff0e0', 0.08, 4);
    b.ball(0, 21, 0, 8.5, '#ff7f6b', 1.1, 2); b.cyl(0, 21, 0, 8.7, 3, '#ffe0a3', 8.7, 18); g.ball(0, 10.5, 0, 0.8, '#ffc46b');
  },
  bell(b, g) {
    for (const s of [-1, 1]) b.box(s * 8, 9, 0, 2.4, 18, 4, '#7a4f63');
    b.box(0, 18.5, 0, 20, 2.4, 5, '#8a5d70'); b.cyl(0, 9.5, 0, 6, 8, '#e0a94a', 3, 18); b.ball(0, 13.5, 0, 3.1, '#e0a94a', 0.8, 2);
    b.cyl(0, 5.5, 0, 6.8, 0.9, '#c48a35', 6.2, 18); g.ball(0, 4.8, 0, 1.1, '#ffb27a');
  },
  moth(b, g) {
    b.box(0, 5, 0, 16, 10, 12, '#5d3f6e'); b.ball(0, 15, 0, 2.2, '#f2d3b1', 2.4, 2);
    for (const s of [-1, 1]) {
      b.ball(s * 6.5, 17, 0, 1, '#f2b8c6'); b.put(new T.IcosahedronGeometry(1, 2), s * 6.5, 17, 0, 6, 4.6, 0.6, '#e58fa8', 0, 0, s * 0.4);
      b.put(new T.IcosahedronGeometry(1, 2), s * 4.6, 12.4, 0, 3.6, 2.8, 0.5, '#c86b93'); g.put(new T.IcosahedronGeometry(1, 1), s * 7, 17.4, 0, 1.4, 1.4, 0.8, '#ffe6a0');
      b.cyl(s * 1.2, 21, 0, 0.15, 4, '#f2d3b1', 0.1, 4, 0, 0, -s * 0.4);
    }
    g.box(0, 7, 6.2, 12, 1, 0.3, '#ffc46b'); g.box(0, 7, -6.2, 12, 1, 0.3, '#ffc46b');
  },
  clock(b, g) {
    b.cyl(0, 8, 0, 2.4, 16, '#7a4f50', 1.6, 9);
    [[0, 19, 0, 6], [5, 15, 2, 4], [-5, 16, -1, 4.4], [1, 15, -5, 4]].forEach(([x, y, z, r]) => b.ball(x, y, z, r, '#5fa37a'));
    [[0, 19, 6, 0], [6.5, 15, 5, 0.8], [-8, 16, 2.6, -1.1], [1, 15, -9, 3.14], [-2, 21, -5.4, 3.14]].forEach(([x, y, z, r]) => {
      g.cyl(x, y, z, 2, 0.5, '#fff2cf', 2, 16, Math.PI / 2, 0, r); b.box(x, y + 0.6, z + Math.cos(r) * 0.4, 0.25, 1.3, 0.2, '#4a4263', r);
    });
  },
  conservatory(b, g) {
    b.cyl(0, 1.5, 0, 9.5, 3, '#fff0e0', 9.5, 16); g.ball(0, 3, 0, 9, '#4f8f8a', 1.05, 1);
    b.cyl(0, 14, 0, 1.6, 12, '#4f9a68', 1.6, 9); b.ball(0, 20, 0, 1.6, '#4f9a68');
    b.box(2.5, 15, 0, 4, 1.4, 1.4, '#4f9a68'); b.box(4, 16.5, 0, 1.4, 4, 1.4, '#4f9a68'); b.ball(0, 21.8, 0, 0.9, '#ff7fa5');
  },
  noodle(b, g) {
    b.box(0, 4, 0, 13, 8, 13, '#a8404f'); b.cyl(0, 11, 0, 4, 6, '#fff0e0', 9.5, 20); g.cyl(0, 13.8, 0, 8.8, 0.6, '#ffb35c', 8.8, 20);
    for (let i = 0; i < 7; i++) b.put(new T.TorusGeometry(2.4, 0.4, 5, 12), Math.cos(i) * 3.6, 14, Math.sin(i) * 3.6, 1, 1, 1, '#ffe7ad', 0.5, i, 0);
    for (const s of [0, 1]) b.cyl(3 + s * 2, 20, -1, 0.35, 17, '#6e3f5c', 0.35, 6, 0, 0, -0.35 - s * 0.08);
  },
  boat(b, g) {
    b.box(0, 3, 0, 14, 6, 9, '#3f6f8f');
    const P = (x, y, z) => V(x, y, z), w = '#fff6ea', q = '#e6d3da';
    for (const s of [-1, 1]) {
      b.quad(...(s > 0 ? [P(-7, 7, 0), P(7, 7, 0), P(11, 13, 3.5), P(-11, 13, 3.5)] : [P(7, 7, 0), P(-7, 7, 0), P(-11, 13, -3.5), P(11, 13, -3.5)]), s > 0 ? w : q);
      b.quad(...(s > 0 ? [P(-6, 9, 2.6), P(6, 9, 2.6), P(0, 21, 0), P(0, 21, 0)] : [P(6, 9, -2.6), P(-6, 9, -2.6), P(0, 21, 0), P(0, 21, 0)]), s > 0 ? q : w);
    }
    g.box(0, 6.2, 0, 14.4, 0.5, 9.4, '#8fe3ff');
  },
  wheel(b, g) {
    b.put(new T.TorusGeometry(12, 0.5, 6, 28), 0, 16, 0, 1, 1, 1, '#ffe0a3');
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, x = Math.cos(a) * 12, y = 16 + Math.sin(a) * 12;
      b.box(Math.cos(a) * 6, 16 + Math.sin(a) * 6, 0, 12, 0.25, 0.25, '#e9d5d8', 0, 0, a);
      b.box(x, y - 1.3, 0, 2.2, 2, 2.4, ['#ff7f6b', '#3fbfae', '#b56bd6'][i % 3]); g.ball(x, y, 0.8, 0.5, '#fff2a8', 1, 0);
    }
    for (const s of [-1, 1]) for (const k of [-1, 1]) b.cyl(s * 3.4, 8, k * 2, 0.5, 17, '#6e5f8e', 0.4, 6, 0, 0, s * 0.42);
  },
};

function props(city, theme, extra, glow) {
  for (const t of city.trees) {
    const s = t.s, c = theme.trees[Math.floor(t.tint * 4)];
    if (city.def.tree === 'palm') {
      extra.cyl(t.x, t.y + 3 * s, t.z, 0.32 * s, 6.4 * s, '#8f6a4a', 0.2 * s, 5);
      for (let k = 0; k < 6; k++) { const a = k * 1.047 + t.tint * 6; extra.put(TENT, t.x + Math.sin(a) * 1.5 * s, t.y + 6 * s, t.z + Math.cos(a) * 1.5 * s, 0.55 * s, 3.6 * s, 0.16 * s, c, 1.95, a, 0); }
      continue;
    }
    if (city.def.tree === 'pine') { extra.cyl(t.x, t.y + 0.8 * s, t.z, 0.3 * s, 1.8 * s, '#5a4450', 0.3 * s, 5); for (let k = 0; k < 3; k++) extra.cyl(t.x, t.y + (2.6 + k * 1.7) * s, t.z, (2 - k * 0.5) * s, 2.6 * s, c, 0, 7); continue; }
    extra.cyl(t.x, t.y + 1.3 * s, t.z, 0.35 * s, 2.8 * s, '#6b4a55', 0.25 * s, 5);
    extra.ball(t.x, t.y + 4.2 * s, t.z, 2.1 * s, c, 1.15);
  }
  for (const l of city.lamps) {
    extra.cyl(l.x, l.y + 2.8, l.z, 0.14, 5.6, '#4a4263', 0.1, 5);
    extra.cyl(l.x, l.y + 6.7, l.z, 0.75, 0.35, '#4a4263', 0.1, 6); glow.ball(l.x, l.y + 5.9, l.z, 0.55, '#ffd58a', 1.2, 0);
  }
  for (const L of city.landmarks) {
    const a = { from: extra.p.length }, g = { from: glow.p.length }, sn = Math.sin(L.face), cs = Math.cos(L.face);
    extra.cyl(0, -3, 0, 10.4, 7.2, '#b89aa0', 10.2, 20); BUILD[L.shape](extra, glow);
    for (const [B, w] of [[extra, a], [glow, g]]) for (let i = w.from; i < B.p.length; i += 3) {
      for (const V3 of [B.p, B.n]) { const x = V3[i], z = V3[i + 2]; V3[i] = x * cs + z * sn; V3[i + 2] = z * cs - x * sn; }
      B.p[i] += L.x; B.p[i + 1] += L.y; B.p[i + 2] += L.z;
    }
  }
  for (const c of city.shortcuts) for (const k of [-1, 1]) for (const v of [-4.3, 4.3]) { // glowing gateposts at each end
    const u = k * (c.len / 2 - WALK - 1), x = c.x + c.dx * u - c.dz * v, z = c.z + c.dz * u + c.dx * v, y = baseHeight(x, z);
    extra.cyl(x, y + 1.3, z, 0.25, 2.8, '#4a4263', 0.2, 6); glow.ball(x, y + 3, z, 0.55, '#3fe0c5', 1, 0);
  }
  for (const r of city.ramps) {
    const at = (u, v, up) => {
      const x = r.x + r.dx * u + r.dz * v, z = r.z + r.dz * u - r.dx * v;
      return V(x, baseHeight(x, z) + up, z);
    };
    const l = r.len / 2, w = r.w / 2, n = 6, up = u => r.h * (r.hump ? 1 - Math.abs(u) / l : u / r.len + 0.5) + 0.06, paint = r.road ? '#ffd166' : '#ff8a5c';
    for (let i = 0; i < n; i++) {
      const a = -l + r.len * i / n, b = -l + r.len * (i + 1) / n, ha = up(a), hb = up(b);
      extra.quad(at(a, -w, ha), at(b, -w, hb), at(b, w, hb), at(a, w, ha), i % 2 ? paint : '#fff0e0');
      extra.quad(at(a, -w, -1), at(b, -w, -1), at(b, -w, hb), at(a, -w, ha), '#8a4650');
      extra.quad(at(b, w, -1), at(a, w, -1), at(a, w, ha), at(b, w, hb), '#8a4650');
    }
    if (r.hump) continue;
    extra.quad(at(l, -w, -1), at(l, w, -1), at(l, w, r.h), at(l, -w, r.h), '#6e3f5c');
  }
}

export function sign(text, color = '#ffe0a3', wide = 26) {
  const t = canvasTexture(512, 96, (g, w, h) => {
    g.font = '44px Bungee, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const m = Math.min(w - 8, g.measureText(text).width + 44);
    g.fillStyle = '#2f2550'; g.beginPath(); g.roundRect((w - m) / 2, 8, m, h - 16, 22); g.fill();
    g.fillStyle = color; g.fillText(text, w / 2, h / 2 + 3, w - 40);
  });
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, fog: false, depthWrite: false })); s.scale.set(wide, wide * 0.1885, 1);
  return s;
}

export function buildScenery(scene, city, theme) {
  const lambert = (o = {}) => new T.MeshLambertMaterial({ vertexColors: true, ...o });
  const add = (geo, mat, cast, receive) => {
    const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive;
    m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); return m;
  };
  const lit = rng(3), cells = Array.from({ length: 64 }, () => lit());
  const facade = emissive => canvasTexture(256, 256, (g, w) => {
    g.fillStyle = emissive ? '#000' : '#fff'; g.fillRect(0, 0, w, w);
    cells.forEach((v, i) => {
      const x = (i % 8) * 32, y = Math.floor(i / 8) * 32, on = v < 0.36;
      g.fillStyle = emissive ? (on ? (v < 0.1 ? '#ffd9f0' : '#ffc070') : '#000') : on ? '#ffe2b0' : '#4b4675';
      g.fillRect(x + 8, y + 7, 16, 19);
      if (!emissive) { g.fillStyle = '#ffffff40'; g.fillRect(x + 6, y + 26, 20, 2); }
    });
  });
  const map = facade(false), em = facade(true);
  for (const t of [map, em]) t.wrapS = t.wrapT = T.RepeatWrapping;

  const { face, extra, glow } = buildings(city);
  props(city, theme, extra, glow); walls(city, extra, glow);
  if (city.def.crater) { const [x, z, r] = city.def.crater; glow.cyl(x, baseHeight(x, z) + 2.4, z, r * 0.62, 0.4, '#ff7a3d', r * 0.62, 18); }
  add(ground(city, theme), lambert(), false, true);
  roads(city).forEach((g, k) => { const m = add(g, lambert({ side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -k - 1, polygonOffsetUnits: -(k + 1) * 2 }), false, true); m.renderOrder = k - 3; });
  add(face, lambert({ map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: theme.lit }), true, true);
  add(extra.geometry(), lambert({ side: T.DoubleSide }), true, true);
  add(glow.geometry(), new T.MeshBasicMaterial({ vertexColors: true }), false, false);

  const sea = new T.Mesh(new T.CircleGeometry(900, 40).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: theme.sea }));
  sea.position.y = -3; scene.add(sea);
  const isles = new Builder(), R = rng(8);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + R() * 0.3, d = 640 + R() * 160, r = 50 + R() * 70;
    isles.cyl(Math.cos(a) * d, 8, Math.sin(a) * d, r, 24 + R() * 50, theme.isles[i % 3], r * 0.2, 7);
  }
  add(isles.geometry(), lambert(), false, false);

  const sky = new T.Mesh(new T.SphereGeometry(880, 24, 16), new T.MeshBasicMaterial({
    side: T.BackSide, fog: false, depthWrite: false,
    map: canvasTexture(1024, 512, (g, w, h) => {
      const k = g.createLinearGradient(0, 0, 0, h);
      theme.sky.forEach(s => k.addColorStop(...s));
      g.fillStyle = k; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
      for (let i = 0; i < 160; i++) { g.globalAlpha = R() * theme.stars; g.fillRect(R() * w, R() * h * 0.3, 1.6, 1.6); }
      for (let i = 0; i < 26; i++) {
        g.globalAlpha = 0.28; g.fillStyle = theme.cloud[i % 2];
        g.beginPath(); g.ellipse(R() * w, h * (0.33 + R() * 0.12), 30 + R() * 70, 2 + R() * 5, 0, 0, 7); g.fill();
      }
    }),
  }));
  scene.add(sky);
  const sun = new T.Sprite(new T.SpriteMaterial({
    fog: false, depthWrite: false, transparent: true, blending: T.AdditiveBlending,
    map: canvasTexture(128, 128, g => {
      const k = g.createRadialGradient(64, 64, 6, 64, 64, 64);
      [[0, theme.disc[0]], [0.3, theme.disc[1]], [0.36, theme.disc[2] + '88'], [1, theme.disc[2] + '00']].forEach(s => k.addColorStop(...s));
      g.fillStyle = k; g.fillRect(0, 0, 128, 128);
    }),
  }));
  sun.scale.set(230, 230, 1); { const [x, , z] = theme.sun[2], l = Math.hypot(x, z); sun.position.set(x / l * 790, 165, z / l * 790); } scene.add(sun);

  for (const L of city.landmarks) { const s = sign(L.name); s.position.set(L.x, L.y + 45, L.z); scene.add(s); }
  return { sky };
}
