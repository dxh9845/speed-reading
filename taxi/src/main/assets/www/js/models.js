// Moving things: the cab and traffic.
import * as T from '../vendor/three.min.js';
import { Builder } from './scenery.js';

export const vertexLambert = () => new T.MeshLambertMaterial({ vertexColors: true });

export function cabModel(spec) {
  const g = new T.Group(), b = new Builder(), glow = new Builder();
  const coral = spec.color, cream = '#fff0d9', dark = '#33294f';
  b.box(0, 0.85, 0, 2.1, 0.8, 4.3, coral); b.box(0, 0.5, 0, 2.2, 0.25, 4.5, dark);
  b.box(0, 1.75, -0.35, 1.9, 1.05, 3.1, cream); b.box(0, 1.8, -0.35, 1.96, 0.62, 2.7, dark);
  b.box(0, 1.8, 1.22, 1.6, 0.7, 0.1, '#7fb7d6', 0, -0.12); b.box(0, 1.8, -1.92, 1.5, 0.6, 0.06, '#7fb7d6');
  b.box(0, 2.32, -0.35, 1.8, 0.14, 3, coral);
  for (const s of [-1, 1]) {
    b.box(s * 0.98, 1.8, -0.35, 0.06, 0.7, 0.18, cream);
    for (let k = 0; k < 8; k++) b.box(s * 1.06, 0.95 + (k % 2) * 0.18, -1.8 + k * 0.5, 0.04, 0.18, 0.5, k % 2 ? cream : dark);
    b.box(s * 1.2, 1.5, 1, 0.3, 0.25, 0.15, coral);
    glow.ball(s * 0.7, 0.95, 2.15, 0.24, '#fff2c0'); glow.box(s * 0.75, 0.95, -2.17, 0.4, 0.22, 0.06, '#ff3b5c');
  }
  b.box(0, 0.6, 2.25, 2.1, 0.3, 0.3, cream); b.box(0, 0.6, -2.25, 2.1, 0.3, 0.3, cream);
  b.cyl(0, 2.5, -0.35, 0.4, 0.2, dark, 0.4, 10); b.cyl(0, 3.5, -0.35, 0.35, 0.16, dark, 0.35, 10);
  const body = new T.Group();
  body.add(new T.Mesh(b.geometry(), vertexLambert()), new T.Mesh(glow.geometry(), new T.MeshBasicMaterial({ vertexColors: true })));
  const lantern = new T.Mesh(new T.SphereGeometry(0.62, 12, 8).scale(1, 0.8, 1), new T.MeshBasicMaterial({ color: '#ffc46b' }));
  lantern.position.set(0, 3, -0.35); body.add(lantern); g.add(body); g.scale.set(...spec.size);
  const w = new Builder(), Z = Math.PI / 2;
  w.cyl(0, 0, 0, 0.46, 0.36, '#2a2340', 0.46, 12, 0, 0, Z); w.cyl(0, 0, 0, 0.24, 0.4, cream, 0.24, 6, 0, 0, Z);
  const wg = w.geometry(), wm = vertexLambert(), wheels = [];
  for (const z of [1.35, -1.35]) for (const x of [-0.98, 0.98]) {
    const p = new T.Group(), m = new T.Mesh(wg, wm); p.position.set(x, 0.46, z); p.add(m); g.add(p); wheels.push({ p, m, front: z > 0 });
  }
  return { group: g, body, lantern, wheels };
}

/** Vehicle bodies are near-white so the per-instance colour tints them. */
export function trafficGeometries() {
  const wheels = (b, z) => { for (const s of [-1, 1]) for (const k of [-z, z]) b.cyl(s * 0.95, 0.42, k, 0.42, 0.3, '#241d38', 0.42, 8, 0, 0, Math.PI / 2); };
  const lights = (b, z) => { for (const s of [-1, 1]) { b.box(s * 0.65, 0.85, z, 0.4, 0.22, 0.1, '#ffffff'); b.box(s * 0.65, 0.85, -z, 0.4, 0.22, 0.1, '#ff2030'); } };
  const hatch = new Builder(); hatch.box(0, 0.8, 0, 2, 0.75, 4, '#ffffff'); hatch.box(0, 1.45, -0.3, 1.7, 0.65, 2.2, '#3a3358'); hatch.box(0, 1.82, -0.3, 1.6, 0.1, 2, '#ffffff'); wheels(hatch, 1.25); lights(hatch, 2);
  const van = new Builder(); van.box(0, 1.65, -0.5, 2.1, 2.3, 3.4, '#ffffff'); van.box(0, 1.1, 1.7, 2, 1.2, 1.2, '#dddddd'); van.box(0, 1.9, 1.35, 1.8, 0.7, 0.6, '#3a3358'); wheels(van, 1.4); lights(van, 2.3);
  const milk = new Builder(); milk.box(0, 0.7, 0, 1.9, 0.6, 4.2, '#ffffff'); milk.box(0, 1.5, 1.2, 1.8, 1.1, 1.3, '#ffffff'); milk.box(0, 1.65, 1.87, 1.5, 0.6, 0.05, '#3a3358');
  for (let i = 0; i < 3; i++) milk.cyl(0, 1.4, -1.5 + i * 0.9, 0.42, 1.7, '#e8e8f0', 0.42, 8, 0, 0, Math.PI / 2); wheels(milk, 1.3); lights(milk, 2.1);
  const bus = new Builder(); bus.box(0, 1.75, 0, 2.5, 2.5, 8.6, '#ffffff'); bus.box(0, 2.15, 0, 2.56, 0.9, 7.8, '#3a3358'); bus.box(0, 2.1, 4.28, 2.1, 1.1, 0.08, '#3a3358'); bus.box(0, 3.1, 0, 2.3, 0.25, 7.6, '#dddddd'); for (let i = -3; i <= 3; i++) bus.box(0, 2.15, i * 1.15, 2.6, 0.9, 0.16, '#ffffff'); wheels(bus, 2.8); lights(bus, 4.32);
  const truck = new Builder(); truck.box(0, 0.85, 0, 2, 0.65, 4.8, '#ffffff'); truck.box(0, 1.6, 0.7, 1.85, 0.95, 1.5, '#ffffff'); truck.box(0, 1.68, 0.7, 1.9, 0.5, 1.2, '#3a3358'); for (const s of [-1, 1]) truck.box(s * 0.95, 1.35, -1.2, 0.1, 0.4, 2.2, '#dddddd'); truck.box(0, 1.35, -1.2, 1.5, 0.7, 1.7, '#a3764f'); wheels(truck, 1.5); lights(truck, 2.4);
  return [hatch, van, milk, bus, truck].map(b => b.geometry());
}
