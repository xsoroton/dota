// From a recorded take to a line in the game: cut to length, a little room around it, and as loud as all others.
// The takes are made and chosen by tools/sound/voices.py. Nothing else is done to them, on purpose: lowering, doubling, distorting and
// masking the voices of the monsters was tried, and all of it made them sound like machines again. How deep or shrill somebody
// speaks is up to the directions in cast.js.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CAST } from './cast.js';
import { Clip, R, hash, level, setup, space, tame } from './dsp.js';
import { HOME, read } from './library.js';

const RATE = 24000; // samples per second of the speech model
/** Where somebody speaks. */
const ROOMS = {
  near: { time: 0.35, bright: 0.5, first: 9, spread: 0.02, soft: 0.004 }, // a wall close by
  cave: { time: 1.1, bright: 0.25, first: 16, spread: 0.06, soft: 0.015 },
  church: { time: 1.8, bright: 0.45, first: 18, spread: 0.08, soft: 0.03 },
  arena: { time: 2.2, bright: 0.4, first: 20, spread: 0.12, soft: 0.04 },
};
const built = new Map();
const place = (name) => { if (!built.has(name)) built.set(name, space({ ...ROOMS[name], seed: 11 })); return built.get(name); };

/** One line or cry of a hero, or an announcement, on one channel. */
export function voice(who, id) {
  const file = join(HOME, 'voices', CAST[who].takes ?? who, `${id}.wav`);
  if (!existsSync(file)) throw new Error(`${who} has not recorded ${id} yet, see tools/sound/README.md`);
  const [room, wet] = CAST[who].room ?? ['near', 0.1];
  setup(hash(`${who}/${id}`));
  const v = new Clip(read(file)[0]).trim(0.008, 0.03).speed(RATE / R).hp(60, 0.7).norm(0.8).press(0.22, 2, { attack: 0.006, release: 0.12 }).in(place(room), wet);
  v.trim(0.012, 0.01).fade(0.003, 0.04);
  const most = id.startsWith('huh') ? 0.9 : id.startsWith('groan') ? 2.4 : Infinity; // the battle goes on while somebody dies
  if (v.d.length > most * R) v.cut(0, most).fade(0, most * 0.45);
  return level([tame(v, 0.6)], 0.34 * 0.75);
}
