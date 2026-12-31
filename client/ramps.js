// The ways from low to high ground: stairs into the bases, sandy ramps down to the river. Pictures only, for both renderers:
// the rules know nothing about them but the three levels of ground (levelOf in shared/map.js).
import { BASE_CENTER, LANE_POINTS, PATHS, bankDist } from '/shared/map.js';
import { STAIRS } from './gl/frame.js';

/** How far from the middle of a base its wall stands. */
export const WALL_AT = 2046;
const EDGE = 2072; // the middle of the stairs
/** How far the wall reaches on both sides of the stairs. */
const WALLED = STAIRS.half + 470;

export const home = (x, y) => Math.min(...BASE_CENTER.map(([a, b]) => Math.hypot(x - a, y - b)));

let list = null;

/**
 * [{ x, y, ux, uy, half, run, base }]: the middle of the way, the direction that leads up, half its width, how long the slope is,
 * and whether it leads into a base.
 */
export function ramps() {
  if (list) return list;
  list = [];
  const find = (line, level, field, half, run, base) => {
    let was = null;
    for (let i = 1; i < line.length; i++) {
      const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 10);
      for (let k = 0; k <= n; k++) {
        const [x, y] = [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n];
        const v = field(x, y) > level;
        if (was !== null && v !== was && !list.some((r) => Math.hypot(r.x - x, r.y - y) < r.half + half + 60)) {
          const [gx, gy] = [field(x + 30, y) - field(x - 30, y), field(x, y + 30) - field(x, y - 30)];
          const l = (Math.hypot(gx, gy) || 1) * (base ? -1 : 1);
          list.push({ x, y, ux: gx / l, uy: gy / l, half, run, base });
        }
        was = v;
      }
    }
  };
  for (const line of Object.values(LANE_POINTS)) find(line, EDGE, home, STAIRS.half, STAIRS.run, true);
  for (const line of Object.values(LANE_POINTS)) find(line, 366, bankDist, 200, 136, false);
  for (const line of PATHS) find(line, 366, bankDist, 104, 136, false);
  return list;
}

/** Is there a wall instead of rocks around this base? */
export const walled = (x, y) => home(x, y) < 2300 && ramps().some((w) => w.base && Math.hypot(w.x - x, w.y - y) < WALLED);

/**
 * What stands along the edge of the high ground beside stairs: [kind, across, up, turn] from the middle of the stairs, seen from above.
 * kind: 'pillar', 'wall' or 'ruin', the broken end of a wall.
 */
export const EDGES = [-1, 1].flatMap((side) => [['pillar', 42], ['wall', 158], ['wall', 307], ['ruin', 456]].map(([kind, d]) => {
  const t = (STAIRS.half + d) / WALL_AT;
  return [kind, side * Math.sin(t) * WALL_AT, EDGE - Math.cos(t) * WALL_AT, side * t];
}));
