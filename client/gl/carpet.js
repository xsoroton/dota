// The ground around the camera as a finished picture. Mixing grass, roads and stones takes several hundred steps for every
// pixel, and the result never changes. So it is painted once, square by square, into two textures that are a little larger
// than the view, and only what the camera newly reaches is added. Each place has a fixed spot in the textures, which repeat
// endlessly: what comes into view on one side takes the spot of what went out on the other.
const TILE = 128; // pixels along the side of a square

export class Carpet {
  /** @param {object} paint program that paints the ground, see GROUND_FS in soil.js */
  constructor(glx, paint, uniforms) {
    this.glx = glx;
    this.paint = paint;
    this.uniforms = uniforms;
    this.scale = [0, 0]; // from places on the map to places in the textures
  }

  /** Make room for a picture of this size. */
  resize(w, h) {
    const { glx } = this;
    const { gl } = glx;
    const [W, H] = [Math.ceil(w * 1.5 / TILE) + 2, Math.ceil(h * 1.8 / TILE) + 2];
    if (this.W === W && this.H === H) return;
    this.free();
    Object.assign(this, { W, H });
    // colour and shade in the corners; slope, rings, embers. The second level is half as large, for what is far away
    this.maps = ['SRGB8', 'RGBA8'].map((format) => glx.texture(W * TILE, H * TILE, { format, repeat: true, levels: 2 }));
    this.target = glx.target(this.maps[0], null, -1, this.maps[1]);
    this.halves = this.maps.map((t) => [0, 1].map((level) => {
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, level);
      return { f };
    }));
    this.have = new Array(W * H).fill(''); // what is painted on every spot
    this.per = Infinity;
    this.fine = 1;
  }

  free() {
    if (this.maps) this.glx.free(...this.maps, this.target, ...this.halves.flat());
    this.maps = null;
    this.W = 0;
  }

  /**
   * Paint what is missing.
   * @param {{ x0: number, x1: number, z0: number, z1: number, fine: number }} area what can be seen, and with how many pixels
   *   of the picture for one unit of the map
   */
  lay(area) {
    const { W, H, glx } = this;
    const { gl } = glx;
    // a little finer than the picture, if there is room. Another size means to paint everything again, so it only follows large steps
    const room = Math.min(((W - 1) * TILE - 16) / (area.x1 - area.x0), ((H - 1) * TILE - 16) / (area.z1 - area.z0));
    if (this.per > room || Math.abs(Math.log2(area.fine / this.fine)) > 0.25) {
      this.fine = area.fine;
      this.per = Math.min(area.fine * 1.25, room * 0.94);
      this.scale = [this.per / (W * TILE), this.per / (H * TILE)];
    }
    const { per } = this; // pixels for one unit of the map
    const [i0, i1, j0, j1] = [area.x0 * per - 8, area.x1 * per + 8, area.z0 * per - 8, area.z1 * per + 8].map((v) => Math.floor(v / TILE));
    const todo = []; // neighbours in a row are painted in one go: spot, how many, place on the map
    for (let j = j0; j <= j1; j++) {
      const q = mod(j, H);
      let last = null;
      for (let i = i0; i <= i1; i++) {
        const p = mod(i, W);
        const name = `${i},${j},${per}`;
        if (this.have[q * W + p] === name) {
          last = null;
          continue;
        }
        this.have[q * W + p] = name;
        if (last && p > 0) last[2]++;
        else todo.push((last = [p, q, 1, i, j]));
      }
    }
    if (!todo.length) return;
    glx.to(this.target);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    glx.cull(false);
    glx.use(this.paint, this.uniforms);
    for (const [p, q, n, i, j] of todo) {
      gl.viewport(p * TILE, q * TILE, n * TILE, TILE);
      glx.set(this.paint, { uPlace: [((i - p) * TILE) / per, ((j - q) * TILE) / per, 1 / per] });
      glx.fullscreen();
    }
    for (const [all, half] of this.halves) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, all.f);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, half.f);
      for (const [p, q, n] of todo) {
        const at = [p, q, p + n, q + 1];
        gl.blitFramebuffer(...at.map((v) => v * TILE), ...at.map((v) => (v * TILE) / 2), gl.COLOR_BUFFER_BIT, gl.LINEAR);
      }
    }
  }
}

const mod = (a, n) => ((a % n) + n) % n;
