// After the scene is drawn: bright things glow, light is squeezed into what a screen can show, colours get their final touch.

const VS = `
out vec2 vUv;
out vec2 vAt; // the same in a scene that fills only a part of its texture
uniform vec2 uPart;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  vAt = p * uPart;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const DOWN = `
in vec2 vAt;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform vec2 uEnd; // of the part that is filled
uniform float uFirst;
void main() {
  vec3 c = vec3(0.0);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec3 s = texture(uTex, min(vAt + (vec2(x, y) * 2.0 - 1.0) * uTexel, uEnd)).rgb;
    if (uFirst > 0.5) {
      float l = max(s.r, max(s.g, s.b));
      s *= smoothstep(1.7, 4.2, l) / (1.0 + l * 0.12); // only what is much brighter than white
    }
    c += min(s, vec3(40.0));
  }
  o = vec4(c * 0.25, 1.0);
}`;

const UP = `
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uK;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 4.0;
  c += (texture(uTex, vUv + vec2(uTexel.x, 0.0)).rgb + texture(uTex, vUv - vec2(uTexel.x, 0.0)).rgb + texture(uTex, vUv + vec2(0.0, uTexel.y)).rgb + texture(uTex, vUv - vec2(0.0, uTexel.y)).rgb) * 2.0;
  c += texture(uTex, vUv + uTexel).rgb + texture(uTex, vUv - uTexel).rgb + texture(uTex, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture(uTex, vUv - vec2(uTexel.x, -uTexel.y)).rgb;
  o = vec4(c / 16.0 * uK, 1.0);
}`;

const FINAL = `
in vec2 vUv;
in vec2 vAt;
out vec4 o;
uniform sampler2D uTex;
uniform sampler2D uBloom;
uniform vec4 uGrade;   // exposure, bloom, saturation, vignette
uniform vec4 uTintEdge; // colour at the edges of the screen, amount
uniform vec2 uTexel;
uniform vec2 uEnd;
uniform float uSharp;
uniform float uGrey;
vec3 curve(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 at = min(vAt, uEnd);
  vec3 c = texture(uTex, at).rgb;
  if (uSharp > 0.0) {
    vec3 n = texture(uTex, min(vAt + vec2(uTexel.x, 0.0), uEnd)).rgb + texture(uTex, at - vec2(uTexel.x, 0.0)).rgb + texture(uTex, min(vAt + vec2(0.0, uTexel.y), uEnd)).rgb + texture(uTex, at - vec2(0.0, uTexel.y)).rgb;
    c = max(c + clamp((c - n * 0.25) * uSharp, -0.12, 0.12), 0.0);
  }
  c += texture(uBloom, vUv).rgb * uGrade.y;
  c *= uGrade.x;
  // half the curve on brightness, half on each channel: strong colours stay strong
  float l = dot(c, vec3(0.2627, 0.678, 0.0593));
  vec3 byLight = c * (curve(vec3(l)).r / max(l, 1e-4));
  c = mix(curve(c), clamp(byLight, 0.0, 1.0), 0.35);
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(g), c, uGrade.z * (1.0 - uGrey));
  vec2 q = vUv - 0.5;
  float v = dot(q, q);
  c *= 1.0 - v * uGrade.w;
  c = mix(c, uTintEdge.rgb, smoothstep(0.12, 0.62, v * 1.35) * uTintEdge.a);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  float d = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  o = vec4(c + (d - 0.5) / 255.0, 1.0);
}`;

const ALL = [1, 1];

export const postPrograms = (glx) => ({ down: glx.program(VS, DOWN), up: glx.program(VS, UP), final: glx.program(VS, FINAL) });

export class Post {
  constructor(glx) {
    this.glx = glx;
    Object.assign(this, postPrograms(glx));
    this.levels = [];
    this.black = glx.texture(1, 1, { data: new Uint8Array([0, 0, 0, 255]) });
  }

  /** (Re)create the targets for a scene of w x h pixels. */
  resize(w, h, { samples = 4, bloom = true, lean = false } = {}) {
    const { glx } = this;
    this.release();
    this.w = w;
    this.h = h;
    this.spread = lean ? 1.17 : 1; // makes up for the level that is left out
    this.scene = glx.multisampled(w, h, samples);
    this.flat = glx.target(glx.texture(w, h, { format: glx.bright }));
    // light that spreads: every level is half as large. The first ones cost the most and spread the least, so lean leaves out the largest
    for (let i = lean ? 2 : 1; bloom && i < 6 && w >> i > 4 && h >> i > 4; i++) this.levels.push(glx.target(glx.texture(w >> i, h >> i, { format: glx.bright })));
  }

  release() {
    const { glx } = this;
    if (!this.scene) return;
    glx.free(this.scene, this.flat, this.flat.color, ...this.levels, ...this.levels.map((l) => l.color));
    this.levels = [];
    this.scene = null;
  }

  /**
   * Bring the drawn scene to the screen (or to `out`).
   * size: how many of its dots were drawn, from the lower left corner
   * @param {{ size?: number[], exposure?: number, bloom?: number, saturation?: number, vignette?: number, edge?: number[], sharp?: number, grey?: number, view?: number[], out?: object }} o
   */
  finish(o = {}) {
    const { glx } = this;
    const { gl } = glx;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    glx.cull(false);
    const [w, h] = o.size ?? [this.w, this.h];
    glx.resolve(this.scene, this.flat, w, h);
    let from = this.flat;
    const [uPart, uEnd] = [[w / this.w, h / this.h], [(w - 0.5) / this.w, (h - 0.5) / this.h]];
    this.levels.forEach((l, i) => {
      glx.to(l);
      glx.bind(0, from.color);
      glx.use(this.down, { uTex: 0, uTexel: [Math.round(from.w / l.w) / 4 / from.w, Math.round(from.h / l.h) / 4 / from.h], uFirst: i ? 0 : 1, uPart: i ? ALL : uPart, uEnd: i ? ALL : uEnd });
      glx.fullscreen();
      from = l;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.levels.length - 1; i > 0; i--) {
      glx.to(this.levels[i - 1]);
      glx.bind(0, this.levels[i].color);
      glx.use(this.up, { uTex: 0, uTexel: [1 / this.levels[i].w, 1 / this.levels[i].h], uK: 0.85 });
      glx.fullscreen();
    }
    gl.disable(gl.BLEND);
    if (o.out) glx.to(o.out);
    else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(...(o.view ?? [0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight]));
    }
    glx.bind(0, this.flat.color);
    glx.bind(1, this.levels[0]?.color ?? this.black);
    glx.use(this.final, {
      uTex: 0, uBloom: 1, uGrade: [o.exposure ?? 0.62, (o.bloom ?? 0.5) * this.spread, o.saturation ?? 1.12, o.vignette ?? 0.55], uTintEdge: o.edge ?? [0, 0, 0, 0],
      uTexel: [1 / this.w, 1 / this.h], uPart, uEnd, uSharp: o.sharp ?? 0, uGrey: o.grey ?? 0,
    });
    glx.fullscreen();
  }
}
