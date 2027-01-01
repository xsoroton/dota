// The maps one can choose: fair for both sides, everything can be reached, and what is special about "Mid only".
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { F, K, SPEEDS } from '../shared/constants.js';
import { MAPS, T, mapOf } from '../shared/map.js';
import { Nav } from '../server/sim/nav.js';
import { World } from '../server/sim/world.js';
import { addBot } from '../server/sim/bots.js';
import { Demo } from '../server/sim/demo.js';
import { Session } from '../server/session.js';
import { run } from './helpers.js';

const five = (team, heroes) => heroes.map((hero, i) => ({ id: team * 5 + i, name: hero, team, hero }));
const TEN = [...five(0, ['korgath', 'ryuken', 'ignia', 'boltz', 'thalia']), ...five(1, ['grimbrok', 'vesper', 'elsyn', 'zilk', 'aldric'])];

for (const id of Object.keys(MAPS)) {
  const map = mapOf(id);
  const { size, side } = map;

  test(`${map.name}: both sides are the same, turned round`, () => {
    for (const grid of [map.tiles, map.level, map.vh, map.nav]) assert.ok(grid.every((v, i) => v === grid[grid.length - 1 - i]));
    for (const list of [map.towers, map.barracks, map.camps, map.pits, map.fountains, map.ancients]) {
      const places = new Set(list.map((b) => `${b.type ?? b.tier} ${b.x},${b.y}`));
      for (const b of list) assert.ok(places.has(`${b.type ?? b.tier} ${size - b.x},${size - b.y}`), `${b.x}, ${b.y} has a partner`);
    }
    assert.ok(size % 1000 === 0, 'the flat map is painted in squares of this size');
  });

  test(`${map.name}: heroes get to every building, camp, rune and both homes of Roshan, and creeps along the whole lane`, () => {
    const nav = new Nav(map);
    const start = nav.nearestFree(...map.spawns[0]);
    const goals = [
      ...map.towers, ...map.barracks, ...map.ancients, ...map.camps, ...map.pits, ...[...map.runes.power, ...map.runes.bounty, ...map.wards, ...map.spawns].map(([x, y]) => ({ x, y })),
    ];
    for (const { x, y } of goals) {
      const [ex, ey] = nav.findPath(...start, x, y).at(-1);
      assert.ok(Math.hypot(ex - x, ey - y) < 60, `to ${x}, ${y}, but ends at ${ex}, ${ey}`);
    }
    for (const g of Object.values(map.geo)) {
      for (let s = 0; s < g.length; s += 25) {
        const [x, y] = g.at(s);
        assert.ok([[0, 0], [170, 0], [-170, 0], [0, 170], [0, -170]].every(([a, b]) => !nav.blockedAt(x + a, y + b)), `room for a wave at ${x.toFixed()}, ${y.toFixed()}`);
      }
    }
  });

  test(`${map.name}: everything that belongs to a map is there`, () => {
    for (const s of Object.values(SPEEDS)) {
      assert.match(s.length[id], /^\d+-\d+ min$/);
      assert.ok(s.siegeAt[id] > 0);
    }
    const source = (file, name) => new RegExp(`const ${name} = \\{([^]*?)\\n?\\};`).exec(readFileSync(new URL(`../client/${file}.js`, import.meta.url), 'utf8'))[1];
    for (const [file, name] of [['lobby', 'ABOUT'], ['speed', 'PLACES']]) assert.match(source(file, name), new RegExp(`\\b${id}: `), `${name} in client/${file}.js`);
  });

  test(`${map.name}: every open place can be reached, so nobody can be trapped`, () => {
    const { nav, cells } = map;
    const todo = [(cells / 2) * cells + cells / 2];
    const seen = new Set(todo);
    for (const i of todo) for (const k of [i - 1, i + 1, i - cells, i + cells]) if (!nav[k] && !seen.has(k)) seen.add(k) && todo.push(k);
    assert.equal(seen.size, nav.filter((v) => !v).length);
  });

  test(`${map.name}: nobody can walk out of it`, () => {
    for (let i = 0; i < side; i++) for (const k of [0, 1, side - 2, side - 1]) for (const c of [i * side + k, k * side + i]) assert.equal(map.tiles[c], T.CLIFF);
  });
}

test('three lanes: about as many trees as in Dota', () => {
  const { length } = mapOf('three').trees;
  assert.ok(length > 2000 && length < 2400, `${length} trees`);
});

test('mid only: one lane with stronger towers than on the map with three lanes', () => {
  const [three, mid] = ['three', 'mid'].map(mapOf);
  assert.deepEqual(mid.lanes, ['mid']);
  for (const tier of [1, 2, 3, 4]) {
    const [a, b] = [three.rules.towers[tier], mid.rules.towers[tier]];
    assert.ok(b.hp > a.hp * 1.2 && b.armor > a.armor && b.dmg.every((v, i) => v > a.dmg[i] * 1.2), `tier ${tier}`);
  }
  // between the towers of a side there is ground that none of them reaches
  const w = new World({ map: 'mid', seed: 1, players: [] });
  const towers = w.buildings.filter((b) => b.kind === K.TOWER && b.team === 0);
  assert.deepEqual(towers.map((b) => b.tier).sort(), [1, 2, 3, 4, 4]);
  const at = (tier) => towers.find((b) => b.tier === tier);
  for (const [p, q] of [[1, 2], [2, 3]]) assert.ok(Math.hypot(at(p).x - at(q).x, at(p).y - at(q).y) > 2 * at(p).range + 250, `tier ${p} and ${q}`);
});

test('mid only: the buildings fall one after the other, and without barracks the enemy gets mega creeps', () => {
  const w = new World({ map: 'mid', seed: 1, players: [{ id: 0, name: 'A', team: 0, hero: 'aldric' }] });
  const [u] = w.heroes;
  const mine = (ok) => w.buildings.filter((b) => b.team === 1 && ok(b));
  const fall = (b) => {
    assert.ok(!b.locked, `${b.name} can be attacked`);
    w.kill(b, u);
    w.step();
  };
  const [ancient] = mine((b) => b.kind === K.ANCIENT);
  for (const tier of [1, 2, 3]) {
    assert.ok(ancient.locked && mine((b) => b.tier > tier || b.kind === K.BARRACKS).every((b) => b.locked), 'all behind it are protected');
    fall(mine((b) => b.tier === tier)[0]);
  }
  const [melee, ranged] = ['melee', 'ranged'].map((type) => mine((b) => b.kind === K.BARRACKS && b.type === type)[0]);
  fall(melee);
  assert.ok(w.superCreeps[0].mid.melee && !w.megaCreeps[0]);
  fall(ranged);
  assert.ok(w.megaCreeps[0] && !w.megaCreeps[1]);
  for (const b of mine((q) => q.tier === 4)) fall(b);
  fall(ancient);
  assert.equal(w.over.winner, 0);
});

test('mid only: waves are larger, meet in the middle, and a siege creep comes along more often', () => {
  const w = new World({ map: 'mid', seed: 1, players: [] });
  const { wave } = w.map.rules;
  const count = (type) => w.units.filter((u) => u.kind === K.CREEP && u.team === 0 && u.type === type).length;
  run(w, 20.5);
  assert.deepEqual([count('melee'), count('ranged'), count('siege')], [wave.melee, wave.ranged, 0]);
  assert.ok(wave.melee + wave.ranged > mapOf('three').rules.wave.melee + mapOf('three').rules.wave.ranged);
  let fight = null;
  run(w, 25, () => { fight ??= w.units.find((u) => u.kind === K.CREEP && u.hp < u.maxHp); });
  assert.ok(Math.hypot(fight.x - w.map.size / 2, fight.y - w.map.size / 2) < 700, `at ${fight.x.toFixed()}, ${fight.y.toFixed()}`);
});

test('mid only: bots all go to the same lane, leave the others room, and fetch the runes', () => {
  const w = new World({ map: 'mid', seed: 7, players: TEN });
  for (const p of w.players) addBot(w, p, 'hard');
  run(w, 50);
  const { geo: { mid }, size } = w.map;
  const there = w.heroes.filter((h) => !h.dead && mid.project(h.x, h.y).d < 700 && Math.abs(h.x - size / 2) < 2600);
  assert.ok(there.length >= 7, `${there.length} of ten`);
  const spread = there.map((h) => h.x + h.y).sort((a, b) => a - b);
  assert.ok(spread.at(-1) - spread[0] > 250, 'not all at the same spot');
  let runes = 0;
  while (w.time < 300) {
    w.step();
    runes += w.events.filter((e) => e.d[0] === 'rune').length;
    w.events.length = 0;
  }
  assert.ok(runes >= 3, `${runes} runes`);
});

test('mid only: bots do what a player tells them, in the lane and in the woods', () => {
  const seats = TEN.map(({ hero, team }, i) => ({ team, hero, name: hero, ...(i ? { diff: 'hard' } : { client: { token: 'me' } }) }));
  const s = new Session({ seed: 5, map: 'mid', speed: 'quick', seats, onEnd() {} });
  const w = s.world;
  for (const p of w.players.slice(5)) p.brain.detach(); // the others stay in their base
  const [me, ...bots] = w.heroes.filter((h) => h.team === 0);
  const near = (p, r) => bots.filter((b) => Math.hypot(b.x - p.x, b.y - p.y) < r).length;
  const tell = (m) => {
    w.players[0].pingAt = -99;
    s.command({ pid: 0 }, m);
  };
  run(w, 45 - w.time);
  const goal = w.buildings.find((b) => b.kind === K.TOWER && b.team === 1 && b.tier === 1);
  tell({ k: 'ping', x: goal.x, y: goal.y, id: goal.id });
  let together = 0;
  run(w, 110, () => { together = Math.max(together, near(goal, 1300)); });
  assert.ok(together === 4 && goal.dead, `${together} at the tower, which has ${goal.hp.toFixed()} left`);
  const [camp] = w.map.camps;
  Object.assign(me, { x: camp.x, y: camp.y });
  tell({ k: 'cmd', c: 'gather' });
  run(w, 24);
  assert.ok(near(me, 700) >= 3, `${near(me, 700)} came into the woods`);
});

test('a hero can be tried out on every map, far from all towers', () => {
  for (const id of Object.keys(MAPS)) {
    const w = new World({ map: id, seed: 1, players: [{ id: 0, name: 'A', team: 0, hero: 'korgath' }, { id: 1, name: 'B', team: 1, hero: 'boltz' }] });
    const demo = new Demo(w);
    run(w, 5, () => demo.tick());
    for (const h of w.heroes) {
      assert.ok(Math.hypot(h.x - w.map.size / 2, h.y - w.map.size / 2) < 500, `${id}: in the middle`);
      assert.ok(!h.has(F.STUN) && h.hp === h.maxHp && w.buildings.every((b) => b.target !== h), 'nobody shoots at it');
    }
  }
});
