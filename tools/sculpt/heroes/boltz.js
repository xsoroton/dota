// Sniper: a Russian paratrooper. Blue beret, striped telnyashka without sleeves, camouflage trousers,
// high black boots, and an SVD with its scope.
import { add, arms, band, bead, boots, face, fists, legs, torso } from '../anatomy.js';
import { aim, block, place, strand, turned } from '../geo.js';
import { Model, humanoid } from '../model.js';
import { noise3 } from '../noise.js';
import { ball, box, cap, cyl, ell, half, ring, tube } from '../sdf.js';

export default function boltz() {
  const m = new Model('boltz', { height: 142, dark: 0.74 });
  m.materials({
    skin: ['#d99a72', { pat: 'skin', rough: 0.55 }], hair: ['#5a3a22', { pat: 'fur', rough: 0.7 }], lips: ['#b5685a', { pat: 'skin' }],
    vest: ['#eef0ea', { pat: 'cloth' }], stripe: ['#2f7fd0', { pat: 'cloth' }], beret: ['#3d9be0', { pat: 'cloth', rough: 0.85 }],
    pants: ['#6f7442', { pat: 'cloth' }], camo: ['#3f4a28', { pat: 'cloth' }], sand: ['#9a8a58', { pat: 'cloth' }],
    boot: ['#24211f', { pat: 'leather', rough: 0.45 }], leather: ['#5a3b22', { pat: 'leather' }], black: ['#1c1b1a', { pat: 'leather' }],
    brass: ['#e0ac3c', { pat: 'metal', rough: 0.28, metal: 0.9 }], steel: ['#4a525c', { pat: 'metal', rough: 0.34, metal: 0.9 }], blued: ['#2b3038', { pat: 'metal', rough: 0.4, metal: 0.8 }],
    wood: ['#a4561c', { pat: 'wood', rough: 0.35 }], lens: ['#8fe6ff', { glow: 0.35, rough: 0.06 }], red: ['#cf2b22', {}], eye: ['#2e4258', { rough: 0.15 }], white: ['#f7f1e4', {}], team: ['#ffffff', { pat: 'team' }],
  });
  humanoid(m, { hip: 58, torso: 42, neck: 5, shoulder: 19, upper: 24, fore: 22, hipW: 8.5, lean: 2, foot: 8 });

  m.piece('body', 0.9, 12000);
  torso(m, { mat: 'vest', chest: [18, 15.5, 12], waist: [12.4, 11.5, 9.6], hips: [12.6, 9.5, 10], neck: 6.4, pecs: 3.6, back: 4 });
  arms(m, { mat: 'skin', r: [8.2, 6.9, 5.3, 5.6, 3.7], biceps: 1.1 });
  fists(m, { mat: 'skin', s: 1.08 });
  legs(m, { mat: 'pants', r: [9.4, 8.2, 6.8, 6.8, 5] });
  boots(m, { mat: 'boot', sole: 'black', cuff: 'black', w: 6.8, len: 14, h: 0.7, r: 7.2, toe: 1 });
  const [A, E, H] = ['armL', 'foreL', 'handL'].map((j) => m.j(j));
  // the telnyashka has no sleeves: level stripes around the body, a round neck opening
  m.paint('stripe', { f: (x, y) => (((y / 5) % 1) + 1) % 1 < 0.45 ? -1 : 1 }, { on: ['vest'] });
  m.paint('skin', ell([0, 101, 9], [8.2, 9, 9]), { on: ['vest', 'stripe'] });
  // camouflage: dark and sandy blots on the trousers
  m.paint('camo', { f: (x, y, z) => 0.6 - noise3(x / 6, y / 8, z / 6, 3) }, { on: ['pants'] });
  m.paint('sand', { f: (x, y, z) => 0.66 - noise3(x / 5, y / 6, z / 5, 11) }, { on: ['pants'] });

  // the army belt with the star on its buckle, two pouches with magazines, a knife
  m.part({ mat: 'leather' }, [['hips', cyl([0, 56.6, 0.6], [0, 62.4, 0.8], 13, 13.1, 1.4)]]);
  m.part({ mat: 'brass' }, [['hips', box([0, 59.5, 13.4], [4.6, 3.6, 1.2], 0.8)]]);
  m.geo({ mat: 'red', bone: 'hips' }, bead([0, 59.6, 14.6], 1.7));
  for (const [x, z, r] of [[9.6, 9.4, 44], [-9.6, 9.4, -44], [-12.4, -3, -100]]) {
    m.part({ mat: 'camo' }, [['hips', box([x, 55.4, z], [3.8, 5.6, 2.8], 1.2, [0, r, 0])]]);
    m.geo({ mat: 'brass', bone: 'hips' }, bead([x * 1.2, 58.4, z * 1.24], 0.9));
  }
  m.part({ mat: 'black' }, [['legL', box([13.6, 47, 1], [1.8, 8, 3], 1, [0, 0, 6])]]);
  // braces of the webbing over both shoulders, and the armband in the colour of his team
  for (const q of [1, -1]) m.part({ mat: 'leather' }, [['chest', tube([[q * 8, 62, 10.4], [q * 9.4, 76, 13.8], [q * 10.6, 90, 9.6], [q * 10, 97.6, 1], [q * 9, 90, -10], [q * 7, 62, -10.6]], [1.5, 1.5, 1.5], 0.4)]]);
  m.part({ mat: 'team', sym: true, k: 0.4 }, [['armL', band(A, E, 0.42, 0.7, 7.9, 7.4, 0.8)]]);
  // a rolled rain cape on his back, strapped in the team's colour
  m.part({ mat: 'camo' }, [['chest', cap([-11, 80, -15], [11, 80, -15], 5.4, 5.4)]]);
  m.part({ mat: 'team', sym: true, k: 0.2 }, [['chest', ring([6.4, 80, -15], 5.6, 1, [0, 0, 90], 1.6)]]);

  // head: square jaw, moustache, short hair, the beret pulled to the right with its badge on the left
  m.piece('head', 0.72, 4200);
  const h = m.j('head');
  const s = 1.16;
  const p = (x, y, z) => add(h, x * s, y * s, z * s);
  face(m, { skin: 'skin', jaw: 1.32, nose: 1.05, s, lips: 'lips', brow: 'hair' });
  m.part({ mat: 'hair', k: 1.4 }, [['head', half(ell(p(0, 10, -1.2), [8.6 * s, 8.8 * s, 9.6 * s]), p(0, 10, 2.6), [0, -0.5, 1])], ['head', ell(p(7.6, 8.4, 0.6), [1.2 * s, 3.4 * s, 2.6 * s])], ['head', ell(p(-7.6, 8.4, 0.6), [1.2 * s, 3.4 * s, 2.6 * s])]]);
  m.part({ mat: 'black', k: 0.4, detail: 1.4 }, [['head', ring(p(-0.3, 13.8, -0.6), 8.2 * s, 0.9, [-9, 0, 8], 1.4)]]);
  m.part({ mat: 'beret', k: 3, detail: 1.4 }, [
    ['head', half(ell(p(-0.6, 15, -0.8), [9.6 * s, 5.6 * s, 10.4 * s], [-9, 0, 9]), p(0, 14, 0), [-0.12, -1, -0.16])],
    ['head', ell(p(-5.4, 16.4, -1), [7.4 * s, 3.2 * s, 8.4 * s], [-6, 0, 26])],
    ['head', ell(p(3.6, 17.6, 5), [3.6 * s, 3.6 * s, 3 * s])],
  ]);
  m.geo({ mat: 'red', bone: 'head' }, place(block([2.7, 1.9, 0.5], 0.3), { at: p(5, 17.4, 8.1), rot: [-8, 26, -6] }));
  m.geo({ mat: 'brass', bone: 'head' }, place(turned([0, 1, 1.9, 0.4, 2.2, 0, 1.9, -0.4, 0, -1], 10), { at: p(3.4, 16, 9.6), rot: [82, 14, 0] }));
  m.geo({ mat: 'red', bone: 'head' }, bead(p(3.5, 16.1, 10.6), 0.8));

  // the SVD: z runs along the barrel, seen from the hand that holds the grip
  const w = m.j('weaponR');
  const at = (y, z, x = 0) => add(w, x, y, z);
  const rod = (mat, a, b, r, r2 = r, sides = 8, o = {}) => m.geo({ mat, bone: 'weaponR' }, strand([a, b], [r, r2], { sides, n: 2, ...o }));
  const chunk = (mat, size, pos, bevel = 0.6, rot = null) => m.geo({ mat, bone: 'weaponR' }, place(block(size, bevel), { at: pos, rot }));
  // the skeleton stock with its hole for the thumb, butt plate, cheek rest
  chunk('wood', [1.9, 2.3, 13], at(4.4, -17), 0.9, [-3, 0, 0]);
  chunk('wood', [1.7, 1.8, 13.6], at(-3.4, -17), 0.8, [-13, 0, 0]);
  chunk('wood', [2, 7.4, 2.6], at(0, -30), 0.9);
  chunk('black', [2.3, 7.8, 1], at(0, -33), 0.4);
  chunk('wood', [2, 5.6, 2.4], at(-1.4, -2.6), 0.9, [24, 0, 0]);
  chunk('black', [2.4, 1.3, 7], at(7, -18), 0.6, [-3, 0, 0]);
  // receiver, trigger, magazine
  chunk('blued', [2.4, 3.2, 15], at(4.6, 9), 0.8);
  chunk('steel', [1.6, 1, 12], at(8, 9), 0.4);
  chunk('blued', [1.9, 5, 4.6], at(-2.6, 13.6), 0.5, [-9, 0, 0]);
  chunk('blued', [1.9, 2.6, 4.6], at(-8.6, 15.4), 0.5, [-26, 0, 0]);
  m.geo({ mat: 'steel', bone: 'weaponR' }, strand([at(1.6, 0.6), at(-2.4, 2.4), at(-2.2, 6.6), at(1.6, 8.4)], [0.55, 0.55], { sides: 5, n: 8 }), strand([at(1.6, 4), at(-0.8, 3.4)], [0.5, 0.35], { sides: 5, n: 2 }));
  rod('steel', at(5.4, 6, -2.4), at(5.4, 6, -5.2), 0.8);
  // wooden handguard with its vent slots, gas tube above the barrel
  chunk('wood', [2.7, 2.9, 11.5], at(3.8, 35.5), 1.3);
  chunk('wood', [1.9, 1.3, 10], at(8, 35), 0.8);
  for (const z of [29, 34, 39, 44]) chunk('black', [2.85, 0.7, 1.4], at(4.6, z), 0.2);
  for (const z of [24, 47]) chunk('steel', [2.9, 3.3, 1], at(4.6, z), 0.4);
  rod('blued', at(8, 46), at(7.6, 58), 1.3);
  rod('blued', at(4.4, 46), at(4.4, 82), 1.45, 1.25);
  chunk('steel', [1.8, 3, 2], at(6, 58.4), 0.5);
  // front sight and the long slotted flash hider
  chunk('steel', [1.5, 1.8, 1.8], at(5.6, 74), 0.4);
  rod('blued', at(6, 74), at(11.4, 74), 0.7, 0.45, 6);
  rod('steel', at(4.4, 81), at(4.4, 93), 2.1, 2.1, 10);
  for (const x of [-1.9, 1.9]) chunk('black', [0.35, 0.6, 3.8], at(4.4, 86, x), 0.1);
  // PSO-1: mount, tube, the big objective with its hood, rubber eyecup, turrets
  chunk('blued', [1.5, 2.2, 6], at(9.8, 8, 0.6), 0.5);
  rod('blued', at(13.2, -1), at(13.2, 20), 2.5, 2.5, 12);
  rod('blued', at(13.2, 19), at(13.2, 24), 2.6, 3.7, 12);
  rod('blued', at(13.2, 24), at(13.2, 33), 3.7, 3.7, 12);
  rod('black', at(13.2, -1), at(13.2, -5), 2.6, 3, 10);
  rod('black', at(13.2, -5), at(13.2, -9), 3, 3.6, 10);
  m.geo({ mat: 'steel', bone: 'weaponR' }, ...[-0.6, 19, 24.4, 32.4].map((z) => aim(turned([2.8, 0.6, 3.9, 0, 2.8, -0.6], 12), at(13.2, z), at(13.2, z + 2))));
  rod('steel', at(15, 9), at(17.8, 9), 1.5, 1.3, 10);
  rod('steel', at(13.2, 9, -2), at(13.2, 9, -5), 1.4, 1.2, 10);
  m.geo({ mat: 'lens', bone: 'weaponR' }, place(turned([0, 0.6, 3.1, 0, 0, -0.3], 12), { at: at(13.2, 33.1), rot: [90, 0, 0] }), place(turned([0, 0.3, 2.4, 0, 0, -0.2], 10), { at: at(13.2, -9.1), rot: [-90, 0, 0] }));
  // the sling
  m.geo({ mat: 'leather', bone: 'weaponR' }, strand([at(-6.6, -28), at(-11.5, -12), at(-12, 8), at(-7, 30), at(1, 45)], [1.1, 1.1], { sides: 4, flat: 0.45, n: 16 }));

  Object.assign(m.info, { stance: 'rifle', grip: at(1.6, 31), tip: at(4.4, 94), eye: at(13.2, -9), lens: at(13.2, 33), breech: at(7, 8, -4), top: 146 });
  return m;
}
