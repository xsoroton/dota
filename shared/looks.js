// Heroes with more than one appearance. Only the picture and the voice differ, never the rules. A look is its number in the
// list, and 0 is what a hero wears unless somebody chooses another: the figure the hero had first. What each one is drawn and
// heard like is in client/looks.js.
export const LOOKS = {
  korgath: ['Warlord', 'Ex-convict'],
  boltz: ['Marksman', 'Paratrooper'],
  sylara: ['Ranger', 'Machine gunner'],
};

/** `look` as a number that this hero has. */
export const lookOf = (hero, look) => (Number.isInteger(look) && look > 0 && look < (LOOKS[hero]?.length ?? 0) ? look : 0);
