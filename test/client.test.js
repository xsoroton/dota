// The parts of the client that run without a browser: 3D models, sounds, voices, music, the look of items and the minimap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { RUNES } from '../shared/buffs.js';
import { F, K, TEAM_NAMES, TILES } from '../shared/constants.js';
import { ABILITIES, HEROES, HERO_IDS } from '../shared/heroes.js';
import { ITEMS, ITEM_CATEGORIES, upgradesFrom } from '../shared/items.js';
import { Figure, stepOf } from '../client/gl/figure.js';
import { MAX_BONES, Pose, Skeleton, Solver } from '../client/gl/rig.js';
import { GESTURE, STANCES } from '../client/gl/stances.js';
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
  for (const id of shots) assert.ok(EFFECTS[`shot:${id}`], `shot:${id}`);
  for (const id of new Set(Object.values(IMPACT))) assert.ok(EFFECTS[`wpn:${id}`], `wpn:${id}`);
  for (const id of own) assert.ok(IMPACT[id], `${id} arrives without a sound`);

  const zones = all(server, /addZone\(\{\s*type: '(\w+)'/g);
  assert.ok(zones.length >= 6, 'the areas were found in the source');
  assert.deepEqual(missing(zones, PICTURES3.zones), [], 'areas without a 3D picture');
  const flat = read('client/renderer.js', 'client/originals2d.js');
  for (const id of zones) assert.match(flat, new RegExp(`case '${id}'|\\b${id}\\(c, z`), `area ${id} without a flat picture`);

  const played = all(folder('client/'), /\bplay\((?:e, )?'([\w:]+)'/g);
  assert.ok(played.length > 50, 'the sounds were found in the source');
  assert.deepEqual(missing(played, Object.keys(EFFECTS)), [], 'sounds that nobody made');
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
  const mine = unit(K.CREEP, 0, 5000, 5000);
  const list = [unit(K.HERO, 0, 5000, 5000, { type: 'ryuken', pid: 0 }), unit(K.TOWER, 1, 5000, 5000), mine, unit(K.CREEP, 1, 5000, 5000), unit(K.HERO, 1, 5000, 5000, { type: 'elsyn', pid: 5 })];
  const g = {
    markers: [], input: {}, renderer: { terrain: {}, view: { x0: 0, x1: 1, y0: 0, y1: 1 } },
    state: { you: 0, ents: new Map(list.map((e, i) => [i, e])), fogVersion: 0, fogTarget: new Uint8Array(TILES * TILES), relation: (e) => (e.pid === 0 ? 'self' : e.team === 0 ? 'ally' : 'enemy') },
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
  const last = Math.max(ally.i, enemy.i);
  assert.ok(before.first('fillRect') > last, 'towers come later');
  assert.ok(before.first('clip') > last, 'and so do the faces of heroes');
  mine.px = 6000;
  assert.ok(at().creep('ally').x > ally.x + 40, 'the next picture shows where it is now');
});
