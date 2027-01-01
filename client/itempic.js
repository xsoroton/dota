// Painted pictures of items, in client/items/. Items without one show their one-coloured icon.
import { HEROES } from '/shared/heroes.js';
import { ITEMS } from '/shared/items.js';
import { iconSvg } from './draw.js';

const PAINTED = new Set([
  'boots', 'arcane_boots', 'phase_boots', 'power_treads', 'tranquil_boots', 'travel_boots', 'travel_boots_2',
  'tango', 'mango', 'salve', 'clarity', 'bottle', 'branch', 'magic_stick', 'wand', 'quelling',
  'blink', 'overwhelming_blink', 'swift_blink', 'arcane_blink', 'ward', 'sentry',
  'ring_basilius', 'wizard_hat', 'wind_lace', 'ring_regen', 'haste_gloves', 'belt', 'chainmail', 'attack_blades',
  'reaver', 'eaglesong', 'mystic_staff', 'ring_tarrasque',
  'gauntlets', 'slippers', 'mantle', 'circlet', 'ring_prot', 'sages_mask', 'band', 'robe',
  'tp',
  // made by tools/build-items.js
  'ogre_blade', 'swift_blade', 'sange_yasha', 'fury_axe', 'crystal_edge', 'executioner', 'corruptor', 'skullcracker',
  'storm_edge', 'thunderlord', 'truestrike', 'windrider', 'eye_of_winter', 'sunfire', 'shadow_blade', 'vampire_blade',
  'linkens_sphere', 'sages_focus', 'force_staff', 'cyclone_scepter', 'aether_lens', 'ruin_rod', 'thornbloom', 'hex_scythe', 'core_of_echoes',
  'archmage_scepter', 'hood', 'bulwark', 'frostguard', 'thorn_mail', 'spellbreaker', 'cuirass', 'titan_heart', 'bracer',
  'wraith_band', 'null_talisman', 'warding_pipe', 'blood_banner', 'guardian_helm', 'dust', 'ogre_axe', 'alacrity_blade',
  'wizard_staff', 'ultimate_orb', 'broadsword', 'claymore', 'mithril_hammer', 'hyperstone', 'demon_edge', 'sacred_relic',
  'morbid_mask', 'platemail', 'cloak', 'ring_health', 'void_stone', 'vitality_booster', 'energy_booster', 'point_booster',
]);
/** Town Portal is no item here: every hero has it, on its own button. */
export const TOWN_PORTAL = { id: 'tp', color: '#d9b45a' };
let ownAttr = 'str';

const source = (d, look) => `/client/items/${d.id}${look ? `_${look}` : ''}.png`;

/**
 * The picture of item `d` as markup. Some items have several, `look` says which: Power Treads one per attribute (by default
 * the main one of the player's hero), the Bottle one per charge and rune (by default full).
 */
export function itemPic(d, look = null) {
  if (!PAINTED.has(d.id)) return iconSvg(d.icon);
  return `<img class="pic" src="${source(d, look || (d.props?.chosen ? ownAttr : d.flask))}" alt="" draggable="false"${look || !d.props?.chosen ? '' : ` data-own="${d.id}"`}>`;
}

/** Classes for the box around the picture: the colour of the category, and a golden frame for what is made of others (.ware in style.css). */
export const itemBox = (d) => (d.cat ? `ware ${d.cat}${d.from ? ' made' : ''}` : '');

export const itemTile = (d, size = '', look = null) => `<span class="tile ${itemBox(d)} ${size}" style="--c:${d.color}">${itemPic(d, look)}</span>`;

/** An item as the server names it for everyone: 'boots', 'power_treads:agi' or 'bottle:haste'. */
export function parseItem(s) {
  const [id, look = null] = s.split(':');
  return { id, look };
}

/** The shop is built once and stays for all matches, so its pictures change with the hero. */
export function setOwnHero(hero) {
  ownAttr = HEROES[hero].attr;
  for (const img of document.querySelectorAll('img[data-own]')) img.src = source(ITEMS[img.dataset.own], ownAttr);
}
