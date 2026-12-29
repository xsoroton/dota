// Behaviour of the twelve heroes of shared/originals.js. The numbers are there; see skills.js for the interface.
import { F, K, LONG_AGO } from '../../shared/constants.js';
import { segDist } from '../../shared/util.js';
import { addBuff, dispel, removeBuff, removeBuffById } from './buffs.js';
import { dealDamage, giveMana, heal, knockback, launchHoming, launchLinear, performAttack } from './combat.js';
import { giveOrder } from './orders.js';
import { angleTo, cached, leapTo, stun } from './skillkit.js';
import { Unit } from './unit.js';
import { VISION } from './vision.js';

const MAX_MINES = 12;
const ICON = Object.freeze({}); // the properties of a buff that does nothing but show an icon

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Bonus of items for ultimates that strike after the cast itself is over. */
const ultAmp = (u) => 1 + (u.ultAmp || 0) / 100;
/** Does `u` stand behind the back of `t`? */
const behind = (u, t) => Math.cos(t.facing - Math.atan2(u.y - t.y, u.x - t.x)) < -0.25;

function hitAll(w, u, x, y, r, amount, more) {
  for (const e of w.enemiesIn(u, x, y, r)) {
    dealDamage(w, u, e, amount, 'magic', { aggro: true });
    if (!e.dead) more?.(e);
  }
}

/** Damage per second for a while, dealt in steps of `every` seconds. */
const burn = (w, u, dps, every = 0.5, o = undefined) => ({ every, onTick: (ww, t) => dealDamage(w, u, t, dps * every, 'magic', o) });

function blowUp(w, u, x, y, r, amount, building = 0) {
  hitAll(w, u, x, y, r, amount);
  if (!building) return;
  for (const b of w.buildings) {
    if (!b.dead && b.team !== u.team && Math.hypot(b.x - x, b.y - y) - b.radius <= r) dealDamage(w, u, b, (amount * building) / 100, 'magic', { building: true });
  }
}

/** The next target for a spell that Multicast repeats. */
const AGAIN = {
  firecracker: (w, u, ab, t) => (foeIsFair(w, u, t) ? t : nearestFoe(w, u, 800)),
  treacle: (w, u, ab, t) => w.heroes.find((e) => foeIsFair(w, u, e) && e.team !== u.team && !e.buff('treacle') && D(e, u) < 1000) ?? (foeIsFair(w, u, t) ? t : nearestFoe(w, u, 900)),
  pep_pie: (w, u) => w.heroes.find((a) => a.team === u.team && !a.dead && !a.buff('pep_pie') && D(a, u) < 1000),
};
/** Enemies on a zone that is a line on the ground. */
const enemiesOn = (w, u, z) => w.enemiesIn(u, (z.x + z.x2) / 2, (z.y + z.y2) / 2, Math.hypot(z.x2 - z.x, z.y2 - z.y) / 2 + z.radius)
  .filter((e) => segDist(e.x, e.y, z.x, z.y, z.x2, z.y2)[0] <= z.radius + e.radius * 0.5);
/** Where a line begins and ends that a spell draws on the ground in front of the caster. */
function lineTo(u, ab, o) {
  const a = angleTo(u, o);
  const range = ab.val('range') + u.castRangeBonus;
  return { x: u.x, y: u.y, x2: u.x + Math.cos(a) * range, y2: u.y + Math.sin(a) * range, radius: ab.val('width') / 2 };
}
const foeIsFair = (w, u, t) => !t.dead && !t.invuln && !t.immune && w.vision.canSee(u.team, t);
const nearestFoe = (w, u, r) => w.enemiesIn(u, u.x, u.y, r).filter((e) => foeIsFair(w, u, e)).sort((a, b) => (b.isHero - a.isHero) || D(a, u) - D(b, u))[0];

export const ORIGINALS = {
  // --- Techies
  buried_pot: {
    cast(w, u, ab, o) {
      const laid = w.units.filter((p) => p.type === 'mine' && p.owner === u && !p.dead);
      if (laid.length >= MAX_MINES) w.kill(laid[0], null);
      const [x, y] = w.nav.nearestFree(o.x, o.y);
      const mine = new Unit(w, { kind: K.WARD, type: 'mine', name: 'Proximity Mine', team: u.team, x, y, radius: 16, vision: [250, 250], owner: u, base: { hp: 1 } });
      const r = ab.val('radius');
      const damage = ab.val('damage');
      const building = ab.val('building');
      const armed = w.time + ab.val('arm');
      const cover = { id: 'mine', until: w.time + ab.val('life'), stacks: 1, states: 0, src: u, onEnd: () => w.kill(mine, null) };
      mine.buffs.push(cover);
      mine.hitsToKill = 1;
      mine.bounty = 15;
      let blowAt = 0;
      mine.light = (fuse) => {
        if (blowAt) return;
        blowAt = w.time + fuse;
        cover.states = 0;
        mine.level = 2; // clients show the burning fuse
        mine.dirty = true;
        w.hazard(u.team, x, y, r, fuse);
        w.fx('fuse', x, y, { r, d: fuse });
      };
      mine.ai = () => {
        if (blowAt) {
          if (w.time < blowAt) return;
          w.kill(mine, null);
          w.fx('mineblast', x, y, { r });
          blowUp(w, u, x, y, r, damage, building);
        } else if (w.time >= armed) {
          if (!cover.states) {
            cover.states = F.INVIS;
            mine.dirty = true;
          }
          if (w.tick % 3 === mine.id % 3 && w.enemiesIn(mine, x, y, ab.def.v.trigger).length) mine.light(ab.def.v.fuse);
        }
      };
      w.fx('bury', x, y, { u: u.id });
      w.addUnit(mine);
    },
  },
  sticky_stew: {
    cast(w, u, ab, o) {
      const r = ab.def.radius;
      const fly = 0.45;
      w.fx('lob', u.x, u.y, { u: u.id, x: Math.round(o.x), y: Math.round(o.y), d: fly, k: 'glue' });
      w.hazard(u.team, o.x, o.y, r, fly);
      w.after(fly, () => {
        w.fx('glue', o.x, o.y, { r, d: ab.val('root') });
        hitAll(w, u, o.x, o.y, r, ab.val('damage'), (e) => addBuff(w, e, { id: 'sticky_stew', dur: ab.val('root'), states: F.ROOT, debuff: true }, u));
      });
    },
  },
  boil_over: {
    cast(w, u, ab, o) {
      u.hp = Math.max(1, u.hp * (1 - ab.val('cost') / 100));
      w.fx('blastoff', u.x, u.y, { u: u.id });
      leapTo(w, u, o.x, o.y, {
        speed: 1500, min: 0.35, h: 260,
        onLand() {
          if (u.dead) return;
          const r = ab.def.radius;
          w.fx('mineblast', u.x, u.y, { r, big: 1 });
          hitAll(w, u, u.x, u.y, r, ab.val('damage'), (e) => addBuff(w, e, { id: 'boil_over', dur: ab.val('silence'), states: F.SILENCE, debuff: true }, u));
        },
      });
    },
  },
  dinner_is_served: {
    cast(w, u, ab, o) {
      const r = ab.def.radius;
      const amount = ab.val('damage') * ultAmp(u);
      const delay = ab.val('delay');
      w.hazard(u.team, o.x, o.y, r, delay);
      w.addZone({
        type: 'charge', x: o.x, y: o.y, radius: r, team: u.team, src: u, dur: delay, reveal: true,
        onEnd() {
          w.fx('mineblast', o.x, o.y, { r, big: 2 });
          blowUp(w, u, o.x, o.y, r, amount, 35);
          for (const p of w.units) if (p.type === 'mine' && !p.dead && p.owner === u && Math.hypot(p.x - o.x, p.y - o.y) <= r + 60) p.light(0.12);
        },
      });
    },
  },

  // --- Necrophos
  spore_ring: {
    cast(w, u, ab) {
      const r = ab.def.radius;
      const amount = ab.val('damage');
      const good = ab.val('heal');
      w.fx('pulse', u.x, u.y, { r });
      // the ring needs a moment to reach the edge
      for (const e of w.enemiesIn(u, u.x, u.y, r)) w.after(D(e, u) / 1100, () => dealDamage(w, u, e, amount, 'magic', { aggro: true }));
      for (const a of w.alliesIn(u, u.x, u.y, r)) if (!a.summoned) w.after(D(a, u) / 1100, () => heal(w, u, a, good));
    },
  },
  dormancy: {
    cast(w, u, ab) {
      const dur = ab.val('duration');
      const slow = { msPct: -ab.val('slow') };
      w.fx('shroud', u.x, u.y, { u: u.id, d: dur });
      addBuff(w, u, {
        id: 'dormancy', dur, states: F.DISARM, props: { physImmune: 1, mr: -ab.val('magic'), healTaken: ab.val('heal') }, every: 0.25, firstTick: 0.02,
        onTick() {
          for (const e of w.enemiesIn(u, u.x, u.y, ab.def.radius)) addBuff(w, e, { id: 'dormancy:slow', dur: 0.5, debuff: true, props: slow }, u);
        },
      }, u);
    },
  },
  slow_decay: {
    passive: (w, u, ab) => ({
      onKill(ww, me, t) {
        const n = t.isHero ? 8 : 1;
        heal(w, me, me, ab.val('hp') * n, true);
        giveMana(me, ab.val('mp') * n);
      },
    }),
    periodic(w, u, ab) {
      // shows everybody that the aura is at work, and how far it reaches
      addBuff(w, u, { id: 'slow_decay:own', dur: 0.9, dispel: false, props: ICON }, u);
      const late = w.time - (ab.next ?? LONG_AGO);
      if (late < 0) return;
      // this runs about every quarter of a second: what one beat comes too late, the next one comes earlier
      ab.next = w.time + 0.5 - Math.min(late, 0.25);
      const part = ab.val('pct') / 200;
      for (const e of w.enemiesIn(u, u.x, u.y, ab.def.radius)) {
        if ((e.kind === K.NEUTRAL || e.kind === K.BOSS) && !e.awake) continue; // they would lose health without ever waking up
        dealDamage(w, u, e, e.maxHp * part * (e.kind === K.BOSS ? 0.3 : 1), 'magic', { noAmp: true, soft: true });
        if (e.heroic) addBuff(w, e, { id: 'slow_decay', dur: 0.9, debuff: true, dispel: false, aura: true, props: ICON }, u);
      }
    },
  },
  back_to_the_soil: {
    passive: (w, u, ab) => ({ props: { hpRegen: ab.stacks * ab.val('regen'), mpRegen: ab.stacks * ab.val('regen') } }),
    cast(w, u, ab, o) {
      const { t } = o;
      const dur = ab.val('stun');
      const per = ab.val('per') * ultAmp(u);
      w.fx('reaper', t.x, t.y, { u: t.id, d: dur });
      stun(w, u, t, dur, 'back_to_the_soil');
      w.after(dur, () => {
        if (t.dead) return;
        w.fx('reap', t.x, t.y, { u: t.id });
        dealDamage(w, u, t, (t.maxHp - t.hp) * per, 'magic', { aggro: true });
        if (!t.dead || !t.isHero) return;
        ab.stacks++;
        u.modsDirty = true;
      });
    },
  },

  // --- Ogre Magi
  firecracker: {
    cast(w, u, ab, o) {
      launchHoming(w, {
        src: u, t: o.t, speed: ab.def.speed, sprite: 'fireball',
        onHit(t) {
          w.fx('firehit', t.x, t.y, { r: 110 });
          dealDamage(w, u, t, ab.val('damage'), 'magic', { aggro: true });
          stun(w, u, t, ab.val('stun'), 'firecracker');
        },
      });
    },
  },
  treacle: {
    cast(w, u, ab, o) {
      launchHoming(w, {
        src: u, t: o.t, speed: ab.def.speed, sprite: 'flask',
        onHit(at) {
          const r = ab.def.radius;
          const props = cached(ab, 'slow', () => ({ msPct: -ab.val('slow') }));
          w.fx('ignite', at.x, at.y, { r });
          for (const e of w.enemiesIn(u, at.x, at.y, r)) {
            if (e.isHero) w.noteAggression(u, e);
            addBuff(w, e, { id: 'treacle', dur: ab.val('duration'), debuff: true, props, ...burn(w, u, ab.val('dps')) }, u);
          }
        },
      });
    },
  },
  pep_pie: {
    cast(w, u, ab, o) {
      w.fx('bloodlust', o.t.x, o.t.y, { a: u.id, u: o.t.id });
      addBuff(w, o.t, { id: 'pep_pie', dur: ab.val('duration'), props: { as: ab.val('as') + (o.t === u ? ab.val('self') : 0), msPct: ab.val('ms') } }, u);
    },
  },
  twice_lucky: {
    passive: (w, u, ab) => ({
      onCast(ww, me, used, m, o) {
        const again = AGAIN[used.id];
        if (!again) return;
        const roll = w.rng() * 100;
        const n = roll < ab.val('x4') ? 4 : roll < ab.val('x3') ? 3 : roll < ab.val('x2') ? 2 : 1;
        if (n < 2) return;
        w.fx('lucky', me.x, me.y, { u: me.id, n });
        for (let i = 1; i < n; i++) {
          w.after(ab.val('delay') * i, () => {
            const t = me.dead ? null : again(w, me, used, o.t);
            if (t) ORIGINALS[used.id].cast(w, me, used, { t });
          });
        }
      },
    }),
  },

  // --- Zeus
  skipping_spark: {
    cast(w, u, ab, o) {
      const amount = ab.val('damage');
      const hit = new Set();
      const jump = (from, t, left) => {
        hit.add(t);
        w.fx('spark', t.x, t.y, { a: from.id, b: t.id });
        dealDamage(w, u, t, amount, 'magic', { aggro: true });
        if (left <= 1) return;
        const next = w.enemiesIn(u, t.x, t.y, ab.def.radius).filter((e) => !hit.has(e) && foeIsFair(w, u, e)).sort((a, b) => D(a, t) - D(b, t))[0];
        if (next) w.after(0.13, () => { if (!next.dead) jump(t, next, left - 1); });
      };
      jump(u, o.t, ab.val('jumps'));
    },
  },
  sky_needle: {
    cast(w, u, ab, o) {
      const { t } = o;
      w.fx('needle', t.x, t.y, { u: t.id });
      w.reveals.push({ team: u.team, x: t.x, y: t.y, radius: 500, until: w.time + ab.val('sight') });
      dealDamage(w, u, t, ab.val('damage'), 'magic', { aggro: true });
      stun(w, u, t, ab.val('stun'), 'sky_needle');
    },
  },
  static_straw: {
    passive: (w, u, ab) => ({
      onCast(ww, me) {
        for (const e of w.enemiesIn(me, me.x, me.y, ab.def.radius, { heroes: true })) {
          w.fx('static', e.x, e.y, { u: e.id });
          dealDamage(w, me, e, (e.hp * ab.val('pct')) / 100, 'magic', { noAmp: true });
        }
      },
    }),
  },
  whole_sky: {
    cast(w, u, ab) {
      const amount = ab.val('damage') * ultAmp(u);
      const until = w.time + ab.val('sight');
      w.fx('skycall', u.x, u.y, { u: u.id });
      for (const e of w.units) {
        if (!e.heroic || e.team === u.team || e.dead) continue;
        w.reveals.push({ team: u.team, x: e.x, y: e.y, radius: 500, until });
        addBuff(w, e, { id: 'whole_sky', dur: ab.val('sight'), debuff: true, revealTo: u.team }, u);
        // by then his team can see where it strikes
        w.after(0.3, () => {
          if (e.dead || e.invuln) return;
          w.fx('needle', e.x, e.y, { u: e.id, big: 1 });
          dealDamage(w, u, e, amount, 'magic');
        });
      }
    },
  },

  // --- Wraith King
  hot_wax: {
    cast(w, u, ab, o) {
      launchHoming(w, {
        src: u, t: o.t, speed: ab.def.speed, sprite: 'ghostfire',
        onHit(t) {
          const held = ab.val('stun');
          w.fx('ghosthit', t.x, t.y, { u: t.id });
          dealDamage(w, u, t, ab.val('damage'), 'magic', { aggro: true });
          stun(w, u, t, held, 'hot_wax');
          addBuff(w, t, { id: 'hot_wax:burn', dur: held + ab.val('duration'), debuff: true, props: { msPct: -ab.val('slow') }, ...burn(w, u, ab.val('dps')), firstTick: held + 0.5 }, u);
        },
      });
    },
  },
  hearth_glow: {
    passive: (w, u, ab) => ({ aura: { id: 'hearth_glow', radius: ab.def.radius, team: 'ally', props: cached(ab, 'p', () => ({ lifesteal: ab.val('lifesteal') })) } }),
  },
  bright_flare: {
    passive: (w, u, ab) => ({
      crit: [ab.val('chance'), ab.val('crit')],
      onHit(ww, me, t, atk) {
        if (t.isBuilding || Math.abs(atk.crit * 100 - ab.val('crit')) > 0.5) return;
        w.fx('flare', t.x, t.y, { u: me.id, b: t.id });
        addBuff(w, t, { id: 'bright_flare', dur: ab.val('duration'), debuff: true, props: cached(ab, 'miss', () => ({ miss: ab.val('miss') })) }, me);
      },
    }),
  },
  relight: {
    secondLife(w, u, ab) {
      if (w.time < ab.cdEnd || u.mana < ab.manaCost) return 0;
      ab.cdTotal = ab.cooldown(u);
      ab.cdEnd = w.time + ab.cdTotal;
      const props = { msPct: -ab.val('slow'), as: -ab.val('slow') };
      w.fx('relight', u.x, u.y, { u: u.id, r: ab.def.radius, d: ab.val('delay') });
      for (const e of w.enemiesIn(u, u.x, u.y, ab.def.radius)) addBuff(w, e, { id: 'relight', dur: ab.val('duration'), debuff: true, props }, u);
      return ab.val('delay');
    },
  },

  // --- Tidehunter
  brine_jet: {
    cast(w, u, ab, o) {
      launchHoming(w, {
        src: u, t: o.t, speed: ab.def.speed, sprite: 'brine',
        onHit(t) {
          w.fx('splash', t.x, t.y, { r: 120 });
          dealDamage(w, u, t, ab.val('damage'), 'magic', { aggro: true });
          addBuff(w, t, { id: 'brine_jet', dur: ab.val('duration'), debuff: true, props: { msPct: -ab.val('slow'), armor: -ab.val('armor') } }, u);
        },
      });
    },
  },
  barnacled_shell: {
    passive: (w, u, ab) => ({
      props: { plate: ab.val('block') },
      onDamage(ww, me, src, amount) {
        if (!src || src.team === me.team) return;
        if (w.time - (ab.last ?? LONG_AGO) > ab.val('reset')) ab.taken = 0;
        ab.last = w.time;
        ab.taken += amount;
        if (ab.taken < ab.val('after')) return;
        ab.taken = 0;
        if (me.buffs.some((b) => b.debuff && b.dispel !== false)) w.fx('shake', me.x, me.y, { u: me.id });
        dispel(w, me);
      },
    }),
    cast(w, u, ab) {
      w.fx('harden', u.x, u.y, { u: u.id });
      addBuff(w, u, { id: 'barnacled_shell', dur: ab.val('duration'), dispel: false, props: { plate: ab.val('block'), msPct: -ab.val('slow') } }, u);
    },
  },
  claw_sweep: {
    cast(w, u, ab) {
      const r = ab.def.radius;
      const props = cached(ab, 'weak', () => ({ dmgPct: -ab.val('weak') }));
      w.fx('sweep', u.x, u.y, { u: u.id, r });
      for (const e of w.enemiesIn(u, u.x, u.y, r)) {
        performAttack(w, u, e, { instant: true, sure: true, bonus: ab.val('damage'), noCleave: true });
        addBuff(w, e, { id: 'claw_sweep', dur: ab.val('duration'), debuff: true, props }, u);
      }
    },
  },
  undertow: {
    cast(w, u, ab) {
      const [x, y, r, speed] = [u.x, u.y, ab.def.radius, ab.def.speed];
      const [amount, dur] = [ab.val('damage') * ultAmp(u), ab.val('stun')];
      const hit = new Set();
      const start = w.time;
      let front = 0;
      w.fx('tide', x, y, { r, s: speed });
      // the wave runs outwards: whoever stands behind it when it has passed is safe
      const run = () => {
        if (u.dead) return; // the tentacles go with him
        const back = front - 120;
        front = Math.min(r, speed * (w.time - start));
        for (const e of w.enemiesIn(u, x, y, front)) {
          if (hit.has(e.id) || e.immune || Math.hypot(e.x - x, e.y - y) < back) continue; // somebody immune is tried again until the wave has passed
          hit.add(e.id);
          dealDamage(w, u, e, amount, 'magic', { aggro: true });
          if (e.dead) continue;
          stun(w, u, e, dur, 'undertow');
          if (e.kind !== K.BOSS) w.fx('toss', e.x, e.y, { u: e.id, d: 0.5, h: 170 });
        }
        if (front < r) w.after(0, run);
      };
      w.after(0, run);
    },
  },

  // --- Riki
  ink_cloud: {
    cast(w, u, ab, o) {
      w.fx('lob', u.x, u.y, { u: u.id, x: Math.round(o.x), y: Math.round(o.y), d: 0.2, k: 'smoke' });
      w.addZone({
        type: 'smoke', x: o.x, y: o.y, radius: ab.def.radius, team: u.team, src: u, dur: ab.val('duration'), every: 0.25, hostile: true,
        onTick(z) {
          const props = cached(ab, 'p', () => ({ miss: ab.val('miss'), msPct: -ab.val('slow') }));
          for (const e of w.enemiesIn(u, z.x, z.y, z.radius)) addBuff(w, e, { id: 'ink_cloud', dur: 0.45, states: F.SILENCE, debuff: true, props }, u);
        },
      });
    },
  },
  tongue_snatch: {
    cast(w, u, ab, o) {
      const { t } = o;
      const speed = 1900;
      let left = D(u, t) / speed + 0.25;
      w.fx('tongue', u.x, u.y, { a: u.id, b: t.id, d: +(D(u, t) / speed).toFixed(2) });
      u.moving = false;
      u.windup = null;
      u.motion = {
        update(dt) {
          left -= dt;
          const reach = t.radius + u.radius + 18;
          const dx = t.x - Math.cos(t.facing) * reach - u.x;
          const dy = t.y - Math.sin(t.facing) * reach - u.y;
          const d = Math.hypot(dx, dy);
          const k = Math.min(1, (speed * dt) / Math.max(d, 1));
          u.x += dx * k;
          u.y += dy * k;
          return k >= 1 || left <= 0 || t.dead;
        },
        onEnd() {
          if (u.dead || t.dead || D(u, t) > 260) return;
          u.facing = Math.atan2(t.y - u.y, t.x - u.x);
          performAttack(w, u, t, { instant: true, sure: true, bonus: ab.val('bonus'), noCleave: true });
          addBuff(w, t, { id: 'tongue_snatch', dur: ab.val('duration'), debuff: true, props: { msPct: -ab.val('slow') } }, u);
          if (!u.stunned && !t.dead) giveOrder(w, u, { type: 'attack', t });
        },
      };
    },
  },
  backstab: {
    passive: (w, u, ab) => ({
      onAttack(ww, me, t, atk) {
        if (t.isBuilding || !behind(me, t)) return;
        atk.flat += me.agi * ab.val('back');
        atk.onHit = [...(atk.onHit ?? []), () => w.fx('backstab', t.x, t.y, { a: me.id, u: t.id })];
      },
    }),
  },
  change_colour: {
    passive: (w, u, ab) => ({
      onCast() { ab.shown = w.time; },
      onAttack() { ab.shown = w.time; },
    }),
    periodic(w, u, ab) {
      if (u.windup || u.channel || u.cast || w.time - (ab.shown ?? LONG_AGO) < ab.val('fade') || u.buff('change_colour')) return;
      w.fx('fadeout', u.x, u.y, { u: u.id });
      addBuff(w, u, { id: 'change_colour', states: F.INVIS | F.PHASED, breaks: true, dispel: false, onEnd: () => { ab.shown = w.time; } }, u);
    },
  },

  // --- Viper
  poison_darts: {
    passive: (w, u, ab) => ({
      onAttack(ww, me, t, atk) {
        if (!ab.on || t.isBuilding || me.mana < ab.manaCost || me.silenced) return;
        me.mana -= ab.manaCost;
        atk.sprite = 'toxin';
        atk.onHit = [...(atk.onHit ?? []), () => {
          const dps = ab.val('dps');
          addBuff(w, t, {
            id: 'poison_darts', dur: ab.val('duration'), debuff: true, maxStacks: ab.val('stacks'), props: cached(ab, 'slow', () => ({ msPct: -ab.val('slow') })),
            every: 1, firstTick: 0.5, onTick: (www, q, b) => dealDamage(w, me, q, dps * b.stacks, 'magic'),
          }, me);
        }];
      },
    }),
  },
  nettle_patch: {
    cast(w, u, ab, o) {
      const every = 0.5;
      w.addZone({
        type: 'venom', x: o.x, y: o.y, radius: ab.def.radius, team: u.team, src: u, dur: ab.val('duration'), every, hostile: true,
        onTick(z) {
          const props = cached(ab, 'p', () => ({ msPct: -ab.val('slow'), mr: -ab.val('mr') }));
          for (const e of w.enemiesIn(u, z.x, z.y, z.radius)) {
            addBuff(w, e, { id: 'nettle_patch', dur: 0.7, debuff: true, props }, u);
            dealDamage(w, u, e, ab.val('dps') * every, 'magic');
          }
        },
      });
    },
  },
  thornskin: {
    passive: (w, u, ab) => ({
      props: { mr: ab.val('mr') },
      onAttacked(ww, me, src) {
        if (src.isBuilding || src.dead || D(me, src) > ab.def.radius) return;
        addBuff(w, src, { id: 'thornskin', dur: ab.val('duration'), debuff: true, props: cached(ab, 'as', () => ({ as: -ab.val('as') })), ...burn(w, me, ab.val('dps'), 1), firstTick: 0.5 }, me);
      },
    }),
  },
  deep_thorn: {
    cast(w, u, ab, o) {
      const dps = ab.val('dps') * ultAmp(u);
      const slow = ab.val('slow');
      launchHoming(w, {
        src: u, t: o.t, speed: ab.def.speed, sprite: 'viper',
        onHit(t) {
          const every = 0.5;
          const fading = (k) => ({ msPct: -slow * k, as: -ab.val('as') * k });
          w.fx('viperhit', t.x, t.y, { u: t.id });
          addBuff(w, t, {
            id: 'deep_thorn', dur: ab.val('duration'), debuff: true, pierce: true, props: fading(1), every,
            onTick(ww, q, b) {
              b.props = fading(Math.max(0, b.until - w.time) / b.dur);
              q.dirty = true;
              dealDamage(w, u, q, dps * every, 'magic', { pierce: true, aggro: true });
            },
          }, u);
        },
      });
    },
  },

  // --- Ursa
  ground_pound: {
    cast(w, u, ab) {
      const land = () => {
        if (u.dead) return;
        const r = ab.def.radius;
        const props = { msPct: -ab.val('slow') };
        w.fx('quake', u.x, u.y, { r, c: '#d8a060' });
        hitAll(w, u, u.x, u.y, r, ab.val('damage'), (e) => addBuff(w, e, { id: 'ground_pound', dur: ab.val('duration'), debuff: true, props }, u));
      };
      if (u.states & F.ROOT) land();
      else leapTo(w, u, u.x + Math.cos(u.facing) * ab.val('hop'), u.y + Math.sin(u.facing) * ab.val('hop'), { speed: 1000, h: 90, onLand: land });
    },
  },
  frenzy: {
    cast(w, u, ab) {
      w.fx('warcry', u.x, u.y, { r: 150, c: '#ff5a3a' });
      addBuff(w, u, {
        id: 'frenzy', dur: ab.val('duration'), count: ab.val('hits'), props: { as: ab.val('as') },
        onAttack(ww, me, t, atk, b) {
          if (--b.count <= 0) removeBuff(w, me, b);
        },
      }, u);
      u.nextAttack = Math.min(u.nextAttack, w.time);
    },
  },
  open_wounds: {
    passive: (w, u, ab) => ({
      onAttack(ww, me, t, atk) {
        if (t.isBuilding) return;
        const b = t.buff('open_wounds');
        if (b?.src === me) atk.flat += b.stacks * ab.val('damage');
        atk.onHit = [...(atk.onHit ?? []), () => addBuff(w, t, { id: 'open_wounds', dur: ab.val('duration'), debuff: true, pierce: true, dispel: false, maxStacks: 50 }, me)];
      },
    }),
  },
  too_angry: {
    cast(w, u, ab) {
      dispel(w, u);
      w.fx('warcry', u.x, u.y, { r: 260, c: '#ff4a2a' });
      addBuff(w, u, { id: 'too_angry', dur: ab.val('duration'), props: { dmgTaken: -ab.val('less'), statusRes: ab.val('status') } }, u);
    },
  },

  // --- Luna
  lucent_beam: {
    cast(w, u, ab, o) {
      const { t } = o;
      w.fx('moonbeam', t.x, t.y, { u: t.id });
      dealDamage(w, u, t, ab.val('damage'), 'magic', { aggro: true });
      stun(w, u, t, ab.val('stun'), 'lucent_beam');
    },
  },
  bouncing_rings: {
    passive: (w, u, ab) => ({
      onHit(ww, me, t, atk) {
        if (t.isBuilding || atk.o.instant) return;
        const hit = new Set([t]);
        const bounce = (from, amount, left) => {
          const next = w.enemiesIn(me, from.x, from.y, ab.def.radius).filter((e) => !hit.has(e) && w.vision.canSee(me.team, e)).sort((a, b) => D(a, from) - D(b, from))[0];
          if (!next) return;
          hit.add(next);
          launchHoming(w, {
            src: me, x: from.x, y: from.y, t: next, speed: 1000, sprite: 'glaive',
            onHit(q) {
              dealDamage(w, me, q, amount, 'physical', { noAmp: true });
              if (left > 1) bounce(q, (amount * ab.val('keep')) / 100, left - 1);
            },
          });
        };
        bounce(t, (atk.raw * ab.val('keep')) / 100, ab.val('bounces'));
      },
    }),
  },
  lunar_blessing: {
    passive(w, u, ab) {
      u.visionRange = [VISION[K.HERO][0], VISION[K.HERO][1] + ab.val('night')];
      return { aura: { id: 'lunar_blessing', radius: ab.def.radius, team: 'ally', props: cached(ab, 'p', () => ({ dmg: ab.val('damage') })) } };
    },
  },
  curtain_call: {
    cast(w, u, ab) {
      const every = ab.val('every');
      const amount = ab.val('damage') * ultAmp(u);
      const hits = new Map();
      w.fx('eclipse', u.x, u.y, { u: u.id, r: ab.def.radius });
      addBuff(w, u, {
        id: 'curtain_call', dur: ab.val('rings') * every + 0.05, count: ab.val('rings'), every, firstTick: 0.1, dispel: false,
        onTick(ww, me, b) {
          b.count--;
          const fair = w.enemiesIn(me, me.x, me.y, ab.def.radius).filter((e) => (hits.get(e) ?? 0) < ab.val('max') && w.vision.canSee(me.team, e));
          const heroes = fair.filter((e) => e.isHero);
          const from = heroes.length && w.rng() < 0.65 ? heroes : fair;
          const t = from[Math.floor(w.rng() * from.length)];
          if (!t) return;
          hits.set(t, (hits.get(t) ?? 0) + 1);
          w.fx('moonbeam', t.x, t.y, { u: t.id });
          dealDamage(w, me, t, amount, 'magic', { aggro: true });
        },
      }, u);
    },
  },

  // --- Witch Doctor
  paralyzing_cask: {
    cast(w, u, ab, o) {
      const hits = new Map(); // how often it has hit everybody
      const fly = (from, to, n) => launchHoming(w, {
        src: u, x: from.x, y: from.y, t: to, speed: ab.def.speed, sprite: 'cask',
        onHit(t) {
          hits.set(t, (hits.get(t) ?? 0) + 1);
          w.fx('cask', t.x, t.y, { u: t.id });
          dealDamage(w, u, t, ab.val('damage') + ab.val('more') * n, 'magic', { aggro: true });
          stun(w, u, t, ab.val('stun'), 'paralyzing_cask');
          if (n >= ab.val('bounces')) return;
          // on to whoever had the least of it, heroes first, never twice in a row to the same one
          const next = w.enemiesIn(u, t.x, t.y, ab.def.radius).filter((e) => e !== t && !e.summoned && foeIsFair(w, u, e))
            .sort((a, b) => (hits.get(a) ?? 0) - (hits.get(b) ?? 0) || b.heroic - a.heroic || D(a, t) - D(b, t))[0];
          if (next) w.after(0.1, () => { if (!next.dead) fly(t, next, n + 1); });
        },
      });
      fly(u, o.t, 0);
    },
  },
  voodoo_restoration: {
    toggle(w, u, ab, on) {
      if (!on) {
        removeBuffById(w, u, 'voodoo_restoration');
        return;
      }
      const every = 0.25;
      addBuff(w, u, {
        id: 'voodoo_restoration', every, dispel: false,
        onTick(ww, me, b) {
          const cost = ab.val('drain') * every;
          if (u.mana < cost) {
            ab.on = false;
            removeBuff(w, u, b);
            return;
          }
          u.mana -= cost;
          for (const a of w.alliesIn(u, u.x, u.y, ab.def.radius)) {
            if (a.summoned) continue;
            heal(w, u, a, ab.val('heal') * every, true);
            if (a !== u) addBuff(w, a, { id: 'voodoo_restoration:heal', dur: 0.6, dispel: false, props: ICON }, u);
          }
        },
      }, u);
    },
  },
  maledict: {
    cast(w, u, ab, o) {
      w.fx('maledict', o.x, o.y, { r: ab.def.radius });
      for (const e of w.enemiesIn(u, o.x, o.y, ab.def.radius, { heroes: true })) {
        if (e.immune) continue;
        const before = e.hp;
        const every = ab.val('every');
        let n = 0;
        w.noteAggression(u, e);
        addBuff(w, e, {
          id: 'maledict', dur: ab.val('duration') + 0.05, debuff: true, dispel: false, count: ab.val('duration') / every, every: 1, firstTick: 1,
          onTick(ww, t, b) {
            dealDamage(w, u, t, ab.val('dps'), 'magic');
            if (++n % every || t.dead) return;
            b.count--;
            w.fx('curse', t.x, t.y, { u: t.id });
            dealDamage(w, u, t, ((before - t.hp) * ab.val('burst')) / 100, 'magic', { aggro: true });
          },
        }, u);
      }
    },
  },
  death_ward: {
    cast(w, u, ab, o) {
      const [x, y] = w.nav.nearestFree(o.x, o.y);
      const r = ab.val('radius');
      const damage = ab.val('damage') * ultAmp(u);
      const ward = new Unit(w, { kind: K.WARD, type: 'death_ward', name: 'Death Ward', team: u.team, x, y, facing: u.facing, radius: 18, vision: [r, r], owner: u, base: { hp: 1, range: r } });
      ward.buffs.push({ id: 'ward', until: Infinity, stacks: 1, states: F.INVULN, src: u });
      ward.recalc();
      const inReach = (e) => e.heroic && e.team !== u.team && !e.dead && !e.invuln && w.vision.canSee(u.team, e) && D(e, ward) <= r + e.radius * 0.5;
      let chosen = null;
      w.fx('deathward', x, y, { u: ward.id, r });
      w.addUnit(ward);
      return {
        dur: ab.def.channel, every: ab.val('every'),
        /** Attack orders go to the ward and do not end the channel. */
        onOrder(q) {
          if (q.type !== 'attack' || !q.t.heroic || q.t.team === u.team) return false;
          chosen = q.t;
          return true;
        },
        onTick() {
          const t = chosen && inReach(chosen) ? chosen : w.units.filter(inReach).sort((a, b) => D(a, ward) - D(b, ward))[0];
          if (!t) return true;
          ward.facing = Math.atan2(t.y - ward.y, t.x - ward.x);
          launchHoming(w, {
            src: ward, t, speed: ab.def.speed, sprite: 'wardshot',
            onHit(e) {
              if (w.rng() < e.evasion / 2) w.ev(['m', e.id, 0], e.x, e.y); // it is twice as sure as other attacks
              else dealDamage(w, u, e, damage, 'pure', { pierce: true, noAmp: true, aggro: true });
            },
          });
          return true;
        },
        onEnd: () => w.kill(ward, null),
      };
    },
  },

  // --- Jakiro
  dual_breath: {
    cast(w, u, ab, o) {
      const { x, y } = u;
      const angle = angleTo(u, o);
      const { speed, width, widen } = ab.def;
      const range = ab.val('range') + u.castRangeBonus;
      const dur = ab.val('duration');
      const filter = (t) => t.team !== u.team && t.kind !== K.WARD;
      launchLinear(w, {
        src: u, x, y, angle, speed, range, width, widen, sprite: 'icebreath', filter,
        onUnit(t) {
          if (t.isHero) w.noteAggression(u, t);
          addBuff(w, t, { id: 'dual_breath:ice', dur, debuff: true, props: { msPct: -ab.val('slow'), as: -ab.val('slow') } }, u);
        },
      });
      w.after(ab.val('gap'), () => launchLinear(w, {
        src: u, x, y, angle, speed, range, width, widen, sprite: 'firebreath', filter,
        onUnit(t) { addBuff(w, t, { id: 'dual_breath', dur: dur + 0.05, debuff: true, ...burn(w, u, ab.val('dps')) }, u); },
      }));
    },
  },
  ice_path: {
    cast(w, u, ab, o) {
      const hit = new Set();
      const delay = ab.val('delay');
      const from = w.time + delay;
      const line = lineTo(u, ab, o);
      w.hazard(u.team, line.x, line.y, line.radius, delay, line);
      w.addZone({
        type: 'icepath', ...line, team: u.team, src: u, dur: delay + ab.val('duration'), every: 0.1, hostile: true,
        onTick(z) {
          if (w.time < from) return;
          for (const e of enemiesOn(w, u, z)) {
            if (hit.has(e) || e.immune) continue;
            hit.add(e);
            w.fx('icehit', e.x, e.y, { u: e.id });
            dealDamage(w, u, e, ab.val('damage'), 'magic', { aggro: true });
            stun(w, u, e, ab.val('stun'), 'ice_path');
          }
        },
      });
    },
  },
  liquid_fire: {
    passive: (w, u, ab) => ({
      onAttack(ww, me, t, atk) {
        if (!ab.on || w.time < ab.cdEnd || me.mana < ab.manaCost || me.silenced || t.team === me.team || t.kind === K.WARD) return;
        me.mana -= ab.manaCost;
        ab.cdTotal = ab.cooldown(me);
        ab.cdEnd = w.time + ab.cdTotal;
        atk.sprite = 'liquidfire';
        atk.onHit = [...(atk.onHit ?? []), () => {
          const r = ab.def.radius;
          const props = { as: -ab.val('as') };
          const set = (e, dps, o) => addBuff(w, e, { id: 'liquid_fire', dur: ab.val('duration') + 0.05, debuff: true, props, ...burn(w, me, dps, 0.5, o) }, me);
          w.fx('liquidfire', t.x, t.y, { r });
          for (const e of w.enemiesIn(me, t.x, t.y, r)) {
            if (e.isHero) w.noteAggression(me, e);
            set(e, ab.val('dps'));
          }
          for (const b of w.buildings) if (!b.dead && !b.locked && b.team !== me.team && D(b, t) - b.radius <= r) set(b, (ab.val('dps') * ab.val('building')) / 100, { building: true });
        }];
      },
    }),
  },
  macropyre: {
    cast(w, u, ab, o) {
      const dps = ab.val('dps') * ultAmp(u);
      w.addZone({
        type: 'macropyre', ...lineTo(u, ab, o), team: u.team, src: u, dur: ab.val('duration'), every: 0.25, hostile: true,
        onTick(z) {
          for (const e of enemiesOn(w, u, z)) {
            if (e.isHero && !e.buff('macropyre')) w.noteAggression(u, e);
            addBuff(w, e, { id: 'macropyre', dur: ab.val('linger'), debuff: true, aura: true, ...burn(w, u, dps), firstTick: 0.05 }, u);
          }
        },
      });
    },
  },
};
