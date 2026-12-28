// Damage, healing, attacks, projectiles and forced movement.
import { F, K, UPHILL_MISS } from '../../shared/constants.js';
import { levelAt } from '../../shared/map.js';
import { angleDiff } from '../../shared/util.js';
import { breakStealth, removeBuff, removeBuffById } from './buffs.js';

export const armorMul = (a) => 1 - (0.06 * a) / (1 + 0.06 * Math.abs(a));
const DMG_CODE = { physical: 0, magic: 1, pure: 2 };

/** Hero that gets the credit for something a unit did (itself or its summoner). */
export const creditOf = (u) => (u ? (u.isHero ? u : u.owner) : null);

/** How effective an attacker type is against a target type. */
function attackMul(u, t) {
  if (t.isBuilding) {
    if (u.kind === K.CREEP) return u.type === 'siege' ? 2.5 : u.type === 'ranged' ? 0.5 : 0.7;
    return 0.6;
  }
  if (t.isHero && u.kind === K.CREEP && u.type !== 'siege') return 0.75;
  if (t.type === 'siege' && u.isHero) return 0.6;
  return 1;
}

/**
 * @param {object} o
 * @param {boolean} [o.attack] caused by an auto attack (no spell amplification, can be blocked)
 * @param {boolean} [o.pierce] ignores spell immunity
 * @param {boolean} [o.noAmp] not increased by spell amplification
 * @param {boolean} [o.nonLethal] leaves the target at 1 health
 * @param {boolean} [o.soft] slow wasting away: does not count as being hit (healing goes on, blink works)
 * @param {boolean} [o.pureHit] an attack that ignores armor
 * @returns {number} damage actually dealt
 */
export function dealDamage(w, src, t, amount, type, o = {}) {
  if (t.dead || !(amount > 0) || (t.states & F.INVULN)) return 0;
  if (type !== 'physical' && !o.pierce && (t.states & F.IMMUNE)) return 0;
  if (type === 'physical' && t.physImmune) {
    if (o.attack) w.ev(['m', t.id, 1], t.x, t.y);
    return 0;
  }
  if (t.isBuilding && (t.locked || (!o.attack && !o.building))) return 0;
  if (t.hitsToKill) amount = o.attack ? (creditOf(src)?.isHero ? t.maxHp / t.hitsToKill : 5) : 0; // wards, totems
  else {
    if (!o.attack && !o.noAmp && src) amount *= 1 + src.spellAmp / 100;
    if (type === 'physical') amount *= o.pureHit && t.armor > 0 ? 1 : armorMul(t.armor);
    else if (type === 'magic') amount *= 1 - t.mr;
    amount *= t.dmgTakenMul;
    if (t.isBuilding) {
      amount *= 1 + w.siege * 0.15;
      if (t.backdoor && src?.isHero) amount *= 0.3;
    }
    if (o.attack && t.block && w.rng() < 0.6) amount = Math.max(1, amount - (t.melee ? t.block : t.block / 2));
    if (o.attack && t.plate) amount = Math.max(amount * 0.15, amount - (src?.kind === K.CREEP || src?.kind === K.NEUTRAL ? t.plate / 2 : t.plate));
  }
  if (!(amount > 0)) return 0;

  for (const b of t.buffs.slice()) {
    if (!b.shield || (b.shieldType && b.shieldType !== type)) continue;
    const used = Math.min(b.shield, amount);
    b.shield -= used;
    amount -= used;
    if (b.shield <= 0) removeBuff(w, t, b);
    if (amount <= 0) {
      t.lastHit = w.time;
      return 0;
    }
  }
  if (o.nonLethal) amount = Math.min(amount, t.hp - 1);
  if (amount <= 0) return 0;

  const by = creditOf(src);
  const enemy = src && src.team !== t.team;
  t.hp -= amount;
  if (!o.soft) t.lastHit = w.time;
  if (enemy && o.soft) {
    if (by && t.isHero) {
      t.damagers.set(by, w.time);
      by.player.stats.heroDamage += amount;
      t.player.stats.damageTaken += amount;
    }
  } else if (enemy) {
    t.lastAttacker = src;
    if (t.isHero) {
      if (by || src.kind === K.TOWER || src.kind === K.FOUNTAIN || src.kind === K.BOSS) {
        t.lastHeroHit = w.time;
        removeBuffById(w, t, 'salve');
        removeBuffById(w, t, 'clarity');
        removeBuffById(w, t, 'bottle');
      }
      if (by) {
        t.damagers.set(by, w.time);
        by.player.stats.heroDamage += amount;
        // hurting an enemy hero makes nearby creeps and towers defend it
        if (o.attack || o.aggro) w.noteAggression(by, t);
      }
      t.player.stats.damageTaken += amount;
    } else if (t.isBuilding && by) by.player.stats.buildingDamage += amount;
    else if (t.kind === K.NEUTRAL || t.kind === K.BOSS) w.provokeCamp(t, by ?? src);
  }
  if ((by || t.heroic) && !(o.soft && amount < 1)) w.ev(['d', t.id, Math.round(amount), DMG_CODE[type], o.crit ? 1 : 0, src?.illusion ? src.id : by ? by.id : 0], t.x, t.y);

  if (src && !src.dead) {
    if (!o.attack && src.spellLifesteal && t.isHero && enemy) heal(w, src, src, (amount * src.spellLifesteal) / 100, true);
    if (t.reflect && enemy && !o.reflected && !src.isBuilding) {
      dealDamage(w, t, src, (amount * t.reflect) / 100, 'pure', { reflected: true, noAmp: true, pierce: false });
    }
  }
  t.forEachMod('onDamage', (m) => m.onDamage(w, t, src, amount, m));
  if (t.hp <= 0 && !t.dead) w.kill(t, src);
  return amount;
}

export function heal(w, src, t, amount, quiet = false) {
  if (t.dead || !(amount > 0) || t.hitsToKill || t.isBuilding) return 0;
  const before = t.hp;
  t.hp = Math.min(t.maxHp, t.hp + amount * t.healTakenMul);
  const done = t.hp - before;
  if (done > 0 && src?.isHero && t.isHero) src.player.stats.healing += done;
  if (!quiet && done >= 5) w.ev(['h', t.id, Math.round(done)], t.x, t.y);
  return done;
}

export function giveMana(t, amount) {
  if (!t.dead) t.mana = Math.min(t.maxMana, t.mana + amount);
}

// --- attacks ------------------------------------------------------------------------------------

/** Can `u` legally attack `t` (ignoring range)? */
export function canAttack(w, u, t) {
  if (!t || t.dead || t === u || (t.states & F.INVULN) || t.untargetable) return false;
  if (t.team === u.team) {
    // denying: own creeps below half health, own towers below 10%
    if (t.kind === K.CREEP) return t.hp < t.maxHp * 0.5;
    if (t.kind === K.TOWER) return t.hp < t.maxHp * 0.1;
    return false;
  }
  if (t.locked) return false; // building still protected by an outer one
  return u.team > 1 || w.vision.canSee(u.team, t);
}

/** Does `u` have to shoot up to higher ground to hit `t`? Only matters for ranged units; towers stand high enough. */
export const uphill = (u, t) => !u.melee && !u.isBuilding && !t.isBuilding && !t.hitsToKill && levelAt(t.x, t.y) > levelAt(u.x, u.y);

/** Launch one attack at a target (called when the wind-up finishes, or directly by spells). */
export function performAttack(w, u, t, o = {}) {
  const atk = {
    u, t, o, crit: 1, flat: 0, magic: 0, sure: !!o.sure, uphill: uphill(u, t), onHit: null,
    dmg: u.dmgMin + (u.dmgMax - u.dmgMin) * w.rng() + u.bonusDmg + (o.bonus ?? 0),
  };
  if (u.creepDmg && (t.kind === K.CREEP || t.kind === K.NEUTRAL)) atk.dmg += u.creepDmg;
  if (o.pct !== undefined) atk.dmg *= o.pct;
  if (u.illusion) atk.dmg *= u.dealt;
  u.forEachMod('onAttack', (m) => m.onAttack(w, u, t, atk, m));
  if (u.crits && !t.isBuilding) {
    for (const [chance, mult] of u.crits) {
      if (mult / 100 > atk.crit && w.rng() * 100 < chance) atk.crit = mult / 100;
    }
  }
  breakStealth(w, u);
  if (u.melee || o.instant) landAttack(w, atk);
  else {
    launchHoming(w, {
      src: u, t, speed: u.base.projSpeed, sprite: atk.sprite ?? u.base.proj, crit: atk.crit > 1,
      onHit: () => landAttack(w, atk),
    });
  }
}

function landAttack(w, atk) {
  const { u, t, o } = atk;
  if (t.dead || (t.states & F.INVULN)) return;
  const evade = 1 - (1 - t.evasion) * (1 - u.missChance);
  const miss = atk.uphill ? 1 - (1 - evade) * (1 - UPHILL_MISS) : evade;
  if (!atk.sure && !t.isBuilding && miss > 0) {
    const roll = w.rng();
    if (roll < miss) {
      w.ev(['m', t.id, roll < evade ? 0 : 2], t.x, t.y); // 2: only missed because of the high ground
      return;
    }
  }
  const raw = atk.dmg * atk.crit * attackMul(u, t) + atk.flat;
  atk.raw = raw;
  const dealt = dealDamage(w, u, t, raw, 'physical', { attack: true, crit: atk.crit > 1, pureHit: atk.pureHit });
  if (atk.magic && !t.dead) dealDamage(w, u, t, atk.magic, 'magic', { noAmp: true });
  if (dealt > 0 && !t.isBuilding && !u.dead) {
    if (u.lifesteal) heal(w, u, u, (dealt * u.lifesteal) / 100, true);
    if (u.cleave && u.melee && !o.noCleave) cleave(w, u, t, (raw * u.cleave) / 100);
  }
  atk.onHit?.forEach((fn) => fn());
  if (!u.dead) u.forEachMod('onHit', (m) => m.onHit(w, u, t, atk, m));
  if (!t.dead) t.forEachMod('onAttacked', (m) => m.onAttacked(w, t, u, atk, m));
}

function cleave(w, u, t, amount) {
  const a = Math.atan2(t.y - u.y, t.x - u.x);
  let any = false;
  for (const e of w.enemiesIn(u, u.x, u.y, 360)) {
    if (e === t || Math.abs(angleDiff(a, Math.atan2(e.y - u.y, e.x - u.x))) > 1.2) continue;
    dealDamage(w, u, e, amount, 'physical', { noAmp: true });
    any = true;
  }
  if (any) w.fx('cleave', u.x, u.y, { a: +a.toFixed(2), r: 340 });
}

// --- projectiles ----------------------------------------------------------------------------------

/** Homing projectile; `onHit(target)` runs on impact. Fizzles if the target dies or blinks away. */
export function launchHoming(w, o) {
  const p = { id: w.nextId++, homing: true, x: o.x ?? o.src.x, y: o.y ?? o.src.y, ...o };
  w.projectiles.push(p);
  w.ev(['p', p.id, o.sprite, o.src.id, o.t.id, Math.round(o.speed), Math.round(p.x), Math.round(p.y), o.crit ? 1 : 0], p.x, p.y, o.t.x, o.t.y);
  return p;
}

/**
 * Straight-line projectile. `onUnit(unit, p)` is called once per unit touched; return true to stop.
 * o: { src, x, y, angle, speed, range, width, widen?: how wide it is at the end, sprite, filter?, onUnit, onEnd? }
 */
export function launchLinear(w, o) {
  const p = {
    id: w.nextId++, homing: false, dx: Math.cos(o.angle), dy: Math.sin(o.angle), travelled: 0, touched: new Set(), ...o,
  };
  w.projectiles.push(p);
  w.ev(
    ['l', p.id, o.sprite, Math.round(p.x), Math.round(p.y), +o.angle.toFixed(3), Math.round(o.speed), Math.round(o.range), Math.round(o.width), o.src.id, Math.round(o.widen ?? o.width)],
    p.x, p.y, p.x + p.dx * o.range, p.y + p.dy * o.range,
  );
  return p;
}

export function updateProjectiles(w, dt) {
  const list = w.projectiles;
  if (list.length === 0) return;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    const step = p.speed * dt;
    if (p.homing) {
      const { t } = p;
      if (t.dead || p.lost) {
        p.done = true;
        w.ev(['pe', p.id], p.x, p.y);
        continue;
      }
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d <= step + t.radius * 0.6) {
        p.done = true;
        p.onHit(t);
      } else {
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
      }
      continue;
    }
    const move = Math.min(step, p.range - p.travelled);
    const mx = p.x + p.dx * move * 0.5;
    const my = p.y + p.dy * move * 0.5;
    const reach = (p.width + ((p.widen ?? p.width) - p.width) * ((p.travelled + move / 2) / p.range)) / 2;
    const hits = [];
    for (const u of w.units) {
      if (u.dead || p.touched.has(u) || u === p.src || u.untargetable || (u.states & F.INVULN)) continue;
      const rx = u.x - mx;
      const ry = u.y - my;
      const along = rx * p.dx + ry * p.dy;
      const side = Math.abs(rx * p.dy - ry * p.dx);
      if (side > reach + u.radius || Math.abs(along) > move * 0.5 + u.radius) continue;
      if (p.filter && !p.filter(u)) continue;
      hits.push([along, u]);
    }
    if (hits.length > 1) hits.sort((a, b) => a[0] - b[0]);
    p.x += p.dx * move;
    p.y += p.dy * move;
    p.travelled += move;
    for (const [, u] of hits) {
      p.touched.add(u);
      if (p.onUnit(u, p)) {
        p.done = true;
        w.ev(['pe', p.id, Math.round(u.x), Math.round(u.y)], p.x, p.y);
        break;
      }
    }
    if (!p.done && p.travelled >= p.range - 1) {
      p.done = true;
      p.onEnd?.(p);
    }
  }
  if (list.some((p) => p.done)) w.projectiles = w.projectiles.filter((p) => !p.done);
}

/** Homing projectiles lose a target that teleports. */
export function disjoint(w, u) {
  for (const p of w.projectiles) if (p.homing && p.t === u && !p.undodgeable) p.lost = true;
}

// --- forced movement ----------------------------------------------------------------------------------

/** Push a unit in a direction. While in motion it cannot act. */
export function knockback(w, u, angle, distance, duration, onEnd) {
  if (u.isBuilding || u.kind === K.WARD || distance <= 0) return;
  u.interrupt();
  u.motion = { vx: (Math.cos(angle) * distance) / duration, vy: (Math.sin(angle) * distance) / duration, t: duration, onEnd };
}

export function updateMotion(w, u, dt) {
  const m = u.motion;
  if (m.update) {
    if (m.update(dt)) endMotion(w, u, m);
    return;
  }
  const nx = u.x + m.vx * dt;
  const ny = u.y + m.vy * dt;
  m.t -= dt;
  if (!m.ghost && w.nav.blockedAt(nx, ny)) {
    endMotion(w, u, m);
    return;
  }
  u.x = nx;
  u.y = ny;
  if (m.t <= 0) endMotion(w, u, m);
}

function endMotion(w, u, m) {
  if (u.motion === m) u.motion = null;
  if (!u.flying) [u.x, u.y] = w.nav.nearestFree(u.x, u.y);
  u.path = null;
  m.onEnd?.();
}

/** Instantly relocate a unit (blink, teleport). */
export function blinkTo(w, u, x, y) {
  disjoint(w, u);
  [u.x, u.y] = w.nav.nearestFree(x, y);
  u.path = null;
  u.moving = false;
  u.blinked = w.tick;
}
