// Wraith King: an old king who did not stop when he died. A bare skull with a braided white beard under a tall crown, a ribcage with a cold
// soul fire burning where the heart was, the ermine and wine red of his office hanging from the bones, iron greaves, and a sword too heavy
// for the living.
import { add, around, bead, fists, hoop, seg } from '../anatomy.js';
import { blade, block, place, sheet, slab, strand, turned } from '../geo.js';
import { Model, chain, chainWeights, humanoid } from '../model.js';
import { ball, box, cap, cut, cyl, ell, smoothOutline, union } from '../sdf.js';

const { sin, cos, PI, abs, max } = Math;
const rnd = (i) => (((sin(i * 91.7) * 43758.5453) % 1) + 1) % 1;

export default function tallow() {
  const m = new Model('tallow', { height: 164, dark: 0.8 });
  m.materials({
    bone: ['#ddd0ae', { pat: 'bone', rough: 0.55 }], aged: ['#b3a07c', { pat: 'bone', rough: 0.6 }], socket: ['#17121f', { rough: 0.95 }], tooth: ['#e8dcb4', { pat: 'bone', rough: 0.35 }],
    hair: ['#e6e3da', { pat: 'fur', rough: 0.75 }], grey: ['#b9b6ae', { pat: 'fur', rough: 0.8 }],
    robe: ['#6e1c3e', { pat: 'cloth' }], wine: ['#3c0f28', { pat: 'cloth' }], ermine: ['#cbc5bd', { pat: 'fur', rough: 0.8 }], spot: ['#2a2430', { pat: 'fur' }], gold: ['#f3bd42', { pat: 'metal', rough: 0.2, metal: 0.95 }], old: ['#a8792c', { pat: 'metal', rough: 0.4, metal: 0.88 }], steel: ['#8d97ab', { pat: 'metal', rough: 0.24, metal: 0.92 }], iron: ['#5b6275', { pat: 'metal', rough: 0.38, metal: 0.9 }], edge: ['#f1f6ff', { pat: 'metal', rough: 0.1, metal: 0.95 }],
    soul: ['#6f6cff', { pat: 'spirit', glow: 0.95 }], core: ['#d8e8ff', { glow: 1 }], mist: ['#9fc4ff', { pat: 'spirit', glow: 0.42 }], eye: ['#c4ecff', { glow: 1 }], rune: ['#86c8ff', { glow: 0.95 }], sapphire: ['#3f8cff', { glow: 0.5, rough: 0.08 }], ruby: ['#ff4560', { glow: 0.35, rough: 0.08 }], grip: ['#3a2230', { pat: 'leather' }], team: ['#ffffff', { pat: 'team' }],
  });
  humanoid(m, { hip: 62, torso: 46, neck: 7, shoulder: 23, upper: 27, fore: 26, hipW: 10.5, lean: 4, foot: 8 });
  chain(m, 'cape', 'chest', [[0, 108, -11], [0, 80, -20], [0, 50, -27], [0, 22, -32]]);
  const h = m.j('head');
  const p = (x, y, z) => add(h, x, y, z);
  m.bone('jaw', 'head', p(0, 4.5, 0));
  m.bone('crown', 'head', p(0, 21, -0.5));
  const [A, E, H] = ['armL', 'foreL', 'handL'].map((j) => m.j(j));
  const [L, S, F] = ['legL', 'shinL', 'footL'].map((j) => m.j(j));
  const side = (s, q) => (s === 'L' ? q : [-q[0], q[1], q[2]]);
  const mirrored = (fn) => { fn('L', (q) => q); fn('R', (q) => [-q[0], q[1], q[2]]); };
  /** A long bone: thin in the middle, thick at its two ends. */
  const long = (bone, a, b, r, knob) => m.geo({ mat: 'bone', bone }, strand([a, seg(a, b, 0.14), seg(a, b, 0.5), seg(a, b, 0.86), b], [knob * 0.9, r * 1.15, r, r * 1.15, knob * 0.9], { sides: 8, n: 10 }), bead(a, knob, 9), bead(b, knob, 9));

  // --- the bones: a column of vertebrae, a basket of ribs that stands open in front, a hip bowl, arms and legs
  const column = (t) => [0, 63 + t * 48, -5.5 + sin(t * PI) * -2.4 + max(0, t - 0.8) * 26];
  for (let i = 0; i <= 13; i++) {
    const t = i / 13;
    const bone = t < 0.3 ? 'spine' : t < 0.82 ? 'chest' : 'neck';
    m.geo({ mat: i % 2 ? 'aged' : 'bone', bone }, place(turned([0, 1.9, 2.6, 1.7, 3.3, 0, 2.6, -1.7, 0, -1.9], 10, { crease: 40 }), { at: column(t), rot: [(t - 0.5) * 16, 0, 0] }));
  }
  for (let i = 0; i < 6; i++) {
    const y = 104 - i * 4.7;
    const wide = [11.5, 15.4, 17.6, 17.8, 16.4, 13.6][i];
    const deep = [7.6, 10, 11.6, 12, 11, 8.6][i];
    const end = i < 4 ? 0.06 : 0.3 + (i - 4) * 0.22; // the lowest ribs do not reach the breastbone
    mirrored((s, q) => m.geo({ mat: 'bone', bone: i < 5 ? 'chest' : 'spine' }, strand(around(7, (a) => q([sin(a) * wide, y - (1 - cos(a)) * -0.4 - (PI - a) * 0.4 - cos(a) * 3.4, -cos(a) * deep * (a < PI / 2 ? 0.62 : 1) - 1.5 + (a > PI / 2 ? 1 : 0)]), 0.34, PI - end), [1.9, 1.75, 1.3], { sides: 6, n: 16 })));
  }
  m.geo({ mat: 'bone', bone: 'chest' }, strand([[0, 103.5, 7.4], [0, 96, 11.6], [0, 87, 12.4]], [3.4, 2.6, 1.6], { sides: 4, flat: 0.55, up: [0, 0, 1], n: 8 }));
  mirrored((s, q) => m.geo({ mat: 'bone', bone: 'chest' }, strand([q([1.4, 104, 8]), q([11, 107.4, 4.4]), q([20, 105, 1])], [1.9, 1.5, 2.1], { sides: 7, n: 10 }), place(blade([[0, 4, 0], [1, -3, 0], [0, -10, 0]], [5.4, 4.4, 0.6], 1.6, { up: [0, 0, 1], n: 6 }), { at: q([11.6, 101, -9]), rot: [6, s === 'L' ? -16 : 16, s === 'L' ? -14 : 14] })));
  m.piece('pelvis', 0.6, 900);
  m.part({ mat: 'bone', k: 2.4 }, [['hips', cut(ell([0, 64, -1], [13.4, 7.6, 8.6]), ell([0, 68.4, 0.6], [10.4, 7.6, 7.6]), 1.2)], ['hips', cap([0, 60, -3], [0, 66, -5.4], 3.4, 4)]]);
  mirrored((s, q) => {
    long(`arm${s}`, q(add(A, 0.4, -1)), q(E), 2.5, 4.3);
    long(`fore${s}`, q(add(E, 0.6, -0.4, 1.7)), q(add(H, 0.4, 0.4, 1.3)), 1.5, 2.4);
    long(`fore${s}`, q(add(E, -0.6, -0.6, -1.7)), q(add(H, -0.6, -0.4, -1.3)), 1.5, 2.4);
    long(`leg${s}`, q(add(L, 0, -0.5)), q(S), 2.9, 4.8);
    long(`shin${s}`, q(add(S, 1.3, -1, 0.4)), q(add(F, 1.2, 1, 0)), 2, 3);
    long(`shin${s}`, q(add(S, -1.3, -1.4, -0.6)), q(add(F, -1.2, 1, -0.4)), 1.3, 2);
  });
  // gauntlets of steel around the finger bones
  m.piece('hands', 0.9, 2600);
  fists(m, { mat: 'steel', s: 1.2 });
  for (const s of ['L', 'R']) {
    const [e, q] = [side(s, E), side(s, H)];
    m.geo({ mat: 'iron', bone: `fore${s}` }, strand([seg(e, q, 0.56), seg(e, q, 0.8), seg(e, q, 0.95)], [6.2, 4.8, 5.2], { sides: 10, n: 6 }));
    m.geo({ mat: 'gold', bone: `fore${s}` }, place(hoop([0, 0, 0], 6, 0.9, { segs: 18 }), { at: seg(e, q, 0.58), rot: [0, 0, s === 'L' ? 43 : -43] }));
  }
  // iron greaves and sabatons
  mirrored((s, q) => {
    m.geo({ mat: 'iron', bone: `shin${s}` }, strand([q(seg(S, F, 0.16)), q(seg(S, F, 0.42)), q(seg(S, F, 0.7)), q(seg(S, F, 0.94))], [4.6, 6.2, 4.6, 5.6], { sides: 10, n: 9 }));
    m.geo({ mat: 'gold', bone: `shin${s}` }, strand([q(seg(S, F, 0.14)), q(seg(S, F, 0.21))], [5.6, 5.4], { sides: 10, n: 2 }), bead(q(add(S, 0.4, -1.2, 4.6)), 3.6, 9));
    m.geo({ mat: 'iron', bone: `foot${s}` }, strand([q(add(F, 0, -0.4, -3.6)), q(add(F, 0.6, -3, 3)), q(add(F, 1, -4.6, 11)), q(add(F, 1, -5.6, 17.4))], [5.2, 6.4, 5, 0.7], { sides: 8, flat: 0.72, n: 12 }));
  });

  // --- the soul fire that keeps him up
  m.geo({ mat: 'core', bone: 'chest' }, bead([0, 92, 3], 5.6, 14));
  m.geo({ mat: 'soul', bone: 'chest' }, bead([0, 91.5, 2.4], 8.6, 14), ...around(7, (a, i) => blade([[sin(a) * 4.4, 91, 2.4 + cos(a) * 4], [sin(a + 0.7) * 10.4, 99 + rnd(i) * 3, 2.4 + cos(a + 0.7) * 7], [sin(a + 1.5) * 5.6, 110 + rnd(i + 3) * 7, 3 + cos(a + 1.5) * 5]], [5, 4.2, 0.2], 1.6, { up: [sin(a), 0, cos(a)], n: 7 })));

  // --- what is left of the dress of state: a belt, a long cloth before and behind it with the colours of his side, and the ragged robe at the hips
  m.piece('belt', 1, 700);
  m.part({ mat: 'grip' }, [['hips', cut(cyl([0, 60, -0.6], [0, 67, -0.4], 14.6, 14, 1.4), cyl([0, 55, -0.6], [0, 72, -0.4], 11.4, 11.2, 1))]]);
  m.geo({ mat: 'gold', bone: 'hips' }, hoop([0, 60.4, -0.6], 14.6, 0.9, { s: [1, 1, 0.82] }), hoop([0, 66.6, -0.4], 14.2, 0.9, { s: [1, 1, 0.82] }), place(turned([0, 3, 4.4, 2.6, 7, 1, 8, -0.4], 6, { crease: 20 }), { at: [0, 63.6, 11.4], rot: [90, 0, 0] }));
  m.geo({ mat: 'sapphire', bone: 'hips' }, place(turned([0, 2, 1.8, 1.4, 2.8, 0], 6, { crease: 10 }), { at: [0, 63.6, 14], rot: [90, 0, 0], s: 1.3 }));
  for (const s of [1, -1]) m.geo({ mat: 'team', weights: (u, v) => chainWeights('cape', 4, v * 0.45, 'hips'), color: (u, v) => (v > 0.9 || u < 0.14 || u > 0.86 ? 'gold' : 'team') }, sheet(6, 10, (u, v) => [(u - 0.5) * (14 - v * 1.5) * s, 61 - v * 36 - (0.5 - abs(u - 0.5)) * v * 11, s * (12.6 + v * 5) - v * v * 4 - 0.6], 1.1));
  // over the hips the torn skirts of the robe: open in front, so that the legs can be seen
  m.geo({ mat: 'robe', weights: () => ({ hips: 1 }), color: (u, v) => (v > 0.74 + sin(u * 41) * 0.06 ? 'wine' : 'robe') }, sheet(30, 9, (u, v) => {
    const a = 0.72 + u * (PI * 2 - 1.44);
    const torn = v > 0.99 ? abs(sin(a * 7)) * 11 + abs(sin(a * 5.3)) * 5 : 0;
    const w = 1 + sin(a * 9) * 0.09 * v;
    return [sin(a) * (15 + v * 9) * w, 64 - v * 34 + torn, cos(a) * (12.4 + v * 8) * w - 0.6 - v * v * 4];
  }, 1.1, { crease: 60 }));

  // --- the collar of ermine, over it the chain of his office
  for (let r = 0; r < 2; r++) around(20, (a) => {
    const [s, c] = [sin(a), cos(a)];
    const R = 10.6 + r * 6;
    const q = [s * R * 1.55, 114 - r * 4.4 - max(0, c) * 4 - abs(s) * r * 1.6, -1 + c * R * 0.74];
    const bone = r === 1 && abs(s) > 0.75 ? (s > 0 ? 'padL' : 'padR') : 'chest';
    if (c > 0.82) return; // open at the throat: the fire is to be seen
    m.geo({ mat: 'ermine', bone }, blade([q, add(q, s * 5, -2.4, c * 4), add(q, s * 8, -9.6, c * 6)], [5, 6, 1.4], 3.4, { up: [s, 0.8, c], n: 4 }));
    if (Math.round((a * 20) / (PI * 2) + r) % 2) m.geo({ mat: 'spot', bone }, blade([add(q, s * 6.6, -2.6, c * 5.6), add(q, s * 8.4, -5, c * 6.8), add(q, s * 9.2, -8.4, c * 7.2)], [0.9, 1.4, 0.2], 0.9, { up: [s, 0.6, c], n: 3 }));
  });
  around(8, (a, i) => { const q = [sin(a) * 21, 105 - cos(a) * 9, 5 + cos(a) * 9]; m.geo({ mat: i % 2 ? 'gold' : 'old', bone: 'chest' }, place(turned([0, 1.6, 2.2, 1.3, 3, 0, 2.2, -1], 8, { crease: 25 }), { at: q, rot: [70, (a * 180) / PI, 0] })); }, -1.45, -0.55);
  around(4, (a, i) => { const q = [sin(a) * 21, 105 - cos(a) * 9, 5 + cos(a) * 9]; m.geo({ mat: i % 2 ? 'gold' : 'old', bone: 'chest' }, place(turned([0, 1.6, 2.2, 1.3, 3, 0, 2.2, -1], 8, { crease: 25 }), { at: q, rot: [70, (a * 180) / PI, 0] })); }, 0.55, 1.45);

  // --- the great cloak
  m.geo({ mat: 'robe', weights: (u, v) => chainWeights('cape', 4, v, 'chest'), color: (u, v) => (v > 0.88 || u < 0.07 || u > 0.93 ? ((Math.floor(u * 25) + Math.floor(v * 40)) % 5 === 0 ? 'spot' : 'ermine') : v > 0.8 ? 'gold' : 'robe') }, sheet(28, 16, (u, v) => {
    const a = (u - 0.5) * (2.5 - v * 0.5);
    return [sin(a) * (21 + v * 21), 110 - v * 90 - abs(u - 0.5) * 8 * (1 - v), -1 - cos(a) * (13 + v * 9) - v * 13 + sin(u * 29) * 1.8 * v];
  }, 1.6));

  // --- the skull: deep sockets with a cold spark in each, no nose, a row of teeth and a jaw that hangs on its own
  m.piece('head', 0.52, 3600);
  const socket = (x) => ball(p(x * 4.5, 12, 10.6), 3.5);
  const cranium = union([ell(p(0, 14.4, -0.6), [9.8, 9.8, 10.6]), ell(p(0, 9, 3), [8.4, 6.4, 7.6]), box(p(0, 6.4, 6), [5.4, 3.4, 4.2], 2), cap(p(-7, 9.6, 5.4), p(-8.6, 9.4, -1), 2.4, 1.6), cap(p(7, 9.6, 5.4), p(8.6, 9.4, -1), 2.4, 1.6), cap(p(-6.6, 15.4, 8.2), p(6.6, 15.4, 8.2), 2.1)], 1.6);
  m.part({ mat: 'bone', detail: 1.4 }, [['head', cut(cut(cut(cranium, socket(-1), 0.9), socket(1), 0.9), cap(p(0, 8.8, 11.4), p(0, 7, 11.2), 0.7, 1.7), 0.5)]]);
  m.paint('socket', socket(-1), { on: ['bone'] });
  m.paint('socket', socket(1), { on: ['bone'] });
  m.paint('socket', cap(p(0, 8.8, 10.8), p(0, 7, 10.4), 1, 2), { on: ['bone'] });
  m.geo({ mat: 'eye', bone: 'head', sym: false }, bead(p(4.4, 11.8, 8.8), 1.55, 10), bead(p(-4.4, 11.8, 8.8), 1.55, 10));
  m.geo({ mat: 'socket', bone: 'head' }, strand([p(-4.6, 3.6, 7.4), p(0, 3.2, 10), p(4.6, 3.6, 7.4)], [1.6, 1.6], { sides: 6, n: 10 }));
  for (let i = -3; i <= 3; i++) m.geo({ mat: 'tooth', bone: 'head' }, place(block([0.55, 1.15, 0.6], 0.3), { at: p(i * 1.34, 3.9, 10.6 - i * i * 0.2), rot: [0, i * 9, 0] }));
  m.geo({ mat: 'bone', bone: 'jaw' }, strand([p(-7.6, 7, 0.6), p(-6.8, 2, 4.6), p(-4, 0.4, 8.6), p(0, 0, 10), p(4, 0.4, 8.6), p(6.8, 2, 4.6), p(7.6, 7, 0.6)], [1.5, 2.1, 1.9, 2.3, 1.9, 2.1, 1.5], { sides: 7, n: 22 }));
  for (let i = -3; i <= 3; i++) m.geo({ mat: 'tooth', bone: 'jaw' }, place(block([0.5, 0.95, 0.55], 0.25), { at: p(i * 1.3, 2.1, 10 - i * i * 0.2), rot: [0, i * 9, 0] }));
  // the beard has not stopped growing: two braids held by gold rings, white hair between them, and a moustache
  const low = (u, v) => ({ jaw: max(0, 1 - v * 1.6), head: max(0, 0.4 - v), chest: v > 0.25 ? v : 0 });
  for (const [x, l, z, w] of [[0, 23, 12.6, 3.8], [2.8, 18, 11.6, 3], [-2.8, 17, 11.6, 3], [5.4, 12, 9, 2.4], [-5.4, 13, 9, 2.4]]) m.geo({ mat: x ? 'grey' : 'hair', weights: low }, blade([p(x * 0.7, 1.4, z - 3), p(x * 1.05, -l * 0.42, z + 2.4), p(x * 0.72, -l, z + 2)], [w * 0.8, w, 0.2], 2, { up: [0, 0, 1], n: 7 }));
  for (const x of [1, -1]) {
    const braid = [p(x * 5.6, 2.4, 7.6), p(x * 6.6, -5, 11.4), p(x * 6, -13, 13), p(x * 5.4, -20, 12.4)];
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const k = Math.min(2, Math.floor(t * 3));
      const at = seg(braid[k], braid[k + 1], t * 3 - k);
      m.geo({ mat: 'hair', weights: () => ({ jaw: max(0, 0.7 - t), chest: max(0.3, t) }) }, place(turned([0, 1.5, 1.2, 1, 1.7, 0, 1.2, -1, 0, -1.5], 8, { crease: 40 }), { at: add(at, (i % 2 ? 0.55 : -0.55) * x, 0, 0), rot: [0, 0, (i % 2 ? 24 : -24) * x], s: 1.18 - t * 0.3 }));
    }
    m.geo({ mat: 'gold', weights: () => ({ chest: 1 }) }, place(turned([1.7, 1.3, 2.1, 0.9, 2.1, -0.9, 1.7, -1.3], 10, { crease: 25 }), { at: add(braid[3], 0, -1.2, 0) }));
    m.geo({ mat: 'hair', weights: () => ({ jaw: 1 }) }, blade([add(braid[3], 0, -2, 0), add(braid[3], x * 0.2, -5.4, 0), add(braid[3], x * 0.1, -8.6, -0.6)], [1.5, 2, 0.2], 1.2, { up: [0, 0, 1], n: 5 }));
    m.geo({ mat: 'hair', bone: 'head' }, blade([p(x * 0.6, 6.4, 11), p(x * 5.4, 4.6, 10.4), p(x * 8.4, -1.4, 8.2)], [1.7, 1.6, 0.2], 1.1, { up: [0, 0.3, 1], n: 7 }));
  }
  // a few long strands behind the skull
  around(9, (a) => m.geo({ mat: 'grey', weights: (u, v) => ({ head: 1 - v * 0.5, chest: v * 0.5 }) }, blade([p(sin(a) * 8.6, 17, cos(a) * 9), p(sin(a) * 11.6, 8, cos(a) * 11.4), p(sin(a) * 10.6, -4, cos(a) * 12.6 - 2)], [2, 2.6, 0.2], 1, { up: [sin(a), 0, cos(a)], n: 6 })), 2.0, PI * 2 - 2.0);
  // the crown: tall points, stones between them
  const K = add(m.j('crown'), 0, -1.5, -0.5);
  const N = 8;
  m.geo({ mat: 'gold', bone: 'crown' }, place(turned([10.4, 4.4, 11.6, 3.9, 11.4, 1.4, 12, 0.4, 11.6, -0.8, 10.2, -0.8, 10, 4.4], 40, { crease: 32 }), { at: K }), ...around(N, (a) => place(slab(smoothOutline([-3.8, 0, -2.4, 6, -3, 9, 0, 17, 3, 9, 2.4, 6, 3.8, 0], 2), 0.9, { edge: 0.8 }), { at: add(K, sin(a) * 10.9, 3.6, cos(a) * 10.9), rot: [9, (a * 180) / PI, 0] })), ...around(N, (a) => bead(add(K, sin(a) * 13.5, 21, cos(a) * 13.5), 1.4, 7)));
  m.geo({ mat: 'sapphire', bone: 'crown' }, ...around(N, (a) => place(turned([0, 1.6, 1.4, 1.1, 2.2, 0], 6, { crease: 10 }), { at: add(K, sin(a) * 11.8, 8.8, cos(a) * 11.8), rot: [82, (a * 180) / PI, 0] })));
  m.geo({ mat: 'ruby', bone: 'crown' }, ...around(N, (a) => bead(add(K, sin(a + PI / N) * 11.8, 2.4, cos(a + PI / N) * 11.8), 1.5, 7)));

  // --- the sword: along z, its flat side up and down
  const w = m.j('weaponR');
  const on = (x, y, z) => add(w, x, y, z);
  const flat = (pts, t, o = {}) => place(slab(pts, t, o), { at: w, rot: [90, 0, 0] });
  m.geo({ mat: 'steel', bone: 'weaponR', color: (u) => (u < 0.5 ? 'edge' : 'steel') }, flat([-7.4, 13, -5.6, 22, -6.4, 74, 0, 97, 6.4, 74, 5.6, 22, 7.4, 13], 1.7, { edge: 3 }));
  for (const s of [1, -1]) m.geo({ mat: 'rune', bone: 'weaponR' }, ...[24, 35, 46, 57, 68].map((z, i) => place(slab(i % 2 ? [0, -3.6, 1.7, 0, 0, 3.6, -1.7, 0] : [-1.6, -3.4, 0, -1, 1.6, -3.4, 0.7, 0, 1.6, 3.4, 0, 1, -1.6, 3.4, -0.7, 0], 0.5), { at: on(0, s * 1.7, z), rot: [90, 0, 0] })));
  m.geo({ mat: 'gold', bone: 'weaponR' }, strand([on(-19, 0, 17), on(-10, 0, 11.4), on(0, 0, 10.4), on(10, 0, 11.4), on(19, 0, 17)], [1.4, 2.7, 3.4, 2.7, 1.4], { sides: 8, n: 14 }), bead(on(-19.6, 0, 17.4), 2.7, 9), bead(on(19.6, 0, 17.4), 2.7, 9), bead(on(0, 0, -21), 4.2, 10), place(block([4.6, 3, 4], 1), { at: on(0, 0, 11) }));
  m.geo({ mat: 'grip', bone: 'weaponR' }, strand([on(0, 0, -19), on(0, 0, 9)], [2.3, 2.5], { sides: 8, n: 2 }));
  m.geo({ mat: 'sapphire', bone: 'weaponR' }, bead(on(0, 3, 11), 2.2, 8), bead(on(0, -3, 11), 2.2, 8));
  Object.assign(m.info, { stance: 'regal', grip: on(0, 0, -14), tip: on(0, 0, 92), top: 164, light: [130, 140, 255], lightY: 90, show: 0.5 });
  return m;
}
