// Deterministic map. Built identically on the server (collision, vision, spawns)
// and in the browser (rendering), so terrain never has to be sent over the wire.
//
// Everything is authored for Dawn (bottom-left) and mirrored through the centre for
// Dusk (top-right), which makes the map perfectly fair.
import { WORLD, TILE, TILES, CELL, CELLS, DAWN, DUSK } from './constants.js';
import { hash2, noise2, polyDist, segDist } from './util.js';

/** Terrain tile types. */
export const T = { GRASS: 0, TREE: 1, ROAD: 2, WATER: 3, BASE: 4, CLIFF: 5, RAMP: 6, PIT: 7, CAMP: 8 };

export const BASE_CENTER = [[1000, 9000], [9000, 1000]];
export const BASE_RADIUS = 1950;

const mirrorPt = ([x, y]) => [WORLD - x, WORLD - y];

// Lanes run from the Dawn barracks to the Dusk barracks.
const TOP = [
  [1000, 7560], [1000, 6900], [985, 5000], [1000, 2500], [1090, 1890], [1400, 1400],
  [1890, 1090], [2500, 1000], [5000, 985], [6900, 1000], [7560, 1000],
];
const MID = [[2050, 7950], [2500, 7500], [5000, 5000], [7500, 2500], [7950, 2050]];
const BOT = TOP.map(mirrorPt).reverse();
export const LANE_POINTS = { top: TOP, mid: MID, bot: BOT };

/** River centre line: runs corner to corner and bends around the two boss pits. */
export const RIVER = (() => {
  const pts = [];
  const half = WORLD * Math.SQRT1_2;
  for (let i = -48; i <= 48; i++) {
    const s = i / 48;
    const f = Math.abs(s) < 0.905 ? 250 * Math.sin((Math.PI * s) / 0.905) : 0;
    pts.push([
      WORLD / 2 + (s * half + f) * Math.SQRT1_2,
      WORLD / 2 + (s * half - f) * Math.SQRT1_2,
    ]);
  }
  return pts;
})();
const RIVER_HALF = 400;

const DAWN_CAMPS = [
  { type: 'small', x: 3550, y: 8200 },
  { type: 'medium', x: 4500, y: 7450 },
  { type: 'large', x: 5400, y: 6600 },
  { type: 'medium', x: 5750, y: 7950 },
  { type: 'small', x: 7350, y: 8420 },
  { type: 'large', x: 2250, y: 6050 },
  { type: 'ancient', x: 2650, y: 4650 },
  { type: 'medium', x: 1950, y: 3400 },
];

const DAWN_PATHS = [
  // jungle between mid and bottom lane
  [[3500, 8900], [3550, 8200]],
  [[3550, 8200], [3950, 7750], [4500, 7450]],
  [[4500, 7450], [4950, 6950], [5400, 6600], [5950, 6300]],
  [[3450, 6750], [3950, 7050], [4500, 7450]],
  [[4500, 7450], [5100, 7800], [5750, 7950]],
  [[5400, 6600], [5850, 7200], [5750, 7950]],
  [[5750, 7950], [5650, 8800]],
  [[5750, 7950], [6350, 8370], [7350, 8420]],
  [[7350, 8420], [7250, 8900]],
  [[7350, 8420], [7750, 7950]],
  [[4600, 5600], [4950, 6150], [5400, 6600]],
  // jungle between mid and top lane
  [[1100, 6500], [1700, 6250], [2250, 6050]],
  [[2250, 6050], [2700, 6350], [3150, 6750]],
  [[2250, 6050], [2250, 5300], [2650, 4650]],
  [[2650, 4650], [3100, 4150], [3550, 3750]],
  [[2650, 4650], [2150, 4100], [1950, 3400]],
  [[1950, 3400], [1100, 3650]],
  [[1950, 3400], [2100, 2750], [2350, 2350]],
  [[2650, 4650], [3350, 5000], [4100, 5650]],
  [[1050, 4900], [1650, 4700], [2150, 4100]],
];

export const BOSS_PITS = [
  { x: 3098, y: 2376, ex: 2738, ey: 2736 }, // top pit, opens towards the river
  { x: 6902, y: 7624, ex: 7262, ey: 7264 }, // bottom pit
];
const PIT_R = 330;

const DAWN_TOWERS = [
  { lane: 'top', tier: 1, x: 1200, y: 3450 },
  { lane: 'top', tier: 2, x: 800, y: 5350 },
  { lane: 'top', tier: 3, x: 1190, y: 7330 },
  { lane: 'mid', tier: 1, x: 4150, y: 6060 },
  { lane: 'mid', tier: 2, x: 2985, y: 6805 },
  { lane: 'mid', tier: 3, x: 2350, y: 7920 },
  { lane: 'bot', tier: 1, x: 6550, y: 8800 },
  { lane: 'bot', tier: 2, x: 4650, y: 9200 },
  { lane: 'bot', tier: 3, x: 2670, y: 8810 },
  { lane: 'base', tier: 4, x: 1380, y: 8260 },
  { lane: 'base', tier: 4, x: 1740, y: 8620 },
];
const DAWN_BARRACKS = [
  { lane: 'top', type: 'melee', x: 780, y: 7700 },
  { lane: 'top', type: 'ranged', x: 1220, y: 7700 },
  { lane: 'mid', type: 'melee', x: 1830, y: 7790 },
  { lane: 'mid', type: 'ranged', x: 2210, y: 8170 },
  { lane: 'bot', type: 'melee', x: 2300, y: 8780 },
  { lane: 'bot', type: 'ranged', x: 2300, y: 9220 },
];
const DAWN_ANCIENT = { x: 1320, y: 8680 };
const DAWN_FOUNTAIN = { x: 480, y: 9520 };
const DAWN_BOUNTY = [[4980, 7740], [2250, 5250]];

export const FOUNTAINS = [DAWN_FOUNTAIN, { x: WORLD - DAWN_FOUNTAIN.x, y: WORLD - DAWN_FOUNTAIN.y }];
export const ANCIENTS = [DAWN_ANCIENT, { x: WORLD - DAWN_ANCIENT.x, y: WORLD - DAWN_ANCIENT.y }];
export const HERO_SPAWNS = [[800, 9200], [9200, 800]];

const MIRROR_LANE = { top: 'bot', bot: 'top', mid: 'mid', base: 'base' };
const mirrorObj = (o) => ({ ...o, x: WORLD - o.x, y: WORLD - o.y, ...(o.lane ? { lane: MIRROR_LANE[o.lane] } : {}) });

export const TOWERS = [
  ...DAWN_TOWERS.map((t) => ({ ...t, team: DAWN })),
  ...DAWN_TOWERS.map((t) => ({ ...mirrorObj(t), team: DUSK })),
];
export const BARRACKS = [
  ...DAWN_BARRACKS.map((t) => ({ ...t, team: DAWN })),
  ...DAWN_BARRACKS.map((t) => ({ ...mirrorObj(t), team: DUSK })),
];
export const CAMPS = [
  ...DAWN_CAMPS.map((c) => ({ ...c, side: DAWN })),
  ...DAWN_CAMPS.map((c) => ({ ...mirrorObj(c), side: DUSK })),
];
export const RUNE_SPOTS = {
  power: [[3796, 4007], [6204, 5993]],
  bounty: [...DAWN_BOUNTY, ...DAWN_BOUNTY.map(mirrorPt)],
};
export const PATHS = [...DAWN_PATHS, ...DAWN_PATHS.map((p) => p.map(mirrorPt))];

export const laneDist = (x, y) => Math.min(polyDist(x, y, TOP), polyDist(x, y, MID), polyDist(x, y, BOT));
export const riverDist = (x, y) => polyDist(x, y, RIVER);
/** Natural, uneven edges. */
const wobble = (x, y) => (noise2(x / 420, y / 420, 7) - 0.5) * 130;
/** For the pictures: distance to the river, uneven like its bank. High ground begins at RIVER_HALF, on a lane 40 earlier. */
export const bankDist = (x, y) => riverDist(x, y) - (y > WORLD / 2 ? wobble(WORLD - x, WORLD - y) : wobble(x, y)) * 0.5;

function classify(x, y, tx, ty) {
  if (tx < 2 || ty < 2 || tx >= TILES - 2 || ty >= TILES - 2) return T.CLIFF;
  const wob = wobble(x, y);
  const dLane = laneDist(x, y);

  for (const [bx, by] of BASE_CENTER) {
    const d = Math.hypot(x - bx, y - by);
    if (d < BASE_RADIUS) return T.BASE;
    if (d < BASE_RADIUS + 200) return dLane < 300 ? T.RAMP : T.CLIFF;
  }
  for (const pit of BOSS_PITS) {
    const d = Math.hypot(x - pit.x, y - pit.y);
    if (d < PIT_R) return T.PIT;
    if (segDist(x, y, pit.x, pit.y, pit.ex, pit.ey)[0] < 210 && d < 700) {
      return riverDist(x, y) < RIVER_HALF ? T.WATER : T.PIT;
    }
    if (d < PIT_R + 170) return T.CLIFF;
  }
  const dRiver = riverDist(x, y);
  if (dLane < 230 + wob * 0.3 && dRiver > RIVER_HALF - 40) return T.ROAD;
  if (dRiver < RIVER_HALF + wob * 0.5) return T.WATER;
  if (dLane < 400 + wob) return T.GRASS;
  for (const c of CAMPS) if (Math.hypot(x - c.x, y - c.y) < 290) return T.CAMP;
  for (const p of PATHS) if (polyDist(x, y, p) < 165 + wob * 0.6) return T.GRASS;
  return T.TREE;
}

/** How high the ground is, for the rules: 0 = river and boss pits, 1 = lanes, jungle and the ramps up to a base, 2 = inside a base. */
const levelOf = (t) => (t === T.WATER || t === T.PIT ? 0 : t === T.BASE ? 2 : 1);

let cached = null;

/**
 * @returns {{tiles: Uint8Array, vh: Uint8Array, level: Uint8Array, nav: Uint8Array, trees: {x:number,y:number,s:number,v:number}[]}}
 *  tiles: terrain type per tile; vh: vision height per tile; level: ground level per tile (see levelOf); nav: 1 = blocked, per nav cell.
 */
export function buildMap() {
  if (cached) return cached;
  const tiles = new Uint8Array(TILES * TILES);
  const last = TILES * TILES - 1;
  // Classify one half and mirror it so the map is exactly point-symmetric.
  for (let i = 0; i <= last >> 1; i++) {
    const tx = i % TILES;
    const ty = (i / TILES) | 0;
    const t = classify((tx + 0.5) * TILE, (ty + 0.5) * TILE, tx, ty);
    tiles[i] = t;
    tiles[last - i] = t;
  }

  const vh = new Uint8Array(TILES * TILES);
  const level = new Uint8Array(TILES * TILES);
  const nav = new Uint8Array(CELLS * CELLS);
  const trees = [];
  for (let i = 0; i <= last; i++) {
    const t = tiles[i];
    const tx = i % TILES;
    const ty = (i / TILES) | 0;
    level[i] = levelOf(t);
    // trees and ramps cannot be looked over from the land below, and the land cannot be looked onto from the river
    vh[i] = t === T.TREE || t === T.CLIFF || t === T.BASE || t === T.RAMP ? 3 : level[i] + 1;
    if (t === T.TREE || t === T.CLIFF) {
      for (let k = 0; k < 4; k++) nav[(ty * 2 + (k >> 1)) * CELLS + tx * 2 + (k & 1)] = 1;
    }
    if (t === T.TREE) {
      trees.push({
        x: (tx + 0.5 + (hash2(tx, ty, 1) - 0.5) * 0.36) * TILE,
        y: (ty + 0.5 + (hash2(tx, ty, 2) - 0.5) * 0.36) * TILE,
        s: 0.86 + hash2(tx, ty, 3) * 0.42,
        v: Math.floor(hash2(tx, ty, 4) * 4),
      });
    }
  }
  cached = { tiles, vh, level, nav, trees };
  return cached;
}

export const tileAt = (x, y) => {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= TILES || ty >= TILES) return -1;
  return ty * TILES + tx;
};

/** Ground level at a place: 0 = river, 1 = land, 2 = base. */
export function levelAt(x, y) {
  const c = tileAt(x, y);
  return c < 0 ? 1 : buildMap().level[c];
}

/** Which navigation cells a round building of the given radius covers. */
export function footprint(x, y, r) {
  const cells = [];
  const lo = (v) => Math.max(0, Math.floor((v - r) / CELL));
  const hi = (v) => Math.min(CELLS - 1, Math.floor((v + r) / CELL));
  for (let cy = lo(y); cy <= hi(y); cy++) {
    for (let cx = lo(x); cx <= hi(x); cx++) {
      if (Math.hypot((cx + 0.5) * CELL - x, (cy + 0.5) * CELL - y) <= r) cells.push(cy * CELLS + cx);
    }
  }
  return cells;
}

// Lane geometry helpers (used by creeps and bots) ---------------------------------
function buildLane(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const length = cum[cum.length - 1];
  return {
    pts,
    cum,
    length,
    /** Project a point on the lane: { d: distance to lane, s: distance along lane from Dawn }. */
    project(x, y) {
      let best = Infinity;
      let s = 0;
      for (let i = 1; i < pts.length; i++) {
        const [d, t] = segDist(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
        if (d < best) {
          best = d;
          s = cum[i - 1] + t * (cum[i] - cum[i - 1]);
        }
      }
      return { d: best, s };
    },
    /** Point at distance s along the lane (measured from Dawn). */
    at(s) {
      if (s <= 0) return pts[0].slice();
      if (s >= length) return pts[pts.length - 1].slice();
      let i = 1;
      while (cum[i] < s) i++;
      const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1]);
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    },
  };
}

export const LANE_GEO = { top: buildLane(TOP), mid: buildLane(MID), bot: buildLane(BOT) };
