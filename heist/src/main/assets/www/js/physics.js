// Collision against axis-aligned boxes, plus a small nav grid for guards.
export const GRAVITY = 24;
const STEP = 0.35, EPS = 1e-4;

const hits = (b, x, y, z, r, h) =>
  x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && y + h > b.y0 && y < b.y1;

// Moves a body {x,y,z,vx,vy,vz,r,h}. Sets grounded, and wall = {nx,nz,top} if blocked.
export function moveBody(p, dt, boxes) {
  p.wall = null;
  for (const axis of ['x', 'z']) {
    const v = p['v' + axis];
    p[axis] += v * dt;
    for (const b of boxes) {
      // Anything lower than a step is climbed rather than hit.
      if (!hits(b, p.x, p.y + STEP, p.z, p.r, p.h - STEP)) continue;
      const lo = b[axis + '0'], hi = b[axis + '1'];
      const neg = Math.abs(p[axis] - lo) < Math.abs(p[axis] - hi);
      p[axis] = neg ? lo - p.r - EPS : hi + p.r + EPS;
      p['v' + axis] = 0;
      const n = neg ? -1 : 1;
      p.wall = { nx: axis === 'x' ? n : 0, nz: axis === 'z' ? n : 0, top: b.y1 };
    }
  }
  const was = p.y;
  p.y += p.vy * dt;
  p.grounded = false;
  for (const b of boxes) {
    if (!hits(b, p.x, p.y, p.z, p.r * 0.8, p.h)) continue;
    if (was >= b.y1 - STEP - 0.01 && p.vy <= 0) { p.y = b.y1; p.vy = 0; p.grounded = true; }
    else if (p.vy > 0 && was + p.h <= b.y0 + 0.1) { p.y = b.y0 - p.h; p.vy = 0; }
  }
  // Stay glued to the floor when walking, so small steps don't count as falls.
  if (!p.grounded && p.vy <= 0 && p.vy > -2) {
    const f = floorAt(p.x, p.y + 0.05, p.z, boxes, p.r * 0.8);
    if (p.y - f < 0.06) { p.y = f; p.vy = 0; p.grounded = true; }
  }
}

// Height of the highest surface at or below y.
export function floorAt(x, y, z, boxes, r = 0.1) {
  let f = -99;
  for (const b of boxes) if (b.y1 <= y + 0.01 && b.y1 > f && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) f = b.y1;
  return f;
}

// Distance along a ray to the first box, or max. Direction must be unit length.
export function raycast(ox, oy, oz, dx, dy, dz, max, boxes) {
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  let best = max;
  for (let k = 0; k < boxes.length; k++) {
    const b = boxes[k];
    const xa = (b.x0 - ox) * ix, xb = (b.x1 - ox) * ix, ya = (b.y0 - oy) * iy, yb = (b.y1 - oy) * iy, za = (b.z0 - oz) * iz, zb = (b.z1 - oz) * iz;
    const t0 = Math.max(0, Math.min(xa, xb), Math.min(ya, yb), Math.min(za, zb));
    const t1 = Math.min(best, Math.max(xa, xb), Math.max(ya, yb), Math.max(za, zb));
    if (t0 <= t1 && t0 < best) best = t0;
  }
  return best;
}

// Moves platforms and crushers to where they should be at time T, carrying whoever stands on them.
// Returns the crusher that caught the player, if any.
export function moveBoxes(level, T, p) {
  let caught = null;
  for (const m of level.movers || []) {
    const b = m.box, on = p.grounded && Math.abs(p.y - b.y1) < 0.08 && p.x + 0.3 > b.x0 && p.x - 0.3 < b.x1 && p.z + 0.3 > b.z0 && p.z - 0.3 < b.z1;
    const [x, y, z] = m.at(T), dx = x - (b.x0 + b.x1) / 2, dy = y - b.y1, dz = z - (b.z0 + b.z1) / 2;
    b.x0 += dx; b.x1 += dx; b.y0 += dy; b.y1 += dy; b.z0 += dz; b.z1 += dz;
    if (on) { p.x += dx; p.y = b.y1; p.z += dz; }
    else if (m.crush && hits(b, p.x, p.y, p.z, p.r, p.h)) { caught = m; p.z = p.z > (b.z0 + b.z1) / 2 ? b.z1 + p.r + 0.05 : b.z0 - p.r - 0.05; }
  }
  return caught;
}

export function canSee(ax, ay, az, bx, by, bz, boxes) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1;
  return raycast(ax, ay, az, dx / d, dy / d, dz / d, d, boxes) >= d - 0.01;
}

// One-metre walkability grid at a given floor height.
export class NavGrid {
  constructor(y, [x0, z0, x1, z1], boxes) {
    Object.assign(this, { y, x0, z0, w: Math.floor(x1 - x0), d: Math.floor(z1 - z0) });
    this.open = new Uint8Array(this.w * this.d);
    this.from = new Int32Array(this.w * this.d);
    this.queue = new Int32Array(this.w * this.d);
    const near = boxes.filter((b) => b.y0 < y + 1.6 && b.y1 > y + 0.2);
    const floors = boxes.filter((b) => Math.abs(b.y1 - y) < 0.1);
    for (let c = 0; c < this.open.length; c++) {
      const [x, z] = this.pos(c);
      const over = (b, r) => x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1;
      this.open[c] = floors.some((b) => over(b, 0)) && !near.some((b) => over(b, 0.45)) ? 1 : 0;
    }
  }
  pos(c) { return [this.x0 + (c % this.w) + 0.5, this.z0 + Math.floor(c / this.w) + 0.5]; }
  cell(x, z) {
    const i = Math.floor(x - this.x0), j = Math.floor(z - this.z0);
    return i < 0 || j < 0 || i >= this.w || j >= this.d ? -1 : j * this.w + i;
  }
  walkable(x, z) { const c = this.cell(x, z); return c >= 0 && this.open[c] === 1; }
  nearest(x, z) {
    let best = -1, bd = 1e9;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const c = this.cell(x + i, z + j), d = i * i + j * j;
      if (c >= 0 && this.open[c] && d < bd) { bd = d; best = c; }
    }
    return best;
  }
  clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4);
    for (let k = 1; k <= n; k++) if (!this.walkable(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return false;
    return true;
  }
  // Breadth-first path, already straightened. Returns points, or null if unreachable.
  path(ax, az, bx, bz) {
    if (this.clear(ax, az, bx, bz)) return [[bx, bz]];
    const s = this.nearest(ax, az), t = this.nearest(bx, bz);
    if (s < 0 || t < 0) return null;
    const { from, queue, open, w } = this;
    from.fill(-1); from[s] = s; queue[0] = s;
    for (let head = 0, tail = 1; head < tail && from[t] < 0; head++) {
      const c = queue[head], i = c % w;
      for (const n of [i > 0 ? c - 1 : -1, i < w - 1 ? c + 1 : -1, c - w, c + w])
        if (n >= 0 && n < open.length && open[n] && from[n] < 0) { from[n] = c; queue[tail++] = n; }
    }
    if (from[t] < 0) return null;
    const pts = [];
    for (let c = t; c !== s; c = from[c]) pts.push(this.pos(c));
    pts.push(this.pos(s)); pts.reverse();
    const out = [pts[0]];
    for (let k = 0; k < pts.length - 1;) {
      let n = k + 1;
      while (n + 1 < pts.length && this.clear(...pts[k], ...pts[n + 1])) n++;
      out.push(pts[n]); k = n;
    }
    return out;
  }
}
