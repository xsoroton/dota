// A model: a skeleton, materials, clay parts and direct geometry. bake() turns it into one mesh whose
// vertices carry everything the game needs: colour, baked shade, surface properties and bone weights.
import { noise3 } from './noise.js';
import { mirrored } from './geo.js';
import { bounds, mirror, smin } from './sdf.js';
import { contour, gradient, simplify, split } from './mesh.js';

/** Surface details drawn by the shader. Order matters: client/gl/shaders.js uses the same numbers. */
export const PATTERNS = ['plain', 'cloth', 'metal', 'fur', 'scales', 'wood', 'stone', 'skin', 'feather', 'crystal', 'magma', 'leather', 'team', 'bone', 'spirit', 'leaf', 'hewn'];

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const other = (bone) => (bone.endsWith('L') ? `${bone.slice(0, -1)}R` : bone.endsWith('R') ? `${bone.slice(0, -1)}L` : bone);
const { min, max, hypot, abs, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));

// directions for baked shade, evenly spread
const RAYS = Array.from({ length: 26 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 26;
  const a = i * 2.39996;
  const q = sqrt(1 - y * y);
  return [Math.cos(a) * q, y, Math.sin(a) * q];
});

export class Model {
  /** @param {{ height?: number, dark?: number, light?: number }} o height for the shade that runs from feet to head */
  constructor(id, o = {}) {
    this.id = id;
    this.o = { height: 150, dark: 0.7, light: 1.1, ...o };
    this.bones = [];
    this.mats = [];
    this.pieces = [];
    this.meshes = [];
    this.paints = [];
    this.info = {};
  }

  // --- description ------------------------------------------------------------------------------------------

  /** mats({ skin: ['#aabbcc', { rough, metal, glow, pat }] }) */
  materials(list) {
    for (const [name, [c, o = {}]] of Object.entries(list)) {
      this.mats.push({ name, c: hex(c), rough: 0.75, metal: 0, glow: 0, pat: 'plain', vary: 0.05, edge: 1, ...o });
    }
    return this;
  }

  mat(name) {
    const i = this.mats.findIndex((m) => m.name === name);
    if (i < 0) throw new Error(`${this.id}: no material "${name}"`);
    return i;
  }

  bone(name, parent, at) {
    this.bones.push({ name, parent, p: at });
    return this;
  }

  /** Where a joint is. */
  j(name) {
    const b = this.bones.find((q) => q.name === name);
    if (!b) throw new Error(`${this.id}: no bone "${name}"`);
    return b.p;
  }

  /** Parts described after this call belong to a new piece with its own grid size and number of triangles. */
  piece(name, h, tris) {
    this.pieces.push({ name, h, tris, parts: [] });
    return this;
  }

  /**
   * Clay. Entries are [bone, shape, material?]; shapes of one part melt together with seams k wide.
   * sym: also build the mirror image on the right side.
   */
  part({ mat, k = 0, sym = false, soft = 3.5, detail = 1, weights = null, name = '' }, entries) {
    const shapes = [];
    for (const [bone, s, m] of entries) {
      shapes.push({ ...s, bone, mat: this.mat(m ?? mat) });
      if (sym) shapes.push({ ...mirror(s), bone: other(bone), mat: this.mat(m ?? mat) });
    }
    const { c, r } = bounds(shapes);
    this.pieces.at(-1).parts.push({ name, shapes, k, c, r: r + k, soft, detail, weights });
    return this;
  }

  /** A garment: the surface of an earlier part (by name) moved out by `grow`, but only inside the shape `region`. */
  over(name, mat, grow, region, { sym = false, detail = 1, k = 0.6 } = {}) {
    const base = this.pieces.flatMap((p) => p.parts).find((p) => p.name === name);
    if (!base) throw new Error(`${this.id}: no part "${name}"`);
    for (const g of sym ? [region, mirror(region)] : [region]) {
      const f = (x, y, z) => -smin(-(this.partDist(base, x, y, z, 1e9) - grow), -g.f(x, y, z), k);
      this.pieces.at(-1).parts.push({ name: '', shapes: [{ f, c: g.c, r: g.r, bone: base.shapes[0].bone, mat: this.mat(mat) }], k: 0, c: g.c, r: g.r, soft: 3, detail, weights: (x, y, z) => this.weightsOf(base, x, y, z) });
    }
    return this;
  }

  /** Give the surface inside a shape another material, without changing its form. */
  paint(mat, s, { sym = false, on = null } = {}) {
    const p = { mat: this.mat(mat), on: on?.map((m) => this.mat(m)) };
    this.paints.push({ ...s, ...p });
    if (sym) this.paints.push({ ...mirror(s), ...p });
    return this;
  }

  /**
   * Direct geometry. weights(u, v, p) -> { bone: w }, color(u, v, p) -> '#rrggbb', [r, g, b] or a material name.
   * normal(p, n): bend the normals, for leaves. mark: remember in info where the triangles of this mesh start.
   */
  geo({ mat, bone, sym = false, weights = null, color = null, normal = null, mark = null }, ...list) {
    for (const m of list) {
      this.meshes.push({ ...m, m: this.mat(mat), bone, weights, color, normal, mark });
      if (!sym) continue;
      const w = weights && ((u, v, p) => Object.fromEntries(Object.entries(weights(u, v, [-p[0], p[1], p[2]])).map(([b, q]) => [other(b), q])));
      this.meshes.push({ ...mirrored(m), m: this.mat(mat), bone: bone && other(bone), weights: w, color: color && ((u, v, p) => color(u, v, [-p[0], p[1], p[2]])) });
    }
    return this;
  }

  // --- evaluation --------------------------------------------------------------------------------------------------

  partDist(part, x, y, z, limit) {
    let d = limit;
    for (const s of part.shapes) {
      const far = hypot3(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r;
      if (far < d + part.k) d = smin(d, s.f(x, y, z), part.k);
    }
    return d;
  }

  dist(parts, x, y, z) {
    let d = 1e9;
    for (const p of parts) {
      if (hypot3(x - p.c[0], y - p.c[1], z - p.c[2]) - p.r < d) d = min(d, this.partDist(p, x, y, z, 1e9));
    }
    return d;
  }

  /** The part and the shape a surface point belongs to. */
  owner(parts, x, y, z) {
    let best = null;
    let d = 1e9;
    for (const p of parts) {
      const q = this.partDist(p, x, y, z, 1e9);
      if (q < d) {
        d = q;
        best = p;
      }
    }
    let shape = null;
    let e = 1e9;
    for (const s of best.shapes) {
      const q = s.f(x, y, z);
      if (q < e) {
        e = q;
        shape = s;
      }
    }
    return { part: best, shape };
  }

  kind(parts, x, y, z) {
    let { mat } = this.owner(parts, x, y, z).shape;
    for (const p of this.paints) if ((!p.on || p.on.includes(mat)) && p.f(x, y, z) < 0) mat = p.mat;
    return mat;
  }

  /** Weights of a point on a clay part: every shape pulls with a strength that fades with its distance. */
  weightsOf(part, x, y, z) {
    if (part.weights) return part.weights(x, y, z);
    const ds = part.shapes.map((s) => s.f(x, y, z));
    const least = min(...ds);
    const w = {};
    part.shapes.forEach((s, i) => {
      const q = Math.exp(-(ds[i] - least) / part.soft);
      if (q > 0.02) w[s.bone] = max(w[s.bone] ?? 0, q);
    });
    return w;
  }

  shade(all, p, n, scale = 1) {
    let sum = 0;
    let total = 0;
    for (const r of RAYS) {
      const c = r[0] * n[0] + r[1] * n[1] + r[2] * n[2];
      if (c < 0.12) continue;
      let v = 1;
      for (const t of [2.5, 6, 12, 21]) {
        const s = t * scale;
        const d = this.dist(all, p[0] + n[0] * 0.8 + r[0] * s, p[1] + n[1] * 0.8 + r[1] * s, p[2] + n[2] * 0.8 + r[2] * s);
        v = min(v, clamp((d / s) * 1.7 + 0.08));
      }
      sum += v * c;
      total += c;
    }
    return sum / total;
  }

  // --- baking -----------------------------------------------------------------------------------------------------------

  bake() {
    const all = this.pieces.flatMap((p) => p.parts);
    const out = { pos: [], nrm: [], col: [], prop: [], bone: [], weight: [], tri: [] };
    const names = this.bones.map((b) => b.name);
    const boneId = (b) => {
      const i = names.indexOf(b);
      if (i < 0) throw new Error(`${this.id}: no bone "${b}"`);
      return i;
    };
    const scale = this.o.height / 150;
    const emit = (p, n, m, rgb, weights, ao, edge) => {
      const y = clamp(p[1] / this.o.height);
      const ramp = this.o.dark + (this.o.light - this.o.dark) * (y * y * (3 - 2 * y) * 0.55 + y * 0.45);
      const vary = 1 + (noise3(p[0] / 7, p[1] / 7, p[2] / 7, 5) - 0.5) * 2 * m.vary;
      const k = m.glow > 0.3 ? 1 : ramp * vary * edge;
      out.pos.push(...p);
      out.nrm.push(...n);
      out.col.push(...rgb.map((v) => clamp(v * k)), ao);
      out.prop.push(m.rough, m.metal, m.glow, PATTERNS.indexOf(m.pat));
      const w = Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = w.reduce((s, q) => s + q[1], 0) || 1;
      for (let i = 0; i < 4; i++) {
        out.bone.push(w[i] ? boneId(w[i][0]) : 0);
        out.weight.push(w[i] ? w[i][1] / total : 0);
      }
    };

    for (const piece of this.pieces) {
      if (!piece.parts.length) continue;
      const D = (x, y, z) => this.dist(piece.parts, x, y, z);
      const lo = [0, 1, 2].map((i) => min(...piece.parts.map((p) => p.c[i] - p.r)) - piece.h * 2);
      const hi = [0, 1, 2].map((i) => max(...piece.parts.map((p) => p.c[i] + p.r)) + piece.h * 2);
      const raw = contour(D, (x, y, z) => this.kind(piece.parts, x, y, z), { lo, hi }, piece.h);
      const slim = simplify(raw, piece.tris, (x, y, z) => this.owner(piece.parts, x, y, z).part.detail);
      const mesh = split(slim, 42, (p) => gradient(D, p, piece.h * 0.4));
      const base = out.pos.length / 3;
      for (let i = 0; i < mesh.mat.length; i++) {
        const p = mesh.pos.slice(i * 3, i * 3 + 3);
        const n = mesh.nrm.slice(i * 3, i * 3 + 3);
        const m = this.mats[mesh.mat[i]];
        const { part } = this.owner(piece.parts, ...p);
        // edges catch light and wear off, creases collect dirt
        const e = 2.2 * scale;
        const t1 = abs(n[1]) < 0.9 ? unit([n[2], 0, -n[0]]) : [1, 0, 0];
        const t2 = [n[1] * t1[2] - n[2] * t1[1], n[2] * t1[0] - n[0] * t1[2], n[0] * t1[1] - n[1] * t1[0]];
        let bend = 0;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) bend += D(p[0] + (t1[0] * a + t2[0] * b) * e, p[1] + (t1[1] * a + t2[1] * b) * e, p[2] + (t1[2] * a + t2[2] * b) * e);
        bend /= 4 * e;
        const edge = 1 + clamp(bend, -0.35, 0.5) * 0.75 * m.edge;
        emit(p, n, m, this.tone?.(p, n, m) ?? m.c, this.weightsOf(part, ...p), this.shade(all, p, n, scale), edge);
      }
      for (const v of mesh.tri) out.tri.push(v + base);
    }

    for (const g of this.meshes) {
      if (g.mark) this.info[g.mark] ??= out.tri.length;
      const mesh = g.nrm ? { ...g, mat: new Array(g.pos.length / 3) } : split({ pos: g.pos, tri: g.tri, mat: new Array(g.tri.length / 3).fill(g.m) }, g.crease ?? 40);
      const at = new Map();
      if (!g.nrm) for (let i = 0; i < g.pos.length / 3; i++) at.set(`${g.pos[i * 3]},${g.pos[i * 3 + 1]},${g.pos[i * 3 + 2]}`, i);
      const base = out.pos.length / 3;
      for (let i = 0; i < mesh.mat.length; i++) {
        const p = mesh.pos.slice(i * 3, i * 3 + 3);
        const n = g.normal ? unit(g.normal(p, mesh.nrm.slice(i * 3, i * 3 + 3))) : mesh.nrm.slice(i * 3, i * 3 + 3);
        const q = g.nrm ? i : at.get(p.join()) ?? 0;
        const [u, v] = [g.uv[q * 2] ?? 0, g.uv[q * 2 + 1] ?? 0];
        let m = this.mats[g.m];
        let rgb = m.c;
        if (g.color) {
          const c = g.color(u, v, p);
          if (Array.isArray(c)) rgb = c;
          else if (c.startsWith('#')) rgb = hex(c);
          else {
            m = this.mats[this.mat(c)];
            rgb = m.c;
          }
        }
        emit(p, n, m, rgb, g.weights ? g.weights(u, v, p) : { [g.bone]: 1 }, all.length ? this.shade(all, p, n, scale) : 1, 1);
      }
      for (const v of mesh.tri) out.tri.push(v + base);
    }
    const parents = this.bones.map((b) => (b.parent ? boneId(b.parent) : -1));
    return { id: this.id, height: this.o.height, bones: this.bones.map((b, i) => ({ n: b.name, u: parents[i], p: b.p.map((v) => Math.round(v * 100) / 100) })), info: this.info, ...out };
  }
}

const hypot3 = (x, y, z) => sqrt(x * x + y * y + z * z);
const unit = (a) => {
  const l = hypot(...a) || 1;
  return a.map((v) => v / l);
};

// --- skeletons ---------------------------------------------------------------------------------------------------------------

/**
 * Two legs, two arms. Stands with the arms half lowered. Lengths in world units; a hero is about 150 tall.
 * Bones: hips spine chest neck head, pad arm fore hand, leg shin foot (each with L and R), weaponL weaponR, cape1-3.
 */
export function humanoid(m, { hip = 62, torso = 46, neck = 7, shoulder = 19, upper = 26, fore = 24, hipW = 9, spread = 47, lean = 0, foot = 7 } = {}) {
  const a = (spread * Math.PI) / 180;
  const sy = hip + torso * 0.88;
  m.bone('root', null, [0, 0, 0]);
  m.bone('hips', 'root', [0, hip, 0]);
  m.bone('spine', 'hips', [0, hip + torso * 0.24, lean * 0.2]);
  m.bone('chest', 'spine', [0, hip + torso * 0.56, lean * 0.5]);
  m.bone('neck', 'chest', [0, hip + torso, lean]);
  m.bone('head', 'neck', [0, hip + torso + neck, lean + 1]);
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    const A = [x * shoulder, sy, lean * 0.7];
    const F = [A[0] + x * upper * Math.cos(a), A[1] - upper * Math.sin(a), A[2] - 1.5];
    const H = [F[0] + x * fore * Math.cos(a + 0.08), F[1] - fore * Math.sin(a + 0.08), F[2] + 4];
    m.bone(`pad${s}`, 'chest', A); // shoulder armour: follows the arm only a little
    m.bone(`arm${s}`, 'chest', A);
    m.bone(`fore${s}`, `arm${s}`, F);
    m.bone(`hand${s}`, `fore${s}`, H);
    m.bone(`weapon${s}`, `hand${s}`, [H[0] + x * 3, H[1] - 5, H[2] + 1.5]);
    m.bone(`leg${s}`, 'hips', [x * hipW, hip - 2, 0]);
    m.bone(`shin${s}`, `leg${s}`, [x * (hipW + 2), hip * 0.53, 2]);
    m.bone(`foot${s}`, `shin${s}`, [x * (hipW + 3), foot, -2]);
  }
  m.info.rig = 'humanoid';
  return m;
}

/** Chain of bones, for capes, tails and hair: name1, name2, ... */
export function chain(m, name, parent, points) {
  points.forEach((p, i) => m.bone(`${name}${i + 1}`, i ? `${name}${i}` : parent, p));
  return m;
}
/** Weights along such a chain: t = 0 at the first bone, 1 at the end of the last. */
export function chainWeights(name, n, t, first = null) {
  const q = clamp(t) * n - 0.5;
  const w = {};
  const add = (i, v) => {
    if (v <= 0) return;
    const b = i < 0 ? first ?? `${name}1` : `${name}${min(n, i + 1)}`;
    w[b] = (w[b] ?? 0) + v;
  };
  const i = Math.floor(q);
  add(i, 1 - (q - i));
  add(i + 1, q - i);
  return w;
}

/**
 * Four legs. Looks along +z. Bones: hips spine chest neck head jaw, front legs fleg fshin ffoot, back legs leg shin foot.
 * back, front: [half width, height, z] of the hip and shoulder joints; neck, head: [y, z].
 */
export function beast(m, { back, front, neck, head, foot = 6, jaw = [-3, 6] }) {
  const mid = [0, (back[1] + front[1]) / 2, (back[2] + front[2]) / 2];
  m.bone('root', null, [0, 0, 0]);
  m.bone('hips', 'root', [0, back[1], back[2]]);
  m.bone('spine', 'hips', mid);
  m.bone('chest', 'spine', [0, front[1], front[2]]);
  m.bone('neck', 'chest', [0, neck[0], neck[1]]);
  m.bone('head', 'neck', [0, head[0], head[1]]);
  m.bone('jaw', 'head', [0, head[0] + jaw[0], head[1] + jaw[1]]);
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    for (const [n, p, up, z] of [['f', front, 'chest', [2, -2]], ['', back, 'hips', [3, -6]]]) {
      m.bone(`${n}leg${s}`, up, [x * p[0], p[1], p[2]]);
      m.bone(`${n}shin${s}`, `${n}leg${s}`, [x * (p[0] + 1), p[1] * 0.52, p[2] + z[0]]);
      m.bone(`${n}foot${s}`, `${n}shin${s}`, [x * (p[0] + 1), foot, p[2] + z[1]]);
    }
  }
  m.info.rig = 'beast';
  return m;
}
