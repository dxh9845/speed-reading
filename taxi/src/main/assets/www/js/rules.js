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

/** Kinds of job. `temper` is who tends to ask for it. */
export const JOBS = {
  plain: { weight: 42 },
  rush: { weight: 17, sign: 'Rush: double pay', color: '#ff5d8f', goal: 'Hurry! Double pay', time: 0.74 },
  smooth: { weight: 14, sign: 'Smooth ride', color: '#8fd0ff', goal: 'No crashes', temper: 'careful' },
  stunts: { weight: 15, sign: 'Wants stunts', color: '#3fe0c5', temper: 'thrill' },
  group: { weight: 12, sign: 'Group', color: '#ffd166' },
};
export function pickJob(R = Math.random) {
  let n = R() * Object.values(JOBS).reduce((s, j) => s + j.weight, 0);
  for (const k in JOBS) if ((n -= JOBS[k].weight) < 0) return k;
  return 'plain';
}
export const stuntsWanted = d => Math.max(2, Math.min(6, Math.round(d / 130)));
export const jobDone = r => (r.job === 'rush' ? true : r.job === 'smooth' ? r.hits === 0 : r.job === 'stunts' ? r.stunts >= r.want : false);
export const jobPay = r => (!jobDone(r) ? 1 : r.job === 'rush' ? 2 : 1.6);

/** How a passenger feels, 0 to 100. Hits hurt careful people most. */
const HURT = { careful: 1.5, easy: 1, thrill: 0.75 }, LOVE = { careful: 3, easy: 7, thrill: 12 };
export const moodAfterHit = (mood, temper, speed) => Math.max(0, mood - Math.min(45, (8 + speed * 0.9) * HURT[temper]));
export const moodAfterStunt = (mood, temper) => Math.min(100, mood + LOVE[temper]);
export const moodTip = mood => (mood >= 80 ? 1.3 : mood >= 50 ? 1 : mood >= 25 ? 0.8 : 0.6);

/** Ways to play. `add` means fares extend the clock. */
export const MODES = [
  { id: 'shift', name: 'Arcade clock', clock: START_CLOCK, add: true, fares: true, about: 'Every fare adds time' },
  { id: 'three', name: '3 minutes', clock: 180, fares: true, about: 'Earn all you can in 3 minutes' },
  { id: 'five', name: '5 minutes', clock: 300, fares: true, about: 'Earn all you can in 5 minutes' },
  { id: 'ten', name: '10 minutes', clock: 600, fares: true, about: 'Earn all you can in 10 minutes' },
  { id: 'stunt', name: 'Stunt run', clock: 90, fares: false, about: '90 seconds, no passengers, all stunts' },
  { id: 'free', name: 'Free drive', clock: 0, fares: true, about: 'No clock at all' },
];
export const CABS = [
  { id: 'ember', name: 'Ember', about: 'Good at everything', color: '#ff6b57', size: [1, 1, 1], top: 1, accel: 1, grip: 1, hop: 1, soft: 1 },
  { id: 'skipper', name: 'Skipper', about: 'Quick off the line, jumps high, hates bumps', color: '#2fb5a8', size: [0.9, 0.94, 0.84], top: 0.94, accel: 1.3, grip: 1.12, hop: 1.18, soft: 1.2 },
  { id: 'bertha', name: 'Big Bertha', about: 'Fast, heavy, soft seats, slow to turn', color: '#8a5fc0', size: [1.1, 1.12, 1.16], top: 1.1, accel: 0.84, grip: 0.86, hop: 0.9, soft: 0.6 },
];
export const SAD = ['Too late! I will walk.', 'I have missed it. Let me out.', 'Forget it. I am out of time.'];
export const BAIL = ['Stop the cab! I am getting out!', 'That is it. I would rather walk!', 'You are a menace! Let me out!'];
