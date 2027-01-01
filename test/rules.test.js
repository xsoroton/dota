import test from 'node:test';
import assert from 'node:assert/strict';
import { F, GLYPH_COOLDOWN, GLYPH_DURATION, K, SIEGE_TIME, UPHILL_MISS, XP_TABLE } from '../shared/constants.js';
import { mapOf } from '../shared/map.js';
import { World } from '../server/sim/world.js';
import { dealDamage, performAttack } from '../server/sim/combat.js';
import { addBot } from '../server/sim/bots.js';
import { addGold, addXp, buyback, levelAbility, respawnTime } from '../server/sim/economy.js';
import { spawnNeutrals, spawnWave } from '../server/sim/creeps.js';
import { Unit } from '../server/sim/unit.js';
import { HOME, MID, arena, cast, events, giveItem, giveOrder, hero, run } from './helpers.js';
import { addBuff } from '../server/sim/buffs.js';

test('heroes walk around obstacles and arrive', () => {
  const w = arena(['aldric']);
  const u = w.heroes[0];
  giveOrder(w, u, { type: 'move', x: 2190, y: 4000 });
  run(w, 40);
  assert.ok(Math.hypot(u.x - 2190, u.y - 4000) < 15, `at ${u.x},${u.y}`);
});

/** Creeps that stand still and do nothing, at places relative to the middle of the map. */
function dummies(w, places) {
  return places.map(([dx, dy]) => {
    const [x, y] = [MID + dx, MID + dy];
    const c = new Unit(w, { kind: K.NEUTRAL, type: 'imp', team: 2, x, y, radius: 21, base: { hp: 1e6 } });
    Object.assign(c, { home: [x, y], awake: false, think: Infinity, camp: { id: -1, units: [c], x, y } });
    return w.addUnit(c);
  });
}

test('heroes walk around creeps instead of getting stuck on them', () => {
  const forms = {
    'one, head-on': [[0, 0]],
    'two with a narrow gap': [[0, -30], [0, 30]],
    'a row of five': [[0, -120], [0, -60], [0, 0], [0, 60], [0, 120]],
    'a pocket': [[0, 0], [-20, -45], [-20, 45], [-65, -60], [-65, 60]],
  };
  for (const [name, places] of Object.entries(forms)) {
    const w = arena(['aldric']);
    const u = w.heroes[0];
    Object.assign(u, { x: MID - 300, y: MID });
    const creeps = dummies(w, places);
    let overlap = 0;
    giveOrder(w, u, { type: 'move', x: MID + 400, y: MID });
    run(w, 3.5, () => { for (const c of creeps) overlap = Math.max(overlap, u.radius + c.radius - Math.hypot(u.x - c.x, u.y - c.y)); });
    assert.ok(Math.hypot(u.x - MID - 400, u.y - MID) < 15, `${name}: stuck at ${u.x.toFixed()},${u.y.toFixed()}`);
    assert.ok(overlap < 8, `${name}: stands ${overlap.toFixed(1)} inside a creep`);
  }
});

test('two heroes who walk straight into each other get past', () => {
  const w = arena(['aldric'], ['korgath']);
  const [a, b] = w.heroes;
  Object.assign(a, { x: MID - 300, y: MID });
  Object.assign(b, { x: MID + 300, y: MID });
  giveOrder(w, a, { type: 'move', x: MID + 300, y: MID });
  giveOrder(w, b, { type: 'move', x: MID - 300, y: MID });
  run(w, 4);
  assert.ok(Math.hypot(a.x - MID - 300, a.y - MID) < 15 && Math.hypot(b.x - MID + 300, b.y - MID) < 15, `${a.x.toFixed()} and ${b.x.toFixed()}`);
});

test('a melee hero reaches a creep that stands behind others', () => {
  const w = arena(['aldric']);
  const u = w.heroes[0];
  Object.assign(u, { x: MID - 400, y: MID });
  const [far] = dummies(w, [[260, 0], [0, -60], [0, 0], [0, 60]]);
  giveOrder(w, u, { type: 'attack', t: far });
  run(w, 5);
  assert.ok(far.hp < far.maxHp, `at ${u.x.toFixed()},${u.y.toFixed()}`);
});

test('walking onto a spot where a creep stands ends next to it', () => {
  const w = arena(['aldric']);
  const u = w.heroes[0];
  Object.assign(u, { x: MID - 300, y: MID });
  const [c] = dummies(w, [[0, 0]]);
  giveOrder(w, u, { type: 'move', x: MID, y: MID });
  run(w, 3);
  assert.equal(u.order, null);
  assert.ok(Math.hypot(u.x - c.x, u.y - c.y) < 60);
});

test('queued orders run one after another, stop clears them', () => {
  const w = arena(['aldric']);
  const u = w.heroes[0];
  giveOrder(w, u, { type: 'move', x: MID + 200, y: MID });
  giveOrder(w, u, { type: 'move', x: MID + 200, y: MID - 300 }, true);
  run(w, 4);
  assert.ok(Math.hypot(u.x - MID - 200, u.y - MID + 300) < 15);
  giveOrder(w, u, { type: 'move', x: MID - 1000, y: MID + 1000 });
  giveOrder(w, u, { type: 'move', x: MID, y: MID }, true);
  giveOrder(w, u, { type: 'stop' });
  const { x } = u;
  run(w, 1);
  assert.equal(u.x, x);
});

test('attacks respect range, attack speed and armor', () => {
  const w = arena(['boltz'], ['korgath']);
  const [u, e] = w.heroes;
  u.abilities.forEach((a) => { a.level = 0; });
  e.abilities.forEach((a) => { a.level = 0; });
  u.modsDirty = e.modsDirty = true;
  Object.assign(e, { x: u.x + 400, y: u.y });
  w.step();
  let shots = 0;
  giveOrder(w, u, { type: 'attack', t: e });
  run(w, 10, () => { shots += w.events.filter((q) => q.d[0] === 'a' && q.d[1] === u.id).length; w.events.length = 0; });
  assert.ok(Math.abs(shots - 10 / u.atkInterval) <= 1.5, `${shots} shots at ${u.atkInterval}s`);
  assert.ok(e.hp < e.maxHp);
});

test('armor and magic resistance formulas', () => {
  const w = arena(['boltz'], ['korgath']);
  const [u, e] = w.heroes;
  let hp = e.hp;
  const phys = dealDamage(w, u, e, 100, 'physical', { noAmp: true });
  assert.ok(Math.abs(phys - 100 * (1 - (0.06 * e.armor) / (1 + 0.06 * e.armor))) < 0.01);
  assert.ok(Math.abs(hp - e.hp - phys) < 0.01);
  hp = e.hp;
  assert.ok(Math.abs(dealDamage(w, u, e, 100, 'magic', { noAmp: true }) - 75) < 0.01);
  assert.ok(Math.abs(dealDamage(w, u, e, 100, 'pure', { noAmp: true }) - 100) < 0.01);
});

test('last hits give gold, denies do not feed the enemy', () => {
  const w = arena(['aldric'], ['korgath'], { level: 1 });
  spawnWave(w);
  const [a, b] = w.heroes;
  const creep = w.units.find((c) => c.kind === K.CREEP && c.team === 1);
  Object.assign(a, { x: creep.x, y: creep.y });
  const { gold } = a.player;
  const xp = a.xp;
  w.kill(creep, a);
  assert.ok(a.player.gold >= gold + 36);
  assert.ok(a.xp > xp);
  assert.equal(a.player.stats.lastHits, 1);
  const own = w.units.find((c) => c.kind === K.CREEP && c.team === 1 && !c.dead);
  Object.assign(b, { x: own.x, y: own.y });
  const g2 = a.player.gold;
  w.kill(own, b);
  assert.equal(b.player.stats.denies, 1);
  assert.equal(a.player.gold, g2);
});

test('own creeps can only be attacked below half health', () => {
  const w = arena(['aldric'], ['korgath']);
  spawnWave(w);
  const u = w.heroes[0];
  const own = w.units.find((c) => c.kind === K.CREEP && c.team === 0);
  own.base.ms = 0; // stand still
  own.dirty = true;
  Object.assign(u, { x: own.x + 60, y: own.y });
  giveOrder(w, u, { type: 'attack', t: own });
  w.step();
  assert.equal(u.order, null);
  own.hp = own.maxHp * 0.1;
  giveOrder(w, u, { type: 'attack', t: own });
  run(w, 1);
  assert.ok(own.dead);
});

test('levelling grants skill points and enforces the skill rules', () => {
  const w = arena(['aldric'], [], { level: 1 });
  const h = w.heroes[0];
  h.abilities.forEach((a) => { a.level = 0; });
  h.points = 1;
  assert.ok(!levelAbility(w, h, 3), 'no ultimate at level 1');
  assert.ok(levelAbility(w, h, 0));
  assert.ok(!levelAbility(w, h, 1), 'no points left');
  addXp(w, h, XP_TABLE[1]);
  assert.equal(h.level, 2);
  assert.ok(!levelAbility(w, h, 0), 'second rank needs level 3');
  assert.ok(levelAbility(w, h, 1));
  addXp(w, h, XP_TABLE[5] - XP_TABLE[1]);
  assert.equal(h.level, 6);
  assert.ok(levelAbility(w, h, 3));
  addXp(w, h, 1e6);
  assert.equal(h.level, 25);
});

test('death, respawn and buyback', () => {
  const w = arena(['aldric'], ['korgath'], { level: 10 });
  const [a, b] = w.heroes;
  dealDamage(w, b, a, 1e5, 'pure');
  assert.ok(a.dead);
  assert.equal(b.player.stats.kills, 1);
  a.player.gold = 5000;
  assert.ok(buyback(w, a.player));
  assert.ok(!a.dead && a.x < 1200 && a.player.gold < 5000);
  assert.ok(!buyback(w, a.player));
  dealDamage(w, b, a, 1e5, 'pure');
  run(w, respawnTime(a.level) - 0.5);
  assert.ok(a.dead, 'still waiting');
  run(w, 1);
  assert.ok(!a.dead && a.hp > 0);
});

test('buyback is ready again after two and a half minutes', () => {
  const w = arena(['aldric'], ['korgath'], { level: 10 });
  const [a, b] = w.heroes;
  a.player.gold = 5000;
  dealDamage(w, b, a, 1e5, 'pure');
  assert.ok(buyback(w, a.player));
  w.time += 149;
  dealDamage(w, b, a, 1e5, 'pure');
  assert.ok(a.dead && !buyback(w, a.player), 'too early');
  w.time += 1.1;
  assert.ok(buyback(w, a.player));
});

test('Aegis revives on the spot without giving a kill', () => {
  const w = arena(['aldric'], ['korgath']);
  const [a, b] = w.heroes;
  w.addBuff(a, { id: 'aegis', dur: 300, aegis: true }, a);
  dealDamage(w, b, a, 1e5, 'pure');
  assert.ok(a.dead);
  assert.equal(b.player.stats.kills, 0);
  const { x } = a;
  run(w, 3.2);
  assert.ok(!a.dead && Math.abs(a.x - x) < 80);
});

test('buildings protect each other and destroying the ancient ends the game', () => {
  const w = arena(['aldric']);
  const u = w.heroes[0];
  const enemy = w.buildings.filter((b) => b.team === 1);
  const find = (lane, tier) => enemy.find((b) => b.kind === K.TOWER && b.lane === lane && b.tier === tier);
  assert.ok(!find('mid', 1).locked && find('mid', 2).locked && w.ancients[1].locked);
  assert.equal(dealDamage(w, u, find('mid', 2), 500, 'physical', { attack: true }), 0);
  for (const t of [1, 2, 3]) {
    w.kill(find('mid', t), u);
    w.step();
  }
  const rax = enemy.filter((b) => b.kind === K.BARRACKS && b.lane === 'mid');
  assert.ok(rax.every((b) => !b.locked));
  w.kill(rax.find((b) => b.type === 'melee'), u);
  w.step();
  assert.ok(w.superCreeps[0].mid.melee && !w.superCreeps[0].mid.ranged);
  for (const b of enemy.filter((q) => q.tier === 4)) w.kill(b, u);
  w.step();
  assert.ok(!w.ancients[1].locked);
  w.kill(w.ancients[1], u);
  assert.equal(w.over.winner, 0);
});

test('towers defend heroes attacked under them', () => {
  const w = arena(['aldric'], ['korgath']);
  const [a, b] = w.heroes;
  const tower = w.buildings.find((t) => t.team === 0 && t.kind === K.TOWER && t.lane === 'mid' && t.tier === 1);
  Object.assign(a, { x: tower.x + 200, y: tower.y - 200 });
  Object.assign(b, { x: tower.x + 300, y: tower.y - 250 });
  w.vision.update(w);
  giveOrder(w, b, { type: 'attack', t: a });
  run(w, 2.5);
  assert.equal(tower.target, b);
  assert.ok(b.hp < b.maxHp - 80);
});

/** The outer tower of the Radiant in the middle, and a function that puts a lane creep next to it. */
function guarded(w) {
  const tower = w.buildings.find((t) => t.team === 0 && t.kind === K.TOWER && t.lane === 'mid' && t.tier === 1);
  const creep = (dx, dy, o = {}) => w.addUnit(Object.assign(
    new Unit(w, { kind: K.CREEP, type: 'melee', team: 1, x: tower.x + dx, y: tower.y + dy, radius: 21, base: { hp: 1e5 }, ...o }), { lane: 'mid', dir: -1, think: Infinity },
  ));
  return { tower, creep };
}

test('a fortified tower shoots at all enemy creeps and heroes in its reach at once', () => {
  const w = arena(['aldric'], ['korgath', 'elsyn', 'boltz']);
  const { tower, creep } = guarded(w);
  const [, near1, near2, far] = w.heroes;
  for (const h of w.heroes) h.base.hp = 1e5;
  Object.assign(near1, { x: tower.x + 400, y: tower.y - 100, modsDirty: true });
  Object.assign(near2, { x: tower.x + 300, y: tower.y + 300, modsDirty: true });
  Object.assign(far, { x: tower.x + 1100, y: tower.y, modsDirty: true });
  const inside = [creep(250, 0), creep(350, 60), creep(500, -60, { type: 'ranged' }), near1, near2];
  const outside = [far, creep(900, 100), creep(0, 300, { kind: K.WARD }), creep(-200, 200, { team: 0 })];
  /** Who gets shot at in a time, one list for every volley. */
  const volleys = (seconds) => {
    const out = new Map();
    run(w, seconds, () => {
      for (const { d } of events(w, 'p')) if (d[2] === 'tower' && d[3] === tower.id) out.set(w.tick, [...(out.get(w.tick) ?? []), d[4]]);
      w.events = [];
    });
    return [...out.values()];
  };
  const before = volleys(3);
  assert.ok(before.length >= 2 && before.every((v) => v.length === 1), 'normally one after the other');

  assert.ok(w.glyph(0));
  const during = volleys(GLYPH_DURATION - 0.2);
  assert.ok(during.length >= 5, `${during.length} volleys`);
  for (const v of during) assert.deepEqual(v.toSorted((a, b) => a - b), inside.map((u) => u.id).sort((a, b) => a - b));
  for (const u of inside) assert.ok(u.hp < u.maxHp, `${u.type} is hurt`);
  for (const u of outside) assert.ok(u.hp === u.maxHp, `${u.type} is not`);

  volleys(1.5);
  assert.ok(volleys(3).every((v) => v.length === 1), 'and afterwards one after the other again');
});

test('losing a tower makes fortification ready again, for that team only', () => {
  const w = arena(['aldric'], ['korgath']);
  const { tower } = guarded(w);
  assert.ok(w.glyph(0) && w.glyph(1));
  run(w, GLYPH_DURATION + 1);
  assert.ok(!w.glyph(0) && !w.glyph(1), 'both wait');
  w.kill(w.buildings.find((b) => b.team === 0 && b.kind === K.BARRACKS), w.heroes[1]);
  assert.ok(!w.glyph(0), 'only towers count');
  w.kill(tower, w.heroes[1]);
  assert.ok(w.glyph(0), 'at once');
  assert.ok(w.buildings.every((b) => b.team !== 0 || b.dead || b.has(F.GLYPH)), 'the rest is fortified');
  assert.ok(!w.glyph(1));
  assert.ok(!w.glyph(0), 'and then the normal wait begins');
  w.time += GLYPH_COOLDOWN;
  assert.ok(w.glyph(0) && w.glyph(1));
});

test('fog of war: distance, trees and high ground limit vision', () => {
  const w = arena(['aldric'], ['korgath']);
  const [a, b] = w.heroes;
  const sees = (team, pa, pb) => {
    Object.assign(a, { x: pa[0], y: pa[1] });
    Object.assign(b, { x: pb[0], y: pb[1] });
    w.vision.update(w);
    return w.vision.canSee(team, team === 0 ? b : a);
  };
  assert.ok(!sees(0, [5380, 9060], [6620, 2940]), 'too far away');
  assert.ok(!sees(1, [2250, 4600], [1000, 4600]), 'trees block the view into the jungle');
  assert.ok(sees(1, [1050, 6300], [1000, 6900]), 'open lane');
  assert.ok(!sees(1, [1500, 10000], [2900, 9100]), 'cannot look up into the base');
  assert.ok(sees(0, [1900, 10000], [2900, 9100]), 'but the base can look down');
  assert.ok(sees(0, [5380, 9060], [5480, 9110]));
  giveOrder(w, a, { type: 'attack', t: b });
  run(w, 0.3);
  assert.equal(a.order?.type, 'attack');
});

test('high ground: nobody looks up from the river, and ranged attacks uphill can miss', () => {
  const RIVER = [4200, 4900];
  const LAND = [3900, 4900];
  const spots = [[RIVER, 0], [LAND, 1], [[1500, 10000], 2], [[7800, 7100], 0], [[8100, 7100], 1], [[10500, 2000], 2]];
  for (const [[x, y], level] of spots) assert.equal(mapOf().levelAt(x, y), level, `level at ${x}, ${y}`);

  const w = arena(['boltz', 'aldric'], ['korgath']);
  const [sniper, sven, axe] = w.heroes;
  const put = (u, [x, y]) => Object.assign(u, { x, y });
  put(sven, [9000, 9000]);
  const sees = (team, from, to) => {
    put(sniper, team === 0 ? from : to);
    put(axe, team === 0 ? to : from);
    w.vision.update(w);
    return w.vision.canSee(team, team === 0 ? axe : sniper);
  };
  assert.ok(!sees(0, RIVER, LAND), 'cannot look up from the river');
  assert.ok(sees(0, LAND, RIVER), 'but can look down into it');

  const misses = (u, from, to, o) => {
    put(u, from);
    put(axe, to);
    let n = 0;
    for (let i = 0; i < 2000; i++) {
      w.events.length = 0;
      axe.hp = axe.maxHp;
      performAttack(w, u, axe, { instant: true, noCleave: true, ...o });
      n += w.events.filter((e) => e.d[0] === 'm' && e.d[2] === 2).length;
    }
    return n / 2000;
  };
  const up = misses(sniper, RIVER, LAND);
  assert.ok(Math.abs(up - UPHILL_MISS) < 0.04, `missed ${up}`);
  assert.equal(misses(sniper, LAND, RIVER), 0, 'downhill');
  assert.equal(misses(sniper, LAND, LAND), 0, 'same level');
  assert.equal(misses(sven, RIVER, LAND), 0, 'melee');
  assert.equal(misses(sniper, RIVER, LAND, { sure: true }), 0, 'attacks that never miss');
});

test('neutral camps wake up, chase and go home again', () => {
  const w = arena(['aldric']);
  const u = w.heroes[0];
  spawnNeutrals(w);
  const [camp] = w.camps;
  Object.assign(u, { x: camp.x - 50, y: camp.y + 700 });
  w.vision.update(w);
  assert.ok(camp.units.length >= 3);
  giveOrder(w, u, { type: 'attack', t: camp.units[0] });
  run(w, 5);
  assert.ok(camp.units.some((n) => n.awake) || camp.units.length < 3);
  Object.assign(u, { x: HOME[0], y: HOME[1], order: null });
  run(w, 20);
  for (const n of camp.units) assert.ok(!n.awake && Math.hypot(n.x - n.home[0], n.y - n.home[1]) < 60, 'back home');
});

test('neutral camps leave a hero in peace who only walks past', () => {
  const w = arena(['aldric', 'boltz']);
  const [u, other] = w.heroes;
  Object.assign(other, { x: HOME[0], y: HOME[1] });
  spawnNeutrals(w);
  const [camp] = w.camps;
  Object.assign(u, { x: camp.x - 50, y: camp.y + 700 });
  const { hp } = u;
  const [x, y] = camp.units[0].home;
  giveOrder(w, u, { type: 'move', x: x + 70, y: y + 70 });
  run(w, 8); // arrives next to them and stands there
  assert.ok(Math.hypot(u.x - x, u.y - y) < 200, 'in the middle of the camp');
  assert.ok(camp.units.every((n) => !n.awake), 'asleep');
  assert.ok(u.hp >= hp);
  // somebody else starts a fight: only he is attacked
  Object.assign(other, { x: x + 330, y, order: null });
  giveOrder(w, other, { type: 'attack', t: camp.units[0] });
  run(w, 1.5);
  assert.ok(camp.units.some((n) => n.awake), 'awake');
  Object.assign(other, { x: HOME[0], y: HOME[1], order: null });
  Object.assign(u, { order: null, idleSince: 1e9 });
  run(w, 4);
  assert.ok(u.hp >= hp, 'the one who did nothing is not hurt');
});

test('town portal teleports next to an allied tower and can be interrupted', () => {
  const w = arena(['aldric'], ['maleth']);
  const [u, e] = w.heroes;
  const tower = w.buildings.find((t) => t.team === 0 && t.lane === 'top' && t.tier === 1);
  giveOrder(w, u, { type: 'cast', ab: u.tp, x: tower.x + 100, y: tower.y - 100 });
  run(w, 1);
  assert.ok(u.channel);
  giveOrder(w, e, { type: 'cast', ab: e.abilities[1], t: u });
  run(w, 0.5);
  assert.ok(!u.channel);
  run(w, 15);
  e.x = 9000;
  giveOrder(w, u, { type: 'cast', ab: u.tp, x: tower.x + 100, y: tower.y - 100 });
  run(w, 4);
  assert.ok(Math.hypot(u.x - tower.x, u.y - tower.y) < 300, `at ${u.x},${u.y}`);
});

test('runes are picked up and power runes apply their buff', () => {
  const w = arena(['aldric']);
  const u = w.heroes[0];
  w.addRune('haste', [u.x + 30, u.y]);
  run(w, 0.3);
  assert.ok(u.has(F.HASTE) && u.ms === 550);
  const { gold } = u.player;
  w.addRune('bounty', [u.x + 30, u.y]);
  run(w, 0.3);
  assert.ok(u.player.gold > gold + 30);
});

test('simulation is deterministic for a given seed', () => {
  const sig = () => {
    const w = new World({ seed: 99, players: [{ id: 0, name: 'a', team: 0, hero: 'aldric' }, { id: 1, name: 'b', team: 1, hero: 'elsyn' }] });
    for (let i = 0; i < 30 * 90; i++) w.step();
    return w.units.map((u) => `${u.id}:${u.x.toFixed(2)},${u.y.toFixed(2)},${u.hp.toFixed(1)}`).join('|');
  };
  assert.equal(sig(), sig());
});

test('everything is ready during the countdown before the first wave', () => {
  const w = new World({ seed: 1, players: [{ id: 0, name: 'A', team: 0, hero: 'aldric' }] });
  run(w, 1);
  assert.ok(w.time < 0);
  const h = w.heroes[0];
  assert.ok(levelAbility(w, h, 2));
  assert.ok(h.abilities[2].ready(w, h), 'abilities');
  assert.ok(h.tp.ready(w, h), 'town portal');
  assert.ok(w.glyph(0), 'fortification');
});

test('bots go shopping and walk to their lanes before the first wave', () => {
  const heroes = ['aldric', 'elsyn', 'ignia', 'korgath', 'sylara'];
  const w = new World({ seed: 3, players: heroes.map((hero, i) => ({ id: i, name: hero, team: 0, hero })) });
  for (const p of w.players) addBot(w, p, 'normal');
  const from = w.heroes.map((h) => [h.x, h.y]);
  run(w, 14);
  assert.ok(w.time < 0);
  w.heroes.forEach((h, i) => {
    assert.ok(h.player.items.some(Boolean), `${h.type} has items`);
    assert.ok(Math.hypot(h.x - from[i][0], h.y - from[i][1]) > 1500, `${h.type} is on the way`);
  });
});

test('late in the match buildings crumble faster and respawns take longer', () => {
  const w = arena(['aldric'], ['korgath'], { level: 10 });
  const [a, b] = w.heroes;
  const tower = w.buildings.find((t) => t.team === 1 && t.tier === 1);
  const early = dealDamage(w, a, tower, 100, 'physical', { attack: true });
  w.time = SIEGE_TIME + 600;
  w.step();
  const late = dealDamage(w, a, tower, 100, 'physical', { attack: true });
  assert.ok(late > early * 2.4, `${early} -> ${late}`);
  assert.equal(w.events.filter((e) => e.d[0] === 'siege').length, 1);
  dealDamage(w, a, b, 1e5, 'pure');
  assert.ok(b.respawnAt - w.time > respawnTime(10) + 19);
});

test('brutal bots earn extra, but only while a bot plays the hero', () => {
  const w = arena(['aldric', 'korgath']);
  const [p, q] = w.players;
  const brain = addBot(w, p, 'brutal');
  addBot(w, q, 'hard');
  assert.deepEqual([addGold(w, p, 100, 1), addGold(w, q, 100, 1)], [130, 100]);
  brain.detach(); // a human takes over
  assert.equal(addGold(w, p, 100, 1), 100);
});

test('gold for a creep rises where it lay, if the team sees that place', () => {
  const w = arena(['aldric']);
  const p = w.players[0];
  const h = p.hero;
  const pays = (at) => {
    w.events = [];
    addGold(w, p, 40, 1, at);
    return w.events.find((e) => e.d[0] === 'g').d.slice(4);
  };
  assert.deepEqual(pays({ x: h.x + 200, y: h.y, team: 1, states: 0 }), [Math.round(h.x + 200), Math.round(h.y)]);
  assert.deepEqual(pays({ x: w.map.spawns[1][0], y: w.map.spawns[1][1], team: 1, states: 0 }), []);
  assert.deepEqual(pays(), []);
});

test("Linken's Sphere stops a spell once and can be handed to an ally", () => {
  const w = arena(['elsyn', 'aldric'], ['maleth']);
  const [cm, ally, foe] = w.heroes;
  const sphere = giveItem(w, cm, 'linkens_sphere');
  const finger = foe.abilities[3];
  const aim = (t) => {
    Object.assign(foe, { mana: foe.maxMana });
    finger.cdEnd = -99;
    const hp = t.hp;
    cast(w, foe, 3, { t });
    run(w, 1);
    return hp - t.hp;
  };
  assert.ok(aim(cm) <= 0, 'blocked');
  assert.ok(finger.cdEnd > w.time && sphere.cdEnd > w.time, 'both are spent');
  cm.hp = cm.maxHp;
  assert.ok(aim(cm) > 0, 'only once');

  Object.assign(cm, { hp: cm.maxHp, mana: cm.maxMana });
  sphere.cdEnd = -99;
  giveOrder(w, cm, { type: 'cast', ab: sphere, t: cm });
  run(w, 0.5);
  assert.ok(sphere.cdEnd < w.time && !cm.buff('linkens_sphere'), 'not on herself');
  giveOrder(w, cm, { type: 'cast', ab: sphere, t: ally });
  run(w, 1);
  assert.ok(ally.buff('linkens_sphere'));
  assert.ok(aim(cm) > 0, 'without it herself');
  assert.ok(aim(ally) <= 0, 'the ally is protected');
  assert.ok(!ally.buff('linkens_sphere'));
});

test('Assassinate is still fired when the target slips into the fog, but not when it turns invisible', () => {
  for (const [invisible, hit] of [[false, true], [true, false]]) {
    const w = arena(['boltz'], ['korgath']);
    const [sniper, axe] = [hero(w, 'boltz'), hero(w, 'korgath')];
    axe.x = sniper.x + 700;
    run(w, 0.5);
    const ult = cast(w, sniper, 3, { t: axe });
    run(w, 0.5);
    assert.ok(sniper.cast, 'aiming');
    if (invisible) addBuff(w, axe, { id: 'hiding', dur: 10, states: F.INVIS }, axe);
    else axe.x = sniper.x + 2600; // beyond everything the Dawn can see
    run(w, 0.5);
    assert.equal(w.vision.canSee(sniper.team, axe), false, 'out of sight');
    const hp = axe.hp;
    run(w, 3);
    assert.equal(axe.hp < hp, hit);
    assert.equal(ult.cdEnd > w.time, hit);
  }
});
