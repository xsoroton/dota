// GLSL shared by everything in the 3D view, and the shader for figures and other sculpted models.
import { MAX_BONES } from './rig.js';

export const LOOKS = MAX_BONES * 3; // in the texture with the joints, behind those of a figure, four dots tell how it looks

/** Values that stay the same during a frame. Filled by frame.js, same order. */
export const FRAME = `
layout(std140) uniform Frame {
  mat4 uVP;        // world -> screen
  mat4 uSVP;       // world -> shadow map
  vec4 uEye;       // camera position, time in seconds
  vec4 uSun;       // direction to the sun or moon, strength of its shadows
  vec4 uSunCol;    // its light, night 0..1
  vec4 uSky;       // light from above, 1 = fog of war is drawn
  vec4 uEarth;     // light from below, shadow map texel
  vec4 uLightRect; // corner of the light map, 1 / its size
  vec4 uMisc;      // 1 / world size, water level, detail 0..1, pixels per unit
};
#define uTime uEye.w
#define uNight uSunCol.w
`;

/** Random numbers come out of two small tables (grain.js): one look instead of a dozen sums for every corner. */
export const NOISE = `
uniform highp sampler2D uGrain;       // for every place the numbers of its four corners
uniform highp sampler2DArray uGrain3; // the same in space, a layer for each height
float hash1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p) {
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 c = texelFetch(uGrain, ivec2(floor(p)) & 511, 0);
  vec2 v = mix(c.xz, c.yw, f.x);
  return mix(v.x, v.y, f.y);
}
float vnoise(vec3 p) {
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  ivec3 i = ivec3(floor(p)) & 63;
  vec4 c = mix(texelFetch(uGrain3, i, 0), texelFetch(uGrain3, ivec3(i.xy, (i.z + 1) & 63), 0), f.z);
  vec2 v = mix(c.xz, c.yw, f.x);
  return mix(v.x, v.y, f.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.5 + vnoise(p * 2.03 + 17.1) * 0.27 + vnoise(p * 4.11 + 5.3) * 0.15 + vnoise(p * 8.2 + 9.7) * 0.08; }
`;

/** The fog of war, which three shaders draw: how much of the colour is left, and how bright it is by day and at night. */
export const SHROUD = { keep: '0.62', grey: 'vec3(0.114, 0.209, 0.057)', day: 'vec3(0.34, 0.41, 0.50)', night: 'vec3(0.36, 0.41, 0.54)' };

/** Sun with shadows, sky, light from spells and torches, reflections, fog of war. */
export const LIGHT = `
uniform sampler2DShadow uShadow;
uniform sampler2D uLight; // seen from above: light of spells and torches, how much the fog of war hides
uniform sampler2D uSlant; // from which side that light comes

float shadowAt(vec3 P, vec3 N) {
  #ifdef NO_SHADOW
  return 1.0;
  #else
  vec4 q = uSVP * vec4(P + N * 2.2, 1.0);
  vec3 s = q.xyz * 0.5 + 0.5;
  if (s.x <= 0.0 || s.y <= 0.0 || s.x >= 1.0 || s.y >= 1.0 || s.z >= 1.0) return 1.0;
  float t = uEarth.w;
  float v = 0.0;
  #ifdef SOFT_SHADOW
  v += textureLod(uShadow, vec3(s.xy + vec2(-1.4, -0.5) * t, s.z), 0.0) + textureLod(uShadow, vec3(s.xy + vec2(0.5, -1.4) * t, s.z), 0.0);
  v += textureLod(uShadow, vec3(s.xy + vec2(1.4, 0.5) * t, s.z), 0.0) + textureLod(uShadow, vec3(s.xy + vec2(-0.5, 1.4) * t, s.z), 0.0);
  v = (v + textureLod(uShadow, s, 0.0)) * 0.2;
  #else
  v = textureLod(uShadow, s, 0.0);
  #endif
  vec2 e = smoothstep(vec2(0.0), vec2(0.04), s.xy) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - s.xy);
  return mix(1.0, v, uSun.w * e.x * e.y);
  #endif
}

/** Light of spells and torches: a map seen from above, made in sparks.js; its slope tells where the light comes from. */
vec3 localLight(vec3 P, vec3 N) {
  vec2 uv = (P.xz - uLightRect.xy) * uLightRect.zw;
  vec3 c = textureLod(uLight, uv, 0.0).rgb;
  vec2 g = textureLod(uSlant, uv, 0.0).rg;
  vec3 L = normalize(vec3(g.x, 0.35 * dot(c, vec3(0.4, 0.4, 0.2)) + 0.02, g.y));
  return c * (0.45 + 0.75 * max(dot(N, L), 0.0));
}

vec3 light(vec3 base, vec3 N, vec3 P, float rough, float metal, float ao, float shadow) {
  vec3 V = normalize(uEye.xyz - P);
  vec3 L = uSun.xyz;
  float nl = dot(N, L);
  float wrap = clamp((nl + 0.22) / 1.22, 0.0, 1.0);
  vec3 amb = mix(uEarth.rgb, uSky.rgb, N.y * 0.5 + 0.5) * ao;
  vec3 local = localLight(P, N);
  vec3 diffuse = base * (1.0 - metal * 0.85) * (uSunCol.rgb * wrap * wrap * (0.35 + 0.65 * ao) * shadow + amb + local);
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0);
  float vh = max(dot(V, H), 0.0);
  float nv = max(dot(N, V), 0.0);
  float a2 = pow(max(rough, 0.12), 4.0);
  float d = nh * nh * (a2 - 1.0) + 1.0;
  vec3 F0 = mix(vec3(0.04), base, metal);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  vec3 spec = F * a2 / (12.6 * d * d * max(vh * vh, 0.1) * (rough + 0.5)) * uSunCol.rgb * max(nl, 0.0) * shadow;
  vec3 R = reflect(-V, N);
  vec3 env = mix(uEarth.rgb * 0.7, uSky.rgb * 1.9, smoothstep(-0.35, 0.75, R.y)) + local * 0.6;
  vec3 Fe = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  return diffuse + spec + env * Fe * (0.25 + 0.75 * ao) * mix(0.6, 1.25, metal);
}

/** What the team cannot see is dim and grey. */
vec3 shroud(vec3 c, vec2 p) {
  float h = textureLod(uLight, (p - uLightRect.xy) * uLightRect.zw, 0.0).a;
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  vec3 dark = mix(vec3(l), c, ${SHROUD.keep}) * mix(${SHROUD.day}, ${SHROUD.night}, uNight);
  return mix(c, dark, smoothstep(0.0, 1.0, h));
}
`;

// --- figures, buildings and everything else that was sculpted -------------------------------------------------

/** defines: STATIC = placed by a matrix instead of bones; DEPTH = only the shadow is wanted; LEAN = light for every corner, see LEAN_FS */
const MATERIALS = `
// What the materials look like. The numbers are those of PATTERNS in tools/sculpt/model.js:
// 0 plain, 1 cloth, 2 metal, 3 fur, 4 scales, 5 wood, 6 stone, 7 skin, 8 feathers, 9 crystal, 10 glowing cracks, 11 leather, 12 team, 13 bone, 14 spirit, 15 leaves, 16 hewn stone
/** How fine two noises are: sideways and upwards, for each. */
const vec4 STRETCH[17] = vec4[17](
  vec4(0.1), vec4(0.22, 0.05, 0.22, 0.05), vec4(0.9, 0.12, 0.12, 0.12), vec4(0.95, 0.24, 2.1, 0.5), vec4(0.1), vec4(0.8, 0.07, 2.4, 0.12), vec4(0.16, 0.16, 0.62, 0.62), vec4(0.3, 0.3, 0.9, 0.9),
  vec4(0.7, 0.18, 0.7, 0.18), vec4(0.22), vec4(0.17, 0.17, 0.41, 0.41), vec4(0.45, 0.45, 1.7, 1.7), vec4(0.22, 0.06, 0.22, 0.06), vec4(0.5, 0.14, 0.5, 0.14), vec4(0.12), vec4(0.3, 0.3, 0.9, 0.9), vec4(0.045, 0.045, 0.19, 0.19));
/** What they do: darkest, how much brighter; height and depth of the bumps. */
const vec4 EFFECT[17] = vec4[17](
  vec4(1.0, 0.0, 0.0, 0.0), vec4(0.86, 0.28, 2.2, 0.55), vec4(0.84, 0.32, 1.0, 0.3), vec4(0.62, 0.76, 2.0, 0.6), vec4(1.18, -0.75, -1.6, 0.9), vec4(0.6, 0.8, 1.6, 0.7), vec4(0.66, 0.68, 4.0, 0.7), vec4(0.88, 0.24, 1.0, 0.35),
  vec4(0.7, 0.42, 1.6, 0.5), vec4(0.55, 0.7, 0.0, 0.0), vec4(1.0, 0.0, 5.0, 0.7), vec4(0.72, 0.56, 1.2, 0.45), vec4(1.0, 0.0, 0.0, 0.0), vec4(0.74, 0.42, 1.0, 0.5), vec4(1.0, 0.0, 0.0, 0.0), vec4(0.78, 0.44, 1.4, 0.3), vec4(0.74, 0.5, 5.0, 0.5));
/** Light on the edges: how narrow, from the sky, from the sun; then the share of the second noise. */
const vec4 SHEEN[17] = vec4[17](
  vec4(1.0, 0.0, 0.0, 0.0), vec4(3.0, 0.5, 0.15, 0.0), vec4(1.0, 0.0, 0.0, 0.4), vec4(2.5, 0.9, 0.225, 0.35), vec4(1.0, 0.0, 0.0, 0.0), vec4(1.0, 0.0, 0.0, 0.4), vec4(1.0, 0.0, 0.0, 0.38), vec4(2.0, 0.28, 0.168, 0.4),
  vec4(3.0, 0.8, 0.0, 0.0), vec4(1.0, 0.0, 0.0, 0.0), vec4(1.0, 0.0, 0.0, 0.0), vec4(1.0, 0.0, 0.0, 0.4), vec4(1.0, 0.0, 0.0, 0.0), vec4(2.0, 0.0, 0.12, 0.0), vec4(1.0, 0.0, 0.0, 0.0), vec4(1.0, 0.0, 0.0, 0.4), vec4(1.0, 0.0, 0.0, 0.5));

/** Distance to the middle of the nearest scale, squared. */
float scales(vec3 g) {
  vec3 c = floor(g), f = fract(g) - 0.5;
  float d = 1.0;
  for (int i = 0; i < 8; i++) {
    vec3 o = vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1) - step(f, vec3(0.0));
    vec3 r = o + (vec3(hash3(c + o), hash3(c + o + 7.7), hash3(c + o + 3.3)) - 0.5) * 0.5 - f;
    d = min(d, dot(r, r));
  }
  return d;
}
`;

export const MODEL_VS = `
${FRAME}
#ifdef LEAN
uniform sampler2D uLight;
out vec3 vSun;   // colour in the sun
out vec3 vRest;  // colour in the shade
out vec4 vShade; // place in the shadow map, how strong shadows are there
out vec3 vAt;    // place in the noise
flat out vec2 vGrain; // darkest, how much brighter
#endif
#ifdef UNIT
${NOISE}${LIGHT}${MATERIALS}
out vec3 vO;
out vec3 vSun;
out vec3 vRest;
out vec4 vShade;
flat out vec4 vStretch;
flat out vec4 vEffect;
flat out vec4 vMore; // direction to the sun on the screen, share of the second noise, opacity
flat out ivec2 vPat; // material, glow in percent
#endif
// Graphics chips without memory of their own fetch about one attribute per clock, no matter how small it is. So a corner
// comes as raw numbers in two pieces and is taken apart here, and what all corners share is looked up in a texture.
layout(location = 0) in uvec4 aA; // place (3 x 16 bits), direction (3 x 8), colour (4 x 8)
layout(location = 1) in uvec3 aB; // surface, bones, their weights (4 x 8 each)
layout(location = 8) in float iRow; // which one this is
uniform float uSize;
#ifdef STATIC
uniform highp sampler2D uPlaces; // see Places in places.js
#else
uniform highp sampler2D uBones; // see crowd.js
#endif
vec4 parts(uint v) { return vec4((uvec4(v) >> uvec4(0u, 8u, 16u, 24u)) & 255u) / 255.0; }

#ifdef LEAN
out vec3 vP;
#elif !defined(DEPTH) && !defined(UNIT)
out vec3 vP;
out vec3 vN;
out vec3 vO;
out vec4 vCol;
flat out vec4 vTeam;
out vec3 vSurf;
flat out int vPat;
#ifndef STATIC
flat out vec4 vA;
flat out vec4 vTint;
flat out vec4 vRim;
#endif
#endif

void main() {
  vec4 p = vec4(vec3(unpackSnorm2x16(aA.x), unpackSnorm2x16(aA.y).x) * uSize, 1.0);
  #ifndef DEPTH
  vec3 aNrm = max(vec3(ivec3(aA.zzz << uvec3(24u, 16u, 8u)) >> 24) / 127.0, -1.0);
  vec4 aCol = parts(aA.w), aProp = parts(aB.x);
  #endif
  #ifdef STATIC
  int n = int(iRow);
  ivec2 at = ivec2((n & 63) * 4, n >> 6);
  mat3x4 m = mat3x4(texelFetch(uPlaces, at, 0), texelFetch(uPlaces, at + ivec2(1, 0), 0), texelFetch(uPlaces, at + ivec2(2, 0), 0));
  #ifndef DEPTH
  vec4 iTeam = texelFetch(uPlaces, at + ivec2(3, 0), 0); // team colour, glow
  #endif
  #else
  int row = int(iRow);
  #ifndef DEPTH
  vec4 iA = texelFetch(uBones, ivec2(${LOOKS}, row), 0);        // white flash, opacity, random number
  vec4 iTint = texelFetch(uBones, ivec2(${LOOKS + 1}, row), 0); // colour, amount
  vec4 iRim = texelFetch(uBones, ivec2(${LOOKS + 2}, row), 0);  // colour, strength
  vec4 iTeam = texelFetch(uBones, ivec2(${LOOKS + 3}, row), 0);
  #endif
  uvec4 aBone = (uvec4(aB.y) >> uvec4(0u, 8u, 16u, 24u)) & 255u;
  vec4 aWeight = parts(aB.z);
  mat3x4 m = mat3x4(0.0);
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    if (aWeight[i] <= 0.0) continue;
    int o = int(aBone[i]) * 3;
    m += mat3x4(texelFetch(uBones, ivec2(o, row), 0), texelFetch(uBones, ivec2(o + 1, row), 0), texelFetch(uBones, ivec2(o + 2, row), 0)) * aWeight[i];
    total += aWeight[i];
  }
  m /= total; // bytes rarely add up to exactly 1, and far from the origin the difference tears figures apart
  #endif
  vec3 P = p * m;
  #ifdef DEPTH
  gl_Position = uSVP * vec4(P, 1.0);
  #else
  #ifdef LEAN
  vP = P;
  vec3 N = normalize(vec4(aNrm, 0.0) * m);
  bool leaf = int(aProp.w * 255.0 + 0.5) == 15;
  vAt = p.xyz * (leaf ? vec3(0.5) : vec3(1.3, 0.09, 1.3));
  vGrain = leaf ? vec2(0.74, 0.52) : vec2(0.52, 0.96);
  // the light of light() for something dull, and there are up to a million corners in a picture: every step counts
  vec3 own = aCol.rgb * (aCol.rgb * (aCol.rgb * 0.305 + 0.682) + 0.013), base = own * iTeam.rgb;
  float ao = aCol.a, nl = dot(N, uSun.xyz), wrap = clamp((nl + 0.22) / 1.22, 0.0, 1.0);
  vec4 lit = textureLod(uLight, (P.xz - uLightRect.xy) * uLightRect.zw, 0.0);
  vec3 V = normalize(uEye.xyz - P);
  vec3 shine = mix(uEarth.rgb * 0.7, uSky.rgb * 1.9, smoothstep(-0.35, 0.75, 2.0 * dot(N, V) * N.y - V.y));
  vec3 rest = base * (mix(uEarth.rgb, uSky.rgb, N.y * 0.5 + 0.5) * ao + lit.rgb * 0.8) + shine * (0.006 + 0.018 * ao);
  if (leaf) rest += base * uSunCol.rgb * (0.22 * max(-nl, 0.0) * (0.4 + 0.6 * ao)); // the sun shines through leaves
  rest += own * (aProp.z * aProp.z * 7.0 * iTeam.w * (0.55 + 0.75 * uNight));
  vec3 sun = (base + 0.0035) * uSunCol.rgb * (wrap * wrap * (0.35 + 0.65 * ao));
  // the fog of war only multiplies and adds, so both parts can take it on their own; see shroud()
  vec3 dim = mix(${SHROUD.day}, ${SHROUD.night}, uNight), grey = ${SHROUD.grey};
  float h = smoothstep(0.0, 1.0, lit.a);
  vSun = mix(sun, (dot(sun, grey) + sun * ${SHROUD.keep}) * dim, h);
  vRest = mix(rest, (dot(rest, grey) + rest * ${SHROUD.keep}) * dim, h);
  vShade.xyz = (uSVP * vec4(P + N * 2.2, 1.0)).xyz * 0.5 + 0.5;
  vec2 e = smoothstep(vec2(0.0), vec2(0.04), vShade.xy) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - vShade.xy);
  vShade.w = uSun.w * e.x * e.y;
  #elif defined(UNIT)
  // what MODEL_FS does for every pixel, without the bumps; its noise is taken as average here, UNIT_FS adds the real one
  int pat = int(aProp.w * 255.0 + 0.5);
  vec3 N = normalize(vec4(aNrm, 0.0) * m), V = normalize(uEye.xyz - P);
  float ao = aCol.a, rough = aProp.x, metal = aProp.y, back = 1.0 - max(dot(N, V), 0.0);
  vec3 own = pow(aCol.rgb, vec3(2.2)), base = pat == 12 ? iTeam.rgb * 0.675 * (0.45 + 0.55 * ao) : own;
  vec4 Z = SHEEN[pat];
  vec3 more = base * pow(back, Z.x) * (uSky.rgb * Z.y + uSunCol.rgb * Z.z);
  if (pat == 7) more *= vec3(1.0, 0.45, 0.3);
  else if (pat == 9) { more += own * (0.53 + 2.4 * pow(back, 2.2)) * iTeam.w; rough = 0.12; }
  else if (pat == 12) more = base * pow(back, 3.0) * 0.6;
  else if (pat == 14) more += own * (0.8 + 1.8 * back * back) * iTeam.w;
  else if (pat == 15) more = base * uSunCol.rgb * 0.22 * max(dot(-N, uSun.xyz), 0.0);
  vec3 rest = light(base, N, P, rough, metal, ao, 0.0), sun = light(base, N, P, rough, metal, ao, 1.0) - rest;
  float rim = pow(back, 2.6) * smoothstep(-0.2, 0.7, N.y + 0.25);
  rest += more * (0.4 + 0.6 * ao) + own * aProp.z * aProp.z * 7.0 * iTeam.w + (uSky.rgb * 0.95 + uSunCol.rgb * 0.22) * mix(vec3(0.45), base, 0.4) * rim * ao;
  rest = mix(rest, iTint.rgb * (0.25 + dot(rest, vec3(0.4))), iTint.a) + iRim.rgb * iRim.a * pow(back, 1.6) + iA.x * vec3(1.1, 1.0, 0.9);
  sun = mix(sun, iTint.rgb * dot(sun, vec3(0.4)), iTint.a);
  vRest = shroud(rest, P.xz);
  vSun = shroud(sun, P.xz);
  vShade.xyz = (uSVP * vec4(P + N * 2.2, 1.0)).xyz * 0.5 + 0.5;
  vShade.w = uSun.w;
  vO = p.xyz;
  vStretch = STRETCH[pat];
  vEffect = EFFECT[pat];
  if (pat == 12) vEffect.xy = vec2(0.74, 0.52);
  vMore = vec4(uSun.x, uSun.y * 0.56 - uSun.z * 0.83, Z.w, iA.y); // the camera looks down at always about the same angle
  vPat = ivec2(pat, int(iTeam.w * 100.0));
  #else
  vP = P;
  vN = vec4(aNrm, 0.0) * m;
  vO = p.xyz;
  vCol = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a);
  vTeam = iTeam;
  vSurf = aProp.xyz;
  vPat = int(aProp.w * 255.0 + 0.5);
  #ifndef STATIC
  vA = iA;
  vTint = iTint;
  vRim = iRim;
  #endif
  #endif
  gl_Position = uVP * vec4(P, 1.0);
  #endif
}`;

export const DEPTH_FS = 'void main() {}';

/** Bark and leaves, all that trees and plants are made of: by far the most that is drawn. A set of the materials below, as bits. */
export const PLANT = (1 << 5) | (1 << 15);

const SEE = `
/** See-through without sorting: leave out pixels in a regular pattern. */
bool gap(float alpha) {
  ivec2 q = ivec2(gl_FragCoord.xy) & 3;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return alpha < (float(m[q.y * 4 + q.x]) + 0.5) / 16.0;
}
#ifdef SEE
uniform vec4 uSee[12]; // places that trees must not hide: position, radius
uniform int uSeeN;
float seeThrough(vec3 P) {
  float alpha = 1.0;
  for (int i = 0; i < uSeeN; i++) {
    vec3 d = uSee[i].xyz - uEye.xyz, q = P - uEye.xyz;
    float t = dot(q, d) / dot(d, d);
    if (t > 0.99 || t < 0.2) continue;
    alpha = min(alpha, 0.16 + 0.84 * smoothstep(uSee[i].w * 0.55, uSee[i].w * 1.25, length(q - d * t)));
  }
  return alpha;
}
#endif
`;

/**
 * Trees and plants for computers that are slow at colouring pixels: the corners bring all the light with them, and a pixel only
 * adds one noise and one look into the shadow map. Without bumps and with a harder edge of the shadows.
 */
export const LEAN_FS = `
${FRAME}${NOISE}${SEE}
uniform sampler2DShadow uShadow;
in vec3 vP;
in vec3 vSun;
in vec3 vRest;
in vec4 vShade;
in vec3 vAt;
flat in vec2 vGrain;
out vec4 oCol;
void main() {
  #ifdef SEE
  if (gap(seeThrough(vP))) discard;
  #endif
  float sh = mix(1.0, textureLod(uShadow, vShade.xyz, 0.0), vShade.w);
  oCol = vec4((vRest + vSun * sh) * (vGrain.x + vGrain.y * vnoise(vAt)), 1.0);
}`;

/** Heroes and creeps have triangles of about one pixel, and a graphics card calculates at least four pixels for each. So here, too, the corners do the most. */
export const UNIT_FS = `
${FRAME}${NOISE}${MATERIALS}${SEE}
uniform sampler2DShadow uShadow;
in vec3 vO;
in vec3 vSun;
in vec3 vRest;
in vec4 vShade;
flat in vec4 vStretch;
flat in vec4 vEffect;
flat in vec4 vMore;
flat in ivec2 vPat;
out vec4 oCol;
void main() {
  if (vMore.w < 0.98 && gap(vMore.w)) discard;
  float px = length(fwidth(vO)), fine = clamp(1.6 - px * 1.1, 0.0, 1.0);
  float n1 = vnoise(vO * vStretch.xyx), n2 = vnoise(vO * vStretch.zwz + 4.0), f = mix(n1, n2, vMore.z);
  if (vPat.x == 4) f = scales(vO * 0.34);
  else if (vPat.x == 10) f = abs(n1 - 0.5) + abs(n2 - 0.5) * 0.5;
  float high = vPat.x == 2 ? n2 * 1.4 + n1 * 0.12 * fine : f * vEffect.z;
  float deep = vPat.x == 3 ? 0.3 + 0.7 * fine : vPat.x == 4 ? fine : 1.0;
  // bumps: what rises towards the sun gets more light
  float slope = dot(vec2(dFdx(high), dFdy(high)), vMore.xy) * vEffect.w * deep * 1.5 / max(px, 0.01);
  float sh = mix(1.0, textureLod(uShadow, vShade.xyz, 0.0), vShade.w) * clamp(1.0 + slope, 0.25, 1.9);
  vec3 c = (vRest * clamp(1.0 + slope * 0.3, 0.6, 1.4) + vSun * sh) * (vEffect.x + vEffect.y * f);
  if (vPat.x == 10) { float k = smoothstep(0.15, 0.0, f); c += mix(vec3(1.6, 0.22, 0.03), vec3(3.2, 1.5, 0.35), k) * k * (0.75 + 0.25 * sin(uTime * 2.0 + vO.y * 0.1)) * 0.017 * float(vPat.y); }
  oCol = vec4(c, 1.0);
}`;

/** defines: ONLY = the materials that can occur; SEE = keeps the view of heroes free */
export const MODEL_FS = `
${FRAME}${NOISE}${LIGHT}
in vec3 vP;
in vec3 vN;
in vec3 vO;
in vec4 vCol;
flat in vec4 vTeam;
in vec3 vSurf;
flat in int vPat;
#ifndef STATIC
flat in vec4 vA;
flat in vec4 vTint;
flat in vec4 vRim;
#endif
out vec4 oCol;

${MATERIALS}
#ifndef ONLY
#define ONLY 65535
#endif
/** Is this the material? What ONLY rules out costs nothing, while every other question is asked for every dot of the picture. */
#define IS(n) ((ONLY & (1 << n)) != 0 && vPat == n)

/** Tilt the normal along the slope of a height value. */
vec3 bump(vec3 N, float h, float k) {
  vec3 dx = dFdx(vP), dy = dFdy(vP);
  vec3 r1 = cross(dy, N), r2 = cross(N, dx);
  float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(max(abs(det), 1e-6) * N - k * g);
}

${SEE}
void main() {
  float alpha = 1.0;
  #ifndef STATIC
  alpha = vA.y;
  #endif
  #ifdef SEE
  alpha = seeThrough(vP);
  #endif
  if (alpha < 0.98 && gap(alpha)) discard;
  vec3 N = normalize(vN);
  vec3 V = normalize(uEye.xyz - vP);
  vec3 base = vCol.rgb;
  float ao = vCol.a, rough = vSurf.x, metal = vSurf.y;
  vec3 glow = base * vSurf.z * vSurf.z * 7.0 * vTeam.w;
  float px = length(fwidth(vO));                 // how much of the model one pixel covers
  float fine = clamp(1.6 - px * 1.1, 0.0, 1.0);  // tiny details fade before they flicker
  float nv = max(dot(N, V), 0.0);
  vec3 extra = vec3(0.0);

  #ifdef TINT
  base *= vTeam.rgb;
  glow *= 0.55 + 0.75 * uNight;
  #endif
  // two noises make every material; the tables above say how
  vec4 S = STRETCH[vPat], E = EFFECT[vPat], Z = SHEEN[vPat];
  vec3 at = vO * S.xyx;
  if (IS(9)) at += N * 0.6;
  else if (IS(14)) at += vec3(0.0, -uTime * 0.9, uTime * 0.2);
  float n1 = vnoise(at), n2 = vnoise(vO * S.zwz + 4.0);
  float f = mix(n1, n2, Z.w);
  if (IS(4)) f = scales(vO * 0.34);
  else if (IS(10)) f = abs(n1 - 0.5) + abs(n2 - 0.5) * 0.5;
  base *= E.x + E.y * f;
  float high = f * E.z, deep = E.w, back = 1.0 - nv;
  vec3 sheen = base * pow(back, Z.x) * (uSky.rgb * Z.y + uSunCol.rgb * Z.z);
  if (IS(1)) high += sin(vO.x * 5.0 + vO.z * 3.0) * sin(vO.y * 5.0) * 0.08 * fine; // threads
  else if (IS(2)) { rough = clamp(rough + (f - 0.5) * 0.3, 0.1, 1.0); high = n2 * 1.4 + n1 * 0.12 * fine; }
  else if (IS(3)) deep *= 0.3 + 0.7 * fine;
  else if (IS(4)) deep *= fine;
  else if (IS(7)) sheen *= vec3(1.0, 0.45, 0.3);
  else if (IS(8)) { float barb = 0.5 + 0.5 * sin(vO.y * 1.3 + f * 6.0); base *= 1.0 + 0.2 * barb * fine; high += barb * 0.2; }
  else if (IS(9)) { extra += vCol.rgb * (0.35 + 2.4 * pow(back, 2.2) + 0.7 * f * f) * vTeam.w; rough = 0.12; }
  else if (IS(10)) { float c = smoothstep(0.15, 0.0, f); extra += mix(vec3(1.6, 0.22, 0.03), vec3(3.2, 1.5, 0.35), c) * c * (0.75 + 0.25 * sin(uTime * 2.0 + vO.y * 0.1)) * 1.7 * vTeam.w; }
  else if (IS(12)) { base = vTeam.rgb * (0.5 + 0.35 * f) * (0.45 + 0.55 * vCol.a); sheen = base * pow(back, 3.0) * 0.6; }
  else if (IS(14)) extra += vCol.rgb * (0.35 + 1.8 * f * f + 1.8 * back * back) * vTeam.w;
  else if (IS(15)) sheen = base * uSunCol.rgb * 0.22 * max(dot(-N, uSun.xyz), 0.0); // the sun shines through leaves
  extra += sheen;
  N = bump(N, high, deep);

  float sh = dot(N, uSun.xyz) > -0.22 ? shadowAt(vP, N) : 0.0; // the sun does not reach the other side anyway
  vec3 c = light(base, N, vP, rough, metal, ao, sh) + extra * (0.4 + 0.6 * ao) + glow;
  #ifdef STATIC
  c = shroud(c, vP.xz);
  #else
  // a bright edge from behind separates figures from the ground
  float rim = pow(1.0 - nv, 2.6) * smoothstep(-0.2, 0.7, N.y + 0.25);
  c += (uSky.rgb * 0.95 + uSunCol.rgb * 0.22) * mix(vec3(0.45), base, 0.4) * rim * ao;
  c = mix(c, vTint.rgb * (0.25 + dot(c, vec3(0.4))), vTint.a);
  c += vRim.rgb * vRim.a * pow(1.0 - nv, 1.6);
  c += vA.x * vec3(1.1, 1.0, 0.9);
  c = shroud(c, vP.xz);
  #endif
  oCol = vec4(c, 1.0);
}`;
