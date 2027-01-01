// All sounds, voices and pieces of music one by one, played the same way as in the game: http://localhost:8080/client/sounds.html
import { HEROES } from '/shared/heroes.js';
import { Sound } from './audio.js';
import { el } from './dom.js';
import { bank } from './sound/bank.js';
import { LINES } from './sound/lines.js';

const sound = new Sound({
  settings: { volume: 0.5, music: 0.6, effects: 0.7, voices: 0.7, talk: true, announcer: true },
  renderer: { cam: { x: 0, y: 0 }, view: { x0: -1000, x1: 1000 } },
});
const page = document.querySelector('main');
let last = null;

const section = (title, note, buttons) => page.append(el('h2', {}, title, note ? el('small', {}, note) : null), el('div.list', {}, ...buttons));
const press = (label, act) => el('button', { onclick: (e) => { sound.unlock(); act(e.currentTarget); } }, label);
/** One recording at a time. */
const single = (label, get, o) => press(label, async () => {
  const rec = await get();
  last?.src.stop();
  last = rec && sound.start(rec, o);
});
/** Plays until the next click. start: called once more until it says true, because the music may still be loading */
const lasting = (label, start, stop) => {
  let on = false;
  return press(label, (b) => {
    on = !on;
    b.classList.toggle('on', on);
    const go = () => { if (on && !start()) setTimeout(go, 100); };
    if (on) go();
    else stop();
  });
};

const MUSIC = {
  'In the lobby': ['theme', { all: 1 }], Day: ['day', { base: 1, tune: 1 }], Night: ['night', { base: 1, tune: 1 }], Battle: ['battle', { drive: 0.75 }], 'Battle at its peak': ['battle', { drive: 0.75, power: 0.8 }],
};
const PLACES = { 'Forest of the Radiant': 'forest', 'Woods of the Dire': 'dusk', River: 'river', 'Night in the forest': 'night' };
const place = (name, v) => { const g = sound.places?.loops.get(name); if (g) g.gain.setTargetAtTime(v, sound.ctx.currentTime, 0.3); return !!g; };

section('Music', '', [
  ...Object.entries(MUSIC).map(([label, [name, mix]]) => lasting(label, () => { sound.music.set(name, mix, 1); return !!sound.music.pieces.get(name)?.on; }, () => sound.music.set(name, null, 1))),
  ...['victory', 'defeat'].map((name) => single(name[0].toUpperCase() + name.slice(1), async () => (await bank(`music/${name}`))?.clip('all'), { bus: 'music', wet: 0 })),
]);
section('Surroundings', '', Object.entries(PLACES).map(([label, name]) => lasting(label, () => place(name, 1), () => place(name, 0))));

const news = (await bank('voices/announcer'))?.list.clips ?? {};
section('The announcer', '', Object.keys(news).map((text) => single(text, () => sound.voice('announcer', text), { vol: 1.15, wet: 0.25, bus: 'voice' })));
for (const [id, lines] of Object.entries(LINES)) {
  section(HEROES[id].name, HEROES[id].title, [
    ...Object.values(lines).flat().map((text) => single(text, () => sound.voice(id, text), { wet: 0.1, bus: 'voice' })),
    single('(is hit)', () => sound.voice(id, '<huh>'), { wet: 0.1, bus: 'voice' }), single('(dies)', () => sound.voice(id, '<groan>'), { wet: 0.1, bus: 'voice' }),
  ]);
}

const GROUPS = { swing: 'Swings', wpn: 'Blows', mat: 'What is hit', shot: 'Missiles', line: 'Spells that fly straight ahead', cast: 'Spells being cast', item: 'Items', step: 'Footsteps', bird: 'Calls of the wild', creepdeath: 'Creeps and beasts die' };
const { sounds = {} } = (await bank('effects'))?.list ?? {};
const groups = {};
for (const [name, { n }] of Object.entries(sounds)) (groups[GROUPS[name.split(':')[0]] ?? 'Everything else'] ??= []).push([name, n]);
for (const [title, list] of Object.entries(groups)) section(title, '', list.map(([name, n]) => press(`${name.replace(/^\w+:/, '').replaceAll('_', ' ')}${n > 1 ? ` (${n})` : ''}`, () => sound.play(name))));
// Put together from other sounds while playing, so the bank does not list them.
section('Anka', '', [press('frost bullets', () => sound.shot('frostarrow')), press('Maxim burst', () => sound.volley())]);
