// Trees, rocks and what grows between them. These are drawn hundreds of times, so they are kept light.
// Leaves come last in every tree: info.leaves tells where they start, so that weak computers can draw fewer.
import { add, around, seg } from './anatomy.js';
import { STAIRS } from '../../client/gl/frame.js';
import { blade, block, brick, leaf, place, shard, slab, strand, turned, unit } from './geo.js';
import { Model } from './model.js';
import { noise3, random } from './noise.js';
import { ball, crag, ell, facet, half, rough } from './sdf.js';

const { sin, cos, PI, min, max, sqrt } = Math;
const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/**
 * A crown of leaves in layers: flat, lumpy pads, dark below, and on them pointed sprays of leaves that hang outwards like the tiles
 * of a roof, each dark where it grows and light at its tip. clumps: [x, y, z, r]
 */
function canopy(m, clumps, { n, colors, core, size = 19, seed = 1, flat = 0.7, droop = 0.35, mat = 'leaf' }) {
  const rng = random(seed);
  const pal = colors.map(rgb);
  const dark = rgb(core);
  const top = max(...clumps.map((c) => c[1] + c[3] * flat));
  const low = min(...clumps.map((c) => c[1] - c[3] * flat));
  const mid = [0, 1, 2].map((i) => clumps.reduce((s, c) => s + c[i], 0) / clumps.length);
  const mean = [0, 1, 2].map((i) => pal.reduce((s, c) => s + c[i], 0) / pal.length);
  const total = clumps.reduce((s, c) => s + c[3] * c[3], 0);
  const list = [];
  clumps.forEach(([x, y, z, r], j) => {
    const own = pal[j % pal.length]; // every pad has its own tone
    const lump = (a, v) => 1 + (0.11 * sin(a * 3 + j * 2.3) + 0.07 * sin(a * 5 + j)) * min(1, v * 2);
    const profile = [0, r * flat, r * 0.62, r * flat * 0.7, r * 0.86, 0, r * 0.55, -r * flat * 0.42, 0, -r * flat * 0.3];
    m.geo({ mat, bone: 'root', color: (u, v, p) => mix(dark.map((q) => q * 0.5), mix(dark, own, 0.35), max(0, min(1, 0.5 + (p[1] - y) / r / flat / 1.5))), normal: (p) => [p[0] - x, p[1] - y + r * 0.5, p[2] - z] }, place(turned(profile, 7, { crease: 180, wave: lump }), { at: [x, y, z] }));
    for (let i = Math.round((n * r * r) / total); i > 0; i--) {
      const h = 1 - 1.42 * rng() ** 0.85;
      const a = rng() * PI * 2;
      const q = sqrt(max(0, 1 - h * h));
      const d = [cos(a) * q, h, sin(a) * q];
      const e = r * (0.76 + rng() * 0.2) * lump(a, q);
      const p = [x + d[0] * e, y + d[1] * e * flat, z + d[2] * e];
      if (clumps.some((c, k) => k !== j && Math.hypot(p[0] - c[0], (p[1] - c[1]) / flat, p[2] - c[2]) < c[3] * 0.7)) continue;
      const l = size * (0.75 + rng() * 0.6);
      // away from the top of the pad, raised a little, and hanging where the crown ends
      const w = a + (rng() - 0.5) * 1.5;
      const o = unit([cos(w) * (0.45 + 0.55 * max(0, h)) + d[0] * 0.3, 0.2 * h - (0.35 + droop) * q + (rng() - 0.5) * 0.3, sin(w) * (0.45 + 0.55 * max(0, h)) + d[2] * 0.3]);
      const s = unit([o[1] * d[2] - o[2] * d[1], o[2] * d[0] - o[0] * d[2], o[0] * d[1] - o[1] * d[0]]);
      const hgt = (p[1] - low) / (top - low);
      const one = pal[Math.floor(rng() * pal.length)];
      const glow = 0.42 + 0.44 * hgt + 0.2 * max(0, h) + rng() * 0.12;
      const c = mean.map((v, k) => (v * 0.25 + own[k] * 0.45 + one[k] * 0.3) * glow);
      // light falls on the whole crown rather than on single leaves
      const crown = unit([p[0] - mid[0], (p[1] - mid[1]) * 1.3, p[2] - mid[2]]);
      list.push([rng(), c, leaf(p, o.map((v) => v * l), s, l * 0.36, unit([d[0] + crown[0] * 0.7, d[1] + crown[1] * 0.7 + 0.55, d[2] + crown[2] * 0.7]))]);
    }
  });
  // in random order, so that any first part of them is spread evenly
  for (const [, c, g] of list.sort((a, b) => a[0] - b[0])) m.geo({ mat, bone: 'root', color: (u, v) => c.map((q) => min(1, q * (0.6 + 0.62 * v))), mark: 'leaves' }, g);
}

function tree(id, height, mats) {
  const m = new Model(id, { height, dark: 0.72, light: 1.1 });
  m.materials(mats);
  m.bone('root', null, [0, 0, 0]);
  Object.assign(m.info, { rig: 'prop', top: height, sway: 1 });
  return m;
}
function trunk(m, mat, path, widths, roots = 4, seed = 1) {
  const rng = random(seed);
  m.geo({ mat, bone: 'root' }, strand(path, widths, { sides: 7, n: 8 }));
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * PI * 2 + rng();
    const w = widths[0];
    m.geo({ mat, bone: 'root' }, strand([[sin(a) * w * 0.4, w * 1.7, cos(a) * w * 0.4], [sin(a) * w * 1.3, w * 0.55, cos(a) * w * 1.3], [sin(a) * w * 2.5, -3, cos(a) * w * 2.5]], [w * 0.55, w * 0.44, w * 0.16], { sides: 5, n: 4 }));
  }
}
const branch = (m, mat, a, b, w, bend = 8) => m.geo({ mat, bone: 'root' }, strand([a, add(seg(a, b, 0.5), 0, bend, 0), b], [w, w * 0.7, w * 0.4], { sides: 5, n: 4 }));

const WOOD = { bark: ['#6b4c34', { pat: 'wood' }], pale: ['#d9d0bd', { pat: 'wood' }], dark: ['#2d232c', { pat: 'wood' }], leaf: ['#5f9a35', { pat: 'leaf' }], cone: ['#7a5230', { pat: 'wood' }], glow: ['#c07aff', { glow: 0.85 }], cap: ['#5a3a5e', { pat: 'skin', rough: 0.45 }], under: ['#e0a8ff', { glow: 0.55 }], ember: ['#ff7a2a', { glow: 0.8 }], snow: ['#eef2f4', { pat: 'fur' }] };

export function dawn_tree1() {
  const m = tree('dawn_tree1', 235, WOOD);
  trunk(m, 'bark', [[0, 0, 0], [5, 45, 2], [-2, 92, -3], [3, 134, 2]], [13, 9.6, 8, 4.4], 5, 3);
  for (const b of [[40, 138, 12], [-36, 146, 18], [6, 150, -40]]) branch(m, 'bark', [-1, 84, -2], b, 5);
  canopy(m, [[0, 186, 0, 44], [42, 160, 20, 35], [-40, 164, 26, 34], [12, 162, -46, 36], [-36, 148, -30, 32], [58, 138, -22, 27], [2, 138, 52, 30], [-62, 136, 2, 26]], { n: 800, colors: ['#587538', '#466432', '#6b843f', '#506d37'], core: '#2b4220', seed: 11 });
  return m;
}
export function dawn_tree2() {
  const m = tree('dawn_tree2', 215, WOOD);
  trunk(m, 'bark', [[0, 0, 0], [-8, 40, 3], [-3, 78, 6], [-10, 118, 4]], [14, 10, 8, 4.6], 5, 8);
  for (const b of [[36, 116, -20], [-48, 122, -8], [-2, 126, 42]]) branch(m, 'bark', [-4, 70, 5], b, 5.4);
  canopy(m, [[-6, 164, 0, 42], [38, 140, -26, 37], [-48, 142, -12, 34], [-2, 138, 44, 36], [54, 120, 22, 27], [-34, 118, -46, 28]], { n: 770, colors: ['#6f7f3a', '#7f8843', '#5a7235', '#8f8f48'], core: '#3a4a20', seed: 23 });
  return m;
}
export function dawn_tree3() {
  const m = tree('dawn_tree3', 262, WOOD);
  trunk(m, 'bark', [[0, 0, 0], [1, 90, 0], [0, 236, 0]], [10, 7, 2], 4, 5);
  pine(m, 254, 7, 62, ['#3a6446', '#48744b', '#5b8553', '#325843'], '#1f3b2c', 9);
  return m;
}
export function dawn_tree4() {
  const m = tree('dawn_tree4', 205, WOOD);
  trunk(m, 'pale', [[0, 0, 0], [7, 44, -3], [1, 88, 4], [7, 128, 0]], [9.4, 7, 6, 3], 4, 13);
  for (const b of [[34, 128, 14], [-30, 120, -16]]) branch(m, 'pale', [3, 74, 2], b, 4);
  canopy(m, [[4, 168, 0, 37], [38, 146, 20, 29], [-34, 142, -20, 31], [2, 136, -38, 25], [-8, 128, 36, 27], [46, 122, -18, 22]], { n: 690, colors: ['#a08943', '#8f7c3b', '#b09a55', '#7f7c3e'], core: '#5a4a22', seed: 37, size: 17 });
  return m;
}
/** Layers of hanging needles. */
function pine(m, h, layers, r, colors, core, seed) {
  const rng = random(seed);
  const pal = colors.map(rgb);
  const c0 = rgb(core);
  for (let j = 0; j < layers; j++) {
    const t = j / (layers - 1);
    const y = 46 + (h - 74) * t;
    const q = r * (1 - t * 0.84);
    m.geo({ mat: 'leaf', bone: 'root', color: () => c0.map((v) => v * (0.7 + t * 0.4)), normal: (p) => [p[0], q * 0.7, p[2]] }, place(turned([0, q * 0.9 + 6, q * 0.34, q * 0.4, q * 0.8, -5, 0, q * 0.1], 8, { crease: 180 }), { at: [0, y, 0] }));
  }
  const list = [];
  for (let j = 0; j < layers; j++) {
    const t = j / (layers - 1);
    const y = 46 + (h - 74) * t;
    const q = r * (1 - t * 0.84);
    const n = Math.round(54 - 26 * t);
    for (let i = 0; i < n; i++) {
      const a = ((i + rng() * 0.8) / n) * PI * 2;
      const k = 0.24 + rng() * 0.2;
      const p = [sin(a) * q * k, y + q * 0.3 + rng() * 5, cos(a) * q * k];
      const l = q * (0.66 + rng() * 0.3);
      const d = [sin(a) * l * 0.9, -l * 0.42 - rng() * 5, cos(a) * l * 0.9];
      const c = pal[Math.floor(rng() * pal.length)].map((v) => min(1, v * (0.62 + 0.5 * t + rng() * 0.14)));
      list.push([rng(), c, leaf(p, d, [cos(a), rng() * 0.5 - 0.25, -sin(a)], 3.4 + q * 0.065, unit([sin(a) * 0.8, 0.85, cos(a) * 0.8]))]);
    }
  }
  for (const [, c, g] of list.sort((a, b) => a[0] - b[0])) m.geo({ mat: 'leaf', bone: 'root', color: (u, v) => c.map((q) => min(1, q * (0.58 + 0.66 * v))), mark: 'leaves' }, g);
}

export function dusk_tree1() {
  const m = tree('dusk_tree1', 230, WOOD);
  trunk(m, 'dark', [[0, 0, 0], [12, 44, 4], [-6, 88, -4], [10, 136, 6]], [13, 10, 8, 4], 6, 6);
  for (const b of [[52, 150, -8], [-46, 140, 22], [2, 146, -44], [26, 158, 42]]) branch(m, 'dark', [-3, 82, -3], b, 5, 14);
  canopy(m, [[8, 184, 2, 37], [54, 160, -10, 31], [-48, 154, 26, 31], [4, 158, -48, 30], [28, 160, 44, 26], [-34, 134, -30, 25]], { n: 710, colors: ['#6f3026', '#7f3e29', '#542622', '#93502f'], core: '#33161a', seed: 41, size: 20, droop: 0.6 });
  return m;
}
export function dusk_tree2() {
  const m = tree('dusk_tree2', 225, WOOD);
  trunk(m, 'dark', [[0, 0, 0], [-10, 38, 6], [6, 84, 0], [-4, 128, -4]], [12, 9, 7.4, 4], 6, 16);
  for (const b of [[-48, 130, 6], [44, 134, 18], [2, 142, -42]]) branch(m, 'dark', [3, 74, 1], b, 5, 12);
  canopy(m, [[-4, 170, 0, 38], [-48, 142, 8, 31], [44, 146, 20, 32], [2, 150, -44, 32], [24, 124, 50, 24], [-26, 128, 44, 25]], { n: 710, colors: ['#54404e', '#66495a', '#44353f', '#7a5557'], core: '#211821', seed: 53, size: 20, droop: 0.7 });
  return m;
}
export function dusk_tree3() {
  const m = tree('dusk_tree3', 266, WOOD);
  trunk(m, 'dark', [[0, 0, 0], [2, 90, 0], [0, 240, 0]], [10, 7, 2], 5, 25);
  pine(m, 258, 7, 58, ['#33464a', '#3d5354', '#29393f', '#4c6360'], '#151f24', 19);
  return m;
}
/** Dead wood with embers on its twigs. */
export function dusk_tree4() {
  const m = tree('dusk_tree4', 220, WOOD);
  const rng = random(61);
  trunk(m, 'dark', [[0, 0, 0], [-9, 40, -4], [8, 82, 6], [0, 120, 0]], [14, 10, 8, 5], 6, 34);
  const tips = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const o = [sin(a) * 3, 70 + i * 6, cos(a) * 3];
    const p = [o[0] + sin(a) * (40 - i * 1.6), o[1] + 30 + rng() * 20, o[2] + cos(a) * (40 - i * 1.6)];
    const q = [p[0] + sin(a + 0.7) * 22, p[1] + 34 + rng() * 16, p[2] + cos(a + 0.7) * 22];
    m.geo({ mat: 'dark', bone: 'root' }, strand([o, p, q], [5, 3, 0.4], { sides: 5, n: 7 }), strand([p, add(p, sin(a - 0.8) * 24, 14, cos(a - 0.8) * 24)], [2.4, 0.2], { sides: 4, n: 2 }));
    tips.push(p, q, add(p, sin(a - 0.8) * 24, 14, cos(a - 0.8) * 24), seg(p, q, 0.5));
  }
  const pal = ['#ff7a3a', '#e8542e', '#a8323a'].map(rgb);
  for (let i = 0; i < 130; i++) {
    const t = tips[i % tips.length];
    const d = unit([rng() - 0.5, rng() * 0.6 - 0.5, rng() - 0.5]);
    const p = [t[0] + (rng() - 0.5) * 16, t[1] + (rng() - 0.4) * 14, t[2] + (rng() - 0.5) * 16];
    const c = pal[i % 3];
    m.geo({ mat: 'leaf', bone: 'root', color: () => c, mark: 'leaves' }, leaf(p, d.map((v) => v * 12), unit([d[2], 0.2, -d[0]]), 4, unit([d[0], 1, d[2]])));
  }
  return m;
}
/** A mushroom as tall as a tree, for the deep woods of Dusk. */
export function dusk_shroom() {
  const m = tree('dusk_shroom', 190, WOOD);
  for (const [x, z, h, r, l] of [[0, 0, 150, 58, 10], [42, 24, 84, 32, -6], [-36, 30, 58, 22, 5]]) {
    m.geo({ mat: 'pale', bone: 'root' }, strand([[x, -3, z], [x + l, h * 0.5, z + l * 0.4], [x, h - 4, z]], [r * 0.24, r * 0.17, r * 0.22], { sides: 8, n: 7 }));
    m.geo({ mat: 'under', bone: 'root' }, place(turned([r * 0.2, h - 6, r * 0.9, h - 2], 14, { crease: 60 }), { at: [x, 0, z], s: 1 }), place(turned([r * 0.92, h + 1, r * 0.2, h - 7], 14, { crease: 60 }), { at: [x, 0, z] }));
    m.geo({ mat: 'cap', bone: 'root', color: (u, v, p) => (sin(p[0] * 0.31 + p[2] * 0.13) * sin(p[2] * 0.29) > 0.52 && v < 0.85 ? 'glow' : 'cap') }, place(turned([0, h + r * 0.62, r * 0.45, h + r * 0.52, r * 0.82, h + r * 0.26, r, h, r * 0.9, h - 3], 16, { crease: 70 }), { at: [x, 0, z] }));
  }
  return m;
}

// --- rocks -------------------------------------------------------------------------------------------------------------

const ROCK = { rock: ['#827f77', { pat: 'stone' }], hewn: ['#8d8a80', { pat: 'hewn' }], basalt: ['#3a3444', { pat: 'hewn' }], dark: ['#6a685f', { pat: 'stone' }], moss: ['#6f9a38', { pat: 'leaf' }], ash: ['#4a4456', { pat: 'stone' }], ash2: ['#37323f', { pat: 'stone' }], gold: ['#c9a04a', { pat: 'metal', rough: 0.45 }], ember: ['#ff6a2a', { glow: 0.8 }], violet: ['#a86aff', { pat: 'crystal', glow: 0.4 }], blue: ['#6ae0ff', { pat: 'crystal', glow: 0.4 }], lichen: ['#6a3f63', { pat: 'leaf' }] };
function stone(id, h, grid, tris, build) {
  const m = new Model(id, { height: h, dark: 0.74, light: 1.08 });
  m.materials(ROCK);
  m.bone('root', null, [0, 0, 0]);
  m.piece('rock', grid, tris);
  build(m, random(id.length * 7 + h));
  Object.assign(m.info, { rig: 'prop', top: h });
  return m;
}
const crags = (m, rng, mat, list) => m.part({ mat, name: 'rock', detail: 0.9 }, list.map(([x, z, r, h, n = 6]) => ['root', crag([x, h * 1.55, z], -14, r * 1.25, n, rng, rng() * 6)]));
/** Cliffs of Dawn: broken blocks, one above the other, with moss wherever rain and dust can settle. */
const wall = (m, rng, list) => {
  m.part({ mat: 'rock', k: 0.7, name: 'rock' }, list.flatMap(([x, z, r, h]) => [0.42, 0.78, 1].map((t, i) => {
    const q = r * (1.06 - i * 0.14);
    const y = h * t;
    const at = [x + (rng() - 0.5) * 12 * i, z + (rng() - 0.5) * 12 * i];
    return ['root', facet(ell([at[0], y - h * 0.3, at[1]], [q * 1.2, h * 0.36, q * 1.05], [(rng() - 0.5) * 24, rng() * 360, (rng() - 0.5) * 24]), 13, 0.42, rng)];
  })));
  const moss = rgb('#46562c');
  const pale = rgb('#978e7d');
  m.tone = (p, n, mat) => {
    const f = noise3(p[0] / 17, p[1] / 17, p[2] / 17, 9);
    const g = min(1, max(0, (n[1] - 0.6 + (f - 0.5) * 1.1) * 4));
    const layer = 0.5 + 0.5 * sin(p[1] * 0.16 + f * 3);
    return mix(mix(mat.c, pale, layer * 0.45), moss.map((v) => v * (0.8 + 0.4 * f)), g);
  };
};
export const dawn_cliff1 = () => stone('dawn_cliff1', 190, 4.8, 1100, (m, rng) => wall(m, rng, [[0, 0, 66, 128], [48, 28, 46, 82], [-44, 34, 48, 104], [12, -44, 50, 152]]));
export const dawn_cliff2 = () => stone('dawn_cliff2', 170, 4.8, 1100, (m, rng) => wall(m, rng, [[-8, 4, 64, 104], [44, -22, 50, 140], [-40, -34, 50, 124], [22, 46, 44, 66]]));
export const dusk_cliff1 = () => stone('dusk_cliff1', 210, 5.2, 900, (m, rng) => { crags(m, rng, 'ash', [[0, 0, 56, 112], [46, 24, 38, 70], [-42, 30, 40, 84], [12, -44, 42, 122]]); });
export const dusk_cliff2 = () => stone('dusk_cliff2', 200, 5.2, 900, (m, rng) => { crags(m, rng, 'ash', [[-10, 6, 54, 94], [42, -22, 42, 116], [-40, -34, 38, 80], [24, 44, 34, 56]]); m.geo({ mat: 'violet', bone: 'root' }, ...[[34, 34, 34, 7, 30], [44, 30, 22, 5, 50], [26, 44, 20, 5, 16]].map(([x, z, l, r, t]) => place(shard(l, r, { sides: 5, seed: l }), { at: [x, 34, z], rot: [14, 0, -t] }))); });
export const rock1 = () => stone('rock1', 40, 2.4, 260, (m, rng) => m.part({ mat: 'rock', k: 0.5 }, [['root', facet(ell([0, 10, 0], [30, 24, 24]), 16, 0.24, rng)], ['root', facet(ell([24, 4, 12], [15, 12, 14]), 12, 0.26, rng)]]));
export const rock2 = () => stone('rock2', 52, 2.6, 260, (m, rng) => m.part({ mat: 'dark', k: 0.5 }, [['root', facet(ell([0, 15, 0], [22, 34, 20], [8, 0, -10]), 16, 0.24, rng)], ['root', facet(ell([-20, 6, 8], [16, 14, 15]), 12, 0.26, rng)], ['root', facet(ell([14, 4, -16], [13, 10, 13]), 12, 0.26, rng)]]));
export const rock3 = () => stone('rock3', 22, 1.8, 200, (m, rng) => m.part({ mat: 'rock', k: 0.4 }, [['root', facet(ell([0, 4, 0], [16, 10, 13]), 12, 0.28, rng)], ['root', facet(ell([-17, 2, 6], [9, 6, 8]), 10, 0.28, rng)], ['root', facet(ell([12, 1, 12], [7, 5, 7]), 10, 0.28, rng)]]));
/** Broken rock in the banks of the river, for both sides: the colour comes from where it lies. */
const outcrop = (id, list) => () => stone(id, 40, 2.6, 360, (m, rng) => {
  m.part({ mat: 'hewn', k: 0.6, name: 'rock' }, list.map(([x, z, r, h]) => ['root', facet(ell([x, h * 0.2, z], [r * 1.25, h * 1.05, r], [(rng() - 0.5) * 30, rng() * 360, (rng() - 0.5) * 30]), 12, 0.46, rng)]));
  m.tone = (p, n, mat) => mat.c.map((v) => v * (0.7 + 0.35 * min(1, max(0, p[1] / 22)) + 0.14 * n[1]));
});
export const outcrop1 = outcrop('outcrop1', [[0, 0, 28, 30], [36, 10, 18, 17], [-30, 16, 20, 21], [10, -28, 15, 12]]);
export const outcrop2 = outcrop('outcrop2', [[-6, 0, 22, 22], [24, -10, 24, 32], [54, 8, 14, 12], [-36, 6, 15, 13]]);

// --- hewn stone: stairs, walls and what stands beside them, see "ways up to high ground" in client/gl/furnish.js

const STONES = ['#8f8a77', '#979079', '#898875', '#86887a', '#9c937c', '#8d8672'].map(rgb);
const stoneOf = (rng, a, b) => { const k = a + rng() * (b - a); return STONES[Math.floor(rng() * STONES.length)].map((v) => v * k); };
/** A flat stone seen from above: outline [[x, z], ...] around it, height of its top, how far down it goes. No underside. */
function flagstone(outline, y, deep, edge) {
  const n = outline.length;
  const mid = [0, 1].map((k) => outline.reduce((s, p) => s + p[k], 0) / n);
  const pos = [];
  const tri = [];
  for (const [r, h] of [[edge, 0], [0, -edge * 0.8], [0, -deep]]) {
    for (const [x, z] of outline) {
      const l = Math.hypot(x - mid[0], z - mid[1]);
      pos.push(x - ((x - mid[0]) / l) * r, y + h, z - Math.sign(z - mid[1]) * Math.min(r, Math.abs(z - mid[1])));
    }
  }
  for (let i = 1; i < n - 1; i++) tri.push(0, i, i + 1);
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) {
    const [p, q, j] = [k * n, (k + 1) * n, (i + 1) % n];
    tri.push(p + i, q + i, p + j, p + j, q + i, q + j);
  }
  return { pos, tri, uv: new Array((pos.length / 3) * 2).fill(0), crease: 24 };
}
/** Outline of a worn, almost rectangular stone. Runs around so that its top looks up. */
function worn(x0, x1, z0, z1, rng, chip, wave = 2) {
  const c = () => (rng() < 0.6 ? 2 + rng() * chip * 0.4 : chip * (0.5 + rng() * 0.6));
  const j = () => (rng() - 0.5) * wave;
  const out = [];
  for (const [x, z, sx, sz] of [[x0, z0, 1, 1], [x0, z1, 1, -1], [x1, z1, -1, -1], [x1, z0, -1, 1]]) {
    const [p, q] = [[x + sx * c() + j() * 0.3, z + j()], [x + j() * 0.5, z + sz * Math.min(c(), (z1 - z0) * 0.35)]];
    out.push(...(sx === sz ? [p, q] : [q, p]));
  }
  return out;
}
/** Lay a flat stone: darker and mossy at the back where dirt gathers, worn bright along its front (+z). */
function lay(m, outline, y, deep, edge, rng, moss = 0.5) {
  const c = stoneOf(rng, 0.88, 1.08);
  const zs = outline.map((p) => p[1]);
  const [z0, z1] = [min(...zs), max(...zs)];
  const green = rgb('#5b6638');
  m.geo({ mat: 'hewn', bone: 'root', color: (u, v, p) => {
    const t = max(0, min(1, (p[2] - z0) / (z1 - z0)));
    const low = max(0, (y - edge - p[1]) / deep);
    return mix(c.map((v) => v * (0.62 + 0.46 * t) * (1 - 0.72 * low)), green, moss * (1 - t) ** 2 * (1 - low));
  } }, flagstone(outline, y, deep, edge));
}
/** A squared block whose corners are not quite where they should be. Half sizes. */
function hewn(at, size, rng, { rot = null, off = 0.07, bevel = 3, top = 1 } = {}) {
  const b = brick(size, bevel);
  const move = Array.from({ length: 8 }, (_, i) => size.map((v, k) => (rng() - 0.5) * 2 * off * v + (k !== 1 && i & 2 ? (i & (1 << k) ? 1 : -1) * v * (top - 1) : 0)));
  for (let i = 0; i < 24; i++) for (let k = 0; k < 3; k++) b.pos[i * 3 + k] += move[i % 8][k];
  return place(b, { at, rot });
}
function pile(m, rng, mat, list, { moss = 0.4, low = 0, high = 100 } = {}) {
  const green = rgb('#66763c');
  for (const [at, size, o] of list) {
    const c = stoneOf(rng, 1.02, 1.16);
    const up = at[1] + size[1] * 0.6;
    m.geo({ mat, bone: 'root', color: (u, v, p) => mix(c.map((v) => v * (0.62 + 0.4 * min(1, max(0, (p[1] - low) / (high - low))))), green, p[1] > up ? moss * noise3(p[0] / 19, p[1] / 19, p[2] / 19, 4) : 0) }, hewn(at, size, rng, o));
  }
}
const masonry = (id, top, build) => () => {
  const m = new Model(id, { height: top, dark: 0.74, light: 1.08 });
  m.materials(ROCK);
  m.bone('root', null, [0, 0, 0]);
  build(m, random(id.length * 13 + top));
  Object.assign(m.info, { rig: 'prop', top });
  return m;
};

/** The stairs into a base. Their front looks along z, their middle is half way up: see STAIRS in client/gl/land.js. */
export const stairs = masonry('stairs', 40, (m, rng) => {
  const { half, run, rise, steps } = STAIRS;
  const row = (z0, z1, y, wide, k) => {
    const n = 4 + Math.floor(rng() * 2.6);
    const w = Array.from({ length: n }, () => 0.6 + rng());
    const sum = w.reduce((a, b) => a + b, 0);
    let x = -wide;
    for (const q of w) {
      const to = x + (q / sum) * wide * 2;
      const f = (rng() - 0.5) * 5;
      lay(m, worn(x + 0.8, to - 0.8, z0 - 5, z1 + f, rng, 9), y + (rng() - 0.5) * 2.4, 30, 2.6, rng, k);
      x = to;
    }
  };
  const d = run / steps;
  row(run / 2 + 1, run / 2 + 40, -rise / 2 + 1.5, half - 26, 0.35);
  for (let i = 0; i < steps; i++) row(run / 2 - (i + 1) * d, run / 2 - i * d, -rise / 2 + ((i + 0.5) * rise) / steps - 1, half + (rng() - 0.5) * 8, 0.55);
  row(-run / 2 - 44, -run / 2, rise / 2 + 1.5, half - 8, 0.35);
});
/** Beside the stairs: two blocks that go down with them. */
export const cheek = masonry('cheek', 90, (m, rng) => {
  const { run, rise } = STAIRS;
  pile(m, rng, 'hewn', [[0.09, 0.14], [0.37, 0.14]].map(([z, l]) => [[(rng() - 0.5) * 4, -z * rise - 14, z * run], [24, 36, l * run * 0.97], { rot: [(rng() - 0.5) * 4, (rng() - 0.5) * 5, 0], bevel: 4 }]), { low: -rise / 2 - 10, high: 20, moss: 0.5 });
});
/** The wall around a base: 0 is the low ground, the high ground behind it lies at STAIRS.rise. */
const wallOf = (id, list) => masonry(id, 200, (m, rng) => pile(m, rng, 'hewn', list, { low: -10, high: 150 }));
export const wall1 = wallOf('wall1', [
  [[0, 8, 4], [74, 22, 30], { bevel: 4 }], [[-35, 60, 0], [36, 32, 25]], [[37, 58, 1], [35, 30, 24]], [[-18, 118, -1], [54, 28, 23]], [[54, 116, 0], [18, 27, 24]],
  [[-44, 164, 0], [28, 18, 22]], [[22, 163, -1], [38, 18, 23]], [[-2, 189, 0], [75, 9, 29], { bevel: 4, rot: [0, 0, 0.8] }]]);
export const wall2 = wallOf('wall2', [
  [[0, 8, 4], [72, 22, 31], { bevel: 4 }], [[-36, 60, 0], [35, 32, 25]], [[34, 56, 2], [36, 28, 25]], [[-40, 118, -1], [32, 28, 23]], [[22, 108, 0], [30, 26, 24], { rot: [0, 4, -3] }],
  [[-42, 166, 0], [27, 20, 23], { rot: [0, -5, 2] }], [[14, 152, 2], [22, 18, 20], { rot: [0, 12, -6] }], [[60, 90, 6], [14, 12, 17], { rot: [8, 20, -14] }]]);
/** At the top of the stairs. Dawn: a tall smooth fin of pale stone. */
export const dawn_pillar = masonry('dawn_pillar', 330, (m, rng) => {
  pile(m, rng, 'hewn', [[[0, 12, 0], [42, 26, 42], { bevel: 5 }], [[0, 96, 0], [33, 60, 33], { bevel: 5, top: 0.92, off: 0.03 }], [[0, 164, 0], [39, 12, 39], { bevel: 4, off: 0.03 }]], { low: -10, high: 150 });
  const fin = [-30, 0, 28, 0, 32, 36, 29, 76, 15, 122, -12, 166, -24, 176, -17, 142, -15, 104, -24, 62, -32, 28];
  const c = rgb('#b8a992');
  m.geo({ mat: 'hewn', bone: 'root', color: (u, v, p) => c.map((v) => v * (0.8 + 0.26 * min(1, (p[1] - 170) / 90))) }, place(slab(fin, 20, { edge: 6, lip: 12 }), { at: [0, 174, 0] }));
  m.geo({ mat: 'gold', bone: 'root' }, place(slab([-9, 20, 9, 20, 13, 40, 9, 70, 0, 92, -5, 70, -11, 40], 21, { edge: 2 }), { at: [0, 174, 0] }));
});
/** Dusk: broken basalt with fire inside. */
export const dusk_pillar = masonry('dusk_pillar', 300, (m, rng) => {
  pile(m, rng, 'basalt', [[[0, 12, 0], [44, 26, 44], { bevel: 5 }], [[0, 92, 0], [32, 56, 32], { bevel: 5, top: 0.9, off: 0.06 }], [[0, 170, 0], [38, 13, 38], { bevel: 5, off: 0.06 }]], { low: -10, high: 150, moss: 0 });
  m.geo({ mat: 'ember', bone: 'root' }, place(brick([27, 5, 27], 1), { at: [0, 153, 0] }));
  for (const [x, z, h, r, a, b] of [[0, 0, 124, 17, 3, -4], [25, 20, 66, 9, -16, 14], [-24, 22, 74, 9, 15, 13], [22, -24, 58, 9, -14, -14], [-24, -22, 50, 8, 14, -15]]) m.geo({ mat: 'basalt', bone: 'root' }, place(shard(h, r, { sides: 5, base: 0.7, cut: 0.6, seed: h }), { at: [x, 178, z], rot: [b, 0, a] }));
});
/** Long thin stones that lie across a sandy way down to the river. */
const plank = (id, l, d) => masonry(id, 10, (m, rng) => lay(m, worn(-l, l, -d, d, rng, 13, 5), 5, 16, 2.4, rng, 0.3));
export const plank1 = plank('plank1', 74, 15);
export const plank2 = plank('plank2', 52, 14);
export const plank3 = plank('plank3', 32, 12);
/** Large squared blocks at the sides of such a way. */
export const blocks1 = masonry('blocks1', 60, (m, rng) => pile(m, rng, 'hewn', [[[0, 14, 0], [31, 30, 28], { bevel: 5, rot: [3, 6, -3], off: 0.12 }], [[10, 1, 47], [25, 20, 19], { bevel: 4, rot: [-4, -12, 5], off: 0.12 }]], { low: -20, high: 40, moss: 0.7 }));
export const blocks2 = masonry('blocks2', 66, (m, rng) => pile(m, rng, 'hewn', [[[0, 6, 0], [36, 24, 27], { bevel: 5, rot: [2, -5, 3], off: 0.12 }], [[-7, 42, -2], [23, 17, 21], { bevel: 4, rot: [0, 17, -3], off: 0.12 }]], { low: -20, high: 50, moss: 0.7 }));
export const blocks3 = masonry('blocks3', 40, (m, rng) => pile(m, rng, 'hewn', [[[0, 6, 0], [24, 20, 22], { bevel: 4, rot: [6, 20, 8], off: 0.14 }]], { low: -20, high: 30, moss: 0.7 }));
export const crystals = () => stone('crystals', 60, 2.4, 160, (m, rng) => {
  m.part({ mat: 'dark', k: 0.5 }, [['root', facet(ell([0, 2, 0], [24, 10, 20]), 12, 0.28, rng)]]);
  m.geo({ mat: 'blue', bone: 'root' }, ...[[0, 0, 50, 8, 2, 4], [10, 6, 34, 6, 26, 10], [-10, 4, 38, 6.4, -22, 8], [3, -9, 28, 5, 8, -28], [-6, 10, 22, 5, -14, 30]].map(([x, z, l, r, a, b]) => place(shard(l, r, { sides: 6, seed: l }), { at: [x, 4, z], rot: [b, 0, -a] })));
  Object.assign(m.info, { light: [90, 200, 255], lightY: 26 });
});

// --- undergrowth ------------------------------------------------------------------------------------------------------------

const PLANT = { leaf: ['#5f9a35', { pat: 'leaf' }], fern: ['#4f8f3a', { pat: 'leaf' }], tip: ['#9cc84e', { pat: 'leaf' }], violet: ['#5a3a78', { pat: 'leaf' }], pink: ['#b0508f', { pat: 'leaf' }], stem: ['#e8dcc4', { pat: 'skin' }], red: ['#d8432f', { rough: 0.4 }], dot: ['#fff4dc', {}], glow: ['#b46aff', { glow: 0.8 }], glow2: ['#6ae8ff', { glow: 0.8 }], reed: ['#8aa04a', { pat: 'leaf' }], brown: ['#6b4327', { pat: 'fur' }], lily: ['#3f7046', { pat: 'leaf', rough: 0.35 }], white: ['#fff0f4', { pat: 'cloth' }], gold: ['#ffd75a', { glow: 0.25 }], wood: ['#6d4d34', { pat: 'wood' }], cut: ['#d2a871', { pat: 'wood' }], bone: ['#d8ccae', { pat: 'bone' }], blue: ['#6a8cff', { pat: 'cloth' }], dark: ['#2d232c', { pat: 'wood' }] };
function plant(id, h, build) {
  const m = new Model(id, { height: h, dark: 0.62, light: 1.1 });
  m.materials(PLANT);
  m.bone('root', null, [0, 0, 0]);
  Object.assign(m.info, { rig: 'prop', top: h, sway: 1, leaves: 0 });
  build(m, random(h * 3 + id.length));
  return m;
}
const up = (p, d) => unit([d[0] * 0.5, 1, d[2] * 0.5]);
function fronds(m, rng, { n, l, w, colors, rise = 0.7, r = 2, mat = 'leaf', parts = 3 }) {
  const pal = colors.map(rgb);
  for (let i = 0; i < n; i++) {
    const a = ((i + rng() * 0.6) / n) * PI * 2;
    const [s, c] = [sin(a), cos(a)];
    const len = l * (0.75 + rng() * 0.4);
    const col = pal[Math.floor(rng() * pal.length)];
    let p = [s * r, 0, c * r];
    for (let k = 0; k < parts; k++) {
      const t = k / parts;
      const d = [s * len / parts, (len / parts) * (rise * (1 - t * 1.7)), c * len / parts];
      const q = d.map((v) => v * 1.5);
      m.geo({ mat, bone: 'root', color: (u, v) => col.map((x) => min(1, x * (0.62 + 0.5 * (t + v / parts)))) }, leaf(p, q, [c, 0, -s], w * (1 - t * 0.5), up(p, d)));
      p = p.map((v, j) => v + d[j]);
    }
  }
}
export const grass = () => plant('grass', 24, (m, rng) => { fronds(m, rng, { n: 11, l: 17, w: 1.9, colors: ['#61803a', '#768f42', '#506e33'], rise: 1.9, r: 4, parts: 2 }); fronds(m, rng, { n: 6, l: 13, w: 1.7, colors: ['#93a452'], rise: 2.6, r: 2, parts: 2 }); });
export const dusk_grass = () => plant('dusk_grass', 24, (m, rng) => { fronds(m, rng, { n: 11, l: 17, w: 1.8, colors: ['#5a4a3c', '#6f5a42', '#463a36'], rise: 1.9, r: 4, parts: 2 }); fronds(m, rng, { n: 5, l: 13, w: 1.6, colors: ['#94683f'], rise: 2.6, r: 2, parts: 2 }); });
export const fern = () => plant('fern', 34, (m, rng) => { fronds(m, rng, { n: 9, l: 38, w: 8, colors: ['#4b7338', '#5d843f', '#3f6533'] }); fronds(m, rng, { n: 5, l: 24, w: 6, colors: ['#7f9a48'], rise: 1.3 }); });
export const dusk_fern = () => plant('dusk_fern', 34, (m, rng) => { fronds(m, rng, { n: 9, l: 36, w: 7, colors: ['#4f3b46', '#634654', '#3d3039'] }); fronds(m, rng, { n: 5, l: 24, w: 5, colors: ['#93503f'], rise: 1.4 }); });
export const bush = () => plant('bush', 48, (m) => canopy(m, [[0, 20, 0, 24], [18, 14, 8, 17], [-16, 15, -8, 18]], { n: 120, colors: ['#5f7f38', '#7a9042', '#4c6d32'], core: '#2b4220', size: 14, seed: 71 }));
export const dusk_bush = () => plant('dusk_bush', 48, (m) => canopy(m, [[0, 19, 0, 23], [17, 13, 9, 17], [-17, 14, -6, 17]], { n: 120, colors: ['#74352f', '#54404e', '#8f4a30'], core: '#261820', size: 14, seed: 73 }));
const flowers = (id, petal, heart) => () => plant(id, 26, (m, rng) => {
  fronds(m, rng, { n: 9, l: 15, w: 3, colors: ['#61803a', '#4f7034'], rise: 1.5, r: 6, parts: 2 });
  for (let i = 0; i < 7; i++) {
    const [x, z, y] = [(rng() - 0.5) * 34, (rng() - 0.5) * 34, 13 + rng() * 10];
    m.geo({ mat: 'leaf', bone: 'root' }, strand([[x * 0.7, 0, z * 0.7], [x, y, z]], [0.7, 0.5], { sides: 3, n: 2 }));
    m.geo({ mat: petal, bone: 'root' }, ...around(5, (a) => leaf([x, y, z], [sin(a) * 5.4, 1.6, cos(a) * 5.4], [cos(a), 0, -sin(a)], 2.6, [sin(a) * 0.3, 1, cos(a) * 0.3])));
    m.geo({ mat: heart, bone: 'root' }, place(turned([0, 1.6, 1.7, 0], 5), { at: [x, y + 0.6, z] }));
  }
});
export const flowers1 = flowers('flowers1', 'white', 'gold');
export const flowers2 = flowers('flowers2', 'blue', 'gold');
export const flowers3 = flowers('flowers3', 'red', 'gold');
export const reeds = () => plant('reeds', 74, (m, rng) => {
  fronds(m, rng, { n: 13, l: 58, w: 3.2, colors: ['#8aa04a', '#a3b85a', '#6f8a3f'], rise: 2.2, r: 9 });
  for (let i = 0; i < 4; i++) {
    const [x, z, h] = [(rng() - 0.5) * 24, (rng() - 0.5) * 24, 54 + rng() * 18];
    m.geo({ mat: 'reed', bone: 'root' }, strand([[x, 0, z], [x * 1.2, h, z * 1.2]], [0.8, 0.6], { sides: 4, n: 2 }));
    m.geo({ mat: 'brown', bone: 'root' }, strand([[x * 1.2, h - 14, z * 1.2], [x * 1.22, h, z * 1.22]], [2.4, 2.2], { sides: 6, n: 2 }));
  }
});
export const lily = () => plant('lily', 10, (m, rng) => {
  m.info.sway = 0;
  for (const [x, z, r] of [[0, 0, 17], [25, 9, 12], [-6, 25, 13], [-22, -8, 10]]) {
    const a0 = rng() * 6;
    m.geo({ mat: 'lily', bone: 'root', color: (u, v) => (v > 0.86 ? 'tip' : 'lily'), normal: () => [0, 1, 0] }, place(turned([0, 1, r * 0.6, 1.2, r, 2], 11, { wave: (a, v) => (Math.abs(((a + a0) % 6.283) - 3) < 0.3 ? 1 - v * 0.75 : 1) }), { at: [x, 0, z] }));
  }
  for (const [n, l, y] of [[7, 9, 0.5], [6, 6.4, 1.3]]) m.geo({ mat: 'white', bone: 'root' }, ...around(n, (a) => leaf([2, 2, 2], [sin(a) * l, l * y, cos(a) * l], [cos(a), 0, -sin(a)], 2.7, [sin(a) * 0.4, 1, cos(a) * 0.4])));
  m.geo({ mat: 'gold', bone: 'root' }, place(turned([0, 3, 2, 0], 6), { at: [2, 4, 2] }));
});
const shrooms = (id, cap2, dot) => () => plant(id, 28, (m) => {
  m.info.sway = 0;
  for (const [x, z, h, r, t] of [[0, 0, 22, 11, 0], [14, 7, 14, 8, 14], [-11, 9, 11, 6.4, -16], [4, -13, 9, 5.4, 8]]) {
    m.geo({ mat: 'stem', bone: 'root' }, strand([[x * 0.8, -1, z * 0.8], [x, h, z]], [r * 0.3, r * 0.22], { sides: 6, n: 2 }));
    m.geo({ mat: cap2, bone: 'root', color: (u, v) => (sin(u * 38 + r) > 0.7 && v > 0.12 && v < 0.62 ? dot : cap2) }, place(turned([0, r * 0.72, r * 0.6, r * 0.56, r, 0, r * 0.3, -r * 0.1], 11, { crease: 60 }), { at: [x, h, z], rot: [0, 0, -t] }));
  }
});
export const mushrooms = shrooms('mushrooms', 'red', 'dot');
export const glowshrooms = shrooms('glowshrooms', 'glow', 'glow2');
export const stump = () => plant('stump', 34, (m, rng) => {
  Object.assign(m.info, { sway: 0 });
  m.geo({ mat: 'wood', bone: 'root' }, turned([15, 30, 16, 27, 17, 10, 23, 0], 11, { wave: (a, v) => 1 + sin(a * 5) * 0.07 * (1 + v) }), ...around(5, (a) => strand([[sin(a) * 13, 11, cos(a) * 13], [sin(a) * 27, 4, cos(a) * 27], [sin(a + 0.2) * 40, -3, cos(a + 0.2) * 40]], [6, 4.4, 1], { sides: 5, n: 4 }), rng()));
  m.geo({ mat: 'cut', bone: 'root', color: (u, v) => (Math.floor(v * 6) % 2 ? 'wood' : 'cut') }, turned([0, 30.4, 3, 30.4, 6, 30.4, 9, 30.4, 12, 30.4, 15, 30], 12));
});
export const log = () => plant('log', 30, (m) => {
  Object.assign(m.info, { sway: 0 });
  m.geo({ mat: 'wood', bone: 'root' }, strand([[-62, 11, 3], [-10, 13, -2], [58, 11, 2]], [13, 14, 12], { sides: 9, n: 6 }), strand([[14, 20, 0], [24, 38, 6], [36, 46, 6]], [5, 3.4, 0.6], { sides: 5, n: 4 }));
  m.geo({ mat: 'cut', bone: 'root' }, place(turned([0, 0.4, 10.6, 0], 9), { at: [58.4, 11, 2], rot: [0, 0, -90] }), place(turned([0, 0.4, 11.4, 0], 9), { at: [-62.4, 11, 3], rot: [0, 0, 90] }));
  m.geo({ mat: 'tip', bone: 'root', normal: () => [0, 1, 0] }, ...[[-34, 24, 15], [-6, 26, 12], [30, 23, 13]].map(([x, y, r]) => place(turned([0, 4, r * 0.7, 2.4, r, -3], 9), { at: [x, y, 0], s: [1.3, 1, 0.8] })));
});
export const bones = () => plant('bones', 40, (m) => {
  Object.assign(m.info, { sway: 0 });
  m.geo({ mat: 'bone', bone: 'root', sym: true }, ...[-26, -10, 6, 22].map((z, i) => strand([[3, 5, z], [20 - i * 1.6, 15, z + 2], [18 - i * 1.6, 34 - i * 3, z + 5], [6, 41 - i * 3, z + 7]], [2.6, 2.4, 1.9, 0.4], { sides: 5, n: 7 })));
  m.geo({ mat: 'bone', bone: 'root' }, strand([[0, 4, -40], [0, 5, 0], [0, 6, 36]], [2, 3.4, 3], { sides: 6, n: 5 }));
  m.geo({ mat: 'bone', bone: 'root' }, place(turned([0, 12, 9, 8, 12, 0, 8, -8, 0, -10], 9, { crease: 60 }), { at: [0, 12, 48], s: [0.9, 0.9, 1.2] }), place(block([6, 4, 9], 1.6), { at: [0, 6, 64], rot: [10, 0, 0] }));
  m.geo({ mat: 'dark', bone: 'root', sym: true }, place(turned([0, 3.4, 3, 0, 0, -3.4], 7), { at: [6.4, 15, 56] }));
  m.geo({ mat: 'bone', bone: 'root', sym: true }, strand([[8, 18, 44], [22, 26, 40], [28, 40, 46]], [3.4, 2.4, 0.2], { sides: 6, n: 6 }));
});

// --- made by hands -----------------------------------------------------------------------------------------------------------

const MADE = { wood: ['#7d5433', { pat: 'wood' }], dark: ['#3b2c26', { pat: 'wood' }], stone: ['#a39d90', { pat: 'stone' }], ash: ['#4d4658', { pat: 'stone' }], iron: ['#4c4a58', { pat: 'metal', rough: 0.42, metal: 0.88 }], gold: ['#e8b03a', { pat: 'metal', rough: 0.28, metal: 0.92 }], light: ['#ffdf8a', { glow: 1 }], fire: ['#ff9a3a', { pat: 'spirit', glow: 0.8 }], ember: ['#ff5a1e', { glow: 0.8 }], rune: ['#6af0ff', { glow: 0.85 }], runeD: ['#ff7a4a', { glow: 0.85 }], hide: ['#b08a5a', { pat: 'leather' }], hide2: ['#8a5f3c', { pat: 'leather' }], egg: ['#cfe0c0', { pat: 'scales', rough: 0.3 }], egg2: ['#ffb45a', { pat: 'scales', rough: 0.3, glow: 0.12 }], bone: ['#d8ccae', { pat: 'bone' }], straw: ['#d2ad58', { pat: 'fur' }], team: ['#ffffff', { pat: 'team' }], red: ['#b83a2a', { pat: 'cloth' }], moss: ['#4f6a2e', { pat: 'leaf' }] };
function made(id, h, info, build) {
  const m = new Model(id, { height: h, dark: 0.7, light: 1.05 });
  m.materials(MADE);
  m.bone('root', null, [0, 0, 0]);
  Object.assign(m.info, { rig: 'prop', top: h }, info);
  build(m, random(h + id.length * 5));
  return m;
}
const flame = (x, y, z, s, n = 5) => around(n, (a) => blade([[x + sin(a) * 2 * s, y, z + cos(a) * 2 * s], [x + sin(a) * 4 * s, y + 6 * s, z + cos(a) * 4 * s], [x + sin(a + 0.8) * 1.4 * s, y + (15 + (a % 1) * 5) * s, z + cos(a + 0.8) * 1.4 * s]], [2 * s, 2.8 * s, 0.1], 1.8 * s, { up: [sin(a), 0, cos(a)], n: 4 }));
export const dawn_lamp = () => made('dawn_lamp', 118, { light: [255, 214, 120], lightY: 86 }, (m) => {
  m.geo({ mat: 'stone', bone: 'root' }, turned([9, 14, 12, 11, 12, 4, 16, 2, 16, 0], 8, { crease: 20 }));
  m.geo({ mat: 'wood', bone: 'root' }, strand([[0, 8, 0], [0, 70, 0], [2, 104, 0], [16, 114, 0], [27, 106, 0]], [4, 3.4, 3, 2.4, 1.2], { sides: 7, n: 12 }), strand([[1, 88, 0], [12, 92, 0], [17, 108, 0]], [1.6, 1.4, 0.8], { sides: 5, n: 4 }));
  m.geo({ mat: 'gold', bone: 'root' }, place(turned([0, 13, 2, 11, 8, 8, 8, 6, 0, 6], 6, { crease: 20 }), { at: [27, 88, 0] }), place(turned([0, -7, 7, -7, 5, -11, 0, -12], 6, { crease: 20 }), { at: [27, 88, 0] }), strand([[27, 106, 0], [27, 100, 0]], [0.7, 0.7], { sides: 4, n: 2 }));
  m.geo({ mat: 'light', bone: 'root' }, place(turned([0, 6, 5.4, 5, 6, 0, 5, -7, 0, -7], 6, { crease: 20 }), { at: [27, 88, 0] }));
});
export const dusk_lamp = () => made('dusk_lamp', 112, { light: [255, 120, 50], lightY: 92, fire: 88 }, (m, rng) => {
  m.piece('rock', 2, 200);
  m.part({ mat: 'ash' }, [['root', crag([0, 46, 0], -6, 12, 5, rng)], ['root', crag([11, 26, 6], -6, 9, 5, rng)], ['root', crag([-9, 22, 7], -6, 9, 5, rng)]]);
  m.geo({ mat: 'iron', bone: 'root' }, strand([[0, 20, 0], [0, 78, 0]], [3, 2.6], { sides: 6, n: 2 }), turned([12, 92, 13.4, 90, 9, 80, 3, 74, 0, 74], 8, { crease: 20 }), ...around(4, (a) => strand([[sin(a) * 10, 82, cos(a) * 10], [sin(a) * 18, 92, cos(a) * 18], [sin(a) * 15, 108, cos(a) * 15]], [2.2, 1.8, 0.1], { sides: 5, n: 5 })));
  m.geo({ mat: 'fire', bone: 'root', color: (u, v) => (v < 0.4 ? 'light' : 'fire') }, ...flame(0, 88, 0, 1.5));
});
/** Standing stones with a sign that glows, along the paths. */
const menhir = (id, mat, glow) => () => made(id, 96, {}, (m, rng) => {
  m.piece('rock', 2.6, 420);
  m.part({ mat, k: 0.6 }, [['root', facet(ell([0, 40, 0], [20, 58, 13], [3, 0, 5]), 18, 0.2, rng)], ['root', facet(ell([20, 6, 10], [12, 11, 11]), 12, 0.26, rng)]]);
  m.geo({ mat: glow, bone: 'root' }, ...around(8, (a) => place(block([4.4, 1.3, 1], 0), { at: [sin(a) * 9 + 1, 60 + cos(a) * 9, 11.6], rot: [-4, 0, -a * 57.3] })), place(block([1.2, 9, 1], 0), { at: [1, 40, 13], rot: [-2, 0, 0] }), place(block([6, 1.2, 1], 0), { at: [1, 36, 13.2], rot: [0, 0, 24] }));
});
export const dawn_menhir = menhir('dawn_menhir', 'stone', 'rune');
export const dusk_menhir = menhir('dusk_menhir', 'ash', 'runeD');
/** What marks the home of each kind of monster. */
export const camp_small = () => made('camp_small', 92, {}, (m, rng) => {
  m.geo({ mat: 'straw', bone: 'root', color: (u, v) => (Math.floor(v * 5) % 2 ? 'hide' : 'straw') }, turned([3, 92, 14, 74, 38, 40, 46, 24, 40, 22], 11, { crease: 30, wave: (a, v) => 1 + sin(a * 5) * 0.07 * v }));
  m.geo({ mat: 'hide2', bone: 'root' }, turned([34, 32, 36, 0], 11));
  m.geo({ mat: 'dark', bone: 'root' }, place(turned([0, 2, 13, 0, 0, -2], 12), { at: [0, 13, 34], rot: [82, 0, 0], s: [1, 1, 1.2] }));
  m.geo({ mat: 'wood', bone: 'root' }, ...[[-52, 20], [54, 12]].map(([x, z]) => strand([[x, 0, z], [x * 1.02, 44, z]], [3, 2.4], { sides: 6, n: 2 })));
  m.geo({ mat: 'bone', bone: 'root' }, ...[[-52, 20], [54, 12]].map(([x, z]) => place(turned([0, 9, 7, 6, 8, 0, 4, -8, 0, -8], 8, { crease: 60 }), { at: [x, 50, z] })));
  m.geo({ mat: 'dark', bone: 'root' }, ...[[-52, 20], [54, 12]].flatMap(([x, z]) => [3, -3].map((d) => place(turned([0, 2, 2, 0, 0, -2], 6), { at: [x + d, 51, z + 6.6] }))));
  void rng;
});
export const camp_medium = () => made('camp_medium', 60, { light: [255, 130, 50], lightY: 24, fire: 10 }, (m) => {
  m.geo({ mat: 'stone', bone: 'root' }, ...around(9, (a, i) => place(turned([0, 9, 7, 6, 8.4, 1, 6, -4], 6, { crease: 10 }), { at: [sin(a) * 24, 1, cos(a) * 24], rot: [0, i * 40, 0], s: 0.8 + (i % 3) * 0.16 })));
  m.geo({ mat: 'dark', bone: 'root' }, ...around(5, (a) => strand([[sin(a) * 18, 2, cos(a) * 18], [-sin(a) * 2, 13, -cos(a) * 2]], [4, 3], { sides: 6, n: 2 })));
  m.geo({ mat: 'fire', bone: 'root', color: (u, v) => (v < 0.35 ? 'light' : v < 0.7 ? 'fire' : 'ember') }, ...flame(0, 5, 0, 2.3, 6));
  m.geo({ mat: 'wood', bone: 'root' }, ...around(3, (a) => strand([[sin(a) * 36, 0, cos(a) * 36], [0, 74, 0], [-sin(a) * 6, 86, -cos(a) * 6]], [2.6, 2, 1.6], { sides: 5, n: 3 }), 0.5));
  m.geo({ mat: 'iron', bone: 'root' }, turned([13, 48, 15, 46, 16, 38, 11, 29, 0, 27], 12, { crease: 40 }), strand([[0, 48, 0], [0, 72, 0]], [0.8, 0.8], { sides: 4, n: 2 }));
});
export const camp_large = () => made('camp_large', 110, {}, (m, rng) => {
  m.piece('den', 3.4, 900);
  m.part({ mat: 'stone', k: 1 }, around(7, (a, i) => ['root', facet(ell([sin(a) * 52, 26 + (i % 3) * 12, -8 + cos(a) * 34], [27, 40 + (i % 2) * 16, 25]), 16, 0.25, rng)], 1.0, 5.28));
  m.part({ mat: 'dark' }, [['root', ell([0, 18, -6], [40, 44, 26])]]);
  m.part({ mat: 'moss', k: 2 }, [['root', rough(ell([-22, 78, -30], [30, 6, 18]), 2, 6)], ['root', rough(ell([28, 70, -26], [24, 5, 16]), 2, 6)]]);
  m.geo({ mat: 'bone', bone: 'root' }, ...[[-26, 40, 20], [18, 46, -50], [34, 36, 70]].map(([x, z, r]) => place(strand([[-13, 3, 0], [13, 3, 0]], [2, 2], { sides: 6, n: 2 }), { at: [x, 1, z], rot: [0, r, 0] })));
});
export const camp_ancient = () => made('camp_ancient', 70, {}, (m, rng) => {
  for (let i = 0; i < 46; i++) {
    const a = rng() * PI * 2;
    const r = 46 + rng() * 14;
    m.geo({ mat: i % 3 ? 'dark' : 'wood', bone: 'root' }, strand([[sin(a) * r, rng() * 12, cos(a) * r], [sin(a + 0.5) * (r + 7), 8 + rng() * 16, cos(a + 0.5) * (r + 7)], [sin(a + 1) * r, rng() * 12, cos(a + 1) * r]], [2.6, 3.4, 1.4], { sides: 5, n: 4 }));
  }
  for (const [x, z, s, mat, t] of [[-15, 4, 1, 'egg', 10], [16, -4, 1.1, 'egg2', -8], [4, 22, 0.86, 'egg', 22]]) m.geo({ mat, bone: 'root' }, place(turned([0, 21, 7, 17, 12, 8, 13.4, 0, 11, -9, 6, -14, 0, -15], 13, { crease: 80 }), { at: [x, 18, z], rot: [t, 0, t * 1.4], s }));
  m.geo({ mat: 'bone', bone: 'root' }, ...[0.4, 1.9, 3.6, 5.2].map((a) => strand([[sin(a) * 66, -4, cos(a) * 66], [sin(a) * 74, 34, cos(a) * 74], [sin(a) * 52, 68, cos(a) * 52]], [6, 4.4, 0.4], { sides: 7, n: 9 })));
});

// --- things that fly, burst out of the ground or lie around -----------------------------------------------------------------------

export const fx_ice = () => stone('fx_ice', 60, 4, 60, (m) => { m.info.fx = 1; m.pieces.length = 0; m.geo({ mat: 'blue', bone: 'root' }, shard(100, 16, { sides: 6, seed: 3 }), place(shard(56, 11, { sides: 5, seed: 8 }), { at: [13, 0, 4], rot: [8, 0, -22] }), place(shard(48, 10, { sides: 5, seed: 5 }), { at: [-12, 0, -5], rot: [-10, 0, 24] })); });
export const fx_rock = () => stone('fx_rock', 100, 3, 240, (m, rng) => { m.part({ mat: 'dark' }, [['root', crag([0, 100, 0], -10, 30, 6, rng)], ['root', crag([20, 52, 10], -10, 22, 5, rng, 1)], ['root', crag([-18, 60, -6], -10, 22, 5, rng, 2)]]); });
export const fx_boulder = () => stone('fx_boulder', 30, 2, 200, (m, rng) => { m.part({ mat: 'rock' }, [['root', facet(ball([0, 0, 0], 14), 18, 0.2, rng)]]); });
export const fx_spike = () => made('fx_spike', 90, {}, (m) => m.geo({ mat: 'bone', bone: 'root' }, strand([[0, -6, 0], [4, 40, 2], [-3, 96, -3]], [12, 8, 0.4], { sides: 7, n: 8 }), strand([[4, 14, 2], [17, 32, 4], [22, 54, 2]], [6, 4, 0.3], { sides: 6, n: 5 }), strand([[-3, 8, -2], [-17, 22, -6], [-23, 40, -5]], [5, 3.4, 0.3], { sides: 6, n: 5 })));

