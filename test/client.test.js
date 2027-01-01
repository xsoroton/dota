// The parts of the client that run without a browser: 3D models, sounds, voices, music, the look of items and the minimap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { RUNES } from '../shared/buffs.js';
import { F, K, TEAM_NAMES } from '../shared/constants.js';
import { ABILITIES, HEROES, HERO_IDS } from '../shared/heroes.js';
import { ITEMS, ITEM_CATEGORIES, upgradesFrom } from '../shared/items.js';
import { MAPS, mapOf } from '../shared/map.js';
import { Carpet } from '../client/gl/carpet.js';
import { coarse } from '../client/gl/coarse.js';
import { Figure, stepOf } from '../client/gl/figure.js';
import { MAX_BONES, Pose, Skeleton, Solver } from '../client/gl/rig.js';
import { Ink } from '../client/gl/ink.js';
import { Pace } from '../client/gl/pace.js';
import { inside, sides } from '../client/gl/scatter.js';
import { lookAt, mul, perspective, project } from '../client/gl/mat.js';
import { PLANT } from '../client/gl/shaders.js';
import { GESTURE, STANCES } from '../client/gl/stances.js';
import { GUNNER_PULSES, GUNNER_SWEEP } from '../client/gunner-burst.js';
import { OVERLAP, unpack } from '../client/sound/bank.js';
import { LINES } from '../client/sound/lines.js';
import { SHAPES } from '../tools/sculpt/items.js';
import { script } from '../tools/sound/cast.js';
import { CALLS, EFFECTS } from '../tools/sound/effects.js';
import { PIECES, PLACES } from '../tools/sound/music.js';

// browsers ask the server for /shared/...
register(`data:text/javascript,export const resolve = (s, c, next) => next(s.startsWith('/shared/') ? '${new URL('../', import.meta.url)}' + s.slice(1) : s, c);`);

const HEADER = 8;

function readModels() {
  const buf = readFileSync(new URL('../client/models.bin', import.meta.url));
  const n = buf.readUInt32LE(4);
  return { buf, data: HEADER + n, models: JSON.parse(buf.subarray(HEADER, HEADER + n)).models };
}

/** A file with recordings, taken apart: { list, mp3 }. */
function readBank(name) {
  const b = readFileSync(new URL(`../client/sound/${name}.bank`, import.meta.url));
  return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

/** How long an MP3 plays, by counting its frames. Fails if anything else is in between. */
function mp3Seconds(buffer) {
  const b = new Uint8Array(buffer);
  const RATES = [[11025, 12000, 8000], null, [22050, 24000, 16000], [44100, 48000, 32000]]; // MPEG 2.5, -, 2, 1
  const KBIT = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const KBIT1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  let [at, seconds] = [0, 0];
  while (at < b.length) {
    assert.ok(b[at] === 0xff && (b[at + 1] & 0xe6) === 0xe2, `no MP3 frame at ${at} of ${b.length}`);
    const version = (b[at + 1] >> 3) & 3;
    const rate = RATES[version][(b[at + 2] >> 2) & 3];
    const kbit = (version === 3 ? KBIT1 : KBIT)[b[at + 2] >> 4];
    const samples = version === 3 ? 1152 : 576;
    at += Math.floor((samples * kbit * 125) / rate) + ((b[at + 2] >> 1) & 1);
    seconds += samples / rate;
  }
  assert.equal(at, b.length, 'the last frame is complete');
  return seconds;
}

/** All recordings of a bank are there from start to end, can be heard and are not too loud. longest: seconds */
function check(name, { list, mp3 }, longest) {
  for (const [key, clip] of Object.entries(list.clips)) {
    const [, , seconds, peak, rms] = clip;
    assert.ok(peak > 0.01 && peak <= 1, `${name} ${key}: peak ${peak}`);
    assert.ok(rms > 0.0005, `${name} ${key}: silent`);
    assert.ok(seconds > 0.03 && seconds < longest, `${name} ${key} takes ${seconds} s`);
    const played = mp3Seconds(mp3(clip));
    assert.ok(played >= seconds && played < seconds + 0.15, `${name} ${key}: ${seconds} s, but the MP3 has ${played} s`);
  }
}

test('models.bin has every hero, creep, building and rune, and all indices are valid', () => {
  const { buf, data, models } = readModels();
  const ids = new Set(models.map((m) => m.id));
  const sides = ['dawn', 'dusk'].flatMap((t) => ['melee', 'ranged', 'siege', 'tower1', 'tower2', 'tower3', 'tower4', 'barracks_melee', 'barracks_ranged', 'ancient', 'fountain', 'ruin'].map((n) => `${t}_${n}`));
  for (const id of [...HERO_IDS, ...sides, 'behemoth', 'courier', 'ward', 'totem', ...['arcane', 'bounty', 'dd', 'haste', 'invis', 'regen', 'illusion', 'shield', 'water'].map((r) => `rune_${r}`)]) assert.ok(ids.has(id), `${id} is missing`);
  for (const m of models) {
    const at = data + m.tAt;
    const size = m.wide ? 4 : 2;
    let top = 0;
    for (let i = 0; i < m.count; i++) top = Math.max(top, m.wide ? buf.readUInt32LE(at + i * size) : buf.readUInt16LE(at + i * size));
    assert.ok(top < m.verts, `${m.id} points at vertex ${top} of ${m.verts}`);
  }
});

/** Where all joints of a figure are after it has been busy with `s` for a moment. */
function joints(fig, s) {
  const at = { x: 0, y: 0, z: 0, yaw: 0, scale: 1 };
  fig.update({ t: 1, walk: 0, move: 0, turn: 0, stun: 0, leap: 0, dead: 0, atk: null, blow: 0, cast: null, hurt: null, ...s }, at);
  return [...fig.solver.t];
}
/** How far the joint that moves most has come. */
const moved = (a, b) => {
  let far = 0;
  for (let i = 0; i < a.length; i += 3) far = Math.max(far, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]));
  return far;
};

test('heroes have the bones that their animations move', () => {
  const { models } = readModels();
  const two = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'weaponR'];
  const bodies = {
    serpent: ['hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'tail1', 'tail6'],
    drake: ['hips', 'spine', 'chest', 'neck', 'head', 'tail1', 'tail5', ...['throat', 'head', 'jaw', 'leg', 'shin', 'foot', 'fleg', 'fshin', 'ffoot'].flatMap((n) => [`${n}L`, `${n}R`]), 'wingL1', 'wingR1', 'wingL3', 'wingR3'],
  };
  for (const id of HERO_IDS) {
    const m = models.find((x) => x.id === id);
    const names = m.bones.map((b) => b.n);
    for (const bone of bodies[m.info.rig] ?? two) assert.ok(names.includes(bone), `${id} has no ${bone}`);
    assert.ok(m.info.rig || STANCES[m.info.stance], `${id} stands like nobody else: ${m.info.stance}`);
    assert.ok(m.bones.length <= MAX_BONES, `${id} has ${m.bones.length} bones`);
  }
});

test('heroes visibly strike, cast, get hit, stagger and fall, and never fall apart', () => {
  const { models } = readModels();
  for (const id of HERO_IDS) {
    const fig = new Figure(models.find((m) => m.id === id));
    const rest = joints(fig, {});
    const see = (what, s, least) => {
      const now = joints(fig, s);
      assert.ok(now.every(Number.isFinite), `${id}, ${what}: a joint is nowhere`);
      const far = moved(rest, now);
      assert.ok(far > least && far < 400, `${id}, ${what}: moves ${far.toFixed(1)}`);
      return now;
    };
    see('walks', { move: 1, walk: 1.2 }, 8);
    for (let n = 0; n < (fig.stance.blows?.length ?? 2); n++) {
      const back = see(`blow ${n}, backswing`, { atk: ['wind', 0.6], blow: n }, 12);
      const hit = see(`blow ${n}, lands`, { atk: ['swing', 0.02], blow: n }, 12);
      assert.ok(moved(back, hit) > (fig.stance.snap ? 12 : 25), `${id}, blow ${n}: backswing and blow look alike (${moved(back, hit).toFixed(1)})`); // a gun only kicks
      assert.ok(moved(joints(fig, { atk: ['wind', 1], blow: n }), joints(fig, { atk: ['swing', 0], blow: n })) < 6, `${id}, blow ${n}: jumps at the moment it lands`);
    }
    for (const a of HEROES[id].abilities) {
      if (['passive', 'toggle', 'autocast'].includes(ABILITIES[a].target) || a === 'blade_storm') continue; // no gesture, an ordinary attack, a whirl
      assert.ok(GESTURE[a], `${a} has no gesture of its own`);
      const drawn = see(`${a}, before it goes off`, { cast: { id: a, k: 0.6, after: 0 } }, 6);
      const gone = see(`${a}, goes off`, { cast: { id: a, k: 1, after: 0.05 } }, 6);
      assert.ok(moved(drawn, gone) > 8, `${id}, ${a}: nothing happens when it goes off (${moved(drawn, gone).toFixed(1)})`);
    }
    see('is hit', { hurt: { age: 0.06, k: 1, x: 0, z: -1, side: 1 } }, 4);
    see('is stunned', { stun: 1 }, 5);
    see('is dead', { dead: 1 }, 25);
  }
});

test('Anka keeps both hands on the Maxim and aims each shot across the Multishot cone', () => {
  const fig = new Figure(readModels().models.find((m) => m.id === 'sylara'));
  for (let i = 0; i < GUNNER_PULSES; i++) {
    const phase = i / (GUNNER_PULSES - 1);
    joints(fig, { cast: { id: 'multishot', k: 1, after: phase * GUNNER_SWEEP } });
    const grip = fig.solver.point('weaponR', fig.gripAt);
    assert.ok(moved(grip, fig.joint('handL')) < 2, `hand off the front grip on shot ${i}`);
    const origin = fig.joint('weaponR');
    const [x, y, z] = fig.solver.point('weaponR', [0, 0, 1]).map((v, j) => v - origin[j]);
    const yaw = Math.atan2(x, z) * 180 / Math.PI;
    assert.ok(Math.abs(yaw - (0.5 - phase) * ABILITIES.multishot.cone) < 3, `shot ${i} points at ${yaw}°`);
    assert.ok(Math.abs(y) < 0.06, `barrel still recoiling on shot ${i}`);
  }
});

test('weapons stop at the ground, steps are as long as the legs, and a dying hero lets go of his weapon without a jump', () => {
  const { models } = readModels();
  const at = { x: 0, y: 0, z: 0, yaw: 0, scale: 1 };
  for (const id of HERO_IDS) {
    const model = models.find((m) => m.id === id);
    const { info } = model;
    const fig = new Figure(model);
    const deep = (what, s) => {
      fig.update({ t: 1.4, ...s }, at);
      const tip = fig.tip([0, 0, 0]);
      if (tip) assert.ok(tip[1] + (info.float ?? 0) > -16, `${id}, ${what}: the weapon is ${(-tip[1]).toFixed(0)} deep in the ground`);
    };
    for (let k = 0; k <= 1; k += 0.1) {
      for (let blow = 0; blow < (fig.stance.blows?.length ?? 2); blow++) for (const phase of ['wind', 'swing']) deep(`blow ${blow}, ${phase} ${k.toFixed(1)}`, { atk: [phase, k], blow });
      for (const a of HEROES[id].abilities) if (GESTURE[a]) deep(a, { cast: { id: a, k: 1, after: k * 0.5 } });
    }
    const walks = ['humanoid', 'drake'].includes(info.rig ?? 'humanoid') && !info.ghost;
    assert.ok(walks ? stepOf(model) > 8 && stepOf(model) < 45 : stepOf(model) === 0, `${id}: a step of ${stepOf(model).toFixed(1)}`);
    if (!info.grip) continue;
    // both hands on the weapon in the middle of a blow, then he falls
    const hand = () => fig.joint('handL', [0, 0, 0]);
    for (let i = 0; i < 20; i++) fig.update({ t: i / 60, atk: ['wind', Math.min(1, i / 16)], blow: 0 }, at, 1 / 60);
    let last = hand();
    for (let i = 1; i < 30; i++) {
      fig.update({ t: (20 + i) / 60, dead: i / 90 }, at, 1 / 60);
      const now = hand();
      const far = Math.hypot(...now.map((v, k) => v - last[k]));
      assert.ok(far < 30, `${id}: the left hand jumps by ${far.toFixed(0)} when he dies`);
      last = now;
    }
  }
});

test('the drake breathes with one head after the other, and what is cold comes from the left', () => {
  const fig = new Figure(readModels().models.find((m) => m.id === 'jakiro'));
  const mouth = (blow, n) => {
    fig.update({ t: 1, atk: ['swing', 0], blow }, { x: 0, y: 0, z: 0, yaw: 0, scale: 1 });
    return fig.tip([0, 0, 0], n);
  };
  for (const blow of [0, 1]) {
    assert.deepEqual(mouth(blow), mouth(blow, blow), 'an attack comes from the head whose turn it is');
    const [cold, hot] = [mouth(blow, 0), mouth(blow, 1)];
    assert.ok(cold[0] > 5 && hot[0] < -5, `the cold head at ${cold[0].toFixed(0)}, the hot one at ${hot[0].toFixed(0)}`);
    const [first, other] = blow ? [hot, cold] : [cold, hot];
    assert.ok(first[2] > other[2] + 10, 'it reaches forward, the other one keeps back');
  }
});

test('a hero who was turned into a toad is drawn without the lights of his own body', async () => {
  const { Magic } = await import('../client/magic.js');
  const { models } = readModels();
  const sparks = new Proxy({}, { get: () => () => {} });
  for (const id of HERO_IDS) for (const hexed of [false, true]) {
    const fig = new Figure(models.find((m) => m.id === (hexed ? 'toad' : id)));
    fig.update({ t: 1, walk: 0, move: 0 }, { x: 0, y: 0, z: 0, yaw: 0, scale: 1 });
    const hero = { id: 1, type: id, kind: K.HERO, isHero: true, px: 0, py: 0, angle: 0, buffList: [], has: (f) => hexed && f === F.HEX, hasBuff: () => false };
    const magic = new Magic({ state: { rt: 1000 } }, { dt: 1, sparks, land: { at: () => 0 } });
    assert.doesNotThrow(() => magic.around(magic.view, hero, fig, 1), `${id}${hexed ? ' as a toad' : ''}`);
  }
});

test('a weapon that is pushed into the ground lies down on it, whichever way it points', () => {
  const sk = new Skeleton([{ n: 'root', u: -1, p: [0, 0, 0] }, { n: 'weaponR', u: 0, p: [0, 60, 0] }]);
  const rel = [0, 0, 90];
  for (const [x, y] of [[90, 0], [89.999, 0], [-90, 0], [90.001, 180], [60, 37], [120, 200], [45, 90]]) {
    const [pose, solver, lay] = [new Pose(sk), new Solver(sk), {}];
    for (let i = 0; i < 60; i++) {
      pose.clear();
      pose.add('weaponR', x, y, 0);
      pose.above.push({ bone: 'weaponR', rel, floor: 2, lay, turn: 0.2 });
      solver.solve(pose, { x: 0, y: 0, z: 0, yaw: i * 0.1, scale: 1 });
    }
    const tip = solver.point('weaponR', rel);
    assert.ok(tip.every(Number.isFinite), `${x}, ${y}: the tip is nowhere`);
    assert.ok(tip[1] > 1.5, `${x}, ${y}: the tip is at ${tip[1].toFixed(1)}`);
    assert.ok(Math.abs(Math.hypot(tip[0], tip[1] - 60, tip[2]) - 90) < 0.5, `${x}, ${y}: the weapon has another length now`);
  }
});

test('every effect of the recipes is in the bank, complete and audible', () => {
  const effects = readBank('effects');
  const { sounds } = effects.list;
  assert.deepEqual(Object.keys(sounds).sort(), Object.keys({ ...EFFECTS, ...CALLS }).sort(), 'run node tools/build-sounds.js effects');
  for (const [name, { n = 1 }] of Object.entries(sounds)) for (let i = 0; i < n; i++) assert.ok(effects.list.clips[`${name}.${i}`], `${name}.${i}`);
  assert.ok(effects.list.clips.hall, 'the echo of the battlefield');
  check('effects', effects, 8);
});

test('the map plays each bird call once at the matching day or night transition', async (t) => {
  const { Sound } = await import('../client/audio.js');
  const game = {
    settings: { volume: 0.5 },
    renderer: { cam: { x: 1000, y: 2000 } },
    state: { global: null },
  };
  const sound = new Sound(game);
  sound.ctx = { state: 'running' };
  sound.music = { update() {} };
  sound.places = { update() {} };
  const played = t.mock.method(sound, 'play', () => {});
  const snapshot = (day, scene = 'match', skipped = false) => {
    game.state.global = { day };
    sound.update(0.12, scene, skipped);
  };

  snapshot(1, 'lobby');
  snapshot(0);
  assert.equal(played.mock.callCount(), 0);
  snapshot(1);
  snapshot(1);
  snapshot(0);
  snapshot(0);
  assert.deepEqual(played.mock.calls.map(({ arguments: [name, , { bus }] }) => [name, bus]), [
    ['bird:rooster', 'place'],
    ['bird:kookaburra', 'place'],
  ]);
  for (const { arguments: [, source] } of played.mock.calls) {
    assert.ok(Number.isFinite(source?.px) && Number.isFinite(source?.py));
  }

  game.state = { global: { day: 1 } };
  sound.update(0.12, 'match');
  snapshot(0, 'end');
  snapshot(0);
  game.settings.volume = 0;
  snapshot(1);
  game.settings.volume = 0.5;
  snapshot(1);
  snapshot(0, 'match', true);
  snapshot(0);
  assert.equal(played.mock.callCount(), 2);
});

test('the Maxim burst sounds on every muzzle flash without muting nearby gunfire', async (t) => {
  const { Sound } = await import('../client/audio.js');
  const sound = new Sound({ settings: { volume: 0.5 } });
  sound.ctx = { state: 'running' };
  sound.sounds = readBank('effects').list.sounds;
  t.mock.method(sound, 'clip', (key) => key);
  const starts = t.mock.method(sound, 'start', () => {}).mock;
  sound.volley();
  assert.equal(starts.callCount(), GUNNER_PULSES);
  for (const [i, { arguments: [key, options] }] of starts.calls.entries()) {
    assert.match(key, /^shot:bullet\./);
    assert.equal(options.delay, i / (GUNNER_PULSES - 1) * GUNNER_SWEEP);
  }
  sound.shot('frostarrow');
  assert.equal(starts.callCount(), GUNNER_PULSES + 2);
  assert.match(starts.calls.at(-2).arguments[0], /^shot:bullet\./);
  assert.match(starts.calls.at(-1).arguments[0], /^shot:frost\./);
});

test('a sound that has to be heard gets through a crowd and stays', async (t) => {
  const { Sound } = await import('../client/audio.js');
  const node = () => ({ gain: { value: 1, setTargetAtTime() {} }, connect: (to) => to });
  globalThis.AudioBufferSourceNode = class { connect(to) { return to; } start() {} stop() {} };
  t.after(() => delete globalThis.AudioBufferSourceNode);
  const sound = new Sound({ settings: { volume: 0.5 } });
  sound.ctx = { currentTime: 0, createGain: node };
  sound.bus = { fx: node() };
  sound.hall = {};
  const rec = { buffer: {}, skip: 0, seconds: 5 };
  for (let i = 0; i < 30; i++) sound.start(rec, { vol: 1 });
  assert.equal(sound.start(rec, { vol: 0.5 }), null);
  const call = sound.start(rec, { vol: 0.5, sure: true });
  assert.ok(call);
  for (let i = 0; i < 40; i++) sound.start(rec, { vol: 2 });
  assert.ok(sound.live.includes(call));
  assert.equal(sound.live.length, 30);
});

test('every active ability has a sound of its own', () => {
  for (const [id, a] of Object.entries(ABILITIES)) if (a.target !== 'passive' && !a.passive) assert.ok(EFFECTS[`cast:${id}`], id);
});

test('every hero has a voice and something to say on every occasion', () => {
  const parts = script(LINES);
  for (const id of HERO_IDS) {
    for (const what of ['start', 'order', 'attack', 'kill', 'ult', 'death', 'respawn']) assert.ok(LINES[id]?.[what]?.length >= 2, `${HEROES[id].name}: ${what}`);
    const voice = readBank(`voices/${id}`);
    assert.deepEqual(Object.keys(voice.list.clips).sort(), parts.filter((p) => p.who === id).map((p) => p.key).sort(), `${HEROES[id].name}: run node tools/build-sounds.js voices/${id}`);
    for (const text of Object.values(LINES[id]).flat()) assert.ok(voice.list.clips[text], `${HEROES[id].name} has not recorded "${text}"`);
    for (const cry of ['<huh>', '<groan>']) assert.ok(voice.list.cries[cry] >= 2, `${HEROES[id].name}: ${cry}`);
    check(`voices/${id}`, voice, 9);
  }
});

test('the announcer has recorded everything the game asks for', () => {
  const announcer = readBank('voices/announcer');
  const source = ['client/hud.js', 'client/main.js'].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\n');
  const table = (name) => [...new RegExp(`const ${name} = \\{([^}]*)\\}`).exec(source)[1].matchAll(/(\d+): '([^']+)'/g)];
  const lanes = ['top ', 'mid ', 'bot ', 'base '];
  const wanted = [
    ...[...source.matchAll(/\bsay\('([^']+)'/g)].map((m) => m[1]),
    ...table('MULTI').map((m) => m[2]), ...table('STREAK').filter((m) => m[1] >= 5).map((m) => m[2].replace(/^(is|has)( a)?( on a)? /, '')),
    ...TEAM_NAMES.slice(0, 2).map((t) => `${t} victory`),
    ...lanes.flatMap((l) => ['Your', 'Enemy'].map((w) => `${w} ${l}tower has fallen`)), ...lanes.map((l) => `Your ${l}tower is under attack`), 'Your Ancient is under attack',
    ...lanes.slice(0, 3).flatMap((l) => [`Your ${l}barracks is under attack`, ...['melee', 'ranged'].flatMap((t) => ['Your', 'Enemy'].map((w) => `${w} ${l}${t} barracks has fallen`))]),
  ];
  assert.ok(wanted.length > 40 && wanted.includes('First blood') && wanted.includes('Rampage') && wanted.includes('godlike'), 'the announcements were found in the source');
  assert.deepEqual(wanted.filter((t) => !announcer.list.clips[t.toLowerCase()]), [], 'announcements that nobody recorded');
  check('announcer', announcer, 9);
});

test('music and surroundings: all layers of a piece are as long as one round, with some of the other end on both sides', () => {
  assert.deepEqual(Object.keys(PIECES).sort(), ['battle', 'day', 'defeat', 'night', 'theme', 'victory']);
  for (const [name, p] of Object.entries(PIECES)) {
    const { list, mp3 } = readBank(`music/${name}`);
    assert.deepEqual(Object.keys(list.clips).sort(), Object.keys(p.layers).sort(), name);
    assert.equal(!list.loop, !!p.once, name);
    if (list.loop) for (const [, , seconds] of Object.values(list.clips)) assert.ok(Math.abs(seconds - list.loop - 2 * OVERLAP) < 0.001, `${name}: ${seconds} s for a loop of ${list.loop} s`);
    check(`music/${name}`, { list, mp3 }, 60);
  }
  const places = readBank('places');
  assert.deepEqual(Object.keys(places.list.clips).sort(), Object.keys(PLACES).sort());
  for (const [name, [, , seconds]] of Object.entries(places.list.clips)) assert.ok(Math.abs(seconds - places.list.loops[name] - 2 * OVERLAP) < 0.001, name);
  check('places', places, 60);
});

test('whatever the server shows or shoots has a picture in both views and a sound', async () => {
  const root = new URL('../', import.meta.url);
  const { PICTURES } = await import('../client/fx.js');
  const { PICTURES3 } = await import('../client/magic.js');
  const { IMPACT } = await import('../client/audio.js');
  const read = (...files) => files.map((f) => readFileSync(new URL(f, root), 'utf8')).join('\n');
  const folder = (dir) => read(...readdirSync(new URL(dir, root)).filter((f) => f.endsWith('.js')).map((f) => dir + f));
  const server = folder('server/sim/');
  const all = (text, pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))];
  const missing = (names, known) => names.filter((n) => !known.includes(n));

  const fx = all(server, /\bfx\('(\w+)'/g).filter((n) => n !== 'leap'); // that one moves the hero itself
  assert.ok(fx.length > 50, 'the effects were found in the source');
  assert.deepEqual(missing(fx, PICTURES.fx), [], 'effects without a flat picture');
  assert.deepEqual(missing(fx, PICTURES3.fx), [], 'effects without a 3D picture');

  const own = HERO_IDS.map((id) => HEROES[id].proj).filter(Boolean);
  const lines = all(server, /launchLinear\(w, \{[^{]*?sprite: '(\w+)'/g); // these fly straight ahead and are drawn one by one
  assert.ok(lines.length >= 4, 'the missiles were found in the source');
  const views = [read('client/magic.js', 'client/originals3d.js'), read('client/fx.js', 'client/originals2d.js')];
  for (const id of lines) {
    for (const view of views) assert.match(view, new RegExp(`'${id}'|\\b${id}(\\(|: (\\{|\\())`));
    assert.ok(EFFECTS[`line:${id}`], `line:${id}`);
  }
  const shots = [...new Set([...all(server, /sprite: '(\w+)'/g), ...all(server, /sprite = '(\w+)'/g), ...own])].filter((id) => !lines.includes(id));
  assert.deepEqual(missing(shots, PICTURES3.shots), [], 'missiles without a 3D picture');
  assert.deepEqual(missing(shots, PICTURES.shots), [], 'missiles without a flat picture');
  // A frost bullet is heard as 'shot:bullet' and 'shot:frost' together, see Sound.shot().
  for (const id of shots.filter((s) => s !== 'frostarrow')) assert.ok(EFFECTS[`shot:${id}`], `shot:${id}`);
  for (const id of new Set(Object.values(IMPACT))) assert.ok(EFFECTS[`wpn:${id}`], `wpn:${id}`);
  for (const id of own) assert.ok(IMPACT[id], `${id} arrives without a sound`);

  const zones = all(server, /addZone\(\{\s*type: '(\w+)'/g);
  assert.ok(zones.length >= 6, 'the areas were found in the source');
  assert.deepEqual(missing(zones, PICTURES3.zones), [], 'areas without a 3D picture');
  const flat = read('client/renderer.js', 'client/originals2d.js');
  for (const id of zones) assert.match(flat, new RegExp(`case '${id}'|\\b${id}\\(c, z`), `area ${id} without a flat picture`);

  const played = all(folder('client/'), /\bplay\((?:e, )?'([\w:]+)'/g);
  assert.ok(played.length > 50, 'the sounds were found in the source');
  const kept = Object.keys(readBank('classic').list.sounds); // recorded for the first looks of some heroes
  assert.deepEqual(missing(played, [...Object.keys(EFFECTS), ...kept]), [], 'sounds that nobody made');
});

test('items: every one has its picture, every category a colour, and what is made of others can be told from the rest', async () => {
  const { itemBox, itemTile } = await import('../client/itempic.js');
  const css = readFileSync(new URL('../client/style.css', import.meta.url), 'utf8');
  const rims = [...css.matchAll(/^\.ware\.(\w+) \{ --mid: #\w{6}; --rim: (#\w{6})/gm)];
  assert.deepEqual(rims.map((m) => m[1]).sort(), ITEM_CATEGORIES.map(([id]) => id).sort());
  assert.equal(new Set(rims.map((m) => m[2])).size, ITEM_CATEGORIES.length);
  assert.match(css, /^\.ware\.made::before \{/m);

  const folder = new URL('../client/items/', import.meta.url);
  const unused = new Set(readdirSync(folder));
  const check = (it, look) => {
    const file = itemTile(it, '', look).match(/src="\/client\/items\/(\w+\.png)"/)?.[1];
    assert.ok(file && existsSync(new URL(file, folder)), `${it.name} ${look ?? ''} has no picture`);
    assert.deepEqual([16, 20].map((at) => readFileSync(new URL(file, folder)).readUInt32BE(at)), [128, 128], file);
    unused.delete(file);
  };
  for (const it of Object.values(ITEMS)) {
    assert.equal(itemBox(it), `ware ${it.cat}${it.from ? ' made' : ''}`);
    check(it);
  }
  for (const look of ['str', 'agi', 'int']) check(ITEMS.power_treads, look);
  for (const look of ['0', '1', '2', '3', ...Object.keys(RUNES)]) check(ITEMS.bottle, look);
  assert.deepEqual([...unused], ['tp.png'], 'pictures that nothing shows');
  assert.deepEqual(Object.keys(SHAPES).filter((id) => !ITEMS[id]), [], 'shapes of items that do not exist');
});

test('upgrades are offered as soon as all their parts are there, and not before', () => {
  const offered = (...owned) => upgradesFrom(owned).map((q) => [q.id, q.cost]);
  assert.deepEqual(offered('ogre_axe'), []);
  assert.deepEqual(offered('ogre_axe', 'belt'), [['ogre_blade', 600]]);
  assert.deepEqual(offered('ogre_blade', 'swift_blade'), [['sange_yasha', 0]]);
  assert.deepEqual(offered('ogre_axe', 'belt', 'swift_blade'), [['ogre_blade', 600], ['sange_yasha', 600]], 'also when a step in between is missing');
  assert.deepEqual(offered('ultimate_orb', 'point_booster'), [], 'one of the two orbs is missing');
  for (const it of Object.values(ITEMS)) if (it.from) assert.ok(offered(...it.from).some(([id, cost]) => id === it.id && cost === it.recipe), it.name);
});

test('the minimap shows creeps as circles, green or red, moves them with the battle and never draws them over heroes or towers', async () => {
  const log = [];
  /** A canvas that only writes down what is drawn. */
  const canvas = (out = []) => {
    const c = new Proxy({}, { get: (o, k) => o[k] ?? ((...a) => { out.push([k, a, o.fillStyle]); return { data: [], addColorStop() {} }; }), set: (o, k, v) => { o[k] = v; return true; } });
    return { width: 480, height: 480, style: {}, getContext: () => c, addEventListener() {}, toDataURL: () => '' };
  };
  Object.assign(globalThis, { addEventListener() {}, Image: class { complete = true; }, Path2D: class {}, document: { createElement: () => canvas() } });
  const { CREEP_COLOR, Minimap } = await import('../client/minimap.js');
  const unit = (kind, team, px, py, o = {}) => ({ kind, team, px, py, type: 'melee', isHero: kind === K.HERO, has: () => false, pid: -1, ...o });
  // everybody stands at the same place
  const { size, fountains } = mapOf();
  const mid = [size / 2, size / 2];
  const mine = unit(K.CREEP, 0, ...mid);
  const list = [unit(K.HERO, 0, ...mid, { type: 'ryuken', pid: 0 }), unit(K.TOWER, 1, ...mid), ...fountains.map((f, i) => unit(K.FOUNTAIN, i, f.x, f.y)), mine, unit(K.CREEP, 1, ...mid), unit(K.HERO, 1, ...mid, { type: 'elsyn', pid: 5 })];
  const g = {
    markers: [], input: {}, map: mapOf(), renderer: { terrain: {}, view: { x0: 0, x1: 1, y0: 0, y1: 1 } },
    state: { you: 0, ents: new Map(list.map((e, i) => [i, e])), fogVersion: 0, fogTarget: new Uint8Array(mapOf().side ** 2), relation: (e) => (e.pid === 0 ? 'self' : e.team === 0 ? 'ally' : 'enemy') },
  };
  const map = new Minimap(g, canvas(log));
  const at = () => {
    log.length = 0;
    map.draw(1);
    const dots = log.map(([k, a, fill], i) => ({ i, k, x: a[0], y: a[1], r: a[2], fill: log[i + 1]?.[2] ?? fill })).filter((d) => d.k === 'arc');
    return { creep: (side) => dots.find((d) => d.fill === CREEP_COLOR[side]), first: (k, from = 0) => log.findIndex((q, i) => i >= from && q[0] === k) };
  };
  const before = at();
  const [ally, enemy] = [before.creep('ally'), before.creep('enemy')];
  assert.ok(ally && enemy && ally.fill !== enemy.fill);
  assert.ok(ally.r >= 3 && ally.r <= 6, 'small, but not too small to see');
  const g1 = parseInt(CREEP_COLOR.ally.slice(3, 5), 16);
  assert.ok(g1 > parseInt(CREEP_COLOR.ally.slice(1, 3), 16) * 1.5 && g1 > parseInt(CREEP_COLOR.ally.slice(5, 7), 16) * 1.5, 'green');
  for (const [x, y] of fountains.map((f) => [(f.x / size) * 480, (f.y / size) * 480])) assert.ok(log.some(([k, a]) => k === 'arc' && Math.abs(a[0] - x) < 1 && Math.abs(a[1] - y) < 1 && a[2] >= 5), 'both fountains are dots in the corners');
  const last = Math.max(ally.i, enemy.i);
  assert.ok(before.first('fillRect') > last, 'towers come later');
  const pictures = log.flatMap(([k], i) => (k === 'drawImage' ? [i] : []));
  assert.deepEqual([pictures.filter((i) => i < last).length, pictures.filter((i) => i > last).length], [1, 2], 'first the land, and after the creeps the faces of both heroes');
  mine.px += 1200;
  assert.ok(at().creep('ally').x > ally.x + 40, 'the next picture shows where it is now');
});

for (const id of Object.keys(MAPS)) test(`${MAPS[id].name}: the 3D land shows the three levels of ground that the rules know, with a ramp wherever a lane changes its level`, async () => {
  const [{ Land, BASE_HEIGHT }, { WATER }, { ramps }] = await Promise.all([import('../client/gl/land.js'), import('../client/gl/frame.js'), import('../client/ramps.js')]);
  const map = mapOf(id);
  const land = new Land(null, null, map);
  land.fields();
  land.heights();
  const { level, side } = map;
  const heights = [[], [], []];
  for (let ty = 3; ty < side - 3; ty++) {
    for (let tx = 3; tx < side - 3; tx++) {
      const l = level[ty * side + tx];
      // only where the ground is the same all around: the slopes lie in between
      if ([-1, 0, 1].every((a) => [-1, 0, 1].every((b) => level[(ty + a) * side + tx + b] === l))) heights[l].push(land.at(tx * 100 + 50, ty * 100 + 50));
    }
  }
  const [river, ground, base] = heights.map((h) => h.sort((a, b) => a - b));
  const part = (h, k) => h[Math.floor((h.length - 1) * k)];
  assert.ok(part(river, 0.98) < WATER + 25 && part(ground, 0.02) > WATER + 35, `river up to ${part(river, 0.98)}, land from ${part(ground, 0.02)}`);
  assert.ok(part(base, 0.02) > BASE_HEIGHT - 5 && part(ground, 0.9) < BASE_HEIGHT - 60, `land up to ${part(ground, 0.9)}, bases from ${part(base, 0.02)}`);
  assert.equal(ramps(map).filter((r) => r.base).length, 6, 'three gates for each of the two bases');
  for (const r of ramps(map)) assert.ok(land.at(r.x + r.ux * 90, r.y + r.uy * 90) > land.at(r.x - r.ux * 90, r.y - r.uy * 90) + 25, `the ramp at ${r.x.toFixed(0)}, ${r.y.toFixed(0)} leads up`);
  for (const g of Object.values(map.geo)) {
    for (let d = 40; d < g.length; d += 20) {
      const [a, b] = [g.at(d - 20), g.at(d)];
      assert.ok(Math.abs(land.at(...a) - land.at(...b)) < 17, `no cliff in the middle of a lane, at ${b.map(Math.round)}`);
    }
  }
});

test('trees consist of bark and leaves only, because their shader knows nothing else', () => {
  const { buf, data, models } = readModels();
  const trees = models.filter((m) => m.info.leaves > 0 && !m.id.endsWith('_ancient')); // the Ancients are buildings, drawn with the complete shader
  assert.ok(trees.length >= 8);
  for (const m of trees) for (let i = 0; i < m.verts; i++) assert.ok(PLANT & (1 << buf[data + m.vAt + i * 28 + 19]), `${m.id} has another material: add it to PLANT in client/gl/shaders.js`);
});

test('shadows of heroes are drawn with far fewer triangles that still cover the whole figure', () => {
  const { buf, data, models } = readModels();
  for (const m of models.filter((q) => HERO_IDS.includes(q.id))) {
    const view = new DataView(buf.buffer, buf.byteOffset + data + m.vAt, m.verts * 28);
    const bytes = buf.buffer.slice(buf.byteOffset + data + m.tAt, buf.byteOffset + data + m.tAt + m.count * (m.wide ? 4 : 2));
    const all = new (m.wide ? Uint32Array : Uint16Array)(bytes);
    const few = coarse(view, all, m, 28);
    assert.ok(few && few.length < all.length * 0.6 && few.length % 3 === 0, `${m.id}: ${few?.length} of ${all.length}`);
    for (let axis = 0; axis < 3; axis++) {
      const reach = (list) => [Math.min, Math.max].map((f) => list.reduce((a, i) => f(a, (view.getInt16(i * 28 + axis * 2, true) / 32767) * m.size), 0));
      const [a, b] = [reach(all), reach(few)];
      assert.ok(Math.abs(a[0] - b[0]) < 7 && Math.abs(a[1] - b[1]) < 7, `${m.id} lost a part along axis ${axis}: ${a} / ${b}`);
    }
  }
});

test('whatever can be seen or throws a shadow into the picture is drawn', () => {
  const eye = [5000, 1800, 6200];
  const vp = mul(perspective(0.66, 16 / 9, 200, 15000), lookAt(eye, [5000, 0, 5000]));
  const planes = sides(vp);
  const sun = [-0.49, 0.81, 0.32];
  const count = [0, 0, 0];
  for (let x = 2500; x < 7500; x += 70) {
    for (let z = 2500; z < 7500; z += 70) {
      const got = inside(planes, x, 100, z, 60, sun, 300);
      count[got]++;
      const [a, b] = project(vp, x, 100, z);
      if (Math.abs(a) < 1 && Math.abs(b) < 1) assert.equal(got, 2, `${x}, ${z} is in the picture`);
      const [c, d] = project(vp, x - sun[0] * 120, 100 - sun[1] * 120, z - sun[2] * 120);
      if (Math.abs(c) < 1 && Math.abs(d) < 1) assert.ok(got > 0, `the shadow of ${x}, ${z} is in the picture`);
    }
  }
  assert.ok(count.every((n) => n > 50), `all three cases occur: ${count}`);
});

test('the painted ground: what the camera sees is always there, and only what is new gets painted', () => {
  const real = {}; // spot in the texture -> the piece of the map that was painted there
  let [port, place, painted] = [null, null, 0];
  const gl = new Proxy({ viewport: (...a) => { port = a; } }, { get: (o, k) => o[k] ?? (() => ({})) });
  const glx = {
    gl, texture: () => ({}), target: () => ({}), to() {}, use() {}, cull() {}, free() {},
    set: (_, u) => { place = u.uPlace; },
    fullscreen() {
      const [x, y, w, h] = port;
      for (let i = x; i < x + w; i += 128) for (let j = y; j < y + h; j += 128, painted++) real[`${i},${j}`] = [place[0] + i * place[2], place[1] + j * place[2], place[2]];
    },
  };
  const c = new Carpet(glx, {}, {});
  c.resize(1920, 920);
  const see = (x, z, zoom) => {
    const [w, d] = [1700 / zoom, 850 / zoom];
    const area = { x0: x - w, x1: x + w, z0: z - d, z1: z + d, fine: 0.768 * zoom };
    painted = 0;
    c.lay(area);
    const size = 128 / c.per;
    for (let px = area.x0; px < area.x1; px += size / 2) {
      for (let pz = area.z0; pz < area.z1; pz += size / 2) {
        // where the shader reads: the place times the scale, repeated without end
        const [u, v] = [px * c.scale[0], pz * c.scale[1]].map((t) => t - Math.floor(t));
        const [i, j] = [Math.floor(u * c.W) * 128, Math.floor(v * c.H) * 128];
        const got = real[`${i},${j}`];
        const [dx, dz] = [px - got[0], pz - got[1]];
        assert.ok(dx > -0.01 && dx < size + 0.01 && dz > -0.01 && dz < size + 0.01 && Math.abs(got[2] * c.per - 1) < 1e-9, `at ${px}, ${pz}: ${got}`);
      }
    }
    return painted;
  };
  const all = see(5000, 5000, 1);
  assert.ok(all > 150, `${all} squares at first`);
  assert.equal(see(5000, 5000, 1), 0);
  assert.ok(see(5040, 5000, 1) < all / 8, 'a small step');
  for (let i = 0; i < 60; i++) see(5000 + Math.sin(i) * 6000, 5000 + Math.cos(i * 1.7) * 6000, 1 + Math.sin(i * 0.3) * 0.28);
});

test('a scene that is too much for the graphics chip gets fewer dots, and all of them again afterwards', () => {
  /** A screen with `hz` beats per second; a picture takes cost(time, share) milliseconds. */
  const play = (cost, seconds, hz = 60) => {
    const pace = new Pace();
    const seen = [];
    let share = 1;
    for (let t = 0, late = 0; t < seconds;) {
      const ms = late + cost(t, share);
      const beats = Math.max(1, Math.floor((ms * hz) / 1000 + 1e-9));
      late = Math.min(1000 / hz, Math.max(0, ms - (beats * 1000) / hz));
      t += beats / hz;
      share = pace.next(beats / hz);
      seen.push([t, share]);
    }
    return (from, to) => seen.filter(([t]) => t >= from && t < to).map(([, v]) => v);
  };
  assert.ok(play(() => 12, 60)(0, 60).every((v) => v === 1), 'nothing to do');
  assert.ok(play((t) => (t % 2 < 0.02 ? 150 : 12), 60)(0, 60).every((v) => v === 1), 'one hitch now and then is no reason');
  assert.ok(play((t) => (t < 3 ? 45 : 12), 30)(0, 30).every((v) => v === 1), 'nor are the first moments after loading');
  const fight = play((t, k) => (t > 10 && t < 40 ? 6 + 18 * k * k : 12), 80);
  assert.ok(fight(0, 10).every((v) => v === 1));
  assert.ok(fight(20, 40).some((v) => v < 0.9), 'fewer in the fight');
  assert.ok(Math.min(...fight(0, 80)) >= 0.8, 'but never less than this');
  assert.ok(fight(60, 80).every((v) => v === 1), 'all of them afterwards');
  const other = play(() => 25, 60); // the processor is too slow, not the graphics chip
  assert.ok(other(10, 60).every((v) => v === 1), 'if it does not help, the picture stays sharp');
  assert.ok(play(() => 5, 60, 50)(10, 60).every((v) => v === 1), 'nor does it on a screen with 50 beats');
});

test('names and numbers are painted once and then reused, until the sheet is full', () => {
  let painted = 0;
  const c = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ width: 30 })), set: (o, k, v) => { o[k] = v; return true; } });
  const gl = new Proxy({}, { get: (o, k) => (k === 'texSubImage2D' ? () => { painted++; } : typeof k === 'string' && /^[A-Z]/.test(k) ? 1 : () => ({})) });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 1, height: 1, getContext: () => c }) } });
  const glx = { gl, program: () => ({}), buffer: () => ({}), vao: () => ({}), texture: () => ({ t: 1 }), update() {} };
  const ink = new Ink(glx);
  const label = (name, w = 40) => ink.stamp(name, 100, 100, () => [w, 12, w, 4], () => {}, 1, 1);
  ink.begin(1);
  for (let i = 0; i < 3; i++) label('Zeus');
  label('Axe');
  assert.deepEqual([painted, ink.list.n], [2, 4]);
  ink.begin(1);
  label('Zeus');
  assert.equal(painted, 2, 'also in the next picture');
  ink.begin(1.5);
  label('Zeus');
  assert.equal(painted, 3, 'anew for a screen with finer dots');
  // no two of them may overlap in the sheet
  ink.begin(1);
  for (let i = 0; !ink.full && i < 5000; i++) label(`n${i}`, 5 + ((i * 7) % 60));
  const all = [...ink.have.values()];
  assert.ok(all.length > 200, 'there is room for many');
  for (const [i, a] of all.entries()) {
    assert.ok(a.x + a.w <= 1024 && a.y + a.h <= 1024 && (a.x >= 4 || a.y >= 4));
    for (const b of all.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
  }
  ink.begin(1);
  label('Zeus');
  assert.equal(ink.have.size, 1, 'a full sheet starts anew');
  assert.deepEqual(ink.color('rgba(8,9,11,0.82)').map((v) => Math.round(v * 255)), [8, 9, 11, 209]);
  assert.deepEqual(ink.color('#fff'), [1, 1, 1, 1]);
});
