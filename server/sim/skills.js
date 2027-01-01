// Behaviour of the hero abilities; the twelve heroes of shared/originals.js have theirs in originals.js. Numbers live in
// shared/heroes.js and shared/originals.js.
//
// cast(w, u, ab, o)    runs when the cast finishes; o has { t } or { x, y }. May return a channel:
//                      { dur, every, onTick() -> false to stop, onEnd(completed), onOrder(order) -> true if the order is
//                      meant for the channel; every other one ends it }
// passive(w, u, ab)    returns a permanent modifier { props, crit, aura, hooks... }
// toggle(w, u, ab, on) for toggles; periodic(w, u, ab) runs four times per second
import { F, K, LONG_AGO } from '../../shared/constants.js';
import { angleDiff, segDist } from '../../shared/util.js';
import { addBuff, dispel, removeBuff, removeBuffById } from './buffs.js';
import { blinkTo, dealDamage, giveMana, heal, knockback, launchHoming, launchLinear, performAttack } from './combat.js';
import { giveOrder } from './orders.js';
import { ORIGINALS } from './originals.js';
import { angleTo, cached, hexUnit, stun } from './skillkit.js';
import { Unit } from './unit.js';

export const SKILLS = {
  // --- Axe --------------------------------------------------------------------------------------
  warlords_taunt: {
    cast(w, u, ab) {
      const dur = ab.val('duration');
      w.fx('taunt', u.x, u.y, { r: ab.def.radius, u: u.id });
      for (const e of w.enemiesIn(u, u.x, u.y, ab.def.radius)) {
        e.interrupt();
        addBuff(w, e, { id: 'warlords_taunt', dur, states: F.TAUNT, debuff: true, pierce: true, dispel: false }, u);
      }
      addBuff(w, u, { id: 'warlords_taunt:armor', dur, props: { armor: ab.val('armor') } }, u);
    },
  },
  blood_hunger: {
    cast(w, u, ab, o) {
      const dps = ab.val('dps');
      w.fx('hunger', o.t.x, o.t.y, { u: o.t.id, s: u.id });
      addBuff(w, o.t, {
        id: 'blood_hunger', dur: ab.val('duration'), debuff: true, props: { msPct: -ab.val('slow') }, every: 1,
        onTick: (ww, t) => dealDamage(w, u, t, dps, 'magic'),
      }, u);
    },
  },
  whirling_axe: {
    passive: (w, u, ab) => ({
      onAttacked(ww, me, src) {
        if (src.isBuilding || ++ab.stacks < ab.val('attacks') || w.time < (ab.icd ?? LONG_AGO)) return;
        ab.stacks = 0;
        ab.icd = w.time + 0.3;
        w.fx('spin', me.x, me.y, { r: ab.def.radius, u: me.id });
        for (const e of w.enemiesIn(me, me.x, me.y, ab.def.radius)) dealDamage(w, me, e, ab.val('damage'), 'physical');
      },
    }),
  },
  headsman: {
    cast(w, u, ab, o) {
      const { t } = o;
      const kill = t.hp < ab.val('threshold') && !t.immuneToExecute;
      w.fx('chop', t.x, t.y, { u: t.id, s: u.id, k: kill ? 1 : 0 });
      if (!kill) {
        dealDamage(w, u, t, ab.val('damage'), 'magic', { pierce: true });
        return;
      }
      w.ev(['d', t.id, Math.round(t.hp), 2, 1, u.id], t.x, t.y);
      u.player.stats.heroDamage += t.isHero ? t.hp : 0;
      t.hp = 0;
      w.kill(t, u);
      if (t.isHero) {
        ab.cdEnd = w.time;
        for (const a of w.alliesIn(u, u.x, u.y, 900, { heroes: true })) {
          addBuff(w, a, { id: 'headsman', dur: 6, props: { msPct: ab.val('haste') } }, u);
        }
      }
    },
  },

  // --- Pudge ------------------------------------------------------------------------------------
  chain_hook: {
    cast(w, u, ab, o) {
      const speed = ab.def.speed;
      launchLinear(w, {
        src: u, x: u.x, y: u.y, angle: angleTo(u, o), speed, range: ab.val('range') + u.castRangeBonus, width: ab.def.width, sprite: 'hook',
        filter: (t) => t.kind !== K.WARD && t.kind !== K.COURIER && !t.summoned && t.kind !== K.BOSS,
        onUnit(t) {
          if (t.team !== u.team) dealDamage(w, u, t, ab.val('damage'), 'pure', { pierce: true, aggro: true });
          if (t.dead) return true;
          const d = Math.hypot(t.x - u.x, t.y - u.y);
          w.fx('hooked', t.x, t.y, { a: u.id, b: t.id, d: d / speed });
          t.interrupt();
          let left = d / speed + 0.4;
          t.motion = {
            update(dt) {
              left -= dt;
              const dx = u.x - t.x;
              const dy = u.y - t.y;
              const dd = Math.hypot(dx, dy);
              if (dd < 105 || left <= 0) return true;
              const step = Math.min(speed * dt, dd - 95);
              t.x += (dx / dd) * step;
              t.y += (dy / dd) * step;
              return false;
            },
          };
          return true;
        },
      });
    },
  },
  rot_cloud: {
    toggle(w, u, ab, on) {
      if (!on) {
        removeBuffById(w, u, 'rot_cloud');
        return;
      }
      addBuff(w, u, {
        id: 'rot_cloud', every: 0.25, dispel: false,
        onTick() {
          const dmg = ab.val('dps') * 0.25;
          dealDamage(w, u, u, dmg, 'magic', { nonLethal: true, noAmp: true });
          const props = cached(ab, 'slow', () => ({ msPct: -ab.val('slow') }));
          for (const e of w.enemiesIn(u, u.x, u.y, ab.def.radius)) {
            dealDamage(w, u, e, dmg, 'magic');
            addBuff(w, e, { id: 'rot_cloud:slow', dur: 0.6, debuff: true, props }, u);
          }
        },
      }, u);
    },
  },
  thick_hide: {
    passive: (w, u, ab) => ({ props: { mr: ab.val('mr'), str: ab.stacks * ab.val('str') } }),
  },
  devour: {
    cast(w, u, ab, o) {
      const { t } = o;
      const every = 0.5;
      stun(w, u, t, ab.def.channel + 0.1, 'devour', true);
      w.fx('devour', t.x, t.y, { a: u.id, b: t.id, d: ab.def.channel });
      return {
        dur: ab.def.channel, every,
        onTick() {
          if (t.dead || Math.hypot(t.x - u.x, t.y - u.y) > 380) return false;
          const done = dealDamage(w, u, t, (ab.val('dps') + u.str * ab.val('strMul')) * every, 'magic', { pierce: true, aggro: true });
          heal(w, u, u, done);
          return !t.dead;
        },
        onEnd: () => removeBuffById(w, t, 'devour'),
      };
    },
  },

  // --- Sven -------------------------------------------------------------------------------------
  storm_hammer: {
    cast(w, u, ab, o) {
      launchHoming(w, {
        src: u, t: o.t, speed: ab.def.speed, sprite: 'hammer',
        onHit(t) {
          w.fx('blast', t.x, t.y, { r: ab.def.radius, c: '#6fb0ff' });
          for (const e of w.enemiesIn(u, t.x, t.y, ab.def.radius)) {
            dealDamage(w, u, e, ab.val('damage'), 'magic', { aggro: true });
            stun(w, u, e, ab.val('stun'), 'storm_hammer');
          }
        },
      });
    },
  },
  great_cleave: { passive: (w, u, ab) => ({ props: { cleave: ab.val('cleave') } }) },
  war_cry: {
    cast(w, u, ab) {
      w.fx('warcry', u.x, u.y, { r: ab.def.radius, c: '#f0c060' });
      const props = { armor: ab.val('armor'), msPct: ab.val('ms') };
      for (const a of w.alliesIn(u, u.x, u.y, ab.def.radius, { heroes: true })) addBuff(w, a, { id: 'war_cry', dur: ab.val('duration'), props }, u);
    },
  },
  gods_might: {
    cast(w, u, ab) {
      w.fx('warcry', u.x, u.y, { r: 260, c: '#ff5040' });
      addBuff(w, u, { id: 'gods_might', dur: ab.val('duration'), props: { dmgPct: ab.val('dmgPct') } }, u);
    },
  },

  // --- Earthshaker ------------------------------------------------------------------------------
  fissure: {
    cast(w, u, ab, o) {
      const a = angleTo(u, o);
      const range = ab.val('range') + u.castRangeBonus;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const x0 = u.x + dx * 90;
      const y0 = u.y + dy * 90;
      const x1 = u.x + dx * range;
      const y1 = u.y + dy * range;
      for (const e of w.units.slice()) {
        if (e.dead || e.team === u.team || e.untargetable || segDist(e.x, e.y, u.x, u.y, x1, y1)[0] > ab.def.width / 2 + e.radius) continue;
        dealDamage(w, u, e, ab.val('damage'), 'magic', { aggro: true });
        stun(w, u, e, ab.val('stun'), 'fissure');
      }
      const cells = new Set();
      for (let s = 0; s <= range - 90; s += 20) {
        for (const off of [-18, 18]) {
          const c = w.nav.cellAt(x0 + dx * s - dy * off, y0 + dy * s + dx * off);
          if (c >= 0) cells.add(c);
        }
      }
      const list = [...cells];
      w.nav.block(list);
      for (const e of w.units) if (!e.dead && !e.flying && !e.motion && w.nav.blockedAt(e.x, e.y)) [e.x, e.y] = w.nav.nearestFree(e.x, e.y);
      w.addZone({
        type: 'fissure', x: x0, y: y0, x2: x1, y2: y1, radius: 60, team: u.team, src: u, dur: ab.val('wall'),
        onEnd: () => w.nav.unblock(list),
      });
    },
  },
  titan_grip: {
    cast(w, u, ab) {
      const pct = ab.val('dmgPct');
      w.fx('warcry', u.x, u.y, { r: 160, c: '#e0a050' });
      addBuff(w, u, {
        id: 'titan_grip', dur: ab.val('duration'), props: { range: ab.val('bonusRange') },
        onAttack(ww, me, t, atk, b) {
          atk.dmg += (me.baseDmg * pct) / 100;
          atk.onHit = [...(atk.onHit ?? []), () => w.fx('blast', t.x, t.y, { r: 110, c: '#e0a050' })];
          removeBuff(w, me, b);
        },
      }, u);
    },
  },
  aftershock: {
    passive: (w, u, ab) => ({
      onCast(ww, me) {
        w.fx('quake', me.x, me.y, { r: ab.def.radius, c: '#c08a50' });
        for (const e of w.enemiesIn(me, me.x, me.y, ab.def.radius)) {
          dealDamage(w, me, e, ab.val('damage'), 'magic', { aggro: true });
          stun(w, me, e, ab.val('stun'), 'aftershock');
        }
      },
    }),
  },
  echo_slam: {
    cast(w, u, ab) {
      const list = w.enemiesIn(u, u.x, u.y, ab.def.radius);
      const total = list.reduce((s, e) => s + (e.isHero ? 2 : 1), 0);
      w.fx('quake', u.x, u.y, { r: ab.def.radius, c: '#ffb060', big: 1 });
      for (const e of list) {
        const others = total - (e.isHero ? 2 : 1);
        dealDamage(w, u, e, ab.val('damage') + ab.val('echo') * others, 'magic', { aggro: true });
      }
    },
  },

  // --- Juggernaut -------------------------------------------------------------------------------
  blade_storm: {
    cast(w, u, ab) {
      const every = 0.25;
      dispel(w, u);
      addBuff(w, u, {
        id: 'blade_storm', dur: ab.val('duration'), states: F.IMMUNE | F.SPIN | F.DISARM, every,
        onTick() {
          for (const e of w.enemiesIn(u, u.x, u.y, ab.def.radius)) dealDamage(w, u, e, ab.val('dps') * every, 'magic', { aggro: true });
        },
      }, u);
    },
  },
  healing_totem: {
    cast(w, u, ab) {
      const t = new Unit(w, {
        kind: K.SUMMON, type: 'totem', name: 'Healing Ward', team: u.team, x: u.x + 60, y: u.y, radius: 18, owner: u,
        base: { hp: 4, ms: 380 },
      });
      t.hitsToKill = 4;
      t.states |= F.IMMUNE;
      t.buffs.push({ id: 'totem', until: w.time + ab.val('duration'), stacks: 1, states: F.IMMUNE, src: u, onEnd: () => w.kill(t, null) });
      t.auraRadius = ab.def.radius;
      let next = 0;
      t.ai = (dt) => {
        if (!u.dead && Math.hypot(u.x - t.x, u.y - t.y) > 130) w.steer(t, u.x, u.y, 110, dt);
        else t.moving = false;
        if (w.time < next) return;
        next = w.time + 0.5;
        for (const a of w.alliesIn(t, t.x, t.y, ab.def.radius)) if (!a.summoned) heal(w, u, a, (a.maxHp * ab.val('heal') * 0.5) / 100, true);
      };
      w.addUnit(t);
    },
  },
  blade_dance: { passive: (w, u, ab) => ({ crit: [ab.val('chance'), ab.val('crit')] }) },
  omnislash: {
    cast(w, u, ab, o) {
      let left = ab.val('slashes');
      let next = o.t;
      u.omni = true;
      addBuff(w, u, {
        id: 'omnislash', dur: left * 0.24 + 0.3, states: F.INVULN, every: 0.24, firstTick: 0.02, dispel: false,
        onTick(ww, me, b) {
          if (!next || next.dead) {
            const pool = w.enemiesIn(u, u.x, u.y, ab.def.radius).filter((e) => w.vision.canSee(u.team, e));
            const heroes = pool.filter((e) => e.isHero);
            const from = heroes.length && w.rng() < 0.7 ? heroes : pool;
            next = from[Math.floor(w.rng() * from.length)];
          }
          if (!next || left <= 0) {
            removeBuff(w, u, b, true);
            return;
          }
          left--;
          const t = next;
          next = null;
          const a = w.rng() * Math.PI * 2;
          const sx = u.x;
          const sy = u.y;
          blinkTo(w, u, t.x + Math.cos(a) * 85, t.y + Math.sin(a) * 85);
          u.facing = Math.atan2(t.y - u.y, t.x - u.x);
          w.fx('slash', t.x, t.y, { a: +a.toFixed(2), x0: Math.round(sx), y0: Math.round(sy) });
          performAttack(w, u, t, { instant: true, sure: true, bonus: ab.val('bonus'), noCleave: true });
        },
        onEnd() {
          u.omni = false;
        },
      }, u);
    },
  },

  // --- Sniper -----------------------------------------------------------------------------------
  grapeshot: {
    cast(w, u, ab, o) {
      const every = 0.5;
      w.fx('volleyup', u.x, u.y, { x: Math.round(o.x), y: Math.round(o.y) });
      w.addZone({
        type: 'grapeshot', x: o.x, y: o.y, radius: ab.val('radius'), team: u.team, src: u, dur: ab.val('duration'), every, reveal: true, hostile: true,
        onTick(z) {
          const props = cached(ab, 'slow', () => ({ msPct: -ab.val('slow') }));
          for (const e of w.enemiesIn(u, z.x, z.y, z.radius)) {
            const b = e.buff('grapeshot');
            if (b?.src === u && w.time < b.again) continue; // already hurt by another cloud
            addBuff(w, e, { id: 'grapeshot', dur: 0.7, debuff: true, props, again: w.time + every - 0.05 }, u);
            dealDamage(w, u, e, ab.val('dps') * every, 'magic');
          }
        },
      });
    },
  },
  headshot: {
    passive: (w, u, ab) => ({
      onAttack(ww, me, t, atk) {
        if (t.isBuilding || w.rng() * 100 >= ab.val('chance')) return;
        atk.flat += ab.val('damage');
        atk.onHit = [...(atk.onHit ?? []), () => {
          addBuff(w, t, { id: 'headshot', dur: ab.val('duration'), debuff: true, props: cached(ab, 'slow', () => ({ msPct: -ab.val('slow') })) }, me);
        }];
      },
    }),
  },
  eagle_eye: { passive: (w, u, ab) => ({ props: { range: ab.val('range') } }) },
  assassinate: {
    cast(w, u, ab, o) {
      launchHoming(w, {
        src: u, t: o.t, speed: ab.def.speed, sprite: 'snipe',
        onHit(t) {
          w.fx('blast', t.x, t.y, { r: 90, c: '#ff7050' });
          dealDamage(w, u, t, ab.val('damage'), 'magic', { aggro: true });
          stun(w, u, t, 0.4, 'assassinate');
        },
      });
    },
  },

  // --- Phantom Assassin -------------------------------------------------------------------------
  shadow_dagger: {
    cast(w, u, ab, o) {
      const pct = ab.val('pct') / 100;
      launchHoming(w, {
        src: u, t: o.t, speed: ab.def.speed, sprite: 'dagger',
        onHit(t) {
          addBuff(w, t, { id: 'shadow_dagger', dur: ab.val('duration'), debuff: true, props: { msPct: -ab.val('slow') } }, u);
          performAttack(w, u, t, { instant: true, sure: true, pct, bonus: ab.val('base') / pct, noCleave: true });
        },
      });
    },
  },
  phantom_strike: {
    cast(w, u, ab, o) {
      const { t } = o;
      const a = Math.atan2(u.y - t.y, u.x - t.x);
      const reach = t.radius + u.radius + 20;
      w.fx('blinkout', u.x, u.y, { c: '#9a80ff' });
      blinkTo(w, u, t.x + Math.cos(a) * reach, t.y + Math.sin(a) * reach);
      w.fx('blinkin', u.x, u.y, { c: '#9a80ff' });
      if (t.team === u.team) return;
      addBuff(w, u, { id: 'phantom_strike', dur: ab.val('duration'), props: { as: ab.val('as') } }, u);
      u.nextAttack = w.time;
      giveOrder(w, u, { type: 'attack', t });
    },
  },
  blur: { passive: (w, u, ab) => ({ props: { evasion: ab.val('evasion') } }) },
  deaths_kiss: { passive: (w, u, ab) => ({ crit: [ab.val('chance'), ab.val('crit')] }) },

  // --- Drow Ranger ------------------------------------------------------------------------------
  frost_arrows: {
    passive: (w, u, ab) => ({
      onAttack(ww, me, t, atk) {
        if (!ab.on || t.isBuilding || me.mana < ab.manaCost || me.silenced) return;
        me.mana -= ab.manaCost;
        atk.flat += ab.val('damage');
        atk.sprite = 'frostarrow';
        atk.onHit = [...(atk.onHit ?? []), () => {
          addBuff(w, t, { id: 'frost_arrows', dur: ab.val('duration'), debuff: true, props: cached(ab, 'slow', () => ({ msPct: -ab.val('slow') })) }, me);
        }];
      },
    }),
  },
  gust: {
    cast(w, u, ab, o) {
      const a = angleTo(u, o);
      const range = ab.val('range');
      launchLinear(w, {
        src: u, x: u.x, y: u.y, angle: a, speed: ab.def.speed, range, width: ab.def.width, sprite: 'gust',
        filter: (t) => t.team !== u.team && t.kind !== K.WARD,
        onUnit(t) {
          if (t.immune) return false;
          addBuff(w, t, { id: 'gust', dur: ab.val('silence'), states: F.SILENCE, debuff: true }, u);
          if (t.isHero) w.noteAggression(u, t);
          const near = 1 - Math.min(1, Math.hypot(t.x - u.x, t.y - u.y) / range);
          if (t.kind !== K.BOSS) knockback(w, t, a, ab.val('knock') * (0.35 + 0.65 * near), 0.35);
          return false;
        },
      });
    },
  },
  multishot: {
    cast(w, u, ab, o) {
      const a = angleTo(u, o);
      const half = ((ab.def.cone / 2) * Math.PI) / 180;
      const props = { msPct: -40 };
      w.fx('volley', u.x, u.y, { u: u.id, a: +a.toFixed(3), r: ab.val('range'), h: +half.toFixed(3) });
      for (const e of w.enemiesIn(u, u.x, u.y, ab.val('range'))) {
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d > 90 && Math.abs(angleDiff(a, Math.atan2(e.y - u.y, e.x - u.x))) > half) continue;
        w.after(d / 1900, () => {
          if (e.dead || u.dead) return;
          performAttack(w, u, e, { instant: true, pct: ab.val('pct') / 100, noCleave: true });
          addBuff(w, e, { id: 'multishot', dur: 1.5, debuff: true, props }, u);
        });
      }
    },
  },
  marksmanship: {
    passive: (w, u, ab) => ({
      onAttack(ww, me, t, atk) {
        if (!ab.on || t.isBuilding || w.rng() * 100 >= ab.val('chance')) return;
        atk.flat += ab.val('damage');
        atk.pureHit = true;
        atk.onHit = [...(atk.onHit ?? []), () => w.fx('blast', t.x, t.y, { r: 70, c: '#7fffd0' })];
      },
    }),
    periodic(w, u, ab) {
      ab.on = !w.heroes.some((h) => h.team !== u.team && !h.dead && Math.hypot(h.x - u.x, h.y - u.y) < ab.def.radius);
    },
  },

  // --- Crystal Maiden ---------------------------------------------------------------------------
  frost_nova: {
    cast(w, u, ab, o) {
      w.fx('nova', o.x, o.y, { r: ab.def.radius, c: '#8fd8ff' });
      const s = ab.val('slow');
      for (const e of w.enemiesIn(u, o.x, o.y, ab.def.radius)) {
        dealDamage(w, u, e, ab.val('damage'), 'magic', { aggro: true });
        addBuff(w, e, { id: 'frost_nova', dur: ab.val('duration'), debuff: true, props: { msPct: -s, as: -s } }, u);
      }
    },
  },
  frostbite: {
    cast(w, u, ab, o) {
      const { t } = o;
      const dur = ab.val('root') * (t.isHero || t.kind === K.BOSS ? 1 : 3);
      const every = 0.5;
      const per = (ab.val('damage') / ab.val('root')) * every;
      w.fx('frostbite', t.x, t.y, { u: t.id, d: dur });
      addBuff(w, t, {
        id: 'frostbite', dur, states: F.ROOT | F.DISARM, debuff: true, every, firstTick: 0.1,
        onTick: () => dealDamage(w, u, t, per, 'magic', { aggro: true }),
      }, u);
    },
  },
  arcane_aura: {
    periodic(w, u, ab) {
      if (w.tick % 30 >= 8) return;
      const self = cached(ab, 'self', () => ({ mpRegen: ab.val('self') }));
      const other = cached(ab, 'allies', () => ({ mpRegen: ab.val('allies') }));
      for (const h of w.heroes) {
        if (h.team === u.team && !h.dead) addBuff(w, h, { id: 'arcane_aura', dur: 1.6, props: h === u ? self : other }, u);
      }
    },
  },
  blizzard: {
    cast(w, u, ab) {
      const r = ab.def.radius;
      const slow = { msPct: -ab.val('slow'), as: -30 };
      const amp = 1 + (u.ultAmp || 0) / 100;
      const size = 290; // of one explosion
      addBuff(w, u, { id: 'blizzard', dur: ab.def.channel, props: { armor: ab.val('armor') } }, u);
      const zone = w.addZone({ type: 'blizzard', x: u.x, y: u.y, radius: r, team: u.team, src: u, dur: ab.def.channel, hostile: true });
      let n = 0;
      return {
        dur: ab.def.channel, every: 0.12,
        onTick() {
          if (n++ % 3 === 0) for (const e of w.enemiesIn(u, u.x, u.y, r)) addBuff(w, e, { id: 'blizzard:slow', dur: 0.9, debuff: true, props: slow }, u);
          // explosions walk around the circle so that no spot is safe for long
          const a = (n * 2.399963) % (Math.PI * 2);
          const d = 150 + Math.sqrt(w.rng()) * (r - 230);
          const x = u.x + Math.cos(a) * d;
          const y = u.y + Math.sin(a) * d;
          w.fx('icicle', x, y, { r: size });
          for (const e of w.enemiesIn(u, x, y, size)) dealDamage(w, u, e, ab.val('damage') * amp, 'magic', { aggro: true });
          return true;
        },
        onEnd() {
          zone.until = 0;
          removeBuffById(w, u, 'blizzard');
        },
      };
    },
  },

  // --- Lina -------------------------------------------------------------------------------------
  flame_wave: {
    cast(w, u, ab, o) {
      launchLinear(w, {
        src: u, x: u.x, y: u.y, angle: angleTo(u, o), speed: ab.def.speed, range: ab.val('range') + u.castRangeBonus, width: ab.def.width, sprite: 'flamewave',
        filter: (t) => t.team !== u.team && t.kind !== K.WARD,
        onUnit(t) {
          dealDamage(w, u, t, ab.val('damage'), 'magic', { aggro: true });
          return false;
        },
      });
    },
  },
  pillar_of_flame: {
    cast(w, u, ab, o) {
      const r = ab.def.radius;
      const delay = ab.val('delay');
      w.hazard(u.team, o.x, o.y, r, delay);
      w.fx('warn', o.x, o.y, { r, d: delay, c: '#ff8a30' });
      w.after(delay, () => {
        w.fx('pillar', o.x, o.y, { r });
        for (const e of w.enemiesIn(u, o.x, o.y, r)) {
          dealDamage(w, u, e, ab.val('damage'), 'magic', { aggro: true });
          stun(w, u, e, ab.val('stun'), 'pillar_of_flame');
        }
      });
    },
  },
  fiery_soul: {
    passive: (w, u, ab) => ({
      onCast(ww, me) {
        addBuff(w, me, {
          id: 'fiery_soul', dur: ab.val('duration'), maxStacks: ab.val('stacks'),
          props: cached(ab, 'p', () => ({ as: ab.val('as'), msPct: ab.val('ms') })),
        }, me);
      },
    }),
  },
  soulfire_bolt: {
    cast(w, u, ab, o) {
      w.fx('bolt', o.t.x, o.t.y, { a: u.id, b: o.t.id, c: '#ff5a30' });
      dealDamage(w, u, o.t, ab.val('damage'), 'magic', { aggro: true });
    },
  },

  // --- Lion -------------------------------------------------------------------------------------
  bone_spikes: {
    cast(w, u, ab, o) {
      launchLinear(w, {
        src: u, x: u.x, y: u.y, angle: angleTo(u, o), speed: ab.def.speed, range: ab.val('range') + u.castRangeBonus, width: ab.def.width, sprite: 'spikes',
        filter: (t) => t.team !== u.team && t.kind !== K.WARD,
        onUnit(t) {
          dealDamage(w, u, t, ab.val('damage'), 'magic', { aggro: true });
          stun(w, u, t, ab.val('stun'), 'bone_spikes');
          return false;
        },
      });
    },
  },
  hex: {
    cast(w, u, ab, o) {
      hexUnit(w, u, o.t, ab.val('duration'), 'hex');
    },
  },
  mana_leech: {
    cast(w, u, ab, o) {
      const { t } = o;
      const every = 0.25;
      const props = { msPct: -ab.val('slow') };
      w.fx('leech', t.x, t.y, { a: u.id, b: t.id, d: ab.def.channel });
      return {
        dur: ab.def.channel, every,
        onTick() {
          if (t.dead || t.immune || !w.vision.canSee(u.team, t) || Math.hypot(t.x - u.x, t.y - u.y) > ab.val('range') + 250) return false;
          const take = Math.min(t.mana, ab.val('drain') * every);
          t.mana -= take;
          giveMana(u, t.isHero ? take : ab.val('drain') * every * 0.5);
          addBuff(w, t, { id: 'mana_leech', dur: 0.6, debuff: true, props }, u);
          dealDamage(w, u, t, ab.val('dps') * every, 'magic', { aggro: true });
          return !t.dead;
        },
      };
    },
  },
  finger_of_doom: {
    cast(w, u, ab, o) {
      const { t } = o;
      w.fx('bolt', t.x, t.y, { a: u.id, b: t.id, c: '#ff2040', w: 1 });
      dealDamage(w, u, t, ab.val('damage') + ab.stacks * ab.val('perKill'), 'magic', { aggro: true });
      if (t.dead && t.isHero) ab.stacks++;
    },
  },

  // --- Omniknight -------------------------------------------------------------------------------
  purifying_light: {
    cast(w, u, ab, o) {
      const { t } = o;
      w.fx('holy', t.x, t.y, { r: ab.def.radius, u: t.id });
      heal(w, u, t, ab.val('heal') * (1 + u.spellAmp / 100));
      for (const e of w.enemiesIn(u, t.x, t.y, ab.def.radius)) dealDamage(w, u, e, ab.val('heal'), 'magic', { aggro: true });
    },
  },
  dawn_shield: {
    cast(w, u, ab, o) {
      dispel(w, o.t);
      w.fx('shield', o.t.x, o.t.y, { u: o.t.id });
      const absorb = ab.val('absorb');
      const b = addBuff(w, o.t, { id: 'dawn_shield', dur: ab.val('duration'), shield: absorb, props: { mr: ab.val('mr') } }, u);
      if (b) b.shieldMax = absorb;
    },
  },
  weary_halo: {
    passive: (w, u, ab) => ({
      aura: { id: 'weary_halo', radius: ab.def.radius, team: 'enemy', props: cached(ab, 'p', () => ({ msPct: -ab.val('slow'), as: -ab.val('as') })) },
    }),
  },
  guardian_angel: {
    cast(w, u, ab) {
      const amp = 1 + (u.ultAmp || 0) / 100;
      const props = { physImmune: 1, hpRegen: ab.val('regen') * amp };
      w.fx('holy', u.x, u.y, { r: ab.def.radius, big: 1 });
      for (const a of w.alliesIn(u, u.x, u.y, ab.def.radius, { heroes: true })) addBuff(w, a, { id: 'guardian_angel', dur: ab.val('duration'), props }, u);
    },
  },
};

Object.assign(SKILLS, ORIGINALS);
