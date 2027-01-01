// Guard brains: patrol, get suspicious, give chase, lose the trail, go home.
import { NavGrid, canSee } from './physics.js';

const WALK = 1.8, CHASE = 5.7, HALF_CONE = 0.62;
const turn = (d) => Math.atan2(Math.sin(d), Math.cos(d));

export class Guard {
  constructor(def, level, nav, emit) {
    Object.assign(this, { def, level, nav, emit, range: def.range || 11, hasKey: !!def.key, wake: 1 });
    this.reset();
  }
  reset() {
    const [x, z] = this.def.pts[0];
    Object.assign(this, {
      x, z, y: this.def.y, yaw: 0, wp: 1, state: 'patrol', detect: 0, hp: 3, timer: 0, wind: 0, rest: 0, lifted: 0,
      path: null, goal: null, seen: null, repath: 0, speed: 0, stun: 0, pause: 0,
    });
  }
  get alert() { return this.state === 'chase'; }
  get awake() { return this.state !== 'ko'; }

  walk(dt, gx, gz, speed) {
    this.repath -= dt;
    if (!this.goal || (Math.hypot(this.goal[0] - gx, this.goal[1] - gz) > 1 && this.repath <= 0)) {
      this.goal = [gx, gz]; this.repath = 0.35;
      this.path = this.nav.path(this.x, this.z, gx, gz);
    }
    if (!this.path || !this.path.length) { this.speed = 0; return true; }
    const [tx, tz] = this.path[0], dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.25) { this.path.shift(); return !this.path.length; }
    const s = Math.min(d, speed * dt);
    this.x += (dx / d) * s; this.z += (dz / d) * s; this.speed = speed;
    this.look(dt, dx, dz, speed > 3 ? 10 : 4.5);
    return false;
  }
  look(dt, dx, dz, rate) { this.yaw += turn(Math.atan2(dx, dz) - this.yaw) * Math.min(1, rate * dt); }

  sees(p) {
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), hot = this.alert;
    if (d > this.range * (hot ? 1.5 : 1) || Math.abs(p.y - this.y) > (hot ? 6 : 3.2)) return 0;
    if (d > 0.8 && Math.abs(turn(Math.atan2(dx, dz) - this.yaw)) > HALF_CONE * (hot ? 2 : 1)) return 0;
    if (!canSee(this.x, this.y + 1.6, this.z, p.x, p.y + (p.sneak ? 0.7 : 1.1), p.z, this.level.boxes)) return 0;
    return 1 - d / (this.range * 1.5);
  }

  update(dt, p, hidden) {
    this.speed = 0;
    if (this.state === 'ko') {
      this.timer -= dt;
      if (this.timer <= 0 && Math.hypot(p.x - this.x, p.z - this.z) > 24) this.reset();
      return;
    }
    if (this.stun > 0) { this.stun -= dt; return; }
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), level = Math.abs(p.y - this.y) < 2.5;
    const sight = hidden ? 0 : this.sees(p);

    if (this.state === 'chase') {
      if (sight) { this.seen = [p.x, p.z]; this.timer = 4; } else this.timer -= dt;
      if (this.timer <= 0) { this.state = 'search'; this.timer = 4; this.goal = null; this.emit('lost', this); return; }
      if (this.wind > 0) {
        this.look(dt, dx, dz, 5);
        this.wind -= dt;
        if (this.wind <= 0) { this.rest = 0.8; if (d < 2.1 && Math.abs(p.y - this.y) < 1.5) this.emit('hit', this); }
      } else if (this.rest > 0) this.rest -= dt;
      else if (sight && d < 1.6 && Math.abs(p.y - this.y) < 1.5) { this.wind = 0.45; this.emit('windup', this); }
      else if (this.walk(dt, this.seen[0], this.seen[1], CHASE)) { this.goal = null; this.look(dt, dx, dz, 3); }
      return;
    }

    // Sight fills the meter quickly up close, slowly at the edge of the beam.
    if (sight) { this.detect += dt * (0.5 + sight * 2.4) * (p.sneak ? 0.55 : 1) * this.wake; this.seen = [p.x, p.z]; }
    else this.detect = Math.max(0, this.detect - dt * 0.3);
    if (!hidden && p.noise > d && level && this.state !== 'suspect') this.suspect(p.x, p.z);
    if (this.detect >= 1) return this.spot(p);

    if (this.state === 'suspect') {
      this.timer -= dt;
      if (sight) this.look(dt, dx, dz, 4);
      else if (this.pause > 0) { this.pause -= dt; this.look(dt, this.seen[0] - this.x, this.seen[1] - this.z, 5); }
      else if (this.walk(dt, this.seen[0], this.seen[1], 2.4)) this.yaw += Math.sin(this.timer * 2) * dt * 1.6;
      if (this.timer <= 0) { this.state = 'patrol'; this.goal = null; }
    } else if (this.state === 'search') {
      this.timer -= dt; this.yaw += Math.sin(this.timer * 2.4) * dt * 2.2;
      if (sight) this.detect += dt;
      if (this.timer <= 0) { this.state = 'patrol'; this.goal = null; }
    } else {
      if (this.detect > 0.3) return this.suspect(p.x, p.z);
      if (this.pause > 0) { this.pause -= dt; return; }
      const w = this.def.pts[this.wp];
      if (this.walk(dt, w[0], w[1], WALK)) { this.wp = (this.wp + 1) % this.def.pts.length; this.goal = null; this.pause = 0.9; }
    }
  }
  suspect(x, z) {
    if (!this.awake || this.alert) return;
    this.state = 'suspect'; this.seen = [x, z]; this.timer = 6; this.pause = 0.8; this.goal = null;
    this.emit('suspect', this);
  }
  spot(p) {
    if (!this.awake || this.alert) return;
    this.state = 'chase'; this.detect = 1; this.timer = 4; this.seen = [p.x, p.z]; this.goal = null; this.rest = 0.35;
    this.emit('spotted', this);
  }
  calm() { if (this.awake) Object.assign(this, { state: 'search', timer: 3.5, detect: 0, goal: null, wind: 0 }); }

  // True if the player is close behind a guard who hasn't noticed them.
  liftable(p) {
    if (!this.awake || this.alert || this.lifted >= 3 || Math.abs(p.y - this.y) > 1) return false;
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    return d < 1.9 && Math.abs(turn(Math.atan2(dx, dz) - this.yaw)) > 1.5;
  }
  strike(p) {
    const sneaky = !this.alert;
    this.hp -= sneaky ? 3 : 1;
    if (this.hp <= 0) { this.state = 'ko'; this.timer = 45; this.detect = 0; this.emit('ko', this); }
    else { this.stun = 0.5; this.wind = 0; this.emit('struck', this); this.timer = 4; this.seen = [p.x, p.z]; }
    return sneaky;
  }
}

export function makeGuards(level, emit) {
  const navs = new Map();
  const navFor = (def) => {
    const region = def.region || (def.inside ? [-10, -56, 10, -16] : [-64, -64, 64, 64]);
    const key = def.y + ':' + region;
    if (!navs.has(key)) navs.set(key, new NavGrid(def.y, region, level.boxes));
    return navs.get(key);
  };
  return level.guards.map((d) => new Guard(d, level, navFor(d), emit));
}
// Call after a door opens so guards can use it.
export function rebuildNav(level, guards) {
  const city = new NavGrid(0, [-64, -64, 64, 64], level.boxes);
  for (const g of guards) if (g.def.y === 0) { g.nav = city; g.goal = null; }
}
