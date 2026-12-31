// Draws all moving figures and buildings: one call per model, however many of them there are.
import { Stream } from './core.js';
import { FRAME, LOOKS } from './shaders.js';

const ROWS = 384;
const WIDTH = LOOKS + 4; // dots for one figure: three for every joint, four for how it looks

/** Figures behind trees and buildings shine through as flat shapes in the colour of their side. */
export const GHOST_FS = `
${FRAME}
in vec3 vP;
in vec3 vN;
flat in vec4 vRim;
out vec4 o;
void main() {
  float f = 1.0 - abs(dot(normalize(vN), normalize(uEye.xyz - vP)));
  o = vec4(vRim.rgb * (0.16 + 0.55 * f * f), 0.42);
}`;

export class Crowd {
  constructor(glx, models) {
    this.glx = glx;
    this.models = models;
    this.bones = glx.texture(WIDTH, ROWS, { format: 'RGBA32F', linear: false });
    this.data = new Float32Array(WIDTH * 4 * ROWS);
    this.rows = new Stream(glx, 1, ROWS); // which row belongs to which figure, in the order they are drawn
    this.vaos = new Map(); // list of triangles -> vertex array
    this.list = [];
    this.batches = [];
  }

  begin() { this.list.length = 0; }

  /**
   * @param {object} fig a Figure after update()
   * @param {{ group?: number, flash?: number, alpha?: number, tint?: number[], rim?: number[], team?: number[], glow?: number, seed?: number }} o
   *   group: bit that tells when to draw it; tint and rim: [r, g, b, amount]; team: colour of banners and cloth
   */
  add(fig, { group = 1, flash = 0, alpha = 1, tint = NONE, rim = NONE, team = WHITE, glow = 1, seed = 0 } = {}) {
    const row = this.list.length;
    if (row >= ROWS) return;
    fig.solver.write(this.data, row * WIDTH * 4);
    this.data.set([flash, alpha, seed, 0, ...tint, ...rim, team[0], team[1], team[2], glow], (row * WIDTH + LOOKS) * 4);
    this.list.push({ fig, model: fig.model, group, row, glow });
  }

  end() {
    const { list, rows, glx } = this;
    if (!list.length) {
      this.batches.length = 0;
      return;
    }
    const n = list.length;
    list.sort((a, b) => a.group - b.group || (a.model.id < b.model.id ? -1 : a.model.id > b.model.id ? 1 : 0));
    rows.n = 0;
    this.batches.length = 0;
    let last = null;
    for (const e of list) {
      rows.data[rows.next()] = e.row;
      if (last && last.model === e.model && last.group === e.group) last.n++;
      else this.batches.push((last = { model: e.model, group: e.group, from: rows.n - 1, n: 1 }));
    }
    rows.upload();
    glx.update(this.bones, this.data.subarray(0, n * WIDTH * 4), 0, 0, WIDTH, n);
  }

  /** Draw the figures whose group is in the mask. less: which version with fewer triangles will do, 'rough' or 'lean' (see models.js) */
  draw(prog, mask, uniforms, less = '') {
    const { glx } = this;
    const { gl } = glx;
    glx.bind(4, this.bones);
    glx.use(prog, { uBones: 4, ...uniforms });
    for (const b of this.batches) {
      if (!(b.group & mask)) continue;
      const { index, count } = b.model[less] || b.model;
      let v = this.vaos.get(index);
      if (!v) this.vaos.set(index, (v = this.models.vao({ ...b.model, index }, this.rows.buffer)));
      this.models.bind(v, b.from);
      glx.cull(b.model.info.leaves === undefined);
      glx.set(prog, { uSize: b.model.size });
      gl.drawElementsInstanced(gl.TRIANGLES, count, b.model.type, 0, b.n);
    }
    glx.cull(true);
  }
}
const NONE = [0, 0, 0, 0];
const WHITE = [1, 1, 1];
