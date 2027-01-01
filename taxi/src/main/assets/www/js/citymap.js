// Turns a map definition into a place: smooth land under the roads, solid
// scenery beside them, and the geometry questions everyone else asks.
// No rendering here, so it can be unit tested in Node.
import { KINDS, SHAPES, defineMap, rng } from './maps.js';
export { rng };

export const WALK = 4;            // pavement width beyond the road edge
const G = 4;                      // spacing of the land grid
const FAR = 17;                   // road distances are not tracked beyond this
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---- roads -----------------------------------------------------------------
function curve(points) {
  const p = [points[0], ...points, points.at(-1)].map(q => [...q]), last = p.length - 1;
  for (const k of [0, 1]) { p[0][k] = 2 * p[1][k] - p[2][k]; p[last][k] = 2 * p[last - 1][k] - p[last - 2][k]; }
  const fine = [];
  for (let i = 1; i < last - 1; i++) for (let n = 0; n < 24; n++) {
    const t = n / 24, f = k => 0.5 * (2 * p[i][k] + (p[i + 1][k] - p[i - 1][k]) * t + (2 * p[i - 1][k] - 5 * p[i][k] + 4 * p[i + 1][k] - p[i + 2][k]) * t * t + (3 * p[i][k] - p[i - 1][k] - 3 * p[i + 1][k] + p[i + 2][k]) * t ** 3);
    fine.push([f(0), f(1)]);
  }
  fine.push(points.at(-1));
  const s = [0]; for (let i = 1; i < fine.length; i++) s.push(s[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const len = s.at(-1), n = Math.max(3, Math.round(len / 3)), pts = [];
  for (let k = 0, i = 0; k <= n; k++) {
    const d = len * k / n; while (i < s.length - 2 && s[i + 1] < d) i++;
    const f = (d - s[i]) / (s[i + 1] - s[i] || 1); pts.push({ x: fine[i][0] + (fine[i + 1][0] - fine[i][0]) * f, z: fine[i][1] + (fine[i + 1][1] - fine[i][1]) * f });
  }
  pts.forEach((q, k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); q.tx = (b.x - a.x) / l; q.tz = (b.z - a.z) / l; });
  return { len, step: len / n, pts };
}

/** Just the road network: cheap enough to draw thumbnails from. */
export function layout(def) {
  const nodes = def.nodes.map(([x, z]) => ({ x, z, ends: [], r: 0 }));
  const edges = def.edges.map(([a, b, o = {}], i) => {
    const kind = o.kind || 'street';
    const e = { i, a, b, kind, w: KINDS[kind].w, closed: false, ...curve([def.nodes[a], ...(o.via || []), def.nodes[b]]) };
    nodes[a].ends.push({ e, dir: 1 }); nodes[b].ends.push({ e, dir: -1 }); return e;
  });
  // How far each road runs into a junction before it is clear of the others.
  for (const n of nodes) for (const q of n.ends) {
    n.r = Math.max(n.r, q.e.w);
    const out = o => { const t = o.dir > 0 ? o.e.pts[2] || o.e.pts[1] : o.e.pts.at(-3), l = Math.hypot(t.x - n.x, t.z - n.z); return [(t.x - n.x) / l, (t.z - n.z) / l]; }, [ax, az] = out(q);
    let cut = 2;
    for (const o of n.ends) if (o !== q) {
      const [bx, bz] = out(o), c = ax * bx + az * bz, s = Math.abs(ax * bz - az * bx);
      if (c > -0.75) cut = Math.max(cut, Math.min(34, (o.e.w + q.e.w * Math.max(0, c)) / Math.max(0.3, s) + 1));
      q.tight = Math.max(q.tight ?? -1, c);
    }
    q.e[q.dir > 0 ? 'cutA' : 'cutB'] = cut;
  }
  return { nodes: nodes.map((n, i) => Object.assign(n, { i })), edges };
}

/** Position and direction at distance s along a road. */
export function pose(e, s) {
  const q = clamp(s, 0, e.len) / e.step, i = Math.min(e.pts.length - 2, Math.floor(q)), f = q - i, a = e.pts[i], b = e.pts[i + 1];
  const tx = a.tx + (b.tx - a.tx) * f, tz = a.tz + (b.tz - a.tz) * f, l = Math.hypot(tx, tz) || 1;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: tx / l, tz: tz / l };
}
/** Same, moved sideways: positive is right of the direction the road is drawn. */
export function beside(e, s, off) { const p = pose(e, s); return { ...p, x: p.x - p.tz * off, z: p.z + p.tx * off }; }

/** Reasons a layout would not drive well; empty when it is fine. */
export function faults({ nodes, edges }) {
  const bad = [];
  for (const e of edges) if (e.len < e.cutA + e.cutB + 8) bad.push(`road ${e.i} is too short`);
  for (const n of nodes) for (const q of n.ends) if (q.tight > 0.86) bad.push(`junction ${n.i} is too sharp`);
  for (const e of edges) for (let k = 3; k < e.pts.length; k += 1) { const a = e.pts[k - 3], b = e.pts[k]; if (a.tx * b.tx + a.tz * b.tz < 0.55) { bad.push(`road ${e.i} bends too hard`); break; } }
  for (const e of edges) for (const o of edges) if (o.i > e.i) {
    const shared = [e.a, e.b].filter(v => v === o.a || v === o.b).map(v => nodes[v]);
    if (e.pts.some((p, k) => k % 2 === 0 && !shared.some(n => Math.hypot(n.x - p.x, n.z - p.z) < 45) && o.pts.some(q => Math.hypot(q.x - p.x, q.z - p.z) < e.w + o.w + 5))) bad.push(`roads ${e.i} and ${o.i} collide`);
  }
  return bad;
}

// ---- rotated rectangles ----------------------------------------------------
/** hw along (c, s), hd across it. */
const rect = (x, z, hw, hd, c, s, extra) => ({ x, z, hw, hd, c, s, ...extra });
const local = (r, x, z) => [(x - r.x) * r.c + (z - r.z) * r.s, -(x - r.x) * r.s + (z - r.z) * r.c];
const corner = (r, u, v) => [r.x + r.c * u - r.s * v, r.z + r.s * u + r.c * v];
function overlaps(a, b, gap = 0) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > Math.hypot(a.hw, a.hd) + Math.hypot(b.hw, b.hd) + gap) return false;
  for (const [p, q] of [[a, b], [b, a]]) {
    const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => local(p, ...corner(q, u * q.hw, v * q.hd)));
    for (const [k, h] of [[0, p.hw], [1, p.hd]]) if (cs.every(c => c[k] > h + gap) || cs.every(c => c[k] < -h - gap)) return false;
  }
  return true;
}

// ---- the current town ------------------------------------------------------
let cur = null;
export const useCity = city => { cur = city; };

/** Land height without ramps. A quadratic B-spline, so slopes never jump. */
export function baseHeight(x, z) {
  const { E, n, height } = cur, qx = clamp((x + E) / G, 1, n - 2), qz = clamp((z + E) / G, 1, n - 2), i = Math.round(qx), j = Math.round(qz), f = qx - i, g = qz - j;
  const u = [0.5 * (0.5 - f) ** 2, 0.75 - f * f, 0.5 * (0.5 + f) ** 2], v = [0.5 * (0.5 - g) ** 2, 0.75 - g * g, 0.5 * (0.5 + g) ** 2];
  let h = 0; for (let b = 0; b < 3; b++) { const o = clamp(j + b - 1, 0, n - 1) * n; for (let a = 0; a < 3; a++) h += height[o + clamp(i + a - 1, 0, n - 1)] * u[a] * v[b]; }
  return h;
}
export function heightAt(x, z) {
  let h = baseHeight(x, z);
  for (const r of cur.ramps) {
    const ox = x - r.x, oz = z - r.z, u = ox * r.dx + oz * r.dz, v = ox * r.dz - oz * r.dx;
    if (Math.abs(u) <= r.len / 2 && Math.abs(v) <= r.w / 2) h += r.h * (r.hump ? 1 - Math.abs(u) / (r.len / 2) : u / r.len + 0.5);
  }
  return h;
}
function sample(city, field, x, z) {
  const { E, n } = city, qx = clamp((x + E) / G, 0, n - 1.001), qz = clamp((z + E) / G, 0, n - 1.001), i = qx | 0, j = qz | 0, f = qx - i, g = qz - j, o = j * n + i, d = city[field];
  return (d[o] * (1 - f) + d[o + 1] * f) * (1 - g) + (d[o + n] * (1 - f) + d[o + n + 1] * f) * g;
}
/** Metres beyond the nearest road's edge (negative on the road, capped at FAR). */
export const roadEdge = (city, x, z) => sample(city, 'edge', x, z);
/** Metres inside the coast, ignoring roads and bridges. */
export const landAt = (city, x, z) => sample(city, 'land', x, z);
export const onRoad = (city, x, z) => roadEdge(city, x, z) < 0;

export function buildCity(id = 'wickport', seed = 1) {
  let def = defineMap(id, seed), net = layout(def);
  // Some drafts of a generated town do not work out: draw the next one.
  for (let k = 1; id === 'uncharted' && faults(net).length && k < 60; k++) { def = defineMap(id, seed + k * 7919); net = layout(def); }
  const E = Math.ceil((Math.max(...net.nodes.map(q => Math.max(Math.abs(q.x), Math.abs(q.z))), ...net.edges.flatMap(e => e.pts.map(p => Math.max(Math.abs(p.x), Math.abs(p.z))))) + 72) / G) * G, n = E * 2 / G + 1;
  const city = { ...net, def, id, seed, E, n, G, height: new Float32Array(n * n), edge: new Float32Array(n * n), land: new Float32Array(n * n), drive: new Float32Array(n * n), path: new Uint8Array(n * n), shortcuts: [], ramps: [], buildings: [], trees: [], lamps: [], landmarks: [], crates: [] };

  // Heights along each road; roads over water rise into a bridge.
  const B = 28, bucket = new Map(), key = (x, z) => Math.floor(x / B) * 4096 + Math.floor(z / B);
  for (const e of net.edges) {
    const wet = e.pts.some(p => def.land(p.x, p.z) < -3), arch = wet ? Math.min(7, e.len * 0.055) : 0;
    e.pts.forEach((p, k) => {
      p.y = def.height(p.x, p.z) + arch * Math.sin(Math.PI * k / (e.pts.length - 1)) ** 2;
      const q = key(p.x, p.z); if (!bucket.has(q)) bucket.set(q, []); bucket.get(q).push([p, e.pts[k + 1], e.w]);
    });
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * G - E, z = j * G - E, o = j * n + i, found = [];
    let edge = FAR;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [p, q, w] of bucket.get(key(x + a * B, z + b * B)) || []) {
      let d;
      if (q) { const vx = q.x - p.x, vz = q.z - p.z, t = clamp(((x - p.x) * vx + (z - p.z) * vz) / (vx * vx + vz * vz), 0, 1); d = Math.hypot(x - p.x - vx * t, z - p.z - vz * t) - w; found.push([d, p.y + (q.y - p.y) * t]); } else { d = Math.hypot(x - p.x, z - p.z) - w; found.push([d, p.y]); }
      if (d < edge) edge = d;
    }
    let h = def.height(x, z);
    if (edge < FAR) { let s = 0, t = 0; for (const [d, y] of found) { const k = Math.exp((edge - d) / 1.5); s += k; t += y * k; } h += (t / s - h) * (1 - smooth((edge - WALK - 1) / (FAR - WALK - 1))); }
    const land = def.land(x, z);
    city.height[o] = h; city.edge[o] = edge; city.land[o] = land; city.drive[o] = Math.max(land, WALK - edge);
  }
  useCity(city); decorate(city);
  return city;
}

// ---- scenery placement -----------------------------------------------------
const CELL = 24, cellKey = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
function decorate(city) {
  const { def, edges, E } = city, R = rng(city.seed * 31 + 11), pick = a => a[Math.floor(R() * a.length)], taken = [];
  city.solid = new Map(); city.paths = new WeakMap();
  const solid = (x, z, reach, item) => {
    const seen = new Set();
    for (let a = -reach; a <= reach + CELL; a += CELL) for (let b = -reach; b <= reach + CELL; b += CELL) { const k = cellKey(x + Math.min(a, reach), z + Math.min(b, reach)); if (!seen.has(k)) { seen.add(k); if (!city.solid.has(k)) city.solid.set(k, []); city.solid.get(k).push(item); } }
  };
  const clear = (r, road, land) => { for (let u = -1; u <= 1; u += 0.5) for (let v = -1; v <= 1; v += 0.5) { const [x, z] = corner(r, u * r.hw, v * r.hd); if (roadEdge(city, x, z) < road || landAt(city, x, z) < land) return false; } return true; };
  const free = (r, gap = 0) => !taken.some(t => overlaps(t, r, gap));
  const post = (list, x, z, r, extra) => { const y = baseHeight(x, z); list.push({ x, z, y, ...extra }); solid(x, z, r + 4, { round: true, x, z, r, top: y + 6 }); };
  const spots = (gap, off, f) => { for (const e of edges) for (let s = e.cutA + 10; s < e.len - e.cutB - 10; s += gap) for (const side of [-1, 1]) f(e, s, side, beside(e, s, side * (e.w + off))); };

  // Landmarks: spread as far apart as the town allows.
  let sites = [];
  spots(10, WALK + 12, (e, s, side, p) => { const r = rect(p.x, p.z, 11, 11, p.tx, p.tz); if (clear(r, WALK + 0.3, 2)) sites.push({ e, s, side, p, r }); });
  let site = sites[Math.floor(R() * sites.length)];
  for (const [k, name] of def.landmarks.entries()) {
    if (!site) break;
    const { e, s, side, p, r } = site; taken.push(r);
    city.landmarks.push({ name, shape: SHAPES[k], x: p.x, z: p.z, y: baseHeight(p.x, p.z), face: Math.atan2(p.tz * side, -p.tx * side), stop: stopOn(e, s, side) });
    solid(p.x, p.z, 14, { round: true, x: p.x, z: p.z, r: 10, top: 1e3 });
    sites = sites.filter(q => !overlaps(q.r, r, 4)); let far = 0; site = null;
    for (const q of sites) { const d = Math.min(...city.landmarks.map(l => Math.hypot(l.x - q.p.x, l.z - q.p.z))); if (d > far) { far = d; site = q; } }
  }
  // Shortcuts: alleys straight through a block, where that beats driving round it.
  const ways = [];
  spots(13, 0, (e, s, side, p) => {
    const nx = -p.tz * side, nz = p.tx * side; let d = WALK + 2;
    for (; d < 125; d += 2) { const x = p.x + nx * d, z = p.z + nz * d; if (landAt(city, x, z) < 6 || Math.abs(baseHeight(x, z) - baseHeight(x - nx * 3, z - nz * 3)) > 1.5) return; if (roadEdge(city, x, z) < 0) break; }
    if (d >= 32 && d < 125) ways.push({ e, s, side, p, nx, nz, d, k: R() });
  });
  ways.sort((a, b) => a.k - b.k).splice(110);
  for (const w of ways) { const o = nearest(city, w.p.x + w.nx * w.d, w.p.z + w.nz * w.d); w.save = o.e === w.e ? -1 : route(city, w.p.x, w.p.z, Math.atan2(w.nx, w.nz), stopOn(o.e, o.s, 1)).length - w.d; }
  for (const { p, nx, nz, d, save } of ways.sort((a, b) => b.save - a.save)) {
    const mx = p.x + nx * d / 2, mz = p.z + nz * d / 2, r = rect(mx, mz, d / 2, 4.8, nx, nz);
    if (save < 45 || city.shortcuts.length >= 16 || city.shortcuts.some(q => Math.hypot(q.x - mx, q.z - mz) < 38) || !free(r)) continue;
    taken.push(r); city.shortcuts.push({ x: mx, z: mz, dx: nx, dz: nz, len: d, a: { x: p.x, z: p.z }, b: { x: p.x + nx * d, z: p.z + nz * d } });
    if (d > 44) city.ramps.push({ x: mx, z: mz, dx: nx, dz: nz, len: 14, w: 7, h: 2, hump: true });
    for (let j = 0; j < city.n; j++) for (let i = 0; i < city.n; i++) { const [u, v] = local(r, i * G - E, j * G - E); if (Math.abs(u) < d / 2 && Math.abs(v) < 8.2) city.path[j * city.n + i] = 1; }
  }
  // Humps down the middle of bigger roads: safe from both directions, airborne at speed.
  for (const e of [...edges].sort(() => R() - 0.5)) {
    const room = e.len - e.cutA - e.cutB - 40; if (city.ramps.filter(q => q.road).length >= 12 || room < 0 || e.w < 9) continue;
    const s = e.cutA + 20 + R() * room, p = pose(e, s), q = pose(e, s + 12), o = pose(e, s - 12);
    if (q.tx * o.tx + q.tz * o.tz < 0.96 || landAt(city, p.x, p.z) < 4 || city.landmarks.some(l => Math.hypot(l.stop.x - p.x, l.stop.z - p.z) < 24) || city.ramps.some(t => Math.hypot(t.x - p.x, t.z - p.z) < 40)) continue;
    city.ramps.push({ x: p.x, z: p.z, dx: p.tx, dz: p.tz, len: 15, w: 3.6, h: 1.9, hump: true, road: true });
  }
  // Ramps sit beside a road, with room to run up and to land.
  const jumps = []; spots(9, WALK + 5.5, (e, s, side, p) => jumps.push({ p, k: R() })); jumps.sort((a, b) => a.k - b.k);
  for (const { p } of jumps) {
    if (city.ramps.filter(q => !q.hump).length >= 16) break;
    const f = R() < 0.5 ? 1 : -1, dx = p.tx * f, dz = p.tz * f, body = rect(p.x, p.z, 7, 4, dx, dz), run = rect(p.x + dx * 3, p.z + dz * 3, 34, 4.5, dx, dz);
    if (city.ramps.some(r => Math.hypot(r.x - p.x, r.z - p.z) < 62) || !clear(body, WALK + 0.2, 6) || !clear(run, -99, 6) || !free(run)) continue;
    taken.push(run); city.ramps.push({ x: p.x, z: p.z, dx, dz, len: 13, w: 7, h: 2.9 });
  }
  // Buildings line the roads, turned to face them.
  const SIZE = { T: () => [17 + R() * 5, 17, 16 + R() * 34, 'tower'], H: () => [10.5 + R() * 4, 12 + R() * 3, 6 + R() * 6, 'house'], D: () => (R() < 0.6 ? [24 + R() * 14, 14, 8 + R() * 3, 'shed'] : [8, 13, 5 + R() * 4, 'crate']) };
  for (const e of edges) for (const side of [-1, 1]) for (let s = 6; s < e.len - 6;) {
    const mid = beside(e, s, side * (e.w + 16)), zone = def.district(mid.x, mid.z);
    if (zone === 'P' || (e.kind === 'dirt' && R() < 0.6)) { s += 9; continue; }
    const [w, d, h, style] = SIZE[zone](), p = beside(e, s + w / 2, side * (e.w + WALK + 0.7 + d / 2)), r = rect(p.x, p.z, w / 2, d / 2, p.tx, p.tz);
    if (s + w > e.len - 4 || !clear(r, WALK + 0.2, 1.5) || !free(r, 0.8)) { s += 4; continue; }
    const hs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => baseHeight(...corner(r, u * r.hw, v * r.hd))), top = Math.max(...hs) + h;
    taken.push(r); const b = { ...r, y0: Math.min(...hs) - 1, top, style, tint: R(), front: -side }; city.buildings.push(b); solid(p.x, p.z, Math.hypot(w, d) / 2 + 3, b);
    s += w + (R() < 0.2 ? 8 : 1.4 + R() * 2);
  }
  for (const e of edges) { let k = 0; for (let s = e.cutA + 5; s < e.len - e.cutB - 3; s += e.kind === 'dirt' ? 46 : 32) { const p = beside(e, s, (k++ % 2 ? 1 : -1) * (e.w + WALK - 0.8)); if (roadEdge(city, p.x, p.z) > 2.4 && free(rect(p.x, p.z, 0.4, 0.4, 1, 0))) post(city.lamps, p.x, p.z, 0.3); } }
  for (let k = 0; k < 2600 && city.trees.length < 420; k++) {
    const x = (R() * 2 - 1) * E, z = (R() * 2 - 1) * E;
    if (roadEdge(city, x, z) < WALK + 1.3 || landAt(city, x, z) < 4 || (def.district(x, z) !== 'P' && R() < 0.35) || !free(rect(x, z, 1.4, 1.4, 1, 0))) continue;
    if (def.crater && Math.hypot(x - def.crater[0], z - def.crater[1]) < def.crater[2] + 4) continue;
    post(city.trees, x, z, 0.5, { s: 0.8 + R() * 0.6, tint: R() });
  }
  spots(23, 2.2, (e, s, side, p) => { if (city.crates.length < 130 && R() < 0.16) for (let k = 0; k < 4; k++) city.crates.push({ x: p.x + p.tx * (k - 1.5) * 1.7, z: p.z + p.tz * (k - 1.5) * 1.7 }); });
}

/** Pushes a circle out of solid scenery and back from the water's edge. */
export function collide(city, x, y, z, r) {
  let best = null;
  const take = (nx, nz, depth) => { if (depth > 0 && (!best || depth > best.depth)) best = { nx, nz, depth }; };
  for (const b of city.solid.get(cellKey(x, z)) || []) {
    if (y > b.top) continue;
    if (b.round) { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 0.001; take(dx / d, dz / d, r + b.r - d); continue; }
    const [u, v] = local(b, x, z), du = u - clamp(u, -b.hw, b.hw), dv = v - clamp(v, -b.hd, b.hd), d = Math.hypot(du, dv);
    let nu, nv, depth;
    if (d > 0) { nu = du / d; nv = dv / d; depth = r - d; } else if (b.hw - Math.abs(u) < b.hd - Math.abs(v)) { nu = Math.sign(u) || 1; nv = 0; depth = b.hw - Math.abs(u) + r; } else { nu = 0; nv = Math.sign(v) || 1; depth = b.hd - Math.abs(v) + r; }
    take(nu * b.c - nv * b.s, nu * b.s + nv * b.c, depth);
  }
  const D = (a, b) => sample(city, 'drive', a, b), room = D(x, z);
  if (room < r) { let nx = D(x + 1.5, z) - D(x - 1.5, z), nz = D(x, z + 1.5) - D(x, z - 1.5); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; take(nx, nz, r - room); }
  return best;
}
export const inBuilding = (city, x, y, z) => (city.solid.get(cellKey(x, z)) || []).some(b => { if (b.round || y > b.top + 0.5) return false; const [u, v] = local(b, x, z); return Math.abs(u) < b.hw + 0.5 && Math.abs(v) < b.hd + 0.5; });

// ---- getting about ---------------------------------------------------------
/** The closest point on any road: { e, s, d, x, z }. */
export function nearest(city, x, z) {
  let best = 1e9, e = null, k = 0;
  for (const q of city.edges) for (let i = 0; i < q.pts.length; i++) { const p = q.pts[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; e = q; k = i; } }
  const p = e.pts[k], s = clamp(k * e.step + (x - p.x) * p.tx + (z - p.z) * p.tz, Math.max(0, k - 1) * e.step, Math.min(e.len, (k + 1) * e.step)), o = pose(e, s);
  return { e, s, d: Math.hypot(o.x - x, o.z - z), x: o.x, z: o.z };
}
export const gripAt = (city, x, z) => (roadEdge(city, x, z) < 1 ? KINDS[nearest(city, x, z).e.kind].grip : 0.85);

/** A kerbside stop: (x, z) on the road, (wx, wz) on the pavement. */
export function stopOn(e, s, side) { const a = beside(e, s, side * (e.w - 3.4)), b = beside(e, s, side * (e.w + 2)); return { e, s, side, x: a.x, z: a.z, wx: b.x, wz: b.z }; }
/** Somewhere to be picked up: on land, off closed roads, and with room to stop clear of ramps. */
export function randomStop(city, R = Math.random) {
  for (;;) {
    const e = city.edges[Math.floor(R() * city.edges.length)], room = e.len - e.cutA - e.cutB - 16;
    if (e.closed || room < 4) continue;
    const q = stopOn(e, e.cutA + 8 + R() * room, R() < 0.5 ? 1 : -1); if (landAt(city, q.wx, q.wz) > 1 && !city.ramps.some(r => Math.hypot(r.x - q.x, r.z - q.z) < r.len / 2 + 11)) return q;
  }
}

const cost = e => e.len + (e.closed ? 500 : 0);
/** Shortest way to a stop, as { length, points } following the bends. */
export function route(city, x, z, heading, dest) {
  let far = city.paths.get(dest);
  if (!far) {                                  // distance to the stop from every junction
    far = city.nodes.map(() => Infinity); far[dest.e.a] = dest.s; far[dest.e.b] = Math.min(far[dest.e.b], dest.e.len - dest.s);
    const open = new Set([dest.e.a, dest.e.b]);
    while (open.size) { let v = -1; for (const o of open) if (v < 0 || far[o] < far[v]) v = o; open.delete(v); for (const { e, dir } of city.nodes[v].ends) { const w = dir > 0 ? e.b : e.a, d = far[v] + cost(e); if (d < far[w]) { far[w] = d; open.add(w); } } }
    city.paths.set(dest, far);
  }
  const at = nearest(city, x, z), pts = [{ x, z }], fx = Math.sin(heading), fz = Math.cos(heading), p = pose(at.e, at.s), ahead = p.tx * fx + p.tz * fz;
  let length = at.d;
  const run = (e, from, to) => { length += Math.abs(to - from); const d = Math.sign(to - from); for (let k = d > 0 ? Math.ceil(from / e.step + 0.4) : Math.floor(from / e.step - 0.4); d && (d > 0 ? k * e.step < to : k * e.step > to); k += d) pts.push(e.pts[k]); const q = pose(e, to); pts.push({ x: q.x, z: q.z }); };
  const turn = d => (d * ahead < -0.2 ? 24 : 0), toA = at.s + far[at.e.a] + turn(-1), toB = at.e.len - at.s + far[at.e.b] + turn(1);
  if (at.e === dest.e && Math.abs(at.s - dest.s) + turn(dest.s - at.s) <= Math.min(toA, toB)) run(at.e, at.s, dest.s);
  else {
    let v = toA < toB ? at.e.a : at.e.b; run(at.e, at.s, toA < toB ? 0 : at.e.len);
    for (let guard = 0; guard < 200; guard++) {
      let next = null, best = v === dest.e.a ? dest.s : v === dest.e.b ? dest.e.len - dest.s : Infinity;
      for (const { e, dir } of city.nodes[v].ends) { const w = dir > 0 ? e.b : e.a, d = cost(e) + far[w]; if (d < best - 1e-6) { best = d; next = { e, dir, w }; } }
      if (!next) break;
      run(next.e, next.dir > 0 ? 0 : next.e.len, next.dir > 0 ? next.e.len : 0); v = next.w;
    }
    run(dest.e, v === dest.e.a && (v !== dest.e.b || dest.s < dest.e.len / 2) ? 0 : dest.e.len, dest.s);
  }
  pts.push({ x: dest.x, z: dest.z });
  return { length, points: pts.filter((q, k) => !k || Math.hypot(q.x - pts[k - 1].x, q.z - pts[k - 1].z) > 0.01) };
}

/** Closes a few roads for repairs, a different set each shift. Returns barrier spots. */
export function roadworks(city, count = 3, R = Math.random) {
  city.paths = new WeakMap(); for (const e of city.edges) e.closed = false;
  const connected = () => { const v0 = city.edges.find(e => !e.closed).a, seen = new Set([v0]), q = [v0]; while (q.length) for (const { e, dir } of city.nodes[q.pop()].ends) { const w = dir > 0 ? e.b : e.a; if (!e.closed && !seen.has(w)) { seen.add(w); q.push(w); } } return seen.size === city.nodes.filter(n => n.ends.length).length; };
  const open = v => city.nodes[v].ends.filter(q => !q.e.closed).length, spots = [];
  for (let tries = 0; tries < 80 && count > 0; tries++) {
    const e = city.edges[Math.floor(R() * city.edges.length)];
    if (e.closed || e.len < 55 || open(e.a) < 3 || open(e.b) < 3 || city.landmarks.some(l => l.stop.e === e)) continue;
    e.closed = true; if (!connected()) { e.closed = false; continue; }
    count--; for (const s of [e.cutA + 4, e.len - e.cutB - 4]) for (let o = -e.w + 1; o <= e.w - 1; o += 2) { const p = beside(e, s, o); spots.push({ x: p.x, z: p.z, turn: Math.atan2(p.tx, p.tz), barrier: true }); }
  }
  return spots;
}
