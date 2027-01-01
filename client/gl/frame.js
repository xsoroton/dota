// The block of values all shaders share (see FRAME in shaders.js), and the light of the hour.
import { invert, lerp3, lookAt, mul, norm, ortho } from './mat.js';

/** How high the water stands; the land around it lies at about 0, see heights() in land.js. */
export const WATER = -64;
/** The stairs into a base: half their width, how far they reach in all, how high they lead, number of steps. The model in tools/sculpt/nature.js fits the ground in land.js. */
export const STAIRS = { half: 300, run: 260, rise: 150, steps: 8 };
const FLOATS = 16 * 2 + 4 * 7;

/** Sun high in the south-west, so shadows fall away from the viewer; the moon stands across. */
export const DAY = { sun: norm([-0.52, 0.86, 0.34]), col: [3.05, 2.62, 1.98], sky: [0.52, 0.66, 0.9], earth: [0.32, 0.27, 0.19], shadow: 0.9 };
export const NIGHT = { sun: norm([0.42, 0.9, 0.3]), col: [0.62, 0.82, 1.4], sky: [0.2, 0.27, 0.5], earth: [0.08, 0.09, 0.15], shadow: 0.75 };

export class Frame {
  constructor(glx) {
    this.glx = glx;
    this.data = new Float32Array(FLOATS);
    const { gl } = glx;
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.buffer);
    gl.bufferData(gl.UNIFORM_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    this.night = 0;
    this.sun = DAY.sun;
  }

  /**
   * @param {{ vp: Float32Array, eye: number[], time: number, night: number, shadow?: Float32Array, texel?: number, fog?: boolean,
   *   lightRect?: number[], scale?: number, size?: number, look?: object }} o   size: length of a side of the map
   */
  set(o) {
    const d = this.data;
    const n = o.night ?? 0;
    const L = o.look;
    const mix = (k) => (L?.[k] ? L[k] : lerp3(DAY[k], NIGHT[k], n));
    this.sun = Frame.sun(n, L);
    d.set(o.vp, 0);
    if (o.shadow) d.set(o.shadow, 16);
    d.set([...o.eye, o.time % 3600], 32);
    d.set([...this.sun, L?.shadow ?? DAY.shadow + (NIGHT.shadow - DAY.shadow) * n], 36);
    d.set([...mix('col'), n], 40);
    d.set([...mix('sky'), o.fog ? 1 : 0], 44);
    d.set([...mix('earth'), o.texel ?? 1 / 2048], 48);
    d.set(o.lightRect ?? [0, 0, 0.0001, 0.0001], 52);
    d.set([1 / (o.size ?? 10000), WATER, o.detail ?? 1, o.scale ?? 1], 56);
    const { gl } = this.glx;
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.buffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.buffer);
  }

  /** Direction of the light at a certain time of day. */
  static sun(night, look) { return look?.sun ?? norm(lerp3(DAY.sun, NIGHT.sun, night)); }

  /** Shadow projection that covers a sphere of radius r around a point. Moves in whole texels, so edges do not crawl. */
  static shadow(sun, center, r, size, depth = 2600) {
    const eye = center.map((v, i) => v + sun[i] * depth * 0.5);
    const view = lookAt(eye, center, Math.abs(sun[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0]);
    const p = ortho(-r, r, -r, r, 1, depth);
    const m = mul(p, view);
    for (const i of [12, 13]) m[i] = Math.round((m[i] * size) / 2) / (size / 2);
    return m;
  }
}

export { invert };
