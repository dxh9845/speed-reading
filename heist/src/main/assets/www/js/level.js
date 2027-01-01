// The city of Saltmarrow as plain data. Units are metres, Y is up, -Z is north.
// A 5x5 grid of blocks, 24 m apart, each with a 16x16 m building and 8 m streets.
export const PITCH = 24, HALF = 8, EDGE = 64;
const at = (i, j) => [i * PITCH, j * PITCH];

// Building heights by block. Missing blocks are the plaza and the museum.
const HEIGHTS = {
  '-2,2': 9, '-1,2': 7, '0,2': 8, '1,2': 10, '2,2': 7,
  '-2,1': 12, '-1,1': 8, '0,1': 6, '1,1': 9, '2,1': 8,
  '-2,0': 8, '-1,0': 10, '1,0': 8, '2,0': 12,
  '-2,-1': 10, '-1,-1': 12, '1,-1': 10, '2,-1': 9,
  '-2,-2': 11, '-1,-2': 8, '1,-2': 12, '2,-2': 8,
};
export const roofY = (i, j) => HEIGHTS[`${i},${j}`];

export function buildLevel() {
  const boxes = [], pipes = [], buildings = [];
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
    block(x - 5.5, z - 5.5, 1.4, 1.8, 1.4, 'chimney', h);
    block(x + 5.6, z + 5, 1.4, 1.5, 1.4, 'chimney', h);
    if (!['1,1', '0,2', '-2,1', '2,0', '-1,-1', '1,0'].includes(key)) block(x + 2, z - 3, 3.2, 2.2, 2.6, 'hut', h);
  }

  // Clock tower on block 1,1.
  box(20, 9, 20, 28, 19, 28, 'tower');
  pipes.push({ x: 22, z: 28, nx: 0, nz: 1, y0: 9, y1: 19 });
  pipes.push({ x: 20, z: 26, nx: -1, nz: 0, y0: 9, y1: 19 });

  // The city is walled in by taller blocks.
  for (let k = -3; k <= 3; k++) {
    const h = 15 + ((k * 7 + 21) % 5) * 2;
    block(k * 22, -74, 22, h, 20, 'rim'); block(k * 22, 74, 22, h + 2, 20, 'rim');
    block(-74, k * 18, 20, h + 1, 18, 'rim'); block(74, k * 18, 20, h + 3, 18, 'rim');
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
    [14.3, 33, 1.5, 1.3, 3.4], [-14.3, -33, 1.5, 1.3, 3.4], [57.5, -6, 1.6, 1.3, 3], [-57.5, 20, 1.6, 1.3, 3], [4, 57.5, 3.4, 1.3, 1.6], [34, -38.5, 3, 1.3, 1.6]])
    block(x, z, w, h, d, 'crate');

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
  const inside = (pts) => g(pts, 0, { inside: true, range: 9 });
  const guards = [
    g(loop(-12, 12, 12, -12)),
    g(loop(12, 12, 36, 36), 0, { key: true }),
    g(loop(-36, 12, -12, 36), 0, { key: true }),
    g(loop(36, -12, 12, -36), 0, { key: true }),
    g(loop(-12, -12, -36, -36)),
    g(loop(-12, 36, 12, 60)),
    g(loop(36, -36, 60, 12)),
    g(loop(-36, 36, -60, -12)),
    roof(-2, 1), roof(2, 0), roof(-1, -1), roof(1, 0),
    g(loop(-6.5, -50, 6.5, -32), 8, { region: [-9.5, -55.5, 9.5, -16.5], range: 9 }),
    inside(loop(-7, -19, 7, -27)), inside(loop(-7, -32, 7, -40.5)), inside(loop(-7, -46, 7, -48.5)),
  ];

  const feathers = [
    [0, 9.2, 0], [24, 23.7, 24], [-24, 1.2, 12.9], [60, 1, 60], [-60, 1, -60], [60, 1, -60], [-60, 1, 60],
    [-36, 11.2, 2], [36, 11.7, -46], [8.3, 9, -53], [-5, 1.8, -36], [-48, 12, -51], [0, 9.6, 4], [51, 7.5, 51], [-12, 9.7, 26],
  ].map(([x, y, z], id) => ({ id, x, y, z }));

  const coins = [];
  const row = (x, y, z, dx, dz, k) => { for (let q = 0; q < k; q++) coins.push({ x: x + dx * q, y, z: z + dz * q }); };
  row(-3, 8, 42, 1.5, 0, 5); row(18, 10, 50, 1.6, 0, 5); row(0, 6, 18, 0, 1.6, 6); row(18, 9, 18, 0, 1.8, 6);
  row(-30, 7, 46, 1.6, 0, 6); row(-29, 8, 27, 1.6, 0, 6); row(-29, 10, 4, 1.6, 0, 6); row(18, 8, 4, 1.6, 0, 5);
  row(-6, 0, 10, 1.6, 0, 8); row(-53, 12, 27, 1.6, 0, 6); row(43, 12, 5, 1.6, 0, 6); row(18, 10, -28, 0, 1.8, 5);
  row(-29, 12, -20, 1.6, 0, 6); row(-54, 10, -20, 1.6, 0, 6); row(43, 9, -20, 1.6, 0, 5); row(20, 12, -52, 1.6, 0, 6);
  row(-30, 8, -44, 1.6, 0, 6); row(43, 8, -44, 1.6, 0, 6); row(-8, 8, -36, 0, -1.8, 6); row(36, 0, 20, 0, 2, 5); row(-36, 0, -20, 0, -2, 5);

  // Drop any coin that would sit inside a chimney or hut.
  const free = coins.filter((c) => !boxes.some((b) => b.y1 > c.y + 0.2 && b.y0 < c.y + 1 && c.x + 0.4 > b.x0 && c.x - 0.4 < b.x1 && c.z + 0.4 > b.z0 && c.z - 0.4 < b.z1));

  return {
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
