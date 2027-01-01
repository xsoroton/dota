// Gold, experience, kills, respawns, the shop and couriers.
import { F, INVENTORY_SLOTS, K, LONG_AGO, MAX_LEVEL, SELL_RATIO, FULL_REFUND_TIME, SHOP_RADIUS, STASH_SLOTS, XP_TABLE, BUYBACK_COOLDOWN } from '../../shared/constants.js';
import { BUILDS_INTO, ITEMS, missingFor } from '../../shared/items.js';
import { clamp } from '../../shared/util.js';
import { MAX_ATTR_LEVEL } from '../../shared/heroes.js';
import { Item } from './ability.js';
import { creditOf } from './combat.js';
import { steer } from './orders.js';
import { Unit } from './unit.js';

const XP_RANGE = 1400;
const ASSIST_WINDOW = 17;
const COURIER_SPEED = 620;

// --- gold & experience ----------------------------------------------------------------------------------

/** at: the unit the gold was taken from. The number then rises over it instead of over the hero. */
export function addGold(w, p, amount, reason, at) {
  const g = Math.round(amount * w.settings.goldMul * p.income);
  p.gold += g;
  p.stats.goldEarned += g;
  if (reason && p.hero) {
    const d = ['g', p.hero.id, g, reason];
    // only what the team sees: a place hidden by the fog of war never leaves the server
    if (at && w.vision.canSee(p.team, at)) d.push(Math.round(at.x), Math.round(at.y));
    w.evTo(p, d);
  }
  return g;
}

export function addXp(w, h, amount) {
  if (h.level >= MAX_LEVEL) return;
  const xp = amount * w.settings.xpMul * h.player.income;
  h.xp += xp;
  h.player.stats.xpEarned += xp;
  while (h.level < MAX_LEVEL && h.xp >= XP_TABLE[h.level]) {
    h.level++;
    h.points++;
    h.modsDirty = true;
    w.ev(['lv', h.id, h.level], h.x, h.y);
  }
}

function shareXp(w, team, x, y, xp, always = []) {
  const near = w.heroes.filter((h) => h.team === team && !h.dead && (always.includes(h) || Math.hypot(h.x - x, h.y - y) < XP_RANGE));
  for (const h of near) addXp(w, h, xp / near.length);
}

const worth = (list) => list.reduce((sum, it) => sum + it.def.cost, 0);

/** Gold and all items. Parts of an upgrade on its way are already counted with the upgrade. */
export const netWorth = (p) => p.gold + worth(p.items.filter((it) => it && !it.reserved)) + worth(p.stash);

export const teamWorth = (w, team) => w.players.reduce((s, p) => s + (p.team === team ? netWorth(p) : 0), 0);

export const respawnTime = (level) => 5 + level * 2.6;
export const buybackCost = (p) => Math.round(100 + netWorth(p) * 0.07);

// --- kills --------------------------------------------------------------------------------------------------

export function onKill(w, t, src) {
  const by = creditOf(src);
  if (by && by.team !== t.team && !t.isBuilding) by.forEachMod('onKill', (m) => m.onKill(w, by, t, m));
  switch (t.kind) {
    case K.HERO:
      heroKilled(w, t, src);
      break;
    case K.CREEP:
      if (by && by.team === t.team) {
        // denied: the enemy gets less experience and no gold
        by.player.stats.denies++;
        w.ev(['dn', t.id], t.x, t.y);
        shareXp(w, 1 - t.team, t.x, t.y, t.xp * 0.4);
        addGold(w, by.player, t.gold * 0.2, 0);
      } else {
        shareXp(w, 1 - t.team, t.x, t.y, t.xp);
        if (by) {
          by.player.stats.lastHits++;
          addGold(w, by.player, t.gold, 1, t);
        }
      }
      break;
    case K.NEUTRAL:
      t.camp.units = t.camp.units.filter((u) => u !== t);
      if (by) {
        by.player.stats.lastHits++;
        addGold(w, by.player, t.gold, 1, t);
        shareXp(w, by.team, t.x, t.y, t.xp, [by]);
      }
      break;
    case K.BOSS:
      bossKilled(w, t, by, src);
      break;
    case K.TOWER:
    case K.BARRACKS:
    case K.ANCIENT:
      buildingKilled(w, t, by);
      break;
    case K.WARD:
      if (by && by.team !== t.team) addGold(w, by.player, t.bounty ?? 50, 1, t);
      break;
    case K.COURIER:
      t.player.courierAt = w.time + 45;
      t.player.courier = null;
      if (by) addGold(w, by.player, 40, 1, t);
      w.evTeam(t.team, ['msg', 'Your courier was killed. The items are safe in your stash.', t.player.id]);
      break;
    default:
  }
}

function heroKilled(w, t, src) {
  const p = t.player;
  let by = creditOf(src);
  if (by && by.team === t.team) by = null;
  // finished off by a creep or tower: the last hero who hurt the victim gets the kill
  if (!by) {
    let latest = w.time - ASSIST_WINDOW;
    for (const [h, time] of t.damagers) {
      if (time > latest) {
        latest = time;
        by = h;
      }
    }
  }
  const foe = 1 - t.team;
  const lvl = t.level;
  const worthRatio = clamp((teamWorth(w, t.team) + 1000) / (teamWorth(w, foe) + 1000), 0.7, 1.5);
  const streakBonus = p.streak >= 3 ? Math.min(p.streak, 10) * 60 : 0;
  const assists = [];
  for (const h of w.heroes) {
    if (h.team !== foe || h === by) continue;
    const hurt = w.time - (t.damagers.get(h) ?? -99) < ASSIST_WINDOW;
    if (hurt || (!h.dead && Math.hypot(h.x - t.x, h.y - t.y) < 1100)) assists.push(h);
  }
  let gold = 0;
  if (by) {
    const bp = by.player;
    gold = (125 + lvl * 9 + streakBonus) * worthRatio;
    if (!w.firstBlood) {
      w.firstBlood = true;
      gold += 120;
      w.evAll(['ann', 'first', bp.id]);
    }
    addGold(w, bp, gold, 2);
    bp.stats.kills++;
    bp.streak++;
    bp.multi = w.time - bp.lastKill < 18 ? bp.multi + 1 : 1;
    bp.lastKill = w.time;
    if (bp.multi >= 2) w.evAll(['ann', 'multi', bp.id, Math.min(5, bp.multi)]);
    else if (bp.streak >= 3) w.evAll(['ann', 'streak', bp.id, Math.min(10, bp.streak)]);
    w.score[foe]++;
  }
  for (const h of assists) {
    h.player.stats.assists++;
    addGold(w, h.player, ((90 + lvl * 7) * worthRatio) / Math.sqrt(assists.length), 2);
  }
  const xp = (90 + 0.15 * t.xp / w.settings.xpMul) * worthRatio;
  const sharing = [...new Set([...(by ? [by] : []), ...assists])];
  for (const h of sharing) addXp(w, h, xp / sharing.length ** 0.8);

  p.stats.deaths++;
  p.streak = 0;
  p.gold = Math.max(0, Math.round(p.gold - Math.min(p.gold * 0.5, lvl * 14)));
  t.respawnAt = w.time + respawnTime(lvl) + w.siege * 2;
  t.damagers.clear();
  w.evAll(['kill', by ? by.player.id : -1, p.id, assists.map((h) => h.player.id), Math.round(gold * w.settings.goldMul), src?.kind ?? -1]);
  for (const h of w.heroes) {
    // Flesh Heap
    const ab = h.abilities.find((a) => a.id === 'thick_hide');
    if (ab && h.team === foe && (h === by || (!h.dead && Math.hypot(h.x - t.x, h.y - t.y) < ab.def.radius))) {
      ab.stacks++;
      h.modsDirty = true;
    }
  }
  by?.forEachMod('onHeroKill', (m) => m.onHeroKill(w, by, t, m));
}

function buildingKilled(w, t, by) {
  w.nav.unblock(t.cells);
  w.vision.staticDirty = true;
  const foe = 1 - t.team;
  const denied = by && by.team === t.team;
  const reward = t.kind === K.TOWER ? 80 + t.tier * 25 : t.kind === K.BARRACKS ? 90 : 0;
  for (const p of w.players) if (p.team === foe) addGold(w, p, denied ? reward * 0.4 : reward, 3);
  if (by && !denied) {
    addGold(w, by.player, 120, 3);
    by.player.stats.towers++;
  }
  w.evAll(['bk', t.team, t.kind, t.type, t.lane ?? '', by ? by.player.id : -1, denied ? 1 : 0, t.id]);
  w.fx('collapse', t.x, t.y, { r: t.radius, big: t.kind === K.ANCIENT ? 1 : 0 });
  w.locksDirty = true;
  if (t.kind === K.TOWER) w.glyphAt[t.team] = LONG_AGO; // whoever loses a tower may fortify the rest right away
  if (t.kind === K.ANCIENT) w.finish(foe);
}

function bossKilled(w, t, by, src) {
  const team = by ? by.team : src && src.team < 2 ? src.team : -1;
  w.bossKills++;
  w.boss = null;
  w.bossAt = w.time + 300 + w.rng() * 90;
  if (team < 0) return;
  for (const p of w.players) {
    if (p.team !== team) continue;
    addGold(w, p, 135, 3);
    if (p.hero && !p.hero.dead) addXp(w, p.hero, 250);
  }
  const taker = by ?? w.heroes.filter((h) => h.team === team && !h.dead).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
  if (taker) {
    w.addBuff(taker, { id: 'aegis', dur: 300, dispel: false, aegis: true }, taker);
    w.evAll(['boss', team, taker.player.id]);
  }
}

// --- respawning ------------------------------------------------------------------------------------------------

export function respawn(w, h, x, y, hpPct = 1) {
  const [sx, sy] = w.map.spawns[h.team];
  h.dead = false;
  h.x = x ?? sx + (w.rng() - 0.5) * 160;
  h.y = y ?? sy + (w.rng() - 0.5) * 160;
  h.recalc();
  h.hp = h.maxHp * hpPct;
  h.mana = h.maxMana * hpPct;
  h.order = null;
  h.queue.length = 0;
  h.path = null;
  h.motion = null;
  h.windup = null;
  h.autoTarget = null;
  h.damagers.clear();
  h.lastHeroHit = -99;
  h.blinked = w.tick;
  w.fx('respawn', h.x, h.y, { u: h.id });
}

export function buyback(w, p) {
  const h = p.hero;
  const cost = buybackCost(p);
  if (!h.dead || h.reviveAt || p.gold < cost || w.time < p.buybackAt) return false;
  p.gold -= cost;
  p.buybackAt = w.time + BUYBACK_COOLDOWN;
  respawn(w, h);
  w.evAll(['bb', p.id]);
  return true;
}

// --- skills ------------------------------------------------------------------------------------------------------

export function levelAbility(w, h, slot) {
  if (h.points <= 0) return false;
  if (slot === 4) {
    if (h.attrLevel >= MAX_ATTR_LEVEL) return false;
    h.attrLevel++;
  } else {
    const ab = h.abilities[slot];
    if (!ab || !ab.canLevel(h.level)) return false;
    ab.level++;
  }
  h.points--;
  h.modsDirty = true;
  return true;
}

// --- shop -----------------------------------------------------------------------------------------------------------

export function nearShop(p) {
  const h = p.hero;
  const f = h.w.map.fountains[p.team];
  return h.dead || p.shopAnywhere || Math.hypot(h.x - f.x, h.y - f.y) < SHOP_RADIUS;
}

const itemsChanged = (p) => {
  p.hero.modsDirty = true;
  p.itemsRev++;
};

/** Owned items that may be used as components. */
function usable(p) {
  return [...p.items, ...p.stash].filter((it) => it && !it.reserved);
}

/** Price of an item for this player right now, after subtracting owned components. */
export function priceFor(p, id) {
  return missingFor(id, usable(p).map((i) => i.id)).cost;
}

function placeInInventory(p, item) {
  if (item.def.stack) {
    const same = p.items.find((i) => i && i.id === item.id);
    if (same) {
      same.charges += item.charges;
      return true;
    }
  }
  const slot = p.items.indexOf(null);
  if (slot < 0) return false;
  p.items[slot] = item;
  return true;
}

/** Fill the Bottles that `p` carries, as the fountain does. */
export function fillBottles(p) {
  for (const it of p.items) {
    if (!it?.def.flask || it.charges >= it.def.flask) continue;
    it.charges = it.def.flask;
    p.itemsRev++;
  }
}

/** Buy an item (components already owned are used up). Returns an error string or null. */
export function buy(w, p, id) {
  const def = ITEMS[id];
  if (!def) return 'Unknown item';
  const mine = usable(p);
  const plan = missingFor(id, mine.map((i) => i.id));
  if (p.gold < plan.cost) return 'Not enough gold';
  const parts = [];
  for (const uid of plan.use) {
    const it = mine.find((i) => i.id === uid && !parts.includes(i));
    parts.push(it);
  }
  const fromStash = parts.filter((it) => p.stash.includes(it));
  // what leaves the inventory: parts, and the parts of upgrades that still wait in the stash and are now built into something bigger
  const given = parts.flatMap((it) => (fromStash.includes(it) ? it.needs ?? [] : [it]));
  const near = nearShop(p) || (plan.cost === 0 && fromStash.length === 0); // what is already in your hands is put together anywhere
  const stacks = def.stack && p.items.some((i) => i?.id === id);
  const goesToInventory = near && (stacks || given.length > 0 || p.items.includes(null));
  if (!goesToInventory && p.stash.length - fromStash.length >= STASH_SLOTS) return 'No free slots';

  p.gold -= plan.cost;
  const item = new Item(id, w);
  if (def.stick) item.charges = Math.min(def.stick, Math.max(0, ...parts.map((i) => i.charges || 0)));
  for (const it of fromStash) p.stash.splice(p.stash.indexOf(it), 1);
  if (goesToInventory) {
    for (const it of given) p.items[p.items.indexOf(it)] = null;
    placeInInventory(p, item);
  } else {
    // delivered later; components keep working in the inventory until then
    for (const it of given) it.reserved = true;
    item.needs = given;
    const same = def.stack && p.stash.find((i) => i.id === id);
    if (same) same.charges += item.charges;
    else p.stash.push(item);
  }
  itemsChanged(p);
  w.evTo(p, ['buy', id, goesToInventory ? 1 : 0, parts.length]);

  // items without a recipe cost assemble themselves as soon as the last part is bought
  for (const up of BUILDS_INTO[id] ?? []) {
    if (ITEMS[up].recipe === 0 && priceFor(p, up) === 0) {
      buy(w, p, up);
      break;
    }
  }
  return null;
}

/** Move everything possible from the stash into the inventory. Upgrades go first, because they make room. */
export function deliver(w, p) {
  let moved = 0;
  for (const item of p.stash.slice().sort((a, b) => !a.needs?.length - !b.needs?.length)) {
    for (const c of item.needs ?? []) {
      const i = p.items.indexOf(c);
      if (i >= 0) p.items[i] = null;
      if (item.def.stick) item.charges = Math.min(item.def.stick, Math.max(item.charges, c.charges || 0));
    }
    if (placeInInventory(p, item)) {
      item.needs = null;
      p.stash.splice(p.stash.indexOf(item), 1);
      moved++;
    }
  }
  if (moved) {
    itemsChanged(p);
    w.evTo(p, ['dl', moved]);
  }
  return moved;
}

export function canDeliver(p) {
  return p.stash.some((i) => i.needs?.length || p.items.includes(null) || (i.def.stack && p.items.some((q) => q?.id === i.id)));
}

export function sell(w, p, where, slot) {
  const list = where === 'stash' ? p.stash : p.items;
  const it = list[slot];
  if (!it) return 'Nothing to sell';
  if (it.reserved) return 'This item is part of an upgrade that is being delivered';
  if (where !== 'stash' && !nearShop(p)) return 'You can only sell at your base';
  const kept = it.needs ?? []; // parts that were not picked up yet stay yours
  for (const c of kept) c.reserved = false;
  const refund = w.time - it.boughtAt < FULL_REFUND_TIME ? 1 : SELL_RATIO;
  const left = it.def.charges ? it.charges / it.def.charges : 1;
  const gold = Math.round((it.def.cost - worth(kept)) * refund * Math.min(left, it.def.stack ? 99 : 1));
  p.gold += gold;
  if (where === 'stash') p.stash.splice(slot, 1);
  else p.items[slot] = null;
  itemsChanged(p);
  w.evTo(p, ['sell', it.id, gold]);
  return null;
}

export function swapItems(p, a, b) {
  if (!(a >= 0 && b >= 0 && a < INVENTORY_SLOTS && b < INVENTORY_SLOTS)) return;
  [p.items[a], p.items[b]] = [p.items[b], p.items[a]];
  p.itemsRev++;
}

// --- courier ---------------------------------------------------------------------------------------------------------

export function sendCourier(w, p) {
  if (p.courier || w.time < p.courierAt || p.hero.dead || !canDeliver(p)) return false;
  if (nearShop(p)) {
    deliver(w, p);
    return true;
  }
  const f = w.map.fountains[p.team];
  const c = new Unit(w, {
    kind: K.COURIER, type: 'courier', name: `${p.name}'s courier`, team: p.team, x: f.x, y: f.y, radius: 20, flying: true,
    base: { hp: 120, ms: Math.min(COURIER_SPEED, 550), turn: 20 },
  });
  c.player = p;
  c.delivered = false;
  p.courier = c;
  w.addUnit(c);
  return true;
}

export function updateCourier(w, c, dt) {
  const p = c.player;
  const f = w.map.fountains[c.team];
  const h = p.hero;
  if (!c.delivered && (h.dead || p.stash.length === 0)) c.delivered = true;
  if (!c.delivered) {
    if (steer(w, c, h.x, h.y, 130, dt)) {
      deliver(w, p);
      c.delivered = true;
    }
    return;
  }
  if (steer(w, c, f.x, f.y, 100, dt)) {
    c.dead = true;
    c.gone = true;
    p.courier = null;
  }
}

/** Passive income and housekeeping, once per second. */
export function economyTick(w) {
  for (const p of w.players) {
    if (w.time > 0) {
      const g = w.settings.passiveGold * w.settings.goldMul * p.income;
      p.goldFrac += g;
      const whole = Math.floor(p.goldFrac);
      p.goldFrac -= whole;
      p.gold += whole;
      p.stats.goldEarned += whole;
    }
    const h = p.hero;
    if (!h.dead && p.stash.length && nearShop(p) && !(h.states & F.AIR)) deliver(w, p);
    if (!h.dead && p.stash.length && p.autoCourier && !p.courier && !nearShop(p)) sendCourier(w, p);
  }
}
