// The heroes of shared/originals.js as flat pictures from above: weapons, bodies, missiles, spells.
// The three-dimensional ones are in originals3d.js. sprites.js, fx.js and renderer.js put these tables next to their own.
import { F } from '/shared/constants.js';
import { hash2 } from '/shared/util.js';
import { TAU, alpha, bolt, circle, ellipse, fillStroke, glow, line, poly, shade } from './draw.js';
import { tentacles } from './magickit.js';

const { sin, cos, PI, min, max, atan2, random, sqrt } = Math;
const rnd = (a, b) => a + random() * (b - a);
const out3 = (k) => 1 - (1 - k) ** 3;
const spot = (r) => { const a = random() * TAU; const d = sqrt(random()) * r; return [cos(a) * d, sin(a) * d]; };
const play = (e, name, x, y) => e.g.sound.play(name, { px: x, py: y });
const box = (c, x, y, w, h, r, color) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  fillStroke(c, color);
};
/** A crescent, its back towards `turn`. */
const moon = (c, x, y, r, turn, color, edge) => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  c.arc(0, 0, r, -2.25, 2.25);
  c.arc(-0.45 * r, 0, 0.8 * r, 1.79, -1.79, true);
  c.closePath();
  fillStroke(c, color, edge);
  c.restore();
};
const star = (c, x, y, r, color, turn = 0) => {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const q = turn + (i * PI) / 5; c.lineTo(x + cos(q) * r * (i % 2 ? 0.45 : 1), y + sin(q) * r * (i % 2 ? 0.45 : 1)); }
  c.closePath();
  c.fillStyle = color;
  c.fill();
};
/** Black and yellow around a circle. */
const hazard = (c, x, y, r, w) => {
  circle(c, x, y, r);
  c.strokeStyle = '#2b2930';
  c.lineWidth = w;
  c.stroke();
  c.strokeStyle = '#ffc21f';
  c.setLineDash([(r * TAU) / 16, (r * TAU) / 16]);
  c.lineCap = 'butt';
  circle(c, x, y, r);
  c.stroke();
  c.setLineDash([]);
};
const bomb = (c, x, y, r, t) => {
  line(c, x + r * 0.8, y, x + r * 1.9, y - r * 0.35, r * 0.2, '#e8d6a6');
  circle(c, x + r * 0.95, y, r * 0.38);
  fillStroke(c, '#dca446');
  circle(c, x, y, r);
  fillStroke(c, '#2b2930', undefined, 2);
  circle(c, x - r * 0.3, y - r * 0.35, r * 0.24);
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.fill();
  glow(c, x + r * 1.9, y - r * 0.35, r * (1.3 + 0.25 * sin(t * 31)), '#ffb040', 1);
};

/** The Witch Doctor's lamp from above: a gourd with its stalk behind and the light of its grin in front. */
const gourd = (c, x, y, r, t) => {
  glow(c, x + r * 0.9, y, r * 2.4, '#a4ff4a', 0.75 + 0.12 * sin(t * 9 + x));
  circle(c, x, y, r);
  fillStroke(c, '#d08a30');
  circle(c, x - r * 0.5, y, r * 0.42);
  fillStroke(c, '#8a5520', undefined, 1);
  for (const m of [1, -1]) {
    poly(c, [x + r * 0.55, y + m * r * 0.16, x + r * 0.95, y + m * r * 0.34, x + r * 0.7, y + m * r * 0.62]);
    c.fillStyle = '#d8ff8a';
    c.fill();
  }
};
/** His mask from above, at (x, y) and r to each side, looking towards +x, the crest of feathers behind it. The Death Ward wears it too. */
const mask = (c, x, y, r, t) => {
  ['#e0247c', '#1fb8a4', '#eaa62a', '#e0247c', '#eaa62a', '#1fb8a4', '#e0247c'].forEach((col, i) => {
    const q = PI + (i - 3) * 0.38;
    ellipse(c, x + cos(q) * r * 1.3, y + sin(q) * r * 1.3, r * 0.8, r * 0.24, q);
    fillStroke(c, col, undefined, 1.2);
  });
  poly(c, [x - r * 0.85, y - r * 0.7, x + r * 0.35, y - r * 1.02, x + r * 1.3, y, x + r * 0.35, y + r * 1.02, x - r * 0.85, y + r * 0.7]);
  fillStroke(c, '#a8652f');
  line(c, x - r * 0.75, y, x + r * 0.5, y, r * 0.22, '#cf3a2c');
  for (const m of [1, -1]) {
    line(c, x - r * 0.7, y + m * r * 0.42, x - r * 0.05, y + m * r * 0.5, r * 0.16, '#f4ead2');
    ellipse(c, x + r * 0.4, y + m * r * 0.42, r * 0.22, r * 0.34, m * 0.5);
    fillStroke(c, '#1c1018', undefined, 1);
    glow(c, x + r * 0.42, y + m * r * 0.42, r * 0.5, '#a4ff4a', 0.85 + 0.12 * sin(t * 7 + m));
    c.beginPath();
    c.moveTo(x + r * 0.95, y + m * r * 0.36);
    c.quadraticCurveTo(x + r * 1.6, y + m * r * 0.55, x + r * 1.45, y + m * r * 1.08);
    c.strokeStyle = '#fbf1d6';
    c.lineWidth = r * 0.2;
    c.stroke();
  }
};
const cask = (c, r) => {
  box(c, -r * 1.15, -r * 0.85, r * 2.3, r * 1.7, r * 0.5, '#a8713c');
  for (const x of [-0.6, 0.6]) line(c, x * r, -0.85 * r, x * r, 0.85 * r, r * 0.24, '#6b6f7c');
  circle(c, 0, 0, r * 0.26);
  fillStroke(c, '#ff5ab4');
};
/** A pin of the curse: from (x, y) outwards along q. */
const pin = (c, x, y, q, l) => {
  line(c, x, y, x + cos(q) * l, y + sin(q) * l, 2.4, '#dfe2ee');
  circle(c, x + cos(q) * l, y + sin(q) * l, 4.6);
  fillStroke(c, '#ff4a9a', 'rgba(40,6,30,0.9)', 1.2);
};

// --- weapons: drawn at the hand, pointing towards +x, in units of half a shoulder width ------------------

export const ORIGINAL_WEAPONS = {
  crook(c, S, L, a) {
    line(c, -0.95 * S, 0, 1.0 * S, 0, 0.13 * S, '#7a5636');
    c.beginPath();
    c.moveTo(0.98 * S, 0);
    c.quadraticCurveTo(1.7 * S, -0.08 * S, 1.66 * S, 0.34 * S);
    c.strokeStyle = '#7a5636';
    c.lineWidth = 0.11 * S;
    c.stroke();
    gourd(c, 1.42 * S, 0.36 * S, 0.27 * S, a.t);
  },
  bomb(c, S, L, a) { if (a.swing === null || a.swing > 0.8) bomb(c, 0.32 * S, 0, 0.36 * S, a.t); },
  scythe(c, S) {
    line(c, -0.95 * S, 0, 1.3 * S, 0, 0.12 * S, '#6a5140');
    c.beginPath();
    c.moveTo(1.12 * S, 0.1 * S);
    c.quadraticCurveTo(1.62 * S, -0.1 * S, 1.42 * S, -0.62 * S);
    c.quadraticCurveTo(1.2 * S, -1.12 * S, 0.62 * S, -1.2 * S);
    c.quadraticCurveTo(1.06 * S, -0.84 * S, 1.14 * S, -0.1 * S);
    c.closePath();
    fillStroke(c, '#dfe6f4');
    circle(c, 1.26 * S, 0, 0.13 * S);
    fillStroke(c, '#efe6cd');
    glow(c, 1.3 * S, -0.3 * S, 0.5 * S, '#b46cff', 0.5);
  },
  trunk(c, S, L, a) {
    poly(c, [-0.35 * S, -0.1 * S, 0.7 * S, -0.16 * S, 1.6 * S, -0.34 * S, 1.72 * S, 0, 1.6 * S, 0.34 * S, 0.7 * S, 0.16 * S, -0.35 * S, 0.1 * S]);
    fillStroke(c, '#7d5c40');
    line(c, 0.9 * S, -0.2 * S, 0.9 * S, 0.2 * S, 0.1 * S, '#60646e');
    for (const [x, y] of [[1.15, -0.16], [1.4, 0.12], [1.6, -0.1]]) {
      circle(c, x * S, y * S, 0.1 * S);
      fillStroke(c, '#f8efd6');
      glow(c, x * S, y * S, (0.42 + 0.05 * sin(a.t * 13 + x * 9)) * S, '#ffb02e', 0.9);
    }
  },
  bolt(c, S, L, a) {
    if (a.swing !== null && a.swing < 0.5) return; // it is on its way
    glow(c, 0.4 * S, 0, 1.3 * S, '#8fdcff', 0.5 + 0.2 * sin(a.t * 23) * sin(a.t * 7));
    poly(c, [-0.95 * S, 0.02 * S, -0.2 * S, -0.2 * S, -0.08 * S, -0.04 * S, 0.62 * S, -0.22 * S, 0.7 * S, -0.06 * S, 1.6 * S, 0, 0.5 * S, 0.2 * S, 0.42 * S, 0.05 * S, -0.3 * S, 0.22 * S, -0.36 * S, 0.06 * S]);
    fillStroke(c, '#ffe58a', '#8a6414');
  },
  longsword(c, S, L, a) {
    line(c, -0.5 * S, 0, 0.1 * S, 0, 0.13 * S, '#3a2230');
    circle(c, -0.55 * S, 0, 0.12 * S);
    fillStroke(c, '#f3bd42');
    poly(c, [0.16 * S, -0.15 * S, 1.8 * S, -0.1 * S, 2.1 * S, 0, 1.8 * S, 0.1 * S, 0.16 * S, 0.15 * S]);
    fillStroke(c, '#dfe8f6');
    line(c, 0.3 * S, 0, 1.6 * S, 0, 0.07 * S, '#86c8ff');
    glow(c, 0.95 * S, 0, 0.75 * S, '#86c8ff', 0.35 + 0.1 * sin(a.t * 5));
    line(c, 0.14 * S, -0.42 * S, 0.14 * S, 0.42 * S, 0.14 * S, '#f3bd42');
  },
  anchor(c, S) {
    line(c, -0.55 * S, 0, 1.45 * S, 0, 0.17 * S, '#5a606c');
    line(c, -0.2 * S, -0.34 * S, -0.2 * S, 0.34 * S, 0.12 * S, '#7d5a3c');
    c.beginPath();
    c.moveTo(1.62 * S, 0);
    c.quadraticCurveTo(1.5 * S, -0.62 * S, 0.86 * S, -0.82 * S);
    c.quadraticCurveTo(1.16 * S, -0.5 * S, 1.24 * S, 0);
    c.quadraticCurveTo(1.16 * S, 0.5 * S, 0.86 * S, 0.82 * S);
    c.quadraticCurveTo(1.5 * S, 0.62 * S, 1.62 * S, 0);
    c.closePath();
    fillStroke(c, '#7a8290');
    circle(c, -0.66 * S, 0, 0.15 * S);
    c.strokeStyle = '#a9b2c0';
    c.lineWidth = 0.07 * S;
    c.stroke();
  },
};

/** Heroes who need both hands for it. o: { hand(x, y), arm(rest, raised, end), up } */
export const ORIGINAL_ARMS = {
  /** Riki: striped sleeves, a finka in the right hand and a beer in the left. */
  finka(c, S, L, a, o) {
    const sleeve = (x, y, m) => {
      line(c, -0.02 * S, 0.74 * m * S, x, y, 0.3 * S, L.body);
      for (const q of [-0.08, 0, 0.08]) line(c, -0.02 * S, (0.74 * m + q) * S, x - 0.12 * S, y + q * S, 0.035 * S, L.tracksuit);
    };
    const jab = a.windup !== null ? -0.35 * a.windup : a.swing !== null ? (a.swing < 0.4 ? 0.8 : 0.8 * (1 - a.swing) / 0.6) : o.up * 0.3;
    const [x, y] = [(a.rest ? 0.62 : 0.55 + jab) * S, (0.6 - Math.max(0, jab) * 0.25) * S];
    sleeve(x, y, 1);
    c.save();
    c.translate(x, y);
    c.rotate(a.rest ? 0.35 : -0.05);
    for (const [i, color] of ['#141212', '#a6261f', '#e39a1e', '#2a62c8', '#a6261f'].entries()) line(c, (-0.16 + i * 0.1) * S, 0, (-0.06 + i * 0.1) * S, 0, 0.15 * S, color);
    line(c, 0.37 * S, -0.17 * S, 0.37 * S, 0.17 * S, 0.08 * S, '#c99c45');
    poly(c, [0.4 * S, -0.08 * S, 0.92 * S, -0.08 * S, 1.2 * S, 0.06 * S, 0.9 * S, 0.11 * S, 0.4 * S, 0.1 * S]);
    fillStroke(c, '#dbe4ee', undefined, 1.6);
    c.restore();
    o.hand(x, y);
    const [bx, by] = [0.58 * S, -0.6 * S];
    sleeve(bx, by, -1);
    ellipse(c, bx + 0.04 * S, by, 0.2 * S, 0.14 * S);
    fillStroke(c, '#7a4510');
    line(c, bx + 0.18 * S, by, bx + 0.42 * S, by, 0.1 * S, '#7a4510');
    line(c, bx + 0.4 * S, by, bx + 0.46 * S, by, 0.11 * S, '#c9ccd2');
    line(c, bx - 0.02 * S, by - 0.11 * S, bx - 0.02 * S, by + 0.11 * S, 0.11 * S, '#d9c98e');
    o.hand(bx - 0.08 * S, by + 0.08 * S);
  },
  paws(c, S, L, a, o) {
    const hit = (m) => (m === 1 ? (a.windup ?? 0) * -0.35 + (a.swing !== null ? (1 - a.swing) * 0.85 : 0) : (a.windup ?? 0) * 0.15);
    for (const m of [1, -1]) {
      const x = (0.62 + hit(m) + o.up * 0.4) * S;
      const y = (0.5 - max(0, hit(m)) * 0.3) * m * S;
      line(c, 0.1 * S, 0.72 * m * S, x, y, 0.36 * S, shade(L.skin, -0.12));
      line(c, x - 0.22 * S, y - 0.15 * S, x - 0.16 * S, y + 0.17 * S, 0.1 * S, '#c08f4a');
      for (const q of [-0.35, -0.1, 0.15, 0.4]) line(c, x + 0.1 * S, y + q * 0.3 * S, x + (0.1 + cos(q) * 0.4) * S, y + sin(q) * 0.46 * S, 0.08 * S, '#e6eefc');
      circle(c, x, y, 0.25 * S);
      fillStroke(c, L.skin);
    }
  },
  /** Her moon in the right hand, the reins in the left. It is not there while it flies. */
  crescents(c, S, L, a, o) {
    const q = (a.windup ?? 0) * -0.35 + (a.swing !== null ? (1 - a.swing) * 0.6 : 0);
    const [x, y] = [(0.5 + q + o.up * 0.3) * S, 0.72 * S];
    if (a.swing === null || a.swing > 0.6) moon(c, x + 0.12 * S, y + 0.06 * S, 0.68 * S, -0.35, '#e4ecff', '#5a6694');
    o.hand(x, y);
    const [lx, ly] = [(0.62 + o.up * 0.3) * S, -0.4 * S];
    line(c, lx, ly, 1.3 * S, -0.18 * S, 0.06 * S, '#5a3a68');
    o.hand(lx, ly);
  },
};

/** Two heads, four legs, two wings: ice on his left, embers on his right. */
function drake(c, S, L, a) {
  const slow = a.walk === null;
  const step = slow ? 0 : sin(a.walk) * 0.22;
  const lunge = a.windup !== null ? -0.24 * a.windup : a.swing !== null ? 0.5 * (1 - a.swing) : a.cast !== null ? 0.3 * sin(min(1, a.cast) * PI) : 0;
  const flap = 1 + 0.05 * sin(a.t * (slow ? 1.7 : 8));
  const [ICE, HOT] = [L.body, L.trim];
  c.lineCap = c.lineJoin = 'round';
  // the tail, half and half
  for (const [grow, side] of [[0.1, 0], [0, -1], [0, 1]]) for (let i = 0; i < 9; i++) {
    const p = (q) => [(-0.75 - q * 1.35) * S, sin(q * 3 - a.t * (slow ? 1.2 : 6)) * 0.2 * q * S];
    const [[x0, y0], [x1, y1]] = [p(i / 9), p((i + 1) / 9)];
    const w = 0.36 * (1 - i / 10);
    line(c, x0, y0 + side * w * 0.24 * S, x1, y1 + side * w * 0.24 * S, (side ? w * 0.52 : w + grow) * S, side ? (side < 0 ? ICE : HOT) : 'rgba(12,9,8,0.8)');
  }
  for (const m of [-1, 1]) {
    const hot = m > 0;
    for (const [x, o] of [[0.48, 1], [-0.62, -1]]) { // legs and claws
      const fx = (x + 0.16 + step * o * m) * S;
      line(c, x * S, 0.36 * m * S, fx, 0.66 * m * S, 0.24 * S, shade(hot ? HOT : ICE, -0.25));
      for (const q of [-0.4, 0, 0.4]) line(c, fx, 0.66 * m * S, fx + cos(q) * 0.24 * S, (0.66 * m + sin(q) * 0.24) * S, 0.07 * S, hot ? '#2a1a1c' : '#eafaff');
    }
    c.beginPath(); // the wing
    c.moveTo(0.14 * S, 0.26 * m * S);
    c.quadraticCurveTo(0.3 * S, 1.0 * m * S, -0.04 * S, 1.75 * m * flap * S);
    c.quadraticCurveTo(-0.3 * S, 1.3 * m * S, -0.66 * S, 1.42 * m * flap * S);
    c.quadraticCurveTo(-0.66 * S, 1.0 * m * S, -1.06 * S, 0.94 * m * S);
    c.quadraticCurveTo(-0.8 * S, 0.62 * m * S, -0.86 * S, 0.3 * m * S);
    c.closePath();
    fillStroke(c, hot ? '#4a2226' : '#c4ecff');
    for (const [x, y] of [[-0.04, 1.75], [-0.66, 1.42], [-1.06, 0.94]]) line(c, 0.06 * S, 0.3 * m * S, x * S, y * m * (y > 1 ? flap : 1) * S, 0.07 * S, hot ? '#ff7a2a' : '#6fc4ee');
    c.beginPath(); // half of the body
    c.ellipse(-0.12 * S, 0, 0.86 * S, 0.5 * S, 0, hot ? 0 : PI, hot ? PI : TAU);
    c.closePath();
    fillStroke(c, hot ? HOT : ICE);
  }
  for (let i = 0; i < 5; i++) { // crystals here, a mane of flames there
    const x = (0.42 - i * 0.26) * S;
    poly(c, [x + 0.1 * S, -0.1 * S, x - 0.16 * S, (-0.36 - (i % 2) * 0.08) * S, x - 0.1 * S, -0.06 * S]);
    fillStroke(c, L.hair, 'rgba(40,90,130,0.8)', 1.1);
    glow(c, x, 0.18 * S, (0.32 + 0.07 * sin(a.t * 13 + i * 2)) * S, '#ff9a30', 0.85);
  }
  for (const m of [-1, 1]) {
    const hot = m > 0;
    const own = hot ? HOT : ICE;
    const [x, y] = [(1.1 + lunge * (hot ? 1 : 0.85)) * S, (0.4 + 0.04 * sin(a.t * 2.2 + m)) * m * S];
    line(c, 0.5 * S, 0.2 * m * S, x - 0.1 * S, y, 0.38 * S, 'rgba(12,9,8,0.8)');
    line(c, 0.5 * S, 0.2 * m * S, x - 0.1 * S, y, 0.3 * S, own);
    for (const h of [1, -1]) { // horns
      poly(c, [x - 0.02 * S, y + 0.12 * h * S, x - 0.52 * S, y + 0.3 * h * S, x - 0.16 * S, y + 0.03 * h * S]);
      fillStroke(c, hot ? '#2a1a1c' : L.hair, undefined, 1.2);
    }
    poly(c, [x - 0.2 * S, y - 0.17 * S, x + 0.06 * S, y - 0.24 * S, x + 0.46 * S, y - 0.12 * S, x + 0.56 * S, y, x + 0.46 * S, y + 0.12 * S, x + 0.06 * S, y + 0.24 * S, x - 0.2 * S, y + 0.17 * S]);
    fillStroke(c, shade(own, 0.12), undefined, 2);
    for (const h of [1, -1]) { circle(c, x + 0.12 * S, y + 0.13 * h * S, 0.055 * S); fillStroke(c, L.eyes, undefined, 1); }
    glow(c, x + 0.6 * S, y, (0.26 + (a.cast !== null ? 0.5 * min(1, a.cast) : 0) + (a.windup ?? 0) * 0.3) * S, hot ? '#ff8a30' : '#a8e8ff', 0.8);
  }
}

/** Figures who are not built like people. Says whether it drew one. */
export function originalWhole(c, S, L, a) {
  if (L.drake) {
    drake(c, S, L, a);
    return true;
  }
  if (!L.coil) return false;
  const reach = a.windup !== null ? -0.3 * a.windup : a.swing !== null ? (a.swing < 0.4 ? 0.95 * (1 - a.swing / 0.8) : 0.95 * (1 - a.swing) * 0.83) : a.cast !== null ? 0.4 * sin(a.cast * PI) : 0;
  const w = sin(a.t * (a.walk === null ? 1.6 : 7)) * 0.1;
  c.lineCap = c.lineJoin = 'round';
  const body = (pts, r0, r1) => { // a thick line that gets thinner, dark edge first, blotches on top
    for (const [grow, color] of [[0.1, 'rgba(30,18,8,0.85)'], [0, L.body]]) pts.forEach(([x, y], i) => { const [px, py] = pts[max(0, i - 1)]; line(c, px * S, py * S, x * S, y * S, (r0 + (r1 - r0) * (i / (pts.length - 1)) + grow) * S, color); });
    pts.forEach(([x, y], i) => { if (i % 4 !== 2) return; ellipse(c, x * S, y * S, 0.13 * S, 0.1 * S, i); c.fillStyle = L.trim; c.fill(); });
  };
  body(Array.from({ length: 15 }, (_, i) => { const q = i / 14; return [-0.9 - q * 1.35, 0.32 + sin(q * 5 + a.t * (a.walk === null ? 0.7 : 6)) * 0.24 * (0.3 + q)]; }), 0.42, 0.06);
  body(Array.from({ length: 27 }, (_, i) => { const q = 0.6 + (i / 26) * TAU * 1.12; return [-0.22 + cos(q) * 0.72, sin(q) * 0.66]; }), 0.46, 0.46);
  body(Array.from({ length: 9 }, (_, i) => { const q = i / 8; return [-0.5 + q * (1.0 + reach), sin(q * PI) * (0.24 + w) * (1 - max(0, reach))]; }), 0.5, 0.4);
  const x = (0.62 + reach) * S;
  for (const m of [1, -1]) for (const q of [0, 1, 2]) line(c, x - (0.05 + q * 0.16) * S, 0.26 * m * S, x - (0.2 + q * 0.22) * S, (0.44 + q * 0.05) * m * S, 0.09 * S, L.hair); // the lashes
  if (a.swing !== null || (a.t % 3) < 0.4) { line(c, x + 0.5 * S, 0, x + 0.76 * S, 0, 0.05 * S, '#2a1424'); for (const m of [1, -1]) line(c, x + 0.76 * S, 0, x + 0.9 * S, 0.08 * m * S, 0.04 * S, '#2a1424'); }
  poly(c, [x - 0.28 * S, -0.2 * S, x - 0.08 * S, -0.38 * S, x + 0.34 * S, -0.26 * S, x + 0.56 * S, 0, x + 0.34 * S, 0.26 * S, x - 0.08 * S, 0.38 * S, x - 0.28 * S, 0.2 * S]);
  fillStroke(c, shade(L.body, 0.12), undefined, 2);
  poly(c, [x - 0.2 * S, 0, x + 0.02 * S, -0.1 * S, x + 0.28 * S, 0, x + 0.02 * S, 0.1 * S]);
  c.fillStyle = L.trim;
  c.fill();
  for (const m of [1, -1]) {
    glow(c, x + 0.14 * S, 0.25 * m * S, 0.22 * S, L.eyes, 0.8);
    circle(c, x + 0.14 * S, 0.25 * m * S, 0.075 * S);
    fillStroke(c, L.eyes);
  }
  return true;
}

/** Behind and below the body: tails, mist, the cat somebody rides, a barrel. */
export function originalBack(c, S, L, a) {
  const slow = a.walk === null;
  if (L.cardboard && a.rest) { // a box trodden flat, and shells all over it
    for (const [x, y, w, h, turn, color] of [[-0.2, 0.05, 2.5, 2.1, 0.12, L.cardboard], [-0.95, -0.7, 0.9, 0.8, -0.3, shade(L.cardboard, -0.18)], [0.9, 0.62, 0.7, 0.75, 0.42, shade(L.cardboard, 0.08)]]) {
      c.save();
      c.translate(x * S, y * S);
      c.rotate(turn);
      box(c, (-w / 2) * S, (-h / 2) * S, w * S, h * S, 0.06 * S, color);
      c.restore();
    }
    line(c, -1.42 * S, -0.1 * S, 1.02 * S, 0.2 * S, 0.2 * S, '#c2a064');
    for (let i = 0; i < 22; i++) {
      ellipse(c, (-0.9 + ((i * 0.618) % 1) * 2.2) * S, (-0.85 + ((i * 0.414) % 1) * 1.7) * S, 0.06 * S, 0.035 * S, i * 2);
      c.fillStyle = i % 4 ? '#c9c0ae' : '#1b1918';
      c.fill();
    }
  }
  if (L.cat) { // white with rings of night, its head in front of her and its tail curled behind
    const step = a.walk === null ? 0 : sin(a.walk);
    c.beginPath();
    c.moveTo(-1.1 * S, 0);
    c.quadraticCurveTo(-1.95 * S, (0.05 + 0.2 * sin(a.t * 2)) * S, -1.75 * S, -0.7 * S);
    c.strokeStyle = 'rgba(30,24,52,0.9)';
    c.lineWidth = 0.32 * S;
    c.stroke();
    c.strokeStyle = L.cat;
    c.lineWidth = 0.24 * S;
    c.stroke();
    for (const m of [1, -1]) for (const [x, k] of [[0.72, 1], [-0.85, -1]]) {
      ellipse(c, (x + step * k * m * 0.32) * S, 0.62 * m * S, 0.28 * S, 0.18 * S);
      fillStroke(c, L.cat);
    }
    ellipse(c, -0.12 * S, 0, 1.2 * S, 0.62 * S);
    fillStroke(c, L.cat);
    for (const [x, y] of [[-0.95, 0.18], [-0.7, -0.36], [-0.3, 0.46], [0.55, -0.42], [0.66, 0.36]]) { circle(c, x * S, y * S, 0.1 * S); c.lineWidth = 0.06 * S; c.strokeStyle = '#8d92c2'; c.stroke(); }
    box(c, -0.55 * S, -0.6 * S, 0.75 * S, 1.2 * S, 0.18 * S, '#382566');
    circle(c, 1.22 * S, 0, 0.46 * S);
    fillStroke(c, L.cat);
    for (const m of [1, -1]) {
      poly(c, [1.04 * S, 0.3 * m * S, 0.82 * S, 0.66 * m * S, 1.34 * S, 0.44 * m * S]);
      fillStroke(c, L.cat);
      glow(c, 1.46 * S, 0.19 * m * S, 0.2 * S, '#8fe8ff', 0.95);
    }
    ellipse(c, 1.62 * S, 0, 0.09 * S, 0.11 * S);
    c.fillStyle = '#8a5a7a';
    c.fill();
  }
  if (L.mist) for (let i = 0; i < 6; i++) {
    const q = (a.t * 0.5 + i / 6) % 1;
    c.fillStyle = alpha(L.mist, 0.4 * (1 - q));
    circle(c, (-0.2 - q * (slow ? 0.5 : 1.3)) * S, sin(i * 2.4) * 0.5 * S, (0.32 + q * 0.3) * S);
    c.fill();
  }
  if (L.fin) { // the tail of a fish
    const w = sin(a.t * (slow ? 1.5 : 6)) * 0.14;
    poly(c, [-0.3 * S, -0.3 * S, -1.05 * S, (w - 0.08) * S, -1.6 * S, (w - 0.42) * S, -1.42 * S, w * S, -1.6 * S, (w + 0.42) * S, -1.05 * S, (w + 0.08) * S, -0.3 * S, 0.3 * S]);
    fillStroke(c, L.fin);
  }
  if (L.pack) { // rockets sticking out of it
    for (const y of [-0.26, 0, 0.26]) {
      line(c, -0.8 * S, y * S, -1.25 * S, y * 1.5 * S, 0.09 * S, '#56622f');
      poly(c, [-1.16 * S, (y * 1.35 - 0.11) * S, -1.52 * S, y * 1.75 * S, -1.16 * S, (y * 1.35 + 0.11) * S]);
      fillStroke(c, '#56622f');
    }
    box(c, -0.98 * S, -0.4 * S, 0.56 * S, 0.8 * S, 0.16 * S, L.pack);
  }
}

const DIPPER = [[-0.62, 0.44], [-0.5, 0.2], [-0.42, -0.02], [-0.3, -0.24], [-0.02, -0.4], [-0.12, -0.66], [-0.42, -0.5]];

/** On top of the body and the head: hats, crowns, fins, ears. */
export function originalTop(c, S, L, a) {
  if (L.turban) { // a sapper: beard to the front, blocks of charge round his middle, a turban wound on top
    poly(c, [0.3 * S, -0.34 * S, 0.62 * S, -0.3 * S, 1.02 * S, 0, 0.62 * S, 0.3 * S, 0.3 * S, 0.34 * S]);
    fillStroke(c, L.beard);
    for (const q of [1, -1]) for (const x of [-0.18, 0.12]) {
      box(c, x * S, (q * 0.56 - 0.13) * S, 0.24 * S, 0.26 * S, 0.05 * S, '#dc3a2c');
      line(c, (x + 0.12) * S, (q * 0.56 - 0.12) * S, (x + 0.12) * S, (q * 0.56 + 0.12) * S, 0.07 * S, '#f2e2be');
    }
    circle(c, 0.04 * S, 0, 0.47 * S);
    fillStroke(c, L.turban, undefined, 2);
    for (const [x, r] of [[-0.08, 0.36], [0.02, 0.24], [0.08, 0.13]]) { circle(c, x * S, 0, r * S); c.lineWidth = 0.05 * S; c.strokeStyle = shade(L.turban, -0.22); c.stroke(); }
    circle(c, 0.44 * S, 0, 0.09 * S);
    fillStroke(c, '#dc3a2c', '#dca446');
    glow(c, 0, 0, 0.5 * S, '#ff5030', 0.25 + 0.25 * sin(a.t * 6));
  }
  if (L.feathers) for (let i = 0; i < 15; i++) {
    const q = 0.62 + (i / 14) * (TAU - 1.24);
    poly(c, [cos(q - 0.17) * 0.5 * S, sin(q - 0.17) * 0.56 * S, cos(q) * 0.94 * S, sin(q) * 1.02 * S, cos(q + 0.17) * 0.5 * S, sin(q + 0.17) * 0.56 * S]);
    fillStroke(c, i % 2 ? L.feathers : shade(L.feathers, 0.16), 'rgba(0,0,0,0.6)', 1);
  }
  if (L.beak) {
    c.beginPath();
    c.moveTo(0.3 * S, -0.2 * S);
    c.quadraticCurveTo(0.86 * S, -0.16 * S, 1.2 * S, 0.04 * S);
    c.quadraticCurveTo(0.86 * S, 0.17 * S, 0.3 * S, 0.2 * S);
    c.closePath();
    fillStroke(c, L.beak);
    for (const m of [1, -1]) glow(c, 0.5 * S, 0.2 * m * S, 0.2 * S, L.eyes, 1);
  }
  if (L.brim) { // a hat as wide as a table
    circle(c, 0.02 * S, 0, 0.62 * S);
    fillStroke(c, L.brim, undefined, 2);
    circle(c, 0.0, 0, 0.34 * S);
    fillStroke(c, '#d6a548');
    circle(c, 0.0, 0, 0.28 * S);
    fillStroke(c, shade(L.brim, 0.14));
  }
  if (L.stars) for (const [x, y, r] of [[-0.3, 0.46, 0.13], [-0.32, -0.42, 0.11], [0.02, 0.72, 0.12], [0.04, -0.7, 0.12], [-0.42, 0.04, 0.12]]) star(c, x * S, y * S, r * S, L.stars, x * 9);
  if (L.cone) {
    for (const m of [1, -1]) { poly(c, [0.44 * S, 0.12 * m * S, 0.68 * S, 0.16 * m * S, 0.46 * S, 0.24 * m * S]); fillStroke(c, '#fbf2d8'); }
    circle(c, 0.04 * S, 0, 0.36 * S);
    fillStroke(c, shade(L.cone, -0.2), undefined, 2);
    const w = sin(a.t * (a.walk === null ? 1.8 : 7)) * 0.08;
    c.beginPath();
    c.moveTo(0.26 * S, -0.16 * S);
    c.quadraticCurveTo(-0.3 * S, (-0.26 + w) * S, -0.68 * S, (0.3 + w) * S);
    c.quadraticCurveTo(-0.16 * S, (0.26 + w) * S, 0.26 * S, 0.16 * S);
    c.closePath();
    fillStroke(c, L.cone);
    star(c, -0.68 * S, (0.3 + w) * S, 0.15 * S, '#ffd65a', a.t);
  }
  if (L.cloud) { // on one shoulder
    for (const [x, y, r] of [[-0.12, -0.9, 0.26], [0.14, -0.78, 0.24], [-0.32, -0.7, 0.22], [-0.05, -0.62, 0.2]]) { circle(c, x * S, y * S, r * S); fillStroke(c, L.cloud, 'rgba(20,24,40,0.6)', 1.2); }
    if (sin(a.t * 9) * sin(a.t * 3.1) > 0.4) glow(c, -0.05 * S, -0.75 * S, 0.7 * S, '#8fdcff', 0.9);
  }
  if (L.wreath) {
    for (let i = 0; i < 11; i++) { const q = 0.5 + i * 0.53; ellipse(c, (0.08 + cos(q) * 0.36) * S, sin(q) * 0.36 * S, 0.14 * S, 0.06 * S, q + 1.1); fillStroke(c, L.wreath, 'rgba(90,60,10,0.8)', 1); }
  }
  if (L.ermine) {
    circle(c, 0.02 * S, 0, 0.56 * S);
    c.strokeStyle = 'rgba(60,50,60,0.8)';
    c.lineWidth = 0.26 * S;
    c.stroke();
    c.strokeStyle = L.ermine;
    c.lineWidth = 0.2 * S;
    c.stroke();
  }
  if (L.skull) { // a king who is all bone: his braided beard to the front, the glow of his eyes
    poly(c, [0.3 * S, -0.26 * S, 0.62 * S, -0.16 * S, 0.92 * S, 0, 0.62 * S, 0.16 * S, 0.3 * S, 0.26 * S]);
    fillStroke(c, L.beard);
    circle(c, 0.16 * S, 0, 0.36 * S);
    fillStroke(c, L.skull);
    for (const m of [1, -1]) { circle(c, 0.4 * S, 0.14 * m * S, 0.09 * S); c.fillStyle = '#14101c'; c.fill(); glow(c, 0.42 * S, 0.14 * m * S, 0.2 * S, L.eyes, 0.95); }
  }
  if (L.crown) {
    glow(c, 0.12 * S, 0, 0.8 * S, '#9fc4ff', 0.45);
    for (let i = 0; i < 8; i++) {
      const q = i * (TAU / 8) + 0.39;
      poly(c, [(0.08 + cos(q - 0.24) * 0.32) * S, sin(q - 0.24) * 0.32 * S, (0.08 + cos(q) * 0.55) * S, sin(q) * 0.55 * S, (0.08 + cos(q + 0.24) * 0.32) * S, sin(q + 0.24) * 0.32 * S]);
      fillStroke(c, L.crown, '#6a4a10', 1.2);
    }
    circle(c, 0.08 * S, 0, 0.31 * S);
    c.strokeStyle = shade(L.crown, 0.2);
    c.lineWidth = 0.08 * S;
    c.stroke();
  }
  if (L.hammer) { // a head as wide as his shoulders
    c.beginPath();
    c.moveTo(-0.3 * S, 0);
    c.quadraticCurveTo(-0.1 * S, -0.36 * S, 0.1 * S, -0.92 * S);
    c.quadraticCurveTo(0.36 * S, -1.02 * S, 0.44 * S, -0.8 * S);
    c.quadraticCurveTo(0.7 * S, 0, 0.44 * S, 0.8 * S);
    c.quadraticCurveTo(0.36 * S, 1.02 * S, 0.1 * S, 0.92 * S);
    c.quadraticCurveTo(-0.1 * S, 0.36 * S, -0.3 * S, 0);
    c.closePath();
    fillStroke(c, L.hammer, undefined, 2.2);
    for (const m of [1, -1]) { glow(c, 0.36 * S, 0.84 * m * S, 0.28 * S, L.eyes, 0.8); circle(c, 0.36 * S, 0.84 * m * S, 0.1 * S); fillStroke(c, L.eyes); }
    poly(c, [-0.95 * S, -0.03 * S, -0.62 * S, -0.1 * S, -0.02 * S, 0, -0.62 * S, 0.1 * S]);
    fillStroke(c, shade(L.hammer, -0.35)); // the fin
  }
  if (L.tracksuit) { // three stripes over each shoulder, a flat cap with its peak, and seeds while he has the time
    for (const m of [1, -1]) for (const q of [-0.1, 0, 0.1]) line(c, -0.26 * S, (0.74 * m + q) * S, 0.2 * S, (0.74 * m + q) * S, 0.045 * S, L.tracksuit);
    if (a.rest) for (let i = 0; i < 3; i++) {
      const k = (a.t * 0.9 + i / 3) % 1;
      if (k > 0.5) continue;
      ellipse(c, (0.62 + k * 1.5) * S, (i - 1) * k * 0.6 * S, 0.07 * S, 0.04 * S, k * 14);
      c.fillStyle = i === 1 ? '#1b1918' : '#e4dccb';
      c.fill();
    }
    ellipse(c, 0.36 * S, 0, 0.27 * S, 0.33 * S);
    fillStroke(c, shade(L.cap, 0.12));
    ellipse(c, 0.06 * S, 0, 0.4 * S, 0.45 * S);
    fillStroke(c, L.cap);
    for (let i = 0; i < 4; i++) { const q = (i / 4) * Math.PI + 0.4; line(c, (0.04 - cos(q) * 0.36) * S, -sin(q) * 0.4 * S, (0.04 + cos(q) * 0.36) * S, sin(q) * 0.4 * S, 0.028 * S, 'rgba(255,255,255,0.22)'); }
    circle(c, 0.04 * S, 0, 0.08 * S);
    fillStroke(c, L.cap, undefined, 1.5);
  }
  if (L.stellar) { // the Great Bear carries the Great Bear
    for (const m of [1, -1]) { circle(c, -0.06 * S, 0.36 * m * S, 0.15 * S); fillStroke(c, L.skin); circle(c, -0.04 * S, 0.36 * m * S, 0.08 * S); c.fillStyle = L.muzzle; c.fill(); }
    ellipse(c, 0.47 * S, 0, 0.2 * S, 0.17 * S);
    fillStroke(c, L.muzzle);
    ellipse(c, 0.62 * S, 0, 0.07 * S, 0.06 * S);
    c.fillStyle = '#11101c';
    c.fill();
    c.strokeStyle = 'rgba(141,182,255,0.9)';
    c.lineWidth = 0.035 * S;
    c.beginPath();
    DIPPER.forEach(([x, y]) => c.lineTo(x * S, y * S));
    c.lineTo(DIPPER[3][0] * S, DIPPER[3][1] * S);
    c.stroke();
    DIPPER.forEach(([x, y], i) => { glow(c, x * S, y * S, 0.24 * S, L.stellar, 0.8 + 0.2 * sin(a.t * 3 + i)); circle(c, x * S, y * S, 0.05 * S); c.fillStyle = '#fffbe6'; c.fill(); });
  }
  if (L.tiara) moon(c, 0.2 * S, 0, 0.26 * S, 0, L.tiara, '#8a7430');
  if (L.mask) { // long ears, and in front of everything else the mask
    for (const m of [1, -1]) {
      poly(c, [0.14 * S, 0.3 * m * S, -0.16 * S, 0.92 * m * S, -0.14 * S, 0.3 * m * S]);
      fillStroke(c, L.skin);
    }
    mask(c, 0.22 * S, 0, 0.34 * S, a.t);
  }
}

/** The Death Ward: the Witch Doctor's mask on a totem, with arms of twigs. color: of its team. */
export function drawDeathWard(c, a, color) {
  for (let i = 0; i < 14; i++) { const q = i * (TAU / 14); line(c, cos(q) * 8, sin(q) * 8, cos(q) * 23, sin(q) * 23, 3, '#e2bd62'); }
  const w = 0.1 * sin(a.t * 2.4);
  for (const m of [1, -1]) {
    poly(c, [-3, 14 * m, 5, 14 * m, 1, 34 * m, -8, 31 * m]);
    fillStroke(c, color);
    line(c, 0, 8 * m, 6, 36 * m, 7, '#5f4530');
    for (const q of [-0.7, 0, 0.7]) line(c, 6, 36 * m, 6 + cos(q + w) * 15, 36 * m + sin(q + 0.5 * m) * 14, 3.4, '#5f4530');
  }
  mask(c, 0, 0, 17 * (1 + (a.swing !== null ? 0.2 * (1 - a.swing) : 0)), a.t);
}

/** The buried mine. level 2: somebody has stepped on it. */
export function drawMine(c, a, level) {
  ellipse(c, 0, 3, 32, 27);
  fillStroke(c, '#5d452f');
  circle(c, 0, 0, 18);
  fillStroke(c, '#50535e', undefined, 2);
  hazard(c, 0, 0, 16, 5);
  for (let i = 0; i < 5; i++) { const q = i * (TAU / 5); circle(c, cos(q) * 10, sin(q) * 10, 2.6); fillStroke(c, '#dca446', undefined, 1); }
  circle(c, 0, 0, 5);
  fillStroke(c, '#ff4a28', '#5a1008', 1.4);
  if (level > 1) {
    glow(c, 0, 0, 40 + sin(a.t * 44) * 12, '#ffb040', 1);
    glow(c, 0, 0, 64, '#ff3a18', 0.5 + sin(a.t * 44) * 0.4);
  } else glow(c, 0, 0, 20, '#ff4a28', max(0, sin(a.t * 3.4)) ** 6);
}

// --- missiles ----------------------------------------------------------------------------------------------------

export const ORIGINAL_MISSILES = {
  bomb: { c: '#ffb040', r: 6, trail: 1, draw(c, p) { c.rotate(p.age * 9); bomb(c, 0, 0, 10, p.age); } },
  plague: { c: '#b083ff', r: 8, glow: 1, trail: 1 }, spark: { c: '#7fdcff', r: 7, glow: 1, trail: 1 },
  venom: { c: '#a8f040', r: 6, glow: 1, trail: 1 }, toxin: { c: '#8ff03a', r: 10, glow: 1, trail: 2 },
  glaive: { c: '#cfdcff', r: 9, glow: 1, draw: (c, p) => { c.rotate(p.age * 24); moon(c, 0, 0, 17, 0, '#eef3ff', '#5a6694'); } },
  fireball: { c: '#ff8a30', r: 14, glow: 1, trail: 3 },
  flask: {
    c: '#ff9a30', r: 6, trail: 1, glow: 1,
    draw(c, p) {
      c.rotate(p.age * 9);
      line(c, 0, 0, 22, 0, 8, '#ffc46a');
      circle(c, 0, 0, 13);
      fillStroke(c, '#ff8a28', '#6a2a08');
      circle(c, -4, -4, 4);
      c.fillStyle = 'rgba(255,255,255,0.5)';
      c.fill();
      glow(c, 24, 0, 18, '#ffd87a', 1);
    },
  },
  ghostfire: { c: '#9fc8ff', r: 14, glow: 1, trail: 3 }, brine: { c: '#6fd0f0', r: 12, glow: 1, trail: 2 },
  viper: {
    c: '#b4ff3a', r: 10, glow: 1, trail: 2,
    draw(c, p) {
      c.beginPath();
      for (let i = 0; i <= 8; i++) c.lineTo(-i * 7, sin(p.age * 26 - i * 0.9) * i * 1.3);
      c.lineCap = 'round';
      c.lineWidth = 10;
      c.strokeStyle = '#4f9a1e';
      c.stroke();
      c.lineWidth = 6;
      c.strokeStyle = '#b4ff3a';
      c.stroke();
      poly(c, [-8, -11, 12, -9, 26, 0, 12, 9, -8, 11]);
      fillStroke(c, '#c8ff5a', '#2a5a10', 2);
      for (const m of [1, -1]) { circle(c, 7, 6 * m, 2.6); c.fillStyle = '#ff5ab8'; c.fill(); }
    },
  },
  spirit: { c: '#a4ff4a', r: 7, glow: 1, trail: 1 }, wardshot: { c: '#a4ff4a', r: 10, glow: 1, trail: 2 },
  cask: { c: '#ff8ad0', r: 6, glow: 1, trail: 1, draw(c, p) { c.rotate(p.age * 11); cask(c, 13); } },
  twinbreath: {
    c: '#c8dcf0', r: 8, glow: 1, trail: 1,
    draw(c, p) { for (const m of [1, -1]) { const q = p.age * 14; glow(c, cos(q) * 6 * m, sin(q) * 6 * m, 22, m > 0 ? '#ff8a30' : '#8fe0ff', 1); } },
  },
  liquidfire: { c: '#ff8420', r: 14, glow: 1, trail: 3 },
};

// --- what runs along a line: called while it moves, n sixtieths of a second at a time -------------------------------------------------

/** Both waves of Dual Breath get wider on their way. */
const breath = (e, l, n, colors, r, v) => {
  const [c, s] = [cos(l.a), sin(l.a)];
  const w = l.width + (l.widen - l.width) * (l.d / l.range);
  for (let i = Math.round(6 * n + random()); i > 0; i--) {
    const o = rnd(-0.5, 0.5);
    const d = l.d - 110 * o * o;
    const u = rnd(...v);
    e.part(l.x + c * d - s * o * w, l.y + s * d + c * o * w, { vx: c * u, vy: s * u, c: colors[Math.floor(random() * colors.length)], r: rnd(...r), life: rnd(0.3, 0.65) });
  }
};
export const ORIGINAL_LINES = {
  icebreath: (e, l, n) => breath(e, l, n, ['#bfeaff', '#8fd8ff', '#ffffff'], [7, 18], [140, 420]),
  firebreath: (e, l, n) => breath(e, l, n, ['#ff6a20', '#ff9a30', '#ffe070'], [10, 24], [60, 280]),
};

// --- areas that stay ------------------------------------------------------------------------------------------------

export const ORIGINAL_ZONES = {
  charge(c, z, { left, age, now, n, fx }) {
    const k = min(1, age / (age + max(0.001, left)));
    const fall = min(1, age / 0.24);
    const beat = 0.5 + 0.5 * sin(TAU * (2 * age + 2.4 * age * age)); // faster and faster
    c.fillStyle = `rgba(255,${120 - k * 70 | 0},30,${0.12 + k * 0.16})`;
    circle(c, z.x, z.y, z.radius);
    c.fill();
    c.strokeStyle = 'rgba(255,140,50,0.9)';
    c.lineWidth = 5;
    c.stroke();
    circle(c, z.x, z.y, z.radius * k);
    c.stroke();
    c.save();
    c.translate(z.x + sin(now * (30 + k * 40)) * k * 4, z.y - 260 * (1 - fall) ** 2);
    const s = 1.2 + k * k * 0.2 + beat * 0.05 * k;
    c.scale(s, s);
    for (let i = 0; i < 18; i++) { const q = (i + Math.floor(i / 3) * 0.9) * 0.27; circle(c, cos(q) * 45, sin(q) * 45, 7); fillStroke(c, i % 3 === 1 ? '#f2e2be' : '#dc3a2c'); }
    circle(c, 0, 0, 38);
    fillStroke(c, '#9a683c', undefined, 3);
    for (let i = 0; i < 6; i++) line(c, cos(i * 0.524) * 30, sin(i * 0.524) * 30, -cos(i * 0.524) * 30, -sin(i * 0.524) * 30, 2, 'rgba(51,34,42,0.7)');
    hazard(c, 0, 0, 33, 7);
    circle(c, 0, 0, 9);
    fillStroke(c, '#ff4a28', '#5a1008', 2);
    glow(c, 0, 0, 40 + 60 * beat, '#ff5a28', 0.4 + 0.6 * beat);
    c.restore();
    if (fall >= 1 && random() < (0.3 + k * 0.7) * n) fx.part(z.x + rnd(-6, 6), z.y + rnd(-6, 6), { vy: -rnd(60, 220), vx: rnd(-120, 120), c: random() < 0.6 ? '#ffb040' : '#8a8278', add: random() < 0.6, r: rnd(3, 7), life: 0.6, drag: 0.8 });
  },
  smoke(c, z, { left, age, now }) { // the cloud Riki leaves behind
    const a = min(1, age * 5 + 0.2) * min(1, left * 2);
    c.fillStyle = `rgba(104,116,22,${0.34 * a})`;
    circle(c, z.x, z.y, z.radius);
    c.fill();
    c.strokeStyle = `rgba(206,226,70,${0.6 * a})`;
    c.lineWidth = 4;
    c.stroke();
    for (let i = 0; i < 13; i++) {
      const q = now * (0.2 + (i % 3) * 0.12) * (i % 2 ? 1 : -1) + i * 2.4;
      const d = z.radius * (0.15 + ((i * 0.37) % 0.62));
      c.fillStyle = `rgba(${96 + (i % 3) * 22},${92 + (i % 2) * 24},${18 + (i % 3) * 6},${0.38 * a})`;
      circle(c, z.x + cos(q) * d, z.y + sin(q) * d, z.radius * 0.26 + sin(now * 1.7 + i) * 12);
      c.fill();
    }
    c.lineCap = 'round';
    for (let i = 0; i < 6; i++) { // the smell goes up
      const d = z.radius * (0.2 + ((i * 0.41) % 0.6));
      const k = (now * 0.55 + i * 0.31) % 1;
      const [x, y] = [z.x + cos(i * 2.4) * d, z.y + sin(i * 2.4) * d - k * 50];
      c.beginPath();
      for (let n = 0; n <= 8; n++) c.lineTo(x + sin(n * 1.5 - now * 5 + i) * 7, y - n * 6);
      c.strokeStyle = `rgba(222,240,96,${a * sin(k * PI) * 0.85})`;
      c.lineWidth = 4;
      c.stroke();
    }
    c.fillStyle = `rgba(14,12,8,${a})`; // and the flies have noticed
    for (let i = 0; i < 6; i++) { circle(c, z.x + sin(now * (3.1 + i * 0.4) + i) * z.radius * 0.6, z.y + cos(now * (2.3 + i * 0.5) + i * 2) * z.radius * 0.6, 3.5); c.fill(); }
  },
  venom(c, z, { left, age, now }) {
    const up = min(1, left * 2);
    c.fillStyle = `rgba(80,140,20,${0.22 * up})`;
    circle(c, z.x, z.y, z.radius);
    c.fill();
    c.strokeStyle = `rgba(180,240,70,${0.6 * up})`;
    c.lineWidth = 4;
    c.stroke();
    for (let i = 0; i < 11; i++) {
      const q = i * 2.39996 + z.id;
      const d = sqrt((i + 0.4) / 11) * z.radius * 0.82;
      const g = out3(min(1, max(0, (age - d / 1500) / 0.3))) * up;
      if (g < 0.02) continue;
      const [x, y] = [z.x + cos(q) * d, z.y + sin(q) * d];
      const r = (44 + ((i * 17) % 23)) * g;
      ellipse(c, x, y, r, r * 0.8, i);
      c.fillStyle = 'rgba(70,120,14,0.75)';
      c.fill();
      ellipse(c, x, y, r * 0.66, r * 0.5, i + 0.6);
      c.fillStyle = 'rgba(180,240,50,0.6)';
      c.fill();
      const b = (now * (0.7 + (i % 3) * 0.2) + i * 0.37) % 1; // a bubble grows and bursts
      circle(c, x + sin(i * 5) * r * 0.4, y + cos(i * 3) * r * 0.3, (3 + 10 * b) * g);
      c.strokeStyle = `rgba(230,255,150,${(1 - b ** 4) * up})`;
      c.lineWidth = 2;
      c.stroke();
    }
  },
  icepath(c, z, { left, age, now, fx }) {
    const up = min(1, left / 0.45);
    if (up < 1 && !z.broken) { // it breaks
      z.broken = 1;
      const at = (q) => [z.x + (z.x2 - z.x) * q, z.y + (z.y2 - z.y) * q];
      for (let q = 0.05; q < 1; q += 0.1) fx.burst(...at(q), 5, 260, { c: q % 0.2 < 0.1 ? '#cfeeff' : '#8fcff2', add: false, r: 6 });
      play(fx, 'icebreak', ...at(0.5));
    }
    along(c, z, min(1, age / 0.2), (l) => {
      strip(c, l, z.radius, `rgba(150,215,255,${0.42 * up})`, `rgba(225,248,255,${0.8 * up})`);
      for (let i = 0; i * 44 < l; i++) for (const m of [1, -1]) { // crystals along both sides, all leaning outwards
        const h = (30 + hash2(i, z.id, 1 + m) * 26) * up;
        const [x, y] = [i * 44 + hash2(i, z.id, 4 + m) * 26, m * (z.radius - 26 + hash2(i, z.id, 7 + m) * 14)];
        poly(c, [x - 11, y, x - 3, y + m * h * 0.75, x + 8, y + m * h * 0.5, x + 12, y - m * 5]);
        fillStroke(c, i % 2 ? '#bfeaff' : '#e8faff', 'rgba(50,110,160,0.85)', 2);
      }
      for (let i = 0; i < 5; i++) { const q = (now * 0.35 + i * 0.2) % 1; glow(c, ((i * 0.618) % 1) * l, sin(i * 9) * z.radius * 0.6, 30 * sin(q * PI), '#ffffff', 0.7 * up); }
    });
  },
  macropyre(c, z, { left, age, now, n, fx }) {
    const up = min(1, left / 0.8);
    along(c, z, out3(min(1, age / 0.5)), (l, a) => {
      strip(c, l, z.radius, `rgba(120,30,8,${0.5 * up})`, `rgba(255,150,50,${0.85 * up})`);
      for (let i = 0; i * 52 < l + z.radius; i++) for (const m of [-1, -0.5, 0, 0.5, 1]) {
        const x = i * 52 - z.radius * 0.5 + hash2(i, z.id, 3 + m * 2) * 30;
        const out = max(0, -x, x - l);
        const y = m * sqrt(max(0, z.radius ** 2 - out ** 2)) * 0.92 + (hash2(i, z.id, 9 + m * 2) - 0.5) * 26;
        const r = (Math.abs(m) === 1 ? 40 : 29) * (0.8 + 0.25 * sin(now * (5 + hash2(i, z.id, 5) * 5) + i * 2 + m * 3)) * up;
        glow(c, x, y, r * 2.2, '#ff7a20', 0.75);
        tongue(c, x, y, r, -a, 0.3 * sin(now * 4 + i + m * 5));
      }
    });
    if (random() < 0.7 * n) { const q = random(); const [ox, oy] = spot(z.radius * 0.8); fx.part(z.x + (z.x2 - z.x) * q + ox, z.y + (z.y2 - z.y) * q + oy, { vy: -rnd(60, 150), c: random() < 0.4 ? '#ffe08a' : '#ff8a30', r: rnd(4, 9), life: rnd(0.5, 0.9), drag: 0.6 }); }
  },
};
/** Draws along a zone that is a line, as if it ran along +x from its beginning. grown: how much of it there is already. */
function along(c, z, grown, draw) {
  c.save();
  c.translate(z.x, z.y);
  c.rotate(atan2(z.y2 - z.y, z.x2 - z.x));
  draw(Math.hypot(z.x2 - z.x, z.y2 - z.y) * grown, atan2(z.y2 - z.y, z.x2 - z.x));
  c.restore();
}
/** A flame that burns upwards, with a brighter one inside. turn: brings it upright again where everything is turned. */
function tongue(c, x, y, r, turn, sway) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  for (const [q, color] of [[1, 'rgba(255,120,30,0.85)'], [0.55, 'rgba(255,222,120,0.9)']]) {
    c.beginPath();
    c.moveTo(0, r * 0.45);
    c.quadraticCurveTo(-r * 0.75 * q, r * 0.3, -r * 0.36 * q, -r * 0.3 * q);
    c.quadraticCurveTo(-r * 0.1 * q, -r * 0.7 * q, r * sway * q, -r * 1.5 * q);
    c.quadraticCurveTo(r * 0.3 * q, -r * 0.6 * q, r * 0.42 * q, -r * 0.2 * q);
    c.quadraticCurveTo(r * 0.7 * q, r * 0.35, 0, r * 0.45);
    c.fillStyle = color;
    c.fill();
  }
  c.restore();
}
/** A band with round ends. */
function strip(c, l, r, fill, edge) {
  c.beginPath();
  c.roundRect(-r, -r, l + 2 * r, 2 * r, r);
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = edge;
  c.lineWidth = 5;
  c.stroke();
}

// --- what belongs to a unit --------------------------------------------------------------------------------------------

const dashed = (c, r, color, now) => {
  c.strokeStyle = color;
  c.lineWidth = 4;
  c.setLineDash([26, 18]);
  c.lineDashOffset = -now * 30;
  circle(c, 0, 0, r);
  c.stroke();
  c.setLineDash([]);
};
const now_and_then = (fx, e, chance, o, s = 40) => { if (random() < chance) fx.part(e.px + rnd(-s, s) * 0.5, e.py + rnd(-s, s) * 0.5, { vy: -50, life: 0.7, drag: 0.5, ...o() }); };

/** Below the body, by hero or by the effect it is under. Everything is drawn around the unit. */
export const ORIGINAL_UNDER = {
  death_ward: (c, e, now) => { dashed(c, e.reach ?? 625, 'rgba(164,255,74,0.5)', now); glow(c, 0, 0, 90 + sin(now * 7) * 6, '#a4ff4a', 0.5); },
  voodoo_restoration: (c, e, now) => { dashed(c, 650, 'rgba(90,230,130,0.35)', now); glow(c, 0, 0, 74, '#5ae67a', 0.45); },
  'voodoo_restoration:heal': (c, e, now) => { glow(c, 0, 0, 66, '#5ae67a', 0.5 + 0.12 * sin(now * 5 + e.id)); circle(c, 0, 0, 40); c.strokeStyle = 'rgba(120,250,150,0.6)'; c.lineWidth = 3; c.stroke(); },
  mycel: (c, e, now) => { if (e.hasBuff('slow_decay:own')) dashed(c, 700, 'rgba(170,120,240,0.26)', now); },
  dormancy(c, e, now) {
    dashed(c, 600, 'rgba(90,230,200,0.4)', -now);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { // lost souls circle around him
      const q = now * 2.1 + i * (PI / 2) - j * 0.14;
      circle(c, cos(q) * 54, sin(q) * 54, 11 * (1 - j / 7));
      c.fillStyle = `rgba(130,255,225,${0.5 * (1 - j / 7)})`;
      c.fill();
    }
    glow(c, 0, 0, 110, '#6affe0', 0.5);
  },
  frenzy: (c, e, now) => glow(c, 0, 0, 86 + sin(now * 14) * 9, '#ff4a2a', 0.65),
  barnacled_shell: (c) => glow(c, 0, 0, 105, '#7fe0d0', 0.6),
  too_angry: (c, e, now) => glow(c, 0, 0, 120 + sin(now * 9) * 12, '#ff3a1a', 0.85),
  curtain_call(c, e, now) {
    dashed(c, 675, 'rgba(150,190,255,0.6)', now);
    glow(c, 0, 0, 120, '#bcd4ff', 0.6);
  },
  sticky_stew(c) {
    for (let i = 0; i < 7; i++) {
      const q = i * 0.9;
      circle(c, cos(q) * 30, sin(q) * 26, 15 + (i % 3) * 4);
      c.fillStyle = 'rgba(222,190,40,0.8)';
      c.fill();
    }
  },
};
/** Above the body. */
export const ORIGINAL_OVER = {
  witch_doctor(c, e, now, fx) {
    if (!e.has(F.CHANNEL)) return;
    for (let i = 0; i < 6; i++) { const q = now * 2.6 + i * (TAU / 6); glow(c, cos(q) * 44, sin(q) * 34, 17, '#a4ff4a', 0.8); }
    now_and_then(fx, e, 0.15, () => ({ c: '#c8ff7a', r: rnd(4, 7) }));
  },
  jakiro: (c, e, now, fx) => { if (random() < 0.12) { const m = random() < 0.5 ? 1 : -1; fx.part(e.px + cos(e.angle) * 58 - sin(e.angle) * 15 * m, e.py + sin(e.angle) * 58 + cos(e.angle) * 15 * m, { vy: -30, c: m > 0 ? '#ff9a40' : '#cfeeff', r: rnd(4, 7), life: 0.7, drag: 0.5 }); } },
  'voodoo_restoration:heal': (c, e, now, fx) => now_and_then(fx, e, 0.2, () => ({ c: '#8affa4', r: rnd(5, 9) })),
  /** One pin for every time the curse will still strike. */
  maledict(c, e, now, fx, b) {
    for (let i = 0; i < b.stacks; i++) { const q = now * 1.1 + (i * TAU) / 3; pin(c, cos(q) * 26, sin(q) * 26 - 8, q, 22); }
    now_and_then(fx, e, 0.08, () => ({ c: '#b45aff', r: rnd(5, 9) }));
  },
  paralyzing_cask: (c, e, now, fx) => now_and_then(fx, e, 0.25, () => ({ vy: 30, c: random() < 0.5 ? '#ffd070' : '#ff8ac0', r: rnd(4, 8), add: false })),
  ice_path(c) {
    poly(c, [-34, -16, -16, -36, 14, -34, 36, -12, 32, 22, 6, 36, -26, 28]);
    fillStroke(c, 'rgba(165,225,255,0.5)', 'rgba(235,250,255,0.9)', 2.5);
  },
  'dual_breath:ice': (c, e, now, fx) => now_and_then(fx, e, 0.12, () => ({ vy: 20, c: '#cfeeff', r: rnd(3, 6) })),
  dual_breath: (c, e, now, fx) => burning(c, e, fx, 0.15),
  liquid_fire: (c, e, now, fx) => burning(c, e, fx, 0.22),
  macropyre: (c, e, now, fx) => burning(c, e, fx, 0.35),
  'hot_wax:burn': (c, e, now, fx) => { glow(c, 0, 0, 46, '#7fb0ff', 0.5); now_and_then(fx, e, 0.25, () => ({ c: random() < 0.3 ? '#ff5a8a' : '#9fc8ff', r: rnd(5, 10) })); },
  treacle: (c, e, now, fx) => now_and_then(fx, e, 0.18, () => ({ c: random() < 0.5 ? '#ff8a20' : '#a85a10', add: random() < 0.5, r: rnd(4, 8) })),
  poison_darts: (c, e, now, fx, b) => now_and_then(fx, e, 0.04 * b.stacks, () => ({ c: '#a8f040', r: rnd(3, 6) })),
  deep_thorn(c, e, now, fx) {
    c.beginPath();
    for (let i = 0; i <= 16; i++) { const q = now * 2.6 - i * 0.34; const r = 30 - i * 1.1; c.lineTo(cos(q) * r, sin(q) * r); }
    c.lineCap = 'round';
    c.lineWidth = 8;
    c.strokeStyle = '#3f7a14';
    c.stroke();
    c.lineWidth = 5;
    c.strokeStyle = '#b4ff3a';
    c.stroke();
    now_and_then(fx, e, 0.3, () => ({ c: random() < 0.3 ? '#ff5ab8' : '#a8f040', r: rnd(3, 6) }));
  },
  too_angry: (c, e, now, fx) => { if (random() < 0.3) for (const m of [1, -1]) fx.part(e.px - sin(e.angle) * 14 * m, e.py + cos(e.angle) * 14 * m, { vx: -sin(e.angle) * 130 * m, vy: cos(e.angle) * 130 * m - 30, c: random() < 0.4 ? '#ffd87a' : '#ff5a2a', r: 6, life: 0.5 }); },
  pep_pie: (c, e, now, fx) => now_and_then(fx, e, 0.06, () => ({ c: random() < 0.5 ? '#ff5a2a' : '#ffe08a', r: rnd(4, 7) })),
  brine_jet: (c, e, now, fx) => now_and_then(fx, e, 0.15, () => ({ vy: 50, c: '#8fd8f0', r: rnd(2, 5) })),
  curtain_call(c, e, now) { for (let i = 0; i < 4; i++) { const q = now * 3.4 + i * (PI / 2); moon(c, cos(q) * 58, sin(q) * 44 - 10, 14, now * 16 + i, '#eef3ff', '#5a6694'); } },
};

// --- one entry per effect of the server ----------------------------------------------------------------------------------

/** Flames on a body, or all over a building. */
function burning(c, e, fx, chance) {
  glow(c, 0, 0, e.radius + 28, '#ff8a30', 0.4);
  now_and_then(fx, e, chance * (e.isBuilding ? 2 : 1), () => ({ c: random() < 0.35 ? '#ffe08a' : '#ff7a20', r: rnd(6, 11) * (e.isBuilding ? 1.8 : 1) }), e.radius * 1.5);
}
const cloud = (e, x, y, n, r, c, v = 90) => { for (let i = 0; i < n; i++) { const [px, py] = spot(r); e.part(x + px, y + py, { vx: px * (v / r) * 1.6, vy: py * (v / r) * 1.6 - 20, c, add: false, r: rnd(12, 26), life: rnd(0.6, 1.2), grow: 16 }); } };
const splat = (e, x, y, r, c, dur, edge) => {
  const blobs = Array.from({ length: 13 }, (_, i) => [i * 0.483, rnd(0.55, 1), rnd(0.2, 0.36)]);
  e.anim(dur, (g, k) => {
    g.globalAlpha = min(1, (1 - k) * 3) * 0.85;
    g.fillStyle = c;
    circle(g, x, y, r * 0.66);
    g.fill();
    for (const [a, d, q] of blobs) { circle(g, x + cos(a) * r * 0.62 * d, y + sin(a) * r * 0.62 * d, r * q); g.fill(); }
    g.globalAlpha = 1;
    if (!edge) return;
    g.strokeStyle = alpha(edge, 0.6 * min(1, (1 - k) * 3));
    g.lineWidth = 4;
    circle(g, x, y, r);
    g.stroke();
  }, { ground: true });
};
const strike = (e, x, y, id, big) => {
  const from = [x + rnd(-120, 120), y - 620];
  e.anim(0.4, (c, k, now) => {
    const u = e.unit(id);
    const [px, py] = u ? [u.px, u.py] : [x, y];
    c.globalAlpha = 1 - k * k;
    bolt(c, ...from, px, py, '#7fdcff', (big ? 10 : 6) * (1 - k) + 1, Math.floor(now * 30));
    if (big) bolt(c, from[0] + 60, from[1], px, py, '#7fdcff', 4 * (1 - k) + 1, Math.floor(now * 30) + 3);
    c.globalAlpha = 1;
    glow(c, px, py, (big ? 230 : 140) * (1 - k * 0.4), '#a8e8ff', 1 - k);
  });
  e.burst(x, y, big ? 34 : 20, 330, { c: '#a8e8ff', r: 6 });
  e.ring(x, y, big ? 190 : 120, '#8fdcff', 0.4, 8);
};

export const ORIGINAL_FX = {
  leap(e, x, y, p) {
    cloud(e, x, y, 7, 30, '#b8a888');
    setTimeout(() => { cloud(e, p.x, p.y, 9, 36, '#b8a888', 140); e.ring(p.x, p.y, 90, '#e8d8b0', 0.35, 7); }, p.d * 1000);
    play(e, 'leap', x, y);
  },
  bury(e, x, y) { e.burst(x, y, 14, 130, { c: '#7a5d40', add: false, r: 6 }); play(e, 'dig', x, y); },
  fuse(e, x, y, p) {
    e.anim(p.d, (c, k) => {
      c.fillStyle = `rgba(255,90,30,${0.12 + 0.2 * k})`;
      circle(c, x, y, p.r);
      c.fill();
      c.strokeStyle = 'rgba(255,120,40,0.9)';
      c.lineWidth = 5;
      c.stroke();
      circle(c, x, y, p.r * k);
      c.stroke();
    }, { ground: true });
    play(e, 'fuse', x, y);
  },
  mineblast(e, x, y, p) {
    const big = p.big ?? 0;
    e.ring(x, y, p.r, '#ff8a30', 0.5, 18);
    e.anim(0.35, (c, k) => { glow(c, x, y, p.r * (0.9 + k * 0.4), '#ffb050', 1 - k); glow(c, x, y, p.r * 0.5, '#fff0b0', 1 - k); });
    e.anim(2.4, (c, k) => { c.fillStyle = `rgba(20,12,8,${0.45 * (1 - k)})`; circle(c, x, y, p.r * 0.5); c.fill(); }, { ground: true });
    e.burst(x, y, big === 2 ? 60 : 34, p.r * 2, { c: '#ff8a30', r: 12 });
    e.burst(x, y, 16, p.r * 1.6, { c: '#ffe08a', r: 7 });
    e.burst(x, y, 14, p.r * 1.7, { c: '#8a8e9a', add: false, r: 5 });
    cloud(e, x, y, big === 2 ? 18 : 10, p.r * 0.5, big === 1 ? '#c8c0b8' : '#4a4038', 160);
    e.g.shake(big === 2 ? 14 : 7);
    play(e, big === 2 ? 'bigblast' : 'mineblast', x, y);
  },
  lob(e, x, y, p) {
    const smoke = p.k === 'smoke'; // no bomb at all: a cloud that rolls over from Riki
    const c0 = smoke ? '#9aa81e' : '#e8d23a';
    e.anim(p.d, (c, k, now) => {
      const h = sin(k * PI) * (smoke ? 0 : 190);
      const [px, py] = [x + (p.x - x) * k, y + (p.y - y) * k];
      ellipse(c, px, py, 16, 11);
      c.fillStyle = 'rgba(6,8,10,0.3)';
      c.fill();
      if (smoke) {
        for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(${110 + i * 8},${118 - i * 6},24,0.6)`; circle(c, x + (px - x) * (1 - i * 0.18) + cos(i * 2.4) * 10, y + (py - y) * (1 - i * 0.18) + sin(i * 2.4) * 10, 22 - i * 3); c.fill(); }
      } else {
        c.save();
        c.translate(px, py - h);
        c.rotate(now * 7);
        bomb(c, 0, 0, 16, now);
        c.fillStyle = c0;
        for (let i = 0; i < 6; i++) { circle(c, cos(i * 1.05) * 12, sin(i * 1.05) * 12, 5 + (i % 3)); c.fill(); }
        c.restore();
      }
      glow(c, px, py - h, 40, c0, 0.6);
    });
  },
  glue(e, x, y, p) {
    splat(e, x, y, p.r, '#b89a1c', p.d + 0.6, '#ffe45a');
    splat(e, x, y, p.r * 0.62, '#ecd446', p.d + 0.6);
    e.burst(x, y, 30, p.r * 1.6, { c: '#ecd446', add: false, r: 8 });
    play(e, 'splat', x, y);
  },
  blastoff(e, x, y, p) {
    cloud(e, x, y, 14, 60, '#8a8278', 190);
    e.burst(x, y, 24, 320, { c: '#ffb040', r: 8 });
    e.ring(x, y, 120, '#ff9a40', 0.35, 10);
    e.anim(0.6, (c, k) => { const u = e.unit(p.u); if (u?.hop) { glow(c, u.px, u.py + 10, 90, '#ff8a30', 1 - k); e.part(u.px, u.py, { c: '#ffb040', r: 9, life: 0.4, drag: 1 }); } });
    play(e, 'blastoff', x, y);
  },
  pulse(e, x, y, p) {
    e.ring(x, y, p.r, '#b083ff', 0.7, 20);
    e.ring(x, y, p.r * 0.92, '#6affe0', 0.8, 8);
    for (let i = 0; i < 50; i++) { const a = random() * TAU; const v = p.r * rnd(1.4, 2.8); e.part(x, y, { vx: cos(a) * v, vy: sin(a) * v, c: random() < 0.5 ? '#b083ff' : '#7fffe0', r: rnd(4, 9), life: rnd(0.6, 1.1) }); }
    e.anim(1, (c, k) => {
      for (let i = 0; i < 12; i++) {
        const a = i * 0.524 + 0.2;
        const d = p.r * (0.65 + (i % 3) * 0.13) * out3(min(1, k * 1.7));
        c.save();
        c.translate(x + cos(a) * d, y + sin(a) * d);
        c.rotate(a + sin(k * 7 + i) * 0.7);
        c.globalAlpha = min(1, (1 - k) * 3);
        ellipse(c, 0, 0, 15, 5);
        fillStroke(c, '#3a3352');
        c.restore();
      }
    });
    play(e, 'pulse', x, y);
  },
  shroud(e, x, y) { e.ring(x, y, 200, '#6affe0', 0.6, 12); e.burst(x, y, 22, 170, { c: '#6affe0', r: 6, life: 1 }); play(e, 'shroud', x, y); },
  reaper(e, x, y, p) {
    e.anim(p.d, (c, k) => {
      const u = e.unit(p.u);
      if (!u) return;
      const g = out3(min(1, k * 3));
      for (let i = 0; i < 6; i++) { // chains of shadow
        const a = i * 1.047 + p.u + k * 1.4;
        c.beginPath();
        for (let j = 0; j <= 7; j++) { const q = (j / 7) * g; const r = 62 * (1 - q * 0.72); c.lineTo(u.px + cos(a + q * 3) * r, u.py + sin(a + q * 3) * r); }
        c.lineCap = 'round';
        c.strokeStyle = 'rgba(176,108,255,0.7)';
        c.lineWidth = 6;
        c.stroke();
      }
      glow(c, u.px, u.py, 60 + k * 90, '#b04aff', 0.3 + k * 0.5);
      bigScythe(c, u.px, u.py, -0.75 - 0.35 * max(0, (k - 0.86) / 0.14), g);
    }, { over: true });
    play(e, 'reaper', x, y);
  },
  reap(e, x, y) {
    e.anim(0.45, (c, k) => {
      const q = min(1, k / 0.35);
      c.globalAlpha = min(1, (1 - k) * 2);
      bigScythe(c, x, y, -1.1 + 1.9 * q, 1);
      c.strokeStyle = 'rgba(225,185,255,0.8)';
      c.lineWidth = 26 * (1 - k);
      c.beginPath();
      c.arc(x + 58, y + 30, 150, PI * 1.05 - 0.6, PI * 1.05 - 0.6 + 1.9 * q - 1e-3, false);
      c.stroke();
      c.globalAlpha = 1;
    }, { over: true });
    setTimeout(() => { e.ring(x, y, 220, '#c84aff', 0.6, 16); e.burst(x, y, 34, 300, { c: '#c86aff', r: 9 }); e.g.shake(6); }, 130);
    play(e, 'reap', x, y);
  },
  firehit(e, x, y, p) {
    e.anim(0.3, (c, k) => { glow(c, x, y, 150 * (0.7 + k * 0.5), '#ff9a40', 1 - k); glow(c, x, y, 70, '#fff0b0', 1 - k); });
    e.burst(x, y, 34, 300, { c: '#ff8a30', r: 11 });
    e.burst(x, y, 14, 340, { c: '#ffd65a', r: 7, life: 0.8 });
    e.ring(x, y, p.r * 1.2, '#ffb040', 0.4, 12);
    e.g.shake(4);
    play(e, 'firehit', x, y);
  },
  ignite(e, x, y, p) {
    splat(e, x, y, p.r, '#3a1a08', 2.4, '#ffb040');
    splat(e, x, y, p.r * 0.75, '#f07a1c', 1.8);
    e.burst(x, y, 34, p.r * 1.8, { c: '#ff9a30', r: 10 });
    e.burst(x, y, 10, p.r, { c: '#ffc46a', add: false, r: 5 });
    e.ring(x, y, p.r, '#ffb050', 0.4, 10);
    play(e, 'ignite', x, y);
  },
  bloodlust(e, x, y, p) {
    const a = e.unit(p.a);
    const from = a ? [a.px, a.py] : [x, y];
    e.anim(0.3, (c, k) => {
      const u = e.unit(p.u);
      if (!u) return;
      const at = (q) => [from[0] + (u.px - from[0]) * q, from[1] + (u.py - from[1]) * q - sin(q * PI) * 70 - 20];
      for (let i = 5; i >= 0; i--) glow(c, ...at(max(0, k - i * 0.05)), 30 - i * 4, '#ff5a2a', 1 - i * 0.15);
      glow(c, ...at(k), 13, '#fff0c0', 1);
    });
    setTimeout(() => { const u = e.unit(p.u); if (!u) return; e.ring(u.px, u.py, 100, '#ff6a3a', 0.45, 10); e.burst(u.px, u.py, 18, 190, { c: '#ff6a2a', r: 7 }); e.burst(u.px, u.py, 8, 170, { c: '#ffd87a', r: 6 }); play(e, 'bloodlust', u.px, u.py); }, 300);
  },
  lucky(e, x, y, p) {
    e.anim(1.3, (c, k) => {
      const u = e.unit(p.u);
      if (!u) return;
      const q = min(1, k * 1.6);
      for (let i = 0; i < p.n; i++) {
        c.save();
        c.translate(u.px + (i - (p.n - 1) / 2) * 34, u.py - 74 - 46 * Math.abs(sin(q * TAU)) * (1 - q));
        c.rotate((1 - q) * 9 + 0.2);
        c.globalAlpha = min(1, (1 - k) * 5);
        box(c, -13, -13, 26, 26, 5, '#f8f0dc');
        c.fillStyle = '#7a2a8c';
        for (const [a, b] of [[-6, -6], [6, 6], [0, 0], [6, -6], [-6, 6]]) { circle(c, a, b, 2.6); c.fill(); }
        c.restore();
      }
    }, { over: true });
    const u = e.unit(p.u);
    if (u) e.text(u.px, u.py, `x${p.n}`, ['', '', '#ffd24a', '#ff9a3a', '#ff5ad0'][p.n] ?? '#ffd24a', 30 + p.n * 4, { life: 1.4, pop: 1 });
    e.ring(x, y, 140, '#ffd24a', 0.6);
    play(e, 'dice', x, y);
  },
  spark(e, x, y, p) {
    e.anim(0.34, (c, k, now) => {
      const [a, b] = [e.unit(p.a), e.unit(p.b)];
      const [x1, y1] = b ? [b.px, b.py] : [x, y];
      c.globalAlpha = 1 - k;
      if (a) bolt(c, a.px, a.py, x1, y1, '#7fdcff', 5 * (1 - k) + 1, Math.floor(now * 30) + p.b);
      c.globalAlpha = 1;
      glow(c, x1, y1, 90, '#8fdcff', 1 - k);
    });
    play(e, 'spark', x, y);
  },
  needle(e, x, y, p) { strike(e, x, y, p.u, p.big); e.g.shake(p.big ? 7 : 3); play(e, p.big ? 'thunder' : 'needle', x, y); },
  static(e, x, y, p) { e.anim(0.28, (c, k, now) => { const u = e.unit(p.u); if (!u) return; c.globalAlpha = 1 - k; const a = Math.floor(now * 14) * 2.4; bolt(c, u.px + cos(a) * 30, u.py + sin(a) * 30, u.px - cos(a) * 30, u.py - sin(a) * 30, '#7fdcff', 2, Math.floor(now * 30)); c.globalAlpha = 1; }); },
  skycall(e, x, y) {
    e.anim(0.6, (c, k, now) => { c.globalAlpha = 1 - k; for (const o of [0, 140, -140]) bolt(c, x, y - 40, x + o, y - 640, '#7fdcff', 9 * (1 - k) + 1, Math.floor(now * 30) + o); c.globalAlpha = 1; glow(c, x, y - 30, 260, '#a8e8ff', 1 - k); });
    e.ring(x, y, 320, '#8fdcff', 0.7, 14);
    e.g.shake(6);
    play(e, 'skycall', x, y);
  },
  ghosthit(e, x, y) {
    e.anim(0.3, (c, k) => { glow(c, x, y, 130 * (0.7 + k * 0.5), '#9fc8ff', 1 - k); glow(c, x, y, 60, '#ffffff', 1 - k); });
    e.burst(x, y, 26, 280, { c: '#9fc8ff', r: 10 });
    e.burst(x, y, 12, 240, { c: '#ff5a8a', r: 8 });
    e.ring(x, y, 120, '#9fc8ff', 0.4, 10);
    play(e, 'ghosthit', x, y);
  },
  flare(e, x, y, p) {
    const u = e.unit(p.u);
    const w = u ? atan2(y - u.py, x - u.px) + PI / 2 : 0;
    e.anim(0.3, (c, k) => { glow(c, x, y, 150 * (1 - k * 0.3), '#bcdcff', 1 - k); line(c, x - cos(w) * 100, y - sin(w) * 100 - 30, x + cos(w) * 100, y + sin(w) * 100 + 20, 22 * (1 - k), `rgba(235,245,255,${1 - k})`); });
    e.burst(x, y, 14, 260, { c: '#bcdcff', r: 7 });
    play(e, 'flare', x, y);
  },
  relight(e, x, y, p) {
    e.ring(x, y, p.r, '#7fa8ff', 0.9, 16);
    e.anim(p.d, (c, k, now) => {
      dashedAt(c, x, y, p.r, `rgba(130,170,255,${0.5 * (1 - k)})`, now);
      glow(c, x, y, 60 + k * k * 170 + sin(now * 20) * 6, '#7fb0ff', 0.6 + k * 0.4);
      for (let i = 0; i < 7; i++) { const q = i * (TAU / 7) + now * 1.3; const r = 62 - 44 * k * k; glow(c, x + cos(q) * r, y + sin(q) * r, 18 + k * 16, i % 3 ? '#9fc8ff' : '#ff5a8a', 0.9); }
      c.save();
      c.translate(x, y); // his crown lies there
      originalTop(c, 30, { crown: '#f3bd42' }, { t: now, walk: null });
      c.restore();
      c.strokeStyle = '#bcdcff';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(x, y, 76, -PI / 2, -PI / 2 + TAU * k);
      c.stroke();
    });
    setTimeout(() => { e.ring(x, y, 260, '#9fc8ff', 0.6, 18); e.burst(x, y, 50, 520, { c: '#9fc8ff', r: 12 }); play(e, 'flare', x, y); }, p.d * 1000 - 60);
    play(e, 'relight', x, y);
  },
  splash(e, x, y, p) { e.ring(x, y, p.r, '#8fe0f0', 0.45, 10); e.burst(x, y, 34, 300, { c: '#8fd8f0', r: 7 }); play(e, 'splash', x, y); },
  harden(e, x, y) { e.ring(x, y, 110, '#9fd0c8', 0.35, 10); e.burst(x, y, 14, 240, { c: '#8fa8bc', r: 5 }); play(e, 'rattle', x, y); },
  shake(e, x, y) { e.ring(x, y, 140, '#a8e8f0', 0.4, 9); e.burst(x, y, 30, 340, { c: '#a8e0f0', r: 6 }); play(e, 'rattle', x, y); },
  sweep(e, x, y, p) {
    e.anim(0.32, (c, k) => {
      const u = e.unit(p.u);
      const [px, py] = u ? [u.px, u.py] : [x, y];
      for (const [r, w] of [[0.84, 18], [0.6, 11]]) { c.strokeStyle = `rgba(170,215,240,${1 - k})`; c.lineWidth = w * (1 - k) + 2; c.beginPath(); c.arc(px, py, p.r * r, k * 7.4 - 3.6, k * 7.4); c.stroke(); }
    });
    cloud(e, x, y, 8, p.r * 0.7, '#a89878');
    play(e, 'sweep', x, y);
  },
  tide(e, x, y, p) {
    const run = p.r / p.s;
    const stay = 0.75;
    const all = run + stay;
    const arms = tentacles(p.r).map(([q, r, big]) => ({ q, r, big, x: x + cos(q) * r, y: y + sin(q) * r, up: false }));
    e.anim(all, (c, k) => {
      const f = min(1, (k * all) / run);
      const a = min(1, max(0, (run + 0.2 - k * all) * 5));
      for (const [w, col] of [[60, 'rgba(40,130,130,'], [16, 'rgba(150,240,225,']]) { c.strokeStyle = `${col}${0.45 * a})`; c.lineWidth = w; circle(c, x, y, max(1, p.r * f - w / 2)); c.stroke(); }
    }, { ground: true });
    e.anim(all, (c, k) => {
      for (const m of arms) {
        const own = k * all - m.r / p.s;
        if (own < 0 || own > stay) continue;
        if (!m.up) { m.up = true; e.burst(m.x, m.y, 5, 240, { c: '#a8e8e0', r: 6 }); }
        const h = own < 0.16 ? out3(own / 0.16) : 1 - max(0, (own - 0.45) / (stay - 0.45)) ** 2;
        const s = m.big * h;
        c.save();
        c.translate(m.x, m.y);
        c.fillStyle = `rgba(30,22,20,${0.6 * h})`;
        ellipse(c, 0, 0, 34 * m.big, 24 * m.big);
        c.fill();
        c.rotate(m.q + sin(own * 13 + m.q * 5) * 0.15);
        c.lineCap = 'round';
        // from above: thick at the hole, curled at the tip
        const pts = Array.from({ length: 13 }, (_, i) => { const t = i / 12; const b = max(0, t - 0.5) * 2; return [s * (96 * t - 34 * b * b), s * 30 * sin(b * 2.6)]; });
        for (const [grow, col] of [[4, '#0c3238'], [0, '#1f7f78']]) for (let i = 1; i < 13; i++) line(c, ...pts[i - 1], ...pts[i], (30 - i * 2) * s + grow, col);
        for (let i = 2; i < 12; i += 2) { circle(c, ...pts[i], (6.5 - i * 0.4) * s); c.fillStyle = '#e8dcbc'; c.fill(); }
        c.restore();
      }
    });
    e.g.shake(12);
    play(e, 'tide', x, y);
  },
  toss(e, x, y, p) {
    e.burst(x, y, 14, 320, { c: '#a8e8f8', r: 7 });
    setTimeout(() => { const u = e.unit(p.u); if (u) cloud(e, u.px, u.py, 6, 34, '#b8a888', 130); }, p.d * 1000);
    play(e, 'splash', x, y);
  },
  /** Blink Strike (the server still calls it a tongue): Riki is there at once, the finka first. */
  tongue(e, x, y, p) {
    e.anim(p.d + 0.18, (c, k) => {
      const a = e.unit(p.a);
      if (!a) return;
      c.lineCap = 'round';
      for (const [o, w] of [[0, 12], [20, 5], [-20, 5]]) {
        const l = Math.hypot(a.px - x, a.py - y) || 1;
        const [ox, oy] = [(-(a.py - y) / l) * o, ((a.px - x) / l) * o];
        line(c, x + ox, y + oy, a.px + ox, a.py + oy, w * (1 - k), `rgba(200,220,255,${0.8 * (1 - k)})`);
      }
    });
    setTimeout(() => { // the blade goes in
      const [a, b] = [e.unit(p.a), e.unit(p.b)];
      if (!a || !b) return;
      const w = atan2(b.py - a.py, b.px - a.px);
      const [tx, ty] = [b.px, b.py];
      e.anim(0.22, (c, k) => {
        const d = 34 * k;
        poly(c, [tx + cos(w) * (26 + d), ty + sin(w) * (26 + d), tx - cos(w) * (60 - d) - sin(w) * 9, ty - sin(w) * (60 - d) + cos(w) * 9, tx - cos(w) * (60 - d) + sin(w) * 9, ty - sin(w) * (60 - d) - cos(w) * 9]);
        c.fillStyle = `rgba(235,245,255,${1 - k})`;
        c.fill();
      });
      e.burst(tx, ty, 9, 240, { c: '#e02a1a', r: 5 });
    }, p.d * 1000);
    play(e, 'tongue', x, y);
  },
  backstab(e, x, y, p) {
    const a = e.unit(p.a);
    const w = a ? atan2(y - a.py, x - a.px) + PI / 2 : 0;
    e.anim(0.24, (c, k) => { for (const t of [0.5, -0.5]) line(c, x - cos(w + t) * 60, y - sin(w + t) * 60, x + cos(w + t) * 60, y + sin(w + t) * 60, 9 * (1 - k), `rgba(210,255,150,${1 - k})`); });
    play(e, 'stab', x, y);
  },
  fadeout(e, x, y) {
    const c = ['#ff7a4a', '#ffe04a', '#6aff8a', '#5ac0ff', '#b07aff'];
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; e.part(x + cos(a) * 26, y + sin(a) * 26, { c: c[i % 5], r: 6, vy: -20, life: 0.7, drag: 0.4 }); }
    play(e, 'fade', x, y);
  },
  viperhit(e, x, y) {
    e.ring(x, y, 140, '#a8f040', 0.45, 12);
    e.ring(x, y, 110, '#ff5ab8', 0.5, 5);
    e.burst(x, y, 30, 300, { c: '#a8f040', r: 8 });
    splat(e, x, y, 70, '#5a8a14', 2);
    play(e, 'viperhit', x, y);
  },
  eclipse(e, x, y, p) {
    e.ring(x, y, p.r, '#9fc0ff', 0.8, 16);
    e.anim(1.2, (c, k) => {
      const u = e.unit(p.u);
      const [px, py] = u ? [u.px, u.py - 110] : [x, y - 110];
      c.globalAlpha = min(1, k * 5) * min(1, (1 - k) * 3);
      glow(c, px, py, 130, '#bcd4ff', 1);
      circle(c, px, py, 38);
      fillStroke(c, '#101830', '#dfeaff', 4);
      c.globalAlpha = 1;
    });
    play(e, 'eclipse', x, y);
  },
  moonbeam(e, x, y, p) {
    e.anim(0.42, (c, k) => {
      const u = e.unit(p.u);
      const [px, py] = u ? [u.px, u.py] : [x, y];
      const a = (1 - k) ** 1.4;
      line(c, px + 30, py - 520, px, py, 54 * (1 - k * 0.6), `rgba(150,190,255,${0.45 * a})`);
      line(c, px + 30, py - 520, px, py, 18 * (1 - k * 0.6), `rgba(240,246,255,${a})`);
      glow(c, px, py, 100, '#bcd4ff', a);
    });
    e.ring(x, y, 110, '#9fc0ff', 0.35, 8);
    e.burst(x, y, 14, 280, { c: '#cfe0ff', r: 6 });
    play(e, 'moonbeam', x, y);
  },
  cask(e, x, y) {
    cloud(e, x, y, 6, 26, '#e8b84a', 130);
    cloud(e, x, y, 5, 26, '#f07ab4', 130);
    e.burst(x, y, 9, 260, { c: '#a8713c', add: false, r: 5 });
    e.burst(x, y, 10, 230, { c: '#ffe08a', r: 5 });
    e.ring(x, y, 90, '#ffd070', 0.35, 8);
    play(e, 'cask', x, y);
  },
  maledict(e, x, y, p) {
    const turn = random() * TAU;
    e.anim(1.1, (c, k) => {
      c.globalAlpha = min(1, k * 6) * min(1, (1 - k) * 2.6);
      c.fillStyle = 'rgba(80,20,120,0.45)';
      circle(c, x, y, p.r);
      c.fill();
      c.strokeStyle = '#c47aff';
      c.lineWidth = 5;
      c.stroke();
      for (let i = 0; i < 9; i++) {
        const q = min(1, max(0, (k - i * 0.02) / 0.16));
        if (q <= 0) continue;
        const d = p.r * (0.2 + 0.72 * ((i * 0.37) % 1));
        pin(c, x + cos(turn + i * 2.4) * d, y + sin(turn + i * 2.4) * d - 170 * (1 - q), -1.3, 34);
      }
      c.globalAlpha = 1;
    }, { ground: true });
    e.ring(x, y, p.r, '#c47aff', 0.5, 12);
    play(e, 'maledict', x, y);
  },
  curse(e, x, y, p) {
    const turn = random() * TAU;
    e.anim(0.32, (c, k) => {
      const u = e.unit(p.u);
      const [px, py] = u ? [u.px, u.py] : [x, y];
      const r = 100 * (1 - out3(min(1, k * 2.6))) + 6;
      c.globalAlpha = 1 - k;
      for (let i = 0; i < 3; i++) { const q = turn + i * 2.1; pin(c, px + cos(q) * r, py + sin(q) * r, q, 34); }
      c.globalAlpha = 1;
      glow(c, px, py, 110, '#c45aff', 1 - k);
    });
    e.burst(x, y, 18, 280, { c: '#d07aff', r: 6 });
    e.ring(x, y, 110, '#c47aff', 0.4, 9);
    play(e, 'curse', x, y);
  },
  deathward(e, x, y, p) {
    const u = e.unit(p.u);
    if (u) u.reach = p.r;
    e.burst(x, y, 16, 260, { c: '#6a4f34', add: false, r: 7 });
    for (let i = 0; i < 24; i++) { const q = (i / 24) * TAU; e.part(x + cos(q) * 24, y + sin(q) * 24, { vx: cos(q) * 120 - sin(q) * 130, vy: sin(q) * 120 + cos(q) * 130, c: '#a4ff4a', r: rnd(7, 13), life: rnd(0.5, 1) }); }
    e.ring(x, y, 220, '#a4ff4a', 0.6, 16);
    e.ring(x, y, p.r, '#8ae03a', 0.9, 8);
    e.g.shake(5);
    play(e, 'deathward', x, y);
  },
  icehit(e, x, y) {
    e.burst(x, y, 16, 260, { c: '#cfeeff', r: 6 });
    e.burst(x, y, 8, 220, { c: '#9fdcff', add: false, r: 5 });
    e.ring(x, y, 90, '#bfeaff', 0.35, 8);
    play(e, 'icehit', x, y);
  },
  liquidfire(e, x, y, p) {
    splat(e, x, y, p.r * 0.9, '#e05a14', 1.6, '#ffb050');
    e.burst(x, y, 34, p.r * 1.7, { c: '#ff8a30', r: 10 });
    e.burst(x, y, 12, p.r * 1.9, { c: '#ffe08a', r: 6 });
    e.ring(x, y, p.r, '#ff9a40', 0.45, 12);
    play(e, 'liquidfire', x, y);
  },
};

function dashedAt(c, x, y, r, color, now) {
  c.save();
  c.translate(x, y);
  dashed(c, r, color, now);
  c.restore();
}

/** The scythe that comes for the wounded, beside (x, y), turned by `turn` around its foot. */
function bigScythe(c, x, y, turn, size) {
  c.save();
  c.translate(x + 58, y + 30);
  c.rotate(turn);
  c.scale(size, size);
  line(c, 0, 0, 0, -170, 9, '#3a2c5c');
  c.beginPath();
  c.moveTo(4, -178);
  c.quadraticCurveTo(-70, -190, -118, -84);
  c.quadraticCurveTo(-70, -136, 0, -150);
  c.closePath();
  fillStroke(c, '#b9a4f4', '#efe0ff', 3);
  glow(c, -50, -150, 90, '#b46cff', 0.5);
  circle(c, 2, -170, 10);
  fillStroke(c, '#efe6cd');
  c.restore();
}
