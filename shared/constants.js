// Values shared by the authoritative server and the browser client.

// shown in the lobby; the same as --product-version in cmd/lancients/main.go (a test compares them)
export const VERSION = '0.7.0';

export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;

export const TILE = 100; // terrain + vision tile; how large the world is, depends on the map (see map.js)
export const CELL = 50; // navigation cell (2x2 per tile)

export const DAWN = 0; // players see TEAM_NAMES: this is the Radiant
export const DUSK = 1; // and this the Dire
export const NEUTRAL = 2;

export const TEAM_NAMES = ['Radiant', 'Dire', 'Neutral'];
export const TEAM_SIZE = 5;
/** What players can tell the bots of their team, in the order of the buttons. See server/sim/commands.js */
export const COMMANDS = ['tower', 'hero', 'defend', 'retreat', 'gather', 'follow'];

export const DEFAULT_PORT = 8080;

// Game pacing -----------------------------------------------------------------
export const PREGAME_TIME = 20; // seconds before the first wave
export const WAVE_INTERVAL = 30;
export const NEUTRAL_INTERVAL = 60;
export const POWER_RUNE_INTERVAL = 120;
export const BOUNTY_RUNE_INTERVAL = 180;
/** From here on buildings crumble faster and respawns get longer every minute, so that every match ends. */
export const SIEGE_TIME = 2400;

/**
 * Match speeds the host can choose. For every map: `siegeAt` is the second from which buildings crumble, `length` is where about half of
 * all bot matches end (see tools/batch.sh).
 */
export const SPEEDS = {
  classic: { label: 'Classic', goldMul: 1, xpMul: 1, siegeAt: { three: SIEGE_TIME, mid: 1800 }, length: { three: '42-49 min', mid: '31-38 min' } },
  quick: { label: 'Quick', goldMul: 1.35, xpMul: 1.45, siegeAt: { three: SIEGE_TIME, mid: 1800 }, length: { three: '38-50 min', mid: '28-36 min' } },
  turbo: { label: 'Turbo', goldMul: 2, xpMul: 2.2, siegeAt: { three: 900, mid: 720 }, length: { three: '26-33 min', mid: '20-25 min' } },
};
/** The part of a speed that the simulation needs, on this map. */
export const speedRules = ({ goldMul, xpMul, siegeAt }, map = 'three') => ({ goldMul, xpMul, siegeAt: siegeAt[map] });
export const DAY_LENGTH = 240; // half of a full day/night cycle

export const MAX_LEVEL = 25;
/** Total experience required to *be* level i+1. */
export const XP_TABLE = [
  0, 240, 640, 1160, 1760, 2440, 3200, 4000, 4900, 5900, 7000, 8200, 9500, 10900, 12400, 14000,
  15700, 17500, 19400, 21400, 23600, 26000, 28600, 31400, 34400,
];

/** Initial value of "ready at" times. The match clock starts below zero, so 0 would be in the future. */
export const LONG_AGO = -999;

export const START_GOLD = 600;
export const INVENTORY_SLOTS = 6;
export const STASH_SLOTS = 6;
export const SELL_RATIO = 0.5;
/** Items bought less than this many seconds ago sell for full price. */
export const FULL_REFUND_TIME = 10;
export const SHOP_RADIUS = 1500; // distance from the fountain in which the shop delivers directly

/** Chance that a ranged attack misses a target on higher ground. */
export const UPHILL_MISS = 0.25;

export const TP_COOLDOWN = 60;
export const TP_CHANNEL = 3;
export const GLYPH_COOLDOWN = 240; // but losing a tower makes it ready at once
export const GLYPH_DURATION = 6;
export const BUYBACK_COOLDOWN = 150;

// Unit state flags as sent over the network ------------------------------------
export const F = {
  MOVING: 1 << 0,
  CASTING: 1 << 1,
  CHANNEL: 1 << 2,
  STUN: 1 << 3,
  ROOT: 1 << 4,
  SILENCE: 1 << 5,
  HEX: 1 << 6,
  INVIS: 1 << 7,
  IMMUNE: 1 << 8, // spell immunity
  INVULN: 1 << 9,
  DISARM: 1 << 10,
  TAUNT: 1 << 11,
  AIR: 1 << 12, // cycloned / tossed
  DEAD: 1 << 13,
  SLOW: 1 << 14,
  HASTE: 1 << 15,
  DDAMAGE: 1 << 16,
  PHASED: 1 << 17,
  BACKDOOR: 1 << 18, // building is under backdoor protection
  SPIN: 1 << 19,
  GLYPH: 1 << 20,
};

// Unit kinds --------------------------------------------------------------------
export const K = {
  HERO: 0,
  CREEP: 1,
  NEUTRAL: 2,
  TOWER: 3,
  BARRACKS: 4,
  ANCIENT: 5,
  FOUNTAIN: 6,
  BOSS: 7,
  WARD: 8,
  SUMMON: 9,
  COURIER: 10,
  RUNE: 11,
  ZONE: 12,
};

export const isBuildingKind = (k) => k === K.TOWER || k === K.BARRACKS || k === K.ANCIENT || k === K.FOUNTAIN;

/** Fields of a unit that are delta-compressed in snapshots; order matters. */
export const UNIT_FIELDS = ['x', 'y', 'facing', 'hp', 'maxHp', 'mana', 'maxMana', 'level', 'flags', 'buffs', 'items'];
