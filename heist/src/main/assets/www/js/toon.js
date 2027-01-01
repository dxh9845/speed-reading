// Cel-shading kit: a geometry builder that merges coloured parts, and ink outlines.
import * as THREE from '../lib/three.module.min.js';

const ramp = new THREE.DataTexture(new Uint8Array([90, 165, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
export const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
const ink = new THREE.MeshBasicMaterial({ color: 0x0c171c, side: THREE.BackSide });
ink.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 hull;')
    .replace('#include <begin_vertex>', 'vec3 transformed = position + hull * 0.022;');
};

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), N = new THREE.Matrix3();
const S = new THREE.Vector3(), P = new THREE.Vector3(), V = new THREE.Vector3(), C = new THREE.Color();

export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.hull = []; }
  // tint(y, color) may adjust colour by height.
  add(geo, color, [x, y, z] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1], [rx, ry, rz, order = 'XYZ'] = [0, 0, 0], tint) {
    const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes.position, n = g.attributes.normal;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, order)), S.set(sx, sy, sz)); N.getNormalMatrix(M);
    const sums = new Map(), keys = [], start = this.nor.length;
    for (let i = 0; i < a.count; i++) {
      V.fromBufferAttribute(a, i).applyMatrix4(M); this.pos.push(V.x, V.y, V.z);
      const k = V.toArray().map((q) => Math.round(q * 500)).join(); keys.push(k);
      C.set(color); if (tint) tint(V.y, C); this.col.push(C.r, C.g, C.b);
      V.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); this.nor.push(V.x, V.y, V.z);
      const s = sums.get(k) || [0, 0, 0]; s[0] += V.x; s[1] += V.y; s[2] += V.z; sums.set(k, s);
    }
    for (let i = 0; i < a.count; i++) {
      const s = sums.get(keys[i]), l = Math.hypot(...s);
      if (l > 1e-3) this.hull.push(s[0] / l, s[1] / l, s[2] / l); else this.hull.push(...this.nor.slice(start + i * 3, start + i * 3 + 3));
    }
    return this;
  }
  // Flat rectangle facing (nx,nz) on a wall, or straight up when both are 0.
  quad(x, y, z, nx, nz, w, h, color) {
    const up = !nx && !nz, rx = up ? 1 : nz, rz = up ? 0 : -nx, a = w / 2, b = h / 2;
    const at = (s, t) => (up ? [x + s * a, y, z - t * b] : [x + rx * s * a, y + t * b, z + rz * s * a]);
    C.set(color);
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      this.pos.push(...at(s, t)); this.nor.push(nx, up ? 1 : 0, nz); this.col.push(C.r, C.g, C.b); this.hull.push(0, 0, 0);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [k, d] of [['position', this.pos], ['normal', this.nor], ['color', this.col], ['hull', this.hull]]) g.setAttribute(k, new THREE.Float32BufferAttribute(d, 3));
    g.computeBoundingSphere();
    return g;
  }
  // Split into square tiles, so the GPU can skip whatever is off screen.
  tiles(size, mat) {
    const cells = new Map(), group = new THREE.Group();
    for (let i = 0; i < this.pos.length; i += 9) {
      const key = Math.floor(this.pos[i] / size) + ',' + Math.floor(this.pos[i + 2] / size);
      if (!cells.has(key)) cells.set(key, new Builder());
      const c = cells.get(key);
      for (const k of ['pos', 'nor', 'col']) for (let j = 0; j < 9; j++) c[k].push(this[k][i + j]);
    }
    for (const c of cells.values()) { const g = c.geometry(); g.deleteAttribute('hull'); group.add(new THREE.Mesh(g, mat)); }
    return group;
  }
  mesh(outline = true, mat = toon) { return inked(this.geometry(), outline, mat); }
}
export function inked(geo, outline = true, mat = toon) {
  const m = new THREE.Mesh(geo, mat);
  if (outline) m.add(new THREE.Mesh(geo, ink));
  return m;
}
export const shapes = {
  box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 12, 8), low: new THREE.SphereGeometry(1, 8, 6),
  tube: new THREE.CylinderGeometry(1, 1, 1, 10), cone: new THREE.ConeGeometry(1, 1, 10), taper: new THREE.CylinderGeometry(0.7, 1, 1, 12), pyramid: new THREE.ConeGeometry(1, 1, 4),
  ring: new THREE.TorusGeometry(1, 0.1, 6, 20),
};
// Soft radial blob used for light pools, glints and shadows.
export function radial(stops, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, col] of stops) r.addColorStop(t, col);
  g.fillStyle = r; g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}
