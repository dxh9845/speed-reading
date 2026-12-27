// Turns the city data into a handful of merged meshes (one draw call each).
import * as T from '../vendor/three.min.js';
import { N, S, ROAD, WALK, HALF, node, baseHeight, ramps, rng } from './citymap.js';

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
const BOX = new T.BoxGeometry(1, 1, 1);
const V = (x, y, z) => new T.Vector3(x, y, z);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function ground(city) {
  const b = new Builder();
  const cuts = [];
  for (let i = 0; i < N - 1; i++) for (const o of [0, 5, ROAD, WALK, 19, 25, 31, 38, 45, 51, 57, S - WALK, S - ROAD, 71]) cuts.push(node(i) + o);
  cuts.push(HALF); cuts.push(HALF + 5, HALF + ROAD, HALF + WALK);
  cuts.unshift(-HALF - WALK, -HALF - ROAD, -HALF - 5);
  const fill = { T: '#8d7f9c', H: '#a98f8c', P: '#5f8f6b', L: '#d9b99a', D: '#85798a' };
  const off = v => Math.abs(v - node(Math.max(0, Math.min(N - 1, Math.round((v + HALF) / S)))));
  for (let i = 0; i + 1 < cuts.length; i++) for (let j = 0; j + 1 < cuts.length; j++) {
    const [x0, x1, z0, z1] = [cuts[i], cuts[i + 1], cuts[j], cuts[j + 1]], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const d = Math.min(off(mx), off(mz));
    let color = '#4a4263';
    if (d > ROAD) color = '#c9aeb0';
    if (d > WALK) {
      const k = city.blocks.find(q => Math.abs(q.cx - mx) < S / 2 && Math.abs(q.cz - mz) < S / 2);
      color = fill[k.kind];
    }
    const at = (x, z) => V(x, baseHeight(x, z), z);
    b.quad(at(x0, z0), at(x0, z1), at(x1, z1), at(x1, z0), color);
  }
  return b.geometry();
}

function markings(city) {
  const b = new Builder(), y = 0.07;
  const strip = (x0, x1, z0, z1, color) => {
    const at = (x, z) => V(x, baseHeight(x, z) + y, z);
    b.quad(at(x0, z0), at(x0, z1), at(x1, z1), at(x1, z0), color);
  };
  for (let l = 0; l < N; l++) for (let k = 0; k < N - 1; k++) {
    const c = node(l), a = node(k);
    for (let s = ROAD + 5; s < S - ROAD - 5; s += 6) {
      strip(a + s, a + s + 3, c - 0.17, c + 0.17, '#ffd9a0');
      strip(c - 0.17, c + 0.17, a + s, a + s + 3, '#ffd9a0');
    }
    for (const e of [ROAD + 0.6, S - ROAD - 3.2]) for (let w = -ROAD + 1; w < ROAD - 0.5; w += 2) {
      strip(a + e, a + e + 2.6, c + w, c + w + 1, '#e9d5d8');
      strip(c + w, c + w + 1, a + e, a + e + 2.6, '#e9d5d8');
    }
  }
  return b.geometry();
}

const PALETTE = {
  tower: ['#7a6f9b', '#5f7f9e', '#a77a8f', '#6d8f97', '#94718f'],
  house: ['#f0a58a', '#e9c39b', '#8fc1b5', '#d98a9b', '#f2d3b1', '#9aa7cf'],
  shed: ['#b8606a', '#5e8a92'], crate: ['#d9824f', '#4f8f9b', '#c95d63'],
};

function buildings(city) {
  const walls = new Builder(), extra = new Builder(), glow = new Builder(), R = rng(5);
  for (const q of city.buildings) {
    const pal = PALETTE[q.style], color = pal[Math.floor(q.tint * pal.length)];
    const { x, z, w, d, y0, top } = q, h = top - y0, dark = new T.Color(color).multiplyScalar(0.6);
    if (q.style === 'crate') {
      for (let y = y0; y < top - 0.1; y += h / 2) extra.box(x, y + h / 4, z, w, h / 2 - 0.12, d, y === y0 ? color : pal[(Math.floor(q.tint * 9) + 1) % 3]);
      continue;
    }
    const cu = 3.2 * 8, cv = 3.4 * 8, ou = Math.floor(R() * 8) / 8, ov = Math.floor(R() * 8) / 8;
    const wall = (ax, az, bx, bz, len) => {
      const u = Math.max(1, Math.round(len / 3.2)) * 3.2 / cu;
      walls.quad(V(ax, y0, az), V(bx, y0, bz), V(bx, top, bz), V(ax, top, az), color,
        [[ou, ov], [ou + u, ov], [ou + u, ov + h / cv], [ou, ov + h / cv]]);
    };
    const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    wall(x0, z1, x1, z1, w); wall(x1, z0, x0, z0, w); wall(x1, z1, x1, z0, d); wall(x0, z0, x0, z1, d);
    if (q.style === 'house') {
      const rh = 2.6 + R() * 1.6, o = 0.5, roof = ['#6e3f5c', '#4f4a76', '#8a4650'][Math.floor(R() * 3)];
      const A = V(x0 - o, top, z0 - o), B = V(x1 + o, top, z0 - o), C = V(x1 + o, top, z1 + o), D = V(x0 - o, top, z1 + o);
      const E = V(x, top + rh, z0 - o), F = V(x, top + rh, z1 + o);
      extra.quad(D, F, E, A, roof); extra.quad(C, B, E, F, roof);
      extra.quad(D, C, F, F, color); extra.quad(B, A, E, E, color);
      if (R() < 0.6) extra.box(x + w * 0.25, top + rh * 0.7, z + d * 0.2, 1.1, 2.6, 1.1, dark);
      // Shop awning
      if (R() < 0.6) extra.box(x, y0 + 4.2, z + Math.sign(z - city.blocks.reduce((a, k) => (Math.hypot(k.cx - x, k.cz - z) < Math.hypot(a.cx - x, a.cz - z) ? k : a)).cz) * (d / 2 + 0.8), w * 0.8, 0.2, 1.8, ['#ff8a5c', '#3fbfae', '#ffe0a3'][Math.floor(R() * 3)]);
    } else {
      extra.box(x, top + 0.35, z, w + 0.6, 0.7, d + 0.6, dark);
      if (q.style === 'tower') {
        extra.box(x + 3, top + 2, z - 3, 6, 3.4, 6, color);
        if (h > 34) { extra.cyl(x - 4, top + 5, z + 4, 0.25, 10, '#4a4263', 0.1, 5); glow.ball(x - 4, top + 10, z + 4, 0.6, '#ff6b6b', 1, 0); }
        if (R() < 0.6) glow.box(x, top - 1.2, z, w + 0.25, 0.5, d + 0.25, ['#3fe0c5', '#ff8fb1', '#ffc46b'][Math.floor(R() * 3)]);
      }
    }
  }
  return { walls: walls.geometry(), extra, glow };
}

// Each landmark is a silhouette you can recognise from three blocks away.
const SHAPES = {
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

function props(city, extra, glow) {
  for (const t of city.trees) {
    const s = t.s, c = ['#5fa37a', '#79a86b', '#e0905f', '#d9738a'][Math.floor(t.tint * 4)];
    extra.cyl(t.x, t.y + 1.3 * s, t.z, 0.35 * s, 2.8 * s, '#6b4a55', 0.25 * s, 5);
    extra.ball(t.x, t.y + 4.2 * s, t.z, 2.1 * s, c, 1.15);
  }
  for (const l of city.lamps) {
    extra.cyl(l.x, l.y + 2.8, l.z, 0.14, 5.6, '#4a4263', 0.1, 5);
    extra.cyl(l.x, l.y + 6.7, l.z, 0.75, 0.35, '#4a4263', 0.1, 6); glow.ball(l.x, l.y + 5.9, l.z, 0.55, '#ffd58a', 1.2, 0);
  }
  for (const L of city.landmarks) {
    const wrap = (B, all) => ({ all, from: B.p.length });
    const a = wrap(extra), g = wrap(glow);
    SHAPES[L.shape](extra, glow);
    for (const [B, w] of [[extra, a], [glow, g]]) for (let i = w.from; i < B.p.length; i += 3) { B.p[i] += L.x; B.p[i + 1] += L.y - 0.4; B.p[i + 2] += L.z; }
  }
  for (const r of ramps) {
    const at = (u, v, up) => {
      const x = r.x + r.dx * u + r.dz * v, z = r.z + r.dz * u - r.dx * v;
      return V(x, baseHeight(x, z) + up, z);
    };
    const l = r.len / 2, w = r.w / 2, n = 4;
    for (let i = 0; i < n; i++) {
      const a = -l + r.len * i / n, b = -l + r.len * (i + 1) / n, ha = r.h * i / n + 0.04, hb = r.h * (i + 1) / n + 0.04;
      extra.quad(at(a, -w, ha), at(b, -w, hb), at(b, w, hb), at(a, w, ha), i % 2 ? '#ff8a5c' : '#fff0e0');
      extra.quad(at(a, -w, -1), at(b, -w, -1), at(b, -w, hb), at(a, -w, ha), '#8a4650');
      extra.quad(at(b, w, -1), at(a, w, -1), at(a, w, ha), at(b, w, hb), '#8a4650');
    }
    extra.quad(at(l, -w, -1), at(l, w, -1), at(l, w, r.h), at(l, -w, r.h), '#6e3f5c');
  }
  // Sea wall with bollards
  const e = HALF + WALK;
  for (const s of [-1, 1]) {
    extra.box(0, -1.4, s * e, e * 2 + 1, 4.6, 1, '#a98a96'); extra.box(s * e, -1.4, 0, 1, 4.6, e * 2 + 1, '#a98a96');
    for (let k = -e; k <= e; k += 19) { glow.ball(k, 1.3, s * e, 0.4, '#ff9e7a', 1, 0); glow.ball(s * e, 1.3, k, 0.4, '#ff9e7a', 1, 0); }
  }
}

function sign(text) {
  const t = canvasTexture(512, 96, (g, w, h) => {
    g.font = '44px Bungee, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const m = Math.min(w - 8, g.measureText(text).width + 44);
    g.fillStyle = '#2f2550'; g.beginPath(); g.roundRect((w - m) / 2, 8, m, h - 16, 22); g.fill();
    g.fillStyle = '#ffe0a3'; g.fillText(text, w / 2, h / 2 + 3, w - 40);
  });
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, fog: false, depthWrite: false })); s.scale.set(26, 4.9, 1);
  return s;
}

export function buildScenery(scene, city) {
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

  const { walls, extra, glow } = buildings(city);
  props(city, extra, glow);
  add(ground(city), lambert(), false, true);
  add(markings(city), lambert({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false, true);
  add(walls, lambert({ map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: 0.75 }), true, true);
  add(extra.geometry(), lambert({ side: T.DoubleSide }), true, true);
  add(glow.geometry(), new T.MeshBasicMaterial({ vertexColors: true }), false, false);

  const sea = new T.Mesh(new T.CircleGeometry(900, 40).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: '#5f6fa8' }));
  sea.position.y = -3; scene.add(sea);
  const isles = new Builder(), R = rng(8);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + R() * 0.3, d = 520 + R() * 180, r = 50 + R() * 70;
    isles.cyl(Math.cos(a) * d, 8, Math.sin(a) * d, r, 24 + R() * 50, ['#7c5f8f', '#8f6590', '#6d5a92'][i % 3], r * 0.2, 7);
  }
  add(isles.geometry(), lambert(), false, false);

  const sky = new T.Mesh(new T.SphereGeometry(880, 24, 16), new T.MeshBasicMaterial({
    side: T.BackSide, fog: false, depthWrite: false,
    map: canvasTexture(1024, 512, (g, w, h) => {
      const k = g.createLinearGradient(0, 0, 0, h);
      [[0, '#2a2a66'], [0.25, '#5a4390'], [0.38, '#b3568c'], [0.46, '#f58a78'], [0.5, '#ffc48a'], [1, '#ffc48a']].forEach(s => k.addColorStop(...s));
      g.fillStyle = k; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
      for (let i = 0; i < 160; i++) { g.globalAlpha = R() * 0.8; g.fillRect(R() * w, R() * h * 0.3, 1.6, 1.6); }
      for (let i = 0; i < 26; i++) {
        g.globalAlpha = 0.28; g.fillStyle = i % 2 ? '#ffd0b0' : '#e87f9c';
        g.beginPath(); g.ellipse(R() * w, h * (0.33 + R() * 0.12), 30 + R() * 70, 2 + R() * 5, 0, 0, 7); g.fill();
      }
    }),
  }));
  scene.add(sky);
  const sun = new T.Sprite(new T.SpriteMaterial({
    fog: false, depthWrite: false, transparent: true, blending: T.AdditiveBlending,
    map: canvasTexture(128, 128, g => {
      const k = g.createRadialGradient(64, 64, 6, 64, 64, 64);
      [[0, '#fff3d0'], [0.3, '#ffd9a0'], [0.36, '#ff9a6a88'], [1, '#ff7a6a00']].forEach(s => k.addColorStop(...s));
      g.fillStyle = k; g.fillRect(0, 0, 128, 128);
    }),
  }));
  sun.scale.set(230, 230, 1); sun.position.set(-700, 150, 380); scene.add(sun);

  for (const L of city.landmarks) { const s = sign(L.name); s.position.set(L.x, L.y + 44, L.z); scene.add(s); }
  return { sky };
}
