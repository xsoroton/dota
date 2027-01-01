// What magic is made of: particles, marks on the ground, beams and trails, small models, and light.
import { Stream } from './core.js';
import { Places } from './places.js';
import { FRAME, NOISE } from './shaders.js';
import { FIELD } from './soil.js';

/** Kinds of particles. */
export const P = { glow: 0, smoke: 1, spark: 2, star: 3, leaf: 4, ring: 5, flake: 6, flame: 7, chip: 8, flare: 9 };
/** Kinds of marks on the ground. */
export const D = { area: 0, ring: 1, wave: 2, cracks: 3, circle: 4, arrow: 5, cone: 6, scorch: 7, frost: 8, line: 9, splat: 10, glow: 11, base: 12, arc: 13, click: 14, fumes: 15, target: 16 };
/** Kinds of ribbons. */
export const R = { beam: 0, trail: 1, stream: 2, solid: 3 };

const DOT_VS = `
${FRAME}
layout(location = 0) in vec4 aA; // position, size
layout(location = 1) in vec4 aB; // colour, opacity
layout(location = 2) in vec4 aC; // kind, turn, stretch, additive
layout(location = 3) in vec4 aD; // direction, random number
out vec2 vQ;
out vec3 vP;
flat out vec4 vCol;
flat out vec4 vK;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec3 F = normalize(uEye.xyz - aA.xyz), X, Y;
  if (aC.z > 0.0) {
    Y = normalize(aD.xyz + vec3(0.0, 0.0001, 0.0));
    X = normalize(cross(Y, F));
    Y *= aC.z;
  } else {
    vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), F)), y = cross(F, x);
    X = x * cos(aC.y) + y * sin(aC.y);
    Y = y * cos(aC.y) - x * sin(aC.y);
  }
  vP = aA.xyz + (X * q.x + Y * q.y) * aA.w;
  vQ = q;
  vCol = aB;
  vK = vec4(aC.x, aC.w, aD.w, aA.w);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
const DOT_FS = `
${FRAME}${NOISE}
in vec2 vQ;
in vec3 vP;
flat in vec4 vCol;
flat in vec4 vK;
out vec4 o;
void main() {
  int k = int(vK.x + 0.5);
  float r = length(vQ), a = 0.0, fade = vCol.a;
  vec3 c = vCol.rgb;
  if (k == 0) a = exp(-r * r * 4.2) - 0.015;
  else if (k == 1) {
    float n = vnoise(vQ * 1.7 + vK.z * 31.0) * 0.6 + vnoise(vQ * 4.0 + vK.z * 17.0) * 0.4;
    a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9) * 0.85;
    c *= (uSky.rgb + uSunCol.rgb * 0.42) * (0.62 + 0.75 * n) * (0.85 + 0.3 * vQ.y);
  } else if (k == 2) { a = exp(-vQ.x * vQ.x * 9.0) * (1.0 - abs(vQ.y)) * (1.0 - smoothstep(0.7, 1.0, abs(vQ.x))); c = mix(c, vec3(1.0), exp(-vQ.x * vQ.x * 40.0) * 0.4); }
  else if (k == 3) { vec2 q = abs(vQ); a = clamp(pow(max(0.0, 1.0 - r), 2.0) * 0.6 + max(0.0, 1.0 - q.x * 11.0 - q.y) + max(0.0, 1.0 - q.y * 11.0 - q.x), 0.0, 1.5); }
  else if (k == 4) { vec2 q = vec2(vQ.x * (1.9 + vQ.y * 0.5), vQ.y); a = step(length(q), 0.92); c *= (uSky.rgb * 0.8 + uSunCol.rgb * 0.4) * (0.8 + 0.4 * step(0.0, vQ.x)); }
  else if (k == 5) { float d = (r - 0.8) * 9.0; a = exp(-d * d); }
  else if (k == 6) a = smoothstep(1.0, 0.5, r);
  else if (k == 7) { // fire: noise tears its edges, age eats it up, only the middle is white-hot
    vec2 q = vec2(vQ.x * 1.5, vQ.y * 1.1 - uTime * 2.4) + vK.z * 40.0;
    float n = vnoise(q) * 0.55 + vnoise(q * 2.6 + 5.0) * 0.45;
    float x = vQ.x + (vnoise(vec2(vQ.y * 1.3 - uTime * 1.9, vK.z * 90.0)) - 0.5) * 0.55 * (vQ.y + 1.0);
    float w = mix(0.8, 0.14, smoothstep(-0.5, 0.95, vQ.y)) * smoothstep(-1.0, -0.35, vQ.y);
    float heat = 1.0 - abs(x) / max(w, 0.03) + (n - 0.56) * 1.7 - (1.0 - vCol.a) * 0.95 - smoothstep(0.3, 1.0, vQ.y) * 0.4;
    a = smoothstep(0.0, 0.4, heat);
    fade = smoothstep(0.0, 0.3, vCol.a);
    c = mix(c * vec3(0.5, 0.2, 0.3), c, smoothstep(0.0, 0.5, heat));
    float m = max(c.r, max(c.g, c.b));
    c = mix(c, vCol.r > vCol.g && vCol.g > vCol.b ? vec3(1.2, 0.95, 0.42) * m : mix(vCol.rgb / max(vCol.r, max(vCol.g, vCol.b)), vec3(1.0), 0.65) * m * 1.15, smoothstep(0.45, 1.1, heat) * 0.9); // cold fire stays cold, green fire green
  } else if (k == 8) { a = step(max(abs(vQ.x) * (1.0 + 0.4 * vQ.y), abs(vQ.y)), 0.72); c *= (uSky.rgb * 0.8 + uSunCol.rgb * 0.45) * (0.75 + 0.35 * vQ.y); }
  else {
    float t = atan(vQ.y, vQ.x);
    float ray = 0.35 + 0.65 * pow(vnoise(vec2(t * 3.2 + vK.z * 20.0, vK.z * 9.0)), 1.5);
    a = pow(max(0.0, 1.0 - r / (0.3 + 0.7 * ray)), 1.6) + exp(-r * r * 9.0) * 0.8;
  }
  a = clamp(a, 0.0, 1.6) * fade;
  if (a < 0.004) discard;
  o = vec4(c * a, min(a, 1.0) * (1.0 - vK.y));
}`;

const MARK_VS = `
${FRAME}${FIELD}
layout(location = 0) in vec2 aGrid;
layout(location = 1) in vec4 aA; // x, z, half width, half depth
layout(location = 2) in vec4 aB; // colour, opacity
layout(location = 3) in vec4 aC; // kind, turn, progress, random number
layout(location = 4) in vec4 aD; // three values the kind needs, additive
out vec2 vQ;
out vec3 vP;
flat out vec4 vCol;
flat out vec4 vK;
flat out vec4 vX;
flat out vec2 vSize;
void main() {
  vec2 q = aGrid * aA.zw;
  float s = sin(aC.y), c = cos(aC.y);
  vec2 p = aA.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  float h = texture(uHeight, fieldUv(p)).r;
  vP = vec3(p.x, max(h, uMisc.y) + 2.5, p.y);
  vQ = aGrid;
  vCol = aB;
  vK = aC;
  vX = aD;
  vSize = aA.zw;
  // rings show through tall grass, but not through the legs of whoever stands inside
  vec3 lift = normalize(uEye.xyz - vP) * (aC.x > 11.5 && aC.x < 12.5 ? 24.0 : aC.x > 0.5 && aC.x < 1.5 ? 16.0 : 5.0);
  gl_Position = uVP * vec4(vP, 1.0);
  vec4 near = uVP * vec4(vP + lift, 1.0);
  gl_Position.z = near.z / near.w * gl_Position.w;
}`;
const MARK_FS = `
${FRAME}${NOISE}
in vec2 vQ;
in vec3 vP;
flat in vec4 vCol;
flat in vec4 vK;
flat in vec4 vX;
flat in vec2 vSize;
out vec4 o;
#define TAU 6.2831853
float band(float d, float w) { float e = fwidth(d) + 1e-5; return smoothstep(w + e, w - e, abs(d)); }
float crack(vec2 p, float n, float seed) {
  float a = atan(p.y, p.x) / TAU * n;
  float i = floor(a), f = abs(fract(a) - 0.5 + (hash1(vec2(i, seed)) - 0.5) * 0.5 + (vnoise(vec2(length(p) * 9.0, i * 3.0 + seed)) - 0.5) * 0.45);
  float r = length(p), l = 0.45 + 0.55 * hash1(vec2(i, seed + 3.0));
  return smoothstep(0.014 + 0.022 * (1.0 - r), 0.0, f * r * TAU / n) * step(r, l) * smoothstep(0.0, 0.08, r);
}
void main() {
  int k = int(vK.x + 0.5);
  float r = length(vQ), a = 0.0, t = vK.z;
  float ang = atan(vQ.y, vQ.x);
  float R = vSize.x;
  vec3 c = vCol.rgb;
  float add = vX.w;
  if (k == 0) { // area: soft inside, bright rim
    if (r > 1.0) discard;
    a = band(r - 1.0 + 3.5 / R, 3.0 / R) + smoothstep(0.6, 1.0, r) * 0.17 + 0.07 + 0.07 * smoothstep(0.55, 0.9, vnoise(vP.xz * 0.018 + uTime * 0.3));
    a += band(r - t, 2.5 / R) * step(0.01, t) * 0.8;
  } else if (k == 1) { // ring, dashed if x > 0
    float dash = vX.x > 0.5 ? smoothstep(0.38, 0.32, abs(fract(ang / TAU * vX.x + uTime * 0.12) - 0.5)) : 1.0;
    a = band(r - 1.0 + vX.y / R, vX.y / R) * dash + (r < 1.0 ? vX.z * (0.4 + 0.6 * r * r) : 0.0);
    a += exp(-pow((r - 1.0 + vX.y / R) * R / 16.0, 2.0)) * 0.22;
  } else if (k == 2) { // shock wave
    float w = vX.x;
    float d = (r - t) / w;
    a = exp(-d * d * 3.0) * smoothstep(1.0, 0.86, r) + smoothstep(t, t - 0.6, r) * 0.0 + step(r, t) * pow(r / max(t, 0.01), 3.0) * 0.35;
    a *= 0.75 + 0.5 * vnoise(vec2(ang * 6.0, uTime * 4.0));
  } else if (k == 3) { // cracks with heat inside
    float q = crack(vQ, vX.x, vK.w * 50.0) + crack(vQ * 1.3 + 0.03, vX.x * 1.7, vK.w * 70.0 + 9.0) * 0.6;
    float hot = vX.y;
    a = clamp(q, 0.0, 1.0) * smoothstep(t, t - 0.12, r * 0.9);
    c = mix(vec3(0.02, 0.012, 0.008), c, hot);
    add = hot * 0.75;
  } else if (k == 4) { // circle of signs
    if (r > 1.0) discard;
    float s1 = ang / TAU * 12.0 + uTime * vX.x, s2 = ang / TAU * 28.0 - uTime * vX.x * 1.6;
    float cell = floor(s2), u = fract(s2) - 0.5, v = (r - 0.82) / 0.09;
    float sign1 = step(abs(u), 0.36) * step(abs(v), 0.9) * step(0.42, hash1(vec2(cell + floor((u + 0.5) * 3.0) * 7.0, floor((v + 1.0) * 2.0) + vK.w * 9.0)));
    a = band(r - 0.97, 0.014) + band(r - 0.71, 0.01) + band(r - 0.93, 0.005) + sign1 * 0.8;
    a += band(abs(fract(s1) - 0.5) * r - 0.25 * r * smoothstep(0.7, 0.2, r) - 0.02, 0.008) * step(r, 0.71) * 0.8 + band(r - 0.36, 0.008);
    a += exp(-r * r * 6.0) * 0.35 + smoothstep(0.7, 1.0, r) * 0.12;
  } else if (k == 5) { // arrow along +x: half width of the shaft in units = vX.x, at its end = vX.z, length of the head = vX.y
    vec2 p = vQ * vSize;
    float L = vSize.x, head = vX.y, w = mix(vX.x, vX.z, clamp((p.x + L) / (2.0 * L - head), 0.0, 1.0));
    float shaft = step(abs(p.y), w) * step(p.x, L - head) * step(-L, p.x);
    float e = min(w - abs(p.y), min(L - head - p.x, p.x + L));
    float tipw = (L - p.x) / head * (w + 18.0);
    float tip = step(L - head, p.x) * step(abs(p.y), tipw);
    float inside = max(shaft, tip);
    float rim = shaft * smoothstep(7.0, 2.0, e) * step(0.0, e) + tip * smoothstep(9.0, 3.0, tipw - abs(p.y));
    float chev = smoothstep(0.55, 0.8, fract((p.x - abs(p.y) * 0.9) / 110.0 - uTime * 1.4));
    a = inside * (0.18 + 0.22 * chev * shaft) + rim * 0.85;
    a *= smoothstep(-L, -L + 90.0, p.x);
  } else if (k == 6) { // cone along +x, vX.x = half angle
    if (r > 1.0 || abs(ang) > vX.x) discard;
    float e = min((1.0 - r) * R, (vX.x - abs(ang)) * r * R);
    a = 0.16 + 0.2 * r * smoothstep(0.55, 0.9, fract(r * R / 120.0 - uTime * 1.3)) + smoothstep(7.0, 2.0, e) * 0.85;
    a *= smoothstep(0.03, 0.12, r);
  } else if (k == 7) { // burnt ground
    float n = vnoise(vQ * 3.0 + vK.w * 30.0) * 0.6 + vnoise(vQ * 8.0 + vK.w * 11.0) * 0.4;
    a = smoothstep(1.0, 0.35, r + (n - 0.5) * 0.7) * 0.85;
    c *= 0.5 + n * 0.6;
  } else if (k == 8) { // ice on the ground
    vec2 q = vP.xz * 0.03;
    vec2 i = floor(q), f = fract(q);
    float d1 = 9.0, d2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 s = g + vec2(hash1(i + g), hash1(i + g + 5.0)) - f; float d = dot(s, s); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    float line = smoothstep(0.12, 0.0, sqrt(d2) - sqrt(d1));
    float n = vnoise(vQ * 5.0 + vK.w * 20.0);
    a = smoothstep(1.0, 0.8, r + (n - 0.5) * 0.3) * (0.32 + 0.5 * line + 0.25 * n);
    c = mix(c, vec3(0.9, 1.0, 1.1), line * 0.7) * (uSky.rgb * 0.7 + uSunCol.rgb * 0.45);
  } else if (k == 9) { // line along x, vX.x = dashes
    float dash = vX.x > 0.0 ? smoothstep(0.3, 0.34, abs(fract(vQ.x * vSize.x / vX.x - uTime * 0.8) - 0.5)) : 0.0;
    a = smoothstep(1.0, 0.4, abs(vQ.y)) * (1.0 - dash);
  } else if (k == 10) { // splash
    float n = vnoise(vQ / max(r, 0.001) * 2.2 + vK.w * vec2(40.0, 9.0)) * 0.75 + vnoise(vQ * 9.0 + vK.w * 20.0) * 0.35; // on a circle, so that it closes
    a = smoothstep(0.02, 0.0, r - 0.25 - n * 0.55) * 0.8;
    c *= uSky.rgb + uSunCol.rgb * 0.35;
  } else if (k == 11) a = exp(-r * r * 4.0) - 0.018;
  else if (k == 12) { // under heroes; vX.x = 1 shows where it looks
    float w = 2.6 / R;
    a = band(r - 0.80, w) + exp(-pow((r - 0.80) / 0.1, 2.0)) * 0.3 + step(r, 0.80) * 0.13 * r;
    float d = abs(ang);
    a = max(a, vX.x * step(0.84, r) * smoothstep(0.02, 0.0, d * r - (1.0 - r) * 1.3) * step(r, 0.99));
  } else if (k == 13) { // progress
    float p = fract((ang + TAU * 0.25) / TAU);
    a = band(r - 0.9, 0.05) * (p < t ? 1.0 : 0.18);
  } else if (k == 14) { // where you clicked
    vec2 q = abs(vQ);
    float u = q.x > q.y ? q.x : q.y, v = q.x > q.y ? q.y : q.x;
    float s = 0.28 + 0.6 * (1.0 - t);
    a = step(s, u) * step(u, s + 0.3) * step(v, (u - s) * 0.75) + band(r - s * 0.8, 0.02) * 0.5;
  } else if (k == 15) { // fumes
    float n = vnoise(vP.xz * 0.013 + vec2(uTime * 0.3, uTime * 0.21)) * 0.6 + vnoise(vP.xz * 0.034 - vec2(uTime * 0.5, 0.0)) * 0.4;
    a = smoothstep(1.0, 0.7, r) * (0.12 + 0.75 * n * n) + band(r - 0.985, 2.5 / R) * 0.5;
    c *= uSky.rgb + uSunCol.rgb * 0.3;
  } else { // four arcs around a target
    float q = fract(ang / TAU * 4.0 + uTime * 0.35);
    a = band(r - 0.88, 0.055) * step(q, 0.62) + band(r - 0.72, 0.015) * 0.6;
  }
  a = clamp(a, 0.0, 1.4) * vCol.a;
  if (a < 0.004) discard;
  o = vec4(c * a, clamp(a, 0.0, 1.0) * (1.0 - add));
}`;

const RIB_VS = `
${FRAME}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aUv; // along, across, kind
layout(location = 2) in vec4 aCol;
out vec3 vUv;
out vec4 vCol;
void main() { vUv = aUv; vCol = aCol; gl_Position = uVP * vec4(aPos, 1.0); }`;
const RIB_FS = `
${FRAME}${NOISE}
in vec3 vUv;
in vec4 vCol;
out vec4 o;
void main() {
  float d = abs(vUv.y), a;
  vec3 c = vCol.rgb;
  int k = int(vUv.z + 0.5);
  if (k == 0) {
    a = exp(-d * d * 7.0) * smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
    c = mix(c, c * 0.5 + max(c.r, max(c.g, c.b)) * vec3(0.62, 0.58, 0.5), exp(-d * d * 60.0) * 0.8);
  }
  else if (k == 1) { float n = vnoise(vec2(vUv.x * 7.0, vUv.y * 5.0)); a = smoothstep(1.0, 0.1, d) * (0.55 + 0.75 * n) * (0.35 + 0.65 * smoothstep(1.0, -0.4, vUv.y)); }
  else if (k == 2) { float n = vnoise(vec2(vUv.x * 6.0 - uTime * 7.0, vUv.y * 1.5 + 7.0)); a = exp(-d * d * 4.0) * (0.3 + 1.3 * n * n); }
  else { // a cord: it does not glow, light falls on it from above
    a = smoothstep(1.0, 0.82, d);
    c *= uSky.rgb * 0.75 + uSunCol.rgb * (0.12 + 0.62 * smoothstep(0.5, -0.75, vUv.y)) * sqrt(max(0.0, 1.0 - d * d * 0.8));
  }
  a *= vCol.a;
  if (a < 0.004) discard;
  o = vec4(c * a, min(a, 1.0) * (k == 3 ? 1.0 : 0.4));
}`;

const LAMP_VS = `
layout(location = 0) in vec4 aA; // x, z, radius, -
layout(location = 1) in vec4 aB;
uniform vec4 uRect;
out vec2 vQ;
flat out vec3 vCol;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vQ = q;
  vCol = aB.rgb;
  gl_Position = vec4(((aA.xy + q * aA.z) - uRect.xy) * uRect.zw * 2.0 - 1.0, 0.0, 1.0);
}`;
/** Two maps that all shaders read (see LIGHT in shaders.js), prepared once so that not every dot of the picture has to. */
const MAP_VS = 'out vec2 vUv; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }';
const MAP_FS = `
${FRAME}
in vec2 vUv;
layout(location = 0) out vec4 oLight;
layout(location = 1) out vec4 oSlant;
uniform sampler2D uLamps;
uniform sampler2D uFog;
/** How much of a place the team cannot see, with soft edges. */
float hiddenAt(vec2 p) {
  vec2 uv = p * 0.01 - 0.5; // one for every tile
  float one = uMisc.x * 100.0;
  vec2 i = floor(uv), f = fract(uv);
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 g = w1 + w2;
  vec2 t0 = (i - 0.5) * one, t1 = (i + 0.5 + w2 / g) * one, t2 = (i + 2.5) * one;
  float r = texture(uFog, vec2(t1.x, t0.y)).r * g.x * w0.y + texture(uFog, vec2(t0.x, t1.y)).r * w0.x * g.y + texture(uFog, t1).r * g.x * g.y
    + texture(uFog, vec2(t2.x, t1.y)).r * w3.x * g.y + texture(uFog, vec2(t1.x, t2.y)).r * g.x * w3.y;
  return clamp(r, 0.0, 1.0) * uSky.w;
}
float lum(vec2 uv) { return dot(texture(uLamps, uv).rgb, vec3(0.4, 0.4, 0.2)); }
void main() {
  vec2 d = uLightRect.zw * 26.0;
  oLight = vec4(texture(uLamps, vUv).rgb, hiddenAt(uLightRect.xy + vUv / uLightRect.zw));
  oSlant = vec4(lum(vUv + vec2(d.x, 0.0)) - lum(vUv - vec2(d.x, 0.0)), lum(vUv + vec2(0.0, d.y)) - lum(vUv - vec2(0.0, d.y)), 0.0, 1.0);
}`;
const LAMP_FS = 'in vec2 vQ; flat in vec3 vCol; out vec4 o; void main() { float d = 1.0 - min(1.0, dot(vQ, vQ)); o = vec4(vCol * d * d, 1.0); }';

const MAX_DOTS = 5000;
const MAX_MARKS = 256;
const MAX_THINGS = 400;
const RIB_FLOATS = 10;
const MAX_RIBS = 9000; // corners
export const LIGHT_SIZE = 256;

export const sparkPrograms = (glx) => ({ dotProg: glx.program(DOT_VS, DOT_FS), markProg: glx.program(MARK_VS, MARK_FS), ribProg: glx.program(RIB_VS, RIB_FS), lampProg: glx.program(LAMP_VS, LAMP_FS), mapProg: glx.program(MAP_VS, MAP_FS) });

export class Sparks {
  constructor(glx, models) {
    this.glx = glx;
    this.models = models;
    this.land = null; // the ground that marks lie on, set together with the map
    const { gl } = glx;
    Object.assign(this, sparkPrograms(glx));
    this.dots = new Stream(glx, 16, MAX_DOTS);
    this.dotVao = glx.vao([{ buffer: this.dots.buffer, stride: 64, divisor: 1, attrs: [0, 1, 2, 3].map((i) => [i, 4, 'FLOAT', i * 16]) }]);
    this.marks = new Stream(glx, 16, MAX_MARKS);
    this.grids = [10, 44].map((n) => {
      const v = [];
      const t = [];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push((i / n) * 2 - 1, (j / n) * 2 - 1);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; t.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
      gl.bindVertexArray(null);
      const vao = glx.vao([{ buffer: glx.buffer(new Float32Array(v)), stride: 8, attrs: [[0, 2, 'FLOAT', 0]] }, { buffer: this.marks.buffer, stride: 64, divisor: 1, attrs: [1, 2, 3, 4].map((l, i) => [l, 4, 'FLOAT', i * 16]) }], glx.buffer(new Uint16Array(t), 'STATIC_DRAW', 'ELEMENT_ARRAY_BUFFER'));
      return { vao, n: t.length };
    });
    this.ribs = new Stream(glx, RIB_FLOATS, MAX_RIBS);
    this.ribVao = glx.vao([{ buffer: this.ribs.buffer, stride: RIB_FLOATS * 4, attrs: [[0, 3, 'FLOAT', 0], [1, 3, 'FLOAT', 12], [2, 4, 'FLOAT', 24]] }]);
    this.lamps = new Stream(glx, 8, 400);
    this.lampVao = glx.vao([{ buffer: this.lamps.buffer, stride: 32, divisor: 1, attrs: [[0, 4, 'FLOAT', 0], [1, 4, 'FLOAT', 16]] }]);
    const map = () => glx.texture(LIGHT_SIZE, LIGHT_SIZE, { format: 'RGBA16F' });
    this.glare = glx.target(map());
    this.light = glx.target(map(), null, -1, map());
    this.things = new Places(glx, MAX_THINGS);
    this.numbers = glx.buffer(Float32Array.from({ length: MAX_THINGS }, (_, i) => i));
    this.thingVaos = new Map();
    this.begin();
  }

  begin() {
    this.dots.n = 0;
    this.small = [];
    this.large = [];
    this.ribs.n = 0;
    this.lamps.n = 0;
    this.props = new Map();
  }

  // --- collecting ----------------------------------------------------------------------------------------------

  dot(x, y, z, size, c, a, kind, { turn = 0, stretch = 0, add = 1, dir = UP, seed = 0 } = {}) {
    const o = this.dots.next();
    if (o < 0) return;
    const d = this.dots.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size;
    d[o + 4] = c[0]; d[o + 5] = c[1]; d[o + 6] = c[2]; d[o + 7] = a;
    d[o + 8] = kind; d[o + 9] = turn; d[o + 10] = stretch; d[o + 11] = add;
    d[o + 12] = dir[0]; d[o + 13] = dir[1]; d[o + 14] = dir[2]; d[o + 15] = seed;
  }

  /** @param {{ hy?: number, turn?: number, t?: number, seed?: number, x?: number, y?: number, z?: number, add?: number }} o x, y, z: values for the kind */
  mark(kind, x, z, r, c, a, { hy = r, turn = 0, t = 0, seed = 0, x: p = 0, y: q = 0, z: s = 0, add = 0.6 } = {}) {
    (Math.max(r, hy) > 170 ? this.large : this.small).push([x, z, r, hy, c[0], c[1], c[2], a, kind, turn, t, seed, p, q, s, add]);
  }

  lamp(x, z, r, c, k = 1) {
    const o = this.lamps.next();
    if (o < 0) return;
    this.lamps.data.set([x, z, r, 0, c[0] * k, c[1] * k, c[2] * k, 1], o);
  }

  /**
   * A band through points that always faces the viewer. width and alpha may be functions of the way along it (0..1).
   */
  ribbon(points, width, c, alpha, kind = 0) {
    const n = points.length;
    if (n < 2) return;
    const { eye } = this;
    const w = typeof width === 'function' ? width : () => width;
    const al = typeof alpha === 'function' ? alpha : () => alpha;
    let pa = SCRAP[0];
    let pb = SCRAP[1];
    let q = SCRAP[2];
    let r = SCRAP[3];
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(n - 1, i + 1)];
      const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const [fx, fy, fz] = [eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]];
      const [sx, sy, sz] = [dy * fz - dz * fy, dz * fx - dx * fz, dx * fy - dy * fx];
      const u = i / (n - 1);
      const k = w(u) / (Math.sqrt(sx * sx + sy * sy + sz * sz) || 1);
      corner(q, p[0] + sx * k, p[1] + sy * k, p[2] + sz * k, u, 1, kind, c, al(u));
      corner(r, p[0] - sx * k, p[1] - sy * k, p[2] - sz * k, u, -1, kind, c, al(u));
      if (i) this.quad(pa, pb, q, r);
      [pa, pb, q, r] = [q, r, pa, pb];
    }
  }

  /** The path of a blade: pairs of points [base, tip], newest first. */
  sweep(pairs, c, alpha) {
    const n = pairs.length;
    for (let i = 0; i < n - 1; i++) {
      const [u, v] = [i / (n - 1), (i + 1) / (n - 1)];
      [[pairs[i][1], u, -1], [pairs[i][0], u, 1], [pairs[i + 1][1], v, -1], [pairs[i + 1][0], v, 1]].forEach(([p, t, side], j) => corner(SCRAP[j], p[0], p[1], p[2], t, side, R.trail, c, alpha * (1 - t) ** 1.5));
      this.quad(...SCRAP);
    }
  }

  quad(a, b, c, d) {
    const s = this.ribs;
    if (s.n + 6 > MAX_RIBS) return;
    const { data } = s;
    const o = s.n * RIB_FLOATS;
    for (let i = 0; i < RIB_FLOATS; i++) {
      data[o + i] = a[i];
      data[o + RIB_FLOATS + i] = data[o + RIB_FLOATS * 4 + i] = b[i];
      data[o + RIB_FLOATS * 2 + i] = data[o + RIB_FLOATS * 3 + i] = c[i];
      data[o + RIB_FLOATS * 5 + i] = d[i];
    }
    s.n += 6;
  }

  /** A small model for this frame. m: 3 rows of 4 numbers. */
  thing(id, m, tint = WHITE, glow = 1) {
    let l = this.props.get(id);
    if (!l) this.props.set(id, (l = []));
    l.push([m, tint, glow]);
  }

  // --- drawing ------------------------------------------------------------------------------------------------------

  upload() {
    const { marks } = this;
    marks.n = 0;
    for (const m of [...this.small, ...this.large]) {
      const o = marks.next();
      if (o < 0) break;
      marks.data.set(m, o);
    }
    this.nSmall = Math.min(this.small.length, marks.n);
    for (const s of [this.dots, this.marks, this.ribs, this.lamps]) if (s.n) s.upload();
    this.things.n = 0;
    this.groups = [];
    for (const [id, l] of this.props) {
      const model = this.models.get(id);
      if (!model) continue;
      const from = this.things.n;
      for (const [m, tint, glow] of l) {
        const o = this.things.next();
        if (o < 0) break;
        this.things.data.set(m, o);
        this.things.data.set([tint[0], tint[1], tint[2], glow], o + 12);
      }
      this.groups.push({ model, from, n: this.things.n - from });
    }
    this.things.upload();
  }

  /** Light and fog of war seen from above. rect: the square they cover, as in the frame values; fog: texture */
  drawLight(rect, fog) {
    const { glx } = this;
    const { gl } = glx;
    glx.to(this.glare);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    glx.cull(false);
    if (this.lamps.n) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      glx.use(this.lampProg, { uRect: rect });
      gl.bindVertexArray(this.lampVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.lamps.n);
      gl.disable(gl.BLEND);
    }
    glx.to(this.light);
    glx.bind(0, this.glare.color);
    glx.bind(1, fog);
    glx.use(this.mapProg, { uLamps: 0, uFog: 1 });
    glx.fullscreen();
  }

  drawThings(prog) {
    const { glx } = this;
    const { gl } = glx;
    if (!this.groups.length) return;
    glx.use(prog, { uPlaces: this.things.bind() });
    for (const g of this.groups) {
      let vao = this.thingVaos.get(g.model.id);
      if (!vao) this.thingVaos.set(g.model.id, (vao = this.models.vao(g.model, this.numbers)));
      this.models.bind(vao, g.from);
      glx.set(prog, { uSize: g.model.size });
      gl.drawElementsInstanced(gl.TRIANGLES, g.model.count, g.model.type, 0, g.n);
    }
  }

  drawMarks() {
    const { glx, marks } = this;
    const { gl } = glx;
    if (!marks.n) return;
    glx.use(this.markProg, { uHeight: 7, uFieldAt: this.land.fieldAt });
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-6, -60);
    [[this.grids[0], 0, this.nSmall], [this.grids[1], this.nSmall, marks.n - this.nSmall]].forEach(([g, from, n]) => {
      if (!n) return;
      gl.bindVertexArray(g.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, marks.buffer);
      for (let i = 0; i < 4; i++) gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 64, from * 64 + i * 16);
      gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0, n);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  drawAir() {
    const { glx } = this;
    const { gl } = glx;
    if (this.ribs.n) {
      glx.use(this.ribProg);
      gl.bindVertexArray(this.ribVao);
      gl.drawArrays(gl.TRIANGLES, 0, this.ribs.n);
    }
    if (this.dots.n) {
      glx.use(this.dotProg);
      gl.bindVertexArray(this.dotVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.dots.n);
    }
  }
}
/** Fill in one corner of a ribbon: place, way along it, side, kind, colour, opacity. */
function corner(v, x, y, z, u, side, kind, c, a) {
  v[0] = x; v[1] = y; v[2] = z; v[3] = u; v[4] = side; v[5] = kind; v[6] = c[0]; v[7] = c[1]; v[8] = c[2]; v[9] = a;
}
const SCRAP = Array.from({ length: 4 }, () => new Float32Array(RIB_FLOATS)); // used again and again
const UP = [0, 1, 0];
const WHITE = [1, 1, 1];
