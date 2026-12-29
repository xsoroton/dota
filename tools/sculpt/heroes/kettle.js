// Techies: a small barefoot mujahid sapper, hung all over with things that go off. Turban with a tail in the wind, a great black beard, scarf in the colour of
// his team, long shirt and loose trousers, a vest packed with blocks of charge and their wires, grenades on a strap, rockets on his back, a
// detonator in his left hand and in his right a bomb with the fuse already burning.
import { add, arms, around, bead, cuff, face, fists, hoop, legs, seg, skirt, torso } from '../anatomy.js';
import { blade, place, slab, strand, turned } from '../geo.js';
import { Model, chain, humanoid } from '../model.js';
import { box, cap, ell, tube } from '../sdf.js';

const { sin, cos, PI } = Math;

export default function kettle() {
  const m = new Model('kettle', { height: 150, dark: 0.76 });
  m.materials({
    skin: ['#b98058', { pat: 'skin', rough: 0.45 }], lips: ['#8c4c3e', { rough: 0.35 }], beard: ['#1d1714', { pat: 'fur', rough: 0.7 }], white: ['#f4eee4', {}], eye: ['#24140c', { rough: 0.1 }],
    shirt: ['#b9a57c', { pat: 'cloth' }], trousers: ['#6f6a55', { pat: 'cloth' }], vest: ['#4a5236', { pat: 'cloth' }], turban: ['#cfc3a4', { pat: 'cloth' }], wrap: ['#ab9c7a', { pat: 'cloth' }],
    leather: ['#7a4c2e', { pat: 'leather' }], dark: ['#3a2820', { pat: 'leather' }], iron: ['#50535e', { pat: 'metal', rough: 0.4, metal: 0.86 }], brass: ['#dca446', { pat: 'metal', rough: 0.26, metal: 0.92 }],
    olive: ['#56622f', { pat: 'metal', rough: 0.5, metal: 0.45 }], black: ['#26242a', { rough: 0.5 }], hazard: ['#ffc21f', { rough: 0.45 }], charge: ['#d8c79a', { pat: 'cloth' }], tape: ['#57534a', { rough: 0.4 }],
    red: ['#dc3a2c', { rough: 0.42 }], blue: ['#2f6fd0', { rough: 0.4 }], paper: ['#f2e2be', { pat: 'cloth' }], cord: ['#e8d6a6', { pat: 'cloth' }], lamp: ['#ff4a28', { glow: 1, rough: 0.1 }], ember: ['#ff9a2a', { glow: 1 }], team: ['#ffffff', { pat: 'team' }],
  });
  humanoid(m, { hip: 58, torso: 46, neck: 6, shoulder: 21, upper: 24, fore: 23, hipW: 10, lean: 3, foot: 7 });
  const h = m.j('head');
  m.bone('arrow', 'handR', add(m.j('handR'), -4, -9, 4)); // the bomb he is about to throw
  chain(m, 'hair', 'head', [add(h, -5, 14, -10), add(h, -7, 4, -17), add(h, -8, -8, -20), add(h, -9, -20, -22)]); // the tail of the turban
  const [F, H] = [m.j('foreL'), m.j('handL')];

  // --- the man: broad shirt down to the knees, loose trousers into the boots
  m.piece('body', 1.15, 5600);
  torso(m, { mat: 'shirt', chest: [19, 16, 12.5], waist: [14, 12, 10.5], hips: [15, 10, 11], neck: 6.4 });
  arms(m, { mat: 'shirt', r: [8.4, 6.6, 5.4, 5.8, 4] });
  legs(m, { mat: 'trousers', r: [10.6, 10, 8.4, 8, 5.4] });
  // barefoot: the trousers are tied above the ankle, the feet are flat on the ground, five toes each
  const [S, A] = [m.j('shinL'), m.j('footL')];
  m.part({ mat: 'skin', k: 2.4, sym: true }, [['shinL', cap(seg(S, A, 0.62), A, 4.4, 3.8)], ['footL', cap(add(A, 0, -1, 0), add(A, 0.8, -3.6, 7), 4.2, 3.4)], ['footL', ell(add(A, 0.8, -4, 5), [5.6, 3, 8])], ['footL', ell(add(A, 0, -3.6, -2), [4.2, 3.4, 4.4])]]);
  m.piece('toes', 0.55, 900);
  m.part({ mat: 'skin', k: 0.5, sym: true, detail: 1.5 }, [-3.8, -1.5, 0.7, 2.7, 4.5].map((x, i) => ['footL', cap(add(A, 0.8 + x, -5, 10), add(A, 0.8 + x * 1.14, -5.2, 15.4 - i * 0.75), 1.75 - i * 0.14, 1.5 - i * 0.12)]));
  m.geo({ mat: 'leather', bone: 'shinL', sym: true }, cuff(S, A, 0.64, 6, 1.8, 1.2, 16));
  m.piece('hands', 0.7, 2600);
  fists(m, { mat: 'skin', s: 1.05 });
  m.piece('skirt', 1, 1200);
  skirt(m, { mat: 'shirt', trim: 'vest', top: 62, bottom: 36, r0: [15.4, 11.8], r1: [19, 16], folds: 7, amp: 1.2, hem: 0.86, open: 0.04, stiff: 0.92 });
  // the long end of his sash, in the colour of the team, so that nobody has to guess whose side he is on
  m.geo({ mat: 'team', weights: (u, v, p) => ({ hips: 1 - 0.7 * Math.max(0, (58 - p[1]) / 28), legL: 0.35 * Math.max(0, (58 - p[1]) / 28), legR: 0.35 * Math.max(0, (58 - p[1]) / 28) }) }, blade([[0, 60, 15], [0, 52, 17.6], [0, 42, 19], [0, 31, 19.4]], [4.4, 5, 5.4, 4.6], 0.9, { up: [0, 0, 1], n: 12 }));
  // sleeves tied at the wrist
  m.geo({ mat: 'leather', bone: 'foreL', sym: true }, cuff(F, H, 0.62, 5.6, 2.4, 1, 16), cuff(F, H, 0.9, 4.6, 1.4, 0.9, 16));

  // --- the head
  m.piece('head', 0.55, 4600);
  face(m, { skin: 'skin', eye: 'eye', white: 'white', brow: 'beard', s: 1.08, jaw: 1.08, nose: 1.25 });
  // the beard: from ear to ear and down to the chest, and a moustache with its ends turned up
  m.part({ mat: 'beard', k: 3.4, detail: 1.6 }, [
    ['head', ell(add(h, 0, -3.4, 7.2), [8.4, 6, 5.4])], ['head', ell(add(h, 0, -10, 8.4), [7.2, 7, 4.6])], ['head', cap(add(h, 0, -12, 9), add(h, 0, -21, 10.6), 5.4, 1.6)],
    ['head', cap(add(h, 7.6, 6, 2), add(h, 6.4, -4, 6), 2.2, 3.6)], ['head', cap(add(h, -7.6, 6, 2), add(h, -6.4, -4, 6), 2.2, 3.6)],
  ]);
  m.geo({ mat: 'beard', bone: 'head', sym: true }, strand([add(h, 0.4, 1.6, 10.6), add(h, 4.6, 0.4, 10.4), add(h, 8.6, 0.6, 8.2), add(h, 10.4, 3.4, 6.6)], [1.7, 1.6, 1, 0.2], { sides: 6, n: 9 }));
  // the turban: cloth wound round and round, a cap in the middle, a stone at the front
  m.part({ mat: 'turban', k: 1.6, detail: 1.4 }, [['head', ell(add(h, 0, 17, -1), [11.6, 8.6, 11.8])]]);
  for (const [y, R, r, rx, rz, mat] of [[12.6, 9.6, 2.6, -10, 0, 'turban'], [15.4, 10.2, 2.5, -6, 9, 'wrap'], [17.8, 9.4, 2.4, -14, -10, 'turban'], [20, 7.8, 2.3, -4, 7, 'wrap'], [22, 5.6, 2.1, -12, -4, 'turban']]) {
    m.geo({ mat, bone: 'head' }, hoop(add(h, 0, y, -0.8), R, r, { rot: [rx, 0, rz], segs: 24 }));
  }
  m.geo({ mat: 'team', bone: 'head' }, hoop(add(h, 0, 14, -0.8), 11, 1.2, { rot: [-9, 0, -7] }));
  m.geo({ mat: 'brass', bone: 'head' }, place(turned([0, 1.6, 2.6, 1, 3, 0, 2.6, -1], 12), { at: add(h, 0, 15, 11.6), rot: [82, 0, 0] }));
  m.geo({ mat: 'red', bone: 'head' }, bead(add(h, 0, 15, 12.8), 1.7, 10));
  const tail = [add(h, -5, 16, -9), add(h, -7, 4, -16), add(h, -8, -8, -19.6), add(h, -9, -20, -22), add(h, -10, -28, -23)];
  m.geo({ mat: 'turban', weights: (u) => ({ head: Math.max(0.01, 1 - u * 5), hair1: Math.max(0.01, 1 - Math.abs(u * 4 - 0.8)), hair2: Math.max(0.01, 1 - Math.abs(u * 4 - 1.6)), hair3: Math.max(0.01, 1 - Math.abs(u * 4 - 2.5)), hair4: Math.max(0.01, u * 4 - 2.6) }) }, blade(tail, [3.2, 5, 5.4, 5, 3.6], 0.9, { up: [0, 0.2, -1], n: 14 }));
  // the scarf, checked, in the colour of the team
  m.piece('scarf', 0.8, 900);
  m.part({ mat: 'team', k: 3 }, [['chest', tube([[9, 107, -2], [8, 103, 8], [0, 99, 13], [-8, 103, 8], [-9, 107, -2], [0, 108, -8], [9, 107, -2]], [3.4, 3.6, 4, 3.6, 3.4, 3.4, 3.4], 1)]]);

  // --- the vest: blocks of charge in their pockets, taped, wired, with lamps that blink
  m.piece('vest', 0.9, 2400);
  m.over('torso', 'vest', 1.8, box([0, 82, 0], [30, 17, 40], 3));
  const onBody = (bone, a, r, y, mesh, mat) => m.geo({ mat, bone }, place(mesh, { at: [sin(a) * r[0], y, 2 + cos(a) * r[1]], rot: [0, (a * 180) / PI, 0] }));
  const stick = (bone, a, b, r = 2.1) => m.geo({ mat: 'red', bone, color: (u, v) => (v > 0.36 && v < 0.62 ? 'paper' : 'red') }, strand([a, b], [r, r], { sides: 9, n: 12 }));
  const wire = (bone, mat, pts) => m.geo({ mat, bone }, strand(pts, [0.65, 0.65], { sides: 5, n: 14 }));
  const brick = slab([-3.6, -6, 3.6, -6, 3.6, 6, -3.6, 6], 4.6, { edge: 0.8 });
  const strip = slab([-3.9, -1.1, 3.9, -1.1, 3.9, 1.1, -3.9, 1.1], 5.2, { edge: 0.4 });
  for (const a of [-0.95, -0.36, 0.36, 0.95, 2.6, -2.6]) {
    const r = [19, 14.6];
    onBody('chest', a, r, 79, brick, 'charge');
    for (const y of [75.4, 82.6]) onBody('chest', a, r, y, strip, 'tape');
    m.geo({ mat: 'brass', bone: 'chest' }, bead([sin(a) * 19.6, 86.4, 2 + cos(a) * 15.2], 1.5, 8));
    wire('chest', a > 0 ? 'red' : 'blue', [[sin(a) * 19.8, 86.4, 2 + cos(a) * 15.4], [sin(a * 0.6) * 20, 92, 2 + cos(a * 0.6) * 17], [0, 90, cos(a) > 0 ? 18.4 : -15]]);
  }
  // the box in the middle of it all, and its lamp
  m.geo({ mat: 'black', bone: 'chest' }, place(slab([-4, -4.4, 4, -4.4, 4, 4.4, -4, 4.4], 2.6, { edge: 0.7 }), { at: [0, 89, 17.4] }));
  m.geo({ mat: 'lamp', bone: 'chest' }, bead([0, 90.6, 19.4], 2, 10));
  m.geo({ mat: 'hazard', bone: 'chest' }, ...[-2, 2].map((x) => bead([x, 86.6, 19], 0.9, 6)));
  wire('spine', 'red', [[2.4, 86, 17], [8, 74, 17.6], [13, 64, 13], [17, 62, 4]]);
  wire('spine', 'blue', [[-2.4, 86, 17], [-7, 72, 17.4], [-13, 66, 13.6], [-17, 62, 4]]);
  // the belt of dynamite
  m.part({ mat: 'dark' }, [['hips', tube(around(13, (a) => [sin(a) * 15.8, 62, 0.6 + cos(a) * 12.4], 0, PI * 2 + PI / 6), around(13, () => 2.2), 0.5)]]);
  for (const a of [-1.5, -1.12, -0.74, -0.36, 0.36, 0.74, 1.12, 1.5, 2.4, 2.78, -2.78, -2.4]) {
    const c = [sin(a) * 19.4, 61, 0.6 + cos(a) * 16];
    stick('hips', add(c, 0, -7.4, 0), add(c, 0, 6, 0), 2.3);
    m.geo({ mat: 'cord', bone: 'hips' }, strand([add(c, 0, 6, 0), add(c, sin(a) * 1.6, 8.6, cos(a) * 1.6), add(c, sin(a) * 0.4, 10, cos(a) * 0.4)], [0.55, 0.45], { sides: 4, n: 5 }));
  }
  // a strap across the chest with grenades on it
  const strap = [[14.5, 102, 3], [12, 97, 17], [4, 88, 23], [-8, 74, 21], [-15, 65, 9]];
  m.geo({ mat: 'leather', bone: 'chest' }, strand(strap, [1.8, 1.8], { sides: 6, flat: 0.6, n: 16 }));
  for (const t of [0.6, 1.5, 2.5, 3.4]) {
    const i = Math.floor(t);
    const p = add(seg(strap[i], strap[i + 1], t - i), 0, 0, 3.4);
    m.geo({ mat: 'olive', bone: 'chest', color: (u, v) => ((u * 8) % 1 < 0.12 || Math.abs(v - 0.5) < 0.04 ? 'dark' : 'olive') }, place(turned([0, 4.6, 2.2, 4, 3.4, 1.8, 3.4, -1.8, 2.2, -4, 0, -4.4], 14, { crease: 40 }), { at: p }));
    m.geo({ mat: 'iron', bone: 'chest' }, place(turned([0, 2, 1.4, 1.8, 1.4, -0.4], 8), { at: add(p, 0, 5, 0) }), hoop(add(p, 1.8, 6.4, 0), 1.3, 0.35, { rot: [90, 0, 0], segs: 10 }));
  }
  // the pack on his back and the rockets out of it
  m.part({ mat: 'leather', k: 2 }, [['chest', box([0, 82, -19], [13, 15, 6.4], 4)], ['chest', box([0, 92, -21], [13.6, 5, 6], 2.6)]]);
  for (const [x, y, t] of [[-10, 0, 16], [0, 4, -2], [10, 1, -18]]) {
    const T = { at: [x, 103 + y, -23], rot: [-6, 0, t] };
    m.geo({ mat: 'olive', bone: 'chest', color: (u, v) => (v < 0.3 ? 'olive' : v < 0.42 ? 'hazard' : 'olive') }, place(turned([0, 24, 1.8, 20, 4.8, 12, 5, 6, 2.8, 1, 2.6, -16, 3.6, -18, 0, -18], 14, { crease: 40 }), T));
  }
  stick('chest', [-15, 66, -17], [-15, 84, -19], 2.6);
  stick('chest', [15, 66, -17], [15, 84, -19], 2.6);

  // --- the detonator in his left hand, with its button and its wire up the arm
  m.piece('gear', 0.7, 300);
  const G = add(H, 3.4, -5.4, 1); // the grip lies in the fist, the button stands out of it, on the side of the thumb
  m.geo({ mat: 'black', bone: 'handL' }, place(turned([0, 13, 2.8, 12.4, 3.2, 10, 3.2, -9, 2.6, -10.4, 0, -10.4], 12, { crease: 30 }), { at: G, rot: [90, 0, 0] }));
  m.geo({ mat: 'hazard', bone: 'handL' }, place(turned([3.3, 1.8, 3.9, 1.4, 3.9, -1.4, 3.3, -1.8], 12), { at: add(G, 0, 0, 9.4), rot: [90, 0, 0] }));
  m.geo({ mat: 'lamp', bone: 'handL' }, bead(add(G, 0, 0, 14.4), 3, 10));
  wire('foreL', 'red', [add(G, 0, 0, -10), add(seg(F, H, 0.55), 3, 6, 2), add(F, 1, 7, 0)]);

  // --- the bomb: round, black, with a face painted on it that is not nice
  const C = add(m.j('arrow'), -1, -3, 3);
  m.geo({ mat: 'black', bone: 'arrow' }, bead(C, 9.6, 18));
  m.geo({ mat: 'iron', bone: 'arrow' }, place(turned([2.6, 2.4, 3.6, 1.6, 3.6, -1.6, 2.8, -2], 12), { at: add(C, 0, 10, 0) }));
  m.geo({ mat: 'hazard', bone: 'arrow' }, ...[1, -1].map((s) => place(slab([-2.4, 1.8, 2.4, 0.2 + s, 2, -1.4, -2, -1.4], 0.4), { at: add(C, s * 3.6, 1.8, 9), rot: [-8, s * 20, 0], s: [s, 1, 1] })));
  m.geo({ mat: 'hazard', bone: 'arrow' }, strand([add(C, -5, -3, 7.6), add(C, -2.4, -4.8, 8.4), add(C, 0, -3.4, 9.2), add(C, 2.4, -4.8, 8.4), add(C, 5, -3, 7.6)], [0.7, 0.7], { sides: 5, n: 12 }));
  const fuse = add(C, 3.6, 19.6, 0.9);
  m.geo({ mat: 'cord', bone: 'arrow' }, strand([add(C, 0, 11.6, 0), add(C, 3.2, 15.6, 0.5), fuse], [0.6, 0.55], { sides: 5, n: 6 }));
  m.geo({ mat: 'ember', bone: 'arrow' }, bead(fuse, 1.6, 7));
  Object.assign(m.info, { stance: 'lob', arrow: 'hold', tip: C, tipBone: 'arrow', top: 138, stride: 0.9, size: 0.86, steam: add(C, 4, 20, 1), plunger: add(G, 0, 0, 14.4), vest: [0, 90.6, 20], light: [255, 200, 140], lightY: 90, wide: 46 });
  return m;
}
