// Active and passive item effects. Stats come straight from shared/items.js.
import { F, K, LONG_AGO } from '../../shared/constants.js';
import { addBuff, dispel, removeBuff } from './buffs.js';
import { blinkTo, dealDamage, giveMana, heal, knockback } from './combat.js';
import { hexUnit } from './skillkit.js';
import { Unit } from './unit.js';

const NO_MOVE = Object.freeze({});

function chainLightning(w, u, first, it) {
  let from = u;
  let cur = first;
  const hit = new Set();
  const path = [];
  for (let i = 0; i < it.val('targets') && cur; i++) {
    hit.add(cur);
    path.push(cur.id);
    dealDamage(w, u, cur, it.val('damage'), 'magic', { noAmp: true });
    from = cur;
    cur = w.enemiesIn(u, from.x, from.y, 600).filter((e) => !hit.has(e) && w.vision.canSee(u.team, e))
      .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
  }
  w.fx('chain', first.x, first.y, { a: u.id, l: path });
}

const lightningPassive = {
  passive: (w, u, it) => ({
    onHit(ww, me, t) {
      if (t.isBuilding || w.time < (it.icd ?? LONG_AGO) || w.rng() * 100 >= it.val('chance')) return;
      it.icd = w.time + 0.2;
      chainLightning(w, me, t, it);
    },
  }),
};

const stickActive = {
  cast(w, u, it) {
    const n = it.charges;
    it.charges = 0;
    heal(w, u, u, n * it.val('per'));
    giveMana(u, n * it.val('per'));
    w.fx('sparkle', u.x, u.y, { u: u.id, c: '#60ffd0' });
  },
};

function plantWard(w, u, it, o, { type, name, trueSight, vision }) {
  const [x, y] = w.nav.nearestFree(o.x, o.y);
  const ward = new Unit(w, { kind: K.WARD, type, name, team: u.team, x, y, radius: 14, trueSight, vision: [vision, vision], owner: u, base: { hp: 3 } });
  ward.hitsToKill = 3;
  ward.buffs.push({ id: 'ward', until: w.time + it.val('duration'), stacks: 1, states: F.INVIS, src: u, onEnd: () => w.kill(ward, null) });
  ward.recalc();
  w.addUnit(ward);
}

const blink = {
  check(w, u, it) {
    if (w.time - u.lastHeroHit >= it.val('block') && !(u.states & F.ROOT)) return true;
    if (u.player) w.evTo(u.player, ['err', 'Blink is disabled for 3s after taking damage from a hero']);
    return false;
  },
  cast(w, u, it, o) {
    const dx = o.x - u.x;
    const dy = o.y - u.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, it.castRange / d);
    w.fx('blinkout', u.x, u.y, { c: '#60b0ff' });
    blinkTo(w, u, u.x + dx * k, u.y + dy * k);
    u.facing = Math.atan2(dy, dx);
    w.fx('blinkin', u.x, u.y, { c: '#60b0ff' });
  },
};

/**
 * An enemy aims a spell or item at `t`: does Linken's Sphere stop it? Uses the protection up if so. What an ally handed over
 * goes before the sphere in the hero's own inventory.
 */
export function spellBlocked(w, t) {
  if (!t.isHero || t.illusion) return false;
  const given = t.buff('linkens_sphere');
  if (given) removeBuff(w, t, given);
  else {
    const it = t.player.items.find((i) => i?.id === 'linkens_sphere' && w.time >= i.cdEnd);
    if (!it) return false;
    it.cdTotal = it.cooldown(t);
    it.cdEnd = w.time + it.cdTotal;
  }
  w.fx('spellblock', t.x, t.y, { u: t.id });
  return true;
}

export const ITEMFX = {
  tango: {
    check: (w, u) => !u.buff('tango'),
    cast(w, u, it) {
      addBuff(w, u, { id: 'tango', dur: it.val('duration'), props: { hpRegen: it.val('heal') / it.val('duration') } }, u);
    },
  },
  salve: {
    cast(w, u, it, o) {
      addBuff(w, o.t, { id: 'salve', dur: it.val('duration'), props: { hpRegen: it.val('heal') / it.val('duration') } }, u);
    },
  },
  clarity: {
    cast(w, u, it, o) {
      addBuff(w, o.t, { id: 'clarity', dur: it.val('duration'), props: { mpRegen: it.val('mana') / it.val('duration') } }, u);
    },
  },
  mango: {
    cast(w, u, it, o) {
      giveMana(o.t, it.val('mana'));
      w.fx('sparkle', o.t.x, o.t.y, { u: o.t.id, c: '#60b0ff' });
    },
  },
  ward: {
    cast(w, u, it, o) {
      plantWard(w, u, it, o, { type: 'ward', name: 'Observer Ward', trueSight: 500, vision: it.val('vision') });
      u.player.stats.wards++;
    },
  },
  sentry: {
    cast(w, u, it, o) {
      plantWard(w, u, it, o, { type: 'sentry', name: 'Sentry Ward', trueSight: it.val('radius'), vision: 150 });
      u.player.stats.wards++;
    },
  },
  dust: {
    cast(w, u, it) {
      const r = it.val('radius');
      w.fx('dust', u.x, u.y, { r });
      for (const e of w.enemiesIn(u, u.x, u.y, r)) {
        if (e.heroic) addBuff(w, e, { id: 'dust', dur: it.val('duration'), debuff: true, revealTo: u.team, props: e.hidden ? { msPct: -it.val('slow') } : NO_MOVE }, u);
      }
    },
  },
  magic_stick: stickActive,
  wand: stickActive,
  bottle: {
    check: (w, u, it) => it.rune || !u.buff('bottle'),
    cast(w, u, it) {
      if (it.rune) {
        w.releaseRune(u, it);
        return;
      }
      const dur = it.val('duration');
      it.charges--;
      addBuff(w, u, { id: 'bottle', dur, props: { hpRegen: it.val('heal') / dur, mpRegen: it.val('mana') / dur } }, u);
    },
  },
  power_treads: {
    cast(w, u, it) {
      it.attr = { str: 'int', int: 'agi', agi: 'str' }[it.chosen(u)];
      u.modsDirty = true;
    },
  },
  phase_boots: {
    cast(w, u, it) {
      addBuff(w, u, { id: 'phase_boots', dur: it.val('duration'), states: F.PHASED, props: { msPct: it.val('ms') } }, u);
    },
  },
  arcane_boots: {
    cast(w, u, it) {
      w.fx('warcry', u.x, u.y, { r: 400, c: '#5f8ff0' });
      for (const a of w.alliesIn(u, u.x, u.y, it.val('radius'), { heroes: true })) giveMana(a, it.val('mana'));
    },
  },
  warding_pipe: {
    cast(w, u, it) {
      w.fx('warcry', u.x, u.y, { r: it.val('radius'), c: '#a08fe0' });
      for (const a of w.alliesIn(u, u.x, u.y, it.val('radius'), { heroes: true })) {
        const b = addBuff(w, a, { id: 'warding_pipe', dur: it.val('duration'), shield: it.val('absorb'), shieldType: 'magic' }, u);
        if (b) b.shieldMax = it.val('absorb');
      }
    },
  },
  guardian_helm: {
    cast(w, u, it) {
      w.fx('warcry', u.x, u.y, { r: it.val('radius'), c: '#60e090' });
      for (const a of w.alliesIn(u, u.x, u.y, it.val('radius'))) if (a.isHero || a.kind === K.CREEP) heal(w, u, a, it.val('heal'));
    },
  },
  force_staff: {
    cast(w, u, it, o) {
      const { t } = o;
      if (t.kind === K.BOSS) return;
      w.fx('force', t.x, t.y, { a: +t.facing.toFixed(2) });
      knockback(w, t, t.facing, it.val('push'), 0.4);
    },
  },
  cyclone_scepter: {
    cast(w, u, it, o) {
      const { t } = o;
      if (t === u) dispel(w, u);
      w.fx('cyclone', t.x, t.y, { u: t.id, d: it.val('duration') });
      addBuff(w, t, { id: 'cyclone_scepter', dur: it.val('duration'), states: F.AIR | F.INVULN, debuff: t !== u, dispel: false }, u);
      if (t.dirty) t.recalc();
      t.interrupt();
    },
  },
  blink,
  overwhelming_blink: {
    ...blink,
    cast(w, u, it, o) {
      blink.cast(w, u, it, o);
      const r = it.val('radius');
      const props = { msPct: -it.val('slow'), as: -it.val('as') };
      w.fx('warcry', u.x, u.y, { r, c: '#ff6a2a' });
      for (const e of w.enemiesIn(u, u.x, u.y, r)) {
        dealDamage(w, u, e, it.val('damage'), 'magic', { aggro: true });
        if (!e.dead) addBuff(w, e, { id: 'overwhelming_blink', dur: it.val('duration'), debuff: true, props }, u);
      }
    },
  },
  swift_blink: {
    ...blink,
    cast(w, u, it, o) {
      blink.cast(w, u, it, o);
      addBuff(w, u, { id: 'swift_blink', dur: it.val('duration'), props: { msPct: it.val('ms'), agi: it.val('bonus') } }, u);
    },
  },
  arcane_blink: {
    ...blink,
    cast(w, u, it, o) {
      blink.cast(w, u, it, o);
      addBuff(w, u, { id: 'arcane_blink', dur: it.val('duration'), props: { cdr: it.val('less'), spellAmp: it.val('amp') } }, u);
    },
  },
  ruin_rod: {
    cast(w, u, it, o) {
      w.fx('bolt', o.t.x, o.t.y, { a: u.id, b: o.t.id, c: '#ff8040' });
      dealDamage(w, u, o.t, it.val('damage'), 'magic', { aggro: true });
    },
  },
  thornbloom: {
    cast(w, u, it, o) {
      let taken = 0;
      w.fx('hex', o.t.x, o.t.y, { u: o.t.id, c: '#ff70b0' });
      addBuff(w, o.t, {
        id: 'thornbloom', dur: it.val('duration'), states: F.SILENCE, debuff: true,
        onDamage: (ww, t, src, amount) => { taken += amount; },
        onEnd: (ww, t) => {
          if (taken > 0 && !t.dead) dealDamage(w, u, t, (taken * it.val('amp')) / 100, 'magic', { noAmp: true });
        },
      }, u);
    },
  },
  frostguard: {
    cast(w, u, it) {
      const r = it.val('radius');
      w.fx('nova', u.x, u.y, { r, c: '#a0e8ff', slow: 1 });
      const props = { msPct: -it.val('slow') };
      for (const e of w.enemiesIn(u, u.x, u.y, r)) {
        dealDamage(w, u, e, it.val('damage'), 'magic', { aggro: true });
        addBuff(w, e, { id: 'frostguard', dur: it.val('duration'), debuff: true, props }, u);
      }
    },
  },
  hex_scythe: {
    cast(w, u, it, o) {
      hexUnit(w, u, o.t, it.val('duration'), 'hex_scythe');
    },
  },
  linkens_sphere: {
    check(w, u, it, o) {
      if (o.t !== u && o.t.isHero) return true;
      if (u.player) w.evTo(u.player, ['err', 'Only another allied hero can be protected']);
      return false;
    },
    cast(w, u, it, o) {
      addBuff(w, o.t, { id: 'linkens_sphere', dur: it.val('duration'), dispel: false }, u);
      w.fx('spellblock', o.t.x, o.t.y, { u: o.t.id });
    },
  },
  thorn_mail: {
    cast(w, u, it) {
      addBuff(w, u, { id: 'thorn_mail', dur: it.val('duration'), props: { reflect: it.val('reflect') } }, u);
    },
  },
  spellbreaker: {
    cast(w, u, it) {
      const dur = it.val('duration');
      it.uses++;
      dispel(w, u);
      w.fx('warcry', u.x, u.y, { r: 140, c: '#ffd860' });
      addBuff(w, u, { id: 'spellbreaker', dur, states: F.IMMUNE }, u);
    },
  },
  shadow_blade: {
    cast(w, u, it) {
      const bonus = it.val('damage');
      w.fx('blinkout', u.x, u.y, { c: '#8060c0' });
      addBuff(w, u, {
        id: 'shadow_blade', dur: it.val('duration'), states: F.INVIS | F.PHASED, breaks: true, props: { msPct: it.val('ms') },
        onAttack: (ww, me, t, atk) => { atk.flat += bonus; },
      }, u);
    },
  },
  vampire_blade: {
    cast(w, u, it) {
      dispel(w, u);
      w.fx('warcry', u.x, u.y, { r: 140, c: '#ff3040' });
      addBuff(w, u, { id: 'vampire_blade', dur: it.val('duration'), props: { lifesteal: it.val('lifesteal') } }, u);
    },
  },

  // --- passives ----------------------------------------------------------------------------------
  wind_lace: {
    passive: (w, u, it) => ({ props: { ms: it.val('ms') } }),
  },
  tranquil_boots: {
    passive(w, u, it) {
      const disturb = () => {
        if (w.time >= it.cdEnd) u.modsDirty = true;
        it.cdTotal = it.val('rest');
        it.cdEnd = w.time + it.cdTotal;
        it.disturbed = true;
      };
      return {
        props: w.time >= it.cdEnd ? { boots: it.val('ms'), hpRegen: it.val('regen') } : null,
        onAttack: disturb,
        onDamage: (ww, me, src) => { if (src?.isHero && src.team !== me.team) disturb(); },
      };
    },
    periodic(w, u, it) {
      if (!it.disturbed || w.time < it.cdEnd) return;
      it.disturbed = false;
      u.modsDirty = true;
    },
  },
  corruptor: {
    passive: (w, u, it) => {
      const props = { armor: -it.val('armor') };
      return { onHit: (ww, me, t) => addBuff(w, t, { id: 'corruptor', dur: it.val('duration'), debuff: true, pierce: true, props }, me) };
    },
  },
  skullcracker: {
    passive: (w, u, it) => ({
      onHit(ww, me, t) {
        if (t.isBuilding || w.time < (it.icd ?? LONG_AGO) || w.rng() * 100 >= (me.melee ? it.val('chance') : 10)) return;
        it.icd = w.time + 2.5;
        w.fx('bash', t.x, t.y, { u: t.id });
        addBuff(w, t, { id: 'skullcracker', dur: it.val('stun'), states: F.STUN, debuff: true, pierce: true }, me);
      },
    }),
  },
  storm_edge: lightningPassive,
  thunderlord: lightningPassive,
  truestrike: {
    passive: (w, u, it) => ({
      onAttack(ww, me, t, atk) {
        if (w.rng() * 100 >= it.val('chance')) return;
        atk.sure = true;
        if (!t.isBuilding) atk.magic += it.val('damage');
      },
    }),
  },
  eye_of_winter: {
    passive: (w, u, it) => {
      const props = { msPct: -it.val('slow'), as: -it.val('as') };
      return {
        onHit: (ww, me, t) => {
          if (!t.isBuilding) addBuff(w, t, { id: 'eye_of_winter', dur: it.val('duration'), debuff: true, props }, me);
        },
      };
    },
  },
  sunfire: {
    periodic(w, u, it) {
      if (w.time < (it.icd ?? LONG_AGO)) return;
      it.icd = w.time + 1;
      for (const e of w.enemiesIn(u, u.x, u.y, it.val('radius'))) {
        addBuff(w, e, { id: 'sunfire', dur: 1.2, debuff: true }, u);
        dealDamage(w, u, e, it.val('dps'), 'magic', { noAmp: true });
      }
    },
  },
};
