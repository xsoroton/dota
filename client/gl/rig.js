// Skeletons: turns joint angles into the matrices that bend a model.
//
// Models are sculpted with half lowered arms. Animations are written for a figure whose arms hang down:
// x = swing back (+) or forward (-), z = away from the body on the left side, y = turn around the own axis.
export const MAX_BONES = 56; // a rider and her mount take the most
const DEG = Math.PI / 180;
const LEGS = /^(leg|shin|foot)[LR]$/;

/** R = Rx * Ry * Rz, row major, written to out[o..o+8]. */
function angles(out, o, x, y, z) {
  const ca = Math.cos(x);
  const sa = Math.sin(x);
  const cb = Math.cos(y);
  const sb = Math.sin(y);
  const cc = Math.cos(z);
  const sc = Math.sin(z);
  out[o] = cb * cc;
  out[o + 1] = -cb * sc;
  out[o + 2] = sb;
  out[o + 3] = ca * sc + sa * sb * cc;
  out[o + 4] = ca * cc - sa * sb * sc;
  out[o + 5] = -sa * cb;
  out[o + 6] = sa * sc - ca * sb * cc;
  out[o + 7] = sa * cc + ca * sb * sc;
  out[o + 8] = ca * cb;
}
function mul3(out, o, a, ao, b, bo) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) out[o + r * 3 + c] = a[ao + r * 3] * b[bo + c] + a[ao + r * 3 + 1] * b[bo + 3 + c] + a[ao + r * 3 + 2] * b[bo + 6 + c];
  }
}
const T = new Float32Array(9);
const S = new Float32Array(9);

/** What all figures of one model share. */
export class Skeleton {
  constructor(bones) {
    this.n = bones.length;
    this.names = bones.map((b) => b.n);
    this.index = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.parent = bones.map((b) => b.u);
    this.bind = bones.map((b) => b.p);
    // rotation from the sculpted pose to the rest pose, and joint positions in the rest pose
    this.toRest = new Float32Array(this.n * 9);
    this.rest = [];
    for (let i = 0; i < this.n; i++) {
      const u = this.parent[i];
      const p = this.bind[i];
      const side = /^arm([LR])$/.exec(this.names[i])?.[1];
      if (side) {
        const f = this.bind[this.index[`hand${side}`]];
        const hang = Math.atan2(Math.abs(f[0] - p[0]), p[1] - f[1]);
        angles(this.toRest, i * 9, 0, 0, side === 'L' ? -hang : hang);
      } else if (u >= 0) for (let k = 0; k < 9; k++) this.toRest[i * 9 + k] = this.toRest[u * 9 + k];
      else this.toRest.set([1, 0, 0, 0, 1, 0, 0, 0, 1], i * 9);
      if (u < 0) this.rest.push(p.slice());
      else {
        const d = [p[0] - this.bind[u][0], p[1] - this.bind[u][1], p[2] - this.bind[u][2]];
        const q = this.toRest;
        const o = u * 9;
        this.rest.push([0, 1, 2].map((r) => this.rest[u][r] + q[o + r * 3] * d[0] + q[o + r * 3 + 1] * d[1] + q[o + r * 3 + 2] * d[2]));
      }
    }
  }

  /** A point given in the sculpted pose, relative to a bone, as seen in the rest pose. */
  relative(bone, point) {
    const i = this.index[bone];
    const d = point.map((v, k) => v - this.bind[i][k]);
    return [0, 1, 2].map((r) => this.toRest[i * 9 + r * 3] * d[0] + this.toRest[i * 9 + r * 3 + 1] * d[1] + this.toRest[i * 9 + r * 3 + 2] * d[2]);
  }
}

/** Joint angles (degrees), shifts and sizes of one figure at one moment. */
export class Pose {
  constructor(skeleton) {
    this.sk = skeleton;
    this.a = new Float32Array(skeleton.n * 3);
    this.o = new Float32Array(skeleton.n * 3);
    this.s = new Float32Array(skeleton.n).fill(1);
    this.reach = []; // hands that must hold on to something, see Solver.hold
    this.above = []; // points that must not go into the ground, see Solver.lift
    this.legs = 1; // how much of a pose the legs follow
  }

  clear() {
    this.a.fill(0);
    this.o.fill(0);
    this.s.fill(1);
    this.reach.length = 0;
    this.above.length = 0;
  }

  add(bone, x, y = 0, z = 0, k = 1) {
    const i = this.sk.index[bone];
    if (i === undefined) return;
    this.a[i * 3] += x * k;
    this.a[i * 3 + 1] += y * k;
    this.a[i * 3 + 2] += z * k;
  }

  /** The same on both sides, mirrored. */
  both(bone, x, y = 0, z = 0, k = 1) {
    this.add(`${bone}L`, x, y, z, k);
    this.add(`${bone}R`, x, -y, -z, k);
  }

  shift(bone, x, y, z, k = 1) {
    const i = this.sk.index[bone];
    if (i === undefined) return;
    this.o[i * 3] += x * k;
    this.o[i * 3 + 1] += y * k;
    this.o[i * 3 + 2] += z * k;
  }

  size(bone, s) {
    const i = this.sk.index[bone];
    if (i !== undefined) this.s[i] *= s;
  }

  /** Move towards a key pose { bone: [x, y, z], ... }; bones it does not name stay as they are. k: how far, or a function of the bone. */
  toward(key, k) {
    if (k <= 0) return;
    for (const b in key) {
      const i = this.sk.index[b];
      if (i === undefined) continue;
      const v = key[b];
      const w = (typeof k === 'function' ? k(b) : k) * (this.legs < 1 && LEGS.test(b) ? this.legs : 1);
      for (let q = 0; q < 3; q++) this.a[i * 3 + q] += ((v[q] ?? 0) - this.a[i * 3 + q]) * w;
    }
  }
}

/** Matrices of one figure. */
export class Solver {
  constructor(skeleton) {
    this.sk = skeleton;
    const { n } = skeleton;
    this.R = new Float32Array(n * 9);
    this.t = new Float32Array(n * 3);
    this.sc = new Float32Array(n);
  }

  /** @param {{ x: number, y: number, z: number, yaw: number, tilt?: number, roll?: number, scale: number }} at place in the world */
  solve(pose, at) {
    const { sk } = this;
    for (let i = 0; i < sk.n; i++) this.bone(i, pose, at);
    for (const l of pose.above) this.lift(pose, at, l);
    for (const r of pose.reach) this.hold(pose, at, r);
  }

  bone(i, pose, at) {
    const { sk, R, t, sc } = this;
    const { a, o } = pose;
    const u = sk.parent[i];
    angles(T, 0, a[i * 3] * DEG, a[i * 3 + 1] * DEG, a[i * 3 + 2] * DEG);
    if (u < 0) {
      angles(S, 0, at.tilt ?? 0, 0, at.roll ?? 0);
      const Y = [Math.cos(at.yaw), 0, Math.sin(at.yaw), 0, 1, 0, -Math.sin(at.yaw), 0, Math.cos(at.yaw)];
      const Q = new Float32Array(9);
      mul3(Q, 0, Y, 0, S, 0);
      mul3(R, i * 9, Q, 0, T, 0);
      sc[i] = at.scale * pose.s[i];
      const p = [o[i * 3], o[i * 3 + 1], o[i * 3 + 2]];
      for (let r = 0; r < 3; r++) t[i * 3 + r] = [at.x, at.y, at.z][r] + (Q[r * 3] * p[0] + Q[r * 3 + 1] * p[1] + Q[r * 3 + 2] * p[2]) * at.scale;
      return;
    }
    mul3(R, i * 9, R, u * 9, T, 0);
    sc[i] = sc[u] * pose.s[i];
    const p = sk.rest[i];
    const q = sk.rest[u];
    const dx = p[0] - q[0] + o[i * 3];
    const dy = p[1] - q[1] + o[i * 3 + 1];
    const dz = p[2] - q[2] + o[i * 3 + 2];
    for (let r = 0; r < 3; r++) t[i * 3 + r] = t[u * 3 + r] + (R[u * 9 + r * 3] * dx + R[u * 9 + r * 3 + 1] * dy + R[u * 9 + r * 3 + 2] * dz) * sc[u];
  }

  /** World position of a point that belongs to a bone (rel from Skeleton.relative). */
  point(bone, rel = null, out = [0, 0, 0]) {
    const i = typeof bone === 'number' ? bone : this.sk.index[bone];
    if (i === undefined) return null;
    const { R, t, sc } = this;
    for (let r = 0; r < 3; r++) out[r] = t[i * 3 + r] + (rel ? (R[i * 9 + r * 3] * rel[0] + R[i * 9 + r * 3 + 1] * rel[1] + R[i * 9 + r * 3 + 2] * rel[2]) * sc[i] : 0);
    return out;
  }

  /**
   * Bend an arm so that its hand gets to a point: { side: 'L' | 'R', bone, rel, k, pole }.
   * The point is `rel` on `bone` (for example the shaft of the weapon in the other hand).
   */
  hold(pose, at, { side, bone, rel, k = 1, pole = [side === 'L' ? 0.7 : -0.7, -0.75, -0.5] }) {
    const { sk, R, t, sc } = this;
    const A = sk.index[`arm${side}`];
    const F = sk.index[`fore${side}`];
    const H = sk.index[`hand${side}`];
    const C = sk.parent[A];
    const goal = this.point(bone, rel);
    if (!goal || k <= 0) return;
    const now = this.point(H);
    const P = goal.map((v, i) => now[i] + (v - now[i]) * k);
    const s0 = [t[A * 3], t[A * 3 + 1], t[A * 3 + 2]];
    const l = (i, j) => Math.hypot(sk.rest[i][0] - sk.rest[j][0], sk.rest[i][1] - sk.rest[j][1], sk.rest[i][2] - sk.rest[j][2]) * sc[C];
    const a = l(A, F);
    const b = l(F, H);
    let d = [P[0] - s0[0], P[1] - s0[1], P[2] - s0[2]];
    const L = Math.min(a + b - 0.2, Math.max(Math.abs(a - b) + 0.2, Math.hypot(...d)));
    d = unit(d);
    const w = [0, 1, 2].map((r) => R[C * 9 + r * 3] * pole[0] + R[C * 9 + r * 3 + 1] * pole[1] + R[C * 9 + r * 3 + 2] * pole[2]);
    const m = w[0] * d[0] + w[1] * d[1] + w[2] * d[2];
    const e = unit([w[0] - d[0] * m, w[1] - d[1] * m, w[2] - d[2] * m]);
    const c = Math.min(1, Math.max(-1, (a * a + L * L - b * b) / (2 * a * L)));
    const q = Math.sqrt(1 - c * c);
    const elbow = [0, 1, 2].map((r) => s0[r] + (d[r] * c + e[r] * q) * a);
    const hand = [0, 1, 2].map((r) => s0[r] + d[r] * L);
    this.point_(A, F, unit([0, 1, 2].map((r) => elbow[r] - s0[r])), e);
    for (let r = 0; r < 3; r++) t[F * 3 + r] = elbow[r];
    this.point_(F, H, unit([0, 1, 2].map((r) => hand[r] - elbow[r])), e);
    for (let r = 0; r < 3; r++) t[H * 3 + r] = hand[r];
    for (let r = 0; r < 9; r++) R[H * 9 + r] = R[F * 9 + r];
    for (let i = H + 1; i < sk.n; i++) if (this.below(i, H)) this.bone(i, pose, at);
  }

  /**
   * Nothing goes into the ground: turn a bone around its joint until the point `rel` on it is no lower than `floor`.
   * lay: remembers how the bone was turned in the last picture. The correction changes by no more than `turn` radians
   * on top of what the bone moves by itself, so that a slow weapon neither flips over nor slips away.
   */
  lift(pose, at, { bone, rel, floor, lay = null, turn = 0 }) {
    const { sk, R, t } = this;
    const i = sk.index[bone];
    if (i === undefined) return;
    const p = this.point(i, rel);
    const low = p[1] < floor;
    if (!low && !lay) return;
    const d = [0, 1, 2].map((r) => p[r] - t[i * 3 + r]);
    const L = Math.hypot(...d);
    if (L < 1) return;
    const a = unit(d);
    const slope = Math.asin(Math.min(1, Math.max(-1, a[1])));
    let tilt = low ? Math.asin(Math.min(0.95, Math.max(-1, (floor - t[i * 3 + 1]) / L))) - slope : 0; // until the point just touches the ground
    const first = low ? 0.12 : 0; // what points straight down goes forward
    let way = Math.atan2(a[0] + Math.sin(at.yaw) * first, a[2] + Math.cos(at.yaw) * first) - at.yaw;
    if (lay) {
      const most = turn + (lay.a ? Math.acos(Math.min(1, Math.max(-1, a[0] * lay.a[0] + a[1] * lay.a[1] + a[2] * lay.a[2]))) : Math.PI);
      const was = lay.tilt ?? 0;
      const left = lay.on ? wrap(way - lay.way) : 0;
      if (Math.abs(tilt - was) > most) tilt = was + Math.sign(tilt - was) * most;
      if (Math.abs(left) > most) way = lay.way + Math.sign(left) * most;
      lay.on = low || tilt > 0.01 || Math.abs(left) > most;
      Object.assign(lay, { a, tilt, way });
      if (!lay.on) return;
    }
    const flat = Math.cos(slope + tilt);
    const b = [Math.sin(way + at.yaw) * flat, Math.sin(slope + tilt), Math.cos(way + at.yaw) * flat];
    // the shortest turn from a to b
    const v = cross(a, b);
    const c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const k = 1 / (1 + Math.max(-0.99, c));
    const Q = [
      c + v[0] * v[0] * k, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1],
      v[1] * v[0] * k + v[2], c + v[1] * v[1] * k, v[1] * v[2] * k - v[0],
      v[2] * v[0] * k - v[1], v[2] * v[1] * k + v[0], c + v[2] * v[2] * k,
    ];
    mul3(T, 0, Q, 0, R, i * 9);
    for (let r = 0; r < 9; r++) R[i * 9 + r] = T[r];
    for (let j = i + 1; j < sk.n; j++) if (this.below(j, i)) this.bone(j, pose, at);
  }

  below(i, root) {
    for (let u = this.sk.parent[i]; u >= 0; u = this.sk.parent[u]) if (u === root) return true;
    return false;
  }

  /** Turn bone i so that its child lies in direction d and its back faces along e. */
  point_(i, child, d, e) {
    const { sk, R } = this;
    const a = unit(sk.rest[child].map((v, k) => v - sk.rest[i][k]));
    const back = [0, 0, -1];
    const m = a[2] * -1;
    const f = unit([back[0] - a[0] * m, back[1] - a[1] * m, back[2] - a[2] * m]);
    const g = cross(a, f);
    const n = e[0] * d[0] + e[1] * d[1] + e[2] * d[2];
    const h = unit([e[0] - d[0] * n, e[1] - d[1] * n, e[2] - d[2] * n]);
    const j = cross(d, h);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R[i * 9 + r * 3 + c] = d[r] * a[c] + h[r] * f[c] + j[r] * g[c];
  }

  /** Write three rows of four numbers per bone, as the shader expects them. */
  write(out, at) {
    const { sk, R, t, sc } = this;
    for (let i = 0; i < sk.n; i++) {
      mul3(T, 0, R, i * 9, sk.toRest, i * 9);
      const p = sk.bind[i];
      const s = sc[i];
      for (let r = 0; r < 3; r++) {
        const o = at + i * 12 + r * 4;
        out[o] = T[r * 3] * s;
        out[o + 1] = T[r * 3 + 1] * s;
        out[o + 2] = T[r * 3 + 2] * s;
        out[o + 3] = t[i * 3 + r] - (T[r * 3] * p[0] + T[r * 3 + 1] * p[1] + T[r * 3 + 2] * p[2]) * s;
      }
    }
  }
}

function unit(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
