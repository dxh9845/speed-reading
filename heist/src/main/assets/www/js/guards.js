// Guard brains. They patrol, get curious, hunt as a pack, search hiding places, and find knocked-out friends.
import { NavGrid, canSee } from './physics.js';
import { lightAt } from './level.js';

const HALF_CONE = 0.62;
const HANDLERS = { patrol: 'patrolStep', suspect: 'suspectStep', search: 'searchStep', tend: 'tendStep' };
const turn = (d) => Math.atan2(Math.sin(d), Math.cos(d));

// Set by the game. `see` scales how sharp guards are, `swing` how fast they attack, and `heat` rises each time you're spotted.
export const SKILL = { see: 1, swing: 1, heat: 0 };
export const reachOf = () => (0.85 + 0.15 * SKILL.see) * (1 + 0.07 * SKILL.heat);

export const TYPES = {
  hound: { hp: 3, walk: 1.8, chase: 5.7, range: 11, wind: 0.55, reach: 2.1, scale: 1, up: 6 },
  // Quick, frail, and whistles for the whole neighbourhood.
  scout: { hp: 2, walk: 2.3, chase: 6.9, range: 13, wind: 0.42, reach: 1.9, scale: 0.9, up: 9, call: 30 },
  // Shrugs off hits from the front until it swings or is countered.
  brute: { hp: 5, walk: 1.5, chase: 4.6, range: 10, wind: 0.8, reach: 2.6, scale: 1.28, up: 6, armour: true },
  // Throws from a distance, including at anyone perched overhead.
  slinger: { hp: 2, walk: 1.7, chase: 4.8, range: 13, wind: 0.65, reach: 1.9, scale: 0.97, up: 15, throws: true },
  curator: { hp: 9, walk: 2.5, chase: 3, range: 13, wind: 1, reach: 1, scale: 0.95, up: 5 },
  baron: { hp: 6, walk: 2.3, chase: 5, range: 13, wind: 0.75, reach: 3.2, scale: 1.5, up: 8 },
};

export class Guard {
  constructor(def, level, nav, emit) {
    const type = def.type || 'hound';
    Object.assign(this, { def, level, nav, emit, type, t: TYPES[type], hasKey: !!def.key, wake: 1, mates: [this], rnd: Math.random });
    this.range = Math.min(this.t.range, def.range || 99);
    this.reset();
  }
  reset() {
    const [x, z] = this.def.pts[0];
    Object.assign(this, {
      x, z, y: this.def.y, yaw: 0, wp: 1, state: 'patrol', detect: 0, hp: this.t.hp, timer: 0, wind: 0, rest: 0, lifted: 0,
      path: null, goal: null, seen: null, heading: [0, 0], repath: 0, speed: 0, stun: 0, pause: 0, wary: 0, cant: 0, queue: [],
      kx: 0, kz: 0, startle: 0, hitT: 0, blockT: 0, stashed: false, tended: false, body: null, hurry: false, side: 1,
    });
  }
  get alert() { return this.state === 'chase'; }
  get awake() { return this.state !== 'ko'; }

  walk(dt, gx, gz, speed, face = true) {
    this.repath -= dt;
    if (!this.goal || (Math.hypot(this.goal[0] - gx, this.goal[1] - gz) > 0.8 && this.repath <= 0)) {
      this.goal = [gx, gz]; this.repath = 0.3;
      this.path = this.nav.path(this.x, this.z, gx, gz);
    }
    if (!this.path || !this.path.length) { this.speed = 0; return true; }
    const [tx, tz] = this.path[0], dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.25) { this.path.shift(); return !this.path.length; }
    const s = Math.min(d, speed * dt);
    this.x += (dx / d) * s; this.z += (dz / d) * s; this.speed = speed;
    if (face) this.look(dt, dx, dz, speed > 3 ? 10 : 4.5);
    return false;
  }
  look(dt, dx, dz, rate) { this.yaw += turn(Math.atan2(dx, dz) - this.yaw) * Math.min(1, rate * dt); }
  inView(o, wide = 1) { return Math.abs(turn(Math.atan2(o.x - this.x, o.z - this.z) - this.yaw)) < HALF_CONE * wide; }

  // 0 if unseen, rising to 1 up close. Shadow and crouching shorten how far a guard can make you out.
  sees(p) {
    const d = Math.hypot(p.x - this.x, p.z - this.z), hot = this.alert;
    const range = this.range * reachOf() * (hot ? 1.6 : 1);
    if (d > range || Math.abs(p.y - this.y) > (hot ? this.t.up : 3.2)) return 0;
    if (!hot && d > range * (p.sneak ? 0.45 + 0.65 * lightAt(this.level, p.x, p.y, p.z) : 0.7 + 0.4 * lightAt(this.level, p.x, p.y, p.z))) return 0;
    if (d > 0.8 && !this.inView(p, hot ? 2 : 1)) return 0;
    if (!canSee(this.x, this.y + 1.6, this.z, p.x, p.y + (p.sneak ? 0.7 : 1.1), p.z, this.level.boxes)) return 0;
    return 1 - d / (range * 1.4);
  }

  update(dt, p, hidden) {
    this.speed = 0;
    for (const k of ['startle', 'hitT', 'blockT', 'wary']) this[k] = Math.max(0, this[k] - dt);
    if (Math.abs(this.kx) + Math.abs(this.kz) > 0.1) { // knock-back slides, but never off a roof
      const nx = this.x + this.kx * dt, nz = this.z + this.kz * dt;
      if (this.nav.walkable(nx, nz)) { this.x = nx; this.z = nz; } else this.kx = this.kz = 0;
      const f = Math.exp(-dt * 7); this.kx *= f; this.kz *= f;
    }
    if (this.state === 'ko') {
      this.timer -= dt;
      if (this.timer <= 0 && Math.hypot(p.x - this.x, p.z - this.z) > 24) this.reset();
      return;
    }
    if (this.stun > 0) { this.stun -= dt; return; }
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    const sight = hidden ? 0 : this.sees(p);
    if (this.state === 'chase') return this.hunt(dt, p, d, sight, hidden);

    // Sight fills the meter quickly up close and in the light, slowly in the gloom.
    if (sight) {
      this.detect += dt * (0.3 + sight * 2.5) * (0.15 + 1.1 * lightAt(this.level, p.x, p.y, p.z)) * (p.sneak ? 0.6 : 1) * this.wake * (this.wary > 0 ? 1.4 : 1) * SKILL.see * (1 + 0.15 * SKILL.heat);
      this.seen = [p.x, p.z]; this.heading = [p.vx || 0, p.vz || 0];
    } else this.detect = Math.max(0, this.detect - dt * 0.25);
    if (!hidden && p.noise > d && Math.abs(p.y - this.y) < 2.5 && this.state !== 'suspect') this.suspect(p.x, p.z);
    if (this.detect >= 1) return this.spot(p);
    if (this.state !== 'tend') this.findBody();
    this[HANDLERS[this.state]](dt, p, sight);
  }

  patrolStep(dt, p) {
    if (this.detect > 0.3) return this.suspect(p.x, p.z);
    if (this.pause > 0) {
      // Glance both ways at corners, and now and then check behind.
      this.pause -= dt; this.yaw += Math.cos(this.pause * 2.6) * dt * (this.wary > 0 ? 2.6 : 1.5); return;
    }
    const w = this.def.pts[this.wp];
    if (this.walk(dt, w[0], w[1], this.t.walk * (this.wary > 0 ? 1.3 : 1))) {
      this.wp = (this.wp + 1) % this.def.pts.length; this.goal = null; this.pause = 0.9 + this.rnd() * 1.5;
    }
  }
  suspectStep(dt, p, sight) {
    this.timer -= dt;
    if (sight) { this.look(dt, p.x - this.x, p.z - this.z, 4); return; }
    if (this.pause > 0) { this.pause -= dt; this.look(dt, this.seen[0] - this.x, this.seen[1] - this.z, 6); return; }
    if (this.walk(dt, this.seen[0], this.seen[1], this.hurry ? 4.4 : 2.5)) {
      this.yaw += Math.sin(this.timer * 2) * dt * 2;
      this.arrived = (this.arrived || 0) + dt;
      if (this.arrived > 2.2) { if (this.hurry || this.wary > 0) this.startSearch(); else { this.wary = 20; this.home(); } }
    }
    if (this.timer <= 0) this.home();
  }
  // Work through likely places, sharing them out between guards.
  startSearch(x = this.seen?.[0] ?? this.x, z = this.seen?.[1] ?? this.z) {
    const taken = new Set(this.mates.filter((m) => m !== this && m.state === 'search').flatMap((m) => m.queue.map((q) => q.spot)));
    const near = this.level.hides.filter((h) => Math.abs(h.y - this.y) < 1 && Math.hypot(h.x - x, h.z - z) < 13 && !taken.has(h) && this.rnd() < 0.5)
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 2);
    const [hx, hz] = this.heading, a = this.rnd() * 6.28;
    this.queue = [{ x, z }, { x: x + hx * 0.9, z: z + hz * 0.9 }, ...near.map((h) => ({ x: h.x, z: h.z, spot: h })), { x: x + Math.cos(a) * 7, z: z + Math.sin(a) * 7 }, { x: x - Math.cos(a) * 7, z: z - Math.sin(a) * 7 }];
    Object.assign(this, { state: 'search', timer: 18, goal: null, pause: 0.4, wind: 0, detect: Math.min(this.detect, 0.5), hurry: false });
  }
  searchStep(dt, p) {
    this.timer -= dt;
    if (this.timer <= 0 || !this.queue.length) { this.wary = 40; return this.home(); }
    if (this.pause > 0) { this.pause -= dt; this.yaw += Math.sin(this.pause * 5) * dt * 3; return; }
    const q = this.queue[0];
    if (!this.walk(dt, q.x, q.z, this.t.chase * 0.62)) return;
    if (q.spot) {
      this.look(1, q.x - this.x, q.z - this.z, 9);
      if (Math.hypot(q.x - this.x, q.z - this.z) < 2.8) { this.emit('rummage', this, q.spot); if (p.state === 'hidden' && p.on === q.spot) return this.pull(p); }
    }
    this.queue.shift(); this.goal = null; this.pause = 1.1;
  }
  findBody() {
    for (const m of this.mates) {
      if (m.state !== 'ko' || m.stashed || m.tended || Math.abs(m.y - this.y) > 1) continue;
      if (Math.hypot(m.x - this.x, m.z - this.z) > 9 || !this.inView(m) || !canSee(this.x, this.y + 1.6, this.z, m.x, m.y + 0.6, m.z, this.level.boxes)) continue;
      m.tended = true; this.body = m; this.state = 'tend'; this.goal = null; this.timer = 8; this.startle = 0.35; this.emit('body', this); return;
    }
  }
  tendStep(dt) {
    const m = this.body; this.timer -= dt;
    if (this.timer > 0 && m.state === 'ko' && Math.hypot(m.x - this.x, m.z - this.z) > 1.5 && !this.walk(dt, m.x, m.z, this.t.chase * 0.8)) return;
    if (m.state === 'ko' && Math.hypot(m.x - this.x, m.z - this.z) < 2.6) { m.hp = m.t.hp; m.tended = false; m.startSearch(m.x, m.z); m.stun = 0.8; }
    this.startSearch(m.x, m.z); this.emit('suspect', this);
  }
  home() { Object.assign(this, { state: 'patrol', goal: null, hurry: false, pause: 0 }); }

  hunt(dt, p, d, sight, hidden) {
    const dy = Math.abs(p.y - this.y), dx = p.x - this.x, dz = p.z - this.z, { t } = this;
    if (sight) { this.seen = [p.x, p.z]; this.heading = [p.vx || 0, p.vz || 0]; this.timer = 4.5; } else this.timer -= dt;
    // Saw you climb in? Then the bin won't save you.
    if (p.state === 'hidden' && this.timer > 3.8) {
      if (d < 2.3) return this.pull(p);
      this.walk(dt, p.x, p.z, t.chase); this.timer = 4.2; return;
    }
    // Out of reach overhead: wait a while, then spread out and search instead of staring.
    this.cant = dy > 1.8 && !t.throws ? this.cant + dt : Math.max(0, this.cant - dt * 2);
    if (this.timer <= 0 || this.cant > 6) { this.cant = 0; this.emit('lost', this); return this.startSearch(); }
    if (this.wind > 0) {
      this.look(dt, dx, dz, 6); this.wind -= dt * SKILL.swing;
      if (this.wind <= 0) {
        if (this.throwing) { this.rest = 1.5; this.emit('throw', this); } else {
          this.rest = t.armour ? 1.3 : 0.85; this.lunge(dx, dz, 7);
          if (d < t.reach + 0.5 && dy < 1.5 && !hidden) this.emit('hit', this); else this.emit('miss', this);
        }
      }
      return;
    }
    if (this.rest > 0) { this.rest -= dt; this.look(dt, dx, dz, 2); return; }
    const pack = this.mates.filter((m) => m.alert && Math.hypot(m.x - p.x, m.z - p.z) < 9);
    const busy = pack.filter((m) => m !== this && m.wind > 0).length;
    if (t.throws && sight && d > 3.2 && d < 17) {
      if (!this.mates.some((m) => m !== this && m.throwing && m.wind > 0)) { this.wind = t.wind; this.throwing = true; this.emit('windup', this); }
      else this.look(dt, dx, dz, 6);
      return;
    }
    if (sight && d < t.reach - 0.3 && dy < 1.5 && busy === 0) { this.wind = t.wind; this.throwing = false; this.emit('windup', this); return; }
    if (sight && d < 4 && dy < 1.5 && busy > 0) {
      // Someone else is swinging: circle round to the player's blind side.
      const a = Math.atan2(-dx, -dz) + 0.7 * this.side;
      this.walk(dt, p.x + Math.sin(a) * 3, p.z + Math.cos(a) * 3, 3.4, false); this.look(dt, dx, dz, 8); return;
    }
    // The nearest guard gives chase. The rest cut off where the player is heading.
    const first = !pack.some((m) => m !== this && Math.hypot(m.x - p.x, m.z - p.z) < d);
    const lead = sight && !first ? Math.min(1, d / 8) : 0;
    let gx = this.seen[0] + this.heading[0] * lead, gz = this.seen[1] + this.heading[1] * lead;
    if (!this.nav.walkable(gx, gz)) [gx, gz] = this.seen;
    if (this.walk(dt, gx, gz, t.chase * (this.wake > 1 ? 1.05 : 1))) { this.goal = null; this.look(dt, dx, dz, 3); if (!sight) this.timer -= dt * 2; }
  }
  lunge(dx, dz, v) { const d = Math.hypot(dx, dz) || 1; this.kx = (dx / d) * v; this.kz = (dz / d) * v; }
  pull(p) { this.state = 'chase'; this.timer = 4; this.seen = [p.x, p.z]; this.rest = 0.6; this.goal = null; this.emit('found', this); }

  // Something odd at (x, z). Hurry when a friend raised the alarm.
  suspect(x, z, hurry = false) {
    if (!this.awake || this.alert) return;
    const fresh = this.state !== 'suspect';
    Object.assign(this, { state: 'suspect', seen: [x, z], timer: 11, pause: hurry ? 0.25 : 0.8, goal: null, hurry, arrived: 0 });
    if (fresh) { this.startle = 0.25; this.emit('suspect', this); }
  }
  spot(p) {
    if (!this.awake || this.alert) return;
    Object.assign(this, { state: 'chase', detect: 1, timer: 4.5, seen: [p.x, p.z], heading: [p.vx || 0, p.vz || 0], goal: null, rest: 0.45, startle: 0.4, cant: 0 });
    this.emit('spotted', this);
    const r = this.t.call || 13; let n = 0;
    for (const m of this.mates) if (m !== this && m.awake && !m.alert && Math.abs(m.y - this.y) < 2 && !!m.def.inside === !!this.def.inside && Math.hypot(m.x - this.x, m.z - this.z) < r) { m.side = n++ % 2 ? 1 : -1; m.suspect(p.x, p.z, true); }
    if (this.t.call) this.emit('whistle', this);
  }
  calm() { if (this.awake) { this.startSearch(); this.stun = 1.2; this.detect = 0; } }

  // True if the player is close behind a guard who hasn't noticed them.
  behind(p, r = 1.9) {
    if (!this.awake || this.alert || this.stun > 0 || Math.abs(p.y - this.y) > 1) return false;
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    return d < r && Math.abs(turn(Math.atan2(p.x - this.x, p.z - this.z) - this.yaw)) > 1.4;
  }
  liftable(p) { return this.lifted < 3 && this.behind(p); }

  // Returns 'ko', 'hit' or 'block'.
  strike(p, dmg = 1, power = 5) {
    const open = !this.alert || this.stun > 0 || this.wind > 0 || this.rest > 0.25;
    if (this.t.armour && !open && Math.abs(turn(Math.atan2(p.x - this.x, p.z - this.z) - this.yaw)) < 1.2) { this.blockT = 0.3; this.emit('block', this); return 'block'; }
    this.hp -= this.alert || this.state === 'search' ? dmg : Math.max(dmg, 3);
    this.lunge(this.x - p.x, this.z - p.z, power * (this.t.armour ? 0.5 : 1)); this.hitT = 0.3;
    if (this.hp <= 0) { this.fall(); return 'ko'; }
    Object.assign(this, { stun: Math.max(this.stun, this.t.armour ? 0.3 : 0.5), wind: 0, seen: [p.x, p.z], state: 'chase', timer: 4.5, goal: null });
    this.emit('struck', this);
    return 'hit';
  }
  // Caught mid-swing.
  countered(p) { this.wind = 0; this.stun = 1.5; this.hp -= 1; this.hitT = 0.3; this.lunge(this.x - p.x, this.z - p.z, 6); if (this.hp <= 0) this.fall(); }
  fall(stash = false) { Object.assign(this, { state: 'ko', timer: 50, detect: 0, wind: 0, stun: 0, tended: false, stashed: stash, hp: 0 }); this.emit('ko', this); }
}
// The curator strolls home once, stopping to look over his shoulder. Nobody else matters to him.
export class Curator extends Guard {
  reset() { super.reset(); Object.assign(this, { state: 'ko', stashed: true, timer: 1e9, back: 0, far: 0, done: false }); }
  start() { super.reset(); Object.assign(this, { state: 'patrol', stashed: false, pause: 2, far: 0, back: 0, done: false }); const [x, z] = this.def.pts[1]; this.yaw = Math.atan2(x - this.x, z - this.z); }
  // Pick up the trail again from the last corner he passed.
  again() { const k = Math.max(0, this.wp - 1), [x, z] = this.def.pts[k]; this.start(); this.x = x; this.z = z; this.wp = Math.min(k + 1, this.def.pts.length - 1); this.pause = 3; }
  update(dt, p, hidden) {
    this.speed = 0; this.startle = Math.max(0, this.startle - dt);
    if (this.stashed || this.done) return;
    const sight = hidden ? 0 : this.sees(p), d = Math.hypot(p.x - this.x, p.z - this.z);
    this.detect = sight ? this.detect + dt * (0.35 + sight * 2.2) * (0.2 + lightAt(this.level, p.x, p.y, p.z)) * SKILL.see : Math.max(0, this.detect - dt * 0.35);
    if (d < 2.2 && Math.abs(p.y - this.y) < 2 && !p.sneak) this.detect += dt * 3;
    this.far = d > 30 ? this.far + dt : 0;
    if (this.detect >= 1) return this.emit('tailed', this);
    if (this.far > 5) return this.emit('shaken', this);
    const [x, z] = this.def.pts[this.wp];
    if (this.pause > 0) { // halfway through each stop, he spins round
      this.pause -= dt; const a = Math.atan2(x - this.x, z - this.z) + (this.pause < 1.9 && this.pause > 0.7 ? Math.PI : 0);
      this.look(dt, Math.sin(a), Math.cos(a), 7); return;
    }
    if (this.walk(dt, x, z, this.t.walk)) { this.goal = null; if (++this.wp >= this.def.pts.length) { this.done = true; this.emit('home', this); } else this.pause = 2.6; }
  }
  behind() { return false; }
  suspect() {} spot() {} calm() {}
  strike() { this.emit('tailed', this); return 'block'; }
}
// A sweeping security lamp. Shadows don't help, but a pebble dazzles it for a while.
export class Eye {
  constructor(def, level, emit) { Object.assign(this, { half: 0.3, range: 13, sweep: 0.8, rate: 0.7, phase: 0, ...def, level, emit, detect: 0, blind: 0, hot: 0, mid: def.yaw }); }
  reset() { this.detect = this.blind = this.hot = 0; }
  update(dt, T, p, hidden, guards) {
    this.blind = Math.max(0, this.blind - dt); this.hot = Math.max(0, this.hot - dt);
    const swing = Math.sin(T * this.rate + this.phase);
    this.yaw = this.mid + Math.max(-1, Math.min(1, swing * 1.25)) * this.sweep; // lingers at each end
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    const seen = !hidden && !this.blind && p.state !== 'hidden' && d < this.range && p.y < this.y + 1 && this.y - p.y < 8 && Math.abs(turn(Math.atan2(p.x - this.x, p.z - this.z) - this.yaw)) < this.half && canSee(this.x, this.y, this.z, p.x, p.y + (p.sneak ? 0.6 : 1), p.z, this.level.boxes);
    this.detect = seen ? this.detect + dt * 1.5 * SKILL.see : Math.max(0, this.detect - dt * 0.6);
    if (this.detect < 1 || this.hot > 0) return;
    this.detect = 0.6; this.hot = 6; this.emit('eye', this);
    for (const g of guards) if (g.awake && Math.hypot(g.x - this.x, g.z - this.z) < 30 && Math.abs(g.y - p.y) < 3) g.suspect(p.x, p.z, true);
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
  const list = level.guards.map((d) => new (d.Kind || Guard)(d, level, navFor(d), emit));
  for (const g of list) g.mates = list;
  return list;
}
// A noise, such as a thrown pebble or breaking glass, draws whoever can hear it.
export function makeNoise(guards, x, y, z, r) { for (const g of guards) if (g.awake && !g.alert && Math.abs(g.y - y) < 4 && Math.hypot(g.x - x, g.z - z) < r) g.suspect(x, z); }
// Call after a door opens so guards can use it.
export function rebuildNav(level, guards) {
  const city = new NavGrid(0, [-64, -64, 64, 64], level.boxes);
  for (const g of guards) if (g.def.y === 0) { g.nav = city; g.goal = null; }
}
