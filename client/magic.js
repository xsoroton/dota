// Projectiles, spells, blood and dust in three dimensions. Same events as fx.js, different pictures.
// Coordinates here: x and z lie on the ground (z is the y of the game), y is the height.
import { F, K } from '/shared/constants.js';
import { hash2 } from '/shared/util.js';
import { freeSpot } from './draw.js';
import { Effects } from './fx.js';
import { GUNNER_PULSES, GUNNER_SWEEP } from './gunner-burst.js';
import { WATER } from './gl/frame.js';
import { linear } from './gl/mat.js';
import { D, P, R } from './gl/sparks.js';
import { artOf, drawnShot, isClassic } from './looks.js';
import { EMBER, FIRE, TAU, clamp, col, count, jagged, lerp, lightning, mixed, out3, put, rnd } from './magickit.js';
import { AURAS3, ORIGINAL_FX3, ORIGINAL_LINES3, ORIGINAL_SHOTS3, ORIGINAL_ZONES3 } from './originals3d.js';

/** A point of the sculpted figure that model.info names, on the weapon, in the world. */
function pointOf(fig, name) {
  const at = fig.model.info[name];
  return at ? fig.solver.point('weaponR', fig.sk.relative('weaponR', at), [0, 0, 0]) : null;
}

/** The colour everybody connects with a hero: weapon trails, backgrounds. */
export const HERO_COLOR = {
  korgath: '#d8482e', morg: '#7aa83a', aldric: '#4a8cf0', terrok: '#b88c48', ryuken: '#f07a3a', boltz: '#f0a63a',
  vesper: '#48c4c0', sylara: '#d95343', elsyn: '#4ab8f8', ignia: '#ff7a2a', maleth: '#8a4ae8', thalia: '#f6c440',
  kettle: '#ffb42e', mycel: '#9a6af0', hulda: '#c06ae8', straw: '#8fd8ff', tallow: '#8fb4ff', barnacle: '#4a9ae0', zilk: '#a8c8f0', bryony: '#d8e03a', grimbrok: '#6a86ff', hopscotch: '#cbb8ff', witch_doctor: '#e8489a', jakiro: '#62dcea',
  // the first figures, see looks.js
  korgath_classic: '#d8482e', boltz_classic: '#f0a63a', sylara_classic: '#7f9cff',
};

const { sin, cos, PI, min, max, hypot, atan2, random, sqrt } = Math;
const MAX = 2600;

const SHOT = {
  bullet: { c: '#ffd890', r: 5, trail: 'streak', k: 3 }, snipe: { c: '#ff5a3a', r: 9, trail: 'streak', k: 5, light: 200 },
  arrow: { c: '#e8e0c8', model: 'fx_arrow', trail: 'air' }, frostarrow_classic: { c: '#7fdcff', model: 'fx_arrow', trail: 'frost', r: 8, k: 2, light: 130 }, frostarrow: { c: '#8fdcff', trail: 'frost', r: 6, k: 2.3, light: 105 },
  frost: { c: '#8fdcff', r: 13, trail: 'frost', k: 2.4, light: 170 }, fire: { c: '#ff7a20', r: 15, trail: 'fire', k: 2.6, light: 220 }, shadow: { c: '#b060ff', r: 13, trail: 'shadow', k: 2.4, light: 170 },
  creepbolt: { c: '#d8ff8a', r: 8, trail: 'glow', k: 1.8, light: 90 }, boulder: { c: '#ff8a3a', model: 'fx_boulder', arc: 150, spin: 6, trail: 'smoke' },
  feather: { c: '#c0a0ff', model: 'fx_feather', trail: 'air' }, tower: { c: '#ffb040', r: 19, trail: 'fire', k: 3, light: 330 }, fountain: { c: '#d0f0ff', r: 19, trail: 'glow', k: 3, light: 330 },
  hammer: { c: '#7fb8ff', model: 'fx_hammer', size: 1.7, spin: 15, trail: 'bolt', k: 2, light: 260 }, dagger: { c: '#c890ff', model: 'fx_dagger', size: 1.4, roll: 26, trail: 'shadow', k: 2, light: 150 },
  ...ORIGINAL_SHOTS3,
};

const ICE_TRACER = [0.48, 1.55, 2.55];

function gunFlash(s, from, a, k, cold) {
  const c = cold ? ICE_TRACER : [3.1, 1.52, 0.5];
  const fade = (1 - k) ** 1.7;
  const along = (d, side = 0, up = 0) => [from[0] + cos(a) * d - sin(a) * side, from[1] + up, from[2] + sin(a) * d + cos(a) * side];
  s.dot(...from, 48 + 17 * k, c, fade, P.flare, { add: 0.8 });
  s.ribbon([from, along(68)], (q) => 12 * (1 - q), [2.8, 2.8, 2.8], fade, R.beam);
  for (const side of [-1, 1]) s.ribbon([from, along(24, side * 19, side * 10)], (q) => 9 * (1 - q), c, fade, R.beam);
  s.lamp(from[0], from[2], 185, c, fade * 0.68);
}

function gunTracer(s, path, c, fade = 1) {
  s.ribbon(path, (q) => 7.5 * (1 - q * 0.95), c, (q) => (1 - q) * fade, R.beam);
  s.ribbon(path, (q) => 2.4 * (1 - q * 0.85), [2.8, 2.8, 2.8], (q) => (1 - q) * fade, R.beam);
  s.dot(...path[0], 9.5, c, fade, P.glow, { add: 0.75 });
}

export class Magic extends Effects {
  constructor(game, view) {
    super(game);
    this.view = view;
    this.table = FX3;
    this.bits = []; // particles
    this.trails = new Map(); // unit id and hand -> path of the weapon
    this.fallen = [];
  }

  /** Height of the ground, or of the water above it. */
  ground(x, z) { return max(this.view.land.at(x, z), WATER); }
  unitMid(u, k = 0.5) { return [u.px, this.ground(u.px, u.py) + (u.lift ?? 0) + (u.air ?? 0) + (u.modelTop ?? 90) * k, u.py]; }
  tipOf(u) { return u.fig?.tip([0, 0, 0]) ?? this.unitMid(u, 0.6); }

  // --- particles ---------------------------------------------------------------------------------------------

  /** @param {object} o c, a, r, kind, life, vx, vy, vz, drag, g (falls), grow, add, stretch, spin, floor */
  bit(x, y, z, o) {
    if (this.bits.length >= MAX) this.bits.splice(0, 60);
    this.bits.push({ x, y, z, vx: 0, vy: 0, vz: 0, r: 6, a: 1, kind: P.glow, life: 0.6, age: 0, drag: 2, g: 0, grow: 0, add: o.kind === P.flame ? 0.18 : 0.7, stretch: 0, spin: 0, turn: random() * TAU, seed: random(), ...o });
  }

  /** A cloud of particles in all directions. up: how much they prefer to rise. */
  spray(x, y, z, n, speed, o, up = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = random() * TAU;
      const h = rnd(-1 + up, 1);
      const q = sqrt(max(0, 1 - h * h));
      const v = speed * rnd(0.3, 1);
      this.bit(x, y, z, { vx: cos(a) * q * v, vy: h * v, vz: sin(a) * q * v, ...o, life: (o.life ?? 0.6) * rnd(0.6, 1.3), r: (o.r ?? 6) * rnd(0.6, 1.35) });
    }
  }

  puff(x, z, y, { c = '#8a8074', r = 20, vh = 40, life = 1.4, a = 0.5 } = {}) { this.bit(x, y, z, { kind: P.smoke, c: linear(c), a, r, vx: rnd(-14, 14) + 9, vy: vh, vz: rnd(-14, 14), life, drag: 0.6, grow: r * 0.9, add: 0 }); }
  flame(x, z, y, r = 12) { this.bit(x, y, z, { kind: P.flame, c: random() < 0.35 ? EMBER : FIRE, r: r * rnd(0.8, 1.4), vy: rnd(40, 90), vx: rnd(-8, 8), vz: rnd(-8, 8), life: rnd(0.35, 0.65), drag: 0.8, turn: 0 }); }
  spark(x, z, y, { c = '#ffffff', r = 4, vh = 50, life = 0.8 } = {}) { this.bit(x, y, z, { kind: P.star, c: col(c, 2), r: r * 2, vy: vh, life, drag: 0.6 }); }
  embers(x, y, z, n, speed, c = '#ffb050') { this.spray(x, y, z, n, speed, { kind: P.spark, c: col(c, 3), r: 3, stretch: 5, life: 0.5, drag: 2.2, g: 420 }, 0.9); }
  dust(x, z, n, r, speed, c = '#8d7c66') {
    const y = this.ground(x, z);
    for (let i = 0; i < n; i++) {
      const a = random() * TAU;
      this.bit(x + cos(a) * r * 0.5, y + 8, z + sin(a) * r * 0.5, { kind: P.smoke, c: linear(c), a: 0.5, r: rnd(14, 30), vx: cos(a) * speed * rnd(0.4, 1), vz: sin(a) * speed * rnd(0.4, 1), vy: rnd(10, 60), life: rnd(0.6, 1.2), drag: 2.6, grow: 28, add: 0 });
    }
  }
  /** Pieces of stone or wood that fall down again. */
  chips(x, y, z, n, speed, c = '#7a7068', r = 5) { this.spray(x, y, z, n, speed, { kind: P.chip, c: linear(c), r, life: 1, drag: 0.4, g: 900, add: 0, spin: 9, floor: 1 }, 1.1); }
  blood(x, y, z, n, speed, c = [0.32, 0.012, 0.012]) { this.spray(x, y, z, n, speed, { kind: P.flake, c, r: 3.6, life: 0.5, drag: 1.2, g: 900, add: 0 }, 0.8); }

  /** Something that is drawn every frame for a while: draw(sparks, k from 0 to 1, now). */
  show3(dur, draw) { this.anims.push({ age: 0, dur, draw }); }
  wave(x, z, r, c, dur = 0.5, k = 1, w = 0.16) { this.show3(dur, (s, t) => { s.mark(D.wave, x, z, r, c, (1 - t) * k, { t: out3(t), x: w, add: 0.45 }); }); }
  light(x, z, r, c, dur = 0.4) { this.show3(dur, (s, t) => s.lamp(x, z, r, c, (1 - t) ** 2)); }
  flash(x, y, z, r, c, dur = 0.22) { this.show3(dur, (s, t) => s.dot(x, y, z, r * (0.5 + 0.6 * out3(t)), c, (1 - t) ** 1.5, P.flare, { seed: (x * 0.013) % 1, add: 0.6 })); }

  text(x, y, str, c, size = 22, o = {}) {
    if (this.texts.length > 70) this.texts.shift();
    this.texts.push({ x: x + rnd(-26, 26), y, up: 0, sx: rnd(-16, 16), str, c, size: size * 1.05, age: 0, life: 0.95, ...o });
  }

  // --- server events: what differs from the flat view -------------------------------------------------------------

  handle(ev) {
    const st = this.g.state;
    switch (ev[0]) {
      case 'p': {
        const [, id, sent, src, target, speed, x, y, crit] = ev;
        const s = this.unit(src);
        const { heads, head } = SHOT[sent] ?? SHOT.frost; // of somebody with two of them
        const shot = heads ? heads[(s?.fig?.blow ?? 0) % heads.length] : sent;
        const sprite = s?.type === 'sylara' ? drawnShot(shot) : shot;
        const cold = sprite === 'frostarrow';
        const gun = s?.type === 'sylara' && (cold || sprite === 'bullet') && hypot(s.px - x, s.py - y) < 120 && !s.has(F.HEX);
        let from = s ? (s.fig?.mouths && head !== undefined ? s.fig.tip([0, 0, 0], head) : this.tipOf(s)) : [x, this.ground(x, y) + 60, y];
        // far from the one it belongs to: it has bounced off somebody else
        if (hypot(from[0] - x, from[2] - y) > 260 || (s && !s.isBuilding && hypot(s.px - x, s.py - y) > 120)) from = [x, this.ground(x, y) + 60, y];
        if (s?.type === 'death_ward') s.atk = { t: st.rt, point: 0, interval: 400, target }; // it has no blow of its own
        const t = this.unit(target);
        const S = SHOT[sprite] ?? SHOT.frost;
        // a fortified tower shoots at everybody at once: many shots in one place would be far too bright
        const volley = s?.isBuilding && this.volley?.src === src && this.volley.t === st.rt ? this.volley : { src, t: st.rt, n: 0 };
        this.volley = volley;
        volley.n++;
        this.projectiles.set(id, { sprite, target, speed, x: from[0], y: from[2], h: from[1], h0: from[1], full: t ? hypot(t.px - from[0], t.py - from[2]) : 300, gun, crit, age: 0, path: gun || cold ? [from] : [], volley });
        if (gun) {
          const a = s.angle;
          this.show3(0.13, (sparks, k) => gunFlash(sparks, from, a, k, cold));
          this.puff(from[0], from[2], from[1], { c: cold ? '#aac3d2' : '#b6a996', r: 9, vh: 22, life: 0.55, a: 0.32 });
          this.gunnerCasing(s, a);
        } else if (sprite === 'bullet' || sprite === 'snipe') {
          this.flash(...from, sprite === 'snipe' ? 90 : 46, [3, 1.9, 0.8]);
          this.light(from[0], from[2], 260, [2.4, 1.4, 0.6], 0.16);
          this.puff(from[0], from[2], from[1], { c: '#b8b0a4', r: 12, vh: 20, life: 0.8, a: 0.4 });
          if (s?.type === 'boltz' && !isClassic('boltz') && s.fig && !s.has(F.HEX)) this.svdShot(s, t, from, sprite === 'snipe');
        } else if (S.light && volley.n === 1) this.light(from[0], from[2], S.light * 1.3, col(S.c, 1.6), 0.24);
        break;
      }
      case 'h': {
        const u = this.unit(ev[1]);
        if (!u) break;
        if (u.pid === st.you || ev[2] >= 60) this.text(u.px, u.py, `+${ev[2]}`, '#70f090', 21);
        const [x, y, z] = this.unitMid(u, 0.35);
        for (let i = 0; i < 6; i++) this.bit(x + rnd(-24, 24), y + rnd(-20, 20), z + rnd(-24, 24), { kind: P.star, vy: rnd(40, 90), c: [0.4, 1.9, 0.75], r: rnd(6, 11), life: 0.9, drag: 0.5 });
        break;
      }
      case 'lv': {
        const u = this.unit(ev[1]);
        if (!u) break;
        const y = this.ground(u.px, u.py);
        this.wave(u.px, u.py, 170, [2, 1.3, 0.35], 0.8);
        this.light(u.px, u.py, 420, [2.4, 1.6, 0.5], 1);
        this.show3(1, (s, k) => {
          const v = this.unit(ev[1]) ?? u;
          s.ribbon([[v.px, y - 10, v.py], [v.px, y + 420, v.py]], 52 * (1 - k * 0.6), [1.7, 1.1, 0.35], (q) => (1 - q) * (1 - k) * 0.8);
          s.mark(D.circle, v.px, v.py, 95, [1.8, 1.2, 0.35], (1 - k) * 0.9, { x: 1.4, add: 0.55 });
        });
        for (let i = 0; i < 30; i++) { const a = random() * TAU; this.bit(u.px + cos(a) * 50, y + rnd(0, 40), u.py + sin(a) * 50, { kind: P.star, vy: rnd(90, 260), c: [2.2, 1.5, 0.4], r: rnd(5, 12), life: rnd(0.7, 1.3), drag: 0.6 }); }
        break;
      }
      case 'rune': {
        const u = this.unit(ev[1]);
        if (!u) break;
        this.wave(u.px, u.py, 160, [1.6, 1.6, 1.8], 0.6);
        this.spray(...this.unitMid(u), 26, 260, { kind: P.star, c: [1.9, 1.7, 1.1], r: 9, life: 0.8 });
        break;
      }
      default: super.handle(ev);
    }
  }

  /** A flame out of the slots of the flash hider, and the empty case flies out to the right. */
  svdShot(u, target, from, big) {
    const to = target ? this.unitMid(target, 0.55) : [from[0] + cos(u.angle) * 100, from[1], from[2] + sin(u.angle) * 100];
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const l = hypot(...d) || 1;
    const along = (q, side = 0) => [from[0] + (d[0] / l) * q - (d[2] / l) * side, from[1] + (d[1] / l) * q, from[2] + (d[2] / l) * q + (d[0] / l) * side];
    const long = big ? 130 : 62;
    this.show3(big ? 0.16 : 0.09, (s, k) => {
      s.ribbon([from, along(long)], (q) => (big ? 17 : 9) * (1 - q), [3.4, 2.1, 0.8], (q) => (1 - q * 0.6) * (1 - k), R.beam);
      for (const side of [-1, 1]) s.ribbon([from, along(long * 0.25, side * long * 0.4)], (q) => (big ? 9 : 5) * (1 - q), [3, 1.5, 0.5], () => 1 - k, R.beam);
    });
    const breech = pointOf(u.fig, 'breech');
    if (!breech) return;
    const a = u.angle + PI / 2 + rnd(-0.25, 0.25);
    this.bit(...breech, { kind: P.chip, c: [2.4, 1.6, 0.45], r: 3.2, vx: cos(a) * rnd(110, 170), vz: sin(a) * rnd(110, 170), vy: rnd(150, 230), g: 900, drag: 0.2, life: 0.9, spin: 14, add: 0, floor: 1 });
  }

  gunnerCasing(u, angle) {
    const breech = u?.fig && !u.has(F.HEX) && pointOf(u.fig, 'breech');
    if (!breech) return;
    const a = angle + PI / 2 + rnd(-0.2, 0.2);
    const v = rnd(104, 151);
    this.bit(...breech, { kind: P.chip, c: [1.6, 0.94, 0.27], r: 3.3, vx: cos(a) * v, vz: sin(a) * v, vy: rnd(138, 199), g: 900, drag: 0.34, life: 0.62, spin: 15, add: 0, floor: 1 });
  }

  damage([, id, amount, type, crit, src]) {
    const st = this.g.state;
    const t = this.unit(id);
    if (!t) return;
    const mine = st.hero && src === st.hero.id;
    const onMe = t.pid === st.you && st.you >= 0;
    if (!t.isBuilding) {
      t.flash = max(t.flash ?? 0, min(1, 0.35 + amount / 160));
      this.stagger(t, this.unit(src), amount, crit);
    }
    if (type === 0 && amount > 6) {
      const [x, y, z] = this.unitMid(t, 0.55);
      const s = this.unit(src);
      const d = s ? atan2(t.py - s.py, t.px - s.px) : random() * TAU;
      if (t.isBuilding) this.chips(x + rnd(-40, 40), this.ground(x, z) + rnd(40, 140), z + rnd(-20, 50), 4, 200, t.team ? '#4d4558' : '#b8ad92', 5);
      else if (t.type === 'golem') this.chips(x, y, z, 4, 180, '#8a8c94', 5);
      else if (t.type === 'totem' || t.kind === K.WARD || t.type === 'siege') this.chips(x, y, z, 5, 180, '#7d5433', 4);
      else {
        for (let i = 0; i < (crit ? 14 : 5); i++) { const a = d + rnd(-0.7, 0.7); const v = rnd(60, crit ? 380 : 240); this.bit(x, y, z, { kind: P.flake, vx: cos(a) * v, vz: sin(a) * v, vy: rnd(40, 230), c: BLOOD[t.type] ?? (t.kind === K.CREEP ? (t.team ? [1.6, 0.35, 0.06] : [0.3, 0.42, 0.07]) : BLOOD.any), r: rnd(2.4, 4.6), life: 0.5, drag: 1, g: 900, add: 0 }); }
        this.flash(x, y, z, crit ? 70 : 34, crit ? [2.6, 0.9, 0.5] : [1.3, 1.15, 0.9], 0.13);
      }
    }
    if (crit) {
      this.text(t.px, t.py, `${amount}!`, '#ff3a2a', 36, { life: 1.15, pop: 1, high: 24 });
    } else if ((mine && amount >= 4) || (onMe && amount >= 25)) this.text(t.px, t.py, String(amount), onMe ? '#ff8070' : type === 0 ? '#f4f0e4' : type === 1 ? '#8fd0ff' : '#ffb0f0', onMe ? 18 : 20);
    if (onMe && amount > t.maxHp * 0.12) this.g.shake(min(9, (amount / t.maxHp) * 26));
  }

  /** Whoever is hit gives way to the side the blow pushes him to. Poison and other drops of damage do not count. */
  stagger(t, s, amount, crit) {
    const part = amount / max(1, t.maxHp);
    if (part < 0.012 || s === t) return;
    const { now } = this.view;
    const k = min(1.25, 0.4 + part * 5) * (crit ? 1.25 : 1);
    if (t.hurt && now - t.hurt.t < 0.16 && t.hurt.k >= k) return; // still busy with a harder one
    const a = (s && s !== t ? atan2(t.py - s.py, t.px - s.px) : random() * TAU) - t.angle; // 0: from behind
    t.hurt = { t: now, k, x: -sin(a), z: cos(a), side: (t.hurt?.side ?? 1) * -1 };
  }

  death([, id]) {
    const u = this.unit(id);
    if (!u) return;
    const [x, y, z] = this.unitMid(u, 0.4);
    if (u.isBuilding) {
      this.fallen.push({ e: u, x: u.px, z: u.py, age: 0, dur: u.kind === K.ANCIENT ? 5 : 2.6 });
      return;
    }
    if (u.kind === K.WARD || u.kind === K.SUMMON || u.kind === K.COURIER) {
      this.chips(x, y, z, 16, 260, u.type === 'mine' ? '#50535e' : '#7d5433', 4);
      if (u.type === 'death_ward') { this.chips(x, y + 30, z, 14, 300, '#f2e6cf', 7); this.flash(x, y + 30, z, 170, [1.4, 3, 0.6], 0.3); }
      this.spray(x, y, z, 12, 160, { kind: P.smoke, c: linear('#a89880'), a: 0.5, r: 14, grow: 20, add: 0, life: 0.8 });
      if (u.kind !== K.COURIER) return;
    }
    if (u.fig) this.fallen.push({ fig: u.fig, team: u.team, hero: u.isHero, x: u.px, z: u.py, yaw: PI / 2 - u.angle, scale: u.isHero ? 1.2 : u.kind === K.BOSS ? 1.12 : 1.05, lift: u.lift ?? 0, age: 0, dur: u.isHero ? 4.2 : u.kind === K.BOSS ? 6 : 2.2, face: (u.hurt?.z ?? -1) > 0 || id % 3 === 0, t: this.view.now ?? 0, seed: (id % 97) / 97 });
    if (u.isHero) {
      this.wave(u.px, u.py, 190, [2, 0.3, 0.16], 0.8);
      this.light(u.px, u.py, 420, [2, 0.3, 0.2], 0.7);
      this.blood(x, y, z, 26, 330);
      this.show3(9, (s, k) => s.mark(D.splat, u.px, u.py, 70, [0.16, 0.008, 0.008], min(1, k * 40) * min(1, (1 - k) * 4) * 0.85, { seed: (id % 17) / 17, add: 0, turn: id }));
      for (let i = 0; i < 24; i++) this.bit(x + rnd(-24, 24), y + rnd(-30, 30), z + rnd(-24, 24), { kind: P.glow, vy: rnd(60, 190), c: [0.8, 1.1, 1.6], a: 0.6, r: rnd(6, 13), life: rnd(1, 2.2), drag: 0.4 });
    } else if (u.kind === K.CREEP) this.spray(x, y, z, 7, 130, { kind: u.team ? P.flake : P.leaf, c: u.team ? [2.2, 0.5, 0.08] : [0.24, 0.42, 0.06], r: 4, life: 0.9, g: 260, add: u.team ? 1 : 0, spin: 5 });
    else this.blood(x, y, z, 8, 200, BLOOD[u.type] ?? BLOOD.any);
  }

  crosshair(id, dur) {
    this.show3(dur + 0.4, (s, k) => {
      const u = this.unit(id);
      if (!u) return;
      const q = min(1, k * 1.5);
      s.mark(D.target, u.px, u.py, 110 - q * 45, [2.2, 0.16, 0.08], min(1, k * 6), { add: 0.8 });
      s.mark(D.ring, u.px, u.py, 60, [2.2, 0.16, 0.08], 0.6, { y: 2, add: 0.8 });
      const [x, y, z] = this.unitMid(u, 1.35);
      s.dot(x, y, z, 16, [3, 0.25, 0.1], 0.9, P.star);
      s.lamp(u.px, u.py, 180, [1.6, 0.12, 0.06], 0.8);
    });
  }

  // --- update ----------------------------------------------------------------------------------------------------------

  update(dt) {
    for (const p of this.bits) {
      p.age += dt;
      const f = Math.exp(-p.drag * dt);
      p.vx *= f;
      p.vy = p.vy * f - p.g * dt;
      p.vz *= f;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.r += p.grow * dt;
      p.turn += p.spin * dt;
      if (p.floor && p.vy < 0) {
        const h = this.ground(p.x, p.z) + p.r * 0.6;
        if (p.y < h) {
          p.y = h;
          p.vy *= -0.32;
          p.vx *= 0.5;
          p.vz *= 0.5;
          p.spin *= 0.3;
        }
      }
    }
    this.bits = this.bits.filter((p) => p.age < p.life);
    for (const a of this.anims) a.age += dt;
    this.anims = this.anims.filter((a) => a.age < a.dur);
    for (const t of this.texts) {
      t.age += dt;
      t.up += (t.pop ? 40 : 66) * Math.exp(-1.8 * t.age) * dt;
    }
    this.texts = this.texts.filter((t) => t.age < t.life);
    for (const c of this.fallen) c.age += dt;
    this.fallen = this.fallen.filter((c) => c.age < c.dur);

    for (const [id, p] of this.projectiles) {
      p.age += dt;
      const t = this.unit(p.target);
      if (!t || p.age > 6) {
        this.projectiles.delete(id);
        continue;
      }
      const S = SHOT[p.sprite] ?? SHOT.frost;
      const [dx, dz] = [t.px - p.x, t.py - p.y];
      const d = hypot(dx, dz);
      const step = p.speed * dt;
      const goal = this.unitMid(t, t.isBuilding ? 0.45 : 0.55);
      p.yaw = atan2(dx, dz);
      if (d <= step + t.radius * 0.6) {
        this.projectiles.delete(id);
        this.hitBy(p, S, t, goal);
        continue;
      }
      p.x += (dx / d) * step;
      p.y += (dz / d) * step;
      const k = clamp(1 - d / max(1, p.full));
      const h = lerp(p.h0, goal[1], k) + (S.arc ?? 0) * sin(k * PI) * min(1, p.full / 500);
      p.pitch = -atan2(h - p.h, step || 1);
      p.h = h;
      p.path.unshift([p.x, p.h, p.y]);
      if (p.path.length > 12) p.path.pop();
      this.trail(p, S, dt);
    }
    for (const l of this.lines) {
      l.age += dt;
      if (l.done) l.done += dt;
      else {
        l.d = min(l.range, l.d + l.speed * dt);
        this.lineTrail3(l, dt);
        if (l.d >= l.range) l.done = 1;
      }
    }
    this.lines = this.lines.filter((l) => !l.done || l.done < (l.sprite === 'spikes' ? 2 : l.sprite === 'hook' ? 1.12 : 1.25));
  }

  trail(p, S, dt) {
    const often = (n) => count(dt * n);
    const at = [p.x, p.h, p.y];
    const c = col(S.c, S.k ?? 1);
    if (typeof S.trail === 'function') S.trail(this, at, c, often);
    else if (S.trail === 'fire') {
      for (let i = often(70); i > 0; i--) this.bit(...at, { kind: P.flame, c: random() < 0.35 ? EMBER : FIRE, r: S.r * rnd(0.7, 1.2), vx: rnd(-20, 20), vy: rnd(-10, 40), vz: rnd(-20, 20), life: 0.32, grow: -14 });
      if (often(16)) this.bit(...at, { kind: P.smoke, c: [0.05, 0.045, 0.045], a: 0.35, r: S.r, vy: 24, life: 0.7, grow: 26, add: 0 });
    } else if (S.trail === 'frost') {
      for (let i = often(46); i > 0; i--) this.bit(at[0] + rnd(-5, 5), at[1] + rnd(-5, 5), at[2] + rnd(-5, 5), { kind: random() < 0.4 ? P.star : P.flake, c: [0.9, 1.5, 2], r: rnd(2, 6), vy: rnd(-40, 10), life: 0.5 });
    } else if (S.trail === 'shadow') {
      for (let i = often(40); i > 0; i--) this.bit(...at, { kind: P.smoke, c: [0.12, 0.03, 0.22], a: 0.7, r: 9, vx: rnd(-20, 20), vy: rnd(-10, 30), vz: rnd(-20, 20), life: 0.45, grow: 18, add: 0.2 });
      if (often(26)) this.bit(...at, { c, r: 7, life: 0.3 });
    } else if (S.trail === 'glow') for (let i = often(34); i > 0; i--) this.bit(...at, { kind: P.star, c, r: rnd(4, 9), vx: rnd(-26, 26), vy: rnd(-26, 26), vz: rnd(-26, 26), life: 0.4 });
    else if (S.trail === 'smoke') { if (often(24)) this.bit(...at, { kind: P.smoke, c: linear('#8a8074'), a: 0.35, r: 9, life: 0.7, grow: 18, add: 0 }); } else if (S.trail === 'bolt') for (let i = often(30); i > 0; i--) this.bit(at[0] + rnd(-16, 16), at[1] + rnd(-16, 16), at[2] + rnd(-16, 16), { kind: P.spark, stretch: 4, c: [0.8, 1.5, 3], r: 3, vx: rnd(-160, 160), vy: rnd(-160, 160), vz: rnd(-160, 160), life: 0.22 });
  }

  hitBy(p, S, t, at) {
    const c = col(S.c, (S.k ?? 1) * 1.1);
    if (S.trail !== 'air') {
      this.flash(...at, p.crit ? 90 : (S.r ?? 9) * 4.4, c, 0.2);
      this.light(at[0], at[2], (S.light ?? 90) * 1.25, c.map((v) => v / sqrt(p.volley.n)), 0.26);
    }
    if (S.trail === 'fire') { this.embers(...at, 12, 260, S.c); for (let i = 0; i < 5; i++) this.flame(at[0] + rnd(-14, 14), at[2] + rnd(-14, 14), at[1], 16); } else if (S.trail === 'frost') this.spray(...at, 12, 200, { kind: P.chip, c: [0.7, 1.3, 1.7], r: 4, life: 0.5, g: 500, spin: 9, add: 0.5 });
    else if (S.trail === 'bolt') { this.embers(...at, 18, 330, '#8fc0ff'); this.wave(at[0], at[2], 120, c, 0.35); } else if (p.sprite === 'boulder') { this.chips(...at, 10, 260, '#8a8074', 5); this.dust(at[0], at[2], 5, 20, 90); } else this.spray(...at, 7, 160, { kind: P.spark, stretch: 4, c, r: 2.6, life: 0.3 });
    if (p.sprite === 'tower' || p.sprite === 'fountain') this.wave(at[0], at[2], 80, c, 0.3);
    S.hit?.(this, at, c);
  }

  lineTrail3(l, dt) {
    const [c, s] = [cos(l.a), sin(l.a)];
    const [x, z] = [l.x + c * l.d, l.y + s * l.d];
    const n = dt * 60;
    const many = (k) => Math.floor(k * n) + (random() < (k * n) % 1 ? 1 : 0);
    ORIGINAL_LINES3[l.sprite]?.trail(this, l, many);
    if (l.sprite === 'flamewave') {
      for (let i = many(7); i > 0; i--) {
        const o = rnd(-0.5, 0.5) * l.width;
        const [px, pz] = [x - s * o, z + c * o];
        const v = rnd(60, 300);
        this.bit(px, this.ground(px, pz) + rnd(4, 40), pz, { kind: P.flame, turn: 0, c: random() < 0.35 ? EMBER : FIRE, r: rnd(18, 42), vx: c * v, vz: s * v, vy: rnd(40, 170), life: rnd(0.3, 0.7) });
      }
      if (many(0.9)) { const o = rnd(-0.4, 0.4) * l.width; const [px, pz] = [x - s * o, z + c * o]; this.show3(2.6, (q, k) => q.mark(D.scorch, px, pz, 52, [0.02, 0.012, 0.01], 0.75 * min(1, (1 - k) * 3), { seed: o, turn: o, add: 0 })); }
    } else if (l.sprite === 'gust') {
      for (let i = many(4); i > 0; i--) {
        const o = rnd(-0.5, 0.5) * l.width;
        const [px, pz] = [x - s * o, z + c * o];
        this.bit(px, this.ground(px, pz) + rnd(10, 110), pz, { kind: P.smoke, c: [0.75, 0.95, 1.1], a: 0.35, r: rnd(12, 28), vx: c * rnd(200, 460), vz: s * rnd(200, 460), vy: rnd(-10, 40), life: rnd(0.3, 0.6), grow: 40, add: 0.35 });
        if (random() < 0.4) this.bit(px, this.ground(px, pz) + rnd(10, 90), pz, { kind: P.star, c: [1.1, 1.6, 2], r: rnd(4, 8), vx: c * 380, vz: s * 380, life: 0.5 });
      }
    }
  }

  // --- drawing ------------------------------------------------------------------------------------------------------------

  /** Called once per frame by the view, before everything is drawn. */
  show(view, zones, now, dt) {
    const s = view.sparks;
    const time = this.g.state.time;
    for (const z of zones) ZONES[z.type]?.(this, s, z, z.until - time, time - z.born / 1000, now, dt);
    for (const a of this.anims) a.draw(s, a.age / a.dur, now);
    for (const q of this.fallen) this.corpse(view, q, now, dt);
    for (const p of this.projectiles.values()) this.shot(s, p);
    for (const l of this.lines) this.line(s, l, now);
    for (const p of this.bits) {
      const k = p.age / p.life;
      const a = p.a * (p.kind === P.smoke ? min(1, k * 5) * (1 - k) : p.kind === P.chip ? min(1, (1 - k) * 4) : 1 - k * k);
      s.dot(p.x, p.y, p.z, p.r, p.c, a, p.kind, { turn: p.turn, stretch: p.stretch, add: p.add, dir: p.stretch ? [p.vx, p.vy, p.vz] : undefined, seed: p.seed });
    }
  }

  shot(s, p) {
    const S = SHOT[p.sprite] ?? SHOT.frost;
    const c = col(S.c, S.k ?? 1);
    if (S.model) s.thing(S.model, put(p.x, p.h, p.y, S.turn ? p.age * S.turn : p.yaw ?? 0, S.spin ? p.age * S.spin : S.turn ? 0 : p.pitch ?? 0, S.roll ? p.age * S.roll : 0, S.size ?? 1), [1, 1, 1], 1.4);
    if (p.gun || p.sprite === 'frostarrow') gunTracer(s, [[p.x, p.h, p.y], ...p.path.slice(1, 5)], p.sprite === 'frostarrow' ? ICE_TRACER : c);
    else if (S.trail === 'streak') s.ribbon([[p.x, p.h, p.y], ...p.path.slice(1, 7)], (u) => (S.r ?? 5) * (1 - u * 0.8), c, (u) => 1 - u, R.beam);
    else if (S.trail === 'air') s.ribbon(p.path, (u) => 5 * (1 - u), c, (u) => (1 - u) * 0.35, R.trail);
    else if (S.r) {
      const a = lerp(1 / p.volley.n, 1, min(1, p.age * 5)); // until they are apart
      s.dot(p.x, p.h, p.y, S.r * 2.3, c, 0.9 * a, P.glow);
      s.dot(p.x, p.h, p.y, S.r * 0.75, [3, 3, 3], 0.9 * a, P.glow);
      s.ribbon(p.path, (u) => S.r * 0.9 * (1 - u), c, (u) => (1 - u) * 0.75 * a, R.beam);
    }
    if (S.light) s.lamp(p.x, p.y, S.light, c, 0.8 / sqrt(p.volley.n));
  }

  line(s, l, now) {
    const [c, n] = [cos(l.a), sin(l.a)];
    const [x, z] = [l.x + c * l.d, l.y + n * l.d];
    ORIGINAL_LINES3[l.sprite]?.show(this, s, l, now);
    if (l.sprite === 'hook') {
      const src = this.unit(l.src);
      const from = src ? this.tipOf(src) : [l.x, 50, l.y];
      this.chain3(s, from, [x, this.ground(x, z) + 52, z], l.a);
    } else if (l.sprite === 'spikes') {
      for (let d = 34; d < l.d; d += 44) {
        const k = min(1, (l.d - d) / 70) * (l.done ? clamp((2 - l.done) / 0.5) : 1);
        if (k <= 0) continue;
        const i = Math.round(d / 44);
        for (const o of [-1, 0, 1]) {
          const j = o * 30 + (hash2(i, o, 5) - 0.5) * 22;
          const [px, pz] = [l.x + c * d - n * j, l.y + n * d + c * j];
          s.thing('fx_spike', put(px, this.ground(px, pz) - 60 * (1 - out3(k)), pz, i * 2.1 + o, 0, 0, o ? 0.5 : 0.72, (o ? 0.62 : 0.95) * k), [0.92, 0.82, 1.08]);
        }
        if (i % 2 === 0) s.mark(D.cracks, l.x + c * d, l.y + n * d, 62, [0.9, 0.3, 1.8], 0.8 * k, { x: 7, y: 0.6, t: 1, seed: i * 0.13 });
      }
      s.lamp(x, z, 220, [0.7, 0.25, 1.4], l.done ? 0.3 : 1);
    } else if (l.sprite === 'flamewave' && !l.done) s.lamp(x, z, 420, [2.6, 0.9, 0.2], 1);
    else if (l.sprite === 'gust' && !l.done) s.lamp(x, z, 300, [0.3, 0.6, 0.9], 0.8);
  }

  chain3(s, a, b, angle) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = hypot(...d) || 1;
    const yaw = atan2(d[0], d[2]);
    const pitch = -Math.asin(clamp(d[1] / l, -1, 1));
    for (let q = 0, i = 0; q < l - 20; q += 26, i++) s.thing('fx_link', put(a[0] + (d[0] * q) / l, a[1] + (d[1] * q) / l - sin((q / l) * PI) * min(18, l * 0.03), a[2] + (d[2] * q) / l, yaw, pitch, i % 2 ? PI / 2 : 0, 0.95), [1, 1, 1]);
    s.thing('fx_hook', put(b[0], b[1], b[2], PI / 2 - angle, 0, 0, 1.25), [1.15, 1.1, 1.1]);
  }

  corpse(view, q, now, dt) {
    if (q.e) { // a building comes down
      const { e } = q;
      const k = q.age / q.dur;
      const big = e.kind === K.ANCIENT;
      const id = `${e.team ? 'dusk' : 'dawn'}_${e.kind === K.TOWER ? e.type : e.kind === K.BARRACKS ? `barracks_${e.type}` : 'ancient'}`;
      const top = view.models.get(id)?.info.top ?? 300;
      const sink = k * k * top * 0.95;
      view.stand(id, `x${e.id}`, q.x + sin(now * 60) * 4 * (1 - k), q.z + cos(now * 47) * 4 * (1 - k), e.team, now, { up: -sink, tilt: k * k * 0.3, roll: k * k * 0.22 });
      const y = view.land.at(q.x, q.z);
      for (let i = count(dt * (big ? 330 : 110)); i > 0; i--) this.bit(q.x + rnd(-1.2, 1.2) * e.radius, y + rnd(0, 50), q.z + rnd(-1, 1.4) * e.radius, { kind: P.smoke, c: linear(e.team ? '#7c7084' : '#b3a68c'), a: 0.62, r: rnd(20, 40) * (big ? 1.7 : 1), vx: rnd(-130, 130), vz: rnd(-110, 130), vy: rnd(10, 90), life: rnd(0.8, 1.7), drag: 1.8, grow: 46, add: 0 });
      if (random() < dt * 34) this.chips(q.x + rnd(-1, 1) * e.radius, y + (top - sink) * rnd(0.2, 0.9), q.z + rnd(-1, 1) * e.radius, 5, 300, e.team ? '#4d4558' : '#c4b99e', 8);
      for (let i = count(dt * 70); i > 0; i--) this.flame(q.x + rnd(-0.9, 0.9) * e.radius, q.z + rnd(-0.9, 0.9) * e.radius, y + (top - sink) * rnd(0, 0.9), rnd(14, 26));
      view.sparks.lamp(q.x, q.z, big ? 1100 : 560, big ? (e.team ? [3, 0.8, 0.3] : [3, 2.1, 0.8]) : [2.4, 1, 0.3], (1 - k) * (0.8 + 0.2 * sin(now * 30)));
      if (big && k > 0.1) view.sparks.ribbon([[q.x, y, q.z], [q.x, y + 1500, q.z]], 120 + 60 * sin(now * 9), e.team ? [2.4, 0.5, 0.2] : [2.4, 1.7, 0.6], (u) => (1 - u) * 0.9 * min(1, (1 - k) * 4));
      return;
    }
    const lie = min(1, q.age / (q.hero ? 1.5 : 1.1));
    const last = clamp((q.age - q.dur * 0.62) / (q.dur * 0.38));
    const y = view.land.at(q.x, q.z);
    q.fig.update({ t: q.t, dead: lie, face: q.face, move: 0 }, { x: q.x, y: y + q.lift * (1 - lie) - last * 34, z: q.z, yaw: q.yaw, scale: q.scale }, dt);
    view.crowd.add(q.fig, { group: 2, team: TEAM[q.team] ?? TEAM[2], alpha: 1 - last, tint: [0.35, 0.36, 0.42, 0.35 * lie], glow: 1 - lie * 0.7, seed: q.seed });
  }

  /** Assassinate: the sun catches the lens, and a thin red line goes from the scope to the one it is meant for. */
  scope(s, u, fig, now) {
    const c = u.casting;
    if (c?.ab !== 'assassinate') return;
    const k = (this.g.state.rt - c.t) / c.point;
    if (k < 0.15 || k >= 1) return;
    const lens = pointOf(fig, 'lens');
    const target = this.unit(c.target);
    if (!lens) return;
    const glint = max(0, sin(k * PI * 5)) ** 8;
    s.dot(...lens, 14 + 46 * glint, [2.2, 2.8, 3.2], 0.5 + 0.5 * glint, P.flare, { seed: (now * 0.6) % 1 });
    if (target) s.ribbon([lens, this.unitMid(target, 0.55)], 1.6, [3.2, 0.25, 0.15], (q) => (0.25 + 0.55 * k) * (1 - q * 0.4), R.beam);
  }

  /** Effects that belong to a unit. fig: its figure as drawn in this frame. */
  around(view, e, fig, now) {
    const s = view.sparks;
    const { dt } = view;
    const often = (n) => random() < n * dt;
    const y = this.ground(e.px, e.py) + (e.lift ?? 0) + (e.air ?? 0);
    const mid = this.unitMid(e);
    const top = e.modelTop ?? 90;

    // the path of a blade, from the moment it comes down
    const { trail } = fig.stance;
    if (e.atk && trail && fig.tipAt) {
      const t = this.g.state.rt - e.atk.t - e.atk.point;
      if (t > -0.4 * e.atk.point && t < 170) {
        for (const side of trail[(e.blow ?? 0) % trail.length]) {
          const tip = side === 'L' ? mirrorTip(fig) : fig.tip([0, 0, 0]);
          const hand = fig.joint(`weapon${side}`, [0, 0, 0]) ?? fig.joint(`hand${side}`, [0, 0, 0]);
          if (!tip || !hand) continue;
          let q = this.trails.get(e.id + side);
          if (!q || q.atk !== e.atk) this.trails.set(e.id + side, (q = { atk: e.atk, p: [] }));
          q.p.unshift([hand.map((v, i) => lerp(v, tip[i], 0.35)), tip]);
          if (q.p.length > 20) q.p.pop();
        }
      }
    }
    for (const side of ['L', 'R']) {
      const q = this.trails.get(e.id + side);
      if (!q) continue;
      const t = this.g.state.rt - q.atk.t - q.atk.point;
      if (t > 330 || q.atk !== e.atk) this.trails.delete(e.id + side);
      else if (q.p.length > 2) s.sweep(q.p, col(HERO_COLOR[artOf(e.type)] ?? (e.team === 1 ? '#ff8a4a' : '#ffe6b0'), e.isHero ? 2 : 0.9), (e.isHero ? 0.95 : 0.5) * clamp(1 - (t - 110) / 220));
    }
    if (e.kind === K.BOSS && e.moveBlend > 0.5 && often(8)) this.dust(e.px, e.py, 2, 60, 60);
    if (e.isHero && e.moveBlend > 0.6 && often(7) && y < WATER) this.spray(e.px, WATER + 2, e.py, 3, 90, { kind: P.flake, c: [0.7, 0.9, 0.95], a: 0.6, r: 3, life: 0.4, g: 300, add: 0.4 }, 1);

    // spells that stay
    if (e.type === 'boltz' && !isClassic('boltz') && e.isHero && !e.has(F.HEX)) this.scope(s, e, fig, now);
    if ((e.isHero && !e.has(F.HEX)) || e.kind === K.WARD) AURAS3.body[e.type]?.(this, s, e, fig, { y, mid, top, often, now }); // a toad has nothing of the hero
    for (const b of e.buffList) AURAS3.buff[b.id]?.(this, s, e, b, { y, mid, top, often, now });
    if (e.hasBuff('rot_cloud')) {
      s.mark(D.fumes, e.px, e.py, 260, [0.34, 0.5, 0.07], 0.95, { add: 0 });
      s.lamp(e.px, e.py, 300, [0.25, 0.45, 0.05], 0.8);
      if (often(18)) { const a = random() * TAU; const r = rnd(30, 230); const [x, z] = [e.px + cos(a) * r, e.py + sin(a) * r]; this.bit(x, this.ground(x, z) + 14, z, { kind: P.smoke, c: [0.2, 0.32, 0.04], a: 0.42, r: rnd(26, 44), vy: 22, life: 1.3, grow: 18, add: 0 }); }
      if (often(7)) { const a = random() * TAU; const [x, z] = [e.px + cos(a) * 150, e.py + sin(a) * 150]; this.bit(x, this.ground(x, z) + 10, z, { kind: P.ring, c: [0.6, 1, 0.12], a: 0.7, r: 7, vy: 40, life: 0.8 }); }
    }
    if (e.type === 'thalia' && e.isHero && !e.has(F.HEX)) s.mark(D.ring, e.px, e.py, 400, [1, 0.72, 0.25], 0.42, { x: 36, y: 2.5, add: 0.7 });
    if (e.type === 'totem') {
      s.mark(D.ring, e.px, e.py, 450, [0.25, 1.1, 0.45], 0.55, { x: 44, y: 2.5, z: 0.05, add: 0.7 });
      if (often(9)) { const a = random() * TAU; const r = rnd(60, 420); const [x, z] = [e.px + cos(a) * r, e.py + sin(a) * r]; this.bit(x, this.ground(x, z) + 6, z, { kind: P.star, c: [0.4, 1.8, 0.7], r: 8, vy: 55, life: 1.2, drag: 0.4 }); }
    }
    if (e.might > 0.05) { s.lamp(e.px, e.py, 300, [2, 0.5, 0.2], e.might); if (often(20)) this.flame(e.px + rnd(-22, 22), e.py + rnd(-22, 22), y + rnd(20, top), 13); }
    if (e.hasBuff('titan_grip')) { s.mark(D.cracks, e.px, e.py, 80, [2, 1, 0.25], 0.8, { x: 7, y: 0.9, t: 1, seed: 0.3 }); s.lamp(e.px, e.py, 240, [1.6, 0.9, 0.25], 1); if (often(16)) this.bit(e.px + rnd(-30, 30), y + rnd(0, 40), e.py + rnd(-30, 30), { kind: P.chip, c: linear('#a88a5a'), r: rnd(3, 6), vy: rnd(60, 150), life: 0.8, spin: 6, add: 0 }); }
    if (e.hasBuff('blizzard')) s.lamp(e.px, e.py, 320, [0.5, 0.9, 1.4], 1.2);
    const soul = e.buffList.find((b) => b.id === 'fiery_soul');
    if (soul && often(9 * soul.stacks)) this.flame(e.px + rnd(-26, 26), e.py + rnd(-26, 26), y + rnd(10, 60), 9 + soul.stacks);
    if (e.has(F.SPIN)) {
      for (let i = 0; i < 3; i++) {
        const h = y + 40 + i * 24;
        const r = 215 - i * 44;
        const arc = Array.from({ length: 12 }, (_, j) => { const a = now * -20 + i * 2.1 + j * 0.13; return [e.px + cos(a) * r, h + sin(a * 2) * 5, e.py + sin(a) * r]; });
        s.ribbon(arc, (u) => 15 * u, [1.9, 1.5, 0.95], (u) => u * 0.9, R.trail);
      }
      s.mark(D.ring, e.px, e.py, 265, [1.5, 0.7, 0.25], 0.55, { y: 3, add: 0.7 });
      if (often(26)) { const a = random() * TAU; this.dust(e.px + cos(a) * 170, e.py + sin(a) * 170, 1, 10, 80, '#b8a888'); }
    }
    if (e.has(F.IMMUNE)) { s.lamp(e.px, e.py, 240, [1.6, 1.1, 0.35], 1); if (often(14)) this.bit(e.px + rnd(-34, 34), y + rnd(0, top), e.py + rnd(-34, 34), { kind: P.star, c: [2, 1.4, 0.4], r: 8, vy: 60, life: 0.6 }); }
    if (e.hasBuff('rune_shield')) this.bubble(s, mid, top * 0.62, [0.35, 1.1, 1.6], now);
    if (e.hasBuff('dawn_shield')) this.bubble(s, mid, top * 0.62, [1.5, 1.1, 0.4], now);
    if (e.has(F.INVULN) && !e.has(F.AIR) && !e.isBuilding && e.kind !== K.WARD) this.bubble(s, mid, top * 0.62, [1, 1.1, 1.4], now);
    if (e.hasBuff('guardian_angel')) {
      s.lamp(e.px, e.py, 260, [1.7, 1.4, 0.7], 1);
      const [hx, hz] = [cos(e.angle), sin(e.angle)];
      const flap = 0.25 * sin(now * 3);
      for (const w of [1, -1]) for (let i = 0; i < 5; i++) {
        const a = 0.25 + i * 0.27 + flap;
        const l = 118 - i * 14;
        const b = [e.px - hx * 16, mid[1] + 22, e.py - hz * 16];
        const o = [-hz * w * cos(a) * l - hx * 26, sin(a) * l, hx * w * cos(a) * l - hz * 26];
        s.ribbon([b, [b[0] + o[0] * 0.55, b[1] + o[1] * 0.62, b[2] + o[2] * 0.55], [b[0] + o[0], b[1] + o[1] * 0.9, b[2] + o[2]]], (u) => 13 * sin(u * 2.6 + 0.4), [1.5, 1.25, 0.7], (u) => 0.5 * (1 - u * 0.6));
      }
    }
    if (e.has(F.ROOT)) {
      if (e.hasBuff('frostbite')) {
        s.mark(D.frost, e.px, e.py, 70, [0.5, 0.8, 1], 0.9, { add: 0.1, seed: 0.2 });
        for (let i = 0; i < 7; i++) { const a = i * 0.9 + e.id; s.thing('fx_ice', put(e.px + cos(a) * 34, y - 6, e.py + sin(a) * 34, a, 0.3 * sin(a), 0.32 * cos(a), 0.42, 0.42 + hash2(i, e.id) * 0.5), [1, 1, 1], 1.2); }
        s.lamp(e.px, e.py, 200, [0.4, 0.8, 1.3], 1);
      } else if (!e.hasBuff('sticky_stew')) for (let i = 0; i < 6; i++) { const a = i * 1.05 + e.id; const r = 40; s.ribbon(Array.from({ length: 7 }, (_, j) => { const u = j / 6; return [e.px + cos(a + u * 1.6) * r * (1 - u * 0.35), y + sin(u * PI * 0.8) * 44, e.py + sin(a + u * 1.6) * r * (1 - u * 0.35)]; }), (u) => 6 * (1 - u), [0.25, 0.9, 0.16], 0.9, R.beam); }
    } else if (e.has(F.SLOW) && often(6)) this.bit(e.px + rnd(-26, 26), y + rnd(4, 40), e.py + rnd(-26, 26), { kind: P.flake, c: [0.8, 1.2, 1.7], r: 3, vy: -14, life: 0.7 });
    if (e.has(F.STUN) && !e.has(F.AIR)) for (let i = 0; i < 4; i++) { const a = now * 4.6 + (i / 4) * TAU; s.dot(e.px + cos(a) * 26, y + top + 8 + sin(now * 7 + i) * 3, e.py + sin(a) * 26, 13, [2.4, 1.8, 0.5], 1, P.star, { turn: now * 3 }); }
    if (e.has(F.SILENCE)) s.mark(D.ring, e.px, e.py, 44, [0.9, 0.4, 1.7], 0.7, { x: 9, y: 2.5, add: 0.7 });
    if (e.hasBuff('blood_hunger') && often(9)) this.bit(e.px + rnd(-18, 18), y + rnd(20, 80), e.py + rnd(-18, 18), { kind: P.flake, c: [0.4, 0.01, 0.015], r: 3.4, vy: 20, g: 400, life: 0.5, add: 0 });
    if ((e.hasBuff('salve') || e.hasBuff('bottle') || e.hasBuff('tango') || e.hasBuff('rune_regen')) && often(8)) this.bit(e.px + rnd(-26, 26), y + rnd(0, 40), e.py + rnd(-26, 26), { kind: P.star, c: [0.35, 1.8, 0.6], r: 8, vy: 70, life: 0.9, drag: 0.4 });
    if (e.has(F.HASTE) && e.moveBlend > 0.4) { if (often(40)) this.bit(e.px + rnd(-14, 14), y + rnd(10, top), e.py + rnd(-14, 14), { kind: P.spark, stretch: 7, c: [2.4, 0.6, 0.3], r: 3, vx: -cos(e.angle) * 170, vz: -sin(e.angle) * 170, life: 0.3 }); }
    if (e.has(F.DDAMAGE) && often(22)) this.bit(mid[0] + rnd(-26, 26), mid[1] + rnd(-30, 30), mid[2] + rnd(-26, 26), { kind: P.spark, stretch: 5, c: [0.4, 1, 3], r: 3, vx: rnd(-90, 90), vy: rnd(-30, 140), vz: rnd(-90, 90), life: 0.25 });
  }

  /** What an effect does around a building (they have no arms and legs to hang anything else on). */
  aroundBuilding(view, e, now) {
    const o = { y: this.ground(e.px, e.py), mid: this.unitMid(e), top: e.modelTop ?? 200, often: (n) => random() < n * view.dt, now };
    for (const b of e.buffList) AURAS3.buff[b.id]?.(this, view.sparks, e, b, o);
  }

  /** A thin glowing ball. */
  bubble(s, [x, y, z], r, c, now) {
    s.dot(x, y, z, r * 1.24, c, 0.55 + 0.12 * sin(now * 5), P.ring);
    s.dot(x, y, z, r * 1.1, c, 0.16, P.glow);
    s.lamp(x, z, r * 3, c, 0.6);
  }

  /** Numbers and words above the picture. */
  write(view) {
    const boxes = [];
    for (const t of this.texts) {
      const k = t.age / t.life;
      const pop = t.pop ? 1 + max(0, 0.16 - t.age) * 5 : 1;
      const p = view.toScreen(t.x, t.y, 118 + (t.high ?? 0) + t.up);
      const font = `700 ${t.size}px "Barlow Condensed", sans-serif`;
      if (!t.w) {
        view.c.font = font;
        t.w = view.c.measureText(t.str).width;
        const [dx, dy] = freeSpot(boxes, p.x + t.sx, p.y, t.w, t.size);
        t.sx += dx;
        t.sy = dy;
      }
      const [x, y] = [p.x + t.sx, p.y + t.sy];
      boxes.push([x, y, t.w, t.size]);
      view.dim = k > 0.6 ? (1 - k) / 0.4 : 1;
      view.words(t.str, x, y, font, t.c, 4, 'rgba(10,8,8,0.85)', pop);
    }
    view.dim = 1;
    this.drawSpeech(view);
  }

  /** at: where the creep lay, if the gold was taken from one; else it rises over the hero. */
  gold(id, amount, at) {
    const u = this.unit(id);
    if (!u && !at) return;
    this.text(at?.x ?? u.px, at?.y ?? u.py, `+${amount}`, '#ffd24a', 24, { life: 1.3, high: at ? -40 : 26 });
    const [x, y, z] = at ? [at.x, this.ground(at.x, at.y) + 45, at.y] : this.unitMid(u, 0.8);
    this.spray(x, y, z, 5, 130, { kind: P.chip, c: [1.5, 1, 0.2], r: 4, life: 0.7, g: 420, spin: 14, add: 0.3 }, 1.2);
  }
}

const TEAM = [linear('#ffc83d'), linear('#e2453a'), [0.5, 0.45, 0.4]];
const BLOOD = { any: [0.34, 0.012, 0.012], golem: [0.3, 0.3, 0.32] };
/** The knife in the left hand is the mirror image of the one in the right hand, and so are the claws. */
function mirrorTip(fig) {
  const r = fig.tipAt;
  return fig.solver.point(fig.model.info.tipBone ? 'handL' : 'weaponL', [-r[0], r[1], r[2]], [0, 0, 0]);
}

// --- areas that stay for a while -------------------------------------------------------------------------------------------------

const ZONES = {
  fissure(e, s, z, left, age) {
    const [dx, dz] = [z.x2 - z.x, z.y2 - z.y];
    const l = hypot(dx, dz) || 1;
    const grow = clamp(age / 0.16);
    const rise = clamp(left / 0.4);
    for (let d = 0, i = 0; d <= l * grow; d += 40, i++) {
      const j = (hash2(i, z.id, 1) - 0.5) * 34;
      const [x, y2] = [z.x + (dx * d) / l - (dz / l) * j, z.y + (dz * d) / l + (dx / l) * j];
      const up = out3(clamp((l * grow - d) / 120 + (age > 0.16 ? 1 : 0))) * rise;
      const h = 0.9 + hash2(i, z.id, 2) * 0.55;
      s.thing('fx_rock', put(x, e.ground(x, y2) - 110 * (1 - up) - 8, y2, i * 2.3 + z.id, (hash2(i, z.id, 3) - 0.5) * 0.4, (hash2(i, z.id, 4) - 0.5) * 0.4, 1.15, h), [0.95, 0.8, 0.64]);
      if (i % 3 === 0) s.mark(D.cracks, x, y2, 105, [1.8, 0.7, 0.16], rise, { x: 8, y: 0.45 * clamp(left / 2 + 0.2), t: 1, seed: hash2(i, z.id, 6) });
      if (age < 0.4 && random() < 0.4) { e.dust(x, y2, 1, 30, 130); e.chips(x, e.ground(x, y2) + 20, y2, 2, 320, '#8a6a48', 5); }
    }
  },
  grapeshot(e, s, z, left, age, now, dt) {
    const a = min(1, left, age * 4 + 0.2);
    s.mark(D.area, z.x, z.y, z.radius, [1.7, 0.75, 0.2], a * 0.75, { add: 0.5 });
    for (let i = 0; i < 1; i++) if (random() < dt * 46) {
      const q = random() * TAU;
      const d = sqrt(random()) * z.radius;
      const [x, y] = [z.x + cos(q) * d, z.y + sin(q) * d];
      const g = e.ground(x, y);
      e.show3(0.2, (p, k) => p.ribbon([[x + 30 * (1 - k), g + 420 * (1 - k), y - 60 * (1 - k)], [x + 30 * (1 - k) + 14, g + 420 * (1 - k) + 130, y - 60 * (1 - k) - 26]], 5, [3, 1.8, 0.7], (u) => 1 - u));
      setTimeout(() => { e.embers(x, g + 6, y, 5, 230); e.dust(x, y, 1, 8, 60); e.light(x, y, 150, [2.2, 1.2, 0.4], 0.14); }, 190);
    }
  },
  blizzard(e, s, z, left, age, now, dt) {
    const a = min(1, age * 3 + 0.2);
    s.mark(D.frost, z.x, z.y, z.radius, [0.42, 0.62, 0.8], a * 0.7, { seed: 0.37, add: 0.05 });
    s.mark(D.ring, z.x, z.y, z.radius, [0.9, 1.4, 1.8], a * 0.7, { y: 4, add: 0.7 });
    s.lamp(z.x, z.y, z.radius * 1.3, [0.35, 0.6, 0.95], a);
    for (let i = 0; i < 8 * dt * 60; i++) {
      const q = random() * TAU;
      const d = sqrt(random()) * z.radius;
      const [x, y] = [z.x + cos(q) * d, z.y + sin(q) * d];
      e.bit(x + 90, e.ground(x, y) + rnd(120, 330), y - 60, { kind: P.flake, c: [0.95, 1.15, 1.35], a: 0.85, r: rnd(2, 5), vx: -230, vy: -330, vz: 150, life: 0.8, drag: 0, add: 0.3 });
    }
  },
  ...ORIGINAL_ZONES3,
  tp(e, s, z, left, age, now, dt) {
    const c = z.team === 0 ? [1.9, 1.3, 0.35] : [1.9, 0.5, 0.22];
    const k = clamp(1 - left / 3);
    const y = e.ground(z.x, z.y);
    s.mark(D.circle, z.x, z.y, 120, c, 0.5 + k * 0.5, { x: 0.8 + k * 2, add: 0.55 });
    s.mark(D.arc, z.x, z.y, 138, [1.6, 1.6, 1.7], 0.9, { t: k, add: 0.7 });
    s.ribbon([[z.x, y, z.y], [z.x, y + 260 + k * 300, z.y]], 62 + k * 26, c, (u) => (1 - u) * (0.2 + k * 0.55), R.stream);
    s.lamp(z.x, z.y, 340, c, 0.6 + k);
    if (random() < 0.8 * dt * 60) { const q = random() * TAU; e.bit(z.x + cos(q) * 108, y + 4, z.y + sin(q) * 108, { kind: P.star, c, r: 9, vx: -cos(q) * 40 - sin(q) * 90, vz: -sin(q) * 40 + cos(q) * 90, vy: rnd(90, 240), life: 1, drag: 0.4 }); }
  },
};

// --- one entry per effect of the server ----------------------------------------------------------------------------------------------

/** The spells as they looked with a hero's first figure. */
const FIRST3 = {
  blood(e, x, z) { e.blood(x, e.ground(x, z) + 60, z, 26, 260); },
  volley(e, x, z, p) {
    const y = e.ground(x, z) + 70;
    for (let i = 0; i < 11; i++) {
      const a = p.a - p.h + (i / 10) * p.h * 2;
      e.show3(p.r / 1900, (s, k) => {
        const [px, pz] = [x + cos(a) * p.r * k, z + sin(a) * p.r * k];
        s.thing('fx_arrow', put(px, y - k * 30, pz, PI / 2 - a, 0.03, 0, 1.2), [1, 1, 1], 1.6);
        s.ribbon([[px, y - k * 30, pz], [px - cos(a) * 130, y - k * 30 + 4, pz - sin(a) * 130]], 9, [0.7, 1.7, 2.4], (u) => (1 - u) * 0.8);
        if (i % 3 === 0) s.lamp(px, pz, 200, [0.4, 0.9, 1.3], 0.8);
      });
    }
    e.g.sound.play('volley_classic', { px: x, py: z });
  },
  chop(e, x, z, p) {
    const y = e.ground(x, z);
    const c = p.k ? [2.6, 0.25, 0.12] : [1.6, 1.6, 1.9];
    e.show3(0.42, (s, k) => {
      const f = out3(min(1, k * 2.6));
      const arc = Array.from({ length: 12 }, (_, j) => { const a = -0.5 + (j / 11) * 2.4 * f; return [x + sin(a - 0.9) * 40, y + 210 - 200 * (j / 11) * f, z + cos(a) * 74 - 30]; });
      s.ribbon(arc, (u) => 30 * sin(u * PI), c, (1 - k) * 1.1, R.beam);
    });
    e.flash(x, y + 50, z, p.k ? 170 : 90, c, 0.24);
    if (!p.k) return;
    e.blood(x, y + 60, z, 60, 480);
    e.wave(x, z, 210, [2.2, 0.2, 0.12], 0.5);
    e.light(x, z, 460, [2.4, 0.3, 0.15], 0.5);
    e.show3(6, (s, k) => s.mark(D.splat, x, z, 95, [0.2, 0.008, 0.008], min(1, (1 - k) * 3) * 0.9, { seed: 0.61, add: 0 }));
    e.g.shake(8);
    e.g.sound.play('execute', { px: x, py: z });
  },
};

const FX3 = {
  ...ORIGINAL_FX3,
  taunt(e, x, z, p) {
    e.wave(x, z, p.r, [2.2, 0.5, 0.2], 0.55, 1, 0.12);
    e.wave(x, z, p.r * 0.7, [2.2, 0.8, 0.3], 0.4);
    e.light(x, z, p.r * 1.4, [2, 0.6, 0.2], 0.4);
    e.dust(x, z, 14, 50, 260);
    e.g.shake(4);
  },
  // Battle Hunger: his cry goes out as a red ring, something flies to the victim, and two blades bite shut over it
  hunger(e, x, z, p) {
    if (isClassic('korgath')) return FIRST3.blood(e, x, z);
    const red = [2.4, 0.2, 0.08];
    const me = e.unit(p.s);
    if (me) {
      e.wave(me.px, me.py, 170, red, 0.45, 1, 0.2);
      e.light(me.px, me.py, 300, red, 0.35);
      e.dust(me.px, me.py, 12, 40, 220);
    }
    let bitten = false;
    e.show3(1, (s, k) => {
      const [a, b] = [e.unit(p.u), e.unit(p.s)];
      const [tx, ty, tz] = a ? e.unitMid(a, 0.7) : [x, e.ground(x, z) + 60, z];
      const fly = min(1, k * 6);
      if (b && k < 0.3) {
        const from = e.unitMid(b, 0.9);
        const at = (u) => [lerp(from[0], tx, u), lerp(from[1], ty, u) + sin(u * PI) * 70, lerp(from[2], tz, u)];
        const tail = Array.from({ length: 9 }, (_, j) => at(max(0, fly - (j / 8) * 0.6)));
        s.ribbon(tail, (u) => 24 * (1 - u), [0.9, 0.05, 0.02], (u) => (1 - u) * (1 - max(0, (k - 0.2) / 0.1)), R.beam);
        s.ribbon(tail, (u) => 9 * (1 - u), [0.9, 0.05, 0.03], (u) => 1 - u * 0.5, R.solid);
      }
      if (k < 0.14) return;
      const shut = out3(clamp((k - 0.14) / 0.22));
      const fade = 1 - clamp((k - 0.72) / 0.28);
      const gap = 6 + (1 - shut) * 90;
      for (const side of [-1, 1]) {
        // a crescent blade with three teeth on its inner side: solid, so that it shows on bright ground too
        const bow = (u) => [tx + side * (gap + sin(u * PI) * 54), ty + 98 - u * 140, tz];
        const blade = Array.from({ length: 10 }, (_, j) => bow(j / 9));
        s.ribbon(blade, (u) => 26 * sin(u * PI) + 2, [0.5, 0.01, 0.01], fade, R.beam);
        s.ribbon(blade, (u) => 13 * sin(u * PI) + 2, [0.85, 0.03, 0.02], fade, R.solid);
        for (const u of [0.28, 0.5, 0.72]) s.ribbon([bow(u), [tx + side * (gap - 6), ty + 98 - u * 140 - 12, tz]], (v) => 9 * (1 - v) + 1, [0.95, 0.72, 0.62], fade, R.solid);
      }
      s.mark(D.ring, a?.px ?? x, a?.py ?? z, 62 + sin(k * 26) * 6, red, fade * 0.9, { y: 3, add: 0.8 });
      s.lamp(tx, tz, 220, red, fade);
      if (!bitten && shut > 0.96) {
        bitten = true;
        e.blood(tx, ty, tz, 34, 320);
        e.flash(tx, ty, tz, 80, red, 0.2);
      }
    });
  },
  spin(e, x, z, p) {
    const y = e.ground(x, z);
    e.show3(0.34, (s, k) => {
      const u = e.unit(p.u);
      const [cx, cz] = u ? [u.px, u.py] : [x, z];
      for (const h of [48, 74]) s.ribbon(Array.from({ length: 16 }, (_, j) => { const a = k * 9 + j * 0.28; return [cx + cos(a) * p.r * 0.72, y + h, cz + sin(a) * p.r * 0.72]; }), (u2) => 20 * u2, [2.2, 1.3, 0.6], (u2) => u2 * (1 - k), R.trail);
    });
    e.wave(x, z, p.r, [1.6, 0.8, 0.35], 0.35, 0.8);
    e.dust(x, z, 8, p.r * 0.7, 120);
    e.g.sound.play('swoosh', { px: x, py: z });
  },
  // Culling Blade: the two blades leave one huge stroke from high above down into the victim, and the ground splits
  chop(e, x, z, p) {
    if (isClassic('korgath')) return FIRST3.chop(e, x, z, p);
    const y = e.ground(x, z);
    const c = p.k ? [2.8, 0.2, 0.08] : [2.4, 0.75, 0.3];
    const me = e.unit(p.s);
    const a = me ? atan2(z - me.py, x - me.px) : -PI / 2;
    const [fx, fz] = [cos(a), sin(a)];
    const [rx, rz] = [-fz, fx];
    e.show3(0.55, (s, k) => {
      const f = out3(min(1, k * 5));
      const fade = 1 - clamp((k - 0.35) / 0.65);
      for (const side of [-1, 1]) {
        // one stroke for each axe: from high out at the side they come together in the victim, past both sides of the health bar
        const at = (t) => {
          const [a0, a1, a2] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
          const along = a0 * -150 + a1 * -10 + a2 * 12;
          const out = side * (a0 * 105 + a1 * 165);
          return [x + fx * along + rx * out, y + a0 * 150 + a1 * 120 + a2 * 34, z + fz * along + rz * out];
        };
        const path = Array.from({ length: 14 }, (_, j) => at((j / 13) * f));
        s.ribbon(path, (u) => 48 * sin(u * PI * 0.88 + 0.1), p.k ? [1.6, 0.02, 0.01] : [1.5, 0.3, 0.04], (u) => fade * (0.4 + u * 0.6), R.beam);
        s.ribbon(path, (u) => 28 * sin(u * PI * 0.88 + 0.1), p.k ? [0.95, 0.03, 0.02] : [1, 0.36, 0.05], (u) => fade * (0.6 + u * 0.4), R.solid);
        s.ribbon(path, (u) => 7 * sin(u * PI * 0.88 + 0.1), [1.3, 1.15, 0.9], (u) => fade * u, R.solid);
      }
    });
    e.flash(x, y + 30, z, p.k ? 130 : 80, c, 0.16);
    e.wave(x, z, p.k ? 250 : 160, c, 0.45, p.k ? 0.9 : 0.6, 0.18);
    e.light(x, z, p.k ? 460 : 240, c, 0.4);
    e.dust(x, z, p.k ? 22 : 14, 40, 300);
    e.show3(1.6, (s, k) => s.mark(D.cracks, x, z, p.k ? 150 : 110, [1.6, 0.3, 0.1], (1 - k) * 0.9, { seed: 0.37, add: 0.6 }));
    e.g.shake(p.k ? 10 : 5);
    if (!p.k) return;
    // a kill: a red cross stands over the place for a moment
    e.show3(0.9, (s, k) => {
      const grow = out3(min(1, k * 4));
      for (const side of [-1, 1]) s.ribbon([[x - side * 62 * grow, y + 150 + 62 * grow, z], [x, y + 150, z], [x + side * 62 * grow, y + 150 - 62 * grow, z]], (u) => 22 * sin(u * PI) + 3, [2.8, 0.15, 0.08], 1 - clamp((k - 0.55) / 0.45), R.beam);
    });
    e.blood(x, y + 60, z, 60, 480);
    e.show3(6, (s, k) => s.mark(D.splat, x, z, 95, [0.2, 0.008, 0.008], min(1, (1 - k) * 3) * 0.9, { seed: 0.61, add: 0 }));
    e.g.sound.play('execute', { px: x, py: z });
  },
  hooked(e, x, z, p) {
    e.blood(x, e.ground(x, z) + 60, z, 18, 280);
    e.g.sound.play('hookhit', { px: x, py: z });
    e.show3(p.d + 0.2, (s) => {
      const [a, b] = [e.unit(p.a), e.unit(p.b)];
      if (a && b) e.chain3(s, e.tipOf(a), e.unitMid(b, 0.5), atan2(b.py - a.py, b.px - a.px));
    });
  },
  devour(e, x, z, p) {
    e.show3(p.d, (s, k, now) => {
      const [a, b] = [e.unit(p.a), e.unit(p.b)];
      if (!b || !a?.has(F.CHANNEL)) return;
      const m = e.unitMid(b, 0.5);
      if (random() < 0.4) e.blood(...m, 4, 260);
      s.lamp(b.px, b.py, 220, [1.7, 0.15, 0.08], 0.7 + 0.3 * sin(now * 16));
      s.ribbon(jagged(m, e.unitMid(a, 0.7), Math.floor(now * 14), 12), 9, [1.3, 0.05, 0.05], 0.7, R.stream);
    });
  },
  blast(e, x, z, p) {
    const c = col(p.c, 2.2);
    const y = e.ground(x, z);
    e.wave(x, z, p.r, c, 0.45);
    e.flash(x, y + 50, z, p.r * 0.7, c, 0.3);
    e.light(x, z, p.r * 2, c, 0.5);
    e.spray(x, y + 30, z, 30, p.r * 2.2, { kind: P.spark, stretch: 5, c, r: 4, life: 0.5, g: 300 }, 0.8);
    e.dust(x, z, 8, 30, 180);
    e.g.sound.play('blast', { px: x, py: z });
  },
  warcry(e, x, z, p) {
    const c = col(p.c, 1.8);
    e.wave(x, z, p.r, c, 0.75, 1, 0.1);
    e.light(x, z, p.r, c, 0.6);
    for (let i = 0; i < 26; i++) { const a = random() * TAU; const r = sqrt(random()) * p.r * 0.7; const [px, pz] = [x + cos(a) * r, z + sin(a) * r]; e.bit(px, e.ground(px, pz) + 5, pz, { kind: P.spark, stretch: 9, c, r: 4, vy: rnd(160, 380), life: 0.6 }); }
  },
  quake(e, x, z, p) {
    const c = col(p.c, p.big ? 1.6 : 1);
    const y = e.ground(x, z);
    e.wave(x, z, p.r, c, p.big ? 0.8 : 0.5, 1, 0.12);
    if (p.big) e.wave(x, z, p.r * 0.75, [2.4, 1, 0.3], 0.55);
    const seed = random();
    e.show3(p.big ? 3.4 : 1.7, (s, k) => s.mark(D.cracks, x, z, p.r * 0.95, [2.4, 0.8, 0.16], min(1, (1 - k) * 2.4), { x: p.big ? 17 : 11, y: max(0, 1 - k * 2.2) * (p.big ? 1 : 0.6), t: out3(min(1, k * 7)) * 1.1, seed }));
    const n = p.big ? 17 : 7;
    const rocks = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU + rnd(-0.2, 0.2); const r = rnd(0.3, 0.9) * p.r; return [x + cos(a) * r, z + sin(a) * r, rnd(0, 6), rnd(0.35, p.big ? 1 : 0.6), a]; });
    e.show3(p.big ? 1.5 : 0.8, (s, k) => { for (const [px, pz, w, h, a] of rocks) { const up = out3(min(1, k * 8)) * (1 - max(0, k - 0.55) / 0.45); s.thing('fx_rock', put(px, e.ground(px, pz) - 90 * (1 - up), pz, w, 0.35 * cos(a), -0.35 * sin(a), 0.75, h), [0.95, 0.82, 0.66]); } });
    for (let i = 0; i < (p.big ? 40 : 14); i++) { const a = random() * TAU; const r = rnd(0.2, 1) * p.r; e.chips(x + cos(a) * r, y + 10, z + sin(a) * r, 1, p.big ? 560 : 330, '#8a6a48', rnd(4, 9)); }
    e.dust(x, z, p.big ? 44 : 14, p.r * 0.8, p.r * 0.9);
    e.light(x, z, p.r * 1.8, [2.2, 1, 0.3], 0.5);
    e.g.shake(p.big ? 13 : 5);
    e.g.sound.play(p.big ? 'bigquake' : 'quake', { px: x, py: z });
  },
  slash(e, x, z, p) {
    const y = e.ground(x, z) + 55;
    const a = p.a + PI / 2;
    const tilt = rnd(-60, 60);
    const c = [2.6, 0.9, 0.45];
    e.show3(0.3, (s, k) => {
      const w = (u) => 24 * sin(u * PI) * (1 - k);
      s.ribbon([[x - cos(a) * 125, y - tilt, z - sin(a) * 125], [x + sin(a) * 36, y, z - cos(a) * 36], [x + cos(a) * 125, y + tilt, z + sin(a) * 125]], w, c, 1 - k);
      s.ribbon([[x - cos(a) * 125, y - tilt, z - sin(a) * 125], [x + sin(a) * 36, y, z - cos(a) * 36], [x + cos(a) * 125, y + tilt, z + sin(a) * 125]], (u) => w(u) * 0.25, [3, 3, 3], 1 - k);
      s.ribbon([[p.x0, y, p.y0], [x, y, z]], 26 * (1 - k), [1.6, 0.35, 0.2], (u) => u * (1 - k) * 0.6, R.stream);
    });
    e.light(x, z, 260, c, 0.25);
    e.embers(x, y, z, 7, 330);
    e.g.sound.play('slash', { px: x, py: z });
  },
  volleyup(e, x, z, p) {
    const y = e.ground(x, z) + 90;
    for (let i = 0; i < 9; i++) {
      const [tx, tz] = [p.x + rnd(-260, 260), p.y + rnd(-260, 260)];
      const d = rnd(0, 0.1);
      e.show3(0.24 + d, (s, k) => {
        const f = (q) => [x + (tx - x) * q, y + sin(q * PI) * 380 - q * 90, z + (tz - z) * q];
        const q = max(0, k * 1.3 - 0.3);
        s.ribbon([f(q), f(max(0, q - 0.06)), f(max(0, q - 0.12))], 9, [3, 1.5, 0.5], (u) => 1 - u);
      });
    }
    e.flash(x, y, z, 110, [3, 1.7, 0.6]);
    e.light(x, z, 340, [2.6, 1.4, 0.5], 0.25);
    e.g.sound.play('mortar', { px: x, py: z });
  },
  blinkout(e, x, z, p) {
    const c = col(p.c, 2);
    const y = e.ground(x, z);
    e.spray(x, y + 60, z, 26, 260, { kind: P.star, c, r: 9, life: 0.6 });
    e.spray(x, y + 50, z, 10, 90, { kind: P.smoke, c: mixed(col(p.c), [0.02, 0.02, 0.03], 0.6), a: 0.7, r: 22, grow: 34, life: 0.8, add: 0.2 });
    e.wave(x, z, 120, c, 0.4);
    e.light(x, z, 300, c, 0.4);
    e.g.sound.play('blink', { px: x, py: z });
  },
  blinkin(e, x, z, p) {
    const c = col(p.c, 2);
    const y = e.ground(x, z);
    e.show3(0.4, (s, k) => s.ribbon([[x, y, z], [x, y + 330, z]], 50 * (1 - k), c, (u) => (1 - u) * (1 - k)));
    e.spray(x, y + 60, z, 26, 260, { kind: P.star, c, r: 9, life: 0.6 });
    e.wave(x, z, 140, c, 0.45);
    e.light(x, z, 300, c, 0.4);
  },
  volley(e, x, z, p) {
    if (isClassic('sylara')) return FIRST3.volley(e, x, z, p);
    const u = e.unit(p.u);
    if (u) {
      u.gunBurst = e.g.state.rt;
      u.gunBurstAngle = p.a;
    }
    const duration = p.r / 1900;
    for (let i = 0; i < GUNNER_PULSES; i++) {
      const phase = i / (GUNNER_PULSES - 1);
      const delay = phase * GUNNER_SWEEP;
      const a = p.a + (phase * 2 - 1) * p.h;
      const dx = cos(a);
      const dz = sin(a);
      const tx = x + dx * p.r;
      const tz = z + dz * p.r;
      let from;
      e.show3(duration, (s, k) => {
        const age = k * duration - delay;
        if (age < 0) return;
        if (!from) {
          const tip = u?.fig && !u.has(F.HEX) && hypot(u.px - x, u.py - z) < 160 ? u.fig.tip([0, 0, 0]) : null;
          from = tip && hypot(tip[0] - x, tip[2] - z) < 260 ? tip : [x + dx * 64, e.ground(x, z) + 70, z + dz * 64];
          if (tip === from) e.gunnerCasing(u, a);
        }
        const q = age / (duration - delay);
        const px = lerp(from[0], tx, q);
        const pz = lerp(from[2], tz, q);
        const y = lerp(from[1], e.ground(px, pz) + 44, q);
        const tail = min(134, q * p.r);
        if (age < 0.087) gunFlash(s, from, a, age / 0.087, true);
        gunTracer(s, [[px, y, pz], [px - dx * tail, y + tail * 0.04, pz - dz * tail]], ICE_TRACER, min(1, (1 - q) * 4));
      });
    }
  },
  nova(e, x, z, p) {
    const c = col(p.c, 1.8);
    const y = e.ground(x, z);
    e.wave(x, z, p.r, c, 0.6, 1, 0.14);
    e.light(x, z, p.r * 1.8, [0.9, 1.7, 2.4], 0.7);
    e.flash(x, y + 40, z, p.r * 0.6, [1.4, 2.2, 3], 0.25);
    e.spray(x, y + 20, z, 40, p.r * 2.4, { kind: P.chip, c: [0.8, 1.4, 1.8], r: 5, life: 0.7, g: 500, spin: 9, add: 0.4 }, 0.8);
    for (let i = 0; i < 12; i++) { const a = random() * TAU; e.bit(x + cos(a) * p.r * 0.5, y + 14, z + sin(a) * p.r * 0.5, { kind: P.smoke, c: [0.75, 0.95, 1.15], a: 0.4, r: 30, vx: cos(a) * 160, vz: sin(a) * 160, life: 0.9, grow: 40, add: 0.2 }); }
    const ice = Array.from({ length: 22 }, () => { const a = random() * TAU; const r = sqrt(rnd(0.03, 0.85)) * p.r; return [x + cos(a) * r, z + sin(a) * r, random() * 6, rnd(0.5, 1.15), a]; });
    e.show3(1.5, (s, k) => {
      s.mark(D.frost, x, z, p.r, [0.5, 0.78, 1], min(1, (1 - k) * 2), { seed: 0.7, add: 0.1 });
      for (const [px, pz, w, h, a] of ice) { const up = out3(min(1, k * 9)) * (1 - max(0, k - 0.6) / 0.4); s.thing('fx_ice', put(px, e.ground(px, pz) - 8, pz, w, 0.32 * sin(a), 0.32 * cos(a), 0.55 * up + 0.01, h * up + 0.01), [1, 1, 1], 1.2); }
    });
    e.g.sound.play('ice', { px: x, py: z });
  },
  frostbite(e, x, z) {
    const y = e.ground(x, z);
    e.spray(x, y + 50, z, 22, 230, { kind: P.chip, c: [0.8, 1.4, 1.8], r: 4, life: 0.6, g: 400, spin: 9, add: 0.4 });
    e.wave(x, z, 110, [0.9, 1.6, 2.2], 0.4);
    e.light(x, z, 260, [0.7, 1.3, 2], 0.5);
    e.g.sound.play('ice', { px: x, py: z });
  },
  icicle(e, x, z, p) {
    const y = e.ground(x, z);
    const w = random() * 6;
    e.show3(0.6, (s, k) => {
      const f = min(1, k * 3.2);
      if (k < 0.72) s.thing('fx_ice', put(x + 60 * (1 - f), y + 330 * (1 - f) + 52, z - 40 * (1 - f), w, PI, 0, 0.75, (k < 0.31 ? 1.2 : 1.2 * (1 - (k - 0.31) / 0.42)) + 0.01), [1, 1, 1], 1.5);
      if (k > 0.31) s.mark(D.wave, x, z, p.r * 0.7, [0.9, 1.6, 2.2], 1 - (k - 0.31) / 0.69, { t: out3((k - 0.31) / 0.69), x: 0.2, add: 0.8 });
    });
    setTimeout(() => { e.spray(x, y + 20, z, 10, 330, { kind: P.chip, c: [0.8, 1.4, 1.8], r: 5, life: 0.5, g: 600, spin: 9, add: 0.4 }); e.light(x, z, 190, [0.7, 1.2, 1.8], 0.25); }, 180);
    e.g.sound.play('icicle', { px: x, py: z });
  },
  warn(e, x, z, p) {
    const c = col(p.c, 1.5);
    e.show3(p.d, (s, k) => { s.mark(D.area, x, z, p.r, c, 0.55 + 0.45 * k, { t: k, add: 0.6 }); s.lamp(x, z, p.r * 1.4, c, k * 0.7); });
  },
  pillar(e, x, z, p) {
    const y = e.ground(x, z);
    e.show3(0.7, (s, k) => {
      s.ribbon([[x, y - 20, z], [x, y + 330, z], [x, y + 640, z]], (u) => p.r * (0.62 - k * 0.4) * (1 - u * 0.35), [2.8, 0.95, 0.2], (u) => (1 - u) * (1 - k) * 1.2, R.stream);
      s.ribbon([[x, y - 20, z], [x, y + 560, z]], p.r * 0.2 * (1 - k), [3.4, 2.6, 1.4], (u) => (1 - u) * (1 - k));
      s.lamp(x, z, p.r * 2.8, [3, 1.1, 0.3], 1 - k);
    });
    e.show3(3.2, (s, k) => s.mark(D.scorch, x, z, p.r * 0.95, [0.02, 0.012, 0.01], 0.85 * min(1, (1 - k) * 2.4), { seed: 0.4, add: 0 }));
    e.wave(x, z, p.r * 1.3, [2.8, 1, 0.25], 0.5);
    for (let i = 0; i < 70; i++) { // tall in the middle, low at the rim
      const a = random() * TAU;
      const d = sqrt(random()) * 0.9;
      const big = random() < 0.3;
      e.bit(x + cos(a) * d * p.r, y + rnd(0, 50), z + sin(a) * d * p.r, { kind: P.flame, turn: 0, c: random() < 0.35 ? EMBER : FIRE, r: big ? rnd(46, 74) : rnd(16, 34), vy: rnd(120, 640) * (1.15 - d), life: rnd(0.4, 0.95), drag: 1.1, grow: big ? 20 : -8 });
    }
    for (let i = 0; i < 9; i++) e.bit(x + rnd(-0.5, 0.5) * p.r, y + rnd(120, 260), z + rnd(-0.5, 0.5) * p.r, { kind: P.smoke, c: [0.12, 0.09, 0.08], r: rnd(40, 70), vy: rnd(90, 190), life: rnd(1, 1.7), grow: 40, a: 0.5, drag: 0.7, add: 0 });
    e.embers(x, y + 20, z, 24, 460);
    e.g.shake(5);
    e.g.sound.play('fireblast', { px: x, py: z });
  },
  bolt(e, x, z, p) {
    const c = col(p.c, 2.2);
    e.show3(0.46, (s, k, now) => {
      const [a, b] = [e.unit(p.a), e.unit(p.b)];
      const to = b ? e.unitMid(b, 0.55) : [x, e.ground(x, z) + 60, z];
      const from = a ? e.tipOf(a) : to;
      lightning(s, from, to, c, 9 * (1 - k) + 1, 1 - k, now);
      s.dot(...to, 150 * (1 - k * 0.4), c, (1 - k) * 0.9, P.flare, { seed: Math.floor(now * 24) * 0.13 % 1 });
      s.lamp(to[0], to[2], 460, c, (1 - k) * 1.4);
      s.lamp(from[0], from[2], 260, c, 1 - k);
    });
    const y = e.ground(x, z) + 60;
    e.spray(x, y, z, 34, 420, { kind: P.spark, stretch: 6, c, r: 4, life: 0.5 });
    e.wave(x, z, 170, c, 0.45);
    e.g.shake(7);
    e.g.sound.play('zap', { px: x, py: z });
  },
  hex(e, x, z, p) {
    const c = col(p.c ?? '#9aff6a', 1.6);
    const y = e.ground(x, z);
    e.spray(x, y + 40, z, 16, 150, { kind: P.smoke, c: mixed(col(p.c ?? '#9aff6a'), [0.1, 0.1, 0.1], 0.4), a: 0.75, r: 22, grow: 30, life: 0.8, add: 0.15 });
    e.spray(x, y + 50, z, 20, 260, { kind: P.star, c, r: 10, life: 0.7 });
    e.wave(x, z, 130, c, 0.45);
    e.light(x, z, 260, c, 0.4);
    e.g.sound.play('hex', { px: x, py: z });
  },
  leech(e, x, z, p) {
    e.show3(p.d, (s, k, now) => {
      const [a, b] = [e.unit(p.a), e.unit(p.b)];
      if (!a || !b || !a.has(F.CHANNEL)) return;
      const [f, t] = [e.unitMid(b, 0.55), e.tipOf(a)];
      const [dx, dz] = [t[0] - f[0], t[2] - f[2]];
      const l = hypot(dx, dz) || 1;
      for (let i = 0; i < 3; i++) s.ribbon(Array.from({ length: 13 }, (_, j) => { const q = j / 12; const w = sin(q * PI) * 20; const o = sin(q * 9 - now * 9 + i * 2.1) * w; return [f[0] + dx * q - (dz / l) * o, lerp(f[1], t[1], q) + cos(q * 9 - now * 9 + i * 2.1) * w, f[2] + dz * q + (dx / l) * o]; }), i ? 11 : 5, i ? [0.3, 0.7, 2] : [1.4, 2, 3], 0.85, R.stream);
      s.lamp(b.px, b.py, 200, [0.3, 0.6, 1.8], 0.9);
      s.lamp(a.px, a.py, 200, [0.3, 0.6, 1.8], 0.7);
      if (random() < 0.4) e.bit(...f, { kind: P.star, c: [0.6, 1.2, 2.6], r: 7, vx: dx * 1.4, vy: rnd(-30, 60), vz: dz * 1.4, life: 0.6, drag: 0 });
    });
    e.g.sound.play('leech', { px: x, py: z });
  },
  holy(e, x, z, p) {
    const y = e.ground(x, z);
    e.wave(x, z, p.r, [2, 1.5, 0.5], p.big ? 0.95 : 0.6);
    e.show3(p.big ? 1.1 : 0.75, (s, k) => {
      s.ribbon([[x, y, z], [x, y + 900, z]], (p.big ? 130 : 74) * (1 - k * 0.5), [2, 1.55, 0.65], (u) => (1 - u * 0.8) * (1 - k) * 0.75);
      s.mark(D.circle, x, z, p.r * 0.8, [1.9, 1.35, 0.45], 1 - k, { x: 1.2, add: 0.55 });
      s.lamp(x, z, p.r * 2, [2.4, 1.8, 0.7], 1 - k);
    });
    for (let i = 0; i < (p.big ? 54 : 26); i++) { const a = random() * TAU; const d = sqrt(random()) * p.r; const [px, pz] = [x + cos(a) * d, z + sin(a) * d]; e.bit(px, e.ground(px, pz) + 4, pz, { kind: P.star, vy: rnd(80, 300), c: [2, 1.6, 0.7], r: rnd(6, 13), life: rnd(0.6, 1.2), drag: 0.8 }); }
    e.g.sound.play('holy', { px: x, py: z });
  },
  spellblock(e, x, z) {
    e.wave(x, z, 130, [0.5, 2, 1.8], 0.5);
    e.light(x, z, 280, [0.5, 2, 1.8], 0.5);
    e.spray(x, e.ground(x, z) + 70, z, 22, 250, { kind: P.star, c: [1.1, 2.2, 2], r: 9 });
    e.g.sound.play('shield', { px: x, py: z });
  },
  shield(e, x, z) {
    e.wave(x, z, 110, [2, 1.5, 0.5], 0.5);
    e.light(x, z, 240, [2, 1.5, 0.5], 0.5);
    e.spray(x, e.ground(x, z) + 60, z, 14, 180, { kind: P.star, c: [2, 1.6, 0.6], r: 9 });
    e.g.sound.play('shield', { px: x, py: z });
  },
  cleave(e, x, z, p) {
    const y = e.ground(x, z) + 46;
    e.show3(0.26, (s, k) => {
      const r = p.r * (0.55 + 0.45 * out3(k));
      s.ribbon(Array.from({ length: 13 }, (_, j) => { const a = p.a - 1.1 + (j / 12) * 2.2; return [x + cos(a) * r, y, z + sin(a) * r]; }), (u) => 26 * sin(u * PI), [2.2, 1.5, 0.6], (1 - k) * 0.9);
      s.mark(D.cone, x, z, r, [1.6, 1, 0.35], (1 - k) * 0.5, { turn: p.a, x: 1.1, add: 0.7 });
    });
    e.embers(x + cos(p.a) * p.r * 0.7, y, z + sin(p.a) * p.r * 0.7, 6, 260);
  },
  collapse(e, x, z, p) {
    const y = e.ground(x, z);
    e.g.shake(p.big ? 26 : 13);
    e.wave(x, z, p.r * 4, [2.6, 1.3, 0.4], 0.9, 1, 0.1);
    e.light(x, z, p.r * 7, [2.8, 1.3, 0.4], 0.9);
    e.flash(x, y + 120, z, p.r * 3, [3, 1.6, 0.6], 0.4);
    e.chips(x, y + 120, z, p.big ? 90 : 44, 720, '#a89c86', 11);
    e.embers(x, y + 90, z, p.big ? 80 : 40, 700);
    e.dust(x, z, p.big ? 60 : 28, p.r * 1.4, p.r * 3);
  },
  aegis(e, x, z, p) {
    e.show3(p.d, (s, k, now) => {
      const y = e.ground(x, z);
      s.mark(D.circle, x, z, 120, [2, 1.4, 0.35], 0.4 + 0.6 * k, { x: 1 + k * 3, add: 0.55 });
      s.dot(x, y + 60 + k * 50, z, 40 + 30 * k + sin(now * 8) * 5, [2.2, 1.5, 0.4], 0.5 + k * 0.5, P.glow);
      s.dot(x, y + 60 + k * 50, z, 34 + 20 * k, [2.6, 2, 0.8], 0.8, P.star, { turn: now });
      s.lamp(x, z, 380, [2.2, 1.5, 0.4], 0.4 + k);
      if (random() < 0.5) { const a = random() * TAU; e.bit(x + cos(a) * 130, y + 10, z + sin(a) * 130, { kind: P.star, c: [2, 1.4, 0.4], r: 8, vx: -cos(a) * 120, vz: -sin(a) * 120, vy: 90, life: 0.9, drag: 0.2 }); }
    });
  },
  respawn(e, x, z) {
    const y = e.ground(x, z);
    e.show3(1.1, (s, k) => { s.ribbon([[x, y, z], [x, y + 800, z]], 62 * (1 - k * 0.6), [1, 1.6, 2.2], (u) => (1 - u) * (1 - k)); s.mark(D.circle, x, z, 120, [0.9, 1.5, 2], 1 - k, { x: 2, add: 0.55 }); s.lamp(x, z, 420, [1, 1.6, 2.2], 1 - k); });
    e.wave(x, z, 180, [1, 1.6, 2.2], 0.9);
    for (let i = 0; i < 30; i++) e.bit(x + rnd(-46, 46), y + rnd(0, 40), z + rnd(-46, 46), { kind: P.star, vy: rnd(100, 320), c: [1.2, 1.7, 2.2], r: rnd(6, 12), life: rnd(0.6, 1.3), drag: 0.6 });
  },
  chain(e, x, z, p) {
    e.show3(0.3, (s, k, now) => {
      let prev = e.unit(p.a);
      for (const id of p.l) {
        const u = e.unit(id);
        if (!u) continue;
        if (prev) lightning(s, prev === e.unit(p.a) ? e.tipOf(prev) : e.unitMid(prev), e.unitMid(u), [0.5, 1.1, 2.8], 5, 1 - k, now + id);
        s.lamp(u.px, u.py, 240, [0.6, 1.2, 2.8], 1 - k);
        prev = u;
      }
    });
    for (const id of p.l) { const u = e.unit(id); if (u) e.embers(...e.unitMid(u), 7, 280, '#8fc8ff'); }
    e.g.sound.play('chain', { px: x, py: z });
  },
  sparkle(e, x, z, p) { e.spray(x, e.ground(x, z) + 50, z, 26, 190, { kind: P.star, c: col(p.c, 2), r: 9, life: 1 }); },
  dust(e, x, z, p) {
    e.wave(x, z, p.r, [1.2, 0.8, 1.6], 0.8);
    for (let i = 0; i < 60; i++) { const a = random() * TAU; const v = rnd(0.3, 1.5) * p.r; e.bit(x, e.ground(x, z) + rnd(10, 70), z, { kind: random() < 0.6 ? P.star : P.smoke, c: [0.9, 0.65, 1.2], a: 0.7, r: rnd(6, 16), vx: cos(a) * v, vz: sin(a) * v, life: 1.2, drag: 2.4, add: 0.6 }); }
  },
  force(e, x, z, p) {
    const y = e.ground(x, z);
    for (let i = 0; i < 26; i++) { const v = rnd(240, 860); e.bit(x + rnd(-26, 26), y + rnd(10, 90), z + rnd(-26, 26), { kind: P.spark, stretch: 9, vx: cos(p.a) * v, vz: sin(p.a) * v, c: [0.7, 1.5, 2.3], r: rnd(3, 5), life: 0.5 }); }
    e.wave(x, z, 110, [0.7, 1.4, 2.1], 0.35);
    e.g.sound.play('swoosh', { px: x, py: z });
  },
  cyclone(e, x, z, p) {
    e.show3(p.d, (s, k, now) => {
      const u = e.unit(p.u);
      const [cx, cz] = u ? [u.px, u.py] : [x, z];
      const y = e.ground(cx, cz);
      for (let i = 0; i < 9; i++) {
        const r = 22 + i * 11;
        const h = y + 8 + i * 25;
        s.ribbon(Array.from({ length: 13 }, (_, j) => { const a = now * 11 + i * 0.8 + j * 0.34; return [cx + cos(a) * r + sin(now * 5 + i) * 8, h + j * 1.2, cz + sin(a) * r]; }), (q) => 12 * sin(q * PI), [0.8, 1, 1.15], (0.62 - i * 0.045) * min(1, (1 - k) * 6), R.trail);
      }
      if (random() < 0.5) e.dust(cx, cz, 1, 30, 120, '#a89c86');
    });
    e.g.sound.play('wind', { px: x, py: z });
  },
  bash(e, x, z) {
    const y = e.ground(x, z) + 70;
    e.flash(x, y, z, 90, [2.4, 1.8, 0.7]);
    e.embers(x, y, z, 14, 330, '#ffe08a');
    e.g.sound.play('bash', { px: x, py: z });
  },
};

/** For the tests: everything the 3D view can show. */
export const PICTURES3 = { fx: Object.keys(FX3), shots: Object.keys(SHOT), zones: Object.keys(ZONES) };
