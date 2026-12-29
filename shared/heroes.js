// Hero and ability data. Pure data: the server implements the behaviour (server/sim/skills.js),
// the browser uses the same numbers for tooltips, range indicators and icons.
//
// This file has the first twelve heroes, the twelve that came later are in originals.js.
//
// Per-level values are arrays, e.g. cd: [18, 16, 14, 12]. In descriptions, {key} is replaced by the
// value of that key (looked up on the ability itself, then in `v`).
//
// target: none      - cast immediately around the caster
//         unit      - needs a unit (`on`: 'enemy' | 'ally' | 'any')
//         point     - ground targeted area (uses `radius`)
//         dir       - skill-shot in a direction (uses `range` and `width`; `widen`: how wide it is at the end)
//         passive | toggle
//         autocast  - an attack uses it whenever it is ready; the key only switches that on and off
//
// charges, restore: the ability is stored up `charges` times and gets one back every `restore` seconds; `cd` is
//                   then only the pause between two casts
// noTurn:           the caster does not have to face the target
import { ORIGINAL_ABILITIES, ORIGINAL_HEROES } from './originals.js';

export const ABILITIES = {
  // --- Axe ----------------------------------------------------------------------------------
  warlords_taunt: {
    name: "Berserker's Call", icon: 'shouting', color: '#c8452f', target: 'none', castPoint: 0.3,
    cd: [18, 16, 14, 12], mana: [90, 100, 110, 120], radius: 315,
    v: { duration: [2.1, 2.4, 2.7, 3.0], armor: [12, 13, 14, 15] },
    desc: 'Forces every enemy within {radius} to attack Axe for {duration}s, while he gains +{armor} armor. Pierces spell immunity.',
  },
  blood_hunger: {
    name: 'Battle Hunger', icon: 'bleeding-wound', color: '#a3202c', target: 'unit', on: 'enemy', castPoint: 0.3, dmg: 'magic',
    cd: [20, 15, 10, 5], mana: [50, 60, 70, 80], range: [600, 700, 800, 900],
    v: { dps: [13, 18, 23, 28], slow: [10, 13, 16, 19], duration: 12 },
    desc: 'Curses an enemy, dealing {dps} damage per second and slowing it by {slow}% for {duration}s.',
  },
  whirling_axe: {
    name: 'Counter Helix', icon: 'spinning-blades', color: '#c97a2b', target: 'passive', dmg: 'physical', radius: 280,
    v: { attacks: [7, 6, 5, 4], damage: [100, 120, 140, 160] },
    desc: 'After being attacked {attacks} times, Axe spins and deals {damage} damage to all nearby enemies.',
  },
  headsman: {
    name: 'Culling Blade', icon: 'guillotine', color: '#e0342f', target: 'unit', on: 'enemy', ult: true, castPoint: 0.3, dmg: 'magic', pierce: true,
    cd: [80, 75, 70], mana: [100, 125, 150], range: 175,
    v: { threshold: [275, 375, 475], damage: [150, 250, 350], haste: 25 },
    desc: 'Instantly executes an enemy hero below {threshold} health; otherwise deals {damage} damage. An execution resets the cooldown and hastes nearby allies by {haste}% for 6s.',
  },

  // --- Pudge --------------------------------------------------------------------------------
  chain_hook: {
    name: 'Meat Hook', icon: 'meat-hook', color: '#8a5a3c', target: 'dir', castPoint: 0.3, dmg: 'pure', pierce: true,
    cd: [18, 16, 14, 12], mana: 120, range: 1300, width: 100, speed: 1600,
    v: { damage: [150, 220, 290, 360] },
    desc: 'Launches a hook that drags the first unit it hits back to Pudge. Enemies take {damage} pure damage.',
  },
  rot_cloud: {
    name: 'Rot', icon: 'poison-gas', color: '#6f8f2f', target: 'toggle', dmg: 'magic', radius: 250,
    cd: 0.5, mana: 0,
    v: { dps: [30, 60, 90, 120], slow: [14, 20, 26, 32] },
    desc: 'Toggle: surrounds Pudge with toxic gas that deals {dps} damage per second and slows enemies by {slow}%. Pudge is hurt by it too (it cannot kill him).',
  },
  thick_hide: {
    name: 'Flesh Heap', icon: 'muscle-up', color: '#a4574a', target: 'passive', radius: 900,
    v: { mr: [8, 12, 16, 20], str: [1.4, 1.8, 2.2, 2.6] },
    desc: '+{mr}% magic resistance. Permanently gains {str} strength for every enemy hero that dies nearby or by his hand.',
  },
  devour: {
    name: 'Dismember', icon: 'gluttonous-smile', color: '#b3262a', target: 'unit', on: 'enemy', ult: true, channel: 3, castPoint: 0.3, dmg: 'magic', pierce: true,
    cd: [30, 25, 20], mana: [100, 130, 170], range: 175,
    v: { dps: [80, 115, 150], strMul: [0.4, 0.6, 0.8] },
    desc: 'Channel: chews on an enemy for up to 3s, disabling it. Deals {dps} damage per second plus {strMul} per point of strength, and heals Pudge for the same amount.',
  },

  // --- Sven ---------------------------------------------------------------------------------
  storm_hammer: {
    name: 'Storm Hammer', icon: 'thor-hammer', color: '#3f7fd6', target: 'unit', on: 'enemy', castPoint: 0.3, dmg: 'magic',
    cd: [21, 19, 17, 15], mana: 110, range: 600, radius: 255, speed: 1000,
    v: { damage: [80, 150, 220, 290], stun: [1, 1.25, 1.5, 1.75] },
    desc: 'Hurls a magical gauntlet that deals {damage} damage and stuns all enemies around the target for {stun}s.',
  },
  great_cleave: {
    name: 'Great Cleave', icon: 'sword-slice', color: '#d6b13f', target: 'passive', dmg: 'physical', radius: 340,
    v: { cleave: [38, 48, 58, 68] },
    desc: "Sven's attacks hit all enemies in front of him for {cleave}% of his attack damage.",
  },
  war_cry: {
    name: 'Warcry', icon: 'rally-the-troops', color: '#d69a3f', target: 'none', castPoint: 0,
    cd: [36, 32, 28, 24], mana: 45, radius: 700,
    v: { armor: [5, 8, 11, 14], ms: [6, 9, 12, 15], duration: 8 },
    desc: 'Allied heroes nearby gain +{armor} armor and +{ms}% movement speed for {duration}s.',
  },
  gods_might: {
    name: "God's Strength", icon: 'biceps', color: '#e2483a', target: 'none', ult: true, castPoint: 0.3,
    cd: [110, 105, 100], mana: [100, 125, 150],
    v: { dmgPct: [90, 120, 150], duration: 30 },
    desc: "Sven's base damage is increased by {dmgPct}% for {duration}s.",
  },

  // --- Earthshaker --------------------------------------------------------------------------
  fissure: {
    name: 'Fissure', icon: 'earth-crack', color: '#9a6a3a', target: 'dir', castPoint: 0.55, dmg: 'magic',
    cd: [18, 17, 16, 15], mana: [115, 120, 125, 130], range: 1500, width: 220,
    v: { damage: [110, 180, 250, 320], stun: [1, 1.2, 1.4, 1.6], wall: [6.5, 7, 7.5, 8] },
    desc: 'Splits the earth, dealing {damage} damage and stunning for {stun}s. The ridge blocks all movement for {wall}s.',
  },
  titan_grip: {
    name: 'Enchant Totem', icon: 'stone-crafting', color: '#c98f45', target: 'none', castPoint: 0.45,
    cd: 5, mana: [45, 55, 65, 75],
    v: { dmgPct: [100, 200, 300, 400], bonusRange: 100, duration: 14 },
    desc: "Empowers the next attack with +{dmgPct}% base damage and extra reach.",
  },
  aftershock: {
    name: 'Aftershock', icon: 'quake-stomp', color: '#b8803a', target: 'passive', dmg: 'magic', radius: 350,
    v: { damage: [75, 100, 125, 150], stun: [1, 1.15, 1.3, 1.45] },
    desc: 'Every spell Earthshaker casts shakes the ground around him, dealing {damage} damage and stunning for {stun}s.',
  },
  echo_slam: {
    name: 'Echo Slam', icon: 'cracked-disc', color: '#e08a35', target: 'none', ult: true, castPoint: 0.05, dmg: 'magic',
    cd: [125, 115, 105], mana: [150, 200, 250], radius: 650,
    v: { damage: [120, 170, 220], echo: [70, 95, 120] },
    desc: 'Deals {damage} damage to all enemies nearby, plus {echo} for every other enemy caught in it (doubled for heroes).',
  },

  // --- Juggernaut ---------------------------------------------------------------------------
  blade_storm: {
    name: 'Blade Fury', icon: 'spinning-sword', color: '#e07a2f', target: 'none', castPoint: 0, dmg: 'magic',
    cd: [30, 26, 22, 18], mana: 110, radius: 260,
    v: { dps: [85, 120, 155, 190], duration: 5 },
    desc: 'Juggernaut spins for {duration}s, becoming spell immune and dealing {dps} damage per second around him. He cannot attack meanwhile.',
  },
  healing_totem: {
    name: 'Healing Ward', icon: 'totem', color: '#4bb06a', target: 'none', castPoint: 0.25,
    cd: 60, mana: 110, radius: 400,
    v: { heal: [2, 3, 4, 5], duration: [18, 20, 22, 24] },
    desc: 'Summons a totem that follows Juggernaut and heals nearby allies for {heal}% of their maximum health per second. Lasts {duration}s; enemies can destroy it.',
  },
  blade_dance: {
    name: 'Blade Dance', icon: 'dervish-swords', color: '#d9a13b', target: 'passive',
    v: { chance: 35, crit: [140, 160, 180, 200] },
    desc: 'Attacks have a {chance}% chance to deal {crit}% damage.',
  },
  omnislash: {
    name: 'Omnislash', icon: 'sword-array', color: '#e04a2f', target: 'unit', on: 'enemy', ult: true, castPoint: 0.3, dmg: 'physical', pierce: true,
    cd: [120, 115, 110], mana: [200, 275, 350], range: 450, radius: 425,
    v: { slashes: [8, 10, 12], bonus: [30, 40, 50] },
    desc: 'Leaps between nearby enemies, striking {slashes} times with +{bonus} bonus damage per strike. Juggernaut is invulnerable during the assault.',
  },

  // --- Sniper -------------------------------------------------------------------------------
  grapeshot: {
    name: 'Shrapnel', icon: 'bullets', color: '#c77f2d', target: 'point', castPoint: 0.1, noTurn: true, dmg: 'magic',
    charges: 3, restore: 42, cd: 0.5, mana: 75, range: 1800, radius: [400, 425, 450, 475],
    v: { dps: [18, 29, 40, 51], slow: [10, 15, 20, 25], duration: 10 },
    desc: 'Showers an area with shrapnel at once: for {duration}s it deals {dps} damage per second and slows by {slow}%. Reveals the area. Two clouds on the same spot do not add up.',
  },
  headshot: {
    name: 'Headshot', icon: 'headshot', color: '#b5493a', target: 'passive', dmg: 'physical',
    v: { chance: 40, damage: [15, 28, 41, 54], slow: 75, duration: [0.2, 0.3, 0.4, 0.5] },
    desc: '{chance}% chance on attack to deal {damage} extra damage and slow the target by {slow}% for {duration}s.',
  },
  eagle_eye: {
    name: 'Take Aim', icon: 'eagle-head', color: '#5d8fc9', target: 'passive',
    v: { range: [60, 115, 170, 225] },
    desc: 'Increases attack range by {range}.',
  },
  assassinate: {
    name: 'Assassinate', icon: 'crosshair', color: '#d9342f', target: 'unit', on: 'enemy', ult: true, castPoint: 1.8, dmg: 'magic',
    cd: [20, 15, 10], mana: 175, range: 3000, speed: 2500,
    v: { damage: [300, 425, 550] },
    desc: 'After aiming for 1.8s, fires a devastating shot at long range for {damage} damage and a brief stun.',
  },

  // --- Phantom Assassin ---------------------------------------------------------------------
  shadow_dagger: {
    name: 'Stifling Dagger', icon: 'thrown-daggers', color: '#5a6fc0', target: 'unit', on: 'enemy', castPoint: 0.3, dmg: 'physical',
    cd: 6, mana: 30, range: [700, 800, 900, 1000], speed: 1200,
    v: { base: [65, 70, 75, 80], pct: [25, 40, 55, 70], slow: 50, duration: [2.1, 2.4, 2.7, 3] },
    desc: 'Throws a dagger that deals {base} + {pct}% attack damage and slows by {slow}% for {duration}s. Can critically strike.',
  },
  phantom_strike: {
    name: 'Phantom Strike', icon: 'teleport', color: '#6a4fb5', target: 'unit', on: 'any', castPoint: 0.25,
    cd: [14, 12, 10, 8], mana: [35, 40, 45, 50], range: [650, 750, 850, 950],
    v: { as: [75, 100, 125, 150], duration: 2 },
    desc: 'Blinks next to a unit, friend or foe. Gains +{as} attack speed for {duration}s.',
  },
  blur: {
    name: 'Blur', icon: 'invisible', color: '#4a4a8f', target: 'passive',
    v: { evasion: [15, 25, 35, 45] },
    desc: 'Enemy attacks have a {evasion}% chance to miss Phantom Assassin.',
  },
  deaths_kiss: {
    name: 'Coup de Grace', icon: 'diving-dagger', color: '#c22a4d', target: 'passive', ult: true,
    v: { chance: 15, crit: [200, 325, 450] },
    desc: 'Attacks have a {chance}% chance to deal {crit}% damage.',
  },

  // --- Drow Ranger --------------------------------------------------------------------------
  frost_arrows: {
    name: 'Frost Arrows', icon: 'frozen-arrow', color: '#4aa3d9', target: 'autocast', dmg: 'physical',
    cd: 0, mana: [9, 10, 11, 12],
    v: { damage: [12, 18, 24, 30], slow: [12, 21, 30, 39], duration: 1.5 },
    desc: 'Toggle: each attack uses mana to deal {damage} bonus damage and slow the target by {slow}% for {duration}s.',
  },
  gust: {
    name: 'Gust', icon: 'wind-slap', color: '#7fb6c9', target: 'dir', castPoint: 0.25,
    cd: [18, 16, 14, 12], mana: 55, range: 900, width: 250, speed: 2000,
    v: { silence: [3, 4, 5, 6], knock: [240, 310, 380, 450] },
    desc: 'A wave of wind that knocks enemies back up to {knock} and silences them for {silence}s.',
  },
  multishot: {
    name: 'Multishot', icon: 'arrow-cluster', color: '#5fc0b0', target: 'dir', castPoint: 0.3, dmg: 'physical',
    cd: [24, 21, 18, 15], mana: [70, 85, 100, 115], range: 1000, width: 120, cone: 50,
    v: { pct: [85, 110, 135, 160] },
    desc: 'Looses a volley of arrows in a cone, hitting every enemy for {pct}% attack damage and slowing them by 40% for 1.5s.',
  },
  marksmanship: {
    name: 'Marksmanship', icon: 'archery-target', color: '#3fbf8a', target: 'passive', ult: true, dmg: 'physical', radius: 300,
    v: { chance: [26, 31, 36], damage: [55, 70, 85] },
    desc: 'Attacks have a {chance}% chance to pierce: they deal {damage} extra damage and ignore armor. Does not work while an enemy hero is within {radius}.',
  },

  // --- Crystal Maiden -----------------------------------------------------------------------
  frost_nova: {
    name: 'Crystal Nova', icon: 'snowflake-2', color: '#5ab8f0', target: 'point', castPoint: 0.3, dmg: 'magic',
    cd: [11, 10, 9, 8], mana: [115, 135, 155, 175], range: 700, radius: 425,
    v: { damage: [110, 160, 210, 260], slow: [20, 30, 40, 50], duration: 4.5 },
    desc: 'A burst of frost deals {damage} damage and slows movement and attacks by {slow}% for {duration}s.',
  },
  frostbite: {
    name: 'Frostbite', icon: 'frozen-block', color: '#3f8fe0', target: 'unit', on: 'enemy', castPoint: 0.3, dmg: 'magic',
    cd: [9, 8, 7, 6], mana: [125, 135, 145, 155], range: 600,
    v: { root: [1.5, 2, 2.5, 3], damage: [150, 200, 250, 300] },
    desc: 'Encases an enemy in ice, preventing it from moving or attacking for {root}s and dealing {damage} damage over that time. Lasts three times as long on creeps.',
  },
  arcane_aura: {
    name: 'Arcane Aura', icon: 'aura', color: '#7f7ff0', target: 'passive',
    v: { self: [1.5, 2.5, 3.5, 4.5], allies: [0.8, 1.2, 1.6, 2] },
    desc: 'Grants mana regeneration to Crystal Maiden (+{self}) and to all allied heroes on the map (+{allies}).',
  },
  blizzard: {
    name: 'Freezing Field', icon: 'snowing', color: '#a8dcff', target: 'none', ult: true, channel: 10, castPoint: 0.2, dmg: 'magic',
    cd: [110, 100, 90], mana: [250, 425, 600], radius: 810,
    v: { damage: [115, 180, 245], slow: 40, armor: 15 },
    desc: 'Channel up to 10s: icy explosions rain down around Crystal Maiden, each dealing {damage} damage in a small area. Slows enemies by {slow}% and grants her +{armor} armor.',
  },

  // --- Lina ---------------------------------------------------------------------------------
  flame_wave: {
    name: 'Dragon Slave', icon: 'fire-wave', color: '#ef6a2a', target: 'dir', castPoint: 0.35, dmg: 'magic',
    cd: [11, 10, 9, 8], mana: [90, 100, 110, 120], range: 1075, width: 230, speed: 1200,
    v: { damage: [80, 145, 210, 275] },
    desc: 'Breathes a wave of fire that burns every enemy in its path for {damage} damage.',
  },
  pillar_of_flame: {
    name: 'Light Strike Array', icon: 'fire-ray', color: '#f0902a', target: 'point', castPoint: 0.35, dmg: 'magic',
    cd: [13, 11, 9, 7], mana: [100, 110, 120, 130], range: 700, radius: 250,
    v: { delay: 0.5, damage: [80, 125, 170, 215], stun: [1.2, 1.6, 2.0, 2.4] },
    desc: 'After {delay}s a column of flame erupts, dealing {damage} damage and stunning for {stun}s.',
  },
  fiery_soul: {
    name: 'Fiery Soul', icon: 'burning-passion', color: '#e24a2a', target: 'passive',
    v: { as: [10, 17, 24, 31], ms: [1.5, 2, 2.5, 3], stacks: 7, duration: 16 },
    desc: 'Each spell cast grants +{as} attack speed and +{ms}% movement speed for {duration}s. Stacks {stacks} times.',
  },
  soulfire_bolt: {
    name: 'Laguna Blade', icon: 'lightning-flame', color: '#ff4a2a', target: 'unit', on: 'enemy', ult: true, castPoint: 0.35, dmg: 'magic',
    cd: [70, 60, 50], mana: [200, 325, 450], range: 700,
    v: { damage: [425, 600, 775] },
    desc: 'Strikes a single enemy with a bolt of pure fire for {damage} damage.',
  },

  // --- Lion ---------------------------------------------------------------------------------
  bone_spikes: {
    name: 'Earth Spike', icon: 'ground-sprout', color: '#a36fd1', target: 'dir', castPoint: 0.3, dmg: 'magic',
    cd: [12, 11, 10, 9], mana: [90, 110, 130, 150], range: 850, width: 140, speed: 2000,
    v: { damage: [120, 190, 260, 330], stun: [1.4, 1.75, 2.1, 2.45] },
    desc: 'Spikes burst from the ground in a line, dealing {damage} damage and stunning for {stun}s.',
  },
  hex: {
    name: 'Hex', icon: 'frog', color: '#64b04a', target: 'unit', on: 'enemy', castPoint: 0.05,
    cd: [22, 18, 14, 10], mana: [110, 140, 170, 200], range: [575, 600, 625, 650],
    v: { duration: [2.2, 2.7, 3.2, 3.7] },
    desc: 'Turns an enemy into a harmless toad for {duration}s. It can only crawl.',
  },
  mana_leech: {
    name: 'Mana Drain', icon: 'drink-me', color: '#4f7fe0', target: 'unit', on: 'enemy', channel: 5, castPoint: 0.25, dmg: 'magic',
    cd: [15, 12, 9, 6], mana: 0, range: 850,
    v: { drain: [20, 40, 60, 120], dps: [25, 45, 65, 85], slow: [15, 20, 25, 30] },
    desc: 'Channel up to 5s: drains {drain} mana per second to Lion, dealing {dps} damage per second and slowing by {slow}%.',
  },
  finger_of_doom: {
    name: 'Finger of Death', icon: 'pointing', color: '#e0302f', target: 'unit', on: 'enemy', ult: true, castPoint: 0.3, dmg: 'magic',
    cd: [110, 70, 30], mana: [200, 400, 600], range: 900,
    v: { damage: [600, 750, 900], perKill: 40 },
    desc: 'Rips at a single enemy for {damage} damage. Every hero killed by it permanently adds {perKill} damage.',
  },

  // --- Omniknight ---------------------------------------------------------------------------
  purifying_light: {
    name: 'Purification', icon: 'healing', color: '#f0d060', target: 'unit', on: 'ally', castPoint: 0.25, dmg: 'magic',
    cd: [15, 14, 13, 12], mana: [90, 105, 120, 135], range: 700, radius: 270,
    v: { heal: [90, 160, 230, 300] },
    desc: 'Instantly heals an ally for {heal} and deals the same amount as damage to enemies around it.',
  },
  dawn_shield: {
    name: 'Repel', icon: 'shield-reflect', color: '#e8b94a', target: 'unit', on: 'ally', castPoint: 0.2,
    cd: [20, 18, 16, 14], mana: [90, 100, 110, 120], range: 700,
    v: { absorb: [120, 180, 240, 300], mr: 50, duration: 6 },
    desc: 'Removes debuffs from an ally and shields it, absorbing {absorb} damage and granting +{mr}% magic resistance for {duration}s.',
  },
  weary_halo: {
    name: 'Degen Aura', icon: 'ringed-beam', color: '#c9a25a', target: 'passive', radius: 350,
    v: { slow: [10, 16, 22, 28], as: [10, 20, 30, 40] },
    desc: 'Enemies near Omniknight move {slow}% slower and lose {as} attack speed.',
  },
  guardian_angel: {
    name: 'Guardian Angel', icon: 'angel-wings', color: '#ffe27a', target: 'none', ult: true, castPoint: 0.25,
    cd: [110, 100, 90], mana: [125, 175, 225], radius: 800,
    v: { regen: [18, 30, 42], duration: [4, 4.75, 5.5] },
    desc: 'Allied heroes nearby become immune to physical damage and regenerate {regen} health per second for {duration}s.',
  },
};

Object.assign(ABILITIES, ORIGINAL_ABILITIES);

/** Every hero has this fifth "ability": +2 to all attributes per level. */
export const ATTRIBUTE_BONUS = 2;
export const MAX_ATTR_LEVEL = 10;

/** What every hero has before attributes, levels and items. */
export const HERO_BASE = { hp: 200, mp: 75, mpRegen: 0.3, mr: 25 };

const H = (o) => o;

// regen: health per second without strength; as: attack speed without agility (100 unless given)
export const HEROES = {
  korgath: H({
    name: 'Axe', title: 'Mogul Khan', roles: ['Tank', 'Initiator'], attr: 'str', melee: true, complexity: 1,
    str: [25, 2.7], agi: [18, 1.5], int: [18, 1.6], dmg: [31, 35], armor: 0, regen: 2, ms: 315, range: 150, bat: 1.7, atkPoint: 0.4,
    abilities: ['warlords_taunt', 'blood_hunger', 'whirling_axe', 'headsman'],
    skill: 'EQEWEREQQQRWWWR',
    start: ['tango', 'gauntlets', 'quelling', 'ring_prot'],
    build: ['boots', 'bulwark', 'phase_boots', 'blink', 'thorn_mail', 'spellbreaker', 'cuirass', 'titan_heart'],
    blurb: 'Jumps into the enemy team, forces everyone to hit him and spins them to death.',
    look: { body: '#5d6046', trim: '#5d6046', skin: '#d9987a', hair: '#4a3020', weapon: 'axes', size: 1.12, ushanka: '#777068', quilt: '#34372a', muffler: '#b0483a', bottle: '#3f8f55' },
  }),
  morg: H({
    name: 'Pudge', title: 'the Butcher', roles: ['Tank', 'Ganker'], attr: 'str', melee: true, complexity: 2,
    str: [25, 3.3], agi: [13, 1.4], int: [16, 1.8], dmg: [38, 44], armor: 0, regen: 2.5, ms: 280, range: 175, bat: 1.7, atkPoint: 0.5,
    abilities: ['chain_hook', 'rot_cloud', 'thick_hide', 'devour'],
    skill: 'WQWQWRWQQERREEE',
    start: ['tango', 'gauntlets', 'gauntlets', 'ring_regen'],
    build: ['boots', 'bracer', 'wand', 'arcane_boots', 'hood', 'force_staff', 'thorn_mail', 'titan_heart', 'frostguard'],
    blurb: 'Drags unlucky heroes out of position with his hook and eats them alive.',
    look: { body: '#c2a886', trim: '#b89c7c', skin: '#c9ae8c', hair: '#b8a084', weapon: 'cleaver', hook: true, size: 1.28, belly: true },
  }),
  aldric: H({
    name: 'Sven', title: 'the Rogue Knight', roles: ['Carry', 'Stunner'], attr: 'str', melee: true, complexity: 1,
    str: [24, 3.2], agi: [18, 2.2], int: [16, 1.5], dmg: [36, 38], armor: 0, regen: 0.75, ms: 320, range: 150, bat: 1.8, atkPoint: 0.4,
    abilities: ['storm_hammer', 'great_cleave', 'war_cry', 'gods_might'],
    skill: 'QWEWQRWWQQREEER',
    start: ['tango', 'gauntlets', 'quelling', 'ring_prot'],
    build: ['boots', 'bracer', 'power_treads', 'blood_banner', 'sange_yasha', 'spellbreaker', 'executioner', 'skullcracker', 'cuirass'],
    blurb: 'A straightforward knight: stun the target, activate the ultimate, cleave everyone.',
    look: { body: '#3f5f8c', trim: '#7d8796', skin: '#66717f', hair: '#66717f', weapon: 'greatsword', size: 1.14, horns: true, eyes: '#8fe8ff' },
  }),
  terrok: H({
    name: 'Earthshaker', title: 'Raigor Stonehoof', roles: ['Initiator', 'Support'], attr: 'str', melee: true, complexity: 3,
    str: [22, 3.7], agi: [12, 1.4], int: [18, 2.1], dmg: [29, 39], armor: 3, regen: 1, ms: 315, range: 150, bat: 1.7, atkPoint: 0.45,
    abilities: ['fissure', 'titan_grip', 'aftershock', 'echo_slam'],
    skill: 'QEQWQRQEEERWWWR',
    start: ['tango', 'clarity', 'gauntlets', 'branch', 'branch'],
    build: ['boots', 'wand', 'arcane_boots', 'blink', 'force_staff', 'spellbreaker', 'archmage_scepter', 'frostguard'],
    blurb: 'Blocks escape routes with a wall of earth and punishes grouped enemies with Echo Slam.',
    look: { body: '#6b4a35', trim: '#7a5136', skin: '#94694a', hair: '#33211a', weapon: 'totem', size: 1.22, horns: true, mane: 0.6, eyes: '#ffc54a' },
  }),
  ryuken: H({
    name: 'Juggernaut', title: 'Yurnero', roles: ['Carry', 'Duelist'], attr: 'agi', melee: true, complexity: 1,
    str: [20, 2.1], agi: [32, 2.8], int: [14, 1.4], dmg: [22, 24], armor: 0, regen: 0.5, ms: 305, range: 150, bat: 1.4, atkPoint: 0.33,
    abilities: ['blade_storm', 'healing_totem', 'blade_dance', 'omnislash'],
    skill: 'QEQEQRQEEWRWWWR',
    start: ['tango', 'slippers', 'quelling', 'ring_prot'],
    build: ['boots', 'wraith_band', 'phase_boots', 'fury_axe', 'sange_yasha', 'skullcracker', 'windrider', 'executioner'],
    blurb: 'Spins through fights untouchable by magic, then cuts everyone down with Omnislash.',
    look: { body: '#b4714a', trim: '#b02a1c', skin: '#b4714a', hair: '#6b2412', weapon: 'katana', size: 1.02, mask: '#f1ebdc', mane: 1 },
  }),
  boltz: H({
    name: 'Sniper', title: 'Kardel Sharpeye', roles: ['Carry', 'Nuker'], attr: 'agi', melee: false, complexity: 1,
    str: [19, 2.0], agi: [25, 2.1], int: [15, 2.6], dmg: [7, 11], armor: 0, regen: 0.25, ms: 285, range: 550, bat: 1.75, atkPoint: 0.17, proj: 'bullet', projSpeed: 3000,
    abilities: ['grapeshot', 'headshot', 'eagle_eye', 'assassinate'],
    skill: 'WEWQWRWEEERQQQR',
    start: ['tango', 'slippers', 'circlet', 'branch'],
    build: ['boots', 'wraith_band', 'power_treads', 'storm_edge', 'swift_blade', 'executioner', 'thunderlord', 'windrider'],
    blurb: 'Rains shrapnel on whole lanes, outranges everyone and picks off fleeing enemies from a screen away.',
    look: { body: '#eef0ea', trim: '#d99a72', skin: '#d99a72', hair: '#5a3a22', weapon: 'rifle', size: 0.94, stripes: '#2f7fd0', beret: '#3d9be0' },
  }),
  vesper: H({
    name: 'Phantom Assassin', title: 'Mortred', roles: ['Carry', 'Escape'], attr: 'agi', melee: true, complexity: 1,
    str: [20, 2.6], agi: [22, 3.4], int: [15, 1.7], dmg: [32, 34], armor: 2, regen: 1.5, ms: 310, range: 150, bat: 1.7, atkPoint: 0.3,
    abilities: ['shadow_dagger', 'phantom_strike', 'blur', 'deaths_kiss'],
    skill: 'QWQEQRQWWWREEER',
    start: ['tango', 'slippers', 'quelling', 'branch'],
    build: ['boots', 'wraith_band', 'power_treads', 'fury_axe', 'sange_yasha', 'spellbreaker', 'executioner', 'vampire_blade'],
    blurb: 'Blinks onto a victim and hopes for a gigantic critical strike.',
    look: { body: '#24384a', trim: '#4aa3ad', skin: '#1d4f5c', weapon: 'daggers', size: 0.98, hood: '#2f8390', cape: '#17404d', eyes: '#8ffcf0' },
  }),
  sylara: H({
    name: 'Drow Ranger', title: 'Traxex', roles: ['Carry', 'Ranged'], attr: 'agi', melee: false, complexity: 1,
    str: [16, 1.9], agi: [24, 2.6], int: [15, 1.7], dmg: [27, 34], armor: 0, regen: 0.25, ms: 305, range: 625, bat: 1.7, atkPoint: 0.45, proj: 'arrow', projSpeed: 1250,
    abilities: ['frost_arrows', 'gust', 'multishot', 'marksmanship'],
    skill: 'QEQWQRQEEERWWWR',
    start: ['tango', 'slippers', 'circlet', 'branch'],
    build: ['boots', 'wraith_band', 'power_treads', 'swift_blade', 'shadow_blade', 'eye_of_winter', 'executioner', 'windrider'],
    blurb: 'Slows with every arrow and silences spellcasters. Keep enemies at a distance.',
    look: { body: '#2b4590', trim: '#c4d0e0', skin: '#9aa7d2', weapon: 'bow', size: 0.96, hood: '#21387a', cape: '#1b2c66', beard: '#eef1f8', eyes: '#d8f4ff' },
  }),
  elsyn: H({
    name: 'Crystal Maiden', title: 'Rylai', roles: ['Support', 'Disabler'], attr: 'int', melee: false, complexity: 1,
    str: [17, 2.2], agi: [16, 1.8], int: [20, 3.3], dmg: [28, 34], armor: 0, regen: 0.25, ms: 285, range: 600, bat: 1.7, atkPoint: 0.45, proj: 'frost', projSpeed: 900,
    abilities: ['frost_nova', 'frostbite', 'arcane_aura', 'blizzard'],
    skill: 'EQWWWRWQQQREEER',
    start: ['tango', 'clarity', 'clarity', 'mantle', 'branch', 'branch', 'ward'],
    build: ['boots', 'wand', 'arcane_boots', 'force_staff', 'guardian_helm', 'spellbreaker', 'archmage_scepter', 'hex_scythe'],
    blurb: "Freezes enemies in place, keeps the team's mana flowing and brings the blizzard.",
    look: { body: '#a8d4f4', trim: '#f3f6fa', skin: '#efc3a2', hair: '#e9bf55', weapon: 'staff', orb: '#9fe0ff', size: 0.94, mane: 0.8, cape: '#2a6cc4' },
  }),
  ignia: H({
    name: 'Lina', title: 'the Slayer', roles: ['Nuker', 'Disabler'], attr: 'int', melee: false, complexity: 2,
    str: [21, 2.4], agi: [21, 2.4], int: [28, 3.8], dmg: [21, 29], armor: 0, regen: 0.25, ms: 290, range: 670, bat: 1.6, atkPoint: 0.55, proj: 'fire', projSpeed: 1000,
    abilities: ['flame_wave', 'pillar_of_flame', 'fiery_soul', 'soulfire_bolt'],
    skill: 'QEQWQRQWWWREEER',
    start: ['tango', 'mantle', 'circlet', 'branch'],
    build: ['boots', 'null_talisman', 'cyclone_scepter', 'travel_boots', 'aether_lens', 'sages_focus', 'archmage_scepter', 'hex_scythe', 'core_of_echoes'],
    blurb: 'Glass cannon. Stun with the pillar, follow with the wave, finish with the bolt.',
    look: { body: '#b3201f', trim: '#efb041', skin: '#e0a47c', hair: '#e8541a', weapon: 'flame', size: 0.95, mane: 1.35 },
  }),
  maleth: H({
    name: 'Lion', title: 'the Demon Witch', roles: ['Disabler', 'Nuker'], attr: 'int', melee: false, complexity: 2,
    str: [21, 3.1], agi: [18, 1.7], int: [19, 3.5], dmg: [29, 35], armor: 3, regen: 0.5, ms: 300, range: 600, bat: 1.7, atkPoint: 0.43, proj: 'shadow', projSpeed: 900,
    abilities: ['bone_spikes', 'hex', 'mana_leech', 'finger_of_doom'],
    skill: 'QEQWQRQWWWREEER',
    start: ['tango', 'clarity', 'mantle', 'branch', 'branch', 'ward'],
    build: ['boots', 'wand', 'arcane_boots', 'blink', 'aether_lens', 'force_staff', 'archmage_scepter', 'frostguard'],
    blurb: 'Two disables and a finger that deletes people. Everyone hates playing against him.',
    look: { body: '#5b4032', trim: '#8a664a', skin: '#7f87b6', hair: '#c08a42', weapon: 'staff', orb: '#ff8a3a', claw: '#b5301a', size: 1.02, horns: true, beard: '#d9ac62', eyes: '#ffa030' },
  }),
  thalia: H({
    name: 'Omniknight', title: 'Purist Thunderwrath', roles: ['Support', 'Healer'], attr: 'str', melee: true, complexity: 1,
    str: [22, 3.1], agi: [15, 1.5], int: [18, 2.1], dmg: [31, 41], armor: 2, regen: 0.25, ms: 310, range: 150, bat: 1.7, atkPoint: 0.43,
    abilities: ['purifying_light', 'dawn_shield', 'weary_halo', 'guardian_angel'],
    skill: 'QWQEQRQWWWREEER',
    start: ['tango', 'clarity', 'clarity', 'gauntlets', 'branch', 'branch', 'ward'],
    build: ['boots', 'wand', 'arcane_boots', 'guardian_helm', 'force_staff', 'warding_pipe', 'frostguard', 'titan_heart'],
    blurb: 'Heals, shields and, at the right moment, makes the whole team immune to attacks.',
    look: { body: '#a9b4c4', trim: '#e3ac3e', skin: '#e2ab84', hair: '#c3cddb', weapon: 'hammer', size: 1.08, cape: '#2d57b4', beard: '#f1efe9' },
  }),
};

Object.assign(HEROES, ORIGINAL_HEROES);

export const HERO_IDS = Object.keys(HEROES);
for (const id of HERO_IDS) HEROES[id].id = id;
for (const id of Object.keys(ABILITIES)) ABILITIES[id].id = id;

export const abilityMaxLevel = (id) => (ABILITIES[id].ult ? 3 : 4);

/** Hero level needed to put a point into `nextLevel` of an ability. */
export function requiredHeroLevel(id, nextLevel) {
  return ABILITIES[id].ult ? nextLevel * 6 : nextLevel * 2 - 1;
}
