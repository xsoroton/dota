// Small tools for everything that draws spells in three dimensions (magic.js, originals3d.js).
import { hash2 } from '/shared/util.js';
import { linear } from './gl/mat.js';

const { sin, cos, PI, min, max, hypot, random } = Math;
export const TAU = PI * 2;
export const rnd = (a, b) => a + random() * (b - a);
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const out3 = (k) => 1 - (1 - k) ** 3;
/** How often something that happens n times per second happens in the next q = n * dt seconds. */
export const count = (q) => Math.floor(q) + (random() < q % 1 ? 1 : 0);
export const FIRE = [1.9, 0.52, 0.07];
export const EMBER = [2.1, 0.86, 0.16];
/** Colour in linear light, k times as bright. */
export const col = (hex, k = 1) => linear(hex).map((v) => v * k);
export const mixed = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Rows of a matrix that places a small model: turned by yaw, then pitched, then rolled, scaled. */
export function put(x, y, z, yaw, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
  const [cy, sn, cp, sp, cr, sr] = [cos(yaw), sin(yaw), cos(pitch), sin(pitch), cos(roll), sin(roll)];
  return [
    (cy * cr + sn * sp * sr) * sx, (-cy * sr + sn * sp * cr) * sy, sn * cp * sz, x,
    cp * sr * sx, cp * cr * sy, -sp * sz, y,
    (-sn * cr + cy * sp * sr) * sx, (sn * sr + cy * sp * cr) * sy, cy * cp * sz, z,
  ];
}

/** Jagged line between two points that changes all the time. */
export function jagged(a, b, seed, amp = 26, step = 38) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const n = max(3, Math.round(hypot(...d) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    const w = i === 0 || i === n ? 0 : amp;
    return [a[0] + d[0] * k + (hash2(i, seed, 1) - 0.5) * 2 * w, a[1] + d[1] * k + (hash2(i, seed, 2) - 0.5) * 2 * w, a[2] + d[2] * k + (hash2(i, seed, 3) - 0.5) * 2 * w];
  });
}

export function lightning(s, a, b, c, w, alpha, now) {
  const t = Math.floor(now * 30);
  s.ribbon(jagged(a, b, t), w * 3.4, c, alpha * 0.5);
  s.ribbon(jagged(a, b, t), w, [3, 3, 3.4], alpha);
  s.ribbon(jagged(a, b, t + 7, 40), w * 1.6, c, alpha * 0.6);
}

/** Where the tentacles of Ravage come up: five rings around him, [direction, distance, size]. */
export const tentacles = (r) => [1, 2, 3, 4, 5].flatMap((i) => {
  const n = 2 + i * 4;
  return Array.from({ length: n }, (_, k) => [((k + (i % 2) / 2) / n) * TAU + rnd(-0.06, 0.06), (r * i) / 5 - rnd(15, 55), rnd(1, 1.3)]);
});
