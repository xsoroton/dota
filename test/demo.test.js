// Trying out a hero: server/sim/demo.js and what the lobby makes of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LEVEL } from '../shared/constants.js';
import { HERO_IDS } from '../shared/heroes.js';
import { Demo } from '../server/sim/demo.js';
import { buy } from '../server/sim/economy.js';
import { World } from '../server/sim/world.js';
import { Lobby } from '../server/lobby.js';
import { cast } from './helpers.js';

function demo(hero, foe = 'korgath', on = {}) {
  const w = new World({ seed: 1, players: [{ id: 0, name: 'A', team: 0, hero }, { id: 1, name: 'B', team: 1, hero: foe }] });
  const d = new Demo(w, on);
  const run = (sec) => { for (let i = 0; i < sec * 30; i++) { w.step(); d.tick(); w.events = []; } };
  return { w, d, run, me: w.players[0].hero, foe: w.players[1].hero };
}

test('demo: nothing happens by itself, and the enemy can be seen', () => {
  const { w, me, foe, run } = demo('ignia');
  run(45);
  assert.equal(w.units.filter((u) => u.kind === 1).length, 0, 'no creeps');
  assert.equal(foe.hp, foe.maxHp);
  assert.equal(me.hp, me.maxHp, 'out of reach of the towers');
  assert.ok(w.vision.canSee(0, foe));
  assert.ok(Math.hypot(me.x - foe.x, me.y - foe.y) < 1000);
});

test('demo: every hero gets all levels and abilities at once', () => {
  for (const id of HERO_IDS) {
    const { d, me, foe, run } = demo(id, id === 'korgath' ? 'aldric' : 'korgath');
    d.command('level');
    assert.equal(me.level, 2);
    assert.equal(me.points, 2);
    d.command('max');
    d.command('level'); // no further
    assert.equal(me.level, MAX_LEVEL);
    assert.equal(foe.level, MAX_LEVEL);
    assert.equal(me.points, 0);
    for (const ab of me.abilities) assert.equal(ab.level, ab.maxLevel, `${id} ${ab.id}`);
    run(0.5);
  }
});

test('demo: items come from anywhere, and gold does not run out', () => {
  const { w, d, me, run } = demo('ignia');
  d.command('gold');
  assert.equal(buy(w, me.player, 'boots'), null);
  assert.ok(me.player.items.some((i) => i?.id === 'boots'));
  run(0.1);
});

test('demo: without cooldowns a spell works again and again, a dead enemy comes back', () => {
  const { w, d, me, foe, run } = demo('ignia');
  me.autoAttack = false;
  d.command('max');
  assert.equal(d.command('free'), true);
  run(0.2);
  let casts = 0;
  let died = false;
  for (let i = 0; i < 12 && !died; i++) {
    const before = foe.hp;
    cast(w, me, 3, { t: foe });
    run(1);
    if (foe.hp < before) casts++;
    died = foe.dead;
    assert.equal(me.mana, me.maxMana);
  }
  assert.ok(died, 'Laguna Blade kills in the end');
  assert.ok(casts >= 2);
  run(3.5);
  assert.equal(foe.dead, false);
  assert.equal(foe.hp, foe.maxHp);
});

test('demo: the enemy heals when left alone and can be called', () => {
  const { d, me, foe, run } = demo('ignia');
  me.autoAttack = false;
  foe.hp = 100;
  run(3);
  assert.equal(foe.hp, foe.maxHp);
  [me.x, me.y] = [3400, 6600];
  d.command('near');
  assert.ok(Math.hypot(me.x - foe.x, me.y - foe.y) < 400);
});

test('demo: creeps can be switched on and off', () => {
  const { w, d, run } = demo('ignia');
  d.command('creeps');
  run(1);
  const n = w.units.filter((u) => u.kind === 1).length;
  assert.ok(n > 0);
  d.command('creeps');
  run(40);
  assert.ok(w.units.filter((u) => u.kind === 1).length <= n, 'no further waves');
});

test('demo: only the host starts one, changes the hero without returning to the lobby, and leaves', () => {
  const lobby = new Lobby();
  const join = (name) => {
    const got = [];
    const on = {};
    lobby.connect({ send: (s) => got.push(JSON.parse(s)), on: (e, fn) => { on[e] = fn; }, terminate() {}, silence: 0 });
    const say = (o) => on.message(JSON.stringify(o));
    say({ t: 'hello', name });
    return { got, say, last: (t) => got.filter((m) => m.t === t).at(-1) };
  };
  const a = join('A');
  const b = join('B');
  try {
    b.say({ t: 'demo', hero: 'ignia' });
    assert.equal(lobby.session, null);
    a.say({ t: 'demo', hero: 'ignia', foe: 'ignia' });
    const start = a.last('start');
    assert.equal(start.you, 0);
    assert.deepEqual(start.demo, { free: false, creeps: false });
    assert.equal(start.players[0].hero, 'ignia');
    assert.notEqual(start.players[1].hero, 'ignia');
    assert.equal(b.last('start').you, -1, 'others watch');
    b.say({ t: 'o', k: 'demo', a: 'max' });
    assert.equal(lobby.session.world.players[0].hero.level, 1);
    a.say({ t: 'o', k: 'demo', a: 'free' });
    assert.equal(a.last('demo').free, true);
    a.say({ t: 'demo', hero: 'nonsense', foe: 'toString' });
    a.say({ t: 'demo', hero: 'barnacle', foe: 'morg' });
    assert.deepEqual(a.last('start').players.map((p) => p.hero), ['barnacle', 'morg']);
    assert.equal(a.last('start').demo.free, true, 'switches stay as they are');
    assert.ok(a.got.filter((m) => m.t === 'lobby').slice(-1)[0].playing);
    a.say({ t: 'abort' });
    assert.equal(lobby.session, null);
    assert.equal(a.last('lobby').playing, false);
    // a real match is not interrupted, and has none of the shortcuts
    a.say({ t: 'fill', diff: 'easy' });
    a.say({ t: 'start' });
    const { session } = lobby;
    a.say({ t: 'demo', hero: 'ignia' });
    assert.equal(lobby.session, session);
    assert.equal(session.demo, null);
  } finally {
    lobby.session?.stop();
  }
});
