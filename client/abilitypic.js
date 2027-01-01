// Painted pictures of abilities, in client/abilities/. Abilities without one show their one-coloured icon.
import { ITEMS } from '/shared/items.js';
import { iconSvg } from './draw.js';
import { itemPic } from './itempic.js';

/** Ids of the abilities that have a picture. */
const PAINTED = new Set(['frost_arrows', 'gust', 'multishot', 'marksmanship']);

/** The picture of ability `d` as markup. Also takes what buffInfo() returns: an effect looks like the ability it comes from. */
export const abilityPic = (d) => (PAINTED.has(d.id) && d.painted !== false ? `<img class="pic" src="/client/abilities/${d.id}.png" alt="" draggable="false">` : iconSvg(d.icon));

/** The picture of a status effect, from what buffInfo() returns: an item's effect looks like the item, so Tango shows its leaf. */
export const effectPic = (d) => (ITEMS[d.id] === d ? itemPic(d) : abilityPic(d));
