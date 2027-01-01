// The cab's handling. Arcade rules: grip is a dial, not a simulation.
import { heightAt, collide, gripAt } from './citymap.js';

export const MAX = 34, BOOST_MAX = 48, GRAVITY = 21;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createCab(x = 0, z = 0, heading = 0) {
  return {
    x, z, y: heightAt(x, z), heading, vx: 0, vz: 0, vy: 0,
    steer: 0, top: 1, accel: 1, hold: 1, hop: 1, hopT: 0, grounded: true, air: 0, glow: 0.4, boosting: false, drifting: false, slip: 0, speed: 0,
  };
}

/**
 * Advances the cab by dt. `input` = { steer: -1..1 (right positive),
 * gas: 0..1, brake: 0..1 (reverses once stopped), drift, boost, hop }.
 * Events are reported through `on(type, value)`: 'land' (air seconds), 'hit' (impact speed).
 */
export function stepCab(c, input, dt, city, on = () => {}) {
  c.steer += (clamp(input.steer, -1, 1) - c.steer) * Math.min(1, dt * 11);
  const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
  let f = c.vx * fx + c.vz * fz;           // forward speed
  let l = -c.vx * fz + c.vz * fx;          // sideways speed, right positive

  c.boosting = !!input.boost && c.glow > 0 && !input.brake;
  if (c.boosting) c.glow = Math.max(0, c.glow - dt * 0.32);

  if (c.grounded) {
    const gas = Number(input.gas) || 0, brake = Number(input.brake) || 0;
    const top = (c.boosting ? BOOST_MAX : MAX * gas) * c.top;   // part throttle holds a part speed
    if (brake) f = f > 0 ? Math.max(0, f - 42 * brake * dt) : Math.max(-12 * brake, f - 16 * dt);
    else if (gas || c.boosting) f += (f < 0 ? 30 : f < top ? (c.boosting ? 34 : 9 + 10 * gas) * c.accel * (1 - (f / top) ** 2 * 0.85) : -10) * dt;
    else f -= Math.sign(f) * Math.min(Math.abs(f), 7 * dt);
    const slope = (heightAt(c.x + fx, c.z + fz) - heightAt(c.x - fx, c.z - fz)) / 2;
    if (Math.abs(f) > 1 || Math.abs(slope) > 0.3) f -= clamp(slope, -0.4, 0.4) * 9 * dt;

    if ((c.feel = (c.feel || 0) - dt) <= 0) { c.feel = 0.1; c.grip = gripAt(city, c.x, c.z); }
    c.drifting = !!input.drift && f > 11;
    l *= Math.exp(-(c.drifting ? 1.5 : 8.5) * (c.grip || 1) * c.hold * dt);
    if (c.drifting) f -= Math.abs(l) * 0.12 * dt * 10;
  }
  const bite = clamp(f / 9, -1, 1) * (c.drifting ? 2.75 : 1.95) * (0.5 + 0.5 * c.hold) * (1 - 0.32 * clamp(f / BOOST_MAX, 0, 1));
  c.heading -= c.steer * bite * dt * (c.grounded ? 1 : 0.35);
  // On the ground forward speed follows the nose while sideways speed bleeds
  // off at the grip rate; steering converts one into the other.
  c.vx = f * fx - l * fz;
  c.vz = f * fz + l * fx;
  c.slip = Math.atan2(Math.abs(l), Math.max(1, Math.abs(f)));

  const ox = c.x, oz = c.z;
  c.x += c.vx * dt; c.z += c.vz * dt;

  // Vertical: ride the ground, leave it when it falls away faster than gravity.
  let g = heightAt(c.x, c.z);
  if (g - c.y > 0.9) {                      // the tall end of a ramp is a wall
    on('hit', Math.hypot(c.vx, c.vz));
    c.x = ox; c.z = oz; c.vx *= -0.3; c.vz *= -0.3;
    g = heightAt(ox, oz);
  }
  c.hopT -= dt;
  if (input.hop && c.grounded && c.hopT <= 0) { c.vy = Math.max(0, c.vy) * 0.5 + 9.6 * c.hop; c.y += 0.05; c.hopT = 0.9; c.grounded = false; on('hop'); }
  c.vy -= GRAVITY * dt;
  const fall = c.y + c.vy * dt;
  if (fall <= g + 0.01 && !(c.hopT > 0.8 && c.vy > 0)) {
    if (!c.grounded && c.air > 0.15) on('land', c.air);
    c.vy = clamp((g - c.y) / dt, -30, 16);
    c.y = g; c.grounded = true; c.air = 0;
  } else {
    c.y = fall; c.air += dt; c.grounded = false; c.drifting = false;
  }

  for (const o of [1.2, -1.2]) {
    const h = collide(city, c.x + Math.sin(c.heading) * o, c.y, c.z + Math.cos(c.heading) * o, 1.2);
    if (!h) continue;
    c.x += h.nx * h.depth; c.z += h.nz * h.depth;
    const into = c.vx * h.nx + c.vz * h.nz;
    if (into < 0) {
      c.vx -= h.nx * into * 1.3; c.vz -= h.nz * into * 1.3;
      if (into < -5) on('hit', -into);
    }
  }
  c.speed = c.vx * Math.sin(c.heading) + c.vz * Math.cos(c.heading);
}
