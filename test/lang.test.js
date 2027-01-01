// Every text of the interface exists in every language. What is needed is looked up in the source, so nothing can be forgotten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ACTIONS } from '../client/keys.js';
import { FORMS, LANGUAGES } from '../client/lang.js';
import { EXTRA_BUFFS, RUNES } from '../shared/buffs.js';
import { SPEEDS } from '../shared/constants.js';
import { ABILITIES, HEROES } from '../shared/heroes.js';
import { ITEMS, ITEM_CATEGORIES, PROP_LABELS } from '../shared/items.js';
import { LOOKS } from '../shared/looks.js';
import { MAPS } from '../shared/map.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const all = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);
/** `Respawn in ${n}` in the source is the key 'Respawn in {0}'. */
const keyOf = (source) => {
  let n = 0;
  return source.replace(/\$\{(?:[^{}]|\{[^}]*\})*\}/g, () => `{${n++}}`);
};

/** The same module once more, for a player with these languages in the browser and maybe one of their own choice. */
async function langFor(languages, choice = null) {
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set('document', {});
  set('navigator', { languages });
  set('localStorage', { getItem: () => choice });
  const lang = await import(`../client/lang.js?${languages}-${choice}`);
  delete globalThis.document;
  return lang;
}

/** All texts that go through tr(), in English. */
function needed() {
  const client = ['client/', 'client/mobile/'].flatMap((dir) => readdirSync(new URL(`../${dir}`, import.meta.url)).map((f) => dir + f)).filter((f) => f.endsWith('.js') && f !== 'client/lang.js').map(read).join('\n');
  const marked = all(client, /\btr`([^`]*)`/g).map(keyOf);
  const called = all(read('client/hud.js'), /^const (?:STREAK|MULTI) = (.*);$/gm).flatMap((table) => all(table, /'([^']+)'/g));
  const server = ['session', 'lobby', 'sim/commands', 'sim/economy', 'sim/itemfx', 'sim/creeps', 'sim/world'].map((f) => read(`server/${f}.js`)).join('\n');
  const said = [...all(server, /'([A-Z]\w*(?: [\w.]+){2,})'/g), ...all(server, /name: '([^']+)', hp/g)];
  assert.ok(marked.length > 300 && called.length > 10 && said.length > 20, 'the texts were found in the source');
  const withNames = all(server, /(?:announce\(|text: |name: |'msg', )`([^`]+)`/g).map(keyOf).filter((s) => !s.endsWith(' Creep')); // creeps are below
  assert.deepEqual(withNames.sort(), [...FORMS].sort(), 'client/lang.js knows what the server says with names in it');
  const lanes = ['top ', 'mid ', 'bot '];
  const heroes = Object.values(HEROES);
  return new Set([
    ...marked, ...called, ...said, ...FORMS,
    ...Object.values(LOOKS).flat(), ...all(read('client/looks.js'), /(?:blurb|desc): '([^']+)'/g), // what the first looks of heroes say
    ...[...lanes, 'base '].map((l) => `${l}tower`), ...lanes.flatMap((l) => ['', 'melee ', 'ranged '].map((k) => `${l}${k}barracks`)), 'Ancient', 'Fountain', 'Neutral',
    'Melee Barracks', 'Ranged Barracks', 'Siege Creep', ...['', 'Super ', 'Mega '].flatMap((s) => [`${s}Melee Creep`, `${s}Ranged Creep`]),
    ...ACTIONS.flatMap((a) => [a.group, a.name]), ...Object.values(MAPS).map((m) => m.name), ...Object.values(SPEEDS).map((s) => s.label), 'easy', 'normal', 'hard', 'brutal',
    ...ITEM_CATEGORIES.map((c) => c[1]), ...Object.values(PROP_LABELS).map((p) => p[0]),
    ...[...Object.values(ABILITIES), ...Object.values(ITEMS), ...Object.values(EXTRA_BUFFS)].map((d) => d.desc).filter(Boolean),
    ...[...Object.values(EXTRA_BUFFS), ...Object.values(RUNES)].map((b) => b.name), ...heroes.flatMap((h) => [h.blurb, ...h.roles]), ...heroes.map((h) => h.title).filter((t) => /\bthe | of | and /.test(t)),
  ].filter((text) => !['Town Portal', 'Aegis of the Immortal', 'Slam'].includes(text))); // names from Dota
}

test('every text of the interface is translated, and no translation is left over', async () => {
  const texts = needed();
  for (const id of Object.keys(LANGUAGES).filter((l) => l !== 'en')) {
    const { default: table } = await import(`../client/lang/${id}.js`);
    assert.deepEqual([...texts].filter((t) => !table[t]), [], `missing in client/lang/${id}.js`);
    assert.deepEqual(Object.keys(table).filter((t) => !texts.has(t)), [], `not used any more in client/lang/${id}.js`);
    const gaps = (s) => all(s, /(\{\w+\}|<\/?\w+>)/g).sort().join();
    for (const [text, translated] of Object.entries(table)) assert.equal(gaps(translated), gaps(text), `${id}: ${translated}`);
  }
});

test('the player gets the chosen language, otherwise the first one of the browser that there is, otherwise English', async () => {
  assert.equal((await langFor(['de-DE', 'ru-RU', 'en'])).LANG, 'ru');
  assert.equal((await langFor(['ru', 'en'], 'es')).LANG, 'es');
  assert.equal((await langFor(['es-MX'], 'en')).LANG, 'en');
  assert.equal((await langFor(['de', 'fr'], 'xx')).LANG, 'en');
});

test('texts with names in them are translated around the names', async () => {
  const { tr } = await langFor(['es']);
  const hero = 'Lina';
  assert.equal(tr`You killed ${hero}`, 'Has matado a Lina');
  assert.equal(tr('Bob {0} $& left. A bot takes over Lina.'), 'Bob {0} $& se ha ido. Un bot toma el control de Lina.');
  assert.equal(tr('Lina picked up a Haste rune'), 'Lina recogió una runa: Celeridad');
  assert.equal(tr('Nothing the game knows'), 'Nothing the game knows');
  const english = (await langFor(['en'])).tr;
  assert.equal(english`Respawn in ${7}`, 'Respawn in 7');
  assert.equal(english("Bob's courier"), "Bob's courier");
});
