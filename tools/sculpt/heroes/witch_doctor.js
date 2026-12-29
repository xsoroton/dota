// Witch Doctor: a hunched old healer with long ears and a voice like a dry gourd, nearly all of him behind a tall mask that he carved and painted
// himself. Feathers on top of it, a straw skirt below him, everything he may need in a basket on his back, and a crooked staff with a glowing gourd
// hung from its hook. His Death Ward wears the same mask, three times over.
import { add, arms, around, bead, cuff, fists, hoop, legs, torso } from '../anatomy.js';
import { blade, place, sheet, strand, turned } from '../geo.js';
import { Model, humanoid } from '../model.js';
import { ball, cap, ell } from '../sdf.js';

const { sin, cos, PI, abs, max, min, floor } = Math;
const clamp = (x) => min(1, max(0, x));
/** Something random that is the same every time. */
const dice = (i) => abs(sin(i * 127.1 + 4.7) * 43758.5453) % 1;

/** What the masks are made of: the same for him and for his ward. */
export const MASK_MATS = {
  mask: ['#a8652f', { pat: 'wood' }], rim: ['#4a2a1c', { pat: 'wood' }], chalk: ['#f4ead2', { pat: 'cloth' }], ember: ['#cf3a2c', { pat: 'cloth' }], ochre: ['#eaa62a', { pat: 'cloth' }], soot: ['#1c1018', { rough: 0.6 }],
  wisp: ['#a4ff4a', { glow: 1 }], ivory: ['#fbf1d6', { pat: 'bone', rough: 0.3 }], plume: ['#e0247c', { pat: 'cloth', glow: 0.08 }], jade: ['#1fb8a4', { pat: 'cloth', glow: 0.08 }], straw: ['#e2bd62', { pat: 'cloth' }], hay: ['#b38a35', { pat: 'cloth' }],
};

// The face of a mask: half as wide as this at v (0 at the brow, 1 at the chin), bent back to both sides.
const WIDTH = [[0, 6.4], [0.07, 10.6], [0.2, 13.4], [0.38, 12.6], [0.56, 10.8], [0.76, 9], [0.9, 6.6], [1, 2.6]];
const halfWidth = (v) => {
  const i = WIDTH.findIndex((q) => q[0] >= v);
  if (i <= 0) return WIDTH[i < 0 ? WIDTH.length - 1 : 0][1];
  const [[v0, w0], [v1, w1]] = [WIDTH[i - 1], WIDTH[i]];
  return w0 + (w1 - w0) * ((v - v0) / (v1 - v0));
};
/** A point on the face of a mask: a from -1 (its right) to 1, v from the top down, lift out of the wood. */
const face = (a, v, lift = 0) => [a * halfWidth(v), 21 - v * 39, 2.6 * sin(v * PI) - 5.6 * a * a + lift];

/**
 * A tall wooden mask, 39 units high and 27 wide before s, looking along +z, its origin a little above the middle. feathers: the crest on top.
 */
export function mask(m, bone, c, { s = 1, rot = null, feathers = true, fringe = true } = {}) {
  const geo = (o, ...list) => m.geo({ ...o, bone }, ...list.map((g) => place(g, { at: c, rot, s })));
  /** Paint between a0 and a1, v0 and v1; shape(u) bends how high it is along the way, slant(u) moves it up and down. */
  const paint = (mat, a0, a1, v0, v1, lift, { shape = () => 1, slant = () => 0, nu = 7, nv = 3 } = {}) => geo({ mat }, sheet(nu, nv, (u, v) => face(a0 + (a1 - a0) * u, (v0 + v1) / 2 + (v - 0.5) * (v1 - v0) * shape(u) + slant(u), lift), 0.5));
  const almond = (u) => 0.12 + sin(u * PI) ** 0.7;
  geo({ mat: 'mask', color: (u, v) => (u < 0.08 || u > 0.92 || v < 0.035 || v > 0.965 ? 'rim' : 'mask') }, sheet(16, 24, (u, v) => face(u * 2 - 1, v), 2.6));
  geo({ mat: 'rim' }, strand([...Array.from({ length: 9 }, (_, i) => face(-1, i / 8, 0.4)), ...Array.from({ length: 9 }, (_, i) => face(1, 1 - i / 8, 0.4)), face(-1, 0, 0.4)], [1.25, 1.25], { sides: 6, n: 44 }));
  // the forehead: a stripe of red between two of white
  paint('ember', -0.15, 0.15, 0.05, 0.25, 1.7, { nv: 5 });
  for (const k of [1, -1]) { paint('chalk', k * 0.28, k * 0.47, 0.07, 0.23, 1.7, { nv: 5 }); paint('ochre', k * 0.6, k * 0.76, 0.1, 0.22, 1.7); }
  for (const k of [1, -1]) {
    // eyes: white around black around the light inside
    paint('chalk', k * 0.14, k * 0.84, 0.3, 0.49, 1.5, { shape: almond, slant: (u) => -0.04 * u, nu: 10 });
    paint('soot', k * 0.22, k * 0.76, 0.33, 0.47, 2.2, { shape: almond, slant: (u) => -0.04 * u, nu: 10 });
    paint('wisp', k * 0.34, k * 0.64, 0.375, 0.435, 2.9, { shape: almond, slant: (u) => -0.03 * u });
    // stripes down the cheeks
    ['ember', 'chalk', 'ochre'].forEach((mat, i) => paint(mat, k * 0.3, k * 0.9, 0.53 + i * 0.052, 0.563 + i * 0.052, 1.6, { slant: (u) => 0.07 * u }));
  }
  // the brows pull together over a long nose
  geo({ mat: 'rim' }, strand([face(-0.92, 0.25, 1.6), face(-0.5, 0.27, 3), face(0, 0.33, 3.6), face(0.5, 0.27, 3), face(0.92, 0.25, 1.6)], [1.1, 2.1, 1.7, 2.1, 1.1], { sides: 6, n: 20 }));
  geo({ mat: 'mask' }, strand([face(0, 0.31, 2), face(0, 0.46, 3.6), face(0, 0.6, 4.6), face(0, 0.645, 2)], [1.3, 1.9, 2.7, 1.2], { sides: 7, n: 12 }));
  geo({ mat: 'chalk' }, strand([face(0, 0.33, 4.6), face(0, 0.48, 6), face(0, 0.57, 7)], [0.55, 0.8, 0.5], { sides: 4, n: 6 }));
  // a wide mouth full of painted teeth, two tusks of a boar at its corners
  paint('soot', -0.66, 0.66, 0.705, 0.84, 1.4, { shape: (u) => 0.5 + 0.5 * sin(u * PI), nu: 12 });
  geo({ mat: 'ivory' }, ...[-0.42, -0.21, 0, 0.21, 0.42].flatMap((a) => [
    blade([face(a, 0.72, 2.2), face(a, 0.775, 2.6)], [1.35, 0.3], 0.8, { up: [0, 0, 1], n: 3 }),
    blade([face(a + 0.1, 0.828, 2.2), face(a + 0.1, 0.782, 2.6)], [1.15, 0.3], 0.8, { up: [0, 0, 1], n: 3 })]));
  geo({ mat: 'ivory' }, ...[1, -1].map((k) => { const p = face(k * 0.74, 0.8, 1); return strand([p, add(p, k * 4, -1.6, 4.4), add(p, k * 7.4, 3.6, 5), add(p, k * 7.8, 10.6, 2.8)], [2.3, 2.1, 1.4, 0.2], { sides: 7, n: 12 }); }));
  paint('ochre', -0.34, 0.34, 0.875, 0.945, 1.4, { shape: (u) => 0.3 + sin(u * PI) });
  if (fringe) {
    // straw tied behind it on both sides
    geo({ mat: 'straw', color: (u, v) => (v > 0.66 ? 'hay' : 'straw') }, ...[1, -1].flatMap((k) => Array.from({ length: 9 }, (_, i) => {
      const p = face(k, 0.1 + i * 0.085, -1.6);
      const l = 9 + dice(i + k * 20) * 6;
      return blade([p, add(p, k * (2.6 + dice(i) * 2), -l * 0.45, -2.4), add(p, k * (3 + dice(i + 3) * 3), -l, -2)], [1.1, 1.3, 0.2], 0.7, { up: [0, 0, 1], n: 4 });
    })));
  }
  if (!feathers) return;
  // the crest: a fan of long feathers in three colours, the middle one the longest
  [-62, -42, -21, 0, 21, 42, 62].forEach((deg, i) => {
    const t = (deg * PI) / 180;
    const p = face(sin(t) * 0.8, 0.02 + abs(sin(t)) * 0.09, -1.8);
    const l = 27 - abs(deg) * 0.12;
    const q = (f, side = 0, back = 0) => add(p, sin(t) * l * f + cos(t) * side, cos(t) * l * f - sin(t) * side, -back);
    const mat = ['plume', 'jade', 'ochre', 'plume', 'ochre', 'jade', 'plume'][i];
    geo({ mat, color: (u, v) => (v > 0.8 ? 'chalk' : mat) }, blade([q(0), q(0.4, 0.4, 1.4), q(0.74, 0.8, 3), q(1, 0, 5.4)], [1, 3.7, 3.5, 0.3], 0.8, { up: [0, 0, 1], n: 9 }));
    geo({ mat: 'ivory' }, strand([q(0, 0, -0.5), q(0.4, 0.3, 0.8), q(0.86, 0.3, 3.4)], [0.55, 0.5, 0.2], { sides: 4, n: 6 }));
  });
}

/** A cask of the kind he throws, 17 units long along +y, its middle at the origin. T: where it goes (see place). */
export function cask(m, bone, T, { stave = 'stave', seam = 'wood', iron = 'iron', bung = 'potion' } = {}) {
  m.geo({ mat: stave, bone, color: (u) => ((u * 10) % 1 < 0.13 ? seam : stave) }, place(turned([0, 8.4, 5.4, 8.4, 6, 7.8, 7.6, 3, 7.9, 0, 7.6, -3, 6, -7.8, 5.4, -8.4, 0, -8.4], 20, { crease: 34 }), T));
  m.geo({ mat: iron, bone }, ...[5, -5].map((y) => place(place(turned([6.6, 1.2, 7.9, 1, 7.9, -1, 6.6, -1.2], 20), { at: [0, y, 0] }), T)));
  m.geo({ mat: bung, bone }, place(turned([0, 9.4, 1.5, 9, 1.7, 8], 8), T));
}

/** A gourd with a light in it and a face to let it out. Hangs below c, its top along +z (up for a staff held upright), looking along -y. */
function gourd(m, bone, c, s) {
  const at = (x, y, z) => add(c, x * s, y * s, z * s);
  m.geo({ mat: 'gourd', bone, color: (u, v) => (v < 0.3 ? 'rind' : 'gourd') }, place(turned([0, 9.6, 1.4, 9.4, 2.3, 6.6, 2, 4.8, 4.2, 3.4, 6, 2, 7.6, -1, 8, -4, 6.8, -7.4, 3.8, -9.4, 0, -9.8], 18, { crease: 60 }), { at: c, rot: [90, 0, 0], s }));
  m.geo({ mat: 'wisp', bone }, ...[1, -1].map((k) => blade([at(k * 1.2, -7.6, -1.4), at(k * 3, -7.8, -0.2), at(k * 5, -6.4, 0.8)], [0.3 * s, 1.7 * s, 0.3 * s], 0.9 * s, { up: [0, 1, 0], n: 5 })),
    strand([at(-4.6, -6.6, -4), at(-2.8, -7.4, -6), at(-1, -7.8, -4.8), at(1, -7.8, -6.4), at(2.8, -7.4, -4.6), at(4.6, -6.6, -5)], [0.5 * s, 1 * s, 0.5 * s], { sides: 5, n: 12 }));
}

export default function witchDoctor() {
  const m = new Model('witch_doctor', { height: 140, dark: 0.78 });
  m.materials({
    ...MASK_MATS,
    skin: ['#3f9096', { pat: 'skin', rough: 0.34 }], shade: ['#2a6674', { pat: 'skin', rough: 0.34 }], hair: ['#dfe3ea', { pat: 'cloth' }],
    rope: ['#c9a666', { pat: 'cloth' }], wood: ['#6e4a2c', { pat: 'wood' }], stave: ['#a8713c', { pat: 'wood' }], wicker: ['#c29550', { pat: 'wood' }], weave: ['#8a6430', { pat: 'wood' }], iron: ['#6b6f7c', { pat: 'metal', rough: 0.35, metal: 0.9 }],
    cork: ['#a9825a', { pat: 'wood' }], brew: ['#63c22a', { glow: 0.25, rough: 0.08 }], tonic: ['#e08a1c', { glow: 0.2, rough: 0.08 }], potion: ['#d23a8c', { glow: 0.25, rough: 0.08 }],
    gourd: ['#d08a30', { pat: 'skin', rough: 0.4 }], rind: ['#8a5520', { pat: 'skin', rough: 0.45 }], gold: ['#e0b04a', { pat: 'metal', rough: 0.28, metal: 0.92 }], team: ['#ffffff', { pat: 'team' }],
  });
  humanoid(m, { hip: 56, torso: 36, neck: 1, shoulder: 14, upper: 26, fore: 26, hipW: 8.6, lean: 16, foot: 6 });
  const h = m.j('head');
  m.bone('jaw', 'head', add(h, 0, 2, 0));
  const [A, E, H, S, F] = ['armL', 'foreL', 'handL', 'shinL', 'footL'].map((j) => m.j(j));

  // --- the old body: all skin and bone, bent from a life over the kettle
  m.piece('body', 1, 4600);
  torso(m, { mat: 'skin', chest: [12.4, 12, 9.8], waist: [8.4, 9, 7.8], hips: [10.2, 8, 8.8], neck: 6, belly: [7.4, 8, 6] });
  m.part({ mat: 'skin', k: 4, detail: 1 }, [['chest', ell([0, 85, 2], [10.6, 9, 8])]]); // the hump
  arms(m, { mat: 'skin', r: [5.4, 4.1, 3.5, 4.1, 3] });
  fists(m, { mat: 'skin', s: 0.96, side: 'R' });
  legs(m, { mat: 'skin', r: [6.6, 5.4, 3.9, 4.4, 3] });
  // the free hand: three long fingers and a thumb
  m.part({ mat: 'skin', k: 1.8, detail: 1.5 }, [['handL', ell(add(H, 2.4, -2.8, 0.4), [3.6, 3.8, 4.4])], ...[[5.6, -13.6, 6.4], [7.4, -14.4, 0.4], [6.4, -12.6, -5.4], [-1.6, -8, 8.6]].flatMap(([x, y, z]) => [['handL', cap(add(H, 2.4, -3.6, z * 0.3), add(H, x, y, z), 1.7, 1.1)], ['handL', ball(add(H, x, y, z), 1.6)]])]);
  // two broad toes to a foot, and a spur behind
  const toes = [[-3.8, 13.4], [4.6, 12.6]];
  m.part({ mat: 'skin', sym: true, k: 2 }, [['footL', ell(add(F, 0.4, -1.6, 0.6), [3.8, 3.6, 5.6])], ...toes.map(([x, z]) => ['footL', cap(add(F, x * 0.3, -2.8, 2), add(F, x, -3.8, z), 2.6, 1.9)]), ['footL', cap(add(F, 0, -2.4, -3), add(F, 0.6, -4, -8), 2.2, 0.9)]]);
  m.geo({ mat: 'ivory', bone: 'footL', sym: true }, ...toes.map(([x, z]) => strand([add(F, x, -3.4, z), add(F, x * 1.06, -3.8, z + 3), add(F, x * 1.1, -5.4, z + 4.4)], [1.3, 0.9, 0.1], { sides: 5, n: 5 })));
  // war paint and bands on arms and legs
  for (const [p, q, t, r, mat, bone] of [[A, E, 0.42, 4.4, 'chalk', 'armL'], [A, E, 0.58, 4.1, 'ember', 'armL'], [E, H, 0.74, 3.4, 'rope', 'foreL'], [E, H, 0.86, 3.2, 'ivory', 'foreL'], [S, F, 0.66, 3.6, 'chalk', 'shinL'], [S, F, 0.84, 3.4, 'rope', 'shinL']]) m.geo({ mat, bone, sym: true }, cuff(p, q, t, r, 1, 0.8, 18));

  // --- the head behind the mask: long ears, a tuft of white hair
  m.piece('head', 0.8, 1600);
  m.part({ mat: 'skin', k: 4, detail: 1.2 }, [['head', ell(add(h, 0, 8, 1), [9, 10.4, 9.4])], ['head', ell(add(h, 0, 2, 5), [7, 6, 7])], ['neck', cap([0, 86, 11], add(h, 0, 4, 0), 6.4, 6)]]);
  for (const k of [1, -1]) {
    const e = (x, y, z) => add(h, k * x, y, z);
    m.geo({ mat: 'skin', bone: 'head', color: (u, v) => (v > 0.7 ? 'shade' : 'skin') }, blade([e(7, 8, 0), e(16, 11, -1), e(25, 16, -4), e(31, 23, -7)], [3, 4.4, 2.8, 0.3], 1.7, { up: [0, 0, 1], n: 10 }));
    m.geo({ mat: 'gold', bone: 'head' }, place(hoop([0, 0, 0], 2.8, 0.8, { segs: 14 }), { at: e(17, 7, -1.2), rot: [90, 0, 0] }));
  }
  m.geo({ mat: 'hair', bone: 'head' }, ...Array.from({ length: 11 }, (_, i) => {
    const a = PI * (0.62 + (i / 10) * 0.76);
    const p = add(h, sin(a) * 7.6, 15 - (i % 2) * 2.4, cos(a) * 8);
    return strand([p, add(p, sin(a) * 5, -2 - dice(i) * 4, cos(a) * 5.4), add(p, sin(a) * 6.4, -13 - dice(i + 7) * 7, cos(a) * 7.6)], [2, 1.6, 0.2], { sides: 6, flat: 0.5, n: 8 });
  }));
  mask(m, 'head', add(h, 0, 8.4, 13), { rot: [6, 0, 0] });

  // --- the straw skirt and the cloth in the colours of his team
  const hang = (p, top, len) => { const k = clamp((top - p[1]) / len) * 0.72; return { hips: 1 - k, [p[0] > 0 ? 'legL' : 'legR']: k }; };
  for (let i = 0; i < 46; i++) {
    const a = 0.42 + (i / 45) * (PI * 2 - 0.84); // open in front
    const out = (r, y, da = 0) => [sin(a + da) * r, y, 0.6 + cos(a + da) * r * 0.86];
    const len = 22 + dice(i) * 9;
    const mat = i % 3 ? 'straw' : 'hay';
    m.geo({ mat, weights: (u, v, p) => hang(p, 58, 30) }, blade([out(10, 59), out(13.6 + dice(i + 2) * 2, 59 - len * 0.45, 0.03), out(15.6 + dice(i + 5) * 3, 59 - len, (dice(i + 9) - 0.5) * 0.14)], [1.5, 1.9, 0.3], 0.8, { up: [sin(a), 0, cos(a)], n: 5 }));
  }
  m.geo({ mat: 'rope', bone: 'hips' }, ...[0, 1].map((i) => place(hoop([0, 0, 0], 11.4, 1.5, { segs: 30, s: [1, 1, 0.86] }), { at: [0, 57.6 + i * 2.6, 0.8], rot: [2 - i * 3, 0, i * 3] })));
  m.geo({ mat: 'team', weights: (u, v) => ({ hips: 1 - v * 0.6, legL: v * 0.3, legR: v * 0.3 }), color: (u, v) => (v > 0.9 || u < 0.13 || u > 0.87 ? 'gold' : 'team') }, sheet(5, 9, (u, v) => [(u - 0.5) * (10 + v * 3), 59 - v * 34 - (0.5 - abs(u - 0.5)) * v * 8, 11.6 + v * 6 + sin(v * PI) * 2.6], 1));
  // a little gourd and a pouch at the belt
  m.geo({ mat: 'gourd', bone: 'hips' }, place(turned([0, 6, 1, 5.8, 1.6, 4, 1.3, 2.8, 3.2, 1.4, 4, -1.4, 3.2, -3.8, 0, -4.6], 12, { crease: 60 }), { at: [12.6, 52, 5], rot: [0, 0, -10] }));
  m.geo({ mat: 'weave', bone: 'hips' }, place(turned([0, 4, 2, 3.8, 1.6, 2.6, 4.6, 0, 4.4, -3.4, 0, -4.8], 10, { crease: 60 }), { at: [-12.8, 52, 3], rot: [0, 0, 10] }));

  // --- across the chest: a strap with his medicine, and teeth on a string
  const strap = [[-12, 90, 12], [-8.6, 84, 19.6], [-2, 77, 20], [4.6, 69, 17], [9, 62, 12], [11, 58, 5]];
  m.geo({ mat: 'rim', bone: 'chest' }, strand(strap, [1.7, 1.7], { sides: 6, flat: 0.4, up: [0, 0.3, 1], n: 18 }));
  for (const [[x, y, z], mat, k] of [[[-6, 81.4, 21.4], 'brew', 0.54], [[0.4, 74.4, 21.6], 'potion', 0.5], [[6.4, 66.6, 17.6], 'tonic', 0.56]]) {
    const o = { at: [x, y - 3, z], s: k };
    m.geo({ mat, bone: 'chest' }, place(turned([1.3, 6.4, 1.3, 4.6, 3.6, 2.4, 4.2, -1.6, 3.4, -4.6, 0, -5.2], 12, { crease: 60 }), o));
    m.geo({ mat: 'cork', bone: 'chest' }, place(turned([0, 8.6, 1.6, 8.4, 1.6, 6, 0, 6], 8), o));
  }
  const N = (a) => [sin(a) * 11.6, 86 - cos(a) * 8, 10 + cos(a) * 11.6];
  m.geo({ mat: 'rope', bone: 'chest' }, strand(around(13, N, -1.6, 1.6), [0.7, 0.7], { sides: 5, n: 24 }));
  around(7, (a, i) => { const p = N(a); m.geo({ mat: 'ivory', bone: 'chest' }, strand([add(p, 0, 0.6, 0.6), add(p, 0, -3, 1.6), add(p, 0.6, -6 - (i % 2) * 2, 1.2)], [1.4, 1.2, 0.2], { sides: 6, n: 5 })); }, -1.05, 1.05);

  // --- the basket on his back with the cask on top, the one he is going to throw next
  const pack = { at: [0, 79, -12], rot: [14, 0, 0] };
  m.geo({ mat: 'wicker', bone: 'chest', color: (u, v) => (floor(v * 15) % 2 ? 'weave' : 'wicker') }, place(turned([0, 13, 8.6, 12.6, 10.6, 10, 10, -6, 8, -13, 0, -13.6], 22, { crease: 50, wave: (a, v) => 1 + sin(a * 11 + floor(v * 15) * PI) * 0.03 }), pack));
  m.geo({ mat: 'rim', bone: 'chest' }, place(place(hoop([0, 0, 0], 10, 1.3, { segs: 30 }), { at: [0, 12, 0] }), pack));
  cask(m, 'chest', { at: [0, 98, -16], rot: [0, 0, 90], s: 1.04 });
  for (const k of [1, -1]) {
    m.geo({ mat: 'rope', bone: 'chest' }, strand([[k * 7, 89, -12], [k * 10.4, 93.4, -1], [k * 10, 89, 10], [k * 10.6, 80, 9.6]], [1.3, 1.3], { sides: 6, n: 14 }));
    m.geo({ mat: 'gourd', bone: 'chest', color: (u, v) => (v < 0.3 ? 'rind' : 'gourd') }, place(turned([0, 6.4, 1, 6.2, 1.6, 4.4, 1.4, 3, 3.6, 1.6, 4.6, -1.6, 3.6, -4.4, 0, -5.2], 12, { crease: 60 }), { at: [k * 13.4, 74, -10], rot: [0, 0, k * -14] }));
  }

  // --- the staff: a crooked branch with a lamp of its own hung from the hook
  const w = m.j('weaponR');
  const st = (x, y, z) => add(w, x, y, z);
  m.geo({ mat: 'wood', bone: 'weaponR' }, strand([st(0.6, 0, -47), st(-1.4, 0.8, -30), st(0.8, -0.6, -12), st(0, 0, 4), st(-1, 1, 20), st(1, 3, 34), st(0.4, 8, 46), st(0, 6, 60), st(0, -4, 67), st(0, -13, 63), st(0, -15, 57)], [1.7, 2, 2.2, 2.1, 2.3, 2.4, 2.6, 2.4, 2, 1.5, 0.5], { sides: 8, n: 44 }), strand([st(0, 1, 22), st(4, 4, 28), st(7, 4, 36)], [1.5, 1, 0.2], { sides: 5, n: 5 }), strand([st(0.4, 7, 45), st(-3, 12, 50), st(-3.6, 13, 57)], [1.6, 1, 0.2], { sides: 5, n: 5 }));
  m.geo({ mat: 'rope', bone: 'weaponR' }, ...[-3.6, -1.2, 1.2, 3.6].map((z) => place(hoop([0, 0, 0], 2.5, 0.8, { segs: 10 }), { at: st(0, 0, 12 + z), rot: [90, 0, 0] })), strand([st(0, -12.6, 63), st(0, -9.4, 57)], [0.6, 0.6], { sides: 5, n: 2 }));
  gourd(m, 'weaponR', st(0, -8.6, 47.4), 0.98);
  // feathers and beads tied where the hook begins
  for (const [x, l, mat] of [[2.6, 15, 'plume'], [-2.6, 12, 'jade'], [0.4, 18, 'ochre']]) {
    const p = st(x, 8, 46 + x);
    const q = add(p, x * 0.8, 3, -l * 0.42);
    m.geo({ mat: 'rope', bone: 'weaponR' }, strand([p, add(p, x * 0.5, 2.4, -l * 0.25), q], [0.45, 0.45], { sides: 4, n: 4 }));
    m.geo({ mat: 'ivory', bone: 'weaponR' }, bead(add(p, x * 0.5, 2.5, -l * 0.26), 1.4, 7));
    m.geo({ mat, bone: 'weaponR', color: (u, v) => (v > 0.78 ? 'chalk' : mat) }, blade([q, add(q, x * 0.4, 0.8, -l * 0.3), add(q, x * 0.8, 1.4, -l * 0.66)], [0.6, 2.7, 0.2], 0.7, { up: [1, 0, 0], n: 7 }));
  }
  Object.assign(m.info, { stance: 'hunch', above: 6, tip: st(0, -8.6, 48), top: 146, stride: 1, light: [150, 255, 90], lightY: 40, wide: 48 });
  return m;
}
