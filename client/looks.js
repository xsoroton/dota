// What the looks of shared/looks.js are drawn and heard like. The figure a hero had first is drawn under the name
// `<hero>_classic`: model, animations, effects and voice all go by this name, which artOf() gives. A hero is only once in a
// match, so one table for the page is enough.
import { ABILITIES, HEROES } from '/shared/heroes.js';
import { LOOKS, lookOf } from '/shared/looks.js';

const worn = new Map(); // hero -> number of the look

export const wear = (hero, look) => worn.set(hero, lookOf(hero, look));
export const wornBy = (hero) => worn.get(hero) ?? 0;

/** Is this hero wearing the first figure? */
export const isClassic = (id) => Object.hasOwn(LOOKS, id) && !wornBy(id);

/** The name a hero's art goes by: `<hero>_classic` for the first figure, otherwise the id of the hero. Anything else as it is. */
export const artOf = (id) => (isClassic(id) ? `${id}_classic` : id);

/** The picture of a missile of the Drow Ranger, by what the server calls it: with her first figure she shoots arrows. */
export const drawnShot = (sprite) => (!isClassic('sylara') ? sprite : sprite === 'bullet' ? 'arrow' : sprite === 'frostarrow' ? 'frostarrow_classic' : sprite);

/** What differs from shared/ with the first figure. look: the flat map draws the hero from it. */
const FIRST = {
  korgath: { look: { body: '#b3372b', trim: '#8b9099', skin: '#c8402f', hair: '#1c1412', weapon: 'axe', size: 1.12, mane: 0.75, eyes: '#ffe2a0' } },
  boltz: { look: { body: '#5d6b38', trim: '#7a4c2a', skin: '#dba27c', hair: '#a34d1e', weapon: 'blunderbuss', size: 0.86, hat: '#7a4c2a', beard: '#b4551f', cape: '#8f7444' } },
  sylara: {
    title: 'Traxex', proj: 'arrow', blurb: 'Slows with every arrow and silences spellcasters. Keep enemies at a distance.',
    look: { body: '#2b4590', trim: '#c4d0e0', skin: '#9aa7d2', weapon: 'bow', size: 0.96, hood: '#21387a', cape: '#1b2c66', beard: '#eef1f8', eyes: '#d8f4ff' },
  },
};

/** Abilities that show something else with the first figure. painted: false: no picture from client/abilities/. */
const FIRST_ABILITIES = {
  frost_arrows: { name: 'Frost Arrows', icon: 'frozen-arrow', painted: false },
  gust: { painted: false },
  multishot: { icon: 'arrow-cluster', color: '#5fc0b0', painted: false, desc: 'Looses a volley of arrows in a cone, hitting every enemy for {pct}% attack damage and slowing them by 40% for 1.5s.' },
  marksmanship: { icon: 'archery-target', color: '#3fbf8a', painted: false },
};
const OWNER = Object.fromEntries(Object.keys(FIRST_ABILITIES).map((a) => [a, Object.keys(HEROES).find((h) => HEROES[h].abilities.includes(a))]));

const made = new Map();
const first = (key, base, own) => {
  let d = made.get(key);
  if (!d) made.set(key, (d = { ...base, ...own }));
  return d;
};

/** HEROES[id] as this hero looks now. */
export const heroOf = (id) => (!isClassic(id) ? HEROES[id] : first(id, HEROES[id], FIRST[id]));

/** ABILITIES[id] as it is shown now. Also takes what is not an ability and gives it back, if it is passed in. */
export const abilityOf = (id, d = ABILITIES[id]) => (Object.hasOwn(FIRST_ABILITIES, id) && isClassic(OWNER[id]) ? first(id, d, FIRST_ABILITIES[id]) : d);
