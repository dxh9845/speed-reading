// The Baron. Three phases: a brawl, a hunt in the dark, and a furious finish with bombs.
import { Guard, SKILL } from './guards.js';

const turn = (d) => Math.atan2(Math.sin(d), Math.cos(d));

export class Baron extends Guard {
  reset() {
    super.reset();
    Object.assign(this, { phase: this.phase || 1, hp: 6, act: 'think', actT: 1.4, waves: [], dir: [0, 1], struckOnce: false, left: 0, turnNo: 0, curious: null, throwing: false });
    this.state = this.phase === 2 ? 'patrol' : 'chase';
  }
  get open() { return this.awake && this.stun > 0; }
  get maxHp() { return 6; }

  update(dt, p, hidden) {
    this.speed = 0;
    for (const k of ['startle', 'hitT', 'blockT']) this[k] = Math.max(0, this[k] - dt);
    for (const w of this.waves) {
      w.r += 8.5 * dt;
      if (!w.hit && Math.abs(Math.hypot(p.x - w.x, p.z - w.z) - w.r) < 0.45 && p.y < 0.55 && p.state !== 'hidden') { w.hit = true; this.emit('hit', this); }
    }
    this.waves = this.waves.filter((w) => w.r < 17);
    if (!this.awake) return;
    if (this.stun > 0) { this.stun -= dt; if (this.stun <= 0) this.think(0.7); return; }
    if (this.rest > 0) { this.rest -= dt; return; }
    this[this.act](dt, p, hidden);
  }
  think(wait = 0.9) { this.act = this.phase === 2 ? 'prowl' : 'ponder'; this.actT = wait * (this.phase === 3 ? 0.65 : 1); this.wind = 0; this.throwing = false; }
  ponder(dt, p) {
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    this.look(dt, dx, dz, 5); this.actT -= dt;
    if (d > 4) this.walk(dt, p.x, p.z, this.t.walk);
    if (this.actT > 0) return;
    const n = this.turnNo++;
    if (d < 3.4 && n % 3 !== 2) return this.begin('swipe', 0.75, false);
    if (this.phase === 3 && n % 2 === 0) { this.left = 3; return this.begin('lob', 0.65, true); }
    if (n % 2) return this.begin('slam', 0.95, true);
    this.left = this.phase === 3 ? 2 : 1; this.begin('charge', 0.85, true);
  }
  begin(act, wind, throwing) { this.act = act; this.wind = wind; this.throwing = throwing; this.struckOnce = false; this.emit('windup', this); }
  // Counts the wind-up down, tracking the player until just before the blow. True once it lands.
  coil(dt, p) {
    if (this.wind <= 0) return true;
    if (this.wind > 0.22) this.look(dt, p.x - this.x, p.z - this.z, 7);
    this.wind -= dt * SKILL.swing; return this.wind <= 0;
  }
  swipe(dt, p) {
    if (!this.coil(dt, p)) return;
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    this.emit(d < this.t.reach + 0.4 && p.y < 2 && this.inView(p, 2) ? 'hit' : 'miss', this); this.rest = 0.9; this.think(0.5);
  }
  slam(dt, p) {
    if (!this.coil(dt, p)) return;
    this.waves.push({ x: this.x, z: this.z, r: 1 }); if (this.phase === 3) this.waves.push({ x: this.x, z: this.z, r: -5 });
    this.emit('quake', this); this.rest = 0.9; this.think(0.8);
  }
  lob(dt, p) {
    if (!this.coil(dt, p)) return;
    this.emit('bomb', this);
    if (--this.left > 0) this.begin('lob', 0.55, true); else { this.rest = 1; this.think(1); }
  }
  charge(dt, p) {
    if (this.wind > 0) { this.coil(dt, p); this.dir = [Math.sin(this.yaw), Math.cos(this.yaw)]; return; }
    const v = 15 + this.phase, [dx, dz] = this.dir, [x0, z0, x1, z1] = this.level.edge;
    this.x += dx * v * dt; this.z += dz * v * dt; this.speed = v;
    if (!this.struckOnce && Math.hypot(p.x - this.x, p.z - this.z) < 1.5 && p.y < 2.2) { this.struckOnce = true; this.emit('hit', this); }
    const safe = this.level.boxes.find((b) => b.kind === 'safe' && this.x + 0.7 > b.x0 && this.x - 0.7 < b.x1 && this.z + 0.7 > b.z0 && this.z - 0.7 < b.z1);
    const edge = this.x < x0 || this.x > x1 || this.z < z0 || this.z > z1;
    if (!safe && !edge) return;
    this.x = Math.max(x0, Math.min(x1, this.x)) - (safe ? dx * 0.8 : 0); this.z = Math.max(z0, Math.min(z1, this.z)) - (safe ? dz * 0.8 : 0);
    this.goal = null; this.emit('crash', this);
    if (this.phase === 2) { this.state = 'patrol'; this.detect = 0; this.rest = 1.2; return this.think(); }
    if (--this.left > 0 && !safe) return this.begin('charge', 0.6, true);
    this.stun = 3.1; this.throwing = false;
  }
  // Lights out. He stalks the deck with a lantern, and can't see you in the dark unless the beam finds you.
  prowl(dt, p, hidden) {
    const sight = hidden ? 0 : this.sees(p);
    if (sight) { this.detect += dt * (0.5 + sight * 2.6) * SKILL.see * (p.sneak ? 0.6 : 1); this.look(dt, p.x - this.x, p.z - this.z, 2.5); } else this.detect = Math.max(0, this.detect - dt * 0.3);
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    if (!hidden && p.noise > d) this.curious = [p.x, p.z];
    if (this.detect >= 1) { this.curious = null; this.state = 'chase'; this.left = 1; this.emit('spotted', this); return this.begin('charge', 0.7, true); }
    if (sight) return;
    if (this.pause > 0) { this.pause -= dt; this.yaw += Math.cos(this.pause * 2.4) * dt * 1.6; return; }
    const [x, z] = this.curious || this.def.pts[this.wp];
    if (this.walk(dt, x, z, this.t.walk * (this.curious ? 1.3 : 1))) { this.goal = null; if (this.curious) this.curious = null; else this.wp = (this.wp + 1) % this.def.pts.length; this.pause = 1.3; }
  }
  behind(p, r = 2.6) {
    if (this.phase !== 2 || this.state !== 'patrol' || this.rest > 0 || !this.awake || p.y > 1) return false;
    return Math.hypot(p.x - this.x, p.z - this.z) < r && Math.abs(turn(Math.atan2(p.x - this.x, p.z - this.z) - this.yaw)) > 1.3;
  }
  liftable() { return false; }
  suspect(x, z) { if (this.phase === 2 && this.state === 'patrol') { this.curious = [x, z]; this.goal = null; this.pause = 0.3; this.startle = 0.25; } }
  spot() {} calm() { if (this.phase === 2) { this.state = 'patrol'; this.detect = 0; this.think(); } }

  strike(p, dmg = 1) {
    if (!this.open) { this.blockT = 0.3; this.emit('block', this); return 'block'; }
    this.hitT = 0.3; this.wound(dmg); return 'hit';
  }
  countered() { this.wind = 0; this.hitT = 0.3; this.act = 'ponder'; this.stun = 2.4; }
  // A batted bomb, or a blow from behind in the dark.
  bombed() { this.hitT = 0.3; this.stun = 2.8; this.wind = this.rest = 0; this.wound(1); }
  fall() {
    this.hitT = 0.3; this.detect = 0; this.stun = 0; this.wound(3);
    if (this.phase !== 2 || !this.awake) return;
    // He vanishes in a puff of soot and turns up across the deck.
    const far = [...this.def.pts].sort((a, b) => Math.hypot(b[0] - this.x, b[1] - this.z) - Math.hypot(a[0] - this.x, a[1] - this.z))[0];
    this.emit('vanish', this); [this.x, this.z] = far; this.goal = null; this.rest = 1; this.think();
  }
  wound(n) {
    this.hp -= n; this.emit('struck', this);
    if (this.hp > 0) return;
    if (this.phase === 3) { Object.assign(this, { state: 'ko', timer: 1e9, wind: 0, stun: 0, hp: 0, waves: [] }); return this.emit('won', this); }
    this.phase++; const { x, z } = this; this.reset(); this.x = x; this.z = z; this.rest = 1.2; this.think(0.5); this.emit('phase', this);
  }
}
