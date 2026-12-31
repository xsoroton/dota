// Bars, names and numbers above the finished picture. A second canvas for them would have to be emptied and copied to
// the graphics card as a whole for every picture; here they are one list of rectangles and one command.
import { Stream } from './core.js';

const VS = `
layout(location = 0) in vec4 aBox;  // left, top, width, height in pixels
layout(location = 1) in vec4 aFrom; // the same in the sheet
layout(location = 2) in vec4 aTop;  // colour at the upper edge, opacity
layout(location = 3) in vec4 aEnd;  // at the lower edge
uniform vec2 uScreen;
uniform float uSheet;
out vec2 vUv;
out vec4 vCol;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1), p = (aBox.xy + q * aBox.zw) / uScreen;
  vUv = (aFrom.xy + q * aFrom.zw) / uSheet;
  vCol = mix(aTop, aEnd, q.y);
  vCol.rgb *= vCol.a;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}`;
const FS = `
in vec2 vUv;
in vec4 vCol;
out vec4 o;
uniform sampler2D uTex;
void main() { o = texture(uTex, vUv) * vCol; }`;

const FONTS = ['600 13px "Barlow Condensed"', '700 13px "Barlow Condensed"'];
const SHEET = 1024;
const MOST = 1500; // rectangles in one picture

export const inkPrograms = (glx) => ({ inkProg: glx.program(VS, FS) });

export class Ink {
  constructor(glx) {
    this.glx = glx;
    Object.assign(this, inkPrograms(glx));
    this.list = new Stream(glx, 16, MOST);
    this.vao = glx.vao([{ buffer: this.list.buffer, stride: 64, divisor: 1, attrs: [0, 1, 2, 3].map((i) => [i, 4, 'FLOAT', i * 16]) }]);
    this.sheet = glx.texture(SHEET, SHEET);
    glx.update(this.sheet, new Uint8Array(4 * 4 * 4).fill(255), 0, 0, 4, 4); // a white corner, for plain rectangles
    this.desk = document.createElement('canvas'); // where new pictures are painted
    this.c = this.desk.getContext('2d', { willReadFrequently: true });
    this.colors = new Map();
    this.wipe();
    // what was written with a substitute, because the real letters were still on their way, has to go
    const again = () => { this.full = true; };
    document.fonts?.addEventListener?.('loadingdone', again);
    if (document.fonts?.load) Promise.all(FONTS.map((f) => document.fonts.load(f))).then(again, again);
  }

  /** Forget all pictures. */
  wipe() {
    this.have = new Map();
    this.at = [8, 0, 0]; // where the next one goes, height of its row
    this.full = false;
  }

  begin(dpr) {
    if (this.full || dpr !== this.dpr) this.wipe();
    this.dpr = dpr;
    this.list.n = 0;
  }

  /** '#rgb', '#rrggbb', 'rgb()' or 'rgba()' as four numbers. */
  color(css) {
    let v = this.colors.get(css);
    if (!v) {
      if (css[0] === '#') {
        const h = css.length < 7 ? [...css.slice(1)].map((q) => q + q).join('') : css.slice(1);
        v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).concat(1);
      } else v = css.match(/[\d.]+/g).map((q, i) => (i < 3 ? q / 255 : Number(q)));
      if (v.length < 4) v.push(1);
      this.colors.set(css, v);
    }
    return v;
  }

  slab(x, y, w, h, top, end, dim) {
    if (w <= 0 || h <= 0) return;
    const o = this.list.next();
    if (o < 0) return;
    const { dpr, list: { data: d } } = this;
    const [a, b] = [this.color(top), this.color(end)];
    d[o] = x * dpr; d[o + 1] = y * dpr; d[o + 2] = w * dpr; d[o + 3] = h * dpr;
    d[o + 4] = d[o + 5] = 2; d[o + 6] = d[o + 7] = 0;
    for (let i = 0; i < 3; i++) { d[o + 8 + i] = a[i]; d[o + 12 + i] = b[i]; }
    d[o + 11] = a[3] * dim; d[o + 15] = b[3] * dim;
  }

  /** See Renderer.stamp */
  stamp(name, x, y, reach, paint, dim, size) {
    let s = this.have.get(name);
    if (!s) {
      s = this.paint(reach, paint);
      if (!s) return; // no room: the sheet starts anew with the next picture
      this.have.set(name, s);
    }
    const o = this.list.next();
    if (o < 0) return;
    const { dpr, list: { data: d } } = this;
    // whole pixels keep letters sharp
    const [px, py] = size === 1 ? [Math.round(x * dpr) - s.left, Math.round(y * dpr) - s.top] : [x * dpr - s.left * size, y * dpr - s.top * size];
    d[o] = px; d[o + 1] = py; d[o + 2] = s.w * size; d[o + 3] = s.h * size;
    d[o + 4] = s.x; d[o + 5] = s.y; d[o + 6] = s.w; d[o + 7] = s.h;
    for (let i = 8; i < 16; i++) d[o + i] = i % 4 === 3 ? dim : 1;
  }

  /** Paint a picture on the desk and take it to the sheet. */
  paint(reach, paint) {
    const { c, desk, dpr, glx, at } = this;
    const { gl } = glx;
    const [left, top, right, bottom] = reach(c).map((v) => Math.ceil(v * dpr) + 1);
    const [w, h] = [left + right, top + bottom];
    if (at[0] + w > SHEET) { // a new row
      at[1] += at[2] + 1;
      at[0] = at[2] = 0;
    }
    if (at[0] + w > SHEET || at[1] + h > SHEET) {
      this.full = true;
      return null;
    }
    if (desk.width < w || desk.height < h) {
      desk.width = Math.max(desk.width, w);
      desk.height = Math.max(desk.height, h);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(dpr, 0, 0, dpr, left, top);
    paint(c);
    gl.bindTexture(gl.TEXTURE_2D, this.sheet.t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, at[0], at[1], w, h, gl.RGBA, gl.UNSIGNED_BYTE, desk);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const s = { x: at[0], y: at[1], w, h, left, top };
    at[0] += w + 1;
    at[2] = Math.max(at[2], h);
    return s;
  }

  /** Everything at once, onto the finished picture. */
  draw(w, h) {
    const { glx, list } = this;
    const { gl } = glx;
    if (!list.n) return;
    list.upload();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);
    glx.cull(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    glx.bind(0, this.sheet);
    glx.use(this.inkProg, { uTex: 0, uSheet: SHEET, uScreen: [w, h] });
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.n);
    gl.disable(gl.BLEND);
  }
}
