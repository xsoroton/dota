import assert from 'node:assert/strict';
import { test } from 'node:test';
import { K } from '../shared/constants.js';
import { MAPS, mapOf } from '../shared/map.js';
import { dealDamage } from '../server/sim/combat.js';
import { validTarget } from '../server/sim/orders.js';
import { addBot } from '../server/sim/bots.js';
import { firstInLine } from '../server/sim/botskills.js';
import { View } from '../server/view.js';
import { spawnBoss } from '../server/sim/creeps.js';
import { HOME, MID, arena, cast, events, giveItem, giveOrder, run } from './helpers.js';

const pick = (w, u, type) => {
  w.addRune(type, [u.x + 30, u.y]);
  run(w, 0.3);
};
const copies = (w) => w.units.filter((u) => u.illusion && !u.dead);

test('Water rune restores health and mana, and gives a Bottle 2 charges', () => {
  const w = arena(['boltz']);
  const [u] = w.heroes;
  u.hp = u.maxHp - 400;
  u.mana = 10;
  const { hp } = u;
  pick(w, u, 'water');
  assert.ok(u.hp >= hp + 130 && u.hp < hp + 160 && u.mana >= 90 && u.mana < 105);
  const it = giveItem(w, u, 'bottle');
  it.charges = 0;
  pick(w, u, 'water');
  assert.deepEqual([it.rune, it.charges], ['water', 2]);
});

test('Shield rune absorbs half of the maximum health', () => {
  const w = arena(['boltz'], ['elsyn']);
  const [u, e] = w.heroes;
  pick(w, u, 'shield');
  const b = u.buff('rune_shield');
  assert.equal(b.shield, Math.round(u.maxHp / 2));
  const { hp } = u;
  cast(w, e, 0, { x: u.x, y: u.y });
  run(w, 0.8);
  assert.ok(u.hp >= hp && (u.buff('rune_shield')?.shield ?? 0) < Math.round(u.maxHp / 2));
});

test('Illusion rune: two copies that fight weakly, break easily and vanish', () => {
  const w = arena(['korgath'], ['boltz']);
  const [u, e] = w.heroes;
  giveItem(w, u, 'reaver');
  pick(w, u, 'illusion');
  const [a, b] = copies(w);
  assert.ok(a && b && copies(w).length === 2);
  assert.equal(a.maxHp, u.maxHp);
  assert.equal(Math.round(a.avgDamage), Math.round(u.avgDamage));
  assert.ok(validTarget(w, e, e.abilities[3], a), 'spells can be aimed at them');
  // the enemy cannot tell them apart, the own team can
  const head = (team, x) => new View(w, team).head(x);
  assert.deepEqual(head(1, a).slice(1), head(1, u).slice(1));
  assert.equal(head(0, a)[8], 1);
  assert.equal(head(0, u)[8], 0);
  // they hit for about a third
  Object.assign(u, { x: e.x - 900 });
  const { hp } = e;
  giveOrder(w, u, { type: 'hold' });
  [a.x, a.y] = [e.x - 60, e.y];
  [b.x, b.y] = [e.x + 60, e.y];
  w.events.length = 0;
  run(w, 3);
  assert.ok(e.hp < hp, 'they attack on their own');
  const blow = events(w, 'd').find((q) => q.d[1] === e.id && q.d[3] === 0)?.d[2];
  if (blow) assert.ok(blow < u.avgDamage * 0.45);
  // they die without a reward, and time ends them
  const { kills } = e.player.stats;
  w.kill(a, e);
  assert.equal(e.player.stats.kills, kills);
  run(w, 76);
  assert.equal(copies(w).length, 0);
  assert.ok(!u.dead && w.units.includes(u));
});

/** A hero with two copies on the team of the first list, all away from the enemy. */
const withCopies = (own, foes = []) => {
  const w = arena(own, foes);
  const [u] = w.heroes;
  pick(w, u, 'illusion');
  return { w, u, all: copies(w) };
};
const put = (w, ...places) => {
  for (const [u, x, y] of places) Object.assign(u, { x, y });
  w.vision.update(w);
};

test('illusions do not show what their hero buys later', () => {
  const w = arena(['korgath'], ['boltz']);
  const [u] = w.heroes;
  giveItem(w, u, 'reaver');
  pick(w, u, 'illusion');
  const [a] = copies(w);
  const view = new View(w, 1);
  view.delta([]);
  const shown = () => view.known.get(a.id).vals[10];
  assert.match(shown(), /^reaver/);
  giveItem(w, u, 'blink');
  view.delta([]);
  assert.doesNotMatch(shown(), /blink/);
});

test('damage events do not tell an illusion from its hero', () => {
  const { w, u, all: [a] } = withCopies(['korgath'], ['boltz']);
  const e = w.heroes[1];
  w.events.length = 0;
  dealDamage(w, a, e, 50, 'physical', { attack: true });
  dealDamage(w, u, e, 50, 'physical', { attack: true });
  assert.deepEqual(events(w, 'd').map((q) => q.d[5]), [a.id, u.id]);
});

test('blows of creeps and towers are reported for illusions as for heroes', () => {
  const { w, u, all: [a] } = withCopies(['korgath'], ['boltz']);
  const tower = w.buildings.find((b) => b.kind === K.TOWER && b.team === 1);
  w.events.length = 0;
  for (const t of [u, a]) dealDamage(w, tower, t, 50, 'physical', { attack: true });
  assert.deepEqual(events(w, 'd').map((q) => q.d[1]), [u.id, a.id]);
});

test('debuffs of the enemy do not tell an illusion from its hero', () => {
  const check = (foe, id, act) => {
    const { w, u, all } = withCopies(['korgath'], [foe]);
    const e = w.heroes[1];
    for (const c of all) c.ai = null;
    put(w, [u, MID, MID], [all[0], MID, MID - 70], [all[1], MID, MID + 70], [e, MID + 250, MID]);
    act?.(w, e);
    const marked = new Set();
    run(w, 1.2, () => { for (const t of [u, ...all]) if (t.buff(id)) marked.add(t); });
    assert.equal(marked.size, 3, id);
  };
  check('mycel', 'slow_decay');
  check('witch_doctor', 'maledict', (w, e) => cast(w, e, 2, { x: MID, y: MID }));
  check('straw', 'whole_sky', (w, e) => cast(w, e, 3));
  check('boltz', 'dust', (w, e) => giveOrder(w, e, { type: 'cast', ab: giveItem(w, e, 'dust') }));
});

test('bots fight illusions that attack them', () => {
  const { w, u, all } = withCopies(['korgath'], ['boltz']);
  const e = w.heroes[1];
  put(w, [u, ...HOME], [all[0], e.x - 80, e.y], [all[1], e.x + 80, e.y]);
  giveOrder(w, u, { type: 'hold' });
  addBot(w, e.player, 'hard');
  let fought = false;
  run(w, 8, () => { fought ||= all.includes(e.order?.t) || all.some((a) => a.lastAttacker === e); });
  assert.ok(fought);
});

test('Death Ward shoots at illusions, by itself and when told to', () => {
  const { w, u, all: [a, b] } = withCopies(['korgath'], ['witch_doctor']);
  const e = w.heroes[1];
  put(w, [u, ...HOME], [e, MID, MID], [a, MID, MID + 450], [b, MID + 450, MID]);
  a.ai = b.ai = null;
  cast(w, e, 3, { x: MID + 50, y: MID + 50 });
  run(w, 1.2);
  assert.ok(e.channel);
  assert.ok(a.hp < a.maxHp || b.hp < b.maxHp, 'it finds them');
  giveOrder(w, e, { type: 'attack', t: b });
  run(w, 0.2);
  assert.ok(e.channel, 'the order does not end it');
});

test('Paralyzing Cask jumps to illusions, and healing reaches them', () => {
  const { w, u, all: [a, b] } = withCopies(['korgath'], ['witch_doctor']);
  const e = w.heroes[1];
  put(w, [u, ...HOME], [e, MID, MID], [a, MID, MID + 400], [b, MID + 150, MID + 400]);
  a.ai = b.ai = null;
  const { hp } = b;
  cast(w, e, 0, { t: a });
  run(w, 2.5);
  assert.ok(b.dead || b.hp < hp);

  const own = withCopies(['witch_doctor']);
  const [c] = own.all;
  c.hp = 100;
  c.base.hpRegen = 0;
  cast(own.w, own.u, 1);
  run(own.w, 1);
  assert.ok(c.buff('voodoo_restoration:heal'));
});

test('bots know that an illusion stops a hook', () => {
  const { w, u, all: [a, b] } = withCopies(['korgath'], ['morg']);
  const [, pudge] = w.heroes;
  put(w, [u, ...HOME], [pudge, MID, MID], [a, MID + 300, MID], [b, HOME[0], HOME[1] - 200]);
  assert.equal(firstInLine(w, pudge, MID, MID, MID + 600, MID, 60, { x: MID + 600, y: MID }), a);
});

test('bots put their wards on the banks, not into the river', () => {
  for (const map of Object.keys(MAPS).map(mapOf)) for (const [x, y] of map.wards) assert.equal(map.levelAt(x, y), 1, `${map.name}: ${x}, ${y}`);
});

test('the river has water at 2:00 and 4:00 and power runes from 6:00', () => {
  const w = arena(['boltz']);
  const kinds = (t) => {
    w.runes = [];
    w.time = t;
    w.nextPower = t;
    w.spawnRunes();
    return w.runes.filter((r) => r.kind === K.RUNE).map((r) => r.type);
  };
  assert.deepEqual(kinds(120), ['water', 'water']);
  assert.deepEqual(kinds(240), ['water', 'water']);
  const later = kinds(360);
  assert.ok(later.length === 1 && later[0] !== 'water');
});

test('the minimap knows a camp or rune spot is empty only where the team has looked, until it can be filled again', () => {
  const w = arena(['aldric']);
  const view = new View(w, 0);
  const h = w.heroes[0];
  const camp = w.camps[0];
  assert.equal(view.globals().spots.camps[0], '0', 'not seen yet');
  Object.assign(h, { x: camp.x, y: camp.y });
  w.vision.update(w);
  assert.equal(view.globals().spots.camps[0], '1');
  Object.assign(h, { x: MID, y: MID });
  w.vision.update(w);
  assert.equal(view.globals().spots.camps[0], '1', 'remembered');
  w.nextNeutral = 999; // neutrals have appeared
  assert.equal(view.globals().spots.camps[0], '0');
});

test('the minimap shows Roshan only after the team has found him, and until he dies', () => {
  const w = arena(['aldric']);
  const view = new View(w, 0);
  const h = w.heroes[0];
  spawnBoss(w);
  const known = () => view.globals().spots.roshan;
  assert.equal(known(), -1);
  const at = w.map.pits.findIndex((p) => p.x === w.boss.camp.x && p.y === w.boss.camp.y);
  Object.assign(h, { x: w.boss.x, y: w.boss.y });
  w.vision.update(w);
  assert.equal(known(), at);
  Object.assign(h, { x: MID, y: MID });
  w.vision.update(w);
  assert.equal(known(), at, 'remembered');
  w.bossKills++;
  w.boss = null;
  assert.equal(known(), -1);
});
