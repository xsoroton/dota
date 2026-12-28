// Painted pictures of abilities, in client/abilities/. Abilities without one show their one-coloured icon.
import { iconSvg } from './draw.js';

/** Ids of the abilities that have a picture. */
const PAINTED = new Set([]);

/** The picture of ability `d` as markup. Also takes what buffInfo() returns: an effect looks like the ability it comes from. */
export const abilityPic = (d) => (PAINTED.has(d.id) ? `<img class="pic" src="/client/abilities/${d.id}.png" alt="" draggable="false">` : iconSvg(d.icon));
