import test from 'node:test';
import assert from 'node:assert/strict';
import { F, K } from '../shared/constants.js';
import { ABILITIES, HEROES, HERO_IDS } from '../shared/heroes.js';
import { MID, arena, cast, events, giveOrder, hero, run } from './helpers.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ~${b}, got ${a}`);

/** Magic damage after the default 25% resistance (+ nothing else). */
const magic = (t, v) => v * (1 - t.mr);

test('every hero can cast every active ability without breaking the simulation', () => {
  for (const id of HERO_IDS) {
    const foe = id === 'korgath' ? 'aldric' : 'korgath';
    for (let slot = 0; slot < 4; slot++) {
      const def = ABILITIES[HEROES[id].abilities[slot]];
      if (def.target === 'passive') continue;
      const w = arena([id, 'thalia'], [foe, 'elsyn']);
      const u = hero(w, id);
      const e = hero(w, foe);
      const ally = w.heroes[1];
      const t = def.on === 'ally' ? ally : e;
      const mana = u.mana;
      const ab = cast(w, u, slot, def.target === 'unit' ? { t } : { x: e.x, y: e.y });
      run(w, 3);
      if (def.target === 'autocast' || def.target === 'toggle') assert.ok(ab.on, `${def.name} toggled on`);
      else {
        assert.ok(ab.cdEnd > w.time - 3 && ab.cdTotal > 0, `${def.name} went on cooldown`);
        if (ab.manaCost > 0) assert.ok(u.mana < mana, `${def.name} used mana`);
      }
      run(w, 12);
      for (const h of w.heroes) assert.ok(Number.isFinite(h.x + h.y + h.hp + h.mana), `${def.name} left finite state`);
      assert.equal(w.zones.length, 0, `${def.name} cleaned up its zones`);
      assert.equal(w.projectiles.length, 0, `${def.name} cleaned up its projectiles`);
    }
  }
});

test('Storm Hammer damages and stuns', () => {
  const w = arena(['aldric'], ['elsyn']);
  const [u, e] = w.heroes;
  const hp = e.hp;
  cast(w, u, 0, { t: e });
  run(w, 0.8);
  assert.ok(e.has(F.STUN));
  near(hp - e.hp, magic(e, ABILITIES.storm_hammer.v.damage[3]), 12);
  run(w, 2.2);
  assert.ok(!e.has(F.STUN));
});

test('spell immunity blocks spells but not piercing ones', () => {
  const w = arena(['aldric', 'korgath'], ['ryuken']);
  const [aldric, korgath, ryuken] = w.heroes;
  cast(w, ryuken, 0);
  run(w, 0.1);
  assert.ok(ryuken.immune);
  cast(w, aldric, 0, { t: ryuken });
  run(w, 0.8);
  assert.ok(!ryuken.has(F.STUN));
  korgath.x = ryuken.x - 60;
  korgath.y = ryuken.y;
  cast(w, korgath, 0);
  run(w, 0.5);
  assert.ok(ryuken.has(F.TAUNT), 'taunt pierces immunity');
});

test('Meat Hook drags the first unit hit back to the caster', () => {
  const w = arena(['morg'], ['ignia']);
  const [u, e] = w.heroes;
  e.x = u.x + 900;
  e.y = u.y + 900;
  u.x -= 0;
  w.vision.update(w);
  const a = Math.atan2(e.y - u.y, e.x - u.x);
  e.x = u.x + Math.cos(a) * 850;
  e.y = u.y + Math.sin(a) * 850;
  const before = e.hp;
  cast(w, u, 0, { x: e.x, y: e.y });
  run(w, 2);
  assert.ok(Math.hypot(e.x - u.x, e.y - u.y) < 160, 'pulled next to Pudge');
  near(before - e.hp, 330, 25, 'pure damage');
});

test('Fissure blocks movement and later opens again', () => {
  const w = arena(['terrok'], ['elsyn']);
  const [u, e] = w.heroes;
  Object.assign(u, { x: MID - 300, y: MID + 300 });
  Object.assign(e, { x: MID, y: MID - 300 });
  cast(w, u, 0, { x: MID + 300, y: MID - 300 });
  run(w, 1);
  const zone = w.zones.find((z) => z.type === 'fissure');
  assert.ok(zone);
  const mid = [(zone.x + zone.x2) / 2, (zone.y + zone.y2) / 2];
  assert.ok(w.nav.blockedAt(...mid));
  run(w, 8);
  assert.ok(!w.nav.blockedAt(...mid));
});

test('Culling Blade executes below the threshold and resets its cooldown', () => {
  const w = arena(['korgath'], ['elsyn']);
  const [u, e] = w.heroes;
  Object.assign(e, { x: u.x + 100, y: u.y });
  e.hp = 440;
  const ab = cast(w, u, 3, { t: e });
  run(w, 1);
  assert.ok(e.dead);
  assert.ok(ab.cdEnd <= w.time);
  assert.equal(u.player.stats.kills, 1);
  assert.equal(w.score[0], 1);
});

test('Hex disables attacks and spells, Frostbite roots', () => {
  const w = arena(['maleth', 'elsyn'], ['ryuken', 'aldric']);
  const [maleth, elsyn, ryuken, aldric] = w.heroes;
  cast(w, maleth, 1, { t: ryuken });
  run(w, 0.5);
  assert.ok(ryuken.has(F.HEX) && ryuken.silenced && ryuken.ms <= 130);
  cast(w, elsyn, 1, { t: aldric });
  run(w, 0.6);
  assert.ok(aldric.has(F.ROOT) && aldric.ms === 0);
  const x = aldric.x;
  giveOrder(w, aldric, { type: 'move', x: MID + 600, y: MID - 600 });
  run(w, 1);
  assert.equal(aldric.x, x);
});

test('Purification heals allies and hurts enemies around them', () => {
  const w = arena(['thalia', 'korgath'], ['elsyn']);
  const [thalia, korgath, elsyn] = w.heroes;
  korgath.hp = 500;
  Object.assign(elsyn, { x: korgath.x + 120, y: korgath.y });
  const hp = elsyn.hp;
  const heal = cast(w, thalia, 0, { t: korgath }).val('heal');
  run(w, 0.5);
  assert.ok(korgath.hp >= 500 + heal && korgath.hp < 500 + heal + 15, `healed by ${korgath.hp - 500} instead of ${heal}`);
  assert.ok(elsyn.hp < hp - heal * 0.6);
});

test('Repel absorbs damage and dispels', () => {
  const w = arena(['thalia'], ['elsyn']);
  const [thalia, elsyn] = w.heroes;
  cast(w, elsyn, 0, { x: thalia.x, y: thalia.y });
  run(w, 0.5);
  assert.ok(thalia.has(F.SLOW));
  cast(w, thalia, 1, { t: thalia });
  run(w, 0.5);
  assert.ok(!thalia.has(F.SLOW), 'slow dispelled');
  const hp = thalia.hp;
  cast(w, elsyn, 1, { t: thalia });
  run(w, 1.5);
  assert.ok(thalia.hp >= hp - 5, 'shield absorbed the damage');
});

test('Omnislash strikes repeatedly while invulnerable', () => {
  const w = arena(['ryuken'], ['elsyn']);
  const [u, e] = w.heroes;
  Object.assign(e, { x: u.x + 200, y: u.y });
  e.hp = e.maxHp = 9000;
  e.base.hp = 8000;
  e.dirty = true;
  cast(w, u, 3, { t: e });
  let sawInvuln = false;
  run(w, 4, () => { sawInvuln ||= u.invuln; });
  assert.ok(sawInvuln);
  assert.equal(events(w, 'fx').filter((x) => x.d[1] === 'slash').length, 12);
  assert.ok(!u.omni && !u.invuln);
  assert.ok(e.hp < e.maxHp - 800);
});

test('Healing Ward heals and can be destroyed', () => {
  const w = arena(['ryuken'], ['boltz']);
  const [u, e] = w.heroes;
  u.hp = 400;
  cast(w, u, 1);
  run(w, 2.5);
  assert.ok(u.hp > 500, `hp ${u.hp}`);
  const totem = w.units.find((q) => q.kind === K.SUMMON);
  assert.ok(totem);
  giveOrder(w, e, { type: 'attack', t: totem });
  run(w, 6);
  assert.ok(totem.dead);
});

test('Echo Slam scales with the number of enemies', () => {
  const dmg = (foes) => {
    const w = arena(['terrok'], foes);
    const e = w.heroes[1];
    w.heroes[0].abilities[2].level = 0;
    const hp = e.hp;
    cast(w, w.heroes[0], 3);
    run(w, 0.4);
    return hp - e.hp;
  };
  const one = dmg(['elsyn']);
  const three = dmg(['elsyn', 'ignia', 'maleth']);
  assert.ok(three > one * 1.8, `${one} -> ${three}`);
});

test('Mana Drain steals mana until out of range', () => {
  const w = arena(['maleth'], ['elsyn']);
  const [u, e] = w.heroes;
  u.mana = 100;
  const mana = e.mana;
  cast(w, u, 2, { t: e });
  run(w, 2);
  assert.ok(e.mana < mana - 120 && u.mana > 200);
  assert.ok(u.channel);
  e.x += 1500;
  e.y -= 1500;
  run(w, 0.5);
  assert.ok(!u.channel);
});

test('a stun interrupts a channel', () => {
  const w = arena(['elsyn'], ['aldric']);
  const [elsyn, aldric] = w.heroes;
  cast(w, elsyn, 3);
  run(w, 1);
  assert.ok(elsyn.channel);
  cast(w, aldric, 0, { t: elsyn });
  run(w, 1);
  assert.ok(!elsyn.channel);
  run(w, 0.2);
  assert.equal(w.zones.length, 0);
});

test('Guardian Angel prevents physical damage', () => {
  const w = arena(['thalia'], ['aldric']);
  const [thalia, aldric] = w.heroes;
  cast(w, thalia, 3);
  run(w, 0.4);
  Object.assign(aldric, { x: thalia.x + 100, y: thalia.y });
  giveOrder(w, aldric, { type: 'attack', t: thalia });
  run(w, 3);
  assert.equal(thalia.hp, thalia.maxHp);
});
