import { Curator } from './guards.js';

// The city of Saltmarrow as plain data. Units are metres, Y is up, -Z is north.
// A 5x5 grid of blocks, 24 m apart, each with a 16x16 m building and 8 m streets.
export const PITCH = 24, HALF = 8, EDGE = 64;
const at = (i, j) => [i * PITCH, j * PITCH];

// Building heights by block. Missing blocks are the plaza, museum, park (2,1) and market (2,-2).
const HEIGHTS = {
  '-2,2': 9, '-1,2': 7, '0,2': 8, '1,2': 10, '2,2': 7,
  '-2,1': 12, '-1,1': 8, '0,1': 6, '1,1': 9,
  '-2,0': 8, '-1,0': 10, '1,0': 8, '2,0': 12,
  '-2,-1': 10, '-1,-1': 12, '1,-1': 10, '2,-1': 9,
  '-2,-2': 11, '-1,-2': 8, '1,-2': 12,
};
// Each quarter has its own architecture, colours and clutter.
export const district = (i, j) => (i === -2 && j > -2 ? 'docks' : j === -2 && i < 0 ? 'works' : j === 2 && i > 0 || i === 1 && j === -2 || i === 2 && j === 0 ? 'lantern' : 'old');
const NO_CLUTTER = ['-2,2', '-2,0', '-2,-2', '-1,-2', '2,2', '1,-2'];
export const roofY = (i, j) => HEIGHTS[`${i},${j}`];

export function buildLevel() {
  const boxes = [], pipes = [], buildings = [], awnings = [], gables = [], hides = [];
  const box = (x0, y0, z0, x1, y1, z1, kind, tag) => {
    const b = { x0, y0, z0, x1, y1, z1, kind, tag };
    boxes.push(b);
    return b;
  };
  const block = (cx, cz, w, h, d, kind, y = 0) =>
    box(cx - w / 2, y, cz - d / 2, cx + w / 2, y + h, cz + d / 2, kind);

  box(-90, -2, -90, 90, 0, 90, 'ground');

  let n = 0;
  for (const key in HEIGHTS) {
    const [i, j] = key.split(',').map(Number), [x, z] = at(i, j), h = HEIGHTS[key];
    block(x, z, 16, h, 16, 'building');
    buildings.push({ i, j, x, z, h, n: n++ });
    // Two drainpipes each, so every roof can be reached from the street.
    const s = (i + j) % 2 ? 1 : -1;
    pipes.push({ x: x + 5 * s, z: z + HALF, nx: 0, nz: 1, y0: 0, y1: h });
    pipes.push({ x: x + HALF * s, z: z - 4 * s, nx: s, nz: 0, y0: 0, y1: h });
    // Chimneys and roof huts, kept clear of wire ends and mission props.
    // Shop awnings are trampolines: one low on the south face, a higher one on tall buildings, one round the side.
    const awn = (ax, y, az, nx, nz, w = 4.9) => awnings.push({ x: ax + nx * 0.8, y, z: az + nz * 0.8, w: nx ? 1.7 : w, d: nx ? w : 1.7, nx, nz, n: awnings.length });
    awn(x - 1, 3.5, z + HALF, 0, 1);
    if (h >= 9) awn(x - 5 * s, 6.5, z + HALF, 0, 1, 3.4);
    awn(x - HALF * s, 3.5, z, -s, 0);
    if (NO_CLUTTER.includes(key)) continue;
    block(x - 5.5, z - 5.5, 1.4, 1.8, 1.4, 'chimney', h);
    block(x + 5.6, z + 5, 1.4, 1.5, 1.4, 'chimney', h);
    if (!['1,1', '0,2', '-2,1', '2,0', '-1,-1', '1,0'].includes(key)) block(x + 2, z - 3, 3.2, 2.2, 2.6, 'hut', h);
  }

  // Pitched roofs climb in small steps, drawn as one smooth slope.
  const gable = (i, j, axis, rise = 2.4) => {
    const [x, z] = at(i, j), y = roofY(i, j), n = 8;
    for (let k = 0; k < n; k++) { const w = 2 * (6.8 - k * 0.8); block(x, z, axis === 'z' ? w : 15, rise / n, axis === 'z' ? 15 : w, 'slope', y + (k * rise) / n); }
    gables.push({ x, y, z, axis, rise, glass: i === -1 });
  };
  gable(-2, 2, 'z'); gable(-1, -2, 'x');
  // Docks: stacked containers and a quayside crane you can climb.
  block(-51, 2, 2.6, 2.4, 6, 'container', 8); block(-45, -3.5, 6, 2.4, 2.6, 'container', 8); block(-45.6, -3.5, 4.4, 2.4, 2.6, 'container', 10.4);
  box(-57.5, 0, 11, -55.5, 16, 13, 'crane'); box(-63.4, 16, 11.2, -40, 16.5, 12.8, 'crane');
  pipes.push({ x: -56.5, z: 13, nx: 0, nz: 1, y0: 0, y1: 16.5 });
  // Works: smokestacks.
  for (const [x, z] of [[-52, -45], [-44, -52]]) { block(x, z, 2, 7, 2, 'stack', 11); pipes.push({ x: x + 1, z, nx: 1, nz: 0, y0: 11, y1: 18 }); }
  // Lantern quarter: tiered pagoda roofs.
  for (const [i, j, tiers] of [[2, 2, [[9.4, 3], [5.4, 2.8]]], [1, -2, [[7, 2.8]]]]) {
    const [x, z] = at(i, j); let y = roofY(i, j);
    for (const [w, h] of tiers) { block(x, z, w, h, w, 'tier', y); y += h; }
  }
  // Park on block 2,1 and market on block 2,-2.
  block(48, 24, 5, 0.45, 5, 'pond');
  for (const [x, z] of [[43, 19], [53, 19], [43, 29.5], [53, 29.5], [48, 30.5]]) block(x, z, 0.7, 4.5, 0.7, 'trunk');
  for (const [x, z, w, d] of [[48, 17, 5, 0.9], [40.8, 24, 0.9, 6], [55.3, 24, 0.9, 6]]) block(x, z, w, 1.2, d, 'hedge');
  for (const [x, z] of [[44, -52], [52, -52], [44, -44], [52, -44]]) {
    block(x, z, 3.2, 1, 1.3, 'stall'); awnings.push({ x, y: 2.9, z, w: 4, d: 2.8, nx: 0, nz: 0, n: awnings.length });
  }

  // Clock tower on block 1,1.
  box(20, 9, 20, 28, 19, 28, 'tower');
  pipes.push({ x: 22, z: 28, nx: 0, nz: 1, y0: 9, y1: 19 });
  pipes.push({ x: 20, z: 26, nx: -1, nz: 0, y0: 9, y1: 19 });

  // The city is walled in by taller blocks, except to the west, where it meets the sea.
  for (let k = -3; k <= 3; k++) {
    const h = 15 + ((k * 7 + 21) % 5) * 2;
    block(k * 22, -74, 22, h, 20, 'rim'); block(k * 22, 74, 22, h + 2, 20, 'rim');
    block(74, k * 18, 20, h + 3, 18, 'rim');
  }

  // Museum: hollow, 20x40 m, entered by skylight and left by the front door.
  const M = 'museum';
  box(-10, 0, -56, -9, 8, -16, M); box(9, 0, -56, 10, 8, -16, M);
  box(-9, 0, -56, 9, 8, -55, M);
  box(-9, 0, -17, -2, 8, -16, M); box(2, 0, -17, 9, 8, -16, M); box(-2, 4, -17, 2, 8, -16, M);
  box(-9, 7.5, -55, 9, 8, -24, 'mroof'); box(-9, 7.5, -19, 9, 8, -17, 'mroof');
  box(-9, 7.5, -24, -2.5, 8, -19, 'mroof'); box(2.5, 7.5, -24, 9, 8, -19, 'mroof');
  box(-2.5, 7.5, -24, 2.5, 8, -19, 'skylight', 'skylight');
  box(-2, 0, -16.8, 2, 4, -16.2, 'door', 'door');
  box(-9, 0, -29.5, 3, 7.5, -29, M); box(-3, 0, -43.5, 9, 7.5, -43, M);
  for (const [x, z] of [[-5.5, -23], [5.5, -23], [-5, -36], [0, -36], [5, -36], [-5.5, -51]]) block(x, z, 1.8, 1.3, 1.8, 'case');
  block(5, -52, 1.6, 1.1, 1.6, 'plinth');
  pipes.push({ x: -10, z: -46, nx: -1, nz: 0, y0: 0, y1: 8 }, { x: 10, z: -24, nx: 1, nz: 0, y0: 0, y1: 8 });

  // Plaza statue.
  block(0, 0, 4, 1.2, 4, 'plinth'); block(0, 0, 1.6, 4.3, 1.6, 'statue', 1.2);

  // Street clutter, useful as cover.
  for (const [x, z, w, h, d] of [[-10, 14, 2, 1.3, 2], [10, -13, 2, 1.3, 2], [33, 12, 1.6, 1.3, 3.4], [-33.5, 33, 1.5, 1.3, 3.5],
    [14.3, 33, 1.5, 1.3, 3.4], [-14.3, -33, 1.5, 1.3, 3.4], [57.5, -6, 1.6, 1.3, 3], [-57.5, 20, 1.6, 1.3, 3], [4, 57.5, 3.4, 1.3, 1.6], [23.5, -33, 3, 1.3, 1.6]])
    block(x, z, w, h, d, 'crate');

  // Places to hide. Guards check some of them when they're hunting.
  const hide = (x, z, kind, y = 0) => { block(x, z, 1.2, 1.1, 1.2, 'hide', y); hides.push({ x, y, z, kind }); };
  for (const [x, z] of [[-15, 26], [9, 30], [15, 21], [-9.1, 46], [15, -29], [-15, -28], [33.1, -20], [33.1, 5], [-33.1, 5], [-39, 28], [-39, -30], [20, -39], [-22, -39], [26, 39]]) hide(x, z, 'bin');
  for (const [x, z] of [[46, 27.8], [48, -54.5], [41, -48], [-57.5, 26]]) hide(x, z, 'hay');
  for (const [x, z] of [[-8.2, -23], [8.2, -36], [-2, -54.2]]) hide(x, z, 'urn');
  hide(-54, 29, 'bin', 12); hide(42, 5.6, 'bin', 12); hide(-30, -18, 'bin', 12);

  // Street lamps light the corners. Breaking one leaves a patch of dark.
  const lamps = [];
  for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) for (const q of [9, 15]) {
    const x = i * 24 + q, z = j * 24 + q;
    if (Math.abs(x) < 10.5 && z < -15.5) continue;
    lamps.push({ x, y: 0, z, on: true });
  }
  lamps.push({ x: 48, y: 0, z: -48, on: true }, { x: 45, y: 0, z: 21, on: true });

  const wire = (ax, ay, az, bx, by, bz, sag = 0.5) => ({ ax, ay, az, bx, by, bz, sag, len: Math.hypot(bx - ax, bz - az) });
  const wires = [
    wire(7.4, 8.4, 44, 16.6, 10.4, 44),
    wire(-16.6, 10.4, 4, 16.6, 8.4, 4, 1),
    wire(9.4, 8.4, -28, 16.6, 10.4, -28),
    wire(-9.4, 8.4, -28, -16.6, 12.4, -28),
    wire(28, 9.4, 16.6, 28, 8.4, 7.4),
    wire(20.6, 19.4, 22, 7.4, 6.4, 22, 0.8),
    wire(-40.6, 12.4, 22, -31.4, 8.4, 22),
    wire(48, 12.4, -7.4, 48, 9.4, -16.6),
    wire(-24, 7.4, 40.6, -24, 8.4, 31.4),
    wire(-46, 10.4, -31.4, -46, 11.4, -40.6),
  ];
  // Points you can perch on. `base` is where the pole stands.
  const spire = (x, y, z, base = 0) => ({ x, y, z, base });
  const spires = [
    spire(0, 8, 11.5), spire(0, 9, 0, 5.5), spire(0, 9, -11),
    spire(-9, 8, 0), spire(24, 23.5, 24, 19),
    spire(-36, 11, 2), spire(36, 11, -22), spire(-12, 9.5, 26), spire(12, 8.5, 28),
    spire(-36, 10.5, 46), spire(36, 10, 46), spire(-22, 12, -36), spire(46, 10, 12), spire(-50, 11, 12), spire(36, 11.5, -46),
  ];
  for (const [x, z] of [[43, 19], [53, 19], [43, 29.5], [53, 29.5], [48, 30.5]]) spires.push({ ...spire(x, 7.2, z), tree: true });
  // Hooks hang from a cable strung across a street (axis says which way).
  const hooks = [
    { x: -12, y: 12.4, z: 50, axis: 'x' }, { x: 36, y: 13, z: 0, axis: 'x' },
    { x: -36, y: 15, z: -22, axis: 'x' }, { x: 26, y: 15, z: -36, axis: 'z' }, { x: -48, y: 13.4, z: 36, axis: 'z' },
  ];

  const lasers = [
    { x0: 3, x1: 9, z: -29.25, y: 1.5, ay: 1.2, az: 0, w: 1.5, p: 0 },
    { x0: -9, x1: 9, z: -35.5, y: 0.45, ay: 0, az: 4, w: 0.7, p: 1 },
    { x0: -9, x1: -3, z: -43, y: 1.5, ay: 1.2, az: 0, w: 1.7, p: 2 },
    { x0: -9, x1: -3, z: -43.5, y: 1.5, ay: 1.2, az: 0, w: 1.7, p: 3.4 },
  ];

  const loop = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const g = (pts, y = 0, extra = {}) => ({ pts, y, ...extra });
  const roof = (i, j, extra) => { const [x, z] = at(i, j); return g(loop(x - 3.6, z - 4, x + 4.2, z + 3), roofY(i, j), { region: [x - 7.5, z - 7.5, x + 7.5, z + 7.5], range: 8, ...extra }); };
  const inside = (pts, type) => g(pts, 0, { inside: true, range: 9, type });
  const guards = [
    g(loop(-12, 12, 12, -12), 0, { type: 'slinger' }),
    g(loop(12, 12, 36, 36), 0, { key: true }),
    g(loop(-36, 12, -12, 36), 0, { key: true }),
    g(loop(36, -12, 12, -36), 0, { key: true }),
    g(loop(-12, -12, -36, -36), 0, { type: 'brute' }),
    g(loop(-12, 36, 12, 60), 0, { type: 'scout' }),
    g(loop(36, -36, 60, 12)),
    g(loop(-36, 36, -60, -12), 0, { type: 'slinger' }),
    roof(-2, 1), roof(2, 0, { type: 'brute' }), roof(-1, -1), roof(1, 0, { type: 'scout' }),
    g(loop(-6.5, -50, 6.5, -32), 8, { region: [-9.5, -55.5, 9.5, -16.5], range: 9 }),
    inside(loop(-7, -19, 7, -27)), inside(loop(-7, -32, 7, -40.5), 'scout'), inside(loop(-7, -46, 7, -48.5), 'brute'),
    g(loop(42.5, -41.5, 54.5, -55), 0, { type: 'scout' }), g(loop(44, 20, 52, 28), 0, { type: 'slinger' }),
  ];

  // The curator's walk home, and the security lamps in the gallery.
  guards.push(g([[12, -12], [12, 12], [-12, 12], [-12, 36], [-36, 36], [-36, 12], [-36, -12]], 0, { type: 'curator', Kind: Curator }));
  const eyes = [{ x: 8.7, y: 4.2, z: -31, yaw: -2.1, rate: 0.75 }, { x: -8.7, y: 4.2, z: -45, yaw: 1.9, sweep: 0.65, rate: 0.9 }, { x: -8.7, y: 4.2, z: -27.5, yaw: 1.3, sweep: 0.6, rate: 0.65, range: 11 }];

  const feathers = [
    [0, 9.2, 0], [24, 23.7, 24], [-24, 1.2, 12.9], [60, 1, 60], [-60, 1, -60], [60, 1, -60], [-60, 1, 60],
    [-36, 11.2, 2], [36, 11.7, -46], [8.3, 9, -53], [-5, 1.8, -36], [-48, 12, -51], [0, 9.6, 4], [48, 13.2, 48], [-12, 9.7, 26],
  ].map(([x, y, z], id) => ({ id, x, y, z }));

  const coins = [];
  const row = (x, y, z, dx, dz, k) => { for (let q = 0; q < k; q++) coins.push({ x: x + dx * q, y, z: z + dz * q }); };
  row(-3, 8, 42, 1.5, 0, 5); row(18, 10, 50, 1.6, 0, 5); row(0, 6, 18, 0, 1.6, 6); row(18, 9, 18, 0, 1.8, 6);
  row(-30, 7, 46, 1.6, 0, 6); row(-29, 8, 27, 1.6, 0, 6); row(-29, 10, 4, 1.6, 0, 6); row(18, 8, 4, 1.6, 0, 5);
  row(-6, 0, 10, 1.6, 0, 8); row(-53, 12, 27, 1.6, 0, 6); row(43, 12, 5, 1.6, 0, 6); row(18, 10, -28, 0, 1.8, 5);
  row(-29, 12, -20, 1.6, 0, 6); row(-54, 10, -20, 1.6, 0, 6); row(43, 9, -20, 1.6, 0, 5); row(20, 12, -52, 1.6, 0, 6);
  row(-30, 8, -44, 1.6, 0, 6); row(43, 0, -48, 1.6, 0, 6); row(-62, 16.5, 12, 3, 0, 6); row(46, 0, 21, 1.5, 0, 4); row(-8, 8, -36, 0, -1.8, 6); row(36, 0, 20, 0, 2, 5); row(-36, 0, -20, 0, -2, 5);

  // Drop any coin that would sit inside a chimney or hut.
  const free = coins.filter((c) => !boxes.some((b) => b.y1 > c.y + 0.2 && b.y0 < c.y + 1 && c.x + 0.4 > b.x0 && c.x - 0.4 < b.x1 && c.z + 0.4 > b.z0 && c.z - 0.4 < b.z1));

  return {
    name: 'city', bounds: [-63.5, -63.5, 63.5, 63.5], eyes, movers: [],
    // Bramble's flares for the rooftop dash.
    flares: [[24, 10, -24], [26, 8, 3], [30, 9, 19], [29, 9, 30.3], [17.5, 9, 30.3], [0, 6, 22], [-26, 8, 22], [-45, 12, 22], [-55.2, 12, 17], [-58.5, 16.5, 12]].map(([x, y, z]) => ({ x, y, z })), dashStart: { x: 0, y: 8, z: -38 },
    awnings, gables, hides, lamps,
    boxes, pipes, buildings, wires, spires, hooks, lasers, guards, feathers, coins: free,
    spawn: { x: 0, y: 8, z: 50 }, safehouse: { x: -4, y: 8, z: 47 },
    tower: { x: 21.4, y: 19, z: 21.4 },
    photos: [
      { x: 0, y: 8.2, z: -21.5, name: 'The skylight' },
      { x: 0, y: 3, z: -16, name: 'The front door' },
      { x: -24, y: 13, z: -24, name: 'A fuse box' },
    ],
    fuses: [{ x: -48, y: 12, z: 24 }, { x: 48, y: 12, z: 0 }, { x: -24, y: 12, z: -24 }],
    skylight: { x: 0, y: 8, z: -21.5 }, inside: { x: 0, y: 0, z: -20 },
    egg: { x: 5, y: 1.1, z: -52 }, eggRoom: { x: 3, y: 0, z: -50 },
  };
}

export function removeTagged(level, tag) { level.boxes = level.boxes.filter((b) => b.tag !== tag); }

// How well lit a spot is, from 0 (pitch dark) to 1. Below 0.5 counts as shadow.
export function lightAt(level, x, y, z) {
  const indoors = level.name === 'city' && Math.abs(x) < 10 && z < -16 && z > -56 && y < 7;
  let l = level.gloom ?? (indoors ? 0.6 : y > 5 ? 0.4 : 0.22);
  for (const q of level.lamps) {
    if (!q.on || Math.abs(y - q.y) > 4) continue;
    const d = Math.hypot(q.x - x, q.z - z);
    if (d < 6) l = Math.max(l, 1.15 - d / 6.5);
  }
  return Math.min(1, l);
}
