// Brings figures to life. All movement is computed: walking from the distance covered, attacks and spells from the
// timing the server sends, cloth and hair from speed and wind. The poses are in stances.js.
import { Pose, Skeleton, Solver } from './rig.js';
import { GESTURE, GESTURE_OF, GESTURES, STANCES, TWO_HEADS } from './stances.js';
import { GUNNER_CONE, GUNNER_PULSES, GUNNER_SWEEP } from '../gunner-burst.js';

const { sin, cos, max, min, abs, exp, acos, PI } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const quick = (t) => 1 - (1 - t) ** 3; // fast at first
const heavy = (t) => t * t; // fast at the end

// --- blows: backswing, the moment it lands, follow-through ----------------------------------------------------------

const FROM = 0.6; // share of the wind-up that is backswing; the rest is the blow itself, which lands when the damage is done
const STOP = 0.07; // for this share of the recovery nothing moves: that is what makes a blow feel like one
const PAST = 0.27; // here the follow-through ends

/** How much later than the hips a part of the body sets off (as a share of the blow). Weapons come last and fastest. */
const LATE = { spine: 0.05, chest: 0.1, neck: 0.1, head: 0.08, arm: 0.17, fore: 0.27, hand: 0.32, weapon: 0.34 };
const LATEST = 0.34;
const lateness = new Map();
const lateOf = (bone) => {
  let v = lateness.get(bone);
  if (v === undefined) lateness.set(bone, (v = LATE[bone.replace(/[LR]$/, '')] ?? 0));
  return v;
};
/** Towards a pose one part after the other, like a whip. */
const whip = (p, key, k, ease) => { if (k > 0) p.toward(key, (bone) => ease(clamp((k - lateOf(bone)) / (1 - LATEST)))); };

/** What comes after `b` if the movement from `a` to `b` goes on. */
const beyond = (a, b, k) => Object.fromEntries(Object.entries(b).map(([bone, v]) => [bone, [0, 1, 2].map((i) => (v[i] ?? 0) + clamp(((v[i] ?? 0) - (a[bone]?.[i] ?? 0)) * k, -26, 26))]));
/** Every pose names all the bones of the ones before it, so that none is left hanging. */
const complete = ([wind, hit, past]) => { const h = { ...wind, ...hit }; return [wind, h, { ...h, ...(past ?? beyond(wind, h, 0.24)) }]; };
for (const st of Object.values(STANCES)) st.blows = st.blows.map(complete);
for (const g of Object.values(GESTURES)) { g.go = { ...g.wind, ...g.go }; g.past = beyond(g.wind, g.go, 0.1); }

function blow(p, [wind, hit, past], phase, k, snap) {
  if (phase === 'wind') {
    if (snap) return p.toward(wind, smooth(clamp(k / FROM)));
    whip(p, wind, clamp(k / FROM), smooth);
    return whip(p, hit, clamp((k - FROM) / (1 - FROM)), heavy);
  }
  if (snap === 'hold') { // the kick dies down, the weapon stays on the target, and only then comes down
    const on = 1 - smooth(clamp((k - 0.65) / 0.35));
    p.toward(wind, on);
    return p.toward(hit, k < 0.08 ? quick(k / 0.08) : (1 - smooth(clamp((k - 0.08) / 0.37))) * on);
  }
  if (snap) {
    p.toward(wind, k < 0.12 ? 1 : 0);
    return p.toward(hit, k < 0.12 ? quick(k / 0.12) : 1 - smooth((k - 0.12) / 0.88));
  }
  if (k >= PAST) return p.toward(past, 1 - smooth((k - PAST) / (1 - PAST)));
  p.toward(hit, 1);
  return p.toward(past, quick(clamp((k - STOP) / (PAST - STOP))));
}

/** Whatever the body does, the eyes stay on the target, and that is straight ahead. */
function gaze(p, w) {
  const at = (axis) => ['hips', 'spine', 'chest', 'neck'].reduce((v, b) => v + (p.a[p.sk.index[b] * 3 + axis] || 0), 0);
  p.toward({ head: [clamp(at(0) * -0.9, -52, 34), clamp(-at(1), -76, 76), at(2) * -0.6] }, w);
}

/** How far a figure is into its backswing and into its blow, both 0..1. */
function effort(phase, k) {
  if (phase !== 'wind') return [0, k < PAST ? 1 : 1 - smooth((k - PAST) / (1 - PAST))];
  const f = heavy(clamp((k - FROM) / (1 - FROM)));
  return [smooth(clamp(k / FROM)) * (1 - f), f];
}

/** Weight on the back foot, then a step into the blow. The foot in front changes with the side the blow comes from. */
function footwork(p, [back, into], lead, size) {
  const rear = lead === 'L' ? 'R' : 'L';
  p.add(`leg${lead}`, (-9 * back - 33 * into) * size);
  p.add(`shin${lead}`, (16 * back + 30 * into) * size);
  p.add(`leg${rear}`, (11 * back + 29 * into) * size);
  p.add(`shin${rear}`, (20 * back + 6 * into) * size);
  p.add(`foot${rear}`, (-6 * back + 20 * into) * size);
  p.shift('hips', 0, (-3 * back - 5.5 * into) * size, (-6 * back + 11 * into) * size);
}

/** Knees bent, so that the hips come down by d. */
function crouch(p, d) {
  const i = p.sk.index;
  const leg = p.sk.bind[i.hips][1] - p.sk.bind[i.footL][1];
  const a = (acos(clamp(1 - d / leg, 0.2)) * 180) / PI;
  p.both('leg', -a);
  p.both('shin', a * 2);
  p.both('foot', -a);
  p.shift('hips', 0, -d, 0);
}

// --- spells -----------------------------------------------------------------------------------------------------------

const RISE = 0.64; // share of the cast point in which he gathers himself, unless the spell is a quick one
const HOLD = 0.2; // seconds a gesture stays after the spell has gone off, and how long it takes to go away
const FADE = 0.32;
/** How long a gesture goes on after the spell, in seconds. */
export const AFTER = HOLD + FADE;

/** Movement on top of a gesture. c: see Figure.update, w: how much of the gesture there is, f: how much of `go` */
const LIVE = {
  tremble: (p, c, t, w, f) => { const q = sin(t * 47) * 1.7 * w * f; p.add('chest', 0, q); p.add('head', q * 0.6, q); p.both('arm', 0, 0, q); },
  weave: (p, c, t, w) => {
    p.add('armL', sin(t * 5) * 10 * w, 0, cos(t * 5) * 16 * w);
    p.add('armR', cos(t * 5) * 10 * w, 0, sin(t * 5) * -16 * w);
    p.add('chest', 0, sin(t * 2.4) * 8 * w);
    p.shift('root', 0, w * (9 + sin(t * 2.6) * 4), 0);
  },
  bite: (p, c, t, w, f) => {
    const b = sin(t * 14) * w * f;
    p.add('chest', 0, b * 5);
    p.add('head', b * 16);
    p.add('jaw', (18 - b * 18) * f);
    p.add('foreL', b * 8);
    p.add('foreR', -b * 8);
  },
  jig: (p, c, t, w, f) => {
    const q = sin(t * 8.4);
    for (const [s, k] of [['L', max(0, q)], ['R', max(0, -q)]]) {
      p.add(`leg${s}`, -46 * k * w * f);
      p.add(`shin${s}`, 60 * k * w * f);
    }
    p.shift('hips', q * 3 * w * f, abs(q) * 5 * w * f, 0);
    p.add('chest', 0, q * 9 * w * f, q * 7 * w * f);
    p.add('head', 0, 0, -q * 12 * w * f);
    p.add('armL', 0, 0, q * 16 * w * f);
    p.add('armR', 0, 0, q * 16 * w * f);
    p.add('jaw', abs(q) * 8 * w * f);
  },
  cackle: (p, c, t, w, f) => {
    const q = sin(t * 26) * w * f;
    p.add('chest', q * 4);
    p.add('head', -q * 6);
    p.add('jaw', (16 + q * 12) * w * f);
    p.shift('hips', 0, abs(q) * 2.2, 0);
  },
  /** His behind shakes with the effort. */
  wiggle: (p, c, t, w, f) => {
    const q = sin(t * 38) * w * f;
    p.add('hips', 0, q * 7, q * 3);
    p.add('spine', 0, -q * 5, -q * 2);
    p.shift('hips', q * 1.4, 0, 0);
  },
  /** Off the ground while he gathers himself, down again just as the blow lands. */
  leap: (p, c, t, w) => {
    const k = clamp(c.k);
    const air = sin(PI * k ** 1.15);
    p.shift('root', 0, 70 * air * p.legs, 44 * smooth(k) * w * p.legs);
    p.add('root', 16 * air * p.legs);
  },
  around: (p, c) => {
    const rise = c.rise ?? RISE;
    const u = c.k < 1 ? clamp((c.k - rise) / (1 - rise)) * 0.3 : 0.3 + clamp((c.after ?? 0) / 0.28) * 0.7;
    p.add('root', 0, -36 * smooth(clamp(c.k / rise)) + 396 * smooth(u));
  },
};

/** Gather, let go, stand there for a moment, back to normal. Returns how firmly both hands hold the weapon. */
function perform(st, p, c, t, still, model) {
  const name = GESTURE_OF[model.id]?.[c.id] ?? GESTURE[c.id] ?? 'use';
  const after = c.after ?? 0;
  if (name === 'burst') {
    // Plant both feet, sweep the shoulders across the cone and let each shot kick the barrel up.
    const [ready, kick] = st.blows[0];
    const weight = smooth(clamp(c.k)) * (1 - smooth(clamp((after - GUNNER_SWEEP) / (AFTER - GUNNER_SWEEP))));
    const turn = GUNNER_CONE * (0.5 - clamp(after / GUNNER_SWEEP)) * weight;
    const beat = after * (GUNNER_PULSES - 1) / GUNNER_SWEEP;
    const recoil = beat < GUNNER_PULSES ? sin(PI * (beat % 1)) ** 2 : 0;
    p.legs = still;
    p.toward(ready, weight);
    p.toward(kick, 0.24 * recoil * weight);
    p.add('spine', 0, turn * 0.6);
    p.add('chest', 0, turn * 0.4);
    p.shift('hips', 0, -4 * weight * still, -2 * recoil * weight);
    p.legs = 1;
    return 1;
  }
  if (name === 'strike' || name === 'aim') {
    const phase = after > 0 && !c.hold ? 'swing' : 'wind';
    const k = phase === 'wind' ? c.k : clamp(after / AFTER);
    const set = st.blows[0];
    blow(p, set, phase, k, name === 'aim' && st.snap);
    const size = effort(phase, k);
    if (!st.snap) footwork(p, size, 'L', (st.step ?? 1) * still);
    gaze(p, max(...size));
    return 1;
  }
  const g = GESTURES[name];
  if (g.shot) return marksman(p, g, c, after, still);
  const all = g.small ? 0.8 : 1;
  p.legs = still; // legs that run have something else to do
  let w = all;
  let f = 1;
  if (c.k < 1) {
    const rise = c.rise ?? g.rise ?? RISE;
    const ease = g.soft ? smooth : heavy;
    f = ease(clamp((c.k - rise) / (1 - rise)));
    w = smooth(clamp(c.k / rise));
    whip(p, g.wind, clamp(c.k / rise) * all, smooth);
    whip(p, g.go, clamp((c.k - rise) / (1 - rise)) * all, ease);
  } else {
    if (!c.hold) w = all * (1 - smooth(clamp((after - HOLD) / FADE)));
    p.toward(g.go, w);
    if (after < HOLD) p.toward(g.past, sin((after / HOLD) * PI) * w); // a little too far, and back
  }
  p.shift('hips', 0, ((g.up ?? 0) * w * (1 - f) + (g.down ? -g.down : (g.up ?? 0) * 0.6) * w * f) * still, 0);
  LIVE[g.live]?.(p, c, t, w, f);
  p.legs = 1;
  return g.both ? 1 : 0;
}

/** One long aim and one shot: the weapon comes up early and stays dead still, the kick comes when the spell goes off. */
function marksman(p, g, c, after, still) {
  const up = c.k < 1 ? smooth(clamp(c.k / 0.3)) : 1 - smooth(clamp((after - HOLD) / FADE));
  const kick = c.k < 1 ? 0 : after < 0.07 ? after / 0.07 : 1 - smooth(clamp((after - 0.07) / 0.4));
  p.legs = still;
  p.toward(g.wind, up);
  p.toward(g.go, kick * up);
  p.shift('hips', 0, -g.down * up * still, -5 * kick * up);
  p.legs = 1;
  return 1;
}

// --- what somebody does who stands around with nothing to do ------------------------------------------------------------

const ease = (t, from, to) => smooth(clamp((t - from) / (to - from)));
/** 0 before `a`, up to 1 at `b`, stays until `c`, gone at `d`. */
const span = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d));

/** Show or hide a part of a figure that is only there now and then. */
const show = (p, bone, on) => {
  const i = p.sk.index[bone];
  if (i !== undefined) p.s[i] = on ? 1 : 0.001;
};

/** A drunk on his feet: the body rolls from side to side, the head lags behind, and every few seconds a hiccup. */
function reel(p, t, a, still, m) {
  const sway = sin(t * 1.15) * still;
  p.shift('hips', sway * 2.6, 0, sin(t * 0.63) * 1.2 * still);
  // the legs lean against the hips, so that the feet stay where they are
  for (const s of ['L', 'R']) {
    p.add(`leg${s}`, 0, 0, -sway * 3);
    p.add(`foot${s}`, 0, 0, sway * 3);
  }
  p.add('spine', sin(t * 0.63) * 4 * still, 0, sway * 4 + sin(a * 0.5) * 9 * m);
  p.add('chest', 0, sin(t * 0.8) * 6 * still + sin(a * 0.5) * 10 * m, sway * 3);
  p.add('head', sin(t * 0.9 + 1) * 6, sin(t * 0.47) * 10 * still, -sin(t * 1.15 - 0.9) * 11 * still - sin(a * 0.5) * 9 * m);
  const beat = t % 3.7;
  const hic = beat < 0.28 ? sin((beat / 0.28) * PI) : 0;
  p.add('chest', -9 * hic);
  p.add('head', -13 * hic);
  p.both('arm', 0, 0, 7 * hic);
  p.shift('hips', 0, 2.2 * hic, 0);
}

/** Sunflower seeds: how long after the shell leaves his lips it lands. */
const SPIT = 0.55;

/** Poses on top of the stance, round and round. w: how still he stands. Returns how far the left hand lets go of the weapon, if it does. */
const FIDGETS = {
  /** A look around through the scope, later a hand to the beret and a nod. */
  marksman(p, t, w, st) {
    const q = t % 12;
    const look = span(q, 2, 2.7, 5.6, 6.3) * w;
    const scan = sin((q - 2.7) * 1.9) * 26 * look;
    p.toward(st.blows[0][0], (bone) => (/^(leg|shin)/.test(bone) ? 0 : look));
    p.add('spine', 0, scan * 0.4);
    p.add('chest', 0, scan * 0.6);
    const hand = span(q, 8, 8.5, 9.7, 10.2) * w;
    p.toward({ armL: [-120, -20, 0], foreL: [-88, 2, 0], head: [6, 8, 6], chest: [0, -12, 0] }, hand);
    const tug = sin((q - 8.5) * 11) * span(q, 8.5, 8.7, 9.3, 9.6) * w;
    p.add('handL', 0, 0, tug * 16);
    p.add('head', 9 * span(q, 10.2, 10.45, 10.45, 10.8) * w);
    return hand;
  },
  /**
   * The left axe goes into the belt, the bottle comes out of the pocket, a long pull at it, the sleeve across the mouth, and everything back
   * where it was. The hand is led to the places the model names, so it arrives there however he sways.
   */
  drinker(p, t, w, st, fig) {
    const q = (t + 9) % 14; // the first drink a good while after he appears
    const { info } = fig.model;
    if (!info.sip || w < 0.5) return 0;
    const to = (bone, point, k) => { if (k > 0.001) p.reach.push({ side: 'L', bone, rel: fig.sk.relative(bone, point), k: k * w }); };
    to('hips', info.belt, span(q, 0.4, 1, 1.4, 1.9));
    to('hips', info.pocket, span(q, 1.4, 1.9, 2.3, 3.1) + span(q, 6.6, 7.3, 7.7, 8.3));
    to('head', info.sip, span(q, 2.3, 3.1, 5.5, 6.1));
    to('hips', info.belt, span(q, 7.7, 8.3, 8.6, 9.3));
    show(p, 'weaponL', q < 1.1 || q >= 8.5);
    show(p, 'spare', q >= 1.1 && q < 8.5);
    show(p, 'pint', q < 2 || q >= 7.5);
    show(p, 'flask', (q >= 2 && q < 3) || (q >= 5.6 && q < 7.5));
    show(p, 'swig', q >= 3 && q < 5.6);
    // head back, and one swallow after the other
    const pull = span(q, 2.9, 3.5, 5.3, 5.8) * w;
    const gulp = sin((q - 3) * 9) * pull;
    p.add('head', -26 * pull + gulp * 4);
    p.add('chest', -12 * pull + gulp * 1.5);
    p.add('spine', -6 * pull);
    p.add('armR', 0, 0, -10 * pull);
    // the sleeve across the mouth, then he shakes himself
    const wipe = span(q, 9.3, 9.7, 10.1, 10.5) * w;
    p.toward({ armL: [-92, 0, -18], foreL: [-118, 0, 0], head: [10, -22 + (q - 9.7) * 70, 0] }, wipe);
    const brr = span(q, 10.5, 10.6, 11, 11.3) * w;
    p.add('head', 0, sin(q * 34) * 17 * brr, sin(q * 29) * 7 * brr);
    p.add('chest', 0, sin(q * 34 - 1) * 5 * brr);
    return 0;
  },
  /**
   * Only while he sits: the finka goes into the ground, a pinch of seeds out of the paper cone, one seed after the other between the
   * teeth and the shell spat out, the finka back into the hand, and a long pull at the beer to wash it all down.
   */
  seeds(p, t, w, st, fig) {
    const { info } = fig.model;
    const k = smooth(clamp((fig.sat - 0.9) * 10)) * w;
    if (!info.bite || k <= 0) return 0;
    const q = (t + 11) % 14; // he has sat a little while before he starts
    const to = (side, bone, point, much) => { if (much > 0.001) p.reach.push({ side, bone, rel: fig.sk.relative(bone, point), k: much * k }); };
    to('R', 'root', info.stick, span(q, 0.3, 0.9, 1.1, 1.6) + span(q, 5.9, 6.5, 6.7, 7.3));
    to('R', 'root', info.cone, span(q, 1.1, 1.7, 2, 2.6));
    to('R', 'head', info.bite, span(q, 2, 2.6, 5.4, 5.9));
    show(p, 'weaponR', q < 0.95 || q >= 6.6);
    show(p, 'stuck', q >= 0.95 && q < 6.6);
    show(p, 'pinch', q >= 1.85 && q < 5.4);
    // three seeds: the hand comes to the teeth and draws back a little, a jerk of the head, and the shell flies
    [2.6, 3.5, 4.4].forEach((at, i) => {
      const crack = span(q, at, at + 0.1, at + 0.16, at + 0.3) * k;
      p.add('head', 9 * crack, 0, (i - 1) * 5 * crack);
      p.add('foreR', 12 * span(q, at + 0.2, at + 0.4, at + 0.6, at + 0.8) * k);
      const fly = (q - at - 0.3) / SPIT;
      if (fly <= 0 || fly >= 1 || k < 0.5) return;
      const bone = `husk${i + 1}`;
      show(p, bone, true);
      p.shift(bone, (i - 1) * 12 * fly, 22 * fly - 72 * fly * fly, 34 * fly);
      p.add(bone, fly * 500, fly * 300, 0);
    });
    // the beer: head back, three swallows
    const lift = span(q, 7.8, 8.6, 10.4, 11.2);
    to('L', 'head', info.sip, lift);
    p.toward(st.sit.drink, lift * k);
    const gulp = sin((q - 8.6) * 9) * span(q, 8.6, 8.9, 10.2, 10.4) * k;
    p.add('head', -22 * lift * k + gulp * 4);
    p.add('chest', -9 * lift * k + gulp * 1.5);
    // and the eyes go up the street and down it
    const look = span(q, 11.6, 12.2, 13.2, 13.9) * k;
    p.add('head', 6 * look, sin((q - 11.6) * 2.7) * 34 * look, 0);
    return 0;
  },
  /** The bomb goes up, turns over and comes back; later the detonator is waved about and he laughs at what he could do with it. */
  sapper(p, t, w) {
    const q = t % 9;
    const reach = span(q, 1.5, 1.9, 3.1, 3.5) * w;
    p.toward({ armR: [-24, 0, -34], foreR: [-68, 0, 0] }, reach);
    const dip = span(q, 1.8, 2.05, 2.05, 2.2) * w;
    const flick = span(q, 2.1, 2.28, 2.4, 2.7) * w;
    p.add('foreR', 16 * dip - 30 * flick);
    p.add('armR', 6 * dip - 14 * flick);
    const air = clamp((q - 2.2) / 0.85);
    if (air > 0 && air < 1) {
      const up = 4 * air * (1 - air) * 34 * w;
      // the hand is turned by everything it hangs on, so "up" has to be turned back
      const i = p.sk.index;
      const a = ['hips', 'spine', 'chest', 'armR', 'foreR', 'handR'].reduce((v, b) => v + p.a[i[b] * 3], 0) * (PI / 180);
      p.shift('arrow', 0, up * cos(a), -up * sin(a));
      p.add('arrow', air * 360);
      p.add('head', -18 * sin(air * PI) * w, -20 * sin(air * PI) * w);
    }
    const show = span(q, 5, 5.6, 7.4, 8) * w;
    p.toward({ armL: [-128, 0, 36], foreL: [-62, 0, 0], handL: [-14, 0, 0], chest: [-10, 8, 0], head: [-14, -14, 0] }, show);
    const press = span(q, 5.9, 6, 6.1, 6.2) + span(q, 6.35, 6.45, 6.55, 6.65);
    p.add('handL', -26 * press * w);
    const laugh = span(q, 6.6, 6.8, 7.3, 7.7) * w;
    const shake = sin(q * 24) * laugh;
    p.add('head', -10 * laugh + shake * 6);
    p.add('chest', -6 * laugh + shake * 4);
    p.add('jaw', (14 + shake * 10) * laugh);
    p.shift('hips', 0, abs(shake) * 2, 0);
  },
};

// --- cloth, hair, tails: chains of bones that lag behind -----------------------------------------------------------

/** back: angle at rest, run: added at full speed, wave: flutter. One number per bone. */
const CHAINS = {
  ribbon: { n: 2, back: [0, 0], run: [14, 8], wave: 10 },
  belt: { n: 2, back: [0, 0], run: [6, 3], wave: 5 },
  cape: { n: 4, back: [3, 2, 2, 2], run: [34, 12, 8, 6], wave: 4 },
  tail: { n: 5, back: [0, 0, 0, 0, 0], run: [26, 12, 8, 6, 4], wave: 5 },
  hair: { n: 4, back: [0, 0, 0, 0], run: [22, 14, 10, 8], wave: 4 },
  flap: { n: 3, back: [0, 0, 0], run: [-14, -4, 0], wave: 3, front: 1 },
  wingL: { n: 3, back: [0, 0, 0], run: [0, 0, 0], wave: 3 },
  wingR: { n: 3, back: [0, 0, 0], run: [0, 0, 0], wave: 3 },
  earL: { n: 3, back: [0, 0, 0], run: [-34, -16, -10], wave: 3 },
  earR: { n: 3, back: [0, 0, 0], run: [-34, -16, -10], wave: 3 },
};

/** Longer than the pause between two blows, or somebody who fights would bob up and down. */
const SIT_AFTER = 1.6;

const skeletons = new Map();
const skeletonOf = (model) => {
  let s = skeletons.get(model.id);
  if (!s) skeletons.set(model.id, (s = new Skeleton(model.bones)));
  return s;
};

export class Figure {
  constructor(model) {
    const { info } = model;
    this.model = model;
    this.sk = skeletonOf(model);
    this.pose = new Pose(this.sk);
    this.solver = new Solver(this.sk);
    this.stance = STANCES[info.stance] ?? STANCES.onehand;
    this.swayX = 0; // how strongly cloth is blown back, follows speed with a delay
    this.swayY = 0;
    this.chains = info.rig === 'serpent' ? [] : Object.entries(CHAINS).filter(([k]) => this.sk.index[`${k}1`] !== undefined);
    this.gripAt = info.grip ? this.sk.relative('weaponR', info.grip) : null;
    this.tipAt = info.tip ? this.sk.relative(info.tipBone ?? 'weaponR', info.tip) : null;
    this.mouths = info.mouths?.map(([bone, at]) => ({ bone, rel: this.sk.relative(bone, at) })); // two heads take turns
    this.blow = 0;
    this.idle = 0; // seconds with nothing to do, and how far down somebody has sat who sits then (0..1)
    this.sat = 0;
    this.solid = /^(weapon|hand)/.test(info.tipBone ?? 'weaponR') && this.tipAt ? info.tipBone ?? 'weaponR' : null; // stops at the ground
    this.lay = this.solid ? { [this.solid]: {}, weaponL: {} } : null;
    this.grip = null; // how firmly the left hand holds the weapon of the right one
    this.doing = ''; // what it was busy with in the last picture, and how it stood then
    this.old = null;
    this.gap = null; // difference between that pose and the new one: fades away, so that nothing ever jumps
    this.gapAge = 1;
  }

  /**
   * @param {object} s what the figure is doing: {
   *   t, walk, move, turn, stun, leap, dead, face: falls on its face,
   *   atk: ['wind', 0..1 when it lands] | ['swing', 0..1 back at rest] | null, blow: number of the blow, they are used in turn,
   *   cast: { id, k: 0..1 when it goes off, after: seconds since then, hold: it lasts, rise: share of k for gathering } | null,
   *   hurt: { age: seconds, k: how hard, x, z: which way it was pushed, seen by itself, side: 1 | -1 } | null,
   * }
   * @param {object} at place in the world, see Solver.solve; floor: height of the ground there, if it is not y
   */
  update(s, at, dt = 0) {
    const p = this.pose;
    const { info } = this.model;
    this.blow = s.blow ?? 0;
    p.clear();
    if (this.stance.sit) this.settle(s, dt);
    const k = 1 - exp(-dt * 7);
    this.swayX += ((s.move ?? 0) - this.swayX) * (dt ? k : 1);
    this.swayY += (clamp(s.turn ?? 0, -1, 1) - this.swayY) * (dt ? k : 1);
    const grip = (RIGS[info.rig] ?? RIGS.humanoid)(this, p, s);
    if (s.hurt && !s.dead) flinch(p, s.hurt, info.heavy ? 0.45 : 1);
    if (dt) this.join(p, s, dt);
    if (this.solid) {
      const floor = (at.floor ?? at.y) + 3 * at.scale;
      for (const bone of this.solid === 'weaponR' ? ['weaponR', 'weaponL'] : [this.solid]) p.above.push({ bone, rel: this.tipAt, floor, lay: dt ? this.lay[bone] : null, turn: dt * 12 });
    }
    if (this.gripAt) {
      const want = s.dead ? 0 : grip;
      this.grip = this.grip === null || !dt ? want : this.grip + (want - this.grip) * (1 - exp(-dt * 20));
      if (this.grip > 0.01) p.reach.push({ side: 'L', bone: 'weaponR', rel: this.gripAt, k: smooth(clamp(this.grip)) });
    }
    this.sway(p, s);
    for (const side of ['L', 'R']) {
      const i = this.sk.index[`arm${side}`];
      if (i === undefined) break;
      const [x, y, z] = [p.a[i * 3], p.a[i * 3 + 1], p.a[i * 3 + 2]];
      p.add(`pad${side}`, x * 0.3, y * 0.3, (z - (side === 'L' ? 20 : -20)) * 0.34);
    }
    // an arrow is there while he aims, a bomb whenever he has not just thrown it
    if (info.arrow === 'hold') p.size('arrow', (s.atk?.[0] === 'swing' && s.atk[1] < 0.8) || s.cast?.after > 0 || s.dead > 0.3 ? 0.001 : 1);
    else if (info.arrow) p.size('arrow', s.atk?.[0] === 'wind' || s.cast ? 1 : 0.001);
    this.solver.solve(p, at);
  }

  /** Down on his haunches after a moment of peace, up at once when something happens. A single picture (dt 0) shows him sitting. */
  settle(s, dt) {
    const busy = (s.move ?? 0) > 0.05 || s.atk || s.cast || s.leap || s.dead || (s.stun ?? 0) > 0.05;
    this.idle = busy ? 0 : dt ? this.idle + dt : Infinity;
    const want = this.idle > SIT_AFTER ? 1 : 0;
    this.sat = dt ? this.sat + clamp(want - this.sat, -dt / 0.16, dt / 0.45) : want;
  }

  /** From one thing to the next without a jump: a cancelled blow, a spell in the middle of a step, a fall in the middle of a blow. */
  join(p, s, dt) {
    const doing = s.dead ? 'dead' : s.atk ? `a${s.blow ?? 0}` : s.cast ? `c${s.cast.id}` : s.leap ? 'leap' : '';
    const n = p.a.length;
    this.old ??= { a: p.a.slice(), o: p.o.slice() };
    if (doing !== this.doing) {
      this.gap ??= { a: new Float32Array(n), o: new Float32Array(n) };
      for (let i = 0; i < n; i++) {
        const d = this.old.a[i] - p.a[i];
        this.gap.a[i] = d - 360 * Math.round(d / 360);
        this.gap.o[i] = this.old.o[i] - p.o[i];
      }
      this.gapAge = 0;
      this.doing = doing;
    }
    if (this.gapAge < 1) {
      this.gapAge = min(1, this.gapAge + dt / 0.15);
      const left = 1 - smooth(this.gapAge);
      for (let i = 0; i < n; i++) {
        p.a[i] += this.gap.a[i] * left;
        p.o[i] += this.gap.o[i] * left;
      }
    }
    this.old.a.set(p.a);
    this.old.o.set(p.o);
  }

  sway(p, s) {
    const { t } = s;
    for (const [name, c] of this.chains) {
      const flow = this.model.info.flow?.[name] ?? 1; // a scarf that already lies in the wind does not rise any further
      for (let i = 0; i < c.n; i++) {
        const lift = this.swayX;
        const w = c.wave * (0.4 + lift * 0.9) * (0.6 + i * 0.35);
        const x = c.back[i] * (1 - lift) + c.run[i] * lift * flow + sin(t * (2 + lift * 7) - i * 1.1) * w * 0.6;
        const y = c.front ? 0 : sin(t * (1.4 + lift * 4) - i * 0.9) * w * 0.5 - this.swayY * 16;
        p.add(`${name}${i + 1}`, x + (s.dead ? min(1, s.dead * 2.4) * (c.front ? -16 : s.face ? 5 : -4) : 0), y * 0.4, y * 0.6);
      }
    }
  }

  /** Point of the weapon that leaves a trail or fires, in the world. n: which of two mouths, otherwise the one whose turn it is */
  tip(out, n = this.blow) {
    if (this.mouths) { const { bone, rel } = this.mouths[n % this.mouths.length]; return this.solver.point(bone, rel, out); }
    return this.tipAt ? this.solver.point(this.model.info.tipBone ?? 'weaponR', this.tipAt, out) : null;
  }
  joint(name, out) { return this.solver.point(name, null, out); }
}

/** A blow hits home: the body gives way to the side it was pushed to, and springs back. */
function flinch(p, { age, k, x, z, side = 1 }, size) {
  const q = (age < 0.05 ? age / 0.05 : exp(-(age - 0.05) * 6) * cos((age - 0.05) * 9)) * k * size;
  p.add('spine', 13 * z * q, 0, -10 * x * q);
  p.add('chest', 17 * z * q, 13 * side * q, -13 * x * q);
  p.add('neck', 8 * z * q, 0, -6 * x * q);
  p.add('head', 18 * z * q, -9 * side * q, -10 * x * q);
  p.both('arm', 10 * z * q, 0, 11 * q);
  p.both('fore', -12 * q);
  p.both('shin', 9 * q);
  p.add('body', 4 * z * q, 0, -4 * x * q);
  p.shift('hips', 6 * x * q, -2.5 * q, 7 * z * q);
}

// --- figures on two legs --------------------------------------------------------------------------------------------------

const STEPS = new WeakMap();
const ORIGIN = { x: 0, y: 0, z: 0, yaw: 0, scale: 1 };

/**
 * How far a figure gets while its walking phase moves on by one: as far as a foot goes back that stands on the ground, so that feet do not slide.
 * 0 for everything that does not walk on feet.
 */
export function stepOf(model) {
  let step = STEPS.get(model);
  if (step !== undefined) return step;
  const fig = new Figure(model);
  const { info } = model;
  const walkers = info.mount ? ['mffootL', 'mffootR', 'mbfootL', 'mbfootR'] : ['footL', 'footR', 'ffootL', 'ffootR'];
  const feet = info.ghost || info.float ? [] : walkers.filter((n) => fig.sk.index[n] !== undefined);
  const N = 60;
  const back = [];
  const path = feet.map(() => []);
  for (let i = 0; i <= N; i++) {
    fig.update({ t: 0, walk: (i / N) * 2 * PI, move: 1 }, ORIGIN);
    feet.forEach((f, j) => path[j].push(fig.joint(f)));
  }
  for (const p of path) {
    const low = p.map((q) => q[1]).sort((a, b) => a - b)[N * 0.3];
    for (let i = 1; i <= N; i++) if (max(p[i][1], p[i - 1][1]) <= low) back.push(((p[i - 1][2] - p[i][2]) * N) / (2 * PI));
  }
  step = back.length ? max(0, back.sort((a, b) => a - b)[back.length >> 1]) : 0;
  STEPS.set(model, step);
  return step;
}

const REST = { chest: [0, 0, 0], spine: [0, 0, 0] };

function legsRun(p, a, m, amount = 1) {
  for (const [s, f] of [['L', a], ['R', a + PI]]) {
    const q = sin(f);
    p.add(`leg${s}`, (-q * 40 - 10) * m * amount);
    p.add(`shin${s}`, (12 + 78 * max(0, cos(f + 0.3)) ** 1.4) * m * amount);
    p.add(`foot${s}`, (-6 + 26 * max(0, -q)) * m * amount);
  }
}

/** A rider: she sits still, and the great cat under her does the walking. Its bones begin with m. */
function prowl(p, t, a, m) {
  const still = 1 - m;
  // standing: it breathes, looks around, and its jaw drops now and then
  p.shift('mount', 0, sin(t * 1.7) * 0.7 * still, 0);
  p.add('mneck', sin(t * 1.7) * 2 * still, sin(t * 0.6) * 9 * still, 0);
  p.add('mhead', sin(t * 0.9) * 3 * still, sin(t * 0.43) * 14 * still, 0);
  p.add('mjaw', max(0, sin(t * 0.37) - 0.86) * 150 * still);
  if (m < 0.01) return;
  // running: the fore legs reach out together, the hind legs follow and push off
  for (const [side, o] of [['L', 0], ['R', 0.55]]) {
    const f = a + o;
    const b = a + PI * 0.9 + o;
    p.add(`mfleg${side}`, (-36 * sin(f) - 4) * m);
    p.add(`mfshin${side}`, 70 * max(0, cos(f)) ** 1.4 * m);
    p.add(`mffoot${side}`, 24 * max(0, cos(f)) * m);
    p.add(`mbleg${side}`, (-32 * sin(b) - 2) * m);
    p.add(`mbshin${side}`, 34 * max(0, cos(b)) ** 1.4 * m);
    p.add(`mbfoot${side}`, -30 * max(0, cos(b)) * m);
  }
  p.shift('mount', 0, (abs(sin(a + 0.4)) * 5 - 2.4) * m, 0);
  p.add('mount', 5 * sin(a + 0.8) * m);
  p.add('mchest', -4 * sin(a) * m);
  p.add('mneck', (8 - 7 * sin(a + 0.8)) * m);
  p.add('mhead', -6 * m);
  p.add('mjaw', 10 * m);
  p.add('hips', -3.5 * sin(a + 0.8) * m); // she keeps herself upright
}

/** The cat goes down on its knees and rolls over on its side, and she with it. */
function mountFall(p, d, info) {
  const side = info.fall ?? 1;
  const k = smooth(clamp(d / 0.2));
  const f = heavy(clamp((d - 0.14) / 0.34));
  p.toward({ mflegL: [-72, 0, 0], mflegR: [-58, 0, 0], mfshinL: [112, 0, 0], mfshinR: [96, 0, 0], mneck: [24, 0, 0], mhead: [10, 0, 0], mjaw: [26, 0, 0], spine: [20, 0, 0], head: [14, 0, 0] }, k);
  p.toward({ mflegL: [-34, 0, 8], mflegR: [-12, 0, -14], mfshinL: [30, 0, 0], mfshinR: [50, 0, 0], mblegL: [-26, 0, 10], mblegR: [6, 0, -16], mbshinL: [20, 0, 0], mbshinR: [34, 0, 0], mneck: [-8, 16 * side, 0], mhead: [-6, 10 * side, 0], spine: [6, 0, 24 * side], chest: [8, 0, 18 * side], head: [0, 0, 26 * side], armL: [-20, 0, 66], armR: [-10, 0, -40], foreL: [-30, 0, 0], foreR: [-20, 0, 0], weaponR: [70, 0, 0] }, f);
  p.add('root', 0, 0, -84 * side * f);
  p.shift('root', -48 * side * f, 16 * f - 6 * k * (1 - f), 0);
}

/** On all fours although he has hands: the back lies level, the arms are forelegs. */
function gallop(p, a, m) {
  const flex = sin(a + 0.5);
  p.toward({ armL: [-78, 0, 6], armR: [-78, 0, -6], foreL: [-31, 0, 0], foreR: [-31, 0, 0], spine: [12, 0, 0], chest: [4, 0, 0], head: [-56, 0, 0] }, m);
  p.add('hips', (40 + 7 * sin(a)) * m);
  p.add('spine', -10 * flex * m);
  p.add('neck', (-24 - 6 * sin(a)) * m);
  for (const [side, o] of [['L', 0], ['R', 0.6]]) {
    const q = sin(a + o);
    const r = sin(a + PI + o * 0.8);
    p.add(`arm${side}`, -36 * q * m);
    p.add(`fore${side}`, -52 * max(0, cos(a + o - 0.53)) * m); // bent only while the paw swings forward
    p.add(`leg${side}`, (-60 - 38 * r) * m);
    p.add(`shin${side}`, (26 + 50 * max(0, cos(a + PI + o * 0.8 - 0.42))) * m);
    p.add(`foot${side}`, 16 * max(0, -r) * m);
  }
  p.shift('hips', 0, (4 * sin(a + 0.9) - 2.8) * m, 0);
}

const RIGS = {
  /** Returns how firmly the left hand holds the weapon. */
  humanoid(fig, p, s) {
    const st = fig.stance;
    const { info } = fig.model;
    const { t } = s;
    const m = smooth(clamp(s.move ?? 0));
    const a = s.walk ?? 0;
    const still = 1 - m;
    const breath = sin(t * 1.9);
    const legs = !info.ghost && !info.mount;
    if (legs) {
      // standing: feet apart, weight shifting slowly
      p.both('leg', -2, 0, st.wide * still);
      p.both('shin', 5 * still);
      p.add('legL', -9 * still);
      p.add('legR', 8 * still);
      p.add('shinR', 6 * still);
      p.add('footR', -6 * still, 14 * still);
      p.add('footL', 3 * still, 10 * still);
      p.shift('hips', sin(t * 0.7) * 0.9 * still, (-1.6 + breath * 0.5) * still, 0);
      if (st.low) crouch(p, st.low * (1 - m * 0.55));
    } else if (info.mount) {
      prowl(p, t, a, m);
    } else {
      p.shift('root', 0, sin(t * 1.5) * 1.6, 0);
      p.shift('crown', 0, sin(t * 2.1) * 1.2, 0);
      p.add('crown', 0, sin(t * 0.6) * 8, sin(t * 0.8) * 3);
    }
    // arms at rest, then the stance
    p.both('arm', 0, 0, 9);
    p.both('fore', -16);
    p.toward(st.idle, 1);
    for (const part of ['flask', 'swig', 'spare', 'card', 'stuck', 'pinch', 'husk1', 'husk2', 'husk3']) show(p, part, false);
    p.add('chest', breath * 1.3 * still, sin(t * 0.7) * 2 * still);
    p.add('head', -breath * still, sin(t * 0.53) * 9 * still * max(0, sin(t * 0.21)), 0);
    p.both('arm', 0, 0, breath * 1.2 * still);
    if (st.waddle) { p.add('spine', 0, 0, sin(t * 0.95) * 2 * still); p.add('head', 0, 0, -sin(t * 0.95) * 2 * still); }
    // running
    if (m > 0.01 && st.gallop) gallop(p, a, m);
    else if (m > 0.01) {
      const lean = st.lean ?? 9;
      p.toward(REST, m);
      p.toward(st.run, m);
      const q = sin(a);
      if (legs) {
        legsRun(p, a, m, info.stride ?? 1);
        p.shift('hips', 0, (abs(q) * 4.2 - 2.4) * m, 0);
        p.add('hips', 0, -9 * q * m, 3 * cos(a) * m);
        p.add('chest', abs(cos(a)) * 2.5 * m, 12 * q * m, 0);
        p.add('head', 0, -8 * q * m, 0);
      }
      p.add('spine', lean * m, (legs ? 6 * q : 0) * m, -(s.turn ?? 0) * 7 * m);
      p.add('chest', lean * 0.5 * m);
      p.add('head', -lean * 1.1 * m);
      if (st.waddle) { p.add('spine', 0, 0, 7 * cos(a) * m); p.add('head', 0, 0, -6 * cos(a) * m); }
      const w = (st.swing ?? 0) * m;
      p.add('armL', 40 * q * w, 0, 4 * w);
      p.add('foreL', (-14 * max(0, -q)) * w);
      if (!st.onlyLeft) {
        p.add('armR', -40 * q * w, 0, -4 * w);
        p.add('foreR', (-14 * max(0, q)) * w);
      }
    }
    if (st.drunk && !s.stun && !s.dead) reel(p, t, a, still, m);
    if (st.sit && fig.sat > 0) {
      const down = smooth(fig.sat);
      p.toward(st.sit.pose, down);
      p.shift('hips', 0, -st.sit.drop * down, 0);
      p.add('chest', breath * 1.3 * down, 0, 0);
      p.add('head', 0, sin(t * 0.53) * 16 * max(0, sin(t * 0.21)) * down, 0);
      for (const [side, [bone, at]] of Object.entries(st.sit.rest)) p.reach.push({ side, bone, rel: fig.sk.relative(bone, at), k: down });
      show(p, 'card', true); // it unrolls under him
      p.size('card', down);
    }
    p.size('sac', 1 + max(0, sin(t * 2.3)) * 0.1 + (s.cast ? 0.4 * smooth(clamp(s.cast.k)) * (1 - smooth(clamp((s.cast.after ?? 0) / AFTER))) : 0)); // the throat of a frog
    let grip = st.grip === 'always' ? 1 - (st.letGo ?? 0) * m : 0;
    if (s.atk) {
      const [phase, k] = s.atk;
      const n = (s.blow ?? 0) % st.blows.length;
      if (st.gallop) p.toward({ head: [0, 0, 0] }, m);
      blow(p, st.blows[n], phase, k, st.snap);
      const size = effort(phase, k);
      if (legs && !st.snap) footwork(p, size, n % 2 ? 'R' : 'L', (st.step ?? 1) * still);
      gaze(p, max(...size));
      if (st.grip) grip = max(grip, phase === 'wind' ? smooth(clamp(k * 2.6)) : 1 - smooth(clamp((k - 0.45) / 0.4)));
    } else if (s.cast) grip = perform(st, p, s.cast, t, legs ? still : 0, fig.model);
    else if (st.fidget && !s.stun && !s.dead && !s.leap && still > 0.01) grip *= 1 - (FIDGETS[st.fidget](p, t, still, st, fig) ?? 0);
    if (s.leap) {
      p.legs = info.mount ? 0 : 1;
      const q = sin(clamp(s.leap) * PI);
      p.toward({ legL: [-70, 0, 12], legR: [-34, 0, -12], shinL: [96, 0, 0], shinR: [78, 0, 0], footL: [24, 0, 0], footR: [30, 0, 0], armL: [-50, 0, 74], armR: [-50, 0, -74], foreL: [-40, 0, 0], foreR: [-40, 0, 0], spine: [14, 0, 0], chest: [8, 0, 0], head: [-18, 0, 0] }, smooth(clamp(q * 1.8)));
      p.legs = 1;
      grip = 0;
    }
    if (s.stun) {
      const w = sin(t * 5);
      p.legs = legs ? 1 : 0;
      p.toward({ armL: [-6, 0, 12], foreL: [-18, 0, 0], armR: [-6, 0, -12], foreR: [-18, 0, 0], weaponR: [40, 0, 0], chest: [18, 0, w * 6], spine: [12, 0, w * 5], head: [26, w * 14, w * 10] }, s.stun);
      p.legs = 1;
      p.shift('hips', w * 2 * s.stun, -4 * s.stun, 0);
      if (legs) {
        p.add('shinL', 14 * s.stun);
        p.add('shinR', 18 * s.stun);
        p.add('legL', -8 * s.stun);
        p.add('legR', -8 * s.stun);
      }
      grip = 0;
    }
    if (s.dead) (info.ghost ? vanish : info.mount ? mountFall : s.face ? fallDown : fallBack)(p, s.dead, info);
    return grip;
  },
};

// --- animals, wagons and other things ---------------------------------------------------------------------------------

/** Backswing and blow, 0..1 each, of an attack or a spell, for figures without a table of poses. */
function strike(s) {
  if (s.atk) return effort(...s.atk);
  if (!s.cast) return [0, 0];
  const { k, after = 0, hold } = s.cast;
  return k < 1 ? effort('wind', k) : [0, hold ? 1 : 1 - smooth(clamp((after - HOLD) / FADE))];
}

RIGS.beast = (fig, p, s) => {
  const { info } = fig.model;
  const heavy = info.heavy ?? 0;
  const { t } = s;
  const m = smooth(clamp(s.move ?? 0));
  const a = s.walk ?? 0;
  const breath = sin(t * (heavy ? 1.4 : 2.3));
  p.add('chest', breath * 1.1, 0, 0);
  p.add('neck', -breath * 1.4 + sin(t * 0.5) * 3 * (1 - m), sin(t * 0.61) * 16 * (1 - m) * max(0, sin(t * 0.27)), 0);
  p.add('neck2', sin(t * 0.8) * 3, sin(t * 0.61) * 8 * (1 - m), 0);
  p.add('jaw', 5 + breath * 3);
  if (m > 0.01) {
    // light animals gallop, heavy ones trot: legs on a diagonal move together
    const gait = heavy ? [['fleg', 'L', 0], ['fleg', 'R', PI], ['leg', 'L', PI + 0.3], ['leg', 'R', 0.3]] : [['fleg', 'L', 0], ['fleg', 'R', 0.55], ['leg', 'L', PI + 0.2], ['leg', 'R', PI + 0.7]];
    for (const [leg, side, o] of gait) {
      const f = a + o;
      const q = sin(f);
      const front = leg === 'fleg';
      const w = heavy ? 24 : 42;
      p.add(`${leg}${side}`, -q * w * m, 0, 0);
      const bend = max(0, cos(f + 0.2)) * (heavy ? 44 : 66) * m;
      p.add(`${front ? 'fshin' : 'shin'}${side}`, front ? bend : bend * 0.6, 0, 0);
      p.add(`${front ? 'ffoot' : 'foot'}${side}`, front ? bend * 0.4 : -bend * 0.5 + 14 * max(0, -q) * m, 0, 0);
    }
    if (heavy) {
      p.shift('hips', 0, abs(sin(a)) * 3 * m, 0);
      p.add('hips', 0, 0, sin(a) * 3 * m);
      p.add('neck', sin(a * 2) * 4 * m, 0, 0);
    } else {
      p.shift('hips', 0, (sin(a + 0.6) * 5 + 2) * m, 0);
      p.add('hips', sin(a) * 8 * m);
      p.add('spine', -sin(a + 0.5) * 13 * m);
      p.add('neck', sin(a + 1) * 9 * m + 8 * m);
    }
    p.add('spine', 0, 0, -(s.turn ?? 0) * 8 * m);
  }
  const [w, h] = strike(s);
  if (info.swipe && s.blow % 2) {
    p.add('spine', -30 * w + 6 * h, 10 * w, 0);
    p.add('flegR', -70 * w - 20 * h, 0, -26 * w + 30 * h);
    p.add('fshinR', 40 * w - 10 * h);
    p.add('flegL', 20 * w);
    p.add('neck', 14 * w, -10 * w + 16 * h, 0);
  } else {
    const up = heavy ? 1 : 0.7;
    p.add('spine', (-26 * w + 8 * h) * up);
    p.both('fleg', (-34 * w + 6 * h) * up);
    p.both('fshin', 46 * w * up);
    p.add('neck', -16 * w + 26 * h);
    p.add('neck2', -14 * w + 22 * h);
    p.add('head', -4 * w + (info.wings ? -20 * h : 2 * h));
  }
  p.add('jaw', 26 * w + (info.wings ? 26 * h : -4 * h));
  p.shift('hips', 0, 0, (-5 * w + 13 * h) * (heavy ? 1.2 : 1));
  if (info.wings) {
    const f = sin(t * 1.3) * 3;
    p.both('wing', 0, 0, 0);
    for (const [side, x] of [['L', 1], ['R', -1]]) {
      p.add(`wing${side}1`, -10 * w, -30 * w * x, x * (f + 34 * w - 8 * h + 6 * m * sin(a)));
      p.add(`wing${side}2`, 0, x * (-46 * w), x * (-f + 8 * w));
      p.add(`wing${side}3`, 0, x * (-30 * w), 0);
    }
  }
  if (s.stun) {
    p.add('neck', 24 * s.stun, sin(t * 5) * 16 * s.stun, sin(t * 4) * 12 * s.stun);
    p.shift('hips', 0, -4 * s.stun, 0);
  }
  if (s.dead) {
    const d = smooth(clamp(s.dead / 0.45));
    const hgt = fig.model.height;
    p.both('fleg', -24 * d, 0, 0);
    p.both('leg', 20 * d, 0, 0);
    p.both('fshin', 36 * d);
    p.both('shin', 30 * d);
    p.add('neck', 14 * d, 0, -14 * d);
    p.add('root', 0, 0, 84 * d);
    p.shift('root', hgt * 0.2 * d, hgt * 0.13 * d, 0);
  }
};

RIGS.bird = (fig, p, s) => {
  const { t } = s;
  const m = smooth(clamp(s.move ?? 0));
  const speed = 8 + m * 4;
  const f = t * speed;
  const [w, h] = strike(s);
  const glide = fig.model.id === 'courier' ? max(0, sin(t * 0.8)) * m * 0.7 : 0;
  const beat = 1 - glide;
  for (const [side, x] of [['L', 1], ['R', -1]]) {
    p.add(`wing${side}1`, 0, x * (-16 * m + 24 * h), x * (6 + sin(f) * 32 * beat + 30 * w - 24 * h));
    p.add(`wing${side}2`, 0, x * (-10 * m), x * (sin(f - 0.8) * 28 * beat - 6 + 10 * w));
    p.add(`wing${side}3`, 0, x * (-8 * m), x * (sin(f - 1.5) * 24 * beat + 4));
    p.add(`leg${side}`, 34 * m - 60 * h - 12 * w);
    p.add(`shin${side}`, 20 * m - 20 * h);
  }
  p.shift('hips', 0, -sin(f) * 4 * beat + sin(t * 1.1) * 3, -8 * w + 18 * h);
  p.add('hips', 14 * m - 24 * w + 18 * h, 0, -(s.turn ?? 0) * 22);
  p.add('neck', -10 * m + 16 * w - 16 * h, sin(t * 0.7) * 10 * (1 - m));
  p.add('head', -4 * m);
  p.add('jaw', 24 * w);
  p.add('tail1', sin(t * 2) * 5 - 8 * m);
  if (s.stun) p.add('hips', 0, 0, sin(t * 6) * 16 * s.stun);
  if (s.dead) {
    const d = clamp(s.dead / 0.4);
    p.shift('root', 0, -(p.sk.bind[p.sk.index.hips][1] - 10) * d * d, 0);
    p.add('hips', 40 * d, 120 * d, 60 * d);
    p.both('wing', 0, 0, 0);
    for (const [side, x] of [['L', 1], ['R', -1]]) p.add(`wing${side}1`, 0, 0, x * 40 * d);
  }
};

RIGS.toad = (fig, p, s) => {
  const { t } = s;
  const m = smooth(clamp(s.move ?? 0));
  const k = sin(s.walk ?? 0);
  const up = max(0, k);
  p.shift('root', 0, up * 15 * m, 0);
  p.add('hips', (-20 * up + 6) * m);
  p.both('leg', (44 * up - 8) * m);
  p.add('head', sin(t * 2.4) * 2 + 10 * up * m, sin(t * 0.9) * 8 * (1 - m));
  p.size('head', 1 + max(0, sin(t * 2.4)) * 0.03);
};

/** A snake: a coil on the ground, and a body that rises from it, sways, and strikes with the head. */
RIGS.serpent = (fig, p, s) => {
  const { t } = s;
  const m = smooth(clamp(s.move ?? 0));
  const still = 1 - m;
  const a = s.walk ?? 0;
  const slow = sin(t * 1.15);
  p.add('spine', slow * 1.5, sin(t * 0.8) * 5 * still, sin(t * 0.8 + 0.6) * 4 * still);
  p.add('chest', -slow * 2, sin(t * 0.8 - 0.7) * 6 * still, sin(t * 0.8 - 0.2) * 4 * still);
  p.add('neck', slow * 2.4, sin(t * 0.8 - 1.4) * 6 * still, 0);
  p.add('head', -slow * 2, sin(t * 0.55) * 14 * still * max(0, sin(t * 0.23)) - sin(t * 0.8 - 0.7) * 9 * still, 0);
  p.add('jaw', 3 + max(0, sin(t * 0.9)) * 4);
  for (let i = 1; i <= 6; i++) p.add(`tail${i}`, 0, sin(t * 1.3 - i * 0.8) * (1 + i * 0.8) * still + sin(a * 0.8 - i * 0.95) * (9 + i * 2.5) * m, 0);
  p.add('tail6', (sin(t * 3) * 6 - 8) * still);
  if (m > 0.01) { // low and forward, in waves
    const w = (o) => sin(a * 0.8 - o);
    p.add('root', 0, w(0) * 7 * m, 0);
    p.add('spine', 21 * m, w(0.5) * 11 * m, w(0.4) * 9 * m - (s.turn ?? 0) * 9 * m);
    p.add('chest', 13 * m, w(1.2) * 13 * m, w(1.1) * 8 * m);
    p.add('neck', -12 * m, w(1.9) * 9 * m, 0);
    p.add('head', -22 * m, -(w(0) * 7 + w(0.5) * 11 + w(1.2) * 13 + w(1.9) * 9) * 0.92 * m, -(w(0.4) * 9 + w(1.1) * 8) * 0.9 * m);
    p.shift('hips', w(0.2) * 5 * m, 0, 4 * m);
  }
  const big = s.cast ? 1.3 : 1;
  const [w, h] = strike(s);
  const side = s.blow % 2 ? -1 : 1;
  p.add('spine', (-17 * w + 19 * h) * big, 10 * side * (w - h * 0.5), 6 * side * w);
  p.add('chest', (-25 * w + 24 * h) * big, 14 * side * (w - h * 0.6), 0);
  p.add('neck', (-18 * w - 4 * h) * big, 0, 0);
  p.add('head', (34 * w - 30 * h) * big, -24 * side * (w - h * 0.6), 0);
  p.add('jaw', (18 * w + 44 * h) * min(1.15, big));
  p.shift('hips', 0, (5 * w + 1 * h) * big, (-7 * w + 17 * h) * big);
  if (s.stun) {
    const q = sin(t * 5);
    p.add('spine', 10 * s.stun, 0, q * 8 * s.stun);
    p.add('chest', 16 * s.stun, 0, q * 8 * s.stun);
    p.add('head', 26 * s.stun, q * 18 * s.stun, q * 10 * s.stun);
    p.add('jaw', 14 * s.stun);
  }
  if (s.dead) { // straightens up once more, then drops like a rope that is let go, and its coils give way
    const up = sin(clamp(s.dead / 0.3) * PI);
    const d = heavy(clamp((s.dead - 0.2) / 0.45));
    const limp = smooth(clamp((s.dead - 0.55) / 0.35));
    p.add('spine', -10 * up + 52 * d, 0, -40 * d);
    p.add('chest', -12 * up + 22 * d, 22 * d, -14 * d);
    p.add('neck', -20 * d, 22 * d, -6 * d);
    p.add('head', -14 * up - 30 * d + 6 * limp, 12 * d, 30 * d + 24 * limp);
    p.add('jaw', 40 * d);
    p.shift('hips', 6 * d, -5 * d, 5 * d);
    for (let i = 1; i <= 6; i++) p.add(`tail${i}`, 0, (i % 2 ? 9 : -7) * limp, 0);
  }
  return 0;
};

/**
 * Four legs, two wings and two heads that agree on nothing but the direction. They look around, now and then at each other; blows take turns,
 * the cold head (left) first; for a spell both know their part, see TWO_HEADS.
 */
RIGS.drake = (fig, p, s) => {
  const { t } = s;
  const m = smooth(clamp(s.move ?? 0));
  const still = 1 - m;
  const a = s.walk ?? 0;
  const breath = sin(t * 1.6);
  const HEADS = [['L', 1, 0], ['R', -1, 1.9]];
  // standing: a slow breath, wings that settle, and a look at that other one from time to time
  const chat = max(0, sin(t * 0.37)) ** 6 * still; // the cold head explains
  const nag = max(0, sin(t * 0.37 + 2.4)) ** 6 * still; // the hot one has had enough
  p.add('chest', breath * 1.2);
  p.shift('hips', 0, breath * 0.5 * still, 0);
  for (const [q, x, o] of HEADS) {
    const own = x > 0 ? sin(t * 0.8) : sin(t * 1.27 + 1); // one calm, one restless
    const look = (x > 0 ? 9 * sin(t * 0.41) : 14 * sin(t * 0.71 + 2) * max(0, sin(t * 0.53))) * still;
    p.add(`neck${q}`, -4 + breath * 1.5 + own * 2.4 * still, 0, x * (-3 + own * 1.6 * still));
    p.add(`throat${q}`, 3 - breath * 2 + own * 3 * still, look * 0.4, x * 2);
    p.add(`head${q}`, 4 - own * 4 * still, x * 7 + look * 0.7, 0);
    const turn = x > 0 ? chat : nag;
    p.add(`throat${q}`, 0, -x * 18 * turn, 0);
    p.add(`head${q}`, 6 * turn, -x * 44 * turn, x * 6 * turn * sin(t * (x > 0 ? 2 : 9)));
    p.add(`jaw${q}`, (x > 0 ? 3 : 7 + 4 * sin(t * 3.1)) + turn * (8 + 8 * sin(t * (x > 0 ? 6 : 13) + o)));
  }
  if (m > 0.01) { // a heavy trot: legs on a diagonal move together
    for (const [leg, shin, foot, side, o] of [['fleg', 'fshin', 'ffoot', 'L', 0], ['fleg', 'fshin', 'ffoot', 'R', PI], ['leg', 'shin', 'foot', 'L', PI + 0.3], ['leg', 'shin', 'foot', 'R', 0.3]]) {
      const f = a + o;
      const front = leg === 'fleg';
      p.add(`${leg}${side}`, -sin(f) * 31 * m);
      const bend = max(0, cos(f + 0.25)) * m;
      p.add(`${shin}${side}`, (front ? 52 : 40) * bend);
      p.add(`${foot}${side}`, (front ? 24 : -22) * bend + 16 * max(0, -sin(f)) * m);
    }
    p.shift('hips', 0, (abs(sin(a)) * 3.4 - 1.5) * m, 0);
    p.add('hips', 0, 0, sin(a) * 3.2 * m);
    p.add('spine', 2 * sin(a * 2) * m, 0, -(s.turn ?? 0) * 7 * m);
    for (const [q, x, o] of HEADS) {
      p.add(`neck${q}`, (14 + 3.5 * sin(a * 2 + o)) * m, 0, -x * 2 * m);
      p.add(`throat${q}`, (9 + 3 * sin(a * 2 + o - 0.9)) * m);
      p.add(`head${q}`, (-19 - 4 * sin(a * 2 + o - 1.4)) * m, -(s.turn ?? 0) * 14 * m, 0);
    }
  }
  // blows and spells. part: how much each head does; a negative one ducks away
  const [w, h] = strike(s);
  const act = s.cast ? TWO_HEADS[s.cast.id] ?? { cold: 0.45, hot: 0.45, rear: 0.25, low: 0 } : s.blow % 2 ? { cold: -0.35, hot: 1, rear: 0.12, low: 0 } : { cold: 1, hot: -0.35, rear: 0.12, low: 0 };
  if (w || h) {
    for (const [q, x] of HEADS) {
      const k = x > 0 ? act.cold : act.hot;
      if (k > 0) {
        const down = act.low * h;
        p.add(`neck${q}`, (-30 * w + (30 + 24 * act.low) * h) * k, 0, x * (6 * w - 9 * h) * k);
        p.add(`throat${q}`, (-34 * w + (24 + 6 * act.low) * h) * k);
        p.add(`head${q}`, (44 * w - 48 * h + 14 * down) * k, -x * (9 * h) * k, 0);
        p.add(`jaw${q}`, (10 * w + 34 * h) * min(1, k));
      } else {
        p.add(`neck${q}`, 16 * k * (w + h) * -1, 0, x * -16 * k * (w + h));
        p.add(`head${q}`, 0, x * 30 * k * h, 0);
      }
    }
    const up = act.rear;
    p.add('hips', (-38 * w + 3 * h) * up);
    p.shift('hips', 0, (-1 * w - 1.6 * h) * up, (-6 * w + 9 * h) * (0.6 + up * 0.4) * (1 - m * 0.6));
    p.add('spine', (-10 * w + 4 * h) * up);
    p.both('leg', (34 * w - 9 * h) * up);
    p.both('shin', 12 * h * up);
    p.both('fleg', -26 * w * up + (4 + 14 * up) * h); // elbows point backwards
    p.both('fshin', 74 * w * up - (12 + 28 * up) * h);
    p.both('ffoot', 30 * w * up + (8 + 14 * up) * h);
    p.add('tail1', 32 * w * up);
    p.add('tail2', 10 * w * up);
    for (const [q, x] of HEADS) {
      p.add(`wing${q}1`, 0, -24 * w * x * up, x * ((40 * w - 16 * h) * up + 5 * h));
      p.add(`wing${q}2`, 0, x * -34 * w * up, x * 10 * w * up);
      p.add(`wing${q}3`, 0, x * -22 * w * up, 0);
    }
  }
  for (const [q, x] of HEADS) { // folded while he stands, a little open when he runs
    p.add(`wing${q}1`, 0, x * (10 * still - 8 * m), x * (-9 * still + 5 * m + breath * 1.6 + 5 * m * sin(a * 2)));
    p.add(`wing${q}2`, 0, x * 8 * still, 0);
  }
  if (s.hurt && !s.dead) for (const [q, x] of HEADS) {
    const age = s.hurt.age;
    const f = (age < 0.05 ? age / 0.05 : exp(-(age - 0.05) * 6) * cos((age - 0.05) * 9)) * s.hurt.k;
    p.add(`neck${q}`, 10 * s.hurt.z * f, 0, -8 * s.hurt.x * f);
    p.add(`head${q}`, 16 * s.hurt.z * f, x * 10 * f, 0);
    p.add(`jaw${q}`, 18 * abs(f));
  }
  if (s.leap) { // in the air: legs pulled up, wings out
    const q = sin(clamp(s.leap) * PI);
    p.both('fleg', -34 * q);
    p.both('fshin', 70 * q);
    p.both('leg', 30 * q);
    p.both('shin', 26 * q);
    for (const [e, x] of HEADS) p.add(`wing${e}1`, 0, -14 * x * q, 34 * x * q);
  }
  if (s.stun) {
    for (const [q, x, o] of HEADS) {
      const r = sin(t * 4.6 + o);
      p.add(`neck${q}`, 26 * s.stun, 0, (r * 9 - x * 5) * s.stun);
      p.add(`throat${q}`, 14 * s.stun, 0, r * 8 * s.stun);
      p.add(`head${q}`, 8 * s.stun, r * 20 * s.stun, r * 12 * s.stun);
      p.add(`jaw${q}`, 14 * s.stun);
      p.add(`wing${q}1`, 0, 0, x * -16 * s.stun);
    }
    p.shift('hips', sin(t * 4.6) * 1.6 * s.stun, -4 * s.stun, 0);
    p.both('fleg', 15 * s.stun);
    p.both('fshin', -34 * s.stun);
    p.both('ffoot', 19 * s.stun);
    p.both('leg', -9 * s.stun);
    p.both('shin', 20 * s.stun);
  }
  if (s.dead) { // the front legs give way first; then he rolls on his cold side, and the hot head is the last to lie down
    const k = smooth(clamp(s.dead / 0.22));
    const f = heavy(clamp((s.dead - 0.2) / 0.28));
    const last = heavy(clamp((s.dead - 0.38) / 0.24));
    const rise = sin(clamp((s.dead - 0.1) / 0.36) * PI);
    p.both('fleg', 30 * k - 50 * f);
    p.both('fshin', -66 * k + 112 * f);
    p.both('ffoot', 36 * k * (1 - f));
    p.add('hips', 9 * k * (1 - f));
    p.shift('hips', 0, -8 * k, 0);
    p.both('leg', -22 * k + 38 * f, 0, 6 * f);
    p.both('shin', 44 * k - 18 * f);
    p.both('foot', -20 * k * (1 - f));
    for (let i = 1; i <= 5; i++) p.add(`tail${i}`, 0, 11 * f, 0); // he lies on that side, so the tail does not curl to it any more
    p.add('neckL', 24 * k, 0, -24 * f);
    p.add('throatL', 14 * k, 0, -16 * f);
    p.add('headL', -12 * k, 20 * f, 14 * f);
    p.add('neckR', -16 * rise + 30 * last, 0, -44 * last);
    p.add('throatR', -14 * rise + 14 * last, 0, -30 * last);
    p.add('headR', -20 * rise - 14 * last, -26 * last, 20 * last);
    p.both('jaw', 22 * f);
    p.add('wingL1', 0, 0, 38 * f);
    p.add('wingR1', 0, 0, 26 * f);
    p.add('root', 0, 0, -74 * f);
    p.shift('root', -20 * f, 15 * f, 0);
  }
  // what aims at his head aims between the two
  for (const [to, from] of [['neck', 'neck'], ['head', 'throat']]) p.toward({ [to]: [0, 1, 2].map((c) => (p.a[p.sk.index[`${from}L`] * 3 + c] + p.a[p.sk.index[`${from}R`] * 3 + c]) / 2) }, 1);
  return 0;
};

RIGS.wagon = (fig, p, s) => {
  const a = (s.walk ?? 0) * (180 / PI) * 1.4;
  const m = clamp(s.move ?? 0);
  for (const w of ['FL', 'FR', 'BL', 'BR']) p.add(`wheel${w}`, a);
  p.add('body', sin((s.walk ?? 0) * 2.1) * 1.6 * m, 0, sin((s.walk ?? 0) * 1.3) * 1.8 * m);
  const [phase, k] = s.atk ?? ['', 0];
  if (phase === 'wind') p.add('lever', -14 * smooth(k));
  if (phase === 'swing') {
    const q = k < 0.16 ? k / 0.16 : 1 - smooth((k - 0.16) / 0.84);
    p.add('lever', -14 * (1 - q) * (k < 0.16 ? 1 : 0) + 104 * q);
    p.add('body', k < 0.3 ? sin(k * 40) * 5 * (1 - k / 0.3) : 0);
    if (k > 0.1 && k < 0.8) p.size('load', 0.001);
  }
  if (s.dead) {
    const d = smooth(clamp(s.dead / 0.4));
    p.add('body', 10 * d, 0, 24 * d);
    p.shift('body', 0, -12 * d, 0);
    p.add('lever', 40 * d, 0, 30 * d);
    p.add('wheelFL', 0, 0, 80 * d);
    p.shift('wheelFL', 12 * d, -11 * d, 0);
    p.add('wheelBR', 0, 0, -84 * d);
    p.shift('wheelBR', -10 * d, -12 * d, 0);
  }
};

/** Buildings, runes, wards: a part that floats and turns. info: { bob, turn } */
RIGS.prop = (fig, p, s) => {
  const { info } = fig.model;
  p.shift('gem', 0, sin(s.t * 1.6) * (info.bob ?? 0), 0);
  p.add('gem', 0, s.t * (info.turn ?? 0), 0);
  p.add('gem2', 0, -s.t * (info.turn ?? 0) * 0.6, 0);
  p.shift('gem2', 0, sin(s.t * 1.6 + 1) * (info.bob ?? 0) * 0.5, 0);
  if (s.atk?.[0] === 'swing') p.size('gem', 1 + 0.3 * max(0, 1 - s.atk[1] * 3));
};

/** Struck down: thrown back, flat on the back, and once more off the ground. d: 0..1, info.back: how much thicker than a man he is behind */
function fallBack(p, d, info) {
  const side = info.fall ?? 1;
  const hit = smooth(clamp(d / 0.13));
  const f = heavy(clamp((d - 0.05) / 0.36));
  const hop = sin(clamp((d - 0.41) / 0.13) * PI);
  p.toward({ spine: [-12, 0, 0], chest: [-20, 6 * side, 0], head: [-22, 0, 0], armL: [-58, 0, 40], armR: [-50, 0, -40], foreL: [-46, 0, 0], foreR: [-34, 0, 0], legL: [-30, 0, 10], legR: [-10, 0, -10], shinL: [34, 0, 0], shinR: [26, 0, 0] }, hit);
  p.toward({ legL: [-6, 0, 15], legR: [-26, 0, -9], shinL: [10, 0, 0], shinR: [46, 0, 0], footL: [30, 0, 0], footR: [26, 0, 0], hips: [0, 0, 0], spine: [2, 6, 0], chest: [2, 8, 0], neck: [0, 0, 0], head: [-4, 36 * side, 0], armL: [6, 0, 84], armR: [4, 0, -70], foreL: [-14, 0, 0], foreR: [-10, 0, 0], weaponR: [82, -16, 0], weaponL: [82, 16, 0] }, f);
  p.shift('root', 0, (9 + (info.back ?? 0)) * f + 4 * hop, -20 * f);
  p.add('root', -88 * f + 6 * hop, 0, 7 * side * f);
  p.both('arm', -16 * hop);
  p.add('head', -10 * hop);
}

/** The strength goes: on his knees first, then forward on his face. */
function fallDown(p, d, info) {
  const side = info.fall ?? 1;
  const { bind, index } = p.sk;
  const k = smooth(clamp(d / 0.2));
  const f = heavy(clamp((d - 0.33) / 0.25));
  const hop = sin(clamp((d - 0.58) / 0.1) * PI);
  p.toward({ hips: [0, 0, 0], legL: [2, 0, 11], legR: [2, 0, -11], shinL: [94, 0, 0], shinR: [94, 0, 0], footL: [34, 0, 0], footR: [34, 0, 0], spine: [12, 0, 0], chest: [16, 0, 0], head: [32, 0, 6 * side], armL: [8, 0, 14], armR: [6, 0, -14], foreL: [-16, 0, 0], foreR: [-14, 0, 0], weaponR: [66, 0, 0] }, k);
  p.toward({ legL: [4, 0, 14], legR: [-6, 0, -10], shinL: [14, 0, 0], shinR: [30, 0, 0], footL: [44, 0, 0], footR: [40, 0, 0], spine: [-2, 0, 0], chest: [-4, 0, 0], neck: [0, 0, 0], head: [-14, 58 * side, 0], armL: [-142, 0, 24], armR: [-26, 0, -66], foreL: [-20, 0, 0], foreR: [-12, 0, 0], weaponR: [88, 0, 0], weaponL: [88, 0, 0] }, f);
  p.shift('hips', 0, -bind[index.shinL][1] * 0.92 * k, 0);
  p.shift('root', 0, 12 * f + 3 * hop, 0);
  p.add('root', 87 * f - 4 * hop, 0, 5 * side * f);
}

/** Nobody was ever in there: the cloak goes down in a heap, and the crown a moment later. */
function vanish(p, d) {
  const a = smooth(clamp(d / 0.42));
  const c = heavy(clamp((d - 0.26) / 0.3));
  const { bind, index } = p.sk;
  p.toward({ hips: [0, 0, 0], spine: [30, 0, 5], chest: [38, 6, 3], head: [40, 0, 0], armL: [-20, 0, 58], armR: [-16, 0, -64], foreL: [-30, 0, 0], foreR: [-20, 0, 0], weaponR: [78, -30, 0] }, a);
  p.shift('hips', 0, (15 - bind[index.hips][1]) * a, 4 * a);
  for (let i = 1; i <= 5; i++) p.size(`tail${i}`, 1 - 0.16 * a);
  for (let i = 1; i <= 4; i++) p.add(`cape${i}`, -13 * a);
  p.shift('crown', 0, 40 * a * (1 - c), 5 * a);
  p.add('crown', 26 * c, 0, 22 * c);
}
