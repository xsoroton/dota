// The music of LAN MOBA, written for this game and played by recorded instruments.
// A piece is a list of layers of the same length, so that the game can fade them in and out while they run in step.
import { Clip, R, loop, rnd, room, setup, space } from './dsp.js';
import {
  anvil, bass, bell, chime, choir, clap, cymbal, flute, frame, harp, horn, hz, lute, shaker, spiccato, strings, swell, taiko, tom,
} from './instruments.js';
import { channels } from './library.js';

const { sin, cos, PI, floor, max, min, tanh, abs, log2, round } = Math;

// --- the sheet ------------------------------------------------------------------------------------------------------------

/** Two channels that instruments are placed on. */
export class Stage {
  constructor(beats, bpm, tail = 5) {
    this.beat = 60 / bpm;
    this.dur = beats * this.beat;
    this.L = Clip.empty(this.dur + tail);
    this.Q = Clip.empty(this.dur + tail);
  }

  /** pan: -1 left .. 1 right; loose: seconds of human imprecision */
  put(clip, beat, { pan = 0, loose = 0.006 } = {}) {
    const s = max(0, floor((beat * this.beat + rnd(-loose, loose) + clip.start) * R));
    const [a, b] = [cos((pan + 1) * PI * 0.25) * 1.2, sin((pan + 1) * PI * 0.25) * 1.2];
    const { d } = clip;
    const n = min(d.length, this.L.d.length - s);
    for (let i = 0; i < n; i++) {
      this.L.d[s + i] += d[i] * a;
      this.Q.d[s + i] += d[i] * b;
    }
    return this;
  }

  /**
   * Play notes: 'd4:1.5 e4:.5 -:1 d4+f4+a4:2' (length in beats, - is a rest).
   * @param play instrument, @param o v: strength, pan, len: share of the length that is held, swing of strength
   */
  play(instrument, text, { from = 0, v = 0.7, pan = 0, len = 0.95, opt, loose, accent = 0.12, up = 1 } = {}) {
    let at = from;
    for (const w of text.trim().split(/\s+/)) {
      if (w === '|') continue;
      const [names, l] = w.split(':');
      const beats = Number(l ?? 1);
      if (names !== '-') {
        const strong = at % 4 < 0.01 ? 1 + accent : at % 1 < 0.01 ? 1 : 1 - accent;
        for (const q of names.split('+')) this.put(instrument(hz(q) * up, beats * this.beat * len, v * strong * rnd(0.93, 1.05), opt), at, { pan: pan + rnd(-0.06, 0.06), loose });
      }
      at += beats;
    }
    return this;
  }

  /** Drums: one letter per step; upper case is loud, . is a rest. */
  drums(map, rows, { from = 0, bars = 1, step = 0.25, v = 1, pan = 0 } = {}) {
    for (const row of rows) {
      const [k, pattern] = row.split(/\s+/, 2);
      const s = pattern.replace(/\|/g, '');
      for (let i = 0; i < (bars * 4) / step; i++) {
        const c = s[i % s.length];
        if (c === '.') continue;
        const loud = c === c.toUpperCase() ? 1 : 0.55;
        this.put(map[k](v * loud * rnd(0.88, 1.06)), from + i * step, { pan: pan + (k.charCodeAt(0) % 5 - 2) * 0.13 });
      }
    }
    return this;
  }

  /** Into the hall, and closed to a loop if wanted. */
  done({ time = 2.2, wet = 0.3, bright = 0.45, target = 0.1, loops = true, low = 0.3, high = 0.02 } = {}) {
    const hall = space({ time, bright, first: 18, spread: 0.07, soft: 0.03, seed: 7 });
    let ch = room(this.L, this.Q, hall, { wet });
    ch = loops ? loop(ch, this.dur) : ch.map((c) => c.cut(0, this.dur + 2.5).fade(0.002, 1.5));
    for (const c of ch) balance(c.hp(34), low, high);
    const k = target / max(1e-6, average(ch));
    for (const c of ch) for (let i = 0; i < c.d.length; i++) { const v = c.d[i] * k; c.d[i] = v > 0.75 || v < -0.75 ? Math.sign(v) * (0.75 + 0.24 * tanh((abs(v) - 0.75) / 0.24)) : v; }
    return ch;
  }
}

/** The last touch: not too much bass, and always a little air at the top. low, high: share of the energy below 200 Hz, above 4 kHz */
function balance(c, low, high) {
  const a = c.copy().lp(190, 0.7);
  const b = c.copy().hp(3200, 0.6);
  let [ea, eb, em] = [1e-9, 1e-9, 1e-9];
  for (let i = 0; i < c.d.length; i++) {
    ea += a.d[i] ** 2;
    eb += b.d[i] ** 2;
    em += (c.d[i] - a.d[i]) ** 2;
  }
  const ka = min(1, Math.sqrt((low * em) / ((1 - low) * ea))) - 1;
  const kb = min(3.2, max(1, Math.sqrt((high * (em + min(ea, em * low))) / eb))) - 1;
  for (let i = 0; i < c.d.length; i++) c.d[i] += a.d[i] * ka + b.d[i] * kb;
  return c;
}

/** Loudness over the whole piece, deep tones count less. */
function average(ch) {
  let [s, n] = [0, 0];
  for (const c of ch) { const q = c.copy().hp(90); for (const v of q.d) s += v * v; n += q.d.length; }
  return Math.sqrt(s / n);
}

/** Broken chords for harp or lute. */
const arp = (chord, order, len = 0.5) => order.map((i) => `${chord[i]}:${len}`).join(' ');

// --- the pieces -------------------------------------------------------------------------------------------------------------

/** Chords as [bass, tones low to high] */
const C = {
  dm: ['d2', ['d3', 'a3', 'd4', 'f4', 'a4']], bb: ['bb1', ['bb2', 'f3', 'bb3', 'd4', 'f4']], f: ['f2', ['f3', 'a3', 'c4', 'f4', 'a4']], c: ['c2', ['c3', 'g3', 'c4', 'e4', 'g4']],
  gm: ['g1', ['g2', 'd3', 'bb3', 'd4', 'g4']], a: ['a1', ['a2', 'e3', 'a3', 'c#4', 'e4']], asus: ['a1', ['a2', 'e3', 'a3', 'd4', 'e4']], eb: ['eb2', ['eb3', 'bb3', 'eb4', 'g4', 'bb4']], am: ['a1', ['a2', 'e3', 'a3', 'c4', 'e4']],
  fmaj: ['f2', ['f3', 'c4', 'e4', 'a4', 'c5']], g: ['g1', ['g2', 'd3', 'b3', 'd4', 'g4']], dm9: ['d2', ['d3', 'a3', 'e4', 'f4', 'a4']], bbmaj: ['bb1', ['bb2', 'f3', 'a3', 'd4', 'f4']], cadd: ['c2', ['c3', 'g3', 'd4', 'e4', 'g4']], d: ['d2', ['d3', 'a3', 'd4', 'f#4', 'a4']], e: ['e2', ['e3', 'b3', 'd4', 'g4', 'b4']],
};
const pad = (s, names, { inst = strings, v = 0.5, beats = 4, opt, low = true, from = 0, spread = 0.5, top = 5 } = {}) => {
  names.forEach((n, i) => {
    const [b, t] = C[n];
    if (low) s.put(inst(hz(b) * 2, beats * s.beat, v * 0.9, opt), from + i * beats, { pan: 0.25, loose: 0.02 });
    t.slice(1, top).forEach((q, j, l) => s.put(inst(hz(q), beats * s.beat, v * (1 - j * 0.09), opt), from + i * beats, { pan: ((j / Math.max(1, l.length - 1)) * 2 - 1) * spread, loose: 0.02 }));
  });
};

const KIT = { t: (v) => taiko(v), k: (v) => taiko(v, 48), T: (v) => taiko(v, 66, 0.36), b: (v) => taiko(v, 52, 0.5), m: (v) => tom(v), h: (v) => tom(v, 156), f: (v) => frame(v), r: (v) => clap(v), s: (v) => shaker(v), a: (v) => anvil(v) };

const THEME_A = 'd4:1.5 e4:.5 f4:1 a4:1 | bb4:2 a4:1 g4:1 | a4:1.5 f4:.5 c5:2 | g4:3 e4:1';
const THEME_B = 'd4:1.5 e4:.5 f4:1 a4:1 | d5:2 c5:1 bb4:1 | d5:1 c5:.5 bb4:.5 a4:1 g4:1 | a4:4';
const THEME_C = 'f4:1.5 g4:.5 a4:1 bb4:1 | c5:2 e5:2 | f5:1.5 e5:.5 d5:1 c5:1 | a4:3 f4:1 | g4:1.5 a4:.5 bb4:1 d5:1 | f5:2 e5:1 d5:1 | eb5:2 d5:1 bb4:1 | c#5:2 e5:2';

export const PIECES = {
  /** Behind the lobby: the main theme, first far away, then with everybody. */
  theme: { bpm: 84, beats: 64, target: 0.095, layers: { all: (s) => {
    const A = ['dm', 'bb', 'f', 'c', 'dm', 'bb', 'gm', 'a'];
    const B = ['bb', 'c', 'dm', 'f', 'gm', 'dm', 'eb', 'a'];
    pad(s, A, { v: 0.36, opt: { a: 0.5 } });
    pad(s, B, { from: 32, v: 0.46, opt: { a: 0.35, bright: 1.2 } });
    A.forEach((n, i) => s.play(harp, arp(C[n][1], [0, 1, 2, 3, 4, 3, 2, 1]), { from: i * 4, v: 0.8, pan: -0.45 }));
    B.forEach((n, i) => s.play(harp, arp(C[n][1], [0, 2, 1, 3, 2, 4, 3, 1]), { from: 32 + i * 4, v: 0.85, pan: -0.45 }));
    s.play(horn, `${THEME_A} ${THEME_B}`, { v: 0.62, pan: 0.2, opt: { a: 0.09 } });
    s.play(flute, `-:16 -:8 -:2 f5:1 e5:1 | e5:2 -:2`, { v: 0.4, pan: -0.2 });
    s.play(horn, THEME_C, { from: 32, v: 0.78, pan: 0.2 });
    s.play(horn, THEME_C, { from: 32, v: 0.5, pan: 0.45, up: 0.5 });
    s.play(strings, THEME_C, { from: 32, v: 0.55, pan: -0.35, up: 2, opt: { a: 0.12, bright: 1.3 } });
    pad(s, B, { from: 32, inst: choir, v: 0.42, low: false, opt: { vowel: 'a' } });
    s.drums(KIT, ['t D...........d...', 'f ....d.....d.d...'], { from: 0, bars: 8, v: 0.8 });
    s.drums(KIT, ['t D.....d.D.....d.', 'k D...............', 'm ....d.d.....d.dd', 's s.s.s.s.s.s.s.s.'], { from: 32, bars: 8, v: 1.1 });
    s.put(swell(2.4, 0.8), 28.6).put(cymbal(3, 0.5), 32).put(swell(1.6, 0.6), 61.7);
  } } },

  /** While nothing happens: thin and calm, so that one hears the forest. */
  day: { bpm: 76, beats: 64, target: 0.075, layers: {
    base: (s) => {
      const H = ['fmaj', 'g', 'am', 'fmaj', 'cadd', 'g', 'fmaj', 'fmaj', 'dm9', 'am', 'bbmaj', 'cadd', 'dm9', 'g', 'fmaj', 'cadd'];
      pad(s, H, { v: 0.2, opt: { a: 0.9, r: 0.9, bright: 0.9 } });
      H.forEach((n, i) => s.play(harp, arp(C[n][1], i % 2 ? [0, 2, 3, 4, 2, 3] : [0, 1, 3, 2, 4, 3], 0.5), { from: i * 4 + (i % 4 === 3 ? 0.5 : 0), v: 0.72, pan: -0.35 }));
    },
    tune: (s) => {
      s.play(flute, '-:4 -:2 c5:1 d5:1 | e5:3 d5:.5 c5:.5 | a4:4 | -:2 g4:1 a4:1 | b4:2.5 a4:.5 g4:1 | a4:4 | -:4', { v: 0.6, pan: 0.2 });
      s.play(flute, '-:2 d5:1 e5:1 | c5:2 b4:1 a4:1 | f4:3 g4:1 | e4:4 | -:2 f4:1 a4:1 | b4:2 d5:2 | c5:3 a4:1 | g4:4', { from: 32, v: 0.6, pan: 0.2 });
      s.play(lute, '-:4 a3:1 e4:1 b3:1 e4:1 -:8 c4:1 g4:1 d4:2 -:8 -:4 a3:1 e4:1 c4:2 -:8 d4:1 a4:1 f4:2 -:4 c4:1 e4:1 g4:2', { v: 0.8, pan: 0.5 });
    },
  } },

  night: { bpm: 66, beats: 48, target: 0.07, hall: { time: 3.2, wet: 0.42 }, layers: {
    base: (s) => {
      const H = ['dm9', 'bbmaj', 'gm', 'am', 'dm9', 'bbmaj', 'eb', 'asus', 'dm9', 'gm', 'bbmaj', 'am'];
      pad(s, H, { v: 0.4, opt: { a: 1.1, r: 1.1, bright: 0.45 }, top: 4 });
      pad(s, H, { inst: choir, v: 0.2, low: false, opt: { vowel: 'u', a: 1.2, r: 1.2 }, top: 4 });
      H.forEach((n, i) => { if (i % 2 === 0) s.play(chime, arp([...C[n][1], 'e5', 'f5'], [4, 6, 3], 1.5), { from: i * 4 + 1, v: 0.9, pan: -0.4, up: 2 }); });
    },
    tune: (s) => {
      s.play(flute, '-:6 a4:1 bb4:1 | a4:2 f4:1 e4:1 | d4:4 | -:6 e4:1 f4:1 | g4:2 f4:1 eb4:1 | d4:3 e4:1 | a3:4 -:12', { v: 0.5, pan: 0.25, up: 1 });
      s.play(strings, '-:32 d3:3 f3:1 | g3:4 | f3:2 d3:2 | c3:2 e3:2', { v: 0.42, pan: -0.25, opt: { a: 0.4, n: 2, bright: 0.8 } });
    },
  } },

  /** When it gets serious: drums and strings first, brass and voices when several heroes fight. */
  battle: { bpm: 138, beats: 64, target: 0.11, hall: { time: 1.6, wet: 0.24, low: 0.26, high: 0.035 }, layers: {
    drive: (s) => {
      const H = ['dm', 'dm', 'bb', 'c', 'dm', 'dm', 'gm', 'a', 'dm', 'f', 'bb', 'c', 'gm', 'bb', 'eb', 'a'];
      H.forEach((n, i) => {
        const [b, t] = C[n];
        const r = hz(b) * 2;
        [0, 0, 1, 0, 2, 0, 1, 0].forEach((q, k) => s.put(spiccato(q ? hz(t[q]) : r, 0.5 * s.beat, k % 4 ? 0.62 : 0.85), i * 4 + k * 0.5, { pan: k % 2 ? 0.35 : -0.35, loose: 0.004 }));
        [0, 3, 6].forEach((k) => s.put(bass(r * 0.5, 0.42 * s.beat * 2, 0.75), i * 4 + k * 0.5, { loose: 0.004 }));
        s.put(bass(r, 0.4 * s.beat, 0.5), i * 4 + 3.5, { loose: 0.004 });
      });
      s.drums(KIT, ['T D.....d.D..d....', 'm ....d.......d.d.', 's S.s.S.s.S.s.S.s.', 'r ....R.......R...'], { bars: 8, v: 0.85 });
      s.drums(KIT, ['T D..d..d.D..d..d.', 'b D.......D.......', 'm ....d..d....d.dd', 'h ..........d.....', 's S.s.S.s.S.s.S.s.', 'r ....R.......R..r'], { from: 32, bars: 8, v: 0.9 });
      s.drums(KIT, ['m ..............DD', 'h ............dd..'], { from: 28, bars: 1, v: 0.9 });
      s.drums(KIT, ['T D.D.D.DDD.DDDDDD'], { from: 60, bars: 1, v: 0.8 });
      s.put(cymbal(2.4, 0.45), 0).put(cymbal(2.4, 0.5), 32).put(swell(1.4, 0.6), 28.8);
    },
    power: (s) => {
      s.play(horn, 'd4:3 a3:1 | d4:2 e4:1 f4:1 | f4:3 d4:1 | e4:2 g4:2 | a4:3 f4:1 | d4:2 f4:2 | g4:2 bb4:1 g4:1 | a4:2 c#5:2', { v: 0.85, pan: 0.25, opt: { a: 0.045, bright: 1.25 } });
      s.play(horn, 'd3:4 | d3:4 | bb2:4 | c3:4 | d3:4 | d3:4 | g2:4 | a2:4 | d3:4 | f3:4 | bb2:4 | c3:4 | g2:4 | bb2:4 | eb3:4 | a2:4', { v: 0.8, pan: -0.2, opt: { a: 0.05, bright: 1.1 } });
      s.play(horn, 'd5:1.5 c5:.5 a4:2 | c5:1.5 a4:.5 f4:2 | bb4:1.5 a4:.5 bb4:1 d5:1 | c5:2 e5:2 | d5:1.5 bb4:.5 g4:2 | f4:1 g4:1 bb4:1 d5:1 | eb5:2 g5:1 eb5:1 | c#5:2 a4:2', { from: 32, v: 0.9, pan: 0.25, opt: { a: 0.045, bright: 1.3 } });
      const H = ['dm', 'dm', 'bb', 'c', 'dm', 'dm', 'gm', 'a', 'dm', 'f', 'bb', 'c', 'gm', 'bb', 'eb', 'a'];
      pad(s, H, { inst: choir, v: 0.6, low: false, opt: { vowel: 'a', a: 0.12, r: 0.35 } });
      s.drums(KIT, ['a D.......D.......', 'b D...D...D...D...'], { bars: 16, v: 0.6 });
      s.put(cymbal(2.6, 0.7), 0).put(cymbal(2.6, 0.6), 16).put(cymbal(2.6, 0.75), 32).put(cymbal(2.6, 0.6), 48).put(swell(1.6, 0.8), 60.3);
    },
  } },

  victory: { bpm: 96, beats: 26, target: 0.13, once: true, layers: { all: (s) => {
    s.play(horn, 'd4:.5 d4:.5 f#4:.5 a4:.5 d5:2 | c5:1 bb4:1 c5:2 | d5:1.5 e5:.5 f#5:2 | e5:1 c#5:1 d5:4', { v: 0.95, pan: 0.2, opt: { a: 0.04, bright: 1.3 } });
    s.play(horn, 'a3:.5 a3:.5 d4:.5 f#4:.5 a4:2 | g4:1 f4:1 g4:2 | a4:1.5 c5:.5 d5:2 | c5:1 a4:1 a4:4', { v: 0.75, pan: -0.2, opt: { a: 0.04 } });
    s.play(strings, '-:2 d5+f#5+a5:2 | c5+e5+g5:4 | d5+f#5+a5:4 | a4+c#5+e5:2 | d5+f#5+a5+d6:6', { v: 0.7, pan: -0.3, opt: { a: 0.12, bright: 1.3 } });
    s.play(bass, '-:2 d2:2 | bb1:2 c2:2 | d2:4 | a1:2 | d2:6', { v: 0.9 });
    s.play(choir, '-:2 d4+f#4+a4:2 | bb3+d4+f4:2 c4+e4+g4:2 | d4+f#4+a4:4 | a3+c#4+e4:2 | d4+f#4+a4+d5:7', { v: 0.75, opt: { vowel: 'a', a: 0.14 } });
    s.play(chime, '-:12 d5:.5 f#5:.5 a5:.5 d6:.5 f#6:2', { v: 0.8, pan: -0.4 });
    s.drums(KIT, ['T d.d.ddDDD.......'], { bars: 1, v: 0.9 });
    [2, 4, 6, 8, 12, 14].forEach((b) => s.put(taiko(1), b).put(cymbal(2.6, b === 14 || b === 2 ? 0.9 : 0.45), b));
    [12, 12.5, 13, 13.25, 13.5, 13.75].forEach((b, i) => s.put(taiko(0.5 + i * 0.08, 64), b));
  } } },

  defeat: { bpm: 60, beats: 16, target: 0.1, once: true, layers: { all: (s) => {
    s.play(strings, 'd4+f4+a4:3 c4+e4+a4:1 | bb3+d4+g4:4 | a3+d4+f4:2 a3+c#4+e4:2 | d3+a3+d4+f4:4', { v: 0.7, opt: { a: 0.45, bright: 0.7, r: 1 } });
    s.play(strings, 'a4:2 g4:1 f4:1 | d5:2 bb4:1 g4:1 | f4:2 e4:2 | d4:4', { v: 0.6, pan: -0.25, opt: { a: 0.3, n: 2 } });
    s.play(choir, 'd3+a3:4 | g3+bb3:4 | a3+f3:2 a3+e3:2 | d3+a3:4', { v: 0.6, opt: { vowel: 'o', a: 0.6, r: 1 } });
    s.play(horn, '-:8 -:2 a3:2 | d3:4', { v: 0.5, pan: 0.3, opt: { a: 0.2, bright: 0.6 } });
    s.play(bell, 'd3:4 d3:4 d3:4 d3:4', { v: 1 });
    [0, 4, 8, 12].forEach((b) => s.put(taiko(0.7, 44), b));
  } } },
};

// --- surroundings ------------------------------------------------------------------------------------------------------------

/** A stretch of a long recording that can go round and round: its end fades into what came before its beginning. */
function circle(name, from, dur, { over = 2, lo = 0, hi = 0 } = {}) {
  const n = round(dur * R);
  const x = floor(over * R);
  const at = floor(from * R);
  const all = channels(name);
  return [all[0], all[1] ?? all[0]].map(({ d }) => {
    const c = new Clip(d.slice(at - x, at + n)); // filters need a run-up
    if (lo) c.hp(lo, 0.6).hp(lo, 0.6);
    if (hi) c.lp(hi, 0.6);
    const o = c.d.slice(x);
    for (let i = 0; i < x; i++) {
      const w = i / x;
      o[n - x + i] = o[n - x + i] * cos(w * PI * 0.5) + c.d[i] * sin(w * PI * 0.5);
    }
    return new Clip(o);
  });
}

/** Lay stretches over each other: [[left, right], strength]. Short ones are repeated. */
function blend(dur, ...layers) {
  const out = [Clip.empty(dur), Clip.empty(dur)];
  for (const [pair, g] of layers) {
    const k = (0.1 * g) / max(1e-6, average(pair));
    out.forEach(({ d }, c) => { const s = pair[c].d; for (let i = 0; i < d.length; i++) d[i] += s[i % s.length] * k; });
  }
  return out;
}

const FIELD = 'field/australwaves_cc0_ambience_pack_';
/** What the four kinds of land sound like: recordings from real forests and rivers. target: loudness */
export const PLACES = {
  /** Morning: birds all around, a little wind in the trees. */
  forest: { dur: 36, target: 0.05, make: (d) => blend(d, [circle('park-ambiences/park_ambience_birds', 150, d, { lo: 700 }), 1], [circle(`${FIELD}08_autumn_forest_morasko`, 62, d, { lo: 140, hi: 5000 }), 0.55]) },
  river: { dur: 30, target: 0.06, make: (d) => blend(d, [circle(`${FIELD}02_river_high_flow`, 120, d, { lo: 90 }), 1], [circle('park-ambiences/park_ambience_river', 60, d, { lo: 600 }), 0.6]) },
  /** Crickets by the water; the wind has gone to sleep. */
  night: { dur: 34, target: 0.035, make: (d) => {
    const crickets = circle(`${FIELD}09_night_river_crickets_frogs`, 62, d, { lo: 150 });
    for (const c of crickets) c.tone(4600, 0.8, -0.6);
    return blend(d, [crickets, 1], [circle(`${FIELD}03_coastal_rain_forest_night`, 190, d, { lo: 90, hi: 1800 }), 0.5]);
  } },
  /** The burnt land of the Dire: a hollow wind, and something far away that hums. */
  dusk: { dur: 34, target: 0.05, make: (d) => blend(d, [circle('wind1/wind1', 12, d, { lo: 110 }), 1], [circle('4-atmospheric-ghostly-loops/atmosmoody__atmoseerie01.mp3', 2.1, d / 2, { lo: 80 }), 0.6], [circle('4-atmospheric-ghostly-loops/atmosmoody__atmoseerie03.mp3', 2.1, d / 2, { lo: 90, hi: 2400 }), 0.45]) },
};

/** One piece: { layer: [left, right], ... } and how long one round takes */
export function perform(name) {
  const p = PIECES[name];
  const parts = {};
  Object.entries(p.layers).forEach(([k, write], i) => {
    setup(name.length * 971 + i * 31 + name.charCodeAt(0));
    const s = new Stage(p.beats, p.bpm);
    write(s);
    parts[k] = s.done({ target: p.target * (k === 'tune' ? 0.8 : k === 'power' ? 1.05 : 1), loops: !p.once, ...p.hall });
    if (p.once) { // it is over when the last echo is
      const end = Math.max(...parts[k].map(({ d }) => d.findLastIndex((v) => Math.abs(v) > 0.002))) / R;
      parts[k].forEach((c) => c.cut(0, end).fade(0, 0.6));
    }
  });
  return { parts, loop: p.once ? 0 : (p.beats * 60) / p.bpm };
}

export function place(name) {
  setup(name.length * 577 + name.charCodeAt(1));
  const { make, dur, target } = PLACES[name];
  const ch = make(dur);
  const k = target / max(1e-6, average(ch));
  return { parts: { [name]: ch.map((c) => c.gain(k)) }, loop: dur };
}
