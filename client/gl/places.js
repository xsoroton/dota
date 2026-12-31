// Where everything without joints stands: trees, rocks, stones that fly through the air. Four dots of a texture for each
// (three rows of a matrix, colour and glow), which the shaders look up by number. See MODEL_VS in shaders.js.

const FLOATS = 16;
const ROW = 64; // so many in one row of the texture, the shaders count on it
const UNIT = 3;

export class Places {
  /** @param {number} most room for so many */
  constructor(glx, most) {
    this.glx = glx;
    const rows = Math.max(1, Math.ceil(most / ROW));
    this.most = most;
    this.n = 0;
    this.data = new Float32Array(rows * ROW * FLOATS);
    this.tex = glx.texture(ROW * 4, rows, { format: 'RGBA32F', linear: false });
  }

  /** Where in this.data the next one goes, or -1 when full. Its number is this.n before the call. */
  next() { return this.n < this.most ? this.n++ * FLOATS : -1; }

  /** Give them to the graphics card. */
  upload() {
    if (!this.n) return;
    const rows = Math.ceil(this.n / ROW);
    this.glx.update(this.tex, this.data.subarray(0, rows * ROW * FLOATS), 0, 0, ROW * 4, rows);
  }

  /** The value for uPlaces. */
  bind() {
    this.glx.bind(UNIT, this.tex);
    return UNIT;
  }
}
