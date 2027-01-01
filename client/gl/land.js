// The land in three dimensions. The rules of the game only know three levels of ground (river, land, base; see levelOf in
// shared/map.js), and the river bed and the bases made here match them. Small hills and everything that stands around are
// decoration, the same for every player, and change nothing about where one can walk.
import { T } from '/shared/map.js';
import { noise2, polyDist, segDist } from '/shared/util.js';
import { Carpet } from './carpet.js';
import { ramps } from '../ramps.js';
import { STAIRS, WATER } from './frame.js';
import { paintSoil, soilPrograms } from './soil.js';
import { Scatter } from './scatter.js';
import { furnish } from './furnish.js';

const PAD = 2000; // land beyond the edge of the map, so that the view never ends
const STEP = 50;
const CHUNK = 20; // squares along one side of a piece of ground
export const BASE_HEIGHT = STAIRS.rise;

const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Land {
  /** @param map from mapOf() in shared/map.js */
  constructor(glx, models, map) {
    this.glx = glx;
    this.models = models;
    this.map = map;
    this.n = (map.size + 2 * PAD) / STEP + 1; // corners of the ground along a side
    this.lights = []; // [x, z, height, radius, [r, g, b], flicker]
  }

  /** Make everything, in slices so that the page stays alive. soil: from the land of another map, because it is the same everywhere */
  async build(progress, { detail = 1, soft = true, lean = false } = {}, soil = null) {
    const rest = () => new Promise((r) => { setTimeout(r, 0); });
    this.fields();
    progress(0.35);
    await rest();
    this.heights();
    this.mesh();
    progress(0.55);
    await rest();
    const p = soilPrograms(this.glx, { soft, lean });
    await this.glx.ready((k) => progress(0.55 + k * 0.2));
    this.soil = soil ?? paintSoil(this.glx, p);
    this.use(p);
    this.water = p.water;
    progress(0.8);
    await rest();
    this.scatter = new Scatter(this.glx, this.models, this.map.size);
    furnish(this, this.scatter, detail);
    this.scatter.seal();
    progress(1);
  }

  /** This land is not needed any more. Another one may go on with its soil. */
  free() {
    this.glx.free(this.field1, this.field2, this.heightTex, ...this.buffers);
    this.carpet?.free();
    this.scatter.free();
  }

  /** Which programs to draw the ground with, see groundPrograms() in soil.js. */
  use({ ground, bake }) {
    this.ground = ground;
    this.carpet?.free();
    this.carpet = bake ? new Carpet(this.glx, bake, this.uniforms) : null;
  }

  /** Before the picture: paint the ground that has come into view. */
  prepare(reach) {
    if (!this.carpet) return;
    this.bind();
    this.carpet.resize(...reach.size);
    this.carpet.lay(reach);
  }

  /** Distances on a coarse grid; the graphics card fills in between. */
  fields() {
    const { n: N } = this;
    const F1 = new Float32Array(N * N * 4);
    const F2 = new Float32Array(N * N * 4);
    const { size, side, tiles, bases, paths, camps, pits, laneDist, bankDist, isDawn } = this.map;
    const kind = (x, y, t) => {
      const [tx, ty] = [Math.floor(x / 100), Math.floor(y / 100)];
      if (tx < 0 || ty < 0 || tx >= side || ty >= side) return t === T.TREE ? 1 : 0;
      return tiles[ty * side + tx] === t ? 1 : 0;
    };
    const soft = (x, y, t) => {
      let s = 0;
      for (const dx of [-60, 0, 60]) for (const dy of [-60, 0, 60]) s += kind(x + dx, y + dy, t);
      return s / 9;
    };
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = i * STEP - PAD;
        const y = j * STEP - PAD;
        const o = (j * N + i) * 4;
        const cx = Math.min(size, Math.max(0, x));
        const cy = Math.min(size, Math.max(0, y));
        const out = Math.hypot(x - cx, y - cy);
        F1[o] = laneDist(cx, cy) + out;
        F1[o + 1] = Math.max(0, bankDist(x, y)) * (isDawn(cx, cy) ? 1 : -1);
        let p = 1e4;
        if (!out) for (const q of paths) p = Math.min(p, polyDist(x, y, q));
        F1[o + 2] = p + out;
        F1[o + 3] = soft(x, y, T.TREE);
        F2[o] = Math.min(...bases.map(([a, b]) => Math.hypot(x - a, y - b)));
        F2[o + 1] = Math.min(1e4, ...camps.map((c) => Math.hypot(x - c.x, y - c.y)));
        F2[o + 2] = Math.min(...pits.map((c) => Math.min(Math.hypot(x - c.x, y - c.y), segDist(x, y, c.x, c.y, c.ex * 1.4 - c.x * 0.4, c.ey * 1.4 - c.y * 0.4)[0] + 120))); // the way in is low, too
        F2[o + 3] = soft(x, y, T.CLIFF);
      }
    }
    this.F1 = F1;
    this.F2 = F2;
  }

  /** On which side of the river a place lies, also beyond the edge of the map. */
  isDawn(x, y) {
    const inside = (v) => Math.min(this.map.size, Math.max(0, v));
    return this.map.isDawn(inside(x), inside(y));
  }

  /** The river lies at WATER, lanes and jungle at about 0, a base at BASE_HEIGHT; the steep parts in between are where levelOf() in shared/map.js changes. */
  heights() {
    const { F1, F2, n: N, map: { size } } = this;
    const H = (this.H = new Float32Array(N * N));
    this.low = new Float32Array(N * N); // how much lower the ground is drawn, because stairs lie on it
    const stairs = ramps(this.map).filter((r) => r.base);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const [lane, river, path, woods] = F1.subarray(k * 4, k * 4 + 4);
        const [base, , pit, cliff] = F2.subarray(k * 4, k * 4 + 4);
        const x = i * STEP - PAD;
        const y = j * STEP - PAD;
        const road = 1 - smoothstep(180, 300, lane);
        let h = ((noise2(x / 520, y / 520, 3) - 0.5) * 34 + (noise2(x / 170, y / 170, 5) - 0.5) * 9) * (1 - road * 0.75);
        h += 20 * woods;
        // the river: a steep bank, and a ramp wherever a lane or a path comes down to the water
        const ramp = 1 - Math.min(smoothstep(200, 330, lane), smoothstep(90, 190, path));
        const bed = WATER - lerp(24, 9, 1 - smoothstep(220, 460, lane)) + (noise2(x / 150, y / 150, 9) - 0.5) * 7;
        const shore = WATER + 6 + (noise2(x / 140, y / 140, 14) - 0.5) * 30 * (1 - ramp); // a narrow beach at the foot, here and there under water
        const span = lerp(46, 170, smoothstep(0.32, 0.72, noise2(x / 270, y / 270, 12))); // steep in some places, gentle in others
        const wet = Math.abs(river);
        const low = lerp(bed, shore, smoothstep(200, lerp(335, 300, ramp), wet));
        h = lerp(low, h + 9 * (1 - smoothstep(400, 560, wet)), smoothstep(lerp(374 - span * 0.5, 285, ramp), lerp(374 + span * 0.55, 440, ramp), wet));
        const den = WATER + 3 - 21 * (1 - smoothstep(120, 285, pit)) + (noise2(x / 90, y / 90, 4) - 0.5) * 5;
        h = Math.min(h, lerp(h, den, 1 - smoothstep(320, 415, pit)));
        // a base: cliffs around it, and a ramp for every lane that ends where the base begins for the rules
        const side = smoothstep(310, 390, lane);
        let high = 1 - smoothstep(lerp(1935, 2012, side), lerp(2210, 2092, side), base);
        for (const r of stairs) {
          const [a, u] = [Math.abs((y - r.y) * r.ux - (x - r.x) * r.uy), (x - r.x) * r.ux + (y - r.y) * r.uy];
          if (a > r.half + 60 || Math.abs(u) > r.run / 2 + 160) continue;
          const on = 1 - smoothstep(r.half, r.half + 60, a);
          high = lerp(high, Math.min(1, Math.max(0, u / r.run + 0.5)), on);
          h *= 1 - on;
          this.low[k] = 22 * (1 - smoothstep(r.half - 40, r.half, a)) * (1 - smoothstep(r.run / 2 - 10, r.run / 2 + 40, Math.abs(u)));
        }
        h = lerp(h, BASE_HEIGHT, high);
        h += cliff * 34 * (base < 2300 ? smoothstep(700, 900, lane) : 1); // boulders, but no hill behind a wall
        const out = Math.max(-x, x - size, -y, y - size);
        if (out > -260) h = lerp(h, 128 + noise2(x / 600, y / 600, 8) * 150, smoothstep(-200, 520, out));
        H[k] = h;
      }
    }
  }

  /** Height of the ground at a place on the map. */
  at(x, y) {
    const { H, n: N } = this;
    const gx = Math.min(N - 1.001, Math.max(0, (x + PAD) / STEP));
    const gy = Math.min(N - 1.001, Math.max(0, (y + PAD) / STEP));
    const i = gx | 0;
    const j = gy | 0;
    const u = gx - i;
    const v = gy - j;
    const k = j * N + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + N] * (1 - u) + H[k + N + 1] * u) * v;
  }

  /** One of the fields at a place: field(1, 0, x, y) = distance to a lane. */
  field(n, c, x, y) {
    const F = n === 1 ? this.F1 : this.F2;
    const N = this.n;
    const i = Math.min(N - 1, Math.max(0, Math.round((x + PAD) / STEP)));
    const j = Math.min(N - 1, Math.max(0, Math.round((y + PAD) / STEP)));
    return F[(j * N + i) * 4 + c];
  }

  /** How much every place lies above its surroundings: more than 0 on the edge of high ground, less at its foot. */
  rise() {
    const { H, n: N } = this;
    const R = 3;
    const pass = (from, step) => {
      const to = new Float32Array(from.length);
      for (let k = 0; k < to.length; k++) {
        let s = 0;
        for (let d = -R; d <= R; d++) s += from[Math.min(to.length - 1, Math.max(0, k + d * step))];
        to[k] = s / (2 * R + 1);
      }
      return to;
    };
    return pass(pass(H, 1), N).map((v, k) => H[k] - v);
  }

  mesh() {
    const { glx, H, n: N, map: { ancients, fountains } } = this;
    const rise = this.rise();
    const v = new Float32Array(N * N * 4);
    const nrm = new Int8Array(N * N * 4);
    const tex = new Float32Array(N * N * 4);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const dx = H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)];
        const dy = H[Math.min(N - 1, j + 1) * N + i] - H[Math.max(0, j - 1) * N + i];
        const l = Math.hypot(dx, dy, 2 * STEP);
        v.set([i * STEP - PAD, H[k] - this.low[k], j * STEP - PAD, 1], k * 4);
        nrm.set([(-dx / l) * 127, ((2 * STEP) / l) * 127, (-dy / l) * 127, 0], k * 4);
        tex.set([H[k], dx / (2 * STEP), dy / (2 * STEP), rise[k]], k * 4);
      }
    }
    const { gl } = glx;
    gl.bindVertexArray(null);
    const idx = [];
    this.chunks = [];
    const C = (N - 1) / CHUNK;
    for (let cj = 0; cj < C; cj++) {
      for (let ci = 0; ci < C; ci++) {
        const from = idx.length;
        for (let j = cj * CHUNK; j < (cj + 1) * CHUNK; j++) {
          for (let i = ci * CHUNK; i < (ci + 1) * CHUNK; i++) {
            const a = j * N + i;
            // cut every square along the diagonal that follows the slope better
            if (Math.abs(H[a] - H[a + N + 1]) < Math.abs(H[a + 1] - H[a + N])) idx.push(a, a + N, a + N + 1, a, a + N + 1, a + 1);
            else idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1);
          }
        }
        this.chunks.push({ x: ci * CHUNK * STEP - PAD, z: cj * CHUNK * STEP - PAD, from, n: idx.length - from });
      }
    }
    const [places, normals, corners] = [glx.buffer(v), glx.buffer(nrm), glx.buffer(new Uint32Array(idx), 'STATIC_DRAW', 'ELEMENT_ARRAY_BUFFER')];
    this.vao = glx.vao([{ buffer: places, stride: 16, attrs: [[0, 4, 'FLOAT', 0]] }, { buffer: normals, stride: 4, attrs: [[1, 3, 'BYTE', 0, 'norm']] }], corners);
    this.buffers = [{ v: this.vao }, ...[places, normals, corners].map((b) => ({ b }))];
    this.field1 = glx.texture(N, N, { data: this.F1, format: 'FIELD' });
    this.field2 = glx.texture(N, N, { data: this.F2, format: 'FIELD' });
    this.heightTex = glx.texture(N, N, { data: tex, format: 'FIELD' });
    // texel centres lie on the grid points
    this.fieldAt = [-PAD - STEP / 2, -PAD - STEP / 2, 1 / (N * STEP)];
    this.uniforms = {
      uField1: 5, uField2: 6, uHeight: 7, uFieldAt: this.fieldAt, uSoil: 8, uSlope: 9, uShadow: 0, uSlant: 1, uLight: 2, uCarpet1: 12, uCarpet2: 13,
      uHeart: [0, 1].flatMap((i) => [ancients[i].x, ancients[i].y, fountains[i].x, fountains[i].y]),
    };
  }

  bind() {
    const { glx } = this;
    [this.field1, this.field2, this.heightTex, this.soil.color, this.soil.slope].forEach((t, i) => glx.bind(5 + i, t));
    this.carpet?.maps?.forEach((t, i) => glx.bind(12 + i, t));
  }

  /** view: { x0, x1, z0, z1 } */
  drawGround(view, prog = this.ground) {
    const { gl } = this.glx;
    this.glx.use(prog, this.uniforms);
    if (this.carpet) this.glx.set(prog, { uCarpetAt: this.carpet.scale });
    gl.bindVertexArray(this.vao);
    const S = CHUNK * STEP;
    let from = 0;
    let n = 0; // neighbours in one go
    for (const c of this.chunks) {
      if (c.x > view.x1 || c.x + S < view.x0 || c.z > view.z1 || c.z + S < view.z0) continue;
      if (from + n !== c.from) {
        if (n) gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, from * 4);
        from = c.from;
        n = 0;
      }
      n += c.n;
    }
    if (n) gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, from * 4);
  }

  drawWater(view) {
    const { gl } = this.glx;
    const end = this.map.size + PAD;
    this.glx.use(this.water, { ...this.uniforms, uArea: [Math.max(-PAD, view.x0), Math.max(-PAD, view.z0), Math.min(end, view.x1), Math.min(end, view.z1)] });
    gl.bindVertexArray(this.glx.empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
