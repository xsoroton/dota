// Riki: a gopnik. A black tracksuit with three white stripes, a flat black cap, pointed shoes over white socks, a gold tooth, a bottle of
// beer in one hand and a finka with a stacked handle in the other. When nothing happens he sits on his cardboard and cracks sunflower seeds.
import { add, arms, bead, cuff, face, fists, hoop, legs, seg, torso, touch } from '../anatomy.js';
import { block, place, slab, strand, turned } from '../geo.js';
import { Model, humanoid } from '../model.js';
import { noise3 } from '../noise.js';
import { box, cap, cyl, ell, half, tube } from '../sdf.js';

const { sin, cos, min, max, hypot, PI } = Math;

export default function zilk() {
  const m = new Model('zilk', { height: 140, dark: 0.76 });
  m.materials({
    skin: ['#d3a084', { pat: 'skin', rough: 0.6 }], lips: ['#a0695a', { pat: 'skin', rough: 0.5 }], brow: ['#3a2a20', { pat: 'fur' }], hair: ['#43332a', { pat: 'fur', rough: 0.9 }], white: ['#e6dccb', {}], eye: ['#38465a', { rough: 0.12 }], mouth: ['#2c0f0e', {}], tooth: ['#d5c492', { rough: 0.35 }], gold: ['#e8b53a', { pat: 'metal', rough: 0.22, metal: 0.95, glow: 0.08 }],
    suit: ['#1d1f26', { pat: 'cloth', rough: 0.62 }], cuff: ['#0f1014', { pat: 'cloth', rough: 0.8 }], stripe: ['#f2f2ee', { pat: 'cloth', rough: 0.7 }], zip: ['#aab0b8', { pat: 'metal', rough: 0.3, metal: 0.9 }], team: ['#ffffff', { pat: 'team' }],
    sock: ['#e9e7df', { pat: 'cloth', rough: 0.9 }], shoe: ['#17110f', { pat: 'leather', rough: 0.22 }], sole: ['#0d0a09', { pat: 'leather' }], cap: ['#141519', { pat: 'cloth', rough: 0.95 }], seam: ['#2c2e36', { pat: 'cloth' }],
    glass: ['#6e3d10', { rough: 0.07, metal: 0.4, glow: 0.1 }], label: ['#d9c98e', { pat: 'cloth' }], red: ['#a6261f', { rough: 0.4 }], crownCap: ['#c9ccd2', { pat: 'metal', rough: 0.3, metal: 0.9 }],
    steel: ['#9aa4b4', { pat: 'metal', rough: 0.22, metal: 0.94 }], edge: ['#f0fbff', { pat: 'metal', rough: 0.08, metal: 0.95 }], brass: ['#c99c45', { pat: 'metal', rough: 0.3, metal: 0.9 }], blue: ['#2a62c8', { rough: 0.12, glow: 0.12 }], amber: ['#e39a1e', { rough: 0.12, glow: 0.12 }], black: ['#141212', { rough: 0.2 }],
    card: ['#bb9258', { pat: 'cloth', rough: 0.95 }], cardEdge: ['#7d5c36', { pat: 'cloth', rough: 0.95 }], tape: ['#c2a064', { rough: 0.3 }], print: ['#43301f', {}], paper: ['#dcd3bd', { pat: 'cloth' }], seed: ['#1b1918', { rough: 0.3 }], husk: ['#b9b0a0', { rough: 0.6 }],
  });
  humanoid(m, { hip: 58, torso: 44, neck: 4, shoulder: 18, upper: 25, fore: 24, hipW: 9.5, lean: 6, foot: 7 });
  const h = m.j('head');
  const s = 1.36;
  const p = (x, y, z) => add(h, x * s, y * s, z * s);
  const mouth = p(0, 0.4, 9.6);
  const [L, S, F] = [m.j('legL'), m.j('shinL'), m.j('footL')];
  const [A, E, H] = [m.j('armL'), m.j('foreL'), m.j('handL')];
  m.bone('card', 'root', [0, 1, 0]); // what he sits on, only while he sits
  m.bone('stuck', 'root', [-23, 2, 17]); // the finka while it stands in the cardboard
  m.bone('pinch', 'handR', m.j('weaponR')); // seeds between his fingers
  for (const i of [1, 2, 3]) m.bone(`husk${i}`, 'head', mouth);

  // --- the man and his tracksuit: thin, a little hunched
  m.piece('body', 1.05, 6000);
  torso(m, { mat: 'suit', chest: [16.6, 14, 11.2], waist: [12.2, 11, 9.6], hips: [12.8, 9, 10.2], neck: 5.6 });
  arms(m, { mat: 'suit', r: [7.6, 6.2, 5.6, 5.8, 4.6] });
  legs(m, { mat: 'suit', r: [8.8, 7.8, 6.2, 6, 4.4] });
  // the jacket is open down to the middle of the chest: a T-shirt in the colour of the team
  const neckV = (y) => Math.max(0, (y - 80) * 0.34);
  m.paint('team', { f: (x, y, z) => max(Math.abs(x) - neckV(y), 80 - y, y - 110, 3 - z), c: [0, 92, 10], r: 24 }, { on: ['suit'] });

  m.piece('hands', 0.7, 2600);
  fists(m, { mat: 'skin', s: 1.06 });
  // elastic at wrists, waist and ankles
  m.geo({ mat: 'cuff', bone: 'foreL', sym: true }, cuff(E, H, 0.86, 5.2, 2.4, 1, 18));
  m.geo({ mat: 'cuff', bone: 'hips' }, hoop([0, 63, 1.2], 12, 2.4, { s: [1.08, 1, 0.86] }));
  m.geo({ mat: 'cuff', bone: 'shinL', sym: true }, cuff(S, F, 0.74, 5.1, 2.2, 1.1, 18));

  // --- the three stripes, down the sleeves and down the legs
  const stripes = (bones, path, out, side) => {
    const at = path.map((t) => t);
    for (const off of [-2.7, 0, 2.7]) {
      const pts = at.map((c) => touch(m, [c[0] + out[0] * 22, c[1] + out[1] * 22, c[2] + off], [c[0], c[1], c[2] + off], 0.25));
      m.geo({ mat: 'stripe', sym: side, ...bones }, strand(pts, [0.95, 0.95], { sides: 4, flat: 0.5, up: out, n: 22, crease: 80 }));
    }
  };
  const bend = (a, b, c, na, nb) => [...Array.from({ length: na }, (_, i) => seg(a, b, i / na)), ...Array.from({ length: nb + 1 }, (_, i) => seg(b, c, (i / nb) * 0.82))];
  const skin2 = (top, low, y0, y1) => ({ weights: (u, v, q) => { const t = min(1, max(0, (q[1] - y1) / (y0 - y1))); return { [top]: t, [low]: 1 - t }; } });
  const d = [E[0] - A[0], E[1] - A[1]];
  const out = [-d[1] / hypot(...d), d[0] / hypot(...d), 0]; // away from the body when the arm hangs
  const sleeve = bend(A, E, H, 5, 5);
  for (const [sign, side] of [[1, 'L'], [-1, 'R']]) {
    const flip = (q) => [q[0] * sign, q[1], q[2]];
    for (const off of [-2.7, 0, 2.7]) {
      const pts = sleeve.map((c) => touch(m, flip([c[0] + out[0] * 20, c[1] + out[1] * 20, c[2] + off]), flip([c[0], c[1], c[2] + off]), 0.25));
      const elbow = E[1];
      m.geo({ mat: 'stripe', weights: (u, v, q) => { const t = min(1, max(0, (q[1] - elbow + 3) / 6)); return { [`arm${side}`]: t, [`fore${side}`]: 1 - t }; } }, strand(pts, [0.95, 0.95], { sides: 4, flat: 0.5, up: flip(out), n: 26, crease: 80 }));
    }
    const leg = [seg(L, S, 0.05), seg(L, S, 0.3), seg(L, S, 0.55), seg(L, S, 0.8), S, seg(S, F, 0.25), seg(S, F, 0.5), seg(S, F, 0.7)];
    for (const off of [-2.7, 0, 2.7]) {
      const pts = leg.map((c) => touch(m, flip([c[0] + 24, c[1], c[2] + off]), flip([c[0], c[1], c[2] + off]), 0.25));
      const knee = S[1];
      m.geo({ mat: 'stripe', weights: (u, v, q) => { const t = min(1, max(0, (q[1] - knee + 3) / 6)); return { [`leg${side}`]: t, [`shin${side}`]: 1 - t }; } }, strand(pts, [0.95, 0.95], { sides: 4, flat: 0.5, up: [sign, 0, 0], n: 26, crease: 80 }));
    }
  }

  // --- the zip, the collar that stands up, and the name of the firm on the chest
  const zip = [62, 68, 74, 80].map((y) => touch(m, [0, y, 60], [0, y, 0], 0.4));
  m.geo({ mat: 'zip', weights: (u, v) => (v < 0.4 ? { spine: 1 } : { chest: 1 }) }, strand(zip, [0.6, 0.6], { sides: 5, n: 10 }));
  for (const x of [1, -1]) {
    const lapel = [80, 86, 92, 98].map((y) => touch(m, [x * (neckV(y) + 0.7), y, 60], [x * (neckV(y) + 0.7), y, 0], 0.5));
    m.geo({ mat: 'zip', bone: 'chest' }, strand(lapel, [0.55, 0.55], { sides: 5, n: 10 }));
    m.geo({ mat: 'suit', bone: 'chest', color: (u, v) => (v > 0.86 ? 'stripe' : 'suit') }, strand([[x * 4.4, 101, 13.6], [x * 9.4, 103.6, 9], [x * 10.4, 104.6, 1], [x * 6, 105, -4.6], [0, 105.2, -6]], [2.2, 3.4, 3.6, 3.4, 3.2], { sides: 6, flat: 0.45, up: [x * 0.5, 1, 0.5], n: 16 }));
  }
  m.geo({ mat: 'zip', bone: 'chest' }, bead(add(zip[3], 0, -2.6, 0.8), 1.3, 8));
  // three slanted bars and the letters under them
  const chest = (x, y, lift = 0.5) => touch(m, [x, y, 60], [x, y, 0], lift);
  for (const [i, top] of [[0, 1.8], [1, 3.6], [2, 5.4]]) {
    const x = 5.2 + i * 2.1;
    m.geo({ mat: 'stripe', bone: 'chest' }, strand([chest(x, 88.2), chest(x + top * 0.42, 88.2 + top)], [0.82, 0.82], { sides: 4, n: 4 }));
  }
  // a d i d a s, each letter as strokes in a box of 1 x 2 (the last two points of the d reach higher)
  const ring = [1, 0.1, 0.5, 0, 0, 0.3, 0, 0.8, 0.5, 1.1, 1, 0.95];
  const letters = { a: [ring, [1, 1.1, 1, 0]], d: [ring, [1, 1.9, 1, 0]], i: [[0.5, 1.1, 0.5, 0], [0.5, 1.6, 0.5, 1.75]], s: [[1, 0.95, 0.5, 1.1, 0, 0.9, 0.3, 0.62, 0.8, 0.5, 1, 0.25, 0.5, 0, 0, 0.12]] };
  let lx = 3;
  for (const ch of 'adidas') {
    const wide = ch === 'i' ? 0.75 : 1.3;
    for (const g of letters[ch]) for (let i = 0; i + 3 < g.length; i += 2) {
      const [a, b] = [[g[i], g[i + 1]], [g[i + 2], g[i + 3]]].map(([x, y]) => chest(lx + x * wide, 84.2 + y * 1.55, 0.45));
      m.geo({ mat: 'stripe', bone: 'chest' }, strand([a, b], [0.36, 0.36], { sides: 4, n: 2 }));
    }
    lx += wide + 0.55;
  }
  // a chain of gold over the T-shirt
  const chain = [[-6.4, 101], [-4, 95], [0, 91.6], [4, 95], [6.4, 101]].map(([x, y]) => chest(x, y, 0.9));
  m.geo({ mat: 'gold', bone: 'chest' }, strand(chain, [0.8, 0.8], { sides: 6, n: 30 }));
  for (let i = 1; i < 12; i++) { const t = (i / 12) * (chain.length - 1); const j = Math.min(chain.length - 2, Math.floor(t)); m.geo({ mat: 'gold', bone: 'chest' }, bead(seg(chain[j], chain[j + 1], t - j), 1.05, 6)); }

  // --- white socks and pointed black shoes
  m.piece('shoes', 0.62, 2400);
  m.part({ mat: 'sock', sym: true }, [['shinL', cyl(seg(F, S, 0.02), seg(F, S, 0.3), 3.9, 4.6, 0.8)]]);
  m.part({ mat: 'shoe', k: 2.4, sym: true, detail: 1.3 }, [['footL', ell(add(F, 0.4, -2.6, 2), [5, 4.4, 8])], ['footL', cap(add(F, 0.6, -3.4, 6), add(F, 1.6, -4.4, 17.5), 4, 1.2)], ['footL', ell(add(F, 0.2, -2.4, -3.6), [4.4, 4.4, 4.6])]]);
  m.part({ mat: 'sole', sym: true }, [['footL', box([F[0] + 0.7, 1.3, F[2] + 3], [4.4, 1.3, 9.6], 1.2)]]);

  // --- the head: a shaved skull, a broken nose, a squint, a grin with a gold tooth
  m.piece('head', 0.58, 6200);
  face(m, { skin: 'skin', eye: 'eye', white: 'white', s, jaw: 1.08, nose: 1.14, ears: 0 });
  m.part({ mat: 'skin', sym: true, detail: 2 }, [['head', ell(p(8.1, 5.6, -0.6), [1.05 * s, 2.3 * s, 1.55 * s], [0, 16, 0])]]);
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const blot = (q, at, r, soft = 0.6) => {
    const k = Math.min(1, Math.max(0, (1 + soft / 2 - hypot(...[0, 1, 2].map((i) => (q[i] - at[i]) / (r[i] * s)))) / soft));
    return k * k * (3 - 2 * k);
  };
  m.tone = (q, n, mat) => {
    if (mat.name !== 'skin') return mat.c;
    let c = mat.c;
    const wash = (colour, k) => { if (k > 0) c = c.map((v, i) => v + (rgb(colour)[i] - v) * Math.min(1, k)); };
    const grain = noise3(q[0] / 1.5, q[1] / 1.5, q[2] / 1.5, 7);
    wash('#c4715f', 0.5 * blot(q, p(0, 3.6, 11), [2.2, 2, 3], 0.8));
    wash('#6f5c52', (0.34 + grain * 0.6) * blot(q, p(0, -1, 7.2), [8.6, 4.6, 8.2], 0.5)); // three days without a razor
    // the skull was clipped with the machine: a shadow of hair over the sides and the back
    const back = Math.min(1, Math.max(0, (p(0, 0, 3.2)[2] - q[2]) / (3 * s)));
    const high = Math.min(1, Math.max(0, (q[1] - p(0, 2.5, 0)[1]) / (2 * s)));
    wash('#4a3b32', (0.62 + grain * 0.5) * Math.max(back * high, Math.min(1, Math.max(0, (q[1] - p(0, 12.4, 0)[1]) / (1.6 * s)))) * (mat.name === 'skin' ? 1 : 0));
    return c;
  };
  // half shut eyes: one more than the other
  for (const [x, y] of [[1, 7.3], [-1, 7.0]]) m.part({ mat: 'skin', k: 0.5, detail: 3 }, [['head', tube([p(x * 1.3, y - 0.2, 8.6), p(x * 3, y + 0.15, 9.05), p(x * 4.9, y - 0.3, 8.0)], [0.34, 0.56, 0.3], 0.4)]]);
  m.part({ mat: 'brow', detail: 2.4 }, [['head', tube([p(1.1, 8.7, 9.4), p(3.4, 9.7, 9), p(5.8, 9.3, 7.2)], [0.55, 0.72, 0.36], 0.5)], ['head', tube([p(-1.1, 8.4, 9.4), p(-3.4, 8.6, 9), p(-5.8, 8.4, 7.2)], [0.55, 0.72, 0.36], 0.5)]]);
  // the grin goes up on his left
  m.part({ mat: 'mouth', detail: 3 }, [['head', ell(mouth, [3.7, 0.85, 1.5], [0, 0, 11])]]);
  for (const [x, y, gold] of [[-1.7, 0.62, 0], [-0.62, 0.66, 0], [0.5, 0.78, 0], [1.62, 0.96, 1]]) m.geo({ mat: gold ? 'gold' : 'tooth', bone: 'head' }, place(block([0.68, 0.56, 0.42], 0.2), { at: p(x, y - 0.06, 10.55 - x * x * 0.1), rot: [0, x * 9, 10] }));
  m.geo({ mat: 'lips', bone: 'head' }, strand([p(-3.2, 0.1, 9), p(-2, 0.9, 10.3), p(0, 1.05, 10.75), p(2.2, 1.45, 10.3), p(3.6, 2.3, 8.9)], [0.22, 0.4, 0.38, 0.4, 0.22], { sides: 7, n: 16 }));
  m.geo({ mat: 'lips', bone: 'head' }, strand([p(-3.2, 0, 9), p(-2, -0.45, 10.1), p(0, -0.45, 10.55), p(2.2, 0.1, 10.1), p(3.6, 2, 8.9)], [0.22, 0.55, 0.62, 0.55, 0.22], { sides: 7, n: 16 }));
  // a seed shell stuck to his lip
  m.geo({ mat: 'husk', bone: 'head' }, place(bead([0, 0, 0], 1, 8), { at: p(-2.1, -0.6, 10.75), s: [0.5, 0.85, 0.3], rot: [0, -14, 40] }));
  // hair cut down to nothing
  m.part({ mat: 'hair', k: 1.5 }, [['head', half(ell(p(0, 8, -1.6), [8.75, 8.9, 9.1]), p(0, 8, -0.4), [0, -0.12, 1])]]);

  // --- the cap: flat, wide, eight wedges and a button, a short peak pulled low
  m.piece('cap', 0.55, 3600);
  m.part({ mat: 'cap', k: 2.6, detail: 1.4 }, [['head', ell(p(0, 15.6, 0.2), [10.4 * s, 3.9 * s, 11 * s], [9, 0, -4])], ['head', ell(p(0, 14.6, 3.6), [9.4 * s, 3.2 * s, 9 * s], [13, 0, -4])], ['head', cyl(p(0, 11.6, -0.8), p(0, 14, -0.6), 9 * s, 9.6 * s, 1)]]);
  m.part({ mat: 'cap', detail: 2 }, [['head', ell(p(0, 12.1, 11), [7.2 * s, 0.9 * s, 4.8 * s], [17, 0, -4])]]);
  const crown = p(0.3, 14.6, 0.6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * PI + 0.2;
    const pts = [0.03, 0.3, 0.55, 0.8, 1.05].map((t) => touch(m, add(crown, sin(a) * sin(t) * 40, cos(t) * 40, cos(a) * sin(t) * 40), crown, 0.05));
    m.geo({ mat: 'seam', bone: 'head' }, strand(pts, [0.3, 0.3], { sides: 4, n: 14 }));
  }
  m.geo({ mat: 'cap', bone: 'head' }, place(bead([0, 0, 0], 1, 10), { at: touch(m, add(crown, 0, 40, 0), crown, 0.4), s: [2.1, 1.3, 2.1] }));

  // --- the beer, in his left hand
  const bottle = (bone, at, rot) => m.geo({ mat: 'glass', bone, color: (u, v, q) => {
    const t = (rot[0] * PI) / 180;
    const along = (q[1] - at[1]) * cos(t) + (q[2] - at[2]) * sin(t);
    return along > 13 ? 'crownCap' : along > -5.6 && along < 1.2 ? (along > -1.4 && along < -0.2 ? 'red' : 'label') : 'glass';
  } }, place(turned([0, 14.6, 2, 14.4, 2, 13, 1.6, 12.8, 1.7, 8, 4.4, 3.4, 4.6, 2, 4.6, -10.4, 3.8, -11.4, 0, -11.4], 16, { crease: 40 }), { at, rot }));
  bottle('weaponL', add(m.j('weaponL'), 0, 0, 2), [90, 0, 0]);

  // --- the finka: a handle stacked from coloured rings, a brass guard, a blade with a clipped point
  const finka = (bone, o, axis, down) => {
    const n = [axis[1] * down[2] - axis[2] * down[1], axis[2] * down[0] - axis[0] * down[2], axis[0] * down[1] - axis[1] * down[0]];
    const at = (a, b = 0, c = 0) => [0, 1, 2].map((i) => o[i] + axis[i] * a + down[i] * b + n[i] * c);
    const lay = (g) => {
      for (let i = 0; i < g.pos.length; i += 3) [g.pos[i], g.pos[i + 1], g.pos[i + 2]] = at(g.pos[i], g.pos[i + 1], g.pos[i + 2]);
      return g;
    };
    const rings = ['black', 'red', 'amber', 'black', 'blue', 'amber', 'red', 'black'];
    rings.forEach((mat, i) => m.geo({ mat, bone }, strand([at(-6.6 + i * 1.6), at(-5 + i * 1.6)], [2.2, 2.2], { sides: 9, n: 1 })));
    m.geo({ mat: 'brass', bone }, strand([at(-8), at(-6.4)], [2.5, 2.5], { sides: 8, n: 1 }), strand([at(6.6, -4.2), at(6.6, 0), at(6.6, 4.2)], [0.8, 1.5, 0.8], { sides: 6, n: 4 }));
    const shape = [7, -2.1, 19, -2.1, 25, -0.4, 29, 2.3, 24, 2.7, 18, 2.9, 7, 2.6];
    m.geo({ mat: 'steel', bone, color: (u, v, q) => ([0, 1, 2].reduce((t, i) => t + (q[i] - o[i]) * down[i], 0) > 1.2 ? 'edge' : 'steel') }, lay(slab(shape, 1.2, { edge: 1.4 })));
  };
  finka('weaponR', m.j('weaponR'), [0, 0, 1], [0, 1, 0]);
  finka('stuck', [-23, 22, 17], [0, -1, 0], [0, 0, 1]);
  // seeds in his fingers, and the shells that fly
  for (const [x, y, z] of [[0, 0, 2.6], [1.2, -1, 1.4], [-0.8, 0.6, 3.6]]) m.geo({ mat: 'seed', bone: 'pinch' }, place(bead([0, 0, 0], 1, 6), { at: add(m.j('weaponR'), x, y, z), s: [0.7, 0.5, 1.2] }));
  for (const i of [1, 2, 3]) m.geo({ mat: i === 2 ? 'seed' : 'husk', bone: `husk${i}` }, place(bead([0, 0, 0], 1, 6), { at: add(mouth, 0, 0, 2), s: [1.3, 0.55, 1.7], rot: [i * 40, i * 25, 0] }));

  // --- the cardboard: a box trodden flat, its flaps, a strip of tape, shells all over and a paper cone of seeds
  const sheet = (x, y, z, w, d2, turn, mat = 'card') => m.geo({ mat, bone: 'card' }, place(block([w * 1.45, 0.6, d2 * 1.45], 0.3), { at: [x * 1.45, y, z * 1.45], rot: [0, turn, 0] }));
  sheet(1, 1.2, 4, 31, 23, 6);
  sheet(-27, 0.8, -8, 11, 17, -14, 'cardEdge');
  sheet(8, 0.7, -24, 19, 9, 12);
  sheet(29, 0.75, 14, 9, 15, 19);
  for (const z of [-6, 14]) m.geo({ mat: 'cardEdge', bone: 'card' }, strand([[-28, 1.9, z - 3], [30, 1.9, z + 3]], [0.45, 0.45], { sides: 4, n: 2 }));
  sheet(3, 1.75, 3.6, 3.4, 23.4, 6, 'tape');
  // "this side up", twice
  for (const x of [19, 25]) {
    for (const [a, b] of [[[0, -6], [0, 3]], [[0, 3], [-2.6, 0]], [[0, 3], [2.6, 0]]]) m.geo({ mat: 'print', bone: 'card' }, strand([[x + a[0], 2.1, 16 + a[1]], [x + b[0], 2.1, 16 + b[1]]], [0.75, 0.75], { sides: 4, n: 2 }));
  }
  m.geo({ mat: 'print', bone: 'card' }, strand([[16, 2.1, 7.6], [29, 2.1, 8.8]], [0.75, 0.75], { sides: 4, n: 2 }));
  for (let i = 0; i < 46; i++) {
    const [x, z] = [(noise3(i * 1.7, 0.5, 3, 4) - 0.5) * 92, 16 + (noise3(2, i * 1.3, 0.5, 9) - 0.5) * 54];
    m.geo({ mat: i % 4 ? 'husk' : 'seed', bone: 'card' }, place(bead([0, 0, 0], 1, 6), { at: [max(-30, min(30, x)), 2.1, max(-16, min(30, z))], s: [0.7, 0.35, 1.2], rot: [0, i * 67, 0] }));
  }
  const cone = [-17, 2, 25];
  m.geo({ mat: 'paper', bone: 'card' }, place(turned([0, 0, 1, 0.4, 5.2, 11, 4.6, 11.2, 0, 8], 12, { crease: 30 }), { at: cone, rot: [8, 0, 10] }));
  for (let i = 0; i < 14; i++) m.geo({ mat: 'seed', bone: 'card' }, place(bead([0, 0, 0], 1, 6), { at: add(cone, sin(i * 2.4) * (i % 5) * 0.8 - 1.8, 11 + (i % 3) * 0.5, cos(i * 2.4) * (i % 5) * 0.8 + 1.4), s: [0.8, 0.6, 1.3], rot: [i * 31, i * 67, 0] }));

  Object.assign(m.info, {
    stance: 'gopnik', tip: add(m.j('weaponR'), 0, 0, 27), top: 140, show: 0.38,
    // where his hands go: the mouth, the paper cone, the cardboard where the knife stands
    sip: [1.5, mouth[1] - 9, mouth[2] + 15], bite: [-2.5, mouth[1] - 3, mouth[2] + 7], cone: [-18, 20, 24], stick: [-23, 21, 17],
  });
  return m;
}
