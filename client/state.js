// The client's picture of the match, rebuilt from server snapshots.
//
// Rendering runs a little behind the server and interpolates between snapshots, so movement is smooth
// regardless of frame rate. How far behind adapts to the network: as little as the connection allows.
// Visual events wait until the rendered time has caught up with them.
import { F, K, UNIT_FIELDS } from '/shared/constants.js';
import { mapOf } from '/shared/map.js';
import { angleDiff, clamp } from '/shared/util.js';

const MIN_DELAY = 45; // milliseconds; snapshots arrive every 33
const MAX_DELAY = 150;
const HISTORY = 10;
const TAU = Math.PI * 2;

export class Entity {
  constructor(head, vals, T) {
    [this.id, this.kind, this.type, this.team, this.pid, this.radius, this.name] = head;
    if (this.kind === K.ZONE) {
      this.x2 = head[7];
      this.y2 = head[8];
      this.until = head[9] / 10;
      this.src = head[10];
      this.born = T;
    } else {
      this.lane = head[7];
      this.tier = head[8];
      this.illusion = this.kind === K.HERO && this.tier === 1; // the server only tells us about those of our own team
      this.owner = this.pid;
      if (this.illusion) this.pid = -1; // so nothing takes it for the player's real hero
    }
    UNIT_FIELDS.forEach((f, i) => { this[f] = vals[i]; });
    this.px = this.x; // position as of the latest snapshot
    this.py = this.y;
    this.pf = (this.facing / 256) * TAU;
    this.angle = this.pf;
    this.hist = [T, this.x, this.y, this.pf];
    this.shownHp = this.hp;
    this.walk = 0;
    this.atk = null; // { t, point, interval, target }
    this.casting = null; // { t, dur, ab }
    this.fade = 0;
    this.buffList = [];
    this.parseBuffs();
  }

  get isBuilding() { return this.kind >= K.TOWER && this.kind <= K.FOUNTAIN; }
  get isHero() { return this.kind === K.HERO; }
  has(flag) { return (this.flags & flag) !== 0; }

  parseBuffs() {
    this.buffList = this.buffs ? this.buffs.split('|').map((s) => {
      const [id, end, stacks, bad] = s.split('~');
      return { id, end: Number(end) / 10, stacks: Number(stacks), debuff: bad === '1' };
    }) : [];
  }

  hasBuff(id) { return this.buffs !== '' && this.buffList.some((b) => b.id === id); }

  update(u, T, prevT) {
    const mask = u[1];
    let i = 2;
    for (let f = 0; f < UNIT_FIELDS.length; f++) if (mask & (1 << f)) this[UNIT_FIELDS[f]] = u[i++];
    if (mask & 7) {
      const f = (this.facing / 256) * TAU;
      const h = this.hist;
      const n = h.length;
      // it stood still until the previous snapshot; do not smear the start of the movement
      if (h[n - 4] < prevT - 1) h.push(prevT, h[n - 3], h[n - 2], h[n - 1]);
      h.push(T, this.x, this.y, f);
      if (h.length > HISTORY * 4) h.splice(0, h.length - HISTORY * 4);
    }
    if (mask & (1 << 9)) this.parseBuffs();
  }

  /** Set px/py/angle for the rendered moment. */
  interpolate(rt) {
    const h = this.hist;
    let i = h.length - 4;
    while (i > 0 && h[i] > rt) i -= 4;
    if (i === h.length - 4 || h[i] > rt) {
      this.px = h[i + 1];
      this.py = h[i + 2];
      this.angle = h[i + 3];
      return;
    }
    const k = clamp((rt - h[i]) / (h[i + 4] - h[i]), 0, 1);
    const dx = h[i + 5] - h[i + 1];
    const dy = h[i + 6] - h[i + 2];
    if (dx * dx + dy * dy > 180 * 180) {
      // teleported: jump instead of sliding
      const o = k < 0.5 ? i : i + 4;
      this.px = h[o + 1];
      this.py = h[o + 2];
      this.angle = h[o + 3];
      return;
    }
    this.px = h[i + 1] + dx * k;
    this.py = h[i + 2] + dy * k;
    this.angle = h[i + 3] + angleDiff(h[i + 3], h[i + 7]) * k;
  }
}

export class GameState {
  constructor(start) {
    this.you = start.you;
    this.team = start.team; // 2 = spectator
    this.players = start.players;
    this.map = mapOf(start.map);
    this.ents = new Map();
    this.me = {};
    this.queue = []; // [time, events]
    this.instant = []; // private events, shown immediately
    this.left = new Map(); // units removed in this frame: the news of their death still needs them
    this.global = null;
    this.T = start.T;
    this.prevT = start.T;
    this.offset = start.T - performance.now();
    this.delay = 70;
    this.rt = start.T - this.delay;
    this.fogTarget = new Uint8Array(this.map.side ** 2).fill(1);
    this.fogVersion = 0;
    this.apply(start);
  }

  apply(m) {
    const now = performance.now();
    this.prevT = this.T;
    this.T = m.T;
    // estimate the server clock: follow slowly, jump when far off
    const off = m.T - now;
    if (Math.abs(off - this.offset) > 250) this.offset = off;
    else this.offset += (off - this.offset) * (off > this.offset ? 0.2 : 0.02);
    if (m.n) {
      for (const [head, vals] of m.n) {
        const old = this.ents.get(head[0]);
        const e = new Entity(head, vals, m.T);
        if (old) e.shownHp = old.shownHp;
        e.goneAt = 0;
        this.ents.set(e.id, e);
      }
    }
    if (m.u) for (const u of m.u) this.ents.get(u[0])?.update(u, m.T, this.prevT);
    if (m.r) {
      for (const id of m.r) {
        const e = this.ents.get(id);
        if (e) e.goneAt = m.T;
      }
    }
    if (m.e) this.queue.push([m.T, m.e]);
    if (m.p) this.instant.push(...m.p);
    if (m.m) Object.assign(this.me, m.m);
    if (m.g) this.global = m.g;
    if (m.v) this.setFog(m.v);
  }

  setFog(v) {
    this.fogVersion++;
    if (v === '*') {
      this.fogTarget.fill(1);
      return;
    }
    const bin = atob(v);
    for (let i = 0; i < this.fogTarget.length; i++) this.fogTarget[i] = (bin.charCodeAt(i >> 3) >> (i & 7)) & 1;
  }

  /** Advance the rendered time; returns the visual events that are due. */
  advance() {
    const want = performance.now() + this.offset - this.delay;
    // ran out of snapshots: keep a bigger reserve from now on (a gap this long means the game is paused)
    const short = want - this.T;
    if (short > 1 && short < 250) this.delay = Math.min(MAX_DELAY, this.delay + 5);
    else this.delay = Math.max(MIN_DELAY, this.delay - 0.02);
    // never run past the newest snapshot (e.g. while paused) and never go backwards
    this.rt = Math.max(this.rt, Math.min(want, this.T));
    if (want < this.rt - 1000) this.rt = want;
    const due = [];
    this.left.clear();
    while (this.queue.length && this.queue[0][0] <= this.rt + 1) due.push(...this.queue.shift()[1]);
    for (const e of this.ents.values()) {
      if (e.goneAt && e.goneAt <= this.rt) {
        this.ents.delete(e.id);
        this.left.set(e.id, e);
        continue;
      }
      if (e.kind !== K.ZONE && e.kind !== K.RUNE && !e.isBuilding) e.interpolate(this.rt);
    }
    return due;
  }

  /** Game time in seconds at the rendered moment. */
  get time() { return this.rt / 1000; }

  /** This player's hero entity (undefined while dead or spectating). */
  get hero() {
    if (this.you < 0) return undefined;
    if (this.heroRef && this.ents.get(this.heroRef.id) === this.heroRef) return this.heroRef;
    this.heroRef = undefined;
    for (const e of this.ents.values()) if (e.kind === K.HERO && e.pid === this.you) this.heroRef = e;
    return this.heroRef;
  }

  heroOf(pid) {
    for (const e of this.ents.values()) if (e.kind === K.HERO && e.pid === pid) return e;
    return undefined;
  }

  isEnemy(e) { return this.team === 2 ? false : e.team !== this.team; }
  /** Relation for colouring: 'self' | 'ally' | 'enemy' | 'neutral'. */
  relation(e) {
    if (e.pid === this.you && this.you >= 0) return 'self';
    if (e.team === 2) return 'neutral';
    if (this.team === 2) return e.team === 0 ? 'ally' : 'enemy';
    return e.team === this.team ? 'ally' : 'enemy';
  }
}

export { F, K };
