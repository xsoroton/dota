// The game on a phone: who gets it, how large everything is, and what thumbs make the hero do. The last part plays real matches:
// every ability of every hero is tapped and pulled, and the server has to carry it out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { Session } from '../server/session.js';
import { Item } from '../server/sim/ability.js';
import { F, K, WORLD } from '../shared/constants.js';
import { ABILITIES, HEROES, HERO_IDS } from '../shared/heroes.js';
import { ITEMS } from '../shared/items.js';
import { MID } from './helpers.js';

// browsers ask the server for /shared/...
register(`data:text/javascript,export const resolve = (s, c, next) => next(s.startsWith('/shared/') ? '${new URL('../', import.meta.url)}' + s.slice(1) : s, c);`);
const { isMobile } = await import('../client/device.js');
const { inBrackets, keyFor, keyless } = await import('../client/keys.js');
const { GameState } = await import('../client/state.js');
const { Fingers } = await import('../client/mobile/fingers.js');
const { TouchInput } = await import('../client/mobile/input.js');
const { Screen, beatOf, everyNth, sizeFor } = await import('../client/mobile/screen.js');
const { Thumbs, attackTarget, creepTarget, dragAim, lean, tapAim } = await import('../client/mobile/thumbs.js');

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

// --- only on phones and tablets --------------------------------------------------------------------------------------------

test('phones and tablets get the game for thumbs, computers never do, not even with a touch screen', () => {
  const chrome = (system, more = '') => `Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 ${more}Safari/537.36`;
  const safari = (system, more = '') => `Mozilla/5.0 (${system}) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 ${more}Safari/604.1`;
  const phones = {
    'Chrome on Android': [chrome('Linux; Android 10; K', 'Mobile '), 5, true],
    'Firefox on Android': ['Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0', 5],
    'Samsung Internet': [chrome('Linux; Android 10; K', 'SamsungBrowser/29.0 Mobile '), 5, true],
    'an Android tablet': [chrome('Linux; Android 10; K'), 10, false],
    'Safari on an iPhone': [safari('iPhone; CPU iPhone OS 18_7 like Mac OS X', 'Mobile/15E148 '), 5],
    'Chrome on an iPhone': [safari('iPhone; CPU iPhone OS 18_7 like Mac OS X', 'CriOS/143.0.0.0 Mobile/15E148 '), 5],
    'an iPad, which calls itself a Mac': [safari('Macintosh; Intel Mac OS X 10_15_7'), 5],
  };
  const computers = {
    'a laptop with a touch screen': [chrome('Windows NT 10.0; Win64; x64'), 10, false],
    'the same with Firefox': ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0', 10],
    'the same with Edge': [`${chrome('Windows NT 10.0; Win64; x64')} Edg/143.0.0.0`, 10, false],
    'Linux with a touch screen': [chrome('X11; Linux x86_64'), 10, false],
    'a Chromebook': [chrome('X11; CrOS x86_64 14541.0.0'), 10, false],
    Windows: [chrome('Windows NT 10.0; Win64; x64'), 0, false],
    'a Mac': [safari('Macintosh; Intel Mac OS X 10_15_7'), 0],
    'a Mac with Chrome': [chrome('Macintosh; Intel Mac OS X 10_15_7'), 0, false],
    'a television': [chrome('Linux; Android 14; TV'), 0, false],
    'a phone that asks for the site for computers': [chrome('X11; Linux x86_64'), 5, false],
  };
  const nav = ([userAgent, maxTouchPoints, mobile]) => ({ userAgent, maxTouchPoints, userAgentData: mobile === undefined ? undefined : { mobile } });
  for (const [name, d] of Object.entries(phones)) assert.equal(isMobile(nav(d)), true, name);
  for (const [name, d] of Object.entries(computers)) assert.equal(isMobile(nav(d)), false, name);
  assert.equal(isMobile({}), false);
});

test('a computer loads nothing that is only for phones', () => {
  const loaded = new Set();
  const load = (file) => {
    if (loaded.has(file)) return;
    loaded.add(file);
    for (const [, from] of read(file).matchAll(/^(?:import|export)[^;]*? from '([^']+)'/gm)) {
      load(from.startsWith('/') ? from.slice(1) : new URL(from, `file:///${file}`).pathname.slice(1));
    }
  };
  load('client/main.js');
  assert.ok(loaded.size > 30 && loaded.has('client/device.js') && loaded.has('client/hud.js') && loaded.has('shared/items.js'), `the files were found: ${loaded.size}`);
  assert.deepEqual([...loaded].filter((f) => f.startsWith('client/mobile/')), []);
  // and the only way in asks what kind of device it is
  const files = readdirSync(new URL('../client/', import.meta.url), { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.(js|css|html)$/.test(f) && !f.startsWith('mobile/'));
  const doors = files.flatMap((f) => read(`client/${f}`).split('\n').filter((line) => /['"(][^'"()]*\bmobile\/[^'"]*\.(js|css)['")]/.test(line)).map((line) => [f, line.trim()]));
  assert.deepEqual(doors, [['main.js', "const game = new (isMobile(navigator) ? (await import('./mobile/game.js')).phone(Game) : Game)();"]]);
});

test('without a keyboard no text names a key', () => {
  const s = { keys: 'wasd', binds: {} };
  assert.deepEqual([keyFor(s, 'shop'), inBrackets(s, 'shop')], ['B', ' (B)']);
  keyless();
  assert.deepEqual([keyFor(s, 'shop'), inBrackets(s, 'shop')], ['', '']);
});

// --- the screen --------------------------------------------------------------------------------------------------------------

test('everything grows with the phone, and fits on all of them', () => {
  assert.equal(sizeFor(844, 390), 1);
  assert.equal(sizeFor(390, 844), 1, 'the same upright');
  const phones = [[568, 320], [640, 360], [667, 375], [740, 360], [844, 390], [932, 430], [1183, 552], [1183, 470], [800, 600]];
  for (const [w, h] of phones) {
    const rem = 12 * sizeFor(w, h);
    assert.ok(w / rem >= 58 && h / rem >= 31.4, `${w} x ${h} has room for the controls: ${(w / rem).toFixed(1)} x ${(h / rem).toFixed(1)} rem`);
    assert.ok(rem >= 7.2, 'and they can still be read');
  }
  assert.equal(sizeFor(1180, 820), 1.2, 'a tablet has room for more instead of larger buttons');
});

test('the phone draws as many pictures as it needs, evenly spaced, and half of them to save battery', () => {
  assert.equal(beatOf([8, 8, 9, 8, 17, 8, 33, 8]), 8, 'pictures that came late do not count');
  /** Pictures per second in the end, and whether they came at regular intervals. */
  const pictures = (hz, { state = {}, saver = false, busy = 0 } = {}) => {
    const g = { state, settings: { saver }, renderer: {} };
    const s = new Screen(g);
    const shown = [];
    let free = 0; // until then the phone is drawing, and nobody asks
    for (let i = 1; i <= hz * 5; i++) {
      const t = (i * 1000) / hz;
      if (t < free || !s.due(t)) continue;
      free = t + busy;
      if (t > 3000) shown.push(t);
    }
    const gaps = shown.slice(1).map((t, i) => t - shown[i]);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.01, `${hz} per second: evenly`);
    return Math.round(1000 / gaps[0]);
  };
  assert.deepEqual([60, 90, 120, 144, 240].map((hz) => pictures(hz)), [60, 45, 60, 72, 60]);
  assert.deepEqual([60, 90, 120, 144, 240].map((hz) => pictures(hz, { saver: true })), [30, 30, 30, 36, 34]);
  assert.deepEqual([60, 120].map((hz) => pictures(hz, { state: null })), [30, 30], 'the lobby needs no more');
  assert.equal(pictures(120, { busy: 12 }), 60, 'a phone that is busy half of the time still shows all of them');
  assert.deepEqual([1000 / 60, 1000 / 120].map((beat) => everyNth(beat)), [1, 2]);
});

// --- fingers -------------------------------------------------------------------------------------------------------------------

/** A page that is just good enough for fingers: boxes in boxes, and somebody who touches them. */
function page(t) {
  const listeners = {};
  const listen = (type, f) => (listeners[type] ??= []).push(f);
  class Box {
    constructor(name, [x, y, w, h], parent = null) {
      Object.assign(this, { name, parentElement: parent, rect: { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }, classes: new Set(), presses: 0, isConnected: true, scrollTop: 0 });
      this.classList = { add: (c) => this.classes.add(c), remove: (c) => this.classes.delete(c) };
    }

    matches(selector) { return selector.split(',').some((s) => s.trim() === this.name || (s.trim() === '[title]' && this.title)); }
    closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
    getBoundingClientRect() { return this.rect; }
    getClientRects() { return [this.rect]; }
    click() { this.presses++; }
    dispatchEvent(e) { this.twice = e.type === 'dblclick'; }
  }
  for (const [k, value] of Object.entries({ document: { addEventListener: listen, activeElement: null }, addEventListener: listen, MouseEvent: class { constructor(type) { this.type = type; } } })) {
    const was = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
    t.after(() => (was ? Object.defineProperty(globalThis, k, was) : delete globalThis[k]));
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const touch = (type, id, target, x, y, more) => {
    const e = { pointerId: id, pointerType: 'touch', target, clientX: x, clientY: y, timeStamp: 0, cancelable: true, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...more };
    for (const f of listeners[type] ?? []) f(e);
    return e;
  };
  const told = [];
  const make = (on = () => true) => new Fingers({ where: 'hud', scrolls: 'list', on, rem: () => 10, explain: (n) => told.push(n) });
  return { Box, touch, told, make, wait: (ms) => t.mock.timers.tick(ms) };
}

test('one thumb walks while the other presses buttons', (t) => {
  const { Box, touch, make } = page(t);
  const hud = new Box('hud', [0, 0, 1000, 400]);
  const [stick, button] = [new Box('stick', [0, 200, 200, 200], hud), new Box('button', [800, 100, 60, 60], hud)];
  const seen = [];
  make().own(stick, { down: () => seen.push('down'), move: (e) => seen.push(e.clientX), up: () => seen.push('up') });
  touch('pointerdown', 1, stick, 100, 300);
  touch('pointermove', 1, stick, 130, 300);
  touch('pointerdown', 2, button, 820, 120);
  touch('pointermove', 1, stick, 150, 300);
  touch('pointerup', 2, button, 822, 121);
  touch('pointermove', 1, stick, 160, 300);
  touch('pointerup', 1, stick, 160, 300);
  assert.deepEqual(seen, ['down', 130, 150, 160, 'up']);
  assert.equal(button.presses, 1);
  assert.equal(touch('touchend', 2, button, 822, 121).prevented, true, 'the browser does not press it a second time');
});

test('a button is pressed where the finger is lifted, not where it slips away, and explained when it is held', (t) => {
  const { Box, touch, told, make, wait } = page(t);
  const hud = new Box('hud', [0, 0, 1000, 400]);
  const button = new Box('button', [800, 100, 60, 60], hud);
  button.title = 'what it does';
  let match = true;
  make(() => match);
  const press = (x, y, ms = 50) => {
    touch('pointerdown', 1, button, 820, 120);
    wait(ms);
    touch('pointerup', 1, button, x, y, { timeStamp: ms });
  };
  press(500, 300);
  assert.equal(button.presses, 0, 'slipped away');
  press(820, 120, 600);
  assert.equal(button.presses, 0, 'only read');
  assert.deepEqual(told, [button, null], 'explained as long as the finger was there');
  press(820, 120);
  assert.equal(button.twice, undefined);
  press(866, 120);
  assert.deepEqual([button.presses, button.twice], [2, true], 'a little beside it still counts, and twice is a double click');
  touch('pointerdown', 1, button, 820, 120);
  touch('pointercancel', 1, button, 820, 120);
  assert.equal(button.presses, 2, 'the browser took the finger away');
  match = false;
  press(820, 120);
  assert.equal(button.presses, 2, 'the browser does it himself in the lobby');
});

test('a thumb that just misses a round button still hits it, and a list moves while the other thumb walks', (t) => {
  const { Box, touch, make } = page(t);
  const hud = new Box('hud', [0, 0, 1000, 400]);
  const [field, strike, stick, list] = [new Box('canvas', [0, 0, 1000, 400], hud), new Box('strike', [900, 300, 60, 60], hud), new Box('stick', [0, 200, 200, 200], hud), new Box('list', [400, 0, 200, 300], hud)];
  const hits = [];
  const fingers = make();
  fingers.own(strike, { snap: true, down: () => hits.push('strike') });
  fingers.own(field, { down: () => hits.push('field') });
  fingers.own(stick, {});
  touch('pointerdown', 1, field, 893, 330); // 7 pixels beside it
  touch('pointerup', 1, field, 893, 330);
  touch('pointerdown', 1, field, 880, 330);
  touch('pointerup', 1, field, 880, 330);
  assert.deepEqual(hits, ['strike', 'field']);
  touch('pointerdown', 1, stick, 100, 300);
  touch('pointerdown', 2, list, 500, 200);
  for (const y of [180, 150, 120]) touch('pointermove', 2, list, 500, y);
  assert.equal(list.scrollTop, 80);
});

// --- whom and where ---------------------------------------------------------------------------------------------------------------

let ids = 0;
const unit = (o) => ({
  id: ++ids, kind: K.CREEP, type: 'ranged', team: 1, px: 0, py: 0, radius: 20, hp: 500, maxHp: 500, flags: 0, angle: 0, atk: null, goneAt: 0,
  has(f) { return (this.flags & f) !== 0; }, get isHero() { return this.kind === K.HERO; }, get isBuilding() { return this.kind >= K.TOWER && this.kind <= K.FOUNTAIN; }, ...o,
});
/** What the hero of the player sees: he stands at 0, 0, looks to the right, reaches 500 far and hits for 50. */
function world(...others) {
  const hero = unit({ kind: K.HERO, team: 0 });
  const st = [];
  Object.assign(st, { 3: 45, 5: 5, 12: 500 });
  return { team: 0, you: 0, hero, rt: 0, me: { st, ab: [[1, 0]] }, ents: new Map([hero, ...others].map((e) => [e.id, e])) };
}
const enemyOnly = (info, u) => u.team !== 0 && !u.has(F.INVULN);

test('the stick has a quiet middle and stops at its edge', () => {
  assert.equal(lean(6, 8, 60), null);
  const q = lean(300, 400, 60);
  assert.deepEqual([q.x, q.y, q.kx, q.ky].map((v) => Math.round(v * 10) / 10), [0.6, 0.8, 36, 48]);
  assert.deepEqual([lean(30, 0, 60).x, lean(30, 0, 60).kx], [1, 30], 'half way is the same direction');
});

test('the attack button prefers heroes, then last hits, then what is closest', () => {
  const near = unit({ px: 100 });
  const dying = unit({ px: 300, hp: 40 });
  const foe = unit({ px: 450, kind: K.HERO });
  const far = unit({ px: 5000, kind: K.HERO });
  const safe = unit({ px: 80, kind: K.TOWER, flags: F.INVULN });
  const tower = unit({ px: 90, kind: K.TOWER });
  const friend = unit({ px: 60, team: 0 });
  const wild = unit({ px: 70, team: 2, kind: K.NEUTRAL });
  assert.equal(attackTarget(world(near, dying, foe, far, safe, friend)), foe);
  assert.equal(attackTarget(world(near, dying, far, safe, friend, tower)), dying);
  assert.equal(attackTarget(world(near, far, safe, friend, tower, wild)), near);
  assert.equal(attackTarget(world(far, safe, friend, tower, wild)), tower);
  assert.equal(attackTarget(world(far, safe, friend, wild)), wild);
  assert.equal(attackTarget(world(far, safe, friend)), null);
  const [a, b] = [unit({ px: 200, kind: K.HERO }), unit({ px: 300, kind: K.HERO })];
  assert.equal(attackTarget(world(a, b)), a);
  assert.equal(attackTarget(world(a, b), b), b, 'he stays with the one he is hitting');
});

test('the button for creeps takes last hits, then denies, and never a hero', () => {
  const foe = unit({ px: 60, kind: K.HERO });
  const strong = unit({ px: 100, hp: 400 });
  const weak = unit({ px: 200, hp: 200 });
  const dying = unit({ px: 400, hp: 40 });
  const own = unit({ px: 150, hp: 30, team: 0 });
  const healthy = unit({ px: 50, hp: 500, team: 0 });
  assert.equal(creepTarget(world(foe, strong, weak, dying, own, healthy)), dying);
  assert.equal(creepTarget(world(foe, strong, weak, own, healthy)), own);
  assert.equal(creepTarget(world(foe, strong, weak, healthy)), weak);
  assert.equal(creepTarget(world(foe, healthy)), null);
});

test('a tapped ability finds its target', () => {
  const creep = unit({ px: 100 });
  const foe = unit({ px: 400, kind: K.HERO });
  const s = world(creep, foe);
  const spell = { ability: true, range: 600, radius: 0 };
  assert.deepEqual(tapAim(s, { ...spell, target: 'unit', on: 'enemy' }, enemyOnly), { x: 400, y: 0 });
  assert.deepEqual(tapAim(s, { ...spell, target: 'point', radius: 200 }, enemyOnly), { x: 400, y: 0 });
  assert.deepEqual(tapAim(s, { ...spell, target: 'dir', range: 200 }, enemyOnly), { x: 100, y: 0 }, 'the hero is too far away');
  assert.deepEqual(tapAim(s, { ...spell, target: 'point', range: 1200 }, enemyOnly), { x: 1200, y: 0 }, 'a leap goes ahead');
  assert.equal(tapAim(world(), { ...spell, target: 'unit', on: 'enemy' }, enemyOnly), null);
  const [one, two, three] = [unit({ px: 300, py: 200 }), unit({ px: 340, py: 200 }), unit({ px: 320, py: 230 })];
  assert.equal(tapAim(world(creep, one, two, three), { ...spell, target: 'point', radius: 100 }, enemyOnly).y >= 200, true, 'where it hits the most');
  const hurt = unit({ px: 200, team: 0, kind: K.HERO, hp: 100 });
  const ally = (i, u) => u.team === 0;
  assert.deepEqual(tapAim(world(hurt, foe), { ...spell, target: 'unit', on: 'ally' }, ally), { x: 200, y: 0 }, 'help goes to the weakest');
  assert.deepEqual(tapAim(world(hurt, foe), { ...spell, ability: false, target: 'unit', on: 'ally' }, ally), { x: 0, y: 0 }, 'a potion is for yourself');
});

test('pulling an ability aims as far as the range goes', () => {
  const me = { px: 1000, py: 1000 };
  assert.deepEqual(dragAim(me, { range: 700 }, 36, 0, 72), { x: 1350, y: 1000 });
  assert.deepEqual(dragAim(me, { range: 700 }, 0, -500, 72), { x: 1000, y: 300 });
});

// --- thumbs in a real match -------------------------------------------------------------------------------------------------------

/** Something on the page that thumbs change, but nobody looks at. */
const thing = (more) => ({ style: {}, dataset: {}, hidden: false, classList: { add() {}, remove() {}, toggle() {} }, getBoundingClientRect: () => ({ left: 900, top: 0, width: 50, height: 50, right: 950, bottom: 50 }), ...more });

/**
 * A match with one player, exactly as the browser knows it: orders go to the server as text, and what it tells comes back.
 * The clock stands still until the test moves it.
 */
function match(t, mine, foes, friends = []) {
  const clock = { now: 1e6 };
  t.mock.method(performance, 'now', () => clock.now);
  const seat = (team) => (hero, i) => ({ team, hero, name: `${team}${i}`, idle: true });
  const client = { token: 'me', name: 'Me', sent: [], send(m) { this.sent.push(JSON.parse(m)); } };
  const seats = [{ team: 0, hero: mine, name: 'Me', client }, ...friends.map(seat(0)), ...foes.map(seat(1))];
  const session = new Session({ seats, speed: 'quick', seed: 1, onEnd() {} });
  const w = session.world;
  w.nextWave = w.nextNeutral = w.nextPower = w.nextBounty = w.bossAt = Infinity;
  w.time = 100;
  w.heroes.forEach((h, i) => {
    Object.assign(h, { autoAttack: false, level: 25, points: 0, modsDirty: true, x: MID + (h.team ? 260 : 0), y: MID + (i % 5) * 40, facing: 0 });
    for (const ab of h.abilities) ab.level = ab.maxLevel;
  });
  session.join(client);
  const orders = [];
  const errors = [];
  const g = {
    state: new GameState(client.sent.find((m) => m.t === 'start')), heroes: HEROES, settings: {}, markers: [], screen: { k: 1 }, sound: { order() {} },
    net: { rtt: 0, order: (k, d) => { orders.push([k, d]); session.command(client, JSON.parse(JSON.stringify({ k, ...d }))); } },
  };
  g.hud = { error: (m) => errors.push(m), shop: { open: () => errors.push('shop') }, muted(f) { const { error } = this; let problem = ''; this.error = (m) => { problem ||= m; }; f(); this.error = error; return problem; } };
  g.renderer = { cam: { x: MID, y: MID, zoom: 1 }, limits: () => ({ x0: 0, y0: 0, x1: WORLD, y1: WORLD }), updateScale() {}, toWorld: (x, y) => ({ x, y }), pick: () => null };
  g.input = Object.assign(Object.create(TouchInput.prototype), { g, zoom: 1, targeting: null, preview: null, follow: -1, keys: new Set(), mouse: false, aimAt: null });
  g.hud.thumbs = Object.assign(Object.create(Thumbs.prototype), {
    g, hud: g.hud, stick: null, sent: null, wait: null, press: null, hit: null, pull: null, prey: null, tapped: null, lookUntil: 0, reach: 60,
    blow: null, zone: thing(), base: thing({ offsetWidth: 156, offsetLeft: 0, offsetTop: 0 }), knob: thing(), cancel: thing(),
  });
  g.hud.root = thing();
  g.hud.where = thing();
  const { thumbs } = g.hud;
  client.sent.length = 0;
  const step = (seconds, each) => {
    for (let i = 0; i < Math.round(seconds * 30); i++) {
      clock.now += 1000 / 30;
      session.step();
      for (const m of client.sent.splice(0)) if (m.t === 's') g.state.apply(m);
      for (const [name, by, target, point, interval] of g.state.advance()) if (name === 'a' && g.state.ents.has(by)) g.state.ents.get(by).atk = { t: g.state.rt, point, interval, target };
      const { hero } = g.state;
      if (hero?.atk && g.state.rt > hero.atk.t + hero.atk.point + 400) hero.atk = null; // the picture of it is over
      thumbs.update();
      each?.(i);
    }
  };
  step(0.2);
  for (const h of w.heroes) Object.assign(h, { hp: h.maxHp, mana: h.maxMana });
  step(0.4);
  const button = (ref) => ({ ref, root: thing() });
  const finger = (x, y) => ({ clientX: x, clientY: y, pointerId: 1 });
  return {
    g, w, me: w.heroes[0], session, thumbs, orders, errors, step, clock,
    /** Put a thumb on an ability or item, maybe pull it somewhere, and lift it. */
    use(ref, dx = 0, dy = 0) {
      thumbs.slotDown(button(ref), finger(300, 300));
      if (dx || dy) thumbs.slotMove(finger(300 + dx, 300 + dy));
      thumbs.slotUp({ told: false }, false);
    },
    push(dx, dy) { thumbs.stick = { x: 0, y: 0, dir: lean(dx, dy, 60), since: clock.now, pushed: true }; },
    lift() { thumbs.stickUp(null, true); },
  };
}

test('every ability of every hero works with one tap, and goes where a finger pulls it', (t) => {
  for (const id of HERO_IDS) {
    HEROES[id].abilities.forEach((ability, s) => {
      const d = ABILITIES[ability];
      if (d.target === 'passive') return;
      const what = `${HEROES[id].name}: ${d.name}`;
      const m = match(t, id, ['korgath'], ['aldric']);
      m.w.heroes[1].hp *= 0.5; // somebody to help
      m.step(0.1);
      const { state } = m.g;
      const before = JSON.stringify(state.me.ab[s]);
      m.use({ k: 'a', s });
      assert.deepEqual(m.errors, [], what);
      assert.deepEqual(m.orders.map((o) => [o[0], o[1].s]), [['cast', s]], what);
      const { id: target, x } = m.orders[0][1];
      if (d.target === 'unit') assert.equal(m.w.byId.get(target).team === 0, d.on === 'ally', `${what}: at the right one`);
      if (d.target === 'point' || d.target === 'dir') assert.ok(Number.isFinite(x), what);
      let went = false;
      m.step(2.5, () => { went ||= JSON.stringify(state.me.ab[s]) !== before; });
      assert.ok(went, `${what}: the server has done it`);
      if (d.target !== 'point' && d.target !== 'dir') return;
      // once more, pulled straight up as far as it goes, with nobody there
      const q = match(t, id, []);
      q.use({ k: 'a', s }, 0, -200);
      assert.deepEqual(q.errors, [], what);
      const at = q.orders[0][1];
      assert.ok(Math.abs(at.x - q.me.x) < 2 && at.y < q.me.y - 100, `${what}: goes up, to ${at.x}, ${at.y}`);
    });
  }
});

test('every item that can be used works with one tap', (t) => {
  const active = Object.values(ITEMS).filter((d) => d.active && d.active.target !== 'passive');
  assert.ok(active.length > 20);
  for (const d of active) {
    const m = match(t, 'aldric', ['korgath'], ['morg']);
    const it = new Item(d.id, m.w);
    if (d.charges || d.stick || d.flask) it.charges = 3;
    m.me.player.items[2] = it;
    m.me.modsDirty = true;
    m.step(0.2);
    Object.assign(m.me, { hp: m.me.maxHp * 0.5, mana: m.me.maxMana * 0.5 });
    m.step(0.1);
    const before = JSON.stringify(m.g.state.me.inv[2]);
    m.use({ k: 'i', s: 2 });
    if (d.active.anywhere && !d.active.range) { // aimed on the map, or a second tap goes home
      assert.ok(m.g.input.targeting, d.name);
      m.use({ k: 'i', s: 2 });
      continue;
    }
    assert.deepEqual(m.errors, [], d.name);
    assert.deepEqual(m.orders.map((o) => [o[0], o[1].s, o[1].i]), [['cast', 2, 1]], d.name);
    let went = false;
    m.step(1.5, () => { went ||= JSON.stringify(m.g.state.me.inv[2]) !== before; });
    assert.ok(went, `${d.name}: the server has done it`);
  }
});

test('sliding to the cross, holding to read or losing the finger casts nothing, and a reason is told when it is lifted', (t) => {
  const m = match(t, 'aldric', ['korgath']);
  const s = HEROES.aldric.abilities.findIndex((a) => /^(unit|point|dir)$/.test(ABILITIES[a].target));
  const n = { ref: { k: 'a', s }, root: thing() };
  const at = (x, y) => ({ clientX: x, clientY: y });
  m.thumbs.slotDown(n, at(300, 300));
  m.thumbs.slotMove(at(925, 25));
  m.thumbs.slotUp({ told: false }, false);
  m.thumbs.slotDown(n, at(300, 300));
  m.thumbs.slotUp({ told: true }, false);
  m.thumbs.slotDown(n, at(300, 300));
  m.thumbs.slotUp({ told: false }, true);
  assert.deepEqual([m.orders, m.errors], [[], []]);
  m.me.mana = 0;
  m.step(0.2);
  m.thumbs.slotDown(n, at(300, 300));
  assert.deepEqual(m.errors, [], 'not yet');
  m.thumbs.slotUp({ told: false }, false);
  assert.deepEqual([m.orders, m.errors], [[], ['Not enough mana']]);
});

test('the stick walks, repeats itself in time and stops the hero', (t) => {
  const m = match(t, 'korgath', []);
  const from = m.me.x;
  m.push(50, 0);
  m.step(1);
  assert.ok(m.me.x > from + 200, 'he walks');
  assert.ok(m.orders.length >= 6 && m.orders.length <= 9, `not with every picture: ${m.orders.length}`);
  const n = m.orders.length;
  m.push(0, 50);
  m.step(0.1);
  assert.equal(m.orders.length, n + 1, 'a turn is sent at once');
  m.lift();
  assert.equal(m.orders.at(-1)[0], 'stop');
  m.step(0.2);
  const { x, y } = m.me;
  m.step(0.5);
  assert.deepEqual([m.me.x, m.me.y], [x, y], 'he stands');
});

test('steps wait until a spell has gone off, and letting the stick go does not break it off', (t) => {
  const s = HEROES.ignia.abilities.findIndex((a) => ABILITIES[a].target === 'point');
  for (const lift of [false, true]) {
    const m = match(t, 'ignia', ['korgath']);
    m.push(0, -50);
    m.step(0.5);
    m.orders.length = 0;
    m.use({ k: 'a', s });
    if (lift) m.lift();
    m.step(1.5);
    assert.ok(m.me.abilities[s].cdEnd > m.w.time, 'it goes off');
    assert.deepEqual([...new Set(m.orders.map((o) => o[0]))], lift ? ['cast'] : ['cast', 'move'], 'and he walks on, if the stick is still held');
  }
});

test('two spells and a blow, pressed right after each other, all come off', (t) => {
  const { abilities } = HEROES.ignia;
  const [first, second] = [0, 1, 2, 3].filter((i) => ABILITIES[abilities[i]].castPoint > 0.1 && ABILITIES[abilities[i]].target !== 'passive');
  for (const walks of [false, true]) {
    const m = match(t, 'ignia', ['korgath']);
    if (walks) m.push(0, -50);
    m.step(0.2);
    for (const s of [first, second]) {
      m.use({ k: 'a', s });
      m.step(0.07);
    }
    m.thumbs.strikeDown(attackTarget);
    m.thumbs.strikeUp(attackTarget);
    let struck = false;
    m.step(3, () => { struck ||= !!m.thumbs.blow; });
    assert.deepEqual([first, second].map((s) => m.me.abilities[s].cdEnd > 100.5), [true, true], 'both spells');
    assert.ok(struck, 'and the blow');
  }
});

/** Gives the hero an item that works at once, whatever he is doing. */
function quickItem(m) {
  m.me.player.items[2] = new Item('spellbreaker', m.w);
  m.me.modsDirty = true;
  m.step(0.2);
}

test('what works at once disturbs neither the spell after it nor the steps', (t) => {
  const s = HEROES.ignia.abilities.findIndex((a) => ABILITIES[a].target === 'unit');
  const m = match(t, 'ignia', ['korgath']);
  quickItem(m);
  m.w.heroes[1].maxHp = m.w.heroes[1].hp = 1e5;
  m.thumbs.strikeDown(attackTarget);
  m.thumbs.strikeUp(attackTarget);
  m.step(1.2);
  m.use({ k: 'i', s: 2 });
  m.use({ k: 'a', s }); // before the answer to the item is back
  m.step(0.7);
  assert.ok(m.me.player.items[2].cdEnd > m.w.time, 'the item');
  assert.ok(m.me.abilities[s].cdEnd > m.w.time, 'the spell does not wait for the end of the fight');
  // while walking: letting go of the stick right afterwards still stops him
  const q = match(t, 'korgath', []);
  quickItem(q);
  q.push(50, 0);
  q.step(0.5);
  q.use({ k: 'i', s: 2 });
  q.lift();
  q.step(0.1);
  const { x } = q.me;
  q.step(0.5);
  assert.equal(q.me.x, x, 'he stands');
});

test('only a new push of the stick ends a spell that has to be held', (t) => {
  const id = HERO_IDS.find((h) => HEROES[h].abilities.some((a) => ABILITIES[a].channel));
  const s = HEROES[id].abilities.findIndex((a) => ABILITIES[a].channel);
  const m = match(t, id, ['korgath']);
  m.push(0, -50);
  m.step(0.3);
  m.use({ k: 'a', s });
  m.step(1.2);
  assert.ok(m.g.state.hero.has(F.CHANNEL), 'he goes on although the thumb is still on the stick');
  m.lift();
  m.step(0.2);
  assert.ok(m.g.state.hero.has(F.CHANNEL), 'and when it is lifted');
  m.thumbs.stickDown({ clientX: 100, clientY: 100 });
  m.thumbs.stickMove({ clientX: 160, clientY: 100 });
  m.step(0.3);
  assert.ok(!m.g.state.hero.has(F.CHANNEL), 'a new push ends it');
});

/** A hero and an enemy on the open ground of the middle lane; the enemy stays at his side, and gets well again after every blow. */
function duel(t, side) {
  const m = match(t, 'boltz', ['aldric']);
  const foe = m.w.heroes[1];
  const [x, y] = { ahead: [1, -1], behind: [-1, 1], beside: [1, 1] }[side];
  Object.assign(m.me, { x: MID - 1000, y: MID + 1000 });
  const put = () => Object.assign(foe, { x: m.me.x + x * 200, y: m.me.y + y * 200, hp: foe.maxHp });
  put();
  m.step(0.5, put);
  const go = (seconds) => {
    let [blows, walked, last, seen] = [0, 0, { ...m.me }, m.thumbs.blow];
    m.step(seconds, () => {
      put();
      walked += Math.hypot(m.me.x - last.x, m.me.y - last.y);
      last = { ...m.me };
      if (m.thumbs.blow && m.thumbs.blow !== seen) blows++;
      seen = m.thumbs.blow;
    });
    return { blows, steps: walked / m.me.ms / seconds };
  };
  return { ...m, go, ahead: () => m.push(36, -36) };
}

test('while the attack button is held, he walks between his blows and does not lose one, whichever way he goes', (t) => {
  for (const [side, steps] of [['ahead', 0.7], ['beside', 0.6], ['behind', 0.35]]) {
    const stands = duel(t, side);
    stands.thumbs.strikeDown(attackTarget);
    const all = stands.go(8);
    assert.ok(all.blows >= 7 && all.steps === 0, `${side}, standing: ${JSON.stringify(all)}`);
    const walks = duel(t, side);
    walks.ahead();
    walks.thumbs.strikeDown(attackTarget);
    const both = walks.go(8);
    assert.ok(both.blows >= all.blows - 1 && both.steps > steps, `${side}, walking: ${JSON.stringify(both)}, ${all.blows} blows without`);
  }
});

test('a tap on the attack button between two blows is not forgotten, and stays a single blow', (t) => {
  const m = duel(t, 'beside');
  m.ahead();
  const tap = () => {
    m.thumbs.strikeDown(attackTarget);
    m.thumbs.strikeUp(attackTarget);
  };
  tap();
  assert.equal(m.go(0.5).blows, 1);
  m.orders.length = 0;
  tap();
  assert.deepEqual(m.orders, [], 'not yet: he would only stand and wait');
  assert.equal(m.go(4).blows, 1);
  assert.equal(m.orders.filter((o) => o[0] === 'attack').length, 1);
  assert.equal(m.orders.at(-1)[0], 'move', 'and he walks on');
});

test('the camera stays with the hero, looks ahead while aiming far away, and flies with the stick when he is dead', (t) => {
  const m = match(t, 'boltz', []);
  const { input, renderer, hud } = m.g;
  const look = () => { for (let i = 0; i < 60; i++) input.moveCamera(1 / 60); return [Math.round(renderer.cam.x - m.me.x), Math.round(renderer.cam.y - m.me.y)]; };
  assert.deepEqual(look(), [0, 0]);
  hud.thumbs.press = { moved: true, t: 0 };
  input.aimAt = { x: m.me.x + 2000, y: m.me.y };
  assert.ok(look()[0] > 1000);
  hud.thumbs.press = input.aimAt = null;
  assert.deepEqual(look(), [0, 0]);
  m.w.kill(m.me, m.me);
  m.step(0.5);
  assert.equal(m.g.state.hero, undefined, 'dead');
  m.push(50, 0);
  assert.ok(look()[0] > 1500);
});
