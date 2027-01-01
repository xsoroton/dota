// Recipes for all effects. Most have three layers: the first bite, the body, and what is left in the air.
// The times inside them fit the pictures (client/fx.js, client/magic.js): a body falls after 0.34 s, a wave breaks after 0.42 s.
import { hash, level, setup, space, tame } from './dsp.js';
import { ORIGINAL_SOUNDS } from './originals.js';
import { rec } from './library.js';
import { cymbal, glock, harp, hz, tremolo, vibes } from './instruments.js';
import {
  anvil, arc, at, boom, brass, bubbles, chain, chimes, clank, clash, clink, coins, crack, crackle, creak, crunch, dark, debris, dirt, draw, drum, even, flame, ghostly, glow, gulp, gunshot, gust, heave, hush, icy, ignite, leaves, lock,
  low, magic, mix, plate, rnd, roar, rock, rumble, shards, slice, sparkle, splash, squelch, suck, swish, take, thud, thunder, toll, wood,
} from './parts.js';

// --- magic by element: the gesture before the effect ----------------------------------------------------------------------

const ELEMENTS = {
  rage: (p) => mix(roar(1, 'big', { k: p }), drum(0.7, 58, 0.6), gust(0.4, 0.4)),
  blood: (p) => mix(squelch(0.9, { k: 0.8 * p }), dark(0.6, 0.6, { down: true }), drum(0.5, 52, 0.35), drum(0.6, 48, 0.4).at(0.22)),
  steel: (p) => mix(draw(0.9, { k: p, t: 0.45 }), heave(0.6, { k: 0.8 * p }).at(0.06)),
  storm: (p) => mix(arc(0.9, 0.45, { k: p }), gust(0.6, 0.45), rumble(0.5, 0.6).at(0.03)),
  earth: (p) => mix(rock(0.9, { k: 0.8 * p }), debris(0.6, 0.6, p), rumble(0.5, 0.6), low(0.6, 90, 45, 0.3)),
  nature: (p) => mix(leaves(0.8, 0.5), creak(0.4, 0.35, { k: p }), chimes(294 * p, 0.45, 0.7), wood(0.4, { k: 0.8 })),
  shadow: (p) => mix(dark(1, 0.5, { k: 1.3 * p }), suck(0.5, 0.42), ghostly(0.4, 0.6, { k: p })),
  frost: (p) => mix(icy(0.8, { k: 1.1 * p, t: 0.6 }), gust(0.4, 0.5, { lo: 900 }), sparkle(0.35, 0.7, { k: 1.2 * p })),
  wind: () => mix(gust(1, 0.65), gust(0.4, 0.55, { lo: 1200 }).at(0.05)),
  fire: (p) => mix(flame(1, 0.5, { k: p }), crackle(0.4, 0.5), low(0.5, 110, 50, 0.2)),
  hex: (p) => mix(magic(0.8, 0.6, { k: 1.2 * p }), sparkle(0.4, 0.5), dark(0.4, 0.45)),
  holy: (p) => mix(glow([392 * p, 494 * p, 587 * p, 784 * p], 1, 1), chimes(784 * p, 0.5, 0.9), hush(0.12, 0.5, 3000)),
  toxic: () => mix(bubbles(0.9, 0.8), hush(0.4, 0.7, 500, 2400), squelch(0.5, { k: 0.8 })),
  gun: () => mix(lock(0.9), lock(0.8, { k: 1.2 }).at(0.07), wood(0.4, { k: 1.4 }).at(0.04)),
};
/** Which element an ability belongs to, and how high it sounds. */
const CASTS = {
  blood_hunger: ['blood', 1], rot_cloud: ['toxic', 1], chain_hook: ['steel', 0.7], storm_hammer: ['storm', 1], great_cleave: ['steel', 0.8], fissure: ['earth', 1.1], titan_grip: ['earth', 0.8],
  blade_storm: ['steel', 1], healing_totem: ['nature', 1], grapeshot: ['gun', 1], shadow_dagger: ['shadow', 1.4], phantom_strike: ['shadow', 1], frost_arrows: ['frost', 1.3], gust: ['wind', 1.1], multishot: ['wind', 1.5],
  frost_nova: ['frost', 1], frostbite: ['frost', 0.8], flame_wave: ['fire', 0.9], pillar_of_flame: ['fire', 1.2], bone_spikes: ['earth', 1.4], hex: ['hex', 1], mana_leech: ['shadow', 0.7], purifying_light: ['holy', 1.12], dawn_shield: ['holy', 0.84],
};

/** A bow lets go. */
const bowshot = (g = 1, o = {}) => take(['arms/english_longbow_shoot', 'arms/scythian_recurve_shoot'], g, { t: 0.4, z: 0.2, lo: 120, ...o });
/** A foot in soft leather. */
const foot = (g = 1, o = {}) => take(['footsteps-leather-cloth-armor/*{lth,cloth}*'], g, { t: 0.2, z: 0.1, ...o });
const eat = (g = 1, o = {}) => take(['beast/eat_*'], g, { t: 0.4, z: 0.15, ...o });

/**
 * name: { make, v: loudness 0..1, n: variants, wet: echo of the surroundings, reach: how far it carries (1 = normal), gap: ms }
 * Every recipe is levelled afterwards, so the numbers in it only set the balance of its layers.
 */
export const EFFECTS = {
  // --- blows: how the weapon moves, how it bites, and what it bites into -----------------------------------------------------
  'swing:blade': { n: 4, v: 0.2, make: () => swish(1, { k: rnd(1, 1.2), t: 0.32 }) },
  'swing:heavy': { n: 4, v: 0.24, make: () => heave() },
  'swing:claw': { n: 3, v: 0.18, make: () => mix(at([0, 0.03, 0.06], () => swish(0.8, { k: 1.35, t: 0.2 }))) },
  'swing:small': { n: 4, v: 0.1, gap: 90, make: () => swish(1, { k: 1.25, t: 0.22 }) },
  'wpn:blade': { n: 5, v: 0.36, make: () => mix(slice(0.9), clash(0.35, { t: 0.3 }), thud(0.6, { t: 0.2 }), low(0.35, 150, 62, 0.11)) },
  'wpn:axe': { n: 5, v: 0.46, make: () => mix(thud(0.9, { k: 0.85 }), slice(0.6, { k: 0.7 }), clank(0.3, { k: 0.85, t: 0.3 }), crunch(0.45), low(0.7, 140, 48, 0.18)) },
  'wpn:blunt': { n: 5, v: 0.44, make: () => mix(thud(1, { k: 0.75 }), crunch(0.4, { k: 0.8 }), plate(0.22, { k: 0.7 }), low(0.9, 130, 44, 0.2)) },
  'wpn:claw': { n: 5, v: 0.34, make: () => mix(at([0, 0.022, 0.045], () => slice(0.6, { k: 1.2, t: 0.14 })), thud(0.5, { t: 0.15 }), squelch(0.3, { t: 0.15 })) },
  'wpn:dagger': { n: 5, v: 0.32, make: () => mix(slice(1, { k: 1.15 }), clink(0.3, { t: 0.2 }), thud(0.35, { k: 1.2, t: 0.15 })) },
  'wpn:arrow': { n: 4, v: 0.3, make: () => mix(thud(0.8, { k: 1.3, t: 0.15 }), wood(0.7, { k: 1.25, t: 0.15 }), slice(0.4, { k: 1.4, t: 0.1 })) },
  'wpn:bullet': { n: 4, v: 0.3, make: () => mix(thud(0.8, { k: 1.4, t: 0.12 }), rock(0.6, { k: 1.4, t: 0.16 }), rnd() < 0.3 ? clink(0.25, { k: 1.5, t: 0.3 }).at(0.01) : null, low(0.4, 210, 80, 0.08)) },
  'wpn:fire': { n: 4, v: 0.32, make: () => mix(flame(1, 0.35, { k: 1.2 }), crackle(0.5, 0.3), low(0.5, 120, 60, 0.12)) },
  'wpn:frost': { n: 4, v: 0.3, make: () => mix(icy(1, { k: 1.3, t: 0.35 }), shards(0.3, { k: 1.4, t: 0.2 }), low(0.35, 150, 80, 0.08)) },
  'wpn:shadow': { n: 4, v: 0.3, make: () => mix(dark(0.9, 0.28, { down: true, k: 1.2 }), hush(0.4, 0.14, 900, 3500), thud(0.5, { k: 0.9, t: 0.2 })) },
  'wpn:storm': { n: 3, v: 0.34, make: () => mix(arc(1, 0.22), thud(0.5, { t: 0.2 }), low(0.6, 130, 50, 0.14)) },
  'wpn:spark': { n: 4, v: 0.14, make: () => mix(hush(0.6, 0.09, 1200, 6000), wood(0.7, { k: 1.5, t: 0.1 })) },
  'wpn:boulder': { n: 3, v: 0.5, reach: 1.3, make: () => mix(boom(0.7, 0.5), rock(1, { k: 0.7 }), debris(0.7, 0.6)) },
  'wpn:tower': { n: 3, v: 0.5, reach: 1.3, make: () => mix(boom(1, 0.6, { k: 1.1 }), ignite(0.6, 0.5), crackle(0.3, 0.4)) },
  'mat:flesh': { n: 5, v: 0.24, make: () => mix(squelch(0.8, { t: 0.2 }), thud(0.7, { t: 0.16 })) },
  'mat:metal': { n: 5, v: 0.24, make: () => mix(plate(1, { t: 0.3 }), clank(0.4, { k: 1.1, t: 0.3 })) },
  'mat:wood': { n: 5, v: 0.24, make: () => mix(wood(1, { t: 0.22 }), crack(0.5, { t: 0.22 })) },
  'mat:stone': { n: 5, v: 0.28, make: () => mix(rock(1, { t: 0.32 }), thud(0.3, { t: 0.15 })) },
  'mat:bone': { n: 4, v: 0.24, make: () => mix(crack(0.6, { k: 0.85, t: 0.15 }), crunch(0.7, { k: 1.4, t: 0.2 }), wood(0.4, { k: 1.7, t: 0.1 })) },
  'hit:stone': { n: 3, v: 0.3, make: () => mix(rock(1, { t: 0.35 }), debris(0.5, 0.3)) },
  hit: { n: 3, v: 0.3, make: () => mix(thud(1, { t: 0.2 }), squelch(0.5, { t: 0.2 })) },
  crit: { n: 3, v: 0.62, wet: 0.35, reach: 1.2, make: () => mix(clash(0.7, { t: 0.6 }), slice(1, { k: 0.85 }), crunch(0.9), thud(0.9, { k: 0.8 }), squelch(0.5).at(0.02), low(1, 190, 44, 0.3)) },
  death: { n: 3, v: 0.5, wet: 0.4, reach: 1.4, make: () => mix(dark(0.45, 0.8, { down: true }), thud(1, { k: 0.7 }).at(0.34), plate(0.5, { k: 0.85 }).at(0.36), dirt(0.5, { k: 0.8 }).at(0.35), plate(0.3, { k: 1.1 }).at(0.5), low(0.9, 110, 40, 0.3).at(0.34)) },
  'creepdeath:wood': { n: 4, v: 0.26, make: () => mix(crack(1, { k: 0.8 }), wood(0.5, { k: 0.8 }), leaves(0.5, 0.35), take(['beast/hurt_*', 'beast/misc_*'], 0.35, { k: 0.9, t: 0.35, z: 0.2 })) },
  'creepdeath:ember': { n: 4, v: 0.26, make: () => mix(roar(0.7, 'small', { k: 1.1, t: 0.4 }), flame(0.7, 0.4), crackle(0.3, 0.4)) },
  creepdeath: { n: 4, v: 0.28, make: () => mix(roar(1, 'small', { t: 0.5 }), thud(0.6, { k: 0.85 }).at(0.2)) },
  'death:beast': { n: 2, v: 0.6, wet: 0.5, reach: 1.8, make: () => mix(roar(1, 'huge', { k: 0.72, t: 1.8, z: 0.8 }), thud(0.9, { k: 0.55 }).at(1.15), boom(0.7, 0.9, { k: 0.7 }).at(1.15), debris(0.6, 0.8).at(1.15)) },
  collapse: { n: 2, v: 0.85, wet: 0.55, reach: 2, make: () => mix(boom(1, 1.4, { k: 0.7 }), debris(1, 2.4, 0.8), debris(0.6, 2.2, 1.2).at(0.15), rumble(0.7, 2.4), crack(0.4, { k: 0.6, t: 0.8 }).at(0.1), boom(0.6, 1.1, { k: 0.6 }).at(0.75)) },
  bigcollapse: { v: 1, wet: 0.7, reach: 6, make: () => mix(boom(1, 2.4, { k: 0.55 }), debris(1, 4.4, 0.7), debris(0.6, 4, 1.1).at(0.3), at([0.7, 1.35, 2.1, 2.9], (i) => boom(0.8 - i * 0.1, 1.6, { k: 0.75 - i * 0.05 })), rumble(0.9, 3.6), glow([110, 165, 220, 330], 0.5, 4.6, { a: 1.6, voices: 1 }), arc(0.3, 1.2).at(0.5)) },

  // --- missiles leave -----------------------------------------------------------------------------------------------------
  'shot:bullet': { n: 4, v: 0.42, wet: 0.3, reach: 1.3, make: () => mix(gunshot(1, 0.6), lock(0.2).at(0.17)) },
  'shot:snipe': { n: 1, v: 0.95, wet: 0.7, reach: 4, make: () => mix(gunshot(1, 1.2, { k: 0.8 }), boom(0.7, 1.1)).echo(0.21, 0.34, 5, 1500) },
  'shot:arrow': { n: 4, v: 0.24, make: () => mix(bowshot(), swish(0.3, { k: 1.4, t: 0.2 })) },
  'shot:frostarrow': { n: 4, v: 0.27, make: () => mix(bowshot(0.9), icy(0.4, { k: 1.4, t: 0.3 }), sparkle(0.18, 0.4, { k: 1.3 })) },
  'shot:frost': { n: 3, v: 0.23, make: () => mix(gust(0.6, 0.3, { lo: 700 }), icy(0.6, { k: 1.2, t: 0.35 }), sparkle(0.25, 0.4)) },
  'shot:fire': { n: 3, v: 0.27, make: () => mix(flame(1, 0.5, { k: 1.1, a: 0.04 }), gust(0.5, 0.4, { lo: 400 }), crackle(0.3, 0.3), low(0.3, 130, 70, 0.12)) },
  'shot:shadow': { n: 3, v: 0.25, make: () => mix(dark(0.8, 0.35, { k: 1.4 }), ghostly(0.6, 0.4)) },
  'shot:creepbolt': { n: 4, v: 0.1, gap: 80, make: () => mix(hush(0.7, 0.14, 700, 4000), magic(0.5, 0.2, { k: 1.5 })) },
  'shot:boulder': { n: 3, v: 0.34, make: () => mix(creak(0.5, 0.22), wood(1, { k: 0.7 }), wood(0.7, { k: 0.55 }).at(0.12), heave(0.8, { k: 0.6 }).at(0.13)) },
  'shot:feather': { n: 3, v: 0.16, make: () => mix(take(['kenney/ogg_cloth*', 'dragon-flap-0/*'], 1, { t: 0.25, lo: 150, z: 0.15 }), gust(0.5, 0.25)) },
  'shot:tower': { n: 3, v: 0.42, wet: 0.35, reach: 1.4, make: () => mix(ignite(0.9, 0.45, { k: 0.9 }), boom(0.5, 0.4, { k: 1.3 }), gust(0.4, 0.4)) },
  'shot:fountain': { n: 2, v: 0.4, make: () => mix(splash(0.8, { k: 1.2, t: 0.4 }), sparkle(0.4, 0.4), gust(0.4, 0.3, { lo: 600 })) },
  'shot:hammer': { n: 1, v: 0.5, wet: 0.35, reach: 1.4, make: () => mix(at([0, 0.17, 0.34, 0.5], (i) => heave(1 - i * 0.15, { k: 0.85, t: 0.3 })), arc(0.6, 0.6), anvil(0.3, { k: 0.75, t: 0.6 })) },
  'shot:dagger': { n: 2, v: 0.34, make: () => mix(draw(0.5, { t: 0.18 }), swish(0.9, { k: 1.2, t: 0.35 }), dark(0.25, 0.3)) },

  // --- lines ------------------------------------------------------------------------------------------------------------------
  'line:hook': { v: 0.5, wet: 0.35, reach: 1.5, make: () => mix(chain(1, 0.85), heave(0.8, { k: 0.75, t: 0.7 }), clank(0.4, { k: 0.9, t: 0.4 })) },
  'line:gust': { v: 0.46, wet: 0.4, reach: 1.3, make: () => mix(gust(1, 1), gust(0.5, 0.8, { lo: 1200 }).at(0.06), leaves(0.3, 0.7)) },
  'line:flamewave': { v: 0.58, wet: 0.35, reach: 1.4, make: () => mix(flame(1, 1.1, { k: 0.8 }), flame(0.6, 0.8).at(0.1), gust(0.5, 0.8), crackle(0.4, 0.9), low(0.7, 100, 45, 0.4)) },
  'line:spikes': { v: 0.55, wet: 0.35, reach: 1.4, make: () => mix(Array.from({ length: 8 }, (_, i) => rock(1 - i * 0.07, { k: 0.85 + i * 0.05, t: 0.35 }).at(i * 0.062 + rnd(0.035))), at([0, 0.19, 0.37], () => low(0.5, 120, 54, 0.12)), rumble(0.5, 0.8), debris(0.5, 0.8).at(0.1)) },

  // --- spells and other events ---------------------------------------------------------------------------------------------------
  swoosh: { n: 2, v: 0.42, wet: 0.3, make: () => mix(heave(1, { t: 0.35 }), swish(0.8, { t: 0.32 }).at(0.16), clash(0.15, { t: 0.3 }).at(0.1)) },
  slash: { n: 4, v: 0.46, wet: 0.35, reach: 1.2, make: () => mix(swish(0.8, { k: 1.2, t: 0.24 }), slice(1).at(0.06), clash(0.5, { t: 0.5 }).at(0.06), thud(0.5, { t: 0.2 }).at(0.06), low(0.5, 170, 60, 0.13).at(0.06)) },
  bash: { n: 2, v: 0.5, make: () => mix(thud(1, { k: 0.7 }), plate(0.7, { k: 0.75 }), take(['vcsl/*hand_bells_nepalese*'], 0.15, { k: 1.6, t: 0.6, z: 0.4 }).at(0.02), low(1, 170, 42, 0.26)) },
  execute: { v: 0.95, wet: 0.6, reach: 2.4, make: () => mix(draw(0.6, { t: 0.28 }), slice(1, { k: 0.7 }).at(0.27), clank(0.8, { k: 0.75, t: 1 }).at(0.28), boom(0.8, 1.1).at(0.28), crunch(0.8, { k: 0.75 }).at(0.29), squelch(0.6).at(0.3), debris(0.3, 0.5).at(0.34)) },
  hookhit: { v: 0.62, wet: 0.35, reach: 1.5, make: () => mix(squelch(0.9), clank(0.7), crunch(0.8), chain(0.5, 0.5).at(0.08), low(1, 150, 45, 0.24)) },
  blast: { n: 2, v: 0.68, wet: 0.45, reach: 1.7, make: () => mix(boom(1, 0.9), arc(0.6, 0.5), anvil(0.4, { k: 0.8, t: 0.6 }), debris(0.5, 0.6)) },
  quake: { n: 2, v: 0.55, wet: 0.35, reach: 1.4, make: () => mix(boom(0.7, 0.8, { k: 0.8 }), rock(0.9, { k: 0.6 }), debris(0.9, 0.9)) },
  bigquake: { v: 1, wet: 0.65, reach: 3, make: () => mix(boom(1, 1.9, { k: 0.6 }), at([0.12, 0.27, 0.45], () => boom(0.6, 0.9, { k: 0.75 })), rock(0.7, { k: 0.5 }), debris(1, 2.2, 0.8), rumble(0.8, 2)) },
  mortar: { n: 2, v: 0.5, wet: 0.35, reach: 1.4, make: () => mix(at([0, 0.055, 0.12, 0.17, 0.25], () => boom(rnd(0.5, 1), 0.35, { k: 1.35 })), debris(0.4, 0.4)) },
  blink: { n: 2, v: 0.42, wet: 0.35, make: () => mix(suck(0.8, 0.21), magic(0.35, 0.22, { k: 1.5 }), hush(0.6, 0.16, 900, 7000).at(0.2), sparkle(0.45, 0.5, { k: 1.2 }).at(0.21), low(0.7, 200, 70, 0.14).at(0.21)) },
  volley: { v: 0.46, wet: 0.3, reach: 1.3, make: () => mix(Array.from({ length: 7 }, (_, i) => bowshot(rnd(0.6, 1), { k: rnd(0.95, 1.2) }).at(i * 0.021)), swish(0.6, { t: 0.4 }).at(0.05)) },
  ice: { n: 2, v: 0.58, wet: 0.45, reach: 1.4, make: () => mix(icy(1, { k: 0.8 }), shards(0.4, { k: 0.9 }), sparkle(0.35, 0.9), gust(0.4, 0.6, { lo: 900 }), low(0.8, 130, 50, 0.3)) },
  icicle: { n: 4, v: 0.3, wet: 0.35, make: () => mix(swish(0.5, { k: 1.5, t: 0.16 }), icy(1, { k: 1.2, t: 0.5 }).at(0.12), thud(0.4, { k: 1.2, t: 0.15 }).at(0.12)) },
  fireblast: { v: 0.72, wet: 0.45, reach: 1.7, make: () => mix(boom(0.9, 1), ignite(0.7, 0.6), flame(1, 1.5, { k: 0.75 }), gust(0.4, 0.7), crackle(0.4, 1.3)) },
  zap: { v: 0.95, wet: 0.65, reach: 2.4, make: () => mix(arc(0.9, 0.5), thunder(1, 1.8), boom(0.8, 1.5, { k: 0.8 }).at(0.02), dark(0.3, 1.2, { down: true })) },
  chain: { n: 3, v: 0.36, wet: 0.3, make: () => mix(arc(1, 0.3, { k: 1.1 }), wood(0.3, { k: 1.8, t: 0.08 }), low(0.5, 140, 60, 0.1)) },
  hex: { v: 0.5, wet: 0.3, make: () => mix(magic(0.8, 0.4, { k: 1.2 }), gust(0.7, 0.35, { lo: 400 }).at(0.2), take(['things/*bottle-clay-uncork-*'], 0.8, { k: 0.7 }).at(0.27), at([0.45, 0.72], (i) => take(['monster-or-beast-sounds/*pixie*', 'beast/scream_02'], 0.9 - i * 0.2, { k: 1.15, t: 0.28, z: 0.15, vary: 0.1 }))) },
  leech: { v: 0.34, wet: 0.35, make: () => mix(take(['energy-drain/*flac*'], 1, { t: 1.7, z: 0.8, whole: true }), dark(0.6, 1.7, { k: 0.8 }), ghostly(0.5, 1.6)) },
  holy: { v: 0.52, wet: 0.6, reach: 1.4, make: () => mix(glow([392, 494, 587, 784], 1, 1.7, { a: 0.06 }), toll(392, 0.45, 1.9), sparkle(0.4, 1).at(0.05)) },
  shield: { v: 0.45, wet: 0.45, reach: 1.2, make: () => mix(anvil(0.5, { k: 0.9 }), glow([392, 587, 880], 0.9, 1, { a: 0.02 }), gust(0.3, 0.4)) },
  wind: { v: 0.42, wet: 0.4, reach: 1.3, make: () => mix(gust(1, 2.4), gust(0.6, 2, { lo: 500 }).at(0.2), leaves(0.25, 0.9, { a: 0.3 }).at(0.3), leaves(0.2, 0.9, { a: 0.3 }).at(1.1)) },

  // --- casting ------------------------------------------------------------------------------------------------------------------------
  ...Object.fromEntries(Object.entries(CASTS).map(([id, [el, p]]) => [`cast:${id}`, { v: 0.32, wet: 0.3, make: () => ELEMENTS[el](p) }])),
  cast: { v: 0.28, wet: 0.3, make: () => ELEMENTS.hex(1) },
  'cast:warlords_taunt': { v: 0.72, wet: 0.5, reach: 1.6, make: () => mix(roar(1, 'bear', { k: 0.8, t: 1.3 }), brass([98, 147], 0.6, 1.1), drum(0.7, 56, 0.8)) },
  'cast:war_cry': { v: 0.58, wet: 0.5, reach: 1.5, make: () => mix(brass([147, 220, 294], 1, 0.95), drum(0.8, 60, 0.8), roar(0.4, 'big', { k: 1.1, t: 0.6 })) },
  'cast:gods_might': { v: 0.9, wet: 0.6, reach: 2.2, make: () => mix(suck(0.7, 0.5), brass([110, 165, 220, 330], 1, 1.7, { bright: 1.3 }).at(0.5), boom(0.7, 1.5).at(0.5), drum(0.8, 54, 1.1).at(0.5), arc(0.3, 0.9).at(0.5), glow([220, 330, 440], 0.4, 1.8, { voices: 1 }).at(0.5)) },
  'cast:echo_slam': { v: 0.7, wet: 0.5, reach: 1.8, make: () => mix(roar(1, 'huge', { t: 0.8 }), debris(0.6, 0.5, 0.7), suck(0.6, 0.45, { k: 0.5, lo: 80 }), low(0.7, 60, 50, 0.5)) },
  'cast:omnislash': { v: 0.75, wet: 0.5, reach: 2, make: () => mix(draw(1, { t: 0.45 }), swish(0.5, { k: 0.9, t: 0.5 }), brass([294, 440], 0.45, 0.9).at(0.32), drum(0.7, 70, 0.6).at(0.34), clash(0.6, { t: 1 }).at(0.36)) },
  'cast:assassinate': { v: 0.4, wet: 0.3, make: () => mix(lock(1), lock(0.9, { k: 1.2 }).at(0.09), wood(0.5, { k: 1.4 }).at(0.16)) },
  aim: { v: 0.36, wet: 0.3, reach: 1.6, make: () => mix(lock(0.9), lock(0.8, { k: 1.25 }).at(0.12), even(mix(tremolo(hz('d5'), 1.1, 0.7, { a: 0.8 }), tremolo(hz('eb5'), 0.8, 0.8, { a: 0.6 }).at(0.4)), 0.6).at(0.15), dark(0.3, 1.4).at(0.12)) },
  'cast:blizzard': { v: 0.62, wet: 0.6, reach: 2, make: () => mix(gust(1, 2.6, { lo: 300 }), gust(0.7, 1.4, { lo: 500 }).at(0.5), gust(0.5, 1.2, { lo: 900 }).at(1.2), icy(0.4, { t: 1.6, z: 1 }), icy(0.3, { k: 1.2 }).at(0.9), icy(0.25, { k: 0.9 }).at(1.5)) },
  'cast:soulfire_bolt': { v: 0.5, wet: 0.4, reach: 1.5, make: () => mix(suck(0.7, 0.38), arc(0.5, 0.4), ELEMENTS.fire(1.1)) },
  'cast:finger_of_doom': { v: 0.55, wet: 0.5, reach: 1.6, make: () => mix(dark(1, 0.45, { k: 0.8 }), suck(0.8, 0.4, { k: 0.7 }), arc(0.5, 0.4)) },
  'cast:guardian_angel': { v: 0.85, wet: 0.8, reach: 3, make: () => mix(glow([294, 440, 554, 659, 880], 1, 3, { a: 0.3, voices: 1 }), even(mix([587, 740, 880, 1109, 1175].map((f, i) => chimes(f, 1, 1.4).at(i * 0.11))), 0.5), gust(0.2, 1.4, { lo: 800 }), brass([294], 0.3, 1.4, { a: 0.2 }).at(0.1)) },
  'cast:headsman': { v: 0.4, make: () => mix(draw(1, { t: 0.4 }), roar(0.5, 'big', { t: 0.5 })) },
  'cast:devour': { v: 0.6, wet: 0.35, reach: 1.3, make: () => mix(roar(1, 'huge', { k: 1.1, t: 0.6 }), at([0.55, 1.05, 1.6, 2.15, 2.6], () => mix(eat(0.8, { k: 0.7 }), crunch(0.8, { k: 0.9 }), squelch(0.6).at(0.05)))) },

  ...ORIGINAL_SOUNDS,

  // --- items, runes, growing stronger ----------------------------------------------------------------------------------------------------
  item: { v: 0.3, wet: 0.3, make: () => mix(chimes(587, 0.9, 0.6), sparkle(0.4, 0.5)) },
  'item:potion': { v: 0.36, make: () => mix(take(['tiny/*bottle-glass-uncork*', 'tiny/*vial-glass-uncork*', 'liquid-bottle-drink-set/*bottle-open*'], 0.8, { t: 0.3 }), gulp(1).at(0.16), glow([523, 784], 0.25, 0.7).at(0.35)) },
  'item:tango': { v: 0.32, make: () => mix(leaves(0.8, 0.35), at([0.12, 0.3, 0.46], () => eat(0.9, { t: 0.18 }))) },
  'item:ward': { v: 0.36, make: () => mix(wood(1, { k: 0.75 }), dirt(0.7).at(0.02), chimes(587, 0.3, 0.7).at(0.1), low(0.5, 120, 60, 0.14)) },
  'item:boots': { v: 0.34, make: () => mix(gust(0.8, 0.45), swish(0.5, { t: 0.4 }), sparkle(0.35, 0.5).at(0.05)) },
  'item:horn': { v: 0.5, wet: 0.5, reach: 1.4, make: () => mix(brass([196, 294], 1, 0.9), glow([392, 587], 0.3, 0.9)) },
  rune: { v: 0.42, wet: 0.45, make: () => mix(sparkle(0.9, 1), chimes(659, 0.7, 1), glow([330, 494, 659], 0.5, 1.1)) },
  level: { v: 0.6, wet: 0.5, make: () => mix(even(mix([523, 659, 784, 1047, 1319].map((f, i) => harp(f, 0.8, 0.9).at(i * 0.055))), 1), glow([523, 659, 784], 0.6, 1.4, { a: 0.12, voices: 0.9 }).at(0.2), toll(523, 0.35, 1.2).at(0.26), drum(0.5, 66, 0.6).at(0.24), sparkle(0.3, 1).at(0.2)) },
  aegis: { v: 0.7, wet: 0.7, reach: 2, make: () => mix(glow([262, 392, 523, 659], 1, 3, { a: 1.2, voices: 1 }), toll(262, 0.5, 2.6), suck(0.4, 2.2)) },
  respawn: { v: 0.5, wet: 0.6, make: () => mix(suck(0.5, 0.65), glow([294, 440, 587, 740], 1, 1.8, { a: 0.2, voices: 0.8 }).at(0.4), chimes(587, 0.5, 1.2).at(0.6), sparkle(0.3, 1).at(0.5)) },

  // --- steps of your own hero ---------------------------------------------------------------------------------------------------------------
  'step:grass': { n: 5, v: 0.045, gap: 120, make: () => mix(foot(1), leaves(0.5, 0.16, { lo: 900 })) },
  'step:stone': { n: 5, v: 0.05, gap: 120, make: () => mix(take(['fantozzis-footsteps-grasssand-stone/*flac*stone*'], 1, { t: 0.25 }), foot(0.4)) },
  'step:water': { n: 5, v: 0.08, gap: 120, make: () => mix(take(['cc2/*_footstep_wet_*', 'tiny/*mud-steps*'], 0.8, { t: 0.25 }), splash(0.6, { k: 1.5, t: 0.22 })) },

  // --- interface -------------------------------------------------------------------------------------------------------------------------------
  order: { n: 3, v: 0.1, make: () => wood(1, { k: 1.7, t: 0.07, z: 0.04, hi: 5000 }) },
  click: { n: 2, v: 0.2, make: () => mix(wood(1, { k: 1.4, t: 0.09, z: 0.05 }), lock(0.25, { t: 0.06, z: 0.03 })) },
  buy: { n: 2, v: 0.38, make: () => mix(coins(1, { t: 0.7 }), foot(0.4)) },
  sell: { n: 2, v: 0.34, make: () => mix(coins(1, { k: 0.95 }), take(['kenney/ogg_cloth*', 'tiny/*cloth-pouch*'], 0.4, { t: 0.3 })) },
  gold: { n: 4, v: 0.22, gap: 40, make: () => coins(1, { k: 1.1, t: 0.4, z: 0.25 }) },
  error: { v: 0.26, make: () => mix(at([0, 0.11], () => mix(wood(1, { k: 0.6, t: 0.12 }), plate(0.3, { k: 0.5, t: 0.12, hi: 1500 })))) },
  ping: { v: 0.5, wet: 0.3, make: () => even(mix(glock(988, 0.8, 0.8), glock(1319, 1, 0.9).at(0.13), chimes(988, 0.12, 0.9)), 1) },
  learn: { v: 0.34, wet: 0.2, make: () => mix(take(['kenney/ogg_bookflip*'], 0.4, { t: 0.25 }), chimes(784, 0.9, 0.6).at(0.07), sparkle(0.35, 0.5).at(0.07)) },
  chat: { v: 0.2, make: () => mix(vibes(740, 0.12, 0.8), vibes(988, 0.2, 0.8).at(0.08)) },

  // --- news of the match ---------------------------------------------------------------------------------------------------------------------------
  announce: { v: 0.62, wet: 0.5, make: () => mix(suck(0.5, 0.46), boom(0.6, 1.2, { k: 0.8 }).at(0.46), drum(1, 58, 1).at(0.46), brass([73.4, 110], 0.8, 1.3, { bright: 0.9 }).at(0.46)) },
  kill: { v: 0.66, wet: 0.45, make: () => mix(drum(1, 64, 0.9), brass([147, 220], 0.8, 0.45), brass([294, 440], 1, 1.1).at(0.14), drum(0.8, 72, 0.7).at(0.14), coins(0.3).at(0.2)) },
  allydeath: { v: 0.44, wet: 0.6, make: () => mix(toll(196, 1, 2.6), brass([98], 0.5, 1.1, { a: 0.18, bright: 0.6 }), drum(0.6, 48, 1)) },
  enemydeath: { v: 0.4, wet: 0.45, make: () => mix(drum(1, 60, 0.8), brass([220], 0.7, 0.4), brass([330], 0.8, 0.7).at(0.1)) },
  first: { v: 0.85, wet: 0.6, make: () => mix(at([0, 0.13, 0.26, 0.36, 0.44], (i) => drum(0.6 + i * 0.12, 58 + i * 3, 0.6)), brass([147, 220, 294, 349, 440], 1, 1.7, { bright: 1.3 }).at(0.52), boom(0.7, 1.5, { k: 0.8 }).at(0.52), even(cymbal(1.6, 0.8), 0.5).at(0.52)) },
  horn: { v: 0.8, wet: 0.8, make: () => mix(brass([110, 165, 220], 0.8, 2.4, { a: 0.3, bright: 0.8 }), brass([146.8, 220, 293.7], 1, 2.8, { a: 0.1, bright: 1 }).at(2), drum(0.8, 50, 1.4).at(2)) },
  tower: { v: 0.7, wet: 0.5, make: () => mix(drum(1, 56, 1), brass([196, 247, 294, 392], 1, 1.3), drum(0.8, 64, 0.7).at(0.32), drum(0.8, 70, 0.8).at(0.46)) },
  towerlost: { v: 0.7, wet: 0.6, make: () => mix(drum(1, 50, 1.2), brass([147, 196, 233], 1, 1.6, { a: 0.08, bright: 0.8 }), toll(147, 0.5, 2.4)) },
  warning: { v: 0.6, wet: 0.5, make: () => mix(brass([220, 330], 1, 0.45), brass([220, 330], 1, 0.75).at(0.5)) },
};

/** Single calls from a night by a river, without the crickets: where they are in the recording (seconds). */
const NIGHT = [20.2, 35.3, 41.8, 47.5, 60.7, 72.6, 96.2, 114.3];
const night = (i, k) => even(rec('field/australwaves_cc0_ambience_pack_09_night_river_crickets_frogs', NIGHT[i % NIGHT.length] - 0.5, NIGHT[i % NIGHT.length] + 0.7).bp(1520, 2.5).bp(1520, 2).speed(k).fade(0.1, 0.2));

/** Voices of birds and animals for the surroundings. */
export const CALLS = {
  'bird:day': { n: 8, v: 0.13, wet: 0.7, make: () => (rnd() < 0.5 ? take(['forest-bird-sounds/*_birds_*'], 1, { t: 2.6, a: 0.05, z: 0.4, lo: 1700, whole: true, vary: 0.08 }) : take(['bird-chirping-sounds/birdchirping071414', 'ambient-bird-sounds/*'], 1, { t: 1.4, a: 0.02, z: 0.3, lo: 1700, vary: 0.08 })) },
  'bird:owl': { n: 3, v: 0.12, wet: 0.9, make: (i) => night(i, 0.62) },
  'bird:crow': { n: 4, v: 0.12, wet: 0.8, make: () => mix(at(Array.from({ length: 1 + Math.floor(rnd(3)) }, (_, i) => i * 0.42), () => take(['beast2/monster_*', 'beast/misc_*'], 1, { t: 0.35, z: 0.15, lo: 500 }))) },
  'bird:whisper': { n: 4, v: 0.09, wet: 1, make: () => mix(take(['rpg2/*npc_shade*'], 1, { k: 0.9, t: 1.3, a: 0.2, z: 0.6 }), take(['ghost-breath/*'], 0.6, { from: rnd(1), t: 1.6, a: 0.4, z: 0.8, whole: true })) },
  'bird:frog': { n: 4, v: 0.08, wet: 0.5, make: (i) => night(i + 3, 1) },
  'bird:kookaburra': { v: 0.2, wet: 0.55, make: () => rec('laughing-kookaburra/laughing-kookaburra', 32.7, 37.5).hp(270).fade(0.12, 0.4) },
  'bird:rooster': { v: 0.2, wet: 0.5, make: () => rec('medium-rooster-crowing/medium-rooster-crowing', 2.78, 5.2).hp(300).lp(5600).fade(0.06, 0.22) },
};

/** One sound, ready for the game: every variant uses other recordings, or bends them in another way. */
export function effect(name, variant = 0) {
  const r = EFFECTS[name] ?? CALLS[name];
  setup(hash(name) + variant * 7919);
  return level([tame(r.make(variant), r.low ?? 0.5).fade(0, 0.006)], 0.34 * r.v);
}

/** The echo of the battlefield: hills and trees around, open above. Left and right differ, so it is heard as space. */
export function hall() {
  setup(77);
  return space({ time: 1.7, bright: 0.35, first: 14, spread: 0.09, soft: 0.02, seed: 5 });
}
