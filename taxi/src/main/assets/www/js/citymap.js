// The town of Wickport as plain data: hills, blocks, colliders, routes.
// No rendering here, so it can be unit tested in Node.

export const N = 8;            // intersections per side
export const S = 76;           // distance between intersections
export const ROAD = 9;         // half width of a road
export const WALK = 13;        // road centre line to building line
export const LANE = 4.5;       // lane centre, offset from the road centre line
export const HALF = ((N - 1) * S) / 2;
export const LIMIT = HALF + WALK - 1.5; // sea wall

export const node = i => i * S - HALF;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Height of every intersection. The waterfront is flat, the middle is not.
const HILLS = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 4, 8, 5, 3, 6, 3, 0],
  [0, 8, 17, 9, 5, 13, 6, 0],
  [0, 5, 11, 20, 9, 7, 4, 0],
  [0, 3, 6, 9, 15, 5, 8, 0],
  [0, 7, 4, 6, 7, 16, 8, 0],
  [0, 3, 8, 3, 4, 8, 4, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

// T towers, H houses, P park, L landmark, D docks
const PLAN = ['DHLDHLD', 'LHPTHHH', 'HTTLTPL', 'LTPTLTH', 'HHLTTPH', 'HPHLHHL', 'DLHHDLD'];

const LANDMARKS = [
  ['Kettle Baths', 'kettle', 's'], ['Gull Lighthouse', 'lighthouse', 's'],
  ['Umbrella Market', 'umbrellas', 'e'], ['Comet Observatory', 'observatory', 's'],
  ['Balloon Depot', 'balloon', 'w'], ['Bell Foundry', 'bell', 'e'],
  ['Moth Playhouse', 'moth', 'n'], ['Clock Orchard', 'clock', 's'],
  ['Cactus Conservatory', 'conservatory', 'n'], ['Big Noodle', 'noodle', 'w'],
  ['Paper Boat Museum', 'boat', 'n'], ['Pier Wheel', 'wheel', 'n'],
];

export const ramps = [];
const smooth = t => t * t * (3 - 2 * t);

export function baseHeight(x, z) {
  const gx = clamp((x + HALF) / S, 0, N - 1), gz = clamp((z + HALF) / S, 0, N - 1);
  const i = Math.min(N - 2, Math.floor(gx)), j = Math.min(N - 2, Math.floor(gz));
  const u = smooth(gx - i), v = smooth(gz - j);
  const a = HILLS[j][i] * (1 - u) + HILLS[j][i + 1] * u;
  const b = HILLS[j + 1][i] * (1 - u) + HILLS[j + 1][i + 1] * u;
  return a * (1 - v) + b * v;
}

export function heightAt(x, z) {
  let h = baseHeight(x, z);
  for (const r of ramps) {
    const ox = x - r.x, oz = z - r.z;
    const u = ox * r.dx + oz * r.dz, v = ox * r.dz - oz * r.dx;
    if (Math.abs(u) <= r.len / 2 && Math.abs(v) <= r.w / 2) h += r.h * (u / r.len + 0.5);
  }
  return h;
}

const cellOf = v => clamp(Math.floor((v + HALF) / S), 0, N - 2);

export function onRoad(x, z) {
  const d = v => Math.abs(v - node(clamp(Math.round((v + HALF) / S), 0, N - 1)));
  return Math.min(d(x), d(z)) < ROAD;
}

/** Kerbside stop halfway along one side of block (i, j). */
function stopAt(i, j, side, t = 0.5) {
  const cx = node(i) + S * t, cz = node(j) + S * t, k = ROAD - 3.5;
  if (side === 'n') return { x: cx, z: node(j) + k, axis: 'x', wx: cx, wz: node(j) + 11 };
  if (side === 's') return { x: cx, z: node(j + 1) - k, axis: 'x', wx: cx, wz: node(j + 1) - 11 };
  if (side === 'w') return { x: node(i) + k, z: cz, axis: 'z', wx: node(i) + 11, wz: cz };
  return { x: node(i + 1) - k, z: cz, axis: 'z', wx: node(i + 1) - 11, wz: cz };
}

export function buildCity(seed = 11) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)];
  const cells = Array.from({ length: (N - 1) * (N - 1) }, () => ({ boxes: [], circles: [] }));
  const city = { blocks: [], buildings: [], trees: [], lamps: [], landmarks: [], crates: [], cells };
  ramps.length = 0;

  const at = (x, z) => cells[cellOf(z) * (N - 1) + cellOf(x)];
  const building = (x, z, w, d, h, style) => {
    const xs = [x - w / 2, x + w / 2], zs = [z - d / 2, z + d / 2];
    const cs = xs.flatMap(a => zs.map(b => baseHeight(a, b)));
    const y0 = Math.min(...cs) - 1, top = Math.max(...cs) + h;
    city.buildings.push({ x, z, w, d, y0, top, style, tint: R() });
    at(x, z).boxes.push({ x0: xs[0], x1: xs[1], z0: zs[0], z1: zs[1], top });
  };
  const post = (list, x, z, r, extra) => {
    list.push({ x, z, y: baseHeight(x, z), ...extra });
    at(x, z).circles.push({ x, z, r, top: baseHeight(x, z) + 6 });
  };
  const tree = (x, z) => post(city.trees, x, z, 0.5, { s: 0.8 + R() * 0.6, tint: R() });

  let li = 0;
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const kind = PLAN[j][i], cx = node(i) + S / 2, cz = node(j) + S / 2;
    city.blocks.push({ i, j, kind, cx, cz });
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      post(city.lamps, cx + a * (S / 2 - 12), cz + b * (S / 2 - 12), 0.3);
    }
    if (kind === 'T') {
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        building(cx + a * 14.5, cz + b * 14.5, 20, 20, 16 + R() * 34, 'tower');
      }
    } else if (kind === 'H') {
      for (const a of [-1, 0, 1]) for (const b of [-1, 1]) {
        if (R() < 0.12) { tree(cx + a * 18, cz + b * 16); continue; }
        building(cx + a * 18, cz + b * 15.5, 12 + R() * 1.5, 16 + R() * 2, 6 + R() * 6, 'house');
      }
    } else if (kind === 'D') {
      building(cx, cz - 15, 44, 14, 9, 'shed');
      building(cx - 16, cz + 14, 8, 16, 5, 'crate');
      building(cx - 4, cz + 17, 8, 10, 8, 'crate');
      ramps.push({ x: cx + 13, z: cz + 10, dx: 0, dz: 1, len: 13, w: 7, h: 2.8 });
    } else if (kind === 'P') {
      const alongX = (i + j) % 2 === 0;
      ramps.push({ x: cx, z: cz, dx: alongX ? 1 : 0, dz: alongX ? 0 : 1, len: 14, w: 8, h: 3.2 });
      for (let k = 0; k < 16; k++) {
        const x = cx + (R() - 0.5) * 48, z = cz + (R() - 0.5) * 48;
        const across = alongX ? z - cz : x - cx;
        if (Math.abs(across) > 7) tree(x, z);
      }
    } else {
      const [name, shape, side] = LANDMARKS[li++];
      city.landmarks.push({ name, shape, x: cx, z: cz, y: baseHeight(cx, cz), stop: stopAt(i, j, side) });
      at(cx, cz).circles.push({ x: cx, z: cz, r: 10, top: 40 });
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tree(cx + a * 21, cz + b * 21);
    }
    // Things to knock over, stacked at the kerb.
    if (R() < 0.75) {
      const s = stopAt(i, j, pick(['n', 's', 'e', 'w']), pick([0.28, 0.72]));
      for (let k = 0; k < 4; k++) {
        const o = (k - 1.5) * 1.7;
        city.crates.push({ x: s.wx + (s.axis === 'x' ? o : 0), z: s.wz + (s.axis === 'z' ? o : 0) });
      }
    }
  }
  return city;
}

/** Pushes a circle out of solid scenery. Returns the contact normal and depth, or null. */
export function collide(city, x, y, z, r) {
  const cell = city.cells[cellOf(z) * (N - 1) + cellOf(x)];
  let best = null;
  const take = (nx, nz, depth) => { if (depth > 0 && (!best || depth > best.depth)) best = { nx, nz, depth }; };
  for (const b of cell.boxes) {
    if (y > b.top) continue;
    const px = clamp(x, b.x0, b.x1), pz = clamp(z, b.z0, b.z1);
    const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
    if (d > 0) { if (d < r) take(dx / d, dz / d, r - d); continue; }
    const sides = [[-1, 0, x - b.x0], [1, 0, b.x1 - x], [0, -1, z - b.z0], [0, 1, b.z1 - z]];
    const s = sides.reduce((a, c) => (c[2] < a[2] ? c : a));
    take(s[0], s[1], s[2] + r);
  }
  for (const c of cell.circles) {
    if (y > c.top) continue;
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 0.001;
    if (d < r + c.r) take(dx / d, dz / d, r + c.r - d);
  }
  const L = LIMIT - r;
  if (x > L) take(-1, 0, x - L);
  if (x < -L) take(1, 0, -L - x);
  if (z > L) take(0, -1, z - L);
  if (z < -L) take(0, 1, -L - z);
  return best;
}

export const inBuilding = (city, x, y, z) =>
  city.cells[cellOf(z) * (N - 1) + cellOf(x)].boxes.some(
    b => x > b.x0 - 0.5 && x < b.x1 + 0.5 && z > b.z0 - 0.5 && z < b.z1 + 0.5 && y < b.top + 0.5);

export function randomStop(R) {
  const i = Math.floor(R() * (N - 1)), j = Math.floor(R() * (N - 1));
  return stopAt(i, j, 'nsew'[Math.floor(R() * 4)], 0.35 + R() * 0.3);
}

/**
 * Driving route from a position to a kerbside stop, as a polyline along road
 * centre lines. The grid is complete, so the best path is always an L or a Z:
 * only the first and last intersections need choosing.
 */
export function route(x, z, heading, dest) {
  const near = v => clamp(Math.round((v + HALF) / S), 0, N - 1);
  const ends = (px, pz, axis) => {
    const along = axis === 'x' ? px : pz, line = near(axis === 'x' ? pz : px);
    const a = clamp(Math.floor((along + HALF) / S), 0, N - 2);
    return [a, a + 1].map(k => (axis === 'x' ? { i: k, j: line } : { i: line, j: k }));
  };
  const dxl = Math.abs(x - node(near(x))), dzl = Math.abs(z - node(near(z)));
  const crossing = dxl < ROAD && dzl < ROAD;
  const axis = dzl <= dxl ? 'x' : 'z';
  const start = axis === 'x' ? { x, z: node(near(z)) } : { x: node(near(x)), z };
  const dLine = dest.axis === 'x' ? { x: dest.x, z: node(near(dest.z)) } : { x: node(near(dest.x)), z: dest.z };
  const to = ends(dest.x, dest.z, dest.axis);
  const from = crossing ? [{ i: near(x), j: near(z) }] : ends(start.x, start.z, axis);
  const pos = n => ({ x: node(n.i), z: node(n.j) });
  const man = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
  const fx = Math.sin(heading), fz = Math.cos(heading);

  let best = null;
  const offer = (pts, first) => {
    let len = 0;
    for (let k = 1; k < pts.length; k++) len += man(pts[k - 1], pts[k]);
    const facing = (first.x - x) * fx + (first.z - z) * fz;
    const cost = len + (facing < 0 ? 24 : 0) + pts.length * 2;
    if (!best || cost < best.cost) best = { cost, length: len, points: pts };
  };
  const sameLine = axis === dest.axis && (axis === 'x' ? start.z === dLine.z : start.x === dLine.x);
  if (sameLine && man(start, dLine) < S) offer([start, dLine, { x: dest.x, z: dest.z }], dLine);
  for (const a of from) for (const b of to) {
    const A = pos(a), B = pos(b);
    const head = crossing ? [{ x, z }, A] : [start, A];
    const tail = [B, dLine, { x: dest.x, z: dest.z }];
    if (a.i === b.i || a.j === b.j) offer([...head, ...tail], A === B ? dLine : crossing ? B : A);
    else for (const M of [{ x: A.x, z: B.z }, { x: B.x, z: A.z }]) offer([...head, M, ...tail], crossing ? M : A);
  }
  // Drop zero-length hops so callers can take directions safely.
  best.points = best.points.filter((p, k, all) => k === 0 || man(p, all[k - 1]) > 0.01);
  return best;
}
