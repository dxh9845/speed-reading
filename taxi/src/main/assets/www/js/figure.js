// Builds a person's mesh from the look invented in people.js. Faces +z.
import * as T from '../vendor/three.min.js';
import { Builder } from './scenery.js';

const HP = Math.PI / 2, INK = '#33284a';
const tone = (c, k) => new T.Color(c).multiplyScalar(k);
const oval = (b, x, y, z, rx, ry, rz, color, tilt = 0) => b.put(new T.SphereGeometry(1, b.low ? 7 : 12, b.low ? 5 : 8), x, y, z, rx, ry, rz, color, 0, 0, tilt);

const HATS = {
  none() {},
  veil(b) { b.cyl(0, 0.36, 0, 0.62, 0.05, '#f6ead0', 0.62, 14); b.cyl(0, 0.5, 0, 0.32, 0.28, '#f6ead0', 0.28, 12); b.cyl(0, 0.36, 0, 0.33, 0.08, '#5a4a3a', 0.33, 12); },
  bandcap(b, l) { b.cyl(0, 0.46, 0, 0.36, 0.3, l.color, 0.4, 12); b.cyl(0, 0.34, 0.3, 0.26, 0.05, INK, 0.26, 10); b.cyl(0, 0.74, 0.3, 0.04, 0.3, '#fff0e0', 0.09, 6); },
  toque(b) { b.cyl(0, 0.44, 0, 0.36, 0.3, '#ffffff', 0.36, 12); oval(b, 0, 0.7, 0, 0.46, 0.24, 0.46, '#ffffff'); },
  mortar(b) { b.cyl(0, 0.38, 0, 0.37, 0.16, INK, 0.34, 12); b.box(0, 0.5, 0, 0.9, 0.05, 0.9, INK, 0.78); b.cyl(0.42, 0.36, 0.2, 0.03, 0.3, '#ffd166', 0.03, 5); },
  souwester(b, l) { b.cyl(0, 0.34, -0.12, 0.66, 0.06, l.color, 0.5, 14, -0.2); oval(b, 0, 0.36, 0, 0.42, 0.34, 0.42, l.color); },
  captain(b) { b.cyl(0, 0.44, 0, 0.36, 0.18, INK, 0.38, 12); b.cyl(0, 0.58, 0, 0.44, 0.14, '#ffffff', 0.5, 14); b.cyl(0, 0.36, 0.28, 0.28, 0.04, INK, 0.28, 10); b.ball(0, 0.47, 0.38, 0.07, '#ffd166'); },
  feather(b, l) { b.cyl(0.05, 0.42, 0, 0.3, 0.12, l.color, 0.26, 12, 0, 0, -0.2); oval(b, 0.3, 0.72, -0.05, 0.08, 0.38, 0.16, l.accent, -0.35); },
  straw(b, l) { b.cyl(0, 0.34, 0, 0.7, 0.05, '#ecc878', 0.7, 16); b.cyl(0, 0.48, 0, 0.36, 0.26, '#ecc878', 0.3, 12); b.cyl(0, 0.4, 0, 0.37, 0.09, l.accent, 0.36, 12); },
  fedora(b, l) { const c = tone(l.color, 0.6); b.cyl(0, 0.34, 0, 0.58, 0.05, c, 0.58, 14, 0.08); b.cyl(0, 0.5, 0, 0.37, 0.3, c, 0.28, 12); b.cyl(0, 0.4, 0, 0.38, 0.08, INK, 0.37, 12); },
  beret(b, l) { oval(b, 0.1, 0.4, 0, 0.5, 0.15, 0.46, '#a8324f', -0.2); b.cyl(0.12, 0.58, 0, 0.03, 0.1, '#a8324f', 0.03, 5); },
  tophat(b, l) { b.cyl(0, 0.34, 0, 0.58, 0.05, INK, 0.58, 16); b.cyl(0, 0.66, 0, 0.34, 0.62, INK, 0.38, 14); b.cyl(0, 0.43, 0, 0.36, 0.12, l.accent, 0.36, 14); },
  party(b, l) { b.cyl(0.05, 0.64, 0, 0.26, 0.6, l.accent, 0, 10, 0, 0, -0.12); b.ball(0.09, 0.95, 0, 0.1, '#ffffff'); },
  headband(b, l) { b.cyl(0, 0.2, 0, 0.445, 0.1, l.accent, 0.43, 14); },
  cap(b, l) { oval(b, 0, 0.26, 0, 0.45, 0.3, 0.45, l.color); b.cyl(0, 0.28, 0.4, 0.3, 0.05, tone(l.color, 0.7), 0.3, 10); },
  pith(b) { b.cyl(0, 0.32, 0, 0.62, 0.08, '#e8dcb8', 0.48, 14); oval(b, 0, 0.36, 0, 0.45, 0.36, 0.45, '#e8dcb8'); },
  beanie(b, l) { oval(b, 0, 0.24, -0.02, 0.46, 0.36, 0.46, l.accent); b.cyl(0, 0.24, 0, 0.47, 0.13, tone(l.accent, 0.75), 0.46, 14); b.ball(0, 0.64, 0, 0.13, '#fff0e0'); },
};

const HAIRS = {
  bald() {},
  short(b, c) { oval(b, 0, 0.1, -0.06, 0.445, 0.4, 0.43, c); },
  sidepart(b, c) { oval(b, 0, 0.1, -0.06, 0.445, 0.4, 0.43, c); oval(b, -0.16, 0.36, 0.2, 0.3, 0.12, 0.2, c, 0.3); },
  bob(b, c) { oval(b, 0, 0.07, -0.07, 0.49, 0.44, 0.44, c); for (const s of [-1, 1]) oval(b, s * 0.4, -0.16, 0, 0.13, 0.32, 0.26, c); },
  long(b, c) { oval(b, 0, 0.08, -0.07, 0.48, 0.43, 0.44, c); oval(b, 0, -0.42, -0.26, 0.42, 0.62, 0.17, c); },
  bun(b, c) { oval(b, 0, 0.1, -0.06, 0.445, 0.4, 0.43, c); b.ball(0, 0.36, -0.36, 0.21, c); },
  curly(b, c) { for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.36 * Math.sqrt(i / 11); b.ball(Math.cos(a) * r * 1.15, 0.36 - r * 0.7, Math.sin(a) * r - 0.1, 0.23, c); } for (const s of [-1, 1]) b.ball(s * 0.42, 0, -0.1, 0.19, c); },
  spiky(b, c) { oval(b, 0, 0.1, -0.06, 0.44, 0.38, 0.42, c); for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2; b.cyl(Math.sin(a) * 0.36, 0.36 + Math.cos(a) * 0.14, -0.05 + (i % 2) * 0.12, 0.12, 0.36, c, 0, 5, 0, 0, -a * 0.8); } },
  ponytail(b, c) { oval(b, 0, 0.1, -0.06, 0.445, 0.4, 0.43, c); b.ball(0, 0.2, -0.47, 0.13, c); oval(b, 0, -0.16, -0.58, 0.13, 0.36, 0.12, c); },
  plaits(b, c) { oval(b, 0, 0.1, -0.06, 0.46, 0.4, 0.43, c); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) b.ball(s * (0.46 + i * 0.03), -0.12 - i * 0.2, 0, 0.12 - i * 0.012, c); } },
};

// Props sit in the left hand, around the origin.
const PROPS = {
  none() {},
  jar(b) { b.cyl(0, 0, 0.1, 0.2, 0.36, '#f0a830', 0.2, 10); b.cyl(0, 0.21, 0.1, 0.21, 0.08, '#fff0e0', 0.21, 10); },
  tuba(b) { const c = '#e0a94a'; b.put(new T.TorusGeometry(0.42, 0.13, 7, 14), 0, 0.1, 0.12, 1, 1.25, 1, c); b.cyl(0.32, 0.86, 0.12, 0.13, 0.9, c, 0.46, 12); b.cyl(-0.1, 0.1, 0.12, 0.1, 0.7, c, 0.1, 8); },
  cake(b) { [[0.52, 0], [0.4, 0.26], [0.28, 0.5], [0.17, 0.72]].forEach(([r, y], i) => { b.cyl(0, y, 0.3, r, 0.25, i % 2 ? '#ffc4d1' : '#fff6ea', r, 14); b.cyl(0, y + 0.11, 0.3, r + 0.02, 0.06, '#ff8fb1', r + 0.02, 14); }); b.ball(0, 0.92, 0.3, 0.09, '#e0344f'); },
  books(b) { ['#a8324f', '#3f6f8f', '#5a8f55', '#e0a94a'].forEach((c, i) => { b.box((i % 2) * 0.05, i * 0.13 - 0.1, 0.15, 0.55, 0.11, 0.42, c, i * 0.2); }); },
  fish(b) { oval(b, 0, 0.1, 0.2, 0.75, 0.26, 0.16, '#7fb0c9', 0.35); b.cyl(-0.76, -0.2, 0.2, 0.28, 0.34, '#5a8ba8', 0.02, 4, 0, 0, -1.2); b.ball(0.5, 0.34, 0.33, 0.06, INK); oval(b, 0.05, -0.04, 0.22, 0.5, 0.1, 0.15, '#e6f0f2', 0.35); },
  spyglass(b) { b.cyl(0, 0.1, 0.15, 0.09, 0.4, '#e0a94a', 0.09, 8, HP - 0.4); b.cyl(0, 0.24, 0.5, 0.13, 0.36, '#8a5a30', 0.13, 8, HP - 0.4); },
  fan(b, l) { for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2; b.box(Math.sin(a) * 0.28, 0.08 + Math.cos(a) * 0.28, 0.15, 0.14, 0.56, 0.03, i % 2 ? l.accent : '#fff0e0', 0, 0, -a); } },
  plant(b) { b.cyl(0, 0, 0.2, 0.2, 0.36, '#c9694a', 0.27, 10); for (let i = 0; i < 6; i++) oval(b, Math.cos(i * 1.05) * 0.24, 0.56 + (i % 2) * 0.18, 0.2 + Math.sin(i * 1.05) * 0.24, 0.13, 0.4, 0.05, i % 2 ? '#5fa35a' : '#3f8a5a', -Math.cos(i * 1.05) * 0.7); },
  magnifier(b) { b.put(new T.TorusGeometry(0.24, 0.045, 6, 16), 0, 0.42, 0.2, 1, 1, 1, '#e0a94a'); b.cyl(0, 0.42, 0.2, 0.22, 0.02, '#bfe6f2', 0.22, 14, HP); b.cyl(0, 0.05, 0.2, 0.05, 0.32, '#5a3a28', 0.05, 6); },
  canvas(b) { b.box(0, 0.2, 0.22, 0.95, 0.75, 0.05, '#fff6ea'); b.box(0, 0.08, 0.26, 0.85, 0.4, 0.02, '#4f5fa8'); b.box(0, 0.4, 0.26, 0.85, 0.24, 0.02, '#ff9a6a'); b.cyl(0.18, 0.32, 0.27, 0.12, 0.02, '#ffe6a0', 0.12, 12, HP); },
  goose(b) { oval(b, 0, 0, 0.2, 0.46, 0.3, 0.3, '#ffffff', 0.15); b.cyl(0.38, 0.38, 0.22, 0.1, 0.6, '#ffffff', 0.08, 8, 0, 0, -0.15); b.ball(0.45, 0.72, 0.24, 0.15, '#ffffff'); b.cyl(0.64, 0.7, 0.24, 0.08, 0.24, '#ff9a3d', 0.02, 6, 0, 0, -HP); b.ball(0.5, 0.78, 0.37, 0.03, INK); b.cyl(-0.5, 0.05, 0.2, 0.14, 0.3, '#ffffff', 0, 6, 0, 0, 1.1); },
  rabbit(b) { oval(b, 0, 0, 0.2, 0.2, 0.26, 0.18, '#ffffff'); b.ball(0, 0.32, 0.26, 0.17, '#ffffff'); for (const s of [-1, 1]) { oval(b, s * 0.08, 0.62, 0.24, 0.05, 0.22, 0.04, '#ffd6de', -s * 0.15); b.ball(s * 0.07, 0.35, 0.41, 0.025, INK); } },
  clock(b) { b.box(0, 0.05, 0.2, 0.66, 0.36, 0.2, '#7a4a30'); for (const s of [-1, 1]) b.cyl(s * 0.16, 0.07, 0.31, 0.12, 0.03, '#fff6ea', 0.12, 12, HP); b.cyl(0.16, 0.27, 0.2, 0.04, 0.1, '#e0344f', 0.04, 6); },
  balloons(b) { [['#ff6b57', -0.4, 2.5], ['#3fbfae', 0.35, 2.8], ['#ffd166', 0, 3.2], ['#b56bd6', 0.1, 2.3]].forEach(([c, x, y], i) => { oval(b, x, y, (i % 2) * 0.3, 0.34, 0.42, 0.34, c); b.cyl(x / 2, y / 2 - 0.2, (i % 2) * 0.15, 0.015, y - 0.4, '#fff0e0', 0.015, 4, 0, 0, -x / y); }); },
  medal() {},
  plunger(b) { b.cyl(0, 0.3, 0.12, 0.045, 0.95, '#d9b27a', 0.045, 6); b.cyl(0, 0.84, 0.12, 0.1, 0.24, '#c9403f', 0.26, 10); },
  knitting(b, l) { b.ball(0, 0, 0.22, 0.24, l.accent); for (const s of [-1, 1]) b.cyl(s * 0.12, 0.26, 0.22, 0.025, 0.6, '#e8e4f0', 0.025, 5, 0, 0, s * 0.5); for (let i = 0; i < 6; i++) b.box(0.1 + i * 0.03, -0.24 - i * 0.16, 0.3, 0.3, 0.17, 0.06, i % 2 ? '#fff0e0' : l.accent); },
  map(b) { for (const s of [-1, 1]) b.box(s * 0.26, 0.2, 0.24, 0.52, 0.66, 0.03, s > 0 ? '#f3e3b8' : '#e6d29c', s * 0.35); b.box(0.2, 0.25, 0.3, 0.3, 0.05, 0.03, '#d9506b', 0.35, 0, 0.6); },
  pot(b) { b.cyl(0, 0, 0.3, 0.36, 0.4, '#8f9ab0', 0.38, 12); b.cyl(0, 0.24, 0.3, 0.4, 0.07, '#6f7a90', 0.36, 12); b.ball(0, 0.32, 0.3, 0.07, INK); for (const s of [-1, 1]) b.box(s * 0.46, 0.06, 0.3, 0.18, 0.08, 0.1, INK); },
  thermos(b) { b.cyl(0, 0.05, 0.14, 0.12, 0.5, '#3f8f8a', 0.12, 10); b.cyl(0, 0.36, 0.14, 0.13, 0.16, '#e8e4f0', 0.1, 10); },
  telescope(b) { b.cyl(0, 0.35, 0.1, 0.14, 1.2, '#fff0e0', 0.2, 10, 0.5, 0, 0.5); b.cyl(-0.27, 0.84, 0.34, 0.23, 0.12, '#5a4390', 0.23, 10, 0.5, 0, 0.5); },
  bouquet(b) { b.cyl(0, 0.02, 0.2, 0.05, 0.5, '#fff6ea', 0.26, 10); ['#ff6b8f', '#ffd166', '#ffffff', '#b56bd6', '#ff8a5c', '#ff6b8f', '#fff0a8'].forEach((c, i) => b.ball(i ? Math.cos(i) * 0.22 : 0, 0.38 + (i ? 0 : 0.1), 0.2 + (i ? Math.sin(i) * 0.22 : 0), 0.14, c)); },
  board(b, l) { b.box(0, 0.15, 0.1, 0.34, 1.3, 0.07, l.accent, 0, 0, 0.12); for (const y of [-0.28, 0.58]) for (const s of [-1, 1]) b.cyl(s * 0.13 - y * 0.12 + 0.02, y, 0.2, 0.08, 0.08, '#fff0e0', 0.08, 8, 0, 0, HP); },
  briefcase(b) { b.box(0, -0.28, 0.05, 0.62, 0.44, 0.18, '#7a4a30'); b.box(0, -0.02, 0.05, 0.24, 0.08, 0.08, INK); b.box(0, -0.2, 0.15, 0.1, 0.08, 0.03, '#ffd166'); },
  umbrella(b, l) { b.cyl(0, 0.9, 0.05, 0.03, 2, INK, 0.03, 6); b.cyl(0, 1.95, 0.05, 1.05, 0.45, l.accent, 0, 8); b.cyl(0, 1.74, 0.05, 1.07, 0.06, tone(l.accent, 0.7), 1.05, 8); },
  teddy(b) { const c = '#b5803f'; oval(b, 0, -0.05, 0.18, 0.19, 0.23, 0.16, c); b.ball(0, 0.26, 0.2, 0.17, c); for (const s of [-1, 1]) { b.ball(s * 0.13, 0.4, 0.2, 0.07, c); b.ball(s * 0.2, 0, 0.2, 0.08, c); b.ball(s * 0.12, -0.24, 0.24, 0.09, c); b.ball(s * 0.06, 0.3, 0.35, 0.022, INK); } b.ball(0, 0.23, 0.36, 0.05, '#f0d6a8'); },
};
const CARRIED_HIGH = new Set(['cake', 'pot', 'canvas', 'map', 'books', 'fish', 'goose', 'plant', 'tuba', 'telescope', 'clock']);

/** Returns { body, arm, shoulder }: the raised arm is separate so it can wave. */
export function figureGeometry(l, wave = true) {
  const b = new Builder(!wave), a = new Builder(), g = l.girth, dark = tone(l.color, 0.72), skirt = l.outfit === 'gown';
  const bare = l.outfit === 'sports' || l.outfit === 'child';
  // Legs and shoes
  for (const s of [-1, 1]) {
    if (!skirt) { b.cyl(s * 0.2 * g, 0.42, 0, 0.13, 0.75, bare ? l.skin : l.trousers, 0.17, 8); if (bare) b.cyl(s * 0.2 * g, 0.68, 0, 0.2, 0.3, l.trousers, 0.2, 8); }
    oval(b, s * 0.2 * g, 0.09, 0.08, 0.15, 0.1, 0.25, bare ? '#fff0e0' : INK);
  }
  // Torso by outfit
  const R = 0.42 * g;
  if (skirt) { b.cyl(0, 0.55, 0, 0.72 * g, 0.95, l.color, R * 0.8, 14); b.cyl(0, 0.12, 0, 0.74 * g, 0.1, l.accent, 0.72 * g, 14); oval(b, 0, 1.2, 0, R * 0.95, 0.42, R * 0.8, l.color); b.cyl(0, 1.0, 0, R * 0.86, 0.1, l.accent, R * 0.86, 12); }
  else if (l.outfit === 'coat') { b.cyl(0, 0.88, 0, R * 1.35, 0.85, l.color, R, 12); oval(b, 0, 1.25, 0, R * 1.05, 0.38, R * 0.88, l.color); b.box(0, 0.95, R * 1.08, 0.05, 0.75, 0.08, dark, 0, -0.18); for (const y of [0.85, 1.05, 1.25]) b.ball(0.1, y, R * (1.28 - (y - 0.85) * 0.9), 0.045, '#ffd166'); b.box(0, 1.5, 0.05, R * 1.3, 0.14, R * 1.2, dark); }
  else {
    oval(b, 0, 1.13, 0, R * 1.05, 0.5, R * 0.9, l.outfit === 'overalls' ? l.accent : l.outfit === 'apron' ? tone(l.trousers, 1.6) : l.color);
    if (l.outfit === 'overalls') { b.cyl(0, 0.86, 0, R * 1.08, 0.42, l.color, R * 1.06, 12); b.box(0, 1.2, R * 0.86, R * 1.1, 0.42, 0.1, l.color); for (const s of [-1, 1]) { b.box(s * R * 0.5, 1.46, R * 0.35, 0.09, 0.1, R * 1.1, l.color); b.ball(s * R * 0.45, 1.36, R * 0.98, 0.05, '#ffd166'); } }
    if (l.outfit === 'apron') { b.cyl(0, 0.82, 0.02, R * 1.18, 0.6, l.color, R * 1.02, 12); b.box(0, 1.24, R * 0.84, R * 1.05, 0.4, 0.08, l.color); }
    if (l.outfit === 'smock') { b.cyl(0, 0.8, 0, R * 1.25, 0.5, l.color, R * 1.04, 12); b.box(0.12, 0.84, R * 1.13, 0.24, 0.2, 0.06, dark); }
    if (l.outfit === 'suit') { for (const s of [-1, 1]) b.box(s * 0.09, 1.36, R * 0.82, 0.13, 0.3, 0.05, '#ffffff', 0, 0, s * 0.35); b.box(0, 1.2, R * 0.93, 0.09, 0.46, 0.04, l.accent); }
    if (l.outfit === 'cardigan') { b.box(0, 1.12, R * 0.88, 0.16, 0.75, 0.06, '#fff0e0'); for (const y of [0.92, 1.1, 1.28]) b.ball(0.13, y, R * 0.92, 0.04, INK); }
    if (l.outfit === 'sports' || l.outfit === 'child') b.cyl(0, 1.08, 0, R * 1.06, 0.14, l.accent, R * 1.06, 12);
    if (l.prop === 'medal') { b.box(0, 1.36, R * 0.8, 0.07, 0.34, 0.05, '#e0344f'); b.cyl(0, 1.16, R * 0.95, 0.13, 0.05, '#ffd166', 0.13, 12, HP); }
  }
  if (l.scarf) { b.put(new T.TorusGeometry(0.24, 0.1, 6, 12), 0, 1.58, 0, 1, 1, 1, l.accent, HP); b.box(0.14, 1.3, R * 0.95, 0.15, 0.5, 0.06, l.accent); }
  // Head
  const h = new Builder(!wave); b.cyl(0, 1.6, 0, 0.14, 0.2, l.skin, 0.14, 8);
  oval(h, 0, 0, 0, 0.42, 0.44, 0.4, l.skin); oval(h, 0, -0.05, 0.41, 0.07, 0.07, 0.08, tone(l.skin, 0.88));
  for (const s of [-1, 1]) {
    oval(h, s * 0.42, -0.02, 0, 0.07, 0.11, 0.08, l.skin); oval(h, s * 0.15, 0.06, 0.365, 0.055, 0.075, 0.04, INK);
    h.box(s * 0.15, 0.19, 0.37, 0.15, 0.035, 0.04, l.style === 'bald' ? INK : tone(l.hair, 0.8), 0, 0, -s * 0.12);
    if (l.glasses) h.put(new T.TorusGeometry(0.11, 0.022, 5, 12), s * 0.15, 0.05, 0.42, 1, 1, 1, '#ffd98a');
  }
  if (l.beard === 'full') { oval(h, 0, -0.27, 0.14, 0.35, 0.26, 0.3, l.hair); }
  if (l.beard === 'goatee') oval(h, 0, -0.38, 0.27, 0.12, 0.16, 0.11, l.hair);
  if (l.beard === 'full' || l.beard === 'moustache') for (const s of [-1, 1]) oval(h, s * 0.1, -0.16, 0.41, 0.13, 0.05, 0.05, l.hair, s * -0.25);
  else h.box(0, -0.21, 0.375, 0.17, 0.035, 0.03, '#8a3f45');
  HAIRS[l.hat !== 'none' && ['curly', 'spiky', 'bun'].includes(l.style) && l.hat !== 'headband' ? 'short' : l.style](h, l.hair);
  HATS[l.hat](h, l);
  const merge = (from, x, y, z) => { for (let i = 0; i < from.p.length; i += 3) b.p.push(from.p[i] + x, from.p[i + 1] + y, from.p[i + 2] + z); b.n.push(...from.n); b.c.push(...from.c); b.u.push(...from.u); };
  merge(h, 0, 2.02, 0);
  // Left arm holds the prop. Right arm waves, or hangs.
  const sleeve = bare || skirt ? l.skin : l.outfit === 'overalls' ? l.accent : l.outfit === 'apron' ? tone(l.trousers, 1.6) : dark, sx = R * 0.98 + 0.06, high = CARRIED_HIGH.has(l.prop);
  const hand = high ? [-sx * 0.72, 1.12, R + 0.28] : [-sx - 0.16, 0.84, 0.12];
  const S = new T.Vector3(-sx, 1.42, 0), H = new T.Vector3(...hand), d = H.clone().sub(S);
  b.add(new T.CylinderGeometry(0.1, 0.13, d.length(), 8), new T.Matrix4().compose(S.clone().add(H).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()), new T.Vector3(1, 1, 1)), sleeve);
  b.ball(...hand, 0.12, l.skin);
  const p = new Builder(!wave); PROPS[l.prop](p, l);
  merge(p, high ? hand[0] * 0.45 : hand[0], hand[1] + 0.04, hand[2] + (high ? 0.05 : 0));
  const arm = wave ? a : b, ox = wave ? 0 : sx, oy = wave ? 0 : 1.42, up = wave ? 1 : -1, lean = wave ? -0.35 : 0.2;
  arm.cyl(ox + 0.1, oy + up * 0.3, 0, up > 0 ? 0.13 : 0.1, 0.62, sleeve, up > 0 ? 0.1 : 0.13, 8, 0, 0, lean); arm.ball(ox + 0.2, oy + up * 0.64, 0, 0.13, l.skin);
  return { body: b.geometry(), arm: wave ? a.geometry() : null, shoulder: [sx, 1.42, 0] };
}

/** A waiting passenger. Call `pose(time, waving)` each frame and `dispose()` when done. */
export function createFigure(look, material) {
  const f = figureGeometry(look), g = new T.Group(), arm = new T.Group(), k = 1.4 * look.height;
  arm.position.set(...f.shoulder); arm.add(new T.Mesh(f.arm, material)); g.add(new T.Mesh(f.body, material), arm); g.scale.set(k, k, k);
  const beat = 5 + Math.random() * 3, off = Math.random() * 6;
  return { group: g, pose(t) { arm.rotation.z = Math.sin(t * beat + off) * 0.45 - 0.1; g.rotation.z = Math.sin(t * beat / 2 + off) * 0.04; return Math.max(0, Math.sin(t * beat + off)) * 0.22; }, dispose() { f.body.dispose(); f.arm.dispose(); } };
}
