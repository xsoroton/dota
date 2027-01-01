// What bots make of the commands of a player, and whether they stick to what they decided.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDS, F, K } from '../shared/constants.js';
import { Session } from '../server/session.js';
import { addBuff } from '../server/sim/buffs.js';
import { giveOrder } from '../server/sim/orders.js';
import { World } from '../server/sim/world.js';
import { addBot } from '../server/sim/bots.js';
import { HOME, MID } from './helpers.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const ME = { pid: 0 }; // the client of the player

/** A match with a player and four bots against heroes who stand in their base: everything starts at `time`. */
function match(time = 45) {
  const seat = (team, hero, bot) => ({ team, hero, name: hero, ...(bot ? { diff: 'hard' } : { client: { token: 'me' } }) });
  const s = new Session({
    seed: 5, speed: 'quick', onEnd() {},
    seats: [seat(0, 'korgath'), ...['ryuken', 'ignia', 'boltz', 'thalia'].map((h) => seat(0, h, true)), ...['grimbrok', 'vesper', 'elsyn', 'zilk', 'aldric'].map((h) => seat(1, h, true))],
  });
  const w = s.world;
  for (const p of w.players.slice(5)) p.brain.detach();
  const said = [];
  const run = (seconds, each) => {
    for (const end = w.time + seconds; w.time < end;) {
      w.step();
      said.push(...w.events.filter((e) => e.team === 0 && ['cmd', 'say'].includes(e.d[0])).map((e) => e.d));
      w.events.length = 0;
      each?.();
    }
  };
  run(time - w.time);
  const [me, ...bots] = w.heroes.filter((h) => h.team === 0);
  const foes = w.heroes.filter((h) => h.team === 1);
  const put = (h, x, y) => {
    [h.x, h.y] = [x, y];
    giveOrder(w, h, { type: 'stop' });
  };
  const tell = (m) => {
    said.length = 0;
    w.players[0].pingAt = -99;
    s.command(ME, m);
  };
  const tower = (team, lane, tier) => w.buildings.find((b) => b.kind === K.TOWER && b.team === team && b.lane === lane && b.tier === tier);
  const answers = () => said.filter((e) => e[0] === 'say').map((e) => e[2]);
  return { s, w, me, bots, foes, said, answers, run, put, tell, tower };
}

test('pointing at an enemy tower, also roughly and on the minimap, sends the bots to attack it', () => {
  const { w, bots, said, run, tell, tower } = match();
  const goal = tower(1, 'mid', 1);
  tell({ k: 'ping', x: goal.x + 200, y: goal.y - 150 });
  run(1);
  assert.deepEqual(said[0], ['cmd', 0, 'tower', goal.x, goal.y]);
  assert.deepEqual(said[1], ['say', [1, 2, 3, 4], 'tower'], 'the bots answer');
  assert.deepEqual(w.minds[0].orders(), ['tower', 4]);
  let together = 0;
  run(100, () => { together = Math.max(together, bots.filter((b) => D(b, goal) < 1300).length); });
  assert.equal(together, 4);
  assert.ok(goal.dead, 'nobody defended it');
  assert.equal(w.minds[0].command, null, 'done');
});

test('a tower behind others cannot be attacked yet: the bots take the one in front of it', () => {
  const { w, said, run, tell, tower } = match();
  tell({ k: 'ping', x: 0, y: 0, id: tower(1, 'top', 3).id });
  run(1);
  const front = tower(1, 'top', 1);
  assert.deepEqual(said[0], ['cmd', 0, 'tower', front.x, front.y]);
  assert.equal(w.minds[0].command.b, front);
});

test('pointing at an enemy hero sets the bots on him, but what the fog hides stays hidden', () => {
  const { w, me, bots, foes, said, answers, run, put, tell } = match();
  const [victim, other] = foes;
  put(victim, MID, MID + 100);
  put(other, MID, MID - 100);
  put(me, MID - 600, MID + 600);
  bots.forEach((b, i) => put(b, MID - 700 + i * 90, MID + 700));
  run(0.5);
  tell({ k: 'ping', x: victim.x, y: victim.y, id: victim.id });
  for (let i = 0; i < 12 && !victim.dead; i++) run(1);
  assert.deepEqual(said[0].slice(0, 3), ['cmd', 0, 'hero']);
  assert.ok(victim.dead || victim.hp < victim.maxHp * 0.5, 'he is attacked');
  assert.ok(victim.dead || victim.hp / victim.maxHp < other.hp / other.maxHp - 0.2, 'and not the one next to him');

  const hidden = foes[4];
  put(hidden, 9750, 3500);
  run(0.3);
  assert.ok(!w.vision.canSee(0, hidden));
  tell({ k: 'ping', x: hidden.x, y: hidden.y, id: hidden.id });
  run(0.5);
  assert.equal(said[0][2], 'gather', 'to the player it is just a place');
  assert.ok(!answers().includes('hero'));
});

test('an illusion is a hero to whoever points at it, and no command tells the two apart', () => {
  const { w, me, bots, foes: [victim], said, run, put, tell } = match();
  put(victim, MID, MID + 100);
  put(me, MID - 600, MID + 600);
  bots.forEach((b, i) => put(b, MID - 700 + i * 90, MID + 700));
  w.applyRune(victim, 'illusion');
  const [copy, other] = w.units.filter((u) => u.illusion);
  w.kill(other, null);
  copy.ai = null;
  [copy.x, copy.y] = [MID - 100, MID + 300];
  run(0.5);
  for (const m of [{ k: 'ping', x: copy.x, y: copy.y, id: copy.id }, { k: 'ping', x: copy.x + 60, y: copy.y + 60 }, { k: 'cmd', c: 'hero' }]) {
    tell(m);
    run(0.1);
    assert.deepEqual(said[0], ['cmd', 0, 'hero', MID - 100, MID + 300], 'the one he means, or the closest one');
  }
  run(12);
  assert.ok(copy.dead, 'and the bots attack it');
});

test('defend: the bots stay at the building; gather: they come; follow: they stay close; retreat: they leave the enemy', () => {
  const { w, me, bots, foes, run, put, tell, tower } = match();
  const own = tower(0, 'bot', 1);
  const near = (p, r) => bots.filter((b) => D(b, p) < r).length;
  tell({ k: 'ping', x: own.x, y: own.y, id: own.id });
  run(25);
  assert.equal(near(own, 1100), 4, 'defend');

  put(me, 3500, 8000);
  tell({ k: 'cmd', c: 'gather' });
  run(22);
  assert.ok(near(me, 700) >= 3, `gather: ${near(me, 700)}`);

  tell({ k: 'cmd', c: 'follow' });
  giveOrder(w, me, { type: 'move', x: 1250, y: 6750 });
  let lost = 0;
  run(12, () => { lost = Math.max(lost, bots.filter((b) => D(b, me) > 1500).length); });
  assert.ok(near(me, 700) >= 3 && lost <= 1, `follow: ${near(me, 700)}`);

  bots.forEach((b, i) => put(b, MID - 300 + i * 60, MID + 400));
  foes.slice(0, 2).forEach((f, i) => put(f, MID + 100, MID + i * 120));
  run(0.5);
  const home = tower(0, 'mid', 1);
  tell({ k: 'cmd', c: 'retreat' });
  run(6);
  for (const b of bots) assert.ok(D(b, home) < 700 && !b.order?.t?.heroic, `retreat: ${b.type} ${Math.round(D(b, home))}`);
});

test('followers attack the tower that the player attacks, but do not take the creep that he is after', () => {
  const { w, me, bots, run, put, tell, tower } = match();
  const goal = tower(1, 'mid', 1);
  put(me, goal.x - 300, goal.y + 300);
  bots.forEach((b, i) => put(b, goal.x - 500 - i * 60, goal.y + 500));
  me.maxHp = me.hp = 9000;
  tell({ k: 'cmd', c: 'follow' });
  giveOrder(w, me, { type: 'attack', t: goal });
  const seen = new Set();
  run(8, () => { for (const b of bots) if (b.order?.type === 'attack' && b.order.t === goal) seen.add(b.type); });
  assert.ok(seen.size >= 3, `${seen.size} help with the tower`);

  const creep = w.units.find((u) => u.kind === K.CREEP && u.team === 1 && !u.dead);
  const taken = (seconds) => {
    let n = 0;
    run(seconds, () => {
      Object.assign(creep, { x: MID, y: MID, hp: 30 });
      n += bots.some((b) => b.order?.type === 'attack' && b.order.t === creep);
    });
    return n > 0;
  };
  me.autoAttack = false;
  for (const his of [true, false]) {
    put(me, MID - 300, MID + 300);
    bots.forEach((b, i) => put(b, MID - 150 - i * 40, MID + 200 - i * 40));
    if (his) giveOrder(w, me, { type: 'attack', t: creep });
    assert.equal(taken(1), !his);
  }
});

test('bots mind their health, the numbers of the enemy and fortified towers', () => {
  const { w, me, bots, foes, said, answers, run, put, tell, tower } = match();
  const goal = tower(1, 'mid', 1);
  put(me, MID - 700, MID + 700);
  bots.forEach((b, i) => put(b, MID - 800 - i * 80, MID + 800 + i * 80));
  for (const b of bots) b.tp.cdEnd = Infinity; // otherwise some of them teleport back to their lane first
  bots[0].hp = bots[0].maxHp * 0.15;
  run(0.5);
  tell({ k: 'ping', x: goal.x, y: goal.y, id: goal.id });
  run(0.6);
  assert.deepEqual(said.slice(1), [['say', [1], 'low'], ['say', [2, 3, 4], 'tower']], 'who is badly hurt says so');
  assert.deepEqual(w.minds[0].orders(), ['tower', 3]);
  assert.ok(bots[0].player.brain.recovering);

  // the enemy fortifies: get out of the reach of the tower
  bots.slice(1).forEach((b, i) => put(b, goal.x - 350 - i * 40, goal.y + 350));
  w.glyph(1);
  run(3);
  assert.ok(answers().includes('fort'));
  for (const b of bots.slice(1)) assert.ok(b.dead || D(b, goal) > 720, `${b.type} is ${Math.round(D(b, goal))} away`);

  // five strong enemies are waiting in front of it
  for (const f of foes) {
    put(f, goal.x - 900, goal.y + 900);
    addBuff(w, f, { id: 'strong', dur: 60, props: { hp: 3000, dmg: 200 } }, f);
    f.hp = f.maxHp;
  }
  bots.slice(1).forEach((b, i) => put(b, MID - 700 - i * 60, MID + 700));
  run(1);
  tell({ k: 'ping', x: goal.x, y: goal.y, id: goal.id });
  run(1);
  assert.ok(answers().includes('few'));
  assert.deepEqual(w.minds[0].orders(), ['tower', 0]);
  run(8);
  for (const b of bots.slice(1)) assert.ok(!b.dead && foes.every((f) => D(f, b) > 900), `${b.type} does not run into them`);
});

test('the last command counts, a second click takes it back, and a bot in place of the player ends it', () => {
  const { s, w, said, run, tell } = match();
  for (const c of COMMANDS.filter((k) => k !== 'hero')) {
    tell({ k: 'cmd', c });
    run(0.5);
    assert.equal(w.minds[0].command?.kind, c);
  }
  tell({ k: 'cmd', c: 'free' });
  run(0.5);
  assert.equal(w.minds[0].command, null);
  assert.deepEqual(said, [['cmd', 0, 'free', 0, 0]]);
  for (const c of ['nonsense', undefined, 'constructor', 7]) tell({ k: 'cmd', c });
  tell({ k: 'ping' });
  run(0.2);
  assert.equal(said.length, 0);
  tell({ k: 'cmd', c: 'hero' });
  assert.deepEqual(w.events.filter((e) => e.to === 0).map((e) => e.d), [['err', 'No enemy hero in sight']]);
  tell({ k: 'cmd', c: 'follow' });
  addBot(w, w.players[0], 'hard');
  run(1);
  assert.equal(w.minds[0].command, null);
  s.stop();
});

test('in a team with a player, bots leave the fortification to him until the last moment', () => {
  for (const player of [true, false]) {
    const { w, bots, foes, run, put, tower } = match();
    if (!player) addBot(w, w.players[0], 'hard');
    const own = tower(0, 'mid', 1);
    foes.forEach((f, i) => {
      put(f, own.x + 250, own.y - 250 + i * 60);
      giveOrder(w, f, { type: 'hold' });
    });
    for (const b of bots) put(b, HOME[0] + 100, HOME[1] - 100);
    const at = (part) => {
      own.hp = own.maxHp * part;
      own.lastHit = w.time;
      run(0.6, () => { own.lastHit = w.time; });
      return (own.states & F.GLYPH) !== 0;
    };
    assert.equal(at(0.5), !player, 'against a group it is worth it early');
    if (player) assert.equal(at(0.1), true);
  }
});

test('bots stick to what they decided', () => {
  const heroes = ['korgath', 'ryuken', 'ignia', 'boltz', 'thalia', 'grimbrok', 'vesper', 'elsyn', 'zilk', 'aldric'];
  const w = new World({ seed: 3, players: heroes.map((hero, id) => ({ id, name: hero, team: id < 5 ? 0 : 1, hero })) });
  for (const p of w.players) addBot(w, p, 'hard');
  const was = new Map();
  let [back, alive] = [0, 0];
  while (w.time < 420) {
    w.step();
    w.events.length = 0;
    for (const { brain: b } of w.players) {
      const q = was.get(b) ?? { now: '', before: '', since: 0 };
      if (b.h.dead) was.delete(b);
      else if (b.stance !== q.now) {
        if (b.stance === q.before && w.time - q.since < 2) back++;
        was.set(b, { now: b.stance, before: q.now, since: w.time });
      }
      if (!b.h.dead) alive += 1 / 30 / 60;
    }
  }
  assert.ok(back / alive < 3.5, `${(back / alive).toFixed(1)} decisions per hero and minute were taken back within two seconds`);
});
