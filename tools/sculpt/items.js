// The items without a painting of their own, as solid shapes. tools/build-items.js turns them into client/items/<id>.png.
// The format is in paint.js. Weapons stand upright here, their grip along y, and `turn` lays them across the picture.
import { random } from './noise.js';
import { ball, both, box, cap, cut, cyl, ell, euler, facet, half, poly2, ring, rotate, smoothOutline, spline, tube, union } from './sdf.js';

const { sin, cos, PI, sqrt, abs, min, max, floor, hypot } = Math;

// --- materials ---------------------------------------------------------------------------------------------------

const metal = (c, rough = 0.28, grain = 'metal') => ({ c, metal: 1, rough, grain });
const steel = metal('#9aa5b2');
const silver = metal('#d3dbe4', 0.2);
const gold = metal('#c9924a');
const bronze = metal('#9a5f2c', 0.36, 'beaten');
const iron = metal('#474d57', 0.42, 'beaten');
const wood = { c: '#6a4122', rough: 0.6, grain: 'wood' };
const leather = { c: '#5d3a20', rough: 0.55, grain: 'leather' };
const wrap = { c: '#6b4226', rough: 0.6, grain: 'wrap' };
const bone = { c: '#dccfae', rough: 0.45, grain: 'bone' };
const cloth = (c) => ({ c, rough: 0.85, grain: 'cloth' });
const gem = (c, glow = 0.12, deep = 16) => ({ c, gem: deep, rough: 0.1, glow });
const light = (c, glow = 1.6) => ({ c, glow, rough: 0.4 });

// --- shapes ------------------------------------------------------------------------------------------------------

/** Puts a shape, or all parts of a thing, somewhere else: turned first, then moved. */
function put(what, at, rot = [0, 0, 0], k = 1) {
  if (Array.isArray(what)) return what.map(([s, mat]) => [put(s, at, rot, k), mat]);
  const m = euler(rot);
  const [px, py, pz] = at;
  const inside = (f) => (x, y, z) => {
    const a = (x - px) / k;
    const b = (y - py) / k;
    const c = (z - pz) / k;
    return f(m[0] * a + m[3] * b + m[6] * c, m[1] * a + m[4] * b + m[7] * c, m[2] * a + m[5] * b + m[8] * c);
  };
  const f = inside(what.f);
  return { f: (x, y, z) => f(x, y, z) * k, c: rotate(m, what.c).map((v, i) => v * k + at[i]), r: what.r * k, own: inside(what.own ?? ((...q) => q)) };
}
const around = (n, f, start = 0) => Array.from({ length: n }, (_, i) => f(start + (i / n) * 2 * PI, i));
const pairs = (pts) => Array.from({ length: pts.length / 2 }, (_, i) => [pts[i * 2], pts[i * 2 + 1]]);
/** An open line made smooth: [x, y, ...] in and out. */
const curve = (pts, n = 6) => spline(pairs(pts), n).flat();
const along = (list, t) => {
  const p = min(0.99999, max(0, t)) * (list.length - 1);
  return list[floor(p)] + (list[floor(p) + 1] - list[floor(p)]) * (p - floor(p));
};
/** The outline of a band along a line: blades, horns, leaves, feathers. */
function band(line, widths, n = 7) {
  const p = spline(pairs(line), n);
  const side = (s) => p.map(([x, y], i) => {
    const [a, b] = [p[max(0, i - 1)], p[min(p.length - 1, i + 1)]];
    const l = hypot(b[0] - a[0], b[1] - a[1]);
    const w = along(widths, i / (p.length - 1)) * s;
    return [x + ((b[1] - a[1]) / l) * w, y - ((b[0] - a[0]) / l) * w];
  });
  return [...side(1), ...side(-1).reverse()].flat();
}
const size2 = (pts) => pairs(pts).reduce((r, p) => max(r, hypot(...p)), 0);
/** Distance to an outline. Every ray asks for it many times, so it is kept on a fine grid. */
function near(outline) {
  const p = poly2(outline);
  const R = Math.ceil(size2(outline)) + 3;
  const n = R * 4 + 1;
  const grid = new Float32Array(n * n).fill(NaN);
  const at = (i, j) => (Number.isNaN(grid[j * n + i]) ? (grid[j * n + i] = p(i / 2 - R, j / 2 - R)) : grid[j * n + i]);
  return (x, y) => {
    const u = (x + R) * 2;
    const v = (y + R) * 2;
    if (!(u >= 0 && v >= 0 && u < n - 1 && v < n - 1)) return p(x, y);
    const i = floor(u);
    const j = floor(v);
    const a = u - i;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - v + j) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * (v - j);
  };
}
/** A flat piece, t thick to each side, that gets thinner towards its sharp edges. */
function sharp(outline, t = 2.4, bevel = 0.5) {
  const p = near(outline);
  const k = 1 / hypot(1, bevel);
  return {
    f: (x, y, z) => {
      const d = p(x, y);
      const w = abs(z) - t;
      return max(d > 0 && w > 0 ? hypot(d, w) : max(d, w), (abs(z) + d * bevel) * k);
    },
    c: [0, 0, 0], r: hypot(size2(outline), t),
  };
}
/** The same outline again, smaller by `inset`: a panel on both sides of the piece. */
function inlay(outline, inset, t) {
  const p = near(outline);
  return { f: (x, y, z) => max(p(x, y) + inset, abs(z) - t), c: [0, 0, 0], r: hypot(size2(outline), t) };
}
/** Only the rim of the outline, `wide` to both sides. */
function frame(outline, wide, t) {
  const p = near(outline);
  return { f: (x, y, z) => max(abs(p(x, y)) - wide, abs(z) - t), c: [0, 0, 0], r: hypot(size2(outline), t) + wide };
}
/** A cord along the line where the surfaces of a and b meet. */
const seam = (a, b, r) => ({ f: (x, y, z) => hypot(a.f(x, y, z), b.f(x, y, z)) - r, c: a.c, r: a.r + r });
/** A body that swells out of its outline: h high, round within w of the rim. more(x, y) adds to its height. */
function puff(outline, h, w, more) {
  const p = near(outline);
  return {
    f: (x, y, z) => {
      const d = p(x, y);
      const q = min(1, max(0, -d / w));
      return max(d, (abs(z) - h * sqrt(q * (2 - q)) - (more && d < 0 ? more(x, y, q) : 0)) * 0.7);
    },
    c: [0, 0, 0], r: size2(outline) + h,
  };
}
/** A body turned on a lathe around y: [radius, height, ...] from the top down. With `sides` it is cut flat like a stone. */
function lathe(profile, sides = 0, soft = 0.3) {
  const half2 = pairs(profile);
  const p = near([...half2, ...half2.map(([r, y]) => [-r, y]).reverse()].flat());
  const dirs = around(sides, (a) => [sin(a), cos(a)]);
  const ys = half2.map((q) => q[1]);
  const mid = (max(...ys) + min(...ys)) / 2;
  return {
    f: (x, y, z) => p(sides ? max(...dirs.map(([a, b]) => x * a + z * b)) : sqrt(x * x + z * z), y) - soft,
    c: [0, mid, 0], r: max(...half2.map(([r, y]) => hypot(r * (sides ? 1.42 : 1), y - mid))) + soft,
  };
}
const spike = (a, b, r, tip = 0.25) => cap(a, b, r, tip);
/** Lays cloth into folds that hang down from the height y. */
const folds = (s, n, deep, y0, y1) => ({ ...s, f: (x, y, z) => s.f(x, y, z) + (sin(Math.atan2(x, z) * n + y * 0.05) + 0.4 * sin(Math.atan2(x, z) * n * 2.3 + 2)) * deep * min(1, max(0, (y0 - y) / (y0 - y1))) });
/** Lightning from a to b. */
function bolt(a, b, seed, r = 0.9, wild = 6, n = 8) {
  const rng = random(seed);
  const pts = Array.from({ length: n + 1 }, (_, i) => a.map((v, k) => v + ((b[k] - v) * i) / n + (i && i < n ? (rng() - 0.5) * wild * (k === 2 ? 0.5 : 2) : 0)));
  return union(pts.slice(1).map((p, i) => cap(pts[i], p, r * (1 - (0.6 * i) / n), r * (1 - (0.6 * (i + 1)) / n))));
}
/** A line drawn on something: through the points [x, y, ...] at the height z. */
const mark = (pts, z, r = 0.7) => union(pairs(pts).slice(1).map((p, i) => cap([pts[i * 2], pts[i * 2 + 1], z], [...p, z], r)));
/** A closed outline from its right half, given from top to bottom. */
const sym = (right) => [...right, ...pairs(right).reverse().filter(([x]) => x).flatMap(([x, y]) => [-x, y])];
/** Parts that come twice: on the right (1) and on the left (-1). */
const pair = (f) => [1, -1].flatMap(f);
/** The rim of a cogwheel. */
const cog = (n, r, deep) => around(n, (a) => [[-0.32, 0], [-0.2, deep], [0.2, deep], [0.32, 0]].flatMap(([k, d]) => {
  const b = a + (k * 2 * PI) / n;
  return [sin(b) * (r + d), cos(b) * (r + d)];
})).flat();
/** A moon: the disc with the radius R without the disc with the radius r, whose middle is `off` further up. */
function moon(R, r, off) {
  const y = (R * R - r * r + off * off) / (2 * off);
  const [a, b] = [Math.atan2(y, sqrt(R * R - y * y)), Math.atan2(y - off, sqrt(r * r - (y - off) ** 2))];
  const arc = (q, c, from, to) => Array.from({ length: 18 }, (_, i) => from + ((to - from) * i) / 17).flatMap((t) => [cos(t) * q, sin(t) * q + c]);
  return [...arc(R, 0, a, -PI - a), ...arc(r, off, -PI - b, b)];
}
/** Links of a chain through the points [x, y, ...]. */
const chain = (pts, r = 2.4) => union(pairs(pts).slice(1).flatMap((q, j) => {
  const p = pairs(pts)[j];
  const n = Math.round(hypot(q[0] - p[0], q[1] - p[1]) / (r * 1.45));
  const turn = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / PI;
  return Array.from({ length: n }, (_, i) => ring([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n, 0], r, r * 0.34, (i + j) % 2 ? [75, 0, turn] : [15, 0, turn]));
}));
/** Feathers that spread from the origin to the right (side 1) or left. */
const wing = (side, lengths, from, to, wide = 4, mat = gold) => lengths.map((l, i) => {
  const a = ((from + ((to - from) * i) / (lengths.length - 1)) * PI) / 180;
  const [x, y] = [cos(a) * l * side, sin(a) * l];
  return [put(sharp(band([0, 0, x * 0.5, y * 0.5 - l * 0.08, x, y + l * 0.05], [wide * 0.5, wide, wide * 0.9, 0.2]), 1.5, 0.5), [0, 0, -i * 0.9]), mat];
});
/** A drop of glass or blood, its tip up. */
const drop = (r, long) => lathe([0, long, r * 0.16, long * 0.78, r * 0.5, long * 0.42, r * 0.9, long * 0.08, r, -r * 0.2, r * 0.8, -r * 0.7, r * 0.4, -r * 0.97, 0, -r * 1.05]);
/** A cut stone that looks at the viewer. */
const cutstone = (r, sides = 8, deep = 0.7) => put(lathe([r * 0.55, r * 0.42, r, 0, 0, -r * deep], sides), [0, 0, 0], [90, 0, 0]);
const HEART = smoothOutline(sym([0, 13, 6, 21, 17, 25, 28, 17, 29, 2, 17, -17, 0, -35]), 4);
/** The front of a suit of armour. */
const TORSO = sym([...curve([9, 33, 13, 38, 25, 37]), ...curve([25, 37, 23, 25, 28, 14]), ...curve([28, 14, 24, -4, 21, -20, 24, -34]), ...curve([24, -34, 12, -39, 0, -41])]);
const chest = (x, y) => 4.5 * Math.exp(-(((abs(x) - 12) / 9) ** 2) - ((y - 15) / 12) ** 2) - 1.6 * Math.exp(-((x / 1.6) ** 2)) - 1.3 * Math.exp(-(((y + 1 + abs(x) * 0.25) / 1.6) ** 2));
/** What swords have below the blade: the guard at y = 0, grip and pommel. */
const hilt = ({ w = 14, long = 22, bend = 4, guard = gold, grip = wrap, stone = guard } = {}) => [
  [union([tube([[-w, bend, 0], [-w * 0.5, 0, 0], [0, -1, 0], [w * 0.5, 0, 0], [w, bend, 0]], [1.7, 2.3, 3.6, 2.3, 1.7]), ball([-w, bend, 0], 2.9), ball([w, bend, 0], 2.9)], 1), guard],
  [cyl([0, -2, 0], [0, -long, 0], 2.9, 2.5), grip],
  [union([ring([0, -4, 0], 2.7, 1.1), ring([0, -long, 0], 2.4, 1.3)]), guard],
  [ball([0, -long - 3.6, 0], 4.1), stone],
];

// --- the items ---------------------------------------------------------------------------------------------------

const ACROSS = [-16, 26, -45]; // from the lower left to the upper right, turned a little out of the picture

const sange = () => {
  const outline = [...curve([6, 0, 8, 14, 14, 30, 17, 44, 12, 58, -1, 72]), -4, 60, -11, 57, -8, 48, -14, 43, -9, 34, -13, 28, -8, 20, -10, 14, -6, 8, -6, 0];
  return [
    [sharp(outline, 2.8, 0.6), steel], [inlay(outline, 3.4, 3), metal('#8a1a14', 0.32)],
    [mark([0, 10, 3, 16, -1, 20, 4, 27, 0, 33, 6, 40, 1, 46], 3.1, 0.75), light('#ff7a3a', 2)],
    ...hilt({ w: 13, bend: 6, grip: { ...wrap, c: '#5a2018' }, stone: gem('#ff2a1a', 0.5) }),
  ];
};
const yasha = () => {
  const outline = band([1, 0, 4, 20, 2, 44, -11, 74], [4.4, 5.2, 5.4, 4.4, 0.1], 10);
  return [
    [sharp(outline, 2.4, 0.55), silver], [inlay(outline, 2.6, 2.5), metal('#1f9a4a', 0.26)],
    [mark([2.5, 8, 4, 20, 3.4, 32, 1, 46], 2.6, 0.6), light('#b6ff8a', 1.8)],
    [sharp(band([4, 2, 13, 5, 17, 14], [3, 3, 0.2]), 1.8), gold], [sharp(band([-4, 2, -12, -2, -14, -10], [3, 3, 0.2]), 1.8), gold],
    ...hilt({ w: 6, bend: 1, grip: { ...wrap, c: '#1d4a34' }, stone: gem('#2aff6a', 0.4) }),
  ];
};

/** The face of a mask with burning eyes. */
const demon = (skin, eyes, mat = metal(skin, 0.32)) => {
  const face = puff(smoothOutline(sym([0, 33, 13, 33, 24, 22, 26, 6, 20, -10, 16, -24, 8, -34, 0, -37]), 4), 13, 17, (x, y) => 5 * Math.exp(-((x / 4.4) ** 2) - ((y + 2) / 9) ** 2) + 3 * Math.exp(-(((abs(x) - 13) / 7) ** 2) - ((y + 5) / 5) ** 2) + 3 * Math.exp(-(((y - 14 - abs(x) * 0.35) / 4) ** 2)));
  const holes = union([...[1, -1].map((k) => ell([11.6 * k, 7, 14], [7, 3.2, 12], [0, 0, 20 * k])), ell([0, -17, 14], [11.4, 3.8, 11])]);
  return [[cut(face, holes, 1), { ...mat, c: skin }], [ell([0, -4, 2], [21, 26, 5]), { c: '#12060a', rough: 0.9 }], ...pair((k) => [[ell([11.4 * k, 6.6, 7.4], [4.4, 2.2, 2], [0, 0, 20 * k]), light(eyes, 2.4)]])];
};

// for Battle Fury: metal that still glows, the outline of one of its two blades and the glowing edge of it
const lava = { ...iron, vein: { c: '#ff8a1a', size: 9, thin: 15, glow: 1.9 } };
const axeHead = smoothOutline([2, 14, 12, 20, 22, 36, 34, 30, 40, 14, 40, -6, 32, -24, 20, -32, 12, -16, 2, -10], 5);
const rim = band([22, 36, 35, 29, 42, 13, 41, -8, 32, -25, 20, -33], [0.5, 3.4, 4.4, 4.4, 3.4, 0.5], 6);
export const SHAPES = {
  // weapons
  ogre_blade: { glow: '#ff4a24', turn: ACROSS, parts: put(sange(), [0, -24, 0]) },
  swift_blade: { glow: '#3fe06a', turn: ACROSS, parts: put(yasha(), [0, -24, 0]) },
  sange_yasha: { glow: '#ff5a24', glow2: '#3fe06a', turn: [-8, 0, 0], parts: [...put(sange(), [13, -17, 4], [0, 14, 43], 0.94), ...put(yasha(), [-13, -17, -5], [0, -14, -43], 0.94)] },
  fury_axe: {
    glow: '#ff6a1a', turn: [-12, 18, -42], parts: put([
      [cyl([0, -60, 0], [0, 26, 0], 3.2, 3.6), { ...wood, c: '#7a5a24' }], [union([ring([0, -20, 0], 3.4, 1.4), ring([0, -56, 0], 3.4, 2)]), gold],
      ...pair((k) => put([
        [sharp(axeHead, 3.6, 0.4), lava], [sharp(rim, 2.2, 0.8), { c: '#ffb03a', rough: 0.25, glow: 1.5 }],
      ], [0, 12, 0], [0, k > 0 ? 0 : 180, 0])),
      [union([box([0, 12, 0], [7, 14, 5.6], 2), spike([0, 24, 0], [0, 46, 0], 4.4)], 2), gold], [put(cutstone(5, 6), [0, 13, 6]), gem('#ff3a1a', 0.8)],
    ], [-2, -2, 0], [0, 0, 0], 0.9),
  },
  crystal_edge: {
    glow: '#ff7a5c', turn: ACROSS, parts: put([
      [lathe([0, 72, 5, 56, 7.4, 28, 4.4, 0], 5), gem('#ff6a4a', 0.1, 18)], [put(lathe([0, 40, 4, 28, 2, 0], 5), [4, 1, 1], [0, 20, -14]), gem('#ffb49c', 0.12, 20)],
      [put(lathe([0, 34, 4, 22, 2, 0], 5), [-5, 1, 1], [0, 50, 18]), gem('#ff6a50', 0.16, 20)], [put(lathe([0, 22, 3, 14, 2, 0], 5), [8, 2, 2], [0, 0, -36]), gem('#ff8a70', 0.16, 20)],
      ...hilt({ w: 13, bend: -5, stone: gem('#ff8a70', 0.3) }),
    ], [0, -24, 0]),
  },
  executioner: {
    glow: '#ff4a30', turn: [-22, 18, -45], parts: put([
      [box([0, -6, -1], [3.6, 40, 3.4], 1.4), wood], [box([0, -34, -2.5], [4.6, 13, 5], 2), wood], [box([0, 22, 0], [5.4, 9, 4.6], 1.4), gold],
      [sharp(band([0, 26, 20, 28, 36, 16, 42, -2], [5, 5, 3.6, 0.4], 9), 2.8), metal('#8a2a22')], [sharp(band([0, 26, -20, 28, -36, 16, -42, -2], [5, 5, 3.6, 0.4], 9), 2.8), metal('#8a2a22')],
      [sharp([14, 31, 24, 42, 26, 28], 1.8), steel], [sharp([-14, 31, -24, 42, -26, 28], 1.8), steel],
      [union([cap([41, 0, 0], [0, -14, 3], 0.5), cap([-41, 0, 0], [0, -14, 3], 0.5)]), { c: '#efe6d0', rough: 0.5 }],
      [cyl([0, -14, 5], [0, 40, 5], 1.1), bone], [put(sharp([0, 14, 5, 0, 0, 3, -5, 0], 1.8), [0, 40, 5]), light('#ff5a3a', 1.5)], [put(lathe([0, 4, 4, 0, 0, -4], 6), [0, 22, 5], [90, 0, 0]), gem('#ff2a1a', 0.7)],
    ], [0, -2, 0]),
  },
  corruptor: {
    glow: '#b03ae0', glow2: '#ff2a3a', turn: [-8, 14, -38], parts: put([
      [sharp(band([-2, 0, -8, 20, -8, 40, 4, 58, 24, 62, 38, 50], [6, 9, 11, 11, 7, 0.2], 10), 3, 0.5), { ...silver, c: '#e8dcdc' }],
      [inlay(band([-4, 4, -10, 22, -10, 40, 2, 54, 20, 57, 32, 50], [2.6, 5, 6.4, 6, 3.6, 0.2], 10), 3.8, 3.2), { c: '#d4101c', rough: 0.15, glow: 0.45 }],
      [sharp(band([4, 2, 14, 16, 12, 34], [4, 3.6, 0.2]), 2.4), { c: '#b00c18', rough: 0.2, glow: 0.25 }], [sharp(band([-6, 10, -20, 18, -24, 32], [3, 3, 0.2]), 2.2), { c: '#b00c18', rough: 0.2, glow: 0.25 }],
      ...hilt({ w: 10, bend: -8, guard: { ...iron, c: '#6a1a20' }, grip: { ...wrap, c: '#8a1a1a' }, stone: gem('#ff1a4a', 0.6) }),
    ], [-6, -24, 0]),
  },
  skullcracker: {
    glow: '#e03a24', turn: [-10, 30, -40], parts: put([
      [cyl([0, -60, 0], [0, 8, 0], 4, 4.4), { ...wrap, c: '#4a2a5a' }], [union([ring([0, -58, 0], 4.2, 2.4), ring([0, 4, 0], 5.4, 2.6)]), iron],
      [box([0, 27, 0], [13, 15, 13], 3), iron], ...pair((k) => [[box([23 * k, 27, 0], [10, 19, 17], 4), { ...silver, c: '#b8bcc4', rough: 0.45, vein: { c: '#8a1008', size: 13, thin: 7, glow: 0.15 } }]]),
      // the skull on the front
      [union([ball([0, 31, 15], 9), box([0, 22, 15], [5, 4, 4], 2)], 3), bone], ...pair((k) => [[ball([3.8 * k, 31, 23], 2.6), { c: '#160808', rough: 0.9 }]]), [ball([0, 25.5, 23], 1.4), { c: '#160808', rough: 0.9 }],
    ], [-2, -2, 0], [0, 0, 0], 0.98),
  },

  storm_edge: {
    glow: '#5aa8ff', turn: ACROSS, parts: put([
      [sharp([...curve([5, 0, 6, 16, 5, 34, 12, 48, 14, 70]), ...curve([14, 70, 0, 62, -7, 48, -5, 26, -5, 0])], 2.6, 0.5), silver],
      [inlay([...curve([5, 0, 6, 16, 5, 34, 12, 48, 14, 70]), ...curve([14, 70, 0, 62, -7, 48, -5, 26, -5, 0])], 2.8, 2.7), metal('#1f5fb8', 0.24)],
      [union([bolt([-8, -4, 5], [15, 70, 5], 3, 1), bolt([10, 4, 6], [-12, 58, 6], 8, 0.8), bolt([4, 30, 6], [26, 46, 4], 5, 0.7, 5, 5), bolt([-2, 44, 6], [-20, 34, 4], 6, 0.6, 5, 5)]), light('#a4dcff', 3)],
      [sharp(band([4, 1, 13, 3, 18, 13], [3.4, 3, 0.2]), 2), silver], [sharp(band([-4, 1, -13, 3, -18, 13], [3.4, 3, 0.2]), 2), silver],
      ...hilt({ w: 6, bend: 1, guard: silver, grip: { ...wrap, c: '#22406e' }, stone: gem('#3a9aff', 0.3) }),
    ], [0, -23, 0], [0, 0, 0], 1.08),
  },
  thunderlord: {
    glow: '#58c8ff', turn: [-18, 30, -36], sparks: 24, parts: put([
      [box([0, 26, 0], [25, 14.5, 13], 3.4), steel], [union([box([-19, 26, 0], [3, 16, 14.5], 2), box([19, 26, 0], [3, 16, 14.5], 2)]), gold], [box([0, 26, 0], [5.4, 15.6, 14], 2), gold],
      [mark([-11, 34, -15, 27, -10, 27, -14, 18], 13.1, 0.9), light('#8fe6ff', 2.6)], [mark([14, 34, 10, 27, 15, 27, 11, 18], 13.1, 0.9), light('#8fe6ff', 2.6)], [put(cutstone(5, 6), [0, 26, 14.6]), gem('#2ab8ff', 0.8)],
      [cyl([0, 12, 0], [0, -40, 0], 3.6, 3.2), wrap], [union([ring([0, 9, 0], 4, 2), ring([0, -40, 0], 3.4, 1.9), lathe([0, -52, 4.4, -46, 3, -41])]), gold],
      [union([bolt([-26, 40, 8], [-44, 10, 6], 2, 1, 5), bolt([25, 38, 10], [46, 52, 0], 4, 1, 5, 6), bolt([26, 16, 10], [30, -18, 4], 7, 0.9, 5, 6), bolt([-6, 42, 6], [-26, 56, 0], 9, 0.8, 4, 6), bolt([-20, 12, 14], [6, -14, 8], 12, 0.8, 4, 6)]), light('#a8ecff', 3.2)],
    ], [-3, -4, 0]),
  },
  truestrike: {
    glow: '#ffb03a', turn: [-12, 24, -45], parts: [
      [cyl([0, -40, 0], [0, 40, 0], 4.4), { c: '#8a1c16', rough: 0.25, grain: 'cloud' }],
      ...pair((k) => [[union([lathe([0, 64 * k, 6, 61 * k, 7, 56 * k, 7, 44 * k, 5.6, 41 * k, 5.6, 37 * k, 7, 35 * k, 6, 31 * k, 4.6, 30 * k], 0, 0.5), ring([0, 26 * k, 0], 4.8, 1.2)]), gold]]),
      ...pair((k) => [[union(around(6, (a) => spike([sin(a) * 7, 46 * k, cos(a) * 7], [sin(a) * 7, 55 * k, cos(a) * 7], 1.5))), light('#ffd86a', 1.4)]]),
      [tube(Array.from({ length: 13 }, (_, i) => [sin(i * 1.05) * 5.2, -24 + i * 4, cos(i * 1.05) * 5.2]), [1.1, 1.1]), gold],
      [ring([0, 0, 0], 20, 1.1, [70, 0, 18]), light('#ffd05a', 1.5)], [ring([0, 0, 0], 26, 0.7, [100, 0, 30]), light('#ffb03a', 1.2)],
    ],
  },
  windrider: {
    glow: '#48e080', turn: [-6, 18, -24], parts: put([
      ...pair((k) => {
        const up = smoothOutline([3, 6, 9, 20, 22, 37, 42, 44, 45, 32, 36, 16, 22, 4, 8, -1].map((v, i) => (i % 2 ? v : v * k)), 5);
        const low = smoothOutline([4, -2, 16, -2, 30, -8, 35, -22, 27, -38, 20, -26, 9, -14].map((v, i) => (i % 2 ? v : v * k)), 5);
        return [[sharp(up, 2.6, 0.4), metal('#2c9a58')], [inlay(up, 3.6, 2.7), { c: '#2fc268', rough: 0.2, glow: 0.12, grain: 'cloud', vein: { c: '#0c5a30', size: 7, thin: 9, glow: 0 } }],
          [sharp(low, 2.4, 0.4), metal('#1f7f62')], [inlay(low, 3.2, 2.5), { c: '#1fa07c', rough: 0.2, glow: 0.12, grain: 'cloud', vein: { c: '#0a4a3c', size: 7, thin: 9, glow: 0 } }],
          [tube([[2 * k, 24, 1], [6 * k, 36, 2], [15 * k, 47, 2]], [0.9, 0.7]), gold], [ball([15 * k, 47, 2], 1.7), gold], [ball([33 * k, 33, 2.6], 3), light('#e8ff9a', 1)]];
      }),
      [lathe([0, 27, 2.8, 23, 2.6, 18, 4.4, 12, 4.6, 3, 3.4, -4, 3.8, -12, 2.6, -26, 0, -44]), gold], [put(cutstone(3, 6), [0, 8, 4.4]), gem('#2aff7a', 0.6)],
    ], [2, -3, 0], [0, 0, 0], 0.88),
  },
  eye_of_winter: {
    glow: '#6ad0ff', turn: [8, -16, 8], parts: [
      ...around(10, (a, i) => [put(lathe([0, i % 2 ? 46 : 38, 4.4, 30, 5.4, 14, 3, 6], 5), [0, 0, -5], [0, 0, (a * 180) / PI]), gem(i % 2 ? '#5ac0f4' : '#86d6fa', 0.03, 18)], 0.2),
      [ball([0, 0, 0], 23), { c: '#5f9ec8', rough: 0.12, grain: 'cloud', vein: { c: '#d8f6ff', size: 9, thin: 14, glow: 0.5 } }],
      [ell([0, 0, 13], [14.5, 14.5, 12]), { c: '#0a5cd8', rough: 0.08, glow: 0.5, vein: { c: '#7fe4ff', size: 4, thin: 7, glow: 0.8 } }], [ell([0, 0, 18], [3.4, 11, 8.4]), { c: '#020a16', rough: 0.05 }],
      [ring([0, 0, 13], 15.4, 1.7, [90, 0, 0]), silver],
    ],
  },
  sunfire: {
    glow: '#ffc23a', turn: [-12, 20, -45], rays: 1.1, sparks: 26, parts: put([
      [sharp([...curve([6, 0, 7.4, 26, 7, 52]), 0, 76, ...curve([-7, 52, -7.4, 26, -6, 0])], 2.8, 0.5), metal('#f0cf86', 0.18)], [inlay([4, 0, 5, 50, 0, 68, -5, 50, -4, 0], 1.6, 2.9), light('#ffe08a', 1.3)],
      [union(around(12, (a, i) => put(sharp([3, 8, 0, i % 2 ? 24 : 18, -3, 8], 1.8), [0, 2, 0], [0, 0, (a * 180) / PI]))), gold], [put(lathe([0, 5, 8, 4, 10.4, 0, 8, -4, 0, -5]), [0, 2, 0], [90, 0, 0]), gold], [put(cutstone(6, 8), [0, 2, 5]), gem('#ffb02a', 0.9)],
      ...hilt({ w: 4, bend: 0, long: 24, grip: { ...wrap, c: '#8a4a1c' } }),
    ], [0, -24, 0], [0, 0, 0], 1.05),
  },
  shadow_blade: {
    glow: '#9468ff', turn: ACROSS, smoke: 2.4, parts: put([
      [sharp([...curve([5, 0, 8, 18, 7, 38, -3, 58, -14, 74]), ...curve([-14, 74, -8, 56, -4, 42]), -9, 38, -4, 30, -8, 24, -4, 17, -5, 0], 2.6, 0.5), metal('#3a3058', 0.22)],
      [inlay([...curve([5, 0, 8, 18, 7, 38, -3, 58, -14, 74]), ...curve([-14, 74, -8, 56, -3, 40, -2, 20, -4, 0])], 2.8, 2.7), { c: '#120c24', rough: 0.2, vein: { c: '#9a6aff', size: 7, thin: 12, glow: 1.8 } }],
      [sharp(band([4, 0, 14, -3, 20, 8], [3.4, 3.2, 0.2]), 2), metal('#5a4a8a')], [sharp(band([-4, 0, -14, -3, -20, 8], [3.4, 3.2, 0.2]), 2), metal('#5a4a8a')],
      ...hilt({ w: 6, bend: 0, guard: metal('#5a4a8a'), grip: { ...wrap, c: '#2c2244' }, stone: gem('#8a4aff', 0.5) }),
    ], [0, -24, 0], [0, 0, 0], 1.08),
  },
  vampire_blade: {
    glow: '#ff3040', turn: [6, -14, 0], parts: put([
      [tube([[-30, -8, -2], [-28, 12, 2], [-14, 27, 6], [0, 30, 8], [14, 27, 6], [28, 12, 2], [30, -8, -2]], [4, 8, 9, 9, 9, 8, 4]), metal('#6e1420', 0.34)],
      [tube([[-29, -10, -2], [-20, -28, 4], [0, -36, 7], [20, -28, 4], [29, -10, -2]], [4, 7, 8, 7, 4]), metal('#6e1420', 0.34)],
      ...pair((k) => [[tube([[17 * k, 22, 9], [20 * k, 6, 13], [15 * k, -12, 12]], [5.4, 4.2, 0.4]), bone]]), ...pair((k) => [[tube([[12 * k, -30, 10], [15 * k, -20, 12], [11 * k, -6, 11]], [4.2, 3.2, 0.4]), bone]]),
      [union([-7.5, 0, 7.5].flatMap((x) => [spike([x, 23, 11], [x, 11, 11], 2.9), spike([x * 0.75, -29, 12], [x * 0.75, -20, 12], 2.3)])), bone],
      ...pair((k) => [[tube([[22 * k, 24, 0], [36 * k, 34, -3], [40 * k, 50, -4]], [5.4, 3.8, 0.4]), iron]]), [tube([[-26, 17, 8], [-13, 33, 12], [0, 37, 14], [13, 33, 12], [26, 17, 8]], [1.5, 2]), gold],
      [put(cutstone(5.4, 6), [0, 35, 16]), gem('#ff1a2a', 0.6)], [ell([0, -4, -8], [25, 24, 5]), { c: '#4a0208', rough: 0.6, glow: 0.35 }],
    ], [0, -2, 0], [0, 0, 0], 0.98),
  },

  // staffs and other things for casters
  sages_focus: {
    glow: '#4aa0ff', turn: ACROSS, parts: put([
      [cyl([0, -58, 0], [0, 12, 0], 2.9, 3.2), { ...wood, c: '#3c3a5e' }], [union([ring([0, -30, 0], 3, 1.3), ring([0, 2, 0], 3.2, 1.3), lathe([3, 18, 5.4, 14, 5.4, 9, 3, 6]), ring([0, -56, 0], 3, 1.9)]), silver],
      [put(sharp(moon(23, 18.5, 9), 3.4, 0.6), [0, 38, 0]), silver], [put(inlay(moon(23, 18.5, 9), 1.7, 3.5), [0, 38, 0]), light('#5ab4ff', 0.9)], [ball([0, 45, 0], 9.6), { c: '#2a7ad8', rough: 0.1, glow: 0.7, vein: { c: '#dff4ff', size: 5, thin: 9, glow: 1.2 } }],
      [cyl([0, -22, 0], [0, -8, 0], 3.7), { ...wrap, c: '#24406e' }],
    ], [0, -6, 0]),
  },
  force_staff: {
    glow: '#3ad0ff', turn: ACROSS, parts: put([
      [cyl([0, -58, 0], [0, 12, 0], 2.9, 3.2), metal('#4a6a80', 0.3)], [union([ring([0, -34, 0], 3, 1.4), ring([0, -8, 0], 3.2, 1.4), lathe([3, 17, 6, 13, 6, 8, 3, 4])]), gold],
      ...pair((k) => [[sharp(band([2 * k, 12, 13 * k, 18, 15 * k, 32, 7 * k, 44], [3.6, 4, 3.4, 0.2]), 2.6), gold]]),
      [ball([0, 27, 0], 7.6), { c: '#1ab0f0', rough: 0.1, glow: 1, vein: { c: '#e0fbff', size: 4, thin: 8, glow: 1.4 } }],
      ...[[44, 13], [55, 10.5], [65, 8]].map(([y, w], i) => [sharp([0, y + 8, w, y - 2, w, y - 7, 0, y + 2, -w, y - 7, -w, y - 2], 1.6), light('#7fe8ff', 1.7 - i * 0.3)]),
      [cyl([0, -28, 0], [0, -14, 0], 3.8), { ...wrap, c: '#3a4a5a' }],
    ], [0, -9, 0]),
  },
  cyclone_scepter: {
    glow: '#a8ecff', turn: [-10, 18, -34], smoke: 1.8, parts: put([
      [cyl([0, -56, 0], [0, -14, 0], 3, 3.4), metal('#8fa4b8', 0.24)], [union([ring([0, -54, 0], 3, 2), ring([0, -34, 0], 3.2, 1.4), lathe([4, -6, 8, -11, 6, -16, 3, -20])]), gold], [cyl([0, -50, 0], [0, -38, 0], 3.7), { ...wrap, c: '#3d566e' }],
      [tube(Array.from({ length: 46 }, (_, i) => { const t = i / 45; return [sin(i * 0.72) * (3 + t * 23) + t * 5, -8 + t * 54, cos(i * 0.72) * (3 + t * 23)]; }), [1.4, 2, 2.7, 3]), { c: '#7fb8cc', rough: 0.3, glow: 0.14 }],
      [tube(Array.from({ length: 34 }, (_, i) => { const t = i / 33; return [sin(i * 0.8 + 3) * (3 + t * 19) + t * 4, -7 + t * 54, cos(i * 0.8 + 3) * (3 + t * 19)]; }), [0.8, 1, 1.1]), light('#a8f0ff', 1.3)],
    ], [-6, -2, 0], [0, 0, 0], 0.9),
  },
  aether_lens: {
    glow: '#6aa8ff', turn: [-14, 20, -45], parts: put([
      [ring([0, 22, 0], 24, 3.4, [90, 0, 0]), gold], [ring([0, 22, 3], 20.4, 1, [90, 0, 0]), silver], [ell([0, 22, 0], [21, 21, 6]), gem('#2f6fc0', 0.04, 22)],
      ...around(4, (a) => [put(sharp([0, 8, 3, 0, 0, -3, -3, 0], 2.6), [sin(a) * 28, 22 + cos(a) * 28, 0], [0, 0, (-a * 180) / PI]), gold]), ...around(4, (a) => [ball([sin(a) * 24, 22 + cos(a) * 24, 3.6], 2.1), gem('#4a9aff', 0.6)], PI / 4),
      [sharp([0, 34, 1.6, 23.6, 12, 22, 1.6, 20.4, 0, 10, -1.6, 20.4, -12, 22, -1.6, 23.6].map((v, i) => (i % 2 ? v + 3 : v - 4)), 6.6, 3), light('#e8f6ff', 1.2)],
      [cyl([0, -6, 0], [0, -44, 0], 3, 3.8), wrap], [union([lathe([3, 0, 5.6, -4, 4.4, -9, 3, -10]), ring([0, -28, 0], 3.6, 1.2), lathe([3, -42, 5, -45, 3.6, -49, 0, -52])]), gold],
    ], [0, 2, 0]),
  },
  ruin_rod: {
    glow: '#ff3a24', turn: ACROSS, parts: put([
      [cyl([0, -58, 0], [0, 10, 0], 3.4, 4), metal('#5a1c1c', 0.36)], [union([ring([0, -56, 0], 3.4, 2.2), ring([0, -36, 0], 3.6, 1.4), ring([0, -12, 0], 3.8, 1.4), lathe([4, 16, 7.4, 11, 5.6, 5, 4, 3])]), gold],
      ...around(3, (a) => [tube([[sin(a) * 5, 12, cos(a) * 5], [sin(a) * 13, 22, cos(a) * 13], [sin(a) * 11, 35, cos(a) * 11], [sin(a) * 5, 43, cos(a) * 5]], [2.8, 2.8, 2, 0.4]), gold], 0.5),
      [put(drop(9, 20), [0, 25, 0]), gem('#ff2a14', 0.9, 14)], [cyl([0, -32, 0], [0, -16, 0], 4.3), { ...wrap, c: '#3a1814' }],
      [union([bolt([0, 40, 2], [-24, 56, 4], 21, 1.1, 5, 6), bolt([2, 40, 4], [6, 72, 0], 23, 1.2, 5, 7), bolt([4, 34, 6], [28, 46, 2], 28, 1, 5, 6), bolt([-5, 26, 9], [-22, 14, 6], 29, 0.8, 4, 5)]), light('#ff8a5a', 3)],
    ], [0, -7, 0]),
  },
  thornbloom: {
    glow: '#ff5aa8', turn: [-8, 12, -10], parts: put([
      [tube([[4, -8, -4], [1, -24, -2], [-6, -40, 0], [-4, -58, 0]], [2.6, 2.2, 2.6]), { c: '#2f6a34', rough: 0.5, grain: 'wood' }], [union([[3, -18, 1, 9, -13], [-3, -30, -1, -11, -27], [-6, -42, -1, 0, -37]].map(([x, y, , a, b]) => spike([x, y, 0], [a, b, 3], 1.7))), { c: '#7a9a3a', rough: 0.4 }],
      ...[[1, 34, -40], [-1, 26, -34]].map(([k, l, y]) => [put(puff(band([0, 0, l * 0.5 * k, 8, l * k, 2], [0.4, 7, 0.2]), 2, 5, (x) => sin(x * 0.9) * 0.3), [-4, y, 2], [-30, 0, 0]), { c: '#3c8a44', rough: 0.4, grain: 'cloth' }]),
      ...around(5, (a, i) => [put(puff(smoothOutline([-2.5, 0, -13, 16, -13, 30, -3, 41, 3, 41, 13, 30, 13, 16, 2.5, 0], 5), 3.4, 10, (x, y) => -1.6 * Math.exp(-((x / 2) ** 2)) + sin(y * 0.7 + abs(x) * 0.4) * 0.25), [0, 6, (i % 2) * 2], [18, 0, (a * 180) / PI]), { c: '#d83c86', rough: 0.45, grain: 'cloth', glow: 0.05 }]),
      ...around(5, (a) => [put(puff(smoothOutline([-1.5, 0, -8, 10, -7, 20, 0, 25, 7, 20, 8, 10, 1.5, 0], 5), 3, 7), [0, 6, 5], [30, 0, (a * 180) / PI]), { c: '#8c1c78', rough: 0.4, grain: 'cloth', glow: 0.12 }], PI / 5),
      [ball([0, 6, 9], 5.4), { c: '#ffd86a', rough: 0.3, glow: 0.7 }], [union(around(7, (a) => ball([sin(a) * 8, 6 + cos(a) * 8, 13], 1.5))), light('#ffe8a0', 1.1)],
    ], [0, 3, 0], [0, 0, 0], 0.92),
  },
  hex_scythe: {
    glow: '#4ad8f0', turn: [-12, 16, 40], smoke: 1.6, parts: put([
      [tube([[3, -64, 0], [-2, -32, 0], [2, -2, 0], [0, 20, 0]], [3.4, 4, 4.6]), { ...wood, c: '#a8742c' }], [union([ring([2, -58, 0], 3.6, 1.8), ring([-1.4, -12, 0], 4.4, 2.6), ring([0, 10, 0], 5, 2)]), metal('#3a2c22', 0.4)],
      // a ram's skull with curled horns
      [puff(smoothOutline([-6, 14, 8, 14, 12, 28, 10, 40, -2, 44, -14, 38, -30, 26, -28, 20, -12, 22], 5), 8, 8), bone],
      [tube([[4, 40, 9], [20, 48, 10], [30, 36, 11], [24, 22, 12], [11, 23, 13], [11, 33, 13], [17, 34, 13]], [7.6, 7, 6, 4.8, 3.6, 2.6, 1]), { c: '#6a4a34', rough: 0.4, grain: 'wrap' }],
      [ball([-5, 33, 9], 3.2), light('#7af4ff', 1.8)],
      // the blade of cold light below the skull
      [sharp(band([-6, 14, -22, 14, -36, 2, -40, -16, -34, -32], [4, 9, 9, 5, 0.2], 8), 2.2, 0.5), { c: '#4ac8e0', rough: 0.15, glow: 0.7, vein: { c: '#e8ffff', size: 7, thin: 10, glow: 1.4 } }],
    ], [4, 2, 0], [0, 0, 0], 0.95),
  },
  // a blue sphere with swirls of light inside and two rings around it
  linkens_sphere: {
    glow: '#3aa8ff', turn: [0, 0, 0], sparks: 30, smoke: 1.8, parts: [
      [ball([0, 0, 0], 30), { c: '#1f62c8', rough: 0.05, gem: 40, glow: 0.22, vein: { c: '#8fe4ff', size: 11, thin: 12, glow: 1.1 } }],
      [tube([[-18, -14, 24], [-8, 6, 31], [6, 12, 31], [20, 4, 24]], [0.6, 2.6, 2.6, 0.6]), light('#e4fbff', 1.6)],
      [tube([[16, -18, 24], [-2, -10, 31], [-8, 6, 31], [-2, 22, 22]], [0.6, 2.4, 2.4, 0.6]), light('#c49aff', 1.5)],
      [tube([[-2, -24, 20], [6, -4, 32], [4, 14, 30], [-10, 20, 22]], [0.6, 2.2, 2.2, 0.6]), light('#a8e8ff', 1.5)],
      [ring([0, 0, 0], 37, 1.5, [90, 0, 0]), light('#5ac8ff', 1.3)], [ring([0, 0, 0], 43, 0.6, [82, 0, 12]), light('#3a88ff', 1.6)],
    ],
  },
  core_of_echoes: {
    glow: '#e05aff', turn: [10, -18, 6], sparks: 24, parts: [
      [put(lathe([13, 13, 25, 4, 25, -4, 0, -20], 8), [0, 0, 0], [90, 0, 0]), gem('#a02ad8', 0.12, 24)], [ring([0, 0, 0], 31, 2.6, [90, 0, 0]), gold],
      ...around(4, (a) => [union([tube([[sin(a) * 40, cos(a) * 40, 0], [sin(a) * 32, cos(a) * 32, 3], [sin(a) * 20, cos(a) * 20, 12]], [3.4, 3.4, 0.8]), spike([sin(a) * 34, cos(a) * 34, 0], [sin(a) * 46, cos(a) * 46, 0], 3)], 1.5), gold], PI / 4),
      ...around(4, (a) => [put(cutstone(4, 6), [sin(a) * 31, cos(a) * 31, 2.6]), gem('#7a3aff', 0.6)]), [ring([0, 0, 0], 41, 0.8, [104, 0, 12]), light('#f0a0ff', 1.6)],
    ],
  },
  archmage_scepter: {
    glow: '#4aa8ff', turn: ACROSS, parts: put([
      [cyl([0, -58, 0], [0, 8, 0], 3, 3.4), metal('#28508c', 0.28)], [union([ring([0, -54, 0], 3, 2.2), ring([0, -32, 0], 3.2, 1.4), ring([0, -8, 0], 3.4, 1.5), lathe([3, 18, 8, 13, 6, 8, 4, 3, 5, -1, 3, -3])]), gold],
      ...pair((k) => put(wing(k, [30, 27, 21], 62, 8, 4.6), [5 * k, 14, 0])), [put(lathe([0, 26, 8, 9, 9, 0, 0, -14], 6), [0, 32, 2]), gem('#3a9cff', 0.45, 18)],
      [ring([0, 32, 2], 12.4, 1, [76, 0, 0]), light('#a8dcff', 1.6)], [cyl([0, -28, 0], [0, -12, 0], 3.9), { ...wrap, c: '#26344e' }],
    ], [0, -5, 0]),
  },

  // armour
  hood: {
    glow: '#a070ff', turn: [4, -20, 0], parts: (() => {
      const cowl = union([ell([0, 11, -2], [26, 32, 25]), ell([-1, 37, -12], [11, 13, 11]), folds(lathe([12, -10, 20, -17, 33, -28, 41, -44, 42, -54], 0, 1), 8, 1.7, -12, -34)], 9);
      const face = ell([0, 5, 21], [18, 25, 25]);
      return [
        [cut(cowl, face, 2), cloth('#4c3290')], [seam(cowl, face, 1.8), gold], [ell([0, 3, -5], [19, 25, 13]), { c: '#07040e', rough: 0.9 }],
        ...pair((k) => [[ell([6.4 * k, 8, 8], [3.4, 1.5, 1.6], [0, 0, 18 * k]), light('#d8b4ff', 2)]]),
        [put(ring([0, 0, 0], 6.4, 1.6, [90, 0, 0]), [0, -25, 23], [-34, 0, 0]), gold], [put(cutstone(5.6, 6), [0, -25, 23], [-34, 0, 0]), gem('#a04aff', 0.6)],
      ];
    })(),
  },
  bulwark: {
    glow: '#ff9a4a', turn: [6, -20, 0], parts: (() => {
      const rim = smoothOutline(sym([0, 40, 14, 37, 32, 38, 34, 18, 30, -6, 18, -28, 0, -44]), 5);
      const body = puff(rim, 9, 26);
      const quarter = (x, y) => half(half(body, [0, 0, 0], [-x, 0, 0]), [0, 4, 0], [0, -y, 0]);
      return [
        [quarter(1, 1), metal('#a83a1c', 0.34)], [quarter(-1, -1), metal('#a83a1c', 0.34)], [quarter(-1, 1), steel], [quarter(1, -1), steel],
        [frame(rim, 2.2, 5), gold], [union([box([0, -2, 8.4], [1.9, 41, 2], 0.8), box([0, 4, 8.4], [33, 1.9, 2], 0.8)]), gold],
        [put(lathe([0, 7, 6, 5, 9, 1, 10, 0]), [0, 4, 8], [90, 0, 0]), gold], [put(cutstone(5, 8), [0, 4, 14]), gem('#ffa02a', 0.5)], [union([[27, 31], [-27, 31], [25, -8], [-25, -8], [0, -37]].map(([x, y]) => ball([x, y, 4], 2.2))), gold],
      ];
    })(),
  },
  frostguard: {
    glow: '#6ad4ff', turn: [6, -18, 0], parts: put((() => {
      const rim = sym([0, 36, 10, 40, 26, 30, 31, 12, 24, -14, 0, -42]);
      const ice = (x, y, turn, l, w) => [put(lathe([0, l, w * 0.8, l * 0.6, w, l * 0.15, w * 0.5, 0], 5), [x, y, 3], [14, 0, turn]), gem('#7ad4ff', 0.05, 18)];
      return [
        [sharp(rim, 7, 0.5), metal('#5f86a8', 0.24)], [inlay(rim, 4.4, 7.4), metal('#1f4a78', 0.28)], [sharp(sym([0, 24, 5, 12, 16, 6, 6, 0, 0, -26]), 9.6, 0.8), silver], [put(lathe([0, 14, 6, 4, 6, -2, 0, -12], 6), [0, 4, 9]), gem('#2ab0ff', 0.7)],
        ice(20, 30, -34, 24, 5.4), ice(27, 16, -62, 20, 4.6), ice(10, 37, -14, 18, 4.6), ice(-20, 30, 34, 26, 5.4), ice(-27, 16, 64, 18, 4.6), ice(-10, 37, 12, 16, 4.4), ice(26, -4, -104, 16, 4), ice(-26, -4, 106, 18, 4.2), ice(13, -28, -142, 15, 3.8), ice(-13, -28, 142, 14, 3.8),
        ...pair((k) => [[mark([14 * k, 22, 10 * k, 16, 16 * k, 10, 12 * k, 4], 7.5, 0.8), light('#a8ecff', 1.8)]]),
      ];
    })(), [0, -4, 0], [0, 0, 0], 0.86),
  },
  thorn_mail: {
    glow: '#ff6a3a', turn: [4, -22, 0], parts: put([
      [puff(TORSO, 13, 15, chest), metal('#5c4c48', 0.36)], [mark([-22, -16, 0, -22, 22, -16], 13, 1.6), bronze], [mark([-22, 4, 0, -4, 22, 4], 14.4, 1.4), bronze],
      ...pair((k) => [
        [ell([31 * k, 26, 0], [12, 10, 12], [0, 0, -24 * k]), metal('#5c4c48', 0.36)], [ring([31 * k, 24, 0], 11, 1.5, [0, 0, -24 * k]), bronze],
        [union([[32, 33, 0, 41, 54, -2], [39, 29, 2, 56, 40, 2], [40, 21, 4, 58, 20, 6], [25, 34, 2, 25, 52, 0]].map(([a, b, c, d, e, f]) => spike([a * k, b, c], [d * k, e, f], 4))), steel],
        [union([[14, 14, 14, 24, 26, 27], [16, -6, 11, 30, -10, 21], [12, -27, 10, 22, -39, 18]].map(([a, b, c, d, e, f]) => spike([a * k, b, c], [d * k, e, f], 3.8))), steel],
      ]),
      [put(cutstone(5, 6), [0, 2, 14.6]), gem('#ff4a1a', 0.7)], [tube([[-9, 33, 6], [-7, 27, 12], [0, 24, 13], [7, 27, 12], [9, 33, 6]], [1.8, 1.8]), bronze],
    ], [0, -2, 0], [0, 0, 0], 0.86),
  },
  spellbreaker: {
    glow: '#ffc24a', turn: [-14, 22, -50], parts: put([
      [cyl([0, -62, 0], [0, 10, 0], 4.2, 4.8), metal('#3a4150', 0.36)],
      [union([tube([[-5, -38, 3], [5, -28, 4], [-5, -16, 4], [5, -4, 4], [0, 6, 4]], [1.3, 1.6, 1.6, 1.6, 1.3]), tube([[5, -38, 3], [-5, -28, 4], [5, -16, 4], [-5, -4, 4], [0, 6, 4]], [1.3, 1.6, 1.6, 1.6, 1.3]), ring([0, -42, 0], 4.4, 2), ring([0, 10, 0], 5.4, 2.6), ball([0, -64, 0], 6)]), gold],
      // the head: a crowned beak that looks to the left, two blunt horns
      [puff(smoothOutline([-10, 10, -12, 24, -26, 24, -34, 16, -30, 30, -16, 40, 2, 44, 18, 38, 20, 24, 12, 10], 5), 8, 8), gold],
      [tube([[10, 30, 0], [26, 30, 0], [30, 18, 0]], [6, 5, 4]), metal('#59616e', 0.3)], [tube([[4, 40, 0], [10, 54, 0], [24, 58, 0]], [5, 3.6, 1]), gold], [tube([[-10, 38, 0], [-14, 52, 0], [-4, 60, 0]], [4.4, 3, 0.8]), gold],
      [union([ring([30, 18, 0], 4.4, 2.2, [0, 0, 70]), ring([-27, 20, 0], 3, 1.6, [0, 0, 40])]), gold],
      [put(cutstone(7, 8), [-6, 27, 9]), gem('#ff1a24', 0.9)], [ring([-6, 27, 9], 8.4, 1.8), gold],
    ], [2, -2, 0], [0, 0, 0], 0.9),
  },
  cuirass: {
    glow: '#ffb45a', turn: [4, -22, 0], parts: put([
      [puff(TORSO, 13, 15, (x, y, q) => chest(x, y) * 0.6 + (y < 4 ? 1.8 * abs(sin(((y - abs(x) * 0.12) * PI) / 7.6)) * q : 0)), gold], [mark([-22, 5, -10, 1, 0, -2, 10, 1, 22, 5], 14.2, 1.7), metal('#7a1f1c', 0.32)],
      ...pair((k) => [
        ...[[33, 27, 14, 11], [37, 17, 12.6, 8], [40, 8, 11, 7]].map(([x, y, a, b], i) => [ell([x * k, y, -i * 1.6], [a, b, 13 - i], [0, 0, -30 * k]), i % 2 ? metal('#7a1f1c', 0.32) : gold]),
        [sharp(band([24 * k, 32, 32 * k, 42, 46 * k, 50], [4.4, 5, 0.2]), 2.6), gold], [union([ball([33 * k, 30, 12], 2), ball([12 * k, 15, 18], 1.9)]), silver],
      ]),
      [put(lathe([0, 12, 6.4, 3, 0, -10], 6), [0, 13, 15]), gem('#ff3a2a', 0.6)], [ring([0, 13, 14.4], 9, 1.4, [90, 0, 0]), silver], [tube([[-9, 33, 6], [-7, 27, 12], [0, 24, 13], [7, 27, 12], [9, 33, 6]], [2.2, 2.2]), silver],
    ], [0, -2, 0], [0, 0, 0], 0.92),
  },
  titan_heart: {
    glow: '#ff4040', turn: [0, -14, -8], smoke: 1.4, parts: put([
      [union([ell([-9, 6, 0], [19, 21, 17], [0, 0, 18]), ell([11, 7, 1], [18, 19, 16], [0, 0, -22]), ell([1, -14, 0], [16, 24, 14], [0, 0, 10])], 9), { c: '#8c1216', rough: 0.22, grain: 'leather', vein: { c: '#ff6a3a', size: 11, thin: 17, glow: 1.7 } }],
      [union([tube([[-2, 16, 2], [-4, 32, 3], [6, 43, 0], [18, 38, -3]], [7, 6, 5.6, 5.4]), tube([[-4, 30, 2], [-12, 42, 0], [-14, 52, -2]], [4.4, 3.8, 3.8]), tube([[10, 18, 6], [20, 28, 8], [31, 27, 6]], [5.4, 4.6, 4.4])], 3), { c: '#a8302a', rough: 0.25, grain: 'leather' }],
      [union([tube([[-20, 14, 11], [-12, 4, 17], [-10, -10, 15], [-2, -24, 12]], [1.7, 1.5, 1]), tube([[-12, 4, 17], [-2, 0, 17.4], [6, -8, 15]], [1.4, 0.8]), tube([[20, 14, 12], [13, 4, 16], [12, -8, 14]], [1.5, 0.8])], 1), { c: '#d8584a', rough: 0.3 }],
    ], [0, -5, 0], [0, 0, 0], 0.92),
  },

  // things that help the whole team
  bracer: {
    glow: '#ff6a4a', turn: [10, -30, -34], parts: (() => {
      const arm = lathe([24, 34, 20, 8, 15, -12, 17, -34]);
      const cuff = (outer) => half(half(cut(outer, arm), [0, 27, 0], [0, 1, 0.3]), [0, -26, 0], [0, -1, 0.3]);
      const top = lathe([31, 36, 26, 14, 22, 4, 18.4, -12, 21, -34]);
      return put([
        [cuff(lathe([28, 36, 23, 8, 18, -12, 20, -34])), leather], [both(cuff(top), put(sharp(sym([0, 36, 15, 28, 18, 10, 11, -14, 0, -30]), 30, 9), [0, 0, 20])), steel],
        ...[[19, 26.6], [2, 21.4], [-15, 18.8]].flatMap(([y, r]) => [[ring([0, y, 0], r, 1.7, null, 1.7), { ...leather, c: '#8a5a34' }], ...pair((k) => [[box([sin(0.95) * r * k, y, cos(0.95) * r], [2.6, 3.4, 2.6], 1), gold]])]),
        [put(cutstone(7, 8), [0, 6, 25], [-12, 0, 0]), gem('#ff3a22', 0.45)], [ring([0, 6, 24.4], 8, 1.6, [78, 0, 0]), gold], [mark([0, 20, 0, 27], 28.6, 1), gold], [mark([0, -8, 0, -22], 20.6, 1), gold],
      ], [0, 0, 0], [0, 0, 0], 1.22);
    })(),
  },
  wraith_band: {
    glow: '#4ae07a', turn: [26, -18, -14], smoke: 1.8, parts: put([
      [ring([0, 0, 0], 26, 3, null, 4.6), metal('#3a4640', 0.34)], [union([ring([0, 13, 0], 26.4, 1.9), ring([0, -13, 0], 26.4, 1.9)]), silver],
      ...around(8, (a, i) => [put(sharp([0, i % 2 ? 24 : 19, 5, 10, 3, 2, -3, 2, -5, 10], 1.6), [sin(a) * 27, 4, cos(a) * 27], [0, (a * 180) / PI, 0]), silver]),
      ...around(8, (a) => [put(cutstone(3.6, 6), [sin(a) * 28.6, -2, cos(a) * 28.6], [0, (a * 180) / PI, 0]), gem('#2aff6a', 0.9)], PI / 8), [put(drop(6, 13), [0, -2, 29.6]), gem('#3aff7a', 0.8)],
      [tube(around(16, (a) => [sin(a) * 30, sin(a * 3) * 5 - 3, cos(a) * 30]).concat([[0, -3, 30]]), [0.8, 0.8]), light('#8affb0', 1.4)],
    ], [0, -2, 0], [0, 0, 0], 1.18),
  },
  null_talisman: {
    glow: '#4a9cff', turn: [6, -20, 0], parts: put([
      [chain([-3, 20, -14, 34, -34, 50]), silver], [chain([3, 20, 14, 34, 34, 50]), silver], [union([ring([0, 21, 0], 4, 1.4, [90, 0, 0]), lathe([2, 18, 5, 14, 3, 10])]), silver],
      [sharp(sym([0, 14, 20, 0, 25, -8, 0, -42]), 3.4, 0.4), silver], [put(lathe([10, 9, 20, 0, 0, -10], 4), [0, -10, 2], [90, 0, 45]), gem('#2a7aff', 0.3, 20)],
      [sharp(band([20, -2, 30, 4, 33, 16], [3.6, 3.4, 0.2]), 2.2), silver], [sharp(band([-20, -2, -30, 4, -33, 16], [3.6, 3.4, 0.2]), 2.2), silver], [put(drop(3.6, 9), [0, -46, 0]), gem('#5ac8ff', 0.7)],
    ], [0, -1, 0]),
  },
  warding_pipe: {
    glow: '#6ad890', turn: [4, -16, 0], smoke: 2.6, parts: put([
      [cut(lathe([15, 18, 18, 12, 14, 6, 17, -8, 12, -20, 0, -24]), cyl([0, 4, 0], [0, 30, 0], 11, 11)), gold], [union([ring([0, 17, 0], 15, 2.4), ring([0, 5, 0], 14.6, 1.6), ring([0, -9, 0], 17, 1.4)]), bronze],
      [tube([[8, -18, 0], [-8, -28, 0], [-24, -18, 0], [-28, 4, 0], [-40, 18, 0], [-54, 18, 0]], [7, 6, 4.4, 3.4, 2.8, 2.4]), gold], [cyl([-48, 18, 0], [-62, 16, 0], 3.2, 2.8), metal('#3a2c22', 0.4)],
      [ring([-6, -8, 4], 10, 3, [90, 0, 0]), gold], [put(cutstone(6.4, 8), [6, -4, 17]), gem('#2aff6a', 0.9)], [ring([6, -4, 17], 7.6, 1.6), bronze],
      [union([tube([[2, 18, 0], [-6, 30, 2], [6, 40, 0], [-2, 52, -2], [8, 62, -3]], [7, 6, 5, 3.4, 0.5]), ball([12, 30, -3], 7), ball([-10, 44, -4], 5)], 6), { c: '#a8e8b8', rough: 0.9, glow: 0.35, grain: 'cloud' }],
    ], [12, -10, 0], [0, 0, 0], 0.92),
  },
  blood_banner: {
    glow: '#ff3a4a', turn: [4, -18, 0], parts: put([
      ...demon('#8e1822', '#ffd23a'), ...pair((k) => [
        [tube([[15 * k, 24, 4], [30 * k, 32, 2], [38 * k, 46, -4]], [6, 4.6, 0.4]), bone], [put(ring([0, 0, 0], 5.6, 1.5), [21 * k, 28, 3], [0, 0, -62 * k]), gold],
        [spike([9 * k, -13, 13], [10.4 * k, -26, 15], 2.9), bone], [sharp(band([24 * k, 6, 36 * k, 6, 42 * k, 16], [6, 5, 0.2]), 2), metal('#8e1822', 0.32)],
      ]),
      [tube([[-19, 17, 10], [-7, 9, 16], [0, 17, 17], [7, 9, 16], [19, 17, 10]], [1.9, 2.4]), gold], [put(cutstone(4.4, 6), [0, 24, 15]), gem('#ff2a3a', 0.8)], [spike([0, -34, 6], [0, -48, 8], 4.4), gold],
    ], [0, -3, 0], [0, 0, 0], 0.98),
  },
  guardian_helm: {
    glow: '#3ad8d0', turn: [30, -30, -8], sparks: 22, parts: put([
      [lathe([8, 12, 20, 8, 24, 0, 24, -10, 18, -16, 0, -18]), { ...bronze, c: '#8a4a30' }], [union([ring([0, 1, 0], 24.4, 2.6), ring([0, -10, 0], 24, 1.8)]), gold],
      ...around(8, (a) => [ball([sin(a) * 25, -5, cos(a) * 25], 2.4), gold]),
      [ball([0, 13, 0], 9), { c: '#5affe8', rough: 0.1, glow: 1.2 }],
      ...[[22, 13], [32, 10], [42, 7]].map(([y, r]) => [ring([0, y, 0], r, 1.4), light('#a8fff4', 1.5)]),
      [tube([[22, -4, 0], [36, -8, 0], [38, -22, 0], [46, -24, 0]], [3.4, 2.8, 2.8, 2.4]), bronze], [ball([47, -24, 0], 5), { ...wood, c: '#6a2a18' }],
      [tube([[-22, -2, 0], [-34, 6, 0], [-42, 2, 0]], [5, 3.6, 1]), { ...bronze, c: '#8a4a30' }],
    ], [-2, -6, 0]),
  },

  // consumables
  dust: {
    glow: '#c48aff', turn: [10, -16, 0], sparks: 60, smoke: 1.6, parts: put([
      [folds(lathe([9, 27, 6.4, 18, 14, 8, 24, -10, 25, -24, 17, -35, 0, -38], 0, 1), 7, 1.5, 24, 12), { ...cloth('#6a4a3a') }], [folds(lathe([13, 33, 10, 27, 6, 20], 0, 1), 7, 2, 40, 30), cloth('#6a4a3a')], [union([ring([0, 18.4, 0], 7.6, 1.9), tube([[5, 18, 6], [13, 10, 13], [11, 0, 20]], [1.2, 1]), tube([[2, 18, 8], [4, 8, 17], [1, 2, 21]], [1.2, 1])]), gold],
      [union([ell([26, -33, 13], [18, 9, 12]), ell([14, -36, 18], [14, 6, 9])], 4), { c: '#a860f0', rough: 0.9, grain: 'stone', glow: 0.3 }], [union(around(9, (a, i) => ball([26 + sin(a) * (12 + i), -32 + cos(a * 1.7) * 9, 18 + i * 0.6], 1.1 + (i % 3) * 0.4))), light('#f0d8ff', 1.6)],
      [mark([-8, -6, 0, -2, 8, -6, 0, -14, -8, -6], 25, 0.9), light('#d8a8ff', 1.2)], [ball([0, -7, 24.6], 2.4), light('#e8c8ff', 1.4)],
    ], [-6, 3, 0], [0, 0, 0], 1.02),
  },

  // simple things
  ogre_axe: {
    glow: '#e0603a', turn: ACROSS, parts: put([
      [tube([[1, -58, 0], [-1, -20, 0], [1, 20, 0], [0, 40, 0]], [4.4, 3.4, 3.8, 4.4]), wood], [sharp([3, 32, 16, 36, 30, 44, 36, 36, 33, 26, 38, 18, 34, 8, 36, -4, 24, -14, 15, -2, 3, 4], 4, 0.55), iron], [sharp([-3, 28, -14, 26, -18, 16, -14, 10, -3, 8], 4.4, 0.8), iron],
      [cyl([0, 4, 0], [0, 33, 0], 5.6), { ...wrap, c: '#7a5230' }], [union([[21, 24], [23, 6]].map(([x, y]) => ball([x, y, 4], 2.2))), bronze], [cyl([1, -50, 0], [-0.6, -30, 0], 4.6), { ...wrap, c: '#7a3a24' }],
    ], [-8, 3, 0]),
  },
  alacrity_blade: {
    glow: '#6adf6a', turn: [-14, 20, -52], rays: 0.5, parts: put([
      ...(() => { const o = band([0, 0, 7, 16, 6, 36, -8, 56], [5.6, 9, 9.4, 0.2], 10); return [[sharp(o, 2.8, 0.42), silver], [inlay(o, 4.6, 3), metal('#3a8f4a', 0.28)]]; })(),
      [mark([3, 8, 7.6, 18, 7, 32, 2, 42], 3.1, 0.8), light('#c8ff9a', 1.7)], [sharp(band([3, 1, 12, 5, 15, 15], [3.4, 3.4, 0.2]), 2.2), gold], [sharp(band([-3, 1, -10, -5, -10, -15], [3.4, 3.2, 0.2]), 2.2), gold],
      ...hilt({ w: 5, bend: 0, long: 20, grip: { ...wrap, c: '#2f5230' }, stone: gem('#5aff5a', 0.3) }),
    ], [-2, -18, 0], [0, 0, 0], 1.28),
  },
  wizard_staff: {
    glow: '#4a94ff', turn: ACROSS, parts: put([
      [tube([[2, -62, 0], [-2, -30, 0], [2, 0, 0], [-4, 16, 0], [-17, 28, 0], [-14, 46, 0], [2, 53, 0], [15, 42, 0], [12, 28, 2], [2, 26, 3]], [3.4, 3.6, 4, 4.4, 4, 3.6, 3.2, 2.6, 2, 0.8]), wood], [tube([[3, 6, 2], [12, 14, 3], [18, 24, 0]], [2.4, 1.8, 0.4]), wood],
      [put(lathe([0, 12, 8, 4, 8, -4, 0, -12], 6), [-1, 39, 0], [0, 0, -12]), gem('#2a8aff', 0.6)], [union([ring([1.6, -4, 0], 4.2, 1.4), ring([-1, -34, 0], 3.8, 1.3)]), silver], [cyl([-1, -30, 0], [1.4, -8, 0], 4.5), { ...wrap, c: '#2c4a78' }],
    ], [0, -3, 0]),
  },
  ultimate_orb: {
    glow: '#ff8af0', turn: [12, -20, 0], sparks: 30, parts: [
      [ball([0, 0, 0], 25), { c: '#c47ad8', rough: 0.08, grain: 'cloud', glow: 0.12, vein: { c: '#fff0ff', size: 13, thin: 9, glow: 0.7 } }],
      [ring([0, 0, 0], 29, 2.4, [30, 0, 34]), gold], [ring([0, 0, 0], 29, 2.4, [30, 0, -46]), gold], ...around(4, (a) => { const m = rotate(euler([30, 0, a < PI ? 34 : -46]), [sin(a * 2 + 1) * 30, 0, cos(a * 2 + 1) * 30]); return [ball(m, 4), gold]; }),
      [ring([0, 0, 0], 40, 0.7, [98, 0, 20]), light('#ffc0ff', 1.4)], [ball([37, 14, 6], 2.6), light('#ffe0ff', 1.8)],
    ],
  },
  broadsword: {
    glow: '#a8bcd8', turn: ACROSS, parts: put([
      [sharp([9, 0, 8.4, 54, 0, 72, -8.4, 54, -9, 0], 2.8, 0.45), steel], [inlay([3, -4, 2.4, 50, 0, 56, -2.4, 50, -3, -4], 0.2, 3), metal('#58626e', 0.34)], [mark([0, 6, 0, 13, 2, 16, 0, 19, -2, 16, 0, 13], 3.1, 0.7), gold],
      ...hilt({ w: 17, bend: 0, long: 20 }),
    ], [0, -24, 0], [0, 0, 0], 1.08),
  },
  claymore: {
    glow: '#8fb0e0', turn: ACROSS, parts: put([
      [sharp([5.4, 4, 5, 70, 0, 82, -5, 70, -5.4, 4], 2.4, 0.5), silver], [inlay([1.6, 14, 1.2, 60, 0, 64, -1.2, 60, -1.6, 14], 0.1, 2.6), metal('#3a4a66', 0.3)], [cyl([0, 2, 0], [0, 13, 0], 5), leather],
      ...pair((k) => [[tube([[0, 0, 0], [10 * k, 5, 0], [21 * k, 13, 0]], [3, 2.4, 1.9]), steel], [union([ball([21 * k, 13, 0], 2.7), ball([24.4 * k, 14.6, 0], 2.7), ball([21.6 * k, 17, 0], 2.7)], 1), steel]]),
      [cyl([0, -2, 0], [0, -34, 0], 2.9, 2.6), { ...wrap, c: '#3a4660' }], [union([ring([0, -3, 0], 3, 1.6), ring([0, -18, 0], 3, 1.3), ring([0, -34, 0], 2.8, 1.4), lathe([0, -46, 5, -41, 3, -36], 0)]), steel],
    ], [0, -19, 0], [0, 0, 0], 0.98),
  },
  mithril_hammer: {
    glow: '#7ad0ff', turn: [-14, 26, -42], parts: put([
      [cyl([0, -58, 0], [0, 40, 0], 3, 3.4), { ...wood, c: '#4a3a3a' }], [put(lathe([11, 27, 15, 23, 15, 11, 9.4, 7, 9.4, -7, 15, -11, 15, -23, 11, -27], 8), [0, 25, 0], [0, 0, 90]), metal('#93c4dc', 0.2)],
      [union([put(ring([0, 0, 0], 15, 1.6), [17, 25, 0], [0, 0, 90]), put(ring([0, 0, 0], 15, 1.6), [-17, 25, 0], [0, 0, 90]), lathe([0, 47, 5, 40, 5.4, 35]), ring([0, 12, 0], 4, 2)]), gold], [put(cutstone(5.6, 6), [0, 25, 9.6]), gem('#4ac8ff', 0.5)],
      [cyl([0, -50, 0], [0, -26, 0], 4), { ...wrap, c: '#2f4a5e' }], [union([ring([0, -24, 0], 3.4, 1.6), ring([0, -52, 0], 3.2, 1.6), lathe([3, -56, 5, -59, 0, -64])]), gold],
    ], [-3, -2, 0]),
  },
  hyperstone: {
    glow: '#ff9a3a', turn: [6, -16, 0], sparks: 26, parts: put([
      ...[[0, -20, 0, 0, 58, 10], [11, -20, 3, -26, 42, 8], [-11, -20, 2, 24, 46, 8.4], [19, -22, 0, -50, 28, 6.4], [-20, -22, 0, 50, 26, 6.4], [6, -20, 10, -10, 28, 6], [-7, -22, 11, 14, 22, 5.6]].map(([x, y, z, a, l, w], i) => [put(lathe([0, l, w * 0.55, l * 0.86, w, l * 0.62, w * 0.8, 0], 6), [x, y, z], [i > 4 ? 26 : 0, i * 23, a]), gem(i % 2 ? '#ff8420' : '#ffa43a', 0.14, 22)]),
      [ell([0, -30, 0], [27, 11, 18]), { c: '#4a3a34', rough: 0.8, grain: 'stone', vein: { c: '#ff8a2a', size: 9, thin: 14, glow: 1.2 } }],
    ], [0, -3, 0], [0, 0, 0], 1.06),
  },
  demon_edge: {
    glow: '#ff3a4a', turn: ACROSS, parts: put([
      [sharp([6, 0, 7, 12, 13, 8, 10, 22, 9, 32, 16, 30, 10, 46, 6, 60, 0, 78, -6, 60, -10, 46, -16, 30, -9, 32, -10, 22, -13, 8, -7, 12, -6, 0], 2.8, 0.5), { ...iron, c: '#3a3a42', vein: { c: '#ff2a2a', size: 7, thin: 11, glow: 2 } }], [inlay([2, 0, 2, 56, 0, 64, -2, 56, -2, 0], 0.2, 3), light('#ff3a3a', 1.2)],
      ...pair((k) => [[tube([[0, 0, 0], [12 * k, -3, 0], [21 * k, 4, 0], [22 * k, 17, 0]], [3.6, 3.6, 2.8, 0.4]), bone]]), [ell([0, 0, 1], [6, 6, 5]), iron], [put(cutstone(4, 6), [0, 0, 5]), gem('#ff1a2a', 0.9)],
      [cyl([0, -4, 0], [0, -24, 0], 2.9, 2.5), { ...wrap, c: '#3e161a' }], [union([ring([0, -24, 0], 2.6, 1.5), spike([0, -25, 0], [0, -36, 0], 3.6)]), iron],
    ], [0, -23, 0], [0, 0, 0], 1.02),
  },
  sacred_relic: {
    glow: '#ffe07a', turn: [-8, 18, -30], rays: 0.9, sparks: 26, parts: put([
      ...(() => { const o = band([0, 2, 0, 24, 0, 46, 0, 66], [5, 8.4, 9.4, 0.2], 10); return [[sharp(o, 3, 0.4), silver], [inlay(o, 4.4, 3.2), metal('#e8c25a', 0.2)]]; })(),
      [mark([0, 12, 0, 50], 3.4, 0.8), light('#fff6d0', 1.8)], [mark([-4, 34, 0, 39, 4, 34], 3.4, 0.7), light('#fff6d0', 1.6)], ...pair((k) => put(wing(k, [34, 30, 24, 17], 40, -14, 4.4), [3 * k, 0, 0])),
      [ring([0, 30, -4], 22, 1.5, [90, 0, 0]), light('#ffe89a', 1.4)], [put(lathe([0, 4, 7, 3, 8.4, 0, 0, -3]), [0, 1, 2], [90, 0, 0]), gold], [put(cutstone(5, 8), [0, 1, 5]), gem('#ffd23a', 0.9)],
      [cyl([0, -4, 0], [0, -22, 0], 2.9, 2.5), { ...wrap, c: '#e4d8c0' }], [union([ring([0, -23, 0], 2.6, 1.6), ring([0, -29, 0], 4.4, 1.5, [90, 0, 0])]), gold],
    ], [0, -17, 0], [0, 0, 0], 1.06),
  },
  morbid_mask: {
    glow: '#e04a5a', turn: [4, -18, 0], parts: put([
      ...demon('#b8aca0', '#ff2a2a', bone), ...pair((k) => [
        [sharp(band([22 * k, 12, 32 * k, 22, 35 * k, 40], [7, 6, 0.2]), 2.4), { ...bone, c: '#a89a90' }], [spike([8 * k, -13, 13], [8.8 * k, -29, 15], 3), { ...bone, c: '#fffaf0', rough: 0.2 }], [spike([3.4 * k, -14, 14], [3.4 * k, -20, 14.6], 1.8), { ...bone, c: '#fffaf0', rough: 0.2 }],
        [tube([[12 * k, 2, 14.6], [12.6 * k, -8, 13], [11 * k, -16, 12]], [1.5, 0.7]), { c: '#a80a1a', rough: 0.12, glow: 0.3 }],
      ]),
      [tube([[-21, 20, 8], [-8, 27, 13], [0, 23, 15.6], [8, 27, 13], [21, 20, 8]], [1.5, 1.9]), metal('#6a2a34')], [put(cutstone(4, 6), [0, 29, 13.4]), gem('#ff2a3a', 0.8)],
    ], [0, 1, 0], [0, 0, 0], 1.06),
  },
  platemail: {
    glow: '#a8c0dc', turn: [4, -22, 0], parts: put([
      [puff(TORSO, 13, 15, chest), steel], [mark([-23, 5, -10, 0, 0, -4, 10, 0, 23, 5], 14, 1.5), gold], [mark([-22, -30, -8, -36, 0, -37, 8, -36, 22, -30], 9.4, 1.6), gold],
      ...pair((k) => [...[[31, 28, 13, 10], [35, 19, 12, 8]].map(([x, y, a, b], i) => [ell([x * k, y, -i * 1.4], [a, b, 13 - i], [0, 0, -28 * k]), steel]), [put(ring([0, 0, 0], 12, 1.5), [38 * k, 15, 0], [0, 0, -34 * k]), gold], [ball([31 * k, 30, 12.6], 2), gold]]),
      [tube([[-9, 33, 6], [-7, 27, 12], [0, 24, 13], [7, 27, 12], [9, 33, 6]], [2.2, 2.2]), gold], [mark([0, 20, 0, 2], 15.6, 1), gold],
    ], [0, 0, 0], [0, 0, 0], 1.02),
  },
  cloak: {
    glow: '#a87aff', turn: [4, -20, 6], parts: put([
      [puff(sym([...curve([7, 36, 14, 35, 21, 27, 25, 8, 33, -18, 37, -38]), 28, -42, 21, -38, 12, -44, 0, -40]), 9, 13, (x, y) => (sin(x * 0.62 + y * 0.03) * 2.6 + sin(x * 1.3 + 1) * 0.8) * min(1, (32 - y) / 34)), cloth('#5c3aa0')],
      [mark([-36, -36, -28, -40, -21, -36, -12, -42, 0, -38, 12, -42, 21, -36, 28, -40, 36, -36], 3.4, 1.7), gold], [folds(cut(lathe([15, 41, 13, 33, 16, 27]), lathe([10, 46, 10, 20])), 5, 0.8, 50, 30), cloth('#7a52c8')],
      [union([ball([-9, 29, 12], 3.6), ball([9, 29, 12], 3.6), tube([[-9, 29, 13], [0, 24, 15], [9, 29, 13]], [1.4, 1.4])]), gold], [put(lathe([0, 7, 4.4, 1, 0, -7], 6), [0, 22, 15]), gem('#c06aff', 0.8)],
      ...[[-19, -4], [17, -14], [-8, -22], [21, 8], [5, -30], [-25, -26]].map(([x, y], i) => [put(sharp([0, 4, 1, 1, 4, 0, 1, -1, 0, -4, -1, -1, -4, 0, -1, 1], 1), [x, y, 10.4], [0, 0, 0], 0.7 + (i % 3) * 0.2), light('#e0d0ff', 1.1)]),
    ], [0, 3, 0], [0, 0, 0], 1),
  },
  ring_health: {
    glow: '#7ae08a', turn: [62, 6, -24], parts: put([
      [ring([0, 0, 0], 28, 4.4, null, 1.3), { ...wood, c: '#6e4a26' }], [tube(around(24, (a) => [sin(a) * (28 + 4.6 * cos(a * 6)), 5.4 * sin(a * 6), cos(a) * (28 + 4.6 * cos(a * 6))]).concat([[0, 0, 32.6]]), [1.5, 1.5]), { c: '#4a8a3a', rough: 0.45, grain: 'leather' }],
      ...around(7, (a, i) => [put(puff(band([0, 0, 3, 7, 0, 14], [0.4, 5, 0.2]), 1.6, 4), [sin(a) * 31, 3, cos(a) * 31], [i % 2 ? 40 : -20, (a * 180) / PI, i * 40]), { c: '#4aa84a', rough: 0.4, grain: 'cloth' }], 0.7),
    ], [0, -4, -6]).concat([[put(puff(HEART, 14, 17), [0, 6, 33], [-62, 0, 0], 0.4), gem('#3aff6a', 0.55, 14)]]),
  },
  void_stone: {
    glow: '#7a5aff', turn: [12, 20, 0], parts: [
      [facet(ball([0, 0, 0], 32), 22, 0.2, random(5)), { c: '#1c1450', rough: 0.2, grain: 'cloud', vein: { c: '#8a6aff', size: 11, thin: 15, glow: 1.8 } }],
      ...[[-38, 20, 8, 6, 2], [38, -22, 12, 7.4, 3], [31, 33, -5, 5, 4], [-30, -34, 4, 4, 6]].map(([x, y, z, r, n]) => [facet(ball([x, y, z], r), 9, 0.3, random(n)), { c: '#2c2070', rough: 0.2, vein: { c: '#a08aff', size: 5, thin: 9, glow: 1.4 } }]),
      [ring([0, 0, 0], 41, 0.6, [104, 0, -16]), light('#b0a0ff', 1.3)],
    ],
  },
  vitality_booster: {
    glow: '#ff4a5a', turn: [8, -20, 0], parts: [
      [put(puff(HEART, 14, 17), [0, 2, 0]), gem('#e01a30', 0.22, 20)], [ring([0, 0, 0], 39, 2.6, [90, 0, 0]), gold], ...around(4, (a) => [union([spike([sin(a) * 40, cos(a) * 40, 0], [sin(a) * 30, cos(a) * 30, 5], 3.4, 0.8), ball([sin(a) * 41, cos(a) * 41, 0], 3.6)], 1), gold]),
    ],
  },
  energy_booster: {
    glow: '#4a9cff', turn: [6, -18, 0], parts: put([
      [drop(24, 48), gem('#1f7ae8', 0.25, 34)], [tube(Array.from({ length: 16 }, (_, i) => [sin(i * 0.5) * (14 - i * 0.7), -6 + cos(i * 0.5) * (14 - i * 0.7), 22.5 - i * 0.05 - abs(sin(i * 0.5)) * (6 - i * 0.3) - abs(cos(i * 0.5)) * (4 - i * 0.2)]), [0.6, 1.6, 1]), light('#c8ecff', 1.4)],
      ...around(5, (a) => [tube([[sin(a) * 6, -32, cos(a) * 6], [sin(a) * 23, -24, cos(a) * 23], [sin(a) * 25, -8, cos(a) * 25]], [3, 2.6, 0.5]), silver], 0.35), [lathe([5, -25, 10, -29, 8, -34, 4, -36, 5, -40, 0, -44]), silver], [ring([0, 48, 0], 3.4, 1.2, [90, 0, 0]), silver],
    ], [0, -4, 0]),
  },
  point_booster: {
    glow: '#b07aff', turn: [8, -18, 0], parts: [
      [sharp(around(8, (a, i) => [sin(a) * (i % 2 ? 20 : 40), cos(a) * (i % 2 ? 20 : 40)]).flatMap(([x, y], i, all) => { const [u, v] = all[(i + 1) % 8]; return [x, y, (x + u) * 0.2, (y + v) * 0.2]; }), 11, 0.9), gem('#9a4aff', 0.22, 26)],
      [ring([0, 0, -2], 29, 2.4, [90, 0, 0]), silver], ...around(4, (a) => [ball([sin(a) * 29, cos(a) * 29, 0], 4.4), silver], PI / 4), ...around(4, (a) => [put(cutstone(3.2, 6), [sin(a) * 29, cos(a) * 29, 4]), gem('#4aa0ff', 0.7)], PI / 4),
    ],
  },
};
