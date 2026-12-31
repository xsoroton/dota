// The look of the ground: ten surfaces painted by the graphics card when the game loads, and the shaders that
// mix them and draw the water.
import { FRAME, LIGHT, NOISE, SHROUD } from './shaders.js';

const SIZE = 512;
/** Order of the painted surfaces. */
export const LAYER = { grass: 0, woods: 1, dirt: 2, flags: 3, sand: 4, rock: 5, heath: 6, ashwoods: 7, ashroad: 8, slabs: 9, cobbles: 10 };

const VS = 'out vec2 vUv; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }';

/** Everything repeats without a seam: noise and cells wrap around after `per` steps. */
const PAINT = `
in vec2 vUv;
out vec4 o;
uniform vec3 uTone[4];
uniform float uX;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h2(vec2 p) { return vec2(h1(p + 3.1), h1(p * 1.7 + 11.7)); }
float pn(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(mod(i, per)), h1(mod(i + vec2(1, 0), per)), f.x), mix(h1(mod(i + vec2(0, 1), per)), h1(mod(i + vec2(1, 1), per)), f.x), f.y);
}
float fbm(vec2 p, float per) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * pn(p, per); p = p * 2.0 + 3.0; per *= 2.0; a *= 0.5; } return s / 0.97; }
/** Nearest cell: distance, distance to the border, random number; d = way to its centre. */
vec3 cell(vec2 p, float per, float jitter, out vec2 d) {
  vec2 i = floor(p), f = fract(p);
  float best = 9.0;
  vec2 b = vec2(0), at = vec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 r = g + 0.5 + (h2(mod(i + g, per)) - 0.5) * jitter - f;
    float q = dot(r, r);
    if (q < best) { best = q; b = g; at = r; }
  }
  float edge = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = b + vec2(x, y);
    vec2 r = g + 0.5 + (h2(mod(i + g, per)) - 0.5) * jitter - f;
    if (dot(at - r, at - r) > 0.0001) edge = min(edge, dot(0.5 * (at + r), normalize(r - at)));
  }
  d = at;
  return vec3(sqrt(best), edge, h1(mod(i + b, per) + 7.3));
}
vec4 turf(vec2 u, vec3 soil, vec3 a, vec3 b, vec3 tip) {
  float f = fbm(u * 5.0, 5.0);
  float h = 0.0;
  vec3 c = soil * (0.8 + 0.5 * fbm(u * 20.0, 20.0));
  for (int k = 0; k < 4; k++) {
    float per = 13.0 + float(k) * 8.0;
    vec2 d;
    vec3 v = cell(u * per + float(k) * 5.0, per, 0.95, d);
    float r = atan(d.y, d.x) + v.z * 6.28;
    float blades = 0.5 + 0.5 * sin(r * 6.0 + v.z * 20.0 + v.x * 8.0);
    float t = smoothstep(0.82, 0.05, v.x) * (0.45 + 0.55 * blades);
    float q = t * (0.62 + 0.38 * v.z);
    if (q > h) { h = q; c = mix(mix(a, b, clamp(f * 0.8 + v.z * 0.5 - 0.15, 0.0, 1.0)), tip, smoothstep(0.55, 1.0, t) * 0.45) * (0.62 + 0.55 * t); }
  }
  return vec4(c, 0.2 + 0.65 * h + 0.15 * f);
}
vec4 litter(vec2 u, vec3 soil, vec3 l0, vec3 l1, vec3 l2) {
  float f = fbm(u * 6.0, 6.0);
  vec3 c = soil * (0.6 + 0.8 * f);
  float h = 0.25 + 0.2 * f;
  for (int k = 0; k < 3; k++) {
    float per = 15.0 + float(k) * 7.0;
    vec2 d;
    vec3 v = cell(u * per + float(k) * 3.0, per, 1.0, d);
    float a = v.z * 40.0;
    vec2 q = vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a));
    float leaf = length(q * vec2(1.0, 2.3)) + abs(q.y) * 0.5;
    float m = smoothstep(0.44, 0.36, leaf) * step(0.32, v.z);
    vec3 tone = v.z < 0.55 ? l0 : v.z < 0.8 ? l1 : l2;
    float vein = 1.0 - 0.35 * smoothstep(0.05, 0.0, abs(q.y));
    c = mix(c, tone * (0.6 + 0.6 * h1(vec2(v.z, 3.0))) * vein * (1.1 - leaf * 0.7), m);
    h = mix(h, 0.5 + 0.12 * float(k) + 0.2 * (0.44 - leaf), m);
  }
  return vec4(c, h);
}
vec4 earth(vec2 u, vec3 a, vec3 b, vec3 stone, float cracks) {
  float f = fbm(u * 5.0, 5.0), g = fbm(u * 26.0, 26.0);
  vec3 c = mix(a, b, smoothstep(0.25, 0.75, f * 0.65 + g * 0.35));
  float h = 0.28 + 0.24 * f + 0.14 * g;
  vec2 d;
  vec3 v = cell(u * 7.0 + (g - 0.5) * 0.3, 7.0, 1.0, d);
  float k = smoothstep(0.035, 0.0, v.y) * cracks * smoothstep(0.35, 0.65, fbm(u * 3.0 + 5.0, 3.0));
  c *= 1.0 - 0.55 * k;
  h -= 0.2 * k;
  for (int i = 0; i < 3; i++) {
    float per = 11.0 + float(i) * 10.0;
    v = cell(u * per + float(i) * 9.0, per, 1.0, d);
    float r = 0.12 + 0.26 * fract(v.z * 7.7);
    float m = smoothstep(r, r - 0.1, v.x) * step(i == 0 ? 0.95 : 0.87, v.z);
    c *= 1.0 - 0.16 * smoothstep(r + 0.10, r, v.x) * step(i == 0 ? 0.95 : 0.87, v.z); // the hollow it lies in
    c = mix(c, mix(a, stone, 0.6) * (0.72 + 0.4 * fract(v.z * 31.0)) * (1.12 - v.x), m * 0.7);
    h = mix(h, 0.5 + 0.28 * (r - v.x) / r, m);
  }
  return vec4(c, h);
}
vec4 paving(vec2 u, float per, vec3 a, vec3 b, vec3 gap, float worn) {
  vec2 d;
  float g = fbm(u * 22.0, 22.0);
  vec3 v = cell(u * per + (g - 0.5) * 0.06, per, 0.72, d);
  float t = smoothstep(0.018, 0.06, v.y);
  float f = fbm(u * 9.0, 9.0);
  vec3 c = mix(a, b, v.z) * (0.78 + 0.3 * f + 0.14 * g);
  c *= 0.86 + 0.14 * smoothstep(0.08, 0.2, v.y);
  float chip = smoothstep(0.62, 0.7, fbm(u * 13.0 + 7.0, 13.0)) * worn;
  c *= 1.0 - 0.28 * chip;
  return vec4(mix(gap * (0.6 + 0.7 * g), c, t), mix(0.18 + 0.2 * g, 0.62 + 0.16 * v.z + 0.06 * g - 0.12 * chip, t));
}
/** Slabs laid in rows by people who had time: every row has its own number of stones, some are cut in half. */
vec4 slabs(vec2 u, float rows, vec3 a, vec3 b, vec3 gap) {
  float g = fbm(u * 24.0, 24.0), f = fbm(u * 8.0, 8.0);
  vec2 w = u + (vec2(pn(u * 16.0, 16.0), pn(u * 16.0 + 5.0, 16.0)) - 0.5) * 0.011;
  float y = w.y * rows, r = mod(floor(y), rows), fy = fract(y);
  float n = 4.0 + floor(h1(vec2(r, 3.7)) * 2.99);
  float x = w.x * n + h1(vec2(r, 9.1)), i = floor(x), q = fract(x);
  #define J(k) ((h1(vec2(mod(k, n) + 0.5, r + 20.3)) - 0.5) * 0.46)
  float p0 = J(i), p1 = 1.0 + J(i + 1.0);
  if (q < p0) { p1 = p0; p0 = -1.0 + J(i - 1.0); i -= 1.0; }
  else if (q > p1) { p0 = p1; p1 = 2.0 + J(i + 2.0); i += 1.0; }
  float id = h1(vec2(mod(i, n) + 0.3, r + 1.7)), side = min(q - p0, p1 - q) / n;
  if (id > 0.62) { // cut in two
    float m = mix(p0, p1, 0.34 + 0.32 * fract(id * 17.0));
    side = min(side, abs(q - m) / n);
    id = fract(id * 5.0 + step(m, q) * 0.37);
  }
  vec2 e = vec2(side, min(fy, 1.0 - fy) / rows);
  float edge = min(e.x, e.y) - 0.006 * smoothstep(0.022, 0.0, max(e.x, e.y)); // worn corners
  float t = smoothstep(0.0045, 0.0105, edge);
  vec3 c = mix(a, b, id) * (0.80 + 0.26 * f + 0.14 * g);
  c *= 0.84 + 0.16 * smoothstep(0.008, 0.026, edge);
  float chip = smoothstep(0.6, 0.7, fbm(u * 13.0 + 7.0, 13.0));
  vec2 d;
  float crack = smoothstep(0.03, 0.0, cell(u * 5.0 + (g - 0.5) * 0.35, 5.0, 1.0, d).y) * step(0.72, fract(id * 9.0));
  c *= 1.0 - 0.13 * chip - 0.3 * crack;
  return vec4(mix(gap * (0.55 + 0.8 * g), c, t), mix(0.2 + 0.22 * g, 0.60 + 0.14 * id + 0.07 * g - 0.07 * chip - 0.12 * crack, t));
}
void main() {
  vec2 u = vUv;
  vec4 c;
#if defined(TURF)
  c = turf(u, uTone[0], uTone[1], uTone[2], uTone[3]);
#elif defined(LITTER)
  c = litter(u, uTone[0], uTone[1], uTone[2], uTone[3]);
#elif defined(EARTH)
  c = earth(u, uTone[0], uTone[1], uTone[2], uX);
#elif defined(SLABS)
  c = slabs(u, uX, uTone[0], uTone[1], uTone[2]);
#elif defined(PAVING)
  c = paving(u, uX, uTone[0], uTone[1], uTone[2], 1.0);
#else
  float f = 1.0 - abs(fbm(u * 6.0 + pn(u * 3.0, 3.0), 6.0) * 2.0 - 1.0), g = fbm(u * 18.0, 18.0);
  c = vec4(mix(uTone[0], uTone[1], f * 0.7 + g * 0.3), 0.3 + 0.5 * f + 0.2 * g);
#endif
  o = clamp(c, 0.0, 1.0);
}`;
/**
 * What the surfaces are made of, in the order of LAYER: how they are painted, colours, and a number that the painter needs.
 * One small program for each kind, because the browser compiles them side by side.
 */
const SURFACES = [
  ['TURF', [0.20, 0.17, 0.10, 0.22, 0.30, 0.12, 0.35, 0.41, 0.17, 0.54, 0.56, 0.27]],
  ['LITTER', [0.18, 0.15, 0.10, 0.27, 0.29, 0.13, 0.39, 0.28, 0.14, 0.20, 0.24, 0.11]],
  ['EARTH', [0.39, 0.32, 0.225, 0.58, 0.495, 0.365, 0.64, 0.60, 0.53], 0.5], // how many cracks
  ['SLABS', [0.50, 0.49, 0.43, 0.65, 0.62, 0.54, 0.27, 0.28, 0.18], 7], // rows
  ['EARTH', [0.47, 0.42, 0.29, 0.62, 0.56, 0.40, 0.50, 0.53, 0.50], 0],
  ['ROCK', [0.30, 0.29, 0.27, 0.56, 0.54, 0.49]],
  ['TURF', [0.16, 0.13, 0.13, 0.24, 0.20, 0.19, 0.36, 0.30, 0.25, 0.54, 0.44, 0.33]],
  ['LITTER', [0.13, 0.11, 0.12, 0.34, 0.16, 0.12, 0.23, 0.17, 0.20, 0.44, 0.23, 0.13]],
  ['EARTH', [0.25, 0.22, 0.22, 0.42, 0.37, 0.35, 0.46, 0.43, 0.45], 1],
  ['PAVING', [0.25, 0.23, 0.30, 0.37, 0.34, 0.43, 0.11, 0.08, 0.10], 6], // stones side by side
  ['PAVING', [0.42, 0.40, 0.35, 0.60, 0.56, 0.48, 0.30, 0.24, 0.16], 9],
];

/** Slopes of the painted heights. */
const SLOPES = `
in vec2 vUv;
out vec4 o;
uniform sampler2DArray uTex;
uniform int uLayer;
void main() {
  float e = 1.0 / ${SIZE}.0, l = float(uLayer);
  float x = textureLod(uTex, vec3(fract(vUv + vec2(e, 0.0)), l), 0.0).a - textureLod(uTex, vec3(fract(vUv - vec2(e, 0.0)), l), 0.0).a;
  float y = textureLod(uTex, vec3(fract(vUv + vec2(0.0, e)), l), 0.0).a - textureLod(uTex, vec3(fract(vUv - vec2(0.0, e)), l), 0.0).a;
  o = vec4(clamp(vec2(x, y) * 2.2, -1.0, 1.0) * 0.5 + 0.5, 0.0, 1.0);
}`;

/** All programs of this file. */
export const soilPrograms = (glx, o) => ({
  paint: SURFACES.map(([kind]) => glx.program(VS, PAINT, { [kind]: true })), slopes: glx.program(VS, SLOPES),
  ...groundPrograms(glx, o), water: glx.program(WATER_VS, WATER_FS),
});

/** Paint all surfaces. Returns { color, slope }. */
export function paintSoil(glx, { paint, slopes }) {
  const { gl } = glx;
  const o = { layers: SURFACES.length, repeat: true, mips: true };
  const color = glx.texture(SIZE, SIZE, o);
  const slope = glx.texture(SIZE, SIZE, o);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  glx.cull(false);
  for (const tex of [color, slope]) {
    for (const [i, [, tones, x = 0]] of SURFACES.entries()) {
      const t = glx.target(tex, null, i);
      glx.to(t);
      if (tex === slope) glx.bind(0, color);
      if (tex === color) glx.use(paint[i], { uTone: tones.concat(Array(12 - tones.length).fill(0)), uX: x });
      else glx.use(slopes, { uLayer: i, uTex: 0 });
      glx.fullscreen();
      glx.free({ f: t.f });
    }
    gl.bindTexture(tex.target, tex.t);
    gl.generateMipmap(tex.target);
  }
  return { color, slope };
}

// --- ground -------------------------------------------------------------------------------------------------------

/** Where things are: distances to roads, river, paths... Made in land.js. uFieldAt: corner, 1 / size. */
export const FIELD = `
uniform sampler2D uField1; // distance to a lane, to the river (positive on the side of Dawn), to a path; forest
uniform sampler2D uField2; // distance to the middle of a base, a camp, a boss pit; cliffs
uniform sampler2D uHeight; // height, slope x, slope z, how much higher than its surroundings
uniform vec3 uFieldAt;
vec2 fieldUv(vec2 p) { return (p - uFieldAt.xy) * uFieldAt.z; }
`;

export const GROUND_VS = `
${FRAME}
layout(location = 0) in vec4 aPos;  // x, height, z
layout(location = 1) in vec3 aNrm;
out vec3 vP;
out vec3 vN;
void main() { vP = aPos.xyz; vN = aNrm; gl_Position = uVP * vec4(vP, 1.0); }`;

export const GROUND_FS = `
${FRAME}${NOISE}${LIGHT}${FIELD}
#ifdef BAKE
// not the screen but the carpet (carpet.js): a piece of the map seen straight from above, without light
vec3 vP, vN;
uniform vec3 uPlace; // place on the map of its corner, size of a pixel
layout(location = 0) out vec4 oBase; // colour, shade in the corners
layout(location = 1) out vec4 oMore; // slope, rings, embers
#else
in vec3 vP;
in vec3 vN;
out vec4 o;
#endif
uniform sampler2DArray uSoil;
uniform sampler2DArray uSlope;
uniform vec4 uHeart[2]; // ancient and fountain of both teams
float gFine; // which of the smaller copies of a surface fits, for one that is a single unit wide
void put(inout vec4 c, inout vec2 s, float layer, float w, float size) {
  if (w <= 0.004) return;
  vec3 uv = vec3(vP.xz / size, layer);
  float fine = gFine - log2(size);
  vec4 t = textureLod(uSoil, uv, fine);
  float k = clamp(w * 2.0 - 0.5 + (t.a - c.a) * 1.5 * (1.0 - abs(2.0 * w - 1.0)), 0.0, 1.0) * step(0.02, w);
  k = w > 0.985 ? 1.0 : k;
  c = mix(c, t, k);
  s = mix(s, textureLod(uSlope, uv, fine).xy * 2.0 - 1.0, k);
}
void main() {
  #ifdef BAKE
  vP.xz = uPlace.xy + gl_FragCoord.xy * uPlace.z;
  vec2 uv = fieldUv(vP.xz);
  vec4 land = texture(uHeight, uv);
  vP.y = land.x;
  vN = normalize(vec3(-land.y, 1.0, -land.z));
  gFine = log2(uPlace.z) + ${Math.log2(SIZE)}.0;
  vec2 marks = vec2(0.0);
  #else
  // the camera looks down steeply, so one size for both directions is good enough
  vec2 gX = dFdx(vP.xz), gY = dFdy(vP.xz);
  gFine = 0.5 * log2(abs(gX.x * gY.y - gX.y * gY.x)) + ${Math.log2(SIZE)}.0;
  vec2 uv = fieldUv(vP.xz);
  vec4 land = texture(uHeight, uv);
  #endif
  vec4 f1 = texture(uField1, uv), f2 = texture(uField2, uv);
  float big = vnoise(vP.xz / 420.0), mid = vnoise(vP.xz / 130.0 + 9.0), small = vnoise(vP.xz / 34.0);
  float n = mid * 0.6 + small * 0.4 - 0.5;
  float river = f1.y + (big - 0.5) * 240.0 + n * 160.0;
  float dawn = smoothstep(-90.0, 90.0, river);
  float lane = f1.x + n * 96.0;

  float road = 1.0 - smoothstep(150.0, 246.0, lane + (small - 0.5) * 40.0);
  float path = (1.0 - smoothstep(34.0, 104.0, f1.z + n * 80.0)) * 0.9;
  float camp = 1.0 - smoothstep(150.0, 268.0, f2.y + n * 130.0);
  float woods = smoothstep(0.2, 0.62, f1.w + n * 0.3);
  float sand = 1.0 - smoothstep(uMisc.y + 11.0, uMisc.y + 27.0, vP.y + n * 16.0); // only there is the land so low
  float yard = 1.0 - smoothstep(1935.0, 1995.0, f2.x + n * 34.0);
  float worn = smoothstep(0.47, 0.66, big * 0.6 + mid * 0.4);              // grass between the stones of a base
  float court = yard * max(max(1.0 - smoothstep(150.0, 260.0, lane), 1.0 - smoothstep(760.0, 1180.0, f2.x + n * 220.0)), worn * 0.9);
  float rough = 0.92, ao;
  // high ground: bare earth where it is steep, dark at the foot, a light edge at the top
  float up = vN.y / length(vN), way = max(road, step(f1.z, 120.0));
  court = max(court, road * smoothstep(2600.0, 2360.0, f2.x + n * 260.0) * step(2215.0, f2.x)); // paving goes on at the foot of the steps
  float steep = smoothstep(0.975, 0.90, up + n * 0.07) * (1.0 - way) * smoothstep(2015.0, 2050.0, f2.x); // not behind the wall of a base
  float foot = smoothstep(-5.0, -30.0, land.w), edge = smoothstep(7.0, 20.0, land.w + n * 8.0);

  vec4 c = vec4(0.0, 0.0, 0.0, -1.0);
  vec2 s = vec2(0.0);
  float wild = 1.0 - max(max(road * 0.0, sand * step(0.99, sand)), court * step(0.99, court));
  bool sunny = dawn > 0.5; // the two sides only meet under water, so every place needs the surfaces of one of them
  #define SIDE(a, b) (sunny ? a : b)
  put(c, s, SIDE(${LAYER.grass}.0, ${LAYER.heath}.0), wild, 330.0);
  put(c, s, SIDE(${LAYER.woods}.0, ${LAYER.ashwoods}.0), max(woods, 0.62 * smoothstep(0.56, 0.74, vnoise(vP.xz / 210.0 + 17.0) + n * 0.3) * wild), 300.0);
  float thin = smoothstep(0.60, 0.80, vnoise(vP.xz / 165.0 + 71.0) + n * 0.45) * wild * (1.0 - court); // the grass is thin here
  float bare = max(max(path * (1.0 - woods * 0.4), camp), max(max(road, steep), thin * 0.62)) * (1.0 - court); // slopes, too, are bare earth
  put(c, s, SIDE(${LAYER.dirt}.0, ${LAYER.ashroad}.0), bare, 460.0);
  // what is left of an old road
  float old = road * smoothstep(0.40, 0.98, vnoise(vP.xz / 270.0 + 41.0) + n * 0.9) * (1.0 - court) * (1.0 - sand);
  put(c, s, SIDE(${LAYER.cobbles}.0, ${LAYER.slabs}.0), old * 0.72, SIDE(430.0, 380.0));
  sand = max(sand, smoothstep(0.99, 0.95, up) * way * smoothstep(20.0, -14.0, vP.y + n * 30.0) * step(2600.0, f2.x)); // and on the ways down to the river
  put(c, s, ${LAYER.sand}.0, sand, 420.0);
  put(c, s, SIDE(${LAYER.flags}.0, ${LAYER.slabs}.0), court, SIDE(470.0, 520.0));
  float rock = smoothstep(0.45, 0.9, f2.w + n * 0.4);
  put(c, s, ${LAYER.rock}.0, rock, 480.0);

  vec3 base = pow(c.rgb, vec3(2.2)) * mix(vec3(1.0), mix(vec3(0.24, 0.21, 0.31), vec3(0.8, 0.8, 0.72), dawn), smoothstep(0.0, 0.5, rock))
    * mix(vec3(1.0), vec3(0.62, 0.56, 0.72), sand * (1.0 - dawn));
  ao = 0.55 + 0.5 * clamp(c.a, 0.0, 1.0);
  // nothing in nature has one colour
  base *= mix(vec3(0.74, 0.90, 0.80), vec3(1.20, 1.08, 0.90), big) * (0.70 + 0.56 * mid) * (0.88 + 0.24 * small);
  float verge = smoothstep(330.0, 225.0, lane) * (1.0 - bare) * (1.0 - court) * (1.0 - woods) * wild; // dry grass along the roads
  base *= mix(vec3(1.0), mix(vec3(1.12, 1.0, 0.92), vec3(1.42, 1.2, 0.95), dawn), verge * 0.7);
  base *= mix(0.88, 0.66, max(court, max(road, bare)) * dawn); // figures and spells should stand out against the ground
  // damp earth along the edge of roads and paths, where the grass begins
  float rim = (smoothstep(120.0, 190.0, lane) * smoothstep(262.0, 205.0, lane) + path * (1.0 - path) * 2.6 * (1.0 - road)) * (1.0 - court) * (1.0 - sand);
  base *= 1.0 - 0.28 * clamp(rim, 0.0, 1.0);
  // tracks of a thousand marches in the middle of the road
  base *= 1.0 - 0.26 * road * smoothstep(0.35, 0.75, vnoise(vec2(f1.x * 0.055, big * 9.0))) * (1.0 - court);
  base *= mix(1.0, 0.56, smoothstep(0.15, 0.9, f1.w));
  base = mix(base, base * vec3(1.42, 1.34, 1.16) + 0.012, edge * (1.0 - max(rock, max(steep, court))));
  base *= (1.0 - 0.55 * foot) * (1.0 + steep * (0.62 * vnoise(vec2((vP.x + vP.z) / 150.0, vP.y / 7.0 + n * 1.5)) - 0.38)); // layers of earth
  vec3 glow = vec3(0.0);

  // rings around the ancients and fountains, which stand in the bases
  if (yard > 0.0) for (int i = 0; i < 2; i++) for (int k = 0; k < 2; k++) {
    vec2 q = vP.xz - (k == 0 ? uHeart[i].xy : uHeart[i].zw);
    float r = length(q) / (k == 0 ? 1.0 : 0.72);
    if (r > 330.0) continue;
    float a = atan(q.x, q.y);
    float line = smoothstep(5.0, 2.0, abs(r - 236.0)) + smoothstep(4.0, 1.5, abs(r - 300.0)) + smoothstep(3.0, 1.0, abs(r - 214.0));
    float spoke = smoothstep(0.045, 0.02, abs(fract(a / 6.2832 * 24.0) - 0.5)) * step(236.0, r) * step(r, 300.0);
    float tooth = step(abs(fract(a / 6.2832 * 12.0) - 0.5) * 2.0, 1.0 - (r - 236.0) / 64.0) * step(236.0, r) * step(r, 300.0) * 0.3;
    float m = clamp(line + spoke + tooth, 0.0, 1.0) * (0.55 + 0.45 * small);
    vec3 col = i == 0 ? vec3(0.62, 0.40, 0.08) : vec3(0.42, 0.07, 0.03);
    base = mix(base, col, m * 0.8);
    #ifdef BAKE
    marks.x = max(marks.x, m);
    #else
    glow += (i == 0 ? vec3(1.0, 0.62, 0.16) : vec3(1.0, 0.22, 0.05)) * m * (0.18 + 0.5 * uNight) * (0.7 + 0.3 * sin(uTime * 1.3 + r * 0.03));
    #endif
  }
  // embers under the dark stones
  #ifdef BAKE
  if (dawn < 0.5 && court > 0.3) marks.y = smoothstep(0.24, 0.12, c.a);
  #else
  if (dawn < 0.5 && court > 0.3) glow += vec3(1.0, 0.24, 0.05) * smoothstep(0.24, 0.12, c.a) * smoothstep(0.6, 0.85, big + 0.25 * sin(uTime * 0.7 + mid * 9.0)) * 0.8;
  #endif

  // wet near the water, dim below it
  float deep = uMisc.y - vP.y;
  float wet = smoothstep(-13.0, 1.0, deep + n * 6.0);
  base *= mix(1.0, 0.55, wet);
  rough = mix(rough, 0.42, wet * step(deep, 1.0));
  #ifdef BAKE
  oBase = vec4(base, clamp(ao, 0.0, 1.0));
  oMore = vec4(clamp(s, -1.0, 1.0) * 0.5 + 0.5, marks);
  #else

  vec3 N = normalize(vec3(vN.x, vN.y, vN.z) + vec3(-s.x, 0.0, -s.y) * 0.95 * uMisc.z);
  float sh = shadowAt(vP, normalize(vN));
  vec3 col = light(base, N, vP, rough, 0.0, clamp(ao, 0.0, 1.0), sh);
  if (deep > 0.0) {
    vec2 q = vP.xz * 0.021;
    float w = abs(vnoise(q + uTime * 0.35) - 0.5) + abs(vnoise(q * 1.7 - uTime * 0.28) - 0.5);
    col += base * uSunCol.rgb * sh * pow(max(0.0, 1.0 - w * 2.6), 4.0) * 1.7 * smoothstep(0.0, 8.0, deep);
  }
  o = vec4(shroud(col + glow, vP.xz), 1.0);
  #endif
}`;

/** The ground from the carpet: only light, shadows and what moves are left to do. */
const CARPET_VS = `
${FRAME}
layout(location = 0) in vec4 aPos;
layout(location = 1) in vec3 aNrm;
uniform vec2 uCarpetAt;
out vec3 vP;
out vec3 vN;
out vec2 vUv;
out vec2 vLit;
out vec4 vShade; // place in the shadow map, how strong shadows are there
void main() {
  vP = aPos.xyz;
  vN = aNrm;
  vUv = vP.xz * uCarpetAt;
  vLit = (vP.xz - uLightRect.xy) * uLightRect.zw;
  vShade.xyz = (uSVP * vec4(vP + vN * 2.2, 1.0)).xyz * 0.5 + 0.5;
  vec2 e = smoothstep(vec2(0.0), vec2(0.04), vShade.xy) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - vShade.xy);
  vShade.w = uSun.w * e.x * e.y;
  gl_Position = uVP * vec4(vP, 1.0);
}`;

const CARPET_FS = `
${FRAME}${NOISE}
in vec3 vP;
in vec3 vN;
in vec2 vUv;
in vec2 vLit;
in vec4 vShade;
out vec4 o;
uniform sampler2D uCarpet1;
uniform sampler2D uCarpet2;
uniform sampler2DShadow uShadow;
uniform sampler2D uLight;
uniform vec4 uHeart[2];
void main() {
  vec4 base = texture(uCarpet1, vUv), more = texture(uCarpet2, vUv), lit = textureLod(uLight, vLit, 0.0);
  vec3 N = normalize(vN + vec3(0.95 - 1.9 * more.x, 0.0, 0.95 - 1.9 * more.y));
  #ifdef SOFT_SHADOW
  vec2 t = vec2(0.9, 0.5) * uEarth.w;
  float sh = (textureLod(uShadow, vec3(vShade.xy + t, vShade.z), 0.0) + textureLod(uShadow, vec3(vShade.xy - t, vShade.z), 0.0)) * 0.5;
  #else
  float sh = textureLod(uShadow, vShade.xyz, 0.0);
  #endif
  sh = mix(1.0, sh, vShade.w);
  float ao = base.a, wrap = clamp((dot(N, uSun.xyz) + 0.22) / 1.22, 0.0, 1.0);
  vec3 col = (base.rgb + 0.0035) * uSunCol.rgb * (wrap * wrap * (0.35 + 0.65 * ao) * sh) + base.rgb * (mix(uEarth.rgb, uSky.rgb, N.y * 0.5 + 0.5) * ao + lit.rgb * 0.86)
    + uSky.rgb * (0.012 + 0.034 * ao); // nothing is quite without shine
  if (more.z > 0.01) { // rings around the ancients and fountains
    int i = distance(vP.xz, uHeart[0].xy) < distance(vP.xz, uHeart[1].xy) ? 0 : 1;
    float r = min(distance(vP.xz, uHeart[i].xy), distance(vP.xz, uHeart[i].zw) / 0.72);
    col += (i == 0 ? vec3(1.0, 0.62, 0.16) : vec3(1.0, 0.22, 0.05)) * more.z * (0.18 + 0.5 * uNight) * (0.7 + 0.3 * sin(uTime * 1.3 + r * 0.03));
  }
  if (more.w > 0.01) // embers
    col += vec3(1.0, 0.24, 0.05) * more.w * smoothstep(0.6, 0.85, vnoise(vP.xz / 420.0) + 0.25 * sin(uTime * 0.7 + vnoise(vP.xz / 130.0 + 9.0) * 9.0)) * 0.8;
  float deep = uMisc.y - vP.y;
  if (deep > 0.0) {
    vec2 q = vP.xz * 0.021;
    float w = abs(vnoise(q + uTime * 0.35) - 0.5) + abs(vnoise(q * 1.7 - uTime * 0.28) - 0.5);
    float k = max(0.0, 1.0 - w * 2.6);
    col += base.rgb * uSunCol.rgb * (sh * k * k * k * k * 1.7 * smoothstep(0.0, 8.0, deep));
  }
  // what the team cannot see is dim and grey
  vec3 dark = mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))), col, ${SHROUD.keep}) * mix(${SHROUD.day}, ${SHROUD.night}, uNight);
  o = vec4(mix(col, dark, smoothstep(0.0, 1.0, lit.a)), 1.0);
}`;

/** lean: the ground comes from the carpet, `bake` paints it */
export const groundPrograms = (glx, { soft, lean }) => (lean
  ? { ground: glx.program(CARPET_VS, CARPET_FS, { SOFT_SHADOW: soft }), bake: glx.program(VS, GROUND_FS, { BAKE: true, NO_SHADOW: true }) }
  : { ground: glx.program(GROUND_VS, GROUND_FS, { SOFT_SHADOW: soft }), bake: null });

// --- water ------------------------------------------------------------------------------------------------------------

export const WATER_VS = `
${FRAME}
uniform vec4 uArea;
out vec3 vP;
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = vec3(mix(uArea.x, uArea.z, p.x), uMisc.y, mix(uArea.y, uArea.w, p.y)); gl_Position = uVP * vec4(vP, 1.0); }`;

export const WATER_FS = `
${FRAME}${NOISE}${LIGHT}${FIELD}
in vec3 vP;
out vec4 o;
/** The noise of vnoise() and its slope. */
vec3 slopes(vec2 p) {
  vec2 f = fract(p), u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
  vec4 c = texelFetch(uGrain, ivec2(floor(p)) & 511, 0);
  vec2 v = mix(c.xz, c.yw, u.x);
  return vec3(mix(v.x, v.y, u.y), d * vec2(mix(c.y - c.x, c.w - c.z, u.y), v.y - v.x));
}
/** Slope of rounded waves from several sides, bent by slow noise so that they never line up. */
vec2 waves(vec2 p) {
  vec3 a = slopes(p * 0.011 - uTime * 0.12), b = slopes(p.yx * 0.011 + 7.0 + uTime * 0.1);
  vec2 q = p + (vec2(a.x, b.x) - 0.5) * 90.0, da = a.yz * 0.011, db = b.zy * 0.011;
  // four waves: direction times how close together they are, speed, place; how high each is
  const vec4 X = vec4(0.62, 0.94, -0.36, 0.81) * vec4(0.047, 0.076, 0.118, 0.183), Y = vec4(0.78, 0.34, 0.93, -0.58) * vec4(0.047, 0.076, 0.118, 0.183);
  vec4 k = cos(q.x * X + q.y * Y - uTime * vec4(1.5, 1.9, 2.3, 2.9) + vec4(0.0, 1.3, 4.1, 2.2)) * vec4(0.17, 0.105, 0.06, 0.032);
  vec2 g = vec2(dot(k, X), dot(k, Y));
  return da * 0.9 + g + 90.0 * (g.x * da + g.y * db);
}
void main() {
  float h = texture(uHeight, fieldUv(vP.xz)).r;
  float deep = uMisc.y - h;
  if (deep < -3.0) discard;
  vec2 w = waves(vP.xz) * 0.95;
  vec3 N = normalize(vec3(-w.x, 0.115, -w.y));
  vec3 V = normalize(uEye.xyz - vP);
  float nv = max(dot(N, V), 0.0);
  float fres = 0.05 + 0.95 * pow(1.0 - nv, 4.0);
  float sh = shadowAt(vP, vec3(0.0, 1.0, 0.0));
  vec3 local = localLight(vP, N);
  vec3 lit = uSunCol.rgb * (0.35 + 0.65 * sh) * 0.5 + uSky.rgb + local;
  float d = clamp(deep / 26.0, 0.0, 1.0);
  vec3 body = mix(vec3(0.075, 0.290, 0.250), vec3(0.004, 0.090, 0.118), d) * lit * 0.68;
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uSky.rgb * 0.7, uSky.rgb * 1.7 + uSunCol.rgb * 0.05, smoothstep(0.0, 0.8, R.y));
  float shine = max(dot(normalize(uSun.xyz + V), N), 0.0);
  vec2 q = mat2(0.707, -0.707, 0.707, 0.707) * vP.xz; // along the river, across it
  q.y += (vnoise(q * 0.0045 + 3.0) - 0.5) * 150.0 + (vnoise(q * 0.015) - 0.5) * 34.0;
  vec3 c = mix(body, sky, fres * 0.75) + uSunCol.rgb * sh * (pow(shine, 40.0) * 0.115 + pow(shine, 9.0) * 0.04);
  // foam where the water meets the shore, and thin streaks along the current
  float foam = 0.0;
  if (deep < 11.5) {
    float edge = deep + (vnoise(vP.xz * 0.05 - uTime * 0.25) - 0.5) * 9.0;
    float ripple = 0.5 + 0.5 * sin(deep * 0.9 - uTime * 1.6 + vnoise(vP.xz * 0.03) * 7.0);
    foam = smoothstep(7.0, 0.5, edge) * (0.35 + 0.65 * ripple) * smoothstep(0.36, 0.58, vnoise(q * 0.09 + uTime * 0.2) * 0.6 + vnoise(q.yx * 0.21 - uTime * 0.3) * 0.4);
  }
  float streak = vnoise(vec2(q.x * 0.0052 - uTime * 0.42, q.y * 0.075)) * 0.6 + vnoise(vec2(q.x * 0.016 - uTime * 0.8, q.y * 0.17 + 5.0)) * 0.4;
  foam += smoothstep(0.62, 0.95, streak) * 0.05 * d;
  c = mix(c, vec3(0.56, 0.66, 0.62) * lit, clamp(foam, 0.0, 1.0) * 0.75);
  float a = clamp(smoothstep(-1.5, 3.0, deep) * (0.34 + 0.5 * d) + foam * 0.5 + fres * 0.3, 0.0, 1.0) * smoothstep(-3.0, 0.0, deep);
  o = vec4(shroud(c, vP.xz) * a, a);
}`;
