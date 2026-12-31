// Everything on the map that is not controlled by a player: lane creeps, towers, neutral camps, the boss.
import { DAWN, DUSK, F, K, LANES, NEUTRAL } from '../../shared/constants.js';
import { ANCIENTS, BARRACKS, BOSS_PITS, CAMPS, FOUNTAINS, LANE_GEO, TOWERS, footprint } from '../../shared/map.js';
import { addBuff } from './buffs.js';
import { canAttack, dealDamage, giveMana, heal, performAttack } from './combat.js';
import { fillBottles } from './economy.js';
import { acquire, attackTarget, handleDisabled, steer } from './orders.js';
import { Unit } from './unit.js';

// --- unit data ------------------------------------------------------------------------------------------

const LANE_CREEPS = {
  melee: { hp: 550, dmg: [19, 23], armor: 2, range: 95, bat: 1, atkPoint: 0.42, ms: 325, hpRegen: 0.5, gold: [36, 42], xp: 58, radius: 21, grow: [35, 3] },
  ranged: { hp: 300, dmg: [21, 26], armor: 0, range: 480, bat: 1, atkPoint: 0.45, ms: 325, hpRegen: 0.5, gold: [44, 52], xp: 70, radius: 19, proj: 'creepbolt', projSpeed: 900, grow: [25, 4] },
  siege: { hp: 900, dmg: [35, 46], armor: 0, range: 640, bat: 2.7, atkPoint: 0.6, ms: 325, gold: [66, 80], xp: 88, radius: 28, mr: 80, proj: 'boulder', projSpeed: 1000, grow: [60, 6] },
};
const SUPER = { melee: { hp: 700, dmg: [36, 44], armor: 3 }, ranged: { hp: 475, dmg: [41, 46], armor: 1 } };
const MEGA = { melee: { hp: 1270, dmg: [80, 90], armor: 3 }, ranged: { hp: 1015, dmg: [100, 110], armor: 1 } };

export const NEUTRAL_TYPES = {
  imp: { name: 'Kobold', hp: 240, dmg: [9, 11], bat: 1.35, ms: 290, gold: [9, 13], xp: 24, radius: 17 },
  imp_chief: { name: 'Kobold Foreman', hp: 420, dmg: [15, 18], armor: 1, ms: 290, gold: [22, 28], xp: 42, radius: 21 },
  harpy: { name: 'Harpy Scout', hp: 340, dmg: [22, 27], armor: 1, range: 420, proj: 'feather', projSpeed: 900, ms: 300, gold: [22, 28], xp: 50, radius: 18 },
  wolf: { name: 'Giant Wolf', hp: 480, dmg: [17, 20], armor: 1, bat: 1.25, ms: 345, gold: [18, 24], xp: 60, radius: 21 },
  wolf_alpha: { name: 'Alpha Wolf', hp: 640, dmg: [30, 35], armor: 3, bat: 1.35, ms: 345, gold: [36, 44], xp: 88, radius: 26, crit: [20, 200] },
  ogre: { name: 'Ogre Bruiser', hp: 850, dmg: [26, 31], bat: 1.5, ms: 275, gold: [24, 32], xp: 72, radius: 27 },
  ogre_mage: { name: 'Ogre Frostmage', hp: 650, dmg: [24, 28], range: 400, proj: 'frost', projSpeed: 850, ms: 275, gold: [42, 50], xp: 92, radius: 25 },
  bear: { name: 'Hellbear', hp: 1000, dmg: [42, 48], armor: 4, bat: 1.5, ms: 310, gold: [58, 70], xp: 119, radius: 30 },
  golem: { name: 'Ancient Granite Golem', hp: 1300, dmg: [52, 60], armor: 6, mr: 40, ms: 270, gold: [62, 74], xp: 130, radius: 31 },
  dragon: { name: 'Ancient Black Dragon', hp: 1900, dmg: [56, 68], armor: 4, mr: 50, range: 420, proj: 'fire', projSpeed: 900, ms: 300, gold: [130, 160], xp: 220, radius: 36 },
};
const CAMP_LINEUPS = {
  small: [['imp', 'imp', 'imp', 'imp_chief'], ['harpy', 'harpy', 'harpy']],
  medium: [['wolf', 'wolf', 'wolf_alpha'], ['ogre', 'ogre', 'ogre_mage']],
  large: [['bear', 'bear'], ['ogre', 'ogre_mage', 'bear']],
  ancient: [['dragon', 'golem', 'golem']],
};
const AGGRO_LEASH = 850;
const TOWER_THINK = 0.18; // seconds between target checks
const FOUNTAIN_REGEN = 0.09; // of max health and mana per second

const TOWER_STATS = {
  1: { hp: 1500, dmg: [92, 98], armor: 10 },
  2: { hp: 1900, dmg: [118, 126], armor: 13 },
  3: { hp: 2100, dmg: [140, 150], armor: 15 },
  4: { hp: 2200, dmg: [150, 160], armor: 17 },
};

const pick = (w, [a, b]) => a + Math.floor(w.rng() * (b - a + 1));

// --- spawning ----------------------------------------------------------------------------------------------

export function spawnBuildings(w) {
  const add = (o, size) => {
    const b = new Unit(w, o);
    b.cells = footprint(b.x, b.y, size);
    b.locked = false;
    b.backdoor = false;
    b.lastCreepNear = -99;
    w.nav.block(b.cells);
    w.addUnit(b);
    return b;
  };
  for (const t of TOWERS) {
    const s = TOWER_STATS[t.tier];
    const b = add({
      kind: K.TOWER, type: `tower${t.tier}`, name: `Tier ${t.tier} Tower`, team: t.team, x: t.x, y: t.y, radius: 70, trueSight: 700,
      base: { ...s, range: 650, bat: 1, atkPoint: 0.1, proj: 'tower', projSpeed: 850, turn: 1000 },
    }, 80);
    b.lane = t.lane;
    b.tier = t.tier;
  }
  for (const r of BARRACKS) {
    const b = add({
      kind: K.BARRACKS, type: r.type, name: r.type === 'melee' ? 'Melee Barracks' : 'Ranged Barracks', team: r.team, x: r.x, y: r.y, radius: 85,
      base: { hp: r.type === 'melee' ? 1700 : 1200, armor: r.type === 'melee' ? 14 : 9, hpRegen: 2 },
    }, 90);
    b.lane = r.lane;
  }
  for (const team of [DAWN, DUSK]) {
    w.ancients[team] = add({
      kind: K.ANCIENT, type: 'ancient', name: 'Ancient', team, x: ANCIENTS[team].x, y: ANCIENTS[team].y, radius: 130,
      base: { hp: 3800, armor: 13, hpRegen: 6 },
    }, 135);
    const f = add({
      kind: K.FOUNTAIN, type: 'fountain', name: 'Fountain', team, x: FOUNTAINS[team].x, y: FOUNTAINS[team].y, radius: 90, trueSight: 1200,
      base: { hp: 9999, dmg: [240, 260], range: 1150, bat: 0.4, atkPoint: 0.05, proj: 'fountain', projSpeed: 1600, turn: 1000 },
    }, 90);
    f.untargetable = true;
    w.fountains[team] = f;
  }
  updateLocks(w);
}

/** Outer buildings protect inner ones. Also derives which barracks bonuses are active. */
export function updateLocks(w) {
  for (const team of [DAWN, DUSK]) {
    const mine = w.buildings.filter((b) => b.team === team);
    const tower = (lane, tier) => mine.some((b) => !b.dead && b.kind === K.TOWER && b.lane === lane && b.tier === tier);
    const openLane = LANES.some((l) => !tower(l, 3));
    const t4 = mine.some((b) => !b.dead && b.kind === K.TOWER && b.tier === 4);
    for (const b of mine) {
      if (b.kind === K.TOWER) b.locked = b.tier === 4 ? !openLane : b.tier > 1 && tower(b.lane, b.tier - 1);
      else if (b.kind === K.BARRACKS) b.locked = tower(b.lane, 3);
      else if (b.kind === K.ANCIENT) b.locked = t4;
      else b.locked = true;
    }
    const enemy = 1 - team;
    let all = true;
    for (const lane of LANES) {
      for (const type of ['melee', 'ranged']) {
        const alive = mine.some((b) => !b.dead && b.kind === K.BARRACKS && b.lane === lane && b.type === type);
        w.superCreeps[enemy][lane][type] = !alive;
        if (alive) all = false;
      }
    }
    w.megaCreeps[enemy] = all;
  }
}

export function spawnWave(w) {
  w.wave++;
  const upgrades = Math.floor(w.time / 300 + w.siege);
  for (const team of [DAWN, DUSK]) {
    for (const lane of LANES) {
      const geo = LANE_GEO[lane];
      const dir = team === DAWN ? 1 : -1;
      const s0 = team === DAWN ? 0 : geo.length;
      const list = ['melee', 'melee', 'melee', 'ranged'];
      if (w.time > 900) list.push('melee');
      if (w.wave % 8 === 0) list.push('siege');
      list.forEach((type, i) => {
        const d = LANE_CREEPS[type];
        const isSuper = type !== 'siege' && w.superCreeps[team][lane][type];
        const over = type === 'siege' ? null : w.megaCreeps[team] ? MEGA[type] : isSuper ? SUPER[type] : null;
        const base = { ...d, ...(over ?? {}) };
        base.hp += d.grow[0] * upgrades;
        base.dmg = base.dmg.map((v) => v + d.grow[1] * upgrades);
        const [px, py] = geo.at(s0 - dir * (type === 'ranged' ? 60 : type === 'siege' ? 110 : 0));
        const [qx, qy] = geo.at(s0 + dir * 80);
        const a = Math.atan2(qy - py, qx - px);
        const side = type === 'melee' ? ((i % 4) - 1.5) * 52 : 0;
        const u = new Unit(w, {
          kind: K.CREEP, type, name: `${over ? (w.megaCreeps[team] ? 'Mega ' : 'Super ') : ''}${type[0].toUpperCase()}${type.slice(1)} Creep`,
          team, x: px - Math.sin(a) * side, y: py + Math.cos(a) * side, facing: a, radius: d.radius, base,
        });
        u.level = over ? (w.megaCreeps[team] ? 3 : 2) : 1;
        u.lane = lane;
        u.dir = dir;
        u.gold = pick(w, d.gold) * (over ? 0.6 : 1) + upgrades;
        u.xp = d.xp * (over ? 0.6 : 1);
        u.think = w.time + w.rng() * 0.3;
        w.addUnit(u);
      });
    }
  }
}

export function initCamps(w) {
  w.camps = CAMPS.map((c, i) => ({ ...c, id: i, units: [], foes: new Set(), variant: 0 }));
}

export function spawnNeutrals(w) {
  const minutes = Math.max(0, w.time / 60);
  for (const camp of w.camps) {
    // a camp only respawns when its clearing is completely empty (so camps can be stacked or blocked)
    if (w.units.some((u) => !u.dead && !u.flying && Math.hypot(u.x - camp.x, u.y - camp.y) < 400)) continue;
    const lineups = CAMP_LINEUPS[camp.type];
    const names = lineups[Math.floor(w.rng() * lineups.length)];
    names.forEach((type, i) => {
      const d = NEUTRAL_TYPES[type];
      const a = (i / names.length) * Math.PI * 2 + camp.id;
      const r = names.length > 1 ? 95 : 0;
      const scale = 1 + minutes * 0.012;
      const u = new Unit(w, {
        kind: K.NEUTRAL, type, name: d.name, team: NEUTRAL, x: camp.x + Math.cos(a) * r, y: camp.y + Math.sin(a) * r, facing: a, radius: d.radius,
        base: { range: 110, bat: 1.6, ...d, hp: d.hp * scale, dmg: d.dmg.map((v) => v * scale), hpRegen: 0.5 },
      });
      if (d.crit) u.mods.push({ crit: d.crit });
      u.recalc();
      u.home = [u.x, u.y];
      u.camp = camp;
      u.gold = pick(w, d.gold) * (1 + minutes * 0.015);
      u.xp = d.xp * (1 + minutes * 0.01);
      u.awake = false;
      camp.units.push(u);
      w.addUnit(u);
    });
    camp.units = camp.units.filter((u) => !u.dead);
  }
}

export function spawnBoss(w) {
  const pit = BOSS_PITS[(w.bossKills + w.bossSide) % 2]; // alternates between the two pits
  const m = Math.max(0, w.time / 60);
  const u = new Unit(w, {
    kind: K.BOSS, type: 'behemoth', name: 'Roshan', team: NEUTRAL, x: pit.x, y: pit.y, radius: 62, facing: Math.atan2(pit.ey - pit.y, pit.ex - pit.x),
    base: { hp: 4200 + 130 * m, dmg: [70 + 4 * m, 84 + 4 * m], armor: 14 + m * 0.3, mr: 45, range: 150, bat: 1.5, atkPoint: 0.5, ms: 290, hpRegen: 12 },
  });
  u.home = [pit.x, pit.y];
  u.camp = { id: -1, units: [u], x: pit.x, y: pit.y };
  u.gold = 250;
  u.xp = 0;
  u.awake = false;
  u.slamAt = 0;
  w.boss = u;
  w.addUnit(u);
}

// --- behaviour -------------------------------------------------------------------------------------------------

export function updateCreep(w, u, dt) {
  if (handleDisabled(w, u, dt)) return;
  const geo = LANE_GEO[u.lane];
  if (w.time >= u.think) {
    u.think = w.time + 0.22 + w.rng() * 0.08;
    const pr = geo.project(u.x, u.y);
    u.s = pr.s;
    const forced = u.aggro && w.time < u.aggro.until && canAttack(w, u, u.aggro.t) ? u.aggro.t : null;
    let t = u.target;
    if (forced) t = forced;
    else {
      const d = t ? Math.hypot(t.x - u.x, t.y - u.y) - t.radius - u.radius : Infinity;
      const keep = t && canAttack(w, u, t) && !t.isBuilding && d < Math.max(u.range + 40, 420);
      if (!keep || w.time > u.retarget) {
        t = pr.d > 750 ? null : acquire(w, u, 480);
        u.retarget = w.time + 1.2;
      }
    }
    if (t !== u.target) u.windup = null;
    u.target = t;
    if (!t) {
      const ahead = u.s + u.dir * 420;
      const end = u.dir > 0 ? geo.length : 0;
      if (Math.abs(end - u.s) < 260) {
        const a = ANCIENTS[1 - u.team];
        u.goal = [a.x, a.y];
      } else u.goal = geo.at(ahead);
    }
  }
  if (u.target && attackTarget(w, u, u.target, dt)) return;
  if (u.target) {
    u.target = null;
    u.think = 0;
  }
  if (u.goal) steer(w, u, u.goal[0], u.goal[1], 30, dt);
}

/** May a tower shoot at this unit from where it stands? */
const inReach = (w, u, t) => !t.dead && t.team !== u.team && t.team !== NEUTRAL && t.kind !== K.WARD && t.kind !== K.COURIER
  && Math.hypot(t.x - u.x, t.y - u.y) - t.radius - u.radius <= u.range && canAttack(w, u, t);

export function updateTower(w, u, dt) {
  if (u.dead) return;
  if (w.time >= u.think) {
    u.think = w.time + TOWER_THINK;
    if (!u.target || !inReach(w, u, u.target)) {
      u.target = null;
      let best = Infinity;
      for (const e of w.units) {
        if (!inReach(w, u, e)) continue;
        // creeps soak tower shots before heroes do
        const score = Math.hypot(e.x - u.x, e.y - u.y) + (e.isHero || e.illusion ? 5000 : 0);
        if (score < best) {
          best = score;
          u.target = e;
        }
      }
    }
    if (u.kind === K.FOUNTAIN) fountainAura(w, u);
    if (u.kind === K.TOWER && u.tier > 1) w.checkBackdoor(u);
  }
  const { target, nextAttack } = u;
  if (!target) return;
  attackTarget(w, u, target, dt, false);
  // while the buildings are fortified, every shot of a tower goes to all enemies in its reach at once
  if (u.nextAttack !== nextAttack && u.kind === K.TOWER && (u.states & F.GLYPH)) {
    for (const e of w.units) if (e !== target && inReach(w, u, e)) performAttack(w, u, e);
  }
}

function fountainAura(w, f) {
  for (const h of w.units) {
    if (h.team !== f.team || h.dead || Math.hypot(h.x - f.x, h.y - f.y) > 1150) continue;
    heal(w, f, h, h.maxHp * FOUNTAIN_REGEN * TOWER_THINK, true);
    giveMana(h, h.maxMana * FOUNTAIN_REGEN * TOWER_THINK);
    if (h.isHero) fillBottles(h.player);
  }
}

export function updateNeutral(w, u, dt) {
  if (handleDisabled(w, u, dt)) return;
  const [hx, hy] = u.home;
  const fromHome = Math.hypot(u.x - hx, u.y - hy);
  if (w.time >= u.think) {
    u.think = w.time + 0.25;
    if (!u.awake) {
      // a camp leaves everyone in peace until it is attacked (see provokeCamp in world.js), only Roshan minds visitors
      if (u.kind === K.BOSS) {
        for (const h of w.heroes) {
          if (!h.dead && !h.hidden && Math.hypot(h.x - u.x, h.y - u.y) < 160 && w.nav.lineClear(u.x, u.y, h.x, h.y, 1)) {
            wakeCamp(w, u, h);
            break;
          }
        }
      }
    } else if (fromHome > AGGRO_LEASH || !u.target || u.target.dead || !canAttack(w, u, u.target)
      || (Math.hypot(u.target.x - u.x, u.target.y - u.y) > 700) || w.time > u.calmAt) {
      let next = null;
      if (fromHome < AGGRO_LEASH && w.time <= u.calmAt) next = acquire(w, u, 450, { buildings: false, only: (t) => u.kind === K.BOSS || !t.isHero || u.camp.foes.has(t) });
      if (next) u.target = next;
      else {
        u.awake = false;
        u.target = null;
        u.returning = true;
        if (!u.camp.units.some((n) => n.awake)) u.camp.foes?.clear();
      }
    }
  }
  if (u.returning) {
    if (steer(w, u, hx, hy, 10, dt)) u.returning = false;
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.12 * dt);
    return;
  }
  if (u.awake && u.target) {
    if (u.kind === K.BOSS) bossSlam(w, u);
    attackTarget(w, u, u.target, dt);
  } else u.moving = false;
}

/** foes: who has attacked the camp. Heroes who only pass by are left alone, even while it fights. */
export function wakeCamp(w, u, attacker) {
  u.camp.foes?.add(attacker);
  for (const n of u.camp.units) {
    if (n.dead) continue;
    if (!n.awake || !n.target || n.target.dead) n.target = attacker;
    n.awake = true;
    n.returning = false;
    n.calmAt = w.time + 6;
  }
}

function bossSlam(w, u) {
  if (w.time < u.slamAt) return;
  const near = w.enemiesIn(u, u.x, u.y, 380);
  if (near.length === 0) return;
  u.slamAt = w.time + 9;
  w.fx('quake', u.x, u.y, { r: 380, c: '#d08a4a' });
  for (const e of near) {
    dealDamage(w, u, e, 130 + w.time / 12, 'magic');
    addBuff(w, e, { id: 'behemoth_slam', dur: 2, debuff: true, props: { msPct: -40, as: -40 } }, u);
  }
}

/** An enemy hero hit an allied hero: nearby creeps and towers switch to the aggressor. */
export function noteAggression(w, by, victim) {
  if (w.time - (by.lastAggro ?? -9) < 0.8) return;
  by.lastAggro = w.time;
  for (const c of w.units) {
    if (c.kind !== K.CREEP || c.dead || c.team !== victim.team) continue;
    if (Math.hypot(c.x - by.x, c.y - by.y) > 480 || (c.aggro && w.time < c.aggro.until + 1.5)) continue;
    c.aggro = { t: by, until: w.time + 2.3 };
    c.think = 0;
  }
  for (const b of w.buildings) {
    if ((b.kind !== K.TOWER && b.kind !== K.FOUNTAIN) || b.dead || b.team !== victim.team) continue;
    if (Math.hypot(b.x - by.x, b.y - by.y) - by.radius - b.radius > b.range) continue;
    if (Math.hypot(b.x - victim.x, b.y - victim.y) > b.range + 350) continue;
    if (!b.target?.isHero && canAttack(w, b, by)) {
      b.target = by;
      b.windup = null;
    }
  }
}
