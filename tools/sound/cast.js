// Who speaks, and how. tools/sound/voices.py reads this (as JSON, see tools/build-sounds.js --cast) and lets a speech model play the parts;
// what the heroes say is in client/sound/lines.js.
//   who: the person behind the voice, as one would describe it to an actor
//   how: directions for single occasions; the others are in HOW, or in DEEP
//   deep: a voice that must stay low, see DEEP. calm: exclamation marks are read as full stops, which also keeps a voice down
//   native: words that are read out in their own spelling
//   heads: several voices in one hero, who take turns: the first line of every list belongs to the first of them, the next to the second ...
//   pitch: how high the voice should be (Hz); of several takes the one that comes close is chosen. Otherwise the middle of all takes
//   room: where the voice is heard, and how much of the place, see tools/sound/speech.js

/** What an occasion asks for, unless the hero has a mind of its own. */
export const HOW = {
  start: 'The battle is about to begin: full of anticipation, speaking to the others around.',
  order: 'A short, casual answer to an order while already walking, at a relaxed speaking volume.',
  attack: 'Says it to an enemy in the middle of a fight, forceful and quick.',
  kill: 'Has just defeated an enemy: satisfied and mocking.',
  ult: 'Unleashes the strongest power: intense, proud and powerful, from the chest.',
  death: 'Dying: weak, out of breath, the words fall apart into a last sigh.',
  respawn: 'Is back from the dead: fresh, energetic and defiant.',
};
/**
 * The same for voices that must stay low. The model takes every shout, and every exclamation mark, as a reason to go up,
 * and a giant who squeaks is no giant: so these are described by their sound, always restrained, and read calmer than they are written.
 */
const DEEP = {
  start: 'Speaks slowly, with dark anticipation, restrained.',
  order: 'A short, low, casual answer.',
  attack: 'Quick and threatening, with a dark growl in the throat, restrained.',
  kill: 'Slow, satisfied and mocking, restrained.',
  ult: 'Powerful and menacing, from deep in the chest, slow and restrained, with a dark growl in the throat.',
  death: 'Dying: weak and breathless, the words fall apart into a last sigh.',
  respawn: 'Strong, calm and defiant, restrained.',
};

export const CAST = {
  korgath: {
    who: 'A Russian village man, male, about fifty, speaking English with a Russian accent. Low, hoarse, husky voice. Cheerfully tipsy, but he pronounces every word clearly and distinctly.',
    pitch: 110, calm: true,
    how: {
      start: 'Proud and a little offended, speaking to the whole village, every word clear.', order: 'A short, good-natured, casual answer, clear.',
      attack: 'Picks a fight: belligerent and rough, every word clear.', kill: 'Pleased with himself, mocking, clear.', ult: 'A big, proud announcement from deep in the chest, clear.',
      death: 'Dying: weak and sad, slowly, the words fall apart into a last sigh.', respawn: 'Just woke up with a hangover, groaning but clear.',
    },
  },
  morg: {
    who: 'Extremely low-pitched male bass voice, wet, gurgling and throaty, slow and greedy, with a hungry chuckle. A fat butcher demon.',
    pitch: 95, deep: true,
    how: { attack: 'Slow, low and hungry, licking his lips.', ult: 'Rumbles with hungry delight before a feast, deep, slow and restrained.' },
  },
  aldric: {
    who: 'Low, resonant male baritone voice, low pitch, British accent, firm, noble and commanding. A knight in his forties.',
    pitch: 125, deep: true,
    how: { attack: 'A short, firm command.' },
  },
  terrok: {
    who: 'Extremely deep male bass voice, as low as possible, slow, heavy and rumbling, rough like stone. An ancient minotaur giant, calm.',
    pitch: 80, deep: true, room: ['cave', 0.1],
  },
  ryuken: {
    who: 'A masked wandering swordsman, male, about thirty-five. Low, calm, controlled voice, clear and unhurried, quiet confidence, every word deliberate.',
    room: ['near', 0.06],
    how: { attack: 'Sharp and focused, one short breath before the cut.', kill: 'Quiet, without pride, putting the sword away.', ult: 'Low, fierce and focused, a storm held back.' },
  },
  boltz: {
    who: 'A Russian paratrooper, male, about thirty, speaking English with a clear Russian accent. Low to medium pitch, firm, confident, a little rough, calm and dry humour, a soldier.',
    pitch: 120, calm: true,
    how: { attack: 'Says it low and quick while looking through the scope.', ult: 'Holds his breath and aims: very calm, quiet, tense.', start: 'Proud, strong, like the motto of his unit.' },
  },
  vesper: {
    who: 'A deadly assassin, female, about thirty. Low, breathy, silky half-whisper, close to the ear, cold and seductive, never loud.',
    room: ['near', 0.05],
    how: { attack: 'Whispers it coldly into the ear of the victim.', ult: 'An intense, dangerous whisper that turns into a hiss.', start: 'Whispers to herself, cold and certain.' },
  },
  sylara: {
    takes: 'anka', // recorded with OpenAI Sound, not by voices.py: its own folder, so that no other takes are built in, see README.md
    who: 'Anka is a frontline machine gunner in her thirties. A dry, forward alto, with quick, clear consonants and the sound of a grin when she teases someone.',
    how: { attack: 'Quick and cheeky, but clear over the battlefield.', kill: 'Satisfied, with dry amusement.', ult: 'Jubilant and decisive, as if addressing a packed hall.' },
  },
  elsyn: {
    who: 'Warm, bright voice of a young woman, about twenty, medium pitch, playful, friendly and witty, smiles while speaking. An ice sorceress.',
    pitch: 290,
    how: { attack: 'Teases an enemy with it, light and quick.', ult: 'Calls up a snowstorm: proud, clear and strong, medium pitch.' },
  },
  ignia: {
    who: 'Husky alto voice of a woman, about twenty-five, rather low pitch, fiery, sassy and impatient, a laugh in the throat. A fire sorceress.',
    pitch: 230,
    how: { attack: 'Snaps it at an enemy, hot and impatient, from the chest.', ult: 'Lets the fire loose: fierce and triumphant, husky, from the chest.' },
  },
  maleth: {
    who: 'A cursed old demon sorcerer, male. Hoarse, raspy, croaking voice, sinister and sly, drawn-out words, an evil chuckle.',
    how: { attack: 'Hisses a curse with evil pleasure.', order: 'Mutters it hoarsely to himself.' },
  },
  thalia: {
    who: 'Warm, deep male bass-baritone voice, low pitch, solemn and resonant, like an old preacher in a cathedral. A holy paladin, about sixty.',
    pitch: 115, deep: true, room: ['church', 0.12],
    how: { attack: 'A stern, firm warning.', ult: 'Calls down the light: solemn and powerful, slow and resonant.' },
  },
  kettle: {
    who: 'A small wiry old sapper who loves explosives, male, about fifty. Dry, hoarse, gravelly voice of medium-low pitch, quick, sly and cocky, a quiet chuckle.',
    pitch: 140, calm: true,
    how: { attack: 'Barks it at an enemy with a mean grin, quick.', ult: 'The biggest bang of all: hoarse, gleeful anticipation, restrained.' },
  },
  mycel: {
    who: 'A sinister plague doctor behind a mask, male, old. Thin, breathy, slow, polite voice, cold and clinical, almost gentle.',
    how: { attack: 'Softly, like a doctor with a needle.', ult: 'Raises his voice in cold triumph.' },
  },
  hulda: {
    who: 'Very deep male bass voice, low pitch, booming, slow, goofy and good-natured. A big jolly ogre who is not very clever.',
    pitch: 100, deep: true,
    how: { kill: 'A deep, slow belly laugh in the voice.', attack: 'Clumsy, good-natured enthusiasm, deep and slow.', ult: 'Deep, slow delight from a huge belly.' },
  },
  straw: {
    who: 'Very deep, majestic voice of an old man, low pitch, resonant and theatrical, arrogant and grand, rolls his words. An ancient god of thunder.',
    pitch: 120, deep: true, room: ['arena', 0.12],
  },
  tallow: {
    who: 'Very deep, hollow male voice, low pitch, cold, regal and slow, British accent, full of contempt. A dead king.',
    pitch: 100, deep: true, room: ['cave', 0.14],
  },
  barnacle: {
    who: 'Very deep male bass voice, extremely low pitch, hoarse, salty and growling, West Country pirate accent, slow and grim. An old pirate.',
    pitch: 95, deep: true,
  },
  zilk: {
    who: 'A young Russian street tough, a gopnik, male, about twenty-five, speaking English with a very thick Russian accent: hard rolled r, flat hard vowels, v instead of w. Low-pitched, rough, hoarse chest voice of a heavy smoker, lazy and cocky, never high, never squeaky, but every word clear.',
    pitch: 120, calm: true,
    // his swearing and slang are read from Russian letters, or the model makes mush of it; the bubble above his head keeps the Latin ones
    native: { 'yebushki vorobushki': 'ебушки воробушки', blyat: 'блять', suka: 'сука', shukher: 'шухер', ladno: 'ладно', basar: 'базар', bratan: 'братан', fraer: 'фраер', zona: 'зона', atas: 'атас' },
    how: {
      start: 'The battle is about to begin: squats, looks up, lazy, cocky and low.', order: 'Bored and grumbling, casual, at a relaxed speaking volume.', attack: 'A low street threat through the teeth, quick and sharp, without shouting.',
      kill: 'Mocking, pleased with himself.', ult: 'A low hissed warning, then gloating.',
    },
  },
  bryony: {
    who: 'A venomous snake woman, female. Husky, sensual, raspy voice, slow and hissing, stretches every s, sweet and dangerous.',
    how: { attack: 'Hisses it at a victim, cruel and quick.' },
  },
  grimbrok: {
    who: 'Very deep male bass voice, extremely low pitch, snarling and growling like a bear, hoarse, grumpy and angry, speaks through clenched teeth.',
    pitch: 105, deep: true,
  },
  hopscotch: {
    who: 'Clear, mature, elegant voice of a woman, about thirty-five, rather low pitch, confident, calm authority. A moon priestess and rider.',
    pitch: 200,
    how: { attack: 'A cool, clear command, quick and firm.', ult: 'Calls the moon down: solemn, clear and powerful, rather low.' },
  },
  witch_doctor: {
    who: 'A very old witch doctor who brews medicine over a fire, male. Croaky, cracked, raspy voice, rather high, sly and gleeful, chuckles between the words.',
    how: { attack: 'Says it to a victim with sly pleasure, quick.', ult: 'Shows off his best trick: gleeful, croaking and triumphant.', kill: 'A croaky, satisfied chuckle in the voice.' },
  },
  jakiro: {
    heads: [
      {
        who: 'An ancient ice dragon, male. Deep, soft, breathy bass-baritone voice, low pitch, cool, slow and clear, British accent, calm and a little amused.',
        pitch: 105, deep: true,
      },
      {
        who: 'A hot-tempered fire dragon, male. Hoarse, rough, gravelly baritone voice, low pitch, quick, grumpy and impatient, always growling.',
        pitch: 145, calm: true,
        how: { attack: 'Growls it at an enemy, hoarse, quick and angry, low.', ult: 'Lets everything burn: rough, fierce delight, low, from deep in the throat.', kill: 'Hoarse and gleeful, a growling chuckle.', respawn: 'Hoarse, energetic and defiant, low.', start: 'Hoarse and impatient, can hardly wait, low.' },
      },
    ],
    room: ['cave', 0.1],
  },
  announcer: {
    who: 'Extremely deep male bass voice, very low pitch, resonant and powerful like in a film trailer, slow and dramatic, close to the microphone, full of gravity.',
    pitch: 92, deep: true, room: ['arena', 0.2],
  },
};

const LANES = ['top', 'mid', 'bot'];
/** Everything the announcer may be asked for by client/hud.js, in small letters. */
export const NEWS = {
  excited: ['first blood', 'double kill', 'triple kill', 'ultra kill', 'rampage', 'mega kill streak', 'unstoppable', 'wicked sick', 'monstrous', 'godlike'],
  alarm: [...LANES, 'base'].map((l) => `your ${l} tower is under attack`).concat(LANES.map((l) => `your ${l} barracks is under attack`), 'your ancient is under attack'),
  bad: [...LANES, 'base'].map((l) => `your ${l} tower has fallen`).concat(LANES.flatMap((l) => ['melee', 'ranged'].map((t) => `your ${l} ${t} barracks has fallen`))),
  good: [...LANES, 'base'].map((l) => `enemy ${l} tower has fallen`).concat(LANES.flatMap((l) => ['melee', 'ranged'].map((t) => `enemy ${l} ${t} barracks has fallen`))),
  solemn: ['the battle begins', 'roshan has fallen', 'the walls are crumbling'],
  end: ['radiant victory', 'dire victory'],
};
const NEWS_HOW = {
  excited: 'Slow and dark, with enormous weight on every word, restrained.',
  alarm: 'A serious, urgent warning, firm and restrained.',
  bad: 'Grave and slow, bad news.',
  good: 'Proud and satisfied, restrained.',
  solemn: 'Solemn and threatening, very slow.',
  end: 'The end of a war: slow, dark and triumphant, restrained.',
};

/** Cries of pain and of death, several of each. */
const CRIES = {
  '<huh>': { say: ['Ugh!', 'Agh!', 'Oof!'], how: 'Is hit by a hard blow: a very short, sudden grunt of pain, no words.' },
  '<groan>': { say: ['Aaaargh...', 'Uuuhhh...', 'Aaaahhh!'], how: 'Dies in battle: a long, painful death cry that fades away, no words.' },
};
const DEEP_CRIES = {
  '<huh>': { say: ['Ugh.', 'Argh.', 'Hrgh.'], how: 'Is hit by a hard blow: a very short, low grunt of pain from deep in the chest, no words.' },
  '<groan>': { say: ['Aaaargh...', 'Uuuhhh...', 'Hrrraaagh...'], how: 'Dies in battle: a long, low, painful groan from deep in the chest that fades away, no words.' },
};
/** Where the letters would mislead the reader. */
const SAY = {
  'Hrm. Fine.': 'Hmm... Fine.', 'Hmm. Uphill.': 'Hmmm... Uphill.', 'Burp.': 'Buuurp!', 'Shh.': 'Shhhh...', 'Ha! Was that all?': 'Ha! Was that all?!',
  'your ancient is under attack': 'Your Ancient is under attack.',
};

/**
 * Every line that is needed: { who, id: name of the file, key: name in the bank, text, say: what is read out, how: directions for the actor,
 * pitch: wanted height in Hz, cry, voice: which one, if there are several }
 */
export function script(lines) {
  const out = [];
  for (const [who, cast] of Object.entries(CAST)) {
    const { heads = [cast] } = cast;
    const speaker = (i) => heads[i % heads.length];
    const voice = (c) => (heads.length > 1 ? { voice: `${who} ${heads.indexOf(c) + 1}` } : {});
    const native = (c, say) => Object.entries(c.native ?? {}).reduce((t, [latin, own]) => t.replace(new RegExp(latin, 'gi'), own), say);
    const add = (c, id, key, text, say, how, cry = false) => out.push({ who, id, key, text, say: SAY[text] ?? native(c, say), how: `${c.who} ${how}`, pitch: c.pitch, cry, ...voice(c) });
    if (who === 'announcer') {
      for (const [mood, list] of Object.entries(NEWS)) list.forEach((t, i) => add(cast, `${mood}${i}`, t, t, `${t[0].toUpperCase()}${t.slice(1)}.`, NEWS_HOW[mood]));
      continue;
    }
    for (const [what, list] of Object.entries(lines[who])) {
      list.forEach((t, i) => {
        const c = speaker(i);
        add(c, `${what}${i}`, t, t, c.deep || c.calm ? t.replace(/!/g, '.') : t, c.how?.[what] ?? (c.deep ? DEEP : HOW)[what]);
      });
    }
    for (const cry of Object.keys(CRIES)) {
      for (let i = 0; i < CRIES[cry].say.length; i++) {
        const c = speaker(i);
        const { say, how } = (c.deep || heads.length > 1 ? DEEP_CRIES : CRIES)[cry];
        add(c, `${cry.slice(1, -1)}${i}`, `${cry}.${i}`, cry, say[i], how, true);
      }
    }
  }
  return out;
}
