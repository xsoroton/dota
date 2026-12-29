// Luna: the Moon Rider, on the back of a great white cat of the snow. She wears the night in dark plate with a silver edge, her hair is silver
// and flies behind her, a crescent stands above her brow, and in her hand is a moon of her own: one long curved blade that she throws and
// catches again. The cat does the walking. Its bones begin with m, see prowl() in client/gl/figure.js.
import { add, arms, around, band, bead, cuff, face, fists, hoop, legs, seg, torso } from '../anatomy.js';
import { blade, crescent, place, sheet, slab, strand, turned } from '../geo.js';
import { Model, chain, chainWeights, humanoid } from '../model.js';
import { ball, box, cap, ell, half } from '../sdf.js';

const { sin, cos, PI, abs, max, min } = Math;
const rnd = (i) => (((sin(i * 78.2) * 43758.5453) % 1) + 1) % 1;

export default function hopscotch() {
  const m = new Model('hopscotch', { height: 152, dark: 0.82 });
  m.materials({
    skin: ['#d9b49c', { pat: 'skin', rough: 0.5 }], hair: ['#dfe4f6', { pat: 'fur', rough: 0.34 }], shade: ['#a2abd4', { pat: 'fur', rough: 0.4 }], plate: ['#3b2f7c', { pat: 'metal', rough: 0.3, metal: 0.7 }], night: ['#382566', { pat: 'cloth' }], deep: ['#241845', { pat: 'cloth' }], silver: ['#d6def4', { pat: 'metal', rough: 0.18, metal: 0.9 }], gold: ['#f2c75c', { pat: 'metal', rough: 0.22, metal: 0.92 }],
    rim: ['#ffe7a6', { glow: 0.4 }], star: ['#ffe9a0', { glow: 1 }], blade: ['#eef2ff', { pat: 'metal', rough: 0.1, metal: 0.8, glow: 0.22 }], leather: ['#5a3a68', { pat: 'leather' }], white: ['#fbf8ff', {}], eye: ['#8a6cff', { glow: 0.5, rough: 0.1 }], lips: ['#b86478', {}], brow: ['#c8cce4', { pat: 'fur' }], team: ['#ffffff', { pat: 'team' }],
    fur: ['#bcc3dc', { pat: 'fur', rough: 0.55 }], belly: ['#e4e7f4', { pat: 'fur', rough: 0.55 }], spot: ['#6b70a6', { pat: 'fur', rough: 0.55 }], tip: ['#4a4470', { pat: 'fur', rough: 0.55 }], nose: ['#8a5a7a', { rough: 0.3 }], mouth: ['#4a1c34', { rough: 0.5 }], claw: ['#f6f0e0', { pat: 'bone', rough: 0.25 }], glare: ['#8fe8ff', { glow: 0.85, rough: 0.08 }], pupil: ['#141026', { rough: 0.05 }],
  });
  humanoid(m, { hip: 66, torso: 36, neck: 5, shoulder: 12.5, upper: 21, fore: 21, hipW: 7, lean: 6, foot: 30 });
  // she sits astride: thighs forward over the cat's back, shins down along its sides
  const at = (name, p) => { m.bones.find((b) => b.name === name).p = p; };
  for (const [s, k] of [['L', 1], ['R', -1]]) { at(`leg${s}`, [k * 8, 64, 0]); at(`shin${s}`, [k * 19.6, 55, 16]); at(`foot${s}`, [k * 22.4, 33, 9]); }
  // the cat under her: its bones go in front of hers, and her hips ride on its back
  const cat = [['mount', 'root', [0, 42, 0]], ['mchest', 'mount', [0, 44, 18]], ['mneck', 'mchest', [0, 52, 30]], ['mhead', 'mneck', [0, 62, 40]], ['mjaw', 'mhead', [0, 57, 44]]];
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    cat.push([`mfleg${s}`, 'mchest', [k * 10, 40, 21]], [`mfshin${s}`, `mfleg${s}`, [k * 11.6, 22, 23]], [`mffoot${s}`, `mfshin${s}`, [k * 12, 6, 25]]);
    cat.push([`mbleg${s}`, 'mount', [k * 10, 40, -20]], [`mbshin${s}`, `mbleg${s}`, [k * 12.6, 25, -12]], [`mbfoot${s}`, `mbshin${s}`, [k * 12.6, 8, -24]]);
  }
  m.bones.splice(1, 0, ...cat.map(([name, parent, p]) => ({ name, parent, p })));
  m.bones.find((b) => b.name === 'hips').parent = 'mount';
  const tail = [[0, 47, -30], [0, 43, -41], [0, 41, -52], [0, 44, -63], [0, 52, -71]];
  chain(m, 'tail', 'mount', tail);
  const h = m.j('head');
  const chest = m.j('chest');
  chain(m, 'hair', 'head', [[0, 15, -8], [0, 11, -22], [0, -1, -34], [0, -18, -42]].map(([x, y, z]) => add(h, x, y, z)));
  chain(m, 'cape', 'chest', [[0, 11, -8], [0, -2, -15], [0, -13, -25], [0, -21, -37]].map(([x, y, z]) => add(chest, x, y, z)));
  const [A, E, H, S, F] = ['armL', 'foreL', 'handL', 'shinL', 'footL'].map((j) => m.j(j));

  // --- the cat: deep in the chest, high at the shoulders, paws like snow shoes
  m.piece('cat', 1.15, 6200);
  m.part({ mat: 'fur', k: 7, detail: 1 }, [
    ['mount', ell([0, 42, -18], [13.4, 13.6, 16])], ['mount', ell([0, 40, 0], [12.6, 13, 21])], ['mchest', ell([0, 43, 19], [14.2, 16.4, 15])], ['mneck', cap([0, 47, 24], [0, 60, 39], 10.6, 8)],
  ]);
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const j = (n) => m.j(`${n}${s}`);
    const paw = (p) => [ell(add(p, 0, -1.6, 3.4), [6.4, 4.6, 8]), ...[-4, -1.35, 1.35, 4].map((x) => ball(add(p, x, -2.8, 9.4 - abs(x) * 0.5), 2.5))];
    m.part({ mat: 'fur', k: 3.4, detail: 1 }, [
      [`mfleg${s}`, cap(j('mfleg'), j('mfshin'), 8.2, 5.2)], [`mfleg${s}`, ell(add(j('mfleg'), k * -1, -2, -1), [7, 11, 8.6])], [`mfshin${s}`, cap(j('mfshin'), j('mffoot'), 5, 4.2)],
      ...paw(j('mffoot')).map((q) => [`mffoot${s}`, q]),
    ]);
    m.part({ mat: 'fur', k: 3.4, detail: 1 }, [
      [`mbleg${s}`, cap(j('mbleg'), j('mbshin'), 9.4, 5.4)], [`mbleg${s}`, ell(add(j('mbleg'), k * -1.4, -3, 0), [7.6, 13, 11], [24, 0, 0])], [`mbshin${s}`, cap(j('mbshin'), j('mbfoot'), 5.2, 3.8)],
      [`mbfoot${s}`, cap(j('mbfoot'), add(j('mbfoot'), 0, -4.4, 4), 3.8, 4)], ...paw(add(j('mbfoot'), 0, -1.6, 2)).map((q) => [`mbfoot${s}`, q]),
    ]);
    for (const [n, dz] of [['mffoot', 0], ['mbfoot', 2]]) m.geo({ mat: 'claw', bone: `${n}${s}` }, ...[-4, -1.35, 1.35, 4].map((x) => { const p = add(j(n), x, n === 'mbfoot' ? -4.4 : -2.8, 11 + dz - abs(x) * 0.5); return strand([p, add(p, 0, -0.4, 2.4), add(p, 0, -2.2, 3.4)], [1, 0.7, 0.1], { sides: 5, n: 5 }); }));
  }
  // tail as thick as her arm and longer than her
  m.geo({ mat: 'fur', weights: (u, v) => chainWeights('tail', 5, v, 'mount'), color: (u, v) => (v > 0.88 ? 'tip' : v > 0.2 && (v * 9) % 1 < 0.3 ? 'spot' : 'fur') }, strand([tail[0], tail[1], tail[2], tail[3], tail[4], [0, 63, -73], [0, 70, -67]], [6.4, 6.2, 6.4, 6.8, 6.6, 5.2, 0.6], { sides: 12, n: 40, crease: 80 }));
  // white below, rings of night on top
  m.paint('belly', ell([0, 26, 8], [11, 12, 34]), { on: ['fur'] });
  m.paint('belly', ell([0, 40, 34], [8, 15, 10]), { on: ['fur'] });
  for (const [x, y, z, r] of [[13, 50, -22, 4.4], [9, 55, -12, 3.2], [15, 40, -15, 3.6], [13, 46, -5, 2.6], [14, 36, 2, 3], [15, 50, 16, 3.4], [15.6, 39, 20, 2.8], [8, 57, 26, 3], [15, 31, -22, 2.6], [15, 30, 21, 2.2], [13, 19, -13, 2.2], [13, 17, 23, 2]]) {
    m.paint('spot', ell([x, y, z], [r, r, r * 1.2]), { on: ['fur'], sym: true });
    m.paint('fur', ell([x + 1, y, z], [r * 0.4, r * 0.4, r * 0.5]), { on: ['spot'], sym: true });
  }

  // --- its head: round, wide in the cheeks, tufted ears, eyes of cold light
  m.piece('cathead', 0.85, 4200);
  const c = [0, 63, 45];
  m.part({ mat: 'fur', k: 4, detail: 1.3, name: 'catskull' }, [
    ['mhead', ell(c, [10.6, 10, 10])], ['mhead', ell(add(c, 0, -3, 5), [9.4, 6.4, 7])], ['mhead', ell(add(c, 0, -2.6, 8.6), [5.4, 4, 4.2])], ['mhead', ell(add(c, 0, 1.2, 7), [3.4, 2.8, 5.4])],
    ['mhead', ell(add(c, 2.8, -4, 9.2), [3.6, 2.8, 3.2])], ['mhead', ell(add(c, -2.8, -4, 9.2), [3.6, 2.8, 3.2])], ['mneck', cap([0, 56, 34], add(c, 0, -2, -3), 8.4, 7.6)],
  ]);
  m.part({ mat: 'belly', k: 2, detail: 1.3 }, [['mjaw', ell(add(c, 0, -8, 7), [5.6, 3, 7])], ['mjaw', ell(add(c, 0, -7, 2), [6.4, 3.6, 5])]]);
  m.part({ mat: 'mouth', detail: 1.2 }, [['mjaw', ell(add(c, 0, -6.2, 8.6), [4.4, 1.2, 5.4])]]);
  m.paint('belly', ell(add(c, 0, -4.6, 10), [8, 4.4, 7]), { on: ['fur'] });
  m.geo({ mat: 'nose', bone: 'mhead' }, place(turned([0, 0.9, 1.6, 0.7, 1.9, 0, 0.9, -0.8, 0, -0.9], 10, { crease: 60 }), { at: add(c, 0, -1.2, 12.6), rot: [76, 0, 0] }));
  m.geo({ mat: 'claw', bone: 'mhead' }, ...[1, -1].map((s) => strand([add(c, s * 2.5, -4.6, 11), add(c, s * 2.8, -7.8, 11.4), add(c, s * 2.5, -9.8, 10.4)], [1.1, 0.8, 0.1], { sides: 6, n: 6 })));
  for (const s of [1, -1]) {
    const e = add(c, s * 4.9, 1.8, 8.7);
    m.geo({ mat: 'glare', bone: 'mhead' }, place(bead([0, 0, 0], 1, 12), { at: e, rot: [0, s * 24, s * 14], s: [3.1, 2.1, 1.5] }));
    m.geo({ mat: 'pupil', bone: 'mhead' }, place(bead([0, 0, 0], 1, 8), { at: add(e, s * 0.5, 0, 1.35), rot: [0, s * 24, 0], s: [0.65, 1.75, 0.4] }));
    m.geo({ mat: 'tip', bone: 'mhead' }, strand([add(e, s * -2.8, 0.6, 0.8), add(e, 0, 2.6, 0.8), add(e, s * 3.2, 2.2, -0.6), add(e, s * 6, 0.4, -3.4)], [0.5, 1.1, 0.9, 0.2], { sides: 5, n: 10 }));
    // ears with a tuft on top
    const q = add(c, s * 6.6, 7.4, -1);
    m.geo({ mat: 'fur', bone: 'mhead', color: (u, v) => (v > 0.7 ? 'tip' : 'fur') }, blade([q, add(q, s * 2.4, 5.4, -0.6), add(q, s * 4, 10, -2)], [4.8, 3.6, 0.3], 2.2, { up: [s * 0.2, 0, 1], n: 8 }));
    m.geo({ mat: 'nose', bone: 'mhead' }, blade([add(q, s * 0.4, 1, 1.4), add(q, s * 2.4, 5, 0.8), add(q, s * 3.2, 7.4, -0.2)], [2.6, 1.9, 0.2], 0.6, { up: [0, 0, 1], n: 6 }));
    m.geo({ mat: 'tip', bone: 'mhead' }, strand([add(q, s * 4, 9.6, -2), add(q, s * 5.4, 13.4, -3), add(q, s * 6.4, 16, -4.4)], [1, 0.7, 0.1], { sides: 5, n: 6 }));
    // a ruff of long fur on the cheeks, whiskers
    for (let i = 0; i < 5; i++) {
      const p = add(c, s * 8.6, -1.6 - i * 1.8, 3 - i * 0.8);
      m.geo({ mat: i % 2 ? 'belly' : 'fur', bone: 'mhead' }, blade([p, add(p, s * 5, -2 - i * 0.7, -2.6), add(p, s * (7.4 - i * 0.4), -5.4 - i * 1.6, -5.4)], [2.6, 2.4, 0.2], 1.2, { up: [0, 0, 1], n: 6 }));
    }
    for (const [dy, dz] of [[0.6, 0], [-1, -0.6], [-2.6, -1.4]]) m.geo({ mat: 'white', bone: 'mhead' }, strand([add(c, s * 4.2, -3.4 + dy * 0.5, 11.6), add(c, s * 11, -3.6 + dy, 10.8 + dz), add(c, s * 16, -5.4 + dy * 1.6, 8 + dz)], [0.22, 0.2, 0.05], { sides: 3, n: 8 }));
  }
  // a crescent of silver on its brow, on a band of leather
  m.geo({ mat: 'silver', bone: 'mhead' }, place(slab(crescent(4.6, 4, 2.2, 14), 1, { edge: 0.6 }), { at: add(c, 0, 7.8, 8.2), rot: [-38, 0, 0] }));
  m.geo({ mat: 'leather', bone: 'mhead' }, place(hoop([0, 0, 0], 10.4, 0.9, { segs: 28 }), { at: add(c, 0, 4.6, 0.6), rot: [-30, 0, 0] }));

  // --- saddle, cloth and harness
  const back = (a, z, lift) => { const y = 41 + (z > 8 ? (z - 8) * 0.2 : 0); const r = 13.8 + (z > 8 ? (z - 8) * 0.06 : 0) + lift; return [sin(a) * r, y + cos(a) * (r + 0.4), z]; };
  m.geo({ mat: 'night', weights: () => ({ mount: 1 }), color: (u, v) => (u < 0.07 || u > 0.93 || v < 0.08 || v > 0.92 ? 'silver' : 'night') }, sheet(22, 12, (u, v) => back((u - 0.5) * 3.5, -16 + v * 30, 1), 1.2));
  m.geo({ mat: 'team', bone: 'mount', sym: true, color: (u, v) => (u > 0.84 || v < 0.1 || v > 0.9 ? 'gold' : 'team') }, sheet(9, 9, (u, v) => back(1.2 + u * 1.15 + sin(v * PI) * u * 0.1, -12 + v * 22 + (v - 0.5) * u * 4, 2.2 + sin(u * PI * 0.5) * 0.8), 0.9));
  m.geo({ mat: 'leather', bone: 'mount' }, place(turned([0, 2, 8, 1.8, 10, 0, 8, -1.4, 0, -1.4], 20, { crease: 60 }), { at: [0, 56.6, -1], s: [0.95, 1, 1.15] }), strand([[-9, 57, -12], [-5, 62, -14], [0, 63.4, -14.6], [5, 62, -14], [9, 57, -12]], [1.7, 1.9, 2, 1.9, 1.7], { sides: 7, n: 16 }));
  m.geo({ mat: 'leather', bone: 'mchest' }, strand([[0, 57, 14], [11, 52, 24], [13.4, 41, 31], [7, 32, 34.4], [0, 30, 35], [-7, 32, 34.4], [-13.4, 41, 31], [-11, 52, 24], [0, 57, 14]], [1.4, 1.4], { sides: 6, flat: 0.55, up: [0, 1, 0.4], n: 44 }));
  m.geo({ mat: 'silver', bone: 'mchest' }, place(slab(crescent(7, 6.2, 3.4, 16), 1.2, { edge: 0.9 }), { at: [0, 32, 36.6], rot: [6, 0, 180] }));
  m.geo({ mat: 'star', bone: 'mchest' }, bead([0, 33, 36.8], 1.9, 9));
  // reins from the corners of its mouth to the front of the saddle
  for (const s of [1, -1]) m.geo({ mat: 'leather', weights: (u, v, p) => { const k = Math.min(1, Math.max(0, (p[2] - 8) / 40)); return { mhead: k, mount: 1 - k }; } }, strand([add(c, s * 6, -5, 9), [s * 13, 60, 35], [s * 10, 62, 20], [s * 3, 63, 9]], [0.6, 0.6], { sides: 4, n: 18 }));

  // --- the rider
  m.piece('body', 0.9, 4400);
  torso(m, { mat: 'plate', chest: [11.8, 12, 9.2], waist: [7.8, 10, 7.2], hips: [10.8, 8.6, 9], neck: 4.2, pecs: 4 });
  arms(m, { mat: 'skin', r: [5.2, 4.4, 3.7, 4.1, 2.9] });
  fists(m, { mat: 'leather', s: 0.74 });
  legs(m, { mat: 'deep', r: [6.8, 6, 4.6, 4.6, 3.2] });
  // high boots of plate on the cat's flanks
  m.part({ mat: 'plate', sym: true, k: 2 }, [['shinL', cap(seg(S, F, 0.16), F, 5, 3.9)], ['footL', cap(add(F, 0, 0, -0.6), add(F, 0.6, -4.4, 7), 4, 2.8)], ['footL', ball(F, 4.4)]]);
  m.geo({ mat: 'silver', bone: 'shinL', sym: true }, cuff(S, F, 0.16, 5.3, 1.2, 0.8, 16), cuff(S, F, 0.88, 4.4, 0.8, 0.7, 14));
  m.geo({ mat: 'silver', bone: 'shinL', sym: true }, place(slab(crescent(4.4, 3.8, 2.2, 12), 1, { edge: 0.8 }), { at: add(S, 1.4, 0.4, 5), rot: [-20, 16, 180] }));
  // an open collar, a moon on the breastplate
  m.over('torso', 'skin', 0.4, half(box(add(chest, 0, 20, 3), [9, 6, 12], 3), add(chest, 0, 17, 0), [0, -1, 0.3]));
  for (const s of [1, -1]) m.geo({ mat: 'silver', bone: 'chest' }, strand([add(chest, s * 10.6, 16, 1), add(chest, s * 6, 10, 9.4), add(chest, 0, 5.6, 11.4)], [0.9, 1], { sides: 6, n: 8 }));
  m.geo({ mat: 'rim', bone: 'chest' }, place(slab(crescent(4.2, 3.6, 2, 12), 0.8, { edge: 0.5 }), { at: add(chest, 0, 5, 12.2) }));
  m.geo({ mat: 'silver', bone: 'spine' }, place(turned([8.4, 1.6, 9.2, 0, 8.4, -1.6], 22), { at: add(m.j('spine'), 0, 3, 0.4), s: [1, 1, 0.85] }));
  m.geo({ mat: 'gold', bone: 'hips' }, hoop(add(m.j('hips'), 0, 5.4, 0.2), 10, 1.1, { s: [1, 1, 0.86] }));
  m.geo({ mat: 'team', bone: 'hips' }, place(turned([9.2, 2.4, 10.4, 1.6, 10.6, -1.4, 9.8, -2.2], 24), { at: add(m.j('hips'), 0, 8.4, 0.2), s: [1, 1, 0.86] }));
  // bracers and arm rings
  m.part({ mat: 'plate', sym: true }, [['foreL', band(E, H, 0.34, 0.92, 4.7, 4.2, 1)]]);
  m.geo({ mat: 'silver', bone: 'foreL', sym: true }, cuff(E, H, 0.34, 4.8, 0.8, 0.7, 14), cuff(E, H, 0.92, 4.4, 0.8, 0.7, 14));
  m.geo({ mat: 'gold', bone: 'armL', sym: true }, cuff(A, E, 0.56, 5, 1.1, 0.7, 14));
  // pauldrons: a dome of plate with a crescent standing on each
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const p = add(m.j(`arm${s}`), k * 2, 2.6, 0);
    m.geo({ mat: 'plate', bone: `pad${s}`, color: (u, v) => (v > 0.8 ? 'silver' : 'plate') }, place(turned([0, 6, 4.6, 5.2, 7.4, 2.4, 8.2, -1.4, 7.4, -2.2], 18, { crease: 50 }), { at: p, rot: [0, 0, k * -24] }));
    m.geo({ mat: 'silver', bone: `pad${s}` }, place(slab(crescent(8.8, 7.6, 4.2, 16), 1.4, { edge: 1.1 }), { at: add(p, k * 2.4, 7.6, -0.6), rot: [0, k * -18, k * -26] }));
    m.geo({ mat: 'star', bone: `pad${s}` }, bead(add(p, k * 3.6, 4.6, 3.6), 1.6, 8));
  }
  // a short cloak of the night that flies out behind her
  m.geo({ mat: 'night', weights: (u, v) => chainWeights('cape', 4, v, 'chest'), color: (u, v) => (v > 0.93 || u < 0.03 || u > 0.97 ? 'gold' : v > 0.74 ? 'deep' : 'night') }, sheet(22, 12, (u, v) => {
    const a = (u - 0.5) * (2.1 + v * 0.3);
    const hem = v > 0.99 ? abs(sin(u * PI * 5)) * 5 : 0;
    return add(chest, sin(a) * (10.6 + v * 11), 13 - v * 34 + hem + abs(u - 0.5) * v * 6, -1 - cos(a) * (8 + v * 3) - v * 29 + sin(u * 22) * 1.4 * v);
  }, 0.9));
  for (let i = 0; i < 18; i++) { const u = 0.1 + rnd(i) * 0.8; const v = 0.3 + rnd(i + 20) * 0.5; const a = (u - 0.5) * (2.1 + v * 0.3); m.geo({ mat: 'star', weights: () => chainWeights('cape', 4, v, 'chest') }, bead(add(chest, sin(a) * (11.3 + v * 11), 13 - v * 34 + abs(u - 0.5) * v * 6, -1.4 - cos(a) * (8.8 + v * 3) - v * 29 + sin(u * 22) * 1.4 * v), 0.45 + rnd(i + 40) * 0.4, 5)); }

  // --- the head
  m.piece('head', 0.7, 3400);
  face(m, { skin: 'skin', lips: 'lips', brow: 'brow', jaw: 0.86, nose: 0.8, s: 0.96 });
  m.part({ mat: 'hair', k: 3, detail: 1.2 }, [['head', half(ell(add(h, 0, 9.6, -1.4), [9.4, 10.8, 10.4]), add(h, 0, 11, 3.4), [0, -0.5, 1])], ['head', ell(add(h, 7.4, 4, 0.6), [2, 7, 4])], ['head', ell(add(h, -7.4, 4, 0.6), [2, 7, 4])]]);
  for (const s of [1, -1]) m.geo({ mat: 'hair', bone: 'head', color: (u, v) => (v > 0.8 ? 'shade' : 'hair') }, blade([add(h, s * 1, 19.6, 4), add(h, s * 6, 17, 9), add(h, s * 8.8, 9, 7.4), add(h, s * 9, 1, 5)], [2, 3.4, 2.8, 0.3], 1.6, { up: [s, 0.4, 1], n: 8 }), blade([add(h, s * 8, 10, 2), add(h, s * 10, 0, 4), add(h, s * 9, -11, 5), add(h, s * 11, -19, 3)], [2, 2.8, 2.2, 0.2], 1.4, { up: [s, 0, 0.6], n: 8 }));
  const knot = [[0, 13, -9], [0, 13, -21], [0, 4, -33], [0, -11, -41], [0, -29, -48]].map(([x, y, z]) => add(h, x, y, z));
  m.geo({ mat: 'gold', bone: 'head' }, place(turned([3.6, 2.4, 5, 1.6, 5, -1.6, 3.6, -2.4], 14), { at: add(h, 0, 13.4, -11), rot: [84, 0, 0] }));
  for (const [x, y, w, color] of [[0, 0, 5.6, 'hair'], [4, -1.5, 4.4, 'hair'], [-4, -1.5, 4.4, 'hair'], [2, 3, 4.2, 'shade'], [-2.4, 3, 4.2, 'shade'], [0, -4, 4.2, 'shade']]) m.geo({ mat: color, weights: (u, v) => chainWeights('hair', 4, v, 'head') }, blade(knot.map((p, i) => add(p, x * min(1, i * 0.6) * (i === 4 ? 1.7 : 1.1), y * min(1, i * 0.5), 0)), [w * 0.5, w, w * 1.1, w * 0.8, 0.3], w * 0.6, { up: [0, 1, 0.2], n: 18 }));
  // the headdress: a crescent that stands above her brow like two horns
  m.geo({ mat: 'silver', bone: 'head' }, place(hoop([0, 0, 0], 9.9, 0.8, { segs: 24 }), { at: add(h, 0, 13.6, -0.6), rot: [-10, 0, 0] }));
  m.geo({ mat: 'rim', bone: 'head' }, place(slab(crescent(12.6, 11.2, 6.2, 20), 1.1, { edge: 0.9 }), { at: add(h, 0, 25.6, 6), rot: [-8, 0, 0] }));
  m.geo({ mat: 'star', bone: 'head' }, bead(add(h, 0, 15, 9.8), 1.7, 8), bead(add(h, 0, 26.6, 5.8), 2, 9));

  // --- her moon: one long curved blade with a smaller one turned against it, gripped in the middle
  const w = m.j('weaponR');
  const g = (y, z) => add(w, 0, y, z);
  const flat = (shape, y, z, spin = 90) => place(place(shape, { rot: [0, 0, spin] }), { at: g(y, z), rot: [0, -90, 0] });
  m.geo({ mat: 'blade', bone: 'weaponR', color: (u) => (u < 0.5 ? 'rim' : 'blade') }, flat(slab(crescent(27, 23.4, 13, 28), 1.4, { edge: 2.6 }), 0, 9));
  m.geo({ mat: 'silver', bone: 'weaponR' }, flat(slab(crescent(11, 9.6, 5.6, 16), 1.6, { edge: 1.4 }), 0, -7, -90));
  m.geo({ mat: 'leather', bone: 'weaponR' }, strand([g(-11, 0), g(11, 0)], [1.6, 1.6], { sides: 7, n: 2, up: [0, 0, 1] }));
  m.geo({ mat: 'gold', bone: 'weaponR' }, bead(g(-12.4, 0.4), 2.2, 8), bead(g(12.4, 0.4), 2.2, 8), bead(g(0, 6), 2.6, 9));

  Object.assign(m.info, { stance: 'moon', mount: 1, tip: add(w, 0, 0, 30), top: 146, show: 0.9, light: [255, 226, 150], lightY: 30, wide: 46 });
  return m;
}
