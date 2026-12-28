// The twelve heroes that came second. They are called and play like in Dota; their figures and voices were made up for this game.
// The ids of the first ten come from an earlier set of figures and mean nothing any more.
// Same format as heroes.js; the behaviour is in server/sim/originals.js.

export const ORIGINAL_ABILITIES = {
  // --- Techies
  buried_pot: {
    name: 'Proximity Mines', icon: 'land-mine', color: '#d98a3a', target: 'point', castPoint: 0, dmg: 'magic',
    charges: 3, restore: [24, 21, 18, 15], cd: 0.4, mana: [60, 75, 90, 105], range: 450, radius: 350,
    v: { damage: [160, 245, 330, 415], arm: 1.2, fuse: 0.9, trigger: 220, building: 35, life: 240 },
    desc: 'Buries a mine, invisible after {arm}s. The first enemy to step close lights the fuse, and {fuse}s later it deals {damage} damage to everyone within {radius}, {building}% of that to buildings. Lies for {life}s; one hit from a hero destroys it.',
  },
  sticky_stew: {
    name: 'Sticky Bomb', icon: 'goo-explosion', color: '#b8742c', target: 'point', castPoint: 0.25, dmg: 'magic',
    cd: [16, 14, 12, 10], mana: [90, 100, 110, 120], range: 850, radius: 275,
    v: { damage: [80, 135, 190, 245], root: [1.3, 1.6, 1.9, 2.2] },
    desc: 'Lobs a bomb full of glue. Everyone it hits takes {damage} damage and is stuck to the spot for {root}s.',
  },
  boil_over: {
    name: 'Blast Off!', icon: 'rocket-flight', color: '#ff7a3a', target: 'point', castPoint: 0.35, dmg: 'magic',
    cd: [36, 32, 28, 24], mana: [100, 120, 140, 160], range: 900, radius: 350,
    v: { damage: [160, 245, 330, 415], silence: [1.5, 2, 2.5, 3], cost: 20 },
    desc: 'Flies through the air with a bang. Where the jump ends, enemies take {damage} damage and are silenced for {silence}s. Costs {cost}% of current health.',
  },
  dinner_is_served: {
    name: 'Remote Mines', icon: 'time-dynamite', color: '#ffb03a', target: 'point', ult: true, castPoint: 0.4, dmg: 'magic',
    cd: [100, 90, 80], mana: [200, 300, 400], range: 900, radius: 475,
    v: { delay: 2, damage: [450, 650, 850] },
    desc: 'Drops a huge charge that goes off after {delay}s: {damage} damage. It also sets off every Proximity Mine in the blast.',
  },

  // --- Necrophos
  spore_ring: {
    name: 'Death Pulse', icon: 'death-zone', color: '#a98ae0', target: 'none', castPoint: 0, dmg: 'magic',
    cd: [8, 7, 6, 5], mana: [110, 125, 140, 155], radius: 500,
    v: { damage: [80, 125, 170, 215], heal: [50, 68, 86, 104] },
    desc: 'A wave of death in all directions: enemies take {damage} damage, allies are healed for {heal}.',
  },
  dormancy: {
    name: 'Ghost Shroud', icon: 'ghost', color: '#6fc0b0', target: 'none', castPoint: 0, radius: 600,
    cd: [28, 24, 20, 16], mana: 60,
    v: { duration: [3, 3.5, 4, 4.5], slow: [16, 19, 22, 25], heal: [45, 55, 65, 75], magic: 20 },
    desc: 'Turns into a ghost for {duration}s: immune to physical damage and healed {heal}% better, but unable to attack and taking {magic}% more magic damage. Enemies nearby are {slow}% slower.',
  },
  slow_decay: {
    name: 'Heartstopper Aura', icon: 'shattered-heart', color: '#8f6fb8', target: 'passive', dmg: 'magic', radius: 700,
    v: { pct: [0.5, 0.8, 1.1, 1.4], hp: [10, 15, 20, 25], mp: [5, 8, 11, 14] },
    desc: 'Enemies nearby take {pct}% of their maximum health as magic damage every second. Each kill gives Necrophos {hp} health and {mp} mana, a hero eight times as much.',
  },
  back_to_the_soil: {
    name: "Reaper's Scythe", icon: 'reaper-scythe', color: '#c05ad0', target: 'unit', on: 'enemy', ult: true, castPoint: 0.4, dmg: 'magic',
    cd: [100, 90, 80], mana: [225, 325, 425], range: 600,
    v: { stun: 1.5, per: [0.65, 0.8, 0.95], regen: 2 },
    desc: 'Stuns an enemy for {stun}s, then deals {per} damage for every missing point of health. A hero that dies of it gives Necrophos +{regen} health and mana regeneration for good.',
  },

  // --- Ogre Magi
  firecracker: {
    name: 'Fireblast', icon: 'fireball', color: '#e8553a', target: 'unit', on: 'enemy', castPoint: 0.4, dmg: 'magic',
    cd: [14, 12, 10, 8], mana: [85, 95, 105, 115], range: 550, speed: 1500,
    v: { damage: [100, 160, 220, 280], stun: 1.2 },
    desc: 'Blasts an enemy with fire: {damage} damage and a {stun}s stun.',
  },
  treacle: {
    name: 'Ignite', icon: 'molotov', color: '#d08a2a', target: 'unit', on: 'enemy', castPoint: 0.35, dmg: 'magic',
    cd: 16, mana: [80, 90, 100, 110], range: [700, 800, 900, 1000], radius: 250, speed: 1000,
    v: { dps: [18, 34, 50, 66], slow: [22, 24, 26, 28], duration: 6 },
    desc: 'Drenches an enemy in burning oil. Everyone around it burns for {dps} damage per second and is slowed by {slow}% for {duration}s.',
  },
  pep_pie: {
    name: 'Bloodlust', icon: 'bestial-fangs', color: '#e0a848', target: 'unit', on: 'ally', castPoint: 0.3,
    cd: [18, 16, 14, 12], mana: [40, 50, 60, 70], range: 700,
    v: { as: [30, 45, 60, 75], ms: [6, 8, 10, 12], self: 25, duration: 30 },
    desc: 'Whips an ally into a frenzy: +{as} attack speed and +{ms}% movement speed for {duration}s. Ogre Magi gets {self} more attack speed from it.',
  },
  twice_lucky: {
    name: 'Multicast', icon: 'rolling-dices', color: '#b05ac0', target: 'passive', ult: true,
    v: { x2: [60, 70, 75], x3: [0, 30, 35], x4: [0, 0, 15], delay: 0.45 },
    desc: 'Every spell may go off several times. Chance for two times: {x2}%, three times: {x3}%, four times: {x4}%. Extra Bloodlusts go to allies nearby.',
  },

  // --- Zeus
  skipping_spark: {
    name: 'Arc Lightning', icon: 'chain-lightning', color: '#6fd0ff', target: 'unit', on: 'enemy', castPoint: 0.2, dmg: 'magic',
    cd: 1.8, mana: [75, 80, 85, 90], range: 800, radius: 450,
    v: { damage: [90, 115, 140, 165], jumps: [4, 6, 8, 10] },
    desc: 'A bolt that leaps from enemy to enemy. Hits up to {jumps} of them for {damage} damage each.',
  },
  sky_needle: {
    name: 'Lightning Bolt', icon: 'focused-lightning', color: '#9fe0ff', target: 'unit', on: 'enemy', castPoint: 0.3, dmg: 'magic',
    cd: 6, mana: [115, 120, 125, 130], range: [700, 750, 800, 850],
    v: { damage: [130, 205, 280, 355], stun: [0.5, 0.6, 0.7, 0.8], sight: 5 },
    desc: 'Calls down lightning on an enemy: {damage} damage, a stun of {stun}s and a clear view of the place for {sight}s.',
  },
  static_straw: {
    name: 'Static Field', icon: 'lightning-dissipation', color: '#4aa0c8', target: 'passive', dmg: 'magic', radius: 1000,
    v: { pct: [3.5, 5, 6.5, 8] },
    desc: 'Every spell Zeus casts also burns away {pct}% of the current health of all enemy heroes nearby.',
  },
  whole_sky: {
    name: "Thundergod's Wrath", icon: 'lightning-storm', color: '#d8f2ff', target: 'none', ult: true, castPoint: 0.4, dmg: 'magic',
    cd: [120, 110, 100], mana: [250, 350, 450],
    v: { damage: [275, 425, 575], sight: 3 },
    desc: 'Lightning strikes every enemy hero on the map, wherever they hide, for {damage} damage and reveals them for {sight}s.',
  },

  // --- Wraith King
  hot_wax: {
    name: 'Wraithfire Blast', icon: 'fire-silhouette', color: '#ffb060', target: 'unit', on: 'enemy', castPoint: 0.35, dmg: 'magic',
    cd: [14, 12, 10, 8], mana: [95, 110, 125, 140], range: 550, speed: 1200,
    v: { damage: [80, 110, 140, 170], stun: [1.2, 1.4, 1.6, 1.8], dps: [15, 30, 45, 60], slow: 20, duration: 2.5 },
    desc: 'Hurls a ball of fire: {damage} damage and a {stun}s stun. The victim then burns for {dps} damage per second and is slowed by {slow}% for {duration}s.',
  },
  hearth_glow: {
    name: 'Vampiric Aura', icon: 'fangs-circle', color: '#e88a3a', target: 'passive', radius: 900,
    v: { lifesteal: [10, 16, 22, 28] },
    desc: 'Allies nearby heal themselves by {lifesteal}% of the damage their attacks deal.',
  },
  bright_flare: {
    name: 'Mortal Strike', icon: 'sword-wound', color: '#ffe08a', target: 'passive',
    v: { chance: 17, crit: [165, 215, 265, 315], miss: 35, duration: 2 },
    desc: 'Attacks have a {chance}% chance to deal {crit}% damage. The dazzled enemy then misses {miss}% of its attacks for {duration}s.',
  },
  relight: {
    name: 'Reincarnation', icon: 'raise-skeleton', color: '#ff8a50', target: 'passive', ult: true, radius: 650,
    cd: [200, 150, 100], mana: [180, 120, 60],
    v: { delay: 3, slow: 60, duration: 4 },
    desc: 'If Wraith King dies with enough mana, he gets up again {delay}s later on the same spot with full health and mana. Enemies nearby are slowed by {slow}% for {duration}s.',
  },

  // --- Tidehunter
  brine_jet: {
    name: 'Gush', icon: 'water-splash', color: '#4ab0c0', target: 'unit', on: 'enemy', castPoint: 0.3, dmg: 'magic',
    cd: 12, mana: 100, range: 700, speed: 2500,
    v: { damage: [100, 160, 220, 280], slow: 40, armor: [3, 4, 5, 6], duration: 4 },
    desc: 'A gush of water hits an enemy: {damage} damage, {slow}% slower and {armor} less armor for {duration}s.',
  },
  barnacled_shell: {
    name: 'Kraken Shell', icon: 'armoured-shell', color: '#7a9a8a', target: 'none', castPoint: 0,
    passive: true, // protects without being cast, too
    cd: 30, mana: 45,
    v: { block: [15, 35, 55, 75], after: [600, 550, 500, 450], reset: 7, duration: 4, slow: 40 },
    desc: 'Takes {block} off the damage of every attack, half as much if a creep attacks. After {after} damage without a break of {reset}s the shell shakes off everything harmful, even stuns. Cast it to take off twice as much for {duration}s, but walk {slow}% slower.',
  },
  claw_sweep: {
    name: 'Anchor Smash', icon: 'anchor', color: '#e07a5a', target: 'none', castPoint: 0.4, dmg: 'physical',
    cd: [7, 6, 5, 4], mana: [40, 45, 50, 55], radius: 375,
    v: { damage: [50, 100, 150, 200], weak: [25, 30, 35, 40], duration: 6 },
    desc: 'Swings in a full circle: attack damage +{damage} to everyone in reach. Their attacks are {weak}% weaker for {duration}s.',
  },
  undertow: {
    name: 'Ravage', icon: 'big-wave', color: '#2f8fc8', target: 'none', ult: true, castPoint: 0.3, dmg: 'magic',
    cd: [150, 145, 140], mana: [125, 225, 325], radius: 1250, speed: 725,
    v: { damage: [275, 365, 455], stun: [2, 2.2, 2.4] },
    desc: 'Tidehunter slams the ground and tentacles burst out of it, further and further away. Every enemy they reach takes {damage} damage, is thrown into the air and stunned for {stun}s.',
  },

  // --- Riki
  ink_cloud: {
    name: 'Smoke Screen', icon: 'smoke-bomb', color: '#5a5fa0', target: 'point', castPoint: 0.2,
    cd: [16, 15, 14, 13], mana: 75, range: 600, radius: 350,
    v: { duration: [4, 4.5, 5, 5.5], miss: [45, 53, 61, 70], slow: 15 },
    desc: 'A cloud of smoke hangs in the air for {duration}s. Enemies inside cannot cast spells, miss {miss}% of their attacks and are {slow}% slower.',
  },
  tongue_snatch: {
    name: 'Blink Strike', icon: 'flying-dagger', color: '#f07a9a', target: 'unit', on: 'enemy', castPoint: 0.2, dmg: 'physical',
    cd: [14, 11, 8, 5], mana: 50, range: [600, 700, 800, 900],
    v: { bonus: [20, 35, 50, 65], slow: 60, duration: 1 },
    desc: 'Lands behind an enemy in an instant and strikes for +{bonus} damage, slowing it by {slow}% for {duration}s.',
  },
  backstab: {
    name: 'Backstab', icon: 'backstab', color: '#e8c04a', target: 'passive', dmg: 'physical',
    v: { back: [0.5, 0.8, 1.1, 1.4] },
    desc: 'Hits from behind deal extra damage: {back} per point of agility.',
  },
  change_colour: {
    name: 'Cloak and Dagger', icon: 'hooded-assassin', color: '#7ad06a', target: 'passive', ult: true,
    v: { fade: [4, 3, 2] },
    desc: 'Invisible whenever {fade}s have passed since the last attack or spell.',
  },

  // --- Viper
  poison_darts: {
    name: 'Poison Attack', icon: 'poison-bottle', color: '#a8d03a', target: 'autocast', dmg: 'magic',
    cd: 0, mana: [14, 16, 18, 20],
    v: { dps: [4, 6, 8, 10], slow: [3, 4.5, 6, 7.5], stacks: 5, duration: 3.5 },
    desc: 'Toggle: attacks are poisoned. Each hit costs mana and poisons for {dps} damage per second and {slow}% slow for {duration}s, adding up to {stacks} times.',
  },
  nettle_patch: {
    name: 'Nethertoxin', icon: 'poison-cloud', color: '#6fb83a', target: 'point', castPoint: 0.25, dmg: 'magic',
    cd: 15, mana: [80, 90, 100, 110], range: 900, radius: 350,
    v: { dps: [18, 34, 50, 66], slow: [12, 16, 20, 24], mr: [8, 12, 16, 20], duration: 7 },
    desc: 'Poisons the ground for {duration}s. Enemies on it take {dps} damage per second, walk {slow}% slower and have {mr}% less magic resistance.',
  },
  thornskin: {
    name: 'Corrosive Skin', icon: 'acid-shield', color: '#4f9a4a', target: 'passive', dmg: 'magic', radius: 1000,
    v: { mr: [8, 12, 16, 20], dps: [8, 14, 20, 26], as: [8, 16, 24, 32], duration: 3 },
    desc: '+{mr}% magic resistance. Whoever hits Viper within {radius} is poisoned: {dps} damage per second and {as} less attack speed for {duration}s.',
  },
  deep_thorn: {
    name: 'Viper Strike', icon: 'snake-bite', color: '#e04aa0', target: 'unit', on: 'enemy', ult: true, castPoint: 0.25, dmg: 'magic', pierce: true,
    cd: [55, 45, 35], mana: [150, 200, 250], range: 750, speed: 1500,
    v: { dps: [55, 85, 115], slow: [50, 60, 70], as: 50, duration: 5 },
    desc: 'The strongest poison of all: {dps} damage per second, {slow}% slower and {as} less attack speed for {duration}s. The slow wears off little by little.',
  },

  // --- Ursa
  ground_pound: {
    name: 'Earthshock', icon: 'thor-fist', color: '#c08a4a', target: 'none', castPoint: 0, dmg: 'magic',
    cd: [14, 12, 10, 8], mana: [75, 80, 85, 90], radius: 385,
    v: { damage: [75, 125, 175, 225], slow: [20, 28, 36, 44], duration: 3.5, hop: 250 },
    desc: 'Leaps forward and slams the ground: {damage} damage and {slow}% slower for {duration}s.',
  },
  frenzy: {
    name: 'Overpower', icon: 'claw-slashes', color: '#e0503a', target: 'none', castPoint: 0,
    cd: [13, 11, 9, 7], mana: [45, 50, 55, 60],
    v: { hits: [3, 4, 5, 6], as: 350, duration: 15 },
    desc: 'The next {hits} attacks come almost at once (+{as} attack speed). Lasts up to {duration}s.',
  },
  open_wounds: {
    name: 'Fury Swipes', icon: 'triple-scratches', color: '#b02a3a', target: 'passive', dmg: 'physical',
    v: { damage: [13, 23, 33, 43], duration: [8, 11, 14, 17] },
    desc: 'Every hit in the same place hurts more: each earlier hit on the target adds {damage} damage. Forgotten after {duration}s without a new one.',
  },
  too_angry: {
    name: 'Enrage', icon: 'enrage', color: '#ff6a3a', target: 'none', ult: true, castPoint: 0,
    cd: [60, 50, 40], mana: 0,
    v: { less: [65, 73, 80], status: 40, duration: [4, 4.5, 5] },
    desc: 'For {duration}s Ursa takes {less}% less damage and shrugs off debuffs {status}% faster. Removes the debuffs already there.',
  },

  // --- Luna
  lucent_beam: {
    name: 'Lucent Beam', icon: 'beam-wake', color: '#a8c8ff', target: 'unit', on: 'enemy', castPoint: 0.35, dmg: 'magic',
    cd: 6, mana: [95, 110, 125, 140], range: 800,
    v: { damage: [80, 155, 230, 305], stun: 0.8 },
    desc: 'A beam of moonlight strikes an enemy: {damage} damage and a {stun}s stun.',
  },
  bouncing_rings: {
    name: 'Moon Glaives', icon: 'chakram', color: '#c0cfe8', target: 'passive', dmg: 'physical', radius: 475,
    v: { bounces: [2, 3, 4, 5], keep: [50, 55, 60, 65] },
    desc: 'Attacks bounce on to {bounces} more enemies. Each bounce keeps {keep}% of the damage of the one before.',
  },
  lunar_blessing: {
    name: 'Lunar Blessing', icon: 'moon-orbit', color: '#8fa0f0', target: 'passive', radius: 1200,
    v: { damage: [10, 18, 26, 34], night: [150, 300, 450, 600] },
    desc: 'Luna and allied heroes nearby deal +{damage} attack damage. Luna sees {night} further at night.',
  },
  curtain_call: {
    name: 'Eclipse', icon: 'eclipse', color: '#6f8cf0', target: 'none', ult: true, castPoint: 0.3, dmg: 'magic', radius: 675,
    cd: [110, 100, 90], mana: [150, 200, 250],
    v: { rings: [7, 10, 13], damage: [120, 170, 220], every: 0.4, max: 5 },
    desc: '{rings} beams of moonlight strike around Luna, each hitting a random enemy nearby for {damage} damage. No more than {max} hit the same one.',
  },

  // --- Witch Doctor
  paralyzing_cask: {
    name: 'Paralyzing Cask', icon: 'barrel', color: '#c9a24a', target: 'unit', on: 'enemy', castPoint: 0.2, dmg: 'magic',
    cd: [20, 18, 16, 14], mana: [80, 100, 120, 140], range: 600, radius: 575, speed: 1000,
    v: { damage: [55, 70, 85, 100], more: 20, stun: 0.6, bounces: [3, 4, 5, 6] },
    desc: 'Throws a cask that bursts into paralyzing powder: {damage} damage and a {stun}s stun. It bounces up to {bounces} times between enemies nearby, each time with {more} more damage.',
  },
  voodoo_restoration: {
    name: 'Voodoo Restoration', icon: 'health-increase', color: '#58c86a', target: 'toggle', radius: 650,
    cd: 0.5, mana: 0,
    v: { heal: [16, 24, 32, 40], drain: [9, 12, 15, 18] },
    desc: 'Toggle: heals Witch Doctor and all allies nearby by {heal} health per second. Uses up {drain} mana per second.',
  },
  maledict: {
    name: 'Maledict', icon: 'voodoo-doll', color: '#a45ae0', target: 'point', castPoint: 0.35, dmg: 'magic',
    cd: [30, 26, 22, 18], mana: [105, 110, 115, 120], range: 600, radius: 200,
    v: { dps: [7, 14, 21, 28], burst: [16, 24, 32, 40], every: 4, duration: 12 },
    desc: 'Curses enemy heroes in a small area for {duration}s: {dps} damage per second. Every {every}s they also take {burst}% of all the health they have lost since the curse began. Cannot be dispelled.',
  },
  death_ward: {
    name: 'Death Ward', icon: 'totem-head', color: '#e85a9a', target: 'point', ult: true, castPoint: 0.35, dmg: 'pure', pierce: true, channel: 8,
    cd: [100, 90, 80], mana: [200, 250, 300], range: 500, radius: [600, 625, 650], speed: 1000,
    v: { damage: [50, 75, 100], every: 0.22 },
    desc: 'Channelled for up to {channel}s: a ward shoots at an enemy hero within {radius} every {every}s, {damage} damage each time. An order to attack chooses its target.',
  },

  // --- Jakiro
  dual_breath: {
    name: 'Dual Breath', icon: 'double-dragon', color: '#6fa8e8', target: 'dir', castPoint: 0.35, dmg: 'magic',
    cd: [12, 11, 10, 9], mana: [135, 150, 165, 180], range: 850, width: 300, widen: 550, speed: 1050,
    v: { dps: [16, 32, 48, 64], slow: [20, 25, 30, 35], duration: 5, gap: 0.2 },
    desc: 'One head breathes ice, the other one fire, in a wave that gets wider and wider. For {duration}s enemies burn for {dps} damage per second, are {slow}% slower and have {slow} less attack speed.',
  },
  ice_path: {
    name: 'Ice Path', icon: 'icebergs', color: '#9fdcff', target: 'dir', castPoint: 0.65, dmg: 'magic',
    cd: [20, 17, 14, 11], mana: 100, range: 1100, width: 300,
    v: { delay: 0.2, damage: 50, stun: [1.25, 1.5, 1.75, 2], duration: [3, 3.5, 4, 4.5] },
    desc: 'A path of ice that stays for {duration}s. Enemies who touch it take {damage} damage and are stunned for {stun}s, once each.',
  },
  liquid_fire: {
    name: 'Liquid Fire', icon: 'burning-blobs', color: '#ff8a3a', target: 'autocast', dmg: 'magic', radius: 300,
    cd: [13, 10, 7, 4], mana: 20,
    v: { dps: [12, 24, 36, 48], as: [30, 40, 50, 60], duration: 5, building: 75 },
    desc: 'Toggle: whenever it is ready, an attack sets everything within {radius} on fire: {dps} damage per second and {as} less attack speed for {duration}s. Buildings burn too, for {building}% of the damage.',
  },
  macropyre: {
    name: 'Macropyre', icon: 'wildfires', color: '#ff5a2a', target: 'dir', ult: true, castPoint: 0.4, dmg: 'magic',
    cd: [90, 80, 70], mana: [225, 325, 425], range: 1400, width: 500,
    v: { dps: [100, 140, 180], duration: 10, linger: 1 },
    desc: 'Breathes a wide line of fire that burns for {duration}s. Enemies in it take {dps} damage per second, and still do for {linger}s after they got out.',
  },
};

const H = (o) => o;

export const ORIGINAL_HEROES = {
  kettle: H({
    name: 'Techies', title: 'Squee, Spleen and Spoon', roles: ['Trapper', 'Nuker'], attr: 'int', melee: false, complexity: 3,
    str: [20, 2.9], agi: [16, 1.8], int: [25, 3.0], dmg: [20, 24], armor: 2, regen: 1, ms: 305, range: 600, bat: 1.7, atkPoint: 0.45, proj: 'bomb', projSpeed: 950,
    abilities: ['buried_pot', 'sticky_stew', 'boil_over', 'dinner_is_served'],
    skill: 'QWQWQRQWWEREEER',
    start: ['tango', 'clarity', 'mantle', 'branch', 'branch'],
    build: ['boots', 'null_talisman', 'arcane_boots', 'aether_lens', 'force_staff', 'sages_focus', 'archmage_scepter', 'hex_scythe', 'core_of_echoes'],
    blurb: 'Covers the map with hidden mines. One careless step is all it takes.',
    look: { body: '#3f6286', trim: '#ffc21f', skin: '#f0a0a0', hair: '#6b5a66', weapon: 'bomb', size: 0.9, helmet: '#ffb61e', barrel: '#96643a', eyes: '#4ac8c0' },
  }),
  mycel: H({
    name: 'Necrophos', title: "Rotund'jere", roles: ['Healer', 'Nuker'], attr: 'int', melee: false, complexity: 2,
    str: [19, 2.5], agi: [12, 1.3], int: [23, 2.9], dmg: [24, 28], armor: 1, regen: 0.5, ms: 285, range: 500, bat: 1.7, atkPoint: 0.35, proj: 'plague', projSpeed: 1100,
    abilities: ['spore_ring', 'dormancy', 'slow_decay', 'back_to_the_soil'],
    skill: 'QEQEQRQEEWRWWWR',
    start: ['tango', 'clarity', 'mantle', 'branch', 'branch'],
    build: ['boots', 'null_talisman', 'arcane_boots', 'hood', 'guardian_helm', 'warding_pipe', 'frostguard', 'archmage_scepter', 'titan_heart'],
    blurb: 'Heals friends and hurts enemies with the same spell, then reaps whoever is wounded.',
    look: { body: '#4b4060', trim: '#d6a548', skin: '#2c2539', hair: '#2c2539', weapon: 'scythe', size: 1, cape: '#2a2638', feathers: '#2a2638', beak: '#efe6cd', brim: '#302a3e', eyes: '#c48aff' },
  }),
  hulda: H({
    name: 'Ogre Magi', title: 'Aggron Stonebreak', roles: ['Support', 'Tank'], attr: 'str', melee: true, complexity: 1,
    str: [26, 3.8], agi: [12, 1.4], int: [18, 2.2], dmg: [32, 38], armor: 3, regen: 1.5, ms: 300, range: 150, bat: 1.7, atkPoint: 0.4,
    abilities: ['firecracker', 'treacle', 'pep_pie', 'twice_lucky'],
    skill: 'QWWQWRWQQEREEER',
    start: ['tango', 'clarity', 'gauntlets', 'branch', 'branch', 'ward'],
    build: ['boots', 'wand', 'arcane_boots', 'hood', 'aether_lens', 'force_staff', 'sages_focus', 'frostguard', 'titan_heart'],
    blurb: 'Stuns, burns and speeds up friends. With a little luck every spell goes off again and again.',
    look: { body: '#7b3fa0', trim: '#eeb33e', skin: '#d08a4c', hair: '#3a2430', weapon: 'trunk', size: 1.24, belly: true, stars: '#ffd65a', cone: '#7b3fa0', eyes: '#fff2a0' },
  }),
  straw: H({
    name: 'Zeus', title: 'Lord of Heaven', roles: ['Nuker'], attr: 'int', melee: false, complexity: 1,
    str: [20, 3.0], agi: [11, 1.2], int: [23, 3.3], dmg: [25, 35], armor: 3, regen: 0.25, ms: 305, range: 425, bat: 1.7, atkPoint: 0.35, proj: 'spark', projSpeed: 1200,
    abilities: ['skipping_spark', 'sky_needle', 'static_straw', 'whole_sky'],
    skill: 'QEWQWRWWEEREQQR',
    start: ['tango', 'clarity', 'mantle', 'branch', 'branch'],
    build: ['boots', 'null_talisman', 'arcane_boots', 'aether_lens', 'sages_focus', 'archmage_scepter', 'core_of_echoes', 'hex_scythe'],
    blurb: 'Lightning for one, lightning for many, and a last bolt for every enemy on the map.',
    look: { body: '#eee9e0', trim: '#f2bd45', skin: '#eee9e0', hair: '#faf7ef', weapon: 'bolt', size: 1.04, cape: '#2d303b', beard: '#faf7ef', cloud: '#6a7492', wreath: '#f2bd45', eyes: '#8fe6ff' },
  }),
  tallow: H({
    name: 'Wraith King', title: 'Ostarion', roles: ['Carry', 'Tank'], attr: 'str', melee: true, complexity: 1,
    str: [23, 3.2], agi: [16, 1.5], int: [16, 1.5], dmg: [38, 42], armor: 1, regen: 0.5, ms: 310, range: 150, bat: 1.75, atkPoint: 0.45,
    abilities: ['hot_wax', 'hearth_glow', 'bright_flare', 'relight'],
    skill: 'QEWEQREEQQRWWWR',
    start: ['tango', 'gauntlets', 'quelling', 'ring_prot'],
    build: ['boots', 'bracer', 'phase_boots', 'fury_axe', 'corruptor', 'spellbreaker', 'cuirass', 'executioner'],
    blurb: 'Stuns, strikes hard and gets up again after dying.',
    look: { body: '#6e1c3e', trim: '#f3bd42', skin: '#0c0a18', hair: '#0c0a18', weapon: 'longsword', size: 1.12, cape: '#6e1c3e', mist: '#9fc4ff', ermine: '#f7f3ea', crown: '#f3bd42', eyes: '#c4ecff' },
  }),
  barnacle: H({
    name: 'Tidehunter', title: 'Leviathan', roles: ['Tank', 'Initiator'], attr: 'str', melee: true, complexity: 2,
    str: [25, 3.3], agi: [14, 1.5], int: [19, 1.7], dmg: [27, 33], armor: 1, regen: 0.5, ms: 295, range: 150, bat: 1.7, atkPoint: 0.45,
    abilities: ['brine_jet', 'barnacled_shell', 'claw_sweep', 'undertow'],
    skill: 'EWEQEREWWWRQQQR',
    start: ['tango', 'gauntlets', 'ring_prot', 'branch', 'branch'],
    build: ['boots', 'bracer', 'phase_boots', 'blink', 'hood', 'cuirass', 'warding_pipe', 'frostguard', 'titan_heart'],
    blurb: 'Hard to hurt and hard to hold. Ravage stops a whole team at once.',
    look: { body: '#5f7f9c', trim: '#33475f', skin: '#5f7f9c', hair: '#33475f', weapon: 'anchor', size: 1.22, hammer: '#5f7f9c', fin: '#33475f', eyes: '#ffd23c' },
  }),
  zilk: H({
    name: 'Riki', title: 'Rikimaru', roles: ['Ganker', 'Escape'], attr: 'agi', melee: true, complexity: 2,
    str: [18, 2.5], agi: [26, 2.5], int: [14, 1.4], dmg: [22, 26], armor: 2, regen: 2, ms: 315, range: 150, bat: 1.7, atkPoint: 0.3,
    abilities: ['ink_cloud', 'tongue_snatch', 'backstab', 'change_colour'],
    skill: 'WEWQWRWEEERQQQR',
    start: ['tango', 'slippers', 'quelling', 'branch'],
    build: ['boots', 'wraith_band', 'power_treads', 'corruptor', 'sange_yasha', 'skullcracker', 'windrider', 'executioner'],
    blurb: 'Invisible until he strikes, usually from behind. Casters are helpless in his smoke.',
    look: { body: '#3b3358', trim: '#6a5f8c', skin: '#2fb7a6', hood: '#3b3358', weapon: 'daggers', size: 0.96, tail: '#4a6ad0', scarf: '#a08ae0', turrets: '#2fb7a6', eyes: '#ffc22e' },
  }),
  bryony: H({
    name: 'Viper', title: 'Netherdrake', roles: ['Carry', 'Duelist'], attr: 'agi', melee: false, complexity: 1,
    str: [20, 2.4], agi: [22, 2.6], int: [17, 2.0], dmg: [22, 24], armor: 0, regen: 0.25, ms: 285, range: 550, bat: 1.7, atkPoint: 0.33, as: 110, proj: 'venom', projSpeed: 1200,
    abilities: ['poison_darts', 'nettle_patch', 'thornskin', 'deep_thorn'],
    skill: 'QEQWQRQEEERWWWR',
    start: ['tango', 'slippers', 'circlet', 'branch'],
    build: ['boots', 'wraith_band', 'power_treads', 'hood', 'swift_blade', 'eye_of_winter', 'windrider', 'executioner'],
    blurb: 'Poison in every attack and on the ground. Hitting back only makes it worse.',
    look: { body: '#f2c21f', trim: '#b4431c', hair: '#fff0a0', coil: true, size: 1, eyes: '#c8ff3a' },
  }),
  grimbrok: H({
    name: 'Ursa', title: 'Ulfsaar', roles: ['Carry', 'Duelist'], attr: 'agi', melee: true, complexity: 1,
    str: [24, 3.3], agi: [18, 2.6], int: [16, 1.5], dmg: [25, 29], armor: 4, regen: 1.5, ms: 325, range: 150, bat: 1.7, atkPoint: 0.3,
    abilities: ['ground_pound', 'frenzy', 'open_wounds', 'too_angry'],
    skill: 'EWEQERWEWWRQQQR',
    start: ['tango', 'slippers', 'quelling', 'ring_prot'],
    build: ['boots', 'wraith_band', 'phase_boots', 'blink', 'skullcracker', 'corruptor', 'spellbreaker', 'vampire_blade'],
    blurb: 'Every blow on the same target hurts more than the last. Few survive the sixth.',
    look: { body: '#262a3c', trim: '#6e4526', skin: '#343950', hair: '#262a3c', muzzle: '#cdd8f4', weapon: 'paws', size: 1.14, stellar: '#fff1b4', eyes: '#ffe48a' },
  }),
  hopscotch: H({
    name: 'Luna', title: 'the Moon Rider', roles: ['Carry', 'Nuker'], attr: 'agi', melee: false, complexity: 1,
    str: [21, 2.2], agi: [24, 3.3], int: [18, 1.9], dmg: [21, 27], armor: 0, regen: 0.25, ms: 325, range: 330, bat: 1.7, atkPoint: 0.35, proj: 'glaive', projSpeed: 1000,
    abilities: ['lucent_beam', 'bouncing_rings', 'lunar_blessing', 'curtain_call'],
    skill: 'QWQWQRQEWEREEWR',
    start: ['tango', 'slippers', 'circlet', 'branch'],
    build: ['boots', 'wraith_band', 'power_treads', 'storm_edge', 'swift_blade', 'executioner', 'windrider', 'eye_of_winter'],
    blurb: 'Glaives bounce through whole waves, moonlight does the rest.',
    look: { body: '#4a2a86', trim: '#cbb8ff', skin: '#d9b49a', hair: '#dfe4f6', weapon: 'crescents', size: 0.98, mane: 1.1, moon: '#e0cd98', tiara: '#f4e6b4', eyes: '#6a4ad0' },
  }),
  witch_doctor: H({
    name: 'Witch Doctor', title: 'Zharvakko', roles: ['Support', 'Healer', 'Disabler'], attr: 'int', melee: false, complexity: 2,
    str: [20, 2.1], agi: [13, 1.4], int: [22, 3.1], dmg: [26, 36], armor: 0, regen: 0.25, ms: 300, range: 550, bat: 1.7, atkPoint: 0.4, proj: 'spirit', projSpeed: 1200,
    abilities: ['paralyzing_cask', 'voodoo_restoration', 'maledict', 'death_ward'],
    skill: 'QEQWQRQEEERWWWR',
    start: ['tango', 'clarity', 'clarity', 'mantle', 'branch', 'branch', 'ward'],
    build: ['boots', 'wand', 'arcane_boots', 'aether_lens', 'force_staff', 'guardian_helm', 'archmage_scepter', 'spellbreaker', 'hex_scythe'],
    blurb: 'Heals his friends, curses his enemies and holds them down while his ward does the rest.',
    look: { body: '#6b4a86', trim: '#d8a848', skin: '#5fae3a', hair: '#e0408a', weapon: 'crook', size: 0.98, toadstool: '#e0408a', spots: '#fff0dc', eyes: '#ffd23c' },
  }),
  jakiro: H({
    name: 'Jakiro', title: 'the Twin Head Dragon', roles: ['Support', 'Nuker', 'Disabler'], attr: 'int', melee: false, complexity: 2,
    str: [25, 2.8], agi: [15, 1.2], int: [26, 3.3], dmg: [27, 35], armor: 1, regen: 0.25, ms: 290, range: 400, bat: 1.7, atkPoint: 0.4, proj: 'twinbreath', projSpeed: 1100,
    abilities: ['dual_breath', 'ice_path', 'liquid_fire', 'macropyre'],
    skill: 'QEQWQRQEEERWWWR',
    start: ['tango', 'clarity', 'clarity', 'mantle', 'branch', 'branch', 'ward'],
    build: ['boots', 'wand', 'arcane_boots', 'force_staff', 'cyclone_scepter', 'aether_lens', 'archmage_scepter', 'frostguard', 'core_of_echoes'],
    blurb: 'Two heads, two tempers. One lays down ice to catch the enemy, the other one sets it all on fire.',
    look: { body: '#4fa8d8', trim: '#e8502a', hair: '#eafaff', drake: true, size: 1.12, eyes: '#ffe08a' },
  }),
};
