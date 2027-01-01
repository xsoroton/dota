// Draws the battlefield. Layers from bottom to top: ground, ground effects, buildings, units,
// projectiles and spell effects, tree tops, fog of war, health bars, targeting indicators.
import { F, K } from '/shared/constants.js';
import { clamp, hash2, lerp } from '/shared/util.js';
import { TAU, alpha, circle, drawIcon, ellipse, glow, makeCanvas, poly, shade } from './draw.js';
import { Effects, hop } from './fx.js';
import { GUNNER_SWEEP } from './gunner-burst.js';
import { tr } from './lang.js';
import { ORIGINAL_OVER, ORIGINAL_UNDER, ORIGINAL_ZONES } from './originals2d.js';
import { HERO_SCALE, TEAM_COLOR, drawBuilding, drawRune, drawToad, drawUnit } from './sprites.js';
import { Terrain } from './terrain.js';

export const VIEW_W = 2500; // world units visible at zoom 1 (whichever is reached first)
export const VIEW_H = 1400;
export const TOWER_RANGE = 650;
export const REL_COLOR = { self: '#63e06c', ally: '#4fc3e8', enemy: '#f0483a', neutral: '#d8b36a' };
const HERO_BAR = Object.fromEntries(Object.entries(REL_COLOR).map(([k, v]) => [k, [shade(v, 0.28), shade(v, -0.28)]])); // brighter above

/** Rough physical damage multiplier of lane creeps, for the last-hit helper. */
export const CREEP_TAKES = { melee: 0.89, ranged: 1, siege: 0.5 };

const STATUS = [
  [F.HEX, tr`HEXED`, '#8fe06a'], [F.STUN, tr`STUNNED`, '#ffd24a'], [F.TAUNT, tr`TAUNTED`, '#ff6a4a'], [F.ROOT, tr`ROOTED`, '#8fd8ff'],
  [F.SILENCE, tr`SILENCED`, '#c9a0ff'], [F.DISARM, tr`DISARMED`, '#d0d0d0'],
];


export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.c = canvas.getContext('2d');
    this.map = this.terrain = null; // see setMap()
    this.cam = { x: 0, y: 0, zoom: 1 };
    this.shakeAmount = 0;
    this.dim = 1;
    this.night = 0;
    this.quality = 1;
    this.finest = 1.5; // at most this many dots per CSS pixel,
    this.small = 1; // size of bars and names, and
    this.rate = 60; // pictures per second to aim for: a phone has its own numbers, see mobile/game.js
    this.slant = 1; // how much shorter ways up and down look, seen from the camera
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  /** Paint the ground of a map, from mapOf() in shared/map.js. */
  async setMap(map, progress = () => {}) {
    if (this.map === map) return;
    this.terrain ??= new Terrain();
    await this.terrain.prepare(map, progress);
    this.fit(map);
  }

  /** From now on this map is drawn. */
  fit(map) {
    this.map = map;
    const { side } = map;
    this.fogCv = makeCanvas(side); // one dot for every tile
    this.fogCtx = this.fogCv.getContext('2d');
    this.fogImg = this.fogCtx.createImageData(side, side);
    this.fogNow = new Float32Array(side * side).fill(1);
  }

  resize() {
    this.w = innerWidth;
    this.h = innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, this.finest) * this.quality;
    this.cv.width = Math.round(this.w * this.dpr);
    this.cv.height = Math.round(this.h * this.dpr);
    this.cv.style.opacity = ''; // the 3D view may have hidden it
    this.cv.style.width = `${this.w}px`;
    this.cv.style.height = `${this.h}px`;
    this.updateScale();
  }

  updateScale() {
    this.scale = Math.max(this.w / VIEW_W, this.h / VIEW_H) * this.cam.zoom; // CSS pixels per world unit
    this.view = {
      x0: this.cam.x - this.w / 2 / this.scale, x1: this.cam.x + this.w / 2 / this.scale,
      y0: this.cam.y - this.h / 2 / this.scale, y1: this.cam.y + this.h / 2 / this.scale,
    };
  }

  toWorld(sx, sy) { return { x: this.view.x0 + sx / this.scale, y: this.view.y0 + sy / this.scale }; }
  toScreen(x, y) { return { x: (x - this.view.x0) * this.scale, y: (y - this.view.y0) * this.scale }; }
  /** Place on the screen for the bar of a unit, `d` world units above its middle. */
  over(e, d) { return this.toScreen(e.px, e.py - d); }

  visible(e, pad = 160) {
    const v = this.view;
    return e.px > v.x0 - pad && e.px < v.x1 + pad && e.py > v.y0 - pad && e.py < v.y1 + pad;
  }

  /** How far the camera may go: not beyond the edge of the world, with some room at the bottom behind the hero panel. */
  limits() {
    const hw = this.w / 2 / this.scale;
    const hh = this.h / 2 / this.scale;
    const { size } = this.map;
    const half = size / 2;
    return { x0: Math.min(hw, half), x1: Math.max(size - hw, half), y0: Math.min(hh, half), y1: Math.max(size - hh + 170 / this.scale, half) };
  }

  /** The unit at a point of the screen. */
  pick(state, sx, sy, allowed = () => true) {
    const { x, y } = this.toWorld(sx, sy);
    const slack = 14 / this.scale;
    let best = null;
    let score = Infinity;
    for (const e of state.ents.values()) {
      if (e.kind === K.ZONE || !allowed(e)) continue;
      const d = Math.hypot(e.px - x, e.py - y) - e.radius;
      if (d > slack) continue;
      const s = d + (e.isHero ? -40 : 0) + (e.team === state.team ? 45 : 0) + (e === state.hero ? 60 : 0) + (e.kind === K.RUNE ? 30 : 0);
      if (s < score) {
        score = s;
        best = e;
      }
    }
    return best;
  }

  /** The spell effects that go with this view. */
  effects(link) { return new Effects(link); }

  shake(a) { this.shakeAmount = Math.min(24, Math.max(this.shakeAmount, a)); }

  // --- frame ---------------------------------------------------------------------------------------------

  /** @param {object} g the game: state, fx, input, settings */
  draw(g, dt) {
    const { c, cam } = this;
    const { state, fx } = g;
    const now = performance.now() / 1000;
    this.now = now;
    this.dt = dt;
    this.g = g;
    this.shakeAmount *= Math.exp(-7 * dt);
    const cx = cam.x;
    const cy = cam.y;
    if (g.settings.shake && this.shakeAmount > 0.3) {
      cam.x += Math.sin(now * 71) * this.shakeAmount;
      cam.y += Math.cos(now * 83) * this.shakeAmount;
    }
    this.updateScale();
    const s = this.scale * this.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#0a0c0d';
    c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.setTransform(s, 0, 0, s, -this.view.x0 * s, -this.view.y0 * s);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'low';
    this.terrain.drawGround(c, this.view, now);

    const zones = [];
    const runes = [];
    const buildings = [];
    const units = [];
    for (const e of state.ents.values()) {
      if (e.kind === K.ZONE) zones.push(e);
      else if (e.kind === K.RUNE) runes.push(e);
      else if (e.isBuilding) buildings.push(e);
      else {
        this.animate(e, dt);
        if (this.visible(e, 320)) units.push(e);
      }
    }
    units.sort((a, b) => this.order(a) - this.order(b) || a.id - b.id);

    for (const z of zones) this.drawZone(z, state.time, fx);
    this.towerRanges(buildings, state);
    fx.drawGround(c, now);
    this.markers(g, false);
    for (const r of runes) this.at(r.px, r.py, () => drawRune(c, r.type, now));
    for (const b of buildings) if (this.visible(b, 260)) this.drawStructure(b, state);
    for (const u of units) this.drawMobile(u, state);
    fx.draw(c, now);
    this.terrain.drawTrees(c, this.view, units.filter((u) => u.isHero));
    this.drawFog(state, dt);
    for (const b of buildings) if (this.visible(b)) this.buildingBar(b, state);
    this.screenSpace(() => {
      for (const u of units) if (!u.isHero) this.creepBar(u, state);
      for (const u of units) if (u.isHero) this.heroBar(u, state);
      fx.drawSpeech(this);
    });
    fx.drawOver(c, now, this.scale);
    this.markers(g, true);
    this.drawTargeting(g.input.shapes(), now);
    cam.x = cx;
    cam.y = cy;
  }

  /** Only the map, as a backdrop for the lobby. */
  drawLandscape(now) {
    const { c } = this;
    const s = this.scale * this.dpr;
    c.setTransform(s, 0, 0, s, -this.view.x0 * s, -this.view.y0 * s);
    this.terrain.drawGround(c, this.view, now);
    this.terrain.drawTrees(c, this.view);
  }

  order(e) {
    if (e.isHero) return e.pid === this.g.state.you ? 9 : 8;
    return e.kind === K.BOSS ? 1 : e.kind === K.COURIER ? 10 : e.kind === K.CREEP ? 3 : 2;
  }

  at(x, y, fn) {
    this.c.save();
    this.c.translate(x, y);
    fn();
    this.c.restore();
  }

  /** Run fn with an untransformed (CSS pixel) coordinate system. */
  screenSpace(fn) {
    const { c } = this;
    c.save();
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    fn();
    c.restore();
  }

  // --- units ---------------------------------------------------------------------------------------------------

  /** Advance per-unit animation state. */
  animate(e, dt) {
    const moved = Math.hypot(e.px - (e.ox ?? e.px), e.py - (e.oy ?? e.py));
    e.ox = e.px;
    e.oy = e.py;
    if (moved < 120) e.walk += moved * (e.isHero ? 0.042 : 0.05);
    e.moveBlend = lerp(e.moveBlend ?? 0, moved > 0.2 ? 1 : 0, Math.min(1, dt * 14));
    e.fade = Math.min(1, e.fade + dt * 7);
    e.shownHp = e.shownHp > e.hp ? Math.max(e.hp, e.shownHp - Math.max(e.maxHp * 0.5, (e.shownHp - e.hp) * 3) * dt) : e.hp;
  }

  /** What a unit is doing. back: how long it takes at most to recover from a blow, in milliseconds. */
  pose(e, rt, back = 380) {
    const a = { walk: null, windup: null, swing: null, cast: null, t: this.now + (e.id % 17) };
    if (e.casting?.t > e.gunBurst) e.gunBurst = undefined;
    if (e.gunBurst !== undefined) a.burstAfter = (rt - e.gunBurst) / 1000;
    const moving = e.moveBlend > 0.35;
    if (moving) a.walk = e.walk;
    if (moving || e.atk || e.casting) e.busy = this.now;
    a.rest = this.now - (e.busy ?? -9) > 1.6; // long enough with nothing to do to sit down (Riki)
    if (e.atk) {
      const t = rt - e.atk.t;
      const { point, interval } = e.atk;
      if (t < point) {
        if (moving && t > 90) e.atk = null; // the attack was cancelled
        else a.windup = t / point;
      } else {
        const k = (t - point) / clamp(interval - point, 110, back);
        if (k < 1) a.swing = k;
        else e.atk = null;
      }
    }
    if (e.casting) {
      const k = (rt - e.casting.t) / e.casting.dur;
      if (k < 1.5) {
        a.cast = Math.min(1, k);
        a.castAb = e.casting.ab;
      } else e.casting = null;
    }
    if (e.has(F.CHANNEL)) a.cast = 1;
    return a;
  }

  drawMobile(e, state) {
    const { c, now } = this;
    const rel = state.relation(e);
    const hero = e.isHero;
    const size = hero ? HERO_SCALE : e.kind === K.BOSS ? 1.15 : 1.06;
    const pose = this.pose(e, state.rt);
    let lift = e.kind === K.COURIER ? 26 : 0;
    let { angle } = e;
    if (e.has(F.AIR)) {
      lift = 62 + Math.sin(now * 6) * 8;
      angle = now * 9;
    } else if (e.has(F.SPIN)) angle = now * 26;
    else if (pose.burstAfter >= 0 && pose.burstAfter < GUNNER_SWEEP + 0.04) angle = e.gunBurstAngle;
    e.air = (hop(e, now)?.h ?? 0) * 0.8;
    lift += e.air;
    c.save();
    c.translate(e.px, e.py);
    c.globalAlpha = e.fade * (e.has(F.INVIS) ? 0.42 + Math.sin(now * 3) * 0.06 : 1);
    // shadow
    c.fillStyle = 'rgba(6,8,10,0.34)';
    ellipse(c, 7 + lift * 0.25, 10 + lift * 0.5, (e.radius + 9) * (1 - lift / 300), (e.radius + 4) * (1 - lift / 300));
    c.fill();
    if (hero) this.heroRing(e, rel);
    if (e.illusion) c.globalAlpha *= 0.6;
    this.auras(e, false);
    if (lift) c.translate(0, -lift);
    c.save();
    c.rotate(angle);
    c.scale(size, size);
    if (e.has(F.HEX)) drawToad(c, pose);
    else {
      if (e.hasBuff('gods_might')) c.scale(1.16, 1.16);
      drawUnit(c, e.kind, e.type, e.team, e.level, pose);
    }
    c.restore();
    this.auras(e, true);
    if (e === this.g.input.hover && e !== state.hero) {
      c.globalAlpha = 0.9;
      c.strokeStyle = REL_COLOR[rel];
      c.lineWidth = 3;
      circle(c, 0, 0, e.radius + 15);
      c.stroke();
    }
    c.restore();
  }

  heroRing(e, rel) {
    const { c, now } = this;
    const col = REL_COLOR[rel];
    const r = e.radius + 12;
    c.strokeStyle = alpha(col, 0.85);
    c.lineWidth = 3;
    circle(c, 0, 0, r);
    c.fillStyle = alpha(col, 0.13);
    c.fill();
    c.stroke();
    if (rel === 'self') {
      // facing marker
      c.save();
      c.rotate(e.angle);
      poly(c, [r + 11, 0, r + 1, -7, r + 1, 7]);
      c.fillStyle = col;
      c.fill();
      c.restore();
    }
    if (e.has(F.HASTE) && e.moveBlend > 0.4 && Math.random() < 0.5) {
      this.g.fx.part(e.px + (Math.random() - 0.5) * 30, e.py + (Math.random() - 0.5) * 30, { c: '#ff7a50', r: 8, life: 0.35 });
    }
    if (e.has(F.DDAMAGE)) glow(c, 0, 0, 74 + Math.sin(now * 7) * 6, '#4a8fff', 0.6);
  }

  /** Effects attached to a unit; `over` = drawn above the body. */
  auras(e, over) {
    const { c, now } = this;
    const { fx } = this.g;
    const more = over ? ORIGINAL_OVER : ORIGINAL_UNDER;
    if ((e.isHero || e.kind === K.WARD) && !e.has(F.HEX)) more[e.type]?.(c, e, now, fx);
    for (const b of e.buffList) more[b.id]?.(c, e, now, fx, b);
    if (!over) {
      if (e.hasBuff('rot_cloud')) {
        c.fillStyle = 'rgba(120,150,40,0.17)';
        circle(c, 0, 0, 260);
        c.fill();
        c.strokeStyle = 'rgba(160,190,60,0.35)';
        c.lineWidth = 3;
        c.stroke();
        for (let i = 0; i < 9; i++) {
          const a = now * (0.5 + (i % 3) * 0.2) * (i % 2 ? 1 : -1) + i * 2.1;
          const r = 60 + ((i * 53) % 170);
          c.fillStyle = `rgba(${130 + (i % 3) * 18},${160 + (i % 2) * 20},50,0.2)`;
          circle(c, Math.cos(a) * r, Math.sin(a) * r, 46 + Math.sin(now * 2 + i) * 10);
          c.fill();
        }
      }
      if (e.type === 'thalia' && e.isHero && !e.has(F.HEX)) {
        c.strokeStyle = 'rgba(230,190,110,0.28)';
        c.lineWidth = 4;
        c.setLineDash([26, 18]);
        c.lineDashOffset = -now * 30;
        circle(c, 0, 0, 400);
        c.stroke();
        c.setLineDash([]);
      }
      if (e.type === 'totem' && e.kind === K.SUMMON) {
        c.fillStyle = 'rgba(80,255,150,0.08)';
        circle(c, 0, 0, 450);
        c.fill();
        c.strokeStyle = 'rgba(80,255,150,0.3)';
        c.lineWidth = 3;
        c.stroke();
      }
      if (e.hasBuff('gods_might')) glow(c, 0, 0, 105 + Math.sin(now * 6) * 8, '#ff5030', 0.75);
      if (e.hasBuff('titan_grip')) glow(c, 0, 0, 80 + Math.sin(now * 8) * 6, '#ffb040', 0.7);
      if (e.hasBuff('blizzard')) glow(c, 0, 0, 140, '#a8dcff', 0.7);
      const soul = e.buffList.find((b) => b.id === 'fiery_soul');
      if (soul && Math.random() < 0.18 * soul.stacks) fx.part(e.px + (Math.random() - 0.5) * 46, e.py + (Math.random() - 0.5) * 46, { vy: -90, c: '#ff7a20', r: 8, life: 0.45 });
      return;
    }
    if (e.has(F.SPIN)) {
      c.save();
      c.rotate(now * 20);
      for (let i = 0; i < 3; i++) {
        c.rotate(TAU / 3);
        c.strokeStyle = 'rgba(255,236,200,0.75)';
        c.lineWidth = 9;
        c.beginPath();
        c.arc(0, 0, 205 - i * 40, 0, 1.25);
        c.stroke();
      }
      c.restore();
      c.strokeStyle = 'rgba(255,170,80,0.4)';
      c.lineWidth = 3;
      circle(c, 0, 0, 265);
      c.stroke();
    }
    if (e.has(F.IMMUNE)) {
      c.strokeStyle = `rgba(255,214,110,${0.65 + Math.sin(now * 8) * 0.25})`;
      c.lineWidth = 4;
      circle(c, 0, 0, e.radius + 19);
      c.stroke();
      glow(c, 0, 0, 72, '#ffcf60', 0.5);
    }
    if (e.has(F.INVULN) && !e.has(F.AIR) && e.kind !== K.WARD) glow(c, 0, 0, 84, '#ffffff', 0.7);
    if (e.hasBuff('rune_shield')) {
      c.fillStyle = 'rgba(106,216,255,0.2)';
      circle(c, 0, 0, e.radius + 21);
      c.fill();
      c.strokeStyle = 'rgba(150,230,255,0.85)';
      c.lineWidth = 3;
      c.stroke();
    }
    if (e.hasBuff('dawn_shield')) {
      c.fillStyle = 'rgba(255,226,122,0.2)';
      circle(c, 0, 0, e.radius + 21);
      c.fill();
      c.strokeStyle = 'rgba(255,232,150,0.85)';
      c.lineWidth = 3;
      c.stroke();
    }
    if (e.hasBuff('guardian_angel')) {
      glow(c, 0, 0, 95, '#ffe9a0', 0.8);
      drawIcon(c, 'angel-wings', 0, -8, 96, 'rgba(255,244,200,0.75)');
    }
    if (e.has(F.ROOT)) {
      if (e.hasBuff('frostbite')) {
        c.fillStyle = 'rgba(150,215,255,0.5)';
        poly(c, [-36, -20, -14, -40, 18, -38, 40, -10, 34, 26, 4, 40, -30, 30, -42, 4]);
        c.fill();
        c.strokeStyle = 'rgba(230,248,255,0.9)';
        c.lineWidth = 2.5;
        c.stroke();
      } else if (!e.hasBuff('sticky_stew')) {
        c.strokeStyle = 'rgba(110,200,90,0.9)';
        c.lineWidth = 5;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU;
          c.beginPath();
          c.arc(Math.cos(a) * 18, Math.sin(a) * 18, 18, a - 1, a + 1.8);
          c.stroke();
        }
      }
    } else if (e.has(F.SLOW) && Math.random() < 0.08) fx.part(e.px + (Math.random() - 0.5) * 40, e.py + (Math.random() - 0.5) * 40, { c: '#8fc8ff', r: 5, life: 0.6 });
    if (e.has(F.STUN) && !e.has(F.AIR)) {
      for (let i = 0; i < 3; i++) {
        const a = now * 5 + (i / 3) * TAU;
        drawIcon(c, 'star-swirl', Math.cos(a) * 24, -34 + Math.sin(a) * 9, 20, '#ffe27a');
      }
    }
    if (e.has(F.SILENCE) && !e.has(F.STUN)) drawIcon(c, 'silenced', 0, -40, 26, '#d9b8ff');
    if (e.hasBuff('blood_hunger') && Math.random() < 0.12) fx.part(e.px, e.py, { vx: (Math.random() - 0.5) * 60, vy: 30, c: '#c01020', r: 5, life: 0.6, add: false });
    if (e.hasBuff('salve') || e.hasBuff('bottle') || e.hasBuff('tango') || e.hasBuff('rune_regen')) {
      if (Math.random() < 0.12) fx.part(e.px + (Math.random() - 0.5) * 40, e.py + 16, { vy: -60, c: '#50f080', r: 6, life: 0.8, drag: 0.4 });
    }
  }

  drawCorpse(c, q) {
    const k = q.age / q.dur;
    c.save();
    c.translate(q.x, q.y);
    c.globalAlpha = 0.5 * (1 - k);
    c.fillStyle = q.type === 'golem' ? '#6a645a' : '#5a0f0f';
    ellipse(c, 4, 6, 24 + k * 30, 18 + k * 20);
    c.fill();
    c.globalAlpha = 1 - k;
    c.rotate(q.a + q.spin * Math.min(1, k * 4));
    const s = (q.kind === K.HERO ? HERO_SCALE : 1) * (1 - k * 0.22);
    c.scale(s, s * (1 - Math.min(0.35, k)));
    drawUnit(c, q.kind, q.type, q.team, q.level, { walk: null, windup: null, swing: null, cast: null, t: 0 });
    c.restore();
  }

  // --- buildings ----------------------------------------------------------------------------------------------------

  drawStructure(b, state) {
    const { c, now } = this;
    let fire = 0;
    if (b.atk) {
      fire = Math.max(0, 1 - (state.rt - b.atk.t) / 350);
      if (fire <= 0 && state.rt - b.atk.t > 1500) b.atk = null;
    }
    this.at(b.px, b.py, () => {
      drawBuilding(c, b.kind, b.type, b.team, now, b.kind === K.FOUNTAIN ? 1 : b.hp / b.maxHp, fire);
      for (const q of b.buffList) ORIGINAL_OVER[q.id]?.(c, b, now, this.g.fx, q);
      if (b.has(F.GLYPH)) {
        c.fillStyle = 'rgba(120,200,255,0.22)';
        circle(c, 0, 0, b.radius + 26);
        c.fill();
        c.strokeStyle = `rgba(170,226,255,${0.7 + Math.sin(now * 8) * 0.25})`;
        c.lineWidth = 5;
        c.stroke();
      }
      if (b === this.g.input.hover) {
        c.strokeStyle = REL_COLOR[state.relation(b)];
        c.lineWidth = 4;
        circle(c, 0, 0, b.radius + 12);
        c.stroke();
      }
    });
  }

  /** Show how far enemy towers reach when the hero comes close; red when they shoot at you. */
  towerRanges(buildings, state) {
    const { c, now } = this;
    const h = state.hero;
    if (!h) return;
    for (const b of buildings) {
      if (b.kind !== K.TOWER || b.team === state.team) continue;
      const d = Math.hypot(b.px - h.px, b.py - h.py);
      if (d > TOWER_RANGE + 420) continue;
      const aimed = (b.atk?.target === h.id && state.rt - b.atk.t < 1300) || (b.has(F.GLYPH) && d < TOWER_RANGE + b.radius + h.radius);
      const near = clamp(1 - (d - TOWER_RANGE) / 420, 0.15, 1);
      c.strokeStyle = aimed ? `rgba(255,60,40,${0.7 + Math.sin(now * 12) * 0.3})` : `rgba(255,110,80,${0.42 * near})`;
      c.lineWidth = aimed ? 7 : 4;
      c.setLineDash([34, 20]);
      c.lineDashOffset = now * 26;
      circle(c, b.px, b.py, TOWER_RANGE + b.radius * 0.4);
      c.stroke();
      c.setLineDash([]);
      if (aimed) {
        c.strokeStyle = `rgba(255,70,50,${0.35 + Math.sin(now * 14) * 0.15})`;
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(b.px, b.py);
        c.lineTo(h.px, h.py);
        c.stroke();
      }
    }
  }

  buildingBar(b, state) {
    if (b.kind === K.FOUNTAIN) return;
    const rel = state.relation(b);
    this.screenSpace(() => {
      const p = this.over(b, b.radius + (b.kind === K.ANCIENT ? 46 : 26));
      const w = b.kind === K.ANCIENT ? 150 : 92;
      const x = Math.round(p.x - w / 2);
      const y = Math.round(p.y);
      const locked = b.has(F.INVULN) || b.has(F.BACKDOOR);
      if (b.has(F.INVULN) && b.hp >= b.maxHp) {
        this.icon('padlock', p.x, y, 17, 'rgba(220,226,236,0.75)');
        return;
      }
      b.shownHp = Math.max(b.hp, (b.shownHp ?? b.hp) - b.maxHp * 0.25 * this.dt);
      this.slab(x - 2, y - 2, w + 4, 11, 'rgba(8,9,11,0.85)');
      this.slab(x, y, (w * b.shownHp) / b.maxHp, 7, '#ffe9c0');
      this.slab(x, y, (w * b.hp) / b.maxHp, 7, locked ? '#8a93a6' : REL_COLOR[rel === 'ally' ? 'self' : rel]);
      if (locked) this.icon(b.has(F.BACKDOOR) ? 'checked-shield' : 'padlock', x + w + 13, y + 3, 16, '#c8d0de');
    });
  }

  // --- bars (screen space) -----------------------------------------------------------------------------------------
  // They are made of only two things, slabs and stamps, which the 3D view hands to the graphics card (see gl/ink.js).

  /** A rectangle; end: its colour at the lower edge. this.dim: opacity of all that follows */
  slab(x, y, w, h, color, end = color) {
    const { c } = this;
    c.globalAlpha = this.dim;
    if (end === color) c.fillStyle = color;
    else {
      const g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, color);
      g.addColorStop(1, end);
      c.fillStyle = g;
    }
    c.fillRect(x, y, w, h);
    c.globalAlpha = 1;
  }

  /**
   * A small picture that always looks the same under the same name, so it has to be painted only once.
   * @param {(c: CanvasRenderingContext2D) => number[]} reach how far it goes from (x, y) to the left, up, to the right and down
   * @param {(c: CanvasRenderingContext2D) => void} paint paints it around (0, 0)
   */
  stamp(name, x, y, reach, paint, size = 1) {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.globalAlpha = this.dim;
    paint(c);
    c.restore();
  }

  icon(name, x, y, size, color) {
    this.stamp(`${name} ${size} ${color}`, x, y, () => [size / 2, size / 2, size / 2, size / 2], (c) => drawIcon(c, name, 0, 0, size, color));
  }

  /** Words with a dark edge, centred. edge: how wide */
  words(text, x, y, font, color, edge, dark, size = 1) {
    this.stamp(`${text} ${font} ${color}`, x, y, (c) => {
      c.font = font;
      const m = c.measureText(text);
      const w = m.width / 2 + edge;
      return [w, (m.actualBoundingBoxAscent ?? 20) + edge, w, (m.actualBoundingBoxDescent ?? 6) + edge];
    }, (c) => {
      c.font = font;
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = edge;
      c.strokeStyle = dark;
      c.strokeText(text, 0, 0);
      c.fillStyle = color;
      c.fillText(text, 0, 0);
    }, size);
  }

  creepBar(u, state) {
    if (u.kind === K.WARD) {
      this.wardTimer(u);
      return;
    }
    const rel = state.relation(u);
    const boss = u.kind === K.BOSS;
    const w = (boss ? 120 : u.kind === K.COURIER ? 30 : clamp(u.radius * 1.9, 34, 60)) * this.small;
    const h = Math.round((boss ? 9 : 5) * this.small);
    const p = this.over(u, u.radius + (u.has(F.AIR) ? 88 : boss ? 40 : 26));
    const x = Math.round(p.x - w / 2);
    const y = Math.round(p.y);
    this.dim = u.fade;
    let killable = false;
    const st = state.me.st;
    if (u.kind === K.CREEP && st && state.hero && this.g.settings.lastHit && (rel === 'enemy' || u.hp < u.maxHp * 0.5)) {
      killable = u.hp <= (st[3] + st[5]) * CREEP_TAKES[u.type];
    }
    const edge = killable ? 2 : 1;
    this.slab(x - edge, y - edge, w + edge * 2, h + edge * 2, killable ? '#ffffff' : 'rgba(8,9,11,0.82)');
    this.slab(x, y, w, h, 'rgba(30,14,12,0.9)');
    this.slab(x, y, (w * u.shownHp) / u.maxHp, h, '#f3dcae');
    this.slab(x, y, (w * u.hp) / u.maxHp, h, killable ? '#ffd24a' : REL_COLOR[rel]);
    this.dim = 1;
  }

  wardTimer(u) {
    const p = this.toScreen(u.px, u.py + 26);
    if (this.g.input.hover === u) this.label(u.name, p.x, p.y, 12, u.type === 'sentry' ? '#a0dcff' : '#ffe9a0');
  }

  heroBar(u, state) {
    const rel = state.relation(u);
    const mine = rel === 'self';
    const q = this.small;
    const [w, h, m] = [96, 11, 4].map((v) => Math.round(v * q)); // m: height of the mana
    const p = this.over(u, u.radius + (u.has(F.AIR) ? 112 : 44) + (u.air ?? 0));
    const x = Math.round(p.x - w / 2) + Math.round(9 * q);
    const y = Math.round(p.y);
    this.dim = u.fade * (u.has(F.INVIS) ? 0.7 : 1);
    // frame
    this.slab(x - 2, y - 2, w + 4, h + m + 4, 'rgba(7,8,10,0.88)');
    this.slab(x, y, w, h, 'rgba(40,16,14,0.95)');
    this.slab(x, y, (w * u.shownHp) / u.maxHp, h, '#ffd9a0');
    this.slab(x, y, (w * u.hp) / u.maxHp, h, ...HERO_BAR[rel]);
    // a tick every 250 health
    for (let v = 250; v < u.maxHp; v += 250) this.slab(Math.round(x + (w * v) / u.maxHp), y, v % 1000 ? 1 : 2, v % 1000 ? h * 0.55 : h, 'rgba(0,0,0,0.55)');
    this.slab(x, y + h + 1, w, m, '#12203a');
    if (u.maxMana) this.slab(x, y + h + 1, (w * u.mana) / u.maxMana, m, '#4a86f0');
    this.stamp(`level ${u.level} ${u.team}`, x - 11 * q, y + 6 * q, () => [12, 12, 12, 12], (c) => {
      circle(c, 0, 0, 11);
      c.fillStyle = '#14161b';
      c.fill();
      c.strokeStyle = TEAM_COLOR[u.team];
      c.lineWidth = 2;
      c.stroke();
      c.textAlign = 'center';
      c.fillStyle = '#ffffff';
      c.font = '700 13px "Barlow Condensed", sans-serif';
      c.fillText(u.level, 0, 4.5);
    }, q);
    const player = u.illusion ? { name: tr('Illusion') } : state.players[u.pid];
    let ty = y - 6 * q;
    if (player) this.label(player.name, x + w / 2 - 4, ty, 13 * q, mine ? '#e8ffe0' : rel === 'enemy' ? '#ffd8d0' : '#dff4ff');
    ty -= 14 * q;
    for (const [flag, text, color] of STATUS) {
      if (!u.has(flag)) continue;
      this.label(text, x + w / 2 - 4, ty, 14 * q, color);
      break;
    }
    if (u.has(F.CHANNEL) || (u.casting && u.casting.dur > 700)) {
      // channel / long cast progress
      const k = u.casting && !u.has(F.CHANNEL) ? clamp((state.rt - u.casting.t) / u.casting.dur, 0, 1) : null;
      if (k !== null) {
        this.slab(x, y + h + 8, w, 5, 'rgba(7,8,10,0.85)');
        this.slab(x, y + h + 8, w * k, 5, '#ffd24a');
      }
    }
    this.dim = 1;
  }

  label(text, x, y, size, color) {
    if (text) this.words(text, x, y, `600 ${size}px "Barlow Condensed", sans-serif`, color, 3, 'rgba(6,7,9,0.85)');
  }

  // --- ground areas ----------------------------------------------------------------------------------------------------

  drawZone(z, time, fx) {
    const { c, now, dt } = this;
    const left = z.until - time;
    if (left <= 0) return;
    const age = time - z.born / 1000;
    const n = dt * 60;
    if (ORIGINAL_ZONES[z.type]) {
      ORIGINAL_ZONES[z.type](c, z, { left, age, now, n, fx });
      return;
    }
    switch (z.type) {
      case 'fissure': {
        const dx = z.x2 - z.x;
        const dy = z.y2 - z.y;
        const len = Math.hypot(dx, dy);
        const grow = clamp(age / 0.14, 0, 1);
        const rise = Math.min(1, left / 0.45);
        c.strokeStyle = 'rgba(30,18,10,0.6)';
        c.lineWidth = 92;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(z.x, z.y);
        c.lineTo(z.x + dx * grow, z.y + dy * grow);
        c.stroke();
        for (let s = 0; s <= len * grow; s += 46) {
          const h1 = hash2(s, z.id, 1);
          const h2 = hash2(s, z.id, 2);
          const px = z.x + (dx * s) / len - (dy / len) * (h1 - 0.5) * 40;
          const py = z.y + (dy * s) / len + (dx / len) * (h1 - 0.5) * 40;
          const r = (36 + h2 * 20) * rise;
          const pts = [];
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * TAU + h1 * 6;
            const q = r * (0.78 + hash2(i, s, z.id) * 0.4);
            pts.push(px + Math.cos(a) * q, py + Math.sin(a) * q);
          }
          poly(c, pts);
          c.fillStyle = shade('#8a5f38', h2 * 0.25 - 0.12);
          c.fill();
          c.strokeStyle = 'rgba(28,16,8,0.9)';
          c.lineWidth = 3;
          c.stroke();
          ellipse(c, px - r * 0.2, py - r * 0.26, r * 0.42, r * 0.26, h1);
          c.fillStyle = 'rgba(224,178,120,0.4)';
          c.fill();
        }
        break;
      }
      case 'grapeshot': {
        const a = Math.min(1, left, age * 4 + 0.2);
        c.fillStyle = `rgba(120,84,40,${0.24 * a})`;
        circle(c, z.x, z.y, z.radius);
        c.fill();
        c.strokeStyle = `rgba(255,170,80,${0.5 * a})`;
        c.lineWidth = 4;
        c.stroke();
        if (Math.random() < 0.8 * n) {
          const q = Math.random() * TAU;
          const d = Math.sqrt(Math.random()) * z.radius;
          const x = z.x + Math.cos(q) * d;
          const y = z.y + Math.sin(q) * d;
          fx.anim(0.22, (cc, k) => glow(cc, x, y - 150 * (1 - k), 15, '#ffc070', 1));
          fx.burst(x, y, 3, 90, { c: '#ffb050', r: 5, life: 0.35 });
        }
        break;
      }
      case 'blizzard': {
        const a = Math.min(1, age * 3 + 0.2);
        c.fillStyle = `rgba(150,205,255,${0.17 * a})`;
        circle(c, z.x, z.y, z.radius);
        c.fill();
        c.strokeStyle = `rgba(210,240,255,${0.55 * a})`;
        c.lineWidth = 5;
        c.stroke();
        for (let i = 0; i < 5 * n; i++) {
          const q = Math.random() * TAU;
          const d = Math.sqrt(Math.random()) * z.radius;
          fx.part(z.x + Math.cos(q) * d, z.y + Math.sin(q) * d, { vx: -150, vy: 120, c: '#e8f6ff', r: 3 + Math.random() * 4, life: 0.7, drag: 0.2, add: false });
        }
        break;
      }
      case 'tp': {
        const col = z.team === 0 ? '#ffd76a' : '#ff7a5a';
        const k = clamp(1 - left / 3, 0, 1);
        c.save();
        c.translate(z.x, z.y);
        glow(c, 0, 0, 90 + k * 110, col, 0.8);
        for (let i = 0; i < 3; i++) {
          c.strokeStyle = alpha(col, 0.8 - i * 0.2);
          c.lineWidth = 6 - i * 1.5;
          c.beginPath();
          c.arc(0, 0, 42 + i * 24, now * (3 - i) + i, now * (3 - i) + i + 3.8);
          c.stroke();
        }
        c.strokeStyle = '#ffffff';
        c.lineWidth = 5;
        c.beginPath();
        c.arc(0, 0, 112, -Math.PI / 2, -Math.PI / 2 + TAU * k);
        c.stroke();
        c.restore();
        if (Math.random() < 0.7 * n) {
          const q = Math.random() * TAU;
          fx.part(z.x + Math.cos(q) * 90, z.y + Math.sin(q) * 90, { vx: -Math.cos(q) * 60, vy: -Math.sin(q) * 60 - 40, c: col, r: 7, life: 0.8, drag: 0.3 });
        }
        break;
      }
      default:
    }
  }

  // --- fog & night -----------------------------------------------------------------------------------------------------------

  drawFog(state, dt) {
    const { c, fogNow } = this;
    const target = state.fogTarget;
    const k = 1 - Math.exp(-dt * 7);
    const d = this.fogImg.data;
    for (let i = 0; i < fogNow.length; i++) {
      const want = target[i] ? 0 : 1;
      const v = fogNow[i];
      if (v !== want) fogNow[i] = Math.abs(want - v) < 0.01 ? want : v + (want - v) * k;
      d[i * 4] = 6;
      d[i * 4 + 1] = 9;
      d[i * 4 + 2] = 16;
      d[i * 4 + 3] = fogNow[i] * 148;
    }
    this.fogCtx.putImageData(this.fogImg, 0, 0);
    this.night = lerp(this.night, state.global?.day === 0 ? 1 : 0, Math.min(1, dt * 0.7));
    if (this.night > 0.01) {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = `rgb(${lerp(255, 138, this.night)},${lerp(255, 150, this.night)},${lerp(255, 214, this.night)})`;
      c.fillRect(this.view.x0, this.view.y0, this.view.x1 - this.view.x0, this.view.y1 - this.view.y0);
      c.globalCompositeOperation = 'source-over';
    }
    c.imageSmoothingQuality = 'high';
    c.drawImage(this.fogCv, 0, 0, this.map.size, this.map.size);
    c.imageSmoothingQuality = 'low';
  }

  // --- click markers and pings ------------------------------------------------------------------------------------------------

  markers(g, over) {
    const { c, now } = this;
    g.markers = g.markers.filter((m) => now - m.t < m.dur);
    for (const m of g.markers) {
      const k = Math.max(0, now - m.t) / m.dur;
      if (m.kind === 'ping') {
        if (!over) continue;
        c.strokeStyle = alpha(m.color, 1 - k);
        c.lineWidth = 7;
        const q = (k * 3) % 1;
        circle(c, m.x, m.y, 30 + q * 130);
        c.stroke();
        c.globalAlpha = Math.min(1, (1 - k) * 3);
        drawIcon(c, 'targeting', m.x, m.y - 30 - Math.abs(Math.sin(now * 7)) * 26, 58, m.color);
        c.globalAlpha = 1;
        this.screenSpace(() => {
          const p = this.toScreen(m.x, m.y - 92);
          this.label(m.name, p.x, p.y, 15, m.color);
        });
      } else if (!over) {
        const r = 42 * (1 - k) + 7;
        c.fillStyle = alpha(m.color, 0.95 * (1 - k * 0.6));
        for (let i = 0; i < 4; i++) {
          const a = i * (TAU / 4) + 0.785;
          c.save();
          c.translate(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r);
          c.rotate(a + Math.PI);
          poly(c, [15, 0, -3, -9, -3, 9]);
          c.fill();
          c.restore();
        }
      }
    }
  }

  /** Circles, arrows and cones while the player aims (see Input.shapes). */
  drawTargeting(shapes, now) {
    const { c } = this;
    const area = (s) => {
      c.fillStyle = alpha(s.color, 0.2);
      circle(c, s.x, s.y, s.r);
      c.fill();
      c.strokeStyle = alpha(s.color, 0.95);
      c.lineWidth = 4;
      c.stroke();
    };
    for (const s of shapes) {
      if (s.kind === 'ring') {
        c.strokeStyle = alpha(s.color, 0.75);
        c.lineWidth = 3.5;
        c.setLineDash([24, 14]);
        c.lineDashOffset = -now * 24;
        circle(c, s.x, s.y, s.r);
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = alpha(s.color, 0.05);
        c.fill();
      } else if (s.kind === 'area') area(s);
      else if (s.kind === 'portal') drawIcon(c, 'magic-portal', s.x, s.y, 90, s.color);
      else if (s.kind === 'line') {
        const a = Math.atan2(s.y2 - s.y, s.x2 - s.x);
        c.strokeStyle = alpha(s.color, s.opacity);
        c.lineWidth = 4;
        if (s.dash) c.setLineDash([12, 12]);
        c.beginPath();
        c.moveTo(s.x + Math.cos(a) * 44, s.y + Math.sin(a) * 44);
        c.lineTo(s.x2, s.y2);
        c.stroke();
        c.setLineDash([]);
      } else if (s.kind === 'lock') {
        c.lineWidth = 5;
        c.strokeStyle = s.color;
        for (let i = 0; i < 4; i++) {
          const a = now * 2 + (i * TAU) / 4;
          c.beginPath();
          c.arc(s.x, s.y, s.r, a, a + 0.95);
          c.stroke();
        }
      } else { // cone or arrow
        c.save();
        c.translate(s.x, s.y);
        c.rotate(s.a);
        c.fillStyle = alpha(s.color, 0.24);
        c.strokeStyle = alpha(s.color, 0.9);
        c.lineWidth = 3;
        if (s.kind === 'cone') {
          c.beginPath();
          c.moveTo(0, 0);
          c.arc(0, 0, s.r, -s.half, s.half);
          c.closePath();
          c.fill();
          c.stroke();
        } else {
          poly(c, [30, -s.w, s.r, -s.end, s.r, s.end, 30, s.w]);
          c.fill();
          c.stroke();
          poly(c, [s.r, -s.end - 16, s.r + 44, 0, s.r, s.end + 16]);
          c.fill();
          c.stroke();
        }
        c.restore();
      }
    }
  }
}
