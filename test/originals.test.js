import test from 'node:test';
import assert from 'node:assert/strict';
import { F, K } from '../shared/constants.js';
import { ABILITIES, HEROES, HERO_IDS } from '../shared/heroes.js';
import { addBot, BotBrain } from '../server/sim/bots.js';
import { addBuff } from '../server/sim/buffs.js';
import { dealDamage } from '../server/sim/combat.js';
import { spawnBoss } from '../server/sim/creeps.js';
import { arena, cast, events, giveOrder, hero, run } from './helpers.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ~${b}, got ${a}`);
const magic = (t, v) => v * (1 - t.mr);
/** The value of an ability at its highest level. */
const top = (id, key) => [ABILITIES[id].v[key]].flat().at(-1);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Full of life, and nothing of what is lost grows back. */
function noRegen(e) {
  e.base.hpRegen = 0;
  e.recalc();
  e.base.hpRegen = -e.hpRegen;
  e.recalc();
  e.hp = e.maxHp;
}
const mines = (w) => w.units.filter((u) => u.type === 'mine' && !u.dead);

test('24 heroes: four abilities each, one of them the ultimate, and an order in which bots can learn them', () => {
  assert.equal(HERO_IDS.length, 24);
  const count = (attr) => HERO_IDS.filter((id) => HEROES[id].attr === attr).length;
  assert.deepEqual([count('str'), count('agi'), count('int')], [8, 8, 8]);
  for (const id of HERO_IDS) {
    const h = HEROES[id];
    const defs = h.abilities.map((a) => ABILITIES[a]);
    assert.ok(defs.length === 4 && defs.every(Boolean), `${id} has four abilities`);
    assert.deepEqual(defs.map((d) => !!d.ult), [false, false, false, true], `${id}: R is the ultimate`);
    assert.equal([...h.skill].sort().join(''), 'EEEEQQQQRRRWWWW', `${id} learns everything by level 15`);
    assert.equal(h.skill[5], 'R', `${id} learns the ultimate at level 6`);
  }
  assert.equal(new Set(HERO_IDS.map((id) => HEROES[id].name)).size, 24);
  assert.equal(new Set(Object.values(ABILITIES).map((d) => d.name)).size, Object.keys(ABILITIES).length, 'no name is used twice');
});

test('Shrapnel falls at once, near and far, and has three charges that come back', () => {
  for (const d of [300, 1700]) {
    const w = arena(['boltz'], ['korgath']);
    const [u, e] = w.heroes;
    [u.x, u.y] = [3000, 9000]; // along the diagonal of the map there is a lane without trees
    [e.x, e.y] = [u.x + d * Math.SQRT1_2, u.y - d * Math.SQRT1_2];
    w.vision.update(w);
    const hp = e.hp;
    cast(w, u, 0, { x: e.x, y: e.y });
    run(w, 0.3);
    assert.ok(e.hp < hp, `${d} away: hurt after 0.3 seconds`);
  }
  const w = arena(['boltz'], ['korgath']);
  const [u, e] = w.heroes;
  const ab = u.abilities[0];
  for (let i = 0; i < 3; i++) {
    u.mana = u.maxMana;
    cast(w, u, 0, { x: e.x + i * 40, y: e.y });
    run(w, 0.8);
  }
  assert.equal(ab.charges, 0);
  const mana = u.mana;
  cast(w, u, 0, { x: e.x, y: e.y });
  run(w, 0.5);
  assert.ok(u.mana >= mana, 'without a charge nothing happens');
  run(w, ab.def.restore - 2);
  assert.equal(ab.charges, 1);
  run(w, ab.def.restore * 3);
  assert.equal(ab.charges, 3, 'never more than three');
});

test('a bot that runs home does not get stuck in Shrapnel that lies across its way', () => {
  for (const off of [0.3, 0.6, 0.9]) {
    const w = arena(['boltz'], ['ignia']);
    const [u, e] = w.heroes;
    [u.x, u.y] = [3000, 9000];
    [e.x, e.y] = [u.x + 500, u.y - 500];
    w.vision.update(w);
    addBot(w, e.player, 'hard');
    e.hp = e.maxHp * 0.2;
    const r = u.abilities[0].val('radius') * off * Math.SQRT1_2;
    cast(w, u, 0, { x: e.x + r, y: e.y - r });
    let inside = 0;
    run(w, 10, () => {
      if (w.zones.some((z) => z.type === 'grapeshot' && Math.hypot(e.x - z.x, e.y - z.y) < z.radius)) inside += 1 / 30;
    });
    assert.ok(inside < 4, `cloud ${off} of its radius ahead: ${inside.toFixed(1)} s of 10 inside`);
  }
});

test('Proximity Mines hide, wait for a foe, and Remote Mines set them off', () => {
  const w = arena(['kettle'], ['korgath', 'ignia']);
  const [u, e, far] = w.heroes;
  [e.x, e.y] = [u.x + 900, u.y - 900];
  [far.x, far.y] = [u.x + 1500, u.y - 1500];
  const spot = { x: u.x + 200, y: u.y - 200 };
  cast(w, u, 0, spot);
  run(w, 0.5);
  const [mine] = mines(w);
  assert.ok(mine && !mine.has(F.INVIS), 'it can be seen while it is being buried');
  run(w, 1.2);
  assert.ok(mine.has(F.INVIS));
  assert.ok(!w.vision.canSee(1, mine), 'the other side does not see it');
  const hp = e.hp;
  [e.x, e.y] = [mine.x + 60, mine.y - 60];
  run(w, 0.3);
  assert.ok(!mine.has(F.INVIS) && !mine.dead, 'the fuse burns, everybody sees it');
  assert.ok(e.hp >= hp);
  run(w, 1);
  assert.ok(mine.dead);
  near(hp - e.hp, magic(e, top('buried_pot', 'damage')), 25, 'the blast');

  [e.x, e.y] = [u.x + 900, u.y - 900];
  u.mana = u.maxMana;
  cast(w, u, 0, spot);
  run(w, 1.6);
  assert.equal(mines(w).length, 1);
  u.mana = u.maxMana;
  cast(w, u, 3, spot);
  run(w, 2.9);
  assert.equal(mines(w).length, 0, 'the big charge takes the mine with it');
});

test('a hero destroys a mine with one hit, and there are never more than twelve', () => {
  const w = arena(['kettle'], ['korgath']);
  const [u, e] = w.heroes;
  [e.x, e.y] = [u.x + 330, u.y - 330];
  const ab = u.abilities[0];
  cast(w, u, 0, { x: u.x + 60, y: u.y - 60 });
  run(w, 0.4);
  const [mine] = mines(w);
  giveOrder(w, e, { type: 'attack', t: mine });
  run(w, 1.1);
  assert.ok(mine.dead);
  [e.x, e.y] = [u.x + 1500, u.y - 1500];
  for (let i = 0; i < 14; i++) {
    ab.charges = 3;
    ab.cdEnd = 0;
    u.mana = u.maxMana;
    cast(w, u, 0, { x: u.x + Math.cos(i) * 260, y: u.y + Math.sin(i) * 260 });
    run(w, 0.3);
  }
  assert.equal(mines(w).length, 12);
});

test("Reaper's Scythe hurts for what is missing and feeds Necrophos for good", () => {
  const w = arena(['mycel'], ['ignia', 'korgath']);
  const [u, e, big] = w.heroes;
  const ab = u.abilities[3];
  cast(w, u, 3, { t: big });
  run(w, 1);
  assert.ok(big.has(F.STUN));
  run(w, 1.5);
  assert.ok(big.maxHp - big.hp < big.maxHp * 0.2, 'nothing missing, nothing lost (only the rot around her)');
  ab.cdEnd = 0;
  u.mana = u.maxMana;
  const regen = u.hpRegen;
  e.hp = e.maxHp * 0.3;
  cast(w, u, 3, { t: e });
  run(w, 2.4);
  assert.ok(e.dead);
  assert.equal(ab.stacks, 1);
  near(u.hpRegen - regen, top('back_to_the_soil', 'regen'), 0.01, 'more regeneration');
});

test('Heartstopper Aura takes what its text says, from everybody in reach and nobody else', () => {
  for (const level of [1, 2, 3, 4]) {
    const w = arena(['mycel'], ['korgath', 'ignia']);
    const [u, near1, far] = w.heroes;
    u.abilities[2].level = level;
    far.x = u.x + ABILITIES.slow_decay.radius + 100;
    far.y = u.y;
    for (const e of [near1, far]) noRegen(e);
    const t = w.time;
    run(w, 40);
    const share = (near1.maxHp - near1.hp) / near1.maxHp / (w.time - t);
    near(share * 100, ABILITIES.slow_decay.v.pct[level - 1] * (1 - near1.mr), 0.02, `level ${level}: percent of the health per second`);
    assert.equal(far.hp, far.maxHp, 'out of reach');
    assert.ok(near1.lastHit < t && near1.lastHeroHit < t, 'does not count as being hit');
  }
});

test('Heartstopper Aura: signs for both sides, also against status resistance', () => {
  const w = arena(['mycel'], ['korgath']);
  const [u, e] = w.heroes;
  addBuff(w, e, { id: 'tough', dur: 99, props: { statusRes: 70 } });
  run(w, 1);
  run(w, 3, () => assert.ok(e.buff('slow_decay') && u.buff('slow_decay:own'), 'the icons stay'));
  e.x += 2000;
  run(w, 1.2);
  assert.ok(!e.buff('slow_decay'), 'gone after leaving');
  u.abilities[2].level = 0;
  run(w, 1.2);
  assert.ok(!u.buff('slow_decay:own'), 'no aura, no ring');
});

test('Heartstopper Aura lets sleeping monsters lie', () => {
  const w = arena(['mycel']);
  const [u] = w.heroes;
  spawnBoss(w);
  const { boss } = w;
  const stay = () => { [u.x, u.y] = [boss.x + 500, boss.y]; };
  boss.base.hpRegen = 0;
  boss.recalc();
  run(w, 5, stay);
  assert.equal(boss.hp, boss.maxHp);
  assert.ok(!boss.awake);
  boss.awake = true;
  boss.target = u;
  run(w, 1.2, () => { boss.awake = true; stay(); });
  assert.ok(boss.hp < boss.maxHp, 'awake, he feels it');
});

test('Heartstopper Aura kills count for Necrophos and feed him', () => {
  const w = arena(['mycel'], ['korgath']);
  const [u, e] = w.heroes;
  e.hp = 4;
  u.hp = 300;
  u.mana = 50;
  const [hp, mana] = [u.hp, u.mana];
  run(w, 0.7);
  assert.ok(e.dead);
  assert.equal(u.player.stats.kills, 1);
  assert.ok(u.hp - hp >= top('slow_decay', 'hp') * 8 && u.mana - mana >= top('slow_decay', 'mp') * 8);
});

test('Ghost Shroud: no blow hurts, spells hurt more, and no attacks', () => {
  const w = arena(['mycel'], ['korgath']);
  const [u, e] = w.heroes;
  cast(w, u, 1);
  run(w, 0.2);
  assert.ok(u.has(F.DISARM));
  let hp = u.hp;
  dealDamage(w, e, u, 300, 'physical');
  assert.equal(u.hp, hp);
  const mr = u.mr;
  dealDamage(w, e, u, 300, 'magic');
  near(hp - u.hp, 300 * (1 - mr), 3);
  assert.ok(mr < 0.12, `less magic resistance: ${mr}`);
  hp = e.ms;
  assert.ok(hp < HEROES.korgath.ms, 'enemies nearby are slower');
});

test('Multicast repeats spells about as often as it says', () => {
  const w = arena(['hulda'], ['korgath']);
  const [u, e] = w.heroes;
  const ab = u.abilities[0];
  let extra = 0;
  const n = 120;
  for (let i = 0; i < n; i++) {
    for (const h of w.heroes) [h.hp, h.mana] = [h.maxHp, h.maxMana];
    ab.cdEnd = 0;
    e.buffs.length = 0;
    cast(w, u, 0, { t: e });
    run(w, 2.6, () => { for (const l of events(w, 'fx').filter((q) => q.d[1] === 'lucky')) if (!l.seen) { l.seen = true; extra += l.d[4].n - 1; } });
  }
  const { x2, x3, x4 } = ABILITIES.twice_lucky.v;
  near(extra / n, (x2[2] + x3[2] + x4[2]) / 100, 0.25, 'extra casts for each cast');
});

test('Reincarnation brings Wraith King back once, without giving a kill', () => {
  const w = arena(['tallow'], ['korgath']);
  const [u, e] = w.heroes;
  dealDamage(w, e, u, 99999, 'pure');
  assert.equal(e.player.stats.kills, 0);
  run(w, 1);
  assert.ok(u.dead || u.hp <= 0 || u.invuln, 'he is out for a moment');
  run(w, 2.5);
  assert.ok(!u.dead);
  near(u.hp, u.maxHp, u.maxHp * 0.05);
  dealDamage(w, e, u, 99999, 'pure');
  run(w, 4);
  assert.ok(u.dead, 'not a second time');
  assert.equal(e.player.stats.kills, 1);
});

test('Ravage runs outwards, throws up and stuns whom it reaches, and drags nobody', () => {
  const w = arena(['barnacle'], ['ignia', 'aldric', 'morg']);
  const [u, near, far, out] = w.heroes;
  for (const [e, d] of [[near, 250], [far, 1100], [out, 1400]]) [e.x, e.y] = [u.x + d * Math.SQRT1_2, u.y - d * Math.SQRT1_2];
  const at = [far.x, far.y];
  const hp = [near.hp, far.hp, out.hp];
  cast(w, u, 3);
  run(w, 0.8);
  assert.ok(near.has(F.STUN) && near.hp < hp[0], 'the near one at once');
  assert.ok(!far.has(F.STUN) && far.hp === hp[1], 'the far one not yet');
  run(w, 1.3);
  assert.ok(far.has(F.STUN) && far.hp < hp[1], 'the far one later');
  assert.deepEqual([far.x, far.y], at, 'and he stays where he is');
  assert.ok(!out.has(F.STUN) && out.hp === hp[2], 'nobody beyond its reach');
});

test('Ravage hits once, and not whoever is behind the wave or immune to magic', () => {
  const w = arena(['barnacle'], ['ignia', 'aldric', 'morg']);
  const [u, once, jumper, immune] = w.heroes;
  [once.x, once.y] = [u.x + 200, u.y];
  [jumper.x, jumper.y] = [u.x, u.y - 1100];
  [immune.x, immune.y] = [u.x - 250, u.y];
  w.addBuff(immune, { id: 'bkb', dur: 5, states: F.IMMUNE }, immune);
  const hp = [jumper.hp, immune.hp];
  cast(w, u, 3);
  run(w, 0.9);
  const left = once.hp;
  [once.x, once.y] = [u.x + 1000, u.y];
  [jumper.x, jumper.y] = [u.x, u.y - 150];
  run(w, 1.4);
  assert.ok(once.hp >= left, 'not a second time');
  assert.ok(!jumper.has(F.STUN) && jumper.hp >= hp[0], 'it had passed already');
  assert.ok(!immune.has(F.STUN) && immune.hp >= hp[1]);
});

test('Kraken Shell takes more off an attack while it is cast, and half as much if a creep attacks', () => {
  const w = arena(['barnacle'], ['korgath']);
  const [u, e] = w.heroes;
  const block = top('barnacled_shell', 'block');
  const lost = (src) => { noRegen(u); dealDamage(w, src, u, 1000, 'pure', { attack: true }); return u.maxHp - u.hp; };
  near(lost(e), 1000 - block, 1);
  near(lost({ ...e, kind: K.CREEP, isHero: false }), 1000 - block / 2, 1);
  const ms = u.ms;
  cast(w, u, 1);
  run(w, 0.1);
  near(lost(e), 1000 - 2 * block, 1);
  assert.ok(u.ms < ms * 0.65, 'and he is slow');
  run(w, 4.2);
  near(lost(e), 1000 - block, 1);
});

test('Kraken Shell shakes a stun off', () => {
  const w = arena(['barnacle'], ['aldric']);
  const [u, a] = w.heroes;
  u.hp = u.maxHp;
  cast(w, a, 0, { t: u });
  run(w, 0.8);
  assert.ok(u.has(F.STUN));
  for (let i = 0; i < 3; i++) dealDamage(w, a, u, 260, 'pure');
  assert.ok(!u.has(F.STUN), 'enough damage and he shakes himself');
});

test('Riki: unseen when he keeps still, deadly from behind', () => {
  const w = arena(['zilk'], ['korgath']);
  const [u, e] = w.heroes;
  run(w, 2.6);
  assert.ok(u.has(F.INVIS) && !w.vision.canSee(1, u));
  const hp = e.hp;
  e.facing = Math.atan2(u.y - e.y, u.x - e.x); // looks at him, but Blink Strike takes him behind
  cast(w, u, 1, { t: e });
  run(w, 0.7);
  assert.ok(!u.has(F.INVIS));
  assert.ok(Math.cos(e.facing - Math.atan2(u.y - e.y, u.x - e.x)) < 0, 'he stands behind');
  assert.ok(hp - e.hp > 150, `a stab in the back: ${hp - e.hp}`);
  // the same blow with and without Backstab
  const blow = (level) => {
    const v = arena(['zilk'], ['korgath']);
    const [a, b] = v.heroes;
    a.abilities[2].level = level;
    a.modsDirty = true;
    run(v, 0.1);
    cast(v, a, 1, { t: b });
    const full = b.hp;
    run(v, 3, () => { if (b.hp < full - 20) a.autoAttack = false; });
    return [full - b.hp, a.agi];
  };
  const [[plain], [stab]] = [blow(0), blow(4)];
  assert.ok(stab > plain * 1.2, `${plain} without, ${stab} with it`);
});

test('Poison Attack adds up, Corrosive Skin answers whoever hits', () => {
  const w = arena(['bryony'], ['korgath']);
  const [u, e] = w.heroes;
  cast(w, u, 0);
  run(w, 0.1);
  giveOrder(w, u, { type: 'attack', t: e });
  run(w, 6);
  assert.equal(e.buff('poison_darts').stacks, top('poison_darts', 'stacks'), 'no more than that');
  giveOrder(w, u, { type: 'stop' });
  [e.x, e.y] = [u.x + 100, u.y];
  giveOrder(w, e, { type: 'attack', t: u });
  run(w, 2);
  assert.ok(e.buff('thornskin'));
});

test('Fury Swipes hurt more with every hit, Overpower hits fast, Enrage barely feels it', () => {
  const w = arena(['grimbrok'], ['korgath']);
  const [u, e] = w.heroes;
  [e.x, e.y] = [u.x + 120, u.y];
  e.hp = e.maxHp = 9000;
  const hits = [];
  cast(w, u, 1);
  run(w, 0.1);
  giveOrder(w, u, { type: 'attack', t: e });
  let hp = e.hp;
  run(w, 1.6, () => {
    if (e.hp < hp - 20) hits.push(hp - e.hp);
    hp = e.hp;
  });
  assert.ok(hits.length >= 5, `six blows at once, saw ${hits.length}`);
  assert.ok(hits.at(-1) > hits[0] + 60, `${hits.map(Math.round)}`);
  giveOrder(w, u, { type: 'stop' });
  cast(w, u, 3);
  run(w, 0.1);
  hp = u.hp;
  dealDamage(w, e, u, 400, 'pure');
  near(hp - u.hp, 400 * (1 - top('too_angry', 'less') / 100), 3);
});

test('Lucent Beam hurts and stuns, Lunar Blessing helps friends and sees at night, Eclipse shares its beams out', () => {
  const w = arena(['hopscotch', 'aldric'], ['korgath', 'ignia']);
  const [u, a, e, f] = w.heroes;
  run(w, 0.6);
  assert.ok(a.buff('lunar_blessing') && !e.buff('lunar_blessing'));
  assert.equal(a.bonusDmg, top('lunar_blessing', 'damage'));
  assert.equal(u.visionRadius(true) - a.visionRadius(true), top('lunar_blessing', 'night'));
  assert.equal(u.visionRadius(false), a.visionRadius(false));
  let { hp } = e;
  cast(w, u, 0, { t: e });
  run(w, 0.5);
  assert.ok(e.has(F.STUN));
  near(hp - e.hp, magic(e, top('lucent_beam', 'damage')), 8);
  run(w, 1);
  for (const h of [e, f]) h.hp = h.maxHp = 9000;
  hp = 9000;
  cast(w, u, 3);
  run(w, 6);
  const { rings, damage, max } = ABILITIES.curtain_call.v;
  const beams = [e, f].map((h) => Math.round((hp - h.hp) / magic(h, damage[2])));
  assert.ok(beams.every((n) => n > 0 && n <= max), `${beams}`);
  assert.ok(beams[0] + beams[1] <= rings[2]);
});

test('Moon Glaives go on to the next enemies and get weaker', () => {
  const w = arena(['hopscotch'], ['korgath', 'aldric', 'morg']);
  const [u, a, b, c] = w.heroes;
  [a.x, a.y] = [u.x + 300, u.y];
  [b.x, b.y] = [u.x + 550, u.y + 60];
  [c.x, c.y] = [u.x + 800, u.y];
  w.vision.update(w);
  const hp = [a, b, c].map((h) => h.hp);
  giveOrder(w, u, { type: 'attack', t: a });
  run(w, 1.4);
  const lost = [a, b, c].map((h, i) => hp[i] - h.hp);
  assert.ok(lost.every((l) => l > 0), `all three were hit: ${lost.map(Math.round)}`);
  assert.ok(lost[2] < lost[0], 'the last one least');
});

test("Arc Lightning jumps along, Static Field burns with every spell, Thundergod's Wrath finds everybody", () => {
  const w = arena(['straw'], ['korgath', 'aldric', 'morg']);
  const [u, a, b, c] = w.heroes;
  [a.x, a.y] = [u.x + 300, u.y];
  [b.x, b.y] = [u.x + 650, u.y];
  [c.x, c.y] = [u.x + 1000, u.y - 60];
  w.vision.update(w);
  const hp = [a, b, c].map((h) => h.hp);
  cast(w, u, 0, { t: a });
  run(w, 1);
  assert.ok([a, b, c].every((h, i) => h.hp < hp[i] - 60), 'the spark reached all three');
  [c.x, c.y] = [9750, 3000]; // far away in the dark
  w.vision.update(w);
  assert.ok(!w.vision.canSee(0, c));
  c.hp = c.maxHp;
  u.mana = u.maxMana;
  cast(w, u, 3);
  run(w, 1);
  near(c.maxHp - c.hp, magic(c, top('whole_sky', 'damage')), 30, 'struck far away');
  assert.ok(w.vision.canSee(0, c), 'and seen');
});

test('Paralyzing Cask jumps on between enemies, stuns them and hurts more every time', () => {
  const { damage, more, bounces } = ABILITIES.paralyzing_cask.v;
  const w = arena(['witch_doctor'], ['korgath', 'aldric']);
  const [u, a, b] = w.heroes;
  for (const e of [a, b]) noRegen(e);
  const hits = [];
  cast(w, u, 0, { t: a });
  run(w, 2.5, () => {
    for (const l of events(w, 'fx').filter((q) => q.d[1] === 'cask' && !q.seen)) {
      l.seen = true;
      hits.push([a, b].find((e) => e.id === l.d[4].u));
      assert.ok(hits.at(-1).has(F.STUN));
    }
  });
  assert.equal(hits.length, bounces[3] + 1);
  assert.ok(hits.every((e, i) => e !== hits[i - 1]), 'to somebody else every time');
  for (const e of [a, b]) near(e.maxHp - e.hp, hits.reduce((sum, h, i) => sum + (h === e ? magic(e, damage[3] + i * more) : 0), 0), 2, e.type);

  const alone = arena(['witch_doctor'], ['korgath']);
  cast(alone, alone.heroes[0], 0, { t: alone.heroes[1] });
  run(alone, 2);
  assert.equal(events(alone, 'fx').filter((q) => q.d[1] === 'cask').length, 1, 'with nobody else around it hits once');
});

test('Voodoo Restoration heals friends in reach, eats mana, and goes out without it', () => {
  const { heal, drain } = ABILITIES.voodoo_restoration.v;
  const w = arena(['witch_doctor', 'aldric', 'korgath'], ['ignia']);
  const [u, , far] = w.heroes;
  [far.x, far.y] = [u.x - ABILITIES.voodoo_restoration.radius - 100, u.y];
  const ab = u.abilities[1];
  const gain = () => {
    for (const h of w.heroes) h.hp = 300;
    u.mana = 300;
    run(w, 2);
    return [...w.heroes.map((h) => h.hp - 300), u.mana - 300];
  };
  const without = gain();
  cast(w, u, 1);
  assert.ok(ab.on && events(w, 'k').some((l) => l.d[2] === 'voodoo_restoration'), 'everybody near sees and hears it');
  run(w, 0.5);
  const more = gain().map((v, i) => v - without[i]);
  [2 * heal[3], 2 * heal[3], 0, 0, -2 * drain[3]].forEach((v, i) => near(more[i], v, 4, ['himself', 'a friend', 'a friend far away', 'an enemy', 'mana'][i]));
  u.mana = 2;
  run(w, 1);
  assert.ok(!ab.on && !u.buff('voodoo_restoration'), 'no mana, no healing');
});

test('Maledict takes its share of everything lost since it began', () => {
  const { dps, burst, every, duration } = ABILITIES.maledict.v;
  const w = arena(['witch_doctor'], ['korgath', 'aldric']);
  const [u, e, far] = w.heroes;
  [far.x, far.y] = [e.x + ABILITIES.maledict.radius + 80, e.y];
  for (const h of [e, far]) noRegen(h);
  cast(w, u, 2, { x: e.x, y: e.y });
  run(w, 1.9);
  dealDamage(w, u, e, 500, 'pure');
  let lost = 500;
  for (let s = 1; s <= duration; s++) {
    lost += magic(e, dps[3]);
    if (s % every === 0) lost += magic(e, (lost * burst[3]) / 100);
  }
  run(w, duration);
  near(e.maxHp - e.hp, lost, 6, 'what the curse took');
  assert.ok(!e.buff('maledict'));
  assert.equal(events(w, 'fx').filter((q) => q.d[1] === 'curse').length, duration / every);
  assert.equal(far.hp, far.maxHp, 'only those who were there when it began');
});

test('Death Ward shoots as long as he channels, at whom he says, and nobody can touch it', () => {
  const { damage, every } = ABILITIES.death_ward.v;
  const w = arena(['witch_doctor'], ['korgath', 'aldric']);
  const [u, a, b] = w.heroes;
  [a.x, a.y] = [u.x + 480, u.y];
  [b.x, b.y] = [u.x + 700, u.y + 200];
  for (const e of [a, b]) noRegen(e);
  w.vision.update(w);
  cast(w, u, 3, { x: u.x + 330, y: u.y });
  run(w, 1.6);
  const ward = w.units.find((q) => q.type === 'death_ward');
  assert.ok(u.channel && ward && a.hp < a.maxHp, 'it shoots');
  assert.equal(b.hp, b.maxHp, 'at the closest one');
  assert.ok(Number.isInteger(Math.round((a.maxHp - a.hp) * 1e6) / 1e6 / damage[2]), 'armor does not help');
  giveOrder(w, u, { type: 'attack', t: b });
  run(w, 0.4); // what was already on its way arrives
  const [hpA, hpB] = [a.hp, b.hp];
  giveOrder(w, a, { type: 'attack', t: ward });
  run(w, 2.2);
  assert.ok(u.channel, 'an order to attack does not end the channel');
  assert.equal(a.hp, hpA, 'the first one is left alone');
  near((hpB - b.hp) / damage[2], 2.2 / every, 1, 'shots at the second one');
  assert.ok(!ward.dead && w.vision.canSee(1, ward), 'enemies see it, but cannot hurt it');
  giveOrder(w, u, { type: 'move', x: u.x - 200, y: u.y });
  run(w, 0.1);
  assert.ok(!u.channel && ward.dead, 'any other order ends it');
});

test('Dual Breath gets wider on its way, slows and burns', () => {
  const { dps, slow, duration } = ABILITIES.dual_breath.v;
  const w = arena(['jakiro'], ['korgath', 'aldric']);
  const [u, close, far] = w.heroes;
  // both as far beside the middle of the wave: it passes the first one and touches the second one
  [close.x, close.y] = [u.x + 160, u.y + 235];
  [far.x, far.y] = [u.x + 740, u.y + 235];
  for (const e of [close, far]) noRegen(e);
  const { ms } = far;
  cast(w, u, 0, { x: u.x + 600, y: u.y });
  run(w, 1.4);
  assert.deepEqual(events(w, 'l').map((l) => [l.d[2], l.d[8], l.d[10]]), [['icebreath', 300, 550], ['firebreath', 300, 550]], 'both widths are told to the players');
  assert.equal(close.hp, close.maxHp);
  assert.ok(far.buff('dual_breath') && far.buff('dual_breath:ice'));
  near(far.ms, ms * (1 - slow[3] / 100), 2);
  run(w, duration + 0.5);
  near(far.maxHp - far.hp, magic(far, dps[3] * duration), 12, 'the burn');
  near(far.ms, ms, 1);
});

test('Ice Path stuns whoever touches it while it lies there, but only once', () => {
  const { damage, stun, duration } = ABILITIES.ice_path.v;
  const w = arena(['jakiro'], ['korgath', 'aldric', 'ignia']);
  const [u, on, beside, late] = w.heroes;
  [on.x, on.y] = [u.x + 1000, u.y];
  [beside.x, beside.y] = [u.x + 500, u.y + 220];
  [late.x, late.y] = [u.x + 500, u.y - 400];
  for (const e of [on, beside, late]) noRegen(e);
  cast(w, u, 1, { x: u.x + 500, y: u.y });
  run(w, ABILITIES.ice_path.castPoint + 0.1);
  assert.ok(w.zones.length === 1 && !on.has(F.STUN), 'there is a moment to get away');
  run(w, 0.4);
  assert.ok(on.has(F.STUN), 'also at the far end');
  assert.ok(!beside.has(F.STUN));
  [late.x, late.y] = [u.x + 500, u.y];
  run(w, 0.2);
  assert.ok(late.has(F.STUN), 'stepped on it later');
  run(w, stun[3] + 0.2);
  assert.ok(w.zones.length === 1 && !late.has(F.STUN) && !on.has(F.STUN), 'still there, but it has had them');
  near(late.maxHp - late.hp, magic(late, damage), 1);
  run(w, duration[3]);
  assert.equal(w.zones.length, 0);
});

test('Liquid Fire burns everybody around the target, buildings too, and can be switched at any time', () => {
  const { dps, as, duration, building } = ABILITIES.liquid_fire.v;
  const w = arena(['jakiro'], ['korgath', 'aldric', 'ignia']);
  const [u, t, beside, far] = w.heroes;
  [t.x, t.y] = [u.x + 300, u.y];
  [beside.x, beside.y] = [t.x + 220, t.y];
  [far.x, far.y] = [t.x + 420, t.y];
  for (const e of [t, beside, far]) noRegen(e);
  const speed = beside.as;
  const ab = cast(w, u, 2);
  assert.ok(ab.on);
  const { mana } = u;
  giveOrder(w, u, { type: 'attack', t });
  run(w, 1);
  giveOrder(w, u, { type: 'stop' });
  assert.ok(t.buff('liquid_fire') && beside.buff('liquid_fire') && !far.buff('liquid_fire'));
  assert.ok(u.mana < mana && ab.cdEnd > w.time);
  assert.equal(speed - beside.as, as[3]);
  cast(w, u, 2);
  assert.ok(!ab.on, 'off while it cools down');
  addBuff(w, u, { id: 'quiet', dur: 1, states: F.SILENCE });
  cast(w, u, 2);
  assert.ok(ab.on, 'and on again while silenced');
  run(w, duration + 0.5);
  near(beside.maxHp - beside.hp, magic(beside, dps[3] * duration), 14, 'the burn');
  // a tower
  const tower = w.buildings.find((q) => q.team === 1 && q.kind === K.TOWER && !q.locked);
  [u.x, u.y] = [tower.x - 330, tower.y];
  w.vision.update(w);
  ab.cdEnd = 0;
  u.mana = u.maxMana;
  giveOrder(w, u, { type: 'attack', t: tower });
  run(w, 3, () => { if (tower.buff('liquid_fire')) giveOrder(w, u, { type: 'stop' }); });
  assert.ok(tower.buff('liquid_fire'), 'the tower burns');
  const { hp } = tower;
  run(w, 2);
  near(hp - tower.hp, (2 * dps[3] * building) / 100, dps[3] / 2, 'and suffers');
});

test('Macropyre burns along its whole length, and for a moment in those who got out', () => {
  const { dps, duration, linger } = ABILITIES.macropyre.v;
  const w = arena(['jakiro'], ['korgath', 'aldric']);
  const [u, e, beside] = w.heroes;
  [e.x, e.y] = [u.x + 1330, u.y];
  [beside.x, beside.y] = [u.x + 700, u.y + 330];
  for (const h of [e, beside]) noRegen(h);
  cast(w, u, 3, { x: u.x + 500, y: u.y });
  run(w, ABILITIES.macropyre.castPoint + 0.4);
  const { hp } = e;
  run(w, 3);
  near(hp - e.hp, magic(e, dps[2] * 3), magic(e, dps[2] * 0.35), 'three seconds in the fire');
  e.y += 700;
  run(w, linger + 0.4);
  assert.ok(!e.buff('macropyre'));
  const out = e.hp;
  run(w, 1);
  assert.equal(e.hp, out);
  assert.equal(beside.hp, beside.maxHp);
  run(w, duration);
  assert.equal(w.zones.length, 0);
});

test('bots step out of a line of fire by the short way, and look after what is switched on and off', () => {
  const w = arena(['jakiro'], ['korgath']);
  const [u, e] = w.heroes;
  [e.x, e.y] = [u.x + 900, u.y + 200];
  const brain = new BotBrain(w, e.player, 'hard');
  cast(w, u, 3, { x: u.x + 500, y: u.y });
  run(w, 0.6);
  assert.ok(brain.dodge(), 'there is something to run from');
  near(e.order.x, e.x, 5, 'straight to the side');
  assert.ok(e.order.y > u.y + 250 + 24, 'and all the way out');

  const v = arena(['witch_doctor', 'aldric']);
  const [doctor, friend] = v.heroes;
  const nurse = new BotBrain(v, doctor.player, 'hard');
  const heals = () => {
    run(v, 0.6);
    nurse.perceive();
    nurse.switches();
    return doctor.abilities[1].on;
  };
  assert.ok(!heals(), 'nobody is hurt');
  friend.hp = friend.maxHp * 0.5;
  assert.ok(heals(), 'a friend is hurt');
  doctor.mana = doctor.maxMana * 0.2;
  assert.ok(!heals(), 'too little mana left');
});

test('a dead mine, dart, glaive or ward leaves nothing behind', () => {
  const w = arena(['kettle', 'zilk', 'bryony', 'witch_doctor'], ['hopscotch', 'grimbrok', 'jakiro']);
  for (const u of w.heroes) for (let i = 0; i < 4; i++) {
    const e = w.heroes.find((h) => h.team !== u.team && !h.dead);
    if (!u.dead && e && ABILITIES[HEROES[u.type].abilities[i]].target !== 'passive') cast(w, u, i, { t: e, x: e.x, y: e.y });
    run(w, 0.4);
  }
  for (const h of [...w.heroes]) w.kill(h, null);
  run(w, 20);
  assert.equal(w.projectiles.length, 0);
  assert.equal(w.zones.length, 0);
  assert.ok(w.units.filter((q) => q.kind === K.WARD && !q.dead).length <= 1, 'only the waiting mine');
});
