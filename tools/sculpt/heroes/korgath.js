// Axe: the village drunk. Ushanka with one ear flap sticking out, a black eye, a grin with a tooth missing, a quilted jacket with a
// bottle in its pocket, felt boots, a scarf in the colour of his team, and an axe in each hand.
import { add, arms, band, bead, boots, cuff, face, fists, hoop, legs, seg, skirt, torso, touch, tufts } from '../anatomy.js';
import { blade, block, place, slab, strand, turned } from '../geo.js';
import { Model, chain, humanoid } from '../model.js';
import { noise3 } from '../noise.js';
import { box, cap, cyl, ell, half, tube } from '../sdf.js';

const { sin, cos, PI } = Math;

export default function korgath() {
  const m = new Model('korgath', { height: 150, dark: 0.72 });
  m.materials({
    skin: ['#d9987a', { pat: 'skin', rough: 0.55 }], 
    lips: ['#a95c52', { pat: 'skin', rough: 0.4 }], gum: ['#8e3b3a', { rough: 0.35 }], brow: ['#4a3020', { pat: 'fur' }], white: ['#efe8dc', {}], eye: ['#2a2f3a', { rough: 0.12 }], mouth: ['#35100f', {}], tooth: ['#dccb98', { rough: 0.3 }],
    quilt: ['#5d6046', { pat: 'cloth' }], seam: ['#34372a', { pat: 'cloth' }], collar: ['#4a4636', { pat: 'fur' }], patch: ['#7a6a48', { pat: 'cloth' }], shirt: ['#cfc6ae', { pat: 'cloth' }], pants: ['#3c3b36', { pat: 'cloth' }],
    felt: ['#8c8478', { pat: 'fur', rough: 0.9 }], sole: ['#26211d', { pat: 'leather' }], rope: ['#c3a468', { pat: 'cloth' }],
    fur: ['#777068', { pat: 'fur', rough: 0.85 }], pale: ['#9d9484', { pat: 'fur', rough: 0.85 }], brass: ['#dca446', { pat: 'metal', rough: 0.3, metal: 0.9 }], red: ['#c8302a', { rough: 0.4 }],
    iron: ['#737c88', { pat: 'metal', rough: 0.4, metal: 0.85 }], edge: ['#e2e8ee', { pat: 'metal', rough: 0.2, metal: 0.9 }], wood: ['#8a5a2e', { pat: 'wood', rough: 0.5 }], tape: ['#2c2a2a', { pat: 'leather' }],
    glass: ['#3f8f55', { rough: 0.08, metal: 0.35, glow: 0.12 }], label: ['#efe6cc', { pat: 'cloth' }], team: ['#ffffff', { pat: 'team' }],
  });
  humanoid(m, { hip: 55, torso: 46, neck: 3, shoulder: 23, upper: 26, fore: 25, hipW: 10.5, lean: 4, foot: 8 });
  const h = m.j('head');
  const s = 1.42;
  const p = (x, y, z) => add(h, x * s, y * s, z * s);
  const mouth = p(0, 0.2, 9.4);
  m.bone('swig', 'head', mouth); // the bottle at his lips
  m.bone('flask', 'handL', m.j('weaponL')); // the bottle in his hand
  m.bone('pint', 'hips', [13, 60, 14]); // the bottle in his pocket
  m.bone('spare', 'hips', [21, 62, 2]); // the left axe while it is stuck in his belt
  for (const [side, x] of [['L', 1], ['R', -1]]) chain(m, `ear${side}`, 'head', [p(x * 8.8, 13, -1), p(x * 11, 7, -1)]);
  const [S, F] = [m.j('shinL'), m.j('footL')];
  const [A, E, H] = [m.j('armL'), m.j('foreL'), m.j('handL')];

  // --- the man under the jacket, and the jacket itself: thick, with a belly
  m.piece('body', 1.15, 6400);
  torso(m, { mat: 'quilt', chest: [21.5, 17, 14.4], waist: [17.4, 13, 13.6], hips: [16.4, 10, 12.4], neck: 7, belly: [13, 11, 11.4] });
  arms(m, { mat: 'quilt', r: [9.8, 8, 7.2, 7.6, 6], biceps: 0.5 });
  legs(m, { mat: 'pants', r: [10.8, 9.8, 7.8, 7.6, 5.6] });
  // felt boots up to the knee
  boots(m, { mat: 'felt', sole: 'sole', cuff: 'felt', w: 7.4, len: 13.6, h: 0.72, r: 8.2 });
  // open at the neck: a dirty shirt
  m.paint('shirt', ell([0, 100, 16], [7, 13, 12]), { on: ['quilt'] });
  m.piece('hands', 0.7, 2600);
  fists(m, { mat: 'skin', s: 1.18 });
  // cuffs of the sleeves, and a band in the team's colour on both arms
  m.geo({ mat: 'seam', bone: 'foreL', sym: true }, cuff(E, H, 0.84, 6.8, 2.6, 1.2, 18));
  m.geo({ mat: 'team', bone: 'armL', sym: true }, cuff(A, E, 0.56, 9, 2.4, 1.1, 20));
  // the quilting: rings around the sleeves, seams down the front and the back
  for (const [a, b, bone, list] of [[A, E, 'armL', [[0.82, 7.6]]], [E, H, 'foreL', [[0.3, 7.5], [0.56, 7]]]]) {
    for (const [t, r] of list) m.geo({ mat: 'seam', bone, sym: true }, cuff(a, b, t, r, 0.35, 0.4, 18));
  }
  for (const side of [1, -1]) {
    for (const x of side > 0 ? [-15.6, -9, 9, 15.6] : [-13, -6.5, 0, 6.5, 13]) {
      const pts = [66, 74, 82, 90, 95].map((y) => touch(m, [x, y, side * 60], [x, y, 0], 0.25));
      m.geo({ mat: 'seam', weights: (u, v) => (v < 0.34 ? { spine: 1 } : { chest: 1 }) }, strand(pts, [0.65, 0.65], { sides: 4, n: 14 }));
    }
  }
  // the front, buttoned wrong
  const front = [64, 71, 78, 85, 90].map((y, i) => touch(m, [i * 0.25 - 0.4, y, 60], [i * 0.25 - 0.4, y, 0], 0.4));
  m.geo({ mat: 'seam', weights: (u, v) => (v < 0.34 ? { spine: 1 } : { chest: 1 }) }, strand(front, [1.1, 1.1], { sides: 5, n: 12 }));
  for (const [i, x] of [[0, 3], [1, 2.4], [3, -2.2]]) m.geo({ mat: 'tape', bone: i < 2 ? 'spine' : 'chest' }, bead(add(front[i], x, i, 1), 1.9, 10));
  // the collar of the jacket, turned down over the scarf
  for (const x of [1, -1]) m.geo({ mat: 'collar', bone: 'chest' }, blade([[x * 3, 101.5, 13.4], [x * 9.6, 103, 9.6], [x * 12.6, 103.4, 2], [x * 9, 104, -6], [0, 104.6, -8.4]], [2, 4.2, 4.6, 4.4, 4], 2.2, { up: [x * 0.4, 1, 0.5], n: 14 }));
  // a patch on the chest and one on the knee
  m.geo({ mat: 'patch', bone: 'chest' }, place(block([4.6, 4.2, 0.6], 0.4), { at: touch(m, [-11, 80, 60], [-11, 80, 0], 0.4), rot: [0, -30, 12] }));
  m.geo({ mat: 'patch', bone: 'shinL' }, place(block([3.8, 3.8, 0.6], 0.4), { at: add(S, 0.6, -1, 7.6), rot: [0, 4, -14] }));

  // the skirt of the jacket, tied with a rope
  m.piece('skirt', 1, 1400);
  skirt(m, { mat: 'quilt', trim: 'seam', top: 66, bottom: 44, r0: [17.6, 13.6], r1: [20.6, 17], folds: 6, amp: 0.8, hem: 0.86, open: 0.035, stiff: 0.85 });
  m.geo({ mat: 'rope', bone: 'hips' }, hoop([0, 64.6, 0.6], 17, 1.5, { s: [1.06, 1, 0.84] }), hoop([0, 62.6, 0.6], 17.2, 1.2, { s: [1.06, 1, 0.84], rot: [3, 0, -3] }));
  m.geo({ mat: 'rope', bone: 'hips' }, bead([-4, 63.5, 15], 2.6), strand([[-4, 63, 15.4], [-5.6, 56, 17.4], [-5, 50, 17.8]], [1, 1.3], { sides: 5, n: 8 }), strand([[-4, 63, 15.4], [-8, 57, 16.8], [-10, 53, 17]], [1, 1.2], { sides: 5, n: 8 }));
  // the pocket on the skirt, with a flap
  m.geo({ mat: 'seam', bone: 'hips' }, place(block([6, 1.4, 1.2], 0.6), { at: [12.6, 58.6, 14.6], rot: [-6, 34, 0] }));
  m.geo({ mat: 'quilt', bone: 'hips' }, place(block([5.6, 6, 1.6], 0.8), { at: [12.6, 52.4, 14.8], rot: [-10, 34, 0] }));

  // the scarf in the colour of his team, its long end down the front
  m.piece('scarf', 0.8, 900);
  m.part({ mat: 'team', k: 3 }, [['chest', tube([[10, 103, 0], [9, 100, 10], [0, 97, 14.6], [-9, 100, 10], [-10, 103, 0], [0, 105, -7], [10, 103, 0]], [3.6, 3.8, 4.2, 3.8, 3.6, 3.6, 3.6], 1)]]);
  m.geo({ mat: 'team', weights: (u, v) => (v < 0.6 ? { chest: 1 } : { spine: 1 }) }, blade([[-4, 98, 16.6], [-6.6, 90, 19.6], [-7.8, 83, 20], [-8.4, 75, 20]], [3, 3.6, 3.8, 4], 0.9, { up: [0, 0, 1], n: 14 }));

  // --- the head: a wide red face, stubble, a red nose
  m.piece('head', 0.6, 6000);
  face(m, { skin: 'skin', eye: 'eye', white: 'white', s, jaw: 1.25, nose: 1.15 });
  m.part({ mat: 'skin', sym: true, k: 2 }, [['head', ell(p(3.9, 2.4, 6), [3, 2.6, 2.4])]]);
  // colour that runs softly into the skin: a flushed red face, stubble, and a shiner a few days old
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const blot = (q, at, r, soft = 0.6) => {
    const d = Math.hypot(...[0, 1, 2].map((i) => (q[i] - at[i]) / (r[i] * s)));
    const t = Math.min(1, Math.max(0, (1 + soft / 2 - d) / soft));
    return t * t * (3 - 2 * t);
  };
  m.tone = (q, n, mat) => {
    if (mat.name !== 'skin') return mat.c;
    let c = mat.c;
    const wash = (colour, k) => { if (k > 0) c = c.map((v, i) => v + (rgb(colour)[i] - v) * Math.min(1, k)); };
    const grain = noise3(q[0] / 1.7, q[1] / 1.7, q[2] / 1.7, 7);
    for (const x of [-1, 1]) wash('#c8685a', 0.5 * blot(q, p(x * 4.6, 3.2, 7.4), [2.6, 2.2, 3.4], 0.9));
    wash('#c65548', 0.85 * blot(q, p(0, 3.8, 11), [2.4, 2.2, 3], 0.7));
    wash('#6c554e', (0.45 + grain * 0.6) * blot(q, p(0, -1, 7), [8.4, 4.6, 8], 0.5));
    // the shiner: yellow-green at its edge, purple inside, nearly blue under the eye
    const mottle = 0.75 + noise3(q[0] / 2.6, q[1] / 2.6, q[2] / 2.6, 21) * 0.5;
    wash('#a89454', 0.5 * mottle * blot(q, p(3.4, 5.4, 8), [3.6, 3.2, 4], 0.7));
    wash('#7e4a6a', 0.8 * mottle * blot(q, p(3.2, 6, 8.4), [2.6, 2.2, 3.4], 0.8));
    wash('#4c3560', 0.8 * blot(q, p(3.2, 4.9, 8.6), [2.2, 1, 3], 0.9));
    return c;
  };
  // the lid over it is swollen half shut, the cheek under it puffed up
  m.part({ mat: 'skin', k: 0.9, detail: 3 }, [['head', tube([p(1.5, 7.2, 8.8), p(3, 7.7, 9.2), p(4.7, 7, 8.1)], [0.55, 0.85, 0.5], 0.5)]]);
  m.part({ mat: 'skin', k: 1.1, detail: 3 }, [['head', tube([p(1.6, 5.2, 8.7), p(3.1, 4.9, 8.9), p(4.6, 5.4, 7.9)], [0.45, 0.7, 0.45], 0.5)]]);
  // the other lid hangs a little, the brows have given up
  m.part({ mat: 'skin', detail: 2.6 }, [['head', cap(p(-4.3, 7.4, 8.1), p(-1.8, 7.5, 8.8), 0.45, 0.5)]]);
  m.part({ mat: 'brow', sym: true, detail: 2.2 }, [['head', tube([p(1.2, 9.8, 9.2), p(3.6, 9.7, 8.8), p(6, 8.5, 7)], [0.7, 0.9, 0.45], 0.5)]]);
  // the grin: crooked yellow teeth in their gums, and one front tooth is not there
  m.part({ mat: 'mouth', detail: 3 }, [['head', ell(mouth, [5.6, 2.7, 1.9])]]);
  const along = (x) => 10.55 - x * x * 0.11; // the teeth stand in a bow
  const tooth = (x, y, w, t, lean) => m.geo({ mat: 'tooth', bone: 'head', color: (u, v, q) => (Math.abs(q[1] - p(0, y, 0)[1]) > t * 0.55 ? '#b99a63' : 'tooth') },
    place(block([w * 1.16, t * 1.22, 0.5], 0.3), { at: p(x, y, along(x)), rot: [0, x * 9, lean] }));
  for (const [x, w, t, lean] of [[-2.65, 0.52, 0.7, 7], [-1.82, 0.56, 0.82, -4], [-0.92, 0.66, 1.02, 3], [0.98, 0.54, 0.8, -12], [1.86, 0.5, 0.92, 5], [2.65, 0.46, 0.66, -8]]) tooth(x, 1.62 - t * 0.38 + x * x * 0.03, w, t, lean);
  for (const [x, w, t, lean] of [[-2.1, 0.46, 0.5, -6], [-1.3, 0.48, 0.6, 5], [-0.45, 0.5, 0.52, -2], [0.45, 0.48, 0.64, 8], [1.3, 0.46, 0.5, -5], [2.1, 0.44, 0.54, 4]]) tooth(x, -1.3 + x * x * 0.08, w, t, lean);
  const lip = (ys, r) => m.geo({ mat: 'lips', bone: 'head' }, strand([p(-4, 0.9, 8.6), p(-2.4, ys[0], 10.1), p(0, ys[1], 10.6), p(2.4, ys[0], 10.1), p(4, 1.1, 8.6)], r, { sides: 7, n: 16 }));
  lip([2.15, 2.35], [0.35, 0.8, 0.72, 0.8, 0.35]);
  lip([-1.45, -1.95], [0.35, 0.95, 1.1, 0.95, 0.35]);
  m.geo({ mat: 'gum', bone: 'head' }, strand([p(-3, 1.9, 9.6), p(0, 1.95, along(0) - 0.1), p(3, 1.9, 9.6)], [0.6, 0.6], { sides: 5, n: 10 }), strand([p(-2.5, -1.3, 9.7), p(0, -1.75, along(0) - 0.2), p(2.5, -1.3, 9.7)], [0.55, 0.55], { sides: 5, n: 10 }));
  // hair that wants cutting, sticking out at the back
  m.part({ mat: 'brow', k: 1.5 }, [['head', half(ell(p(0, 8, -2), [9, 8, 9]), p(0, 8, 0), [0, 0.2, 1])]]);

  // --- the ushanka: a high round crown, the front turned up, two broad flaps, one down and one half up
  m.piece('hat', 0.62, 3600);
  m.part({ mat: 'fur', k: 2.6, detail: 1.3 }, [['head', cyl(p(0, 11.8, -0.8), p(0, 18.2, -1), 10.4 * s, 9.6 * s, 4.4 * s)], ['head', ell(p(0, 18, -1), [9.4 * s, 4.2 * s, 9.8 * s])]]);
  m.part({ mat: 'pale', k: 0.8, detail: 1.6 }, [['head', box(p(0, 15.8, 9.6), [8 * s, 4.3 * s, 1.5 * s], 1.4 * s, [-9, 0, 0])]]);
  // the soft edge of the turned-up front and the fold around the back
  m.part({ mat: 'pale', k: 1.6, detail: 1.4 }, [['head', cap(p(-7, 20, 9), p(7, 20, 9), 2.1 * s, 2.1 * s)]]);
  m.part({ mat: 'fur', k: 1.4 }, [['head', tube([p(-10.2, 13, 1), p(-7.6, 13, -8), p(0, 13, -11.6), p(7.6, 13, -8), p(10.2, 13, 1)], [1.9 * s, 2.1 * s, 2.1 * s, 2.1 * s, 1.9 * s], 0.5)]]);
  const flap = (bone, pts, up, lining) => {
    m.geo({ mat: 'fur', bone, color: (u, v) => (v > lining ? 'pale' : 'fur') }, blade(pts, [8, 8.8, 8.2, 6.4], 3.6, { up, n: 9 }));
    const end = pts.at(-1);
    m.geo({ mat: 'rope', bone }, strand([end, add(end, 0.6, -5, 1.2), add(end, 0, -9, 1)], [0.55, 0.55], { sides: 4, n: 6 }), bead(add(end, 0, -9.8, 1), 1.3, 8));
  };
  flap('earL1', [p(9.4, 13.6, -0.6), p(11.4, 9, 0), p(11.6, 4.4, 0.8), p(10.8, 1, 1.6)], [1, 0, 0.45], 0.72);
  flap('earR1', [p(-9.4, 13.4, -0.6), p(-12.8, 12.6, 0), p(-14.8, 10, 0.6), p(-15.6, 6.8, 1)], [-0.45, 0.25, 1], 0.62);

  // --- the axes: a hatchet for the wood in his right hand, the red one from the fire station in his left
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /** axis: from the grip to the head; out: where the edge faces. */
  const axe = (bone, o, axis, out, mat) => {
    const n = cross(axis, out);
    const at = (a, b = 0, c = 0) => [0, 1, 2].map((i) => o[i] + axis[i] * a + out[i] * b + n[i] * c);
    const lay = (g) => {
      for (let i = 0; i < g.pos.length; i += 3) [g.pos[i], g.pos[i + 1], g.pos[i + 2]] = at(g.pos[i], g.pos[i + 1], g.pos[i + 2]);
      return g;
    };
    m.geo({ mat: 'wood', bone }, strand([at(-11), at(14, -0.6), at(40)], [2.5, 2.2, 2.6], { sides: 8, n: 8 }));
    m.geo({ mat: 'tape', bone }, strand([at(-10), at(4)], [3.1, 3.1], { sides: 8, n: 2 }));
    const head = [25, 2, 24, 10, 20, 18, 24, 20.4, 30, 21.4, 36, 20.4, 40, 18, 37, 10, 36, 2, 35.6, -5, 26, -5];
    m.geo({ mat, bone, color: (u, v, q) => ([0, 1, 2].reduce((d, i) => d + (q[i] - o[i]) * out[i], 0) > 15.5 ? 'edge' : mat) }, lay(slab(head, 3, { edge: 1.3 })));
    m.geo({ mat: 'iron', bone }, strand([at(25.4), at(35.6)], [3.8, 3.8], { sides: 8, n: 2 }));
  };
  axe('weaponR', m.j('weaponR'), [0, 0, 1], [0, -1, 0], 'iron');
  axe('weaponL', m.j('weaponL'), [0, 0, 1], [0, -1, 0], 'red');
  axe('spare', [21.5, 40, 4], [0, 1, 0], [1, 0, 0], 'red');

  // --- the bottle, three times: in the pocket, in the hand, at the mouth
  const bottle = (bone, at, rot) => m.geo({ mat: 'glass', bone, color: (u, v, q) => {
    const t = (rot[0] * PI) / 180;
    const along = (q[1] - at[1]) * cos(t) + (q[2] - at[2]) * sin(t);
    return along > 9.4 ? 'brass' : along > -6 && along < 1.5 ? 'label' : 'glass';
  } }, place(turned([0, 12, 1.8, 11.8, 1.8, 9.4, 1.6, 9.2, 1.6, 5.4, 4.3, 2.4, 4.3, 1.5, 4.5, 1.4, 4.5, -6, 4.3, -6.2, 4.3, -10, 3.6, -11, 0, -11], 14, { crease: 40 }), { at, rot }));
  bottle('pint', [13.6, 60, 16.6], [6, 0, -16]);
  bottle('flask', add(m.j('flask'), 0, 0, 2), [90, 0, 0]);
  const up = [0, 0.55, 0.835]; // from his lips forwards and up
  bottle('swig', [0, mouth[1] + up[1] * 11.4, mouth[2] + up[2] * 11.4], [-123, 0, 0]);

  Object.assign(m.info, {
    stance: 'drunk', tip: add(m.j('weaponR'), 0, -14, 31), top: 150, show: 0.3,
    // where his left hand goes when he wants a drink
    sip: [3.5, mouth[1] - 8, mouth[2] + 16], pocket: [17, 67, 19], belt: [25, 66, 6],
  });
  return m;
}
