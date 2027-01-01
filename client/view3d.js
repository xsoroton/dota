// Draws the battlefield in three dimensions. Rules and network know nothing of it: it shows the same flat positions
// as the 2D renderer, on land with hills. Bars, names and numbers come on top (gl/ink.js), always with all dots of the
// screen, even if the scene below has fewer.
import { F, K } from '/shared/constants.js';
import { LOOKS } from '/shared/looks.js';
import { RUNES } from '/shared/buffs.js';
import { clamp, lerp } from '/shared/util.js';
import { hop } from './fx.js';
import { Copy } from './gl/copy.js';
import { GL } from './gl/core.js';
import { Crowd, GHOST_FS } from './gl/crowd.js';
import { AFTER, Figure, stepOf } from './gl/figure.js';
import { Frame, WATER } from './gl/frame.js';
import { Ink } from './gl/ink.js';
import { Land } from './gl/land.js';
import { invert, linear, lookAt, mul, ortho, perspective, project } from './gl/mat.js';
import { Models } from './gl/models.js';
import { Pace } from './gl/pace.js';
import { Post, postPrograms } from './gl/post.js';
import { DEPTH_FS, LEAN_FS, MODEL_FS, MODEL_VS, PLANT, UNIT_FS } from './gl/shaders.js';
import { hides, inside, sides } from './gl/scatter.js';
import { groundPrograms, soilPrograms } from './gl/soil.js';
import { D, P, Sparks, sparkPrograms } from './gl/sparks.js';
import { GESTURE } from './gl/stances.js';
import { GUNNER_SWEEP } from './gunner-burst.js';
import { artOf, isClassic } from './looks.js';
import { HERO_COLOR, Magic } from './magic.js';
import { BUFF_LOOK } from './originals3d.js';
import { TOWER_RANGE, REL_COLOR, Renderer, VIEW_H, VIEW_W } from './renderer.js';

const FOV = 0.66;
const PITCH = 0.98; // radians below the horizon
const { abs, sin, cos, tan, atan2, PI, min, max, hypot } = Math;

/**
 * Picture settings. The scene has dpr: at most this many pixels per CSS pixel; pixels: at most this many in all; detail: how much
 * grows on the ground; leaves, shade: share of the leaves that are drawn, that throw shadows;
 * lean: less work for every pixel: light for every corner of a model, ground from a finished picture (see carpet.js);
 * steady: rather fewer dots for a moment than fewer pictures (see pace.js).
 */
export const LEVELS = {
  high: { dpr: 1.5, pixels: 3.8e6, samples: 4, shadow: 4096, soft: true, detail: 1, leaves: 1, shade: 0.75, bloom: true },
  medium: { dpr: 1, pixels: 2.1e6, samples: 2, shadow: 2048, soft: true, detail: 0.7, leaves: 0.6, shade: 0.3, bloom: true, lean: true, steady: true },
  low: { dpr: 0.6, pixels: 0.75e6, samples: 0, shadow: 1024, soft: false, detail: 0.35, leaves: 0.4, shade: 0.2, bloom: false, lean: true, steady: true },
};
const ORDER = ['high', 'medium', 'low'];
const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;
const MODEST = /intel(?!.*\barc\b)|\biris\b|mali|adreno|radeon(\(tm\))? (vega|graphics)/i; // graphics built into the processor

const TEAMS = [linear('#ffc83d'), linear('#e2453a')];
const NEUTRAL_TEAM = [0.5, 0.45, 0.4];
const REL = Object.fromEntries(Object.entries(REL_COLOR).map(([k, v]) => [k, linear(v)]));
const G = { building: 1, unit: 2, hero: 4, unseen: 8, hidden: 16 }; // unseen: a building of which only the shadow is in the picture; hidden: a hero behind something
const HERO_SIZE = 1.2;
const ANCIENT_SIZE = 1.22;

/** Shaders for heroes and creeps, trees and plants. lean: light for every corner instead of every pixel */
function livePrograms(glx, { soft, lean }) {
  const v = (o) => (lean ? glx.program(MODEL_VS, LEAN_FS, { STATIC: true, LEAN: true, ...o }) : glx.program(MODEL_VS, MODEL_FS, { SOFT_SHADOW: soft, STATIC: true, TINT: true, ONLY: PLANT, ...o }));
  return { plant: v({}), tree: v({ SEE: true }), unit: glx.program(MODEL_VS, lean ? UNIT_FS : MODEL_FS, lean ? { UNIT: true } : { SOFT_SHADOW: soft }) };
}

function modelPrograms(glx, { soft }) {
  const v = (o) => glx.program(MODEL_VS, o.DEPTH ? DEPTH_FS : MODEL_FS, { SOFT_SHADOW: soft, ...o });
  return {
    fig: v({}), figDepth: v({ DEPTH: true }), ghost: glx.program(MODEL_VS, GHOST_FS), solid: v({ STATIC: true, TINT: true }), solidDepth: v({ STATIC: true, DEPTH: true }),
  };
}

export class Renderer3D extends Renderer {
  /**
   * Loads models and grows the land. Returns null if this computer cannot show it.
   * map: from mapOf() in shared/map.js; hand: for the small, dense screen of a phone, what is different there in every one of the LEVELS
   */
  static async create(stage, overlay, { map, level = 'auto', hand = null, progress = () => {} }) {
    const glx = GL.create(stage, { failIfMajorPerformanceCaveat: level === 'auto' });
    if (!glx || (level === 'auto' && SOFTWARE.test(glx.card))) return null;
    const r = new Renderer3D(stage, overlay, glx);
    r.hand = hand;
    r.setLevel(level);
    // ask for all programs at once: they compile side by side while the models load
    for (const ask of [soilPrograms, modelPrograms, sparkPrograms, postPrograms]) ask(glx, r.o);
    livePrograms(glx, r.o);
    progress(0.05);
    r.models = await Models.load(glx);
    progress(0.4);
    r.setup();
    await r.setMap(map, (k) => progress(0.4 + k * 0.6));
    return r;
  }

  /** Grow the land of a map. Until it is finished, the one before stays in the picture. */
  async setMap(map, progress = () => {}) {
    if (this.map === map) return;
    const { glx, o, land: old } = this;
    const land = new Land(glx, this.models, map);
    await land.build((k) => progress(k * 0.9), o, old?.soil);
    if (this.o !== o) land.use(groundPrograms(glx, this.o)); // the level was changed meanwhile
    this.land = this.sparks.land = land;
    old?.free();
    this.fit(map);
    // where buildings stand: their models, and how large a ruin they leave
    this.sites = [
      ...map.towers.map((t) => ({ ...t, model: `tower${t.tier}`, ruin: 1 })), ...map.barracks.map((t) => ({ ...t, model: `barracks_${t.type}`, ruin: 1.15 })),
      ...map.ancients.map((t, team) => ({ ...t, team, model: 'ancient', s: ANCIENT_SIZE, ruin: 1.9 })), ...map.fountains.map((t, team) => ({ ...t, team, model: 'fountain' })),
    ];
    this.terrain = { minimap: this.paintMinimap(480) };
    this.resize();
    progress(1);
  }

  constructor(stage, overlay, glx) {
    super(overlay);
    this.stage = stage;
    this.glx = glx;
    this.slant = sin(PITCH);
    this.figures = new Map(); // entity id -> { fig, model }
    this.level3 = 0; // height of the ground the camera looks at
    this.auto = true;
    this.slow = 0;
    this.governor = new Pace();
    this.part = 1; // share of the width and height that is drawn, see pace.js
    this.is3d = true;
    stage.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.onlost?.();
    });
  }

  setLevel(name) {
    this.auto = name === 'auto';
    if (this.auto) {
      const { card } = this.glx;
      name = SOFTWARE.test(card) ? 'low' : this.hand || MODEST.test(card) ? 'medium' : 'high';
      this.first = null;
    }
    this.levelName = LEVELS[name] ? name : 'medium';
    this.o = this.hand ? { ...LEVELS[this.levelName], ...this.hand[this.levelName] } : LEVELS[this.levelName];
    this.governor = new Pace();
    this.part = 1;
    if (this.frame) {
      this.targets();
      this.resize();
      this.swap();
    }
  }

  /** The shaders for this level. Until the browser has translated them, the ones before go on. */
  swap() {
    const { glx, o } = this;
    const plants = livePrograms(glx, o);
    const ground = groundPrograms(glx, o);
    this.swapped = glx.ready().then(() => {
      if (this.o !== o || this.lost) return;
      Object.assign(this.progs, plants);
      this.land.use(ground);
    });
  }

  fit(map) {
    super.fit(map);
    this.glx.free(this.fogTex);
    this.fogTex = this.glx.texture(map.side, map.side, { format: 'R8' });
    this.fogBytes = new Uint8Array(map.side ** 2);
    this.fogDone = null;
  }

  setup() {
    const { glx } = this;
    this.frame = new Frame(glx);
    this.post = new Post(glx);
    this.crowd = new Crowd(glx, this.models);
    this.sparks = new Sparks(glx, this.models);
    this.ink = new Ink(glx);
    this.black = glx.texture(1, 1, { data: new Uint8Array([0, 0, 0, 255]) });
    this.targets();
    this.progs = { ...modelPrograms(glx, this.o), ...livePrograms(glx, this.o) };
    this.see = new Float32Array(48);
    this.seeN = 0;
    this.dust = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), s: Math.random(), a: Math.random() * 6.28 }));
  }

  targets() {
    const { glx } = this;
    if (this.shadow) glx.free(this.shadow, this.shadow.depth);
    this.shadow = glx.target(null, glx.texture(this.o.shadow, this.o.shadow, { format: 'DEPTH', compare: true }));
  }

  // --- camera -------------------------------------------------------------------------------------------------------

  resize() {
    super.resize();
    if (!this.post) return;
    const k = min(devicePixelRatio || 1, this.o.dpr, Math.sqrt(this.o.pixels / (this.w * this.h)));
    this.pw = max(16, Math.round(this.w * k));
    this.ph = max(16, Math.round(this.h * k));
    this.stage.width = this.cv.width;
    this.stage.height = this.cv.height;
    this.stage.style.width = `${this.w}px`;
    this.stage.style.height = `${this.h}px`;
    this.post.resize(this.pw, this.ph, this.o);
    // nothing is painted on the canvas of the flat map now, it only takes the clicks
    this.cv.width = this.cv.height = 1;
    this.cv.style.opacity = 0;
  }

  slab(x, y, w, h, color, end = color) { this.ink.slab(x, y, w, h, color, end, this.dim); }

  stamp(name, x, y, reach, paint, size = 1) { this.ink.stamp(name, x, y, reach, paint, this.dim, size); }

  /** Everything that belongs on top of the finished picture is drawn by fn. */
  onTop(fn) {
    this.ink.begin(this.dpr);
    fn();
    this.ink.draw(this.stage.width, this.stage.height);
  }

  updateScale() {
    this.scale = max(this.w / VIEW_W, this.h / VIEW_H) * this.cam.zoom;
    if (!this.land) {
      super.updateScale();
      return;
    }
    const { zoom, x, y } = this.cam;
    const pitch = PITCH - clamp((zoom - 1) * 0.2, -0.08, 0.22);
    this.aim([x, this.level3, y], this.h / 2 / tan(FOV / 2) / this.scale, pitch, 0);
  }

  /** Point the camera at a place in the world. */
  aim(at, dist, pitch, yaw = 0, fov = FOV, aspect = this.w / this.h) {
    this.eye = [at[0] + sin(yaw) * cos(pitch) * dist, at[1] + sin(pitch) * dist, at[2] + cos(yaw) * cos(pitch) * dist];
    this.vp = mul(perspective(fov, aspect, dist * 0.12, dist * 6 + 2500), lookAt(this.eye, at));
    this.ivp = invert(this.vp);
    this.planes = sides(this.vp);
    this.dist = dist;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.hit(a, b, at[1], dist * 2.6));
    this.corners = c;
    const xs = c.map((p) => p[0]);
    const zs = c.map((p) => p[1]);
    this.view = { x0: min(...xs), x1: max(...xs), y0: min(...zs), y1: max(...zs) };
    // all the ground that can be in the picture, from the deepest river bed to the highest hill; pixels for one unit of the map
    const all = [-60, 320].flatMap((h) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.hit(a, b, h, dist * 2.6)));
    const [gx, gz] = [0, 1].map((k) => all.map((p) => p[k]));
    this.reach = { x0: min(...gx), x1: max(...gx), z0: min(...gz), z1: max(...gz), size: [this.pw, this.ph], fine: this.ph / 2 / tan(fov / 2) / dist };
  }

  ray(a, b) {
    const p = project(this.ivp, a, b, 0.9);
    const d = [p[0] - this.eye[0], p[1] - this.eye[1], p[2] - this.eye[2]];
    const l = hypot(...d);
    return d.map((v) => v / l);
  }

  /** Where the ray through a point of the screen (-1..1) meets the height h. */
  hit(a, b, h, far = 1e5) {
    const d = this.ray(a, b);
    const t = d[1] < -0.02 ? min(far * 2, (h - this.eye[1]) / d[1]) : far * 2;
    return [this.eye[0] + d[0] * t, this.eye[2] + d[2] * t];
  }

  toWorld(sx, sy) {
    if (!this.ivp) return super.toWorld(sx, sy);
    const [a, b] = [(sx / this.w) * 2 - 1, 1 - (sy / this.h) * 2];
    let h = this.level3;
    let p = this.hit(a, b, h);
    for (let i = 0; i < 7; i++) {
      const g = max(this.land.at(p[0], p[1]), WATER);
      h += (g - h) * 0.75;
      p = this.hit(a, b, h);
    }
    return { x: p[0], y: p[1] };
  }

  /** h: height above the ground */
  toScreen(x, y, h = 0) {
    if (!this.vp) return super.toScreen(x, y);
    const p = project(this.vp, x, max(this.land.at(x, y), WATER) + h, y);
    return { x: (p[0] * 0.5 + 0.5) * this.w, y: (0.5 - p[1] * 0.5) * this.h };
  }

  over(e) {
    const top = (e.modelTop ?? 100) + (e.lift ?? 0) + (e.air ?? 0);
    const p = this.toScreen(e.px, e.py, top);
    p.y -= e.isHero ? 20 : e.isBuilding ? 12 : 9;
    return p;
  }

  visible(e, pad = 160) {
    const v = this.view;
    return e.px > v.x0 - pad && e.px < v.x1 + pad && e.py > v.y0 - pad && e.py < v.y1 + pad + 200;
  }

  /** There is land beyond the edge of the map, so the camera may go a little further than in the flat view. */
  limits() {
    const hw = this.w / 2 / this.scale;
    const hh = this.h / 2 / this.scale;
    const { size } = this.map;
    const half = size / 2;
    return { x0: min(hw * 0.7, half), x1: max(size - hw * 0.7, half), y0: min(hh * 0.95, half), y1: max(size - hh * 0.4, half) };
  }

  effects(link) { return new Magic(link, this); }

  /** The unit under the mouse, judged by what is seen: bodies stand up from the ground. */
  pick(state, sx, sy, allowed = () => true) {
    if (!this.vp) return null;
    let best = null;
    let score = Infinity;
    for (const e of state.ents.values()) {
      if (e.kind === K.ZONE || !allowed(e) || !this.visible(e, 100)) continue;
      const lift = (e.lift ?? 0) + (e.air ?? 0);
      const a = this.toScreen(e.px, e.py, lift);
      const b = this.toScreen(e.px, e.py, lift + (e.modelTop ?? 60) * (e.isBuilding ? 0.8 : 0.92));
      const r = e.radius * this.scale * (e.isBuilding ? 0.82 : 1);
      const dy = b.y - a.y;
      const t = clamp((sy - a.y) / (dy || 1), 0, 1);
      const d = hypot(sx - lerp(a.x, b.x, t), sy - (a.y + dy * t)) - r;
      if (d > 11) continue;
      const s = d + (e.isBuilding ? 30 : 0) + (e.isHero ? -14 : 0) + (e.team === state.team ? 14 : 0) + (e === state.hero ? 18 : 0) + (e.kind === K.RUNE ? 10 : 0);
      if (s < score) {
        score = s;
        best = e;
      }
    }
    return best;
  }

  // --- frame ------------------------------------------------------------------------------------------------------------

  /** @param {object} g the game: state, fx, input, settings */
  draw(g, dt) {
    if (this.lost) return;
    const { cam, sparks } = this;
    const { state, fx } = g;
    const now = performance.now() / 1000;
    this.now = now;
    this.dt = dt;
    this.g = g;
    const k = this.rate / 60;
    if (!g.sound.busy) this.adapt(g.fps / k, dt); // while sounds are being made, a slow picture proves nothing
    this.part = this.o.steady ? this.governor.next(dt * k) : 1;
    this.shakeAmount *= Math.exp(-7 * dt);
    const [cx, cy] = [cam.x, cam.y];
    if (g.settings.shake && this.shakeAmount > 0.3) {
      cam.x += sin(now * 71) * this.shakeAmount;
      cam.y += cos(now * 83) * this.shakeAmount;
    }
    this.settle(dt);
    this.updateScale();
    this.fog(state, dt);

    this.crowd.begin();
    sparks.begin();
    sparks.eye = this.eye;
    const zones = [];
    const buildings = [];
    const units = [];
    const alive = new Set();
    for (const e of state.ents.values()) {
      alive.add(e.id);
      if (e.kind === K.ZONE) zones.push(e);
      else if (e.isBuilding) {
        buildings.push(e);
        if (this.visible(e, 500)) this.building(e, state);
      } else if (e.kind === K.RUNE) {
        if (this.visible(e)) this.rune(e);
      } else {
        this.animate(e, dt);
        if (!this.visible(e, 260)) continue;
        units.push(e);
        this.unit(e, state, fx);
      }
    }
    for (const [id, f] of this.figures) if (!alive.has(id) && now - f.used > 1) this.figures.delete(id);
    this.drawRuins(buildings);
    this.towerRanges3(buildings, state);
    // places the trees must not cover
    this.seeN = 0;
    for (const u of units) if (u.isHero && this.seeN < 12) this.see.set([u.px, this.land.at(u.px, u.py) + 70, u.py, u.pid === state.you ? 150 : 105], this.seeN++ * 4);
    fx.show(this, zones, now, dt);
    this.markers3(g);
    this.showTargets(g.input.shapes());
    this.air(now, dt);
    this.lamps(now);
    this.render(now, state.team < 2);

    this.onTop(() => {
      for (const b of buildings) if (this.visible(b)) this.buildingBar(b, state);
      units.sort((a, b) => a.py - b.py || a.id - b.id);
      for (const u of units) if (!u.isHero) this.creepBar(u, state);
      for (const u of units) if (u.isHero && u.pid !== state.you) this.heroBar(u, state);
      for (const u of units) if (u.isHero && u.pid === state.you) this.heroBar(u, state);
      fx.write(this);
      this.pings(g);
    });
    cam.x = cx;
    cam.y = cy;
  }

  screenSpace(fn) { fn(); }

  /** The camera follows the height of the land slowly. */
  settle(dt) {
    const want = this.land.at(clamp(this.cam.x, 0, this.map.size), clamp(this.cam.y, 0, this.map.size));
    this.level3 += (max(want, WATER + 12) - this.level3) * (Math.abs(want - this.level3) > 200 ? 1 : 1 - Math.exp(-dt * 5));
  }

  /**
   * Too slow for this computer: draw less. If even the least does not help, something else holds the picture back
   * (a power saving mode, for example), so draw everything again and leave it at that.
   */
  adapt(fps, dt) {
    if (!this.auto || !fps || document.hidden) return;
    const next = ORDER[ORDER.indexOf(this.levelName) + 1];
    const { first } = this;
    if (next || !first) this.slow = fps < (next ? 38 : 24) ? this.slow + dt : max(0, this.slow - dt * 0.5);
    else this.slow += dt; // at the end of the list: look at the result after a while
    if (this.slow < 4) return;
    this.slow = 0;
    if (next) {
      this.setLevel(next);
      this.auto = true;
      this.first = first ?? { level: ORDER[ORDER.indexOf(next) - 1], fps };
    } else {
      this.auto = false;
      if (first && fps < first.fps * 1.2) this.setLevel(first.level);
      else if (fps < 24) this.onslow?.();
    }
  }

  /** Only the map, as a backdrop for the lobby. add: puts more into the picture */
  drawLandscape(now, night = 0.5 - 0.5 * cos(now * 0.02), add = () => {}) {
    if (this.lost) return;
    this.settle(0.016);
    this.updateScale();
    this.crowd.begin();
    this.sparks.begin();
    this.sparks.eye = this.eye;
    this.now = now;
    this.sites.forEach((b, i) => {
      if (b.x < this.view.x0 - 400 || b.x > this.view.x1 + 400 || b.y < this.view.y0 - 400 || b.y > this.view.y1 + 500) return;
      this.stand(`${b.team ? 'dusk' : 'dawn'}_${b.model}`, `m${i}`, b.x, b.y, b.team, now, { glow: 0.55 + this.night * 0.6, s: b.s });
    });
    add();
    this.seeN = 0;
    this.air(now, 0.016);
    this.lamps(now);
    this.night = night;
    this.render(now, false);
  }

  // --- who stands where ----------------------------------------------------------------------------------------------------

  figure(key, id) {
    let f = this.figures.get(key);
    if (f) f.used = this.now;
    if (!f || f.model.id !== id) {
      const model = this.models.get(id);
      if (!model) return null;
      f = new Figure(model);
      f.used = this.now;
      this.figures.set(key, f);
    }
    return f;
  }

  /** A building or anything else without legs. */
  stand(id, key, x, y, team, t, o = {}) {
    const f = this.figure(key, id);
    if (!f) return null;
    f.update({ t, atk: o.atk ?? null }, { x, y: this.land.at(x, y) + (o.up ?? 0), z: y, yaw: o.yaw ?? facing(x, y, team), tilt: o.tilt ?? 0, roll: o.roll ?? 0, scale: o.s ?? 1 });
    const { box } = f.model;
    const s = o.s ?? 1;
    const seen = !box || inside(this.planes, x, this.land.at(x, y) + ((box.low + box.high) / 2) * s, y, hypot(box.wide, (box.high - box.low) / 2) * s + 40, UP, 0);
    this.crowd.add(f, { group: seen ? G.building : G.unseen, team: TEAMS[team] ?? NEUTRAL_TEAM, ...o });
    return f;
  }

  building(b, state) {
    const side = b.team ? 'dusk' : 'dawn';
    const id = `${side}_${b.kind === K.TOWER ? b.type : b.kind === K.BARRACKS ? `barracks_${b.type}` : b.kind === K.ANCIENT ? 'ancient' : 'fountain'}`;
    let atk = null;
    if (b.atk) {
      const k = (state.rt - b.atk.t) / 900;
      if (k > 1.6) b.atk = null;
      else if (k < 1) atk = ['swing', k];
    }
    const rel = state.relation(b);
    const hover = b === this.g.input.hover;
    const hurt = b.kind === K.FOUNTAIN ? 0 : 1 - b.hp / b.maxHp;
    const f = this.stand(id, b.id, b.px, b.py, b.team, this.now + b.id, { atk, rim: [...REL[rel], hover ? 0.55 : 0], glow: (0.55 + this.night * 0.6) * (atk ? 1.8 : 1), s: b.kind === K.ANCIENT ? ANCIENT_SIZE : 1 });
    if (!f) return;
    b.modelTop = f.model.info.top * (b.kind === K.ANCIENT ? ANCIENT_SIZE : 1);
    const y = this.land.at(b.px, b.py);
    const { fx } = this.g;
    // smoke and fire from damaged buildings
    if (hurt > 0.4 && Math.random() < this.dt * 12 * hurt) fx.puff(b.px + (Math.random() - 0.5) * b.radius, b.py + (Math.random() - 0.5) * b.radius, y + b.modelTop * (0.4 + Math.random() * 0.4), { c: '#3a3634', r: 26, vh: 60, life: 1.8, a: 0.5 });
    if (hurt > 0.65 && Math.random() < this.dt * 22 * hurt) fx.flame(b.px + (Math.random() - 0.5) * b.radius * 1.1, b.py + (Math.random() - 0.5) * b.radius * 1.1, y + b.modelTop * (0.15 + Math.random() * 0.5), 16);
    fx.aroundBuilding(this, b, this.now);
    if (b.has(F.GLYPH)) {
      this.sparks.mark(D.circle, b.px, b.py, b.radius + 60, [0.35, 0.75, 1.3], 0.9, { x: 0.6, add: 0.9 });
      this.sparks.dot(b.px, y + b.modelTop * 0.45, b.py, b.modelTop * 0.62, [0.16, 0.42, 0.8], 0.34 + 0.1 * sin(this.now * 6), P.glow);
      this.sparks.lamp(b.px, b.py, 380, [0.3, 0.7, 1.4], 1);
    }
  }

  /** What is left of fallen buildings. */
  drawRuins(buildings) {
    if (this.known !== this.g.state) {
      this.known = this.g.state;
      this.gone = new Map();
    }
    const at = new Set(buildings.map((b) => `${b.x},${b.y}`));
    if (!buildings.length) return;
    this.sites.forEach((b, i) => {
      if (!b.ruin || at.has(`${b.x},${b.y}`) || b.x < this.view.x0 - 200 || b.x > this.view.x1 + 200 || b.y < this.view.y0 - 200 || b.y > this.view.y1 + 300) return;
      this.stand(b.team ? 'dusk_ruin' : 'dawn_ruin', `r${i}`, b.x, b.y, b.team, 0, { s: b.ruin, yaw: i * 1.7 });
      if (Math.random() < this.dt * 1.6) this.g.fx.puff(b.x + (Math.random() - 0.5) * 70, b.y + (Math.random() - 0.5) * 70, this.land.at(b.x, b.y) + 40, { c: '#4a4543', r: 24, vh: 46, life: 2.4, a: 0.32 });
    });
  }

  rune(e) {
    const id = `rune_${e.type}`;
    const y = this.land.at(e.px, e.py);
    const f = this.stand(this.models.get(id) ? id : 'rune_arcane', e.id, e.px, e.py, 2, this.now, { yaw: 0.6, group: G.unit, up: max(0, -20 - y), rim: [1, 1, 1, e === this.g.input.hover ? 0.5 : 0] });
    if (!f) return;
    e.modelTop = 76;
    const c = linear(RUNES[e.type]?.color ?? '#ffffff');
    this.sparks.lamp(e.px, e.py, 260, c, 1.5);
    this.sparks.mark(D.glow, e.px, e.py, 120, c, 0.5 + 0.15 * sin(this.now * 3), { add: 1 });
    if (Math.random() < this.dt * 9) this.g.fx.spark(e.px + (Math.random() - 0.5) * 60, e.py + (Math.random() - 0.5) * 60, y + 20, { c: RUNES[e.type]?.color ?? '#ffffff', r: 4, vh: 50, life: 1 });
  }

  unit(e, state, fx) {
    const { now } = this;
    const rel = state.relation(e);
    const hex = e.has(F.HEX);
    const id = hex ? 'toad' : artOf(MODEL_OF[e.kind]?.(e) ?? e.type); // a hero in the chosen look
    const f = this.figure(e.id, id);
    if (!f) return;
    const pose = this.pose(e, state.rt, 540);
    e.pace = this.pace(f.model, e.isHero);
    const s = { t: now + (e.id % 17), walk: e.walk * e.pace, move: e.moveBlend, atk: null, cast: null, hurt: null, stun: 0, turn: 0 };
    if (pose.windup !== null) s.atk = ['wind', pose.windup];
    else if (pose.swing !== null) s.atk = ['swing', pose.swing];
    if (e.atk !== e.lastAtk) {
      e.lastAtk = e.atk;
      if (e.atk) e.blow = (e.blow ?? -1) + 1;
    }
    s.blow = e.blow ?? 0;
    s.cast = this.spell(e, state.rt);
    const bursting = s.cast?.id === 'multishot' && !isClassic('sylara') && s.cast.after < GUNNER_SWEEP + 0.04;
    if (bursting) s.atk = null;
    if (e.hurt) {
      s.hurt = { ...e.hurt, age: now - e.hurt.t };
      if (s.hurt.age > 0.5) e.hurt = null;
    }
    e.stunned = lerp(e.stunned ?? 0, e.has(F.STUN) ? 1 : 0, min(1, this.dt * 9));
    s.stun = e.stunned;
    let turn = ((e.angle - (e.oldAngle ?? e.angle)) / max(this.dt, 0.001)) * 0.16;
    if (Math.abs(turn) > 4) turn = 0;
    e.oldAngle = e.angle;
    e.lean = lerp(e.lean ?? 0, clamp(turn, -1, 1), min(1, this.dt * 8));
    s.turn = -e.lean;

    const hero = e.isHero;
    let lift = e.kind === K.COURIER ? 40 : f.model.info.float ?? 0;
    let yaw = PI / 2 - (bursting && s.cast.k === 1 ? e.gunBurstAngle : e.angle);
    if (e.has(F.AIR)) {
      lift += 95 + sin(now * 6) * 10;
      yaw = now * 9;
      s.stun = 1;
    } else if (e.has(F.SPIN)) {
      yaw = -now * 24;
      s.atk = ['swing', 0.2];
    }
    e.lift = lerp(e.lift ?? lift, lift, min(1, this.dt * 10));
    const jump = hop(e, now);
    e.air = jump?.h ?? 0;
    if (jump && !jump.toss) s.leap = jump.k;
    let scale = hero ? HERO_SIZE : e.kind === K.BOSS ? 1.12 : e.kind === K.CREEP ? 1 + (max(1, e.level) - 1) * 0.12 : e.type === 'death_ward' ? 1.3 : 1.05;
    if (hex) scale = 1.15;
    else scale *= f.model.info.size ?? 1; // some are small
    const might = e.hasBuff('gods_might');
    e.might = lerp(e.might ?? 0, might ? 1 : 0, min(1, this.dt * 5));
    e.pep = lerp(e.pep ?? 0, e.hasBuff('pep_pie') ? 1 : 0, min(1, this.dt * 5));
    scale *= 1 + e.might * 0.22 + e.pep * 0.08;
    const ground = this.land.at(e.px, e.py);
    const y = (e.kind === K.COURIER || e.has(F.AIR) ? max(ground, WATER) : ground) + e.lift + e.air;
    f.update(s, { x: e.px, y, z: e.py, yaw, scale, floor: ground }, this.dt);
    e.modelTop = f.model.info.top * scale;
    e.fig = f;

    // how it looks: colours for states
    const invis = e.has(F.INVIS);
    let tint = NONE;
    let rim = [...REL[rel], 0];
    if (e.hasBuff('frostbite')) tint = [0.55, 0.9, 1.5, 0.55];
    else if (e.has(F.SLOW) && !hex) tint = [0.5, 0.75, 1.35, 0.22];
    for (const b of e.buffList) {
      const q = BUFF_LOOK[b.id];
      if (q?.tint) ({ tint } = q);
      if (q?.rim) rim = [...q.rim];
    }
    if (e === this.g.input.hover && e !== state.hero) rim[3] = 0.75;
    if (might) {
      rim = [2.2, 0.62, 0.12, 0.95 + 0.25 * sin(now * 7)];
      tint = [1.5, 0.75, 0.3, 0.1];
    } else if (e.has(F.IMMUNE)) rim = [1.5, 1.05, 0.35, 0.9 + 0.3 * sin(now * 8)];
    else if (e.has(F.INVULN) && !e.has(F.AIR) && e.kind !== K.WARD) rim = [1.3, 1.3, 1.5, 0.8];
    else if (e.has(F.DDAMAGE)) rim = [0.2, 0.55, 1.8, 0.8 + 0.2 * sin(now * 7)];
    else if (e.kind === K.CREEP && e.level > 1) rim = [...(e.team ? [1.4, 0.3, 0.08] : [1.3, 0.95, 0.3]), 0.35 * (e.level - 1)];
    if (e.illusion) tint = [0.2, 0.55, 1.6, 0.45];
    if (e.type === 'sentry') tint = [0.15, 0.6, 1.6, 0.45];
    e.flash = max(0, (e.flash ?? 0) - this.dt * 6);
    const flash = e.flash * (e.kind === K.BOSS ? 0.12 : 0.5); // five heroes at once would keep Roshan white all the time
    this.crowd.add(f, { group: hero ? G.hero : G.unit, team: TEAMS[e.team] ?? NEUTRAL_TEAM, alpha: e.fade * (invis ? 0.45 + sin(now * 3) * 0.06 : 1), tint, rim, flash, seed: (e.id % 97) / 97 });
    if (hero) this.sparks.mark(D.base, e.px, e.py, e.radius + 24, REL[rel], 0.85, { turn: e.angle, x: rel === 'self' ? 1 : 0, add: 0.75 });
    if (hero && f.model.info.light) this.sparks.lamp(e.px, e.py, 260, f.model.info.light.map((v) => (v / 255) ** 2.2), (0.55 + this.night * 0.7) * (1 + 0.08 * sin(now * 13)));
    fx.around(this, e, f, now);
  }

  /** Long legs take fewer steps, so that feet stay where they stand; very short ones slide a little rather than scurry. */
  pace(model, hero) {
    const step = stepOf(model);
    if (!step) return (STRIDE[model.info.rig] ?? 1) * (model.info.heavy ? 0.7 : 1);
    return clamp(1 / (step * (model.info.size ?? 1) * (hero ? HERO_SIZE * 0.042 : 0.05)), 0.55, 1.25);
  }

  /** The gesture for a spell: gather until it goes off, let go, come back. What takes no time to cast still needs a moment to be seen. */
  spell(e, rt) {
    const c = e.casting;
    if (c) e.lastCast = c.ab;
    const burstAge = (rt - e.gunBurst) / 1000;
    if (burstAge >= 0 && burstAge < AFTER && !e.has(F.STUN)) return { id: 'multishot', k: 1, after: burstAge };
    const lead = c ? max(QUICK, c.point) : QUICK;
    const t = c ? rt - c.t : QUICK;
    const rise = lead > c?.point ? 0.4 : undefined;
    if (e.has(F.CHANNEL)) return { id: e.lastCast, k: min(1, t / lead), after: 0, hold: true, rise };
    if (!c) return null;
    if (e.has(F.STUN) || (t > 100 && t < lead && e.moveBlend > 0.35 && c.point > 100)) { // interrupted
      e.casting = null;
      return null;
    }
    if (c.ab === 'multishot' && !isClassic('sylara')) return { id: c.ab, k: clamp(t / lead, 0, 0.999), after: 0, rise };
    const after = max(0, (t - lead) / 1000);
    return after < AFTER ? { id: c.ab, k: min(1, t / lead), after, rise } : null;
  }

  // --- things on the ground ------------------------------------------------------------------------------------------------------

  /** Show how far enemy towers reach when the hero comes close; red when they shoot at you. */
  towerRanges3(buildings, state) {
    const h = state.hero;
    if (!h) return;
    for (const b of buildings) {
      if (b.kind !== K.TOWER || b.team === state.team) continue;
      const d = hypot(b.px - h.px, b.py - h.py);
      if (d > TOWER_RANGE + 420) continue;
      const aimed = (b.atk?.target === h.id && state.rt - b.atk.t < 1300) || (b.has(F.GLYPH) && d < TOWER_RANGE + b.radius + h.radius);
      const near = clamp(1 - (d - TOWER_RANGE) / 420, 0.15, 1);
      this.sparks.mark(D.ring, b.px, b.py, TOWER_RANGE + b.radius * 0.4, aimed ? [1.6, 0.14, 0.06] : [1.1, 0.3, 0.16], aimed ? 0.75 + 0.25 * sin(this.now * 12) : 0.5 * near, { x: 60, y: aimed ? 5 : 3, z: aimed ? 0.07 : 0, add: 0.5 });
      if (aimed) this.sparks.mark(D.target, h.px, h.py, h.radius + 40, [1.6, 0.14, 0.06], 0.8, { add: 0.5 });
    }
  }

  markers3(g) {
    g.markers = g.markers.filter((m) => this.now - m.t < m.dur);
    for (const m of g.markers) {
      const k = max(0, this.now - m.t) / m.dur;
      const c = linear(m.color);
      if (m.kind === 'ping') {
        const q = (k * 3) % 1;
        this.sparks.mark(D.ring, m.x, m.y, 34 + q * 150, c, 1 - q, { y: 5, add: 0.8 });
        this.sparks.mark(D.target, m.x, m.y, 60, c, min(1, (1 - k) * 3), { add: 0.6 });
        const y = max(this.land.at(m.x, m.y), WATER);
        this.sparks.ribbon([[m.x, y, m.y], [m.x, y + 480, m.y]], 16, c, (u) => (1 - u) * 0.8 * min(1, (1 - k) * 3), 0);
        this.sparks.lamp(m.x, m.y, 300, c, 1 - k);
      } else this.sparks.mark(D.click, m.x, m.y, 46, c, 1 - k * k, { t: min(1, k * 2.2), turn: PI / 4, add: 0.5 });
    }
  }

  /** Circles, arrows and cones while the player aims (see Input.shapes). */
  showTargets(shapes) {
    const { sparks } = this;
    for (const s of shapes) {
      const c = linear(s.color).map((v) => v * 1.25 + 0.02);
      switch (s.kind) {
        case 'ring': sparks.mark(D.ring, s.x, s.y, s.r, c, 0.9, { x: Math.round((s.r * 2 * PI) / 40), y: 2.6, z: 0.035, add: 0.55 }); break;
        case 'area': sparks.mark(D.area, s.x, s.y, s.r, c, 0.95, { add: 0.5 }); break;
        case 'lock': sparks.mark(D.target, s.x, s.y, s.r * 1.25, c, 1, { add: 0.5 }); break;
        case 'portal': sparks.mark(D.circle, s.x, s.y, 110, c, 0.9, { x: 1, add: 0.8 }); break;
        case 'cone': sparks.mark(D.cone, s.x, s.y, s.r, c, 1, { turn: s.a, x: s.half, add: 0.45 }); break;
        case 'line': {
          const l = hypot(s.x2 - s.x, s.y2 - s.y);
          if (l > 90) sparks.mark(D.line, (s.x + s.x2) / 2, (s.y + s.y2) / 2, l / 2, c, s.opacity, { hy: 4, turn: atan2(s.y2 - s.y, s.x2 - s.x), x: s.dash ? 26 : 0, add: 0.5 });
          break;
        }
        default: { // arrow
          const half = s.r / 2 + 20;
          sparks.mark(D.arrow, s.x + cos(s.a) * half, s.y + sin(s.a) * half, half, c, 1, { hy: s.end + 34, turn: s.a, x: s.w, y: 62, z: s.end, add: 0.45 });
        }
      }
    }
  }

  pings(g) {
    for (const m of g.markers) {
      if (m.kind !== 'ping') continue;
      const p = this.toScreen(m.x, m.y, 150);
      this.label(m.name, p.x, p.y, 16, m.color);
    }
  }

  // --- light and air ------------------------------------------------------------------------------------------------------------------

  /** Lamps, camp fires, crystals; brighter at night. */
  lamps(now) {
    const { view, night, sparks } = this;
    const k = 0.18 + night * 1.2;
    for (const l of this.land.lights) {
      if (l.x < view.x0 - l.r || l.x > view.x1 + l.r || l.z < view.y0 - l.r || l.z > view.y1 + l.r) continue;
      const f = 1 - 0.18 * l.flicker * (0.5 + 0.5 * sin(now * 11 + l.x) * sin(now * 7.3 + l.z));
      sparks.lamp(l.x, l.z, l.r * (1 + night * 0.25), l.c, k * f * l.k);
      sparks.dot(l.x, l.y, l.z, 46 + night * 26, l.c, (0.07 + night * 0.32) * f, P.glow);
      if (l.fire && Math.random() < this.dt * 14) this.g?.fx?.flame(l.x + (Math.random() - 0.5) * 8, l.z + (Math.random() - 0.5) * 8, l.fire, 9);
    }
    for (const b of this.crowd.list) {
      const { light } = b.model.info;
      if (!light || !(b.group & (G.building | G.unseen))) continue;
      const [x, , z] = b.fig.solver.t;
      sparks.lamp(x, z, b.model.info.top * 1.05 + 120, light.map((v) => (v / 255) ** 2.2), (0.5 + night * 0.9) * b.glow);
    }
  }

  /** Pollen by day, fireflies at night, ash on the side of Dusk. */
  air(now, dt) {
    const { view, night } = this;
    const [w, d] = [view.x1 - view.x0, view.y1 - view.y0];
    for (const q of this.dust) {
      q.a += dt * (0.4 + q.s);
      // positions repeat with the view, so that they stay put while the camera moves
      const x = view.x0 + mod(q.x * w + now * (14 + q.s * 16) + sin(q.a) * 24 - view.x0, w);
      const z = view.y0 + mod(q.z * d + now * 9 + cos(q.a * 0.8) * 24 - view.y0, d);
      const dawn = this.land.isDawn(x, z);
      const y = this.land.at(x, z) + 30 + q.y * 210 + sin(q.a * 1.3) * 16;
      if (!dawn) this.sparks.dot(x, y, z, 2.6 + q.s * 2.6, q.s > 0.55 ? [1.7, 0.42, 0.1] : [0.2, 0.17, 0.2], q.s > 0.55 ? 0.5 + 0.5 * sin(q.a * 3) : 0.55, P.flake, { add: q.s > 0.55 ? 1 : 0 });
      else if (night > 0.4) this.sparks.dot(x, y * 0.5 + 20, z, 9, [0.75, 1.3, 0.25], max(0, sin(q.a * 2.1)) * night, P.glow);
      else if (q.s > 0.45) this.sparks.dot(x, y, z, 1.2 + q.s * 1.1, [1, 0.95, 0.7], 0.34 * (1 - night), P.flake);
    }
  }

  fog(state, dt) {
    const { fogNow, fogBytes } = this;
    const target = state.fogTarget;
    if (this.fogDone !== target || this.fogSeen !== state.fogVersion) { // otherwise nothing has changed
      const k = 1 - Math.exp(-dt * 7);
      let moving = false;
      for (let i = 0; i < fogNow.length; i++) {
        const want = target[i] ? 0 : 1;
        const v = fogNow[i];
        if (v !== want) {
          moving = true;
          fogNow[i] = Math.abs(want - v) < 0.01 ? want : v + (want - v) * k;
        }
        fogBytes[i] = fogNow[i] * 255;
      }
      this.glx.update(this.fogTex, fogBytes);
      this.fogDone = moving ? null : target;
      this.fogSeen = state.fogVersion;
    }
    this.night = lerp(this.night, state.global?.day === 0 ? 1 : 0, min(1, dt * 0.5));
  }

  // --- passes ---------------------------------------------------------------------------------------------------------------------------

  /** Everything has been collected: draw it. */
  render(now, fog, o = {}) {
    const { glx, land, crowd, sparks, progs, view } = this;
    const { gl } = glx;
    const mid = [(view.x0 + view.x1) / 2, this.level3, (view.y0 + view.y1) / 2];
    const r = min(3200, max(...this.corners.map(([x, z]) => hypot(x - mid[0], z - mid[2])))) + 120;
    const area = { x0: view.x0 - 260, x1: view.x1 + 260, z0: view.y0 - 260, z1: view.y1 + 420 };
    const side = max(view.x1 - view.x0, view.y1 - view.y0) + 500;
    const rect = [mid[0] - side / 2, mid[2] - side / 2, 1 / side, 1 / side];
    const n = this.night;
    const sun = Frame.sun(n, o.look);
    this.frame.set({
      vp: this.vp, eye: this.eye, time: now, night: n, shadow: Frame.shadow(sun, mid, r, this.o.shadow, 5200), texel: 1 / this.o.shadow, fog, lightRect: rect, detail: 1,
      scale: this.scale, size: this.map.size, look: o.look,
    });
    if (!o.bare) land.scatter.look(area, this.planes, sun, { eye: this.eye, at: this.see, n: this.seeN });
    if (!o.bare) this.findHidden();
    crowd.end();
    sparks.upload();
    if (!o.bare) land.prepare(this.reach);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    glx.cull(true);
    gl.disable(gl.BLEND);
    // shadows
    glx.to(this.shadow);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.6, 3);
    if (!o.bare) land.scatter.drawShadows(progs.solidDepth, this.o.shade);
    crowd.draw(progs.figDepth, 15, null, o.bare ? '' : 'rough');
    sparks.drawThings(progs.solidDepth);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    sparks.drawLight(rect, fog ? this.fogTex : this.black);

    // the scene
    const { post } = this;
    const part = o.bare || o.whole ? 1 : this.part;
    const size = [Math.round(post.w * part), Math.round(post.h * part)];
    glx.to(post.scene, ...size);
    gl.clearColor(...(o.back ?? [0.02, 0.03, 0.04]), 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    glx.cull(true);
    glx.bind(0, this.shadow.depth);
    glx.bind(1, sparks.light.second);
    glx.bind(2, sparks.light.color);
    land.bind();
    const common = { uShadow: 0, uSlant: 1, uLight: 2 };
    const less = this.o.lean && !o.bare ? 'lean' : '';
    if (!o.bare) {
      glx.use(progs.solid, common);
      glx.use(progs.plant, common);
      glx.use(progs.tree, { ...common, uSee: this.see, uSeeN: this.seeN });
      crowd.draw(progs.unit, G.building, common, less);
      land.scatter.draw(progs, this.o.leaves, !this.o.lean);
      land.drawGround(area);
      // figures hidden by the scenery, then the figures themselves
      gl.depthFunc(gl.GREATER);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      crowd.draw(progs.ghost, G.hidden, null, 'rough');
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    crowd.draw(o.bare ? progs.fig : progs.unit, o.bare ? 7 : G.unit | G.hero, common, less);
    glx.use(progs.solid, common);
    sparks.drawThings(progs.solid);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    glx.cull(false);
    if (!o.bare) {
      land.drawWater(area);
      sparks.drawMarks();
    }
    sparks.drawAir();
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    const larger = this.stage.width / size[0]; // enlarging makes it soft
    post.finish({ size, exposure: 0.62 + n * 0.1, saturation: 1.04 - n * 0.06, vignette: 0.5, sharp: clamp((larger - 1) * 2, 0, 0.4), ...o.post });
  }

  /** A picture of the land from above for the corner map: smoothed, so that it stays calm, with clear roads and river. */
  /** Which heroes are, at least in part, behind trees, rocks or buildings? Only they need to shine through. */
  findHidden() {
    const { crowd: { list }, land: { scatter }, eye } = this;
    const ball = ({ fig: { solver: { t, sc } }, model: { height } }) => [t[0], t[1] + height * sc[0] * 0.5, t[2], height * sc[0] * 0.5];
    const houses = list.filter((e) => e.group === G.building).map(ball);
    for (const e of list) {
      if (e.group !== G.hero) continue;
      const place = { eye, at: ball(e), n: 1 };
      if (scatter.covers(place) || houses.some((b) => hides(place, ...b))) e.group |= G.hidden;
    }
  }

  paintMinimap(final) {
    const size = 1024;
    const { glx, map: { size: W, river, geo } } = this;
    const { gl } = glx;
    this.post.resize(size, size, { samples: 4, bloom: false });
    this.crowd.begin();
    this.sparks.begin();
    this.sparks.eye = [W / 2, 6000, W / 2];
    this.eye = [W / 2, 6000, W / 2 + 1];
    this.vp = mul(ortho(-W / 2, W / 2, -W / 2, W / 2, 10, 9000), lookAt([W / 2, 6000, W / 2], [W / 2, 0, W / 2], [0, 0, -1]));
    this.planes = sides(this.vp);
    this.corners = [[0, 0], [W, 0], [W, W], [0, W]];
    this.view = { x0: 0, x1: W, y0: 0, y1: W };
    this.reach = { x0: 0, x1: W, z0: 0, z1: W, size: [size, size], fine: size / W };
    this.seeN = 0;
    this.scale = 0.05;
    const out = glx.target(glx.texture(size, size));
    this.render(0, false, { whole: true, post: { sharp: 0, out, exposure: 0.74, vignette: 0, saturation: 1.25 } });
    let cv = this.read(out, size, size);
    glx.free(out, out.color);
    this.ivp = null;
    const scaled = (from, n) => {
      const to = Object.assign(document.createElement('canvas'), { width: n, height: n });
      const c = to.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(from, 0, 0, n, n);
      return to;
    };
    for (const n of [512, 256, 160, final]) cv = scaled(cv, n);
    const c = cv.getContext('2d');
    c.scale(final / W, final / W);
    c.lineCap = c.lineJoin = 'round';
    const line = (points, width, style) => {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.lineWidth = width;
      c.strokeStyle = style;
      c.stroke();
    };
    for (const [w, a] of [[560, 0.16], [440, 0.2]]) line(river, w, `rgba(70, 160, 215, ${a})`);
    for (const { pts: p } of Object.values(geo)) {
      line(p, 330, 'rgba(20, 14, 8, 0.22)');
      line(p, 210, 'rgba(255, 232, 186, 0.34)');
    }
    return cv;
  }

  read(target, w, h) {
    const { gl } = this.glx;
    const px = new Uint8Array(w * h * 4);
    this.glx.to(target);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const c = cv.getContext('2d');
    const im = c.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    c.putImageData(im, 0, 0);
    return cv;
  }

  // --- studio: figures up close, for portraits and the lobby ---------------------------------------------------------------------------

  /**
   * Draw a few figures alone in front of a coloured wall and copy the picture to a 2D canvas.
   * @param {{ at: number[], dist: number, pitch?: number, yaw?: number, fov?: number, color: string, now?: number, room?: number, add: () => void }} o
   *   at: what the camera looks at, yaw: where it stands (0 = in front of somebody who faces +z)
   */
  studio(canvas, { at, dist, pitch = 0.1, yaw = 0.5, fov = 0.36, color, now = 1.4, room = 100, add, copy }) {
    const w = min(canvas.width, this.stage.width);
    const h = min(canvas.height, this.stage.height);
    const keep = [this.vp, this.ivp, this.planes, this.eye, this.view, this.corners, this.level3, this.night, this.dist];
    const { post, sparks } = this;
    this.mini ??= new Post(this.glx);
    if (this.mini.w !== w || this.mini.h !== h || !this.mini.scene) this.mini.resize(w, h, { samples: 4, bloom: this.o.bloom });
    this.post = this.mini;
    this.night = 0;
    this.level3 = at[1];
    this.crowd.begin();
    sparks.begin();
    this.aim(at, dist, pitch, yaw, fov, w / h);
    sparks.eye = this.eye;
    this.view = { x0: at[0] - room, x1: at[0] + room, y0: at[2] - room, y1: at[2] + room };
    this.corners = [[this.view.x0, this.view.y0], [this.view.x1, this.view.y1]];
    add();
    const wall = linear(color);
    sparks.dot(...at.map((v, i) => v - (this.eye[i] - v) * 0.5), dist * tan(fov / 2) * 1.75, wall, 0.8, P.glow, { add: 0.4 });
    // the light stands where the photographer wants it
    const [c, s] = [cos(yaw - 0.5), sin(yaw - 0.5)];
    const sun = norm3([0.75 * c + 0.85 * s, 0.62, 0.85 * c - 0.75 * s]);
    this.render(now, false, {
      bare: true, back: wall.map((v) => v * 0.07 + 0.006), look: { sun, col: [2.7, 2.45, 2.1], sky: [0.62, 0.72, 0.95], earth: [0.3, 0.26, 0.24] },
      post: { sharp: 0, view: [0, 0, w, h], vignette: 0.7, exposure: 0.74, out: copy?.target(w, h) },
    });
    if (copy) copy.ask();
    else canvas.getContext('2d').drawImage(this.stage, 0, this.stage.height - h, w, h, 0, 0, canvas.width, canvas.height);
    [this.vp, this.ivp, this.planes, this.eye, this.view, this.corners, this.level3, this.night, this.dist] = keep;
    this.post = post;
  }

  /** Head and shoulders of a figure, seen from half left. */
  face(canvas, fig, id, { yaw = 0, now = 1.4, scale = 1, glow = 1, copy } = {}) {
    const head = fig.joint('head') ?? fig.joint('root');
    const [c, s] = [cos(yaw), sin(yaw)];
    const { above = 0 } = fig.model.info; // room for what he wears on his head
    const at = [head[0] + s * 3, head[1] + (8 + above) * scale, head[2] + c * 3];
    this.studio(canvas, { at, dist: (235 + above * 4) * scale, pitch: 0.1, yaw: yaw + 0.5, color: HERO_COLOR[id] ?? '#5a6a80', now, copy, add: () => this.crowd.add(fig, { group: G.hero, team: TEAMS[0], glow }) });
  }

  /** Portraits of all heroes: Map of id to canvas. */
  portraits(heroes, size = 256) {
    const list = new Map();
    for (const id of Object.keys(heroes).flatMap((h) => (LOOKS[h] ? [h, `${h}_classic`] : [h]))) {
      const m = this.models.get(id);
      if (!m) continue;
      const fig = new Figure(m);
      fig.update({ t: 1.4, move: 0 }, { x: 0, y: 0, z: 0, yaw: 0, scale: 1 }, 0);
      const cv = Object.assign(document.createElement('canvas'), { width: size, height: size });
      this.face(cv, fig, id);
      list.set(id, cv);
    }
    return list;
  }

  /** The moving portrait of your hero: does whatever the hero does. */
  livePortrait(canvas, e, now) {
    if (this.lost || !e.fig || !this.vp) return;
    this.copy ??= new Copy(this.glx);
    if (!this.copy.fetch(canvas)) return; // the last one is not ready yet
    this.face(canvas, e.fig, e.fig.model.id, { copy: this.copy, yaw: PI / 2 - e.angle, now, scale: e.modelTop / e.fig.model.info.top });
  }

  /** A hero on a pedestal: breathes, and now and then strikes or casts. */
  showcase(canvas, h, now, dt) {
    const art = artOf(h.id);
    const m = this.models.get(art);
    if (this.lost || !m) return;
    const { top, show = 0.1, float: up = 0 } = m.info; // show: which side it turns towards you, wide: how much room it needs to the side
    if (this.star?.id !== art) {
      const fig = new Figure(m);
      fig.update({ t: now }, { x: 0, y: up, z: 0, yaw: show - 0.2, scale: 1 }, 0);
      const wide = m.info.wide ?? max(...[fig.joint('handL'), fig.joint('handR'), fig.tip()].map((p) => abs(p?.[0] ?? 0)));
      this.star = { id: art, fig, t0: now - 0.4, wide };
    }
    const { fig, t0, wide } = this.star;
    const round = Math.floor((now - t0) / 11);
    const t = (now - t0) % 11;
    const s = { t: now, move: 0, atk: null, cast: null, blow: 0 };
    // two blows in a row, later two spells
    const n = t < 1.9 ? 0 : 1;
    const b = t - 0.6 - n * 1.3;
    if (b > 0 && b < 0.45) s.atk = ['wind', b / 0.45];
    else if (b >= 0.45 && b < 1) s.atk = ['swing', (b - 0.45) / 0.55];
    s.blow = round * 2 + n;
    const magic = h.abilities.filter((a) => GESTURE[a]);
    const c = t < 7 ? t - 4.6 : t - 7.4;
    if (magic.length && c > 0 && c < 0.5 + AFTER) s.cast = { id: magic[(round * 2 + (t < 7 ? 0 : 1)) % magic.length], k: min(1, c / 0.5), after: max(0, c - 0.5) };
    fig.update(s, { x: 0, y: up, z: 0, yaw: show + sin(now * 0.4) * (show > 0.5 ? 0.4 : 0.55), scale: 1 }, dt);
    // a long weapon should be seen as well, but not at the price of a small hero
    const near = top * 0.62 / tan(0.17) + 60;
    const dist = clamp(wide * 1.12 * canvas.height / canvas.width / tan(0.17), near, near * 1.25);
    this.studio(canvas, {
      at: [0, top * 0.44, 0], dist, pitch: 0.2, yaw: 0.2, fov: 0.34, color: HERO_COLOR[art], now, room: 130,
      add: () => {
        this.sparks.thing('pedestal', [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], [1, 1, 1], 1.1);
        this.crowd.add(fig, { group: G.hero, team: TEAMS[0] });
      },
    });
  }
}

const NONE = [0, 0, 0, 0];
const UP = [0, 1, 0];
const mod = (a, b) => ((a % b) + b) % b;
const norm3 = (a) => { const l = hypot(...a); return a.map((v) => v / l); };
/** Doors look towards the middle of the map. */
const facing = (x, y, team) => (team === 0 ? 0.35 : team === 1 ? 0.35 : 0);
const STRIDE = { wagon: 1.33, beast: 0.9, toad: 0.8 };
const QUICK = 140; // ms, the shortest gesture
const MODEL_OF = {
  [K.CREEP]: (e) => `${e.team ? 'dusk' : 'dawn'}_${e.type}`, [K.BOSS]: () => 'behemoth', [K.COURIER]: () => 'courier', [K.WARD]: (e) => (e.type === 'mine' || e.type === 'death_ward' ? e.type : 'ward'), [K.SUMMON]: () => 'totem',
};
