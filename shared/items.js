// Item data. `props` use the same keys as buffs (see server/sim/unit.js).
// Items with `from` are assembled from components; `recipe` is the extra combine cost.
// cost is filled in automatically for assembled items.

/** Shared by the ring and the boots made from it: one id, so that carrying both gives it once. */
const BASILIUS = { id: 'ring_basilius', radius: 1200, team: 'ally', props: { mpRegen: 1 } };

export const ITEMS = {
  // --- consumables ---------------------------------------------------------------------------
  tango: {
    name: 'Tango', cost: 90, icon: 'shiny-apple', color: '#5fae3c', cat: 'consumable', charges: 3, stack: true,
    active: { target: 'none', cd: 0.5, bot: 'heal' }, v: { heal: 115, duration: 16 },
    desc: 'Active: restores {heal} health over {duration}s. Not interrupted by damage. 3 charges.',
  },
  salve: {
    name: 'Healing Salve', cost: 110, icon: 'health-potion', color: '#3fbf5f', cat: 'consumable', charges: 1, stack: true,
    active: { target: 'unit', on: 'ally', range: 350, cd: 0.5 }, v: { heal: 400, duration: 10 },
    desc: 'Active: restores {heal} health over {duration}s to you or an ally. Ends when hit by a hero or tower.',
  },
  clarity: {
    name: 'Clarity', cost: 50, icon: 'round-potion', color: '#4f8fe8', cat: 'consumable', charges: 1, stack: true,
    active: { target: 'unit', on: 'ally', range: 350, cd: 0.5 }, v: { mana: 180, duration: 20 },
    desc: 'Active: restores {mana} mana over {duration}s to you or an ally. Ends when hit by a hero or tower.',
  },
  mango: {
    name: 'Enchanted Mango', cost: 65, icon: 'shiny-apple', color: '#e8902a', cat: 'consumable', charges: 1, stack: true,
    active: { target: 'unit', on: 'ally', range: 400, cd: 0.5 }, v: { mana: 100 },
    desc: 'Active: instantly restores {mana} mana to you or an ally.',
  },
  ward: {
    name: 'Observer Ward', cost: 60, icon: 'eyeball', color: '#e8c84a', cat: 'consumable', charges: 1, stack: true,
    active: { target: 'point', range: 500, cd: 1 }, v: { vision: 1300, duration: 300 },
    desc: 'Active: plants an invisible ward that grants vision ({vision} radius) for {duration}s. Also reveals invisible units and enemy wards within 500.',
  },
  sentry: {
    name: 'Sentry Ward', cost: 50, icon: 'eyeball', color: '#4aa8f0', cat: 'consumable', charges: 1, stack: true,
    active: { target: 'point', range: 500, cd: 1 }, v: { radius: 1000, duration: 420 },
    desc: 'Active: plants an invisible ward that reveals invisible units and enemy wards within {radius} for {duration}s. It hardly sees anything else by itself.',
  },
  dust: {
    name: 'Dust of Appearance', cost: 80, icon: 'powder', color: '#c9b0e0', cat: 'consumable', charges: 2, stack: true,
    active: { target: 'none', cd: 20 }, v: { radius: 950, duration: 10, slow: 20 },
    desc: 'Active: reveals invisible enemies within {radius} and slows them by {slow}% for {duration}s. 2 charges.',
  },

  // --- basic attributes ------------------------------------------------------------------------
  branch: { name: 'Iron Branch', cost: 50, icon: 'tree-branch', color: '#8a9a5a', cat: 'basic', props: { all: 1 } },
  gauntlets: { name: 'Gauntlets of Strength', cost: 140, icon: 'gauntlet', color: '#c0503a', cat: 'basic', props: { str: 3 } },
  slippers: { name: 'Slippers of Agility', cost: 140, icon: 'leather-boot', color: '#4fae5a', cat: 'basic', props: { agi: 3 } },
  mantle: { name: 'Mantle of Intelligence', cost: 140, icon: 'cape', color: '#4f7fd0', cat: 'basic', props: { int: 3 } },
  circlet: { name: 'Circlet', cost: 155, icon: 'jewel-crown', color: '#c9a94a', cat: 'basic', props: { all: 2 } },
  belt: { name: 'Belt of Strength', cost: 450, icon: 'belt', color: '#c0503a', cat: 'basic', props: { str: 6 } },
  band: { name: 'Band of Elvenskin', cost: 450, icon: 'headband-knot', color: '#4fae5a', cat: 'basic', props: { agi: 6 } },
  robe: { name: 'Robe of the Magi', cost: 450, icon: 'robe', color: '#4f7fd0', cat: 'basic', props: { int: 6 } },
  ogre_axe: { name: 'Ogre Axe', cost: 1000, icon: 'battered-axe', color: '#c0503a', cat: 'basic', props: { str: 10 } },
  alacrity_blade: { name: 'Blade of Alacrity', cost: 1000, icon: 'curvy-knife', color: '#4fae5a', cat: 'basic', props: { agi: 10 } },
  wizard_staff: { name: 'Staff of Wizardry', cost: 1000, icon: 'wizard-staff', color: '#4f7fd0', cat: 'basic', props: { int: 10 } },
  ultimate_orb: { name: 'Ultimate Orb', cost: 2050, icon: 'orb-wand', color: '#d08ae0', cat: 'basic', props: { all: 10 } },
  reaver: { name: 'Reaver', cost: 2800, icon: 'sharp-axe', color: '#e0503a', cat: 'basic', props: { str: 25 } },
  eaglesong: { name: 'Eaglesong', cost: 2800, icon: 'feather', color: '#5fd06a', cat: 'basic', props: { agi: 25 } },
  mystic_staff: { name: 'Mystic Staff', cost: 2800, icon: 'crystal-wand', color: '#5f9ff0', cat: 'basic', props: { int: 25 } },

  // --- basic weapons -----------------------------------------------------------------------------
  quelling: { name: 'Quelling Blade', cost: 100, icon: 'hatchet', color: '#a08a6a', cat: 'basic', props: { creepDmg: 10 }, desc: '+10 damage against creeps. Makes last-hitting easier.' },
  attack_blades: { name: 'Blades of Attack', cost: 450, icon: 'crossed-swords', color: '#b0b0b8', cat: 'basic', props: { dmg: 9 } },
  haste_gloves: { name: 'Gloves of Haste', cost: 450, icon: 'gloves', color: '#c9a04a', cat: 'basic', props: { as: 20 } },
  broadsword: { name: 'Broadsword', cost: 1000, icon: 'broadsword', color: '#b0b0b8', cat: 'basic', props: { dmg: 15 } },
  claymore: { name: 'Claymore', cost: 1350, icon: 'two-handed-sword', color: '#b0b0b8', cat: 'basic', props: { dmg: 20 } },
  mithril_hammer: { name: 'Mithril Hammer', cost: 1600, icon: 'warhammer', color: '#8fb0c9', cat: 'basic', props: { dmg: 24 } },
  hyperstone: { name: 'Hyperstone', cost: 2000, icon: 'minerals', color: '#e08a3a', cat: 'basic', props: { as: 55 } },
  demon_edge: { name: 'Demon Edge', cost: 2200, icon: 'bloody-sword', color: '#d04050', cat: 'basic', props: { dmg: 40 } },
  sacred_relic: { name: 'Sacred Relic', cost: 3600, icon: 'relic-blade', color: '#f0d070', cat: 'basic', props: { dmg: 60 } },
  morbid_mask: { name: 'Morbid Mask', cost: 900, icon: 'vampire-dracula', color: '#a02a3a', cat: 'basic', props: { lifesteal: 15 } },

  // --- basic defence & regeneration -----------------------------------------------------------------
  ring_prot: { name: 'Ring of Protection', cost: 175, icon: 'ring', color: '#a0b0c0', cat: 'basic', props: { armor: 2 } },
  ring_regen: { name: 'Ring of Regen', cost: 175, icon: 'power-ring', color: '#5fbf6a', cat: 'basic', props: { hpRegen: 1.5 } },
  sages_mask: { name: "Sage's Mask", cost: 175, icon: 'tribal-mask', color: '#6a8fe0', cat: 'basic', props: { mpRegen: 0.8 } },
  chainmail: { name: 'Chainmail', cost: 550, icon: 'chain-mail', color: '#a0b0c0', cat: 'basic', props: { armor: 4 } },
  platemail: { name: 'Platemail', cost: 1400, icon: 'breastplate', color: '#b8c4d0', cat: 'basic', props: { armor: 10 } },
  ring_tarrasque: { name: 'Ring of Tarrasque', cost: 1700, icon: 'fire-ring', color: '#e0503a', cat: 'basic', props: { hpRegen: 12 } },
  cloak: { name: 'Cloak', cost: 800, icon: 'cloak', color: '#7f5fc0', cat: 'basic', props: { mr: 20 } },
  ring_health: { name: 'Ring of Health', cost: 825, icon: 'fire-ring', color: '#5fbf6a', cat: 'basic', props: { hpRegen: 6 } },
  void_stone: { name: 'Void Stone', cost: 825, icon: 'crystal-ball', color: '#5a5fc0', cat: 'basic', props: { mpRegen: 2.2 } },
  vitality_booster: { name: 'Vitality Booster', cost: 1000, icon: 'heart-drop', color: '#d0404a', cat: 'basic', props: { hp: 250 } },
  wizard_hat: { name: 'Wizard Hat', cost: 250, icon: 'hood', color: '#e0d0a0', cat: 'basic', props: { mp: 125 } },
  energy_booster: { name: 'Energy Booster', cost: 800, icon: 'water-drop', color: '#4a7fe0', cat: 'basic', props: { mp: 250 } },
  point_booster: { name: 'Point Booster', cost: 1200, icon: 'star-swirl', color: '#a05fd0', cat: 'basic', props: { hp: 175, mp: 175 } },
  wind_lace: { name: 'Wind Lace', cost: 225, icon: 'headband-knot', color: '#60d0d0', cat: 'basic', v: { ms: 15 }, desc: 'Passive: +{ms} movement speed. Several Wind Laces do not stack.' },
  boots: { name: 'Boots of Speed', cost: 500, icon: 'boots', color: '#a0703f', cat: 'basic', props: { boots: 45 } },
  magic_stick: {
    name: 'Magic Stick', cost: 200, icon: 'fairy-wand', color: '#50c0b0', cat: 'basic', stick: 10,
    active: { target: 'none', cd: 13 }, v: { per: 15, max: 10 },
    desc: 'Gains a charge when a visible enemy casts a spell nearby (max {max}). Active: restores {per} health and mana per charge.',
  },

  bottle: {
    name: 'Bottle', cost: 675, icon: 'round-potion', color: '#3fc0d8', cat: 'support', flask: 3,
    active: { target: 'none', cd: 0.5 }, v: { heal: 110, mana: 60, duration: 2.7, store: 90 },
    desc: 'Active: restores {heal} health and {mana} mana over {duration}s. Ends when hit by a hero or tower. Your fountain refills its 3 charges. A rune you pick up refills it too and is kept inside for up to {store}s: use the Bottle to release it.',
  },

  // --- early upgrades --------------------------------------------------------------------------------
  wand: {
    name: 'Magic Wand', from: ['magic_stick', 'branch', 'branch'], recipe: 150, icon: 'lunar-wand', color: '#50d0b0', cat: 'support', stick: 20,
    props: { all: 3 }, active: { target: 'none', cd: 13 }, v: { per: 15, max: 20 },
    desc: 'Gains a charge when a visible enemy casts a spell nearby (max {max}). Active: restores {per} health and mana per charge.',
  },
  bracer: { name: 'Bracer', from: ['circlet', 'gauntlets'], recipe: 210, icon: 'bracer', color: '#c0503a', cat: 'support', props: { str: 5, agi: 2, int: 2, dmg: 3, hpRegen: 1 } },
  wraith_band: { name: 'Wraith Band', from: ['circlet', 'slippers'], recipe: 210, icon: 'bracers', color: '#4fae5a', cat: 'support', props: { agi: 5, str: 2, int: 2, as: 5, armor: 1.5 } },
  null_talisman: { name: 'Null Talisman', from: ['circlet', 'mantle'], recipe: 210, icon: 'gem-pendant', color: '#4f7fd0', cat: 'support', props: { int: 5, str: 2, agi: 2, spellAmp: 3, mpRegen: 0.6 } },
  ring_basilius: {
    name: 'Ring of Basilius', from: ['sages_mask'], recipe: 250, icon: 'ring', color: '#9080f0', cat: 'support',
    props: { mpRegen: 0.25 }, aura: BASILIUS,
    desc: 'Aura: allies within 1200 gain +1 mana regeneration.',
  },
  power_treads: {
    name: 'Power Treads', from: ['boots', 'haste_gloves', 'belt'], recipe: 0, icon: 'metal-boot', color: '#d0a04a', cat: 'support',
    props: { boots: 45, as: 25, chosen: 10 }, active: { target: 'none', cd: 0.5 },
    desc: 'Active: switches the chosen attribute from strength to intelligence to agility. Starts with the main attribute of your hero.',
  },
  phase_boots: {
    name: 'Phase Boots', from: ['boots', 'attack_blades', 'chainmail'], recipe: 0, icon: 'wingfoot', color: '#c0c8d0', cat: 'support',
    props: { boots: 45, dmg: 18, armor: 4 }, active: { target: 'none', cd: 8 }, v: { ms: 20, duration: 3 },
    desc: 'Active: +{ms}% movement speed and walk through units for {duration}s.',
  },
  tranquil_boots: {
    name: 'Tranquil Boots', from: ['boots', 'wind_lace', 'ring_regen'], recipe: 0, icon: 'leather-boot', color: '#5fbf6a', cat: 'support',
    props: { boots: 45 }, v: { ms: 65, regen: 14, rest: 13 },
    desc: 'Passive: +{ms} movement speed instead of +45, and {regen} health per second. Attacking or being hurt by an enemy hero turns this off for {rest}s.',
  },
  arcane_boots: {
    name: 'Arcane Boots', from: ['boots', 'ring_basilius', 'wizard_hat'], recipe: 325, icon: 'boot-prints', color: '#5f8ff0', cat: 'support',
    props: { boots: 45, mp: 150, mpRegen: 0.25 }, aura: BASILIUS, active: { target: 'none', cd: 50 }, v: { mana: 150, radius: 1200 },
    desc: 'Active: restores {mana} mana to all allied heroes within {radius}. Aura: +1 mana regeneration.',
  },
  travel_boots: {
    name: 'Boots of Travel', from: ['boots'], recipe: 2000, icon: 'winged-leg', color: '#7fd0f0', cat: 'support',
    props: { boots: 95, tp: 1 },
    desc: 'Town Portal cooldown is halved and it can also target allied lane creeps.',
  },
  travel_boots_2: {
    name: 'Boots of Travel 2', from: ['travel_boots'], recipe: 2000, icon: 'winged-leg', color: '#e0b040', cat: 'support',
    props: { boots: 120, tp: 2 },
    desc: 'Town Portal cooldown is halved and it can also target allied lane creeps and heroes. It follows a hero who moves.',
  },
  ogre_blade: { name: 'Sange', from: ['ogre_axe', 'belt'], recipe: 600, icon: 'croc-sword', color: '#d0503a', cat: 'weapon', props: { str: 16, statusRes: 16, dmg: 8 } },
  swift_blade: { name: 'Yasha', from: ['alacrity_blade', 'band'], recipe: 600, icon: 'saber-slash', color: '#5fc06a', cat: 'weapon', props: { agi: 16, as: 15, msPct: 8 } },
  sange_yasha: { name: 'Sange and Yasha', from: ['ogre_blade', 'swift_blade'], recipe: 0, icon: 'crossed-sabres', color: '#e0a84a', cat: 'weapon', props: { str: 16, agi: 16, statusRes: 20, dmg: 10, as: 20, msPct: 10 } },
  sages_focus: { name: 'Kaya', from: ['wizard_staff', 'robe'], recipe: 600, icon: 'crescent-staff', color: '#5f8ff0', cat: 'caster', props: { int: 16, spellAmp: 12, mpRegen: 1.2 } },

  // --- support & utility --------------------------------------------------------------------------------
  hood: { name: 'Hood of Defiance', from: ['cloak', 'ring_health'], recipe: 0, icon: 'hood', color: '#7f5fc0', cat: 'armor', props: { mr: 25, hpRegen: 8 } },
  warding_pipe: {
    name: 'Pipe of Insight', from: ['hood', 'sages_mask', 'ring_regen'], recipe: 1200, icon: 'smoking-pipe', color: '#a08fe0', cat: 'support',
    props: { mr: 28, hpRegen: 9, mpRegen: 1.5 }, active: { target: 'none', cd: 60, mana: 100 }, v: { absorb: 400, duration: 12, radius: 1000 },
    desc: 'Active: allied heroes within {radius} gain a shield that absorbs {absorb} magic damage for {duration}s.',
  },
  bulwark: {
    name: 'Vanguard', from: ['ring_health', 'vitality_booster'], recipe: 0, icon: 'checked-shield', color: '#c08a4a', cat: 'armor',
    props: { hp: 250, hpRegen: 7, block: 64 },
    desc: '60% chance to block 64 damage from attacks (32 for ranged heroes).',
  },
  blood_banner: {
    name: "Vladmir's Offering", from: ['morbid_mask', 'ring_prot', 'sages_mask'], recipe: 1000, icon: 'devil-mask', color: '#c02a3a', cat: 'support',
    props: {}, aura: { radius: 1200, team: 'ally', props: { lifesteal: 15, dmgPct: 15, armor: 3, mpRegen: 1.5 } },
    desc: 'Aura: allies within 1200 gain 15% lifesteal, +15% attack damage, +3 armor and +1.5 mana regeneration.',
  },
  guardian_helm: {
    name: 'Mekansm', from: ['chainmail', 'ring_regen', 'ring_regen'], recipe: 900, icon: 'clockwork', color: '#60c080', cat: 'support',
    props: { armor: 4, hpRegen: 1.5 }, aura: { radius: 1200, team: 'ally', props: { hpRegen: 2.5, armor: 1 } },
    active: { target: 'none', cd: 55, mana: 110 }, v: { heal: 275, radius: 1200 },
    desc: 'Active: heals allies within {radius} for {heal}. Aura: +2.5 health regeneration, +1 armor.',
  },
  force_staff: {
    name: 'Force Staff', from: ['wizard_staff', 'ring_regen'], recipe: 1000, icon: 'push', color: '#50b0e0', cat: 'caster',
    props: { int: 10, hpRegen: 2.5 }, active: { target: 'unit', on: 'any', range: 750, cd: 20, mana: 100 }, v: { push: 600 },
    desc: 'Active: pushes any unit {push} units in the direction it is facing. Works on yourself.',
  },
  cyclone_scepter: {
    name: "Eul's Scepter of Divinity", from: ['wizard_staff', 'void_stone'], recipe: 700, icon: 'tornado', color: '#a0d0e0', cat: 'caster',
    props: { int: 10, mpRegen: 2.5, ms: 20 }, active: { target: 'unit', on: 'enemyOrSelf', range: 575, cd: 23, mana: 175 }, v: { duration: 2.5 },
    desc: 'Active: sweeps an enemy (or yourself) into the air for {duration}s, making it invulnerable and helpless.',
  },
  aether_lens: { name: 'Aether Lens', from: ['energy_booster', 'void_stone'], recipe: 650, icon: 'magnifying-glass', color: '#70a0f0', cat: 'caster', props: { mp: 350, mpRegen: 2.5, castRange: 200 }, desc: '+200 cast range.' },
  blink: {
    name: 'Blink Dagger', cost: 2250, icon: 'plain-dagger', color: '#50a0f0', cat: 'support',
    active: { target: 'point', range: 1200, cd: 14, anywhere: true }, shared: 'blink', v: { block: 3 },
    desc: 'Active: teleport up to 1200 units. Cannot be used within {block}s of taking damage from a hero.',
  },
  overwhelming_blink: {
    name: 'Overwhelming Blink', from: ['blink', 'reaver'], recipe: 1500, icon: 'plain-dagger', color: '#e0502a', cat: 'support',
    props: { str: 25 }, active: { target: 'point', range: 1200, cd: 14, anywhere: true }, shared: 'blink',
    v: { block: 3, radius: 800, damage: 200, slow: 50, as: 50, duration: 6 },
    desc: 'Active: teleport up to 1200 units. Cannot be used within {block}s of taking damage from a hero. Where you land, enemies within {radius} take {damage} damage and lose {slow}% movement speed and {as} attack speed for {duration}s.',
  },
  swift_blink: {
    name: 'Swift Blink', from: ['blink', 'eaglesong'], recipe: 1500, icon: 'plain-dagger', color: '#6fd03a', cat: 'support',
    props: { agi: 25 }, active: { target: 'point', range: 1200, cd: 14, anywhere: true }, shared: 'blink',
    v: { block: 3, ms: 40, bonus: 35, duration: 6 },
    desc: 'Active: teleport up to 1200 units. Cannot be used within {block}s of taking damage from a hero. Then +{ms}% movement speed and +{bonus} agility for {duration}s.',
  },
  arcane_blink: {
    name: 'Arcane Blink', from: ['blink', 'mystic_staff'], recipe: 1500, icon: 'plain-dagger', color: '#a05af0', cat: 'support',
    props: { int: 25 }, active: { target: 'point', range: 1200, cd: 14, anywhere: true }, shared: 'blink',
    v: { block: 3, less: 30, amp: 15, duration: 6 },
    desc: 'Active: teleport up to 1200 units. Cannot be used within {block}s of taking damage from a hero. Then {less}% less cooldown and +{amp}% spell damage for {duration}s.',
  },

  // --- caster artifacts -------------------------------------------------------------------------------------
  ruin_rod: {
    name: 'Dagon', from: ['wizard_staff', 'robe'], recipe: 1300, icon: 'lightning-tear', color: '#f04a3a', cat: 'caster',
    props: { int: 14, spellAmp: 4 }, active: { target: 'unit', on: 'enemy', range: 750, cd: 24, mana: 160 }, v: { damage: 500 },
    desc: 'Active: zaps an enemy for {damage} magic damage.',
  },
  thornbloom: {
    name: 'Orchid Malevolence', from: ['wizard_staff', 'claymore', 'void_stone'], recipe: 400, icon: 'rose', color: '#e05a9a', cat: 'caster',
    props: { dmg: 30, as: 40, mpRegen: 3, int: 6 }, active: { target: 'unit', on: 'enemy', range: 800, cd: 19, mana: 100 }, v: { duration: 5, amp: 30 },
    desc: 'Active: silences an enemy for {duration}s. When it ends, {amp}% of the damage taken is dealt again.',
  },
  frostguard: {
    name: "Shiva's Guard", from: ['platemail', 'mystic_staff'], recipe: 650, icon: 'ice-shield', color: '#70c8f0', cat: 'armor',
    props: { int: 30, armor: 15 }, aura: { radius: 900, team: 'enemy', props: { as: -40 } },
    active: { target: 'none', cd: 27, mana: 100 }, v: { damage: 200, slow: 40, duration: 4, radius: 900 },
    desc: 'Active: a frost wave hits enemies within {radius} for {damage} damage and slows them by {slow}% for {duration}s. Aura: enemies lose 40 attack speed.',
  },
  hex_scythe: {
    name: 'Scythe of Vyse', from: ['mystic_staff', 'ultimate_orb', 'void_stone'], recipe: 0, icon: 'scythe', color: '#a0e070', cat: 'caster',
    props: { int: 35, all: 10, mpRegen: 7 }, active: { target: 'unit', on: 'enemy', range: 750, cd: 22, mana: 200 }, v: { duration: 3 },
    desc: 'Active: turns an enemy into a toad for {duration}s.',
  },
  core_of_echoes: { name: 'Octarine Core', from: ['point_booster', 'mystic_staff', 'energy_booster'], recipe: 0, icon: 'gem-chain', color: '#d070e0', cat: 'caster', props: { int: 25, hp: 450, mp: 500, cdr: 25, spellLifesteal: 12 }, desc: 'Reduces all cooldowns by 25%.' },
  archmage_scepter: {
    name: "Aghanim's Scepter", from: ['point_booster', 'ogre_axe', 'alacrity_blade', 'wizard_staff'], recipe: 0, icon: 'winged-scepter', color: '#60b0ff', cat: 'caster',
    props: { all: 10, hp: 175, mp: 175, ultCdr: 25, ultAmp: 20 },
    desc: 'Your ultimate has 25% less cooldown and deals 20% more damage.',
  },

  // --- armor artifacts -------------------------------------------------------------------------------------------
  linkens_sphere: {
    name: "Linken's Sphere", from: ['ultimate_orb', 'ring_health', 'void_stone'], recipe: 1100, icon: 'shield-reflect', color: '#50d8c8', cat: 'support',
    props: { all: 15, hpRegen: 7, mpRegen: 2.5 }, active: { target: 'unit', on: 'ally', other: true, range: 700, cd: 14 }, v: { every: 14, duration: 14 },
    desc: 'Passive: blocks a spell or item that an enemy aims at you, once every {every}s. Active: gives this protection to an allied hero for {duration}s. You are without it until the cooldown ends.',
  },
  thorn_mail: {
    name: 'Blade Mail', from: ['chainmail', 'broadsword'], recipe: 600, icon: 'spiked-armor', color: '#b0603a', cat: 'armor',
    props: { armor: 7, dmg: 26 }, active: { target: 'none', cd: 25, mana: 25 }, v: { reflect: 80, duration: 4.5 },
    desc: 'Active: for {duration}s, {reflect}% of the damage you take is also dealt to the attacker.',
  },
  spellbreaker: {
    name: 'Black King Bar', from: ['ogre_axe', 'mithril_hammer'], recipe: 1400, icon: 'obelisk', color: '#e0b040', cat: 'armor',
    props: { str: 10, dmg: 24 }, active: { target: 'none', cd: 75 }, v: { duration: [8, 7, 6, 5] },
    desc: 'Active: dispels debuffs and grants spell immunity for 8s. Each use shortens it by 1s, down to 5s.',
  },
  cuirass: {
    name: 'Assault Cuirass', from: ['platemail', 'hyperstone', 'chainmail'], recipe: 1150, icon: 'lamellar', color: '#d0a050', cat: 'armor',
    props: { as: 30, armor: 10 },
    auras: [{ radius: 1200, team: 'ally', props: { as: 25, armor: 5 }, buildings: true }, { radius: 1200, team: 'enemy', props: { armor: -5 }, buildings: true }],
    desc: 'Aura: allies gain +25 attack speed and +5 armor; enemies lose 5 armor.',
  },
  titan_heart: { name: 'Heart of Tarrasque', from: ['reaver', 'ring_tarrasque'], recipe: 500, icon: 'heart-organ', color: '#e03a3a', cat: 'armor', props: { str: 40, hp: 250, hpRegenPct: 1.2 }, desc: 'Regenerates 1.2% of maximum health per second.' },

  // --- weapons --------------------------------------------------------------------------------------------------------
  fury_axe: {
    name: 'Battle Fury', from: ['broadsword', 'claymore', 'ring_health', 'void_stone'], recipe: 100, icon: 'battle-axe', color: '#e07030', cat: 'weapon',
    props: { dmg: 45, hpRegen: 7, mpRegen: 2.7, cleave: 50, creepDmg: 25 },
    desc: 'Melee attacks cleave for 50% damage. +25 damage against creeps.',
  },
  crystal_edge: { name: 'Crystalys', from: ['attack_blades', 'broadsword'], recipe: 500, icon: 'shard-sword', color: '#f07050', cat: 'weapon', props: { dmg: 30 }, crit: [30, 160], desc: '30% chance to deal 160% damage.' },
  executioner: { name: 'Daedalus', from: ['crystal_edge', 'demon_edge'], recipe: 1000, icon: 'crossbow', color: '#ff4a3a', cat: 'weapon', props: { dmg: 80 }, crit: [30, 225], desc: '30% chance to deal 225% damage.' },
  corruptor: { name: 'Desolator', from: ['mithril_hammer', 'broadsword'], recipe: 900, icon: 'dripping-sword', color: '#d04a80', cat: 'weapon', props: { dmg: 50 }, v: { armor: 6, duration: 7 }, desc: 'Attacks reduce armor by {armor} for {duration}s. Also works on buildings.' },
  skullcracker: { name: 'Skull Basher', from: ['mithril_hammer', 'belt'], recipe: 825, icon: 'spiked-mace', color: '#c0a080', cat: 'weapon', props: { dmg: 25, str: 8 }, v: { chance: 25, stun: 1.1 }, desc: '{chance}% chance on hit (10% for ranged) to stun for {stun}s. 2.5s cooldown.' },
  storm_edge: { name: 'Maelstrom', from: ['mithril_hammer', 'haste_gloves'], recipe: 700, icon: 'lightning-saber', color: '#60b0f0', cat: 'weapon', props: { dmg: 24, as: 20 }, v: { chance: 30, damage: 130, targets: 4 }, desc: '{chance}% chance on hit to release chain lightning: {damage} magic damage to {targets} enemies.' },
  thunderlord: { name: 'Mjollnir', from: ['storm_edge', 'hyperstone'], recipe: 900, icon: 'thor-hammer', color: '#40a0ff', cat: 'weapon', props: { dmg: 24, as: 75 }, v: { chance: 30, damage: 180, targets: 8 }, desc: '{chance}% chance on hit to release chain lightning: {damage} magic damage to {targets} enemies.' },
  truestrike: { name: 'Monkey King Bar', from: ['demon_edge', 'hyperstone'], recipe: 600, icon: 'bo', color: '#f0c050', cat: 'weapon', props: { dmg: 40, as: 45 }, v: { chance: 80, damage: 70 }, desc: '{chance}% chance on attack to pierce evasion and deal {damage} bonus magic damage.' },
  windrider: { name: 'Butterfly', from: ['eaglesong', 'claymore'], recipe: 1250, icon: 'butterfly', color: '#60e090', cat: 'weapon', props: { agi: 30, dmg: 25, as: 30, evasion: 35 }, desc: '35% evasion.' },
  eye_of_winter: { name: 'Eye of Skadi', from: ['ultimate_orb', 'ultimate_orb', 'point_booster'], recipe: 0, icon: 'frozen-orb', color: '#80d0ff', cat: 'weapon', props: { all: 22, hp: 225, mp: 225 }, v: { slow: 32, as: 30, duration: 2.5 }, desc: 'Attacks slow movement by {slow}% and attack speed by {as} for {duration}s.' },
  sunfire: { name: 'Radiance', from: ['sacred_relic'], recipe: 1100, icon: 'shining-sword', color: '#ffb030', cat: 'weapon', props: { dmg: 55, evasion: 12 }, v: { dps: 60, radius: 650 }, desc: 'Burns enemies within {radius} for {dps} magic damage per second.' },
  shadow_blade: {
    name: 'Shadow Blade', from: ['claymore', 'haste_gloves'], recipe: 1150, icon: 'cloak-dagger', color: '#8060c0', cat: 'weapon',
    props: { dmg: 22, as: 30 }, active: { target: 'none', cd: 28, mana: 75 }, v: { duration: 13, damage: 175, ms: 20 },
    desc: 'Active: become invisible for {duration}s with +{ms}% movement speed. Attacking breaks it and deals {damage} bonus damage.',
  },
  vampire_blade: {
    name: 'Satanic', from: ['morbid_mask', 'claymore', 'reaver'], recipe: 0, icon: 'fangs', color: '#c01a2a', cat: 'weapon',
    props: { str: 25, dmg: 25, lifesteal: 25 }, active: { target: 'none', cd: 32 }, v: { lifesteal: 150, duration: 6 },
    desc: 'Active: dispels debuffs and grants an extra {lifesteal}% lifesteal for {duration}s.',
  },
};

export const ITEM_CATEGORIES = [
  ['consumable', 'Consumables'],
  ['basic', 'Basic items'],
  ['support', 'Boots & support'],
  ['caster', 'Caster'],
  ['armor', 'Armor'],
  ['weapon', 'Weapons'],
];

function totalCost(id) {
  const it = ITEMS[id];
  if (!it) throw new Error(`unknown item ${id}`);
  if (it.from && it.cost === undefined) it.cost = it.from.reduce((s, c) => s + totalCost(c), it.recipe);
  return it.cost;
}
for (const id of Object.keys(ITEMS)) {
  ITEMS[id].id = id;
  totalCost(id);
}
/** What each item builds into (for the shop UI). */
export const BUILDS_INTO = {};
for (const it of Object.values(ITEMS)) {
  for (const c of it.from ?? []) {
    (BUILDS_INTO[c] ??= []);
    if (!BUILDS_INTO[c].includes(it.id)) BUILDS_INTO[c].push(it.id);
  }
}

/**
 * Works out what is still missing to assemble `id`, given a list of owned item ids.
 * Owned components are consumed from a copy of the list.
 * @returns {{cost: number, buy: string[], use: string[]}} cost still to pay, base items to buy, owned items used up
 */
export function missingFor(id, owned) {
  const pool = owned.slice();
  const buy = [];
  const use = [];
  let cost = 0;
  const visit = (cur, top) => {
    if (!top) {
      const i = pool.indexOf(cur);
      if (i >= 0) {
        use.push(cur);
        pool.splice(i, 1);
        return;
      }
    }
    const it = ITEMS[cur];
    if (!it.from) {
      buy.push(cur);
      cost += it.cost;
      return;
    }
    for (const c of it.from) visit(c, false);
    cost += it.recipe;
  };
  visit(id, true);
  return { cost, buy, use };
}

/** Everything that can be put together from what is owned, with nothing left to pay but recipes: [{ id, cost, use }]. */
export const upgradesFrom = (owned) => Object.values(ITEMS).filter((it) => it.from)
  .map((it) => ({ id: it.id, ...missingFor(it.id, owned) }))
  .filter((q) => q.buy.length === 0);

/** Human-readable stat lines for tooltips. */
export const PROP_LABELS = {
  str: ['Strength', ''], agi: ['Agility', ''], int: ['Intelligence', ''], all: ['All attributes', ''], chosen: ['Chosen attribute', ''],
  dmg: ['Damage', ''], dmgPct: ['Damage', '%'], creepDmg: ['Damage vs creeps', ''], as: ['Attack speed', ''], armor: ['Armor', ''], mr: ['Magic resistance', '%'],
  ms: ['Movement speed', ''], boots: ['Movement speed', ''], msPct: ['Movement speed', '%'], hp: ['Health', ''], mp: ['Mana', ''],
  hpRegen: ['Health regeneration', ''], mpRegen: ['Mana regeneration', ''], hpRegenPct: ['Max health regeneration', '%'],
  evasion: ['Evasion', '%'], lifesteal: ['Lifesteal', '%'], spellLifesteal: ['Spell lifesteal', '%'], spellAmp: ['Spell damage', '%'],
  castRange: ['Cast range', ''], cdr: ['Cooldown reduction', '%'], statusRes: ['Status resistance', '%'], cleave: ['Cleave', '%'],
};
