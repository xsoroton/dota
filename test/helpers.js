import { WORLD } from '../shared/constants.js';
import { HERO_SPAWNS } from '../shared/map.js';
import { World } from '../server/sim/world.js';
import { giveOrder } from '../server/sim/orders.js';
import { Item } from '../server/sim/ability.js';

/** The middle of the map: open ground where the middle lane crosses the river. */
export const MID = WORLD / 2;
/** Where the heroes of Dawn appear. */
export const HOME = HERO_SPAWNS[0];

/** A quiet world: no creeps, neutrals or runes, heroes placed around a clearing on the mid lane. */
export function arena(heroesDawn, heroesDusk = [], { level = 25, seed = 1 } = {}) {
  const players = [
    ...heroesDawn.map((hero, i) => ({ id: i, name: `A${i}`, team: 0, hero })),
    ...heroesDusk.map((hero, i) => ({ id: 10 + i, name: `B${i}`, team: 1, hero })),
  ];
  const w = new World({ seed, players, settings: { goldMul: 1, xpMul: 1 } });
  w.nextWave = w.nextNeutral = w.nextPower = w.nextBounty = w.bossAt = Infinity;
  w.time = 100;
  w.players.forEach((p, i) => {
    const h = p.hero;
    h.autoAttack = false;
    h.level = level;
    h.points = 0;
    for (const ab of h.abilities) ab.level = ab.maxLevel;
    h.modsDirty = true;
    const enemy = p.team === 1;
    h.x = MID + (enemy ? 170 : -170);
    h.y = MID + (i % 5) * 110 - (enemy ? 60 : 0);
  });
  run(w, 0.1);
  for (const h of w.heroes) {
    h.hp = h.maxHp;
    h.mana = h.maxMana;
  }
  w.vision.update(w);
  return w;
}

export function run(w, seconds, each) {
  const n = Math.round(seconds * 30);
  for (let i = 0; i < n; i++) {
    w.step();
    each?.(w);
  }
}

export const hero = (w, id) => w.heroes.find((h) => h.type === id);

export function cast(w, u, slot, target = {}) {
  const ab = u.abilities[slot];
  giveOrder(w, u, { type: 'cast', ab, ...target });
  return ab;
}

export function giveItem(w, u, id) {
  const it = new Item(id, w);
  const p = u.player;
  p.items[p.items.indexOf(null)] = it;
  u.modsDirty = true;
  w.step();
  return it;
}

export const events = (w, name) => w.events.filter((e) => e.d[0] === name);
export { giveOrder };
