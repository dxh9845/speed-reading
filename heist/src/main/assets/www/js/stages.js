// The later chapters as plain data, in the same shape as the city. Each one runs north, towards -Z.
import { Baron } from './baron.js';

const blank = (name) => ({
  name, boxes: [], pipes: [], buildings: [], awnings: [], gables: [], hides: [], lamps: [], wires: [], spires: [], hooks: [], lasers: [], guards: [], feathers: [], coins: [],
  photos: [], fuses: [], eyes: [], movers: [], rotors: [], vents: [], checks: [], flares: [],
});
const tools = (l) => {
  const box = (x0, y0, z0, x1, y1, z1, kind) => { const b = { x0, y0, z0, x1, y1, z1, kind }; l.boxes.push(b); return b; };
  return {
    box,
    block: (x, z, w, h, d, kind, y = 0) => box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, kind),
    hide: (x, z, kind, y = 0) => { box(x - 0.6, y, z - 0.6, x + 0.6, y + 1.1, z + 0.6, 'hide'); l.hides.push({ x, y, z, kind }); },
    // `at` gives the centre of the top face at time T.
    mover: (w, h, d, kind, at, crush = false) => { const [x, y, z] = at(0); l.movers.push({ box: box(x - w / 2, y - h, z - d / 2, x + w / 2, y, z + d / 2, kind), at, crush }); },
    row: (x, y, z, dx, dz, k, dy = 0) => { for (let q = 0; q < k; q++) l.coins.push({ x: x + dx * q, y: y + dy * q, z: z + dz * q }); },
    wire: (ax, ay, az, bx, by, bz, sag = 0.5) => l.wires.push({ ax, ay, az, bx, by, bz, sag, len: Math.hypot(bx - ax, bz - az) }),
  };
};
const loop = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// Slams down fast, rests, then winds back up. Returns 0 (down) to 1 (up).
export const press = (T, period, phase) => { const u = (((T / period + phase) % 1) + 1) % 1; return u < 0.5 ? 1 : u < 0.56 ? 1 - (u - 0.5) / 0.06 : u < 0.7 ? 0 : (u - 0.7) / 0.3; };
// A lift that waits at each end.
export const lift = (T, period) => { const u = (T / period) % 1, s = (v) => v * v * (3 - 2 * v); return u < 0.2 ? 0 : u < 0.5 ? s((u - 0.2) / 0.3) : u < 0.7 ? 1 : 1 - s((u - 0.7) / 0.3); };

// Chapter three: under the museum, a vault built like the inside of a watch.
export const VAULT = { high: 7, end: -157 };
export function buildVault() {
  const l = blank('vault'), { box, block, hide, mover, row } = tools(l), H = VAULT.high;
  box(-10, -18, VAULT.end, -9, 16, 8, 'vwall'); box(9, -18, VAULT.end, 10, 16, 8, 'vwall');
  box(-9, -18, 7, 9, 16, 8, 'vwall'); box(-9, -18, VAULT.end - 1, 9, 16, VAULT.end, 'vwall');
  box(-9, 15, VAULT.end, 9, 16, 7, 'vceil');
  // 1. The gear pit: platforms that slide and rise.
  box(-9, -1, -12, 9, 0, 7, 'vfloor');
  mover(3.4, 0.6, 3.4, 'plate', (T) => [Math.sin(T * 0.9) * 3.4, 0, -16.6]);
  mover(3.6, 0.6, 3.6, 'plate', (T) => [-2.6, 1 + Math.sin(T * 1.1) * 1.6, -22.6]);
  mover(3.2, 0.6, 3.2, 'plate', (T) => [Math.sin(T * 1.05 + 2) * 4.5, 1, -28.6]);
  l.hooks.push({ x: 5, y: 6.2, z: -23, axis: 'z' });
  row(-2, 0, -2, 2, 0, 3); row(5, 4, -19, 0, -2, 5);
  // 2. The sorting hall: three dark bays, each with its own watch.
  box(-9, -1, -80, 9, 0, -34, 'vfloor');
  box(-9, 0, -49.5, 2.5, 7, -49, 'vwall'); box(-2.5, 0, -64.5, 9, 7, -64, 'vwall'); box(-9, 0, -80, -2, 7, -79.4, 'vwall'); box(2, 0, -80, 9, 7, -79.4, 'vwall');
  for (const [x, z] of [[-4, -41], [3.5, -44.5], [-1, -54.5], [-6, -59.5], [5.5, -58], [-5.5, -69.5], [1, -73], [5.5, -69]]) block(x, z, 2, 1.35, 1.6, 'case');
  for (const [x, z, k] of [[7.8, -37, 'urn'], [-7.8, -52, 'urn'], [7.8, -61.5, 'urn'], [-7.8, -76, 'urn']]) hide(x, z, k);
  l.lamps.push({ x: 0, y: 0, z: -38.5, on: true }, { x: 3, y: 0, z: -56, on: true }, { x: -2, y: 0, z: -71, on: true });
  const bay = (pts, type, z0, z1) => l.guards.push({ pts, y: 0, type, region: [-9, z0, 9, z1] });
  bay(loop(-6.5, -38, 6.5, -46.5), 'hound', -49, -34); bay(loop(5.5, -52, -6.5, -62), 'scout', -64, -49.5); bay(loop(-7, -67, 7, -77), 'brute', -79, -64.5); bay(loop(6.5, -76, -4, -66.5), 'slinger', -79, -64.5);
  l.eyes.push({ x: 8.7, y: 4.4, z: -50.5, yaw: -1.95, sweep: 0.7, rate: 0.8 }, { x: -8.7, y: 4.4, z: -65.5, yaw: 1.95, sweep: 0.7, rate: 0.7, phase: 1 });
  row(6, 0, -47, 0, -1.5, 3); row(-6, 0, -66, 0, -1.5, 3);
  // 3. The chimney: kick from wall to wall, or wait for the lift.
  box(-9, -1, -93, 9, 0, -80, 'vfloor'); box(-9, 0, -93, -2.3, 15, -84, 'vbrick'); box(2.3, 0, -93, 9, 15, -84, 'vbrick');
  mover(2, 0.5, 2, 'plate', (T) => [0, 0.1 + lift(T, 11) * (H - 0.1), -91.7]);
  row(0, 2, -87, 0, 0, 4, 1.6);
  // 4. The stamping line: four presses, out of step.
  box(-9, -1, -119, 9, H, -93, 'vfloor'); box(-9, H, -133, -3, 15, -93, 'vbrick'); box(3, H, -133, 9, 15, -93, 'vbrick');
  [[-98, 0], [-103.5, 0.3], [-109, 0.6], [-114.5, 0.1]].forEach(([z, ph]) => mover(5.9, 3.2, 2.6, 'press', (T) => [0, H + 3.25 + press(T, 2.9, ph) * 3.2, z], true));
  row(0, H, -100.7, 0, -5.5, 3);
  // 5. The long gap: run along the wall. A beam sweeps the middle.
  l.lasers.push({ x0: -3, x1: 3, z: -126, y: H + 1.6, ay: 1.5, az: 0, w: 1.5, p: 0 });
  for (let k = 0; k < 5; k++) l.coins.push({ x: -2.3, y: H + 1.6 - Math.abs(k - 2) * 0.2, z: -121.5 - k * 2 });
  // 6. The movement: spinning beams guard the stone. Jump the low one, duck the high one.
  box(-9, -1, VAULT.end, 9, H, -133, 'vfloor'); block(0, -146, 2.4, 1.1, 2.4, 'plinth', H);
  l.rotors.push({ x: 0, y: H + 0.5, z: -146, len: 8.6, arms: 2, w: 0.85 }, { x: 0, y: H + 1.25, z: -146, len: 8.6, arms: 1, w: -0.6 });
  l.checks = [{ x: 0, y: 0, z: 3 }, { x: 0, y: 0, z: -35.5 }, { x: 0, y: 0, z: -82 }, { x: 0, y: H, z: -95 }, { x: 0, y: H, z: -117.5 }, { x: 0, y: H, z: -135 }];
  return Object.assign(l, { spawn: l.checks[0], egg: { x: 0, y: H + 1.1, z: -146 }, pit: -9, bounds: [-8.6, VAULT.end, 8.6, 6.6], gloom: 0.2, cam: 5.8, mood: { fog: 0x1d3a45, near: 22, far: 110, hemi: 2, sun: 1.9 } });
}

// Chapter five: along the roof of the Baron's night train. The train stands still and the country rushes by.
export const CAR = { len: 15, pitch: 18.5, half: 2.8, speed: 26 };
const carZ = (k) => -k * CAR.pitch;
export function buildTrain() {
  const l = blank('train'), { box, block, hide, row, wire } = tools(l), W = CAR.half;
  for (let k = 0; k <= 8; k++) if (k !== 5) box(-W, -3, carZ(k) - CAR.len, W, 0, carZ(k), k === 4 || k === 1 ? 'flatcar' : 'carriage');
  const at = (k, x, dz) => [x, carZ(k) - dz];
  const crate = (k, x, dz, w = 1.5, h = 1.3, d = 1.5) => block(...at(k, x, dz), w, h, d, 'crate');
  const on = (k, pts, type, y = 0, more = {}) => l.guards.push({ pts: pts.map(([x, dz]) => at(k, x, dz)), y, type, region: [-W, carZ(k) - CAR.len, W, carZ(k)], ...more });
  crate(0, -1.5, 9); row(0, 0, -8, 0, -1.6, 4);
  // Cargo: first patrols.
  crate(1, 1.4, 3); crate(1, -1.5, 7.5, 1.6, 1.3, 2.4); crate(1, 1.5, 11.5); hide(-1.9, carZ(1) - 2, 'bin');
  on(1, [[-0.2, 3], [0.3, 13.5]], 'hound'); on(1, [[1.9, 13.6], [1.2, 7]], 'scout');
  // Steam: three vents across the roof, one after another.
  [3.5, 7.5, 11.5].forEach((dz, q) => l.vents.push({ x: 0, y: 0, z: carZ(2) - dz, half: W, period: 2.7, phase: q * 0.33 }));
  row(0, 0, carZ(2) - 5.5, 0, -4, 3);
  // Searchlight carriage.
  for (const [x, dz] of [[-1.6, 3], [1.6, 6.3], [-1.6, 9.6]]) crate(3, x, dz, 1.9, 1.5, 0.9);
  l.eyes.push({ x: 0, y: 4, z: carZ(3) - 14.3, yaw: 0, sweep: 0.13, rate: 1.1, half: 0.1, range: 14 }); block(0, carZ(3) - 14.3, 0.5, 4, 0.5, 'mast');
  on(3, [[2, 13], [-2, 13]], 'brute');
  // Containers, with a thrower on top, then a long wire over the missing carriage.
  box(-1.4, 0, carZ(4) - 7, 1.4, 2.6, carZ(4) - 1, 'container'); box(-1.4, 0, carZ(4) - 15, 1.4, 2.6, carZ(4) - 9, 'container');
  l.guards.push({ pts: [at(4, 0, 9.8), at(4, 0, 13.6)], y: 2.6, type: 'slinger', region: [-1.4, carZ(4) - 15, 1.4, carZ(4) - 9] });
  wire(0, 3.1, carZ(4) - 14.4, 0, 0.5, carZ(6) - 0.5, 0.5);
  for (let k = 1; k < 7; k++) l.coins.push({ x: 0, y: 2.9 - k * 0.37, z: carZ(4) - 15 - k * 3 });
  // Signal gantries sweep the last carriages.
  crate(6, 1.6, 5); crate(6, -1.6, 10); on(6, [[0, 4], [0, 13.5]], 'hound');
  hide(1.9, carZ(7) - 2, 'bin'); crate(7, -1.5, 6, 1.6, 1.3, 2); on(7, [[-1, 3.5], [1, 13.5]], 'hound'); on(7, [[1.5, 12], [1.5, 5]], 'scout'); on(7, [[-1.5, 13.5], [1, 13.5]], 'slinger');
  row(0, 0, carZ(8) - 3, 0, -1.6, 4);
  l.lamps.push({ x: 2.3, y: 0, z: carZ(1) - 14, on: true }, { x: -2.3, y: 0, z: carZ(3) - 12, on: true }, { x: -2.3, y: 0, z: carZ(7) - 9, on: true });
  l.checks = [0, 1, 2, 3, 4, 6, 7, 8].map((k) => ({ x: 0, y: 0, z: carZ(k) - 0.8 }));
  l.checks[0].z = -2.5; l.checks[4] = { x: 2.1, y: 0, z: carZ(4) - 1 };
  return Object.assign(l, { spawn: l.checks[0], goal: { x: 0, y: 0, z: carZ(8) - 11 }, pit: -3.5, bounds: [-14, carZ(8) - 15, 14, 1], gloom: 0.25, cam: 6.8, gantry: true, dodge: true, mood: { fog: 0x2d5a66, near: 40, far: 170, hemi: 1.35, sun: 2 } });
}
// Signal bridges rush past every few seconds. Returns the ones near the train, with bar height.
export function gantries(T) {
  const out = [], gap = 200, head = (T * CAR.speed) % gap;
  for (let k = 0; k < 2; k++) {
    const z = -260 + head + k * gap, over = z > carZ(4) - 24 && z < carZ(4) + 4;
    if (z < 30) out.push({ z, y: over ? 5 : 1.3 });
  }
  return out;
}

// Chapter six: the Baron's private platform at the front of the train.
export function buildArena() {
  const l = blank('arena'), { box, block, hide } = tools(l);
  box(-10, -3, -12, 10, 0, 12, 'deck');
  for (const [x, z] of [[-5, -5.5], [5, -5.5], [-5, 5.5], [5, 5.5]]) block(x, z, 1.7, 1.5, 1.7, 'safe');
  hide(-8.5, 0, 'urn'); hide(8.5, 0, 'urn');
  for (const [x, z] of [[-9, -11], [9, -11], [-9, 11], [9, 11]]) l.lamps.push({ x, y: 0, z, on: true });
  l.guards.push({ pts: loop(-6.5, -9, 6.5, 9), y: 0, type: 'baron', Kind: Baron, region: [-10, -12, 10, 12] });
  l.checks = [{ x: 0, y: 0, z: 8 }];
  return Object.assign(l, { spawn: l.checks[0], pit: -3.5, bounds: [-14, -16, 14, 16], edge: [-9, -11, 9, 11], gloom: 0.3, cam: 8.2, dodge: true, mood: { fog: 0x3a3f5c, near: 40, far: 170, hemi: 1.35, sun: 2 } });
}
