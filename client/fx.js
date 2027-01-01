// Projectiles, particles, spell effects and floating numbers. Everything here is cosmetic.
import { F, K } from '/shared/constants.js';
import { TAU, alpha, bolt, circle, drawIcon, ellipse, freeSpot, glow, poly, shade } from './draw.js';
import { GUNNER_PULSES, GUNNER_SWEEP } from './gunner-burst.js';
import { gunnerMuzzle } from './gunner.js';
import { tr } from './lang.js';
import { drawnShot, isClassic } from './looks.js';
import { ORIGINAL_FX, ORIGINAL_LINES, ORIGINAL_MISSILES } from './originals2d.js';
import { HERO_SCALE } from './sprites.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const MAX_PARTICLES = 900;

const PROJ = {
  bullet: { c: '#ffe0a0', r: 5, trail: 1 }, arrow: { c: '#e8e0c8', shape: 'arrow' }, frostarrow: { c: '#8fe0ff', r: 5, trail: 1 },
  frost: { c: '#9fe0ff', r: 9, glow: 1, trail: 1 }, fire: { c: '#ff8a30', r: 10, glow: 1, trail: 1 }, shadow: { c: '#c070ff', r: 9, glow: 1, trail: 1 },
  frostarrow_classic: { c: '#8fe0ff', shape: 'arrow', trail: 1, glow: 1 },
  creepbolt: { c: '#d8ff9a', r: 6, glow: 1 }, boulder: { c: '#8a8074', shape: 'rock' }, feather: { c: '#d0b8f0', shape: 'arrow' },
  tower: { c: '#ffc060', r: 13, glow: 1, trail: 2 }, fountain: { c: '#ffffff', r: 12, glow: 1, trail: 2 }, hammer: { c: '#7fb8ff', shape: 'hammer', glow: 1, trail: 2 },
  snipe: { c: '#ff6a4a', r: 11, glow: 1, trail: 3 }, dagger: { c: '#aab4ff', shape: 'dagger', glow: 1, trail: 1 },
  ...ORIGINAL_MISSILES,
};

function flatMuzzle(x, y, a, pose, back = 0) {
  const [dx, dy] = gunnerMuzzle(pose, back);
  return [x + HERO_SCALE * (Math.cos(a) * dx - Math.sin(a) * dy), y + HERO_SCALE * (Math.sin(a) * dx + Math.cos(a) * dy)];
}

function tracer(c, cold, length) {
  const color = cold ? '#76d8ff' : '#f2b958';
  glow(c, -8, 0, cold ? 19 : 14, color, 0.68);
  poly(c, [-length, 0, -15, -3.5, 6, -4, 15, 0, 6, 4, -15, 3.5]);
  c.fillStyle = color;
  c.fill();
  poly(c, [-length * 0.6, 0, 5, -1.8, 12, 0, 5, 1.8]);
  c.fillStyle = cold ? '#eafaff' : '#ffefb8';
  c.fill();
}

function muzzleFlare(c, x, y, a, k, cold) {
  const color = cold ? '#8ddcff' : '#ffbf61';
  c.save();
  c.translate(x, y);
  c.rotate(a);
  glow(c, 0, 0, 37 + 13 * k, color, (1 - k) * 0.84);
  c.globalAlpha *= (1 - k) ** 1.6;
  poly(c, [-4, 0, 5, -6, 10, -20, 14, -5, 53, 0, 14, 5, 10, 20, 5, 6]);
  c.fillStyle = color;
  c.fill();
  poly(c, [-3, 0, 9, -3.8, 35, 0, 9, 3.8]);
  c.fillStyle = cold ? '#f1fcff' : '#fff0c6';
  c.fill();
  c.restore();
}

/** Somebody jumps or is thrown through the air: how far along (0 to 1) and how high, or null. */
export function hop(u, now) {
  if (!u.hop) return null;
  const k = (now - u.hop.t) / u.hop.d;
  if (k >= 1) {
    u.hop = null;
    return null;
  }
  return { k: Math.max(0, k), h: k < 0 ? 0 : 4 * u.hop.h * k * (1 - k), toss: u.hop.toss };
}

export class Effects {
  constructor(game) {
    this.g = game; // { state, sound, shake(amount) }
    this.parts = [];
    this.projectiles = new Map();
    this.lines = []; // linear projectiles
    this.anims = []; // { t, dur, draw(ctx, k, now), ground, over }
    this.texts = [];
    this.words = new Map(); // unit id -> what it says
    this.corpses = [];
    this.table = FX;
  }

  // --- building blocks -----------------------------------------------------------------------------

  part(x, y, o) {
    if (this.parts.length > MAX_PARTICLES) this.parts.shift();
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0.6, age: 0, r: 5, c: '#fff', drag: 2.5, add: true, grow: 0, ...o });
  }

  burst(x, y, n, speed, o) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = speed * rnd(0.3, 1);
      this.part(x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.35, 0.8), ...o, r: (o.r ?? 5) * rnd(0.6, 1.3) });
    }
  }

  anim(dur, draw, o = {}) { this.anims.push({ age: 0, dur, draw, ground: false, ...o }); }

  ring(x, y, r, c, dur = 0.5, w = 9) {
    this.anim(dur, (ctx, k) => {
      const e = 1 - (1 - k) ** 3;
      ctx.strokeStyle = alpha(c, (1 - k) * 0.9);
      ctx.lineWidth = w * (1 - k) + 1.5;
      circle(ctx, x, y, r * e);
      ctx.stroke();
      ctx.fillStyle = alpha(c, (1 - k) * 0.16);
      ctx.fill();
    }, { ground: true });
  }

  text(x, y, str, c, size = 22, o = {}) {
    if (this.texts.length > 70) this.texts.shift();
    this.texts.push({ x: x + rnd(-34, 34), y: y - 34 + rnd(-14, 14), str, c, size, age: 0, life: 0.95, vy: -62, ...o });
  }

  unit(id) { return this.g.state.ents.get(id) ?? this.g.state.left.get(id); }

  // --- server events ----------------------------------------------------------------------------------

  handle(ev) {
    const [name] = ev;
    const st = this.g.state;
    switch (name) {
      case 'a': {
        const u = this.unit(ev[1]);
        if (u) u.atk = { t: st.rt, point: ev[3], interval: ev[4], target: ev[2] };
        break;
      }
      case 'c': {
        const u = this.unit(ev[1]);
        if (!u) break;
        u.casting = { t: st.rt, dur: Math.max(120, ev[3]), ab: ev[2], point: ev[3], target: ev[4] };
        if (ev[2] === 'assassinate') this.crosshair(ev[4], ev[3] / 1000);
        break;
      }
      case 'k': { // instant spells are not announced, they just go off
        const u = this.unit(ev[1]);
        if (u && !(u.casting?.ab === ev[2] && st.rt - u.casting.t < u.casting.point + 400)) u.casting = { t: st.rt, dur: 240, ab: ev[2], point: 0 };
        break;
      }
      case 'p': {
        const [, id, sprite, src, target, speed, x, y, crit] = ev;
        const s = this.unit(src);
        const own = s && !s.isBuilding && Math.hypot(s.px - x, s.py - y) < 120; // otherwise it has bounced off somebody else
        const shot = s?.type === 'sylara' ? drawnShot(sprite) : sprite; // the first Drow Ranger has a bow
        const cold = shot === 'frostarrow';
        const gun = own && s.type === 'sylara' && (cold || shot === 'bullet') && !s.has(F.HEX);
        const a = s?.angle ?? 0;
        const [ox, oy] = gun ? flatMuzzle(s.px, s.py - (s.air ?? 0), a, { windup: 1 }) : own ? [s.px + Math.cos(a) * 34, s.py + Math.sin(a) * 34] : [x, y];
        if (s?.type === 'death_ward') s.atk = { t: st.rt, point: 0, interval: 400, target }; // it has no blow of its own
        this.projectiles.set(id, { sprite: shot, target, speed, x: ox, y: oy, a: gun ? a : 0, gun, crit, age: 0 });
        if (gun) {
          this.anim(0.13, (c, k) => muzzleFlare(c, ox, oy, a, k, cold));
          const [bx, by] = flatMuzzle(s.px, s.py - (s.air ?? 0), a, { windup: 1 }, 53);
          this.part(bx, by, { vx: Math.sin(a) * -105, vy: Math.cos(a) * 105, r: 2.5, c: '#d9a95b', life: 0.33, add: false });
        }
        break;
      }
      case 'l': {
        const [, id, sprite, x, y, a, speed, range, width, src, widen] = ev; // widen: how wide it is at the end
        this.lines.push({ id, sprite, x, y, a, speed, range, width, widen, src, d: 0, age: 0, done: 0 });
        break;
      }
      case 'pe': {
        const p = this.projectiles.get(ev[1]);
        if (p) this.projectiles.delete(ev[1]);
        const l = this.lines.find((q) => q.id === ev[1]);
        if (l) l.done = 1;
        break;
      }
      case 'd': this.damage(ev); break;
      case 'h': {
        const u = this.unit(ev[1]);
        if (!u) break;
        if (u.pid === st.you || ev[2] >= 60) this.text(u.px, u.py, `+${ev[2]}`, '#70f090', 21);
        for (let i = 0; i < 6; i++) this.part(u.px + rnd(-24, 24), u.py + rnd(-20, 20), { vy: -rnd(30, 70), c: '#60f090', r: rnd(4, 8), life: 0.8, drag: 0.5 });
        break;
      }
      case 'm': {
        const u = this.unit(ev[1]);
        if (u) this.text(u.px, u.py, ev[2] === 1 ? tr`immune` : ev[2] === 2 ? tr`uphill miss` : tr`miss`, '#c8ccd8', 17);
        break;
      }
      case 'x': this.death(ev); break;
      case 'dn': {
        const u = this.unit(ev[1]);
        if (u) this.text(u.px, u.py - 14, tr`denied!`, '#c080ff', 22, { life: 1.2 });
        break;
      }
      case 'lv': {
        const u = this.unit(ev[1]);
        if (!u) break;
        this.ring(u.px, u.py, 130, '#ffe27a', 0.8);
        for (let i = 0; i < 22; i++) this.part(u.px + rnd(-34, 34), u.py + rnd(-30, 30), { vy: -rnd(60, 150), c: '#ffd860', r: rnd(3, 8), life: rnd(0.7, 1.3), drag: 0.6 });
        break;
      }
      case 'rune': {
        const u = this.unit(ev[1]);
        if (u) {
          this.ring(u.px, u.py, 120, '#ffffff', 0.6);
          this.burst(u.px, u.py, 22, 220, { c: '#ffe9a0' });
        }
        break;
      }
      case 'fx': {
        const u = (ev[1] === 'leap' || ev[1] === 'toss') && this.unit(ev[4].u);
        if (u) u.hop = { t: performance.now() / 1000, d: ev[4].d, h: ev[4].h, toss: ev[1] === 'toss' };
        this.table[ev[1]]?.(this, ev[2], ev[3], ev[4] || {});
        break;
      }
      default:
    }
  }

  damage([, id, amount, type, crit, src]) {
    const st = this.g.state;
    const t = this.unit(id);
    if (!t) return;
    const by = this.unit(src);
    const mine = st.hero && (src === st.hero.id || (by?.illusion && by.owner === st.you));
    const onMe = t.pid === st.you && st.you >= 0;
    if (type === 0 && !t.isBuilding && amount > 6) {
      const n = crit ? 9 : 3;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        this.part(t.px, t.py, { vx: Math.cos(a) * rnd(40, 170), vy: Math.sin(a) * rnd(40, 170), c: t.type === 'golem' ? '#9a9488' : '#b01818', r: rnd(2.5, 5.5), life: 0.4, add: false });
      }
    }
    if (crit) {
      this.text(t.px, t.py - 12, `${amount}!`, '#ff3a2a', 34, { life: 1.15, pop: 1 });
    } else if ((mine && amount >= 4) || (onMe && amount >= 25)) {
      this.text(t.px, t.py, String(amount), onMe ? '#ff8070' : type === 0 ? '#f4f0e4' : type === 1 ? '#8fd0ff' : '#ffb0f0', onMe ? 18 : 20);
    }
    if (onMe && amount > t.maxHp * 0.12) this.g.shake(Math.min(9, (amount / t.maxHp) * 26));
  }

  death([, id]) {
    const u = this.unit(id);
    if (!u) return;
    if (u.isBuilding || u.kind === K.WARD || u.kind === K.SUMMON || u.kind === K.COURIER) {
      this.burst(u.px, u.py, 14, 160, { c: '#c8b48a', add: false });
      return;
    }
    this.corpses.push({ kind: u.kind, type: u.type, team: u.team, level: u.level, x: u.px, y: u.py, a: u.angle, age: 0, dur: u.isHero ? 2.4 : 1.2, spin: rnd(-0.6, 0.6) });
    if (u.isHero) {
      this.ring(u.px, u.py, 110, '#ff4a3a', 0.7);
      this.burst(u.px, u.py, 26, 230, { c: '#c02020', add: false, r: 6 });
      for (let i = 0; i < 16; i++) this.part(u.px + rnd(-20, 20), u.py + rnd(-20, 20), { vy: -rnd(40, 120), c: '#d8e8ff', r: rnd(5, 11), life: rnd(0.8, 1.6), drag: 0.4 });
    } else this.burst(u.px, u.py, 6, 120, { c: '#8a2020', add: false, r: 4 });
  }

  /** Marker on the target of a long-range shot. */
  crosshair(id, dur) {
    this.anim(dur + 0.4, (ctx, k, now) => {
      const u = this.unit(id);
      if (!u) return;
      ctx.save();
      ctx.translate(u.px, u.py);
      ctx.rotate(now * 1.4);
      ctx.globalAlpha = Math.min(1, k * 6) * 0.95;
      drawIcon(ctx, 'crosshair', 0, 0, 120 - Math.min(1, k * 1.4) * 40, '#ff3020');
      ctx.restore();
    }, { over: true });
  }

  /** Somebody speaks: words above the head for a while. */
  speech(id, text, seconds) {
    const u = this.unit(id);
    if (u) this.words.set(id, { u, text, born: performance.now() / 1000, dur: seconds });
  }

  /** In screen coordinates, above bars and names. */
  drawSpeech(view) {
    const now = performance.now() / 1000;
    for (const [id, b] of this.words) {
      const age = now - b.born;
      if (age > b.dur) {
        this.words.delete(id);
        continue;
      }
      const u = this.unit(id) ?? b.u; // last words are spoken after the unit is gone
      if (!view.visible(u)) continue;
      const p = view.over(u, u.radius + 44);
      const k = Math.min(1, age * 9, (b.dur - age) * 5);
      const wide = (c) => {
        c.font = 'italic 600 17px "Barlow Condensed", sans-serif';
        return c.measureText(b.text).width + 22;
      };
      view.dim = k;
      view.stamp(`speech ${b.text}`, p.x, p.y - 62 - (1 - k) * 6, (c) => [wide(c) / 2 + 2, 2, wide(c) / 2 + 2, 38], (c) => {
        const w = wide(c);
        c.fillStyle = '#f4ecd6';
        c.strokeStyle = 'rgba(20,16,10,0.85)';
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(-w / 2, 0, w, 27, 9);
        c.moveTo(-6, 26);
        c.lineTo(0, 36);
        c.lineTo(6, 26);
        c.stroke();
        c.fill();
        c.textAlign = 'center';
        c.fillStyle = '#2a2118';
        c.fillText(b.text, 0, 19);
      });
      view.dim = 1;
    }
  }

  /** at: where the creep lay, if the gold was taken from one; else it rises over the hero. */
  gold(id, amount, at) {
    const u = this.unit(id);
    const x = at?.x ?? u?.px;
    const y = at?.y ?? u?.py;
    if (x !== undefined) this.text(x, y - 28, `+${amount}`, '#ffd24a', 24, { life: 1.3, vy: -48 });
  }

  // --- update & draw ----------------------------------------------------------------------------------------

  update(dt) {
    for (const p of this.parts) {
      p.age += dt;
      const f = Math.exp(-p.drag * dt);
      p.vx *= f;
      p.vy *= f;
      if (p.g) p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.grow * dt;
    }
    this.parts = this.parts.filter((p) => p.age < p.life);
    for (const a of this.anims) a.age += dt;
    this.anims = this.anims.filter((a) => a.age < a.dur);
    for (const t of this.texts) {
      t.age += dt;
      t.y += t.vy * dt;
      t.vy *= Math.exp(-1.6 * dt);
    }
    this.texts = this.texts.filter((t) => t.age < t.life);
    for (const c of this.corpses) c.age += dt;
    this.corpses = this.corpses.filter((c) => c.age < c.dur);

    for (const [id, p] of this.projectiles) {
      p.age += dt;
      const t = this.unit(p.target);
      if (!t || p.age > 6) {
        this.projectiles.delete(id);
        continue;
      }
      const dx = t.px - p.x;
      const dy = t.py - p.y;
      const d = Math.hypot(dx, dy);
      const step = p.speed * dt;
      p.a = Math.atan2(dy, dx);
      if (d <= step + t.radius * 0.6) {
        this.projectiles.delete(id);
        this.impact(p, t);
        continue;
      }
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
      const P = PROJ[p.sprite] ?? PROJ.frost;
      if (P.trail && Math.random() < dt * 60 * 0.8) {
        for (let i = 0; i < P.trail; i++) this.part(p.x + rnd(-4, 4), p.y + rnd(-4, 4), { vx: rnd(-20, 20), vy: rnd(-20, 20), c: P.c, r: (P.r ?? 7) * 0.7, life: 0.32 });
      }
    }
    for (const l of this.lines) {
      l.age += dt;
      if (l.done) l.done += dt;
      else {
        l.d = Math.min(l.range, l.d + l.speed * dt);
        this.lineTrail(l, dt);
        if (l.d >= l.range) l.done = 1;
      }
    }
    this.lines = this.lines.filter((l) => !l.done || l.done < (l.sprite === 'spikes' ? 1.7 : l.sprite === 'hook' ? 1.12 : 1.25));
  }

  impact(p, t) {
    const P = PROJ[p.sprite] ?? PROJ.frost;
    this.burst(t.px, t.py, p.crit ? 12 : 5, p.crit ? 220 : 120, { c: P.c, r: 5, life: 0.35 });
    if (p.sprite === 'frostarrow') this.ring(t.px, t.py, 37, '#addfff', 0.23, 4);
    if (p.sprite === 'tower' || p.sprite === 'fountain') this.ring(t.px, t.py, 46, P.c, 0.3, 5);
  }

  lineTrail(l, dt) {
    const x = l.x + Math.cos(l.a) * l.d;
    const y = l.y + Math.sin(l.a) * l.d;
    const side = () => rnd(-l.width / 2, l.width / 2);
    const n = dt * 60;
    ORIGINAL_LINES[l.sprite]?.(this, l, n);
    if (l.sprite === 'flamewave') {
      for (let i = 0; i < 4 * n; i++) {
        const s = side();
        this.part(x - Math.sin(l.a) * s, y + Math.cos(l.a) * s, { vx: Math.cos(l.a) * rnd(60, 260), vy: Math.sin(l.a) * rnd(60, 260), c: Math.random() < 0.3 ? '#ffe070' : '#ff6a20', r: rnd(10, 24), life: rnd(0.25, 0.6) });
      }
    } else if (l.sprite === 'gust') {
      for (let i = 0; i < 2 * n; i++) {
        const s = side();
        this.part(x - Math.sin(l.a) * s, y + Math.cos(l.a) * s, { vx: Math.cos(l.a) * rnd(120, 340), vy: Math.sin(l.a) * rnd(120, 340), c: '#c8f0ff', r: rnd(6, 15), life: rnd(0.25, 0.5) });
      }
    }
  }

  drawGround(c, now) {
    for (const q of this.corpses) this.g.drawCorpse(c, q);
    for (const l of this.lines) if (l.sprite === 'spikes') this.drawSpikes(c, l);
    for (const a of this.anims) if (a.ground) a.draw(c, a.age / a.dur, now);
  }

  drawSpikes(c, l) {
    for (let s = 30; s < l.d; s += 46) {
      const k = Math.min(1, (l.d - s) / 90) * (l.done ? Math.max(0, 1.7 - l.done) / 0.7 : 1);
      const j = Math.sin(s * 7.7) * 26;
      const x = l.x + Math.cos(l.a) * s - Math.sin(l.a) * j;
      const y = l.y + Math.sin(l.a) * s + Math.cos(l.a) * j;
      for (const o of [-20, 0, 20]) {
        const sx = x - Math.sin(l.a) * o;
        const sy = y + Math.cos(l.a) * o;
        poly(c, [sx - 9, sy + 6, sx + Math.sin(s + o) * 6, sy - 46 * k, sx + 9, sy + 6]);
        c.fillStyle = o ? '#c8a8e8' : '#ead8ff';
        c.fill();
        c.strokeStyle = 'rgba(40,16,60,0.8)';
        c.lineWidth = 1.5;
        c.stroke();
      }
    }
  }

  draw(c, now) {
    for (const p of this.projectiles.values()) this.drawProjectile(c, p);
    for (const l of this.lines) if (l.sprite === 'hook') this.drawHook(c, l);
    for (const a of this.anims) if (!a.ground && !a.over) a.draw(c, a.age / a.dur, now);
    // particles: normal first, then all glowing ones in a single additive pass
    for (const p of this.parts) {
      if (p.add) continue;
      c.globalAlpha = 1 - p.age / p.life;
      c.fillStyle = p.c;
      circle(c, p.x, p.y, p.r);
      c.fill();
    }
    c.globalAlpha = 1;
    for (const p of this.parts) if (p.add) glow(c, p.x, p.y, p.r * 2.3, p.c, 1 - p.age / p.life);
  }

  /** Drawn above the fog and health bars. */
  drawOver(c, now, zoom) {
    for (const a of this.anims) if (a.over) a.draw(c, a.age / a.dur, now);
    c.textAlign = 'center';
    c.lineJoin = 'round';
    const boxes = [];
    for (const t of this.texts) {
      const k = t.age / t.life;
      const pop = t.pop ? 1 + Math.max(0, 0.16 - t.age) * 5 : 1;
      c.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
      c.font = `700 ${(t.size * pop) / zoom}px "Barlow Condensed", sans-serif`;
      if (!t.w) {
        t.w = c.measureText(t.str).width / pop;
        const [dx, dy] = freeSpot(boxes, t.x, t.y, t.w, t.size / zoom);
        t.x += dx;
        t.y += dy;
      }
      boxes.push([t.x, t.y, t.w, t.size / zoom]);
      c.lineWidth = 4 / zoom;
      c.strokeStyle = 'rgba(10,8,8,0.85)';
      c.strokeText(t.str, t.x, t.y);
      c.fillStyle = t.c;
      c.fillText(t.str, t.x, t.y);
    }
    c.globalAlpha = 1;
  }

  drawProjectile(c, p) {
    const P = PROJ[p.sprite] ?? PROJ.frost;
    c.save();
    c.translate(p.x, p.y);
    if (P.glow) glow(c, 0, 0, (P.r ?? 14) * 3.4, P.c, 0.9);
    c.rotate(p.a);
    if (p.gun || p.sprite === 'frostarrow') tracer(c, p.sprite === 'frostarrow', Math.min(94, 12 + p.age * p.speed));
    else if (P.draw) P.draw(c, p);
    else if (P.shape === 'arrow') {
      c.strokeStyle = '#6a4a2a';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-24, 0);
      c.lineTo(12, 0);
      c.stroke();
      poly(c, [10, -5, 24, 0, 10, 5]);
      c.fillStyle = P.c;
      c.fill();
    } else if (P.shape === 'dagger') {
      c.rotate(p.age * 24);
      poly(c, [-16, -4, 20, 0, -16, 4]);
      c.fillStyle = P.c;
      c.fill();
    } else if (P.shape === 'rock') {
      circle(c, 0, 0, 13);
      c.fillStyle = P.c;
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.6)';
      c.lineWidth = 2;
      c.stroke();
    } else if (P.shape === 'hammer') {
      c.rotate(p.age * 16);
      c.fillStyle = '#6d4424';
      c.fillRect(-4, -5, 8, 34);
      c.fillStyle = '#cfe2ff';
      c.fillRect(-19, -19, 38, 20);
    } else {
      circle(c, 0, 0, P.r);
      c.fillStyle = shade(P.c, 0.55);
      c.fill();
    }
    c.restore();
  }

  drawHook(c, l) {
    const src = this.unit(l.src);
    const x0 = src ? src.px : l.x;
    const y0 = src ? src.py : l.y;
    const x = l.x + Math.cos(l.a) * l.d;
    const y = l.y + Math.sin(l.a) * l.d;
    chain(c, x0, y0, x, y);
    hookHead(c, x, y, l.a);
  }
}

function chain(c, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const a = Math.atan2(y1 - y0, x1 - x0);
  c.save();
  c.translate(x0, y0);
  c.rotate(a);
  for (let s = 0, i = 0; s < d - 8; s += 15, i++) {
    ellipse(c, s + 7, 0, 9, i % 2 ? 3 : 6);
    c.strokeStyle = '#2a2624';
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = '#a8a29a';
    c.lineWidth = 2.6;
    c.stroke();
  }
  c.restore();
}

function hookHead(c, x, y, a) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.beginPath();
  c.moveTo(-10, 0);
  c.lineTo(14, 0);
  c.arc(14, 14, 14, -Math.PI / 2, Math.PI * 0.75);
  c.strokeStyle = '#1c1816';
  c.lineWidth = 10;
  c.lineCap = 'round';
  c.stroke();
  c.strokeStyle = '#c9c4bc';
  c.lineWidth = 5.5;
  c.stroke();
  c.restore();
}

// --- one entry per server-side effect name -----------------------------------------------------------------------

/** The spells as they looked with a hero's first figure. */
const FIRST = {
  blood(e, x, y) { e.burst(x, y, 20, 170, { c: '#d02030', add: false }); },
  volley(e, x, y, p) {
    for (let i = 0; i < 11; i++) {
      const a = p.a - p.h + (i / 10) * p.h * 2;
      e.anim(p.r / 1900, (c, k) => {
        c.save();
        c.translate(x + Math.cos(a) * p.r * k, y + Math.sin(a) * p.r * k);
        glow(c, 0, 0, 26, '#8fe0ff', 0.7);
        c.rotate(a);
        c.fillStyle = '#e8fbff';
        poly(c, [-26, -2, 4, -2, 4, -6, 20, 0, 4, 6, 4, 2, -26, 2]);
        c.fill();
        c.restore();
      });
    }
    e.g.sound.play('volley_classic', { px: x, py: y });
  },
  chop(e, x, y, p) {
    e.anim(0.45, (c, k) => {
      c.save();
      c.translate(x, y - 60 * (1 - Math.min(1, k * 3)));
      c.globalAlpha = 1 - Math.max(0, k - 0.5) * 2;
      drawIcon(c, 'battle-axe', 0, 0, 150, p.k ? '#ff4030' : '#d8d8e0');
      c.restore();
    });
    if (p.k) {
      e.burst(x, y, 40, 380, { c: '#e02020', add: false, r: 7 });
      e.g.shake(8);
      e.g.sound.play('execute', { px: x, py: y });
    }
  },
};

const FX = {
  ...ORIGINAL_FX,
  taunt(e, x, y, p) {
    e.ring(x, y, p.r, '#ff5a3a', 0.55, 16);
    e.g.shake(4);
    e.burst(x, y, 18, 330, { c: '#ff7a50' });
  },
  hunger(e, x, y, p) {
    if (isClassic('korgath')) return FIRST.blood(e, x, y);
    const me = e.unit(p.s);
    if (me) e.ring(me.px, me.py, 110, '#ff3020', 0.45, 12);
    e.anim(1, (c, k) => {
      const t = e.unit(p.u);
      const [tx, ty] = t ? [t.px, t.py] : [x, y];
      const b = e.unit(p.s);
      c.save();
      if (b && k < 0.25) {
        const head = Math.min(1, k * 6);
        c.strokeStyle = `rgba(255,48,32,${1 - k * 3.5})`;
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(b.px + (tx - b.px) * Math.max(0, head - 0.5), b.py - 30 + (ty - b.py) * Math.max(0, head - 0.5));
        c.lineTo(b.px + (tx - b.px) * head, b.py - 30 + (ty - b.py) * head);
        c.stroke();
      }
      const shut = 1 - (1 - Math.min(1, Math.max(0, k - 0.14) / 0.22)) ** 3;
      const gap = 4 + (1 - shut) * 46;
      c.globalAlpha = k < 0.14 ? 0 : 1 - Math.max(0, k - 0.72) / 0.28;
      c.fillStyle = '#e8202a';
      for (const side of [-1, 1]) {
        // a crescent with three teeth
        c.beginPath();
        c.moveTo(tx + side * gap, ty - 62);
        c.quadraticCurveTo(tx + side * (gap + 48), ty - 30, tx + side * gap, ty + 2);
        for (const [dx, dy] of [[8, -12], [-4, -20], [8, -28], [-4, -36], [8, -44], [-4, -52]]) c.lineTo(tx + side * (gap + dx), ty + dy);
        c.closePath();
        c.fill();
      }
      c.restore();
    });
  },
  spin(e, x, y, p) {
    e.anim(0.32, (c, k) => {
      const u = e.unit(p.u);
      const cx = u ? u.px : x;
      const cy = u ? u.py : y;
      c.strokeStyle = `rgba(255,226,180,${1 - k})`;
      c.lineWidth = 16 * (1 - k) + 3;
      c.beginPath();
      c.arc(cx, cy, p.r * 0.62, k * 9, k * 9 + 4.4);
      c.stroke();
    });
    e.g.sound.play('swoosh', { px: x, py: y });
  },
  chop(e, x, y, p) {
    if (isClassic('korgath')) return FIRST.chop(e, x, y, p);
    const me = e.unit(p.s);
    const a = me ? Math.atan2(y - me.py, x - me.px) : -Math.PI / 2;
    const colour = p.k ? '255,56,40' : '255,170,90';
    e.anim(0.5, (c, k) => {
      const f = 1 - (1 - Math.min(1, k * 5)) ** 3;
      c.save();
      c.translate(x, y - 24);
      c.rotate(a);
      c.lineCap = 'round';
      // the two strokes come together on the victim
      for (const side of [-1, 1]) {
        c.strokeStyle = `rgba(${colour},${1 - Math.max(0, k - 0.3) / 0.7})`;
        c.lineWidth = 15 * (1 - k) + 3;
        c.beginPath();
        c.moveTo(-95, side * 70);
        c.quadraticCurveTo(-95 + 80 * f, side * 70 * (1 - f * 0.6), -95 + 125 * f, side * 70 * (1 - f));
        c.stroke();
      }
      c.rotate(-a);
      c.globalAlpha = 1 - Math.max(0, k - 0.5) * 2;
      drawIcon(c, 'battle-axe', 0, -36 * (1 - Math.min(1, k * 3)) - 20, p.k ? 130 : 100, p.k ? '#ff4030' : '#e8e0d8');
      c.restore();
    });
    e.ring(x, y, p.k ? 190 : 120, p.k ? '#ff3828' : '#ffb060', 0.45, 10);
    e.g.shake(p.k ? 10 : 5);
    if (!p.k) return;
    e.anim(0.9, (c, k) => {
      const grow = 1 - (1 - Math.min(1, k * 4)) ** 3;
      c.save();
      c.strokeStyle = `rgba(230,32,24,${1 - Math.max(0, k - 0.55) / 0.45})`;
      c.lineWidth = 11;
      c.lineCap = 'round';
      c.beginPath();
      for (const side of [-1, 1]) {
        c.moveTo(x - 40 * grow * side, y - 90 - 40 * grow);
        c.lineTo(x + 40 * grow * side, y - 90 + 40 * grow);
      }
      c.stroke();
      c.restore();
    });
    e.burst(x, y, 40, 380, { c: '#e02020', add: false, r: 7 });
    e.g.sound.play('execute', { px: x, py: y });
  },
  hooked(e, x, y, p) {
    e.burst(x, y, 16, 200, { c: '#b01818', add: false });
    e.g.sound.play('hookhit', { px: x, py: y });
    e.anim(p.d + 0.25, (c) => {
      const a = e.unit(p.a);
      const b = e.unit(p.b);
      if (!a || !b) return;
      chain(c, a.px, a.py, b.px, b.py);
      hookHead(c, b.px, b.py, Math.atan2(b.py - a.py, b.px - a.px));
    });
  },
  devour(e, x, y, p) {
    e.anim(p.d, (c, k, now) => {
      const b = e.unit(p.b);
      const a = e.unit(p.a);
      if (!b || !a?.has(F.CHANNEL)) return;
      if (Math.random() < 0.4) e.burst(b.px, b.py, 3, 170, { c: '#c01818', add: false });
      c.globalAlpha = 0.75 + Math.sin(now * 16) * 0.25;
      drawIcon(c, 'gluttonous-smile', b.px, b.py - 58, 54, '#ff5040');
      c.globalAlpha = 1;
    });
  },
  blast(e, x, y, p) {
    e.ring(x, y, p.r, p.c, 0.4, 12);
    e.burst(x, y, 24, p.r * 1.9, { c: p.c, r: 8 });
    e.g.sound.play('blast', { px: x, py: y });
  },
  warcry(e, x, y, p) {
    e.ring(x, y, p.r, p.c, 0.7, 11);
    e.burst(x, y, 16, p.r, { c: p.c });
  },
  quake(e, x, y, p) {
    e.ring(x, y, p.r, p.c, p.big ? 0.75 : 0.45, p.big ? 24 : 12);
    const cracks = Array.from({ length: p.big ? 16 : 9 }, (_, i) => [(i / (p.big ? 16 : 9)) * TAU + rnd(-0.2, 0.2), rnd(0.55, 1)]);
    e.anim(p.big ? 1.6 : 0.8, (c, k) => {
      c.strokeStyle = `rgba(46,28,14,${0.8 * (1 - k)})`;
      c.lineWidth = p.big ? 10 : 6;
      c.lineCap = 'round';
      for (const [a, l] of cracks) {
        const q = Math.min(1, k * 7) * l * p.r;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * 24, y + Math.sin(a) * 24);
        c.lineTo(x + Math.cos(a + 0.12) * q * 0.55, y + Math.sin(a + 0.12) * q * 0.55);
        c.lineTo(x + Math.cos(a - 0.05) * q, y + Math.sin(a - 0.05) * q);
        c.stroke();
      }
    }, { ground: true });
    e.burst(x, y, p.big ? 46 : 16, p.r * 1.5, { c: '#a07850', add: false, r: 9 });
    e.g.shake(p.big ? 13 : 5);
    e.g.sound.play(p.big ? 'bigquake' : 'quake', { px: x, py: y });
  },
  slash(e, x, y, p) {
    const a = p.a + Math.PI / 2;
    e.anim(0.26, (c, k) => {
      c.strokeStyle = `rgba(255,240,210,${1 - k})`;
      c.lineWidth = 11 * (1 - k);
      c.beginPath();
      c.moveTo(x - Math.cos(a) * 105, y - Math.sin(a) * 105);
      c.quadraticCurveTo(x + Math.sin(a) * 34, y - Math.cos(a) * 34, x + Math.cos(a) * 105, y + Math.sin(a) * 105);
      c.stroke();
      c.strokeStyle = `rgba(255,120,60,${0.4 * (1 - k)})`;
      c.lineWidth = 22 * (1 - k);
      c.beginPath();
      c.moveTo(p.x0, p.y0);
      c.lineTo(x, y);
      c.stroke();
    });
    e.g.sound.play('slash', { px: x, py: y });
  },
  volleyup(e, x, y, p) {
    for (let i = 0; i < 9; i++) {
      const tx = p.x + rnd(-260, 260);
      const ty = p.y + rnd(-260, 260);
      const d = rnd(0, 0.1);
      e.anim(0.24 + d, (c, k) => {
        const q = Math.max(0, k * 1.3 - 0.3);
        const h = Math.sin(q * Math.PI) * 240;
        glow(c, x + (tx - x) * q, y + (ty - y) * q - h, 18, '#ffc060', 1);
      });
    }
    e.g.sound.play('mortar', { px: x, py: y });
  },
  blinkout(e, x, y, p) {
    e.burst(x, y, 24, 210, { c: p.c, r: 8 });
    e.ring(x, y, 80, p.c, 0.35, 6);
    e.g.sound.play('blink', { px: x, py: y });
  },
  blinkin(e, x, y, p) {
    e.burst(x, y, 24, 210, { c: p.c, r: 8 });
    e.ring(x, y, 95, p.c, 0.45, 8);
  },
  volley(e, x, y, p) {
    if (isClassic('sylara')) return FIRST.volley(e, x, y, p);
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
      const vx = Math.cos(a);
      const vy = Math.sin(a);
      let from;
      e.anim(duration, (c, k) => {
        const age = k * duration - delay;
        if (age < 0) return;
        from ??= flatMuzzle(u?.px ?? x, (u?.py ?? y) - (u?.air ?? 0), p.a, { cast: 1, castAb: 'multishot', burstAfter: delay });
        const q = age / (duration - delay);
        const mx = from[0] + (x + vx * p.r - from[0]) * q;
        const my = from[1] + (y + vy * p.r - from[1]) * q;
        if (age < 0.087) muzzleFlare(c, from[0], from[1], a, age / 0.087, true);
        c.save();
        c.translate(mx, my);
        c.rotate(a);
        c.globalAlpha *= Math.min(1, (1 - q) * 4);
        tracer(c, true, Math.min(140, 10 + q * p.r));
        c.restore();
      });
    }
  },
  nova(e, x, y, p) {
    e.ring(x, y, p.r, p.c, 0.6, 18);
    e.burst(x, y, 44, p.r * 2.1, { c: p.c, r: 8 });
    const sp = Array.from({ length: 14 }, () => [Math.random() * TAU, rnd(0.2, 0.95) * p.r, rnd(18, 40)]);
    e.anim(1.1, (c, k) => {
      c.globalAlpha = 1 - k;
      for (const [a, d, s] of sp) {
        const px = x + Math.cos(a) * d;
        const py = y + Math.sin(a) * d;
        poly(c, [px - s * 0.3, py + s * 0.25, px, py - s, px + s * 0.3, py + s * 0.25]);
        c.fillStyle = '#d8f4ff';
        c.fill();
        c.strokeStyle = '#6ab8e8';
        c.lineWidth = 1.5;
        c.stroke();
      }
      c.globalAlpha = 1;
    }, { ground: true });
    e.g.sound.play('ice', { px: x, py: y });
  },
  frostbite(e, x, y) {
    e.burst(x, y, 18, 160, { c: '#a8e4ff' });
    e.g.sound.play('ice', { px: x, py: y });
  },
  icicle(e, x, y, p) {
    e.anim(0.55, (c, k) => {
      const f = Math.min(1, k * 3.2);
      const py = y - 170 * (1 - f);
      c.globalAlpha = k < 0.31 ? 1 : 1 - (k - 0.31) / 0.69;
      poly(c, [x - 15, py - 44, x + 15, py - 44, x, py + 20]);
      c.fillStyle = '#e2f7ff';
      c.fill();
      c.globalAlpha = 1;
      if (k > 0.31) {
        const q = (k - 0.31) / 0.69;
        c.strokeStyle = `rgba(170,226,255,${1 - q})`;
        c.lineWidth = 9 * (1 - q);
        circle(c, x, y, p.r * 0.55 * q);
        c.stroke();
      }
    });
    e.burst(x, y, 9, 260, { c: '#c0ecff', r: 7 });
    e.g.sound.play('icicle', { px: x, py: y });
  },
  warn(e, x, y, p) {
    e.anim(p.d, (c, k) => {
      c.fillStyle = alpha(p.c, 0.16 + 0.2 * k);
      circle(c, x, y, p.r);
      c.fill();
      c.strokeStyle = alpha(p.c, 0.9);
      c.lineWidth = 5;
      c.stroke();
      circle(c, x, y, p.r * k);
      c.stroke();
    }, { ground: true });
  },
  pillar(e, x, y, p) {
    e.anim(0.65, (c, k) => {
      const q = 1 - k;
      glow(c, x, y, p.r * (1.1 + k * 0.4), '#ff8a30', q);
      glow(c, x, y - 40, p.r * 0.8, '#ffe080', q);
    });
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * TAU;
      const d = Math.sqrt(Math.random()) * p.r;
      e.part(x + Math.cos(a) * d, y + Math.sin(a) * d, { vy: -rnd(140, 460), c: Math.random() < 0.35 ? '#ffe070' : '#ff7a20', r: rnd(9, 22), life: rnd(0.35, 0.8), drag: 1.2 });
    }
    e.g.shake(5);
    e.g.sound.play('fireblast', { px: x, py: y });
  },
  bolt(e, x, y, p) {
    e.anim(0.42, (c, k, now) => {
      const a = e.unit(p.a);
      const b = e.unit(p.b);
      const x1 = b ? b.px : x;
      const y1 = b ? b.py : y;
      const x0 = a ? a.px : x;
      const y0 = a ? a.py : y;
      c.globalAlpha = 1 - k;
      bolt(c, x0, y0, x1, y1, p.c, 7 * (1 - k) + 1, Math.floor(now * 30));
      bolt(c, x0, y0, x1, y1, p.c, 4 * (1 - k) + 1, Math.floor(now * 30) + 5);
      c.globalAlpha = 1;
      glow(c, x1, y1, 130 * (1 - k * 0.5), p.c, 1 - k);
    });
    e.burst(x, y, 34, 330, { c: p.c, r: 9 });
    e.g.shake(7);
    e.g.sound.play('zap', { px: x, py: y });
  },
  hex(e, x, y, p) {
    e.burst(x, y, 26, 190, { c: p.c ?? '#9aff6a', r: 7 });
    e.ring(x, y, 90, p.c ?? '#9aff6a', 0.45);
    e.g.sound.play('hex', { px: x, py: y });
  },
  leech(e, x, y, p) {
    e.anim(p.d, (c, k, now) => {
      const a = e.unit(p.a);
      const b = e.unit(p.b);
      if (!a || !b || !a.has(F.CHANNEL)) return;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        for (let q = 0; q <= 1.001; q += 0.1) {
          const w = Math.sin(q * Math.PI) * Math.sin(q * 9 - now * 11 + i * 2.1) * 17;
          const px = b.px + (a.px - b.px) * q - ((a.py - b.py) / 400) * w;
          const py = b.py + (a.py - b.py) * q + ((a.px - b.px) / 400) * w;
          if (q === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.strokeStyle = i ? 'rgba(90,150,255,0.55)' : 'rgba(200,226,255,0.9)';
        c.lineWidth = i ? 7 : 3;
        c.stroke();
      }
    });
    e.g.sound.play('leech', { px: x, py: y });
  },
  holy(e, x, y, p) {
    e.ring(x, y, p.r, '#ffe27a', p.big ? 0.9 : 0.55, 13);
    e.anim(0.55, (c, k) => {
      glow(c, x, y, p.big ? 300 : 170, '#fff0b0', 1 - k);
    });
    for (let i = 0; i < (p.big ? 46 : 22); i++) {
      const a = Math.random() * TAU;
      const d = Math.sqrt(Math.random()) * p.r;
      e.part(x + Math.cos(a) * d, y + Math.sin(a) * d, { vy: -rnd(60, 220), c: '#ffe9a0', r: rnd(4, 11), life: rnd(0.5, 1.1), drag: 0.8 });
    }
    e.g.sound.play('holy', { px: x, py: y });
  },
  spellblock(e, x, y) {
    e.ring(x, y, 95, '#7ff5e6', 0.5, 10);
    e.burst(x, y, 30, 240, { c: '#bffff6', r: 7 });
    e.g.sound.play('shield', { px: x, py: y });
  },
  shield(e, x, y) {
    e.ring(x, y, 85, '#ffe27a', 0.5);
    e.g.sound.play('shield', { px: x, py: y });
  },
  cleave(e, x, y, p) {
    e.anim(0.24, (c, k) => {
      c.fillStyle = `rgba(255,214,130,${0.42 * (1 - k)})`;
      c.beginPath();
      c.moveTo(x, y);
      c.arc(x, y, p.r * (0.5 + 0.5 * k), p.a - 1.1, p.a + 1.1);
      c.closePath();
      c.fill();
    }, { ground: true });
  },
  collapse(e, x, y, p) {
    e.g.shake(p.big ? 26 : 13);
    e.ring(x, y, p.r * 3.2, '#ffb060', 0.9, 22);
    e.burst(x, y, p.big ? 120 : 56, p.r * 4.4, { c: '#8a7a68', add: false, r: 13, life: 1.2 });
    e.burst(x, y, p.big ? 90 : 34, p.r * 3.4, { c: '#ff8a30', r: 13 });
    for (let i = 0; i < 18; i++) e.part(x + rnd(-70, 70), y + rnd(-70, 70), { vx: rnd(-30, 30), vy: -rnd(20, 70), c: '#5a524a', add: false, r: rnd(22, 44), life: rnd(1.4, 2.6), drag: 0.5, grow: 22 });
  },
  aegis(e, x, y, p) {
    e.anim(p.d, (c, k, now) => {
      glow(c, x, y, 120 + Math.sin(now * 8) * 14, '#ffd04a', 0.3 + k * 0.7);
      drawIcon(c, 'rosa-shield', x, y, 60 + k * 26, '#ffe9a0');
    });
  },
  respawn(e, x, y) {
    e.ring(x, y, 120, '#aee4ff', 0.9);
    for (let i = 0; i < 26; i++) e.part(x + rnd(-40, 40), y + rnd(-40, 40), { vy: -rnd(80, 260), c: '#c8f0ff', r: rnd(5, 11), life: rnd(0.6, 1.2), drag: 0.6 });
  },
  chain(e, x, y, p) {
    e.anim(0.28, (c, k, now) => {
      let prev = e.unit(p.a);
      c.globalAlpha = 1 - k;
      for (const id of p.l) {
        const u = e.unit(id);
        if (!u) continue;
        if (prev) bolt(c, prev.px, prev.py, u.px, u.py, '#6ac0ff', 3, Math.floor(now * 40) + id);
        prev = u;
      }
      c.globalAlpha = 1;
    });
    e.g.sound.play('chain', { px: x, py: y });
  },
  sparkle(e, x, y, p) { e.burst(x, y, 24, 150, { c: p.c, r: 6, life: 0.9 }); },
  dust(e, x, y, p) {
    e.ring(x, y, p.r, '#d8b8f0', 0.8, 10);
    e.burst(x, y, 60, p.r * 1.6, { c: '#d8b8f0', r: 7, life: 1.1 });
  },
  force(e, x, y, p) {
    for (let i = 0; i < 22; i++) e.part(x + rnd(-24, 24), y + rnd(-24, 24), { vx: Math.cos(p.a) * rnd(200, 760), vy: Math.sin(p.a) * rnd(200, 760), c: '#8fd8ff', r: rnd(5, 12), life: 0.5 });
    e.g.sound.play('swoosh', { px: x, py: y });
  },
  cyclone(e, x, y, p) {
    e.anim(p.d, (c, k, now) => {
      const u = e.unit(p.u);
      const cx = u ? u.px : x;
      const cy = u ? u.py : y;
      for (let i = 0; i < 7; i++) {
        const r = 18 + i * 13;
        c.strokeStyle = `rgba(214,240,255,${0.65 - i * 0.07})`;
        c.lineWidth = 6;
        c.beginPath();
        c.ellipse(cx + Math.sin(now * 5 + i) * 7, cy + 34 - i * 17, r, r * 0.42, 0, now * 12 + i, now * 12 + i + 4.3);
        c.stroke();
      }
    });
    e.g.sound.play('wind', { px: x, py: y });
  },
  bash(e, x, y) {
    e.burst(x, y, 12, 220, { c: '#ffe08a' });
    e.g.sound.play('bash', { px: x, py: y });
  },
};

/** For the tests: everything the flat view can show. */
export const PICTURES = { fx: Object.keys(FX), shots: Object.keys(PROJ) };
