// The maps. Built identically on the server (collision, vision, spawns) and in the browser (rendering), so terrain never has
// to be sent over the wire: a match only tells which map it is played on.
//
// They can differ in size, but all have the same two bases in the corners and a river in between. The rest is authored in MAPS
// for Dawn (bottom-left) and mirrored through the centre for Dusk (top-right), which makes every map perfectly fair.
import { TILE, CELL, DAWN, DUSK } from './constants.js';
import { hash2, noise2, polyDist, segDist } from './util.js';

/** Terrain tile types. DEEP: water that nobody can wade through. */
export const T = { GRASS: 0, TREE: 1, ROAD: 2, WATER: 3, BASE: 4, CLIFF: 5, RAMP: 6, PIT: 7, CAMP: 8, DEEP: 9 };

export const BASE_RADIUS = 1950;
const RIVER_HALF = 400;
const PIT_R = 330;

/** River centre line: runs corner to corner and bends around the two boss pits. */
function riverOf(size) {
  const pts = [];
  const half = size * Math.SQRT1_2;
  for (let i = -48; i <= 48; i++) {
    const s = i / 48;
    const f = bend(s);
    pts.push([
      size / 2 + (s * half + f) * Math.SQRT1_2,
      size / 2 + (s * half - f) * Math.SQRT1_2,
    ]);
  }
  return pts;
}
/** How far the river swings to the side of Dusk, on its way from -1 to 1. */
const bend = (s) => (Math.abs(s) < 0.905 ? 250 * Math.sin((Math.PI * s) / 0.905) : 0);

// --- the maps ---------------------------------------------------------------------------------------------------------

// Lanes run from the Dawn barracks to the Dusk barracks.
const TOP = [
  [1000, 9560], [1000, 8900], [985, 6000], [1000, 2500], [1090, 1890], [1400, 1400],
  [1890, 1090], [2500, 1000], [6000, 985], [8900, 1000], [9560, 1000],
];
const BOT = TOP.map(([x, y]) => [12000 - x, 12000 - y]).reverse();

/**
 * What can be chosen in the lobby.
 *   size        length of a side of the world, a multiple of 1000 (heroes walk about 300 per second)
 *   lanes       ways of the creeps, complete; everything below is only one half
 *   roads       ways that look like lanes, but without creeps
 *   verge       how far the open ground beside lanes and roads reaches from their middle
 *   paths       narrow ways through the woods; trail: half their width
 *   woods       trees in groups with open ground between them: which ones grow, and how many. Without it, everything else is closed woods.
 *   clearings   open places without trees: [x, y, radius]
 *   groves      trees in the middle of open ground: [x, y, radius]
 *   pit         one of the two homes of the boss, and where the way into it begins
 *   wade        how far from the middle of the map one can walk in the river
 *   runes       where they appear
 *   wards       where bots put wards. All on the banks: from the river a ward does not see the land.
 *   rules       towers by tier; how many creeps come in a wave, and in every how many waves a siege creep
 */
export const MAPS = {
  three: {
    name: 'Three lanes',
    size: 12000,
    lanes: { top: TOP, mid: [[2050, 9950], [2500, 9500], [6000, 6000], [9500, 2500], [9950, 2050]], bot: BOT },
    verge: 400,
    trail: 165,
    woods: { seed: 589, much: 0.4793 }, // about 2170 trees, a little fewer than in Dota
    paths: [
      // jungle between mid and bottom lane
      [[4120, 10880], [4190, 10000]],
      [[4190, 10000], [4690, 9440], [5380, 9060]],
      [[5380, 9060], [5940, 8440], [6500, 8000], [7320, 7490]],
      [[4060, 8190], [4690, 8560], [5380, 9060]],
      [[5380, 9060], [6120, 9500], [6940, 9690]],
      [[6500, 8000], [7060, 8750], [6940, 9690]],
      [[6940, 9690], [6810, 10750]],
      [[6940, 9690], [7690, 10210], [8940, 10280]],
      [[8940, 10280], [8810, 10880]],
      [[8940, 10280], [9500, 9630]],
      [[5500, 6750], [5940, 7440], [6500, 8000]],
      // jungle between mid and top lane
      [[1120, 7880], [1880, 7560], [2560, 7310]],
      [[2560, 7310], [3120, 7690], [3690, 8190]],
      [[2560, 7310], [2560, 6380], [3060, 5560]],
      [[3060, 5560], [3620, 4940], [4190, 4440]],
      [[3060, 5560], [2440, 4880], [2190, 4000]],
      [[2190, 4000], [1120, 4310]],
      [[2190, 4000], [2380, 3190], [2690, 2690]],
      [[3060, 5560], [3940, 6000], [4880, 6810]],
      [[1060, 5880], [1810, 5620], [2440, 4880]],
    ],
    camps: [
      { type: 'small', x: 4190, y: 10000 },
      { type: 'medium', x: 5380, y: 9060 },
      { type: 'large', x: 6500, y: 8000 },
      { type: 'medium', x: 6940, y: 9690 },
      { type: 'small', x: 8940, y: 10280 },
      { type: 'large', x: 2560, y: 7310 },
      { type: 'ancient', x: 3060, y: 5560 },
      { type: 'medium', x: 2190, y: 4000 },
    ],
    pit: { x: 3532, y: 2810, ex: 3172, ey: 3170 },
    towers: [
      { lane: 'top', tier: 1, x: 1200, y: 3800 },
      { lane: 'top', tier: 2, x: 800, y: 6560 },
      { lane: 'top', tier: 3, x: 1190, y: 9330 },
      { lane: 'mid', tier: 1, x: 5060, y: 7150 },
      { lane: 'mid', tier: 2, x: 3490, y: 8300 },
      { lane: 'mid', tier: 3, x: 2350, y: 9920 },
      { lane: 'bot', tier: 1, x: 8200, y: 10800 },
      { lane: 'bot', tier: 2, x: 5440, y: 11200 },
      { lane: 'bot', tier: 3, x: 2670, y: 10810 },
      { lane: 'base', tier: 4, x: 1380, y: 10260 },
      { lane: 'base', tier: 4, x: 1740, y: 10620 },
    ],
    barracks: [
      { lane: 'top', type: 'melee', x: 780, y: 9700 },
      { lane: 'top', type: 'ranged', x: 1220, y: 9700 },
      { lane: 'mid', type: 'melee', x: 1830, y: 9790 },
      { lane: 'mid', type: 'ranged', x: 2210, y: 10170 },
      { lane: 'bot', type: 'melee', x: 2300, y: 10780 },
      { lane: 'bot', type: 'ranged', x: 2300, y: 11220 },
    ],
    runes: { power: [4510, 4744], bounty: [[5980, 9420], [2560, 6310]] },
    wards: [[1350, 2250], [2300, 1900], [5550, 6150], [3950, 4900]],
    rules: {
      towers: {
        1: { hp: 1500, dmg: [92, 98], armor: 10 },
        2: { hp: 1900, dmg: [118, 126], armor: 13 },
        3: { hp: 2100, dmg: [140, 150], armor: 15 },
        4: { hp: 2200, dmg: [150, 160], armor: 17 },
      },
      wave: { melee: 3, ranged: 1, siegeEvery: 8 },
    },
  },
  /** One lane for all ten heroes: a wide field at the river, narrow at the towers, and trails through the woods to come from behind. */
  mid: {
    name: 'Mid only',
    size: 11000,
    lanes: { mid: [[2050, 8950], [2500, 8500], [5500, 5500], [8500, 2500], [8950, 2050]] },
    roads: [[[1000, 8560], [1000, 7700]], [[2440, 10000], [3300, 10000]]],
    verge: 610,
    trail: 210,
    clearings: [[5500, 5500, 1650], [2420, 6120, 340], [4880, 8580, 340]],
    groves: [[4440, 5540, 210], [5640, 6530, 210]],
    paths: [
      // the trail west of the lane: from the side gate of the base to the river, and from it to the lane behind both outer towers and to the field
      [[1000, 7700], [1360, 7130], [2420, 6120], [3000, 5200], [3350, 4620], [3700, 4270]],
      [[1360, 7130], [1910, 7420], [2370, 7760], [2810, 8190]],
      [[2420, 6120], [3060, 6310], [3560, 6570], [4010, 6990]],
      [[3000, 5200], [3560, 5390], [3990, 5480]],
      // the same south of it
      [[3300, 10000], [3870, 9640], [4880, 8580], [5760, 7970], [6330, 7470], [6890, 6910]],
      [[3870, 9640], [3580, 9090], [3240, 8630], [2810, 8190]],
      [[4880, 8580], [4690, 7940], [4430, 7440], [4010, 6990]],
      [[5760, 7970], [5590, 7430], [5460, 6950]],
      // to the camps
      [[1850, 6660], [1350, 6230]],
      [[2810, 5500], [2270, 5030]],
      [[4380, 9110], [4810, 9620]],
      [[5630, 8060], [6150, 8630]],
    ],
    camps: [
      { type: 'small', x: 1350, y: 6230 },
      { type: 'large', x: 2270, y: 5030 },
      { type: 'medium', x: 4810, y: 9620 },
      { type: 'ancient', x: 6150, y: 8630 },
    ],
    pit: { x: 3680, y: 2960, ex: 3320, ey: 3320 },
    wade: 3570,
    towers: [
      { lane: 'mid', tier: 1, x: 4760, y: 6530 },
      { lane: 'mid', tier: 2, x: 3260, y: 7440 },
      { lane: 'mid', tier: 3, x: 2350, y: 8920 },
      { lane: 'base', tier: 4, x: 1380, y: 9260 },
      { lane: 'base', tier: 4, x: 1740, y: 9620 },
    ],
    barracks: [
      { lane: 'mid', type: 'melee', x: 1830, y: 8790 },
      { lane: 'mid', type: 'ranged', x: 2210, y: 9170 },
    ],
    runes: { power: [3910, 4160], bounty: [[2420, 6120], [4880, 8580]] },
    wards: [[3450, 4350], [6650, 6950], [5350, 5950]],
    rules: {
      towers: {
        1: { hp: 2800, dmg: [134, 142], armor: 13 },
        2: { hp: 3300, dmg: [165, 175], armor: 16 },
        3: { hp: 3600, dmg: [188, 200], armor: 18 },
        4: { hp: 3000, dmg: [192, 204], armor: 19 }, // two of them, next to each other
      },
      wave: { melee: 5, ranged: 2, siegeEvery: 5 },
    },
  },
};

const MIRROR_LANE = { top: 'bot', bot: 'top', mid: 'mid', base: 'base' };

const layouts = {};
const ready = {};
/** Both halves of one of the MAPS and all distances, but not its tiles. */
export const layoutOf = (id = 'three') => (layouts[id] ??= makeLayout(id));
/** The map with this id, ready to use. It is made when it is needed for the first time, which takes a moment. */
export const mapOf = (id = 'three') => (ready[id] ??= Object.assign(layoutOf(id), grow(layoutOf(id))));

/**
 *   size: as in MAPS; side: tiles along a side; cells: navigation cells along a side
 *   bases, fountains, ancients, spawns: for both teams; river: its middle
 *   lanes: their ids; geo: their ways, see buildLane(); rules, roads, paths, clearings, groves, woods, camps, pits, towers, barracks, runes,
 *   wards: as in MAPS
 *   laneDist(x, y): distance to the closest lane or road; riverDist(x, y): to the middle of the river; isDawn(x, y): on which side of it
 *   bankDist(x, y): for the pictures, distance to the river, uneven like its bank. High ground begins at RIVER_HALF, on a lane 40 earlier
 */
function makeLayout(id) {
  const { size, ...o } = MAPS[id];
  const mirrorPt = ([x, y, ...more]) => [size - x, size - y, ...more];
  const mirrorObj = (e) => ({
    ...e, x: size - e.x, y: size - e.y,
    ...(e.lane ? { lane: MIRROR_LANE[e.lane] } : {}), ...(e.ex ? { ex: size - e.ex, ey: size - e.ey } : {}),
  });
  const mirrorLine = (line) => line.map(mirrorPt);
  const both = (list = [], mirror = mirrorPt) => [...list, ...list.map(mirror)];
  const sides = (list, side) => [...list.map((e) => ({ ...e, [side]: DAWN })), ...list.map((e) => ({ ...mirrorObj(e), [side]: DUSK }))];
  const corner = (d) => both([{ x: d, y: size - d }], mirrorObj);
  const roads = both(o.roads, mirrorLine);
  const lines = [...Object.values(o.lanes), ...roads];
  const river = riverOf(size);
  const riverDist = (x, y) => polyDist(x, y, river);
  return {
    id, size, river, roads, riverDist,
    side: size / TILE,
    cells: size / CELL,
    bases: both([[1000, size - 1000]]),
    fountains: corner(480),
    ancients: corner(1320),
    spawns: both([[800, size - 800]]),
    name: o.name,
    rules: o.rules,
    lanes: Object.keys(o.lanes),
    geo: Object.fromEntries(Object.entries(o.lanes).map(([lane, pts]) => [lane, buildLane(pts)])),
    verge: o.verge,
    trail: o.trail,
    paths: both(o.paths, mirrorLine),
    clearings: both(o.clearings),
    groves: both(o.groves),
    woods: o.woods,
    wade: o.wade ?? Infinity,
    camps: sides(o.camps ?? [], 'side'),
    pits: both([o.pit], mirrorObj),
    towers: sides(o.towers, 'team'),
    barracks: sides(o.barracks, 'team'),
    runes: { power: both([o.runes.power]), bounty: both(o.runes.bounty) },
    wards: both(o.wards),
    laneDist: (x, y) => Math.min(...lines.map((line) => polyDist(x, y, line))),
    bankDist: (x, y) => riverDist(x, y) - (y > size / 2 ? wobble(size - x, size - y) : wobble(x, y)) * 0.5,
    isDawn: (x, y) => y - x > -2 * bend((x + y) / size - 1) * Math.SQRT1_2,
  };
}

// --- the ground ---------------------------------------------------------------------------------------------------------

/** Natural, uneven edges. */
const wobble = (x, y) => (noise2(x / 420, y / 420, 7) - 0.5) * 130;

/** What there is on a tile of the map m. */
function classify(m, x, y, tx, ty) {
  if (tx < 2 || ty < 2 || tx >= m.side - 2 || ty >= m.side - 2) return T.CLIFF;
  const wob = wobble(x, y);
  const dLane = m.laneDist(x, y);
  const inside = ([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + wob;

  for (const [bx, by] of m.bases) {
    const d = Math.hypot(x - bx, y - by);
    if (d < BASE_RADIUS) return T.BASE;
    if (d < BASE_RADIUS + 200) return dLane < 300 ? T.RAMP : T.CLIFF;
  }
  for (const pit of m.pits) {
    const d = Math.hypot(x - pit.x, y - pit.y);
    if (d < PIT_R) return T.PIT;
    if (segDist(x, y, pit.x, pit.y, pit.ex, pit.ey)[0] < 210 && d < 700) {
      return m.riverDist(x, y) < RIVER_HALF ? T.WATER : T.PIT;
    }
    if (d < PIT_R + 170) return T.CLIFF;
  }
  const dRiver = m.riverDist(x, y);
  if (dLane < 230 + wob * 0.3 && dRiver > RIVER_HALF - 40) return T.ROAD;
  if (dRiver < RIVER_HALF + wob * 0.5) {
    const past = Math.abs(x + y - m.size) * Math.SQRT1_2 - m.wade;
    return past > 200 ? T.DEEP : past > 0 ? T.CLIFF : T.WATER;
  }
  if (m.groves.some(inside)) return T.TREE;
  if (dLane < m.verge + wob || m.clearings.some(inside)) return T.GRASS;
  const dCamp = Math.min(...m.camps.map((c) => Math.hypot(x - c.x, y - c.y)));
  if (dCamp < 290) return T.CAMP;
  const dPath = Math.min(...m.paths.map((p) => polyDist(x, y, p)));
  if (dPath < m.trail + wob * 0.6) return T.GRASS;
  return !m.woods || wooded(m, x, y, dLane, dPath, dCamp, dRiver) ? T.TREE : T.GRASS;
}

/** Patches of about `size` units, from 0 to 1. */
const patches = (x, y, size, seed) => noise2(x / size, y / size, seed) * 0.62 + noise2(x / (size * 0.42), y / (size * 0.42), seed + 1) * 0.38;

/** Do trees grow here? As in Dota in groups, with open ground between them: around the camps, so that these lie hidden, along the lanes and between the paths. */
function wooded({ size, woods: { seed, much } }, x, y, dLane, dPath, dCamp, dRiver) {
  const n = patches(x, y, 560, seed) - 0.5;
  const edge = Math.min(x, y, size - x, size - y);
  if (edge < 640) return edge < Math.min(600, 330 + n * 700); // one to four trees deep
  if (dRiver < RIVER_HALF + 60) return false;
  if (dCamp < 545 + n * 260) return dPath > 215;
  if (dLane < 680) return dPath > 255 && patches(x, y, 380, seed + 80) > 0.5;
  return Math.min(dPath - 315, dRiver - RIVER_HALF - 70, dCamp - 600) > n * 420 && patches(x, y, 640, seed + 40) < much;
}

/** Open ground that nobody can walk to becomes woods. */
function fillPockets(tiles, side) {
  const open = (i) => tiles[i] !== T.TREE && tiles[i] !== T.CLIFF;
  const todo = [(side / 2) * side + side / 2];
  const seen = new Uint8Array(tiles.length);
  seen[todo[0]] = 1;
  while (todo.length) {
    const i = todo.pop();
    for (const k of [i - 1, i + 1, i - side, i + side]) { // there are rocks all around the map, so this never leaves it
      if (seen[k] || !open(k)) continue;
      seen[k] = 1;
      todo.push(k);
    }
  }
  tiles.forEach((t, i) => { if (open(i) && !seen[i]) tiles[i] = T.TREE; });
}

/** How high the ground is, for the rules: 0 = river and boss pits, 1 = lanes, jungle and the ramps up to a base, 2 = inside a base. */
const levelOf = (t) => (t === T.WATER || t === T.DEEP || t === T.PIT ? 0 : t === T.BASE ? 2 : 1);

/**
 * What takes a moment to make:
 *   tiles: terrain type per tile; vh: vision height per tile; level: ground level per tile (see levelOf); nav: 1 = blocked, per nav cell
 *   trees: { x, y, s, v }[]
 *   tileAt(x, y): which tile a place lies on, or -1; levelAt(x, y): its ground level
 *   footprint(x, y, r): which navigation cells a round building covers
 */
function grow(m) {
  const { side, cells } = m;
  const tiles = new Uint8Array(side * side);
  const last = side * side - 1;
  // Classify one half and mirror it so the map is exactly point-symmetric.
  for (let i = 0; i <= last >> 1; i++) {
    const tx = i % side;
    const ty = (i / side) | 0;
    const t = classify(m, (tx + 0.5) * TILE, (ty + 0.5) * TILE, tx, ty);
    tiles[i] = t;
    tiles[last - i] = t;
  }
  if (m.woods) fillPockets(tiles, side);

  const vh = new Uint8Array(side * side);
  const level = new Uint8Array(side * side);
  const nav = new Uint8Array(cells * cells);
  const trees = [];
  for (let i = 0; i <= last; i++) {
    const t = tiles[i];
    const tx = i % side;
    const ty = (i / side) | 0;
    level[i] = levelOf(t);
    // trees and ramps cannot be looked over from the land below, and the land cannot be looked onto from the river
    vh[i] = t === T.TREE || t === T.CLIFF || t === T.BASE || t === T.RAMP ? 3 : level[i] + 1;
    if (t === T.TREE || t === T.CLIFF || t === T.DEEP) {
      for (let k = 0; k < 4; k++) nav[(ty * 2 + (k >> 1)) * cells + tx * 2 + (k & 1)] = 1;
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

  const tileAt = (x, y) => {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= side || ty >= side) return -1;
    return ty * side + tx;
  };
  const levelAt = (x, y) => {
    const c = tileAt(x, y);
    return c < 0 ? 1 : level[c];
  };
  const footprint = (x, y, r) => {
    const out = [];
    const lo = (v) => Math.max(0, Math.floor((v - r) / CELL));
    const hi = (v) => Math.min(cells - 1, Math.floor((v + r) / CELL));
    for (let cy = lo(y); cy <= hi(y); cy++) {
      for (let cx = lo(x); cx <= hi(x); cx++) {
        if (Math.hypot((cx + 0.5) * CELL - x, (cy + 0.5) * CELL - y) <= r) out.push(cy * cells + cx);
      }
    }
    return out;
  };
  return { tiles, vh, level, nav, trees, tileAt, levelAt, footprint };
}

/** Geometry of a lane, used by creeps and bots. */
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
