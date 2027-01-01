// Turns orders into behaviour: walking, attacking, casting and channelling.
//
// Orders: { type: 'move', x, y } | { type: 'attack', t } | { type: 'amove', x, y } | { type: 'follow', t }
//         { type: 'cast', ab, t?, x?, y? } | { type: 'stop' } | { type: 'hold' }
import { F, K, LONG_AGO } from '../../shared/constants.js';
import { angleDiff } from '../../shared/util.js';
import { detour } from './avoid.js';
import { breakStealth } from './buffs.js';
import { canAttack, performAttack, updateMotion } from './combat.js';
import { spellBlocked } from './itemfx.js';

const MAX_QUEUE = 12;
const isInstant = (ab) => ab.castPoint === 0 && !ab.def.channel && (ab.target === 'none' || ab.target === 'toggle' || ab.target === 'autocast');

export function giveOrder(w, u, o, queue = false) {
  if (u.dead) return;
  if (o.type === 'cast' && isInstant(o.ab)) {
    // toggles and instant self-buffs never disturb what the unit is doing
    if (o.ab.target === 'autocast') o.ab.on = o.ab.level > 0 && !o.ab.on; // only a switch: it works while the ability cools down, too
    else if (canCastNow(w, u, o.ab) && !(u.channel && o.ab.target === 'none')) finishCast(w, u, o);
    return;
  }
  if (u.channel?.onOrder?.(o)) return;
  if (queue && (u.order || u.cast || u.channel)) {
    if (u.queue.length < MAX_QUEUE) u.queue.push(o);
    return;
  }
  u.queue.length = 0;
  if (u.channel) u.endChannel(false);
  u.cast = null;
  if (u.windup && !(o.type === 'attack' && o.t === u.windup.t)) u.windup = null;
  if (o.type === 'stop') {
    u.order = null;
    u.moving = false;
    u.idleSince = w.time + 0.7; // give the player a moment before auto-attacking again
    return;
  }
  u.order = o;
  u.path = null;
}

function orderDone(w, u) {
  u.order = u.queue.shift() ?? null;
  u.path = null;
  u.moving = false;
  u.idleSince = w.time;
  u.autoTarget = null;
}

/** Turn towards an angle; returns the remaining difference. */
function turn(u, angle, dt) {
  const d = angleDiff(u.facing, angle);
  const max = u.base.turn * dt;
  if (Math.abs(d) <= max) {
    u.facing = angle;
    return 0;
  }
  u.facing += Math.sign(d) * max;
  if (u.facing > Math.PI) u.facing -= Math.PI * 2;
  else if (u.facing < -Math.PI) u.facing += Math.PI * 2;
  return Math.abs(d) - max;
}

/** Notices when a walking unit gets nowhere: true for a second after it covered almost no ground. */
function blocked(w, u) {
  const q = (u.walk ??= { t: w.time, x: u.x, y: u.y, until: LONG_AGO });
  const dt = w.time - q.t;
  if (dt >= 0.4) {
    // a longer gap means that the unit did something else in between
    if (dt < 0.6 && u.moving && Math.hypot(u.x - q.x, u.y - q.y) < u.ms * dt * 0.25) {
      q.until = w.time + 1;
      u.path = null;
    }
    q.t = w.time;
    q.x = u.x;
    q.y = u.y;
  }
  return w.time < q.until;
}

/** Walk towards a point. Returns true once within `stop` units (or as close as terrain allows). */
export function steer(w, u, gx, gy, stop, dt) {
  const d = Math.hypot(gx - u.x, gy - u.y);
  if (d <= stop) {
    u.moving = false;
    u.path = null;
    return true;
  }
  if (u.ms <= 0) {
    u.moving = false;
    return false;
  }
  const { nav } = w;
  const giveWay = !u.flying && blocked(w, u);
  let p = u.path;
  if (u.flying) {
    p = u.path = { pts: [[gx, gy]], i: 0, gx, gy, direct: true, v: 0, next: Infinity };
  } else {
    const moved = p ? Math.hypot(gx - p.gx, gy - p.gy) : 0;
    const stale = !p || ((p.v !== nav.version || moved > (p.direct ? 1 : Math.max(60, d * 0.15))) && w.time >= p.next);
    if (stale) {
      const direct = nav.lineClear(u.x, u.y, gx, gy);
      const pts = direct ? [[gx, gy]] : nav.findPath(u.x, u.y, gx, gy);
      p = u.path = { pts, i: 0, gx, gy, direct, v: nav.version, next: w.time + (direct ? 0.12 : 0.35 + d / 12000) };
    } else if (p.direct && moved > 1) {
      p.pts[0] = [gx, gy];
    }
  }
  let wp = p.pts[p.i];
  while (wp && Math.hypot(wp[0] - u.x, wp[1] - u.y) < 10) wp = p.pts[++p.i];
  if (!wp) {
    // end of a partial path: the goal itself cannot be reached
    u.moving = false;
    if (p.next <= w.time) u.path = null;
    return true;
  }
  if (!u.flying) {
    // somebody stands in the way: go around
    if (w.time >= (p.look ?? LONG_AGO) || (p.around && Math.hypot(p.around[0] - u.x, p.around[1] - u.y) < 6)) {
      p.look = w.time + (u.isHero ? 0.15 : 0.3);
      p.around = detour(w, u, wp[0], wp[1], giveWay);
    }
    if (p.around === true) {
      u.moving = false;
      if (p.i < p.pts.length - 1) p.i++;
      return p.i >= p.pts.length - 1;
    }
    if (p.around) wp = p.around;
  }
  const dx = wp[0] - u.x;
  const dy = wp[1] - u.y;
  const left = Math.hypot(dx, dy);
  if (left < 0.5) {
    u.moving = false;
    return false;
  }
  if (turn(u, Math.atan2(dy, dx), dt) > 0.9) {
    u.moving = false;
    return false;
  }
  const step = Math.min(u.ms * dt, left);
  let nx = u.x + (dx / left) * step;
  let ny = u.y + (dy / left) * step;
  if (!u.flying && nav.blockedAt(nx, ny)) {
    if (!nav.blockedAt(nx, u.y)) ny = u.y;
    else if (!nav.blockedAt(u.x, ny)) nx = u.x;
    else {
      if (nav.blockedAt(u.x, u.y)) [nx, ny] = nav.nearestFree(u.x, u.y);
      else [nx, ny] = [u.x, u.y];
      p.next = 0;
      p.v = -1; // re-plan
    }
  }
  u.x = nx;
  u.y = ny;
  u.moving = true;
  return false;
}

/** Chase and attack a target. Returns false when the target is no longer valid. */
export function attackTarget(w, u, t, dt, chase = true) {
  if (!canAttack(w, u, t)) {
    u.windup = null;
    return false;
  }
  const d = Math.hypot(t.x - u.x, t.y - u.y) - t.radius - u.radius;
  const angle = Math.atan2(t.y - u.y, t.x - u.x);
  if (u.windup) {
    if (u.windup.t !== t || d > u.range + 200 || (u.states & F.DISARM)) u.windup = null;
    else {
      turn(u, angle, dt);
      u.moving = false;
      u.windup.left -= dt;
      if (u.windup.left <= 0) {
        u.nextAttack = u.windup.start + u.atkInterval;
        u.windup = null;
        performAttack(w, u, t);
      }
      return true;
    }
  }
  if (d > u.range) {
    if (chase) steer(w, u, t.x, t.y, u.range + t.radius + u.radius - 4, dt);
    else u.moving = false;
    return true;
  }
  u.moving = false;
  u.path = null;
  if (turn(u, angle, dt) < 0.25 && w.time >= u.nextAttack && !(u.states & F.DISARM)) {
    u.windup = { t, left: u.atkPoint, start: w.time };
    w.ev(['a', u.id, t.id, Math.round(u.atkPoint * 1000), Math.round(u.atkInterval * 1000)], u.x, u.y);
  }
  return true;
}

/** Best thing to hit nearby: units before buildings, closest first. asleep: camps that nobody has attacked yet, too; only: which units to look at */
export function acquire(w, u, radius, { buildings = true, creeps = true, heroesFirst = false, asleep = false, only = null } = {}) {
  let best = null;
  let bestScore = Infinity;
  for (const t of w.units) {
    if (t.dead || t.team === u.team || t.kind === K.WARD || t.kind === K.COURIER) continue;
    if (t.kind === K.NEUTRAL && !t.awake && !asleep) continue;
    if (only && !only(t)) continue;
    if (!creeps && !t.isHero) continue;
    const d = Math.hypot(t.x - u.x, t.y - u.y) - t.radius - u.radius;
    if (d > radius) continue;
    const score = d + (heroesFirst && !t.isHero ? 2000 : 0) + (t.kind === K.NEUTRAL ? 300 : 0);
    if (score < bestScore && canAttack(w, u, t)) {
      best = t;
      bestScore = score;
    }
  }
  if (best || !buildings) return best;
  for (const t of w.buildings) {
    if (t.dead || t.team === u.team) continue;
    const d = Math.hypot(t.x - u.x, t.y - u.y) - t.radius - u.radius;
    if (d > radius || d >= bestScore) continue;
    if (canAttack(w, u, t)) {
      best = t;
      bestScore = d;
    }
  }
  return best;
}

// --- casting -----------------------------------------------------------------------------------------

export function canCastNow(w, u, ab) {
  if (u.dead) return false;
  if (ab.isItem ? u.muted : u.silenced) return false; // silences do not stop items
  if (u.motion || u.omni) return false;
  if (ab.id === 'tp' && (u.states & F.ROOT)) return false;
  return ab.ready(w, u);
}

/** Is `t` a legal target for the ability? `aiming`: a `keepsAim` ability that has started does not lose its target in the fog. */
export function validTarget(w, u, ab, t, aiming = false) {
  if (!t || t.dead || t.isBuilding || t.untargetable || t.kind === K.WARD || t.summoned) return false;
  const on = ab.def.on ?? ab.def.active?.on;
  const ally = t.team === u.team;
  if (on === 'enemy' && ally) return false;
  if (on === 'ally' && !ally) return false;
  if (on === 'enemyOrSelf' && ally && t !== u) return false;
  if (on === 'any' && t === u && !ab.isItem) return false;
  if (!ally) {
    if (t.states & F.INVULN) return false;
    if ((t.states & F.IMMUNE) && !ab.def.pierce) return false;
    if (t.kind === K.COURIER) return false;
    if (t.kind === K.BOSS && ab.def.on === 'enemy' && (ab.id === 'devour' || ab.id === 'hex' || ab.id === 'hex_scythe')) return false;
    if (!w.vision.canSee(u.team, t) && !(aiming && !invisibleTo(w, u.team, t))) return false;
  }
  return true;
}

const invisibleTo = (w, team, t) => t.hidden && !t.revealedTo(team) && !w.vision.detected(team, t);

function castRange(u, ab) {
  return ab.castRange + (ab.isItem ? 0 : u.castRangeBonus);
}

function updateCastOrder(w, u, o, dt) {
  const { ab } = o;
  if (!canCastNow(w, u, ab)) return orderDone(w, u);
  let x;
  let y;
  let reach = castRange(u, ab);
  if (ab.target === 'unit') {
    if (!validTarget(w, u, ab, o.t)) return orderDone(w, u);
    ({ x, y } = o.t);
    reach += o.t.radius + u.radius;
  } else if (ab.target === 'point' || ab.target === 'dir') {
    ({ x, y } = o);
  }
  if (x !== undefined) {
    const d = Math.hypot(x - u.x, y - u.y);
    if (ab.target !== 'dir' && !ab.anywhere && d > reach + 1) {
      steer(w, u, x, y, reach, dt);
      return;
    }
    u.moving = false;
    if (o.t !== u && d > 5 && !ab.anywhere && !ab.def.noTurn && turn(u, Math.atan2(y - u.y, x - u.x), dt) > 0.12) return;
  }
  u.moving = false;
  u.windup = null;
  u.cast = { ab, o, left: ab.castPoint };
  w.ev(['c', u.id, ab.id, Math.round(ab.castPoint * 1000), o.t ? o.t.id : 0, Math.round(x ?? u.x), Math.round(y ?? u.y)], u.x, u.y);
  if (ab.castPoint <= 0) advanceCast(w, u, 0);
}

function advanceCast(w, u, dt) {
  const c = u.cast;
  c.left -= dt;
  // The caster does not turn after a target his team cannot see: that would tell where it went.
  if (c.o.t && c.o.t !== u && w.vision.canSee(u.team, c.o.t)) turn(u, Math.atan2(c.o.t.y - u.y, c.o.t.x - u.x), dt);
  if (c.left > 0) return;
  u.cast = null;
  const { ab, o } = c;
  let ok = canCastNow(w, u, ab);
  if (ok && ab.target === 'unit') {
    ok = validTarget(w, u, ab, o.t, ab.def.keepsAim)
      && Math.hypot(o.t.x - u.x, o.t.y - u.y) <= castRange(u, ab) + o.t.radius + u.radius + 250;
  }
  if (u.order === o) orderDone(w, u);
  if (ok) finishCast(w, u, o);
}

function finishCast(w, u, o) {
  const { ab } = o;
  const impl = w.implOf(ab);
  if (!impl) return;
  if (impl.check && !impl.check(w, u, ab, o)) return;
  if (ab.target === 'toggle') {
    ab.on = !ab.on;
    ab.cdEnd = w.time + ab.cooldown(u);
    impl.toggle?.(w, u, ab, ab.on);
    if (ab.on) w.ev(['k', u.id, ab.id], u.x, u.y);
    return;
  }
  if (ab.id !== 'phase_boots' && ab.id !== 'power_treads') breakStealth(w, u);
  u.mana -= ab.manaCost;
  const cd = ab.cooldown(u);
  ab.cdTotal = cd;
  ab.cdEnd = w.time + cd;
  if (ab.def.charges && !ab.isItem) ab.spendCharge(w, u);
  const amp = u.spellAmp;
  if (ab.isUlt && u.ultAmp) u.spellAmp += u.ultAmp;
  const blocked = ab.target === 'unit' && o.t.team !== u.team && spellBlocked(w, o.t); // paid for, but nothing happens
  const ch = blocked ? null : impl.cast(w, u, ab, o);
  u.spellAmp = amp;
  if (ab.isItem) w.itemUsed(u, ab);
  else {
    w.ev(['k', u.id, ab.id], u.x, u.y);
    u.forEachMod('onCast', (m) => m.onCast(w, u, ab, m, o));
    w.chargeSticks(u);
  }
  if (ch && !u.dead && !u.stunned) {
    u.channel = { ab, left: ch.dur, dur: ch.dur, acc: 0, every: ch.every ?? 0.25, onTick: ch.onTick, onEnd: ch.onEnd, onOrder: ch.onOrder };
    u.moving = false;
  } else if (ch?.onEnd) ch.onEnd(false);
}

function updateChannel(w, u, dt) {
  const c = u.channel;
  c.left -= dt;
  c.acc += dt;
  while (c.acc >= c.every - 1e-6 && u.channel === c) {
    c.acc -= c.every;
    if (c.onTick && c.onTick() === false) {
      if (u.channel === c) u.endChannel(false);
      return;
    }
  }
  if (u.channel === c && c.left <= 0) u.endChannel(true);
}

// --- per-tick driver ---------------------------------------------------------------------------------------

/** Stuns, forced movement and taunts. Returns true when the unit has no control over itself. */
export function handleDisabled(w, u, dt) {
  if (u.motion) {
    u.moving = false;
    updateMotion(w, u, dt);
    return true;
  }
  if (u.states & (F.STUN | F.AIR)) {
    u.moving = false;
    return true;
  }
  if (u.omni) return true;
  if (u.states & F.TAUNT) {
    const b = u.buffs.find((q) => q.states & F.TAUNT);
    if (b?.src && attackTarget(w, u, b.src, dt)) return true;
  }
  return false;
}

export function updateOrders(w, u, dt) {
  if (handleDisabled(w, u, dt)) return;
  if (u.channel) {
    u.moving = false;
    updateChannel(w, u, dt);
    return;
  }
  if (u.cast) {
    u.moving = false;
    advanceCast(w, u, dt);
    return;
  }
  const o = u.order;
  if (!o) {
    idle(w, u, dt);
    return;
  }
  switch (o.type) {
    case 'move':
      if (steer(w, u, o.x, o.y, 8, dt)) orderDone(w, u);
      break;
    case 'attack': {
      if (o.t && !o.t.dead) {
        if (w.vision.canSee(u.team, o.t)) {
          o.lx = o.t.x;
          o.ly = o.t.y;
        } else if (o.lx !== undefined) {
          // lost sight: go to where it was last seen
          u.windup = null;
          if (steer(w, u, o.lx, o.ly, 40, dt)) orderDone(w, u);
          break;
        }
      }
      if (!attackTarget(w, u, o.t, dt)) orderDone(w, u);
      break;
    }
    case 'amove': {
      const cur = u.autoTarget;
      if (cur && (cur.isBuilding ? u.windup : true) && attackTarget(w, u, cur, dt)
        && Math.hypot(cur.x - u.x, cur.y - u.y) < Math.max(900, u.range + 400)) break;
      if (w.time >= (u.nextScan ?? LONG_AGO) || !cur) {
        u.nextScan = w.time + 0.2;
        u.autoTarget = acquire(w, u, Math.max(550, u.range + 120), { asleep: u.isHero });
        if (u.autoTarget && attackTarget(w, u, u.autoTarget, dt)) break;
      }
      if (steer(w, u, o.x, o.y, 12, dt)) orderDone(w, u);
      break;
    }
    case 'follow':
      if (!o.t || o.t.dead) orderDone(w, u);
      else steer(w, u, o.t.x, o.t.y, 170, dt);
      break;
    case 'hold': {
      u.moving = false;
      if (u.windup && attackTarget(w, u, u.windup.t, dt, false)) break;
      if (w.time >= (u.nextScan ?? LONG_AGO)) {
        u.nextScan = w.time + 0.15;
        u.autoTarget = acquire(w, u, u.range);
      }
      if (u.autoTarget) attackTarget(w, u, u.autoTarget, dt, false);
      break;
    }
    case 'cast':
      updateCastOrder(w, u, o, dt);
      break;
    default:
      orderDone(w, u);
  }
}

function idle(w, u, dt) {
  u.moving = false;
  if (!u.autoAttack) return;
  if (u.autoTarget && u.autoTarget.team !== u.team) {
    const far = Math.hypot(u.autoTarget.x - u.x, u.autoTarget.y - u.y) - u.range > 250;
    if (!far && attackTarget(w, u, u.autoTarget, dt)) return;
    u.autoTarget = null;
  }
  if (w.time < (u.idleSince ?? LONG_AGO) + 0.25 || w.time < (u.nextScan ?? LONG_AGO) || (u.states & F.INVIS)) return;
  u.nextScan = w.time + 0.2;
  u.autoTarget = acquire(w, u, u.range + 100, { heroesFirst: true });
}
