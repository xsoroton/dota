// Anka: a scarlet kerchief, a white plait, crossed belts of frozen rounds and a water-cooled Maxim.
import { add, arms, band, bead, face, fists, legs, skirt, touch } from '../anatomy.js';
import { aim, blade, block, place, shard, strand, turned } from '../geo.js';
import { Model, chain, chainWeights, humanoid } from '../model.js';
import { cap, box, ell, half, spline } from '../sdf.js';

export default function sylara() {
  const m = new Model('sylara', { height: 144, dark: 0.75 });
  m.materials({
    skin: ['#f2b48e', { pat: 'skin', rough: 0.58 }], hair: ['#fff7ef', { pat: 'fur', rough: 0.54 }], shade: ['#d2c3c1', { pat: 'fur' }],
    lips: ['#ac3027', { rough: 0.4 }], white: ['#fcfaff'], eye: ['#2984c1', { rough: 0.13 }], lash: ['#34201d'],
    red: ['#df211d', { pat: 'cloth' }], seam: ['#a31913', { pat: 'cloth' }], olive: ['#868043', { pat: 'cloth' }],
    strap: ['#392420', { pat: 'leather' }], leather: ['#8c4b29', { pat: 'leather' }], boot: ['#473334', { pat: 'leather', rough: 0.44 }], black: ['#1f1820'],
    gold: ['#faae45', { pat: 'metal', metal: 0.82, rough: 0.28 }], brass: ['#c47a2c', { pat: 'metal', metal: 0.74, rough: 0.34 }],
    steel: ['#565a73', { pat: 'metal', metal: 0.81, rough: 0.36 }], iron: ['#343544', { pat: 'metal', metal: 0.85, rough: 0.3 }],
    wood: ['#9a4e26', { pat: 'wood', rough: 0.48 }], ice: ['#75d7ff', { pat: 'crystal', glow: 0.47, rough: 0.18 }],
    rime: ['#c8eaff', { pat: 'crystal', glow: 0.26 }], team: ['#ffffff', { pat: 'team' }],
  });
  humanoid(m, { hip: 61, torso: 43, neck: 5, shoulder: 20, upper: 25, fore: 23, hipW: 10, lean: 1, foot: 8 });
  m.piece('body', 0.95, 8500);
  m.part({ mat: 'skin', name: 'torso', k: 5, soft: 3 }, [
    ['hips', ell([0, 61, 0], [17, 11.5, 13])],
    ['spine', ell([0, 74, 0], [13.8, 13.4, 11])],
    ['chest', ell([0, 92, 0], [19, 14.5, 11.2])],
    ['chest', ell([-9.4, 87, 11], [10.7, 10.4, 11.7])],
    ['chest', ell([9.4, 87, 11], [10.7, 10.4, 11.7])],
    ['neck', cap([0, 98, 0], [0, 111, 2], 6.3, 5.1)],
  ]);
  bandoliers(m);
  arms(m, { mat: 'skin', r: [8.4, 7.2, 5.4, 6.3, 4.4] });
  fists(m, { mat: 'skin', s: 1.05 });
  m.over('arms', 'team', 1, band(m.j('armL'), m.j('foreL'), 0.33, 0.56, 12));
  legs(m, { mat: 'skin', r: [10, 10, 7.3, 5.4, 4.8] });
  ridingBoots(m);
  m.paint('olive', box([0, 54.5, 0], [24, 9.5, 16]), { on: ['skin'] });
  skirt(m, { mat: 'olive', trim: 'red', top: 63.5, bottom: 41.5, r0: [19.2, 14.2], r1: [31, 25], folds: 14, amp: 1.35, segs: 56, rows: 8, hem: 0.91, flare: 0.68, stiff: 0.95 });

  // A waist belt, buckle, and two pairs of pouches.
  m.geo({ mat: 'strap', bone: 'hips' }, place(turned([11, 4, 17.5, 4, 18, 3.5, 23, -3.5, 22, -4, 15, -4], 32), { at: [0, 65, 0], s: [1, 1, 0.76] }));
  m.geo({ mat: 'gold', bone: 'hips' }, place(block([5.4, 4.1, 1], 0.8), { at: [0, 65, 16.2], rot: [-17, 0, 0] }));
  m.geo({ mat: 'leather', bone: 'hips' }, place(block([4, 2.7, 0.6], 0.4), { at: [0, 65, 16.9], rot: [-17, 0, 0] }));
  m.geo({ mat: 'gold', bone: 'hips' }, place(block([2.1, 0.48, 0.5]), { at: [-2.2, 65, 17.6] }));
  for (const a of [-33, -60, 159, 188]) {
    const pos = (r, y) => [(r + 1.7) * Math.sin(a * Math.PI / 180), y, r * 0.85 * Math.cos(a * Math.PI / 180)];
    m.part({ mat: 'leather' }, [['hips', box(pos(20, 61.8), [4.1, 5.5, 3.4], 1.3, [0, a, 0])]]);
    m.geo({ mat: 'strap', bone: 'hips' }, place(block([4.2, 2.6, 1.3], 0.8), { at: pos(23, 64), rot: [0, a, 0] }));
    m.geo({ mat: 'gold', bone: 'hips' }, bead(pos(24.5, 63.3), 1, 6));
  }
  head(m);
  maxim(m);
  return m;
}

function ridingBoots(m) {
  const shin = m.j('shinL');
  const foot = m.j('footL');
  m.part({ mat: 'boot', sym: true, k: 3.5 }, [
    ['shinL', band(foot, shin, -0.06, 0.96, 6.7, 8.8)],
    ['footL', ell(add(foot, 0, -1, -2), [6.8, 6.6, 6.8])],
    ['footL', ell(add(foot, 0.7, -1.8, 7.8), [8.3, 5.8, 10.8])],
  ]);
  m.part({ mat: 'strap', sym: true }, [['shinL', band(foot, shin, 0.68, 1.02, 9, 10.5, 1.1)]]);
  m.paint('boot', box([0, 13, 0], [24, 16.5, 12]), { on: ['skin'] });
  // Round welt under the toe, narrow heel behind.
  const sole = turned([0, 3.8, 0.91, 3.8, 1, 3.1, 1, 0.8, 0.89, 0, 0, 0], 16);
  m.geo({ mat: 'black', bone: 'footL', sym: true },
    place(sole, { at: add(foot, 0.7, -8, 6.9), s: [8.65, 1, 12.1] }),
    place(sole, { at: add(foot, 0, -8, -2.6), s: [7, 1.08, 7.1] }));
  m.geo({ mat: 'leather', bone: 'footL', sym: true },
    place(turned([0.92, 4, 1, 3.8, 1, 3.2, 0.92, 3], 16), { at: add(foot, 0.7, -8, 6.9), s: [8.65, 1, 12.1] }));
}

/** The linked cartridges on her chest and those feeding the gun share the same profile. */
function cartridge(m, a, b, mount, size = 1) {
  const body = turned([0, 1.8, 1.55, 1.8, 1.7, 1.4, 1.7, -2.8, 1.9, -3.1, 1.9, -3.8, 0, -3.8], 7, { crease: 56 });
  const tip = turned([0, 5.3, 1.35, 2.6, 1.35, 1.6], 6, { crease: 10 });
  m.geo({ mat: 'gold', ...mount }, aim(place(body, { s: size }), a, b));
  m.geo({ mat: 'ice', ...mount }, aim(place(tip, { s: size }), a, b));
}

function bandoliers(m) {
  // Wrap the leather round the torso first so the rounds sit on its actual surface.
  m.over('torso', 'strap', 1.25, box([0, 92, 0], [28, 5.45, 26], 0.8, [0, 0, 34]), { sym: true });
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      const onBelt = (x, h) => {
        const point = [side * (x - h * 0.56), 92 + x * 0.675 + h * 0.83, 0];
        return touch(m, add(point, 0, 0, dir * 35), point, 1.4);
      };
      for (const x of [-16, -12.6, -9.2, -5.8, -2.4, 1, 4.4, 7.8, 11.2, 14.6]) {
        if (side < 0 && Math.abs(x) < 3) continue;
        cartridge(m, onBelt(x, 0), onBelt(x, 2), { bone: 'chest' });
      }
    }
  }
}

function head(m) {
  m.piece('head', 0.69, 4400);
  const h = m.j('head');
  const p = (x, y, z) => add(h, x, y, z);
  face(m, { skin: 'skin', s: 1.37, jaw: 1.1, nose: 0.65 });
  m.tone = ([x, y, z], n, mat) => {
    if (mat.name !== 'skin' || z < 8 || y < 109) return;
    const blush = Math.max(0, 1 - Math.hypot(Math.abs(x) - 6.4, y - 114.4) / 4.8);
    return [mat.c[0], mat.c[1] - blush * 0.27, mat.c[2] - blush * 0.1];
  };
  const iris = turned([0, 1, 0.8, 0.6, 1, 0, 0.8, -0.6, 0, -1], 10, { crease: 80 });
  const eyes = (mat, at, size) => m.geo({ mat, bone: 'head', sym: true }, place(iris, { at, s: size, rot: [90, 25, 9] }));
  eyes('white', p(4.25, 8.87, 11.3), [3.1, 1.1, 1.4]);
  eyes('eye', p(4.25, 8.8, 12.26), [1.46, 0.48, 1.3]);
  eyes('lash', p(4.18, 8.8, 12.64), [0.82, 0.29, 0.95]);
  m.geo({ mat: 'hair', bone: 'head', sym: true }, strand([p(1.6, 11.4, 12.7), p(4.6, 12.6, 11.5), p(8.2, 12.6, 8.7)], [0.87, 0.96, 0.1], { n: 8 }));
  m.geo({ mat: 'lash', bone: 'head', sym: true },
    strand([p(1.4, 8.9, 12.1), p(4.4, 9.92, 12.1), p(6.6, 10.1, 10.7), p(8.2, 10.96, 9.2)], [0.12, 0.49, 0.52, 0.1], { n: 9 }));
  m.geo({ mat: 'white', bone: 'head', sym: true }, bead(p(3.78, 9.15, 13.05), 0.29, 6));
  m.geo({ mat: 'lips', bone: 'head' }, strand([p(-3.6, 1, 11.65), p(-1.4, 0.36, 12.5), p(1.7, 0.5, 12.5), p(4.2, 2.1, 11.5)], [0.17, 1.05, 1.02, 0.15], { n: 10 }));
  m.geo({ mat: 'white', bone: 'head' }, strand([p(-2.6, 1.1, 12.2), p(0, 0.89, 13.44), p(3.6, 1.77, 12)], [0.1, 0.28, 0.1], { n: 8 }));

  // The scarf is knotted at the nape. Two loose ends catch the wind.
  m.part({ mat: 'hair', k: 1.8 }, [['head', half(ell(p(0, 11, -2), [12.4, 14, 13.4]), p(0, 12, 6), [0, -0.68, 1])]]);
  m.part({ mat: 'red', k: 2 }, [
    ['head', half(ell(p(-1, 13, -4), [14, 14.9, 15]), p(0, 12, 5), [0, -0.77, 1])],
    ['head', ell(p(-6, 5, -15), [6, 5.5, 6])],
  ]);
  m.geo({ mat: 'seam', bone: 'head' }, strand([p(-14, 13, -2), p(-10, 9, -12), p(-7, 6, -16), p(6, 8, -16), p(13, 12, -5)], [0.4, 1.2, 1.7, 1, 0.15], { n: 12 }));
  chain(m, 'ribbon', 'head', [p(-6, 6, -15), p(-15, 5, -26)]);
  for (const s of [-1, 1]) {
    const tail = [p(-6, 6, -15), p(-12, 6 + s * 5, -22), p(-19, 6 + s * 7, -28), p(-27, 6 + s * 7, -32), p(-32, 5 + s * 11, -35)];
    m.geo({ mat: 'red', weights: (u, v) => chainWeights('ribbon', 2, v, 'head') }, blade(tail, [1, 4.4, 4.9, 3.5, 0.1], 1.5, { up: [-0.45, 0.2, 1], n: 9 }));
  }

  // White forelock and the thick plait that falls forward over her shoulder.
  const wave = [p(-9, 11, 7), p(-4, 17, 10), p(3, 18, 11), p(9, 22, 8), p(13, 20, 6), p(11, 12, 7), p(13, 9, 7), p(16, 10, 6)];
  m.geo({ mat: 'hair', bone: 'head' }, strand(wave, [1, 2.8, 4.2, 4.8, 4, 2.5, 1.6, 0.1], { sides: 9, n: 21 }));
  m.geo({ mat: 'shade', bone: 'head' }, strand(wave.map((q) => add(q, 0, 3.1, -1.8)), [0.2, 1.7, 2, 2.1, 1.1, 0.1], { sides: 7, n: 14 }));
  const braid = spline([p(-7, 3, -8), p(-12, -1, 2), p(-15, -5, 11), p(-19, -10, 16), p(-21, -20, 18), p(-20, -29, 17)], 3);
  for (const [i, point] of braid.entries()) {
    const t = i / (braid.length - 1);
    const q = i % 2 ? 1 : -1;
    const follow = Math.min(1, t * 1.7);
    const lock = turned([0, 4.8, 3.3, 3, 4, 0, 3.3, -3, 0, -4.8], 9, { crease: 74 });
    m.geo({ mat: 'hair', weights: () => ({ head: 1 - follow, chest: follow }) }, place(lock, { at: add(point, q * 1.2), rot: [-15, 0, q * 42], s: 1.15 - t * 0.36 }));
  }
  const end = braid.at(-1);
  m.geo({ mat: 'red', bone: 'chest' }, place(turned([2.4, 2, 4, 1.6, 4, -1.6, 2.4, -2], 12), { at: add(end, 0, -2.4, 0) }));
  m.geo({ mat: 'hair', bone: 'chest' }, strand([add(end, 0, -3), add(end, -1, -8, -1), add(end, -4, -11, -3)], [2.7, 4.2, 0.2], { n: 7, sides: 9 }));
}

function maxim(m) {
  // Both grips run along +z. The rear one sits in the right fist, the front one on top of the barrel.
  const w = m.j('weaponR');
  const at = (y, z, x = 0) => add(w, x, y, z);
  const part = (mat, ...forms) => m.geo({ mat, bone: 'weaponR' }, ...forms);
  const chunk = (mat, size, y, z, x = 0, bevel = 0.7) => part(mat, place(block(size, bevel), { at: at(y, z, x) }));
  part('wood',
    strand([at(0, 11), at(0, -7), at(-2, -11), at(-11, -11), at(-13, -7), at(-13, 11)], [2.6, 2.3, 2.8, 2.8, 2.1, 2.5], { n: 15, sides: 8 }),
    strand([at(4, 32), at(4, 48)], [2.1, 2.1], { n: 2, sides: 8 }));
  for (const z of [31, 49]) part('brass', strand([at(-6, z), at(3, z), at(4, z === 31 ? 33 : 47)], [1.6, 1.6], { n: 5 }));
  chunk('iron', [6.9, 8.2, 12.4], -7, 20, 0, 1.1);
  chunk('steel', [7.3, 8.6, 7], -7, 24);
  chunk('brass', [3.1, 1, 5.5], 1.9, 18);
  for (const s of [-1, 1]) {
    chunk('brass', [0.9, 1, 4.3], -9, 13.5, s * 7, 0.3);
    part('gold', bead(at(-9, 15, s * 8), 1.8, 7));
  }
  const barrel = (mat, z, profile) => part(mat, aim(turned(profile, 16), at(-9, z), at(-9, z + 1)));
  barrel('iron', 30, [0, 39, 5, 39, 5, 45, 6.2, 45, 6.8, 44, 6.8, 0]);
  for (const z of [33, 47, 61]) barrel('gold', z, [6.6, 1.6, 7.4, 1.3, 7.4, -1.3, 6.6, -1.6]);
  chunk('steel', [1.2, 2, 2.1], -1.7, 69);
  barrel('black', 30, [0, 39.5, 5.2, 39.5, 5.2, 39]);
  barrel('rime', 73, [4.9, 1.8, 6, 2.7, 7, 1.4, 7.1, -0.8, 6.7, -1.6]);
  for (const x of [-5, -2, 3, 5]) part('ice', place(shard(7 - Math.abs(x) * 0.75, 1.5, { sides: 5 }), { at: at(-16 + Math.abs(x) * 0.45, 73, x), rot: [171, 0, x * 1.8] }));

  // A short length of the feed belt hangs free below the receiver.
  const rounds = [at(-4, 24, -8.7), at(-9, 24, -10), at(-14, 24, -10.3), at(-19, 24, -9.8), at(-24, 24, -8), at(-29, 24, -5), at(-32, 24, -1)];
  chain(m, 'belt', 'weaponR', [rounds[2], rounds[4]]);
  const mount = (v) => chainWeights('belt', 2, Math.max(0, (v - 0.25) / 0.75), 'weaponR');
  m.geo({ mat: 'strap', weights: (u, v) => mount(v) }, strand(rounds, [3.4, 3.4], { n: 6, sides: 4, up: [1, 0, 0], flat: 0.4 }));
  rounds.forEach((q, i) => cartridge(m, q, add(q, 0, 0, 1), { weights: () => mount(i / (rounds.length - 1)) }, 1.35));
  Object.assign(m.info, { stance: 'gunner', grip: at(4, 40), tip: at(-9, 75), breech: at(-5, 20, -8), top: 141 });
}
