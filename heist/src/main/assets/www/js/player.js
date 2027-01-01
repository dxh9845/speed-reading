// The thief's movement: run, sneak, double jump, glide, wires, spires, hooks and pipes.
import { GRAVITY, moveBody, raycast, floorAt } from './physics.js';

const RUN = 7.5, SNEAK = 2.8, JUMP = 9.6, JUMP2 = 8.8, HANG = 2.5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Player {
  constructor(level, emit = () => {}) {
    this.level = level; this.emit = emit;
    Object.assign(this, { r: 0.35, h: 1.5, maxHp: 4, hp: 4, soft: false });
    this.place(level.spawn);
  }
  place(p) {
    Object.assign(this, {
      x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, yaw: Math.PI, state: 'move', grounded: true, jumps: 0,
      coyote: 0, buffer: 0, held: 0, cool: 0, attackT: 0, hurtT: 0, glide: false, assist: null, on: null, sneak: false, noise: 0, wall: null, stride: 0,
      combo: 0, comboT: 0, swingLen: 0.3, atkBuf: 0, rollT: 0, rollCool: 0, landT: 0, flipT: 0, dive: null, actT: 0, push: 0,
      flow: 0, dashT: 0, dashed: false, lastWall: '', touch: null, touchT: 0, wallT: 0, slide: 0, h: 1.5,
    });
  }

  // in: {mx, mz} world-space stick (length 0..1), jump held, jumpP / attackP pressed this step, sneak.
  // free: jump gaps, vault obstacles and step onto wires without a button.
  // auto: also glide and leap off spires and hooks, so steering alone is enough.
  update(dt, i) {
    this.cool = Math.max(0, this.cool - dt);
    this.attackT = Math.max(0, this.attackT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.noise = 0;
    this.sneak = i.sneak;
    this.held = i.jump ? this.held + dt : 0;
    this.buffer = i.jumpP ? 0.13 : Math.max(0, this.buffer - dt);
    for (const k of ['comboT', 'rollCool', 'landT', 'flipT']) this[k] = Math.max(0, this[k] - dt);
    this.atkBuf = i.attackP ? 0.3 : Math.max(0, this.atkBuf - dt);
    if (i.rollP && this.state === 'move' && this.grounded && this.rollCool <= 0) this.startRoll(i);
    // Three-hit chain. Early taps are remembered, so mashing and rhythm both flow.
    if (this.atkBuf > 0 && this.attackT <= 0.06 && (this.state === 'move' || this.state === 'wire' || this.state === 'spire') && !this.dive) {
      this.combo = this.comboT > 0 ? (this.combo % 3) + 1 : 1;
      this.attackT = this.swingLen = this.combo === 3 ? 0.44 : 0.28;
      this.comboT = this.attackT + 0.45; this.atkBuf = 0; this.noise = 2.5;
      this.emit('swipe', this.combo);
    }
    // Flow builds as moves are chained, lifts top speed, and drains away when you dawdle.
    this.touchT = Math.max(0, this.touchT - dt);
    this.flow = Math.max(0, this.flow - dt * (Math.hypot(this.vx, this.vz) > 4 || !['move', 'spire'].includes(this.state) ? 0.07 : 0.45));
    this[this.state](dt, i);
    if (this.soft) this.noise *= 0.45;
  }

  get pace() { return RUN * (1 + 0.28 * this.flow); }
  chain(n = 0.14) { this.flow = Math.min(1, this.flow + n); }

  face(x, z, dt, rate = 14) {
    if (Math.hypot(x, z) < 0.05) return;
    const d = Math.atan2(x, z) - this.yaw;
    this.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, rate * dt);
  }

  move(dt, i) {
    const mag = Math.hypot(i.mx, i.mz);
    if (this.assist) return this.fly(dt, i);
    if (this.dive) this.home();
    if (i.rollP && !this.grounded && !this.dashed && !this.dive) this.dash(i);
    if (this.dashT > 0) { this.dashT -= dt; this.vx = this.hx * 15; this.vz = this.hz * 15; this.vy = Math.max(this.vy, 0.5); }
    const top = this.glide ? 8.6 + 1.6 * this.flow : i.sneak && this.grounded ? SNEAK : this.attackT > 0 && this.grounded ? 2.5 : this.pace;
    const acc = (this.grounded ? 55 : 24) * dt;
    const dx = i.mx * top - this.vx, dz = i.mz * top - this.vz, dd = Math.hypot(dx, dz);
    const k = this.dive || this.dashT > 0 ? 0 : dd > acc ? acc / dd : 1;
    this.vx += dx * k; this.vz += dz * k;
    if (this.attackT <= 0 && !this.dive) this.face(i.mx, i.mz, dt);

    if (this.grounded) { this.coyote = 0.12; this.jumps = 0; this.lastWall = ''; this.dashed = false; } else this.coyote = Math.max(0, this.coyote - dt);
    if (this.grounded && (i.free || i.auto) && !i.sneak && mag > 0.7 && this.freerun(i, mag)) return;
    const gap = i.auto && !this.grounded ? this.y - floorAt(this.x, this.y, this.z, this.level.boxes) : 0;
    // One-thumb play spends the double jump when a wall is coming up that the first jump won't clear.
    if (i.auto && !this.grounded && this.jumps === 1 && this.vy < 0 && gap > 2.5 && mag > 0.7 &&
      raycast(this.x, this.y + 0.1, this.z, i.mx / mag, 0, i.mz / mag, 6, this.level.boxes) < 6) this.buffer = 0.1;
    if (this.buffer > 0 && this.coyote <= 0 && this.touchT > 0 && this.kick(i)) return;
    if (this.buffer > 0 && (this.coyote > 0 || this.jumps < 2)) {
      const first = this.coyote > 0;
      this.buffer = this.coyote = 0;
      this.jumps = first ? 1 : 2;
      if (this.aim(i, first ? 9.5 : 11)) return;
      this.vy = first ? JUMP : JUMP2;
      this.held = 0; this.grounded = false; this.cool = Math.max(this.cool, 0.12);
      if (!first) this.flipT = 0.42;
      this.emit(first ? 'jump' : 'jump2');
    }

    const drop = i.auto && !i.sneak && mag > 0.3 && (this.glide ? gap > 1 : this.vy < -3 && gap > 2.5);
    const glide = !this.dive && !this.grounded && this.vy < -0.5 && ((i.jump && this.held > 0.12) || drop);
    if (glide && !this.glide) this.emit('glide');
    this.glide = glide;
    this.vy = Math.max(this.vy - GRAVITY * dt, -24);
    if (glide) this.vy = Math.max(this.vy, Math.min(this.vy + 60 * dt, -2.3));

    const wasAir = !this.grounded, fall = this.vy, from = this.y;
    moveBody(this, dt, this.level.boxes);
    if (this.wall && !this.grounded) { this.touch = this.wall; this.touchT = 0.14; }
    if (fall < 0) for (const a of this.level.awnings) {
      if (from < a.y - 0.05 || this.y > a.y + 0.05 || Math.abs(this.x - a.x) > a.w / 2 + 0.2 || Math.abs(this.z - a.z) > a.d / 2 + 0.2) continue;
      // Holding jump (or one-thumb play) rides the bounce for extra height.
      Object.assign(this, { y: a.y + 0.06, vy: i.jump || i.auto ? 16 : 12.5, grounded: false, jumps: 1, coyote: 0, held: 0, glide: false, dive: null, cool: 0.35, flipT: 0.5, noise: 3 });
      this.dashed = false; this.lastWall = ''; this.chain(0.2); this.emit('bounce', a); return;
    }
    if (this.grounded && wasAir) {
      if (this.dive) { this.dive = null; this.landT = 0.3; this.vx = this.vz = 0; this.noise = 5; this.emit('slam'); }
      // Land hard while moving and you tumble out of it, keeping your speed.
      else if (fall < -12 && mag > 0.6 && !i.sneak && floorAt(this.x + (i.mx / mag) * 3.2, this.y + 0.1, this.z + (i.mz / mag) * 3.2, this.level.boxes) > this.y - 0.5) { this.noise = 3; this.chain(0.08); this.startRoll({ mx: i.mx, mz: i.mz }); return; }
      else if (fall < -4) { this.landT = Math.min(0.26, -fall / 60); this.noise = i.sneak ? 2 : 6; this.emit('land'); }
    }
    if (this.grounded && mag > 0.1) {
      const sp = Math.hypot(this.vx, this.vz);
      if (!i.sneak && sp > 4) this.noise = Math.max(this.noise, 4.5);
      this.stride += sp * dt;
      if (this.stride > (i.sneak ? 1.1 : 2.1)) { this.stride = 0; this.emit(i.sneak ? 'tiptoe' : 'step'); }
    }
    // Scramble over a ledge that was only just missed.
    if (!this.grounded && this.wall && mag > 0.3 && this.vy < 4) {
      const up = this.wall.top - this.y;
      if (up > 0 && up < 1.25 && -(i.mx * this.wall.nx + i.mz * this.wall.nz) > 0.3) this.vy = Math.sqrt(2 * GRAVITY * (up + 0.25));
    }
    this.grab(i, mag);
    if (this.state === 'move' && !this.grounded && mag > 0.6) this.tryWall(i);
  }

  dash(i) {
    const m = Math.hypot(i.rx || 0, i.rz || 0) > 0.1 ? [i.rx, i.rz] : Math.hypot(i.mx, i.mz) > 0.1 ? [i.mx, i.mz] : [Math.sin(this.yaw), Math.cos(this.yaw)], l = Math.hypot(...m);
    this.hx = m[0] / l; this.hz = m[1] / l; this.yaw = Math.atan2(this.hx, this.hz);
    this.dashed = true; this.dashT = 0.17; this.glide = false; this.attackT = 0; this.chain(0.06); this.emit('dash');
  }
  // Spring off a wall that is too tall to jump over. Each wall gives one kick until you touch something else.
  kick(i) {
    const w = this.touch, id = `${w.nx},${w.nz}`;
    if (w.top - this.y < 3.2 && this.jumps < 2 || w.top - this.y < 0.8 || this.lastWall === 'k' + id) return false;
    const along = w.nx ? [0, i.mz] : [i.mx, 0];
    Object.assign(this, { buffer: 0, touchT: 0, lastWall: 'k' + id, jumps: 1, dashed: false, held: 0, glide: false, flipT: 0.42, cool: 0.1, vx: w.nx * 7 + along[0] * 4, vz: w.nz * 7 + along[1] * 4, vy: 10 });
    this.yaw = Math.atan2(this.vx, this.vz); this.chain(0.16); this.emit('kick'); return true;
  }
  wallAt(nx, nz, y) { return raycast(this.x, this.y + y, this.z, -nx, 0, -nz, 0.75, this.level.boxes) < 0.7; }
  // Running alongside a tall wall in mid-air sticks you to it for a second.
  tryWall(i) {
    if (this.cool > 0 || i.sneak || this.glide || this.dive || this.assist || this.vy > 7 || this.vy < -13) return;
    const X = Math.abs(this.vx) > Math.abs(this.vz), v = X ? this.vx : this.vz, s = Math.sign(v), into = X ? i.mz : i.mx;
    if (Math.abs(v) < 4.5 || (X ? i.mx : i.mz) * s < 0.5) return;
    for (const q of [1, -1]) {
      const nx = X ? 0 : q, nz = X ? q : 0, id = `r${nx},${nz}`;
      if (into * q > -0.05 || this.lastWall === id || !this.wallAt(nx, nz, 0.3) || !this.wallAt(nx, nz, 1.7)) continue;
      if (floorAt(this.x, this.y, this.z, this.level.boxes) > this.y - 0.5 || raycast(this.x, this.y + 0.8, this.z, X ? s : 0, 0, X ? 0 : s, 1.6, this.level.boxes) < 1.6) continue;
      Object.assign(this, { state: 'wallrun', lastWall: id, wallT: 1.15, wn: [nx, nz], wt: [X ? s : 0, X ? 0 : s], vy: Math.max(this.vy, 3.4), jumps: 1, dashed: false, dashT: 0 });
      this.chain(0.16); this.emit('wallrun'); return;
    }
  }
  wallrun(dt, i) {
    const [nx, nz] = this.wn, [tx, tz] = this.wt, v = this.pace * 1.12;
    this.wallT -= dt; this.vy -= 6.5 * dt; this.vx = tx * v - nx * 0.5; this.vz = tz * v - nz * 0.5;
    moveBody(this, dt, this.level.boxes);
    this.yaw = Math.atan2(tx, tz);
    this.stride += v * dt; if (this.stride > 1.9) { this.stride = 0; this.emit('step'); }
    const mag = Math.hypot(i.mx, i.mz);
    if (i.auto && this.wallT < 0.2 && mag > 0.5) this.buffer = 0.1;
    if (this.buffer > 0) {
      Object.assign(this, { state: 'move', buffer: 0, held: 0, jumps: 1, cool: 0.18, flipT: 0.42 });
      if (this.aim(i, 11)) return;
      this.vx = tx * v * 0.95 + nx * 4.5; this.vz = tz * v * 0.95 + nz * 4.5; this.vy = 10; this.lastWall = `k${nx},${nz}`; this.chain(0.1); this.emit('kick');
    } else if (this.grounded || this.wallT <= 0 || i.mx * tx + i.mz * tz < 0.1 || !this.wallAt(nx, nz, 0.5) || Math.abs(tx ? this.vx : this.vz) < 1) { this.state = 'move'; this.cool = 0.15; this.touchT = 0; }
  }

  freerun(i, mag) {
    const ux = i.mx / mag, uz = i.mz / mag;
    for (const w of this.level.wires) for (const s of [1, -1]) {
      const ex = s > 0 ? w.ax : w.bx, ez = s > 0 ? w.az : w.bz, ey = s > 0 ? w.ay : w.by;
      const wx = ((w.bx - w.ax) / w.len) * s, wz = ((w.bz - w.az) / w.len) * s;
      if (this.cool <= 0 && Math.hypot(ex - this.x, ez - this.z) < 1.1 && Math.abs(ey - this.y) < 0.8 && ux * wx + uz * wz > 0.75) { this.attach('wire', w); return true; }
    }
    if (Math.hypot(this.vx, this.vz) < 4 && !this.wall) return false;
    const edge = floorAt(this.x + ux * 0.55, this.y + 0.1, this.z + uz * 0.55, this.level.boxes) < this.y - 1.2;
    const up = this.wall && -(ux * this.wall.nx + uz * this.wall.nz) > 0.6 ? this.wall.top - this.y : 0;
    if (edge) this.buffer = 0.13;
    else if (up > 0.35 && up < 2.3) { this.vy = Math.sqrt(2 * GRAVITY * (up + 0.3)); this.jumps = 1; this.coyote = 0; this.grounded = false; this.emit('jump'); }
    return false;
  }

  // Look for a spire or hook in the stick's direction and jump exactly onto it.
  aim(i, reach = 12.5) {
    const mag = Math.hypot(i.mx, i.mz);
    if (mag < 0.3) return false;
    let best = null, bs = 1e9;
    const consider = (kind, o, ty) => {
      if (o === this.on) return;
      const dx = o.x - this.x, dz = o.z - this.z, d = Math.hypot(dx, dz), dy = ty - this.y;
      if (d < 2 || d > reach || dy > 3.4 || dy < -14) return;
      const dot = (dx * i.mx + dz * i.mz) / (d * mag);
      if (dot < 0.87) return;
      const len = Math.hypot(d, dy), s = d * (2.2 - dot);
      if (s < bs && raycast(this.x, this.y + 1, this.z, dx / len, dy / len, dz / len, len - 1, this.level.boxes) >= len - 1.01) { bs = s; best = { kind, o, dx, dz, dy, d, ty }; }
    };
    for (const s of this.level.spires) consider('spire', s, s.y);
    for (const h of this.level.hooks) consider('swing', h, h.y - HANG);
    if (!best) return false;
    const apex = Math.max(0, best.dy) + 0.5 + best.d * 0.25;
    this.vy = Math.sqrt(2 * GRAVITY * apex);
    const T = this.vy / GRAVITY + Math.sqrt((2 * (apex - best.dy)) / GRAVITY);
    this.vx = best.dx / T; this.vz = best.dz / T;
    this.assist = { ...best, t: T };
    this.state = 'move'; this.on = null; this.grounded = this.glide = false;
    this.emit('leap');
    return true;
  }
  // Plunge onto a target below, tracking it as it moves.
  startDive(o) { this.dive = o; this.vy = Math.min(this.vy, -6); this.glide = false; this.emit('dive'); }
  home() {
    const o = this.dive, T = Math.max(0.08, (this.y - o.y) / 20);
    this.vy = Math.max(this.vy - 1.5, -22);
    const dx = o.x - this.x, dz = o.z - this.z, d = Math.hypot(dx, dz), v = Math.min(14, d / T);
    if (d > 0.05) { this.vx = (dx / d) * v; this.vz = (dz / d) * v; this.yaw = Math.atan2(dx, dz); }
  }
  startRoll(i) {
    const rx = i.rx || 0, rz = i.rz || 0, m = Math.hypot(rx, rz) || Math.hypot(i.mx, i.mz);
    const dx = Math.hypot(rx, rz) ? rx : i.mx, dz = Math.hypot(rx, rz) ? rz : i.mz;
    this.hx = m > 0.1 ? dx / m : Math.sin(this.yaw); this.hz = m > 0.1 ? dz / m : Math.cos(this.yaw);
    this.yaw = Math.atan2(this.hx, this.hz);
    this.state = 'roll'; this.rollT = 0.4; this.rollCool = 0.55; this.attackT = 0; this.emit('roll');
  }
  roll(dt) {
    this.rollT -= dt; this.h = 0.75;
    const v = this.pace * 0.72 + 17 * Math.max(0, this.rollT);
    this.vx = this.hx * v; this.vz = this.hz * v; this.vy -= GRAVITY * dt;
    moveBody(this, dt, this.level.boxes);
    // Keep rolling while there's no headroom to stand.
    const low = raycast(this.x, this.y + 0.4, this.z, 0, 1, 0, 1.1, this.level.boxes) < 1.1;
    if ((this.rollT <= 0 && !low) || !this.grounded) { this.h = 1.5; this.state = 'move'; this.jumps = this.grounded ? 0 : 1; }
  }
  // Silent knock-out from behind.
  startTakedown(g) {
    this.state = 'takedown'; this.on = g; this.actT = 0.62; this.vx = this.vz = this.vy = 0; this.attackT = 0;
    this.x = g.x - Math.sin(g.yaw) * 0.75; this.z = g.z - Math.cos(g.yaw) * 0.75; this.yaw = g.yaw;
  }
  takedown(dt) {
    const was = this.actT; this.actT -= dt;
    if (was > 0.3 && this.actT <= 0.3) this.emit('takedown', this.on);
    if (this.actT <= 0) { this.state = 'move'; this.on = null; this.grounded = true; }
  }
  enterHide(spot) {
    Object.assign(this, { state: 'hidden', on: spot, x: spot.x, y: spot.y, z: spot.z, vx: 0, vy: 0, vz: 0, push: 0, attackT: 0, grounded: true });
    this.emit('hide', spot);
  }
  hidden(dt, i) {
    const m = Math.hypot(i.mx, i.mz);
    this.push = m > 0.6 ? this.push + dt : 0;
    if (this.buffer > 0 || this.push > 0.35) this.leaveHide(m > 0.3 ? i.mx / m : Math.sin(this.yaw), m > 0.3 ? i.mz / m : Math.cos(this.yaw));
  }
  leaveHide(dx, dz) {
    const s = this.on; this.buffer = 0;
    Object.assign(this, { state: 'move', on: null, y: s.y + 1.15, vx: dx * 4.5, vz: dz * 4.5, vy: 4, grounded: false, jumps: 1, cool: 0.2 });
    this.yaw = Math.atan2(dx, dz); this.emit('unhide', s);
  }
  fly(dt, i) {
    const a = this.assist;
    a.t -= dt;
    this.vy -= GRAVITY * dt;
    this.face(this.vx, this.vz, dt);
    moveBody(this, dt, this.level.boxes);
    if (a.t <= 0) { this.assist = null; this.attach(a.kind, a.o); }
    else if (this.wall || this.grounded) this.assist = null;
    else if (this.buffer > 0 && a.t > 0.25) { this.assist = null; this.jumps = 1; } // a second tap breaks off
  }

  grab(i, mag) {
    const { level } = this;
    if (mag > 0.3) for (const p of level.pipes) {
      const px = p.x + p.nx * 0.45, pz = p.z + p.nz * 0.45;
      if (this.cool <= 0 && Math.hypot(px - this.x, pz - this.z) < 0.75 && this.y > p.y0 - 0.3 && this.y < p.y1 - 0.3 && -(i.mx * p.nx + i.mz * p.nz) > 0.4) return this.attach('pipe', p);
    }
    if (this.grounded || this.cool > 0 || this.vy > 3) return;
    for (const s of level.spires) { const dy = this.y - s.y; if (Math.hypot(s.x - this.x, s.z - this.z) < 0.95 && dy > -0.7 && dy < 0.8) return this.attach('spire', s); }
    for (const h of level.hooks) if (Math.hypot(h.x - this.x, h.z - this.z) < 1.4 && Math.abs(this.y - (h.y - HANG)) < 1.2) return this.attach('swing', h);
    for (const w of level.wires) {
      const t = this.along(w);
      if (t <= 0.01 || t >= 0.99) continue;
      const q = wireAt(w, t), dy = this.y - q.y;
      if (Math.hypot(q.x - this.x, q.z - this.z) < 0.75 && dy > -0.6 && dy < 0.5) return this.attach('wire', w);
    }
  }
  along(w) { return ((this.x - w.ax) * (w.bx - w.ax) + (this.z - w.az) * (w.bz - w.az)) / (w.len * w.len); }

  attach(state, o) {
    const speed = Math.hypot(this.vx, this.vz);
    this.state = state; this.on = o; this.glide = false; this.assist = null; this.jumps = 0; this.lastWall = ''; this.dashed = false; this.dashT = 0; this.chain(state === 'pipe' ? 0.03 : 0.14);
    if (state === 'wire') { this.t = clamp(this.along(o), 0.02, 0.98); this.slide = (this.vx * (o.bx - o.ax) + this.vz * (o.bz - o.az)) / o.len; }
    if (state === 'spire') Object.assign(this, { x: o.x, y: o.y, z: o.z });
    if (state === 'pipe') { this.x = o.x + o.nx * 0.45; this.z = o.z + o.nz * 0.45; this.yaw = Math.atan2(-o.nx, -o.nz); }
    if (state === 'swing') {
      // Swing across the street, in whichever direction we were travelling.
      const ax = o.axis === 'x', s = Math.sign(ax ? this.vx : this.vz) || 1;
      this.hx = ax ? s : 0; this.hz = ax ? 0 : s; this.ang = -0.5; this.spin = Math.max(3.4, speed / HANG);
      this.yaw = Math.atan2(this.hx, this.hz);
    }
    this.vx = this.vy = this.vz = 0; this.grounded = false; this.push = 0;
    this.emit('grab', state);
  }
  // Jump away from whatever we're holding.
  leave(i, vx, vy, vz) {
    this.buffer = 0;
    const from = this.on;
    this.cool = 0.28; this.jumps = 1; this.held = 0;
    if (this.aim(i)) return;
    this.state = 'move'; this.on = null; this.vx = vx; this.vy = vy; this.vz = vz;
    this.lastOn = from; this.emit('jump');
  }

  spire(dt, i) {
    this.face(i.mx, i.mz, dt, 8);
    this.push = Math.hypot(i.mx, i.mz) > 0.7 && !i.sneak ? this.push + dt : 0;
    if (i.auto && this.push > 0.28) this.buffer = 0.1;
    if (this.buffer > 0) this.leave(i, i.mx * RUN, JUMP, i.mz * RUN);
  }
  wire(dt, i) {
    const w = this.on, ux = (w.bx - w.ax) / w.len, uz = (w.bz - w.az) / w.len;
    // Hold a direction and you grind along, faster downhill. Sneaking keeps to a careful walk.
    const want = i.mx * ux + i.mz * uz, hill = clamp(((w.ay - w.by) / w.len) * 9, -2.5, 3);
    const aimV = Math.abs(want) < 0.3 ? 0 : i.sneak ? want * 2.6 : Math.sign(want) * (8.2 + 2 * this.flow) + hill;
    this.slide += clamp(aimV - this.slide, -22 * dt, 22 * dt);
    const v = this.slide;
    this.walk = v;
    this.t += (v * dt) / w.len;
    this.face(ux * v, uz * v, dt, 10);
    const q = wireAt(w, clamp(this.t, 0, 1));
    Object.assign(this, q);
    this.stride += Math.abs(v) * dt;
    if (this.stride > 1) { this.stride = 0; this.emit('tiptoe'); }
    if (this.t <= 0 || this.t >= 1) {
      const s = this.t >= 1 ? 1 : -1;
      this.x += ux * s * 0.5; this.z += uz * s * 0.5;
      this.state = 'move'; this.on = null; this.cool = 0.3; this.vx = ux * Math.max(3, Math.abs(v)) * s; this.vz = uz * Math.max(3, Math.abs(v)) * s; this.vy = 0;
    } else if (this.buffer > 0) this.leave(i, i.mx * this.pace, JUMP, i.mz * this.pace);
  }
  pipe(dt, i) {
    const p = this.on, v = clamp(-(i.mx * p.nx + i.mz * p.nz) * 1.3, -1, 1) * 4.8;
    this.walk = v;
    this.y += v * dt;
    this.stride += Math.abs(v) * dt;
    if (this.stride > 1.2) { this.stride = 0; this.emit('tiptoe'); }
    if (this.y >= p.y1) {
      this.state = 'move'; this.on = null; this.cool = 0.3;
      this.x -= p.nx * 1; this.z -= p.nz * 1; this.y = p.y1; this.grounded = true;
    } else if (this.y <= p.y0) { this.y = p.y0; this.state = 'move'; this.on = null; this.cool = 0.3; }
    else if (this.buffer > 0) this.leave(i, p.nx * 7, JUMP, p.nz * 7);
  }
  swing(dt, i) {
    const h = this.on;
    this.spin += -(GRAVITY / HANG) * Math.sin(this.ang) * dt + (i.mx * this.hx + i.mz * this.hz) * 1.5 * dt;
    if (Math.abs(this.ang) < 0.1 && Math.abs(this.spin) < 2.6) this.spin = Math.sign(this.spin || 1) * 2.6;
    this.spin = clamp(this.spin, -5, 5);
    this.ang = clamp(this.ang + this.spin * dt, -1.35, 1.35);
    this.x = h.x + this.hx * Math.sin(this.ang) * HANG; this.z = h.z + this.hz * Math.sin(this.ang) * HANG;
    this.y = h.y - Math.cos(this.ang) * HANG;
    if (i.auto && this.ang > 0.55 && this.spin > 0 && Math.hypot(i.mx, i.mz) > 0.5) this.buffer = 0.1;
    if (this.buffer > 0) {
      const mag = Math.hypot(i.mx, i.mz), ux = mag > 0.3 ? i.mx / mag : this.hx, uz = mag > 0.3 ? i.mz / mag : this.hz;
      this.leave(i, ux * 9, 10.5, uz * 9);
    }
  }

  hurt(fromX, fromZ) {
    if (this.hurtT > 0 || this.hp <= 0 || this.state === 'roll' || this.state === 'takedown') return false;
    this.hp--; this.hurtT = 1.3; this.flow = 0; this.h = 1.5; this.dashT = 0;
    const dx = this.x - fromX, dz = this.z - fromZ, d = Math.hypot(dx, dz) || 1;
    this.state = 'move'; this.on = null; this.assist = null; this.dive = null; this.cool = 0.4; this.attackT = this.comboT = 0;
    this.vx = (dx / d) * 8; this.vz = (dz / d) * 8; this.vy = 5; this.grounded = false;
    this.emit('hurt');
    return true;
  }
}

export function wireAt(w, t) {
  return { x: w.ax + (w.bx - w.ax) * t, y: w.ay + (w.by - w.ay) * t - w.sag * 4 * t * (1 - t), z: w.az + (w.bz - w.az) * t };
}
