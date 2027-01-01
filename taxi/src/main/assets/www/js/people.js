// Invents townsfolk: a name, a reason to hurry, and a look that matches it.
// Pure data (no rendering), so it can be unit tested in Node.

const FIRST = ('Odile Bram Zuzu Ines Tam Mirko Fenna Halvard Lux Perpetua Anselm Ngozi Tomasz Yuki Beatriz Kofi Marguerite Idris Saoirse Rafi ' +
  'Wilhelmina Dov Priya Casimir Tallulah Emeka Ottoline Joaquin Mei Barnaby Zahra Leopold Ximena Fitz Anouk Cyrus Dagny Hamish Lucinda Obi ' +
  'Pilar Rune Sunniva Teodor Umi Valentin Winnie Arlo Bronagh Chidi Delphine Ephraim Gwendolyn Hiro Ilse Jamal Kerensa Lazlo Nadia Oskar').split(' ');
const LAST = ('Plimsoll Okafor Thistlewood Vantongeren Marrow Quillfeather Banerjee Oyelaran Crumhorn Saltmarsh Lindqvist Pepperday Tanaka Winterbottom ' +
  'Castellan Drizzle Abernathy Mbeki Pomfret Szabo Hollyhock Farouk Nettleship Vasquez Underlund Bracegirdle Kowalczyk Teasdale Rosewarne Achterberg ' +
  'Fennimore Gallowglass Ibarra Jellicoe Mudge Nakamura Oddfellow Pettibone Ravenscroft Sikorski Tidewell Umber Wrigglesworth Yarrow Zielinski').split(' ');

// [role, title, outfit, main colours, hat, prop, temper, why they need a cab, when hurt, when thrilled, goodbye]
// Temper: 'careful' people hate bumps, 'thrill' people love stunts, 'easy' people are in between.
// {p} is the place they are going.
const ROLES = [
  ['beekeeper', '', 'overalls', ['#f3e3b3', '#fff6df'], 'veil', 'jar', 'careful', ['I have to get this honey to {p} before the market shuts.', 'My bees escaped and someone saw them at {p}!'], 'Careful! This jar is glass!', 'Even the bees like this!', 'Lovely driving. Thank you!'],
  ['tuba player', '', 'coat', ['#7d2f45', '#2f4f7d'], 'bandcap', 'tuba', 'easy', ['My band is on stage at {p} and I am the only tuba.', 'The parade starts at {p}. I am meant to be leading it!'], 'You are denting my tuba!', 'What a rhythm!', 'Just in time for the first song!'],
  ['baker', '', 'apron', ['#fff6ea', '#ffe3d1'], 'toque', 'cake', 'careful', ['This wedding cake is due at {p}. Please do not drop it!', 'The bride is waiting at {p} and I have her cake.'], 'Watch out! The cake!', 'Whee! Cake is holding!', 'Not a scratch on it. Thank you!'],
  ['professor', 'Prof.', 'coat', ['#6b5b45', '#4d5f4f'], 'mortar', 'books', 'careful', ['My lecture at {p} starts any minute. Two hundred students!', 'These library books are due back at {p} today.'], 'This is not the way to drive!', 'Fascinating physics!', 'Top marks for you.'],
  ['fishmonger', '', 'overalls', ['#ffcb4d', '#ffb52e'], 'souwester', 'fish', 'easy', ['A cook at {p} ordered this fish, and it has to be fresh.', 'I caught the biggest fish of the year. Judging is at {p}!'], 'Mind the fish!', 'Slippery! I like it!', 'Still fresh. Good work!'],
  ['sea captain', 'Capt.', 'coat', ['#27406b', '#1f3355'], 'captain', 'spyglass', 'easy', ['My ship sails from {p} and I am supposed to be on it!', 'My crew is waiting for me at {p}.'], 'You steer worse than my first mate!', 'Full speed ahead!', 'Safe in port. Thank you!'],
  ['opera singer', '', 'gown', ['#a8324f', '#5a2f7d', '#1f7a6d'], 'feather', 'fan', 'careful', ['I am singing at {p} tonight, and the curtain is going up.', 'My costume fitting is at {p}. I cannot be late again.'], 'My dress! Be careful!', 'Bravo! Again!', 'You deserve the applause!'],
  ['gardener', '', 'overalls', ['#5a8f55', '#7a9a4a'], 'straw', 'plant', 'careful', ['This plant is my entry for the flower show at {p}.', 'They are planting a new garden at {p} and need this today.'], 'You are shaking the leaves off!', 'Fresh air! Wonderful!', 'We both made it. Thank you!'],
  ['detective', 'Insp.', 'coat', ['#b08d5b', '#8f7a5a'], 'fedora', 'magnifier', 'thrill', ['The thief I am chasing was just seen at {p}. Go!', 'I am meeting a witness at {p}, and they will not wait.'], 'I could arrest you for that!', 'Now this is a chase!', 'Case closed. Good driving.'],
  ['painter', '', 'smock', ['#8fb7d6', '#e8d5b0'], 'beret', 'canvas', 'careful', ['My painting goes on show at {p} tonight, and it is still wet!', 'A buyer is waiting at {p} for this picture.'], 'You smudged my painting!', 'So much movement! Beautiful!', 'It survived. Thank you!'],
  ['goose keeper', '', 'coat', ['#4f8f8a', '#c9705a'], 'none', 'goose', 'easy', ['My goose needs the vet at {p}. She ate a sock.', 'We are in the pet show at {p}. She is going to win.'], 'You are upsetting the goose!', 'The goose says faster!', 'She likes you. That is rare!'],
  ['magician', '', 'coat', ['#2b2440', '#41255c'], 'tophat', 'rabbit', 'thrill', ['My magic show at {p} starts soon. The rabbit is the star.', 'I left my wand at {p}, and I go on in ten minutes!'], 'Easy! The rabbit is scared!', 'Now that is magic!', 'And for my next trick, I pay you.'],
  ['chess player', '', 'suit', ['#3a4668', '#6b3f52'], 'none', 'clock', 'careful', ['The chess final is at {p}, and my clock is already running.', 'If I am late to {p}, I lose the match.'], 'That was a bad move!', 'A bold move. I approve.', 'Checkmate. Thank you!'],
  ['party guest', '', 'gown', ['#ff8fb1', '#ffd166', '#7fd6c2'], 'party', 'balloons', 'thrill', ['It is a surprise party at {p}. I have to arrive before the guest!', 'I have the balloons for the party at {p}!'], 'Hey! You will pop the balloons!', 'The party started early!', 'You should come in for cake!'],
  ['runner', '', 'sports', ['#ff6b57', '#3fbfae', '#ffd166'], 'headband', 'medal', 'thrill', ['The race starts at {p}, and I overslept!', 'I won a medal, and the photo is being taken at {p}.'], 'Ow! I need my legs today!', 'Yes! Faster!', 'A new record! Thanks!'],
  ['plumber', '', 'overalls', ['#4f7fb0', '#c9605a'], 'cap', 'plunger', 'easy', ['There is a burst pipe at {p}, and the water is rising!', 'They are flooded at {p}. Step on it!'], 'Hey! Go round them, not through them!', 'That is how you move!', 'Right, time to fix that leak.'],
  ['grandparent', '', 'cardigan', ['#b77fa3', '#7f9fb7', '#c4a35a'], 'none', 'knitting', 'thrill', ['My grandchild is in a play at {p}. I never miss one.', 'Bingo at {p} starts soon, and I feel lucky.'], 'Mind my knitting, dear!', 'Ooh! Do that again, dear!', 'Thank you, dear. Such fun!'],
  ['explorer', '', 'smock', ['#c2a878', '#a89a68'], 'pith', 'map', 'thrill', ['My map says there is treasure at {p}!', 'My expedition leaves from {p}, and I have the only map.'], 'I have met calmer crocodiles!', 'What an adventure!', 'We found it! Thank you!'],
  ['chef', '', 'apron', ['#f7f7fb', '#e6ecf5'], 'toque', 'pot', 'careful', ['Everyone at {p} is waiting for this soup. Do not spill it!', 'A food critic is at {p}, and I have the main course.'], 'The soup! You are spilling it!', 'Ha! Well stirred!', 'Still hot. Perfect!'],
  ['nurse', '', 'smock', ['#6fc3c9', '#8aa8e0'], 'none', 'thermos', 'easy', ['My shift at {p} starts now. People are counting on me.', 'They are short of staff at {p} and called me in.'], 'I do not want to be a patient!', 'That woke me up!', 'Right on time. Thank you!'],
  ['astronomer', 'Dr', 'cardigan', ['#3b3f7a', '#5a4390'], 'beanie', 'telescope', 'careful', ['A comet passes over {p} tonight, once in eighty years!', 'I need to set up this telescope at {p} before the clouds come.'], 'That lens took me a year to make!', 'We nearly reached orbit!', 'Clear skies to you!'],
  ['florist', '', 'apron', ['#ffc4d1', '#cfe8c9'], 'straw', 'bouquet', 'careful', ['These flowers are for a wedding at {p}. It has already started!', 'Someone at {p} is getting a big apology, and I have the flowers.'], 'You are losing petals back here!', 'How exciting!', 'Still in bloom. Thank you!'],
  ['skateboarder', '', 'sports', ['#7a5fd0', '#ff8a5c', '#4fa37a'], 'beanie', 'board', 'thrill', ['The skate contest is at {p}, and I am up next!', 'My friends built a huge ramp at {p}. I have to see it.'], 'Whoa, you wiped out!', 'That was sick!', 'Best ride ever!'],
  ['office worker', '', 'suit', ['#5a6072', '#7a6a58', '#46566b'], 'none', 'briefcase', 'easy', ['My job interview is at {p}, and I am already late!', 'The whole board is at {p}, and I have the report.'], 'I have to look tidy for this!', 'Better than the bus!', 'I might get the job now!'],
  ['inventor', '', 'coat', ['#ffc23d', '#d9506b'], 'none', 'umbrella', 'thrill', ['I am showing my flying umbrella at {p}. It nearly works!', 'The patent office at {p} closes soon!'], 'You are breaking my invention!', 'We are flying! It works!', 'I will name one after you!'],
  ['child', '', 'child', ['#ff7f6b', '#6fb7e0', '#ffd166'], 'beanie', 'teddy', 'thrill', ['My birthday party is at {p}, and they cannot start without me!', 'I am meeting my family at {p}. Teddy is coming too.'], 'Teddy bumped his head!', 'Again! Again!', 'Bye! Teddy says bye too!'],
];

export const SKIN = ['#ffdcc2', '#f3c6a0', '#e0a878', '#c68a5c', '#a06a43', '#7c4e30', '#5a3724'];
const HAIR = ['#241a1a', '#4a2f22', '#7a4a28', '#b5723a', '#e0b45e', '#c4502e', '#d8d4da', '#9a96a6'];
const WILD = ['#3fbfae', '#e0609a', '#6f7fe0'];
export const STYLES = ['bald', 'short', 'bob', 'long', 'bun', 'curly', 'spiky', 'ponytail', 'plaits', 'sidepart'];
const TROUSERS = ['#3a3f5c', '#5c4a42', '#46604f', '#6b3f52', '#8a7a62', '#2f2b3f'];

const recent = [];
/** `avoid` lists people whose roles should not turn up again yet; `temper` asks for a kind of person. */
export function inventPerson(R = Math.random, avoid = [], temper = '') {
  const pick = a => a[Math.floor(R() * a.length)];
  const suits = ROLES.filter(r => !temper || r[6] === temper), fresh = suits.filter(r => !avoid.some(p => p.role === r[0]));
  const [role, title, outfit, colors, hat, prop, mood, needs, ouch, love, bye] = pick(fresh.length ? fresh : suits), why = pick(needs);
  let name;
  do {
    const f = pick(FIRST), l = pick(LAST), k = R();
    name = title ? `${title} ${k < 0.5 ? l : f}` : k < 0.72 ? `${f} ${l}` : k < 0.86 ? `${f} ${l[0]}.` : f;
  } while (recent.includes(name));
  recent.push(name); if (recent.length > 60) recent.shift();
  const old = role === 'grandparent', kid = outfit === 'child';
  return {
    role, name, temper: mood, ouch, love, bye, need: place => why.replace('{p}', place),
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
