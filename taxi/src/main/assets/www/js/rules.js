// Money, clocks and ranks.
export const START_CLOCK = 60;
export const CLASSES = [
  { id: 'short', max: 230, color: '#3fe0c5', label: 'Short hop' },
  { id: 'mid', max: 390, color: '#ffd166', label: 'Cross-town' },
  { id: 'long', max: Infinity, color: '#ff5d8f', label: 'Long haul' },
];
export const classOf = d => CLASSES.find(c => d < c.max);
export const farePrice = d => Math.round(4 + d * 0.06);

/** Seconds the passenger will wait before hopping out. */
export const patience = (d, done) => Math.round((d / 17 + 10) * Math.max(0.75, 1 - done * 0.015));
/** Seconds added to the shift on pickup. Shrinks slowly so shifts do end. */
export const pickupTime = (d, done) => Math.round((d / 26 + 4) * Math.max(0.4, 1 - done * 0.045));

export function dropBonus(left, total) {
  const r = left / total;
  if (r > 0.5) return { word: 'Lightning!', time: 5, tip: 1.5 };
  if (r > 0.25) return { word: 'Speedy', time: 3, tip: 1.25 };
  return { word: 'Just made it', time: 1, tip: 1 };
}

const RANKS = [[0, 'Flat Tyre'], [40, 'Night Learner'], [120, 'Kerb Hopper'], [250, 'Side-street Ace'],
  [450, 'Lamplighter'], [750, 'Harbour Legend'], [1200, 'Keeper of the Flame']];
export const rankFor = cash => RANKS.filter(r => cash >= r[0]).pop()[1];

/** Stunts chain into a combo; a crash or a quiet spell ends it. */
export function createCombo() {
  return {
    count: 0, timer: 0,
    add(n = 1) { this.count = Math.min(20, this.count + n); this.timer = 4; return this.mult; },
    get mult() { return 1 + Math.floor(this.count / 3); },
    tick(dt) { if (this.timer > 0 && (this.timer -= dt) <= 0) this.count = 0; },
    reset() { this.count = 0; this.timer = 0; },
  };
}

export const SAD = ['I will walk, thanks.', 'My watch says no.', 'Letting me out here is fine.'];
