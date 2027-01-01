// The looks of heroes (shared/looks.js): every one is complete, and the choice reaches the match without touching the rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { Lobby } from '../server/lobby.js';
import { HEROES } from '../shared/heroes.js';
import { LOOKS, lookOf } from '../shared/looks.js';
import { STANCES } from '../client/gl/stances.js';
import { CLASSIC_LINES } from '../client/sound/classic-lines.js';

// browsers ask the server for /shared/...
register(`data:text/javascript,export const resolve = (s, c, next) => next(s.startsWith('/shared/') ? '${new URL('../', import.meta.url)}' + s.slice(1) : s, c);`);

const read = (file) => readFileSync(new URL(`../client/${file}`, import.meta.url));

test('a look is a number that the hero has, otherwise the first one', () => {
  assert.equal(lookOf('korgath', 1), 1);
  for (const bad of [undefined, -1, 2, 1.5, '1', null]) assert.equal(lookOf('korgath', bad), 0);
  assert.equal(lookOf('no such hero', 1), 0);
});

test('every hero with looks has a first figure, voice and lines under its own name', () => {
  const buf = read('models.bin');
  const { models } = JSON.parse(buf.subarray(8, 8 + buf.readUInt32LE(4)));
  const model = (id) => models.find((m) => m.id === id);
  for (const [id, names] of Object.entries(LOOKS)) {
    assert.ok(HEROES[id], id);
    assert.equal(names.length, 2, id);
    for (const m of [id, `${id}_classic`]) assert.ok(model(m), `model ${m}`);
    assert.ok(STANCES[model(`${id}_classic`).info.stance], `stance of ${id}_classic`);
    assert.ok(existsSync(new URL(`../client/sound/voices/${id}_classic.bank`, import.meta.url)), `voice of ${id}_classic`);
    assert.ok(CLASSIC_LINES[`${id}_classic`], `lines of ${id}_classic`);
  }
});

test('artOf and heroOf follow the chosen look and leave the rules alone', async () => {
  const { wear, artOf, heroOf, abilityOf, drawnShot } = await import('../client/looks.js');
  assert.equal(artOf('sylara'), 'sylara_classic');
  assert.equal(drawnShot('bullet'), 'arrow');
  assert.equal(heroOf('sylara').title, 'Traxex');
  assert.equal(abilityOf('multishot').icon, 'arrow-cluster');
  assert.equal(artOf('vael'), 'vael');
  for (const id of Object.keys(LOOKS)) wear(id, 1);
  assert.equal(artOf('sylara'), 'sylara');
  assert.equal(drawnShot('bullet'), 'bullet');
  assert.equal(heroOf('sylara'), HEROES.sylara);
  for (const id of Object.keys(LOOKS)) wear(id, 0);
  assert.equal(heroOf('sylara').range, HEROES.sylara.range);
});

test('the look chosen before the match is what the match shows', () => {
  const lobby = new Lobby();
  const join = (name) => {
    const got = [];
    let receive;
    lobby.connect({ send: (s) => got.push(JSON.parse(s)), on: (what, f) => { if (what === 'message') receive = f; }, terminate() {}, silence: 0 });
    const say = (m) => receive(JSON.stringify(m));
    say({ t: 'hello', name });
    return { got, say, last: (t) => got.findLast((m) => m.t === t) };
  };
  const host = join('Host');
  host.say({ t: 'sit', team: 0, slot: 0 });
  const seat = () => host.last('lobby').seats[0][0];
  host.say({ t: 'hero', id: 'korgath', look: 1 });
  assert.equal(seat().look, 1);
  host.say({ t: 'look', v: 0 });
  assert.equal(seat().look, 0);
  host.say({ t: 'look', v: 7 });
  assert.equal(seat().look, 0, 'there is no such look');
  host.say({ t: 'look', v: 1 });
  host.say({ t: 'start' });
  try {
    const players = host.last('start').players;
    assert.equal(players.find((p) => p.hero === 'korgath').look, 1);
    assert.ok(players.every((p) => p.hero === 'korgath' || p.look === 0), 'bots wear the first look');
  } finally {
    lobby.session?.stop();
  }
});
