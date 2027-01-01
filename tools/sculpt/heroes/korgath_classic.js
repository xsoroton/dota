// The figure this hero had first, and wears unless somebody chooses another look (shared/looks.js).
// Axe: a red-skinned warlord with a black crest and beard, one spiked shoulder plate, and an axe nearly as big as he is.
import { add, arms, around, band, bead, cuff, dome, fists, hoop, legs, seg, torso, tufts } from '../anatomy.js';
import { aim, blade, place, sheet, slab, strand, turned } from '../geo.js';
import { Model, chainWeights, humanoid } from '../model.js';
import { ball, cap, cut, cyl, ell, half, smoothOutline, spline, tube } from '../sdf.js';

export default function korgath() {
  const m = new Model('korgath_classic', { height: 150, dark: 0.66 });
  m.materials({
    skin: ['#a8281c', { pat: 'skin', rough: 0.5 }], hot: ['#c23a26', { pat: 'skin', rough: 0.5 }], hair: ['#1a1315', { pat: 'fur', rough: 0.6 }], shine: ['#3d2c2c', { pat: 'fur', rough: 0.6 }],
    iron: ['#6f7782', { pat: 'metal', rough: 0.4, metal: 0.85 }], dark: ['#33363d', { pat: 'metal', rough: 0.5, metal: 0.75 }], edge: ['#dfe5ec', { pat: 'metal', rough: 0.22, metal: 0.9 }], brass: ['#c98f36', { pat: 'metal', rough: 0.35, metal: 0.9 }],
    leather: ['#4a2c1c', { pat: 'leather' }], strap: ['#2b1a13', { pat: 'leather' }], pants: ['#3f332c', { pat: 'cloth' }], fur: ['#5b4636', { pat: 'fur' }], pale: ['#8a7158', { pat: 'fur' }],
    tooth: ['#efe3c4', { pat: 'bone', rough: 0.4 }], eye: ['#ffe2a0', { glow: 0.22 }], mouth: ['#3a0d0d', {}], wood: ['#4d2f1c', { pat: 'wood' }], team: ['#ffffff', { pat: 'team' }],
  });
  humanoid(m, { hip: 57, torso: 48, neck: 2, shoulder: 26, upper: 27, fore: 26, hipW: 11.5, lean: 6, foot: 7 });
  m.bone('flap1', 'hips', [0, 54, 12]).bone('flap2', 'flap1', [0, 40, 15]);

  // a bare chest with heavy muscles
  m.piece('body', 1.3, 6800);
  torso(m, { mat: 'skin', chest: [24, 18, 15.4], waist: [16.4, 13, 12.4], hips: [16.4, 10, 12.6], neck: 11, pecs: 6.4, back: 6, up: 1 });
  for (const [y, z] of [[84, 13], [77, 12.4], [70, 11.6]]) m.part({ mat: 'skin', sym: true, k: 1.8 }, [['spine', ell([4.4, y, z], [4.6, 3.7, 2.6])]]);
  arms(m, { mat: 'skin', r: [11.6, 9.4, 7.6, 9.8, 6.4], biceps: 1.3 });
  fists(m, { mat: 'hot', s: 1.26 });
  legs(m, { mat: 'pants', r: [12, 9.8, 7.4, 8, 5.6] });
  const [S, F] = [m.j('shinL'), m.j('footL')];
  const [E, H] = [m.j('foreL'), m.j('handL')];
  // boots of fur and iron
  m.part({ mat: 'leather', sym: true, k: 2.4 }, [['footL', cap(add(F, 0, 0.6, -1), add(F, 1, -2, 8), 6.6, 6)], ['footL', ell(add(F, 1, -2.6, 9), [7, 5, 7.6])], ['footL', ell(add(F, 0, -2.4, -4), [6, 5, 6])]]);
  m.part({ mat: 'dark', sym: true }, [['footL', half(ell(add(F, 1, -2.4, 9.4), [7.8, 5.8, 8.2]), add(F, 0, 0, 10), [0, 0, -1])], ['shinL', half(cyl(seg(S, F, 0), seg(S, F, 0.8), 9.8, 7.8, 1.2), add(S, 0, 0, 0), [0, 0, -1])], ['shinL', ell(add(S, 0.4, 1.4, 5), [7, 7.6, 5.4])]]);
  for (const s of ['L', 'R']) {
    const x = s === 'L' ? 1 : -1;
    const p = seg(S, F, 0.12);
    tufts(m, { mat: 'fur', tip: 'pale', bone: `shin${s}`, n: 12, w: 4.6, t: 3, bend: 2, from: 1.1, to: 5.2, at: (a) => [[x * p[0] + Math.sin(a) * 7, p[1] + 3, p[2] + Math.cos(a) * 7], [x * p[0] + Math.sin(a) * 12, p[1] - 10, p[2] + Math.cos(a) * 12]] });
  }
  // bracers with spikes
  m.part({ mat: 'dark', sym: true }, [['foreL', band(E, H, 0.26, 0.9, 10.2, 8.2, 1.4)]]);
  m.geo({ mat: 'brass', bone: 'foreL', sym: true }, cuff(E, H, 0.26, 10.6, 1.6, 1), cuff(E, H, 0.9, 8.6, 1.6, 1));
  for (const [t, r] of [[0.42, 9.6], [0.66, 8.8]]) m.geo({ mat: 'edge', bone: 'foreL', sym: true }, aim(turned([0, 9, 1.2, 4, 2.4, 0], 7), add(seg(E, H, t), r * 0.7, r * 0.62, 0), add(seg(E, H, t), r * 1.7, r * 1.5, 0)));
  // belt with a round buckle, loin cloth
  m.part({ mat: 'strap' }, [['hips', cyl([0, 54, 0.6], [0, 63, 0.8], 18.6, 18, 2)]]);
  m.geo({ mat: 'brass', bone: 'hips' }, hoop([0, 54.6, 0.6], 18.4, 0.9, { s: [1, 1, 1] }), hoop([0, 62.6, 0.8], 17.9, 0.9), place(turned([0, 3.4, 3.4, 3, 4, 1.6, 6.6, 1.4, 8.6, 0, 6.6, -2], 18), { at: [0, 58.4, 18.4], rot: [90, 0, 0] }), ...around(6, (a) => bead([Math.sin(a) * 6.6, 58.4 + Math.cos(a) * 6.6, 20], 1)));
  for (const a of [0.75, 1.35, 1.95, -0.75, -1.35, -1.95]) m.geo({ mat: 'iron', bone: 'hips' }, bead([Math.sin(a) * 18.8, 58.4, 0.8 + Math.cos(a) * 18.8], 2));
  for (const s of [1, -1]) {
    m.geo({ mat: 'leather', weights: (u, v) => chainWeights('flap', 2, v, 'hips'), color: (u, v) => (v > 0.9 || u < 0.1 || u > 0.9 ? 'brass' : s > 0 ? 'team' : 'leather') },
      sheet(5, 8, (u, v) => [(u - 0.5) * (18 - v * 4) * s, 56 - v * 35 - (0.5 - Math.abs(u - 0.5)) * v * 8, s * (17.6 + v * 3.4 + Math.cos((u - 0.5) * 3) * 1.6)], 1.1));
  }
  for (const a of [0.95, -0.95, 1.85, -1.85]) {
    m.geo({ mat: 'fur', bone: a > 0 ? 'legL' : 'legR', color: (u, v) => (v > 0.72 ? 'pale' : 'fur') }, sheet(5, 6, (u, v) => {
      const b = a + (u - 0.5) * 0.7;
      return [Math.sin(b) * (17.6 + v * 5), 56 - v * (24 - Math.abs(u - 0.5) * 12) - (v > 0.99 ? (Math.round(u * 5) % 2) * 5 : 0), 0.6 + Math.cos(b) * (16 + v * 5)];
    }, 1.6));
  }
  // harness: a strap across the chest with an iron ring, one great plate on the left shoulder
  m.part({ mat: 'strap' }, [['chest', tube([[-22, 104, -8], [-19, 106, 10], [0, 92, 22.4], [15, 74, 17], [18, 66, 4]], [3, 3, 3], 0.4)], ['chest', tube([[22, 104, -8], [19, 107, 9], [0, 92, 22.4]], [3, 3, 3], 0.4)]]);
  m.geo({ mat: 'iron', bone: 'chest' }, hoop([0, 92, 24], 5.2, 1.5, { rot: [80, 0, 0] }), bead([0, 92, 24], 2.8));
  const A = m.j('armL');
  m.part({ mat: 'iron', detail: 1.3 }, [
    ['padL', dome(add(A, 3, 4, 0), [17, 14, 16.4], [0, 0, -14], 1.5, add(A, 3, 4, 0), [-0.2, -1, 0])], ['padL', dome(add(A, 6.4, -2.6, 0), [18, 13.4, 16.6], [0, 0, -26], 1.3, add(A, 6.4, -3, 0), [-0.34, -1, 0])],
  ]);
  m.geo({ mat: 'brass', bone: 'padL' }, hoop(add(A, 3, 4.4, 0), 18, 1.3, { rot: [0, 0, -11], s: [1, 1, 0.97] }), hoop(add(A, 6.4, -2.6, 0), 18.8, 1.4, { rot: [0, 0, -19], s: [1, 1, 0.93] }));
  m.geo({ mat: 'edge', bone: 'padL' }, ...[[-10, 11, 4], [0, 14, 8], [10, 11, 4]].map(([z, y, x]) => aim(turned([0, 20, 1.6, 12, 3.2, 4, 4.4, 0], 8), add(A, x - 1, y, z), add(A, x + 9, y + 20, z * 1.5))));
  m.part({ mat: 'strap' }, [['armR', band(m.j('armR'), m.j('foreR'), 0.44, 0.62, 10.4, 9.8, 1)]]);
  m.geo({ mat: 'brass', bone: 'armR' }, cuff(m.j('armR'), m.j('foreR'), 0.53, 10.4, 1.4, 1));

  // head: heavy jaw, short tusks, a black beard and crest
  m.piece('head', 0.85, 3600);
  const h = m.j('head');
  m.part({ mat: 'skin', k: 3.4, detail: 1.7 }, [
    ['head', ell(add(h, 0, 10, 1), [9.6, 10.6, 11])], ['head', ell(add(h, 0, 1.4, 5.6), [9, 6.4, 7.6])], ['neck', cap([0, 100, 3], add(h, 0, 2, 0), 12, 9.6)],
    ['head', cap(add(h, -5.6, 14, 9), add(h, 5.6, 14, 9), 2.3, 2.3)],
  ]);
  m.part({ mat: 'hot', k: 1.2, detail: 1.8 }, [['head', cap(add(h, 0, 11, 11), add(h, 0, 6.6, 14.2), 1.5, 2.3)], ['head', ball(add(h, 2.2, 6.2, 12.4), 1.7)], ['head', ball(add(h, -2.2, 6.2, 12.4), 1.7)]]);
  m.part({ mat: 'mouth' }, [['head', ell(add(h, 0, 1.4, 12), [4.8, 1.3, 1.8])]]);
  m.part({ mat: 'tooth', sym: true, detail: 1.5 }, [['head', cap(add(h, 3.8, 0, 12.4), add(h, 4.6, 5, 13.4), 1.25, 0.3)]]);
  m.part({ mat: 'eye', sym: true, detail: 2 }, [['head', ell(add(h, 4.4, 10, 10.6), [2.3, 1.2, 1.5], [0, 20, 8])]]);
  m.part({ mat: 'skin', sym: true, k: 0.8 }, [['head', cut(ell(add(h, 12, 10, -1.4), [6.4, 3.2, 1.7], [0, 24, 24]), ell(add(h, 12.4, 10, 0.4), [4.6, 1.8, 1.4], [0, 24, 24]))]]);
  m.part({ mat: 'hair', sym: true, k: 1.4, detail: 1.4 }, [['head', cap(add(h, 1.6, 12.7, 12.3), add(h, 7.6, 15.4, 9.6), 1.4, 0.8)], ['head', tube([add(h, 0.8, 3.6, 13.4), add(h, 5, 2.4, 12.6), add(h, 7.6, -3.4, 10)], [1.6, 1.7, 0.6], 0.5)], ['head', ell(add(h, 9, 3, 3), [1.8, 6.6, 3.4])]]);
  m.part({ mat: 'hair', k: 2.4 }, [['head', ell(add(h, 0, -4.4, 8), [7.6, 4.6, 6])], ['head', half(ell(add(h, 0, 11, -1.6), [10, 11, 11]), add(h, 0, 13, -1), [0, -0.7, 0.75])]]);
  for (let i = 0; i < 11; i++) {
    const x = (i - 5) * 1.4;
    const q = 1 - Math.abs(i - 5) / 6;
    m.geo({ mat: 'hair', bone: 'head', color: (u, v) => (v > 0.7 ? 'shine' : 'hair') }, blade([add(h, x, -3, 12 - Math.abs(x) * 0.7), add(h, x * 1.05, -10 - q * 3, 13.6 - Math.abs(x) * 0.6), add(h, x * 0.7, -14 - q * 10, 11 - Math.abs(x) * 0.4)], [3, 3.2, 0.2], 2.2, { up: [0, 0, 1], n: 5 }));
  }
  // the crest: thick locks swept up and back
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const [y, z] = [18 + Math.sin(t * 2.3) * 3.4 - t * 7, 8 - t * 20];
    const l = 8 + Math.sin(Math.min(1, t + 0.2) * Math.PI) * 9;
    for (const x of i % 2 ? [-3.8, 3.8] : [0]) m.geo({ mat: 'hair', bone: 'head', color: (u, v) => (v > 0.5 ? 'shine' : 'hair') }, blade([add(h, x, y - 2, z), add(h, x * 1.5, y + l * 0.5, z - 1.5 - t * 4), add(h, x * 1.7, y + l * 0.86 - t * 3, z - 7 - t * 8), add(h, x * 1.8, y + l * (0.92 - t * 0.5), z - 15 - t * 9)], [4.6, 4.2, 2.6, 0.1], 3.4, { up: [1, 0, 0.01], n: 9 }));
  }

  // the axe: two crescents on a long shaft
  const w = m.j('weaponR');
  const at = (z) => add(w, 0, 0, z);
  m.geo({ mat: 'wood', bone: 'weaponR' }, strand([at(-42), at(80)], [2.7, 2.6], { sides: 8, n: 2, up: [0, 1, 0] }));
  m.geo({ mat: 'strap', bone: 'weaponR' }, strand([at(-12), at(12)], [3.4, 3.4], { sides: 8, n: 2 }), strand([at(-38), at(-24)], [3.4, 3.4], { sides: 8, n: 2 }), strand([at(26), at(34)], [3.4, 3.4], { sides: 8, n: 2 }));
  m.geo({ mat: 'dark', bone: 'weaponR' }, strand([at(46), at(76)], [4.6, 4.2], { sides: 8, n: 2 }), aim(turned([0, 16, 2.8, 7, 4, 0, 0, -2], 8), at(78), at(98)), aim(turned([0, 9, 3.6, 3, 2.8, 0, 0, -1], 8), at(-41), at(-52)));
  m.geo({ mat: 'brass', bone: 'weaponR' }, strand([at(45), at(48)], [5.4, 5.4], { sides: 8, n: 2 }), strand([at(74), at(77)], [5.2, 5.2], { sides: 8, n: 2 }));
  const curve = (p) => spline(p, 5).slice(0, -1);
  const moon = [...curve([[-8, 4], [-12, 15], [-30, 25]]), ...curve([[-30, 25], [-17, 38], [2, 42], [21, 38], [34, 25]]), ...curve([[34, 25], [16, 15], [12, 4]]), [12, 4]].flat();
  for (const s of [1, -1]) {
    const flip = (list) => list.map((v, i) => (i % 2 ? v * s : v));
    m.geo({ mat: 'iron', bone: 'weaponR', color: (u) => (u < 0.5 ? 'edge' : 'iron') }, place(slab(flip(moon), 2, { edge: 3.2 }), { at: at(61), rot: [0, -90, 0] }));
    m.geo({ mat: 'dark', bone: 'weaponR' }, place(slab(flip(smoothOutline([-5, 9, -6, 18, 0, 25, 7, 18, 6, 9], 3)), 2.9), { at: at(61), rot: [0, -90, 0] }));
  }
  Object.assign(m.info, { stance: 'axe', grip: at(-28), tip: at(84), top: 150, show: 0.4 });
  return m;
}
