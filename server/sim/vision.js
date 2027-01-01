// Fog of war. Each team has a bitmap of the tiles it sees, refreshed a few times per second.
// Trees and cliffs block sight. Whoever stands higher can look down, but nobody can look up: not from the river onto the
// land, and not from the land into a base.
import { TILE, K } from '../../shared/constants.js';

const rayCache = new Map();
const areasOf = new WeakMap(); // map -> what can be seen from a tile, see Vision.areaFrom
const MAX_AREAS = 8000; // about 2 MB

/** Rays (as flat [dx, dy, ...] lists) from the centre to every cell on the rim of a circle. */
function raysFor(r) {
  let rays = rayCache.get(r);
  if (rays) return rays;
  rays = [];
  const rr = (r + 0.4) * (r + 0.4);
  const ends = new Set();
  for (let a = 0; a < 720; a++) {
    const t = (a / 720) * Math.PI * 2;
    ends.add(`${Math.round(Math.cos(t) * r)},${Math.round(Math.sin(t) * r)}`);
  }
  for (const e of ends) {
    const [ex, ey] = e.split(',').map(Number);
    const n = Math.max(Math.abs(ex), Math.abs(ey));
    const ray = [];
    for (let i = 1; i <= n; i++) {
      const dx = Math.round((ex * i) / n);
      const dy = Math.round((ey * i) / n);
      if (dx * dx + dy * dy > rr) break;
      ray.push(dx, dy);
    }
    rays.push(Int8Array.from(ray));
  }
  rayCache.set(r, rays);
  return rays;
}

export class Vision {
  /** @param map from mapOf() in shared/map.js */
  constructor(map) {
    this.map = map;
    if (!areasOf.has(map)) areasOf.set(map, new Map());
    this.areas = areasOf.get(map);
    const grids = () => [0, 1].map(() => new Uint8Array(map.side * map.side));
    this.grid = grids();
    this.staticGrid = grids();
    this.staticDirty = true;
    this.staticNight = null;
    this.sight = [[], []]; // true-sight sources per team: [x, y, r]
  }

  cast(out, x, y, radius, flying) {
    const r = Math.round(radius / TILE);
    if (r <= 0) return;
    const { side } = this.map;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= side || ty >= side) return;
    const area = this.areaFrom(tx, ty, r, flying);
    for (let i = 0; i < area.length; i += 2) out.fill(1, area[i], area[i + 1]);
  }

  /** What can be seen from a tile, as stretches of tiles: [from, to, from, to, ...]. A map never changes, so it is remembered. */
  areaFrom(tx, ty, r, flying) {
    const { areas, map: { vh, side } } = this;
    const here = ty * side + tx;
    const level = flying ? 9 : vh[here];
    const key = (r * side * side + here) * 2 + (flying ? 1 : 0);
    let area = areas.get(key);
    if (area) return area;
    const seen = new Uint8Array(side * side);
    seen[here] = 1;
    for (const ray of raysFor(r)) {
      for (let k = 0; k < ray.length; k += 2) {
        const cx = tx + ray[k];
        const cy = ty + ray[k + 1];
        if (cx < 0 || cy < 0 || cx >= side || cy >= side) break;
        const c = cy * side + cx;
        seen[c] = 1; // the first blocker itself is visible
        if (vh[c] > level) break;
      }
    }
    const list = [];
    for (let from = seen.indexOf(1); from >= 0;) {
      const end = seen.indexOf(0, from);
      const to = end < 0 ? seen.length : end;
      list.push(from, to);
      from = seen.indexOf(1, to);
    }
    area = Uint16Array.from(list);
    if (areas.size >= MAX_AREAS) areas.clear();
    areas.set(key, area);
    return area;
  }

  update(w) {
    const night = !w.isDay;
    if (this.staticDirty || this.staticNight !== night) {
      this.staticDirty = false;
      this.staticNight = night;
      this.staticGrid[0].fill(0);
      this.staticGrid[1].fill(0);
      for (const b of w.buildings) if (!b.dead) this.cast(this.staticGrid[b.team], b.x, b.y, b.visionRadius(night), true);
    }
    for (let t = 0; t < 2; t++) {
      this.grid[t].set(this.staticGrid[t]);
      this.sight[t].length = 0;
    }
    for (const b of w.buildings) if (!b.dead && b.trueSight) this.sight[b.team].push(b.x, b.y, b.trueSight);
    for (const u of w.units) {
      if (u.dead || u.team > 1 || u.isBuilding) continue;
      this.cast(this.grid[u.team], u.x, u.y, u.visionRadius(night), u.flying);
      if (u.trueSight) this.sight[u.team].push(u.x, u.y, u.trueSight);
    }
    for (const z of w.zones) if (z.reveal && z.team < 2) this.cast(this.grid[z.team], z.x, z.y, z.radius, true);
    for (const r of w.reveals) this.cast(this.grid[r.team], r.x, r.y, r.radius, true);
  }

  tileVisible(team, x, y) {
    const c = this.map.tileAt(x, y);
    return c >= 0 && this.grid[team][c] === 1;
  }

  /** Does a team's detection (towers, wards) cover this unit? */
  detected(team, u) {
    const s = this.sight[team];
    for (let i = 0; i < s.length; i += 3) {
      const r = s[i + 2];
      if ((u.x - s[i]) * (u.x - s[i]) + (u.y - s[i + 1]) * (u.y - s[i + 1]) <= r * r) return true;
    }
    return false;
  }

  canSee(team, u) {
    if (u.team === team || u.isBuilding) return true;
    if (team > 1) return true;
    if (!this.tileVisible(team, u.x, u.y)) return false;
    if (u.hidden && !u.revealedTo(team) && !this.detected(team, u)) return false;
    return true;
  }
}

/** Default vision ranges by kind: [day, night]. */
export const VISION = {
  [K.HERO]: [1700, 1000],
  [K.CREEP]: [800, 750],
  [K.NEUTRAL]: [600, 500],
  [K.TOWER]: [1500, 1000],
  [K.BARRACKS]: [900, 700],
  [K.ANCIENT]: [1800, 1500],
  [K.FOUNTAIN]: [1800, 1800],
  [K.BOSS]: [1000, 800],
  [K.WARD]: [1300, 1300],
  [K.SUMMON]: [500, 500],
  [K.COURIER]: [350, 350],
};
