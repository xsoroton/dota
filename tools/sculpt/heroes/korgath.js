// Axe: fresh out of prison and thirsty. A worn ushanka with its flaps out, a black eye, a grin with a tooth missing, a faded black
// quilted jacket with his number still on it and a bottle in the pocket, felt boots, and an axe in each hand.
import { add, arms, bead, boots, cuff, face, fists, hoop, legs, seg, skirt, torso, touch } from '../anatomy.js';
import { blade, block, place, slab, strand, turned } from '../geo.js';
import { Model, chain, humanoid } from '../model.js';
import { noise3 } from '../noise.js';
import { box, cap, ell, euler, half, rotate, tube } from '../sdf.js';

const { sin, cos, abs, atan2, hypot, max, min, PI } = Math;

export default function korgath() {
  const m = new Model('korgath', { height: 150, dark: 0.72 });
  m.materials({
    skin: ['#d0a28b', { pat: 'skin', rough: 0.6 }],
    lips: ['#9a6556', { pat: 'skin', rough: 0.5 }], gum: ['#7d3a39', { rough: 0.35 }], brow: ['#40332a', { pat: 'fur' }], stubble: ['#6b5a4f', { pat: 'skin' }], white: ['#e6dccb', {}], eye: ['#2a2f3a', { rough: 0.12 }], mouth: ['#2c0f0e', {}], tooth: ['#cdb984', { rough: 0.35 }],
    quilt: ['#5b5b59', { pat: 'cloth', rough: 0.95 }], seam: ['#28292b', { pat: 'cloth' }], collar: ['#3b3b3d', { pat: 'cloth' }], patch: ['#5d5a54', { pat: 'cloth' }], wool: ['#8b867a', { pat: 'fur' }], tag: ['#a39d8d', { pat: 'cloth' }], ink: ['#26282c', {}], shirt: ['#8d887c', { pat: 'cloth' }], pants: ['#323336', { pat: 'cloth' }],
    felt: ['#57524c', { pat: 'fur', rough: 0.9 }], sole: ['#211e1c', { pat: 'leather' }], rope: ['#7d7058', { pat: 'cloth' }],
    fur: ['#5a4f46', { pat: 'fur', rough: 0.95 }], crown: ['#3d3e41', { pat: 'cloth', rough: 0.95 }], brass: ['#8f7a4c', { pat: 'metal', rough: 0.4, metal: 0.8 }], red: ['#7c3530', { rough: 0.6 }],
    iron: ['#737c88', { pat: 'metal', rough: 0.4, metal: 0.85 }], edge: ['#e2e8ee', { pat: 'metal', rough: 0.2, metal: 0.9 }], wood: ['#8a5a2e', { pat: 'wood', rough: 0.5 }], tape: ['#2c2a2a', { pat: 'leather' }],
    glass: ['#4d7a5c', { rough: 0.08, metal: 0.35, glow: 0.08 }], label: ['#c9c0a6', { pat: 'cloth' }],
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
  // the hat sits askew: everything on it is turned around the middle of the head
  const hub = p(0, 12, -1);
  const askew = euler([-5, 5, -7]);
  const back = [0, 3, 6, 1, 4, 7, 2, 5, 8].map((i) => askew[i]);
  const on = (q) => add(rotate(askew, add(q, -hub[0], -hub[1], -hub[2])), ...hub);
  const hat = (g) => ({ f: (x, y, z) => g.f(...add(rotate(back, [x - hub[0], y - hub[1], z - hub[2]]), ...hub)), c: on(g.c), r: g.r });
  const EAR = { L: [[10, 13.4, -1], [12.6, 8.4, -0.6], [13.4, 3, 0]], R: [[-10, 13.6, 0], [-15.6, 15.6, 1], [-21, 12.8, 2]] };
  for (const side of ['L', 'R']) chain(m, `ear${side}`, 'head', EAR[side].slice(0, 2).map((q) => on(p(...q))));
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
  // cuffs of the sleeves
  m.geo({ mat: 'seam', bone: 'foreL', sym: true }, cuff(E, H, 0.84, 6.8, 2.6, 1.2, 18));
  // five dots between thumb and finger: a man between four walls
  for (const [y, z] of [[0, 0], [1.3, 1.3], [1.3, -1.3], [-1.3, 1.3], [-1.3, -1.3]]) for (const x of [1, -1]) {
    const [hx, hy, hz] = m.j(x > 0 ? 'handL' : 'handR');
    m.geo({ mat: 'ink', bone: x > 0 ? 'handL' : 'handR' }, bead(touch(m, [hx + x * 20, hy + y - 3, hz + z], [hx, hy + y - 3, hz + z], -0.1), 0.42, 6));
  }
  // the quilting: padded ribs side by side, around the body and down the sleeves
  const pad = (bone, rows, sym) => rows.forEach((row, i) => {
    const next = rows[(i + 1) % rows.length];
    const wide = row.pts.map((q, k) => max(1.2, min(2.7, 0.56 * hypot(...[0, 1, 2].map((n) => q[n] - next.pts[k][n])))));
    m.geo({ mat: 'quilt', sym, ...bone }, strand(row.pts, wide, { sides: 6, flat: 0.62, up: row.out, n: 9, crease: 80 }));
  });
  const ribs = [];
  for (let i = 0; i < 30; i++) {
    const a = ((i + 0.5) / 30) * 2 * PI;
    const out = [sin(a) * 1.25, 0, cos(a)];
    const top = cos(a) > 0.9 ? 88 : cos(a) > 0.45 ? 94 : abs(sin(a)) > 0.75 ? 79 : 97;
    const far = abs(sin(a)) > 0.75 ? 17.4 : 21; // not into the arms
    ribs.push({ out, pts: [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => [0, 65 + (top - 65) * t, 1]).map((c) => touch(m, add(c, out[0] * far, 0, out[2] * 24), c, -0.3)) });
  }
  pad({ weights: (u, v, q) => { const t = min(1, max(0, (q[1] - 71) / 14)); return { spine: 1 - t, chest: t }; } }, ribs, false);
  for (const [a, b, bone, from, to] of [[A, E, 'armL', -0.28, 0.97], [E, H, 'foreL', 0.03, 0.78]]) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = hypot(...d);
    const u = [d[1] / l, -d[0] / l, 0].map((q, i, w) => q / hypot(...w));
    const v = [(d[1] * u[2] - d[2] * u[1]) / l, (d[2] * u[0] - d[0] * u[2]) / l, (d[0] * u[1] - d[1] * u[0]) / l];
    const n = bone === 'armL' ? 14 : 12;
    const rows = Array.from({ length: n }, (_, i) => {
      const out = [0, 1, 2].map((k) => u[k] * cos((i / n) * 2 * PI) + v[k] * sin((i / n) * 2 * PI));
      return { out, pts: [0, 0.12, 0.25, 0.5, 0.75, 1].map((t) => seg(a, b, from + (to - from) * t)).map((c) => touch(m, add(c, out[0] * 16, out[1] * 16, out[2] * 16), c, -0.3)) };
    });
    // under the arm the way in from outside would start inside the body
    pad({ bone }, bone === 'armL' ? rows.map((r) => (r.out[0] < -0.45 ? { ...r, pts: r.pts.map((q, k) => add(seg(a, b, 0.2 + (to - 0.2) * (k / 5)), r.out[0] * 7.4, r.out[1] * 7.4, r.out[2] * 7.4)) } : r)) : rows, true);
  }
  // the front, buttoned wrong
  const front = [64, 71, 78, 85, 90].map((y, i) => touch(m, [i * 0.25 - 0.4, y, 60], [i * 0.25 - 0.4, y, 0], 0.4));
  m.geo({ mat: 'seam', weights: (u, v) => (v < 0.34 ? { spine: 1 } : { chest: 1 }) }, strand(front, [1.1, 1.1], { sides: 5, n: 12 }));
  for (const [i, x] of [[0, 3], [1, 2.4], [3, -2.2]]) m.geo({ mat: 'tape', bone: i < 2 ? 'spine' : 'chest' }, bead(add(front[i], x, i, 1), 1.9, 10));
  // the collar of the jacket, turned down
  for (const x of [1, -1]) m.geo({ mat: 'collar', bone: 'chest' }, blade([[x * 3, 101.5, 13.4], [x * 9.6, 103, 9.6], [x * 12.6, 103.4, 2], [x * 9, 104, -6], [0, 104.6, -8.4]], [2, 4.2, 4.6, 4.4, 4], 2.2, { up: [x * 0.4, 1, 0.5], n: 14 }));
  // his number is still on the chest: Щ-854
  const plate = touch(m, [10.6, 85, 60], [10.6, 85, 0], 1.7);
  const sewn = { at: plate, rot: [-12, 26, -4], s: 1.12 };
  m.geo({ mat: 'tag', bone: 'chest' }, place(block([6, 2.7, 0.5], 0.3), sewn));
  const signs = [[0, 2, 0, 0, 2, 0, 2.2, -0.5], [1, 2, 1, 0], [2, 2, 2, 0], [2.8, 1, 3.5, 1], [4.3, 0, 5.5, 0, 5.5, 2, 4.3, 2, 4.3, 0], [4.3, 1.05, 5.5, 1.05], [7.6, 2, 6.4, 2, 6.4, 1.1, 7.6, 1.1, 7.6, 0, 6.4, 0], [8.5, 2, 8.5, 0.9, 9.7, 0.9], [9.7, 2, 9.7, 0]];
  for (const g of signs) for (let i = 0; i + 3 < g.length; i += 2) {
    const [a, b] = [[g[i], g[i + 1]], [g[i + 2], g[i + 3]]].map(([x, y]) => [x - 4.85, (y - 1) * 1.5, 0.6]);
    m.geo({ mat: 'ink', bone: 'chest' }, place(strand([a, b], [0.42, 0.42], { sides: 4, n: 2 }), sewn));
  }
  // a tear at the shoulder with the wadding coming out, a patch on the belly and one on the knee
  const torn = touch(m, [-14, 86, 60], [-14, 86, 0], 1.2);
  for (const [x, y, r] of [[-1.2, 1.4, 1], [0, 0, 1.4], [0.8, -1.7, 1.1], [-0.4, -2.6, 0.7]]) m.geo({ mat: 'wool', bone: 'chest' }, bead(add(torn, x, y, 0), r, 7));
  m.geo({ mat: 'patch', bone: 'spine' }, place(block([4.2, 3.8, 0.6], 0.4), { at: touch(m, [-10.5, 73, 60], [-10.5, 73, 0], 1.6), rot: [0, -30, 12] }));
  m.geo({ mat: 'patch', bone: 'shinL' }, place(block([3.8, 3.8, 0.6], 0.4), { at: add(S, 0.6, -1, 7.6), rot: [0, 4, -14] }));

  // the skirt of the jacket, tied with a rope
  m.piece('skirt', 1, 1400);
  skirt(m, { mat: 'quilt', trim: 'seam', top: 66, bottom: 44, r0: [17.6, 13.6], r1: [20.6, 17], folds: 6, amp: 0.8, hem: 0.86, open: 0.035, stiff: 0.85 });
  m.geo({ mat: 'rope', bone: 'hips' }, hoop([0, 64.6, 0.6], 17, 1.5, { s: [1.06, 1, 0.84] }), hoop([0, 62.6, 0.6], 17.2, 1.2, { s: [1.06, 1, 0.84], rot: [3, 0, -3] }));
  m.geo({ mat: 'rope', bone: 'hips' }, bead([-4, 63.5, 15], 2.6), strand([[-4, 63, 15.4], [-5.6, 56, 17.4], [-5, 50, 17.8]], [1, 1.3], { sides: 5, n: 8 }), strand([[-4, 63, 15.4], [-8, 57, 16.8], [-10, 53, 17]], [1, 1.2], { sides: 5, n: 8 }));
  // the pocket on the skirt, with a flap
  m.geo({ mat: 'seam', bone: 'hips' }, place(block([6, 1.4, 1.2], 0.6), { at: [12.6, 58.6, 14.6], rot: [-6, 34, 0] }));
  m.geo({ mat: 'quilt', bone: 'hips' }, place(block([5.6, 6, 1.6], 0.8), { at: [12.6, 52.4, 14.8], rot: [-10, 34, 0] }));

  // --- the head: a hollow grey face, stubble, a drinker's nose
  m.piece('head', 0.6, 6000);
  face(m, { skin: 'skin', eye: 'eye', white: 'white', s, jaw: 1.14, nose: 1.1 });
  // colour that runs softly into the skin: hollow cheeks, a red nose, stubble, and a shiner a few days old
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
    for (const x of [-1, 1]) wash('#8d6354', 0.42 * blot(q, p(x * 6, 1, 6), [2.6, 2.6, 4], 0.9));
    wash('#b0574a', 0.7 * blot(q, p(0, 3.8, 11), [2.4, 2.2, 3], 0.7));
    wash('#75565a', 0.65 * blot(q, p(-3.2, 4.9, 8.6), [2.4, 1.1, 3], 0.9)); // the bag under the good eye
    wash('#5d5049', (0.5 + grain * 0.6) * blot(q, p(0, -1, 7), [9, 5, 8.4], 0.5));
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
  lip([2.1, 2.25], [0.3, 0.5, 0.45, 0.5, 0.3]);
  lip([-1.4, -1.85], [0.3, 0.62, 0.75, 0.62, 0.3]);
  m.geo({ mat: 'gum', bone: 'head' }, strand([p(-3, 1.9, 9.6), p(0, 1.95, along(0) - 0.1), p(3, 1.9, 9.6)], [0.6, 0.6], { sides: 5, n: 10 }), strand([p(-2.5, -1.3, 9.7), p(0, -1.75, along(0) - 0.2), p(2.5, -1.3, 9.7)], [0.55, 0.55], { sides: 5, n: 10 }));
  // the head was shaved not long ago
  m.part({ mat: 'stubble', k: 1.5 }, [['head', half(ell(p(0, 8, -2), [8.9, 8, 9]), p(0, 8, 0), [0, 0.2, 1])]]);

  // --- the ushanka: a low cloth crown, crushed on one side, and fur that goes around the head: turned up in front, down at the back
  m.piece('hat', 0.62, 5600);
  const shag = (x, y, z) => (noise3(x / 1.5, y / 3.4, z / 1.5, 3) - 0.5) * 1.5 + (noise3(x / 4, y / 5, z / 4, 9) - 0.5) * 1.3;
  /** Fur around the head: mid and wide in degrees from the front, between two heights. lean: how far its upper edge stands off. */
  const wrap = (mid, wide, y0, y1, thick, lean) => {
    const [cx, cy, cz] = p(0, (y0 + y1) / 2, -1);
    const [rx, rz] = [9.7 * s, 10.6 * s];
    const [a0, half0, high] = [(mid * PI) / 180, ((wide * PI) / 180) * 10.2 * s, ((y1 - y0) / 2) * s];
    const round = thick * 0.95;
    return hat({ c: [cx, cy, cz], r: 24 * s, f: (px, py, pz) => {
      const [x, y, z] = [px - cx, py - cy, pz - cz];
      const rho = hypot(x / rx, z / rz) || 1e-6;
      let a = atan2(x / rx, z / rz) - a0;
      if (a > PI) a -= 2 * PI; else if (a < -PI) a += 2 * PI;
      const w = hypot(x, z) * (1 - 1 / rho) - thick * 0.6 - (y + high) * lean;
      const [qx, qy, qz] = [abs(a) * 10.2 * s - half0 + round, abs(y) - high + round, abs(w) - thick + round];
      return (hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - round - shag(px, py, pz)) * 0.8;
    } });
  };
  /** Cloth that has been slept on. */
  const worn = (g, k) => ({ ...g, r: g.r + k, f: (x, y, z) => (g.f(x, y, z) - (noise3(x / 5, y / 3.2, z / 5, 13) - 0.5) * k) * 0.85 });
  m.part({ mat: 'crown', k: 3.4, detail: 1.1 }, [['head', worn(hat(ell(p(0.4, 13.2, -1), [10 * s, 7.6 * s, 10.6 * s])), 1.4)], ['head', worn(hat(box(p(-0.6, 18, -1.6), [7.6 * s, 3.6 * s, 8.4 * s], 3.2 * s, [4, 0, 5])), 1.9)]]);
  m.part({ mat: 'fur', k: 0.8, detail: 1.7 }, [['head', wrap(0, 60, 10.6, 18.8, 1.7 * s, 0.1)]]);
  m.part({ mat: 'fur', k: 0.8, detail: 1.2 }, [['head', wrap(180, 78, 5.4, 13, 1.4 * s, -0.04)]]);
  // the flaps: cloth outside, fur inside; one hangs, the other stands out like a broken wing
  for (const [side, x] of [['L', 1], ['R', -1]]) {
    const q = EAR[side];
    const bone = `ear${side}1`;
    const [furry, cloth] = [[], []];
    for (let i = 0; i < 2; i++) {
      const [a, b] = [q[i], q[i + 1]];
      const c = seg(a, b, 0.5);
      const l = hypot(b[0] - a[0], b[1] - a[1]);
      const tilt = (atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / PI;
      const rot = [0, x > 0 ? -14 : 48, tilt];
      const off = rotate(euler(rot), [x, 0, 0]); // away from the head
      const size = [1.3 * s, (l / 2 + 1.5) * s, [5.6, 4.9][i] * s];
      const g = box(p(...c), size, 1.2 * s, rot);
      furry.push([bone, hat({ ...g, r: g.r + 2, f: (u, v, w) => (g.f(u, v, w) - shag(u, v, w)) * 0.8 })]);
      cloth.push([bone, worn(hat(box(p(...add(c, ...off.map((v) => v * 1.3))), [1.1 * s, (l / 2 + 0.8) * s, [4.8, 4][i] * s], 1.05 * s, rot)), 1.6)]);
    }
    m.part({ mat: 'fur', k: 2.4, detail: 1.4 }, furry);
    m.part({ mat: 'crown', k: 1.6 }, cloth);
    const end = on(p(...q[2]));
    m.geo({ mat: 'rope', bone }, strand([add(end, x * 0.4, -1, 0), add(end, x * 1.4, -7, 1.4), add(end, x * 0.8, -13, 1)], [0.5, 0.5], { sides: 5, n: 8 }), bead(add(end, x * 0.8, -13.4, 1), 1, 7));
  }
  // the seams of the crown, crossing on top
  for (const w of [0, 60, 120]) {
    const pts = Array.from({ length: 11 }, (_, i) => {
      const t = ((i - 5) / 5) * 1.15;
      const d = [sin(t) * sin((w * PI) / 180) * 40, cos(t) * 40, sin(t) * cos((w * PI) / 180) * 40];
      return touch(m, on(add(p(0, 12, -1), ...d)), on(p(0, 12, -1)), 0.05);
    });
    m.geo({ mat: 'seam', bone: 'head' }, strand(pts, [0.32, 0.32], { sides: 4, n: 26 }));
  }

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
