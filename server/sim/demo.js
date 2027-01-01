// Trying out a hero: one player, one enemy that only stands there, no creeps unless wanted, and commands to skip the waiting.
import { LONG_AGO, MAX_LEVEL, XP_TABLE } from '../../shared/constants.js';
import { blinkTo } from './combat.js';
import { levelAbility, respawn } from './economy.js';

/** In the middle of the map, out of reach of all towers and too far apart to start a fight. */
const places = ({ size }) => [[size / 2 - 310, size / 2 + 310], [size / 2 + 310, size / 2 - 310]];
const BACK_AFTER = 3; // seconds until a dead hero stands there again
const RECOVER = 2.5; // seconds without a hit until the enemy is unhurt again
const GOLD = 50000;
const LEARN_ORDER = [3, 0, 1, 2, 4];

export class Demo {
  /** @param world has two players: the one who tries the hero, and the target */
  constructor(world, { free = false, creeps = false } = {}) {
    this.w = world;
    [this.me, this.foe] = world.players;
    this.free = free; // no cooldowns, no mana costs
    this.creeps = creeps;
    this.places = places(world.map);
    this.back = new Map(); // dead hero -> when it returns
    world.time = 1; // no countdown
    world.settings.siegeAt = Infinity;
    world.nextWave = creeps ? 1 : Infinity;
    this.me.shopAnywhere = true;
    this.foe.hero.autoAttack = false;
    for (const [i, p] of world.players.entries()) {
      const h = p.hero;
      [h.x, h.y] = world.nav.nearestFree(...this.places[i]);
      h.facing = i ? (Math.PI * 3) / 4 : -Math.PI / 4;
    }
    world.vision.update(world);
  }

  get state() { return { free: this.free, creeps: this.creeps }; }

  /** A button was pressed. Returns whether `state` changed. */
  command(a) {
    const { w } = this;
    const h = this.me.hero;
    switch (a) {
      case 'level': this.raise(h.level + 1); return false;
      case 'max':
        this.raise(MAX_LEVEL);
        for (const s of LEARN_ORDER) while (levelAbility(w, h, s));
        return false;
      case 'gold': this.me.gold += GOLD; return false;
      case 'near': this.bring(); return false;
      case 'free': this.free = !this.free; return true;
      case 'creeps':
        this.creeps = !this.creeps;
        w.nextWave = this.creeps ? w.time : Infinity;
        return true;
      default: return false;
    }
  }

  /** The enemy keeps up with the level of the player, so that numbers stay believable. */
  raise(level) {
    const { w } = this;
    const to = Math.min(level, MAX_LEVEL);
    for (const { hero: h } of w.players) {
      if (h.level >= to) continue;
      h.points += to - h.level;
      h.level = to;
      h.xp = Math.max(h.xp, XP_TABLE[to - 1]);
      h.modsDirty = true;
      w.ev(['lv', h.id, h.level], h.x, h.y);
    }
  }

  /** Put the enemy in front of the player's hero. */
  bring() {
    const { w } = this;
    const h = this.me.hero;
    const f = this.foe.hero;
    if (h.dead) return;
    const [x, y] = [h.x + Math.cos(h.facing) * 260, h.y + Math.sin(h.facing) * 260];
    if (f.dead) {
      this.back.delete(f);
      f.reviveAt = 0;
      respawn(w, f, ...w.nav.nearestFree(x, y));
    } else blinkTo(w, f, x, y);
  }

  /** After every step of the world. */
  tick() {
    const { w } = this;
    for (const [i, { hero: h }] of w.players.entries()) {
      if (h.dead) {
        if (h.reviveAt) continue; // Reincarnation or the Aegis
        if (!this.back.has(h)) {
          this.back.set(h, w.time + BACK_AFTER);
          h.respawnAt = w.time + BACK_AFTER + 1; // for the countdown; this class is quicker
        } else if (w.time >= this.back.get(h)) respawn(w, h, ...w.nav.nearestFree(...this.places[i]));
      } else this.back.delete(h);
    }
    const f = this.foe.hero;
    if (!f.dead && f.hp < f.maxHp && w.time - f.lastHit > RECOVER) f.hp = f.maxHp;
    if (this.free) this.refresh();
  }

  refresh() {
    const { w, me } = this;
    const h = me.hero;
    if (!h.dead) h.mana = h.maxMana;
    for (const ab of [...h.abilities, h.tp, ...me.items]) {
      if (!ab) continue;
      ab.cdEnd = Math.min(ab.cdEnd, w.time);
      if (ab.maxCharges) {
        ab.charges = ab.maxCharges;
        ab.chargeEnd = LONG_AGO;
      }
    }
  }
}
