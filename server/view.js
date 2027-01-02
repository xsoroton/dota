// What one team (or a spectator) can see, delta-compressed.
//
// Each tick a View compares every visible entity with what it sent last and emits only the changed
// fields. Units hidden by the fog of war are never sent, so there is nothing for a map hack to find.
import { F, K, LONG_AGO } from '../shared/constants.js';
import { publicItem } from './sim/ability.js';
import { netWorth } from './sim/economy.js';

export const SPECTATOR = 2;

/**
 * What a team knows about the fixed places of the map, for the marks on the minimap: a camp or rune spot is empty
 * only if the team has seen it so, and what could have come back since is forgotten again.
 */
class Spots {
  constructor(w) {
    this.camps = w.map.camps.map(() => 0); // 1: seen empty
    this.runes = [...w.map.runes.power, ...w.map.runes.bounty].map(() => 0); // 1: seen empty
    this.at = { neutral: w.nextNeutral, power: w.nextPower, bounty: w.nextBounty };
    this.kills = w.bossKills;
    this.lair = -1; // the pit the team has seen Roshan in, -1 if it does not know of him
  }

  look(w, view) {
    const { power, bounty } = w.map.runes;
    if (w.nextNeutral !== this.at.neutral) this.camps.fill(0);
    if (w.nextPower !== this.at.power) this.runes.fill(0, 0, power.length);
    if (w.nextBounty !== this.at.bounty) this.runes.fill(0, power.length);
    this.at = { neutral: w.nextNeutral, power: w.nextPower, bounty: w.nextBounty };
    w.camps.forEach((c, i) => {
      if (view.pointVisible(c.x, c.y)) this.camps[i] = c.units.some((u) => !u.dead) ? 0 : 1;
    });
    [...power, ...bounty].forEach(([x, y], i) => {
      if (view.pointVisible(x, y)) this.runes[i] = w.runes.some((r) => r.x === x && r.y === y) ? 0 : 1;
    });
    this.boss(w, view);
    return { camps: this.camps.join(''), runes: this.runes.join(''), roshan: this.lair };
  }

  boss(w, view) {
    if (w.bossKills !== this.kills) { // everybody hears of his death
      this.kills = w.bossKills;
      this.lair = -1;
    }
    const b = w.boss;
    if (b && !b.dead && view.canSee(b)) this.lair = w.map.pits.findIndex((p) => p.x === b.camp.x && p.y === b.camp.y);
  }
}

/** Buffs that only exist for the engine and should not show up as icons. */
const HIDDEN_BUFFS = new Set(['totem', 'ward', 'mine', 'illusion']);

function packBuffs(u) {
  if (u.buffs.length === 0) return '';
  let s = '';
  for (const b of u.buffs) {
    if (HIDDEN_BUFFS.has(b.id)) continue;
    // auras are refreshed constantly; do not send a timer for them
    const end = b.dur < 1.3 && b.props ? 0 : b.until === Infinity ? 0 : Math.round(b.until * 10);
    s += `${s ? '|' : ''}${b.id}~${end}~${b.count ?? b.stacks}${b.debuff ? '~1' : ''}`;
  }
  return s;
}

function items(u) {
  if (u.illusion) return u.shows;
  return u.isHero ? u.player.items.map((i) => publicItem(i, u)).join() : '';
}

function unitState(u) {
  let flags = u.states;
  if (u.moving) flags |= F.MOVING;
  if (u.cast) flags |= F.CASTING;
  if (u.channel) flags |= F.CHANNEL;
  if (u.isBuilding && (u.locked || u.backdoor)) flags |= u.locked ? F.INVULN : F.BACKDOOR;
  return [
    Math.round(u.x), Math.round(u.y), Math.round(((u.facing / (Math.PI * 2)) * 256 + 512) % 256) & 255,
    Math.ceil(u.hp), u.maxHp, Math.floor(u.mana), u.maxMana, u.level, flags, packBuffs(u),
    items(u),
  ];
}

const zoneState = (z) => [Math.round(z.x), Math.round(z.y), 0, 0, 0, 0, 0, 0, 0, '', ''];

export class View {
  constructor(world, team) {
    this.w = world;
    this.team = team;
    this.known = new Map(); // entity id -> { head, vals }
    this.vision = '';
    this.global = '';
    this.spots = new Spots(world);
  }

  canSee(e) {
    if (this.team === SPECTATOR) return true;
    return this.w.vision.canSee(this.team, e);
  }

  pointVisible(x, y) {
    return this.team === SPECTATOR || this.w.vision.tileVisible(this.team, x, y);
  }

  head(e) {
    const pid = e.isHero || e.kind === K.COURIER ? e.player.id : -1;
    if (e.kind === K.ZONE) {
      return [e.id, e.kind, e.type, e.team, pid, Math.round(e.radius), '', Math.round(e.x2), Math.round(e.y2), Math.round(e.until * 10), e.src?.id ?? 0];
    }
    if (e.kind === K.RUNE) return [e.id, e.kind, e.type, 2, pid, 20, ''];
    // an illusion is a hero to everyone; only its own team (and spectators) hear the truth, in the last field
    if (e.illusion) return [e.id, K.HERO, e.type, e.team, e.owner.player.id, e.radius, e.name, '', this.team === 1 - e.team ? 0 : 1];
    return [e.id, e.kind, e.type, e.team, pid, e.radius, e.name, e.lane ?? '', e.tier ?? 0];
  }

  /** Build this tick's delta as a JSON fragment (without surrounding braces). */
  delta(events) {
    const { w, known } = this;
    const fresh = [];
    const updates = [];
    const seen = new Set();
    const visit = (e, vals) => {
      seen.add(e.id);
      const k = known.get(e.id);
      if (!k) {
        const head = this.head(e);
        known.set(e.id, { head, vals });
        fresh.push([head, vals]);
        return;
      }
      let mask = 0;
      const out = [e.id, 0];
      const old = k.vals;
      for (let i = 0; i < vals.length; i++) {
        if (vals[i] !== old[i]) {
          mask |= 1 << i;
          out.push(vals[i]);
        }
      }
      if (mask) {
        out[1] = mask;
        updates.push(out);
        k.vals = vals;
      }
    };
    for (const u of w.units) if (!u.dead && this.canSee(u)) visit(u, unitState(u));
    for (const b of w.buildings) if (!b.dead) visit(b, unitState(b));
    for (const r of w.runes) if (this.pointVisible(r.x, r.y)) visit(r, zoneState(r));
    for (const z of w.zones) {
      if (z.team === this.team || this.pointVisible(z.x, z.y) || (z.x2 && this.pointVisible(z.x2, z.y2))) visit(z, zoneState(z));
    }
    const gone = [];
    if (seen.size !== known.size) {
      for (const id of known.keys()) {
        if (!seen.has(id)) {
          known.delete(id);
          gone.push(id);
        }
      }
    }
    const ev = [];
    for (const e of events) {
      if (e.to !== undefined) continue;
      if (e.all || e.team === this.team || (e.team !== undefined && this.team === SPECTATOR)) ev.push(e.d);
      else if (e.team === undefined && (this.pointVisible(e.x, e.y) || (e.x2 !== undefined && this.pointVisible(e.x2, e.y2)))) ev.push(e.d);
    }
    let s = `"t":"s","T":${Math.round(w.time * 1000)}`;
    if (fresh.length) s += `,"n":${JSON.stringify(fresh)}`;
    if (updates.length) s += `,"u":${JSON.stringify(updates)}`;
    if (gone.length) s += `,"r":${JSON.stringify(gone)}`;
    if (ev.length) s += `,"e":${JSON.stringify(ev)}`;
    if (w.tick % 6 === 0) {
      const v = this.packVision();
      if (v !== this.vision) {
        this.vision = v;
        s += `,"v":"${v}"`;
      }
    }
    if (w.tick % 10 === 0) {
      const g = JSON.stringify(this.globals());
      if (g !== this.global) {
        this.global = g;
        s += `,"g":${g}`;
      }
    }
    return s;
  }

  /** Everything a client needs when it joins (or re-joins) in the middle of a match. */
  full() {
    const { w } = this;
    if (!this.vision) this.vision = this.packVision();
    if (!this.global) this.global = JSON.stringify(this.globals());
    return `"T":${Math.round(w.time * 1000)},"n":${JSON.stringify([...this.known.values()].map((k) => [k.head, k.vals]))},"v":"${this.vision}","g":${this.global}`;
  }

  packVision() {
    if (this.team === SPECTATOR) return '*';
    const grid = this.w.vision.grid[this.team];
    const bytes = new Uint8Array(Math.ceil(grid.length / 8));
    for (let k = 0, i = 0; k < bytes.length; k++, i += 8) {
      bytes[k] = grid[i] | (grid[i + 1] << 1) | (grid[i + 2] << 2) | (grid[i + 3] << 3) | (grid[i + 4] << 4) | (grid[i + 5] << 5) | (grid[i + 6] << 6) | (grid[i + 7] << 7);
    }
    return btoa(String.fromCharCode(...bytes));
  }

  /** Scoreboard and team-wide state. */
  globals() {
    const { w, team } = this;
    const at = (t) => Math.round(t * 10) / 10;
    return {
      score: w.score,
      spots: this.spots.look(w, this),
      day: w.isDay ? 1 : 0,
      glyph: team === SPECTATOR ? LONG_AGO : at(w.glyphAt[team]),
      cmd: team === SPECTATOR ? 0 : w.minds[team]?.orders() ?? 0,
      players: w.players.map((p) => {
        const h = p.hero;
        const s = p.stats;
        const ally = team === SPECTATOR || p.team === team;
        return [
          h.level, s.kills, s.deaths, s.assists, s.lastHits, s.denies, h.dead ? at(h.reviveAt || h.respawnAt) : 0,
          ally ? netWorth(p) : -1, ally ? Math.ceil((h.hp / h.maxHp) * 100) : -1, ally && h.maxMana ? Math.ceil((h.mana / h.maxMana) * 100) : -1,
          ally && h.abilities[3].level ? at(h.abilities[3].cdEnd) : null, p.brain ? 1 : 0,
        ];
      }),
    };
  }
}

/** Private state of one player (gold, cooldowns, inventory...). Returns only what changed. */
export class PrivateView {
  constructor(player) {
    this.p = player;
    this.last = {};
  }

  reset() { this.last = {}; }

  state(w) {
    const { p } = this;
    const h = p.hero;
    const t10 = (t) => Math.round(t * 10) / 10;
    const ab = (a) => {
      const out = [a.level, a.cdEnd > w.time ? t10(a.cdEnd) : LONG_AGO, t10(a.cdTotal), a.on ? 1 : 0, a.stacks ?? 0];
      if (a.maxCharges) out.push(a.charges, a.chargeEnd > w.time ? t10(a.chargeEnd) : LONG_AGO, t10(a.chargeTotal));
      return out;
    };
    const it = (i) => (i ? [i.id, i.charges, i.cdEnd > w.time ? t10(i.cdEnd) : LONG_AGO, t10(i.cdTotal), i.reserved ? 1 : 0, w.time - i.boughtAt < 10 ? 1 : 0, i.look(h) ?? 0] : 0);
    return {
      gold: p.gold,
      xp: Math.floor(h.xp),
      pts: h.points,
      ab: h.abilities.map(ab),
      attr: h.attrLevel,
      tp: ab(h.tp),
      inv: p.items.map(it),
      stash: p.stash.map(it),
      st: [Math.floor(h.str), Math.floor(h.agi), Math.floor(h.int), Math.round(h.dmgMin), Math.round(h.dmgMax), Math.round(h.bonusDmg), t10(h.armor), Math.round(h.mr * 100), Math.round(h.as), Math.round(h.ms), t10(h.hpRegen), t10(h.mpRegen), Math.round(h.range), t10(h.atkInterval), Math.round(h.evasion * 100), h.castRangeBonus, h.cdr, h.spellAmp, h.ultCdr],
      dead: h.dead ? t10(h.reviveAt || h.respawnAt) : 0,
      bb: [Math.round(100 + netWorth(p) * 0.07), t10(p.buybackAt)],
      cour: p.courier ? 1 : p.courierAt > w.time ? -t10(p.courierAt) : 0,
      opt: [h.autoAttack ? 1 : 0, p.autoBuy ? 1 : 0, p.autoSkill ? 1 : 0, p.autoCourier ? 1 : 0],
    };
  }

  delta(w) {
    const now = this.state(w);
    const out = {};
    let any = false;
    for (const k in now) {
      const s = JSON.stringify(now[k]);
      if (s !== this.last[k]) {
        this.last[k] = s;
        out[k] = now[k];
        any = true;
      }
    }
    return any ? JSON.stringify(out) : null;
  }
}
