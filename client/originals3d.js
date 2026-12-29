// Spells of the heroes of shared/originals.js in three dimensions. The flat pictures are in originals2d.js.
// Same rules as magic.js, which puts these tables next to its own: x and z lie on the ground, y is the height.
import { F } from '/shared/constants.js';
import { hash2 } from '/shared/util.js';
import { linear } from './gl/mat.js';
import { D, P, R } from './gl/sparks.js';
import { EMBER, FIRE, TAU, clamp, count, lerp, lightning, out3, put, rnd, tentacles } from './magickit.js';

const { sin, cos, PI, min, max, hypot, atan2, random, sqrt } = Math;

const GLUE = [0.62, 0.5, 0.05];
const GHOST = [0.4, 0.82, 2.2]; // the cold fire of the Wraith King …
const WINE = [1.7, 0.16, 0.5]; // … and its edge
const RAGE = [2.4, 0.42, 0.14];
const VIOLET = [1.05, 0.5, 1.9];
const TEAL = [0.35, 1.7, 1.35];
const BLUE = [0.7, 1.7, 3];
const GOLD = [2.2, 1.5, 0.4];
const MOON = [1.3, 1.8, 3];
const PINK = [2.2, 0.35, 1.2];
const VENOM = [0.75, 1.5, 0.14];
const FOAM = [0.75, 1, 1.1];
const WISP = [0.85, 2.2, 0.32]; // the light in the lanterns of the Witch Doctor
const CURSE = [1.5, 0.36, 1.9];
const HEAL = [0.35, 1.6, 0.5];
const FROST = [0.55, 1.25, 2.1];
const PALE = [0.62, 0.86, 1.05]; // breath in cold air
const LAVA = [2.3, 0.75, 0.13];

const STINK = [0.2, 0.23, 0.035]; // what comes out of Riki
const STINK_BROWN = [0.24, 0.15, 0.03];
const GAS = [1.1, 1.05, 0.08]; // the fresh one, bright enough to be seen on any ground

const spot = (r) => { const a = random() * TAU; const d = sqrt(random()) * r; return [cos(a) * d, sin(a) * d]; };
const play = (e, name, x, z) => e.g.sound.play(name, { px: x, py: z });

/** Riki lets one go: a blast out of his behind, which is turned towards the spot, and it rolls over there. */
function fart(e, x, z, p) {
  const l = Math.hypot(p.x - x, p.y - z) || 1;
  const [c, s] = [(p.x - x) / l, (p.y - z) / l];
  const a = [x + c * 26, e.ground(x, z) + 48, z + s * 26];
  const b = [p.x, e.ground(p.x, p.y) + 30, p.y];
  for (let i = 0; i < 44; i++) {
    const side = rnd(-0.55, 0.55);
    const v = rnd(60, 440);
    e.bit(...a, { kind: P.smoke, c: random() < 0.25 ? STINK_BROWN : GAS, a: 1, r: rnd(22, 40), vx: (c - s * side) * v, vz: (s + c * side) * v, vy: rnd(-20, 110), life: rnd(0.7, 1.4), drag: 3, grow: 48, add: 0.3 });
  }
  e.flash(...a, 70, GAS, 0.25);
  e.show3(p.d + 0.12, (sh, k) => {
    const q = min(1, k * 1.6);
    const at = [lerp(a[0], b[0], q), lerp(a[1], b[1], q), lerp(a[2], b[2], q)];
    if (random() < 0.8) e.bit(at[0] + rnd(-12, 12), at[1] + rnd(-12, 12), at[2] + rnd(-12, 12), { kind: P.smoke, c: GAS, a: 0.9, r: rnd(24, 40), vy: rnd(0, 40), life: 0.8, grow: 34, add: 0.25 });
    sh.ribbon([a, at], (t) => 18 * t * (1 - k), [0.55, 0.66, 0.08], (1 - k) * 0.7, R.solid);
  });
}

// --- what flies -----------------------------------------------------------------------------------------------

const drops = (c, n, r = 4) => (e, at, _, often) => { for (let i = often(n); i > 0; i--) e.bit(at[0] + rnd(-5, 5), at[1] + rnd(-5, 5), at[2] + rnd(-5, 5), { kind: P.flake, c, r: r * rnd(0.6, 1.3), vy: rnd(-40, 30), life: 0.5, g: 500, add: 0.1 }); };
const fuse = (e, at, _, often) => {
  for (let i = often(70); i > 0; i--) e.bit(at[0], at[1] + 12, at[2], { kind: P.spark, stretch: 4, c: [3, 1.9, 0.6], r: 2.6, vx: rnd(-150, 150), vy: rnd(-60, 170), vz: rnd(-150, 150), life: 0.3, g: 380 });
  if (often(24)) e.bit(at[0], at[1] + 12, at[2], { kind: P.smoke, c: [0.3, 0.27, 0.25], a: 0.4, r: 7, life: 0.6, grow: 18, add: 0 });
};
/** A flame without warmth. */
const cold = (e, x, y, z, r, o) => e.bit(x, y, z, { kind: P.flame, turn: 0, c: random() < 0.3 ? WINE : GHOST, r: r * rnd(0.7, 1.3), vx: rnd(-10, 10), vz: rnd(-10, 10), vy: rnd(40, 100), life: rnd(0.35, 0.65), drag: 0.8, ...o });
const coldTrail = (e, at, _, often) => { for (let i = often(75); i > 0; i--) cold(e, at[0] + rnd(-5, 5), at[1] + rnd(-5, 5), at[2] + rnd(-5, 5), 15, { vy: rnd(-10, 40), life: 0.36, grow: -14 }); };
/** Fire with a few stars from the robe of the one who threw it. */
const comet = (e, at, _, often) => {
  for (let i = often(80); i > 0; i--) e.bit(...at, { kind: P.flame, c: random() < 0.35 ? EMBER : FIRE, r: rnd(13, 24), vx: rnd(-24, 24), vy: rnd(-10, 44), vz: rnd(-24, 24), life: 0.36, grow: -16 });
  for (let i = often(26); i > 0; i--) e.bit(at[0] + rnd(-10, 10), at[1] + rnd(-10, 10), at[2] + rnd(-10, 10), { kind: P.star, c: GOLD, r: rnd(5, 10), vx: rnd(-50, 50), vy: rnd(-20, 60), vz: rnd(-50, 50), life: 0.6, drag: 1.4 });
};
/** Bad air: dark smoke with a light in it. */
const miasma = (e, at, c, often) => {
  if (often(34)) e.bit(...at, { kind: P.smoke, c: [0.1, 0.045, 0.2], a: 0.6, r: rnd(7, 12), vx: rnd(-14, 14), vy: rnd(-6, 24), vz: rnd(-14, 14), life: 0.6, grow: 18, add: 0.15 });
  if (often(20)) e.bit(...at, { kind: P.glow, c: random() < 0.4 ? TEAL : c, r: rnd(3, 6), vx: rnd(-26, 26), vy: rnd(-20, 30), vz: rnd(-26, 26), life: 0.5 });
};

/** Small green flames that stay behind and look for the way back. */
const wisps = (e, at, c, often) => {
  for (let i = often(52); i > 0; i--) e.bit(at[0] + rnd(-4, 4), at[1] + rnd(-4, 4), at[2] + rnd(-4, 4), { kind: P.flame, turn: 0, c: WISP, r: rnd(8, 15), vx: rnd(-16, 16), vy: rnd(0, 46), vz: rnd(-16, 16), life: 0.34, grow: -14 });
  if (often(12)) e.bit(...at, { kind: P.star, c: WISP, r: rnd(4, 8), vx: rnd(-40, 40), vy: rnd(-10, 50), vz: rnd(-40, 40), life: 0.5, drag: 1.2 });
};
/** What trickles out of the cask on its way: medicine, or the opposite. */
const POWDER = [[1, 0.7, 0.18], [1, 0.3, 0.62], [0.9, 0.82, 0.5]];
const powder = (e, at, _, often) => {
  for (let i = often(34); i > 0; i--) e.bit(at[0] + rnd(-6, 6), at[1] + rnd(-6, 6), at[2] + rnd(-6, 6), { kind: P.smoke, c: POWDER[Math.floor(random() * 3)], a: 0.5, r: rnd(5, 9), vx: rnd(-14, 14), vy: rnd(-40, 4), vz: rnd(-14, 14), life: 0.6, grow: 14, add: 0.25 });
  if (often(16)) e.bit(...at, { kind: P.star, c: [2.2, 0.6, 1.4], r: rnd(4, 7), vx: rnd(-50, 50), vy: rnd(-20, 50), vz: rnd(-50, 50), life: 0.45 });
};
/** Fire so hot that it drips. */
const lava = (e, at, _, often) => {
  for (let i = often(80); i > 0; i--) e.bit(at[0] + rnd(-6, 6), at[1] + rnd(-6, 6), at[2] + rnd(-6, 6), { kind: P.flame, c: random() < 0.4 ? EMBER : FIRE, r: rnd(12, 22), vx: rnd(-24, 24), vy: rnd(-10, 44), vz: rnd(-24, 24), life: 0.36, grow: -16 });
  for (let i = often(40); i > 0; i--) e.bit(...at, { kind: P.flake, c: LAVA, r: rnd(3, 6), vx: rnd(-40, 40), vy: rnd(-20, 40), vz: rnd(-40, 40), life: 0.6, g: 560, add: 0.5 });
};

export const ORIGINAL_SHOTS3 = {
  bomb: { c: '#ffb040', model: 'fx_bomb', size: 1.05, arc: 80, spin: 7, trail: fuse, k: 1.6, light: 110 },
  plague: { c: '#b083ff', r: 10, trail: miasma, k: 2, light: 140 },
  spark: { c: '#7fdcff', r: 8, trail: 'bolt', k: 2.6, light: 180 },
  venom: { c: '#b4f03a', r: 7, trail: drops([0.6, 1.2, 0.08], 44, 3.4), k: 1.4, light: 80 },
  toxin: { c: '#8ff03a', r: 10.5, trail: drops([0.5, 1.5, 0.08], 80, 4.8), k: 1.9, light: 140 },
  glaive: { c: '#cfdcff', model: 'fx_glaive', size: 1.15, turn: 24, trail: 'glow', k: 1.2, light: 110 },
  fireball: { c: '#ff8a30', r: 19, trail: comet, k: 2.8, light: 270, hit: (e, at) => e.embers(...at, 16, 330) },
  flask: { c: '#ff9a30', model: 'fx_flask', size: 1.1, arc: 130, spin: 8, trail: drops([1.6, 0.6, 0.06], 40, 4.4), k: 1.6, light: 170 },
  ghostfire: { c: '#9fc8ff', r: 17, trail: coldTrail, k: 2.2, light: 230 },
  brine: { c: '#6fd0f0', r: 13, trail: drops([0.6, 0.95, 1.15], 90, 6), k: 1.3, light: 120 },
  viper: { c: '#b4ff3a', model: 'fx_viper', size: 1.45, trail: drops([0.7, 1.6, 0.1], 90, 5), k: 1.8, light: 230 },
  spirit: { c: '#a4ff4a', r: 9, trail: wisps, k: 1.8, light: 130 },
  cask: { c: '#ff8ad0', model: 'fx_cask', size: 1.25, arc: 70, spin: 11, trail: powder, k: 1.3, light: 140 },
  wardshot: { c: '#9cff3a', r: 12, trail: wisps, k: 2.2, light: 190 },
  // the heads take turns: which picture it is depends on the one that spat it
  twinbreath: { c: '#bfe6ff', r: 11, trail: 'frost', k: 2, light: 150, heads: ['icebolt', 'firebolt'] },
  icebolt: { c: '#9fe0ff', r: 12, trail: 'frost', k: 2.2, light: 170 },
  firebolt: { c: '#ff7a24', r: 13, trail: 'fire', k: 2.5, light: 200 },
  liquidfire: { c: '#ff8420', r: 18, trail: lava, k: 2.8, light: 290, head: 1, hit: (e, at) => e.embers(...at, 14, 300) },
};

// --- what runs along a line: trail while it moves, show for as long as it can be seen ------------------------------------------

/** How wide it is where it is now. */
const wideAt = (l) => l.width + (l.widen - l.width) * (l.d / l.range);
/** Where a breath is, o: sideways from -1 to 1. It leaves the mouth and comes down to the ground on its first steps. */
function front(e, l, o, back = 0) {
  const [c, n] = [cos(l.a), sin(l.a)];
  const [d, w] = [l.d - back, (o * wideAt(l)) / 2];
  const [x, z] = [l.x + c * d - n * w, l.y + n * d + c * w];
  return [x, e.ground(x, z) + 86 * (1 - clamp(l.d / 240)), z];
}
/** Its edge: a bow that everybody can see coming. */
function crest(e, s, l, h, w, c, a) {
  s.ribbon(Array.from({ length: 11 }, (_, i) => { const o = i / 5 - 1; const p = front(e, l, o, 70 * o * o); p[1] += h; return p; }), (q) => w * (0.35 + 0.65 * sin(q * PI)), c, (q) => a * (0.3 + 0.7 * sin(q * PI)), R.beam);
}
/** Marks that stay on the ground behind it, one for every step of its way. */
function behind(e, l, step, draw) {
  const i = Math.floor(l.d / step);
  if (i === l.marks) return;
  l.marks = i;
  const [x, , z] = front(e, l, 0);
  draw(x, z, wideAt(l) * 0.62, i);
}

export const ORIGINAL_LINES3 = {
  icebreath: {
    trail(e, l, many) {
      const [c, n] = [cos(l.a), sin(l.a)];
      for (let i = many(6); i > 0; i--) {
        const p = front(e, l, rnd(-1, 1), rnd(0, 50));
        const v = rnd(160, 520);
        e.bit(p[0], p[1] + rnd(6, 64), p[2], { kind: P.smoke, c: PALE, a: 0.42, r: rnd(16, 32), vx: c * v, vz: n * v, vy: rnd(-6, 50), life: rnd(0.35, 0.75), drag: 2, grow: 42, add: 0.3 });
      }
      for (let i = many(4); i > 0; i--) {
        const p = front(e, l, rnd(-1, 1), rnd(0, 40));
        const v = rnd(280, 640);
        e.bit(p[0], p[1] + rnd(4, 70), p[2], { kind: random() < 0.3 ? P.star : P.flake, c: [0.9, 1.4, 1.9], r: rnd(2.5, 6), vx: c * v, vz: n * v, vy: rnd(-40, 60), life: rnd(0.4, 0.8), drag: 1.8 });
      }
      behind(e, l, 105, (x, z, r, i) => e.show3(2.6, (s, k) => s.mark(D.frost, x, z, r, [0.46, 0.7, 0.92], 0.8 * min(1, (1 - k) * 2.2), { seed: hash2(i, l.id, 1), add: 0.08 })));
    },
    show(e, s, l) {
      if (l.done) return;
      crest(e, s, l, 34, 62, FROST, 0.8);
      crest(e, s, l, 22, 24, [1.9, 2.4, 2.9], 0.8);
      const [x, , z] = front(e, l, 0);
      s.lamp(x, z, 460, [0.4, 0.95, 1.7], 1.1);
    },
  },
  firebreath: {
    trail(e, l, many) {
      const [c, n] = [cos(l.a), sin(l.a)];
      for (let i = many(9); i > 0; i--) {
        const p = front(e, l, rnd(-1, 1), rnd(0, 60));
        const v = rnd(60, 330);
        e.bit(p[0], p[1] + rnd(4, 44), p[2], { kind: P.flame, turn: 0, c: random() < 0.35 ? EMBER : FIRE, r: rnd(18, 44), vx: c * v, vz: n * v, vy: rnd(40, 180), life: rnd(0.3, 0.75), drag: 1.6 });
      }
      if (many(1.4)) { const p = front(e, l, rnd(-0.9, 0.9)); e.bit(p[0], p[1] + 40, p[2], { kind: P.spark, stretch: 5, c: [3, 1.7, 0.5], r: 3, vx: c * 300, vz: n * 300, vy: rnd(80, 280), g: 420, life: 0.7 }); }
      behind(e, l, 105, (x, z, r, i) => e.show3(3.4, (s, k) => {
        s.mark(D.scorch, x, z, r, [0.02, 0.012, 0.01], 0.7 * min(1, (1 - k) * 2.6), { seed: hash2(i, l.id, 2), add: 0 });
        if (k < 0.5 && random() < 0.16) { const [px, pz] = spot(r * 0.8); e.flame(x + px, z + pz, e.ground(x + px, z + pz) + 6, 13); }
      }));
    },
    show(e, s, l) {
      if (l.done) return;
      crest(e, s, l, 30, 74, [2.6, 0.7, 0.1], 0.8);
      const [x, , z] = front(e, l, 0);
      s.lamp(x, z, 520, [2.6, 0.9, 0.2], 1.2);
    },
  },
};

// --- areas that stay --------------------------------------------------------------------------------------------

export const ORIGINAL_ZONES3 = {
  /** The big charge: it falls from the sky, ticks, swells and is not there any more. */
  charge(e, s, z, left, age, now, dt) {
    const y = e.ground(z.x, z.y);
    const k = clamp(age / (age + max(0.001, left)));
    const fall = clamp(age / 0.24);
    if (fall >= 1 && !z.landed) {
      z.landed = 1;
      e.dust(z.x, z.y, 14, 50, 240);
      e.wave(z.x, z.y, 150, [1.4, 0.9, 0.4], 0.35);
      e.g.shake(4);
    }
    const c = mixHeat(k);
    s.mark(D.area, z.x, z.y, z.radius, c, 0.65 + 0.35 * k, { t: k, add: 0.6 });
    const beat = 0.5 + 0.5 * sin(TAU * (2 * age + 2.4 * age * age)); // faster and faster
    const w = fall < 1 ? 0 : sin(now * (26 + k * 40)) * (0.02 + k * 0.05);
    const swell = 1 + k * k * 0.16 + beat * 0.03 * k;
    s.thing('fx_charge', put(z.x, y + 16 + 560 * (1 - fall) ** 2, z.y, 0.35, w, w * 0.8, 1.1 * swell, 1.1 / swell ** 0.4), [1 + k * 0.5 * beat, 1 - k * 0.25 * beat, 1 - k * 0.35 * beat], 1 + k * 1.6 * beat);
    s.lamp(z.x, z.y, z.radius * (0.6 + k * 0.7), [2.4, 0.6, 0.16], 0.3 + (0.4 + k) * beat);
    if (fall < 1) return;
    const top = y + 98 * swell;
    s.dot(z.x, top, z.y, 26 + 30 * beat, [3.2, 0.7, 0.3], 0.5 + 0.5 * beat, P.flare, { seed: (now * 3) % 1 });
    for (let i = count(dt * (40 + k * 90)); i > 0; i--) e.bit(z.x, top, z.y, { kind: P.spark, stretch: 5, c: [3, 1.9, 0.6], r: 3, vx: rnd(-170, 170), vz: rnd(-170, 170), vy: rnd(40, 300), g: 520, life: 0.45 });
    if (random() < dt * (7 + k * 16)) e.bit(z.x + rnd(-8, 8), top, z.y + rnd(-8, 8), { kind: P.smoke, c: [0.3, 0.27, 0.25], a: 0.4, r: rnd(9, 16), vy: rnd(60, 130), vx: rnd(-20, 20), vz: rnd(-20, 20), life: 0.9, grow: 32, add: 0 });
  },
  /** The cloud Riki leaves behind: green and brown, with flies in it and the smell going up in wavy lines. */
  smoke(e, s, z, left, age, now, dt) {
    const a = min(1, age * 5 + 0.2) * clamp(left / 0.5);
    s.mark(D.scorch, z.x, z.y, z.radius * 1.12, [0.04, 0.035, 0.006], a * 0.7, { seed: (z.id * 0.13) % 1, add: 0 });
    s.mark(D.fumes, z.x, z.y, z.radius, [0.11, 0.13, 0.015], a, { add: 0 });
    s.mark(D.ring, z.x, z.y, z.radius, [0.7, 0.85, 0.1], a * 0.8, { x: 30, y: 3, z: 0.04, add: 0.6 });
    for (let i = count(dt * 56 * (age < 0.4 ? 4 : 1)); i > 0; i--) {
      const [px, pz] = spot(z.radius * 0.94);
      const y = e.ground(z.x + px, z.y + pz);
      e.bit(z.x + px, y + rnd(10, 80), z.y + pz, { kind: P.smoke, c: random() < 0.3 ? STINK_BROWN : STINK, a: 0.68, r: rnd(36, 64), vx: -pz * 0.28, vz: px * 0.28, vy: rnd(4, 26), life: rnd(0.9, 1.6), drag: 0.5, grow: 16, spin: 0.6, add: 0 });
    }
    for (let i = 0; i < 7; i++) {
      const d = z.radius * (0.2 + ((i * 0.37) % 0.6));
      const [x, y] = [z.x + cos(i * 2.4) * d, z.y + sin(i * 2.4) * d];
      const k = (now * 0.55 + i * 0.31) % 1;
      const h = e.ground(x, y) + 40 + k * 90;
      s.ribbon(Array.from({ length: 8 }, (_, n) => [x + sin(n * 1.5 - now * 5 + i) * 10, h + n * 9, y]), (q) => 4.5 * sin(q * PI), [0.85, 1.05, 0.14], a * sin(k * PI) * 0.8, R.solid);
    }
    if (random() < dt * 14) { const [px, pz] = spot(z.radius * 0.7); e.bit(z.x + px, e.ground(z.x + px, z.y + pz) + rnd(40, 110), z.y + pz, { kind: P.flake, c: [0.015, 0.015, 0.012], r: 3.4, vx: rnd(-110, 110), vz: rnd(-110, 110), vy: rnd(-40, 40), life: 0.45, add: 0 }); }
  },
  /** Pools of venom that bubble and smoke. */
  venom(e, s, z, left, age, now, dt) {
    const up = clamp(left / 0.5);
    const all = min(1, age / 0.35) * up;
    s.mark(D.fumes, z.x, z.y, z.radius, [0.16, 0.34, 0.03], 0.75 * all, { add: 0.12 });
    s.mark(D.ring, z.x, z.y, z.radius, [0.7, 1.5, 0.16], 0.75 * all, { x: 34, y: 3, z: 0.03, add: 0.6 });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996 + z.id;
      const d = sqrt((i + 0.4) / 9) * z.radius * 0.8;
      const [x, y2] = [z.x + cos(a) * d, z.y + sin(a) * d];
      const g = out3(clamp((age - d / 1500) / 0.3));
      if (g <= 0.02) continue;
      const r = (58 + hash2(i, z.id, 3) * 44) * g;
      s.mark(D.splat, x, y2, r, [0.2, 0.42, 0.02], 0.85 * up, { seed: hash2(i, z.id, 5), turn: i, add: 0.05 });
      s.mark(D.splat, x, y2, r * 0.62, [0.55, 1, 0.04], 0.85 * up, { seed: hash2(i, z.id, 7), turn: i + 2, add: 0.25 });
      // bubbles grow and burst
      for (let j = 0; j < 2; j++) {
        const q = (now * (0.6 + hash2(i, j, 1) * 0.5) + hash2(i, j, 2)) % 1;
        const [bx, bz] = [x + (hash2(i, j, Math.floor(now * 0.6)) - 0.5) * r, y2 + (hash2(j, i, 9) - 0.5) * r];
        s.dot(bx, e.ground(bx, bz) + 5 + q * 8, bz, (6 + 16 * q) * g, [0.8, 1.5, 0.16], (1 - q ** 4) * up, P.ring, { add: 0.4 });
      }
    }
    s.lamp(z.x, z.y, z.radius * 1.1, [0.4, 0.95, 0.08], 0.55 * all);
    if (random() < dt * 13) { const [px, pz] = spot(z.radius * 0.85); const y = e.ground(z.x + px, z.y + pz); e.bit(z.x + px, y + 12, z.y + pz, { kind: P.smoke, c: [0.24, 0.5, 0.06], a: 0.3, r: rnd(18, 34), vy: rnd(16, 40), life: 1.4, grow: 26, drag: 0.3, add: 0.25 }); }
    if (random() < dt * 16) { const [px, pz] = spot(z.radius * 0.9); e.bit(z.x + px, e.ground(z.x + px, z.y + pz) + rnd(6, 30), z.y + pz, { kind: P.glow, c: random() < 0.25 ? PINK : VENOM, a: 0.8, r: rnd(3, 6), vy: rnd(20, 60), life: 1, drag: 0.4 }); }
  },
  /** Ice Path: ice runs out along the ground and grows into a hedge of crystals on both sides. */
  icepath(e, s, z, left, age, now, dt) {
    const { l, at, yaw } = along(z);
    const end = clamp(left / 0.45);
    const grown = (d) => clamp((age - (d / l) * 0.2) / 0.16);
    if (!z.landed) { z.landed = 1; e.g.shake(3); }
    if (end < 1 && !z.broken) { // it breaks
      z.broken = 1;
      for (let d = 50; d < l; d += 90) for (const o of [-1, 1]) { const [x, y] = at(d, o * z.radius * 0.8); e.chips(x, e.ground(x, y) + 30, y, 4, 230, '#a8dcf4', 5); }
      play(e, 'icebreak', ...at(l / 2, 0));
    }
    const steps = Math.round(l / 88);
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * l;
      const g = grown(d) * end;
      if (g <= 0.01) continue;
      const [x, y] = at(d, 0);
      s.mark(D.frost, x, y, z.radius * 1.12, [0.5, 0.76, 1], 0.95 * g, { seed: hash2(i, z.id, 1), add: 0.08 });
      if (i % 3 === 1) s.lamp(x, y, z.radius * 2, [0.35, 0.75, 1.25], 0.7 * g);
    }
    const rows = Math.round(l / 46);
    for (let i = 0; i <= rows; i++) for (const o of [-1, 1]) {
      const h = (k) => hash2(i, z.id, k + o);
      const d = ((i + (h(3) - 0.5) * 0.7) / rows) * l;
      const g = grown(d);
      const up = (1 + 0.28 * sin(g * PI)) * g * end; // they shoot out a little too far
      if (up <= 0.01) continue;
      const [x, y] = at(d, o * (z.radius - 18 + (h(5) - 0.5) * 34));
      s.thing('fx_ice', put(x, e.ground(x, y) - 7, y, yaw + (o > 0 ? 0 : PI) + (h(7) - 0.5) * 1.1, 0.2 + h(9) * 0.32, (h(11) - 0.5) * 0.3, 0.6 + h(13) * 0.36, (0.62 + h(15) * 0.72) * up), [1.05, 1, 0.98], 0.8);
      if (i % 2 === 0) { // low splinters in the middle, for those who look where they step
        const [px, pz] = at(d, o * z.radius * h(17) * 0.7);
        s.thing('fx_ice', put(px, e.ground(px, pz) - 5, pz, h(19) * 6, 0.3, 0.2, 0.3, (0.15 + h(21) * 0.16) * up), [1.05, 1, 0.98], 0.8);
      }
    }
    if (age < 0.4) for (let i = count(dt * 260); i > 0; i--) { const [x, y] = at(min(l, (age / 0.2) * l) * random(), rnd(-1, 1) * z.radius); e.bit(x, e.ground(x, y) + 10, y, { kind: random() < 0.4 ? P.star : P.chip, c: [0.8, 1.3, 1.8], r: rnd(3, 6), vx: rnd(-60, 60), vz: rnd(-60, 60), vy: rnd(80, 280), g: 620, life: 0.6, spin: 8, add: 0.4 }); }
    if (random() < dt * 24 * end) { const [x, y] = at(random() * l, rnd(-1, 1) * z.radius); e.bit(x, e.ground(x, y) + 12, y, { kind: P.smoke, c: PALE, a: 0.3, r: rnd(20, 36), vx: rnd(-14, 14), vz: rnd(-14, 14), vy: rnd(6, 26), life: 1.3, grow: 24, drag: 0.4, add: 0.25 }); }
    if (random() < dt * 12 * end) { const [x, y] = at(random() * l, rnd(-1, 1) * z.radius); e.bit(x, e.ground(x, y) + rnd(20, 70), y, { kind: P.star, c: [1.2, 1.8, 2.4], r: rnd(4, 8), vy: 10, life: 0.6 }); }
  },
  /** Macropyre: the ground itself burns, highest along the edges, so that nobody has to guess where it ends. */
  macropyre(e, s, z, left, age, now, dt) {
    const { l, at } = along(z);
    const end = clamp(left / 0.8);
    const reach = -z.radius + (l + 2 * z.radius) * out3(clamp(age / 0.5)); // the fire runs away from him
    if (!z.landed) {
      z.landed = 1;
      e.g.shake(8);
      e.show3(left + 5, (q, k) => { for (let d = 0; d <= l; d += 160) q.mark(D.scorch, ...at(d, 0), z.radius * 1.25, [0.02, 0.012, 0.01], 0.85 * min(1, k * 14) * min(1, ((1 - k) * (left + 5)) / 3), { seed: hash2(d, z.id, 1), add: 0 }); });
    }
    const steps = Math.round(l / 118);
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * l;
      const g = clamp((reach - d) / 140) * end;
      if (g <= 0.01) continue;
      const [x, y] = at(d, 0);
      s.mark(D.splat, x, y, z.radius * 1.18, [0.95, 0.2, 0.02], 0.5 * g, { seed: hash2(i, z.id, 2), turn: i * 1.7, add: 0.35 });
      if (i % 2 === 0) s.mark(D.cracks, x, y, z.radius * 1.05, [2.4, 0.8, 0.12], g, { x: 10, y: 0.7 + 0.2 * sin(now * 2.4 + i), t: 1, seed: hash2(i, z.id, 3) });
      if (i % 3 === 1) s.lamp(x, y, z.radius * 1.7, [2.5, 0.85, 0.2], (0.75 + 0.12 * sin(now * 13 + i * 2)) * g);
    }
    // flames in rows across it; at both ends it is round
    const rows = Math.round((l + 1.7 * z.radius) / 50);
    for (let i = 0; i <= rows; i++) {
      const d = -0.85 * z.radius + (i / rows) * (l + 1.7 * z.radius);
      const g = clamp((reach - d) / 90) * end;
      if (g <= 0.01) continue;
      const out = max(0, -d, d - l);
      const wide = sqrt(max(0, z.radius ** 2 - out ** 2));
      for (let j = -2; j <= 2; j++) {
        const h = (k) => hash2(i * 7 + j, z.id, k);
        const edge = Math.abs(j) === 2;
        const [x, y] = at(d + (h(1) - 0.5) * 34, wide * (edge ? Math.sign(j) * (0.9 + h(2) * 0.1) : j * 0.46 + (h(2) - 0.5) * 0.3));
        const r = (edge ? 62 : 38) * (0.7 + h(3) * 0.6) * (0.4 + 0.6 * g) * (1 + 0.12 * sin(now * (5 + h(4) * 4) + i + j));
        const y0 = e.ground(x, y);
        s.dot(x, y0 + r * 0.66, y, r, h(5) < 0.35 ? EMBER : FIRE, (0.9 + 0.16 * sin(now * (2 + h(6) * 3) + h(7) * 6)) * min(1, g * 1.4), P.flame, { seed: h(8), add: 0.18 });
        if (edge) s.dot(x, y0 + r * 0.4, y, r * 1.5, [1.9, 0.55, 0.08], 0.3 * g, P.glow);
      }
    }
    for (let i = count(dt * 46 * end); i > 0; i--) { const d = random() * min(l, max(0, reach)); const [x, y] = at(d, rnd(-1, 1) * z.radius); e.bit(x, e.ground(x, y) + rnd(10, 60), y, { kind: P.spark, stretch: 4, c: [3, 1.5, 0.35], r: rnd(1.8, 3), vx: rnd(-24, 24), vz: rnd(-24, 24), vy: rnd(90, 260), life: rnd(0.6, 1.2), drag: 0.5 }); }
    if (random() < dt * 9 * end) { const [x, y] = at(random() * l, rnd(-0.9, 0.9) * z.radius); e.bit(x, e.ground(x, y) + 60, y, { kind: P.smoke, c: [0.06, 0.05, 0.05], a: 0.32, r: rnd(22, 38), vy: rnd(60, 120), life: 1.5, grow: 34, drag: 0.4, add: 0 }); }
  },
};
/** A zone that is a line: how long it is, the point d units along it and o units to its side, and which way the side is. */
function along(z) {
  const [dx, dy] = [z.x2 - z.x, z.y2 - z.y];
  const l = hypot(dx, dy) || 1;
  const [c, n] = [dx / l, dy / l];
  return { l, at: (d, o) => [z.x + c * d - n * o, z.y + n * d + c * o], yaw: atan2(-n, c) };
}
const mixHeat = (k) => [2.1 + k * 0.4, lerp(1, 0.28, k), lerp(0.28, 0.08, k)];

// --- what belongs to a unit: by hero (or kind and type), and by the effect it is under ---------------------------------

/** A point of the sculpted figure (model.info[name] on the bone `bone`), in the world. */
function pointOf(fig, name, bone) {
  const p = fig.model.info[name];
  if (!p) return null;
  fig.extra ??= {};
  fig.extra[name] ??= fig.sk.relative(bone, p);
  return fig.solver.point(bone, fig.extra[name], [0, 0, 0]);
}

const BODY = {
  /** A lamp that blinks: slowly while it waits, like mad once somebody has stepped on it. */
  mine(e, s, u, fig, { often, now, y }) {
    const p = [u.px + 2, y + 31, u.py + 1];
    if (u.level < 2) {
      const k = max(0, sin(now * 3.4 + u.id)) ** 6;
      if (k > 0.03) s.dot(...p, 15 + 9 * k, [2.6, 0.5, 0.25], k, P.glow);
      return;
    }
    const k = 0.5 + 0.5 * sin(now * 44);
    s.lamp(u.px, u.py, 210, [2.6, 0.5, 0.18], 0.5 + 0.7 * k);
    s.dot(...p, 24 + 16 * k, [3.2, 0.9, 0.35], 1, P.flare, { seed: (now * 7) % 1 });
    if (often(60)) e.bit(...p, { kind: P.spark, stretch: 4, c: [3, 1.9, 0.6], r: 2.4, vx: rnd(-130, 130), vy: rnd(30, 220), vz: rnd(-130, 130), life: 0.3, g: 420 });
  },
  /** The fuse of the bomb in his hand never stops burning, and the lamps on his vest and detonator blink, faster and faster. */
  kettle(e, s, u, fig, { often, now }) {
    const beat = (now % 9) / 9; // in time with what he does when he stands around
    for (const [name, bone, o] of [['vest', 'chest', 0], ['plunger', 'handL', 0.5]]) {
      const l = pointOf(fig, name, bone);
      const on = sin((now * 2 + 9 * beat * beat * 0.7 + o) * TAU);
      if (l && on > 0.4) s.dot(...l, 7 + 5 * on, [3.2, 0.6, 0.3], on, P.glow);
    }
    if (!holds(fig, 'arrow')) return;
    const p = pointOf(fig, 'steam', 'arrow');
    if (!p) return;
    s.dot(...p, 10 + 3 * sin(now * 31), [3, 1.7, 0.6], 0.9, P.flare, { seed: (now * 5) % 1 });
    if (often(22)) e.bit(...p, { kind: P.spark, stretch: 4, c: [3, 1.9, 0.6], r: 1.8, vx: rnd(-70, 70), vy: rnd(20, 120), vz: rnd(-70, 70), life: 0.28, g: 360 });
    if (often(6)) e.bit(...p, { kind: P.smoke, c: [0.45, 0.42, 0.4], a: 0.28, r: rnd(4, 7), vy: rnd(24, 44), life: 0.9, grow: 12, add: 0 });
  },
  /** The censer smokes. Around it the aura, once it is learned. */
  mycel(e, s, u, fig, { often }) {
    const p = pointOf(fig, 'censer', 'hips');
    if (p && often(8)) e.bit(p[0], p[1] + 6, p[2], { kind: P.smoke, c: random() < 0.4 ? [0.16, 0.34, 0.3] : [0.2, 0.11, 0.34], a: 0.4, r: rnd(5, 9), vx: rnd(-8, 8), vz: rnd(-8, 8), vy: rnd(14, 34), life: 1.5, grow: 14, drag: 0.3, add: 0.25 });
    if (!u.hasBuff('slow_decay:own')) return; // not learned yet
    s.mark(D.ring, u.px, u.py, 700, [0.75, 0.45, 1.3], 0.3, { x: 60, y: 2.5, z: 0.02, add: 0.6 });
    if (often(9)) { const [px, pz] = spot(660); const [x, z] = [u.px + px, u.py + pz]; e.bit(x, e.ground(x, z) + 8, z, { kind: P.glow, c: random() < 0.6 ? VIOLET : TEAL, a: 0.7, r: rnd(3, 6), vy: rnd(18, 44), vx: rnd(-10, 10), vz: rnd(-10, 10), life: 1.8, drag: 0.2 }); }
  },
  hulda(e, s, u, fig, { often }) { // a star falls off the club now and then
    if (often(3)) { const a = e.tipOf(u); e.bit(a[0] + rnd(-8, 8), a[1] + rnd(-4, 12), a[2] + rnd(-8, 8), { kind: P.star, c: GOLD, r: rnd(4, 7), vy: rnd(-30, 20), vx: rnd(-16, 16), vz: rnd(-16, 16), life: 0.9, drag: 0.6 }); }
  },
  straw(e, s, u, fig, { often, now }) {
    if (!often(5)) return;
    const a = e.tipOf(u);
    const b = [a[0] + rnd(-34, 34), a[1] + rnd(-30, 26), a[2] + rnd(-34, 34)];
    e.show3(0.1, (q, k) => lightning(q, a, b, BLUE, 1.6, 1 - k, now + a[0]));
  },
  /** The soul fire that burns in his ribs: sparks rise from it, and a little from the eyes. */
  tallow(e, s, u, fig, { often }) {
    if (often(9)) { const p = fig.joint('chest', [0, 0, 0]); cold(e, p[0] + rnd(-6, 6), p[1] + rnd(4, 16), p[2] + rnd(-6, 6), rnd(6, 9), { vy: rnd(30, 70) }); }
    if (!often(3)) return;
    const h = fig.joint('head', [0, 0, 0]);
    cold(e, h[0] + rnd(-5, 5), h[1] + rnd(10, 16), h[2] + rnd(2, 9), 4, { vy: rnd(14, 34) });
  },
  hopscotch(e, s, u, fig, { top, y, now, often }) {
    if (often(4)) { const [px, pz] = spot(26); e.bit(u.px + px, y + rnd(8, 26), u.py + pz, { kind: P.star, c: [1.9, 1.6, 0.8], r: rnd(4, 7), vy: rnd(-24, -6), life: 0.9, drag: 0.3 }); }
    if (!u.hasBuff('curtain_call')) return;
    for (let i = 0; i < 4; i++) { // small moons circle around her while the big one is dark
      const a = now * 3.4 + (i * TAU) / 4;
      const r = 62 + 6 * sin(now * 2 + i);
      s.thing('fx_glaive', put(u.px + cos(a) * r, y + top * 0.5 + 12 * sin(now * 2.6 + i * 1.6), u.py + sin(a) * r, now * 16 + i, 0.24, 0, 1.05), [1, 1.05, 1.2], 2);
    }
  },
  /** The lantern on his staff never quite keeps its light to itself. While he channels, it goes over to the ward. */
  witch_doctor(e, s, u, fig, { often, now }) {
    const a = e.tipOf(u);
    if (often(7)) e.bit(a[0] + rnd(-6, 6), a[1] + rnd(-2, 10), a[2] + rnd(-6, 6), { kind: P.flame, turn: 0, c: WISP, a: 0.8, r: rnd(5, 9), vy: rnd(24, 60), life: 0.5, grow: -8 });
    if (!u.has(F.CHANNEL)) return;
    s.mark(D.circle, u.px, u.py, 96, WISP, 0.7, { x: 1.2, add: 0.6 });
    let ward = null;
    for (const w of e.g.state.ents.values()) if (w.type === 'death_ward' && w.team === u.team) ward = w;
    if (!ward) return;
    const b = e.unitMid(ward, 0.72);
    s.ribbon(Array.from({ length: 12 }, (_, i) => { const q = i / 11; return [lerp(a[0], b[0], q), lerp(a[1], b[1], q) + 26 * sin(q * PI) + 5 * sin(q * 9 - now * 7) * sin(q * PI), lerp(a[2], b[2], q)]; }), 11, WISP, (q) => 0.55 * sin(q * PI) ** 0.5, R.stream);
  },
  /** Its faces glow, lights climb around the stake, and a ring shows how far it reaches. */
  death_ward(e, s, u, fig, { y, often, now }) {
    s.mark(D.ring, u.px, u.py, u.reach ?? 625, [0.55, 1.5, 0.2], 0.5, { x: 56, y: 3, z: 0.03, add: 0.6 });
    s.mark(D.circle, u.px, u.py, 74, WISP, 0.6, { x: -0.8, add: 0.6 });
    s.lamp(u.px, u.py, 330, WISP, 0.5 + 0.08 * sin(now * 7));
    if (!often(16)) return;
    const a = random() * TAU;
    e.bit(u.px + cos(a) * 34, y + rnd(4, 30), u.py + sin(a) * 34, { kind: P.flame, turn: 0, c: WISP, r: rnd(7, 13), vx: -sin(a) * 60, vz: cos(a) * 60, vy: rnd(70, 150), life: rnd(0.5, 0.9), drag: 0.7, grow: -7 });
  },
  /** One mouth steams with cold, the other one smokes. Before a spell both of them draw breath. */
  jakiro(e, s, u, fig, { often }) {
    const [a, b] = [fig.tip([0, 0, 0], 0), fig.tip([0, 0, 0], 1)];
    const c = u.casting;
    const deep = c && c.point > 0 && e.g.state.rt - c.t < c.point ? 9 : 1;
    for (let i = often(5 * deep) ? 1 : 0; i > 0; i--) e.bit(a[0] + rnd(-5, 5), a[1] + rnd(-4, 4), a[2] + rnd(-5, 5), { kind: random() < 0.35 ? P.flake : P.smoke, c: PALE, a: 0.4, r: rnd(4, 8), vx: cos(u.angle) * 34, vz: sin(u.angle) * 34, vy: rnd(-16, 10), life: 0.8, grow: 12, drag: 0.8, add: 0.35 });
    if (often(6 * deep)) e.flame(b[0] + rnd(-4, 4), b[2] + rnd(-4, 4), b[1] - 2, 6 + deep * 0.5);
    if (deep === 1) return;
    s.dot(...a, 26, FROST, 0.8, P.glow);
    s.dot(...b, 26, LAVA, 0.8, P.glow);
  },
};
/** Does the figure hold its missile at the moment? While it flies the hand is empty. */
const holds = (fig, bone) => fig.pose.s[fig.sk.index[bone]] > 0.5;

const BUFF = {
  sticky_stew(e, s, u, b, { y, often }) {
    for (let i = 0; i < 7; i++) { // threads of glue from the ground to the legs
      const a = i * 0.9 + u.id;
      s.ribbon([[u.px + cos(a) * 50, y + 2, u.py + sin(a) * 50], [u.px + cos(a) * 34, y + 9, u.py + sin(a) * 34], [u.px + cos(a + 0.2) * 18, y + 40 + (i % 3) * 8, u.py + sin(a + 0.2) * 18]], (q) => 9 - q * 6.4, [0.95, 0.78, 0.09], 0.95, R.solid);
    }
    if (often(7)) e.bit(u.px + rnd(-34, 34), y + 8, u.py + rnd(-34, 34), { kind: P.ring, c: [1.1, 0.9, 0.12], r: rnd(5, 9), vy: 24, life: 0.6, add: 0.1 });
  },
  dormancy(e, s, u, b, { y, top, often, now }) {
    s.mark(D.ring, u.px, u.py, 600, [0.3, 1.1, 0.95], 0.5, { x: 50, y: 3, z: -0.03, add: 0.6 });
    for (let i = 0; i < 4; i++) { // lost souls circle around him
      const at = (q) => { const a = now * 2.1 + i * 1.571 - q * 1.15; const r = 50 + 8 * sin(now * 1.3 + i); return [u.px + cos(a) * r, y + top * (0.24 + 0.17 * i) + sin(now * 2 + i * 2 - q * 2) * 12, u.py + sin(a) * r]; };
      s.ribbon(Array.from({ length: 9 }, (_, j) => at(j / 8)), (q) => 15 * (1 - q), TEAL, (q) => (1 - q) * 0.8, R.beam);
      s.dot(...at(0), 21, [0.7, 2.1, 1.8], 0.9, P.glow);
    }
    s.lamp(u.px, u.py, 260, [0.25, 0.9, 0.75], 1);
    if (often(14)) { const [px, pz] = spot(60); e.bit(u.px + px, y + rnd(4, 30), u.py + pz, { kind: P.smoke, c: [0.14, 0.42, 0.38], a: 0.35, r: rnd(12, 20), vy: rnd(24, 60), life: 1.1, grow: 18, drag: 0.4, add: 0.4 }); }
  },
  'hot_wax:burn': (e, s, u, b, { y, top, often }) => {
    s.lamp(u.px, u.py, 180, [0.45, 0.8, 2.1], 0.7);
    for (let i = often(24); i > 0; i--) cold(e, u.px + rnd(-19, 19), y + rnd(8, top * 0.8), u.py + rnd(-19, 19), 12);
  },
  treacle(e, s, u, b, { y, top, often }) {
    s.lamp(u.px, u.py, 170, [1.9, 0.75, 0.18], 0.55);
    if (often(13)) e.flame(u.px + rnd(-18, 18), u.py + rnd(-18, 18), y + rnd(6, top * 0.7), 11);
    if (often(9)) e.bit(u.px + rnd(-20, 20), y + rnd(20, top * 0.8), u.py + rnd(-20, 20), { kind: P.flake, c: [1.6, 0.55, 0.05], r: rnd(3, 6), g: 260, life: 0.8, add: 0.3 });
  },
  ink_cloud(e, s, u, b, { y, top, often }) { if (often(9)) e.bit(u.px + rnd(-14, 14), y + top * 0.85, u.py + rnd(-14, 14), { kind: P.smoke, c: STINK, a: 0.7, r: rnd(12, 20), vy: 16, life: 0.7, grow: 12, add: 0 }); },
  poison_darts(e, s, u, b, { y, top, often }) {
    if (often(3 + 3 * b.stacks)) e.bit(u.px + rnd(-20, 20), y + rnd(10, top * 0.8), u.py + rnd(-20, 20), { kind: random() < 0.5 ? P.ring : P.glow, c: VENOM, a: 0.85, r: rnd(3, 6 + b.stacks * 0.5), vy: rnd(20, 50), life: 0.8, drag: 0.6 });
  },
  deep_thorn(e, s, u, b, { y, mid, top, often, now }) {
    // the venom crawls around the body and drips
    const at = (q) => { const a = now * 2.6 - q * 5.6; const r = 27 - q * 6; return [u.px + cos(a) * r, y + top * (0.8 - q * 0.62), u.py + sin(a) * r]; };
    s.ribbon(Array.from({ length: 16 }, (_, j) => at(j / 15)), (q) => 10 * (1 - q * 0.7), [0.75, 1.7, 0.12], (q) => 0.95 * (1 - q * 0.6), R.solid);
    s.dot(...at(0), 24, [1.2, 2.2, 0.3], 0.9, P.glow);
    s.lamp(u.px, u.py, 200, [0.8, 1.5, 0.2], 0.6);
    if (often(18)) e.bit(mid[0] + rnd(-18, 18), mid[1] + rnd(-20, 26), mid[2] + rnd(-18, 18), { kind: P.flake, c: random() < 0.3 ? PINK : VENOM, r: rnd(3, 6), g: 420, vy: 20, life: 0.7, add: 0.3 });
    if (often(5)) e.bit(mid[0] + rnd(-14, 14), mid[1] + 20, mid[2] + rnd(-14, 14), { kind: P.smoke, c: [0.3, 0.55, 0.08], a: 0.4, r: rnd(10, 16), vy: 44, life: 1, grow: 18, add: 0.25 });
  },
  thornskin(e, s, u, b, { mid, often }) { if (often(8)) e.bit(mid[0] + rnd(-20, 20), mid[1] + rnd(-24, 24), mid[2] + rnd(-20, 20), { kind: P.flake, c: VENOM, r: rnd(3, 5), vy: 30, g: 340, life: 0.7, add: 0.25 }); },
  frenzy(e, s, u, b, { y, top, often, now }) {
    s.lamp(u.px, u.py, 220, [1.8, 0.25, 0.08], 0.35 + 0.2 * sin(now * 14));
    if (often(26)) e.bit(u.px + rnd(-26, 26), y + rnd(20, top), u.py + rnd(-26, 26), { kind: P.spark, stretch: 6, c: [2.8, 0.5, 0.2], r: 3, vy: rnd(60, 180), life: 0.35 });
  },
  too_angry(e, s, u, b, { y, top, often, now }) {
    s.mark(D.ring, u.px, u.py, 62, [2.2, 0.3, 0.1], 0.8, { x: 9, y: 3.5, z: 0.5, add: 0.7 });
    s.lamp(u.px, u.py, 280, [2.2, 0.25, 0.06], 0.4 + 0.12 * sin(now * 9));
    // the stars on his back burn red and throw sparks
    for (let i = often(30); i > 0; i--) { const [px, pz] = spot(26); e.bit(u.px - cos(u.angle) * 14 + px, y + top * rnd(0.6, 0.95), u.py - sin(u.angle) * 14 + pz, { kind: random() < 0.35 ? P.star : P.spark, stretch: 4, c: random() < 0.3 ? GOLD : [2.8, 0.45, 0.15], r: rnd(3, 6), vx: rnd(-30, 30), vz: rnd(-30, 30), vy: rnd(60, 170), life: 0.55, drag: 0.8 }); }
  },
  curtain_call(e, s, u) {
    // the sun is gone: night around her, with a bright edge
    s.mark(D.fumes, u.px, u.py, 675, [0.012, 0.02, 0.085], 0.95, { add: 0 });
    s.mark(D.ring, u.px, u.py, 675, [0.6, 0.9, 1.9], 0.8, { x: 64, y: 3.5, z: 0.06, add: 0.6 });
    s.lamp(u.px, u.py, 420, MOON, 0.22);
  },
  pep_pie(e, s, u, b, { y, top, often }) {
    if (often(9)) e.bit(u.px + rnd(-22, 22), y + rnd(4, top * 0.7), u.py + rnd(-22, 22), { kind: P.spark, stretch: 5, c: random() < 0.4 ? GOLD : RAGE, r: rnd(2.4, 3.6), vy: rnd(70, 150), life: 0.5 });
    if (often(2)) e.bit(u.px + rnd(-20, 20), y + rnd(20, top), u.py + rnd(-20, 20), { kind: P.star, c: GOLD, r: rnd(5, 8), vy: 40, life: 0.7 });
  },
  brine_jet(e, s, u, b, { y, top, often }) { if (often(9)) e.bit(u.px + rnd(-20, 20), y + rnd(20, top * 0.8), u.py + rnd(-20, 20), { kind: P.flake, c: [0.5, 0.85, 1.05], r: rnd(2, 4), g: 420, life: 0.6, add: 0.2 }); },
  bright_flare(e, s, u, b, { y, top, now }) { s.dot(u.px, y + top + 6, u.py, 20 + 4 * sin(now * 16), [2.4, 2, 1], 0.9, P.flare, { seed: 0.3, turn: now * 2 }); },
  voodoo_restoration(e, s, u, b, { often }) {
    s.mark(D.ring, u.px, u.py, 650, HEAL, 0.34, { x: 50, y: 2.5, z: 0.03, add: 0.6 });
    s.mark(D.circle, u.px, u.py, 84, HEAL, 0.5, { x: 0.5, add: 0.6 });
    if (often(10)) { const [px, pz] = spot(600); const [x, z] = [u.px + px, u.py + pz]; e.bit(x, e.ground(x, z) + 6, z, { kind: random() < 0.5 ? P.leaf : P.star, c: random() < 0.5 ? [0.3, 0.75, 0.16] : HEAL, r: rnd(4, 7), vx: rnd(-14, 14), vz: rnd(-14, 14), vy: rnd(30, 70), life: 1.4, drag: 0.3, spin: 3, add: 0.4 }); }
  },
  'voodoo_restoration:heal': (e, s, u, b, { y, top, often, now }) => {
    s.mark(D.circle, u.px, u.py, 58, HEAL, 0.34 + 0.1 * sin(now * 5 + u.id), { x: 0.7, add: 0.6 });
    if (often(11)) { const a = random() * TAU; e.bit(u.px + cos(a) * 32, y + rnd(4, top * 0.7), u.py + sin(a) * 32, { kind: random() < 0.4 ? P.leaf : P.star, c: HEAL, r: rnd(7, 12), vy: rnd(50, 100), life: 1, drag: 0.4, spin: 4, add: 0.5 }); }
  },
  /** One pin for every time the curse will still strike. */
  maledict(e, s, u, b, { y, top, often, now }) {
    for (let i = 0; i < b.stacks; i++) {
      const a = now * 1.1 + (i * TAU) / 3;
      const p = (r) => [u.px + cos(a) * r, y + top * 0.62 + 6 * sin(now * 2.4 + i * 2) + (r - 20) * 0.35, u.py + sin(a) * r];
      s.ribbon([p(20), p(50)], (q) => 1.4 + q * 1.4, [1.5, 1.5, 1.8], 1, R.solid);
      s.dot(...p(52), 6.5, [2.2, 0.35, 1.2], 1, P.flake, { add: 0.15 });
      s.dot(...p(52), 14, CURSE, 0.5, P.glow);
    }
    if (often(7)) e.bit(u.px + rnd(-20, 20), y + rnd(4, 30), u.py + rnd(-20, 20), { kind: P.smoke, c: [0.26, 0.07, 0.38], a: 0.45, r: rnd(9, 15), vy: rnd(20, 50), life: 1, grow: 16, drag: 0.5, add: 0.25 });
  },
  paralyzing_cask(e, s, u, b, { y, top, often }) { if (often(16)) e.bit(u.px + rnd(-24, 24), y + top * rnd(0.6, 1.1), u.py + rnd(-24, 24), { kind: P.smoke, c: POWDER[Math.floor(random() * 3)], a: 0.45, r: rnd(6, 11), vy: -rnd(20, 60), life: 0.8, grow: 10, drag: 0.6, add: 0.25 }); },
  ice_path(e, s, u, b, { y }) {
    s.mark(D.frost, u.px, u.py, 64, [0.5, 0.8, 1], 0.9, { add: 0.1, seed: 0.4 });
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + u.id; s.thing('fx_ice', put(u.px + cos(a) * 30, y - 6, u.py + sin(a) * 30, PI / 2 - a, 0.3, 0, 0.36, 0.36 + hash2(i, u.id) * 0.34), [1, 1, 1], 1.2); }
    s.lamp(u.px, u.py, 190, [0.4, 0.8, 1.3], 0.9);
  },
  'dual_breath:ice': (e, s, u, b, { y, top, often }) => { if (often(10)) e.bit(u.px + rnd(-22, 22), y + rnd(10, top * 0.9), u.py + rnd(-22, 22), { kind: random() < 0.3 ? P.star : P.flake, c: [0.9, 1.4, 1.9], r: rnd(2.5, 5), vy: -rnd(20, 60), life: 0.8, drag: 0.4 }); },
  dual_breath(e, s, u, b, o) { burning(e, s, u, o, 9); },
  liquid_fire(e, s, u, b, o) {
    burning(e, s, u, o, u.isBuilding ? 30 : 13);
    if (o.often(8)) e.bit(u.px + rnd(-0.7, 0.7) * u.radius, o.y + rnd(0.3, 0.8) * o.top, u.py + rnd(-0.7, 0.7) * u.radius, { kind: P.flake, c: LAVA, r: rnd(3, 6), g: 300, life: 0.8, add: 0.5 });
  },
  macropyre(e, s, u, b, o) { burning(e, s, u, o, 22); },
};
/** Flames all over a body, or a building: n per second. */
function burning(e, s, u, { y, top, often }, n) {
  s.lamp(u.px, u.py, 170 + u.radius, [2.2, 0.8, 0.18], 0.6);
  if (often(n)) e.flame(u.px + rnd(-0.8, 0.8) * u.radius, u.py + rnd(-0.8, 0.8) * u.radius, y + rnd(6, top * 0.7), u.isBuilding ? 24 : 13);
}

export const AURAS3 = { body: BODY, buff: BUFF };

/** What an effect does to the colour of a body: tint and light around the edges, each [r, g, b, how much]. */
export const BUFF_LOOK = {
  dormancy: { tint: [0.5, 1.25, 1.1, 0.4], rim: [0.3, 1.5, 1.25, 0.7] }, sticky_stew: { tint: [0.95, 0.8, 0.2, 0.34] }, treacle: { tint: [1.1, 0.55, 0.1, 0.32] }, ink_cloud: { tint: [0.42, 0.5, 0.06, 0.45] },
  'hot_wax:burn': { tint: [0.6, 0.85, 1.5, 0.34], rim: [0.6, 1.1, 2.4, 0.5] }, hot_wax: { tint: [0.65, 0.9, 1.6, 0.55] }, poison_darts: { tint: [0.6, 1.2, 0.2, 0.26] }, deep_thorn: { tint: [0.7, 1.35, 0.2, 0.42], rim: [0.9, 1.9, 0.2, 0.6] }, brine_jet: { tint: [0.45, 0.8, 1.05, 0.3] },
  maledict: { tint: [0.95, 0.4, 1.3, 0.3], rim: [1.3, 0.25, 1.7, 0.55] }, paralyzing_cask: { tint: [1.2, 0.85, 0.5, 0.34] }, ice_path: { tint: [0.55, 0.9, 1.5, 0.55] }, 'dual_breath:ice': { tint: [0.5, 0.8, 1.35, 0.32] },
  dual_breath: { rim: [1.9, 0.6, 0.1, 0.5] }, liquid_fire: { tint: [1.3, 0.5, 0.12, 0.26], rim: [2, 0.65, 0.1, 0.5] }, macropyre: { tint: [1.4, 0.45, 0.1, 0.36], rim: [2.3, 0.7, 0.1, 0.7] },
  barnacled_shell: { tint: [0.5, 0.75, 0.7, 0.35], rim: [0.7, 1.5, 1.4, 0.7] },
  frenzy: { rim: [1.5, 0.18, 0.03, 0.5], tint: [0.8, 0.09, 0.07, 0.3] }, too_angry: { rim: [1.7, 0.15, 0.02, 0.8], tint: [0.72, 0.035, 0.02, 0.66] },
};

// --- one entry per effect of the server ----------------------------------------------------------------------------------

/** Follow a unit for a while: draw(sparks, k, now, unit). */
const follow = (e, id, dur, draw) => e.show3(dur, (s, k, now) => { const u = e.unit(id); if (u) draw(s, k, now, u); });
/** The big scythe beside somebody: it turns around its foot, in the plane that the camera looks at. up, down: how far. */
const SCYTHE_UP = -0.86;
const SCYTHE_DOWN = 0.98;
const FOOT = [54, -26]; // where it stands: to the right, a little below the ground
const scythe = (e, x, z, turn, size, sway = 0) => put(x + FOOT[0], e.ground(x, z) + FOOT[1] + sway, z - 6, 0, -0.14, turn, size);
/** Where the point of its blade is then. */
const edgeOf = (e, x, z, turn, size = 1.2) => { const [bx, by] = [-116 * size, 118 * size]; return [x + FOOT[0] + bx * cos(turn) - by * sin(turn), e.ground(x, z) + FOOT[1] + bx * sin(turn) + by * cos(turn), z + 4]; };
/** Something flies in an arc from one point to another. */
const arc = (a, b, h, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k) + 4 * h * k * (1 - k), lerp(a[2], b[2], k)];

export const ORIGINAL_FX3 = {
  leap(e, x, z, p) {
    e.dust(x, z, 7, 20, 130);
    e.wave(x, z, 80, [0.9, 0.8, 0.6], 0.3, 0.6);
    setTimeout(() => { e.dust(p.x, p.y, 9, 24, 160); e.wave(p.x, p.y, 100, [0.9, 0.8, 0.6], 0.35, 0.7); }, p.d * 1000);
    play(e, 'leap', x, z);
  },
  bury(e, x, z) {
    e.dust(x, z, 8, 16, 90, '#7a5d40');
    e.chips(x, e.ground(x, z) + 10, z, 9, 230, '#6a4f34', 4);
    play(e, 'dig', x, z);
  },
  fuse(e, x, z, p) {
    e.show3(p.d, (s, k) => s.mark(D.area, x, z, p.r, mixHeat(k), 0.6 + 0.4 * k, { t: k, add: 0.6 }));
    play(e, 'fuse', x, z);
  },
  mineblast(e, x, z, p) {
    const y = e.ground(x, z);
    const big = p.big ?? 0;
    const q = big === 2 ? 1.7 : big ? 0.9 : 1;
    e.flash(x, y + 50, z, p.r * 0.85, [3.4, 1.9, 0.7], 0.3);
    e.wave(x, z, p.r, [2.8, 1, 0.25], 0.5, 1, 0.14);
    e.light(x, z, p.r * 3, [3.2, 1.4, 0.4], 0.6);
    e.show3(4.5, (s, k) => s.mark(D.scorch, x, z, p.r * 0.62, [0.02, 0.012, 0.01], 0.9 * min(1, (1 - k) * 2.4), { seed: (x * 0.017) % 1, add: 0 }));
    if (big !== 1) e.show3(0.5, (s, k) => s.ribbon([[x, y - 10, z], [x, y + 260 * q, z], [x, y + 460 * q, z]], (u) => p.r * 0.3 * (1 - k * 0.6) * (1 - u * 0.4), [2.8, 1, 0.22], (u) => (1 - u) * (1 - k), R.stream));
    for (let i = 0; i < 34 * q; i++) {
      const [px, pz] = spot(p.r * 0.7);
      const d = 1 - hypot(px, pz) / p.r;
      e.bit(x + px * 0.5, y + rnd(5, 40), z + pz * 0.5, { kind: P.flame, turn: 0, c: random() < 0.4 ? EMBER : FIRE, r: rnd(18, 46) * (0.6 + d), vx: px * 1.5, vz: pz * 1.5, vy: rnd(90, 460) * (0.4 + d), life: rnd(0.35, 0.85), drag: 1.9 });
    }
    for (let i = 0; i < 12 * q; i++) { const [px, pz] = spot(p.r * 0.5); e.bit(x + px, y + rnd(30, 90), z + pz, { kind: P.smoke, c: big === 1 ? [0.6, 0.57, 0.54] : [0.13, 0.1, 0.09], a: 0.55, r: rnd(30, 60), vx: px, vz: pz, vy: rnd(60, 170), life: rnd(1, 1.9), drag: 1, grow: 40, add: 0 }); }
    if (big !== 1) e.chips(x, y + 30, z, 14 * q, 520, '#8a8e9a', 6);
    e.chips(x, y + 10, z, 10 * q, 420, '#5d452f', 6);
    e.embers(x, y + 30, z, 26 * q, 620);
    e.g.shake(big === 2 ? 14 : 7);
    play(e, big === 2 ? 'bigblast' : 'mineblast', x, z);
  },
  /** A bomb full of glue, thrown to a spot; or what Riki sends over instead. */
  lob(e, x, z, p) {
    if (p.k === 'smoke') return fart(e, x, z, p);
    const u = e.unit(p.u);
    const a = u ? e.tipOf(u) : [x, e.ground(x, z) + 70, z];
    const b = [p.x, e.ground(p.x, p.y) + 6, p.y];
    const smoke = p.k === 'smoke';
    const h = smoke ? 50 : 170;
    const c = smoke ? [0.18, 0.1, 0.42] : GLUE;
    e.show3(p.d, (s, k, now) => {
      const at = arc(a, b, h, k);
      if (smoke) {
        s.dot(...at, 26, c, 1, P.flake, { add: 0 });
        s.dot(...at, 42, [0.4, 0.25, 1.1], 0.4, P.glow);
      } else {
        s.thing('fx_glue', put(...at, now * 5, now * 9, 0, 1.5), [1, 1, 1], 1.4);
        s.dot(...at, 46, [1.3, 1.05, 0.12], 0.35, P.glow);
      }
      s.ribbon(Array.from({ length: 6 }, (_, i) => arc(a, b, h, max(0, k - i * 0.045))), (q) => 16 * (1 - q), c, (q) => (1 - q) * 0.8, R.beam);
      if (random() < 0.5) e.bit(...at, { kind: P.flake, c, r: 4, g: 500, life: 0.5, add: 0 });
    });
  },
  glue(e, x, z, p) {
    const y = e.ground(x, z);
    e.show3(p.d + 0.7, (s, k) => {
      const a = min(1, (1 - k) * 4);
      s.mark(D.splat, x, z, p.r * 1.15, [0.42, 0.33, 0.03], a, { seed: (x * 0.031) % 1, add: 0 });
      s.mark(D.splat, x, z, p.r * 0.74, [0.9, 0.74, 0.07], a * 0.9, { seed: (z * 0.027) % 1, add: 0, turn: 1 });
      s.mark(D.ring, x, z, p.r, [1.4, 1.1, 0.16], a * 0.5, { y: 3, add: 0.5 });
      if (random() < 0.35) { const [px, pz] = spot(p.r * 0.75); e.bit(x + px, y + 4, z + pz, { kind: P.ring, c: [1.2, 1, 0.14], a: 0.8, r: rnd(4, 9), vy: 14, life: 0.5, add: 0.1 }); }
    });
    e.flash(x, y + 30, z, 110, [2.6, 1.9, 0.5], 0.18);
    e.spray(x, y + 12, z, 46, p.r * 1.7, { kind: P.flake, c: [0.95, 0.78, 0.08], r: 7, life: 0.6, g: 700, add: 0 }, 1);
    e.light(x, z, p.r * 1.4, [1.6, 1.2, 0.2], 0.35);
    play(e, 'splat', x, z);
  },
  /** Off he goes: a kick of flame against the ground, then a trail of fire and smoke behind him. */
  blastoff(e, x, z, p) {
    const y = e.ground(x, z);
    e.flash(x, y + 40, z, 170, [3.2, 1.9, 0.7], 0.22);
    e.wave(x, z, 150, [2.4, 1.1, 0.3], 0.35);
    e.show3(3, (s, k) => s.mark(D.scorch, x, z, 80, [0.02, 0.012, 0.01], 0.85 * min(1, (1 - k) * 2.4), { seed: (x * 0.017) % 1, add: 0 }));
    for (let i = 0; i < 18; i++) { const a = random() * TAU; const v = rnd(80, 260); e.bit(x, y + 14, z, { kind: P.smoke, c: i % 3 ? [0.5, 0.47, 0.44] : [0.16, 0.13, 0.12], a: 0.6, r: rnd(18, 34), vx: cos(a) * v, vz: sin(a) * v, vy: rnd(10, 90), life: rnd(0.7, 1.3), drag: 2.2, grow: 40, add: 0.03 }); }
    e.embers(x, y + 20, z, 20, 420);
    follow(e, p.u, 0.7, (s, k, now, u) => {
      if (!u.hop) return;
      const at = e.unitMid(u, 0.35);
      for (let i = 0; i < 3; i++) e.bit(at[0] + rnd(-9, 9), at[1] - 6, at[2] + rnd(-9, 9), { kind: P.flame, turn: 0, c: random() < 0.4 ? EMBER : FIRE, r: rnd(12, 22), vy: -rnd(120, 260), life: 0.35 });
      e.bit(...at, { kind: P.spark, stretch: 5, c: [3, 1.9, 0.6], r: 3, vx: rnd(-160, 160), vz: rnd(-160, 160), vy: -rnd(60, 240), life: 0.4, g: 300 });
      e.bit(...at, { kind: P.smoke, c: [0.55, 0.52, 0.48], a: 0.5, r: 16, vy: -40, life: 0.9, grow: 40, add: 0 });
      s.lamp(u.px, u.py, 300, [2.4, 1, 0.3], 1);
    });
    play(e, 'blastoff', x, z);
  },
  /** A ring of bad air that runs outwards, and feathers from his mantle in it. */
  pulse(e, x, z, p) {
    const y = e.ground(x, z);
    e.wave(x, z, p.r, [1, 0.5, 1.9], p.r / 1000, 1, 0.2);
    e.wave(x, z, p.r * 0.94, [0.3, 1.5, 1.2], p.r / 900, 0.9, 0.1);
    e.light(x, z, p.r * 1.5, [0.9, 0.5, 1.7], 0.6);
    e.show3(1.1, (s, k) => s.mark(D.fumes, x, z, p.r * out3(min(1, k * 2.2)), [0.2, 0.08, 0.4], 0.7 * (1 - k), { add: 0.2 }));
    for (let i = 0; i < 64; i++) { const a = random() * TAU; const v = p.r * rnd(1.3, 2.6); e.bit(x + cos(a) * 26, y + rnd(6, 50), z + sin(a) * 26, { kind: random() < 0.4 ? P.smoke : P.glow, c: random() < 0.5 ? VIOLET : TEAL, a: 0.7, r: rnd(4, 10), vx: cos(a) * v, vz: sin(a) * v, vy: rnd(0, 60), life: rnd(0.6, 1), drag: 2.3, grow: 8, add: 0.6 }); }
    const quills = Array.from({ length: 14 }, (_, i) => [i * 0.449 + rnd(-0.15, 0.15), p.r * rnd(0.6, 0.96), rnd(40, 110), rnd(5, 9), rnd(1.1, 1.6)]);
    e.show3(1.3, (s, k) => {
      for (const [a, r, h, spin, size] of quills) {
        const d = r * out3(min(1, k * 1.7));
        const [px, pz] = [x + cos(a) * d, z + sin(a) * d];
        const drop = h * (1 - k) ** 1.4 + 5;
        s.thing('fx_feather', put(px + sin(k * spin + a) * 10, e.ground(px, pz) + drop, pz, PI / 2 - a + sin(k * spin) * 0.9, 0.3 * sin(k * spin * 1.4), sin(k * spin) * 0.8, size * min(1, (1 - k) * 5)), [0.75, 0.75, 0.9], 1);
      }
    });
    play(e, 'pulse', x, z);
  },
  shroud(e, x, z) {
    const y = e.ground(x, z);
    e.wave(x, z, 200, [0.3, 1.3, 1.1], 0.6);
    e.spray(x, y + 50, z, 24, 170, { kind: P.glow, c: TEAL, r: 6, life: 1.2, drag: 1.2 });
    for (let i = 0; i < 12; i++) { const a = random() * TAU; e.bit(x + cos(a) * 20, y + rnd(10, 90), z + sin(a) * 20, { kind: P.smoke, c: [0.14, 0.42, 0.38], a: 0.5, r: rnd(18, 32), vx: cos(a) * 60, vz: sin(a) * 60, vy: rnd(10, 60), life: 1.1, grow: 30, drag: 1.2, add: 0.35 }); }
    play(e, 'shroud', x, z);
  },
  /** Reaper's Scythe, first half: chains of shadow hold the victim, and behind it the scythe is raised. */
  reaper(e, x, z, p) {
    follow(e, p.u, p.d, (s, k, now, u) => {
      const y = e.ground(u.px, u.py);
      const top = u.modelTop ?? 100;
      const g = out3(min(1, k * 3.4));
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047 + p.u;
        s.ribbon(Array.from({ length: 9 }, (_, j) => { const q = (j / 8) * g; const w = a + q * 3.4 + k * 1.4; const r = 50 * (1 - q * 0.55); return [u.px + cos(w) * r, y - 4 + q * top * 0.86, u.py + sin(w) * r]; }), (q) => 9 * (1 - q * 0.75), [0.5, 0.16, 0.95], 0.85, R.beam);
      }
      s.mark(D.circle, u.px, u.py, 105, [1.2, 0.35, 1.8], 0.9 * min(1, k * 6), { x: 0.8, add: 0.6 });
      s.mark(D.cracks, u.px, u.py, 120, [1.3, 0.25, 1.6], 0.9, { x: 9, y: 0.4 + k * 0.6, t: g, seed: 0.4 });
      // the last moment before the blow it leans back a little further
      const back = k > 0.86 ? (k - 0.86) / 0.14 : 0;
      s.thing('fx_scythe', scythe(e, u.px, u.py, SCYTHE_UP - 0.5 * (1 - g) - 0.26 * back, 0.25 + 0.95 * g, 6 * sin(now * 2.2)), [1, 1, 1], 1.2 + 1.4 * back);
      s.lamp(u.px, u.py, 260, [1.1, 0.3, 1.6], 0.5 + k);
      if (random() < 0.5) { const [px, pz] = spot(60); e.bit(u.px + px, y + 4, u.py + pz, { kind: P.glow, c: [1.3, 0.4, 1.9], r: rnd(4, 8), vy: rnd(30, 90), life: 0.8, drag: 0.4 }); }
      if (random() < 0.3) { const [px, pz] = spot(54); e.bit(u.px + px, y + 10, u.py + pz, { kind: P.smoke, c: [0.12, 0.05, 0.22], a: 0.5, r: rnd(14, 24), vy: rnd(20, 60), life: 0.9, grow: 20, add: 0.1 }); }
    });
    e.dust(x, z, 8, 30, 120, '#4a3d5a');
    play(e, 'reaper', x, z);
  },
  /** Second half: it falls. */
  reap(e, x, z) {
    const y = e.ground(x, z);
    const cut = [2.3, 1.1, 3];
    e.show3(0.62, (s, k) => {
      const q = min(1, k / 0.26); // the swing itself takes a sixth of a second
      const turn = lerp(SCYTHE_UP - 0.26, SCYTHE_DOWN, q * q * (3 - 2 * q));
      s.thing('fx_scythe', scythe(e, x, z, turn, 1.2 * (k < 0.55 ? 1 : max(0.01, 1 - (k - 0.55) / 0.45))), [1, 1, 1], 2.4 * (1 - k) + 0.6);
      const n = 14;
      const path = Array.from({ length: n }, (_, j) => edgeOf(e, x, z, lerp(turn, SCYTHE_UP - 0.26, (j / (n - 1)) * min(1, q * 1.3))));
      s.ribbon(path, (w) => 58 * (1 - w) + 4, cut, (w) => (1 - w) * (1 - k), R.beam);
      s.ribbon(path, (w) => 20 * (1 - w) + 2, [3, 2.6, 3.4], (w) => (1 - w) * (1 - k), R.beam);
    });
    setTimeout(() => {
      e.flash(x, y + 56, z, 190, [2.2, 0.6, 2.8], 0.3);
      e.wave(x, z, 230, [1.7, 0.35, 2.2], 0.6);
      e.light(x, z, 460, [1.7, 0.4, 2.2], 0.6);
      e.show3(1.1, (s, k) => s.mark(D.cracks, x, z, 170, [1.8, 0.35, 2.3], min(1, (1 - k) * 2), { x: 11, y: 1 - k, t: 1, seed: 0.4 }));
      e.spray(x, y + 60, z, 26, 330, { kind: P.spark, stretch: 6, c: cut, r: 4, life: 0.5, g: 260 }, 0.8);
      for (let i = 0; i < 9; i++) { const a = random() * TAU; e.bit(x + cos(a) * 16, y + rnd(20, 80), z + sin(a) * 16, { kind: P.smoke, c: [0.14, 0.06, 0.26], a: 0.6, r: rnd(18, 32), vx: cos(a) * 90, vz: sin(a) * 90, vy: rnd(40, 120), life: 1, grow: 30, drag: 1.4, add: 0.1 }); }
      e.dust(x, z, 10, 40, 170, '#4a3d5a');
      e.g.shake(6);
    }, 110);
    play(e, 'reap', x, z);
  },
  /** Fireblast: a burst of fire with a handful of stars from a wizard's robe in it. */
  firehit(e, x, z, p) {
    const y = e.ground(x, z);
    e.flash(x, y + 60, z, 190, [3.4, 1.9, 0.6], 0.26);
    e.wave(x, z, p.r * 1.25, [2.8, 1.1, 0.25], 0.42);
    e.light(x, z, 420, [3, 1.4, 0.4], 0.5);
    for (let i = 0; i < 24; i++) { const a = random() * TAU; const v = rnd(60, 260); e.bit(x + cos(a) * 10, y + rnd(20, 80), z + sin(a) * 10, { kind: P.flame, turn: 0, c: random() < 0.4 ? EMBER : FIRE, r: rnd(18, 38), vx: cos(a) * v, vz: sin(a) * v, vy: rnd(40, 280), life: rnd(0.35, 0.75), drag: 2 }); }
    e.spray(x, y + 60, z, 16, 340, { kind: P.star, c: GOLD, r: 12, life: 0.8, g: 120, drag: 1.6 }, 0.8);
    e.embers(x, y + 50, z, 26, 480);
    for (let i = 0; i < 5; i++) e.puff(x + rnd(-36, 36), z + rnd(-36, 36), y + 50, { c: '#3a322c', r: 24, vh: 70, a: 0.45 });
    e.show3(3, (s, k) => s.mark(D.scorch, x, z, 78, [0.02, 0.012, 0.01], 0.85 * min(1, (1 - k) * 2.4), { seed: (x * 0.013) % 1, add: 0 }));
    e.g.shake(4);
    play(e, 'firehit', x, z);
  },
  /** Ignite: the flask breaks, the oil burns. */
  ignite(e, x, z, p) {
    const y = e.ground(x, z);
    e.show3(2.8, (s, k) => {
      const a = min(1, (1 - k) * 2.5);
      s.mark(D.splat, x, z, p.r * 1.1, [0.1, 0.045, 0.015], a, { seed: (x * 0.023) % 1, add: 0 });
      s.mark(D.splat, x, z, p.r * 0.85, [1.9, 0.6, 0.06], a * 0.75 * (1 - k * 0.5), { seed: (z * 0.021) % 1, add: 0.35, turn: 2 });
      if (k < 0.7) for (let i = 0; i < 2; i++) { const [px, pz] = spot(p.r * 0.8); e.flame(x + px, z + pz, e.ground(x + px, z + pz) + 6, 15); }
      s.lamp(x, z, p.r * 1.5, [2.2, 0.85, 0.2], 0.8 * (1 - k));
    });
    e.wave(x, z, p.r, [2.4, 1, 0.2], 0.45);
    e.flash(x, y + 40, z, 150, [3.2, 1.7, 0.5], 0.22);
    e.spray(x, y + 20, z, 36, p.r * 1.9, { kind: P.flake, c: [1.9, 0.7, 0.05], r: 7, life: 0.6, g: 700, add: 0.4 }, 1);
    e.chips(x, y + 20, z, 9, 330, '#ffc46a', 4);
    e.light(x, z, p.r * 2, [2.4, 1, 0.2], 0.5);
    play(e, 'ignite', x, z);
  },
  /** A spark of rage jumps over from the ogre's fist. */
  bloodlust(e, x, z, p) {
    const [a, b] = [e.unit(p.a), e.unit(p.u)];
    if (!b) return;
    const own = p.a === p.u;
    const from = a ? e.unitMid(a, own ? 1.5 : 0.85) : [x, e.ground(x, z) + 90, z];
    const way = (u, k) => arc(from, e.unitMid(u, 0.75), own ? 0 : 90, k);
    e.show3(0.3, (s, k, now) => {
      const u = e.unit(p.u) ?? b;
      s.ribbon(Array.from({ length: 7 }, (_, i) => way(u, max(0, k - i * 0.05))), (q) => 20 * (1 - q), RAGE, (q) => 1 - q, R.beam);
      s.dot(...way(u, k), 44, RAGE, 1, P.flare, { seed: (now * 5) % 1, turn: now * 9 });
      s.dot(...way(u, k), 16, [3.2, 2.4, 1.4], 1, P.glow);
    });
    setTimeout(() => {
      const u = e.unit(p.u) ?? b;
      const y = e.ground(u.px, u.py);
      const m = e.unitMid(u, 0.6);
      e.flash(...m, 130, RAGE, 0.24);
      e.wave(u.px, u.py, 115, RAGE, 0.45);
      e.light(u.px, u.py, 300, RAGE, 0.4);
      // two bands of light wind their way up the body
      follow(e, p.u, 0.55, (s, k, now, w) => {
        for (const o of [0, PI]) s.ribbon(Array.from({ length: 12 }, (_, j) => { const q = max(0, out3(k) - j * 0.045); const t = o + q * 9; return [w.px + cos(t) * 34, y + 6 + q * (w.modelTop ?? 100), w.py + sin(t) * 34]; }), (q) => 15 * (1 - q), o ? GOLD : RAGE, (q) => (1 - q) * (1 - k * k), R.beam);
      });
      e.spray(...m, 12, 210, { kind: P.star, c: GOLD, r: 9, life: 0.7 });
      play(e, 'bloodlust', u.px, u.py);
    }, 300);
  },
  lucky(e, x, z, p) {
    follow(e, p.u, 1.3, (s, k, now, u) => {
      const top = e.unitMid(u, 1)[1] + 74; // above name and health
      for (let i = 0; i < p.n; i++) {
        const o = (i - (p.n - 1) / 2) * 44;
        const h = 60 * Math.abs(sin(min(1, k * 1.6) * PI * 2)) * (1 - min(1, k * 1.6));
        const spin = (1 - min(1, k * 1.6)) * 14;
        s.thing('fx_die', put(u.px + o, top + 14 + h, u.py, spin * 0.8 + 0.4, spin + 0.5, spin * 0.6, 1.15 * min(1, (1 - k) * 5)), [1, 1, 1], 1.3);
      }
      s.lamp(u.px, u.py, 260, GOLD, 1 - k);
    });
    const u = e.unit(p.u);
    if (u) e.text(u.px, u.py, `x${p.n}`, ['', '', '#ffd24a', '#ff9a3a', '#ff5ad0'][p.n] ?? '#ffd24a', 30 + p.n * 4, { life: 1.4, pop: 1, high: 215 });
    e.wave(x, z, 150, GOLD, 0.6);
    play(e, 'dice', x, z);
  },
  spark(e, x, z, p) {
    e.show3(0.34, (s, k, now) => {
      const [a, b] = [e.unit(p.a), e.unit(p.b)];
      const to = b ? e.unitMid(b, 0.55) : [x, e.ground(x, z) + 60, z];
      const from = a ? (a.type === 'straw' ? e.tipOf(a) : e.unitMid(a, 0.55)) : to;
      lightning(s, from, to, BLUE, 6 * (1 - k) + 1, 1 - k, now + p.b);
      s.dot(...to, 80 * (1 - k * 0.4), BLUE, (1 - k) * 0.9, P.flare, { seed: (now * 5) % 1 });
      s.lamp(to[0], to[2], 300, BLUE, 1 - k);
    });
    const b = e.unit(p.b);
    if (b) e.embers(...e.unitMid(b, 0.55), 8, 300, '#8fdcff');
    play(e, 'spark', x, z);
  },
  needle(e, x, z, p) {
    const y = e.ground(x, z);
    const q = p.big ? 1.6 : 1;
    const top = [x + rnd(-80, 80), y + 1100, z - rnd(60, 200)];
    e.show3(0.42, (s, k, now) => {
      const u = e.unit(p.u);
      const to = u ? [u.px, y + 10, u.py] : [x, y + 10, z];
      lightning(s, top, to, BLUE, 10 * q * (1 - k) + 1, 1 - k * k, now);
      s.dot(to[0], to[1] + 26, to[2], 150 * q * (1 - k * 0.4), BLUE, (1 - k) * 1.1, P.flare, { seed: (now * 6) % 1 });
      s.lamp(to[0], to[2], 520 * q, [1.4, 2.4, 3.6], (1 - k) * 1.5);
    });
    e.wave(x, z, 130 * q, BLUE, 0.4);
    e.spray(x, y + 20, z, 24 * q, 430, { kind: P.spark, stretch: 6, c: [1.2, 2.2, 3.4], r: 4, life: 0.5, g: 300 }, 0.9);
    e.show3(3, (s, k) => s.mark(D.scorch, x, z, 60 * q, [0.02, 0.016, 0.02], 0.85 * min(1, (1 - k) * 2.4), { seed: (x * 0.013) % 1, add: 0 }));
    e.g.shake(p.big ? 7 : 3);
    play(e, p.big ? 'thunder' : 'needle', x, z);
  },
  static(e, x, z, p) {
    follow(e, p.u, 0.28, (s, k, now, u) => {
      const m = e.unitMid(u, 0.5);
      for (let i = 0; i < 2; i++) { const a = (i + Math.floor(now * 14)) * 2.4; lightning(s, [m[0] + cos(a) * 44, m[1] + 40, m[2] + sin(a) * 44], [m[0] - cos(a) * 40, m[1] - 40, m[2] - sin(a) * 40], [0.6, 1.7, 2.6], 3.4, 1 - k, now + i); }
      s.lamp(u.px, u.py, 170, [0.5, 1.4, 2.2], 1 - k);
    });
  },
  skycall(e, x, z, p) {
    const u = e.unit(p.u);
    const a = u ? e.tipOf(u) : [x, e.ground(x, z) + 160, z];
    e.show3(0.6, (s, k, now) => {
      lightning(s, a, [a[0] + 30, a[1] + 1000, a[2] - 120], BLUE, 13 * (1 - k) + 1, 1 - k, now);
      lightning(s, a, [a[0] - 160, a[1] + 800, a[2] - 60], BLUE, 6 * (1 - k) + 1, 1 - k, now + 3);
      s.dot(...a, 190 * (1 - k * 0.3), [1.4, 2.4, 3.4], 1 - k, P.flare, { seed: (now * 4) % 1 });
      s.lamp(x, z, 900, [1.2, 2.2, 3.4], (1 - k) * 1.4);
    });
    e.wave(x, z, 320, BLUE, 0.7);
    e.g.shake(6);
    play(e, 'skycall', x, z);
  },
  /** Wraithfire: it burns, but it is cold. */
  ghosthit(e, x, z) {
    const y = e.ground(x, z);
    e.flash(x, y + 60, z, 180, [1.2, 1.9, 3.4], 0.26);
    for (let i = 0; i < 26; i++) { const a = random() * TAU; const v = rnd(40, 230); cold(e, x + cos(a) * 12, y + rnd(10, 80), z + sin(a) * 12, 26, { vx: cos(a) * v, vz: sin(a) * v, vy: rnd(40, 260), life: rnd(0.4, 0.8), drag: 1.8 }); }
    e.spray(x, y + 60, z, 16, 330, { kind: P.spark, stretch: 5, c: [0.9, 1.6, 3.2], r: 3, life: 0.5, g: 260 }, 0.9);
    e.show3(2.6, (s, k) => { s.mark(D.scorch, x, z, 84, [0.02, 0.02, 0.05], 0.8 * min(1, (1 - k) * 3), { seed: (x * 0.019) % 1, add: 0 }); s.mark(D.frost, x, z, 66, [0.3, 0.55, 1.4], 0.5 * (1 - k), { seed: (z * 0.019) % 1, add: 0.4 }); });
    e.wave(x, z, 130, GHOST, 0.4);
    e.wave(x, z, 104, WINE, 0.5);
    e.light(x, z, 320, [0.6, 1.1, 2.6], 0.45);
    play(e, 'ghosthit', x, z);
  },
  /** Mortal Strike: the runes on his sword blaze up, and the light goes through the enemy. */
  flare(e, x, z, p) {
    const u = e.unit(p.u);
    const h = u ? e.tipOf(u) : [x, e.ground(x, z) + 100, z];
    const m = [x, e.ground(x, z) + 60, z];
    const w = u ? atan2(z - u.py, x - u.px) + PI / 2 : 0;
    e.show3(0.34, (s, k) => {
      const l = 120 * (0.5 + 0.5 * out3(k * 2 > 1 ? 1 : k * 2));
      s.ribbon([[m[0] - cos(w) * l, m[1] + l * 0.66, m[2] - sin(w) * l], m, [m[0] + cos(w) * l, m[1] - l * 0.5, m[2] + sin(w) * l]], (q) => 40 * sin(q * PI) * (1 - k), [1.4, 2, 3.4], 1 - k, R.beam);
    });
    e.flash(...h, 150, [1.6, 2.2, 3.4], 0.26);
    e.flash(...m, 170, [2.4, 2.7, 3.4], 0.28);
    e.light(x, z, 460, [1.3, 1.8, 3], 0.42);
    for (let i = 0; i < 10; i++) cold(e, m[0] + rnd(-16, 16), m[1] + rnd(-24, 24), m[2] + rnd(-16, 16), 18, { vx: rnd(-110, 110), vz: rnd(-110, 110), vy: rnd(40, 180), life: 0.45 });
    play(e, 'flare', x, z);
  },
  /** Reincarnation: the empty robe lies on the ground, and the cold fire puts it on again. */
  relight(e, x, z, p) {
    const y = e.ground(x, z);
    e.wave(x, z, p.r, [0.5, 0.9, 2.4], 0.9, 1, 0.1);
    e.show3(p.d, (s, k, now) => {
      const g = min(1, k * 8);
      s.mark(D.ring, x, z, p.r, [0.5, 0.9, 2.2], 0.5, { x: 48, y: 3, z: 0.05, add: 0.6 });
      s.mark(D.circle, x, z, 112 * g, [0.6, 1, 2.4], 0.9, { x: 0.5, add: 0.6 });
      s.mark(D.fumes, x, z, 130, [0.1, 0.14, 0.42], 0.7 * g, { add: 0.2 });
      s.mark(D.arc, x, z, 126, [1.2, 1.7, 3], 1, { t: k, add: 0.7 });
      s.lamp(x, z, 240 + k * 420, [0.6, 1, 2.5], 0.5 + k + 0.1 * sin(now * 19));
      // flames walk around him in a circle that gets closer and higher
      for (let i = 0; i < 7; i++) {
        if (random() > 0.35 + k * 0.4) continue;
        const a = (i * TAU) / 7 + now * 1.3;
        const r = 96 - 74 * k * k;
        cold(e, x + cos(a) * r, y + 6, z + sin(a) * r, 11 + k * 15, { vy: 50 + k * 170 });
      }
      if (random() < 0.3 * k) e.bit(x + rnd(-14, 14), y + rnd(4, 30), z + rnd(-14, 14), { kind: P.star, c: [1.4, 1.9, 3.2], r: rnd(5, 9), vy: rnd(60, 150), life: 0.7 });
    });
    setTimeout(() => {
      e.flash(x, y + 90, z, 340, [1.6, 2.2, 3.4], 0.4);
      e.wave(x, z, 260, [0.9, 1.5, 3.2], 0.6);
      e.wave(x, z, 200, WINE, 0.7);
      e.light(x, z, 800, [1, 1.6, 3.2], 0.8);
      e.spray(x, y + 40, z, 30, 520, { kind: P.spark, stretch: 6, c: [0.9, 1.6, 3.2], r: 4, life: 0.6, g: 260 }, 1);
      for (let i = 0; i < 34; i++) cold(e, x + rnd(-24, 24), y + rnd(0, 60), z + rnd(-24, 24), 30, { vy: rnd(160, 520), life: rnd(0.4, 0.9), drag: 1.2 });
      play(e, 'flare', x, z);
    }, p.d * 1000 - 60);
    play(e, 'relight', x, z);
  },
  splash(e, x, z, p) {
    const y = e.ground(x, z);
    water(e, x, y + 40, z, 40, 330);
    e.wave(x, z, p.r, [0.7, 1.3, 1.6], 0.45);
    e.light(x, z, 240, [0.4, 1, 1.4], 0.3);
    e.show3(2, (s, k) => s.mark(D.splat, x, z, 80, [0.1, 0.17, 0.2], min(1, (1 - k) * 2) * 0.6, { seed: (x * 0.029) % 1, add: 0.1 }));
    play(e, 'splash', x, z);
  },
  harden(e, x, z, p) {
    const u = e.unit(p.u);
    const m = u ? e.unitMid(u, 0.6) : [x, e.ground(x, z) + 80, z];
    e.chips(...m, 14, 260, '#8fa8bc', 4);
    e.wave(x, z, 120, [0.7, 1.1, 1.2], 0.35);
    e.flash(...m, 130, [0.7, 1.2, 1.2], 0.25);
    play(e, 'rattle', x, z);
  },
  shake(e, x, z, p) {
    const u = e.unit(p.u);
    const m = u ? e.unitMid(u, 0.6) : [x, e.ground(x, z) + 80, z];
    water(e, ...m, 34, 380);
    e.chips(...m, 10, 340, '#8fa8bc', 4);
    e.wave(x, z, 150, [0.9, 1.4, 1.5], 0.4);
    e.flash(...m, 150, [1.3, 1.7, 1.8], 0.22);
    play(e, 'rattle', x, z);
  },
  sweep(e, x, z, p) {
    follow(e, p.u, 0.32, (s, k, now, u) => {
      const y = e.ground(u.px, u.py);
      const a0 = u.angle + k * 7.4;
      for (const [h, r, w] of [[62, 0.86, 30], [44, 0.66, 20]]) s.ribbon(Array.from({ length: 18 }, (_, j) => { const a = a0 - (17 - j) * 0.2; return [u.px + cos(a) * p.r * r, y + h, u.py + sin(a) * p.r * r]; }), (q) => w * q, [0.8, 1.3, 1.6], (q) => q * (1 - k * 0.7), R.trail);
    });
    e.wave(x, z, p.r, [0.7, 1.2, 1.5], 0.35, 0.8);
    e.dust(x, z, 12, p.r * 0.8, 150);
    for (let i = 0; i < 26; i++) { const a = random() * TAU; const r = p.r * rnd(0.5, 0.85); e.bit(x + cos(a) * r, e.ground(x, z) + rnd(20, 70), z + sin(a) * r, { kind: P.flake, c: FOAM, a: 0.8, r: rnd(3, 6), vx: -sin(a) * 260, vz: cos(a) * 260, vy: rnd(40, 180), g: 700, life: 0.5, add: 0.25 }); }
    play(e, 'sweep', x, z);
  },
  tide(e, x, z, p) {
    const run = p.r / p.s;
    const stay = 0.75; // seconds from one tentacle's first inch to its last
    const all = run + stay;
    const arms = tentacles(p.r).map(([q, r, big]) => ({ q, r, big, x: x + cos(q) * r, z: z + sin(q) * r, up: false }));
    e.show3(all, (s, k) => {
      const t = k * all;
      const f = min(1, t / run);
      if (t < run + 0.2) {
        const a = min(1, (run + 0.2 - t) * 5);
        s.mark(D.wave, x, z, p.r, [0.22, 0.75, 0.72], 0.5 * a, { t: f, x: 0.05, add: 0.3 });
        s.lamp(x, z, p.r * f + 200, [0.15, 0.6, 0.55], 0.4 * a);
      }
      for (const m of arms) {
        const own = t - m.r / p.s;
        if (own < 0 || own > stay) continue;
        const y = e.ground(m.x, m.z);
        if (!m.up) {
          m.up = true;
          e.dust(m.x, m.z, 3, 18, 120);
          e.chips(m.x, y + 10, m.z, 3, 260, '#6a4f34', 5);
          e.spray(m.x, y + 14, m.z, 7, 330, { kind: P.flake, c: FOAM, a: 0.8, r: 5, life: 0.6, g: 800, add: 0.25 }, 1.1);
        }
        // shoots up, sways, slips back into its hole
        const h = own < 0.16 ? out3(own / 0.16) : 1 - max(0, (own - 0.45) / (stay - 0.45)) ** 2;
        const sway = sin(own * 13 + m.q * 5) * 0.12;
        s.mark(D.cracks, m.x, m.z, 62 * m.big, [0.05, 0.12, 0.12], 0.9 * h, { seed: (m.q * 0.37) % 1, turn: m.q, add: 0 });
        s.thing('fx_tentacle', put(m.x, y - 200 * m.big * (1 - h), m.z, PI / 2 - m.q + sway, 0.3 * (own - 0.1), sway, m.big), [1.1, 1.15, 1.15]);
      }
    });
    water(e, x, e.ground(x, z) + 30, z, 40, 480);
    e.wave(x, z, 260, [0.6, 1.6, 1.6], 0.45);
    e.g.shake(12);
    play(e, 'tide', x, z);
  },
  toss(e, x, z, p) {
    water(e, x, e.ground(x, z) + 20, z, 16, 420);
    setTimeout(() => { const u = e.unit(p.u); if (u) e.dust(u.px, u.py, 7, 22, 140); }, p.d * 1000);
    play(e, 'splash', x, z);
  },
  /** Blink Strike (the server still calls it a tongue): Riki is there at once, the finka first. */
  tongue(e, x, z, p) {
    const from = [x, e.ground(x, z) + 56, z];
    e.show3(p.d + 0.18, (s, k) => {
      const a = e.unit(p.a);
      if (!a) return;
      const to = e.unitMid(a, 0.55);
      for (const [h, w] of [[0, 10], [26, 4], [-24, 4]]) s.ribbon([[from[0], from[1] + h, from[2]], [to[0], to[1] + h, to[2]]], (q) => w * q, [1.3, 1.6, 2], (1 - k) * 0.85);
    });
    setTimeout(() => { // the blade goes in
      const [a, b] = [e.unit(p.a), e.unit(p.b)];
      if (!a || !b) return;
      const [u, v] = [e.unitMid(a, 0.6), e.unitMid(b, 0.55)];
      const past = v.map((q, i) => q + (q - u[i]) * 0.5);
      e.show3(0.2, (s, k) => s.ribbon([u.map((q, i) => lerp(q, v[i], k)), past], (q) => 12 * sin(q * PI) * (1 - k), [2.6, 2.9, 3.3], 1 - k));
      e.flash(...v, 90, [2, 2.3, 2.8], 0.14);
      e.spray(...v, 10, 260, { kind: P.spark, stretch: 4, c: [1.9, 0.12, 0.06], r: 3.4, g: 600, life: 0.35 });
    }, p.d * 1000);
    e.dust(x, z, 5, 16, 100);
    play(e, 'tongue', x, z);
  },
  backstab(e, x, z, p) {
    const u = e.unit(p.u);
    const m = u ? e.unitMid(u, 0.55) : [x, e.ground(x, z) + 60, z];
    const a = e.unit(p.a);
    const w = a ? atan2(z - a.py, x - a.px) + PI / 2 : 0;
    e.show3(0.24, (s, k) => { for (const t of [1, -1]) s.ribbon([[m[0] - cos(w) * 62, m[1] - 44 * t, m[2] - sin(w) * 62], m, [m[0] + cos(w) * 62, m[1] + 44 * t, m[2] + sin(w) * 62]], (q) => 13 * sin(q * PI) * (1 - k), [1.6, 2.6, 0.8], 1 - k); });
    e.flash(...m, 84, [1.6, 2.4, 0.9], 0.16);
    play(e, 'stab', x, z);
  },
  fadeout(e, x, z) {
    const y = e.ground(x, z);
    const c = [[2, 0.6, 0.3], [2, 1.6, 0.3], [0.5, 1.9, 0.5], [0.3, 1.3, 2], [1.3, 0.5, 2]];
    for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; e.bit(x + cos(a) * 24, y + (i / 30) * 100, z + sin(a) * 24, { kind: P.star, c: c[i % 5], r: rnd(4, 8), vy: 24, life: 0.7, drag: 0.6 }); }
    play(e, 'fade', x, z);
  },
  viperhit(e, x, z, p) {
    const u = e.unit(p.u);
    const y = e.ground(x, z);
    const m = u ? e.unitMid(u, 0.55) : [x, y + 60, z];
    e.flash(...m, 170, [1.7, 2.8, 0.5], 0.25);
    e.wave(x, z, 150, [0.9, 2, 0.2], 0.45);
    e.wave(x, z, 116, PINK, 0.55);
    e.light(x, z, 320, [1, 2, 0.3], 0.4);
    // the jaws close
    const w = random() * TAU;
    e.show3(0.26, (s, k) => { for (const t of [1, -1]) for (const o of [-13, 13]) { const h = 50 * (1 - out3(min(1, k * 2))); s.ribbon([[m[0] + cos(w) * o, m[1] + t * (h + 34), m[2] + sin(w) * o], [m[0] + cos(w) * o, m[1] + t * h * 0.6, m[2] + sin(w) * o]], (q) => 13 * (1 - q), [2.6, 3, 2], 1 - k, R.beam); } });
    e.spray(...m, 30, 340, { kind: P.flake, c: [0.75, 1.6, 0.1], r: 5, life: 0.6, g: 560, add: 0.3 });
    for (let i = 0; i < 6; i++) { const a = random() * TAU; e.bit(m[0], m[1], m[2], { kind: P.smoke, c: [0.3, 0.6, 0.06], a: 0.5, r: rnd(16, 26), vx: cos(a) * 80, vz: sin(a) * 80, vy: rnd(20, 70), life: 1, grow: 30, drag: 1.4, add: 0.25 }); }
    e.show3(2.4, (s, k) => s.mark(D.splat, x, z, 78, [0.3, 0.6, 0.03], 0.8 * min(1, (1 - k) * 3), { seed: (x * 0.019) % 1, add: 0.1 }));
    play(e, 'viperhit', x, z);
  },
  eclipse(e, x, z, p) {
    follow(e, p.u, 1.2, (s, k, now, u) => {
      // the dark moon stands above her, with a bright edge
      const y = e.ground(u.px, u.py) + 330;
      const a = min(1, k * 5) * min(1, (1 - k) * 3);
      s.dot(u.px, y, u.py, 190, MOON, a * 0.4, P.glow);
      s.dot(u.px, y, u.py, 92, [0.01, 0.015, 0.05], a, P.flake, { add: 0 });
      s.dot(u.px, y, u.py, 96, [2.2, 2.8, 4], a, P.ring);
      s.mark(D.circle, u.px, u.py, 190, MOON, a * 0.8, { x: 1.4, add: 0.55 });
      s.lamp(u.px, u.py, 620, MOON, a * 0.3);
    });
    e.wave(x, z, p.r, MOON, 0.8, 1, 0.1);
    play(e, 'eclipse', x, z);
  },
  moonbeam(e, x, z, p) {
    follow(e, p.u, 0.42, (s, k, now, u) => {
      const y = e.ground(u.px, u.py);
      const a = (1 - k) ** 1.4;
      const top = [u.px + 40, y + 1000, u.py - 130];
      s.ribbon([top, [u.px, y + 4, u.py]], 74 * (1 - k * 0.6), MOON, 0.7 * a, R.stream);
      s.ribbon([top, [u.px, y + 4, u.py]], 26 * (1 - k * 0.6), [3, 3.3, 3.8], a, R.stream);
      s.dot(u.px, y + 40, u.py, 130, MOON, a, P.flare, { seed: 0.4 });
      s.lamp(u.px, u.py, 420, MOON, a * 0.7);
    });
    e.wave(x, z, 130, MOON, 0.4);
    e.spray(x, e.ground(x, z) + 30, z, 16, 300, { kind: P.star, c: MOON, r: 8, life: 0.6 });
    play(e, 'moonbeam', x, z);
  },
  /** Paralyzing Cask: staves fly, and a cloud of powder stays behind. */
  cask(e, x, z, p) {
    const u = e.unit(p.u);
    const m = u ? e.unitMid(u, 0.7) : [x, e.ground(x, z) + 70, z];
    e.flash(...m, 120, [2.6, 1.7, 0.9], 0.2);
    e.chips(...m, 8, 320, '#a8713c', 4.5);
    for (let i = 0; i < 12; i++) { const a = random() * TAU; const v = rnd(40, 170); e.bit(...m, { kind: P.smoke, c: POWDER[i % 3], a: 0.55, r: rnd(14, 26), vx: cos(a) * v, vz: sin(a) * v, vy: rnd(-10, 90), life: rnd(0.6, 1.1), drag: 2, grow: 30, add: 0.22 }); }
    e.spray(...m, 14, 260, { kind: P.star, c: [2.2, 1.2, 0.6], r: 7, life: 0.6, g: 160 });
    e.wave(x, z, 110, [1.8, 1.1, 0.5], 0.35, 0.8);
    e.light(x, z, 260, [2, 1.2, 0.6], 0.3);
    play(e, 'cask', x, z);
  },
  /** Maledict: a handful of pins rains into a dark circle. */
  maledict(e, x, z, p) {
    const turn = random() * TAU;
    e.show3(1.1, (s, k) => {
      const a = min(1, k * 6) * min(1, (1 - k) * 2.6);
      s.mark(D.circle, x, z, p.r, CURSE, a, { x: -1.4, add: 0.55 });
      s.mark(D.fumes, x, z, p.r * 1.05, [0.16, 0.04, 0.26], a * 0.9, { add: 0.1 });
      s.lamp(x, z, p.r * 1.6, CURSE, a * 0.7);
      for (let i = 0; i < 9; i++) {
        const q = clamp((k - i * 0.02) / 0.16);
        if (q <= 0) continue;
        const d = p.r * (0.2 + 0.72 * ((i * 0.37) % 1));
        const [px, pz] = [x + cos(turn + i * 2.4) * d, z + sin(turn + i * 2.4) * d];
        const h = e.ground(px, pz) + 260 * (1 - q);
        s.ribbon([[px, h, pz], [px + 8, h + 62, pz - 14]], (t) => 1.6 + 1.6 * t, [1.5, 1.5, 1.9], a, R.solid);
        s.dot(px + 8, h + 66, pz - 14, 8, [2.3, 0.35, 1.2], a, P.flake, { add: 0.15 });
      }
    });
    for (let i = 0; i < 14; i++) { const [px, pz] = spot(p.r * 0.9); e.bit(x + px, e.ground(x + px, z + pz) + 8, z + pz, { kind: P.smoke, c: [0.24, 0.06, 0.36], a: 0.5, r: rnd(16, 28), vy: rnd(20, 70), life: rnd(0.8, 1.4), grow: 24, drag: 0.6, add: 0.2 }); }
    e.wave(x, z, p.r * 1.1, CURSE, 0.5);
    play(e, 'maledict', x, z);
  },
  /** The curse collects: three pins go in at once. */
  curse(e, x, z, p) {
    const turn = random() * TAU;
    follow(e, p.u, 0.32, (s, k, now, u) => {
      const m = e.unitMid(u, 0.6);
      const r = 130 * (1 - out3(min(1, k * 2.6))) + 8;
      for (let i = 0; i < 3; i++) { const a = turn + i * 2.1; const at = (d) => [m[0] + cos(a) * d, m[1] + d * 0.4, m[2] + sin(a) * d]; s.ribbon([at(r), at(r + 44)], 2.6, [1.6, 1.6, 2], 1 - k, R.solid); s.dot(...at(r + 46), 9, [2.4, 0.35, 1.3], 1 - k, P.flake, { add: 0.2 }); }
    });
    const u = e.unit(p.u);
    const m = u ? e.unitMid(u, 0.6) : [x, e.ground(x, z) + 60, z];
    e.flash(...m, 160, [2.2, 0.5, 2.2], 0.26);
    e.spray(...m, 18, 300, { kind: P.spark, stretch: 5, c: [2, 0.5, 2.3], r: 3.4, life: 0.5, g: 220 }, 0.8);
    e.wave(x, z, 130, CURSE, 0.45);
    e.light(x, z, 320, CURSE, 0.4);
    play(e, 'curse', x, z);
  },
  /** The Death Ward breaks out of the ground. */
  deathward(e, x, z, p) {
    const u = e.unit(p.u);
    if (u) u.reach = p.r;
    const y = e.ground(x, z);
    e.dust(x, z, 12, 40, 200, '#5f5a3c');
    e.chips(x, y + 10, z, 14, 360, '#5d452f', 6);
    e.wave(x, z, 250, WISP, 0.6);
    e.wave(x, z, p.r, [0.5, 1.4, 0.2], 0.9, 0.7, 0.08);
    e.light(x, z, 620, WISP, 0.8);
    e.show3(0.8, (s, k) => s.ribbon([[x, y - 10, z], [x, y + 340, z]], 70 * (1 - k * 0.6), WISP, (q) => (1 - q) * (1 - k), R.stream));
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; e.bit(x + cos(a) * 30, y + rnd(0, 60), z + sin(a) * 30, { kind: P.flame, turn: 0, c: WISP, r: rnd(12, 22), vx: cos(a) * 90 - sin(a) * 110, vz: sin(a) * 90 + cos(a) * 110, vy: rnd(80, 260), life: rnd(0.5, 1), drag: 1.4 }); }
    e.g.shake(5);
    play(e, 'deathward', x, z);
  },
  icehit(e, x, z, p) {
    const u = e.unit(p.u);
    const m = u ? e.unitMid(u, 0.45) : [x, e.ground(x, z) + 50, z];
    e.flash(...m, 120, [1.4, 2.2, 3], 0.2);
    e.spray(...m, 18, 280, { kind: P.chip, c: [0.7, 1.25, 1.7], r: 5, life: 0.7, g: 620, spin: 9, add: 0.35 }, 0.9);
    e.spray(...m, 8, 160, { kind: P.star, c: [1.2, 1.9, 2.6], r: 8, life: 0.6 });
    e.wave(x, z, 110, FROST, 0.4);
    play(e, 'icehit', x, z);
  },
  /** Liquid Fire bursts and runs over everything around it. */
  liquidfire(e, x, z, p) {
    const y = e.ground(x, z);
    e.show3(1.9, (s, k) => {
      const a = min(1, (1 - k) * 2.5);
      s.mark(D.splat, x, z, p.r * 1.15 * out3(min(1, k * 5)), [1.9, 0.55, 0.05], a * 0.6, { seed: (x * 0.023) % 1, add: 0.4 });
      if (k < 0.75) for (let i = 0; i < 2; i++) { const [px, pz] = spot(p.r * 0.85); e.flame(x + px, z + pz, e.ground(x + px, z + pz) + 6, 15); }
      s.lamp(x, z, p.r * 1.4, [2.3, 0.85, 0.2], 0.9 * (1 - k));
    });
    e.flash(x, y + 50, z, 170, [3.2, 1.6, 0.5], 0.24);
    e.wave(x, z, p.r, [2.5, 0.9, 0.18], 0.45);
    e.spray(x, y + 40, z, 34, p.r * 1.7, { kind: P.flake, c: LAVA, r: 6, life: 0.7, g: 700, add: 0.5 }, 1);
    e.embers(x, y + 40, z, 14, 380);
    play(e, 'liquidfire', x, z);
  },
};

/** Drops and foam in all directions. */
function water(e, x, y, z, n, v) {
  e.spray(x, y, z, n, v, { kind: P.flake, c: [0.55, 0.85, 1], a: 0.8, r: 5, life: 0.6, g: 800, add: 0.25 }, 1.1);
  e.spray(x, y, z, Math.round(n / 4), v * 0.5, { kind: P.smoke, c: linear('#cfe6ee'), a: 0.4, r: 18, life: 0.7, grow: 30, add: 0.1 }, 0.8);
}
