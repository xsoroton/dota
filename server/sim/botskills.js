// When and how bots use each ability and item.
//
// SKILL_AI[id](b, ab, t) returns a cast order ({ t } or { x, y } or {}) or null.
//   b: BotBrain (see bots.js), t: the enemy hero being fought (may be null)
//   b.mode: 'fight' | 'harass' | 'push' | 'retreat'
import { F, K } from '../../shared/constants.js';
import { segDist } from '../../shared/util.js';

const NOW = {}; // cast without a target
const magicOn = (t, dmg) => dmg * (1 - t.mr);
const disabled = (t) => (t.states & (F.STUN | F.HEX | F.ROOT | F.AIR | F.TAUNT)) !== 0;
const lockdown = (t) => (t.states & (F.STUN | F.HEX | F.AIR)) !== 0;
const fighting = (b) => b.mode === 'fight';

/** Aim a skill-shot at where the target will be. */
function lead(b, ab, t) {
  const { h } = b;
  const d = Math.hypot(t.x - h.x, t.y - h.y);
  return b.predict(t, ab.castPoint + (ab.def.speed ? d / ab.def.speed : 0) + (ab.def.v?.delay ?? 0));
}

/** Nuke or disable a hero in range: always in fights, sparingly for harassment. */
function poke(b, ab, t, { harassMana = 0.6 } = {}) {
  if (!t || !b.canReach(ab, t)) return null;
  if (fighting(b) || b.mode === 'retreat') return true;
  return b.mode === 'harass' && b.manaPct > harassMana ? true : null;
}

export const SKILL_AI = {
  // --- Axe
  warlords_taunt(b, ab) {
    const n = b.foesNear(b.h.x, b.h.y, ab.def.radius - 25).length;
    return n >= 2 || (n >= 1 && fighting(b)) ? NOW : null;
  },
  blood_hunger: (b, ab, t) => (poke(b, ab, t, { harassMana: 0.55 }) && !t.buff('blood_hunger') ? { t } : null),
  headsman(b, ab) {
    const t = b.foes.find((e) => b.canReach(ab, e, 260) && e.hp < ab.val('threshold') - 10 && !e.immuneToExecute);
    return t ? { t } : null;
  },

  // --- Pudge
  chain_hook(b, ab, t) {
    const cand = [t, ...b.foes].find((e) => e && !e.invuln && b.canReach(ab, e, -60) && (fighting(b) || b.hpPct > 0.55));
    if (!cand || b.mode === 'retreat') return null;
    const p = lead(b, ab, cand);
    if (b.lineBlocked(b.h.x, b.h.y, p.x, p.y, ab.def.width / 2 + 12, cand)) return null;
    if (b.underTower(b.h.x, b.h.y)) return null;
    return p;
  },
  rot_cloud(b, ab) {
    const foes = b.foesNear(b.h.x, b.h.y, ab.def.radius + 20).length;
    const creeps = b.creepsNear(b.h.x, b.h.y, ab.def.radius).length;
    const want = (foes > 0 && b.hpPct > 0.12) || (creeps >= 2 && b.hpPct > 0.6 && b.pushing);
    return want !== ab.on ? NOW : null;
  },
  devour: (b, ab, t) => (t && fighting(b) && b.canReach(ab, t, 120) && !lockdown(t) ? { t } : null),

  // --- Sven
  storm_hammer(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? { t: b.chaser } : null;
    if (!poke(b, ab, t, { harassMana: 0.85 }) || lockdown(t)) return null;
    return { t };
  },
  war_cry: (b) => ((fighting(b) && b.foes.length) || (b.mode === 'retreat' && b.chaser) ? NOW : null),
  gods_might: (b, ab, t) => ((fighting(b) && t && b.distTo(t) < 700 && t.hp > 250) || (b.sieging && b.manaPct > 0.5) ? NOW : null),

  // --- Earthshaker
  fissure(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser ? lead(b, ab, b.chaser) : null;
    return poke(b, ab, t, { harassMana: 0.8 }) && b.distTo(t) < 1000 && !lockdown(t) ? lead(b, ab, t) : null;
  },
  titan_grip(b, ab, t) {
    if (b.h.buff('titan_grip')) return null;
    if (t && fighting(b) && b.distTo(t) < 330) return NOW;
    return b.sieging && b.manaPct > 0.45 ? NOW : null;
  },
  echo_slam(b, ab) {
    const near = b.foesNear(b.h.x, b.h.y, 520);
    const creeps = b.creepsNear(b.h.x, b.h.y, 560).length;
    const dmg = ab.val('damage') + ab.val('echo') * (near.length * 2 + creeps);
    return near.length >= 2 || near.some((e) => e.hp < magicOn(e, dmg)) ? NOW : null;
  },

  // --- Juggernaut
  blade_storm(b, ab, t) {
    const near = b.foesNear(b.h.x, b.h.y, 250).length;
    if (b.mode === 'retreat') return b.chaser && b.distTo(b.chaser) < 500 ? NOW : null;
    if (fighting(b) && near && (t.hp < magicOn(t, ab.val('dps') * 3.5) || b.foes.length >= 2 || b.hpPct < 0.5)) return NOW;
    return b.pushing && b.manaPct > 0.7 && b.creepsNear(b.h.x, b.h.y, 250).length >= 3 ? NOW : null;
  },
  healing_totem(b) {
    const hurt = [b.h, ...b.mates].filter((a) => b.distTo(a) < 500 && a.hp < a.maxHp * 0.6).length;
    return hurt >= 2 || (b.hpPct < 0.55 && b.h.hp > 150) ? NOW : null;
  },
  omnislash(b, ab, t) {
    if (!t || !b.canReach(ab, t, 80) || !(fighting(b) || b.hpPct < 0.4)) return null;
    const crowd = b.w.enemiesIn(b.h, t.x, t.y, 425).length;
    const per = (b.h.avgDamage + ab.val('bonus')) * b.armorFactor(t);
    return t.hp < (per * ab.val('slashes') * 1.15) / Math.max(1, crowd * 0.7) || b.foesNear(t.x, t.y, 425).length >= 3 ? { t } : null;
  },

  // --- Sniper
  grapeshot(b, ab, t) {
    // one cloud per place, and the last charge is for fights
    const covered = (p) => b.w.zones.some((z) => z.type === 'grapeshot' && z.src === b.h && z.until > b.w.time + 1.5 && Math.hypot(z.x - p.x, z.y - p.y) < z.radius * 0.8);
    const spare = ab.charges > 1;
    let p = null;
    if (t && b.canReach(ab, t, -100) && (fighting(b) || b.mode === 'retreat' || (b.mode === 'harass' && spare && b.manaPct > 0.55))) p = b.predict(t, 0.6);
    else if (b.pushing && spare && b.manaPct > 0.6) p = b.wavePoint(ab, 4);
    return p && !covered(p) ? p : null;
  },
  assassinate(b, ab) {
    if (b.foesNear(b.h.x, b.h.y, 450).length) return null;
    const enough = fighting(b) && b.manaPct > 0.4 ? 1.35 : 0.98;
    const t = b.w.heroes.find((e) => b.visibleFoe(e) && b.canReach(ab, e) && e.hp < magicOn(e, ab.val('damage')) * enough && e.hp > 60);
    return t ? { t } : null;
  },

  // --- Phantom Assassin
  shadow_dagger(b, ab, t) {
    if (poke(b, ab, t, { harassMana: 0.4 })) return { t };
    if (b.mode === 'retreat' || b.manaPct < 0.6) return null;
    const dmg = ab.val('base') + (b.h.avgDamage * ab.val('pct')) / 100;
    const c = b.creepsNear(b.h.x, b.h.y, ab.castRange).find((q) => q.hp < dmg * b.armorFactor(q) * 0.85 && b.distTo(q) > 280);
    return c ? { t: c } : null;
  },
  phantom_strike(b, ab, t) {
    if (b.mode === 'retreat') return b.escapeTo(ab.castRange);
    return t && fighting(b) && b.canReach(ab, t) && (b.distTo(t) > 220 || b.hpPct > 0.5) ? { t } : null;
  },

  // --- Drow Ranger
  frost_arrows(b, ab, t) {
    const want = (fighting(b) || b.mode === 'harass') && !!t && b.manaPct > 0.15;
    return want !== ab.on ? NOW : null;
  },
  gust(b, ab, t) {
    const close = b.foesNear(b.h.x, b.h.y, 420)[0];
    if (close && (b.mode === 'retreat' || fighting(b))) return b.predict(close, 0.3);
    return t && fighting(b) && b.distTo(t) < 700 && !t.silenced && !lockdown(t) ? lead(b, ab, t) : null;
  },
  multishot(b, ab, t) {
    if (t && fighting(b) && b.distTo(t) < 850) return b.predict(t, 0.4);
    if (b.pushing && b.manaPct > 0.65) return b.wavePoint(ab, 4);
    return null;
  },

  // --- Crystal Maiden
  frost_nova(b, ab, t) {
    if (t && b.canReach(ab, t, 250) && poke(b, ab, t, { harassMana: 0.65 })) return b.aoePoint(ab, t);
    if (b.pushing && b.manaPct > 0.75) return b.wavePoint(ab, 4);
    return null;
  },
  frostbite(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? { t: b.chaser } : null;
    return poke(b, ab, t, { harassMana: 0.85 }) && !disabled(t) ? { t } : null;
  },
  blizzard(b, ab) {
    if (b.mode === 'retreat' || b.hpPct < 0.3) return null;
    const near = b.foesNear(b.h.x, b.h.y, 620);
    if (near.some((e) => b.distTo(e) < 300 && !disabled(e)) && b.mates.length === 0) return null;
    return near.length >= 2 || near.some((e) => disabled(e) && e.hp < 900) ? NOW : null;
  },

  // --- Lina
  flame_wave(b, ab, t) {
    if (t && b.distTo(t) < 850 && poke(b, ab, t, { harassMana: 0.5 })) return lead(b, ab, t);
    if (b.pushing && b.manaPct > 0.55) return b.wavePoint(ab, 3);
    return null;
  },
  pillar_of_flame(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? b.predict(b.chaser, 0.9) : null;
    if (!t || !b.canReach(ab, t, 120) || !poke(b, ab, t, { harassMana: 0.8 })) return null;
    return b.aoePoint(ab, t, 0.85);
  },
  soulfire_bolt(b, ab) {
    const t = b.foes.find((e) => !e.immune && b.canReach(ab, e, 60) && e.hp < magicOn(e, ab.val('damage')) * (fighting(b) ? 1.35 : 1.02) && e.hp > 90);
    return t ? { t } : null;
  },

  // --- Lion
  bone_spikes(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.distTo(b.chaser) < 700 ? lead(b, ab, b.chaser) : null;
    return t && b.distTo(t) < 740 && poke(b, ab, t, { harassMana: 0.75 }) && !lockdown(t) ? lead(b, ab, t) : null;
  },
  hex(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? { t: b.chaser } : null;
    if (!fighting(b)) return null;
    const e = b.foes.filter((q) => b.canReach(ab, q, 80) && !lockdown(q) && !q.immune).sort((p, q) => q.avgDamage - p.avgDamage)[0];
    return e ? { t: e } : null;
  },
  mana_leech(b, ab, t) {
    if (b.manaPct > (b.foes.length ? 0.3 : 0.6) || b.foesNear(b.h.x, b.h.y, 450).length) return null;
    if (t && b.canReach(ab, t) && t.mana > 80 && b.mode !== 'retreat') return { t };
    if (b.foes.length) return null;
    const c = b.creepsNear(b.h.x, b.h.y, 700).find((q) => q.type === 'ranged');
    return c ? { t: c } : null;
  },
  finger_of_doom(b, ab) {
    const dmg = ab.val('damage') + ab.stacks * ab.val('perKill');
    const t = b.foes.find((e) => !e.immune && b.canReach(ab, e, 60) && e.hp < magicOn(e, dmg) * (fighting(b) ? 1.35 : 1.02) && e.hp > 90);
    return t ? { t } : null;
  },

  // --- Omniknight
  purifying_light(b, ab, t) {
    const hurt = [b.h, ...b.mates]
      .filter((a) => b.canReach(ab, a, 150) && a.hp < a.maxHp - ab.val('heal') * 0.8 && a.hp < a.maxHp * (b.foes.length ? 0.62 : 0.45))
      .sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
    if (hurt && (b.foes.length || b.manaPct > 0.5)) return { t: hurt };
    if (t && b.manaPct > 0.4) {
      const near = [b.h, ...b.mates].find((a) => b.canReach(ab, a) && Math.hypot(a.x - t.x, a.y - t.y) < ab.def.radius - 20);
      if (near && (fighting(b) || b.manaPct > 0.7)) return { t: near };
    }
    return null;
  },
  dawn_shield(b, ab) {
    if (!b.foes.length) return null;
    const a = [b.h, ...b.mates].filter((q) => b.canReach(ab, q, 100) && !q.buff('dawn_shield') && b.w.time - q.lastHeroHit < 1.5)
      .sort((p, q) => p.hp - q.hp)[0];
    return a && (a.hp < a.maxHp * 0.85 || disabled(a)) ? { t: a } : null;
  },
  guardian_angel(b) {
    const group = [b.h, ...b.mates].filter((a) => b.distTo(a) < 850);
    const avg = group.reduce((s, a) => s + a.hp / a.maxHp, 0) / group.length;
    return b.foes.length >= 2 && group.length >= 2 && avg < 0.62 && group.some((a) => b.w.time - a.lastHeroHit < 1.5) ? NOW : null;
  },

  // --- Techies
  buried_pot(b, ab, t) {
    const { h } = b;
    if (b.mode === 'retreat') return b.chaser && b.distTo(b.chaser) < 900 && !mineNear(b, h, 170) ? { x: h.x, y: h.y } : null;
    if (t && fighting(b) && b.distTo(t) < ab.castRange + 200) {
      const p = disabled(t) ? { x: t.x, y: t.y } : b.predict(t, 0.9);
      if (!mineNear(b, p, 110)) return p;
    }
    if (b.pushing && ab.charges > 1 && b.manaPct > 0.5) return b.wavePoint(ab, 3);
    return null;
  },
  sticky_stew(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? b.predict(b.chaser, 0.75) : null;
    if (!t || !b.canReach(ab, t, 60) || !poke(b, ab, t, { harassMana: 0.75 }) || disabled(t)) return null;
    return b.aoePoint(ab, t, 0.75);
  },
  boil_over(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.distTo(b.chaser) < 550 && b.h.hp > 120 ? b.homeward(ab.castRange) : null;
    if (!t || !fighting(b) || !b.canReach(ab, t) || b.hpPct < 0.45) return null;
    const crowd = b.foesNear(t.x, t.y, 320).length;
    return t.hp < magicOn(t, ab.val('damage')) * 1.6 || (crowd >= 2 && b.mates.length) ? b.predict(t, 0.8) : null;
  },
  dinner_is_served(b, ab, t) {
    if (b.mode === 'retreat') return null;
    const held = b.foes.find((e) => disabled(e) && b.canReach(ab, e) && !e.immune && e.hp > 150);
    if (held && fighting(b)) return { x: held.x, y: held.y };
    return t && fighting(b) && b.canReach(ab, t) && b.foesNear(t.x, t.y, 420).length >= 3 ? b.aoePoint(ab, t, 1) : null;
  },

  // --- Necrophos
  spore_ring(b, ab) {
    const { h } = b;
    const r = ab.def.radius - 20;
    const foes = b.foesNear(h.x, h.y, r).length;
    const hurt = [h, ...b.mates].filter((a) => b.distTo(a) < r && a.maxHp - a.hp > ab.val('heal') * 1.5).length;
    if (foes && (fighting(b) || b.mode === 'retreat' || b.manaPct > 0.5)) return NOW;
    if (hurt >= 2 || (hurt && b.manaPct > 0.6)) return NOW;
    return b.manaPct > (b.pushing ? 0.45 : 0.75) && b.creepsNear(h.x, h.y, r).length >= 3 ? NOW : null;
  },
  dormancy: (b) => (b.w.time - b.h.lastHeroHit < 0.8 && b.hpPct < 0.5 && b.foesNear(b.h.x, b.h.y, 700).length ? NOW : null),
  back_to_the_soil(b, ab) {
    const lethal = (e) => (e.maxHp - e.hp) * ab.val('per') * (1 - e.mr) * (fighting(b) ? 1.12 : 1) > e.hp;
    const t = b.foes.find((e) => !e.immune && b.canReach(ab, e, 40) && lethal(e) && e.hp > 60);
    return t ? { t } : null;
  },

  // --- Ogre Magi
  firecracker(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? { t: b.chaser } : null;
    return poke(b, ab, t, { harassMana: 0.75 }) && !lockdown(t) ? { t } : null;
  },
  treacle(b, ab, t) {
    if (poke(b, ab, t, { harassMana: 0.6 }) && !t.buff('treacle')) return { t };
    if (!b.pushing || b.manaPct < 0.6) return null;
    const c = b.wavePoint(ab, 4);
    return c ? { t: b.creepsNear(c.x, c.y, 5)[0] } : null;
  },
  pep_pie(b, ab) {
    if (b.mode === 'retreat' || (!b.foes.length && !(b.pushing && b.manaPct > 0.6))) return null;
    const a = [b.h, ...b.mates].filter((q) => b.canReach(ab, q, 100) && !q.buff('pep_pie')).sort((p, q) => q.avgDamage - p.avgDamage)[0];
    return a ? { t: a } : null;
  },

  // --- Zeus
  skipping_spark(b, ab, t) {
    if (poke(b, ab, t, { harassMana: 0.45 })) return { t };
    if (b.mode === 'retreat' || b.manaPct < (b.pushing ? 0.4 : 0.7)) return null;
    const near = b.creepsNear(b.h.x, b.h.y, ab.castRange);
    return near.length >= 3 ? { t: near[0] } : null;
  },
  sky_needle: (b, ab, t) => (poke(b, ab, t, { harassMana: 0.6 }) ? { t } : null),
  whole_sky(b, ab) {
    const low = b.w.heroes.some((e) => b.visibleFoe(e) && !e.immune && e.hp < magicOn(e, ab.val('damage')) * 0.97 && e.hp > 40);
    const crowd = b.foes.length >= 3 && b.foes.reduce((s, e) => s + e.hp / e.maxHp, 0) / b.foes.length < 0.7;
    return low || (fighting(b) && crowd) ? NOW : null;
  },

  // --- Wraith King
  hot_wax(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? { t: b.chaser } : null;
    return poke(b, ab, t, { harassMana: 0.8 }) && !lockdown(t) ? { t } : null;
  },

  // --- Tidehunter
  brine_jet(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? { t: b.chaser } : null;
    return poke(b, ab, t, { harassMana: 0.65 }) ? { t } : null;
  },
  barnacled_shell: (b) => (b.mode !== 'retreat' && b.w.time - b.h.lastHeroHit < 0.7 && b.hpPct < 0.75 ? NOW : null),
  claw_sweep(b, ab) {
    const { h } = b;
    if (b.foesNear(h.x, h.y, ab.def.radius - 15).length) return NOW;
    return b.mode !== 'retreat' && b.manaPct > 0.4 && b.creepsNear(h.x, h.y, ab.def.radius - 15).length >= 3 ? NOW : null;
  },
  undertow(b, ab) {
    const near = b.foesNear(b.h.x, b.h.y, ab.def.radius * 0.7).filter((e) => !e.immune);
    if (near.length >= 2) return NOW;
    return near.length && b.mates.length && near[0].hp < near[0].maxHp * 0.6 && near[0].hp > 200 ? NOW : null;
  },

  // --- Riki
  ink_cloud(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? b.predict(b.chaser, 0.4) : null;
    return t && fighting(b) && b.canReach(ab, t, 120) && !t.silenced ? b.aoePoint(ab, t, 0.4) : null;
  },
  tongue_snatch: (b, ab, t) => (t && fighting(b) && b.canReach(ab, t) && (b.distTo(t) > 220 || b.hpPct > 0.4) ? { t } : null),

  // --- Viper
  poison_darts(b, ab, t) {
    const want = (fighting(b) || b.mode === 'harass') && !!t && b.manaPct > 0.15;
    return want !== ab.on ? NOW : null;
  },
  nettle_patch(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? b.predict(b.chaser, 0.6) : null;
    if (t && fighting(b) && b.canReach(ab, t, 150)) return b.aoePoint(ab, t, 0.6);
    return b.pushing && b.manaPct > 0.65 ? b.wavePoint(ab, 4) : null;
  },
  deep_thorn: (b, ab, t) => (t && fighting(b) && b.canReach(ab, t, 60) && t.hp > 160 && (t.hp < t.maxHp * 0.85 || b.foes.length >= 2) ? { t } : null),

  // --- Ursa
  ground_pound(b, ab, t) {
    const { h } = b;
    if (b.mode === 'retreat') return b.chaser && b.distTo(b.chaser) < 330 ? NOW : null;
    if (t && fighting(b)) return b.distTo(t) < 480 && Math.cos(h.facing - Math.atan2(t.y - h.y, t.x - h.x)) > 0.6 ? NOW : null;
    return b.pushing && b.manaPct > 0.6 && b.creepsNear(h.x, h.y, 300).length >= 3 ? NOW : null;
  },
  frenzy(b, ab, t) {
    if (t && fighting(b) && b.distTo(t) < 330) return NOW;
    const target = b.h.order?.t;
    const worth = b.sieging || target?.kind === K.BOSS || target?.kind === K.NEUTRAL;
    return worth && b.manaPct > 0.5 && b.distTo(target ?? b.h) < 300 ? NOW : null;
  },
  too_angry: (b) => (b.w.time - b.h.lastHeroHit < 0.7 && b.hpPct < (b.foes.length >= 2 ? 0.7 : 0.5) ? NOW : null),

  // --- Luna
  lucent_beam(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? { t: b.chaser } : null;
    return poke(b, ab, t, { harassMana: 0.6 }) && !lockdown(t) ? { t } : null;
  },
  curtain_call(b) {
    const { h } = b;
    const foes = b.foesNear(h.x, h.y, 620).filter((e) => !e.immune);
    return fighting(b) && foes.length && (foes.length >= 2 || foes[0].hp < 900) && b.creepsNear(h.x, h.y, 675).length < 4 + foes.length ? NOW : null;
  },

  // --- Witch Doctor
  paralyzing_cask(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.canReach(ab, b.chaser) ? { t: b.chaser } : null;
    if (!poke(b, ab, t, { harassMana: 0.7 }) || lockdown(t)) return null;
    // alone, a target is hit only once: that is worth it in a fight, but not to annoy somebody
    return fighting(b) || b.w.enemiesIn(b.h, t.x, t.y, ab.def.radius - 60).length > 1 ? { t } : null;
  },
  voodoo_restoration(b, ab) {
    const { h } = b;
    const hurt = [h, ...b.mates].some((a) => b.distTo(a) < ab.def.radius - 20 && a.maxHp - a.hp > (ab.on ? 30 : 140));
    const ult = h.abilities[3];
    const spare = h.mana - (ult.level && b.foes.length && b.w.time > ult.cdEnd - 4 ? ult.manaCost : 0); // the ward comes first
    const want = hurt && spare > h.maxMana * (b.foes.length ? 0.08 : ab.on ? 0.3 : 0.45);
    return want !== ab.on ? NOW : null;
  },
  maledict: (b, ab, t) => (t && fighting(b) && b.canReach(ab, t, 80) && !t.immune && !t.buff('maledict') && t.hp > 150 ? b.aoePoint(ab, t, ab.castPoint) : null),
  death_ward(b, ab, t) {
    const { h } = b;
    if (!t || !fighting(b) || b.hpPct < 0.3) return null;
    // somebody next to him would only have to give him a push
    if (b.foesNear(h.x, h.y, 330).some((e) => !disabled(e)) && !b.mates.length) return null;
    const near = b.foesNear(h.x, h.y, 850);
    if (!near.length || (near.length < 2 && t.hp < 300)) return null;
    return towards(h, t, Math.min(ab.castRange, Math.max(80, b.distTo(t) - 230)));
  },

  // --- Jakiro
  dual_breath(b, ab, t) {
    if (t && b.distTo(t) < 760 && poke(b, ab, t, { harassMana: 0.6 })) return lead(b, ab, t);
    return b.pushing && b.manaPct > 0.6 ? b.wavePoint(ab, 3) : null;
  },
  ice_path(b, ab, t) {
    if (b.mode === 'retreat') return b.chaser && b.distTo(b.chaser) < 800 ? lead(b, ab, b.chaser) : null;
    return t && fighting(b) && b.distTo(t) < 900 && !lockdown(t) && !t.immune ? lead(b, ab, t) : null;
  },
  liquid_fire(b, ab) {
    const want = b.manaPct > 0.15;
    return want !== ab.on ? NOW : null;
  },
  macropyre(b, ab, t) {
    if (!t || !fighting(b) || b.distTo(t) > 950 || t.immune) return null;
    // for somebody who cannot get away, or for a whole group
    const crowd = b.foesNear(t.x, t.y, 420).length;
    return crowd >= 3 || (crowd >= 2 && b.mates.length) || (disabled(t) && t.hp > 250) ? b.predict(t, 0.3) : null;
  },
};

/** Is one of our mines closer than `r` to this place? */
const mineNear = (b, p, r) => b.w.units.some((q) => q.type === 'mine' && q.team === b.h.team && !q.dead && Math.hypot(q.x - p.x, q.y - p.y) < r);

function towards(from, to, d) {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  return { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d };
}

/** Techies have mines to spare: a place on the way the enemy will come. */
export function trapSpot(b) {
  const ab = b.h.abilities[0];
  if (ab.id !== 'buried_pot' || ab.charges < 2 || b.manaPct < 0.45 || b.mode === 'retreat' || b.nearHome() || !ab.ready(b.w, b.h)) return null;
  const p = towards(b.h, b.ahead(1500), 300 + b.w.rng() * 120);
  return mineNear(b, p, 280) || b.w.nav.blockedAt(p.x, p.y) || b.underTower(p.x, p.y) ? null : { ab, ...p };
}

/** Order in which abilities are considered during a fight. What is only switched on and off is looked at elsewhere, see BotBrain.switches. */
export const CAST_ORDER = {
  korgath: [3, 0, 1], morg: [0, 3], aldric: [2, 0, 3], terrok: [3, 0, 1], ryuken: [3, 0, 1], boltz: [3, 0],
  vesper: [0, 1], sylara: [0, 1, 2], elsyn: [3, 1, 0], ignia: [3, 1, 0], maleth: [3, 1, 0, 2], thalia: [3, 0, 1],
  kettle: [3, 1, 0, 2], mycel: [3, 1, 0], hulda: [0, 1, 2], straw: [3, 1, 0], tallow: [0], barnacle: [3, 0, 2],
  zilk: [0, 1], bryony: [3, 0, 1], grimbrok: [3, 1, 0], hopscotch: [3, 0], witch_doctor: [0, 2, 3], jakiro: [1, 3, 0, 2],
};

/** Heroes that jump into a group: the ability that must be ready for it. */
const INITIATORS = { terrok: 3, korgath: 0, barnacle: 3 };
/** Heroes that jump at a single target, and how far from it they want to land. */
const HUNTERS = { grimbrok: 0, maleth: 460 };

export const ITEM_AI = {
  tango: (b, it) => (b.h.maxHp - b.h.hp > 130 && !b.h.buff('tango') && !b.h.buff('salve') && b.hpPct < 0.86 ? NOW : null),
  salve: (b) => (b.hpPct < 0.55 && b.calm(4) && !b.h.buff('salve') && !b.foes.length ? { t: b.h } : null),
  clarity: (b) => (b.manaPct < 0.5 && b.calm(4) && !b.h.buff('clarity') && !b.foes.length ? { t: b.h } : null),
  mango: (b, it) => (b.manaPct < 0.4 && b.h.maxMana - b.h.mana >= it.val('mana') ? { t: b.h } : null),
  /** An enemy vanished a moment ago, right here. */
  dust(b) {
    const { w, h } = b;
    return w.heroes.some((e) => {
      const last = b.mind.seen.get(e);
      return e.team !== h.team && !e.dead && e.hidden && !w.vision.canSee(h.team, e) && last && w.time - last.t < 4 && Math.hypot(last.x - h.x, last.y - h.y) < 750;
    }) ? NOW : null;
  },
  magic_stick: stick,
  wand: stick,
  bottle: (b, it) => (it.rune ? releaseRune(b, it.rune) : b.calm(3) && !b.foes.length && !b.nearHome() && !b.h.buff('bottle') && (b.h.maxHp - b.h.hp > it.val('heal') * 1.5 || b.manaPct < 0.6) ? NOW : null),
  phase_boots: (b) => (b.h.moving ? NOW : null),
  arcane_boots: (b) => (b.h.maxMana - b.h.mana > 190 ? NOW : null),
  warding_pipe: (b) => (b.foes.length >= 2 && b.mode === 'fight' ? NOW : null),
  guardian_helm: (b, it) => {
    const hurt = [b.h, ...b.mates].filter((a) => b.distTo(a) < 1150 && a.maxHp - a.hp > 300 && a.hp < a.maxHp * 0.65).length;
    return hurt >= 2 || b.hpPct < 0.45 ? NOW : null;
  },
  force_staff(b) {
    if (b.mode !== 'retreat' || !b.chaser || b.distTo(b.chaser) > 700) return null;
    const away = Math.atan2(b.h.y - b.chaser.y, b.h.x - b.chaser.x);
    return Math.cos(b.h.facing - away) > 0.5 ? { t: b.h } : null;
  },
  cyclone_scepter(b, it, t) {
    if (b.mode === 'retreat' && b.chaser && b.canReach(it, b.chaser)) return { t: b.chaser };
    if (b.mode !== 'fight') return null;
    const other = b.foes.find((e) => e !== t && b.canReach(it, e) && !lockdown(e) && !e.immune);
    return other && b.foes.length > b.mates.length ? { t: other } : null;
  },
  blink(b, it, t) {
    if (b.mode === 'retreat') return b.chaser ? b.homeward(1200) : null;
    if (b.mode !== 'fight' || !t || b.hpPct < 0.45) return null;
    // initiators jump onto groups, hunters at their target, the others only use it to get away
    const { type } = b.h;
    if (type in INITIATORS) {
      const p = b.clusterPoint(420);
      const ready = b.h.abilities[INITIATORS[type]].ready(b.w, b.h);
      return p && b.distTo(p) > 400 && b.distTo(p) < 1250 && ready && (p.n >= 2 || t.hp < t.maxHp * 0.5) ? p : null;
    }
    if (type in HUNTERS) {
      const gap = HUNTERS[type];
      const d = b.distTo(t) - gap;
      if (d < 330 || d > 1200 || b.hpPct < 0.6 || (gap && (!b.mates.length || !b.h.abilities[1].ready(b.w, b.h) || lockdown(t)))) return null;
      return towards(b.predict(t, 0.1), b.h, gap);
    }
    return null;
  },
  ruin_rod: (b, it, t) => (t && b.canReach(it, t) && !t.immune && (b.mode === 'fight' || t.hp < magicOn(t, 480)) ? { t } : null),
  thornbloom: (b, it, t) => (t && b.mode === 'fight' && b.canReach(it, t) && !t.silenced && !t.immune ? { t } : null),
  frostguard: (b) => (b.foesNear(b.h.x, b.h.y, 800).length >= (b.mode === 'fight' ? 1 : 2) ? NOW : null),
  hex_scythe(b, it, t) {
    const e = b.mode === 'retreat' ? b.chaser : b.mode === 'fight' ? t : null;
    return e && b.canReach(it, e) && !lockdown(e) && !e.immune ? { t: e } : null;
  },
  linkens_sphere(b, it) {
    if (b.mode !== 'fight') return null;
    const hurt = b.mates.find((a) => a.hp < a.maxHp * 0.6 && !a.buff('linkens_sphere') && b.canReach(it, a));
    return hurt ? { t: hurt } : null;
  },
  thorn_mail: (b) => (b.foes.length && b.w.time - b.h.lastHeroHit < 0.7 && b.hpPct < 0.9 ? NOW : null),
  spellbreaker: (b, it, t) => (b.mode === 'fight' && t && b.foesNear(b.h.x, b.h.y, 750).length >= 2 && b.hpPct < 0.95 ? NOW : null),
  shadow_blade(b, it, t) {
    if (b.mode === 'retreat') return b.chaser ? NOW : null;
    return b.mode === 'fight' && t && b.distTo(t) > 600 && b.distTo(t) < 1300 ? NOW : null;
  },
  vampire_blade: (b, it, t) => (b.mode === 'fight' && t && b.distTo(t) < 300 && b.hpPct < 0.6 ? NOW : null),
};

/** Fighting runes wait in the Bottle for a fight, the others for when they are of use. */
function releaseRune(b, rune) {
  if (rune === 'bounty') return NOW;
  if (rune === 'regen') return b.hpPct < 0.6 || b.manaPct < 0.4 ? NOW : null;
  return b.foes.length || b.mode === 'retreat' ? NOW : null;
}

function stick(b, it) {
  if (it.charges < 4) return null;
  const missing = b.h.maxHp - b.h.hp;
  return (b.hpPct < 0.3 && missing > 60) || (it.charges >= 10 && missing > 150 && b.h.maxMana - b.h.mana > 120) ? NOW : null;
}

/** Is any unit other than `ignore` in the way of a skill-shot? */
export function firstInLine(w, h, x0, y0, x1, y1, half, ignore) {
  const dT = Math.hypot(ignore.x - x0, ignore.y - y0);
  for (const u of w.units) {
    if (u.dead || u === h || u === ignore || u.kind === K.WARD || u.kind === K.COURIER || u.summoned || u.kind === K.BOSS) continue;
    const [d, t] = segDist(u.x, u.y, x0, y0, x1, y1);
    if (d < half + u.radius && t > 0 && Math.hypot(u.x - x0, u.y - y0) < dT) return u;
  }
  return null;
}

for (const id of ['overwhelming_blink', 'swift_blink', 'arcane_blink']) ITEM_AI[id] = ITEM_AI.blink;
