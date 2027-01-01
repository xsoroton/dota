// Computer players.
//
// TeamMind looks at the whole map a few times per second and picks a common goal (farm the lanes,
// group up and push, kill the boss), sends some of the team to defend what is under attack, and
// listens to the players of the team (commands.js).
// Every BotBrain then decides what its own hero does: go home, run away, fight, or work towards
// its task - and issues normal player orders.
//
// Both stick to what they decided: it takes less to go on with something than to begin it, and enemies
// who vanished in the fog a moment ago still count. Otherwise bots would change their mind all the time.
import { F, K, LONG_AGO, UPHILL_MISS } from '../../shared/constants.js';
import { HEROES } from '../../shared/heroes.js';
import { ITEMS, missingFor } from '../../shared/items.js';
import { clamp, segDist } from '../../shared/util.js';
import { CAST_ORDER, ITEM_AI, SKILL_AI, firstInLine, trapSpot } from './botskills.js';
import { armorMul, canAttack, uphill } from './combat.js';
import { inForce, review } from './commands.js';
import { buy, buyback, buybackCost, levelAbility, nearShop, sell } from './economy.js';
import { canCastNow, giveOrder, validTarget } from './orders.js';

export const DIFFICULTY = {
  easy: { think: 0.45, cast: 0.35, aim: 0.55, lastHit: 0.6, courage: 0.8, dodge: 0, kite: false },
  normal: { think: 0.32, cast: 0.6, aim: 0.7, lastHit: 0.72, courage: 0.95, dodge: 0.2, kite: true },
  hard: { think: 0.17, cast: 1, aim: 1, lastHit: 1, courage: 1.05, dodge: 0.6, kite: true },
  /** Plays like "hard" but earns more gold and experience than everybody else. */
  brutal: { think: 0.17, cast: 1, aim: 1, lastHit: 1, courage: 1.05, dodge: 0.6, kite: true, income: 1.3 },
};

/** Who goes to the middle: the first of these that a team has. */
const MID_HEROES = [
  'ignia', 'straw', 'boltz', 'bryony', 'mycel', 'vesper', 'zilk', 'grimbrok', 'ryuken', 'maleth', 'hopscotch', 'sylara', 'jakiro', 'kettle', 'aldric', 'tallow',
  'korgath', 'morg', 'barnacle', 'witch_doctor', 'elsyn', 'terrok', 'hulda', 'thalia',
];
const SUPPORTS = new Set(['elsyn', 'thalia', 'maleth', 'terrok', 'morg', 'hulda', 'kettle', 'mycel', 'witch_doctor', 'jakiro']);
const LANING_TIME = 480;
const TOWER_REACH = 650 + 70 + 26;
const JUNK = ['tango', 'clarity', 'mango', 'salve', 'branch', 'gauntlets', 'slippers', 'mantle', 'ring_regen', 'ring_prot', 'sages_mask', 'ring_basilius', 'wizard_hat', 'wind_lace', 'circlet', 'quelling', 'dust', 'magic_stick', 'bottle', 'bracer', 'wraith_band', 'null_talisman', 'wand', 'ward', 'sentry'];

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** With only one lane both teams are always there together. */
const single = (w) => w.map.lanes.length === 1;

/** How far a point is from the middle of an area; from its line, if the area ends at x2, y2. */
const offCentre = (z, x, y) => (z.x2 ? segDist(x, y, z.x, z.y, z.x2, z.y2)[0] : Math.hypot(x - z.x, y - z.y));
/** Zones have a radius, areas that are about to be hit an r. */
const reach = (z) => z.radius ?? z.r;

/** Rough fighting strength: sqrt(durability x damage output). */
function power(w, u) {
  if (u._pwT === w.tick) return u._pw;
  let burst = 0;
  for (const ab of u.abilities ?? []) { // an illusion has none
    if (!ab.level || !ab.def.dmg || ab.def.target === 'passive' || w.time < ab.cdEnd || u.mana < ab.manaCost) continue;
    burst += ab.val('damage') ?? (ab.val('dps') ?? 0) * 3;
  }
  const dps = (u.avgDamage / u.atkInterval) * (u.dealt ?? 1);
  u._pwT = w.tick;
  u._pw = Math.sqrt((u.hp / armorMul(u.armor)) * (dps + burst / 5));
  return u._pw;
}

/** How much stronger an enemy is because of where the two stand: above 1 if we shoot up at it, below 1 if it shoots up at us. */
const highGround = (u, e) => (uphill(u, e) ? 1.15 : uphill(e, u) ? 0.87 : 1);

/** A tower fights along with its team: about as strong as a hero of level 5, but it cannot be hurt by who fights the heroes next to it. */
function towerPower(b) {
  const busy = b.target && !b.target.isHero ? 0.5 : 1; // with creeps
  return Math.sqrt(1000 * (b.avgDamage / b.atkInterval)) * (b.states & F.GLYPH ? 2.5 : busy);
}

// --- shared helpers (also used for players who enable auto-buy / auto-skill) ---------------------------

export function autoSkill(w, h) {
  const order = HEROES[h.type].skill;
  while (h.points > 0) {
    const want = [0, 0, 0, 0];
    let done = false;
    for (const ch of order) {
      const slot = 'QWER'.indexOf(ch);
      want[slot]++;
      const ab = h.abilities[slot];
      if (ab.level < want[slot] && ab.canLevel(h.level)) {
        levelAbility(w, h, slot);
        done = true;
        break;
      }
    }
    if (!done && !levelAbility(w, h, 4)) break;
  }
}

function owns(p, id) {
  const has = (it) => it && (it.id === id || contains(it.id, id));
  return p.items.some(has) || p.stash.some(has);
}
function contains(id, part) {
  const { from } = ITEMS[id];
  return !!from && from.some((c) => c === part || contains(c, part));
}

/** Follow the hero's recommended build. Buys whole items when possible, otherwise the next component. */
export function autoShop(w, p) {
  const def = HEROES[p.heroId];
  if (!p.started) {
    p.started = true;
    if (w.time < 60) for (const id of def.start) if (p.gold >= ITEMS[id].cost) buy(w, p, id);
  }
  const next = def.build.find((id) => !owns(p, id));
  if (!next) return;
  const pool = [...p.items, ...p.stash].filter((i) => i && !i.reserved).map((i) => i.id);
  const plan = missingFor(next, pool);
  if (nearShop(p) && !p.items.includes(null) && plan.use.length === 0) {
    // make room by selling the least useful thing
    const junk = JUNK.find((id) => p.items.some((i) => i?.id === id && !i.reserved) && !contains(next, id));
    if (junk && (p.gold >= Math.min(plan.cost, 400) || p.stash.length)) sell(w, p, 'inv', p.items.findIndex((i) => i?.id === junk && !i.reserved));
  }
  if (p.gold >= plan.cost) {
    buy(w, p, next);
    return;
  }
  const free = p.items.filter((i) => !i).length + (6 - p.stash.length);
  if (free <= 1) return;
  const part = plan.buy.slice().sort((a, b) => ITEMS[b].cost - ITEMS[a].cost).find((id) => ITEMS[id].cost <= p.gold);
  // small change is kept until a sizeable component is affordable
  if (part && (ITEMS[part].cost >= 400 || plan.cost < 900)) buy(w, p, part);
}

// --- team level -----------------------------------------------------------------------------------------

export class TeamMind {
  constructor(w, team) {
    this.w = w;
    this.team = team;
    this.brains = [];
    this.lanes = Object.fromEntries(w.map.lanes.map((lane) => [lane, {}]));
    this.task = { type: 'lane', until: LANING_TIME };
    this.alarm = null; // { type: 'defend', b, x, y, until }: a building of ours under attack
    this.guards = new Set(); // who defends it, while the others go on with the task
    this.command = null; // what a player told the bots, see commands.js
    this.next = LONG_AGO;
    this.assignAt = -999;
    this.runner = null; // who fetches a rune from far away, and until when the others leave that to him
    this.runnerUntil = LONG_AGO;
    this.seen = new Map(); // enemy heroes and illusions, where and when they were seen last
  }

  /** Lane coordinate as seen from our own base. */
  q(lane, s) { return this.team === 0 ? s : this.w.map.geo[lane].length - s; }
  at(lane, q) { return this.w.map.geo[lane].at(this.q(lane, q)); }

  update() {
    const { w } = this;
    if (w.time < this.next) return;
    this.next = w.time + 0.4;
    for (const lane of w.map.lanes) this.scanLane(lane);
    for (const e of w.units) if (e.heroic && e.team !== this.team && !e.dead && w.vision.canSee(this.team, e)) this.seen.set(e, { x: e.x, y: e.y, t: w.time });
    for (const e of this.seen.keys()) if (e.illusion && e.dead) this.seen.delete(e);
    if (w.time < LANING_TIME && w.time > this.assignAt + 8) this.assignLanes();
    this.watchBuildings();
    this.chooseTask();
    review(this);
    this.useGlyph();
  }

  /** The command of a player that is in force, and how many follow it, for the client. */
  orders() {
    const c = this.command;
    return c ? [c.kind, this.brains.filter((b) => b.task === c && !b.h.dead && !b.recovering).length] : 0;
  }

  /** What this bot is there for at the moment: { type, lane?, ... } */
  taskFor(b) { return inForce(this) ?? (this.guards.has(b) ? this.alarm : this.task); }

  /** Enemy heroes within `r` of a place, as far as this team knows: they were seen there during the last seconds. */
  foesAt(x, y, r, seconds = 5) {
    const out = [];
    for (const [e, s] of this.seen) if (!e.dead && !e.illusion && this.w.time - s.t < seconds && Math.hypot(s.x - x, s.y - y) < r) out.push(e);
    return out;
  }

  scanLane(lane) {
    const { w, team } = this;
    const geo = w.map.geo[lane];
    const info = { ally: -1, enemy: geo.length + 1, allies: 0, enemies: 0, ownQ: 0, next: null, nextQ: geo.length };
    const mine = [];
    const theirs = [];
    for (const c of w.units) {
      if (c.kind !== K.CREEP || c.dead || c.lane !== lane || c.s === undefined) continue;
      (c.team === team ? mine : theirs).push(this.q(lane, c.s));
    }
    if (mine.length) info.ally = Math.max(...mine);
    if (theirs.length) info.enemy = Math.min(...theirs);
    info.allies = mine.filter((q) => q > info.ally - 600).length;
    info.enemies = theirs.filter((q) => q < info.enemy + 600).length;
    for (const b of w.buildings) {
      if (b.dead || b.kind === K.FOUNTAIN || b.lane !== lane) continue;
      b.s ??= geo.project(b.x, b.y).s;
      const q = this.q(lane, b.s);
      if (b.team === team) {
        if (b.kind === K.TOWER) info.ownQ = Math.max(info.ownQ, q);
      } else if (!b.locked && (!info.next || q < info.nextQ)) {
        info.next = b;
        info.nextQ = q;
      }
    }
    if (!info.next) {
      // lane is open: tier 4 towers, then the ancient
      const end = this.at(lane, geo.length);
      const open = w.buildings.filter((b) => !b.dead && !b.locked && b.team !== team && b.kind !== K.FOUNTAIN && !w.map.lanes.includes(b.lane));
      open.sort((a, b) => Math.hypot(a.x - end[0], a.y - end[1]) - Math.hypot(b.x - end[0], b.y - end[1]));
      info.next = open[0] ?? null;
      info.nextQ = geo.length + 400;
    }
    this.lanes[lane] = info;
  }

  assignLanes() {
    this.assignAt = this.w.time;
    const { map } = this.w;
    if (single(this.w)) {
      for (const b of this.brains) [b.lane] = map.lanes;
      return;
    }
    const want = { top: 2, mid: 1, bot: 2 };
    for (const h of this.w.heroes) {
      if (h.team !== this.team || h.player.brain) continue;
      // humans go wherever they like; bots fill in around them
      let best = null;
      let bd = 1500;
      for (const lane of map.lanes) {
        const pr = map.geo[lane].project(h.x, h.y);
        if (pr.d < bd && this.q(lane, pr.s) > 1500) {
          bd = pr.d;
          best = lane;
        }
      }
      if (best) h.humanLane = best;
      if (h.humanLane) want[h.humanLane]--;
    }
    const free = this.brains.slice();
    const keep = [];
    for (const b of free) {
      if (b.lane && want[b.lane] > 0) {
        want[b.lane]--;
        keep.push(b);
      }
    }
    const rest = free.filter((b) => !keep.includes(b));
    if (want.mid > 0 && rest.length) {
      rest.sort((a, b) => MID_HEROES.indexOf(a.h.type) - MID_HEROES.indexOf(b.h.type));
      rest.shift().lane = 'mid';
      want.mid--;
    }
    // a core and a support per side lane
    rest.sort((a, b) => SUPPORTS.has(a.h.type) - SUPPORTS.has(b.h.type));
    let flip = this.w.rng() < 0.5;
    for (const b of rest) {
      const first = flip ? 'top' : 'bot';
      const second = flip ? 'bot' : 'top';
      b.lane = want[first] > 0 ? first : want[second] > 0 ? second : first;
      want[b.lane]--;
      flip = !flip;
    }
  }

  power(heroes) { return heroes.reduce((s, h) => s + power(this.w, h), 0); }

  /** Send as many as it takes to a building that is under attack. The others go on with what they do. */
  watchBuildings() {
    const { w, team, guards } = this;
    let worst = null;
    for (const b of w.buildings) {
      if (b.team !== team || b.dead || b.kind === K.FOUNTAIN || w.time - b.lastHit > 4) continue;
      const near = this.foesAt(b.x, b.y, 1300, 3).length;
      const weight = b.kind === K.ANCIENT ? 5 : b.kind === K.BARRACKS ? 3 : b.tier;
      if (near >= (weight >= 3 ? 1 : 2) && (weight >= 2 || w.time > 300) && (!worst || weight > worst.weight)) worst = { b, weight, near };
    }
    const { alarm } = this;
    if (worst && (!alarm || worst.b === alarm.b || worst.weight > alarm.weight || alarm.b.dead)) {
      this.alarm = { type: 'defend', ...worst, x: worst.b.x, y: worst.b.y, until: w.time + 7 };
    } else if (alarm && (alarm.b.dead || w.time > alarm.until)) this.alarm = null;
    if (!this.alarm) {
      guards.clear();
      return;
    }
    const { near, weight, x, y } = this.alarm;
    const there = w.heroes.filter((h) => h.team === team && !h.dead && !h.player.brain && Math.hypot(h.x - x, h.y - y) < 1500).length;
    const need = weight >= 4 ? 5 : near + (weight >= 3 ? 2 : 1) - there;
    // whoever is on the way already stays with it
    const way = (b) => Math.hypot(b.h.x - x, b.h.y - y) - (guards.has(b) ? 2500 : 0) - (b.h.tp.ready(w, b.h) ? 1500 : 0);
    const able = this.brains.filter((b) => !b.h.dead && !b.recovering).sort((p, q) => way(p) - way(q));
    this.guards = new Set(able.slice(0, Math.max(0, need)));
  }

  chooseTask() {
    const { w, team } = this;
    const alive = w.heroes.filter((h) => h.team === team && !h.dead);
    const foes = w.heroes.filter((h) => h.team !== team && !h.dead);
    const towersDown = w.buildings.filter((b) => b.dead && b.kind === K.TOWER).length;
    if (w.time < LANING_TIME && towersDown < 4 && this.task.type === 'lane') return;
    // where everybody is in the same lane, a fight that was won is used at once
    const chance = single(w) && alive.length >= foes.length + 2;
    if (w.time < this.task.until && !(this.task.type === 'boss' && !w.boss) && !(chance && this.task.type === 'lane')) {
      // give up a push when the fight was lost
      if (this.task.type === 'push' && alive.length <= foes.length - 2) this.task = { type: 'lane', until: w.time + 15 };
      return;
    }
    const mine = this.power(alive);
    const theirs = this.power(foes) + 1;
    const healthy = alive.filter((h) => h.hp > h.maxHp * 0.6).length;
    const was = this.task.type;
    if (was !== 'boss' && w.boss && w.time > 660 && healthy >= 4 && mine > theirs * 1.25 && w.rng() < 0.35) {
      this.task = { type: 'boss', until: w.time + 50 }; // no lane: everyone gathers at the pit
    } else if ((chance || healthy >= Math.min(4, w.heroes.filter((h) => h.team === team).length)) && mine > theirs * ((was === 'push' ? 1.15 : 0.95) - Math.min(0.25, w.siege * 0.03))) {
      this.task = { type: 'push', lane: this.pickPushLane(), until: w.time + 70 };
    } else this.task = { type: 'lane', until: w.time + 25 + w.rng() * 15 };
  }

  pickPushLane() {
    let best = 'mid';
    let bestScore = -Infinity;
    const { map } = this.w;
    for (const lane of map.lanes) {
      const i = this.lanes[lane];
      if (!i.next) continue;
      const tier = i.next.kind === K.TOWER ? i.next.tier : i.next.kind === K.BARRACKS ? 3 : 4;
      const front = Math.max(i.ally, i.ownQ);
      const near = this.brains.filter((b) => !b.h.dead && map.geo[lane].project(b.h.x, b.h.y).d < 1200).length;
      const score = (front - i.nextQ) / 2500 + (tier >= 4 ? 2 : (3 - tier) * 0.35) + near * 0.25 + this.w.rng() * 0.6;
      if (score > bestScore) {
        bestScore = score;
        best = lane;
      }
    }
    return best;
  }

  /**
   * While buildings are fortified, towers shoot at everybody in their reach, and losing a tower makes it possible again at once:
   * against a group it pays early. Players decide themselves, bots of their team only step in when a building is about to fall.
   */
  useGlyph() {
    const { w, team } = this;
    if (w.time < w.glyphAt[team]) return;
    const player = w.heroes.some((h) => h.team === team && !h.player.brain);
    for (const b of w.buildings) {
      if (b.team !== team || b.dead || b.kind === K.FOUNTAIN || w.time - b.lastHit > 1) continue;
      const near = w.heroes.filter((h) => h.team !== team && !h.dead && D(h, b) < 1000);
      const crowd = b.kind === K.TOWER && near.filter((h) => D(h, b) < TOWER_REACH).length >= 3;
      if (near.length >= 2 && b.hp < b.maxHp * (player ? 0.12 : crowd ? 0.55 : 0.3)) {
        w.glyph(team);
        return;
      }
    }
  }
}

// --- individual hero ---------------------------------------------------------------------------------------

export class BotBrain {
  constructor(w, player, difficulty = 'normal') {
    this.w = w;
    this.p = player;
    this.h = player.hero;
    [this.home, this.theirs] = [player.team, 1 - player.team].map((team) => w.map.fountains[team]);
    this.diff = DIFFICULTY[difficulty] ?? DIFFICULTY.normal;
    this.mind = w.minds[player.team] ??= new TeamMind(w, player.team);
    this.mind.brains.push(this);
    this.lane = null;
    this.target = null;
    this.mode = 'idle'; // what the hero does right now, see botskills.js
    this.stance = 'idle'; // what it decided to do, since when, and what it was before
    this.since = LONG_AGO;
    this.before = 'idle';
    this.shyUntil = LONG_AGO; // stays away from enemy towers
    this.refuge = null; // where it retreats to
    this.task = this.mind.task;
    this.recovering = false;
    this.next = w.time + w.rng() * 0.5;
    this.nextShop = LONG_AGO;
    this.nextWard = LONG_AGO;
    this.side = (player.id % 5) - 2;
    this.pushing = false;
    this.sieging = false;
    this.waiting = false; // for the others, before it goes on
    this.foes = [];
    this.hidden = []; // enemies who must be near, but cannot be seen
    this.mates = [];
    this.hpPct = 1;
    this.manaPct = 1;
  }

  /** Hand the hero back to a human. */
  detach() {
    this.mind.brains = this.mind.brains.filter((b) => b !== this);
    this.p.brain = null;
    this.p.income = 1;
  }

  update() {
    const { w } = this;
    if (w.time < this.next) return;
    this.next = w.time + this.diff.think * (0.85 + w.rng() * 0.3);
    this.think();
  }

  think() {
    const { w, h } = this;
    if (h.points > 0) autoSkill(w, h);
    if (w.time >= this.nextShop) {
      this.nextShop = w.time + 1.5 + w.rng();
      this.shop();
    }
    if (h.dead) {
      this.target = null;
      this.recovering = false;
      this.stance = 'idle';
      this.considerBuyback();
      return;
    }
    if (h.motion || h.omni || h.cast || h.stunned || h.has(F.TAUNT)) return;
    this.perceive();
    this.switches();
    if (h.channel) {
      this.reviewChannel();
      return;
    }
    if (this.dodge()) return;
    this.task = this.mind.taskFor(this);
    this.mode = this.decide();
    if (this.mode !== this.stance) {
      this.before = this.stance;
      this.stance = this.mode;
      this.since = w.time;
    }
    if (this.mode === 'backoff') this.shyUntil = w.time + 4; // let the creeps go first
    this.pushing = (this.task.type !== 'lane' && this.mode !== 'fight') || h.level >= 8;
    this.sieging = false;
    if (this.useItems()) return;
    switch (this.mode) {
      case 'recover': this.recover(); break;
      case 'retreat': this.retreat(); break;
      case 'backoff': this.backoff(); break;
      case 'fight': this.fight(); break;
      default: this.objective();
    }
  }

  // --- perception ----------------------------------------------------------------------------------------

  perceive() {
    const { w, h } = this;
    this.hpPct = h.hp / h.maxHp;
    this.manaPct = h.maxMana ? h.mana / h.maxMana : 1;
    this.foes = w.units.filter((e) => e.heroic && this.visibleFoe(e) && D(e, h) < 1500).sort((a, b) => D(a, h) - D(b, h));
    this.hidden = this.mind.foesAt(h.x, h.y, 1100, 3).filter((e) => !this.visibleFoe(e));
    this.mates = w.heroes.filter((m) => m !== h && m.team === h.team && !m.dead && D(m, h) < 1250);
    // a player close by: his fights are ours
    const lead = this.mates.find((m) => !m.player.brain);
    this.helping = lead ? lead.order?.t ?? lead.autoTarget : null;
    this.chaser = this.foes.find((e) => D(e, h) < 1000 && !e.stunned) ?? null;
    this.towerOnMe = w.buildings.some((b) => !b.dead && b.target === h && b.team !== h.team);
    this.nearFort = this.fortified(h.x, h.y, 40);
  }

  visibleFoe(e) { return !e.dead && e.team !== this.h.team && this.w.vision.canSee(this.h.team, e); }
  distTo(o) { return Math.hypot(o.x - this.h.x, o.y - this.h.y); }
  calm(sec) { return this.w.time - this.h.lastHeroHit > sec; }
  armorFactor(t) { return armorMul(t.armor); }

  canReach(ab, t, extra = 0) {
    return this.distTo(t) <= ab.castRange + (ab.isItem ? 0 : this.h.castRangeBonus) + t.radius + this.h.radius + extra;
  }

  foesNear(x, y, r) { return this.foes.filter((e) => Math.hypot(e.x - x, e.y - y) <= r && !e.invuln); }

  creepsNear(x, y, r) {
    const { w, h } = this;
    return w.units.filter((c) => (c.kind === K.CREEP || (c.kind === K.NEUTRAL && c.awake)) && !c.dead && c.team !== h.team
      && Math.hypot(c.x - x, c.y - y) <= r && w.vision.canSee(h.team, c));
  }

  underTower(x, y, margin = 30) {
    return this.w.buildings.some((b) => !b.dead && b.team !== this.h.team && (b.kind === K.TOWER || b.kind === K.FOUNTAIN)
      && Math.hypot(b.x - x, b.y - y) < (b.kind === K.TOWER ? TOWER_REACH : 1300) + margin);
  }

  /** Is this in the reach of a tower that shoots at everybody? */
  fortified(x, y, margin = 0) {
    return this.w.buildings.some((b) => b.states & F.GLYPH && b.kind === K.TOWER && !b.dead && b.team !== this.h.team && Math.hypot(b.x - x, b.y - y) < TOWER_REACH + margin);
  }

  lineBlocked(x0, y0, x1, y1, half, ignore) { return firstInLine(this.w, this.h, x0, y0, x1, y1, half, ignore) !== null; }

  predict(t, time) {
    let { x, y } = t;
    if (t.moving && !(t.states & (F.STUN | F.ROOT | F.HEX))) {
      x += Math.cos(t.facing) * t.ms * time * 0.85;
      y += Math.sin(t.facing) * t.ms * time * 0.85;
    }
    const err = (1 - this.diff.aim) * 260;
    if (err) {
      const a = this.w.rng() * Math.PI * 2;
      x += Math.cos(a) * err * this.w.rng();
      y += Math.sin(a) * err * this.w.rng();
    }
    return { x, y };
  }

  /** Centre of an area spell that hits the target and, if possible, its neighbours. */
  aoePoint(ab, t, time = 0.4) {
    const r = ab.val('radius');
    const p = this.predict(t, time);
    const group = this.foes.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < r * 1.3);
    if (group.length > 1) {
      const cx = group.reduce((s, e) => s + e.x, 0) / group.length;
      const cy = group.reduce((s, e) => s + e.y, 0) / group.length;
      if (Math.hypot(cx - p.x, cy - p.y) < r * 0.8) return { x: cx, y: cy };
    }
    return p;
  }

  /** Where to aim an area spell or skill-shot so that it hits at least `n` creeps. */
  wavePoint(ab, n) {
    const { h } = this;
    const reach = ab.castRange;
    const creeps = this.creepsNear(h.x, h.y, reach);
    if (creeps.length < n) return null;
    let best = null;
    let bestN = n - 1;
    for (const c of creeps) {
      let hits = 0;
      if (ab.def.target === 'dir') {
        const a = Math.atan2(c.y - h.y, c.x - h.x);
        const half = ab.def.cone ? 200 : ab.def.width / 2;
        for (const o of creeps) if (segDist(o.x, o.y, h.x, h.y, h.x + Math.cos(a) * reach, h.y + Math.sin(a) * reach)[0] < half + 15) hits++;
      } else for (const o of creeps) if (D(o, c) < ab.val('radius') * 0.9) hits++;
      if (hits > bestN) {
        bestN = hits;
        best = c;
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  clusterPoint(r) {
    let best = null;
    for (const e of this.foes) {
      const n = this.foes.filter((o) => D(o, e) < r).length;
      if (!best || n > best.n) best = { x: e.x, y: e.y, n };
    }
    return best;
  }

  homeward(d) {
    const f = this.home;
    const a = Math.atan2(f.y - this.h.y, f.x - this.h.x);
    const k = Math.min(d, this.distTo(f));
    return { x: this.h.x + Math.cos(a) * k, y: this.h.y + Math.sin(a) * k };
  }

  /** A place `d` away in the direction of the enemy base, give or take. */
  ahead(d) {
    const f = this.theirs;
    const a = Math.atan2(f.y - this.h.y, f.x - this.h.x) + (this.w.rng() - 0.5) * 1.4;
    return { x: this.h.x + Math.cos(a) * d, y: this.h.y + Math.sin(a) * d };
  }

  /** A friendly unit to blink to when running away. */
  escapeTo(range) {
    const { w, h } = this;
    const f = this.home;
    const here = D(h, f);
    let best = null;
    let gain = 350;
    for (const u of w.units) {
      if (u.dead || u.team !== h.team || u === h || (u.kind !== K.HERO && u.kind !== K.CREEP) || this.distTo(u) > range) continue;
      const g = here - D(u, f);
      if (g > gain) {
        gain = g;
        best = u;
      }
    }
    return best ? { t: best } : null;
  }

  // --- decisions ---------------------------------------------------------------------------------------------

  decide() {
    const { w, h, foes, mates, diff, stance } = this;
    const tanky = h.maxHp > 1500 || h.attr.primary === 'str';
    const farFromBase = D(h, this.home) > 2500;
    if (this.recovering && ((this.hpPct > 0.9 && this.manaPct > 0.7) || (farFromBase && this.hpPct > 0.75 && this.manaPct > 0.35))) this.recovering = false;

    const running = stance === 'retreat';
    const close = foes.filter((e) => D(e, h) < (running ? 1300 : 1000));
    const mine = power(w, h) + mates.reduce((s, m) => s + (D(m, h) < 950 && m.hp > m.maxHp * 0.25 ? power(w, m) * 0.9 : 0), 0);
    const theirs = close.reduce((s, e) => s + power(w, e) * (e.stunned || e.has(F.HEX) ? 0.6 : 1) * highGround(h, e), 0) + this.hidden.reduce((s, e) => s + power(w, e) * 0.7, 0);
    const tower = (ours) => {
      const b = w.buildings.find((q) => q.kind === K.TOWER && !q.dead && (q.team === h.team) === ours && D(q, h) < TOWER_REACH + 80);
      return b ? towerPower(b) : 0;
    };
    this.ratio = theirs > 0 ? (mine + tower(true)) / (theirs + tower(false)) : 9;

    const t = this.pickTarget();
    const finish = t && this.canFinish(t);
    const low = tanky ? 0.32 : 0.4;
    if (!this.recovering && !finish) {
      if (this.hpPct < low) this.recovering = true;
      else if (!close.length && this.calm(5) && farFromBase && this.manaPct < 0.12 && this.hpPct < 0.6) this.recovering = true;
    }
    const last = this.target;
    this.target = t;
    if (this.recovering && !finish) return 'recover';
    if (this.task.type === 'retreat' && !finish && this.distTo(this.shelter(true)) > 500) return close.length ? 'retreat' : 'objective';
    const together = this.task.type !== 'lane' && this.hpPct > 0.55 && mates.length >= 2;
    if ((this.towerOnMe || (stance === 'backoff' && this.underTower(h.x, h.y, 60))) && !(t && this.mayDive(t)) && !together) return 'backoff';
    if (this.nearFort && !finish) return 'backoff';
    if (!finish && !this.nearHome()) {
      if (close.length && this.ratio < (running ? 1.1 : 0.78) / diff.courage) return 'retreat';
      if (running && w.time - this.since < 1.5) return 'retreat';
    }
    const laning = this.task.type === 'lane' && w.time < LANING_TIME;
    const wanted = t && (t === this.helping || t === this.task.t); // by a player
    const fresh = w.time - this.since < 2;
    const engage = ((laning && !wanted ? 1.5 : 1.15) / diff.courage) * (stance === 'fight' ? (fresh ? 0.6 : 0.72) : wanted ? 0.8 : 1);
    if (t) {
      const provoked = w.time - h.lastHeroHit < 1.5 && this.ratio > 0.85;
      const again = fresh && stance !== 'fight' && this.before === 'fight'; // it was given up only a moment ago
      if (finish || provoked || this.nearHome() || (this.ratio > engage && !again)) return 'fight';
    } else if (stance === 'fight' && last && this.hidden.includes(last) && this.ratio > engage && w.time - this.mind.seen.get(last).t < 1.5) {
      this.target = last; // gone behind a tree: follow him for a moment
      return 'fight';
    }
    return 'objective';
  }

  /** Defending the base: never run from there. */
  nearHome() { return D(this.h, this.home) < 1900; }

  pickTarget() {
    const { h, task } = this;
    let best = null;
    let bestScore = -Infinity;
    for (const e of this.foes) {
      const d = D(e, h);
      const current = e === this.target && this.stance === 'fight';
      if (d > (current ? 1350 : 1150) || e.invuln || e.has(F.AIR)) continue;
      if (this.underTower(e.x, e.y) && !this.mayDive(e)) continue;
      // a player wants us somewhere else: only who attacks us or is there matters
      if (task.p && this.calm(2) && e !== task.t && Math.hypot(e.x - task.x, e.y - task.y) > 1500) continue;
      const ehp = e.hp / armorMul(e.armor) + (e.physImmune ? 3000 : 0);
      const score = 900 / (ehp + 250) + (1 - d / 1200) * 0.9 + (current ? 0.35 : 0) + (e === task.t ? 1 : e === this.helping ? 0.4 : 0) + (e.stunned || e.has(F.ROOT | F.HEX) ? 0.25 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  /** Damage this hero can deal within a few seconds. */
  burstOn(t, seconds = 3) {
    const { w, h } = this;
    let dmg = (h.avgDamage / h.atkInterval) * seconds * armorMul(t.armor) * (uphill(h, t) ? 1 - UPHILL_MISS : 1);
    let { mana } = h;
    for (const ab of h.abilities) {
      if (!ab.level || !ab.def.dmg || ab.def.target === 'passive' || w.time < ab.cdEnd || mana < ab.manaCost) continue;
      const v = ab.val('damage') ?? (ab.val('dps') ?? 0) * Math.min(3, ab.val('duration') ?? 3);
      mana -= ab.manaCost;
      dmg += v * (ab.def.dmg === 'physical' ? armorMul(t.armor) : t.immune ? 0 : 1 - t.mr);
    }
    return dmg;
  }

  canFinish(t) {
    if (this.hpPct < 0.12 || this.distTo(t) > 900) return false;
    if (this.hpPct < 0.25 && this.foes.length > 1) return false;
    const help = this.mates.filter((m) => D(m, t) < 700).reduce((s, m) => s + (m.avgDamage / m.atkInterval) * 2 * armorMul(t.armor), 0);
    return t.hp < (this.burstOn(t, 2.2) + help) * 0.78 * this.diff.courage;
  }

  mayDive(t) {
    const k = t === this.target && this.stance === 'fight' && this.underTower(this.h.x, this.h.y) ? 0.8 : 1; // in the middle of it already
    if (this.distTo(t) > 800 / k || D(t, this.theirs) < 1500 || this.fortified(t.x, t.y)) return false;
    if (this.mates.length >= 2 && this.hpPct > 0.55 * k && this.ratio > 1.3 * k) return true;
    return this.hpPct > 0.5 * k && t.hp < (this.burstOn(t, 1.6) * 0.8) / k && this.h.level >= 4;
  }

  considerBuyback() {
    const { w, p, h } = this;
    if (w.time < 900 || h.respawnAt - w.time < 15 || p.gold < buybackCost(p) * 1.3) return;
    const a = w.ancients[p.team];
    const danger = w.buildings.some((b) => b.team === p.team && !b.dead && w.time - b.lastHit < 2 && (b === a || b.kind === K.BARRACKS || b.tier === 4));
    if (danger) buyback(w, p);
  }

  reviewChannel() {
    const { w, h } = this;
    if (h.channel.ab.id === 'death_ward') {
      const ward = w.units.find((u) => u.type === 'death_ward' && u.owner === h && !u.dead);
      const near = (more) => this.foes.filter((e) => ward && !e.invuln && D(e, ward) < h.channel.ab.val('radius') + more);
      const [weakest] = near(0).sort((a, b) => a.hp - b.hp);
      if (weakest) giveOrder(w, h, { type: 'attack', t: weakest });
      else if (!near(250).length) giveOrder(w, h, { type: 'stop' });
      return;
    }
    if (h.channel.ab.id === 'tp' && this.chaser && this.distTo(this.chaser) < 450 && this.hpPct > 0.5 && this.ratio > 1) giveOrder(this.w, h, { type: 'stop' });
    if (h.channel?.ab.id === 'blizzard' && !this.foesNear(h.x, h.y, 800).length) giveOrder(this.w, h, { type: 'stop' });
  }

  /** Areas of the enemy that hurt whoever stays. A fight is worth some of it, a wall of fire is not. */
  harmful() {
    const { w, h } = this;
    return w.zones.filter((z) => z.hostile && z.team !== h.team && z.type !== 'blizzard' && (this.mode !== 'fight' || z.type === 'macropyre'));
  }

  /** Step out of areas that hurt. */
  dodge() {
    const { w, h } = this;
    if (!this.diff.dodge) return false;
    // what was begun is finished: another order halfway would only turn the hero round on the spot
    const e = this.escape;
    if (e) {
      if (w.time < e.until && D(h, e) > 40 && e.areas.some((z) => offCentre(z, h.x, h.y) < reach(z))) {
        this.walk(e.x, e.y);
        return true;
      }
      this.escape = null;
    }
    const inside = (z, more) => z.team !== h.team && offCentre(z, h.x, h.y) < reach(z) + more;
    let bad = w.hazards.filter((z) => inside(z, 30));
    if (bad.length && w.rng() > this.diff.dodge) bad = [];
    const zones = this.harmful();
    if (!bad.length) bad = zones.filter((z) => inside(z, 0));
    if (!bad.length) return false;
    const areas = [...new Set([...bad, ...zones])];
    // out of a single circle or line straight away from its middle; with more of them around, look for a way out of all
    const straight = this.straightOut(bad[0]);
    const easy = areas.length === 1 && w.nav.lineClear(h.x, h.y, straight.x, straight.y) && !this.leaving();
    const to = easy ? straight : this.wayOut(areas) ?? straight;
    this.escape = { ...to, areas: bad, until: w.time + Math.min(3, D(h, to) / Math.max(100, h.ms) + 0.4) };
    this.walk(to.x, to.y);
    return true;
  }

  leaving() { return this.mode === 'retreat' || this.mode === 'recover' || this.mode === 'backoff'; }

  /** The nearest spot that is outside all of these areas, rather on the way home. */
  wayOut(areas) {
    const { w, h } = this;
    const f = this.home;
    const home = Math.atan2(f.y - h.y, f.x - h.x);
    // who is leaving anyway takes a longer way, so that it does not lead back through
    const pull = this.leaving() ? 300 : 80;
    let best = null;
    let least = Infinity;
    for (let i = 0; i < 16; i++) {
      const a = home + (i * Math.PI) / 8;
      for (let t = 60; t <= 1400; t += 60) {
        const x = h.x + Math.cos(a) * t;
        const y = h.y + Math.sin(a) * t;
        if (areas.some((z) => offCentre(z, x, y) < reach(z) + 70)) continue;
        const cost = t - pull * Math.cos(a - home);
        if (cost < least && w.nav.lineClear(h.x, h.y, x, y)) {
          least = cost;
          best = { x, y };
        }
        break;
      }
    }
    return best;
  }

  /** Away from the middle of an area, for where no straight way is open. */
  straightOut(z) {
    const { w, h } = this;
    let cx = z.x;
    let cy = z.y;
    if (z.x2) {
      const [, t] = segDist(h.x, h.y, z.x, z.y, z.x2, z.y2);
      cx += (z.x2 - z.x) * t;
      cy += (z.y2 - z.y) * t;
    }
    const a = Math.hypot(h.x - cx, h.y - cy) < 5 ? w.rng() * 6.28 : Math.atan2(h.y - cy, h.x - cx);
    return { x: cx + Math.cos(a) * (reach(z) + 90), y: cy + Math.sin(a) * (reach(z) + 90) };
  }

  /**
   * Where to head for to get to (x, y) without walking into an area that hurts: round its side,
   * or null if the goal lies inside and it is better to wait.
   */
  around(x, y) {
    const { w, h } = this;
    for (const z of this.harmful()) {
      const off = z.x2 ? 0 : Math.hypot(h.x - z.x, h.y - z.y);
      if (off < (z.radius ?? 0)) continue; // a line, or inside already: that is for dodge()
      const [near, t] = segDist(z.x, z.y, h.x, h.y, x, y);
      if (near >= z.radius + 40 || t === 0) continue;
      if (Math.hypot(x - z.x, y - z.y) < z.radius + 40) return null;
      // along the tangent of a wider circle, or a short way round it from close by
      const wide = z.radius + 110;
      const from = Math.atan2(h.y - z.y, h.x - z.x);
      const turn = Math.max(0.4, Math.acos(Math.min(1, wide / off)));
      const past = (s) => w.nav.nearestFree(z.x + Math.cos(from + s * turn) * wide, z.y + Math.sin(from + s * turn) * wide);
      const open = (p) => w.nav.lineClear(h.x, h.y, p[0], p[1]);
      // one change of mind is allowed where the terrain closes one side; after that the bot waits, it does not sway
      if (this.passing?.z !== z) this.passing = { z, side: (h.x - z.x) * (y - z.y) - (h.y - z.y) * (x - z.x) < 0 ? -1 : 1 };
      if (!open(past(this.passing.side))) {
        if (this.passing.turned || !open(past(-this.passing.side))) return null;
        this.passing.side *= -1;
        this.passing.turned = true;
      }
      return past(this.passing.side);
    }
    return [x, y];
  }

  // --- acting ---------------------------------------------------------------------------------------------------

  go(x, y) {
    const way = this.around(x, y);
    if (way) this.walk(way[0], way[1]);
    else this.stay();
  }

  walk(x, y) {
    const o = this.h.order;
    if (o?.type === 'move' && Math.hypot(o.x - x, o.y - y) < 70) return;
    if (Math.hypot(this.h.x - x, this.h.y - y) < 30) return;
    giveOrder(this.w, this.h, { type: 'move', x, y });
  }

  /** Stand still, but keep hitting what is in range. */
  stay() {
    if (this.h.order?.type !== 'hold') giveOrder(this.w, this.h, { type: 'hold' });
  }

  hit(t) {
    // from within range no step is needed, whatever lies between
    if (D(this.h, t) > this.h.range + this.h.radius + t.radius) {
      const way = this.around(t.x, t.y);
      if (!way) return this.stay();
      if (way[0] !== t.x || way[1] !== t.y) return this.walk(way[0], way[1]);
    }
    const o = this.h.order;
    if (o?.type === 'attack' && o.t === t) return;
    giveOrder(this.w, this.h, { type: 'attack', t });
  }

  cast(ab, o) { giveOrder(this.w, this.h, { type: 'cast', ab, ...o }); }

  /** What stays on until it is switched off again has to be looked at all the time, not only in a fight. */
  switches() {
    const { w, h } = this;
    for (const ab of h.abilities) if (ab.target === 'toggle' && canCastNow(w, h, ab) && SKILL_AI[ab.id](this, ab, this.target)) this.cast(ab, {});
  }

  /** Try all abilities in priority order. Returns true if one that takes time was ordered. */
  useSkills() {
    const { w, h } = this;
    if (h.silenced) return false;
    if (h.order?.type === 'cast') return true;
    for (const i of CAST_ORDER[h.type]) {
      const ab = h.abilities[i];
      if (!canCastNow(w, h, ab) || w.time < (ab.holdUntil ?? LONG_AGO)) continue;
      const o = SKILL_AI[ab.id](this, ab, this.target);
      if (!o || (o.t && !validTarget(w, h, ab, o.t))) continue;
      if (w.rng() > this.diff.cast) {
        ab.holdUntil = w.time + 0.9; // hesitate
        continue;
      }
      this.cast(ab, o);
      if (ab.target !== 'toggle' && ab.target !== 'autocast') return true;
    }
    return false;
  }

  useItems() {
    const { w, h, p } = this;
    if (h.muted || h.has(F.INVIS)) return false;
    for (const it of p.items) {
      if (!it || !ITEM_AI[it.id] || !canCastNow(w, h, it)) continue;
      const o = ITEM_AI[it.id](this, it, this.target);
      if (!o || (o.t && !validTarget(w, h, it, o.t))) continue;
      this.cast(it, o);
      if (it.target !== 'none') return true;
    }
    return this.placeWard();
  }

  placeWard() {
    const { w, h, p } = this;
    if (w.time < this.nextWard || this.foes.length) return false;
    const it = p.items.find((i) => i?.id === 'ward' || i?.id === 'sentry');
    if (!it || !it.ready(w, h)) return false;
    const spot = w.map.wards.find(([x, y]) => Math.hypot(x - h.x, y - h.y) < 1000
      && !w.units.some((u) => u.kind === K.WARD && u.team === h.team && !u.dead && Math.hypot(u.x - x, u.y - y) < 900));
    if (!spot) return false;
    this.nextWard = w.time + 20;
    this.cast(it, { x: spot[0], y: spot[1] });
    return true;
  }

  recover() {
    const { w, h } = this;
    const f = this.home;
    if (this.chaser && this.distTo(this.chaser) < 900 && this.useSkills()) return;
    const d = D(h, f);
    if (d < 700) {
      if (h.order) giveOrder(w, h, { type: 'stop' });
      return;
    }
    const alone = !this.foes.some((e) => D(e, h) < 1300) && this.calm(2.5);
    if (d > 3600 && alone && canCastNow(w, h, h.tp)) {
      this.cast(h.tp, { x: f.x, y: f.y });
      return;
    }
    this.go(f.x + (h.team === 0 ? 150 : -150), f.y + (h.team === 0 ? -150 : 150));
  }

  /** The closest friendly tower on the way home, otherwise the fountain. Who is to `stay` there is not sent on to the next one. */
  shelter(stay = false) {
    if (stay && this.refuge && !this.refuge.dead && this.distTo(this.refuge) < 700) return this.refuge;
    const f = this.home;
    const home = D(this.h, f);
    let best = f;
    let bd = Infinity;
    for (const b of this.w.buildings) {
      if (b.dead || b.team !== this.h.team || b.kind !== K.TOWER || D(b, f) > home - 250) continue;
      const d = this.distTo(b);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    this.refuge = best;
    return best;
  }

  retreat() {
    if (this.useSkills()) return;
    const f = this.home;
    const goal = this.shelter();
    if (goal === f || this.distTo(goal) > 260) {
      const a = Math.atan2(f.y - goal.y, f.x - goal.x);
      this.go(goal.x + Math.cos(a) * 160, goal.y + Math.sin(a) * 160);
    } else this.go(f.x, f.y);
  }

  backoff() {
    const { w, h } = this;
    const b = w.buildings.find((q) => !q.dead && q.target === h) ?? w.buildings.find((q) => !q.dead && q.team !== h.team && q.kind === K.TOWER && D(q, h) < TOWER_REACH + 100);
    if (!b) return;
    const f = this.home;
    const away = Math.atan2(h.y - b.y, h.x - b.x);
    const home = Math.atan2(f.y - h.y, f.x - h.x);
    const x = h.x + Math.cos(away) * 260 + Math.cos(home) * 260;
    const y = h.y + Math.sin(away) * 260 + Math.sin(home) * 260;
    const [px, py] = w.nav.nearestFree(x, y);
    this.go(px, py);
  }

  fight() {
    const { w, h } = this;
    const t = this.target;
    if (!t) return;
    if (!this.visibleFoe(t)) {
      const last = this.mind.seen.get(t);
      this.go(last.x, last.y);
      return;
    }
    if (this.useSkills()) return;
    const d = this.distTo(t) - t.radius - h.radius;
    const wait = h.nextAttack - w.time;
    if (this.diff.kite && !h.windup && wait > 0.2) {
      if (!h.melee && t.melee && d < Math.min(330, h.range * 0.6) && h.ms > 0) {
        // keep melee heroes at a distance between shots
        const a = Math.atan2(h.y - t.y, h.x - t.x);
        const x = h.x + Math.cos(a) * 170;
        const y = h.y + Math.sin(a) * 170;
        if (!w.nav.blockedAt(x, y)) {
          this.go(x, y);
          return;
        }
      } else if (t.moving && d > h.range * 0.6 && Math.cos(t.facing - Math.atan2(t.y - h.y, t.x - h.x)) > 0.3) {
        this.go(t.x, t.y);
        return;
      } else if (uphill(h, t) && d > 150 && this.hpPct > 0.4 && !this.underTower(t.x, t.y)) {
        // climb between two shots instead of missing from below
        this.go(t.x, t.y);
        return;
      }
    }
    if (h.has(F.SPIN)) this.go(t.x, t.y);
    else this.hit(t);
  }

  // --- objectives --------------------------------------------------------------------------------------------------

  objective() {
    const { w, task } = this;
    switch (task.type) {
      case 'retreat': this.wait(this.shelter(true)); return;
      case 'hunt': this.hunt(task); return;
      case 'follow': if (this.assist()) return; // falls through
      case 'gather': this.wait(task); return;
      case 'defend': this.guard(task); return;
      default:
    }
    if (this.grabRune()) return;
    const trap = trapSpot(this);
    if (trap) {
      this.cast(trap.ab, { x: trap.x, y: trap.y });
      return;
    }
    if (this.helping?.isBuilding && this.assist()) return;
    if (task.type === 'boss' && w.boss) {
      this.goBoss();
      return;
    }
    if (task.type === 'lane' && w.time > LANING_TIME * 0.6 && this.farmJungle()) return;
    this.playLane(task.lane ?? this.farmLane(), task.b);
  }

  /** Go to a place or a player and stay there. */
  wait({ x, y }) {
    const { w, h } = this;
    // everybody at another side
    const a = Math.atan2(this.home.y - y, this.home.x - x) + this.side * 0.7;
    if (Math.hypot(x - h.x, y - h.y) > 380) this.travel(x + Math.cos(a) * 230, y + Math.sin(a) * 230);
    else if (!this.lastHit() && !this.harass() && h.order?.type === 'attack') giveOrder(w, h, { type: 'stop' });
  }

  /** Attack what the player next to us attacks: a building, a monster or Roshan. Creeps are his, see lastHit(). */
  assist() {
    const { w, h, helping: t } = this;
    if (!t || t.heroic || t.kind === K.CREEP || !canAttack(w, h, t) || this.distTo(t) > 1300 || this.hpPct < 0.45) return false;
    if (t.kind === K.TOWER && (t.target === h || t.states & F.GLYPH)) return false;
    this.mode = 'push';
    this.sieging = t.isBuilding;
    if (!this.useSkills()) this.hit(t);
    return true;
  }

  /** Go after the enemy hero that a player pointed at, but not alone to the tower he stands at. */
  hunt({ x, y }) {
    const { h } = this;
    if (!this.underTower(x, y) || (this.mates.length > 1 && this.hpPct > 0.6)) this.travel(x, y);
    else {
      const a = Math.atan2(h.y - y, h.x - x);
      this.go(x + Math.cos(a) * 1000, y + Math.sin(a) * 1000);
    }
  }

  /** During farming phases, spread over the lanes. */
  farmLane() {
    const { w, mind } = this;
    if (w.time < LANING_TIME) return this.lane ?? 'mid';
    if (w.time > (this.rethinkLane ?? LONG_AGO)) {
      this.rethinkLane = w.time + 20 + w.rng() * 10;
      let bestScore = -Infinity;
      for (const lane of w.map.lanes) {
        const i = mind.lanes[lane];
        const taken = mind.brains.filter((b) => b !== this && !b.h.dead && b.lane === lane).length;
        const [x, y] = mind.at(lane, Math.max(0, i.enemy - 200));
        const score = -taken * 1.6 - this.distTo({ x, y }) / 4000 + (i.enemy < i.ownQ + 600 ? 1.2 : 0) + (lane === this.lane ? 0.5 : 0) + w.rng() * 0.5;
        if (score > bestScore) {
          bestScore = score;
          this.lane = lane;
        }
      }
    }
    return this.lane ?? 'mid';
  }

  grabRune() {
    const { w, h, mind } = this;
    if (!w.runes.length || this.hpPct < 0.45) return false;
    // with a single lane all runes lie off the way: one of the team at a time goes there while nothing else is to be done
    const far = single(w) && this.task.type === 'lane' && this.calm(4) && !this.foes.length && (!mind.runner || mind.runner === this || w.time > mind.runnerUntil);
    for (const r of w.runes) {
      const d = this.distTo(r);
      if (d > (far ? 2300 : 1100) || w.heroes.some((m) => m !== h && m.team === h.team && !m.dead && D(m, r) < d)) continue;
      if (this.foes.some((e) => D(e, r) < d * 0.8)) continue;
      if (d > 1100) Object.assign(mind, { runner: this, runnerUntil: w.time + 2 });
      this.go(r.x, r.y);
      return true;
    }
    return false;
  }

  /** Walk, or take a portal when the way is long. */
  travel(x, y) {
    const { w, h } = this;
    const d = Math.hypot(x - h.x, y - h.y);
    if (w.time > 25 && d > 3800 && !this.foes.length && this.calm(3) && canCastNow(w, h, h.tp)) {
      let bd = Infinity;
      for (const b of w.buildings) if (!b.dead && b.team === h.team) bd = Math.min(bd, Math.hypot(b.x - x, b.y - y));
      if (bd < d - 2600) {
        this.cast(h.tp, { x, y });
        return;
      }
    }
    this.go(x, y);
  }

  /** Go with our creeps, or up to a certain building. */
  playLane(lane, goal) {
    const { w, h, mind } = this;
    const info = mind.lanes[lane];
    const geo = w.map.geo[lane];
    const pr = geo.project(h.x, h.y);
    const myQ = mind.q(lane, pr.s);
    const contact = info.ally >= 0 && info.enemy - info.ally < 750;
    const gap = h.melee ? 150 : Math.min(h.range * 0.8, 520);

    let stand;
    if (contact) stand = Math.min(info.enemy - gap, info.ally + 60);
    else if (info.enemy < info.ownQ + 700) stand = Math.min(info.enemy - gap, info.ownQ - 60); // meet them at our tower
    else if (info.ally > info.ownQ - 100) stand = info.ally - 140;
    else stand = info.ownQ - 160;

    // buildings
    const foe = goal && !goal.dead ? goal : info.next;
    const foeQ = foe === info.next ? info.nextQ : foe?.s === undefined ? geo.length + 400 : mind.q(lane, foe.s);
    if (foe) {
      const cover = w.units.filter((c) => c.kind === K.CREEP && !c.dead && c.team === h.team && D(c, foe) < TOWER_REACH).length;
      const dB = this.distTo(foe) - foe.radius - h.radius;
      const safe = this.ratio > 0.9 || !this.foes.length;
      const strong = !(foe.states & F.GLYPH) && w.time > this.shyUntil && (cover >= 2 || (cover >= 1 && foe.hp < foe.maxHp * 0.25) || (this.mates.length >= 3 && cover >= 1));
      if (strong && safe && this.hpPct > 0.4 && dB < 1100 && canAttack(w, h, foe) && foe.target !== h) {
        const creepClose = this.creepsNear(h.x, h.y, h.range + 150).length;
        if (creepClose < 3 || foe.hp < foe.maxHp * 0.3 || this.mates.length >= 2) {
          this.sieging = true;
          if (this.useSkills()) return;
          this.hit(foe);
          return;
        }
      }
      const edge = foe.kind === K.TOWER ? foeQ - TOWER_REACH - 190 : foeQ - 700;
      // attacking as a group: hold the ground that was won until the next creeps come, instead of going back to meet them
      if (this.task.type === 'push' && !contact && this.mates.length && this.hpPct > 0.5) stand = Math.max(stand, Math.min(myQ, edge));
      if (foe.kind === K.TOWER ? !(strong && safe) : cover === 0) stand = Math.min(stand, edge);
    }
    stand = clamp(this.careful(lane, stand, info), 0, geo.length);
    const [cx, cy] = mind.at(lane, stand);
    const [ax, ay] = mind.at(lane, Math.min(geo.length, stand + 60));
    const a = Math.atan2(ay - cy, ax - cx);
    const wide = single(w) ? 125 : 75; // five of them need more room than two
    const x = cx - Math.sin(a) * this.side * wide;
    const y = cy + Math.cos(a) * this.side * wide;
    const d = Math.hypot(x - h.x, y - h.y);

    if (d > 1500) {
      if (this.travelCreeps()) return;
      this.travel(x, y);
      return;
    }
    if (this.lastHit()) return;
    if (this.harass()) return;
    if (this.pushing || info.enemies > info.allies + 1) {
      const c = this.creepsNear(h.x, h.y, h.range + 260).sort((p, q) => p.hp - q.hp)[0];
      if (c && !this.underTowerAlone(c)) {
        this.mode = 'push';
        if (this.useSkills()) return;
        this.hit(c);
        return;
      }
    }
    if (d > 90) this.go(x, y);
    else if (h.order?.type === 'move') giveOrder(w, h, { type: 'stop' });
    // step out of a tower's range even when the stand point is reached
    if (myQ > foeQ - TOWER_REACH - 120 && foe?.kind === K.TOWER && stand < myQ - 100) this.go(x, y);
  }

  /** Too many enemies at the front: wait further back until enough of us are there. */
  careful(lane, stand, info) {
    const { w, h, mind } = this;
    const [x, y] = mind.at(lane, clamp(stand, 0, w.map.geo[lane].length));
    const theirs = mind.power(mind.foesAt(x, y, 1500, 6));
    const ours = power(w, h) + mind.power(this.mates.filter((m) => m.hp > m.maxHp * 0.35));
    this.waiting = theirs > ours * this.diff.courage * (this.waiting ? 0.95 : 1.25);
    return this.waiting ? Math.min(stand, Math.max(info.ownQ - 150, stand - 900)) : stand;
  }

  /** Stay at a place and kill what comes close. */
  guard({ x, y }) {
    const { h } = this;
    const d = Math.hypot(x - h.x, y - h.y);
    if (d > 1500) {
      this.travel(x, y);
      return;
    }
    if (this.lastHit() || this.harass()) return;
    const c = this.creepsNear(x, y, 1000).sort((p, q) => this.distTo(p) - this.distTo(q))[0];
    if (c && !this.underTowerAlone(c)) {
      this.mode = 'push';
      if (!this.useSkills()) this.hit(c);
      return;
    }
    // on the side of our base, spread out a little
    const f = this.home;
    const a = Math.atan2(f.y - y, f.x - x) + this.side * 0.5;
    if (d > 330) this.go(x + Math.cos(a) * 220, y + Math.sin(a) * 220);
  }

  /** Would the tower shoot at us if we went for this creep? */
  underTowerAlone(c) {
    if (!this.underTower(c.x, c.y, -60)) return false;
    if (this.fortified(c.x, c.y)) return this.distTo(c) > this.h.range + this.h.radius + c.radius; // from outside it is all right
    return !this.w.units.some((u) => u.kind === K.CREEP && !u.dead && u.team === this.h.team && D(u, c) < 500);
  }

  /** Kill creeps that happen to be right next to the road. Monsters of the jungle give up when they are ignored. */
  travelCreeps() {
    const c = this.creepsNear(this.h.x, this.h.y, this.h.range + 150).find((q) => q.kind === K.CREEP);
    if (!c || this.task.p || this.foes.length || this.underTowerAlone(c)) return false;
    this.hit(c);
    return true;
  }

  /** Time the killing blow on dying creeps; deny our own. */
  lastHit() {
    const { w, h, diff } = this;
    if (h.has(F.DISARM)) return false;
    if (h.windup && h.windup.t.kind === K.CREEP) return true;
    const reach = h.range + h.radius;
    let best = null;
    let bestScore = 0;
    let soon = null;
    for (const c of w.units) {
      if (c.kind !== K.CREEP || c.dead) continue;
      const own = c.team === h.team;
      const d = this.distTo(c) - c.radius;
      if (d > reach + 330 || (own && c.hp > c.maxHp * 0.5) || c === this.helping || !canAttack(w, h, c)) continue; // what a player next to us attacks is his
      const eta = h.atkPoint + 0.08 + Math.max(0, h.nextAttack - w.time) + Math.max(0, d - reach) / Math.max(150, h.ms) + (h.melee ? 0 : Math.min(d, reach) / h.base.projSpeed);
      const left = c.hp - this.incoming(c) * eta * diff.lastHit;
      const dmg = (h.dmgMin + h.bonusDmg + h.creepDmg) * armorMul(c.armor) * (c.type === 'siege' ? 0.6 : 1) * (diff.lastHit < 1 ? 0.8 + w.rng() * 0.6 * (1.4 - diff.lastHit) : 0.98);
      if (left <= dmg && left > -dmg * 0.6 && !this.underTowerAlone(c)) {
        const score = (own ? 0.5 : c.gold / 40 + 0.5) + (1 - left / dmg) * 0.3;
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      } else if (!own && left < dmg * 2.6 && (!soon || c.hp < soon.hp)) soon = c;
    }
    if (best) {
      this.hit(best);
      return true;
    }
    // walk into position for the next one, unless that is dangerous
    if (soon && !this.pushing && this.ratio > 0.9 && !this.underTower(soon.x, soon.y)) {
      const d = this.distTo(soon) - soon.radius;
      if (d > reach - 20) {
        const a = Math.atan2(h.y - soon.y, h.x - soon.x);
        this.go(soon.x + Math.cos(a) * (reach + soon.radius - 40), soon.y + Math.sin(a) * (reach + soon.radius - 40));
        return true;
      }
    }
    return false;
  }

  /** Damage per second a creep is currently taking from others. */
  incoming(c) {
    let dps = 0;
    for (const u of this.w.units) {
      if (u.dead || u === this.h || u.team === c.team) continue;
      const t = u.isHero ? u.order?.t ?? u.autoTarget : u.target;
      if (t === c && Math.hypot(u.x - c.x, u.y - c.y) < u.range + 110) dps += u.avgDamage / u.atkInterval;
    }
    for (const b of this.w.buildings) if (b.target === c && !b.dead) dps += b.avgDamage / b.atkInterval;
    return dps * armorMul(c.armor);
  }

  harass() {
    const { h } = this;
    if (this.hpPct < 0.5 || this.ratio < 0.85) return false;
    const t = this.foes.find((e) => this.distTo(e) < Math.max(h.range + 120, 700) && !e.invuln && !this.underTower(e.x, e.y));
    if (!t) return false;
    this.target = t;
    this.mode = 'harass';
    if (this.useSkills()) return true;
    const d = this.distTo(t) - t.radius - h.radius;
    // trade blows only when the enemy wave is not going to punish it
    if (d < h.range + 40 && this.w.time >= h.nextAttack && this.creepsNear(h.x, h.y, 450).length <= 2 && this.hpPct > t.hp / t.maxHp - 0.15) {
      this.hit(t);
      return true;
    }
    return false;
  }

  farmJungle() {
    const { w, h, mind } = this;
    if (SUPPORTS.has(h.type) && h.level < 9) return false;
    if (this.hpPct < 0.5) return false;
    let camp = this.camp;
    const alive = (c) => c.units.some((u) => !u.dead);
    if (!camp || !alive(camp) || w.time > this.campUntil) {
      camp = null;
      // creeps in our lane come first
      const lane = mind.lanes[this.farmLane()];
      const [lx, ly] = mind.at(this.lane ?? 'mid', Math.max(0, Math.min(lane.enemy, lane.nextQ) - 200));
      if (lane.enemies > 0 && this.distTo({ x: lx, y: ly }) < 2200) return false;
      let bd = single(w) ? 2200 : 2750; // he goes no further for a camp
      for (const c of w.camps) {
        const need = { small: 3, medium: 6, large: 8, ancient: 13 }[c.type];
        if (c.side !== h.team || h.level < need || !alive(c) || mind.brains.some((b) => b !== this && b.camp === c)) continue;
        const d = this.distTo(c);
        if (d < bd) {
          bd = d;
          camp = c;
        }
      }
      this.camp = camp;
      this.campUntil = w.time + 30;
    }
    if (!camp) return false;
    const t = camp.units.filter((u) => !u.dead).sort((a, b) => a.hp - b.hp)[0];
    const hidden = single(w) && !w.vision.canSee(h.team, t); // these camps lie behind trees, and nobody can attack what he does not see
    if (this.distTo(camp) > 600 || hidden) this.go(camp.x, camp.y);
    else {
      this.mode = 'push';
      this.pushing = true;
      if (!this.useSkills()) this.hit(t);
    }
    return true;
  }

  goBoss() {
    const { w, h } = this;
    const { boss } = w;
    const pit = w.map.pits.find((q) => Math.hypot(q.x - boss.home[0], q.y - boss.home[1]) < 50);
    const ready = w.heroes.filter((m) => m.team === h.team && !m.dead && D(m, boss) < 1100).length;
    if (this.distTo(boss) < 1000 && (ready >= 3 || boss.hp < boss.maxHp * 0.5)) {
      if (this.useSkills()) return;
      this.hit(boss);
    } else this.travel(pit.ex + this.side * 40, pit.ey - this.side * 40);
  }

  /** Does an enemy hero turn invisible? */
  facesStealth() {
    return this.w.heroes.some((e) => e.team !== this.h.team && (e.abilities.some((ab) => ab.id === 'change_colour' && ab.level) || e.player.items.some((it) => it?.id === 'shadow_blade')));
  }

  shop() {
    const { w, p, h } = this;
    autoShop(w, p);
    const has = (id) => p.items.some((i) => i?.id === id) || p.stash.some((i) => i.id === id);
    const room = p.items.includes(null);
    if (SUPPORTS.has(h.type) && w.time > (this.wardShop ?? 150) && room && p.gold > 200 && !has('ward')) {
      this.wardShop = w.time + 260;
      buy(w, p, 'ward');
    }
    if (w.time > (this.dustShop ?? 400) && room && p.gold > 350 && !has('dust') && (SUPPORTS.has(h.type) || h.level > 12) && this.facesStealth()) {
      this.dustShop = w.time + 120;
      buy(w, p, 'dust');
    }
    if (w.time < 780 && w.time > 60 && room && p.gold >= 160 && this.hpPct < 0.5 && !has('salve') && !h.buff('salve') && !this.recovering) buy(w, p, 'salve');
  }
}

/** Attach bots to every player flagged as one. */
export function addBot(w, player, difficulty) {
  player.brain = new BotBrain(w, player, difficulty);
  player.income = player.brain.diff.income ?? 1;
  return player.brain;
}
