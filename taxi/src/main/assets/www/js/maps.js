// The towns, as data: where roads go, how the land lies, what the light is like.
// A road is [from, to, { kind, via }] and bends through its `via` points.
// citymap.js turns any of these into a drivable place.

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Half width in metres, and how well tyres hold. */
export const KINDS = {
  avenue: { w: 11, grip: 1 }, street: { w: 9, grip: 1 }, lane: { w: 6.5, grip: 1 }, dirt: { w: 7, grip: 0.5 },
};

export const THEMES = {
  dusk: {
    sky: [[0, '#2a2a66'], [0.25, '#5a4390'], [0.38, '#b3568c'], [0.46, '#f58a78'], [0.5, '#ffc48a'], [1, '#ffc48a']], cloud: ['#ffd0b0', '#e87f9c'], stars: 0.8,
    fog: '#e08a86', sea: '#5f6fa8', hemi: ['#b9a4e8', '#7a5a70', 2.1], sun: ['#ffc08a', 2.9, [-260, 210, 140]], disc: ['#fff3d0', '#ffd9a0', '#ff9a6a'], lit: 0.75, beams: 0.35,
    ground: { T: '#8d7f9c', H: '#a98f8c', P: '#5f8f6b', D: '#85798a', shore: '#c9a58f' }, isles: ['#7c5f8f', '#8f6590', '#6d5a92'], trees: ['#5fa37a', '#79a86b', '#e0905f', '#d9738a'],
  },
  morning: {
    sky: [[0, '#2f7fb8'], [0.28, '#6fb9d6'], [0.42, '#c4e6dc'], [0.48, '#ffe9b8'], [0.5, '#ffdf9e'], [1, '#ffdf9e']], cloud: ['#ffffff', '#fff3d6'], stars: 0,
    fog: '#cfe3d2', sea: '#2f9fa8', hemi: ['#d6f0ff', '#8f7f5a', 2.3], sun: ['#ffe2a8', 3.1, [240, 260, 120]], disc: ['#ffffff', '#fff3c4', '#ffe08a'], lit: 0.15, beams: 0,
    ground: { T: '#b9a88c', H: '#cbb488', P: '#6fa35a', D: '#a8957c', shore: '#efd9a2' }, isles: ['#6f9f8f', '#5f9088', '#84a890'], trees: ['#4f9a55', '#6fb04f', '#3f8a5f', '#8fb84a'],
  },
  night: {
    sky: [[0, '#0b1030'], [0.3, '#18204f'], [0.44, '#2b3a78'], [0.5, '#4a5a98'], [1, '#4a5a98']], cloud: ['#5f70b0', '#3f4c8a'], stars: 1,
    fog: '#33407a', sea: '#1f2c5f', hemi: ['#8fa0ea', '#40406f', 2.2], sun: ['#b8ccff', 1.7, [-200, 270, -150]], disc: ['#ffffff', '#e6eeff', '#8fa8e8'], lit: 1.25, beams: 0.6,
    ground: { T: '#5f6590', H: '#6f6a8a', P: '#3f6f6a', D: '#5a5f80', shore: '#7f7a94' }, isles: ['#28336a', '#2f3a74', '#232c5c'], trees: ['#3f7f78', '#4f8a7a', '#6f6fa8', '#3a6f7f'],
  },
  amber: {
    sky: [[0, '#7a4a5f'], [0.28, '#c9705a'], [0.42, '#f0a55a'], [0.5, '#ffd98a'], [1, '#ffd98a']], cloud: ['#ffe9c0', '#ffb58a'], stars: 0,
    fog: '#edb277', sea: '#8a6f7a', hemi: ['#ffdcb8', '#7a5548', 2.1], sun: ['#ffd08a', 3.0, [270, 190, -130]], disc: ['#fff8dc', '#ffe6a0', '#ffc060'], lit: 0.5, beams: 0.15,
    ground: { T: '#a8806f', H: '#bf8f6f', P: '#8f9450', D: '#97786a', shore: '#e0b583' }, isles: ['#a86f5f', '#b87f62', '#9a6560'], trees: ['#c9803f', '#d9a03f', '#a8602f', '#8f9a45'],
  },
};

/** Landmark shapes, in the order every `landmarks` list below names them. */
export const SHAPES = ['kettle', 'lighthouse', 'umbrellas', 'observatory', 'balloon', 'bell', 'moth', 'clock', 'conservatory', 'noodle', 'boat', 'wheel'];

const mound = (x, z, [cx, cz, r, h]) => { const q = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r); return q < 1 ? h * (1 - q) ** 2 : 0; };
const hills = list => (x, z) => list.reduce((s, m) => s + mound(x, z, m), 0);
const polar = (cx, cz, r, a) => [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
/** Points strictly between t = 0 and 1 along a curve. */
const along = (f, n = 4) => Array.from({ length: n }, (_, k) => f((k + 1) / (n + 1)));
const TAU = Math.PI * 2;

// ---- Wickport: a hill town on a grid, softened by rounded corners and a boulevard
function wickport() {
  const N = 8, S = 76, HALF = 266, at = i => i * S - HALF, id = (i, j) => j * N + i;
  const H = [[0, 0, 0, 0, 0, 0, 0, 0], [0, 4, 8, 5, 3, 6, 3, 0], [0, 8, 17, 9, 5, 13, 6, 0], [0, 5, 11, 20, 9, 7, 4, 0], [0, 3, 6, 9, 15, 5, 8, 0], [0, 7, 4, 6, 7, 16, 8, 0], [0, 3, 8, 3, 4, 8, 4, 0], [0, 0, 0, 0, 0, 0, 0, 0]];
  const nodes = [], edges = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) nodes.push([at(i), at(j)]);
  const gone = new Set(['1,1,x', '4,1,z', '5,3,x', '1,4,z', '3,5,x', '5,5,z', '2,2,z', '4,6,x', '5,1,x', '1,5,x']);
  const corner = (i, j) => (i === 0 || i === N - 1) && (j === 0 || j === N - 1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const [di, dj, k] of [[1, 0, 'x'], [0, 1, 'z']]) {
    const a = i + di, b = j + dj;
    if (a >= N || b >= N || gone.has(`${i},${j},${k}`) || corner(i, j) || corner(a, b)) continue;
    const rim = di ? j === 0 || j === N - 1 : i === 0 || i === N - 1;
    edges.push([id(i, j), id(a, b), { kind: rim ? 'avenue' : (i + j * 3) % 7 === 0 ? 'lane' : 'street' }]);
  }
  // Quarter circles for the corners, about each corner block's inner junction.
  for (const [a, b, cx, cz, q] of [[id(1, 0), id(0, 1), 1, 1, Math.PI], [id(7, 1), id(6, 0), 6, 1, Math.PI / 2], [id(6, 7), id(7, 6), 6, 6, 0], [id(0, 6), id(1, 7), 1, 6, -Math.PI / 2]]) {
    edges.push([a, b, { kind: 'avenue', via: along(u => polar(at(cx), at(cz), S, q + u * Math.PI / 2)) }]);
  }
  for (const [i, j, bend] of [[2, 5, 4], [3, 4, -4], [4, 3, 4]]) edges.push([id(i, j), id(i + 1, j - 1), { kind: 'avenue', via: [[at(i + 0.5) + bend, at(j - 0.5) + bend]] }]);
  const sm = t => t * t * (3 - 2 * t);
  return {
    id: 'wickport', name: 'Wickport', blurb: 'Steep streets and a boulevard that will not go straight.', theme: 'dusk', tree: 'round', nodes, edges,
    land: (x, z) => { const q = 279 - 76, dx = Math.abs(x) - q, dz = Math.abs(z) - q; return 76 - Math.hypot(Math.max(0, dx), Math.max(0, dz)) - Math.min(0, Math.max(dx, dz)); },
    height: (x, z) => {
      const gx = Math.max(0, Math.min(N - 1, (x + HALF) / S)), gz = Math.max(0, Math.min(N - 1, (z + HALF) / S)), i = Math.min(N - 2, gx | 0), j = Math.min(N - 2, gz | 0), u = sm(gx - i), v = sm(gz - j);
      return (H[j][i] * (1 - u) + H[j][i + 1] * u) * (1 - v) + (H[j + 1][i] * (1 - u) + H[j + 1][i + 1] * u) * v;
    },
    district: (x, z) => (Math.abs(x) > 195 && Math.abs(z) > 195 ? 'D' : Math.hypot(x + 40, z) < 130 ? 'T' : Math.sin(x / 47) + Math.sin(z / 41) > 1.25 ? 'P' : 'H'),
    landmarks: ['Kettle Baths', 'Gull Lighthouse', 'Umbrella Market', 'Comet Observatory', 'Balloon Depot', 'Bell Foundry', 'Moth Playhouse', 'Clock Orchard', 'Cactus Conservatory', 'Big Noodle', 'Paper Boat Museum', 'Pier Wheel'],
  };
}

// ---- Cinder Coil: one road wound around a sleepy volcano, with an islet offshore
function cindercoil() {
  const nodes = [], edges = [], add = p => nodes.push(p) - 1;
  const rim = a => 238 + 16 * Math.sin(a * 3 + 0.6) + 8 * Math.sin(a * 5), RN = 10;
  const ring = Array.from({ length: RN }, (_, k) => add(polar(0, 0, rim(k / RN * TAU), k / RN * TAU)));
  ring.forEach((n, k) => edges.push([n, ring[(k + 1) % RN], { kind: 'avenue', via: along(u => { const a = (k + u) / RN * TAU; return polar(0, 0, rim(a), a); }, 6) }]));
  // The coil: just over two turns from the coast road up to the crater.
  const turns = 2.2, K = 11, coilR = u => 182 - 134 * u, coilA = u => 0.32 + u * turns * TAU;
  const coil = Array.from({ length: K + 1 }, (_, k) => add(polar(0, 0, coilR(k / K), coilA(k / K))));
  for (let k = 0; k < K; k++) edges.push([coil[k], coil[k + 1], { kind: k > 7 ? 'lane' : 'street', via: along(u => polar(0, 0, coilR((k + u) / K), coilA((k + u) / K)), 6) }]);
  // Half a lap of the crater, then back down to the coil.
  const top = coil[K], aT = coilA(1), rT = coilR(1), loop = [1, 2].map(k => add(polar(0, 0, rT - 4, aT + k * TAU / 4)));
  [top, ...loop].forEach((n, k, all) => { if (k < 2) edges.push([n, all[k + 1], { kind: 'lane', via: along(u => polar(0, 0, rT - 4 * Math.min(1, k + u), aT + (k + u) * TAU / 4)) }]); });
  // Steep short cuts, each with a kink in it.
  const cut = (a, b, bend, kind = 'lane') => { const [p, q] = [nodes[a], nodes[b]], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); edges.push([a, b, { kind, via: [[p[0] + dx * 0.33 - dz / l * bend, p[1] + dz * 0.33 + dx / l * bend], [p[0] + dx * 0.67 + dz / l * bend, p[1] + dz * 0.67 - dx / l * bend]] }]); };
  cut(ring[0], coil[0], 3, 'street'); cut(coil[0], coil[5], 7); cut(coil[2], coil[7], -7, 'dirt'); cut(coil[4], coil[9], 6); cut(coil[7], loop[0], 3); cut(coil[9], loop[1], 3);
  cut(ring[3], coil[1], 4, 'dirt'); cut(ring[5], coil[2], -5, 'street'); cut(ring[7], coil[3], 5, 'street'); cut(ring[9], coil[4], -5, 'dirt');
  // Islet
  const cx = 372, cz = 22, isl = [3.9, 5.5, 1.57].map(a => add(polar(cx, cz, 38, a)));
  [[0, 1, 3.9, 5.5], [1, 2, 5.5, 1.57 + TAU], [2, 0, 1.57, 3.9]].forEach(([a, b, s, e]) => edges.push([isl[a], isl[b], { kind: 'street', via: along(u => polar(cx, cz, 38, s + (e - s) * u), 5) }]));
  edges.push([ring[3], isl[0], { kind: 'street', via: [[285, -58], [322, -26]] }], [ring[2], isl[1], { kind: 'street', via: [[290, 96], [325, 70]] }]);
  const wob = a => 262 + 16 * Math.sin(a * 3 + 0.6) + 8 * Math.sin(a * 5) + 5 * Math.sin(a * 9);
  return {
    id: 'cindercoil', name: 'Cinder Coil', blurb: 'One road, wound twice around a volcano. Short cuts are steep.', theme: 'morning', tree: 'palm', nodes, edges,
    land: (x, z) => Math.max(wob(Math.atan2(x, z)) - Math.hypot(x, z), 64 - Math.hypot(x - cx, z - cz)),
    height: (x, z) => mound(x, z, [0, 0, 250, 54]) - mound(x, z, [0, 0, 34, 16]) + mound(x, z, [cx, cz, 55, 5]),
    district: (x, z) => { const r = Math.hypot(x, z); return r < 60 ? 'P' : r > 330 ? 'H' : r < 150 ? (Math.sin(x / 31) * Math.sin(z / 37) > 0.1 ? 'H' : 'P') : Math.atan2(x, z) > 1.9 ? 'D' : Math.sin(Math.atan2(x, z) * 4) > 0.75 ? 'P' : 'H'; }, crater: [0, 0, 20],
    landmarks: ['Steam Baths', 'Old Ember Light', 'Parasol Beach', 'Crater Watch', 'Thermal Balloons', 'Fire Bell', 'Glow Moth Garden', 'Siesta Clock', 'Orchid Dome', 'Ladle & Lava', 'Driftwood Hall', 'Trade Wind Wheel'],
  };
}

// ---- Marrowmere: two round towns either side of a river, joined by bridges
function marrowmere() {
  const nodes = [], edges = [], add = p => nodes.push(p) - 1;
  const hub = (cx, cz, r1, n1, r2, n2, turn, swirl) => {
    const wob = a => r2 + 12 * Math.sin(a * 2 + turn) + 7 * Math.sin(a * 3), A1 = k => turn + k / n1 * TAU, A2 = k => turn + swirl + k / n2 * TAU;
    const inner = Array.from({ length: n1 }, (_, k) => add(polar(cx, cz, r1, A1(k)))), outer = Array.from({ length: n2 }, (_, k) => add(polar(cx, cz, wob(A2(k)), A2(k))));
    inner.forEach((n, k) => edges.push([n, inner[(k + 1) % n1], { kind: 'street', via: along(u => polar(cx, cz, r1, A1(k + u)), 5) }]));
    outer.forEach((n, k) => edges.push([n, outer[(k + 1) % n2], { kind: 'avenue', via: along(u => polar(cx, cz, wob(A2(k + u)), A2(k + u)), 6) }]));
    inner.forEach((n, k) => { const m = k * n2 / n1; edges.push([n, outer[m], { kind: k % 2 ? 'lane' : 'street', via: along(u => polar(cx, cz, r1 + (wob(A2(m)) - r1) * u, A1(k) + swirl * u * u * (3 - 2 * u)), 4) }]); });
    return outer;
  };
  const w = hub(-168, -10, 46, 4, 128, 8, 0.3, 0.55), e = hub(168, 14, 46, 5, 122, 10, 0.1, -0.5);
  const near = (list, x, z) => list.reduce((a, b) => (Math.hypot(nodes[a][0] - x, nodes[a][1] - z) < Math.hypot(nodes[b][0] - x, nodes[b][1] - z) ? a : b));
  // Three bridges over the river, then the long ways round.
  const link = (p, q, kind, via) => edges.push([near(w, ...p), near(e, ...q), { kind, via }]);
  link([-45, -55], [50, -40], 'avenue', [[0, -52]]); link([-50, 50], [55, 55], 'street', [[0, 70]]);
  link([-110, -140], [130, -110], 'avenue', [[-85, -205], [-10, -232], [80, -198]]);
  link([-150, 130], [140, 135], 'dirt', [[-150, 185], [-108, 222], [-60, 196], [-12, 214], [36, 240], [88, 214], [128, 190]]);
  const river = z => 26 * Math.sin(z / 58) + 6;
  return {
    id: 'marrowmere', name: 'Marrowmere', blurb: 'Roundabouts, bridges, and a dirt track across the marsh.', theme: 'night', tree: 'pine', nodes, edges,
    land: (x, z) => { const blob = Math.max(168 - Math.hypot(x + 168, z + 10), 162 - Math.hypot(x - 168, z - 14), 60 - Math.hypot(x + 105, z - 212), 52 - Math.hypot(x - 60, z - 222), 58 - Math.hypot(x + 10, z + 236)); return Math.min(blob, Math.abs(x - river(z)) - 21 + (z < -170 || z > 165 ? 60 : 0)); },
    height: hills([[-168, -10, 90, 9], [168, 14, 95, 12], [-250, 60, 80, 7], [240, -60, 80, 8]]),
    district: (x, z) => { const d = Math.min(Math.hypot(x + 168, z + 10), Math.hypot(x - 168, z - 14)); return d < 40 ? 'P' : d < 88 ? 'T' : z > 170 || z < -180 ? 'P' : Math.sin(x / 33) + Math.cos(z / 29) > 1.45 ? 'P' : Math.abs(x) < 70 ? 'D' : 'H'; },
    landmarks: ['Midnight Kettle', 'Marsh Light', 'Lantern Market', 'Moon Glass', 'Quiet Balloons', 'Curfew Bell', 'Moth Opera', 'Slow Clock', 'Night Garden', 'Noodle Bridge House', 'Ferry Office', 'River Wheel'],
  };
}

// ---- Uncharted: a different town for every seed
const A = ['Little', 'Upper', 'Nether', 'Old', 'East', 'Far', 'Lower', 'Great', 'Saint', 'New'], B = ['Wex', 'Thrum', 'Bramble', 'Pell', 'Quor', 'Hazel', 'Dun', 'Mossel', 'Tarn', 'Ister', 'Candle', 'Fenn'], CC = ['combe', 'wick', 'mouth', 'stead', 'holm', 'ferry', 'bury', 'ness', 'gate', 'moor'];
const NOUN = ['Baths', 'Light', 'Market', 'Observatory', 'Balloons', 'Belfry', 'Playhouse', 'Clock', 'Glasshouse', 'Noodles', 'Boathouse', 'Wheel'], ADJ = ['Crooked', 'Velvet', 'Whistling', 'Copper', 'Lost', 'Honey', 'Thunder', 'Paper', 'Marble', 'Wandering', 'Peppermint', 'Sleepy', 'Golden', 'Hollow', 'Salty', 'Electric'];

function draft(seed) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)], n = 6 + Math.floor(R() * 2), S = 88 + R() * 10, half = (n - 1) / 2 * S, reach = half * 1.42;
  // Draw a plain grid, then bend space: every road curves and none can cross.
  const swirl = (R() < 0.5 ? -1 : 1) * (0.25 + R() * 0.75), a1 = 10 + R() * 14, a2 = 10 + R() * 14, k1 = (1 + R()) * 0.011, k2 = (1 + R()) * 0.011, p1 = R() * 6, p2 = R() * 6;
  const warp = (x, z) => { const r = Math.min(1, Math.hypot(x, z) / reach), a = swirl * (1 - r * r) ** 2, c = Math.cos(a), s = Math.sin(a); const X = x * c - z * s, Z = x * s + z * c; return [X + a1 * Math.sin(Z * k1 + p1), Z + a2 * Math.sin(X * k2 + p2)]; };
  const at = i => i * S - half, id = (i, j) => j * n + i, nodes = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) nodes.push(warp(at(i), at(j)));
  const line = () => pick(['avenue', 'street', 'street', 'lane', 'dirt']), kx = Array.from({ length: n }, line), kz = Array.from({ length: n }, line);
  let edges = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const [di, dj] of [[1, 0], [0, 1]]) if (i + di < n && j + dj < n) edges.push([id(i, j), id(i + di, j + dj), { kind: di ? kx[j] : kz[i], via: along(u => warp(at(i + di * u), at(j + dj * u)), 5) }]);
  // Knock out roads while every junction still has two ways out and nothing is cut off.
  const linked = list => { const seen = new Set([0]), q = [0]; while (q.length) { const v = q.pop(); for (const [a, b] of list) for (const [s, t] of [[a, b], [b, a]]) if (s === v && !seen.has(t)) { seen.add(t); q.push(t); } } return seen.size === n * n; };
  for (let left = Math.round(edges.length * (0.16 + R() * 0.12)), tries = 0; left > 0 && tries < 200; tries++) {
    const e = pick(edges), rest = edges.filter(k => k !== e), deg = v => rest.filter(k => k[0] === v || k[1] === v).length;
    if (deg(e[0]) >= 2 && deg(e[1]) >= 2 && linked(rest)) { edges = rest; left--; }
  }
  const hs = Array.from({ length: 5 + Math.floor(R() * 5) }, () => [(R() - 0.5) * half * 1.7, (R() - 0.5) * half * 1.7, 95 + R() * 80, 6 + R() * 13]), pile = hills(hs), rise = (x, z) => 26 * (1 - Math.exp(-pile(x, z) / 26));
  // Perhaps a river, wandering through between two rows of junctions.
  const wet = R() < 0.65, rx = (Math.floor(R() * (n - 3)) + 1.5) * S - half, flip = R() < 0.5, shore = R() * 6, theme = pick(Object.keys(THEMES)), parks = R() * 6;
  const bank = [];
  if (wet) for (let t = -half - 160; t <= half + 160; t += 10) bank.push(flip ? warp(t, rx) : warp(rx, t));
  const names = ADJ.map(w => [R(), w]).sort((a, b) => a[0] - b[0]).map(w => w[1]);
  return {
    id: 'uncharted', seed, name: `${pick(A)} ${pick(B)}${pick(CC)}`, blurb: 'Freshly surveyed. Nobody has driven these roads before.', theme, tree: pick(['round', 'palm', 'pine']), nodes, edges,
    land: (x, z) => {
      const q = half - 40, dx = Math.abs(x) - q, dz = Math.abs(z) - q, a = Math.atan2(x, z);
      const l = 66 + 9 * Math.sin(a * 3 + shore) + 6 * Math.sin(a * 7 + shore) - Math.hypot(Math.max(0, dx), Math.max(0, dz)) - Math.min(0, Math.max(dx, dz));
      if (!wet) return l;
      let d = 1e9; for (const p of bank) d = Math.min(d, (p[0] - x) ** 2 + (p[1] - z) ** 2); return Math.min(l, Math.sqrt(d) - 15);
    },
    height: rise,
    district: (x, z) => { const r = Math.hypot(x, z) / half; return Math.sin(x / 43 + parks) + Math.sin(z / 39 + parks) > 1.2 ? 'P' : r < 0.42 ? 'T' : r > 1.12 ? 'D' : 'H'; },
    landmarks: NOUN.map((w, i) => `${names[i]} ${w}`),
  };
}

export const MAPS = [
  { id: 'wickport', make: wickport }, { id: 'cindercoil', make: cindercoil }, { id: 'marrowmere', make: marrowmere }, { id: 'uncharted', make: draft },
];
export const defineMap = (id, seed = 1) => (MAPS.find(m => m.id === id) || MAPS[0]).make(seed);
