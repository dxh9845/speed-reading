// Money, clocks and passengers.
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

export const PASSENGERS = [
  { name: 'Odile', bit: 'a beekeeper, bees included', color: '#f4a259' },
  { name: 'Bram', bit: 'late, with a tuba', color: '#5b8e7d' },
  { name: 'Zuzu', bit: 'guarding a wedding cake', color: '#f78fb3' },
  { name: 'Prof. Quill', bit: 'forgot where the lecture is', color: '#778beb' },
  { name: 'Ines', bit: 'racing her twin sister', color: '#e15f41' },
  { name: 'Old Tam', bit: 'has not blinked since noon', color: '#c8d6e5' },
  { name: 'Mirko', bit: 'carrying one very large fish', color: '#3dc1d3' },
  { name: 'Dot & Dash', bit: 'two kids, one trench coat', color: '#cf9b5f' },
  { name: 'Fenna', bit: 'opening night, wrong shoes', color: '#b56bd6' },
  { name: 'Captain Roe', bit: 'seasick on land', color: '#4b7bec' },
  { name: 'Lux', bit: 'the goose is a colleague', color: '#f6e58d' },
  { name: 'Halvard', bit: 'the soup must not spill', color: '#a3cb38' },
];
export const HAPPY = ['Again! Again!', 'My hat is still on!', 'Keep the change.', 'I saw my whole life. Lovely.', 'Best commute in years.'];
export const SAD = ['I will walk, thanks.', 'My watch says no.', 'Letting me out here is fine.'];
