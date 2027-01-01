// The ways from low to high ground: stairs into the bases, sandy ramps down to the river. Pictures only, for both renderers:
// the rules know nothing about them but the three levels of ground (levelOf in shared/map.js).
import { STAIRS } from './gl/frame.js';

/** How far from the middle of a base its wall stands. */
export const WALL_AT = 2046;
const EDGE = 2072; // the middle of the stairs
/** How far the wall reaches on both sides of the stairs. */
const WALLED = STAIRS.half + 470;

const toBase = (map) => (x, y) => Math.min(...map.bases.map(([a, b]) => Math.hypot(x - a, y - b)));

const known = new WeakMap(); // map -> its ramps

/**
 * All of a map (see mapOf in shared/map.js) as [{ x, y, ux, uy, half, run, base }]: the middle of the way, the direction that leads up,
 * half its width, how long the slope is, and whether it leads into a base.
 */
export function ramps(map) {
  if (known.has(map)) return known.get(map);
  const list = [];
  known.set(map, list);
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
  const wide = [...Object.values(map.geo).map((g) => g.pts), ...map.roads];
  for (const line of wide) find(line, EDGE, toBase(map), STAIRS.half, STAIRS.run, true);
  for (const line of wide) find(line, 366, map.bankDist, 200, 136, false);
  for (const line of map.paths) find(line, 366, map.bankDist, 104, 136, false);
  return list;
}

/** Is there a wall instead of rocks around this base? */
export const walled = (map, x, y) => toBase(map)(x, y) < 2300 && ramps(map).some((w) => w.base && Math.hypot(w.x - x, w.y - y) < WALLED);

/**
 * What stands along the edge of the high ground beside stairs: [kind, across, up, turn] from the middle of the stairs, seen from above.
 * kind: 'pillar', 'wall' or 'ruin', the broken end of a wall.
 */
export const EDGES = [-1, 1].flatMap((side) => [['pillar', 42], ['wall', 158], ['wall', 307], ['ruin', 456]].map(([kind, d]) => {
  const t = (STAIRS.half + d) / WALL_AT;
  return [kind, side * Math.sin(t) * WALL_AT, EDGE - Math.cos(t) * WALL_AT, side * t];
}));
