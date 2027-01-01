// The figure this hero had first, and wears unless somebody chooses another look (shared/looks.js).
// Drow Ranger: blue-grey skin, white hair and pale shining eyes under a deep blue hood. A long cloak, silver on dark leather, a bow set with ice.
import { add, arms, band, bead, boots, cuff, face, fists, hoop, legs, seg, torso } from '../anatomy.js';
import { blade, place, shard, sheet, strand, turned } from '../geo.js';
import { Model, chain, chainWeights, humanoid } from '../model.js';
import { box, cap, cut, cyl, ell, half, shell, tube } from '../sdf.js';

export default function sylara() {
  const m = new Model('sylara_classic', { height: 146, dark: 0.7 });
  m.materials({
    skin: ['#8f9cc8', { pat: 'skin', rough: 0.5 }], navy: ['#21387a', { pat: 'cloth' }], deep: ['#141f45', { pat: 'cloth' }], hair: ['#eef1f8', { pat: 'fur', rough: 0.5 }], shade: ['#b9c4de', { pat: 'fur', rough: 0.5 }],
    leather: ['#33304a', { pat: 'leather' }], strap: ['#5a4a5c', { pat: 'leather' }], silver: ['#c4d0e0', { pat: 'metal', rough: 0.24, metal: 0.9 }], bow: ['#40558f', { pat: 'wood', rough: 0.4 }], ice: ['#9fdcff', { pat: 'crystal', glow: 0.3 }], glow: ['#a6ecff', { glow: 0.8 }],
    eye: ['#7fd4ff', { glow: 0.75, rough: 0.1 }], white: ['#dcefff', { glow: 0.35 }], lips: ['#5d568f', { rough: 0.4 }], string: ['#e9fbff', { glow: 0.35 }], team: ['#ffffff', { pat: 'team' }],
  });
  humanoid(m, { hip: 63, torso: 39, neck: 6, shoulder: 15, upper: 23, fore: 23, hipW: 8, lean: 1 });
  chain(m, 'cape', 'chest', [[0, 100, -9], [0, 76, -15], [0, 50, -19], [0, 25, -22]]);
  m.bone('flap1', 'hips', [0, 62, 9]).bone('flap2', 'flap1', [0, 46, 11]).bone('tail1', 'hips', [0, 62, -9]).bone('tail2', 'tail1', [0, 46, -12]).bone('arrow', 'weaponL', [0, 0, 0]);
  Object.assign(m.j('arrow'), m.j('weaponL'));

  m.piece('body', 1.05, 5400);
  torso(m, { mat: 'navy', chest: [13.4, 13, 9.6], waist: [9.4, 10, 7.8], hips: [12.4, 9, 9.8], neck: 4.2, pecs: 3.6 });
  arms(m, { mat: 'skin', r: [5.8, 4.6, 4, 4.6, 3.2], fore: 'leather' });
  fists(m, { mat: 'leather', s: 0.9 });
  legs(m, { mat: 'deep', r: [8.4, 6.6, 5.2, 5.6, 3.8] });
  boots(m, { mat: 'leather', cuff: null, w: 5.4, len: 12, h: 0.92, r: 6 });
  const [E, H, L, S, F] = ['foreL', 'handL', 'legL', 'shinL', 'footL'].map((j) => m.j(j));
  // a corset of leather and silver
  m.over('torso', 'leather', 1.4, half(box([0, 78, 3], [15, 14, 20], 3), [0, 88, 8], [0, 1, 0.5]));
  m.over('torso', 'silver', 2, box([0, 78, 12], [1.1, 14, 6], 0.5));
  for (const [y, w] of [[85, 7], [78.4, 6], [71.8, 5.4]]) m.over('torso', 'silver', 2.1, half(box([0, y, 10], [w, 0.9, 8], 0.4), [0, y, 6], [0, 0, -1]));
  m.part({ mat: 'strap' }, [['hips', cyl([0, 60.4, 0.4], [0, 65, 0.4], 12.8, 12, 1.2)], ['chest', tube([[-11, 101, -8], [-12, 100, 5], [0, 88, 12], [12, 72, 9]], [1.6, 1.6, 1.6, 1.6], 0.4)]]);
  m.geo({ mat: 'silver', bone: 'hips' }, place(turned([0, 2.6, 3, 1.8, 4.2, 0, 3, -1], 6, { crease: 10 }), { at: [0, 62.8, 12.6], rot: [90, 0, 0] }));
  m.geo({ mat: 'silver', bone: 'foreL', sym: true }, cuff(E, H, 0.26, 5.2, 1, 0.8), cuff(E, H, 0.92, 4.5, 1, 0.8));
  m.part({ mat: 'silver', sym: true, k: 0.6 }, [['foreL', half(band(E, H, 0.34, 0.84, 5.9, 5, 0.8), add(seg(E, H, 0.6), 0, 0, -1), [-0.6, 0, -1])], ['shinL', ell(add(S, 0.2, 1.4, 4), [4.6, 6, 3.7])]]);
  m.geo({ mat: 'silver', bone: 'shinL', sym: true }, cuff(S, F, 0.34, 6, 1, 0.8), cuff(S, F, 0.76, 5.2, 1, 0.8));
  m.geo({ mat: 'strap', bone: 'legL', sym: true }, cuff(L, S, 0.46, 7.9, 1.4, 0.8));

  m.piece('head', 0.75, 3000);
  const h = m.j('head');
  face(m, { skin: 'skin', eye: 'eye', white: 'white', lips: 'lips', brow: 'hair', jaw: 0.94, nose: 0.85, ears: 0 });
  // hair under the hood, long locks in front of the shoulders
  m.part({ mat: 'hair', k: 2, detail: 1.3 }, [['head', half(ell(add(h, 0, 10, -0.6), [9.2, 9.8, 10.2]), add(h, 0, 10, 4.4), [0, -0.55, 1])]]);
  const lock = (p, w, sym = true) => m.geo({ mat: 'hair', sym, weights: (u, v) => ({ head: 1 - v * 0.8, chest: v * 0.8 }), color: (u, v) => (v > 0.7 ? 'shade' : 'hair') }, blade(p.map((q) => add(h, ...q)), w, w[1] * 0.55, { up: [0.3, 0, 1], n: 12 }));
  lock([[2, 17.6, 6.4], [7.4, 13, 8.4], [9.2, 4, 6.6], [9.8, -7, 7.6], [9.4, -18, 11.4], [10, -30, 11.4]], [2.2, 3.6, 3.8, 3.8, 3, 0.2]);
  lock([[3, 17, 5], [8.6, 9, 5.4], [10.4, -3, 5], [13, -14, 8.4], [14.4, -24, 9.6]], [2.2, 3.6, 3.4, 2.8, 0.2]);
  lock([[-1, 18.4, 5.6], [2.6, 15.6, 9.6], [5.8, 10.4, 9.6]], [2, 2.8, 0.2]);
  // the hood ends in a point at the back
  m.part({ mat: 'navy', k: 2.6, detail: 1 }, [['head', cut(shell(ell(add(h, 0, 8, -1.8), [12.4, 15.4, 13.8]), 1.1), ell(add(h, 0, 4.4, 12), [9.8, 15.4, 13.4]), 0.8)], ['head', cap(add(h, 0, 20, -8), add(h, 0, 15.6, -19), 4.4, 0.8)]]);
  m.geo({ mat: 'silver', bone: 'head' }, strand([[-9.8, -5, 5], [-10.6, 6, 5.8], [-7.4, 17, 6.4], [0, 21.4, 7.2], [7.4, 17, 6.4], [10.6, 6, 5.8], [9.8, -5, 5]].map((q) => add(h, ...q)), [0.9, 1.1, 0.9], { sides: 6, n: 26 }));
  m.geo({ mat: 'glow', bone: 'head' }, place(turned([0, 2.4, 1.5, 0.8, 1.8, -0.4, 0, -2.8], 6, { crease: 10 }), { at: add(h, 0, 19.4, 8.8) }));

  // a cape over the shoulders with points front and back, then the long cloak
  m.geo({ mat: 'navy', color: (u, v) => (v > 0.9 ? 'silver' : v > 0.78 ? 'deep' : 'navy'), weights: (u, v, p) => {
    const s = Math.min(1, Math.max(0, (Math.abs(p[0]) - 10) / 14)) * 0.62;
    return { chest: 1 - s, [p[0] > 0 ? 'armL' : 'armR']: s };
  } }, sheet(36, 9, (u, v) => {
    const a = u * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const q = v ** 0.7;
    return [s * (7.4 + 17.6 * q), 105.4 - v * (13 + 9 * c * c) - Math.abs(s) * v * 2, 0.4 + c * (7.4 + 9.4 * q) + Math.sin(a * 8) * 0.7 * v];
  }, 0.9, { closed: true, crease: 50 }));
  m.geo({ mat: 'team', bone: 'chest' }, hoop([0, 104.4, 0.8], 8, 1.7, { rot: [6, 0, 0], s: [1, 1.2, 1] }));
  m.geo({ mat: 'silver', bone: 'chest' }, place(turned([0, 2, 2.4, 1.4, 3.4, 0, 2.4, -1], 6, { crease: 10 }), { at: [0, 101.6, 11], rot: [70, 0, 0] }));
  m.geo({ mat: 'navy', weights: (u, v) => chainWeights('cape', 4, v, 'chest'), color: (u, v) => (v > 0.95 || u < 0.04 || u > 0.96 ? 'silver' : v > 0.86 ? 'deep' : 'navy') },
    sheet(14, 14, (u, v) => {
      const a = (u - 0.5) * (2.7 - v * 0.6);
      return [Math.sin(a) * (15 + v * 13), 101 - v * 90 - (0.5 - Math.abs(u - 0.5)) * v * 8, -3 - Math.cos(a) * (7 + v * 6) - v * 9 + Math.sin(u * 25) * 1.4 * v];
    }, 0.9));
  // skirts of the tunic
  for (const [n, s, w0, w1, len] of [['flap', 1, 1.2, 0.9, 34], ['tail', -1, 2.4, 2.1, 30]]) {
    m.geo({ mat: 'navy', weights: (u, v) => chainWeights(n, 2, v, 'hips'), color: (u, v) => (v > 0.92 || u < 0.08 || u > 0.92 ? 'silver' : s > 0 && Math.abs(u - 0.5) < 0.2 ? 'team' : 'navy') },
      sheet(10, 9, (u, v) => {
        const a = (u - 0.5) * (w0 + (w1 - w0) * v);
        return [Math.sin(a) * (12.8 + v * 7) * s, 62 - v * len - (0.5 - Math.abs(u - 0.5)) * v * 12, Math.cos(a) * (11 + v * 6) * s + Math.sin(u * 14) * v];
      }, 1));
  }
  m.geo({ mat: 'leather', bone: 'legL', sym: true, color: (u, v) => (v > 0.8 ? 'silver' : 'leather') }, blade([[11.8, 62, 2], [14.6, 52, 2], [14.8, 40, 1.6]], [5.4, 5.6, 0.4], 2, { up: [1, 0, 0.1], n: 6 }));

  // quiver
  const [q0, q1] = [[9, 70, -19], [-9, 105, -20]];
  m.geo({ mat: 'strap', bone: 'chest' }, strand([q0, q1], [3.6, 4.6], { sides: 8, n: 2 }));
  m.geo({ mat: 'silver', bone: 'chest' }, strand([seg(q0, q1, 0.93), seg(q0, q1, 1.02)], [5.2, 5.2], { sides: 8, n: 2 }), strand([seg(q0, q1, -0.04), seg(q0, q1, 0.06)], [3, 4.2], { sides: 8, n: 2 }), strand([seg(q0, q1, 0.44), seg(q0, q1, 0.5)], [4.7, 4.8], { sides: 8, n: 2 }));
  for (const [x, z] of [[-1.6, -1], [1.4, -1.4], [0, 1.6], [2, 1.4], [-2, 1.6]]) {
    const p = add(q1, x, 0, z);
    const e = add(p, -6 + x * 0.6, 13, -1 + z * 0.6);
    m.geo({ mat: 'silver', bone: 'chest' }, strand([p, e], [0.5, 0.5], { sides: 4, n: 2 }));
    m.geo({ mat: 'glow', bone: 'chest' }, blade([seg(p, e, 0.45), seg(p, e, 0.8), seg(p, e, 1.08)], [0.6, 1.9, 0.5], 0.5, { up: [0, 0, 1], n: 3 }));
  }

  // the bow, held in the left hand
  const w = m.j('weaponL');
  const at = (y, z) => add(w, 0, y, z);
  m.geo({ mat: 'strap', bone: 'weaponL' }, strand([at(-7, 1), at(7, 1)], [2.2, 2.2], { sides: 8, n: 2 }));
  m.geo({ mat: 'silver', bone: 'weaponL' }, bead(at(0, 4.4), 2.4, 6));
  for (const s of [1, -1]) {
    m.geo({ mat: 'bow', bone: 'weaponL', color: (u, v) => (v > 0.84 ? 'silver' : 'bow') }, strand([at(6 * s, 1), at(18 * s, 6), at(34 * s, 2), at(47 * s, -10), at(56 * s, -11), at(61 * s, -4)], [2.4, 2.9, 2.4, 1.8, 1.3, 0.2], { sides: 7, n: 18, flat: 0.8, up: [1, 0, 0] }));
    m.geo({ mat: 'silver', bone: 'weaponL' }, strand([at(8 * s, 2), at(12 * s, 3.8)], [3.4, 3.4], { sides: 8, n: 2 }), strand([at(33 * s, 2.4), at(36 * s, 0.6)], [3, 2.9], { sides: 8, n: 2 }), blade([at(14 * s, 5), at(22 * s, 13), at(31 * s, 15)], [2.4, 2.6, 0.2], 1.2, { up: [1, 0, 0], n: 5 }));
    m.geo({ mat: 'ice', bone: 'weaponL' }, place(shard(15, 2.1, { sides: 5, seed: 2 }), { at: at(22 * s, 5.4), rot: [s > 0 ? 58 : 122, 0, 0] }), place(shard(11, 1.8, { sides: 5, seed: 4 }), { at: at(30 * s, 3), rot: [s > 0 ? 42 : 138, 0, 0] }));
    m.geo({ mat: 'string', bone: 'weaponL' }, strand([at(52 * s, -11.4), at(0, -11.4)], [0.35, 0.35], { sides: 4, n: 2 }));
  }
  m.geo({ mat: 'silver', bone: 'arrow' }, strand([at(0, -30), at(0, 14)], [0.6, 0.6], { sides: 5, n: 2 }));
  m.geo({ mat: 'glow', bone: 'arrow' }, blade([at(0, 13), at(0, 18), at(0, 27)], [1, 2.6, 0.1], 1.4, { up: [1, 0, 0], n: 3 }), blade([at(0, -31), at(0, -27), at(0, -20)], [2.6, 2.4, 0.3], 0.5, { up: [1, 0, 0], n: 3 }));
  Object.assign(m.info, { stance: 'bow', tip: at(0, 20), tipBone: 'weaponL', arrow: 1, top: 142 });
  return m;
}
