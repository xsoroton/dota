// Things that stand around by the thousand: trees, rocks, grass, lamps. They never move, so their places are sorted
// into squares once, and only what is in view is handed to the graphics card, the nearest first: what stands in front then
// hides the rest before it is painted.
import { Places } from './places.js';
import { PLANT } from './shaders.js';

const CELL = 400;
const FROM = -2000; // the squares also cover the woods beyond the edge of the map; what lies further out counts to the last square
const DROP = 80; // shadows may fall on ground that lies this much lower

export class Scatter {
  /** @param size length of a side of the map. The squares reach as far beyond its edge as the land does. */
  constructor(glx, models, size) {
    this.glx = glx;
    this.models = models;
    this.side = Math.ceil((size - 2 * FROM) / CELL);
    this.types = new Map(); // model id -> { model, list, starts, all, balls, buffer, vao, ... }
    this.rows = 0;
  }

  /**
   * @param {{ yaw?: number, s?: number, sy?: number, tilt?: number, roll?: number, tint?: number[], glow?: number }} o
   */
  add(id, x, y, z, { yaw = 0, s = 1, sy = s, tilt = 0, roll = 0, tint = [1, 1, 1], glow = 1 } = {}) {
    let t = this.types.get(id);
    if (!t) {
      const model = this.models.get(id);
      if (!model) return;
      this.types.set(id, (t = { id, model, list: [] }));
    }
    const [c, k] = [Math.cos(yaw), Math.sin(yaw)];
    const [ct, st, cr, sr] = [Math.cos(tilt), Math.sin(tilt), Math.cos(roll), Math.sin(roll)];
    // yaw, then tilt around x, then roll around z
    const m = [c * cr + k * st * sr, -c * sr + k * st * cr, k * ct, ct * sr, ct * cr, -st, -k * cr + c * st * sr, k * sr + c * st * cr, c * ct];
    t.list.push({ cell: this.square(z) * this.side + this.square(x), z, s: Math.max(s, sy), up: sy, v: [m[0] * s, m[1] * sy, m[2] * s, x, m[3] * s, m[4] * sy, m[5] * s, y, m[6] * s, m[7] * sy, m[8] * s, z, ...tint.map((v) => v * 0.86), glow] });
  }

  /** In which row or column of squares a place lies. */
  square(v) { return Math.min(this.side - 1, Math.max(0, Math.floor((v - FROM) / CELL))); }

  /** Sort everything; nothing can be added afterwards. */
  seal() {
    const { side } = this;
    this.places = new Places(this.glx, [...this.types.values()].reduce((n, t) => n + t.list.length, 0));
    for (const t of this.types.values()) {
      const { info, box } = t.model;
      t.list.sort((a, b) => a.cell - b.cell || b.z - a.z);
      t.total = t.list.length;
      t.first = this.places.n; // the number of the first one of this kind
      t.balls = new Float32Array(t.total * 4); // around each of them: middle, radius
      t.starts = new Uint32Array(side * side + 1);
      const mid = (box.low + box.high) / 2;
      const r = Math.hypot(box.wide, (box.high - box.low) / 2);
      t.list.forEach((e, i) => {
        this.places.data.set(e.v, this.places.next());
        t.balls.set([e.v[3] + e.v[1] * mid, e.v[7] + e.v[5] * mid, e.v[11] + e.v[9] * mid, r * e.s], i * 4);
        t.starts[e.cell + 1]++;
      });
      for (let i = 0; i < side * side; i++) t.starts[i + 1] += t.starts[i];
      t.list = null;
      t.order = new Float32Array(0); // the numbers of those in view
      t.sent = 0; // how many of them the graphics card has
      t.rows = new Uint32Array(side + 1); // where each row of squares begins in t.order, the nearest row first
      t.near = 0; // how many stand between the viewer and a hero
      t.shades = 0; // how many are out of view, but their shadow is not
      t.leafy = info.leaves !== undefined;
      t.tree = info.leaves > 0;
      t.plant = !(box.mats & ~PLANT);
      t.small = info.top < 50;
      t.buffer = this.glx.gl.createBuffer();
      t.vao = this.models.vao(t.model, t.buffer);
    }
    this.places.upload();
  }

  free() { this.glx.free(this.places.tex, ...[...this.types.values()].flatMap((t) => [t.vao, { b: t.buffer }])); }

  /**
   * Choose what is in view.
   * @param {{ x0: number, x1: number, z0: number, z1: number }} area a rectangle around all that can be seen
   * @param {Float32Array} planes what the camera sees, see sides()
   * @param {number[]} sun direction to the light
   * @param {{ eye: number[], at: Float32Array, n: number }} see places that trees must not hide: position, radius
   */
  look(area, planes, sun, see) {
    const { side } = this;
    const [i0, i1, j0, j1] = [area.x0, area.x1, area.z0, area.z1].map((v) => this.square(v));
    const { gl } = this.glx;
    this.rows = j1 - j0 + 1;
    for (const t of this.types.values()) {
      let most = 0;
      for (let j = j0; j <= j1; j++) most += t.starts[j * side + i1 + 1] - t.starts[j * side + i0];
      t.n = 0;
      t.near = 0;
      t.shades = 0;
      if (!most) {
        t.rows.fill(0);
        continue;
      }
      if (t.order.length < most) t.order = new Float32Array(Math.ceil(most * 1.4)).fill(-1);
      const { balls, order } = t;
      let changed = false; // otherwise the graphics card has it already
      const put = (k) => {
        if (order[n] !== t.first + k) {
          order[n] = t.first + k;
          changed = true;
        }
        n++;
      };
      const fall = t.small ? 0 : (t.model.box.high * 1.6 + DROP) / Math.max(0.3, sun[1]);
      let n = 0;
      spare.length = 0;
      for (let j = j1, row = 0; j >= j0; j--, row++) {
        t.rows[row] = n;
        for (let k = t.starts[j * side + i0], end = t.starts[j * side + i1 + 1]; k < end; k++) {
          const o = k * 4;
          const seen = inside(planes, balls[o], balls[o + 1], balls[o + 2], balls[o + 3], sun, fall);
          if (!seen) continue;
          if (seen === 1) spare.push(k);
          else if (t.tree && hides(see, balls[o], balls[o + 1], balls[o + 2], balls[o + 3])) {
            spare.unshift(k);
            t.near++;
          } else put(k);
        }
      }
      for (let row = this.rows; row <= side; row++) t.rows[row] = n;
      for (const k of spare) put(k);
      t.n = n;
      t.shades = spare.length - t.near;
      if (n <= t.sent && !changed) continue;
      t.sent = n;
      gl.bindBuffer(gl.ARRAY_BUFFER, t.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, order, gl.DYNAMIC_DRAW, 0, n);
    }
  }

  /** Does anything large stand between the camera and a place? It can only stand near it: the camera looks down steeply. */
  covers(place) {
    const [x, , z] = place.at;
    const { side } = this;
    const [i0, i1, j0, j1] = [x - 300, x + 300, z - 200, z + 500].map((v) => this.square(v));
    for (const t of this.types.values()) {
      if (t.small) continue;
      const { balls, starts } = t;
      for (let j = j0; j <= j1; j++) {
        for (let k = starts[j * side + i0], end = starts[j * side + i1 + 1]; k < end; k++) if (hides(place, balls[k * 4], balls[k * 4 + 1], balls[k * 4 + 2], balls[k * 4 + 3])) return true;
      }
    }
    return false;
  }

  /** Everything that throws a shadow into the picture. leaves: share of the leaves to draw */
  drawShadows(prog, leaves = 1) {
    this.glx.use(prog, { uPlaces: this.places.bind() });
    for (const t of this.types.values()) if (!t.small && t.n) this.some(t, prog, 0, t.n, leaves);
    this.glx.cull(true);
  }

  /**
   * @param {{ plant: object, solid: object, tree: object }} progs for plants, for everything else, for trees in front of heroes
   * @param {number} leaves share of the leaves to draw
   * @param {boolean} sorted all kinds of trees together from near to far: more commands, but fewer pixels are painted twice
   */
  draw({ plant, solid, tree }, leaves = 1, sorted = true) {
    const { glx } = this;
    const uPlaces = this.places.bind();
    glx.use(plant, { uPlaces });
    for (let row = 0; row < (sorted ? this.rows : 1); row++) {
      for (const t of this.types.values()) if (t.tree && t.n) this.some(t, plant, t.rows[row], sorted ? t.rows[row + 1] : t.rows[this.rows], leaves);
    }
    for (const prog of [plant, solid]) {
      glx.use(prog, { uPlaces });
      for (const t of this.types.values()) if (!t.tree && t.n && t.plant === (prog === plant)) this.some(t, prog, 0, t.n - t.shades, leaves);
    }
    glx.use(tree, { uPlaces });
    for (const t of this.types.values()) if (t.near) this.some(t, tree, t.n - t.shades - t.near, t.n - t.shades, leaves);
    glx.cull(true);
  }

  /** Draw the instances from..to of one kind. */
  some(t, prog, from, to, share) {
    if (to <= from) return;
    const { gl } = this.glx;
    const { model } = t;
    this.glx.set(prog, { uSize: model.size });
    this.models.bind(t.vao, from);
    let at = 0;
    let { count } = model;
    if (t.tree) {
      // trunk and crowns are closed, only leaves are seen from both sides
      this.glx.cull(true);
      at = model.info.leaves;
      gl.drawElementsInstanced(gl.TRIANGLES, at, model.type, 0, to - from);
      count = Math.floor(((count - at) * share) / 3) * 3;
    }
    this.glx.cull(!t.leafy);
    gl.drawElementsInstanced(gl.TRIANGLES, count, model.type, at * (model.wide ? 4 : 2), to - from);
  }
}

const spare = [];

/** The four sides of what the camera sees, as planes that point inwards. */
export function sides(m) {
  const out = new Float32Array(16);
  [[0, 1], [0, -1], [1, 1], [1, -1]].forEach(([row, sign], i) => {
    const p = [0, 1, 2, 3].map((c) => m[c * 4 + 3] + sign * m[c * 4 + row]);
    const l = Math.hypot(p[0], p[1], p[2]);
    out.set(p.map((v) => v / l), i * 4);
  });
  return out;
}

/** 2: a ball is in view, 1: only its shadow may be, 0: neither. fall: how far the shadow reaches along the light */
export function inside(p, x, y, z, r, sun, fall) {
  let out = 2;
  for (let i = 0; i < 16; i += 4) {
    const d = p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3];
    if (d >= -r) continue;
    if (d - (p[i] * sun[0] + p[i + 1] * sun[1] + p[i + 2] * sun[2]) * fall < -r) return 0;
    out = 1;
  }
  return out && (out === 2 || fall > 0) ? out : 0;
}

/** Does a tree stand where the view of a hero should stay free? The same rule as in the shader (SEE in shaders.js). */
export function hides({ eye, at, n }, x, y, z, r) {
  for (let i = 0; i < n * 4; i += 4) {
    const [a, b, c] = [at[i] - eye[0], at[i + 1] - eye[1], at[i + 2] - eye[2]];
    const [p, q, s] = [x - eye[0], y - eye[1], z - eye[2]];
    const t = Math.min(1, Math.max(0, (p * a + q * b + s * c) / (a * a + b * b + c * c)));
    if (Math.hypot(p - a * t, q - b * t, s - c * t) < at[i + 3] * 1.25 + r) return true;
  }
  return false;
}
