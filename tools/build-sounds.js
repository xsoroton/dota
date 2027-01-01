// Makes all sounds of the game and writes them to client/sound/*.bank. Only needed after a change in tools/sound/ or client/sound/lines.js.
//   node tools/build-sounds.js                             everything, on all processor cores
//   node tools/build-sounds.js effects voices/korgath      only the named banks: effects, places, music/<piece>, voices/<hero>
//   node tools/build-sounds.js --cast                      prints the lines to be spoken, for tools/sound/voices.py
// The recordings it works with are not part of the project. Get them once, see tools/sound/README.md.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, freemem } from 'node:os';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { CLICK, OVERLAP } from '../client/sound/bank.js';
import { LINES } from '../client/sound/lines.js';
import { CAST, script } from './sound/cast.js';
import { Clip, R } from './sound/dsp.js';
import { CALLS, EFFECTS } from './sound/effects.js';
import { HOME, used } from './sound/library.js';
import { PIECES, PLACES } from './sound/music.js';

const OUT = fileURLToPath(new URL('../client/sound/', import.meta.url));
const PYTHON = process.env.LANCIENTS_PYTHON ?? join(HOME, 'venv', 'bin', 'python');
const SOUNDS = { ...EFFECTS, ...CALLS };
/** MP3 settings: quality 0 (best) .. 9, samples per second. */
const EFFECT = { quality: 4, out: 44100 };
const MUSIC = { quality: 5, out: 44100 };
const VOICE = { quality: 3, out: 24000 };

/** What has to be made: { bank: { jobs: [[clip, kind, ...arguments]], format, ...what goes into the list of the bank } } */
function plan() {
  const banks = {
    effects: {
      jobs: [['hall', 'hall'], ...Object.entries(SOUNDS).flatMap(([name, r]) => Array.from({ length: r.n ?? 1 }, (_, i) => [`${name}.${i}`, 'effect', name, i]))],
      format: EFFECT,
      list: { sounds: Object.fromEntries(Object.entries(SOUNDS).map(([name, { n, wet, reach, gap }]) => [name, { n, wet, reach, gap }])) },
    },
    places: { jobs: Object.keys(PLACES).map((p) => [p, 'place', p]), format: MUSIC, list: { loops: Object.fromEntries(Object.entries(PLACES).map(([p, { dur }]) => [p, dur])) } },
  };
  for (const [name, p] of Object.entries(PIECES)) banks[`music/${name}`] = { jobs: [[null, 'music', name]], format: MUSIC, list: p.once ? {} : { loop: (p.beats * 60) / p.bpm } };
  for (const who of Object.keys(CAST)) {
    const lines = script(LINES).filter((l) => l.who === who);
    const cries = {};
    for (const { text } of lines.filter((l) => l.cry)) cries[text] = (cries[text] ?? 0) + 1;
    banks[`voices/${who}`] = { jobs: lines.map((l) => [l.key, 'voice', who, l.id]), format: VOICE, list: Object.keys(cries).length ? { cries } : {} };
  }
  return banks;
}

/** One job -> { clip: channels }. Runs in the workers. */
async function perform([clip, kind, name, arg]) {
  if (kind === 'music') return (await import('./sound/music.js')).perform(name).parts;
  if (kind === 'place') return (await import('./sound/music.js')).place(name).parts;
  if (kind === 'voice') return { [clip]: (await import('./sound/speech.js')).voice(name, arg) };
  const { effect, hall } = await import('./sound/effects.js');
  return { [clip]: kind === 'hall' ? hall() : effect(name, arg) };
}

/** A loop gets a little of its other end on both sides, see OVERLAP. */
const overlap = (channels) => channels.map(({ d }) => {
  const n = Math.round(OVERLAP * R);
  const o = new Float32Array(d.length + 2 * n);
  o.set(d, n);
  o.set(d.subarray(d.length - n), 0);
  o.set(d.subarray(0, n), n + d.length);
  return new Clip(o);
});

function click() {
  const c = Clip.empty(CLICK * 2.5);
  const at = Math.round(CLICK * R);
  [0.12, 0.55, 0.9, 0.55, 0.12].forEach((v, i) => { c.d[at - 2 + i] = v; });
  return [c];
}

/** client/sound/CREDITS.md: who recorded what is in the banks. */
function credits(packs) {
  const { opengameart, public_domain, github, soundfont } = JSON.parse(readFileSync(new URL('./sound/sources.json', import.meta.url), 'utf8'));
  const folder = (slug) => slug.toLowerCase().replace(/[^a-z0-9-]+/g, '_');
  const rows = Object.entries(opengameart).filter(([slug]) => packs.has(folder(slug)));
  const recordings = Object.entries(public_domain).filter(([name]) => packs.has(name));
  const lost = [...packs].filter((p) => p !== 'choir' && !github[p] && !public_domain[p] && !rows.some(([slug]) => folder(slug) === p));
  if (lost.length) throw new Error(`tools/sound/sources.json does not say where these come from: ${lost.join(' ')}`);
  writeFileSync(join(OUT, 'CREDITS.md'), `# Where the sounds come from

Written by \`tools/build-sounds.js\`. The files next to this one are mixed from the recordings of the people below, or spoken by a speech model.
Thank you all!

## Free for any use ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/))

Orchestra and percussion:

${Object.entries(github).filter(([k]) => packs.has(k)).map(([, { title, author, repo }]) => `- [${title}](https://github.com/${repo}) by ${author}`).join('\n')}

Weapons, spells, beasts, footsteps, birds, wind and water, all from [OpenGameArt](https://opengameart.org):

${rows.map(([slug, [title, author]]) => `- [${title}](https://opengameart.org/content/${slug}) by ${author}`).join('\n')}
${recordings.length ? `
## Public-domain recordings

${recordings.map(([, { title, author, url }]) => `- [${title}](${url}) by ${author}`).join('\n')}` : ''}

## Choir (MIT)

The singers come from the SoundFont [${soundfont.title}](${soundfont.url}), which asks for this notice:

> FluidR3 (original version) by Frank Wen, Copyright (c) 2000-02<br>
> Mono conversion (FluidR3Mono) by Michael Cowgill, Copyright (c) 2014-17<br>
> Adaptation for MuseScore_General.sf2 by S. Christian Collins, Copyright (c) 2018-20<br>
> Temple Blocks instrument provided by Ethan Winer, Copyright (c) 2002<br>
> Drumline Cymbals provided by Michael Schorsch, Copyright (c) 2016
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"),
> to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
> and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
> IN THE SOFTWARE.

## Voices

Anka’s dialogue and vocal reactions were generated with OpenAI Sound.

The other heroes and the announcer were made up from descriptions (\`tools/sound/cast.js\`) by the speech model
[Qwen3-TTS-12Hz-1.7B-VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) (Apache-2.0) and are not meant to sound like any real person.
`);
}

async function main(args) {
  if (args[0] === '--cast') {
    console.log(JSON.stringify(script(LINES).filter((l) => !args[1] || args.slice(1).includes(l.who)), null, 1));
    return;
  }
  const all = plan();
  const wanted = Object.entries(all).filter(([name]) => !args.length || args.some((a) => name === a || name.startsWith(`${a}/`)));
  if (!wanted.length) throw new Error(`There is no such bank. Known: ${Object.keys(all).join(' ')}`);
  // A voice that was recorded elsewhere cannot be made again here: without its takes the bank stays as it is.
  for (let i = wanted.length - 1; i >= 0; i--) {
    const takes = CAST[wanted[i][0].replace(/^voices\//, '')]?.takes;
    if (!takes || existsSync(join(HOME, 'voices', takes))) continue;
    console.log(`${wanted[i][0]}.bank is kept: its takes are not in ${join(HOME, 'voices', takes)}`);
    wanted.splice(i, 1);
  }
  mkdirSync(join(HOME, 'tmp'), { recursive: true });
  const tmp = mkdtempSync(join(HOME, 'tmp', 'build-'));
  const todo = wanted.flatMap(([bank, b]) => b.jobs.map((job) => ({ bank, job })));
  todo.sort((a, b) => /music|place/.test(b.job[1]) - /music|place/.test(a.job[1])); // the long ones first
  const files = [];
  const save = (bank, clip, channels, loops) => {
    const ch = loops ? overlap(channels) : channels;
    const n = ch[0].d.length;
    const o = new Float32Array(n * ch.length);
    let [peak, sum] = [0, 0];
    ch.forEach(({ d }, k) => { for (let i = 0; i < n; i++) { o[i * ch.length + k] = d[i]; peak = Math.max(peak, Math.abs(d[i])); sum += d[i] * d[i]; } });
    const name = String(files.length);
    writeFileSync(join(tmp, `${name}.f32`), Buffer.from(o.buffer));
    files.push({ bank, clip, seconds: n / R, peak, rms: Math.sqrt(sum / o.length), name, channels: ch.length, rate: R, ...all[bank].format });
  };
  const recordings = {}; // which ones a bank is made of, for the credits
  await new Promise((resolve, reject) => {
    let open = Math.max(1, Math.min(availableParallelism() - 4, 12, todo.length, Math.floor(freemem() / 8e8))); // each of them may need that much memory
    for (let k = open; k > 0; k--) {
      const w = new Worker(fileURLToPath(import.meta.url));
      let at = null;
      const next = () => {
        at = todo.shift();
        if (at) w.postMessage(at.job);
        else { w.terminate(); if (!--open) resolve(); }
      };
      w.on('message', ({ clips, error, names }) => {
        if (error) { reject(new Error(`${at.bank} ${at.job}: ${error}`)); return; }
        for (const n of names) (recordings[at.bank] ??= new Set()).add(n);
        for (const [clip, ch] of Object.entries(clips)) save(at.bank, clip, ch.map((d) => new Clip(d)), all[at.bank].list.loop || all[at.bank].list.loops);
        next();
      });
      w.on('error', reject);
      next();
    }
  });
  for (const [bank] of wanted) save(bank, null, click());
  writeFileSync(join(tmp, 'jobs.json'), JSON.stringify(files));
  execFileSync(PYTHON, ['-I', fileURLToPath(new URL('./sound/encode.py', import.meta.url)), tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
  for (const [bank, b] of wanted) {
    const chunks = [];
    let at = 0;
    const list = { rate: R, click: null, ...b.list, clips: {} };
    for (const f of files.filter((q) => q.bank === bank).sort((p, q) => (p.clip === null ? -1 : q.clip === null ? 1 : p.clip < q.clip ? -1 : 1))) {
      const mp3 = readFileSync(join(tmp, `${f.name}.mp3`));
      const entry = [at, mp3.length, Number(f.seconds.toFixed(4)), Number(f.peak.toFixed(3)), Number(f.rms.toFixed(4))];
      if (f.clip === null) list.click = entry.slice(0, 2);
      else list.clips[f.clip] = entry;
      chunks.push(mp3);
      at += mp3.length;
    }
    const head = Buffer.from(JSON.stringify(list));
    const front = Buffer.alloc(8);
    front.write('LANS', 0, 'latin1');
    front.writeUInt32LE(head.length, 4);
    const file = join(OUT, `${bank}.bank`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.concat([front, head, ...chunks]));
    console.log(`${bank}.bank`.padEnd(24), String(Object.keys(list.clips).length).padStart(4), 'clips', `${Math.round((at + head.length) / 1000)}`.padStart(6), 'kB');
  }
  rmSync(tmp, { recursive: true });
  const book = join(HOME, 'used.json');
  const known = existsSync(book) ? JSON.parse(readFileSync(book, 'utf8')) : {};
  for (const [bank, names] of Object.entries(recordings)) known[bank] = [...names].sort();
  writeFileSync(book, JSON.stringify(known, null, 1));
  credits(new Set(Object.values(known).flat().map((n) => n.split('/')[0])));
}

if (isMainThread) await main(process.argv.slice(2));
else parentPort.on('message', async (job) => {
  try {
    used.clear();
    const clips = Object.fromEntries(Object.entries(await perform(job)).map(([k, ch]) => [k, ch.map((c) => c.d)]));
    parentPort.postMessage({ clips, names: [...used] });
  } catch (e) {
    parentPort.postMessage({ error: e.stack });
  }
});
