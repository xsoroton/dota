// Small things with a job: wards, the healing totem, runes, thrown weapons.
import { around, bead, links } from './anatomy.js';
import { aim, along, blade, block, crescent, place, shard, sheet, slab, strand, turned } from './geo.js';
import { MASK_MATS, cask, mask } from './heroes/witch_doctor.js';
import { Model } from './model.js';
import { smoothOutline, spline } from './sdf.js';

const { sin, cos, PI } = Math;
const MATS = {
  wood: ['#7d5433', { pat: 'wood' }], dark: ['#33262a', { pat: 'wood' }], stone: ['#8f8c84', { pat: 'stone' }], gold: ['#eab43c', { pat: 'metal', rough: 0.26, metal: 0.94 }], steel: ['#d5dde6', { pat: 'metal', rough: 0.18, metal: 0.95 }], iron: ['#5a5a66', { pat: 'metal', rough: 0.4, metal: 0.9 }], team: ['#ffffff', { pat: 'team' }], white: ['#f4efe2', { rough: 0.2 }], pupil: ['#1c1420', { rough: 0.1 }], rope: ['#c9ab74', { pat: 'cloth' }], paper: ['#f1e8cf', { pat: 'cloth' }],
};
function thing(id, height, extra, info, build) {
  const m = new Model(id, { height, dark: 0.78, light: 1.05 });
  m.materials({ ...MATS, ...extra });
  m.bone('root', null, [0, 0, 0]).bone('gem', 'root', [0, height * 0.6, 0]).bone('gem2', 'root', [0, height * 0.6, 0]);
  Object.assign(m.info, { rig: 'prop', bob: 3, turn: 40, top: height }, info);
  build(m);
  return m;
}
export const ward = () => thing('ward', 78, { iris: ['#5ae0b0', { glow: 0.8 }] }, { bob: 2.4, turn: 0, top: 88 }, (m) => {
  m.geo({ mat: 'dark', bone: 'root' }, ...around(3, (a) => strand([[sin(a) * 17, -2, cos(a) * 17], [sin(a) * 6, 14, cos(a) * 6], [sin(a + 1.2) * 4, 38, cos(a + 1.2) * 4], [sin(a + 2) * 9, 56, cos(a + 2) * 9], [sin(a + 2.3) * 13, 78, cos(a + 2.3) * 13]], [4, 4, 3, 2.4, 0.3], { sides: 6, n: 14 })));
  m.geo({ mat: 'rope', bone: 'root' }, turned([5, 33, 6.4, 31, 6.4, 25, 5, 23], 9));
  m.geo({ mat: 'team', bone: 'root' }, ...around(3, (a) => blade([[sin(a) * 6, 30, cos(a) * 6], [sin(a) * 10, 22, cos(a) * 10], [sin(a) * 11, 10, cos(a) * 11]], [2.6, 3.4, 0.4], 0.9, { up: [sin(a), 0, cos(a)], n: 3 })));
  m.geo({ mat: 'white', bone: 'gem' }, place(turned([0, 10, 6, 8, 9.6, 3, 9.6, -3, 6, -8, 0, -10], 14, { crease: 80 }), { at: [0, 62, 0] }));
  m.geo({ mat: 'iris', bone: 'gem' }, place(turned([0, 1.6, 5, 0.8, 6, -1], 12), { at: [0, 62, 9], rot: [90, 0, 0] }));
  m.geo({ mat: 'pupil', bone: 'gem' }, place(turned([0, 1, 1.6, 0.4, 1.8, -0.4], 8), { at: [0, 62, 10.6], rot: [90, 0, 0], s: [1, 1, 2.6] }));
});
export const totem = () => thing('totem', 96, { flame: ['#8affa0', { pat: 'spirit', glow: 0.75 }], core: ['#d6ffd0', { glow: 1 }] }, { bob: 5, turn: 20, light: [120, 255, 150], lightY: 56, float: 16 }, (m) => {
  const y = 58;
  m.geo({ mat: 'stone', bone: 'gem' }, turned([0, y + 38, 3, y + 33, 6, y + 28, 24, y + 19, 27, y + 13, 23, y + 13, 14, y + 14], 6, { crease: 20 }), turned([13, y - 10, 17, y - 13, 15, y - 20, 7, y - 25, 9, y - 33, 0, y - 42], 6, { crease: 20 }), ...around(6, (a) => strand([[sin(a) * 12, y + 14, cos(a) * 12], [sin(a) * 13, y - 11, cos(a) * 13]], [2, 2], { sides: 4, n: 2 }), PI / 6, PI / 6 + PI * 2));
  m.geo({ mat: 'core', bone: 'gem' }, place(turned([0, 9, 5, 4, 6.4, -2, 4, -8, 0, -9], 9, { crease: 70 }), { at: [0, y, 0] }));
  m.geo({ mat: 'flame', bone: 'gem' }, ...around(6, (a) => blade([[sin(a) * 3, y - 8, cos(a) * 3], [sin(a) * 9, y, cos(a) * 9], [sin(a + 0.7) * 3, y + 14, cos(a + 0.7) * 3]], [3, 4, 0.2], 2, { up: [sin(a), 0, cos(a)], n: 4 })));
  m.geo({ mat: 'rope', bone: 'gem' }, turned([27, y + 12, 29, y + 10, 27, y + 8], 18));
  m.geo({ mat: 'paper', bone: 'gem2' }, ...around(6, (a) => blade([[sin(a) * 27, y + 9, cos(a) * 27], [sin(a) * 29, y - 2, cos(a) * 29], [sin(a) * 28, y - 14, cos(a) * 28]], [3, 3.2, 2.6], 0.5, { up: [sin(a), 0, cos(a)], n: 3 })));
  m.geo({ mat: 'team', bone: 'gem' }, turned([17.4, y - 12, 18.4, y - 14, 16.6, y - 17], 6, { crease: 20 }));
});

/** Runes: a crystal in the colour of its power with its sign floating around it. */
const rune = (id, color, sign) => () => thing(id, 90, { gem: [color, { pat: 'crystal', glow: 0.5 }], lit: [color, { glow: 0.9 }] }, { bob: 6, turn: 70, light: [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)), lightY: 40 }, (m) => {
  m.geo({ mat: 'gem', bone: 'gem' }, place(shard(34, 13, { sides: 6, seed: 3 }), { at: [0, 44, 0] }), place(shard(26, 13, { sides: 6, seed: 3 }), { at: [0, 44, 0], rot: [180, 0, 0] }));
  m.geo({ mat: 'gold', bone: 'gem2' }, place(turned([25, 1.6, 27, 0, 25, -1.6, 23.4, 0, 25, 1.6], 28), { at: [0, 46, 0], rot: [14, 0, 0] }));
  m.geo({ mat: 'lit', bone: 'gem2' }, ...around(3, (a) => place(slab(sign, 1, { edge: 0.5 }), { at: [sin(a) * 26, 46 + cos(a) * -6, cos(a) * 26], rot: [0, a * 57.3, 0] })));
  m.geo({ mat: 'stone', bone: 'root' }, ...around(5, (a, i) => place(turned([0, 9, 6, 6, 8, 0], 5, { crease: 10 }), { at: [sin(a) * 25, 0, cos(a) * 25], rot: [0, i * 50, 0], s: 0.7 + (i % 3) * 0.2 })));
});
export const rune_haste = rune('rune_haste', '#ff4a3a', [-7, -6, 1, 0, -7, 6, -1, 6, 8, 0, -1, -6]);
export const rune_dd = rune('rune_dd', '#4a8aff', [-2, -9, 2, -9, 2, 3, 6, 3, 0, 10, -6, 3, -2, 3]);
export const rune_regen = rune('rune_regen', '#4ae06a', [-2.4, -8, 2.4, -8, 2.4, -2.4, 8, -2.4, 8, 2.4, 2.4, 2.4, 2.4, 8, -2.4, 8, -2.4, 2.4, -8, 2.4, -8, -2.4, -2.4, -2.4]);
export const rune_invis = rune('rune_invis', '#b07aff', smoothOutline([-9, 0, 0, 6, 9, 0, 0, -6], 4));
export const rune_arcane = rune('rune_arcane', '#ff6ad0', around(8, (a, i) => { const r = i % 2 ? 3.4 : 9; return [sin(a) * r, cos(a) * r]; }).flat());
export const rune_illusion = rune('rune_illusion', '#ffe83a', [-8, -9, 8, -9, 7, -3, 3, 0, 4, 4, 3, 8, 0, 9.5, -3, 8, -4, 4, -3, 0, -7, -3]);
export const rune_shield = rune('rune_shield', '#4ad0ff', [0, -9.5, 7, -2, 8, 7, 0, 9.5, -8, 7, -7, -2]);
export const rune_water = rune('rune_water', '#b4e6ff', [0, -9, 5, -7, 7, -3, 5, 2, 0, 10, -5, 2, -7, -3, -5, -7]);
export const rune_bounty = () => thing('rune_bounty', 80, { gem: ['#ffd34a', { pat: 'crystal', glow: 0.4 }], coin: ['#ffc63a', { pat: 'metal', rough: 0.25, metal: 0.9, glow: 0.22 }], cloth: ['#8a4a2c', { pat: 'leather' }] }, { bob: 4, turn: 50, light: [255, 200, 80], lightY: 40 }, (m) => {
  m.geo({ mat: 'cloth', bone: 'root' }, turned([9, 38, 13, 36, 9, 32, 18, 24, 23, 12, 20, 2, 12, 0], 12, { crease: 60, wave: (a, v) => 1 + sin(a * 6) * 0.05 * v }));
  m.geo({ mat: 'rope', bone: 'root' }, turned([10, 34, 12, 32.6, 10, 31], 12));
  const coin = (at, rot) => place(turned([0, 1.4, 5.6, 1.4, 6.6, 0.8, 6.6, -0.8, 5.6, -1.4, 0, -1.4], 11, { crease: 30 }), { at, rot });
  m.geo({ mat: 'coin', bone: 'root' }, ...[[18, 1.6, 20, 0, 0], [27, 1.6, 9, 4, 0], [-22, 1.6, 18, 0, 0], [-27, 1.6, 4, 0, 5], [22, 4.4, 15, 10, 20], [3, 1.6, 30, 0, 0], [-8, 38, 2, 30, 20], [4, 40, -3, 50, 0], [1, 40, 5, 12, 40]].map(([x, y, z, a, b]) => coin([x, y, z], [a, 0, b])));
  m.geo({ mat: 'gem', bone: 'gem' }, coin([0, 64, 0], [90, 0, 0]), place(turned([0, 9, 7, 0, 0, -9], 6, { crease: 10 }), { at: [0, 64, 0] }));
  m.geo({ mat: 'coin', bone: 'gem2' }, ...around(5, (a) => coin([sin(a) * 23, 58, cos(a) * 23], [90, a * 57.3, 0])));
});

/** Where the heroes stand in the lobby. */
export const pedestal = () => thing('pedestal', 20, { slab: ['#6f6a66', { pat: 'stone' }], glow: ['#ffc452', { glow: 0.7 }] }, { bob: 0, turn: 0 }, (m) => {
  m.geo({ mat: 'slab', bone: 'root' }, turned([0, 0, 58, 0, 60, -2, 60, -9, 66, -10, 68, -12, 68, -21, 76, -22, 78, -24, 78, -36, 0, -36], 48, { crease: 30 }));
  m.geo({ mat: 'gold', bone: 'root' }, turned([57, 0.4, 59.4, 0.6, 61, -1, 61, -3], 48), turned([67.4, -14, 69.2, -15, 69.2, -18, 67.4, -19], 48));
  m.geo({ mat: 'glow', bone: 'root' }, turned([47, 0.3, 48, 0.7, 50, 0.7, 51, 0.3], 48), ...around(8, (a) => place(slab([-3, -5, 3, -5, 5, 0, 0, 6, -5, 0], 0.8, { edge: 0.3 }), { at: [sin(a) * 78.4, -29, cos(a) * 78.4], rot: [0, a * 57.3, 0] })));
});

// --- thrown weapons, pointing along +z -------------------------------------------------------------------------------------------

const thrown = (id, build) => () => thing(id, 40, { ice: ['#a6ecff', { pat: 'crystal', glow: 0.5 }], bolt: ['#8fd6ff', { glow: 0.9 }], violet: ['#c48aff', { glow: 0.8 }], feather: ['#4a3a78', { pat: 'feather' }], pale: ['#f0ead8', { pat: 'feather' }], bone: ['#e4d8ba', { pat: 'bone' }] }, { bob: 0, turn: 0 }, build);
export const fx_hammer = thrown('fx_hammer', (m) => {
  m.geo({ mat: 'steel', bone: 'root' }, place(block([9, 9, 15], 2.4), { at: [0, 0, 0], rot: [0, 90, 0] }));
  m.geo({ mat: 'gold', bone: 'root' }, ...[-11, 11].map((x) => place(block([1.8, 10, 10], 1), { at: [x, 0, 0] })), strand([[0, -8, 0], [0, -13, 0]], [3.4, 3], { sides: 8, n: 2 }));
  m.geo({ mat: 'wood', bone: 'root' }, strand([[0, -12, 0], [0, -40, 0]], [2, 2.2], { sides: 7, n: 2 }));
  m.geo({ mat: 'bolt', bone: 'root' }, ...[1, -1].map((s) => place(slab([-3, 6, 3, 2, 0, 0, 4, -6, -3, -1, 0, 1], 0.8), { at: [0, 0, s * 9.4], rot: [0, 0, 0] })));
});
export const fx_dagger = thrown('fx_dagger', (m) => {
  m.geo({ mat: 'steel', bone: 'root', color: (u) => (u < 0.5 ? 'violet' : 'steel') }, place(slab(smoothOutline([-3, 0, -4.6, 10, 0, 30, 4.6, 10, 3, 0], 3), 1.1, { edge: 2 }), { rot: [90, 0, 0] }));
  m.geo({ mat: 'gold', bone: 'root' }, strand([[-7, 0, -1], [0, 0, 0], [7, 0, -1]], [1.2, 1.9, 1.2], { sides: 6, n: 3 }));
  m.geo({ mat: 'dark', bone: 'root' }, strand([[0, 0, -1], [0, 0, -12]], [1.5, 1.7], { sides: 6, n: 2 }));
});
export const fx_arrow = thrown('fx_arrow', (m) => {
  m.geo({ mat: 'wood', bone: 'root' }, strand([[0, 0, -26], [0, 0, 16]], [0.9, 0.9], { sides: 5, n: 2 }));
  m.geo({ mat: 'ice', bone: 'root' }, blade([[0, 0, 14], [0, 0, 20], [0, 0, 31]], [1.4, 3.8, 0.1], 2.4, { up: [0, 1, 0], n: 3 }));
  m.geo({ mat: 'pale', bone: 'root' }, ...[[0, 1, 0], [0.87, -0.5, 0], [-0.87, -0.5, 0]].map((o) => blade([[o[0], o[1], -14], [o[0] * 4, o[1] * 4, -21], [o[0] * 3.4, o[1] * 3.4, -28]], [0.6, 2.6, 0.4], 0.5, { up: [-o[1], o[0], 0.01], n: 3 })));
});
export const fx_feather = thrown('fx_feather', (m) => m.geo({ mat: 'feather', bone: 'root', color: (u, v) => (v > 0.75 ? 'violet' : 'feather') }, blade([[0, 0, -16], [0, 2, 2], [0, 0, 24]], [2, 5.4, 0.2], 1.2, { up: [0, 1, 0], n: 6 })));
export const fx_hook = thrown('fx_hook', (m) => {
  m.geo({ mat: 'iron', bone: 'root' }, strand([[0, 0, -10], [0, 0, 10], [0, 8, 24], [0, 20, 22], [0, 22, 8]], [2.6, 3, 3.4, 2.8, 0.2], { sides: 7, n: 14 }), strand([[0, 0, 8], [0, -9, 24], [0, -20, 21], [0, -21, 8]], [3, 3, 2.4, 0.2], { sides: 7, n: 12 }), place(turned([5, 2, 7, 0, 5, -2, 3, 0, 5, 2], 10), { at: [0, 0, -15], rot: [0, 0, 90] }));
  m.geo({ mat: 'steel', bone: 'root' }, blade([[0, 20, 22], [0, 24, 12], [0, 22, 2]], [2, 3, 0.1], 1.4, { up: [1, 0, 0], n: 3 }));
});
export const fx_link = thrown('fx_link', (m) => links(m, { mat: 'iron', bone: 'root', points: [[0, 0, -15], [0, 0, 15]], r: 4.4, wire: 1.7, n: 3 }));

// --- what the newer heroes throw, bury and call up ----------------------------------------------------------------------------

const POWDER = {
  soil: ['#5d452f', { pat: 'stone' }], crumb: ['#7a5d40', { pat: 'stone' }], black: ['#2b2930', { rough: 0.4 }], hazard: ['#ffc21f', { rough: 0.42 }], red: ['#dc3a2c', { rough: 0.42 }], paper: ['#f2e2be', { pat: 'cloth' }], cord: ['#e8d6a6', { pat: 'cloth' }],
  brass: ['#dca446', { pat: 'metal', rough: 0.26, metal: 0.92 }], lamp: ['#ff4a28', { glow: 0.9, rough: 0.1 }], ember: ['#ff9a2a', { glow: 1 }], dial: ['#fff6dc', { glow: 0.25 }],
};
/** Black and yellow, running aslant around something round: n stripes of each. */
const stripes = (n) => (u, v) => (Math.floor(u * n * 2 + v * 0.9) % 2 ? 'black' : 'hazard');
const small = (id, height, extra, build) => () => thing(id, height, extra, { bob: 0, turn: 0 }, build);
/** A round black bomb with a brass cap, a grin and a lit fuse. */
function bomb(m, r) {
  m.geo({ mat: 'black', bone: 'root' }, bead([0, 0, 0], r, 18));
  m.geo({ mat: 'brass', bone: 'root' }, place(turned([0.27, 0.24, 0.38, 0.16, 0.38, -0.16, 0.3, -0.2].map((v) => v * r), 12), { at: [0, r * 1.03, 0] }));
  m.geo({ mat: 'hazard', bone: 'root' }, ...[1, -1].map((s) => place(slab([-2.4, 1.8, 2.4, 0.2 + s, 2, -1.4, -2, -1.4], 0.4), { at: [s * r * 0.38, r * 0.2, r * 0.93], rot: [-8, s * 20, 0], s: [s * r * 0.105, r * 0.105, 1] })), strand([[-0.52, -0.3, 0.8], [-0.25, -0.5, 0.88], [0, -0.35, 0.95], [0.25, -0.5, 0.88], [0.52, -0.3, 0.8]].map((q) => q.map((v) => v * r)), [0.7, 0.7], { sides: 5, n: 12 }));
  m.geo({ mat: 'cord', bone: 'root' }, strand([[0, r * 1.2, 0], [r * 0.3, r * 1.6, 0.4], [r * 0.5, r * 2.05, 0]], [0.7, 0.6], { sides: 5, n: 7 }));
  m.geo({ mat: 'ember', bone: 'root' }, bead([r * 0.5, r * 2.1, 0], 1.9, 7));
}
/** The mine of the Techies: a heap of earth with something in it. */
export const mine = () => thing('mine', 60, POWDER, { bob: 0, turn: 0, top: 50 }, (m) => {
  m.geo({ mat: 'soil', bone: 'root', color: (u, v) => ((Math.floor(u * 9) + Math.floor(v * 4)) % 3 ? 'soil' : 'crumb') }, turned([0, 9, 14, 8.6, 22, 7, 31, 3, 36, 0], 18, { crease: 18, wave: (a, v) => 1 + sin(a * 5) * 0.07 + sin(a * 3 + v * 4) * 0.06 }));
  m.geo({ mat: 'crumb', bone: 'root' }, ...around(9, (a, i) => place(turned([0, 4, 3, 2.6, 4, 0], 5, { crease: 10 }), { at: [sin(a) * (30 + (i % 3) * 4), 0, cos(a) * (30 + (i % 3) * 4)], rot: [0, i * 40, 0], s: 0.7 + (i % 4) * 0.25 })));
  const T = { rot: [5, 0, -4] };
  m.geo({ mat: 'iron', bone: 'root' }, place(turned([4, 28.6, 10, 27.4, 16, 24, 20, 19.4, 21.4, 17.6, 21.4, 7, 19, 3], 28, { crease: 30 }), T));
  m.geo({ mat: 'hazard', bone: 'root', color: stripes(8) }, place(turned([21.2, 17.6, 23.4, 16.6, 23.4, 9, 21.2, 8], 32, { crease: 30 }), T));
  m.geo({ mat: 'team', bone: 'root' }, place(turned([14.4, 25.8, 15.8, 25.4, 18.6, 21.8, 18.2, 20.8], 28), T));
  m.geo({ mat: 'brass', bone: 'root' }, ...around(5, (a) => place(aim(turned([0, 6.4, 1.7, 5.6, 2.1, 3.6, 1.3, 2.2, 1.6, 0, 2.6, -1], 9, { crease: 50 }), [sin(a) * 15, 23, cos(a) * 15], [sin(a) * 19, 27.4, cos(a) * 19]), T)), place(turned([4.6, 30.4, 6, 29.6, 6.4, 27.4, 5.6, 26.6], 16), T));
  m.geo({ mat: 'lamp', bone: 'root' }, place(bead([0, 30, 0], 4.6, 12), T));
});
/** An arm of whatever lives below: it comes out of the ground for the Ravage of Tidehunter and curls towards +z. */
export const fx_tentacle = small('fx_tentacle', 190, { hide: ['#1f7f78', { pat: 'skin', rough: 0.22 }], ridge: ['#12525c', { pat: 'skin', rough: 0.28 }], belly: ['#a9dcc0', { pat: 'skin', rough: 0.3 }], sucker: ['#f0e2c4', { rough: 0.25 }] }, (m) => {
  const path = [[0, -24, 6], [0, 34, -12], [0, 92, -20], [0, 146, -4], [0, 178, 32], [0, 168, 66], [0, 140, 70], [0, 132, 52]];
  const wide = [23, 19, 15.5, 12.5, 9.6, 7, 4.4, 1];
  m.geo({ mat: 'hide', bone: 'root', color: (u) => (Math.abs(u - 0.5) < 0.17 ? 'belly' : Math.abs(u - 0.5) > 0.4 ? 'ridge' : 'hide') }, strand(path, wide, { sides: 12, n: 28, up: [1, 0, 0], crease: 80 }));
  const p = spline(path, 6);
  for (let i = 6; i < p.length - 3; i += 2) {
    const [a, b] = [p[i - 1], p[i + 1]];
    const l = Math.hypot(b[1] - a[1], b[2] - a[2]);
    const o = [-(b[2] - a[2]) / l, (b[1] - a[1]) / l]; // away from the hide, on the inside of the curl
    const w = along(wide, i / (p.length - 1));
    for (const x of [-0.36, 0.36]) m.geo({ mat: 'sucker', bone: 'root' }, strand([[x * w, p[i][1] + o[0] * w * 0.8, p[i][2] + o[1] * w * 0.8], [x * w * 1.15, p[i][1] + o[0] * w * 1.12, p[i][2] + o[1] * w * 1.12]], [w * 0.2, w * 0.3], { sides: 7, n: 2, up: [1, 0, 0] }));
  }
});
/** The bomb the Techies hold in their hand. */
export const fx_bomb = small('fx_bomb', 40, POWDER, (m) => bomb(m, 10));
/** A bomb that somebody dipped into glue. */
export const fx_glue = small('fx_glue', 40, { ...POWDER, glue: ['#e8d23a', { rough: 0.08, glow: 0.3 }] }, (m) => {
  bomb(m, 10);
  m.geo({ mat: 'glue', bone: 'root' }, turned([0, 10.9, 5, 9.9, 8.6, 6.8, 10.2, 3, 10.4, 0.4, 9.7, 0.2], 26, { crease: 80, wave: (a, v) => 1 + v * 0.05 * sin(a * 6) }), ...around(7, (a, i) => strand([[sin(a) * 9.6, 3, cos(a) * 9.6], [sin(a) * 10.4, -2 - (i % 3) * 2, cos(a) * 10.4], [sin(a) * 9.4, -6 - (i % 3) * 3, cos(a) * 9.4]], [2.6, 1.6, 2.3], { sides: 7, n: 7 })));
});
/** What goes off two seconds later: a keg, dynamite all around it, a clock nobody can stop. */
export const fx_charge = small('fx_charge', 90, { ...POWDER, stave: ['#9a683c', { pat: 'wood' }] }, (m) => {
  m.geo({ mat: 'stave', bone: 'root', color: (u) => ((u * 12) % 1 < 0.1 ? 'dark' : 'stave') }, turned([0, 64, 25, 64, 27, 62, 33, 46, 35.4, 25, 33, 4, 27, -14, 25, -16, 0, -16], 36, { crease: 34 }));
  m.geo({ mat: 'iron', bone: 'root' }, ...[[30, 55], [30, -5]].map(([r, y]) => place(turned([r - 1, 3.4, r + 1.8, 3, r + 1.8, -3, r - 1, -3.4], 32), { at: [0, y, 0] })));
  m.geo({ mat: 'hazard', bone: 'root', color: stripes(7) }, place(turned([35, 8.4, 37.4, 7, 37.4, -7, 35, -8.4], 42, { crease: 30 }), { at: [0, 25, 0] }));
  const sticks = [];
  for (const a of [0.95, 1.75, 2.6, -2.6, -1.75, -0.95]) for (const o of [-1, 0, 1]) sticks.push([sin(a) * (o ? 40 : 43.4) + cos(a) * o * 6.6, cos(a) * (o ? 40 : 43.4) - sin(a) * o * 6.6]);
  m.geo({ mat: 'red', bone: 'root', color: (u, v) => (v > 0.4 && v < 0.6 ? 'paper' : 'red') }, ...sticks.map(([x, z]) => strand([[x, 2, z], [x, 47, z]], [4, 4], { sides: 9, n: 10 })));
  m.geo({ mat: 'cord', bone: 'root' }, ...sticks.map(([x, z], i) => strand([[x, 47, z], [x * 0.97, 55, z * 0.97], [x * 0.7, 63 + (i % 3), z * 0.7], [x * 0.2, 70, z * 0.2]], [0.8, 0.8], { sides: 5, n: 9 })));
  // the clock, with two bells and a hammer between them
  const C = { at: [0, 26, 43], rot: [90, 0, 0] };
  m.geo({ mat: 'brass', bone: 'root' }, place(turned([13.4, 3, 16, 3.4, 17.4, 1, 17, -6, 13, -9, 0, -9], 28, { crease: 40 }), C), ...[1, -1].map((s) => place(turned([0, 7, 4, 6, 7.4, 2.6, 8.4, -1, 7.6, -1.4], 14, { crease: 60 }), { at: [s * 11, 43.4, 42], rot: [0, 0, -s * 32] })), strand([[0, 42, 42], [0, 50, 42]], [1.2, 1.2], { sides: 6, n: 2 }), bead([0, 51, 42], 2.6, 8));
  m.geo({ mat: 'dial', bone: 'root' }, place(turned([0, 2.6, 13.6, 2.4], 24), C));
  m.geo({ mat: 'black', bone: 'root' }, ...around(12, (a, i) => place(block([i % 3 ? 0.5 : 0.9, i % 3 ? 1 : 1.6, 0.4], 0.2), { at: [sin(a) * 11, 26 + cos(a) * 11, 45.8], rot: [0, 0, (-a * 180) / PI] })), strand([[0, 26, 46.2], [0, 35.6, 46.2]], [1, 0.5], { sides: 5, n: 2 }));
  m.geo({ mat: 'lamp', bone: 'root' }, strand([[0, 26, 46.4], [-5.6, 30.6, 46.4]], [1.3, 0.7], { sides: 5, n: 2 }), bead([0, 26, 46.4], 1.7, 8), bead([0, 71, 0], 4, 10));
});
/** A flask of burning oil with a rag in its neck. */
export const fx_flask = small('fx_flask', 40, { glass: ['#ffc46a', { rough: 0.05, glow: 0.3 }], oil: ['#ff7a18', { rough: 0.05, glow: 0.85 }], cloth: ['#b8322a', { pat: 'cloth' }], brass: POWDER.brass, ember: ['#ffd87a', { glow: 1 }] }, (m) => {
  m.geo({ mat: 'glass', bone: 'root', color: (u, v) => (v > 0.4 ? 'oil' : 'glass') }, turned([3.6, 17, 3.4, 12, 4, 9, 8.6, 6.4, 13, 1, 14.2, -5, 12.6, -11, 7, -15, 0, -15.6], 22, { crease: 70 }));
  m.geo({ mat: 'brass', bone: 'root' }, turned([3.8, 17.6, 5, 17, 5, 14.6, 3.8, 14], 16), place(turned([13.6, 1.6, 14.9, 0.8, 14.9, -0.8, 13.8, -1.6], 22), { at: [0, -4, 0] }));
  m.geo({ mat: 'cloth', bone: 'root' }, blade([[0, 14, 0], [2, 21, 0], [6.6, 23.4, 1], [10, 19, 2]], [2.4, 3.2, 3.4, 1.4], 1.4, { up: [0, 0, 1], n: 8 }));
  m.geo({ mat: 'ember', bone: 'root' }, strand([[2, 20, 0], [3, 27, 0], [1.4, 34, 0]], [3.4, 3, 0.2], { sides: 8, n: 7 }));
});
/** The small moon that Luna throws. It lies flat in the air and spins. */
export const fx_glaive = small('fx_glaive', 40, { blade: ['#e4ecff', { pat: 'metal', rough: 0.1, metal: 0.9, glow: 0.18 }], rim: ['#ffffff', { pat: 'metal', rough: 0.05, metal: 0.8, glow: 0.5 }], gold: ['#e0cd98', { pat: 'metal', rough: 0.24, metal: 0.9, glow: 0.1 }] }, (m) => {
  m.geo({ mat: 'blade', bone: 'root', color: (u) => (u < 0.5 ? 'rim' : 'blade') }, place(slab(crescent(19, 15.6, 7.4, 22), 1.2, { edge: 2.4 }), { rot: [90, 0, 0] }));
  m.geo({ mat: 'gold', bone: 'root' }, ...[-1, 0, 1].map((i) => place(turned([0, 1, 0.9, 0.5, 1, -0.6], 9, { crease: 70 }), { at: [i * 7.4, 1.2, -14.6 + Math.abs(i) * 2.2], s: i ? 1.5 : 2.2 })));
});
/** The scythe that comes for the wounded: nothing holds it. Its foot is at the origin, the blade reaches to the left. */
export const fx_scythe = small('fx_scythe', 200, { shaft: ['#3a2c5c', { pat: 'wood', glow: 0.12 }], steel: ['#8f7ad8', { pat: 'metal', rough: 0.14, metal: 0.8, glow: 0.3 }], edge: ['#e6d0ff', { rough: 0.05, glow: 0.95 }], skull: ['#efe6cd', { pat: 'bone', rough: 0.36, glow: 0.12 }], lens: ['#c48aff', { glow: 1 }] }, (m) => {
  m.geo({ mat: 'shaft', bone: 'root' }, strand([[4, -20, 0], [0, 40, 0], [3, 110, 0], [0, 190, 0]], [3.4, 3.8, 3.6, 4], { sides: 8, n: 18 }));
  const moon = smoothOutline([6, 180, 0, 197, -14, 200, -48, 194, -86, 172, -112, 138, -124, 96, -100, 126, -72, 148, -40, 162, -10, 166], 3);
  m.geo({ mat: 'edge', bone: 'root', color: (u) => (u < 0.5 ? 'edge' : 'steel') }, slab(moon, 2.4, { edge: 5 }));
  m.geo({ mat: 'skull', bone: 'root' }, bead([4, 186, 0], 9, 14), strand([[8, 188, 0], [20, 186, 0], [32, 176, 0]], [5.4, 3.6, 0.3], { sides: 8, n: 9 }));
  m.geo({ mat: 'lens', bone: 'root' }, ...[1, -1].map((s) => bead([9, 189, s * 6.4], 2.8, 9)), ...[[-30, 184, 3.2], [-60, 172, 2.6], [-86, 150, 2]].map(([x, y, r]) => place(bead([0, 0, 0], 1, 9), { at: [x, y, 0], s: [r, r, 3.4] })));
});
/** Viper Strike: the poison takes the shape of the one who spat it. */
export const fx_viper = small('fx_viper', 40, { venom: ['#b4ff3a', { rough: 0.08, glow: 0.7 }], deep: ['#4f9a1e', { pat: 'scales', rough: 0.2, glow: 0.3 }], mouth: ['#e0308a', { rough: 0.2, glow: 0.5 }], fang: ['#fffbe8', { pat: 'bone', rough: 0.1, glow: 0.2 }], eye: ['#ff5ab8', { glow: 1 }] }, (m) => {
  m.geo({ mat: 'venom', bone: 'root', color: (u, v) => (sin(v * 38) > 0.35 ? 'deep' : 'venom') }, strand([[0, -3, -46], [0, 3, -28], [0, 1, -12], [0, 4, 2], [0, 7, 13], [0, 5.6, 22]], [0.3, 4, 6.4, 10.4, 8.4, 3], { sides: 12, flat: 0.62, n: 24 }));
  m.geo({ mat: 'mouth', bone: 'root', color: (u, v) => (u > 0.5 ? 'mouth' : 'venom') }, strand([[0, -2, -2], [0, -8, 8], [0, -13, 16]], [7.4, 6.6, 3], { sides: 10, flat: 0.4, n: 9 }), place(bead([0, 0, 0], 1, 10), { at: [0, -0.6, 7], s: [6.4, 3.4, 9] }));
  m.geo({ mat: 'fang', bone: 'root', sym: false }, ...[1, -1].map((s) => strand([[s * 4, 3, 18], [s * 4.4, -4, 21.6], [s * 4, -10, 20]], [1.7, 1.2, 0.1], { sides: 6, n: 7 })));
  m.geo({ mat: 'eye', bone: 'root' }, ...[1, -1].map((s) => bead([s * 7, 9.4, 7], 2.3, 9)));
  m.geo({ mat: 'deep', bone: 'root' }, ...[1, -1].flatMap((s) => [0, 1, 2].map((i) => blade([[s * 6, 11, 8 - i * 5], [s * 8, 16, 6 - i * 6], [s * 9, 18, 0 - i * 7]], [1.4, 1.7, 0.1], 0.8, { up: [0, 0, 1], n: 4 }))));
});
export const fx_die = small('fx_die', 30, { ivory: ['#f8f0dc', { pat: 'bone', rough: 0.3, glow: 0.12 }], pip: ['#7a2a8c', { glow: 0.3 }] }, (m) => {
  m.geo({ mat: 'ivory', bone: 'root' }, block([11, 11, 11], 2.4));
  const pip = (at, rot) => place(turned([0, 0.24, 0.7, 0.18, 1, 0, 1, -0.2], 9), { at, rot, s: 2.4 });
  const k = 5.4;
  m.geo({ mat: 'pip', bone: 'root' }, ...[[0, 0], [k, k], [-k, -k], [k, -k], [-k, k]].map(([a, b]) => pip([a, b, 11], [90, 0, 0])), ...[[k, k], [-k, -k]].map(([a, b]) => pip([a, b, -11], [-90, 0, 0])), ...[[0, 0], [k, k], [-k, -k]].map(([a, b]) => pip([11, a, b], [0, 0, -90])), ...[[k, k], [-k, -k], [k, -k], [-k, k]].map(([a, b]) => pip([-11, a, b], [0, 0, 90])), ...[[k, k], [-k, -k], [k, -k], [-k, k], [k, 0], [-k, 0]].map(([a, b]) => pip([a, 11, b], [0, 0, 0])), pip([0, -11, 0], [180, 0, 0]));
});

const HEX = {
  ...MASK_MATS, wood: ['#6e4a2c', { pat: 'wood' }], stave: ['#a8713c', { pat: 'wood' }], potion: ['#ff5ab4', { glow: 0.9, rough: 0.08 }], bark: ['#5f4530', { pat: 'wood' }], bone: ['#f0e6cc', { pat: 'bone', rough: 0.4 }],
};
/** The cask that jumps from head to head. Something in it glows through the bung. */
export const fx_cask = small('fx_cask', 40, HEX, (m) => {
  cask(m, 'root', { s: 1.3 });
  m.geo({ mat: 'potion', bone: 'root' }, strand([[0, 11.6, 0], [2.4, 13, 0.6], [4, 9, 1]], [1.5, 1.7, 1.1], { sides: 6, n: 6 }));
});
/** The Death Ward: a totem with the mask of the Witch Doctor three times over, the biggest one on top with its crest of feathers. */
export const death_ward = () => thing('death_ward', 150, HEX, { bob: 2.2, turn: 0, top: 172, light: [150, 255, 90], lightY: 112 }, (m) => {
  m.geo({ mat: 'bark', bone: 'root' }, strand([[2, -6, -4], [-2, 18, -3], [2, 52, -5], [-1, 84, -4], [0, 122, -5]], [7.4, 6, 5.6, 5.2, 3.8], { sides: 8, n: 22 }), ...around(5, (a, i) => strand([[sin(a) * 2, 12, cos(a) * 2 - 3], [sin(a) * 10, 5 + (i % 2) * 3, cos(a) * 10 - 3], [sin(a + 0.3) * 23, -2, cos(a + 0.3) * 23 - 3]], [3.6, 2.8, 0.8], { sides: 6, n: 8 })));
  // arms of twigs, thrown up as if it wanted to frighten somebody
  for (const s of [1, -1]) {
    const hand = [s * 45, 100 + s * 5, 4];
    m.geo({ mat: 'bark', bone: 'gem2' }, strand([[s * 2, 82, -4], [s * 17, 76, -4], [s * 31, 82, -1], hand], [3.4, 3, 2.5, 1.7], { sides: 7, n: 14 }), ...[[7, 11, 5], [0.5, 15, 1], [-6, 11, -2], [9, 2, 6]].map(([x, y, z]) => strand([hand, [hand[0] + s * x * 0.62, hand[1] + y * 0.5, hand[2] + z * 0.7], [hand[0] + s * x * 0.86, hand[1] + y, hand[2] + z * 1.8]], [1.6, 1.3, 0.2], { sides: 5, n: 6 })));
    // the colours of its team hang from both, feathers from the hands
    m.geo({ mat: 'team', bone: 'gem2' }, sheet(4, 8, (u, v) => [s * (15 + u * 15 + Math.sin(v * 5) * 1.6), 76.6 + u * 5 - v * (24 + (u > 0.3 && u < 0.7 ? -7 : 3)), -3 + Math.sin(v * 4 + u * 2) * 2.4], 0.9));
    ['plume', 'jade', 'ochre'].forEach((mat, i) => m.geo({ mat, bone: 'gem2', color: (u, v) => (v > 0.78 ? 'chalk' : mat) }, blade([[hand[0] - s * i * 4.6, hand[1] - i * 2.4, hand[2]], [hand[0] - s * i * 4.2, hand[1] - 9 - i * 2.4, hand[2] + 0.6], [hand[0] - s * (i * 4.4 - 1), hand[1] - 19 - i * 2.4, hand[2]]], [0.5, 2.8, 0.2], 0.8, { up: [0, 0, 1], n: 7 })));
  }
  mask(m, 'root', [0, 36, 4], { s: 0.72, rot: [-4, 26, 3], feathers: false, fringe: false });
  mask(m, 'gem2', [0, 66, 3], { s: 0.8, rot: [-4, -26, -3], feathers: false, fringe: false });
  mask(m, 'gem', [0, 108, 2], { s: 1.34 });
  m.geo({ mat: 'straw', bone: 'root' }, ...[13, 16, 19].map((y) => place(turned([6.2, 1.6, 7.6, 0, 6.2, -1.6], 12), { at: [-1.6, y, -3], rot: [6, 0, 4] })));
  m.geo({ mat: 'straw', bone: 'root', color: (u, v) => (v > 0.6 ? 'hay' : 'straw') }, ...around(22, (a, i) => blade([[sin(a) * 6, 18, cos(a) * 6 - 3], [sin(a) * 11, 12 - (i % 3), cos(a) * 11 - 3], [sin(a) * 15, 3 + (i % 3) * 2, cos(a) * 15 - 3]], [1.5, 1.8, 0.3], 0.8, { up: [sin(a), 0, cos(a)], n: 4 })));
  // what is left of the last one who came too close
  m.geo({ mat: 'bone', bone: 'root' }, strand([[20, 1.6, -4], [29, 2, 3], [37, 1.4, 4]], [1.7, 1.2, 1.8], { sides: 6, n: 5 }), bead([38, 1.8, 6], 1.9, 7), bead([38.4, 1.6, 2.6], 1.8, 7), bead([-24, 3.4, 12], 4.6, 9), strand([[-22, 1.6, -10], [-30, 1.8, -2]], [1.5, 1.5], { sides: 6, n: 3 }));
  m.geo({ mat: 'soot', bone: 'root' }, bead([-22.4, 4.2, 15.6], 1.3, 7), bead([-25.8, 4.2, 15.8], 1.3, 7));
});

