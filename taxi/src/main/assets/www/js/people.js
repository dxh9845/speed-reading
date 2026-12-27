// Invents townsfolk: a name, a reason to hurry, and a look that matches it.
// Pure data (no rendering), so it can be unit tested in Node.

const FIRST = ('Odile Bram Zuzu Ines Tam Mirko Fenna Halvard Lux Perpetua Anselm Ngozi Tomasz Yuki Beatriz Kofi Marguerite Idris Saoirse Rafi ' +
  'Wilhelmina Dov Priya Casimir Tallulah Emeka Ottoline Joaquin Mei Barnaby Zahra Leopold Ximena Fitz Anouk Cyrus Dagny Hamish Lucinda Obi ' +
  'Pilar Rune Sunniva Teodor Umi Valentin Winnie Arlo Bronagh Chidi Delphine Ephraim Gwendolyn Hiro Ilse Jamal Kerensa Lazlo Nadia Oskar').split(' ');
const LAST = ('Plimsoll Okafor Thistlewood Vantongeren Marrow Quillfeather Banerjee Oyelaran Crumhorn Saltmarsh Lindqvist Pepperday Tanaka Winterbottom ' +
  'Castellan Drizzle Abernathy Mbeki Pomfret Szabo Hollyhock Farouk Nettleship Vasquez Underlund Bracegirdle Kowalczyk Teasdale Rosewarne Achterberg ' +
  'Fennimore Gallowglass Ibarra Jellicoe Mudge Nakamura Oddfellow Pettibone Ravenscroft Sikorski Tidewell Umber Wrigglesworth Yarrow Zielinski').split(' ');

// [role, title, outfit, main colours, hat, prop, reasons to hurry, goodbye]
const ROLES = [
  ['beekeeper', '', 'overalls', ['#f3e3b3', '#fff6df'], 'veil', 'jar', ['three hives, one jar, mild panic', 'the queen has gone missing again', 'owes a neighbour some honey'], 'The bees say thank you.'],
  ['tuba player', '', 'coat', ['#7d2f45', '#2f4f7d'], 'bandcap', 'tuba', ['the solo starts in four minutes', 'the marching band left without the tuba', 'asked to play quieter, going further away'], 'Oompah and out.'],
  ['baker', '', 'apron', ['#fff6ea', '#ffe3d1'], 'toque', 'cake', ['five tiers and no seatbelt', 'the icing says the wrong name', 'the wedding is already dancing'], 'Not one crumb lost!'],
  ['professor', 'Prof.', 'coat', ['#6b5b45', '#4d5f4f'], 'mortar', 'books', ['cannot recall which lecture, or where', 'the exam answers are in the wrong bag', 'proving a cab can be late and early'], 'A most rigorous drive.'],
  ['fishmonger', '', 'overalls', ['#ffcb4d', '#ffb52e'], 'souwester', 'fish', ['the fish is a birthday present', 'not a smell, an atmosphere', 'this one was definitely bigger'], 'Smell you later.'],
  ['sea captain', 'Capt.', 'coat', ['#27406b', '#1f3355'], 'captain', 'spyglass', ['seasick, but only on land', 'the ship sailed, please overtake it', 'looking for a boat, about so big'], 'Permission to disembark.'],
  ['opera singer', '', 'gown', ['#a8324f', '#5a2f7d', '#1f7a6d'], 'feather', 'fan', ['curtain up, trousers optional', 'saving the high note for the bridge', 'the understudy is far too ready'], 'Bravo! Bravissimo!'],
  ['gardener', '', 'overalls', ['#5a8f55', '#7a9a4a'], 'straw', 'plant', ['this fern has an appointment', 'the marrow judging closes at nine', 'it needs light, and soon'], 'We both feel greener.'],
  ['detective', 'Insp.', 'coat', ['#b08d5b', '#8f7a5a'], 'fedora', 'magnifier', ['follow nobody, look casual', 'the clue is at the other end of town', 'the butler did not do it, sadly'], 'I was never here.'],
  ['painter', '', 'smock', ['#8fb7d6', '#e8d5b0'], 'beret', 'canvas', ['wet paint, please do not brake', 'the sunset is escaping', 'the gallery hung it upside down'], 'I shall paint this in red.'],
  ['goose minder', '', 'coat', ['#4f8f8a', '#c9705a'], 'none', 'goose', ['the goose is a colleague', 'the goose chose the destination', 'please do not look at the goose'], 'Honk. That means thanks.'],
  ['magician', 'The Great', 'coat', ['#2b2440', '#41255c'], 'tophat', 'rabbit', ['the rabbit gets top billing', 'sawed the assistant, forgot the rest', 'vanished from the wrong theatre'], 'And now, I disappear.'],
  ['chess champion', '', 'suit', ['#3a4668', '#6b3f52'], 'none', 'clock', ['the other player has already moved', 'one queen down, one cab up', 'thinking eleven turnings ahead'], 'Checkmate, traffic.'],
  ['party guest', '', 'gown', ['#ff8fb1', '#ffd166', '#7fd6c2'], 'party', 'balloons', ['it is a surprise, act natural', 'turning ninety, or possibly nine', 'the balloons are doing the lifting'], 'Best party so far!'],
  ['marathon runner', '', 'sports', ['#ff6b57', '#3fbfae', '#ffd166'], 'headband', 'medal', ['technically this is still running', 'winning, if nobody asks how', 'one shortcut will not hurt'], 'New personal best!'],
  ['plumber', '', 'overalls', ['#4f7fb0', '#c9605a'], 'cap', 'plunger', ['the bath is now upstairs and downstairs', 'somebody turned the wrong tap', 'it was only meant to drip'], 'Flushed with success.'],
  ['grandparent', '', 'cardigan', ['#b77fa3', '#7f9fb7', '#c4a35a'], 'none', 'knitting', ['the scarf is nine miles long', 'soup on the stove since Tuesday', 'the bingo hall does not forgive'], 'Drive safe, dear. Or faster.'],
  ['explorer', '', 'smock', ['#c2a878', '#a89a68'], 'pith', 'map', ['the map is upside down, probably', 'discovering the way home', 'last seen in the frozen peas aisle'], 'I name this kerb after you.'],
  ['chef', '', 'apron', ['#f7f7fb', '#e6ecf5'], 'toque', 'pot', ['the soup must not spill', 'secret ingredient, very secret, moving', 'the critic is on the starters'], 'Compliments to the driver.'],
  ['night-shift nurse', '', 'smock', ['#6fc3c9', '#8aa8e0'], 'none', 'thermos', ['forty winks, thirty-nine to go', 'the coffee is doing the talking', 'one shoe is a slipper'], 'Take two corners and rest.'],
  ['astronomer', 'Dr', 'cardigan', ['#3b3f7a', '#5a4390'], 'beanie', 'telescope', ['the comet waits for nobody', 'only awake when it is dark', 'has named eleven stars Kevin'], 'Out of this world.'],
  ['florist', '', 'apron', ['#ffc4d1', '#cfe8c9'], 'straw', 'bouquet', ['sorry in roses, very sorry in lilies', 'apology delivery, extra large', 'sneezes at daisies, has forty'], 'Have a petal.'],
  ['skateboarder', '', 'sports', ['#7a5fd0', '#ff8a5c', '#4fa37a'], 'beanie', 'board', ['the board has wheels, the knees do not', 'grounded, but in a hurry about it', 'the ramp was higher than it looked'], 'That was sick.'],
  ['office worker', '', 'suit', ['#5a6072', '#7a6a58', '#46566b'], 'none', 'briefcase', ['the meeting is about being on time', 'the briefcase only holds a sandwich', 'the big presentation is on the bus'], 'Per my last corner, thanks.'],
  ['umbrella inventor', '', 'coat', ['#ffc23d', '#d9506b'], 'none', 'umbrella', ['patent pending, rain also pending', 'it opens, it will not close', 'version nine, fewer injuries'], 'Dry as a biscuit.'],
  ['stargazing child', 'Tiny', 'child', ['#ff7f6b', '#6fb7e0', '#ffd166'], 'beanie', 'teddy', ['twelve years old, says the note', 'the bear is paying', 'bedtime is somebody else\u2019s problem'], 'Do the jump again!'],
];

export const SKIN = ['#ffdcc2', '#f3c6a0', '#e0a878', '#c68a5c', '#a06a43', '#7c4e30', '#5a3724'];
const HAIR = ['#241a1a', '#4a2f22', '#7a4a28', '#b5723a', '#e0b45e', '#c4502e', '#d8d4da', '#9a96a6'];
const WILD = ['#3fbfae', '#e0609a', '#6f7fe0'];
export const STYLES = ['bald', 'short', 'bob', 'long', 'bun', 'curly', 'spiky', 'ponytail', 'plaits', 'sidepart'];
const TROUSERS = ['#3a3f5c', '#5c4a42', '#46604f', '#6b3f52', '#8a7a62', '#2f2b3f'];

const recent = [];
/** `avoid` is a list of people whose roles should not turn up again yet. */
export function inventPerson(R = Math.random, avoid = []) {
  const pick = a => a[Math.floor(R() * a.length)];
  const fresh = ROLES.filter(r => !avoid.some(p => p.role === r[0]));
  const [role, title, outfit, colors, hat, prop, bits, bye] = pick(fresh.length ? fresh : ROLES);
  let name;
  do {
    const f = pick(FIRST), l = pick(LAST), k = R();
    name = title ? `${title} ${k < 0.5 && title !== 'Tiny' && title !== 'The Great' ? l : f}` : k < 0.72 ? `${f} ${l}` : k < 0.86 ? `${f} ${l[0]}.` : f;
  } while (recent.includes(name));
  recent.push(name); if (recent.length > 60) recent.shift();
  const old = role === 'grandparent', kid = outfit === 'child';
  return {
    role, name, bye, bit: pick(bits),
    look: {
      outfit, hat, prop, color: pick(colors), trousers: pick(TROUSERS), accent: pick(['#ffd166', '#ff7f6b', '#3fbfae', '#fff0e0', '#b56bd6']),
      skin: pick(SKIN), style: kid ? pick(STYLES.slice(1)) : pick(STYLES), hair: old ? pick(HAIR.slice(6)) : R() < 0.1 ? pick(WILD) : pick(HAIR),
      height: kid ? 0.7 + R() * 0.08 : 0.9 + R() * 0.26, girth: kid ? 0.85 : 0.8 + R() * 0.55,
      beard: !kid && outfit !== 'gown' && R() < 0.28 ? pick(['full', 'moustache', 'goatee']) : '', glasses: R() < (old || role === 'professor' ? 0.8 : 0.22),
      scarf: !kid && outfit !== 'gown' && R() < 0.22,
    },
  };
}

/** Passers-by get the same variety, but travel light. */
export function inventWalker(R = Math.random) {
  const p = inventPerson(R).look;
  p.prop = R() < 0.25 ? 'briefcase' : 'none'; if (R() < 0.6) p.hat = 'none';
  return p;
}
