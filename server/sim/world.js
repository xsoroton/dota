// The authoritative game simulation. Knows nothing about networking: feed it orders, call step(),
// read units and events back out.
import {
  BOUNTY_RUNE_INTERVAL, DAY_LENGTH, DT, F, GLYPH_COOLDOWN, GLYPH_DURATION, INVENTORY_SLOTS, K, LONG_AGO, NEUTRAL_INTERVAL,
  POWER_RUNE_INTERVAL, PREGAME_TIME, SPEEDS, START_GOLD, WAVE_INTERVAL, speedRules,
} from '../../shared/constants.js';
import { RUNES } from '../../shared/buffs.js';
import { HEROES, HERO_BASE } from '../../shared/heroes.js';
import { mapOf } from '../../shared/map.js';
import { mulberry32 } from '../../shared/util.js';
import { Ability, Portal } from './ability.js';
import { elbowRoom, isSolid } from './avoid.js';
import { addBuff, removeBuff, updateBuffs } from './buffs.js';
import { blinkTo, giveMana, heal, updateProjectiles } from './combat.js';
import {
  initCamps, noteAggression, spawnBoss, spawnBuildings, spawnNeutrals, spawnWave, updateCreep, updateLocks, updateNeutral, updateTower, wakeCamp,
} from './creeps.js';
import { addGold, economyTick, onKill, respawn, updateCourier } from './economy.js';
import { spawnIllusions } from './illusions.js';
import { ITEMFX } from './itemfx.js';
import { Nav } from './nav.js';
import { steer, updateOrders } from './orders.js';
import { SKILLS } from './skills.js';
import { Unit } from './unit.js';
import { Vision } from './vision.js';

const PASSIVE_GOLD = 1.7; // per second, before goldMul

export const POWER_RUNES = ['haste', 'dd', 'regen', 'invis', 'arcane', 'illusion', 'shield'];
const WATER_UNTIL = 300; // the first runes in the river, at 2:00 and 4:00, are water
const WATER = { heal: 130, mana: 80 };
const SHIELD = { part: 0.5, dur: 75 };
const ILLUSIONS = { count: 2, duration: 75, damage: 35 };
const RUNE_BUFFS = {
  haste: { id: 'rune_haste', dur: 22, states: F.HASTE },
  dd: { id: 'rune_dd', dur: 40, states: F.DDAMAGE, props: { dmgPct: 100 } },
  regen: { id: 'rune_regen', dur: 25, props: { hpRegenPct: 5, mpRegenPct: 5 } },
  invis: { id: 'rune_invis', dur: 40, states: F.INVIS | F.PHASED, breaks: true },
  arcane: { id: 'rune_arcane', dur: 45, props: { cdr: 30, spellAmp: 12 } },
};

const emptyStats = () => ({
  kills: 0, deaths: 0, assists: 0, lastHits: 0, denies: 0, goldEarned: START_GOLD, xpEarned: 0,
  heroDamage: 0, damageTaken: 0, buildingDamage: 0, healing: 0, towers: 0, wards: 0,
});

/** Town Portal: channel, then appear next to an allied building; with Boots of Travel also next to a creep or hero. */
const TOWN_PORTAL = {
  cast(w, u, ab, o) {
    let best = null;
    let bestD = Infinity;
    const consider = (t) => {
      const d = Math.hypot(t.x - o.x, t.y - o.y);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    };
    for (const b of w.buildings) if (!b.dead && b.team === u.team) consider(b);
    if (u.travel) for (const c of w.units) if (!c.dead && c.team === u.team && c.kind === K.CREEP) consider(c);
    if (u.travel > 1) for (const h of w.heroes) if (!h.dead && h.team === u.team && h !== u) consider(h);
    const a = Math.atan2(o.y - best.y, o.x - best.x);
    const reach = Math.min(bestD, 420);
    const gap = Math.max(reach, best.radius + 50);
    const spot = () => w.nav.nearestFree(best.x + Math.cos(a) * gap, best.y + Math.sin(a) * gap);
    let [x, y] = spot();
    // once the ally has died the portal stays where it is, even if they buy back at once
    let lost = false;
    const deaths = best.player?.stats.deaths;
    const dur = ab.def.channel;
    const from = w.addZone({ type: 'tp', x: u.x, y: u.y, radius: 90, team: u.team, src: u, dur });
    const to = w.addZone({ type: 'tp', x, y, radius: 90, team: u.team, src: u, dur, reveal: false });
    return {
      dur, every: 0.1,
      onTick() {
        if (best.dead || best.player?.stats.deaths !== deaths) lost = true;
        if (!best.isHero || lost) return;
        [x, y] = spot();
        Object.assign(to, { x, y });
      },
      onEnd(done) {
        from.until = 0;
        to.until = 0;
        if (done) {
          blinkTo(w, u, x, y);
          w.fx('blinkin', u.x, u.y, { c: '#80d0ff' });
        } else ab.cdEnd = Math.min(ab.cdEnd, w.time + 12); // interrupted portals recover quickly
      },
    };
  },
};

export class World {
  /**
   * @param {{seed?: number, map?: string, settings?: object, players: {id:number,name:string,team:number,hero:string}[]}} o
   */
  constructor(o) {
    this.rng = mulberry32(o.seed ?? Math.floor(Math.random() * 2 ** 31));
    this.map = mapOf(o.map);
    this.settings = { ...speedRules(SPEEDS.quick, this.map.id), passiveGold: PASSIVE_GOLD, ...o.settings };
    this.nextId = 1;
    this.tick = 0;
    this.time = -PREGAME_TIME;
    this.isDay = true;
    this.over = null;
    this.score = [0, 0];
    this.firstBlood = false;

    this.units = []; // everything mobile plus wards; heroes stay in here while dead
    this.buildings = [];
    this.heroes = [];
    this.byId = new Map();
    this.projectiles = [];
    this.zones = [];
    this.timers = [];
    this.reveals = [];
    this.hazards = []; // areas about to be hit, used by bots to dodge
    this.runes = [];
    this.events = [];

    this.nav = new Nav(this.map);
    this.vision = new Vision(this.map);
    this.ancients = [null, null];
    this.fountains = [null, null];
    const lanes = () => Object.fromEntries(this.map.lanes.map((lane) => [lane, { melee: false, ranged: false }]));
    this.superCreeps = [lanes(), lanes()];
    this.megaCreeps = [false, false];
    this.glyphAt = [LONG_AGO, LONG_AGO];
    this.locksDirty = false;
    this.minds = [null, null]; // bot team strategies, see bots.js

    this.wave = 0;
    this.nextWave = 0;
    this.siege = 0; // minutes since buildings began to crumble
    this.nextNeutral = 30;
    this.nextPower = 0;
    this.nextBounty = 0;
    this.boss = null;
    this.bossKills = 0;
    this.bossAt = 60;
    this.bossSide = this.rng() < 0.5 ? 0 : 1;

    spawnBuildings(this);
    initCamps(this);
    this.players = o.players.map((p) => this.createPlayer(p));
    this.vision.update(this);
  }

  createPlayer(p) {
    const player = {
      id: p.id, name: p.name, team: p.team, heroId: p.hero, hero: null, brain: null,
      gold: START_GOLD, goldFrac: 0, income: 1, items: Array(INVENTORY_SLOTS).fill(null), stash: [], itemsRev: 0,
      streak: 0, multi: 0, lastKill: -99, buybackAt: LONG_AGO, courier: null, courierAt: LONG_AGO, autoCourier: true,
      stats: emptyStats(),
    };
    const d = HEROES[p.hero];
    const [sx, sy] = this.map.spawns[p.team];
    const n = this.heroes.filter((h) => h.team === p.team).length;
    const a = (n / 5) * Math.PI * 2;
    const [x, y] = this.nav.nearestFree(sx + Math.cos(a) * 130, sy + Math.sin(a) * 130);
    const h = new Unit(this, {
      kind: K.HERO, type: p.hero, name: d.name, team: p.team, x, y, radius: 26, facing: p.team === 0 ? -Math.PI / 4 : (Math.PI * 3) / 4,
      attr: { primary: d.attr, str: d.str, agi: d.agi, int: d.int },
      base: {
        ...HERO_BASE, hpRegen: d.regen ?? 0.25, armor: d.armor, dmg: d.dmg, ms: d.ms, range: d.range, bat: d.bat, atkPoint: d.atkPoint, as: d.as ?? 100,
        proj: d.proj ?? null, projSpeed: d.projSpeed ?? 0, turn: 13,
      },
    });
    h.player = player;
    h.abilities = d.abilities.map((id) => new Ability(id));
    h.tp = new Portal();
    h.points = 1;
    h.xp = 0;
    h.damagers = new Map();
    h.autoAttack = true;
    h.respawnAt = 0;
    h.reviveAt = 0;
    h.idleSince = 0;
    player.hero = h;
    this.heroes.push(h);
    this.addUnit(h);
    return player;
  }

  // --- registry ---------------------------------------------------------------------------------

  addUnit(u) {
    (u.isBuilding ? this.buildings : this.units).push(u);
    this.byId.set(u.id, u);
    if (!u.isBuilding && !u.flying) [u.x, u.y] = this.nav.nearestFree(u.x, u.y);
    return u;
  }

  addZone(z) {
    const zone = {
      kind: K.ZONE, id: this.nextId++, x2: 0, y2: 0, every: 0, reveal: false, hostile: false, ...z,
      until: this.time + z.dur, next: this.time + 0.01,
    };
    this.zones.push(zone);
    return zone;
  }

  after(delay, fn) { this.timers.push({ t: this.time + delay, fn }); }
  /** An area about to be hit: a circle, or a line that ends at x2, y2. */
  hazard(team, x, y, r, dur, { x2 = x, y2 = y } = {}) { this.hazards.push({ team, x, y, x2, y2, r, until: this.time + dur }); }
  implOf(ab) { return ab.id === 'tp' ? TOWN_PORTAL : ab.isItem ? ITEMFX[ab.id] : SKILLS[ab.id]; }
  addBuff(t, def, src) { return addBuff(this, t, def, src); }
  steer(u, x, y, stop, dt) { return steer(this, u, x, y, stop, dt); }
  noteAggression(by, victim) { noteAggression(this, by, victim); }

  provokeCamp(n, by) {
    if (by && by.team < 2) wakeCamp(this, n, by);
  }

  // --- queries ------------------------------------------------------------------------------------

  /** Hostile units (never buildings, wards or couriers) in a circle. heroes: only heroes and their illusions. */
  enemiesIn(u, x, y, r, { heroes = false } = {}) {
    const out = [];
    for (const e of this.units) {
      if ((heroes && !e.heroic) || e.dead || e.team === u.team || e.kind === K.WARD || e.kind === K.COURIER || (e.states & F.INVULN)) continue;
      const rr = r + e.radius * 0.5;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= rr * rr) out.push(e);
    }
    return out;
  }

  alliesIn(u, x, y, r, { heroes = false } = {}) {
    const out = [];
    for (const e of heroes ? this.heroes : this.units) {
      if (e.dead || e.team !== u.team || e.kind === K.WARD || e.kind === K.COURIER) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= r * r) out.push(e);
    }
    return out;
  }

  // --- events for clients ----------------------------------------------------------------------------

  /** Event tied to one or two places; only teams that can see one of them receive it. */
  ev(d, x, y, x2, y2) { this.events.push({ d, x, y, x2, y2 }); }
  evAll(d) { this.events.push({ d, all: true }); }
  evTeam(team, d) { this.events.push({ d, team }); }
  evTo(p, d) { this.events.push({ d, to: p.id }); }
  fx(name, x, y, params) { this.ev(['fx', name, Math.round(x), Math.round(y), params ?? 0], x, y); }

  // --- modifiers --------------------------------------------------------------------------------------

  /** Recompute the permanent modifiers a hero gets from abilities and items. */
  rebuildMods(h) {
    h.modsDirty = false;
    h.mods.length = 0;
    for (const ab of h.abilities) {
      if (ab.level > 0) {
        const m = SKILLS[ab.id].passive?.(this, h, ab);
        if (m) h.mods.push(m);
      }
    }
    const seen = new Set();
    for (const it of h.player.items) {
      if (!it) continue;
      const { def } = it;
      if (def.props) h.mods.push({ props: def.props });
      if (def.props?.chosen) h.mods.push({ props: { [it.chosen(h)]: def.props.chosen } });
      if (seen.has(it.id)) continue; // unique effects do not stack
      seen.add(it.id);
      if (def.crit) h.mods.push({ crit: def.crit });
      const m = ITEMFX[it.id]?.passive?.(this, h, it);
      if (m) h.mods.push(m);
      for (const [i, a] of (def.auras ?? (def.aura ? [def.aura] : [])).entries()) h.mods.push({ aura: { id: i ? `${it.id}:${i}` : it.id, ...a } });
    }
    h.dirty = true;
  }

  applyAuras() {
    for (const h of this.heroes) {
      if (h.dead) continue;
      for (const m of h.mods) {
        const a = m.aura;
        if (!a) continue;
        const enemy = a.team === 'enemy';
        const def = (a.def ??= { id: a.id, dur: 0.95, props: a.props, debuff: enemy, dispel: false, aura: true });
        const list = enemy ? this.enemiesIn(h, h.x, h.y, a.radius) : this.alliesIn(h, h.x, h.y, a.radius);
        for (const t of list) addBuff(this, t, def, h);
        if (a.buildings) {
          for (const b of this.buildings) if (!b.dead && (b.team !== h.team) === enemy && Math.hypot(b.x - h.x, b.y - h.y) <= a.radius) addBuff(this, b, def, h);
        }
      }
    }
  }

  itemUsed(u, it) {
    const p = u.player;
    for (const o of p.items) if (o && (o.id === it.id || (it.def.shared && o.def.shared === it.def.shared))) Object.assign(o, { cdEnd: it.cdEnd, cdTotal: it.cdTotal });
    if (it.def.charges) {
      it.charges--;
      if (it.charges <= 0) p.items[p.items.indexOf(it)] = null;
    }
    p.itemsRev++;
    this.ev(['iu', u.id, it.id], u.x, u.y);
  }

  /** Magic Sticks charge up when enemies cast spells nearby. */
  chargeSticks(caster) {
    for (const h of this.heroes) {
      if (h.team === caster.team || h.dead || Math.hypot(h.x - caster.x, h.y - caster.y) > 1200) continue;
      if (!this.vision.canSee(h.team, caster)) continue;
      for (const it of h.player.items) {
        if (it?.def.stick && it.charges < it.def.stick) {
          it.charges++;
          h.player.itemsRev++;
          break;
        }
      }
    }
  }

  // --- death --------------------------------------------------------------------------------------------

  /** Seconds until a dying hero gets up again right where it falls; 0 if it does not. */
  secondLife(t) {
    for (const ab of t.abilities) {
      const sec = ab.level > 0 ? SKILLS[ab.id].secondLife?.(this, t, ab) : 0;
      if (sec) return [sec, false];
    }
    return t.buffs.some((b) => b.aegis) ? [3, true] : [0, false];
  }

  kill(t, src) {
    if (t.dead) return;
    const [again, aegis] = t.isHero ? this.secondLife(t) : [0, false];
    const kept = again && !aegis ? t.buffs.filter((b) => b.aegis) : [];
    t.dead = true;
    t.hp = 0;
    t.interrupt();
    t.motion = null;
    t.omni = false;
    t.moving = false;
    t.order = null;
    t.queue.length = 0;
    const { buffs } = t;
    t.buffs = kept;
    for (const b of buffs) b.onEnd?.(this, t, b, false);
    if (t.isHero) {
      for (const ab of t.abilities) if (ab.def.target === 'toggle') ab.on = false;
      t.modsDirty = true;
    }
    t.recalc();
    if (t.illusion) { // it bursts like a bubble: no corpse, no news, no reward
      this.fx('blinkout', t.x, t.y, { c: '#8ad0ff' });
      return;
    }
    this.ev(['x', t.id, src ? src.id : 0], t.x, t.y);
    if (again) {
      t.reviveAt = this.time + again;
      if (aegis) this.fx('aegis', t.x, t.y, { d: again });
      return;
    }
    if (!src && (t.kind === K.WARD || t.kind === K.SUMMON)) return; // expired
    onKill(this, t, src);
  }

  finish(winner) {
    if (this.over) return;
    this.over = { winner, time: this.time };
    this.evAll(['over', winner]);
  }

  // --- team actions ---------------------------------------------------------------------------------------

  /** Fortify: buildings cannot be hurt, and towers shoot at everybody in reach (see updateTower). Losing a tower makes it ready again. */
  glyph(team) {
    if (this.time < this.glyphAt[team] || this.over) return false;
    this.glyphAt[team] = this.time + GLYPH_COOLDOWN;
    for (const b of this.buildings) {
      if (b.team !== team || b.dead) continue;
      addBuff(this, b, { id: 'glyph', dur: GLYPH_DURATION, states: F.INVULN | F.GLYPH }, null);
      if (b.kind === K.TOWER) b.nextAttack = this.time; // the first volley leaves at once
    }
    this.evAll(['glyph', team]);
    return true;
  }

  // --- runes --------------------------------------------------------------------------------------------------

  spawnRunes() {
    const { power } = this.map.runes;
    if (this.time >= this.nextPower) {
      this.nextPower += POWER_RUNE_INTERVAL;
      if (this.time > 60) {
        this.runes = this.runes.filter((r) => r.type === 'bounty');
        if (this.time < WATER_UNTIL) {
          for (const pos of power) this.addRune('water', pos);
          this.spawnBounty();
          return;
        }
        const i = this.rng() < 0.5 ? 0 : 1;
        this.addRune(POWER_RUNES[Math.floor(this.rng() * POWER_RUNES.length)], power[i]);
        if (this.time > 600) this.addRune(POWER_RUNES[Math.floor(this.rng() * POWER_RUNES.length)], power[1 - i]);
      }
    }
    this.spawnBounty();
  }

  spawnBounty() {
    if (this.time >= this.nextBounty) {
      this.nextBounty += BOUNTY_RUNE_INTERVAL;
      this.runes = this.runes.filter((r) => r.type !== 'bounty');
      for (const pos of this.map.runes.bounty) this.addRune('bounty', pos);
    }
  }

  addRune(type, [x, y]) {
    this.runes.push({ kind: K.RUNE, id: this.nextId++, type, x, y });
  }

  pickRunes() {
    if (this.runes.length === 0) return;
    for (const r of this.runes.slice()) {
      for (const h of this.heroes) {
        if (h.dead || h.omni || Math.hypot(h.x - r.x, h.y - r.y) > 105) continue;
        this.runes.splice(this.runes.indexOf(r), 1);
        this.ev(['rune', h.id, r.type], h.x, h.y);
        const bottle = h.player.items.find((it) => it?.def.flask && !it.rune);
        if (bottle) {
          bottle.rune = r.type;
          bottle.runeEnd = this.time + bottle.val('store');
          bottle.charges = Math.max(bottle.charges, r.type === 'bounty' || r.type === 'water' ? 2 : bottle.def.flask);
          h.player.itemsRev++;
        } else this.applyRune(h, r.type);
        if (r.type !== 'bounty') {
          this.evTeam(h.team, ['msg', `${h.name} picked up a ${RUNES[r.type].name} rune`, h.player.id]);
        }
        break;
      }
    }
  }

  applyRune(h, type) {
    if (type === 'bounty') {
      const g = 34 + Math.max(0, this.time / 60) * 3;
      for (const p of this.players) if (p.team === h.team) addGold(this, p, p === h.player ? g * 1.5 : g, 4);
    } else if (type === 'water') {
      heal(this, h, h, WATER.heal);
      giveMana(h, WATER.mana);
    } else if (type === 'shield') {
      const shield = Math.round(h.maxHp * SHIELD.part);
      const b = addBuff(this, h, { id: 'rune_shield', dur: SHIELD.dur, shield }, h);
      if (b) b.shieldMax = shield;
    } else if (type === 'illusion') spawnIllusions(this, h, { ...ILLUSIONS, taken: h.melee ? 200 : 300 });
    else addBuff(this, h, RUNE_BUFFS[type], h);
  }

  /** Let the rune out of a Bottle. */
  releaseRune(h, it) {
    const { rune } = it;
    it.rune = null;
    h.player.itemsRev++;
    this.ev(['rune', h.id, rune], h.x, h.y);
    this.applyRune(h, rune);
  }

  /** Runes do not stay in a Bottle for ever. */
  checkBottles() {
    for (const h of this.heroes) if (!h.dead) for (const it of h.player.items) if (it?.rune && this.time >= it.runeEnd) this.releaseRune(h, it);
  }

  // --- main loop ------------------------------------------------------------------------------------------------

  /** Advance the simulation by one tick. */
  step() {
    const dt = DT;
    this.tick++;
    this.time += dt;
    if (this.over) {
      updateProjectiles(this, dt);
      return;
    }
    const { time, tick } = this;
    this.isDay = Math.floor(Math.max(0, time) / DAY_LENGTH) % 2 === 0;

    if (time > this.settings.siegeAt) {
      if (!this.siege) this.evAll(['siege']);
      this.siege = (time - this.settings.siegeAt) / 60;
    }
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.t <= time);
      if (due.length) {
        this.timers = this.timers.filter((t) => t.t > time);
        for (const t of due) t.fn();
      }
    }
    if (time >= this.nextWave) {
      this.nextWave += WAVE_INTERVAL;
      spawnWave(this);
    }
    if (time >= this.nextNeutral) {
      this.nextNeutral += NEUTRAL_INTERVAL;
      spawnNeutrals(this);
    }
    if (!this.boss && time >= this.bossAt) spawnBoss(this);
    for (const h of this.heroes) for (const ab of h.abilities) if (ab.def.charges) ab.refill(this, h);
    this.spawnRunes();
    if (tick % 4 === 0) {
      this.pickRunes();
      this.checkBottles();
    }
    if (tick % 30 === 0) economyTick(this);
    if (this.hazards.length) this.hazards = this.hazards.filter((h) => h.until > time);

    for (const m of this.minds) m?.update();
    for (const p of this.players) p.brain?.update();

    for (const h of this.heroes) {
      if (!h.dead) continue;
      if (h.reviveAt) {
        if (time >= h.reviveAt) {
          h.reviveAt = 0;
          respawn(this, h, h.x, h.y);
        }
      } else if (time >= h.respawnAt) respawn(this, h);
    }

    // status effects, regeneration, stats
    const units = this.units.slice();
    for (const u of units) {
      if (u.dead) continue;
      this.refresh(u, dt);
    }
    for (const b of this.buildings) if (!b.dead) this.refresh(b, dt);
    if (tick % 8 === 0) {
      for (const h of this.heroes) {
        if (h.dead) continue;
        for (const ab of h.abilities) if (ab.level > 0) SKILLS[ab.id].periodic?.(this, h, ab);
        for (const it of h.player.items) if (it) ITEMFX[it.id]?.periodic?.(this, h, it);
        const regen = h.buff('rune_regen');
        if (regen && h.hp >= h.maxHp && h.mana >= h.maxMana) removeBuff(this, h, regen);
      }
    }
    if (tick % 15 === 0) this.applyAuras();

    // behaviour
    for (const u of units) {
      if (u.dead) continue;
      switch (u.kind) {
        case K.HERO: updateOrders(this, u, dt); break;
        case K.CREEP: updateCreep(this, u, dt); break;
        case K.NEUTRAL:
        case K.BOSS: updateNeutral(this, u, dt); break;
        case K.COURIER: updateCourier(this, u, dt); break;
        default: u.ai?.(dt);
      }
    }
    for (const b of this.buildings) {
      if (b.dead) continue;
      if (b.kind === K.TOWER || b.kind === K.FOUNTAIN) updateTower(this, b, dt);
      else if (tick % 10 === b.id % 10) this.checkBackdoor(b);
    }
    this.separate();
    updateProjectiles(this, dt);
    this.updateZones();
    if (this.locksDirty) {
      this.locksDirty = false;
      updateLocks(this);
    }
    if (tick % 6 === 0) {
      this.reveals = this.reveals.filter((r) => r.until > time);
      this.vision.update(this);
    }
    if (this.units.some((u) => u.dead && !u.isHero)) {
      this.units = this.units.filter((u) => {
        if (!u.dead || u.isHero) return true;
        this.byId.delete(u.id);
        return false;
      });
    }
  }

  refresh(u, dt) {
    if (u.buffs.length) updateBuffs(this, u);
    if (u.dead) return;
    if (u.modsDirty) this.rebuildMods(u);
    if (u.dirty) u.recalc();
    if (u.hp < u.maxHp && u.hpRegen) u.hp = Math.min(u.maxHp, u.hp + u.hpRegen * dt);
    if (u.mana < u.maxMana && u.mpRegen) u.mana = Math.min(u.maxMana, u.mana + u.mpRegen * dt);
  }

  checkBackdoor(b) {
    let near = false;
    for (const e of this.units) {
      if (e.kind === K.CREEP && !e.dead && e.team !== b.team && Math.hypot(e.x - b.x, e.y - b.y) < 950) {
        near = true;
        break;
      }
    }
    if (near) b.lastCreepNear = this.time;
    b.backdoor = this.time - b.lastCreepNear > 10;
  }

  updateZones() {
    if (this.zones.length === 0) return;
    const { time } = this;
    for (const z of this.zones) {
      if (z.every && z.onTick && time >= z.next && time < z.until) {
        z.next += z.every;
        z.onTick(z);
      }
      if (time >= z.until) {
        z.done = true;
        z.onEnd?.(z);
      }
    }
    if (this.zones.some((z) => z.done)) this.zones = this.zones.filter((z) => !z.done);
  }

  /** Keep ground units from overlapping; movers slide around whoever is standing still. */
  separate() {
    const list = [];
    for (const u of this.units) {
      if (isSolid(u)) list.push(u);
    }
    list.sort((a, b) => a.x - b.x);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.x - a.x > 95) break;
        const min = elbowRoom(a, b);
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        if (Math.abs(dy) >= min || Math.abs(dx) >= min) continue;
        let d = Math.hypot(dx, dy);
        if (d >= min) continue;
        if (d < 0.5) {
          const r = this.rng() * Math.PI * 2;
          dx = Math.cos(r);
          dy = Math.sin(r);
          d = 1;
        }
        const nx = dx / d;
        const ny = dy / d;
        const over = min - d;
        const wa = a.moving ? (b.moving ? 0.5 : 1) : b.moving ? 0 : 0.25;
        const wb = b.moving ? (a.moving ? 0.5 : 1) : a.moving ? 0 : 0.25;
        if (wa) this.nudge(a, -nx, -ny, over * wa);
        if (wb) this.nudge(b, nx, ny, over * wb);
      }
    }
  }

  nudge(u, nx, ny, amount) {
    let px = nx * amount;
    let py = ny * amount;
    if (u.moving) {
      // slide sideways when walking straight into someone, on the side where u already is
      const mx = Math.cos(u.facing);
      const my = Math.sin(u.facing);
      if (mx * nx + my * ny < -0.5) {
        const side = mx * -ny + my * nx < 0 ? -1 : 1;
        px += -ny * side * amount * 0.8;
        py += nx * side * amount * 0.8;
      }
    }
    // next to a wall, move along it
    for (const [x, y] of [[px, py], [px, 0], [0, py]]) {
      if (this.nav.blockedAt(u.x + x, u.y + y)) continue;
      u.x += x;
      u.y += y;
      break;
    }
  }
}
