// The figure this hero had first, and wears unless somebody chooses another look (shared/looks.js).
// Sniper: a stout dwarf with a huge nose and a red beard, goggles on a leather cap, a worn cloak and a rifle longer than himself.
import { add, arms, around, band, bead, boots, cuff, face, fists, hoop, legs, seg, torso } from '../anatomy.js';
import { aim, blade, block, place, sheet, strand, turned } from '../geo.js';
import { Model, chain, chainWeights, humanoid } from '../model.js';
import { ball, box, cap, cut, cyl, ell, half, ring, tube } from '../sdf.js';

export default function boltz() {
  const m = new Model('boltz_classic', { height: 118, dark: 0.72 });
  m.materials({
    skin: ['#dba27c', { pat: 'skin', rough: 0.55 }], nose: ['#d3826a', { pat: 'skin', rough: 0.5 }], beard: ['#a34d1e', { pat: 'fur', rough: 0.7 }], tuft: ['#c96c2c', { pat: 'fur', rough: 0.7 }],
    coat: ['#5d6b38', { pat: 'cloth' }], cloak: ['#8f7444', { pat: 'cloth' }], hem: ['#6a5230', { pat: 'cloth' }], pants: ['#55483a', { pat: 'cloth' }], cream: ['#cdbb92', { pat: 'cloth' }],
    leather: ['#7a4c2a', { pat: 'leather' }], dark: ['#3d2a1d', { pat: 'leather' }], fur: ['#d8cbb0', { pat: 'fur' }], brass: ['#dfa03a', { pat: 'metal', rough: 0.28, metal: 0.9 }], steel: ['#7f8994', { pat: 'metal', rough: 0.32, metal: 0.9 }],
    wood: ['#7d4522', { pat: 'wood', rough: 0.45 }], lens: ['#7fd8ea', { glow: 0.18, rough: 0.08 }], eye: ['#3a2a1c', { rough: 0.15 }], white: ['#f7f1e4', {}], team: ['#ffffff', { pat: 'team' }],
  });
  humanoid(m, { hip: 36, torso: 37, neck: 1, shoulder: 18.5, upper: 20, fore: 19, hipW: 9, lean: 3, foot: 7 });
  chain(m, 'cape', 'chest', [[0, 68, -12], [0, 54, -17], [0, 39, -20], [0, 25, -22]]);

  m.piece('body', 1.1, 5400);
  torso(m, { mat: 'coat', chest: [17.5, 14, 13], waist: [16, 12, 13.4], hips: [15, 9.5, 12.6], neck: 7, belly: [13.6, 10, 9.6] });
  arms(m, { mat: 'cream', r: [8, 6.6, 6, 6.8, 5.2] });
  fists(m, { mat: 'leather', s: 1.14 });
  legs(m, { mat: 'pants', r: [10, 8.4, 7.2, 7.4, 5.8] });
  boots(m, { mat: 'leather', sole: 'dark', cuff: 'dark', w: 7.8, len: 15.5, h: 0.72, r: 7.8 });
  const [A, E, H] = ['armL', 'foreL', 'handL'].map((j) => m.j(j));
  // open coat over a leather jerkin, belt with pouches, a bandolier full of cartridges
  m.over('torso', 'leather', 1, half(box([0, 54, 14], [9, 22, 16], 2), [0, 54, 2], [0, 0, -1]));
  m.over('torso', 'dark', 1.6, half(box([0, 55, 14], [1, 21, 16], 0.5), [0, 54, 2], [0, 0, -1]));
  m.part({ mat: 'dark' }, [['hips', cyl([0, 35, 1], [0, 41.4, 1.2], 17.2, 17, 1.5)]]);
  m.part({ mat: 'brass' }, [['hips', cut(box([0, 38.2, 18.4], [5, 4.4, 1.8], 1.2), box([0, 38.2, 20], [2.9, 2.2, 2], 0.5))]]);
  for (const [x, z, r] of [[12.4, 13.4, 42], [-12.4, 13.4, -42], [17, 1, 86], [-17, 1, -86]]) {
    m.part({ mat: 'leather' }, [['hips', box([x, 34.6, z], [4.4, 5.2, 3], 1.4, [0, r, 0])]]);
    m.geo({ mat: 'brass', bone: 'hips' }, bead([x * 1.19, 36, z * 1.19], 1.3));
  }
  const strap = [[-16, 70, -8], [-15.4, 71, 7], [-3, 60, 18.6], [9, 47, 19], [16, 39, 11]];
  m.part({ mat: 'dark' }, [['chest', tube(strap, [2.6, 2.6, 2.6], 0.4)]]);
  for (let i = 0; i < 8; i++) {
    const t = 0.32 + i * 0.062;
    const p = seg(strap[Math.floor(t * 4)], strap[Math.floor(t * 4) + 1], (t * 4) % 1);
    m.geo({ mat: 'brass', bone: 'chest' }, strand([add(p, -1.7, -2.6, 2.6), add(p, 0.7, 1.6, 2.8), add(p, 2, 3.8, 2.4)], [1.25, 1.25, 0.2], { sides: 6, n: 4 }));
  }
  m.part({ mat: 'dark', sym: true }, [['foreL', band(E, H, 0.34, 0.96, 7.4, 6.7, 1)]]);
  m.geo({ mat: 'brass', bone: 'foreL', sym: true }, cuff(E, H, 0.44, 7.6), cuff(E, H, 0.84, 7.2));
  m.part({ mat: 'coat', sym: true, k: 2 }, [['armL', cap(add(A, 0, 0.6), seg(A, E, 0.42), 9.2, 8.2)]]);
  // a round shoulder plate where the butt of the rifle rests
  m.part({ mat: 'leather', sym: true }, [['padL', half(ell(add(A, 1.6, 2, 0), [11.6, 8.4, 11], [0, 0, -20]), add(A, 1.6, 0, 0), [-0.25, -1, 0])]]);
  m.geo({ mat: 'brass', bone: 'padL', sym: true }, hoop(add(A, 1.6, 0.4, 0), 11.2, 1, { rot: [0, 0, -14], s: [1, 1, 0.96] }), bead(add(A, 4.6, 9.6, 0), 1.7));

  // head: mostly nose and beard
  m.piece('head', 0.8, 3400);
  const h = m.j('head');
  const s = 1.24;
  const p = (x, y, z) => add(h, x * s, y * s, z * s);
  face(m, { skin: 'skin', jaw: 1.2, nose: 1.6, s });
  m.part({ mat: 'nose', k: 1.2, detail: 1.6 }, [['head', ball(p(0, 3.6, 12), 2.5 * s)], ['head', ball(p(1.7, 3, 10.6), 1.4 * s)], ['head', ball(p(-1.7, 3, 10.6), 1.4 * s)]]);
  m.part({ mat: 'nose', sym: true, k: 1.2 }, [['head', ell(p(5, 2.6, 6.8), [2.4 * s, 1.5 * s, 2 * s])]]);
  m.part({ mat: 'beard', sym: true, k: 1, detail: 1.4 }, [['head', tube([p(0.6, 0.6, 10.6), p(4.2, 0.6, 10.2), p(7.6, -2.6, 7.6), p(9, -6, 5.6)], [2.2, 2.6, 2.1, 0.6], 0.6)], ['head', cap(p(1.6, 9.6, 9.4), p(6.2, 9.3, 6.6), 1.35, 0.9)]]);
  m.part({ mat: 'beard', k: 3 }, [['head', ell(p(0, -4.6, 6.4), [8 * s, 7 * s, 5.4 * s])], ['head', ell(p(0, -10.4, 7.4), [5.6 * s, 6.4 * s, 3.8 * s])], ['head', ell(p(7.4, 0.6, 1.8), [2.4 * s, 5.4 * s, 4 * s])], ['head', ell(p(-7.4, 0.6, 1.8), [2.4 * s, 5.4 * s, 4 * s])]]);
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 1.3;
    const q = 1 - Math.abs(i - 6) / 7;
    m.geo({ mat: 'beard', bone: 'head', color: (u, v) => (v > 0.55 ? 'tuft' : 'beard') }, blade([p(x, -2.4, 9.8 - Math.abs(x) * 0.3), p(x * 1.1, -8 - q * 3, 11.8 - Math.abs(x) * 0.34), p(x * 0.8, -12 - q * 9, 8.6 - Math.abs(x) * 0.2)], [2.8, 3.1, 0.2], 1.9, { up: [0, 0, 1], n: 5 }));
  }
  // cap with ear flaps and fur, goggles pushed up on it
  m.part({ mat: 'leather', k: 1.6, detail: 1.2 }, [['head', half(ell(p(0, 10, -0.6), [9.6 * s, 10.4 * s, 10.6 * s]), p(0, 10.4, 6), [0, -1, 0.34])], ['head', ell(p(8.8, 5, -1), [1.9 * s, 6 * s, 4 * s])], ['head', ell(p(-8.8, 5, -1), [1.9 * s, 6 * s, 4 * s])]]);
  m.part({ mat: 'fur', k: 1.6 }, around(15, (a) => ['head', ball(p(Math.sin(a) * 9.6, 10.6 + Math.cos(a) * 2.2, -0.8 + Math.cos(a) * 9.8), 2.4)], -2.1, 2.1));
  m.part({ mat: 'dark' }, [['head', ring(p(0, 14.6, -0.4), 10 * s, 1.5, [-12, 0, 0], 1.5)]]);
  m.part({ mat: 'brass', sym: true, detail: 1.4 }, [['head', cut(cyl(p(4.3, 15.6, 6.8), p(4.9, 17, 11.2), 4.9, 4.7, 0.9), cyl(p(4.7, 16.6, 10), p(5.2, 17.8, 13), 3.6, 3.6, 0.3))]]);
  m.part({ mat: 'lens', sym: true }, [['head', cyl(p(4.4, 16, 7.8), p(4.8, 16.9, 10.4), 3.7, 3.6, 0.4)]]);

  // the cloak hangs from the shoulders, its collar is the team's scarf
  m.geo({ mat: 'cloak', weights: (u, v) => chainWeights('cape', 4, v, 'chest'), color: (u, v) => (v > 0.86 ? 'hem' : u < 0.05 || u > 0.95 ? 'hem' : 'cloak') },
    sheet(16, 12, (u, v) => {
      const a = (u - 0.5) * (3 - v * 0.7);
      const torn = v > 0.99 ? Math.abs(Math.sin(u * 31) * Math.cos(u * 13)) * 7 : 0;
      return [Math.sin(a) * (17.4 + v * 9), 72 - v * 52 + torn - Math.abs(u - 0.5) * 7 * (1 - v), 1 - Math.cos(a) * (14.6 + v * 5) - v * 4 + Math.sin(u * 25) * 1.4 * v];
    }, 1));
  m.part({ mat: 'team', k: 2 }, [['chest', ring([0, 72.4, 3], 11.4, 3.7, [10, 0, 0], 1.1)], ['chest', ball([0, 68.4, 14.6], 3.4)]]);
  m.geo({ mat: 'team', bone: 'chest' }, ...[1, -1].map((q) => blade([[q * 1.4, 68, 16.4], [q * 4, 61, 19.4], [q * 5.4, 54, 20.4]], [2.6, 3.4, 2], 1, { up: [0, 0, 1] })));

  // the rifle
  const w = m.j('weaponR');
  const at = (y, z, x = 0) => add(w, x, y, z);
  m.geo({ mat: 'wood', bone: 'weaponR' }, place(block([2.6, 5.8, 11.5], 1.7), { at: at(-4, -26), rot: [11, 0, 0] }), strand([at(-1.4, -16), at(0, -4), at(1, 12)], [2.9, 3, 3.3], { sides: 8, n: 4, up: [0, 1, 0] }), strand([at(1.2, 10), at(1.2, 48)], [3.4, 2.5], { sides: 8, n: 2 }));
  m.geo({ mat: 'steel', bone: 'weaponR' }, strand([at(3.8, 6), at(3.8, 104)], [2.3, 1.8], { sides: 8, n: 2 }), strand([at(3.8, 97), at(3.8, 98), at(3.8, 108), at(3.8, 109)], [2, 3.4, 3.4, 2.4], { sides: 8, n: 3 }), strand([at(-2, 46), at(-5.6, 34)], [0.9, 0.8], { sides: 6, n: 2 }), strand([at(-2, 46, 2), at(-5.2, 35, 3)], [0.9, 0.8], { sides: 6, n: 2 }));
  m.geo({ mat: 'brass', bone: 'weaponR' }, place(block([3.3, 4.8, 8], 1.3), { at: at(2, 3) }), ...[22, 42, 62, 82].map((z) => strand([at(2.9, z), at(2.9, z + 3)], [z < 45 ? 4.4 : 3, z < 45 ? 4.4 : 3], { sides: 8, n: 2 })), place(block([2.9, 6.8, 1.5], 0.8), { at: at(-4.8, -38), rot: [11, 0, 0] }), strand([at(-3, 0), at(-7, 2), at(-3, 7)], [0.8, 0.8], { sides: 5 }), strand([at(4, -2, -3), at(6, -3, -7)], [0.9, 1.5], { sides: 6, n: 2 }));
  m.geo({ mat: 'dark', bone: 'weaponR' }, strand([at(11, -9), at(11, 17)], [2.4, 2.4], { sides: 10, n: 2 }));
  m.geo({ mat: 'brass', bone: 'weaponR' }, aim(turned([3.7, 6, 2.6, 0, 1, 0], 12), at(11, 16), at(11, 24)), aim(turned([3, 4, 2.6, 0, 1, 0], 12), at(11, -8), at(11, -13)), ...[-3, 11].map((z) => place(block([1.1, 2.9, 1.3], 0.3), { at: at(7.4, z) })));
  m.geo({ mat: 'lens', bone: 'weaponR' }, place(turned([0, 0.8, 3.4, 0, 0, -0.4], 12), { at: at(11, 21.6), rot: [90, 0, 0] }));
  Object.assign(m.info, { stance: 'blunderbuss', grip: at(0, 32), tip: at(3.8, 109), top: 112 });
  return m;
}
