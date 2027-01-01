import { circle, ellipse, fillStroke, line, poly, shade } from './draw.js';
import { GUNNER_CONE, GUNNER_PULSES, GUNNER_SWEEP } from './gunner-burst.js';

const HALF_CONE = GUNNER_CONE * Math.PI / 360;
const MUZZLE = 68;

function gunPose({ walk = null, windup = null, swing = null, cast = null, castAb, burstAfter = -1 }) {
  const step = walk === null ? 0 : Math.sin(walk);
  const sweeping = burstAfter >= 0 && burstAfter < 0.48;
  const sweep = Math.min(1, burstAfter / GUNNER_SWEEP);
  const beats = GUNNER_PULSES - 1;
  const pulse = sweeping && burstAfter < GUNNER_SWEEP + 0.025 ? Math.max(0, 1 - ((burstAfter * beats / GUNNER_SWEEP) % 1) * 1.5) : 0;
  const kick = sweeping ? pulse : swing === null ? 0 : (1 - swing) ** 3;
  const gust = castAb === 'gust' ? cast : 0;
  const aim = sweeping ? 1 : castAb === 'multishot' || gust ? cast : windup ?? 0;
  const turn = castAb === 'multishot' ? HALF_CONE : 0;
  const angle = sweeping ? (sweep * 2 - 1) * HALF_CONE * Math.min(1, (0.48 - burstAfter) / 0.18) : 0.12 * (1 - aim) - aim * turn + step * 0.03;
  const thrust = gust * (gust * 2 - 1) * 9;
  return [11 + aim * 3 - kick * 8 + thrust, 15 - aim * 4 + step * 1.4, angle];
}

/** Flat view barrel position in the figure's local coordinates. */
export function gunnerMuzzle(pose, back = 0) {
  const [x, y, a] = gunPose(pose);
  return [x + Math.cos(a) * (MUZZLE - back), y + Math.sin(a) * (MUZZLE - back)];
}

function rounded(c, x, y, w, h, r, fill, stroke, width) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  fillStroke(c, fill, stroke, width);
}

function round(c, x, y, rx, ry, fill, angle = 0) {
  ellipse(c, x, y, rx, ry, angle);
  fillStroke(c, fill);
}

function cartridge(c) {
  rounded(c, -4, -3.7, 8.5, 7.4, 1.5, '#c68a38', '#4f301d', 1);
  line(c, -2.2, -3.3, -2.2, 3.3, 1.4, '#f9cc77');
  poly(c, [3.4, -3.4, 7.2, -2.5, 10, 0, 6.5, 3.3, 3.4, 3.4]);
  fillStroke(c, '#72d8fa', '#3c626c', 0.8);
  line(c, 4.5, -1.9, 7.6, -0.5, 1, '#ecfbff');
}

function bandolier(c, x1, y1, x2, y2, spacing = 7.6) {
  line(c, x1, y1, x2, y2, 15, '#33231e');
  line(c, x1, y1, x2, y2, 11.5, '#70503b');
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / spacing));
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    c.save();
    c.translate(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k);
    c.rotate(angle - Math.PI / 2);
    c.scale(0.79, 0.76);
    cartridge(c);
    c.restore();
  }
}

function maxim(c) {
  // Wood stock, blackened steel receiver and a wide, brass-banded water jacket.
  rounded(c, -26, -7, 31, 14, 5, '#70422a');
  rounded(c, -27, -6, 13, 12, 4, '#925b3a');
  line(c, -23, -3, -7, -3, 1.4, '#ce8b57');
  rounded(c, -3, -12, 30, 24, 3, '#343642');
  rounded(c, 22, -9, 44, 18, 5, '#444957');
  line(c, 24, -5.5, 62, -5.5, 3.2, '#7c8798');
  line(c, 26, 5, 62, 5, 2.5, '#2d3340');
  for (const x of [23, 42, 61]) {
    rounded(c, x - 2.5, -10.5, 5, 21, 1.4, '#bf8239', '#563b2a', 1);
    line(c, x - 0.8, -8.2, x - 0.8, 7.5, 1.2, '#ffd381');
  }
  rounded(c, 64, -10.5, 5, 21, 1.7, '#b3dae9', '#303743', 1.1);
  line(c, 68, -7.5, 68, 7.5, 2, '#191e27');
  poly(c, [57, -9, 62, -10, 66, -13, 69, -8, 65, -5]);
  fillStroke(c, '#d5f4ff', '#6f9cbb', 0.9);
  poly(c, [61, 8, 69, 5, 68, 14, 65, 11, 63, 16]);
  fillStroke(c, '#8bd6fa', '#587b91', 0.9);
  line(c, 16, -9, 16, 10, 5, '#242630');
  line(c, 5, -8, 13, -8, 1.6, '#9296a3');
  for (const y of [-9, -3, 3, 9, 15, 21]) {
    c.save();
    c.translate(18 - Math.max(0, y - 7) * 0.33, y);
    c.rotate(Math.max(0, y - 7) * 0.035);
    c.scale(0.83, 0.75);
    cartridge(c);
    c.restore();
  }
}

/** Anka's flat-view figure faces +x. */
export function drawGunner(c, look, pose) {
  const { walk, t } = pose;
  const { body, trim, skin, hair } = look;
  const step = walk === null ? 0 : Math.sin(walk);
  const [gx, gy, a] = gunPose(pose);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const side of [-1, 1]) {
    const x = -8 + step * side * 14;
    round(c, x - 2, side * 13.5, 12, 6.5, shade(skin, -0.14), side * 0.12);
    round(c, x + 7, side * 16, 12.5, 7.5, '#44332d', side * 0.1);
    line(c, x + 1, side * 14, x + 9, side * 13.8, 2, '#8d7060');
  }

  // The skirt spreads behind the waist so its red hem and pleats read from overhead.
  c.beginPath();
  c.moveTo(2, -16);
  c.quadraticCurveTo(-12, -24, -29, -23);
  c.quadraticCurveTo(-40, -2, -29, 24);
  c.quadraticCurveTo(-10, 24, 2, 16);
  c.closePath();
  fillStroke(c, body);
  c.beginPath();
  c.moveTo(-27, -22);
  c.quadraticCurveTo(-39, 1, -27, 23);
  c.lineWidth = 3.1;
  c.strokeStyle = trim;
  c.stroke();
  for (const side of [-1, 1]) {
    line(c, -10, side * 10, -29, side * 16, 2.5, shade(body, 0.24));
    line(c, -10, side * 4, -32, side * 7, 2.2, shade(body, -0.35));
  }

  round(c, -1, 0, 19, 22, skin);
  round(c, 2, 0, 15, 20, '#503e34');
  bandolier(c, -9, -16, 14, 15);
  bandolier(c, -9, 16, 14, -15);
  rounded(c, -18, -15.5, 7, 31, 3, '#6f4930');
  rounded(c, -18.5, -5, 8.5, 10, 1.5, '#e2a652');
  rounded(c, -16, -2.5, 3.5, 5, 0.8, '#5f3c29', '#5f3c29', 1);

  const hand = (x, y) => [gx + Math.cos(a) * x - Math.sin(a) * y, gy + Math.sin(a) * x + Math.cos(a) * y];
  const hands = [hand(32, -8), hand(-10, 5)];
  hands.forEach(([x, y], i) => {
    const side = i ? 1 : -1;
    const arm = (w, color) => {
      c.beginPath();
      c.moveTo(4, side * 18);
      c.quadraticCurveTo(x * 0.45 + 8, side * 27, x, y);
      c.lineWidth = w;
      c.strokeStyle = color;
      c.stroke();
    };
    arm(13.5, '#672f28');
    arm(10.5, skin);
  });

  // White braid curves over the shoulder as the kerchief tails trail behind her.
  const sway = Math.sin(t * 4 + step * 1.2) * (walk === null ? 1.2 : 3.5);
  poly(c, [-2, -8, -15, -17, -25, -15 + sway, -36, -21 + sway, -24, -25 + sway, -14, -20, -4, -13]);
  fillStroke(c, trim);
  poly(c, [-4, -10, -18, -13, -30, -8 + sway, -32, -15 + sway, -18, -19]);
  fillStroke(c, shade(trim, -0.28));
  for (let i = 4; i >= 0; i--) round(c, 5 - i * 6, 9 + i * 3 + sway * i * 0.22, 7 - i * 0.65, 4.9 - i * 0.4, i % 2 ? shade(hair, -0.13) : hair, i % 2 ? -0.55 : 0.16);
  line(c, -19, 20 + sway, -16, 24 + sway, 2.8, trim);
  round(c, 7, -1, 13.5, 13.2, skin);
  c.beginPath();
  c.ellipse(6, -2, 13.6, 13.7, -0.1, 0.8, Math.PI * 1.83);
  c.quadraticCurveTo(12, -8, 10, 0);
  c.closePath();
  fillStroke(c, trim);
  line(c, -3, -10, 7, -13, 1.8, '#ffb786');
  round(c, 12.5, -8.5, 7, 4, hair, -0.48);
  circle(c, 17, -2, 1.7);
  fillStroke(c, look.eyes, '#251923', 1);
  line(c, 17, 4, 16, 7, 1.5, '#a75443');

  c.save();
  c.translate(gx, gy);
  c.rotate(a);
  maxim(c);
  c.restore();
  for (const [x, y] of hands) round(c, x, y, 5.7, 5, skin, a - 0.4);
}

/** Anka's flat-view portrait, as a front-facing bust. */
export function gunnerPortrait(c, size, look) {
  c.save();
  c.scale(size / 100, size / 100);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const { body, trim, skin, hair, eyes } = look;
  round(c, 51, 99, 42, 31, body);
  round(c, 50, 83, 31, 22, skin);
  poly(c, [23, 75, 50, 82, 79, 74, 85, 103, 13, 103]);
  fillStroke(c, '#4b382d');
  bandolier(c, 24, 76, 67, 105);
  bandolier(c, 75, 76, 33, 105);
  poly(c, [37, 22, 21, 14, 9, 15, 19, 27, 6, 31, 25, 36, 38, 30]);
  fillStroke(c, shade(trim, -0.2));
  round(c, 52, 41, 24, 30, hair, -0.12);
  for (let i = 6; i >= 0; i--) round(c, 34 - i * 2.2, 56 + i * 5.4, 8.5 - i * 0.55, 5.5 - i * 0.2, i % 2 ? shade(hair, -0.15) : hair, i % 2 ? -0.57 : 0.48);
  line(c, 19, 87, 23, 89, 3, trim);
  round(c, 52, 76, 10, 9, shade(skin, -0.1));
  round(c, 52, 45, 20.5, 25, skin, -0.13);
  round(c, 32, 45, 4.2, 6.4, shade(skin, -0.05), -0.23);
  c.beginPath();
  c.moveTo(28, 42);
  c.bezierCurveTo(22, 16, 37, 6, 59, 10);
  c.quadraticCurveTo(74, 12, 79, 24);
  c.quadraticCurveTo(49, 10, 28, 42);
  fillStroke(c, trim);
  line(c, 31, 29, 45, 16, 1.25, '#ffd28b');
  for (const [x, y, r] of [[35, 23, -0.45], [39, 17, 0.9], [43, 19, -0.3], [46, 14, -0.55]]) round(c, x, y, 3, 1.3, '#edc68a', r);
  c.beginPath();
  c.moveTo(34, 39);
  c.quadraticCurveTo(40, 20, 57, 22);
  c.bezierCurveTo(58, 6, 87, 9, 79, 25);
  c.quadraticCurveTo(77, 35, 83, 31);
  c.quadraticCurveTo(75, 41, 67, 28);
  c.quadraticCurveTo(52, 24, 34, 39);
  fillStroke(c, hair);
  line(c, 43, 29, 55, 24, 1.35, shade(hair, -0.24));
  for (const [x, y] of [[46, 43], [63, 42]]) {
    line(c, x - 4, y - 3, x + 3, y - 4, 1.9, '#fff0db');
    round(c, x, y + 2, 4.4, 2.5, '#fff7f0', -0.05);
    circle(c, x + 1, y + 1.8, 2.2);
    fillStroke(c, eyes, '#253949', 1);
  }
  line(c, 56, 45, 58, 51, 1.25, '#c78063');
  for (const [x, y] of [[42, 53], [67, 51]]) {
    ellipse(c, x, y, 4.3, 2.1);
    c.fillStyle = '#e4907b';
    c.fill();
  }
  c.beginPath();
  c.moveTo(45, 56);
  c.quadraticCurveTo(53, 58, 64, 54);
  c.quadraticCurveTo(57, 69, 45, 56);
  fillStroke(c, '#9e493f');
  line(c, 48, 57, 59, 57, 1.7, '#fff5db');
  c.restore();
}
