// Everything one hears from the heroes of shared/originals.js: gestures, missiles and what they do.
import {
  arc, at, boom, brass, bubbles, chain, chimes, clank, clash, clink, coins, crack, crackle, crunch, dark, debris, dirt, draw, drum, flame, fuse, ghostly, glow, gulp, gust, heave, hiss, hush, icy, ignite, leaves, lock, low, mix, plate, rnd, roar,
  rock, rumble, shards, slice, sparkle, splash, spring, squelch, suck, swish, take, thud, thunder, toll, wood,
} from './parts.js';

/** Something made of iron and springs that snaps shut. */
const snap = (g = 1, k = 1) => mix(lock(g, { k }), spring(0.35 * g, { k: 1.2 * k, t: 0.25 }).at(0.012), wood(0.3 * g, { k: 1.4 * k, t: 0.1 }));
/** A rocket that leaves. */
const rocket = (g = 1, t = 0.8) => mix(fuse(g, t), gust(0.8 * g, t, { lo: 500 }), flame(0.5 * g, t * 0.8));
/** Fire without warmth: a breath with voices in it. */
const coldfire = (g = 1, t = 0.8, f = 220) => mix(ghostly(0.8 * g, t), flame(0.5 * g, t, { k: 0.75, hi: 2600 }), glow([f, f * 1.19, f * 1.5], 0.45 * g, t, { a: t * 0.2, voices: 1 }));
/** A mouthful of venom. */
const spit = (g = 1, o = {}) => mix(take(['beast/spit_*', 'wet/slime_*'], g, { t: 0.25, z: 0.1, ...o }), hush(0.3 * g, 0.12, 1400, 6000));
/** A thin blade of silver that sings. */
const silver = (g = 1, t = 0.4, k = 1) => mix(clink(0.5 * g, { k: 1.1 * k, t }), take(['vsco/*triangle6-hit*', 'vcsl/*finger_cymbals*'], 0.35 * g, { k: 0.8 * k, t, z: t * 0.6 }));
/** Riki, after the seeds and the beer. Three of the dry ones out of a long recording: where one begins and how long it is. */
const FARTS = [[8.4, 0.54], [0, 1.43], [13.27, 0.8]];
const fart = (i, g = 1) => take(['gastric-distress/*'], g, { whole: true, from: FARTS[i][0], t: FARTS[i][1] });
/** A beak, a rattle, bones: dry clicks. */
const rattle = (times, g = 1, k = 1) => at(times, () => wood(g * rnd(0.6, 1), { k: k * rnd(1.4, 1.9), t: 0.07, z: 0.04 }));
/** Dried peas in a gourd. */
const shaker = (times, g = 1, k = 1) => at(times, () => take(['vcsl/*lshaker_*', 'vcsl/*shakerdouble_*', 'vcsl/*shaker_slap*'], g * rnd(0.7, 1), { k, t: 0.22, z: 0.12, lo: 400 }));
/** A drum played by hand, as a healer does over the sick. */
const skin = (times, g = 1, k = 1, t = 0.4) => at(times, (i) => take(['vcsl/*frame_drum*_hit*'], g * (i ? rnd(0.65, 0.9) : 1), { k, t, z: t * 0.6 }));
/** Good spirits: two quick drums and a cheer from the chest. */
const cheer = (g = 1) => mix(drum(0.8 * g, 74, 0.35), drum(0.9 * g, 78, 0.4).at(0.13), roar(0.4 * g, 'big', { k: 1.15, t: 0.4 }).at(0.05));

export const ORIGINAL_SOUNDS = {
  // --- the great cat that Luna rides, when it goes down --------------------------------------------------------------------
  'die:cat': { n: 2, v: 0.4, wet: 0.35, reach: 1.3, make: () => roar(1, 'bear', { k: 1.35, t: 0.9 }) },
  // --- the gesture before the spell -------------------------------------------------------------------------------------
  'cast:buried_pot': { v: 0.26, make: () => mix(snap(0.8), snap(0.5, 1.3).at(0.1), dirt(0.8, { k: 0.9 }).at(0.02)) },
  'cast:sticky_stew': { v: 0.34, wet: 0.25, make: () => mix(squelch(1, { k: 0.85 }).at(0.06), heave(0.7, { t: 0.36 }), fuse(0.25, 0.36)) },
  'cast:boil_over': { v: 0.5, wet: 0.4, reach: 1.5, make: () => mix(fuse(0.8, 0.5), rocket(0.8, 0.35).at(0.18)) },
  'cast:dinner_is_served': { v: 0.6, wet: 0.5, reach: 2.2, make: () => mix(at([0, 0.13, 0.26, 0.39], (i) => lock(0.7, { k: i % 2 ? 0.9 : 1.1, t: 0.08 })), take(['vcsl/*hand_bells_nepalese*'], 0.6, { k: 1.3, t: 0.7, z: 0.5 }).at(0.42), wood(1, { k: 0.6 }).at(0.42), fuse(0.5, 0.6).at(0.2)) },
  'cast:spore_ring': { v: 0.3, wet: 0.35, make: () => mix(hush(0.9, 0.3, 500, 2600), glow([330, 494, 659], 0.5, 0.6), leaves(0.5, 0.3)) },
  'cast:dormancy': { v: 0.36, wet: 0.5, make: () => mix(coldfire(1, 1.1, 196), dark(0.4, 0.9, { down: true })) },
  'cast:back_to_the_soil': { v: 0.55, wet: 0.6, reach: 1.6, make: () => mix(toll(147, 0.9, 1.6), dark(0.8, 0.9, { down: true }), draw(0.6, { k: 0.85, t: 0.45 }).at(0.05)) },
  'cast:firecracker': { v: 0.36, wet: 0.3, make: () => mix(flame(1, 0.4), gust(0.5, 0.35), take(['bang/fw_*'], 0.35, { k: 1.2, t: 0.5 }), sparkle(0.2, 0.5)) },
  'cast:treacle': { v: 0.32, make: () => mix(take(['tiny/*vial-glass*', 'things/sfx_vials-glass-rattle*'], 0.7, { t: 0.2 }), fuse(0.4, 0.35).at(0.04), heave(0.6, { t: 0.3 })) },
  'cast:pep_pie': { v: 0.4, wet: 0.35, make: () => mix(cheer(1), gust(0.4, 0.3)) },
  'cast:skipping_spark': { n: 2, v: 0.26, make: () => mix(arc(1, 0.24), swish(0.4, { k: 1.4, t: 0.2 })) },
  'cast:sky_needle': { v: 0.34, wet: 0.35, make: () => mix(arc(0.9, 0.3, { k: 1.15 }), suck(0.5, 0.25), low(0.5, 90, 50, 0.3)) },
  'cast:whole_sky': { v: 0.7, wet: 0.7, reach: 3, make: () => mix(thunder(1, 1.6), arc(0.8, 0.9), brass([110, 165], 0.5, 1.2, { a: 0.2 })) },
  'cast:hot_wax': { v: 0.36, wet: 0.45, make: () => mix(coldfire(1, 0.5, 196), crackle(0.4, 0.4)) },
  'cast:brine_jet': { v: 0.38, wet: 0.3, make: () => mix(roar(0.8, 'big', { k: 0.85, t: 0.35 }), splash(1, { t: 0.5 }).at(0.08), bubbles(0.5, 0.3)) },
  'cast:claw_sweep': { v: 0.36, make: () => mix(chain(0.8, 0.3), heave(1, { t: 0.4 }).at(0.05), roar(0.4, 'big', { t: 0.3 })) },
  'cast:undertow': { v: 0.66, wet: 0.6, reach: 2.2, make: () => mix(brass([87, 131], 0.9, 1.1, { a: 0.12, bright: 0.8 }), gust(0.8, 1.1, { lo: 120, hi: 1800 }), bubbles(0.5, 1, { k: 0.7 })) },
  'cast:ink_cloud': { n: 3, v: 0.5, wet: 0.12, make: (i) => fart(i) },
  'cast:tongue_snatch': { v: 0.3, make: () => mix(draw(0.8, { k: 1.3, t: 0.3 }), swish(0.7, { k: 1.2, t: 0.2 }).at(0.1)) },
  'cast:poison_darts': { v: 0.26, make: () => mix(bubbles(0.8, 0.5, { k: 1.2 }), hiss(0.6, 0.35)) },
  'cast:nettle_patch': { v: 0.42, wet: 0.35, reach: 1.2, make: () => mix(spit(1), bubbles(0.8, 0.8).at(0.15), hiss(0.5, 0.5), leaves(0.4, 0.5).at(0.1)) },
  'cast:deep_thorn': { v: 0.44, wet: 0.35, make: () => mix(hiss(1, 0.5), dark(0.6, 0.4, { k: 1.1 }), rattle([0.05, 0.12, 0.17, 0.25, 0.3, 0.36], 0.5)) },
  'cast:ground_pound': { v: 0.36, make: () => mix(roar(1, 'bear', { t: 0.4 }), heave(0.7, { t: 0.35 })) },
  'cast:frenzy': { v: 0.46, wet: 0.35, reach: 1.2, make: () => mix(roar(1, 'bear', { k: 1.15, t: 0.5 }), at([0.1, 0.22, 0.34], () => swish(0.6, { k: 1.4, t: 0.14 }))) },
  'cast:too_angry': { v: 0.74, wet: 0.5, reach: 1.8, make: () => mix(roar(1, 'bear', { k: 0.85, t: 1.2 }), roar(0.5, 'huge', { t: 0.9 }).at(0.15), drum(0.8, 60, 0.8)) },
  'cast:lucent_beam': { v: 0.32, wet: 0.5, make: () => mix(chimes(880, 0.9, 0.5), sparkle(0.5, 0.5, { k: 1.2 }), gust(0.3, 0.35, { lo: 1200 })) },
  'cast:paralyzing_cask': { v: 0.36, wet: 0.25, make: () => mix(heave(0.8, { k: 0.85, t: 0.42 }), wood(0.8, { k: 0.7 }), rattle([0.03, 0.09, 0.14, 0.22, 0.28], 0.7, 0.75), shaker([0, 0.1], 0.5)) },
  'cast:voodoo_restoration': { v: 0.36, wet: 0.4, make: () => mix(shaker([0, 0.13, 0.2, 0.33, 0.46], 0.9), skin([0, 0.2, 0.46], 0.7, 1.2), glow([294, 370, 440], 0.5, 1, { a: 0.15 }), bubbles(0.35, 0.8)) },
  'cast:maledict': { v: 0.44, wet: 0.5, make: () => mix(ghostly(0.9, 0.8), dark(0.7, 0.8, { down: true }), skin([0], 0.8, 0.8), rattle([0.02, 0.1, 0.17, 0.21, 0.3], 0.5)) },
  'cast:death_ward': { v: 0.7, wet: 0.55, reach: 2.2, make: () => mix(skin([0, 0.2, 0.38, 0.54, 0.68, 0.8, 0.9], 1, 1.15, 0.17), skin([1], 1.3, 0.9), shaker([0, 0.1, 0.2, 0.29, 0.38, 0.46, 0.54, 0.61, 0.68, 0.74, 0.8, 0.85, 0.9, 1], 0.6), roar(0.3, 'big', { t: 0.4 }), coldfire(0.35, 1.7, 196).at(0.1)) },
  'cast:dual_breath': { v: 0.42, wet: 0.35, reach: 1.3, make: () => mix(roar(0.9, 'huge', { k: 1.3, t: 0.5 }), roar(0.6, 'bear', { k: 1.15, t: 0.4 }).at(0.12), suck(0.4, 0.2)) },
  'cast:ice_path': { v: 0.6, wet: 0.5, reach: 1.7, make: () => mix(roar(0.5, 'huge', { k: 1.35, t: 0.5 }), Array.from({ length: 7 }, (_, i) => icy(0.6 + i * 0.07, { k: 0.8 + i * 0.05, t: 0.5 }).at(i * 0.075 + rnd(0.03))), gust(0.6, 0.9, { lo: 700 }), low(0.5, 90, 50, 0.4)) },
  'cast:liquid_fire': { v: 0.32, make: () => mix(roar(0.7, 'bear', { k: 1.2, t: 0.3 }), flame(0.9, 0.45), gulp(0.5, { k: 0.8 })) },
  'cast:macropyre': { v: 0.85, wet: 0.55, reach: 2.6, make: () => mix(roar(1, 'huge', { t: 1.1 }), ignite(0.7, 0.8).at(0.1), flame(1, 2.2, { k: 0.7 }).at(0.1), flame(0.6, 2, { k: 0.9 }).at(0.5), crackle(0.4, 2.4).at(0.2), rumble(0.6, 1.6), low(0.8, 90, 40, 0.6).at(0.1)) },
  'cast:curtain_call': { v: 0.6, wet: 0.7, reach: 1.8, make: () => mix(glow([147, 220, 294, 440], 1, 1.6, { a: 0.3, voices: 1 }), dark(0.6, 1.2, { down: true }), gust(0.4, 1)) },

  // --- missiles ---------------------------------------------------------------------------------------------------------------
  'shot:bomb': { n: 3, v: 0.24, make: () => mix(heave(0.8, { t: 0.3 }), fuse(0.6, 0.35)) },
  'shot:plague': { n: 3, v: 0.22, make: () => mix(ghostly(0.7, 0.3), hush(0.7, 0.18, 500, 2200)) },
  'shot:spark': { n: 4, v: 0.25, make: () => mix(arc(1, 0.16, { k: 1.1 }), swish(0.25, { k: 1.6, t: 0.12 })) },
  'shot:venom': { n: 4, v: 0.25, make: () => mix(spit(1, { k: 1.1 }), hiss(0.35, 0.14)) },
  'shot:toxin': { n: 4, v: 0.28, make: () => mix(spit(1), bubbles(0.45, 0.24, { k: 1.3 })) },
  'shot:glaive': { n: 4, v: 0.2, make: () => mix(silver(0.7, 0.4), swish(0.8, { k: 1.25, t: 0.25 })) },
  'shot:fireball': { n: 2, v: 0.46, reach: 1.2, make: () => mix(flame(1, 0.8), gust(0.4, 0.6), crackle(0.3, 0.6)) },
  'shot:flask': { v: 0.32, make: () => mix(heave(1, { t: 0.45 }).flutter(0.5, 14), fuse(0.35, 0.45)) },
  'shot:ghostfire': { n: 2, v: 0.4, wet: 0.3, make: () => coldfire(1, 0.55, rnd(230, 260)) },
  'shot:brine': { n: 2, v: 0.44, make: () => mix(splash(1, { t: 0.5 }), gust(0.6, 0.45, { lo: 400, hi: 3500 })) },
  'shot:viper': { v: 0.5, wet: 0.35, reach: 1.3, make: () => mix(hiss(1, 0.5), spit(1), dark(0.5, 0.4, { down: true })) },
  'shot:spirit': { n: 3, v: 0.22, make: () => mix(ghostly(0.8, 0.32), shaker([0], 0.6, 1.1), swish(0.3, { k: 1.3, t: 0.18 })) },
  'shot:cask': { n: 3, v: 0.3, make: () => mix(heave(0.7, { t: 0.32 }).flutter(0.5, 13), wood(0.6, { k: 0.8 }), rattle([0.04, 0.11, 0.17], 0.6, 0.75)) },
  'shot:wardshot': { n: 5, v: 0.24, make: () => mix(coldfire(0.8, 0.22, rnd(280, 330)), swish(0.6, { k: 1.5, t: 0.14 }), wood(0.4, { k: 1.5, t: 0.08 })) },
  'shot:twinbreath': { n: 4, v: 0.25, make: () => mix(roar(0.35, 'bear', { k: 1.4, t: 0.18 }), flame(0.8, 0.35, { k: 1.15 }), icy(0.45, { k: 1.3, t: 0.3 }), gust(0.3, 0.3, { lo: 500 })) },
  'shot:liquidfire': { n: 2, v: 0.34, make: () => mix(flame(1, 0.5), gulp(0.6, { k: 0.85, t: 0.25 }), bubbles(0.4, 0.4, { k: 0.8 })) },
  'line:icebreath': { v: 0.5, wet: 0.4, reach: 1.4, make: () => mix(flame(0.8, 0.9, { k: 1.25, lo: 700 }), gust(0.35, 0.95), icy(0.9, { k: 1.1, t: 0.8 }), icy(0.7, { k: 0.9, t: 0.7 }).at(0.2), sparkle(0.2, 0.8, { k: 1.2 })) },
  'line:firebreath': { v: 0.56, wet: 0.35, reach: 1.4, make: () => mix(flame(1, 1, { k: 0.85 }), ignite(0.5, 0.5), flame(0.5, 0.8, { k: 1.1 }).at(0.08), crackle(0.35, 0.8), low(0.6, 100, 48, 0.35)) },
  'wpn:spirit': { n: 3, v: 0.26, make: () => mix(thud(0.6, { t: 0.16 }), ghostly(0.5, 0.25), shaker([0], 0.4, 1.2), hush(0.4, 0.12, 700, 4000)) },
  'wpn:wardshot': { n: 4, v: 0.3, make: () => mix(slice(0.7, { k: 1.2 }), thud(0.7, { t: 0.16 }), coldfire(0.6, 0.25, 260), low(0.4, 160, 70, 0.1)) },
  'wpn:twinbreath': { n: 4, v: 0.3, make: () => mix(flame(0.8, 0.32, { k: 1.2 }), icy(0.6, { k: 1.3, t: 0.3 }), crackle(0.3, 0.25), low(0.5, 130, 60, 0.12)) },
  'wpn:glaive': { n: 5, v: 0.3, make: () => mix(silver(0.7, 0.35), slice(0.7, { k: 1.1 }), thud(0.4, { t: 0.15 }), low(0.3, 170, 70, 0.08)) },
  'wpn:plague': { n: 3, v: 0.24, make: () => mix(ghostly(0.6, 0.25), thud(0.6, { t: 0.15 }), hush(0.6, 0.12, 400, 2200)) },
  'wpn:venom': { n: 4, v: 0.26, make: () => mix(squelch(1, { k: 1.1, t: 0.2 }), hiss(0.3, 0.16), thud(0.3, { k: 1.3, t: 0.12 })) },
  'wpn:bomb': { n: 3, v: 0.4, reach: 1.2, make: () => mix(boom(1, 0.45, { k: 1.25 }), crackle(0.25, 0.3)) },

  // --- what happens then --------------------------------------------------------------------------------------------------------
  leap: { n: 2, v: 0.3, make: () => mix(heave(1, { k: 0.9, t: 0.4 }), dirt(0.5), low(0.5, 130, 60, 0.1)) },
  dig: { n: 3, v: 0.3, make: () => mix(dirt(1), dirt(0.8).at(0.09), rock(0.4, { t: 0.2 }), snap(0.45, 0.9).at(0.14)) },
  fuse: { v: 0.42, reach: 1.3, make: () => mix(fuse(1, 0.9, { z: 0.05 }), hush(0.4, 0.9, 2600).flutter(0.6, 30)) },
  mineblast: { n: 3, v: 0.8, wet: 0.5, reach: 2, make: () => mix(boom(1, 1), plate(0.4, { k: 0.8 }), debris(0.7, 0.9), crackle(0.25, 0.7)) },
  bigblast: { v: 1, wet: 0.65, reach: 3, make: () => mix(boom(1, 2, { k: 0.65 }), boom(0.6, 1).at(0.12), flame(0.6, 1.4, { k: 0.8 }), debris(0.8, 1.8, 0.9), rumble(0.5, 1.8)) },
  splat: { n: 3, v: 0.46, wet: 0.2, make: () => mix(squelch(1, { k: 0.75, t: 0.6 }), splash(0.4, { k: 0.8, t: 0.4 }), bubbles(0.4, 0.6).at(0.1), low(0.7, 130, 50, 0.16)) },
  blastoff: { v: 0.62, wet: 0.4, reach: 1.6, make: () => mix(rocket(1, 0.9), boom(0.7, 0.6, { k: 1.1 })) },
  pulse: { n: 2, v: 0.46, wet: 0.4, reach: 1.2, make: () => mix(gust(0.9, 0.55, { hi: 3500 }), glow([196, 294, 349, 587], 0.7, 1, { a: 0.04 }), leaves(0.5, 0.5), dark(0.3, 0.6, { down: true })) },
  shroud: { v: 0.42, wet: 0.5, make: () => mix(coldfire(0.8, 1.3, 220), glow([196, 294, 392], 0.5, 1.6, { a: 0.25, voices: 1 })) },
  reaper: { v: 0.52, wet: 0.5, reach: 1.3, make: () => mix(chain(0.7, 0.6), dark(0.9, 1.3, { k: 0.8 }), ghostly(0.6, 1.2), draw(0.7, { k: 0.85, t: 0.45 }).at(1)) },
  reap: { v: 0.8, wet: 0.6, reach: 1.8, make: () => mix(heave(0.8, { k: 0.8, t: 0.25 }), slice(1, { k: 0.7 }).at(0.08), clash(0.6, { k: 0.75, t: 0.6 }).at(0.1), boom(0.6, 1.1).at(0.1), toll(110, 0.7, 2).at(0.1)) },
  firehit: { n: 2, v: 0.62, wet: 0.35, reach: 1.5, make: () => mix(boom(0.9, 0.6, { k: 1.1 }), ignite(0.6, 0.5), flame(1, 0.8), crackle(0.5, 0.7), take(['bang/fw_*'], 0.3, { t: 0.6 }).at(0.06)) },
  ignite: { n: 2, v: 0.52, wet: 0.3, make: () => mix(shards(0.8, { t: 0.4 }), squelch(0.5).at(0.03), ignite(1, 1).at(0.06), crackle(0.4, 0.8).at(0.1)) },
  bloodlust: { n: 2, v: 0.44, wet: 0.3, make: () => mix(roar(1, 'big', { k: 1.1, t: 0.5 }), drum(0.8, 86, 0.5), gust(0.5, 0.4), chimes(784, 0.25, 0.5).at(0.08)) },
  dice: { v: 0.6, wet: 0.35, reach: 1.2, make: () => mix(take(['things/sfx_dice-two-roll*'], 1, { t: 0.55, whole: true }), chimes(784, 0.7, 0.9).at(0.42), chimes(1175, 0.5, 0.9).at(0.54), coins(0.4, { t: 0.5 }).at(0.42)) },
  spark: { n: 4, v: 0.4, wet: 0.3, make: () => mix(arc(1, 0.22), low(0.4, 160, 70, 0.07), thud(0.3, { t: 0.12 })) },
  needle: { n: 2, v: 0.66, wet: 0.5, reach: 1.6, make: () => mix(arc(1, 0.5), boom(0.8, 0.9), shards(0.2, { k: 1.4, t: 0.2 })) },
  thunder: { n: 2, v: 0.9, wet: 0.65, reach: 2.6, make: () => mix(arc(0.6, 0.3), boom(0.6, 1.2, { k: 0.8 }), thunder(1, 2.4)) },
  skycall: { v: 0.85, wet: 0.7, reach: 3, make: () => mix(thunder(1, 2.6), thunder(0.6, 2).at(0.5), arc(0.6, 0.6), boom(0.6, 1.5, { k: 0.7 })) },
  ghosthit: { n: 2, v: 0.52, wet: 0.4, make: () => mix(coldfire(1, 0.7, 175), thud(0.6), hush(0.5, 0.2, 500, 5000)) },
  flare: { n: 2, v: 0.54, wet: 0.35, make: () => mix(slice(0.8, { k: 0.85 }), clash(0.5, { k: 0.85, t: 0.5 }), coldfire(0.8, 0.6, 294), thud(0.6), low(0.5, 150, 50, 0.15)) },
  relight: { v: 0.6, wet: 0.6, reach: 1.8, make: () => mix(suck(0.5, 0.4), glow([147, 175, 220, 349], 1, 2.8, { a: 2, voices: 1 }), ghostly(0.4, 2.2).at(0.4), flame(0.4, 0.9, { k: 0.8 }).at(2.1), toll(98, 0.5, 2.4)) },
  splash: { n: 3, v: 0.5, wet: 0.25, make: () => mix(splash(1, { k: 0.75 }), splash(0.6).at(0.06), bubbles(0.2, 0.5).at(0.2), low(0.6, 120, 50, 0.16)) },
  rattle: { n: 2, v: 0.5, wet: 0.25, make: () => mix(chain(0.9, 0.4), splash(0.6, { t: 0.4 }), rattle([0, 0.06, 0.11, 0.19], 0.4, 0.8)) },
  sweep: { n: 2, v: 0.54, wet: 0.25, make: () => mix(heave(1, { k: 0.7, t: 0.45 }), clank(0.5, { k: 0.8, t: 0.4 }).at(0.1), chain(0.5, 0.3), splash(0.4, { t: 0.4 }).at(0.08)) },
  tide: { v: 0.95, wet: 0.6, reach: 2.6, make: () => mix(gust(0.8, 0.8, { lo: 100, hi: 2500 }), take(['vcsl/*oceandrum_sus*'], 0.7, { t: 1.6, a: 0.3, z: 0.8, whole: true }), splash(1, { k: 0.6, t: 1.2, z: 0.8 }).at(0.42), splash(0.7, { k: 0.8, t: 1 }).at(0.5), boom(0.8, 1.2, { k: 0.65 }).at(0.42)) },
  tongue: { n: 2, v: 0.5, make: () => mix(swish(0.9, { k: 1.3, t: 0.22 }), slice(1, { k: 1.1 }).at(0.1), squelch(0.45, { k: 1.2, t: 0.25 }).at(0.12), thud(0.5, { t: 0.15 }).at(0.12)) },
  stab: { n: 3, v: 0.5, wet: 0.2, make: () => mix(slice(1, { k: 1.1 }), clink(0.35, { t: 0.2 }), crunch(0.4, { k: 1.2 }), thud(0.6), squelch(0.4).at(0.02)) },
  fade: { n: 2, v: 0.24, wet: 0.35, make: () => mix(sparkle(0.7, 0.5, { k: 1.2 }), hush(0.6, 0.4, 700, 5000)) },
  viperhit: { v: 0.62, wet: 0.35, reach: 1.2, make: () => mix(thud(1, { k: 0.85 }), crunch(0.6), squelch(1).at(0.03), hiss(0.6, 0.4).at(0.05), dark(0.4, 0.4, { down: true }), low(0.7, 180, 50, 0.2)) },
  eclipse: { v: 0.6, wet: 0.7, reach: 2, make: () => mix(glow([294, 370, 440, 587], 1, 1.8, { a: 0.25, voices: 1 }), sparkle(0.5, 1.2).at(0.15), dark(0.4, 1), low(0.4, 90, 40, 0.5)) },
  cask: { n: 3, v: 0.5, wet: 0.25, reach: 1.2, make: () => mix(wood(1, { k: 0.75 }), crack(0.7, { k: 0.8 }), thud(0.8), rattle([0.03, 0.08, 0.16, 0.22], 0.6), hush(0.35, 0.3, 500, 3000).at(0.03), low(0.8, 150, 48, 0.18)) },
  maledict: { v: 0.5, wet: 0.5, reach: 1.3, make: () => mix(at(Array.from({ length: 9 }, (_, i) => 0.14 + i * 0.022), () => clink(rnd(0.4, 0.8), { k: 1.5, t: 0.16 })), dark(0.35, 0.9, { down: true }), ghostly(0.8, 1.1).at(0.05), skin([0.14], 0.8, 0.75), toll(147, 0.6, 1.6).at(0.14)) },
  curse: { n: 2, v: 0.5, wet: 0.35, reach: 1.2, make: () => mix(at([0, 0.03, 0.07], () => clink(0.4, { k: 1.4, t: 0.18 })), thud(0.9, { k: 0.8 }).at(0.08), crunch(0.4).at(0.09), dark(0.35, 0.6, { down: true, k: 1.2 }), ghostly(0.7, 0.6), low(0.6, 140, 50, 0.2).at(0.08)) },
  deathward: { v: 0.8, wet: 0.5, reach: 2, make: () => mix(dirt(0.8, { k: 0.75 }), crack(0.8, { k: 0.65, t: 0.7 }), wood(0.9, { k: 0.55 }).at(0.1), debris(0.5, 0.8), boom(0.5, 0.9), coldfire(1, 1.4, 147).at(0.08), skin([0.1], 1, 0.7)) },
  icehit: { n: 3, v: 0.46, wet: 0.35, make: () => mix(icy(1, { t: 0.6 }), shards(0.4, { k: 1.2, t: 0.3 }), thud(0.5, { t: 0.18 }), low(0.7, 140, 52, 0.2)) },
  icebreak: { n: 2, v: 0.46, wet: 0.4, reach: 1.5, make: () => mix(at([0, 0.05, 0.11, 0.16, 0.24, 0.31], (i) => shards(0.9 - i * 0.1, { k: rnd(0.8, 1.2), t: 0.5 })), icy(0.7, { k: 0.8 }), debris(0.3, 0.7, 1.3)) },
  liquidfire: { n: 2, v: 0.56, wet: 0.35, reach: 1.3, make: () => mix(ignite(0.8, 0.7), squelch(0.7, { k: 0.8 }), splash(0.4, { k: 0.8, t: 0.4 }), flame(0.9, 1), crackle(0.4, 0.9), low(0.7, 130, 50, 0.2)) },
  moonbeam: { n: 3, v: 0.5, wet: 0.5, reach: 1.3, make: () => mix(swish(0.4, { k: 1.4, t: 0.16 }), chimes(rnd(500, 620), 0.9, 0.7).at(0.02), sparkle(0.5, 0.6).at(0.02), thud(0.4, { k: 0.8, t: 0.2 }).at(0.02), low(0.7, 140, 50, 0.2).at(0.02)) },
};
