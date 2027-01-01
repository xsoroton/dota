// Puts trees, rocks, plants, lamps and the homes of monsters on the land. Always the same, thanks to seeded random numbers.
import { CELL, CELLS, TILES, WORLD } from '/shared/constants.js';
import { BASE_CENTER, BOSS_PITS, CAMPS, LANE_GEO, PATHS, RUNE_SPOTS, T } from '/shared/map.js';
import { EDGES, ramps, walled } from '../ramps.js';
import { STAIRS, WATER } from './frame.js';
import { hash2, mulberry32, noise2 } from '/shared/util.js';

const { PI } = Math;

export function furnish(land, s, detail) {
  const { map } = land;
  const { tiles, nav } = map;
  const rng = mulberry32(20240607);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const tile = (x, y) => {
    const [tx, ty] = [Math.floor(x / 100), Math.floor(y / 100)];
    return tx < 0 || ty < 0 || tx >= TILES || ty >= TILES ? -1 : tiles[ty * TILES + tx];
  };
  const blocked = (x, y) => {
    const [cx, cy] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    return cx < 0 || cy < 0 || cx >= CELLS || cy >= CELLS || nav[cy * CELLS + cx] === 1;
  };
  const put = (id, x, y, o = {}, sink = 0) => s.add(id, x, land.at(x, y) - sink, y, { yaw: rng() * PI * 2, ...o });
  const shade = (a = 0.86, b = 1.14) => { const k = a + rng() * (b - a); return [k * (0.95 + rng() * 0.1), k, k * (0.95 + rng() * 0.1)]; };
  const river = (x, y) => land.field(1, 1, x, y);
  const lane = (x, y) => land.field(1, 0, x, y);
  const path = (x, y) => land.field(1, 2, x, y);
  const base = (x, y) => land.field(2, 0, x, y);
  const camp = (x, y) => land.field(2, 1, x, y);
  const pit = (x, y) => land.field(2, 2, x, y);

  // --- woods ---------------------------------------------------------------------------------------------
  const tree = (x, y, size, seed) => {
    const dawn = land.isDawn(Math.min(WORLD, Math.max(0, x)), Math.min(WORLD, Math.max(0, y)));
    const region = noise2(x / 850, y / 850, dawn ? 21 : 22);
    const h = hash2(x, y, 31 + seed);
    let id;
    if (dawn) id = region > 0.66 ? (h < 0.75 ? 'dawn_tree3' : 'dawn_tree1') : region < 0.3 ? (h < 0.5 ? 'dawn_tree4' : 'dawn_tree2') : h < 0.46 ? 'dawn_tree1' : h < 0.9 ? 'dawn_tree2' : 'dawn_tree3';
    else id = region > 0.66 ? (h < 0.7 ? 'dusk_tree3' : 'dusk_tree2') : region < 0.32 ? (h < 0.2 ? 'dusk_shroom' : h < 0.7 ? 'dusk_tree2' : 'dusk_tree4') : h < 0.5 ? 'dusk_tree1' : h < 0.78 ? 'dusk_tree2' : h < 0.93 ? 'dusk_tree4' : 'dusk_tree3';
    put(id, x, y, { s: size, sy: size * (0.92 + rng() * 0.18), tint: shade(0.82, 1.12) }, 5);
  };
  for (const t of map.trees) {
    const edge = [[100, 0], [-100, 0], [0, 100], [0, -100]].some(([a, b]) => tile(t.x + a, t.y + b) !== T.TREE);
    tree(t.x, t.y, t.s * (edge ? 0.84 : 0.98), 1);
    if (edge && rng() < 0.5 * detail) put(land.isDawn(t.x, t.y) ? pick(['bush', 'bush', 'fern', 'mushrooms']) : pick(['dusk_bush', 'dusk_bush', 'dusk_fern', 'glowshrooms']), t.x + (rng() - 0.5) * 90, t.y + (rng() - 0.5) * 90, { s: 0.8 + rng() * 0.6, tint: shade() });
  }
  // the woods go on beyond the edge of the map
  for (let y = -1250; y < WORLD + 1250; y += 159) {
    for (let x = -1250; x < WORLD + 1250; x += 159) {
      if (x > 30 && y > 30 && x < WORLD - 30 && y < WORLD - 30) continue;
      tree(x + (rng() - 0.5) * 80, y + (rng() - 0.5) * 80, 0.95 + rng() * 0.5, 2);
    }
  }

  const ways = ramps();

  // --- cliffs ----------------------------------------------------------------------------------------------
  for (let ty = 0; ty < TILES; ty++) {
    for (let tx = 0; tx < TILES; tx++) {
      if (tiles[ty * TILES + tx] !== T.CLIFF) continue;
      const rim = tx < 2 || ty < 2 || tx >= TILES - 2 || ty >= TILES - 2;
      if ((tx + ty) % 2 && rng() < 0.45 && pit(tx * 100 + 50, ty * 100 + 50) > 600) continue; // but no holes in the wall of a pit
      if (!rim && walled(tx * 100 + 50, ty * 100 + 50)) continue;
      const [x, y] = [(tx + 0.5) * 100 + (rng() - 0.5) * 26, (ty + 0.5) * 100 + (rng() - 0.5) * 26];
      const dawn = land.isDawn(x, y);
      const k = (rim ? 0.95 : 0.7) + rng() * 0.22;
      const tall = k * (rim ? 1.25 : 0.72 + rng() * 0.3);
      put(pick(dawn ? ['dawn_cliff1', 'dawn_cliff2'] : ['dusk_cliff1', 'dusk_cliff2']), x, y, { s: k, sy: tall, tint: shade(0.9, 1.08) }, 26);
      for (let i = rng() < 0.6 ? 2 : 1; i > 0; i--) {
        if (!dawn && rng() < 0.4) continue;
        const [px, py] = [x + (rng() - 0.5) * 50, y + (rng() - 0.5) * 50];
        put(pick(dawn ? ['bush', 'bush', 'fern', 'grass'] : ['dusk_grass', 'dusk_grass', 'dusk_fern']), px, py, { s: 0.7 + rng() * 0.6, tint: shade() }, -(118 * tall - 30));
      }
    }
  }

  // --- ways up to high ground ------------------------------------------------------------------------------
  for (const w of ways) {
    const dawn = land.isDawn(w.x, w.y);
    const tone = (a, b) => shade(a, b).map((v, i) => v * (dawn ? [1, 1, 1] : [0.40, 0.355, 0.56])[i]);
    /** a: across the way, u: up the way, turn: from looking downhill, y: height, from the ground if it is not given */
    const at = (id, a, u, turn, o, y = null) => {
      const [px, py] = [w.x - w.uy * a + w.ux * u, w.y + w.ux * a + w.uy * u];
      s.add(id, px, y ?? land.at(px, py) - (o.sink ?? 0), py, { yaw: Math.atan2(-w.ux, -w.uy) + turn, ...o });
    };
    if (w.base) { // fitted stairs between two pillars, and the wall that goes on from there around the base
      at('stairs', 0, 0, 0, { tint: tone(1, 1) }, STAIRS.rise / 2);
      for (const side of [-1, 1]) at('cheek', side * (w.half + 24), 0, 0, { tint: tone(0.95, 1.08) }, STAIRS.rise / 2);
      for (const [kind, a, u, turn] of EDGES) at({ pillar: dawn ? 'dawn_pillar' : 'dusk_pillar', wall: 'wall1', ruin: 'wall2' }[kind], a, u, turn, { tint: tone(0.95, 1.07) }, 0);
      continue;
    }
    // sand with long stones across it, held by blocks at both sides
    const rows = Math.round(w.run / 34);
    for (let r = 0; r < rows; r++) {
      const u = ((r + 0.5) / rows - 0.5) * w.run;
      for (let a = -w.half + rng() * 40; a < w.half - 30;) {
        const id = pick(w.half > 150 ? ['plank1', 'plank1', 'plank2', 'plank3'] : ['plank2', 'plank2', 'plank3']);
        const k = 0.9 + rng() * 0.3;
        const wide = { plank1: 74, plank2: 52, plank3: 32 }[id] * k;
        if (a + wide * 2 < w.half + 25 && rng() > 0.12) at(id, a + wide, u + (rng() - 0.5) * 9, (rng() - 0.5) * 0.2 + (rng() < 0.5 ? PI : 0), { s: k, tilt: (rng() - 0.5) * 0.08, roll: (rng() - 0.5) * 0.06, tint: tone(0.9, 1.12), sink: 1 });
        a += wide * 2 + 3 + rng() ** 2 * 60;
      }
    }
    for (const side of [-1, 1]) {
      const out = side * (w.half + 26);
      const list = w.half > 150 ? [['blocks2', 58, 1], ['blocks1', -4, 1], ['blocks3', -66, 1.05]] : [['blocks1', 44, 0.8], ['blocks3', -28, 0.95]];
      for (const [id, u, k] of list) at(id, out + side * rng() * 9, u + (rng() - 0.5) * 12, (rng() - 0.5) * 0.4 + (side > 0 ? PI : 0), { s: k * (0.92 + rng() * 0.16), tint: tone(0.92, 1.08), sink: 5 });
    }
  }
  const onWay = (x, y) => ways.some((w) => Math.abs((x - w.x) * w.ux + (y - w.y) * w.uy) < w.run / 2 + 20 && Math.abs((y - w.y) * w.ux - (x - w.x) * w.uy) < w.half + 40);

  // --- open ground -----------------------------------------------------------------------------------------
  const G = 58 / Math.sqrt(Math.max(0.3, detail));
  for (let gy = 60; gy < WORLD - 60; gy += G) {
    for (let gx = 60; gx < WORLD - 60; gx += G) {
      const x = gx + (rng() - 0.5) * G;
      const y = gy + (rng() - 0.5) * G;
      const t = tile(x, y);
      if (t === T.CLIFF || t === T.TREE || t === T.PIT || onWay(x, y)) continue;
      const r = Math.abs(river(x, y));
      const l = lane(x, y);
      const b = base(x, y);
      const dawn = land.isDawn(x, y);
      const h = rng();
      if (r < 335) {
        if (l > 380 && r > 190 && h < 0.02) put('lily', x, y, { s: 0.9 + rng() * 0.5 }, land.at(x, y) - WATER - 1);
        else if (r > 285 && l > 300 && h < 0.05) put('reeds', x, y, { s: 0.8 + rng() * 0.5, tint: dawn ? shade() : [0.85, 0.62, 0.8] }, 4);
        else if (h > 0.985) put('rock3', x, y, { s: 0.7 + rng() * 0.7, tint: shade(0.45, 0.7) }, 4);
        continue;
      }
      if (r < 440 && l > 262) { // the bank: reeds at its foot, rocks and bushes in its face, grass hanging over its edge
        const stony = noise2(x / 190, y / 190, 15);
        const big = blocked(x, y) ? 1.35 : 1; // where nobody walks
        if (r < 356 && h < 0.24 && stony < 0.56) put('reeds', x, y, { s: 0.7 + rng() * 0.6, tint: dawn ? shade() : [0.85, 0.62, 0.8] }, 3);
        else if (stony > 0.45 && h < 0.42) put(pick(['outcrop1', 'outcrop2']), x, y, { s: (0.6 + rng() * 0.6) * big, tint: shade(0.85, 1.15).map((v, i) => v * (dawn ? [0.5, 0.45, 0.37] : [0.24, 0.205, 0.3])[i]) }, 5);
        else if (h < 0.66) put('rock3', x, y, { s: 0.45 + rng() * 0.4, tint: dawn ? shade(0.5, 0.75) : [0.27, 0.24, 0.34] }, 4);
        else if (r > 385 || h > 0.9) put(dawn ? pick(['grass', 'grass', 'fern', 'bush']) : pick(['dusk_grass', 'dusk_grass', 'dusk_fern', 'dusk_bush']), x, y, { s: 0.75 + rng() * 0.6, tint: shade() });
        continue;
      }
      if (r < 420) continue;
      if (b < 1960) {
        const worn = noise2(x / 420, y / 420, 0) * 0.6 + noise2(x / 130, y / 130, 9) * 0.4;
        if (worn > 0.5 || b < 720 || l < 300) continue;
        if (h < 0.55) put(dawn ? 'grass' : 'dusk_grass', x, y, { s: 0.9 + rng() * 0.6, tint: shade() });
        else if (h < 0.6) put(dawn ? pick(['flowers1', 'flowers2', 'flowers3']) : 'dusk_fern', x, y, { s: 0.9 + rng() * 0.4 });
        continue;
      }
      if (l < 168 || camp(x, y) < 175) {
        if (h < 0.012 && l > 120) put('rock3', x, y, { s: 0.5 + rng() * 0.5, tint: dawn ? shade() : [0.62, 0.58, 0.72] }, 3);
        continue;
      }
      if (path(x, y) < 62 && h > 0.16) continue;
      if (h < 0.7) put(dawn ? 'grass' : 'dusk_grass', x, y, { s: 0.85 + rng() * 0.8, tint: shade(0.8, 1.15) });
      else if (h < 0.75) put(dawn ? 'fern' : 'dusk_fern', x, y, { s: 0.7 + rng() * 0.5, tint: shade() });
      else if (h < 0.785) put(dawn ? pick(['flowers1', 'flowers2', 'flowers3']) : pick(['dusk_fern', 'glowshrooms']), x, y, { s: 0.8 + rng() * 0.5 });
      else if (h < 0.792) put(pick(['rock1', 'rock2', 'rock3']), x, y, { s: 0.45 + rng() * 0.4, tint: dawn ? shade() : [0.62, 0.58, 0.72] }, 4);
    }
  }

  // --- things people and monsters left ---------------------------------------------------------------------------
  const light = (x, y, id, o = {}) => {
    const { info } = s.models.get(id);
    const k = o.s ?? 1;
    land.lights.push({ x, z: y, y: land.at(x, y) + info.lightY * k, r: o.r ?? 250, c: info.light.map((v) => (v / 255) ** 2.2), k: o.k ?? 1, flicker: info.fire ? 1 : 0.25, fire: info.fire ? land.at(x, y) + info.fire * k : 0, dawn: land.isDawn(x, y) });
  };
  /** Nearest place around (x, y) where nobody can walk, seen from there; keeps lamps out of the way. */
  const aside = (x, y, from, to) => {
    for (let d = from; d <= to; d += 12) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2 + rng() * 0.2;
      const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d];
      if (blocked(px, py)) return [px, py, a];
    }
    return null;
  };
  for (const g of Object.values(LANE_GEO)) {
    let side = 1;
    for (let d = 420; d < g.length - 300; d += 560) {
      const [x, y] = g.at(d);
      const [x2, y2] = g.at(d + 20);
      const l = Math.hypot(x2 - x, y2 - y) || 1;
      side = -side;
      const px = x - ((y2 - y) / l) * side * 262;
      const py = y + ((x2 - x) / l) * side * 262;
      if (Math.abs(river(px, py)) < 470 || base(px, py) < 2050) continue;
      const id = land.isDawn(px, py) ? 'dawn_lamp' : 'dusk_lamp';
      put(id, px, py, { yaw: Math.atan2(x - px, y - py) - (id === 'dawn_lamp' ? PI / 2 : 0), s: 1.05 }, 2);
      light(px, py, id);
    }
  }
  BASE_CENTER.forEach(([bx, by], i) => {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * PI * 2 + 0.2;
      const [x, y] = [bx + Math.cos(a) * 1500, by + Math.sin(a) * 1500];
      if (x < 260 || y < 260 || x > WORLD - 260 || y > WORLD - 260 || lane(x, y) < 210) continue;
      const id = i ? 'dusk_lamp' : 'dawn_lamp';
      put(id, x, y, { yaw: -a + PI / 2, s: 1.2 }, 2);
      light(x, y, id, { s: 1.2, r: 300 });
    }
  });
  for (const p of PATHS) {
    const [x, y] = p[0];
    const spot = lane(x, y) < 420 ? aside(x, y, 60, 190) : null;
    if (!spot) continue;
    put(land.isDawn(...spot) ? 'dawn_menhir' : 'dusk_menhir', spot[0], spot[1], { yaw: Math.atan2(x - spot[0], y - spot[1]), s: 0.9 }, 3);
  }
  for (const c of CAMPS) {
    const id = `camp_${c.type}`;
    const spot = aside(c.x, c.y, 120, 420) ?? [c.x + 150, c.y, 0];
    const k = c.type === 'medium' ? 0.62 : c.type === 'large' ? 0.42 : 0.72;
    const [x, y] = [c.x + (spot[0] - c.x) * k, c.y + (spot[1] - c.y) * k];
    put(id, x, y, { yaw: Math.atan2(c.x - x, c.y - y), s: c.type === 'small' ? 0.95 : 1.05 }, 2);
    if (c.type === 'medium') light(x, y, id, { r: 330 });
    for (let i = 0; i < 4; i++) {
      const a = rng() * PI * 2;
      put(pick(['rock3', 'rock1', c.type === 'large' || c.type === 'ancient' ? 'bones' : 'stump']), c.x + Math.cos(a) * 235, c.y + Math.sin(a) * 235, { s: 0.55 + rng() * 0.4, tint: land.isDawn(c.x, c.y) ? shade() : [0.7, 0.64, 0.8] }, 3);
    }
  }
  for (const p of BOSS_PITS) {
    const back = Math.atan2(p.y - p.ey, p.x - p.ex);
    for (const [a, d, id, k] of [[0.7, 235, 'bones', 1.5], [-0.8, 250, 'bones', 1.2], [0.1, 285, 'crystals', 1.7], [-0.35, 290, 'crystals', 1.2], [1.4, 280, 'rock2', 1.1], [-1.5, 280, 'rock1', 1.2]]) {
      const [x, y] = [p.x + Math.cos(back + a) * d, p.y + Math.sin(back + a) * d];
      put(id, x, y, { s: k, tint: [0.95, 0.9, 0.85] }, 3);
      if (id === 'crystals') light(x, y, id, { s: k, r: 300 });
    }
  }
  for (const [x, y] of [...RUNE_SPOTS.power, ...RUNE_SPOTS.bounty]) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * PI * 2;
      put('rock3', x + Math.cos(a) * 66, y + Math.sin(a) * 66, { s: 0.42 + rng() * 0.2, tint: shade(0.9, 1.1) }, 1);
    }
  }
  // crystals along the river
  for (let c = 190; c < WORLD; c += 385) {
    const [cx, cy] = [c, c];
    for (const q of [1, -1]) {
      for (let d = 260; d < 700; d += 20) {
        const [x, y] = [cx + d * q * 0.707, cy - d * q * 0.707];
        if (x < 260 || y < 260 || x > WORLD - 260 || y > WORLD - 260) break;
        if (Math.abs(river(x, y)) < 415 || lane(x, y) < 330 || pit(x, y) < 460) continue;
        if (rng() < 0.42) {
          const k = 0.7 + rng() * 0.6;
          put('crystals', x, y, { s: k }, 3);
          light(x, y, 'crystals', { s: k, r: 190 });
        }
        break;
      }
    }
  }
  // fallen trees and stumps where the woods end
  for (let i = 0; i < 90 * detail; i++) {
    const [x, y] = [300 + rng() * (WORLD - 600), 300 + rng() * (WORLD - 600)];
    if (tile(x, y) !== T.GRASS || lane(x, y) < 270 || path(x, y) < 100 || Math.abs(river(x, y)) < 480) continue;
    put(pick(['log', 'stump', 'stump', land.isDawn(x, y) ? 'mushrooms' : 'bones']), x, y, { s: 0.6 + rng() * 0.3, tint: land.isDawn(x, y) ? shade() : [0.7, 0.62, 0.76] }, 3);
  }
}
