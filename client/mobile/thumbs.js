// Playing with two thumbs: a stick on the left walks, buttons on the right attack and cast, a finger on the battlefield looks
// around. It gives the same orders as mouse and keys. Lengths on the screen are in rem, which grows with the phone (screen.js).
import { F, K } from '/shared/constants.js';
import { ABILITIES } from '/shared/heroes.js';
import { angleDiff } from '/shared/util.js';
import { cls, el, text } from '../dom.js';
import { iconSvg } from '../draw.js';
import { tr } from '../lang.js';
import { CREEP_TAKES } from '../renderer.js';

const AHEAD = 220; // the stick sends the hero this far ahead of where he is, in world units
const EVERY = 140; // milliseconds between two orders to walk in the same direction
const TURNED = 0.06; // radians: a new direction is sent earlier
const SOONEST = 60; // milliseconds between any two of them
const IDLE = 0.2; // share of its way in which the stick does nothing
const LOOSE = 1.5; // the stick follows a thumb that is this many times as far away as its edge
const DRAG = 1.5; // rem a finger has to move from an ability before it aims by hand; less is a tap
const FULL = 6; // rem that aim at the end of the range
const SLIDE = 0.8; // rem a finger has to move before it pulls the battlefield
const TWICE = 350; // milliseconds between two taps that belong together
const BACK = 1500; // milliseconds after looking around until the camera returns to the hero
const PATIENCE = 1200; // milliseconds the stick waits at most for a spell or a blow
const SOON = 40; // milliseconds that an order for the next blow comes too early rather than too late
const TURN = 13; // radians per second: how fast heroes turn around, see server/sim/world.js
const REMIND = 700; // milliseconds after which a held attack button gives the same order again, in case something came between
const BEYOND = 300; // targets this far out of range are still chosen: the hero walks up to them
const PLAIN = { shiftKey: false, altKey: false }; // what a click would tell about the keyboard

/** Where the stick points: null in the middle, otherwise { x, y } of length 1 and the place of the knob. reach: from the middle to the edge */
export function lean(dx, dy, reach) {
  const d = Math.hypot(dx, dy);
  if (d < reach * IDLE) return null;
  const k = Math.min(1, reach / d);
  return { x: dx / d, y: dy / d, kx: dx * k, ky: dy * k };
}

const gap = (a, b) => Math.hypot(a.px - b.px, a.py - b.py) - a.radius - b.radius;
const best = (list, score) => list.reduce((top, e) => {
  const s = score(e);
  return s < (top?.s ?? Infinity) ? { e, s } : top;
}, null)?.e ?? null;

/** What the hero can fight, with his range and the damage of his next blow. */
function fight(state) {
  const me = state.hero;
  const st = state.me.st ?? [];
  const range = st[12] ?? 150;
  const list = [...state.ents.values()].filter((e) => e.hp > 0 && !e.goneAt && e !== me && e.kind !== K.ZONE && e.kind !== K.RUNE && !e.has(F.INVULN));
  const far = (e) => Math.max(0, gap(e, me));
  return {
    range, list, far,
    reach: (e) => (far(e) <= range ? 0 : 1000), // what can be hit from here comes first
    dies: (e) => e.kind === K.CREEP && e.hp <= ((st[3] ?? 0) + (st[5] ?? 0)) * (CREEP_TAKES[e.type] ?? 1),
  };
}

/**
 * Whom the attack button hits: enemy heroes first, then a creep that dies from it, then whatever is closest.
 * prey: whom he is attacking already. Pressing the button again must not break off that blow for another one just as good.
 */
export function attackTarget(state, prey = null) {
  if (!state.hero) return null;
  const { range, list, far, reach, dies } = fight(state);
  return best(list.filter((e) => e.team !== state.team && gap(e, state.hero) < range + (e.team === 2 ? 150 : e.isHero ? 250 : 450)), (e) => {
    const s = far(e) + reach(e) - (e === prey ? 200 : 0);
    if (e.isHero) return s - 3000;
    if (dies(e)) return s - 2000;
    return s + (e.isBuilding ? 300 : e.team === 2 || e.kind === K.WARD ? 600 : 0);
  });
}

/** Whom the button for creeps hits: one that dies from it, then one of your own that does (a deny), then the weakest. */
export function creepTarget(state, prey = null) {
  if (!state.hero) return null;
  const { range, list, far, reach, dies } = fight(state);
  return best(list.filter((e) => (e.kind === K.CREEP || e.kind === K.NEUTRAL || e.kind === K.SUMMON) && gap(e, state.hero) < range + 450
    && (e.team !== state.team || (dies(e) && e.hp < e.maxHp * 0.5))), (e) => {
    const s = reach(e) - (e === prey ? 200 : 0);
    return dies(e) ? s + far(e) - (e.team === state.team ? 10000 : 20000) : s * 5 + e.hp;
  });
}

/**
 * Where a tap on an ability aims, without a finger that shows the way.
 * info: see Input.info(); valid: may this unit be a target?; prey: whom the hero is attacking
 */
export function tapAim(state, info, valid, prey = null) {
  const me = state.hero;
  const ahead = (d) => ({ x: me.px + Math.cos(me.angle) * d, y: me.py + Math.sin(me.angle) * d });
  const at = (e) => (e ? { x: e.px, y: e.py } : null);
  const units = [...state.ents.values()].filter((e) => !e.goneAt && e.hp > 0 && gap(e, me) < info.range + (info.target === 'unit' ? BEYOND : 0));
  /** Heroes first, best of all the one he is fighting. */
  const foe = (ok) => best(units.filter((e) => e.team !== state.team && ok(e)), (e) => gap(e, me) + (e.isHero ? 0 : e.team === 2 ? 5000 : 2500) - (e === prey ? 1500 : 0));
  if (info.target === 'unit') {
    const ok = (e) => valid(info, e);
    if (!info.ability && ok(me) && info.on !== 'enemyOrSelf') return at(me); // a potion is for yourself
    const friend = () => best(units.filter((e) => e.team === state.team && ok(e)), (e) => e.hp / e.maxHp + (e.isHero ? 0 : 1)); // help goes to the weakest
    return at((info.on === 'ally' ? null : foe(ok)) ?? friend());
  }
  // a leap or a ward goes ahead, everything that hurts goes to an enemy
  if (info.target === 'point' && !info.radius) return ahead(info.range);
  const hurts = (e) => !e.isBuilding && e.kind !== K.ZONE && e.kind !== K.RUNE && e.kind !== K.WARD && !e.has(F.INVULN);
  if (info.target === 'point') { // where it hits the most
    const all = units.filter((e) => e.team !== state.team && hurts(e));
    const worth = (e) => all.reduce((sum, q) => (Math.hypot(q.px - e.px, q.py - e.py) < info.radius ? sum + (q === prey ? 12 : q.isHero ? 10 : q.team === 2 ? 0.5 : 1) : sum), 0);
    return at(best(all, (e) => gap(e, me) / 5000 - worth(e))) ?? ahead(Math.min(info.range, 350));
  }
  return at(foe(hurts)) ?? ahead(info.range);
}

/** Where a finger aims that has moved (dx, dy) away from the button. full: how far it has to go for the end of the range */
export function dragAim(me, info, dx, dy, full) {
  const range = Math.max(info.range, 300);
  const d = Math.hypot(dx, dy) || 1;
  const far = Math.min(1, d / full) * range;
  return { x: me.px + (dx / d) * far, y: me.py + (dy / d) * far };
}

/** Done at once and beside whatever the hero is doing, see isInstant in server/sim/orders.js. */
const instant = ({ id, target, ability }) => target === 'toggle' || target === 'autocast'
  || (target === 'none' && !(ability && (ABILITIES[id].castPoint || ABILITIES[id].channel)));
const aimed = (info) => /^(unit|point|dir)$/.test(info?.target) && info.level > 0;
/** Something that reaches the whole map is aimed on the minimap. */
const onMap = (info) => aimed(info) && !!info.anywhere && !info.range;

export class Thumbs {
  /** @param g the game object, see game.js  @param hud its HUD: the buttons for abilities and items are already there */
  constructor(g, hud) {
    this.g = g;
    this.hud = hud;
    this.stick = null; // { x, y, dir }: where its middle is and where it points
    this.sent = null; // the last order to walk: { t, a }
    this.wait = null; // the stick is silent until a spell or a blow is done
    this.press = null; // the finger on an ability or item
    this.hit = null; // the finger on an attack button: { find }. once: it has been lifted already, or tapped an enemy
    this.blow = null; // the last blow of the hero: { t, point, interval }
    this.pull = null; // the fingers on the battlefield
    this.prey = null; // whom the hero is attacking
    this.tapped = null; // the last tap on the ground or the map
    this.lookUntil = 0; // the camera stays away from the hero until then
    this.build(g.fingers);
  }

  get rem() { return 12 * this.g.screen.k; }

  /** The camera stays with the hero, except while the player looks around. */
  get looking() { return !!this.pull?.slid || performance.now() < this.lookUntil; }

  get walking() { return !!this.stick?.dir; }

  /** Is a spell on its way? Whatever is pressed now comes after it. One that has to be held may be ended, though. */
  get casts() { return !!this.wait?.slot && !this.wait.channel; }

  /**
   * Has he just struck, and nothing better to do than walk? Until the order for the next blow has to leave: the picture is a
   * little behind the server, the order takes a while to get there, and then he has to turn to the target.
   */
  resting(target) {
    const { blow } = this;
    const { state, net } = this.g;
    if (!blow) return false;
    const { hero: me } = state;
    const turn = target ? (Math.abs(angleDiff(me.angle, Math.atan2(target.py - me.py, target.px - me.px))) / TURN) * 1000 : 0;
    return state.rt < blow.t + blow.interval - turn - state.delay - (net.rtt ?? 0) - SOON;
  }

  build(fingers) {
    const { g, hud } = this;
    this.knob = el('i');
    this.base = el('div.base', {}, this.knob);
    this.zone = el('div#stick', {}, this.base);
    this.attack = el('button#strike', { html: iconSvg('crossed-swords'), title: tr`Attack: enemy heroes first, then whatever is closest. Hold it to go on. You can also tap an enemy.` });
    this.farm = el('button#farm', { html: iconSvg('hatchet'), title: tr`Attack creeps: first those that die from this blow, also your own ones to deny them.` });
    this.cancel = el('div#nocast', { hidden: true }, '×');
    fingers.own(this.zone, { down: (e) => this.stickDown(e), move: (e) => this.stickMove(e), up: (e, f, lost) => this.stickUp(e, lost) });
    for (const [node, find] of [[this.attack, attackTarget], [this.farm, creepTarget]]) {
      fingers.own(node, {
        snap: true,
        down: () => this.strikeDown(find),
        up: () => this.strikeUp(find),
        held: () => {}, // it goes on striking
      });
    }
    for (const n of hud.slots) {
      fingers.own(n.root, {
        snap: n.ref.k !== 'i',
        down: (e) => this.slotDown(n, e), move: (e) => this.slotMove(e), up: (e, f, lost) => this.slotUp(f, lost),
        held: (f) => { // an ability that waits for its target goes on aiming, everything else is explained
          if (n.ref.k === 'a' && g.input.targeting) return;
          g.input.targeting = null;
          fingers.tell(f);
        },
      });
    }
    fingers.own(g.renderer.cv, { most: 2, down: (e) => this.fieldDown(e), move: (e) => this.fieldMove(e), up: (e, f, lost) => this.fieldUp(e, lost), held: () => {} });
    fingers.own(hud.minimap.cv, { down: (e) => this.mapMove(e), move: (e) => this.mapMove(e), up: (e, f, lost) => this.mapUp(e, lost), held: () => {} });
  }

  // --- walking ---------------------------------------------------------------------------------------------------

  stickDown(e) {
    const r = this.zone.getBoundingClientRect();
    const half = this.base.offsetWidth / 2;
    this.reach = half * 0.77;
    this.home = { x: r.left + this.base.offsetLeft + half, y: r.top + this.base.offsetTop + half }; // where it rests
    // the stick comes to the thumb, but leaves room to push it towards the edges of the screen
    const room = this.reach * IDLE * 2;
    this.stick = { x: Math.max(e.clientX, r.left + room), y: Math.min(e.clientY, r.bottom - room), dir: null, since: performance.now(), pushed: false };
    this.zone.classList.add('used');
    this.lookUntil = 0;
    if (this.wait?.channel) this.wait = null; // a new push ends a spell that has to be held
    this.stickMove(e);
  }

  stickMove(e) {
    const s = this.stick;
    if (!s) return;
    let [dx, dy] = [e.clientX - s.x, e.clientY - s.y];
    const far = Math.hypot(dx, dy) - this.reach * LOOSE;
    if (far > 0) { // the thumb has wandered off: come along, so that turning back works at once
      const k = far / (far + this.reach * LOOSE);
      s.x += dx * k;
      s.y += dy * k;
      [dx, dy] = [e.clientX - s.x, e.clientY - s.y];
    }
    s.dir = lean(dx, dy, this.reach);
    s.pushed ||= !!s.dir;
    this.base.style.transform = `translate(${s.x - this.home.x}px, ${s.y - this.home.y}px)`;
    this.knob.style.transform = s.dir ? `translate(${s.dir.kx}px, ${s.dir.ky}px)` : '';
  }

  stickUp(e, lost) {
    const s = this.stick;
    this.stick = null;
    this.zone.classList.remove('used');
    this.base.style.transform = '';
    this.knob.style.transform = '';
    // stand still, but do not break off a spell or an attack that came after the last step
    if (this.sent && this.g.state) this.g.net.order('stop', {});
    this.sent = null;
    if (!lost && s && !s.pushed && performance.now() - s.since < 250) this.tap(e.clientX, e.clientY); // there is battlefield below, too
  }

  walk(now) {
    const { state, net } = this.g;
    const me = state.hero;
    const dir = this.stick?.dir;
    if (!me) {
      this.sent = null;
      return;
    }
    if (this.wait && this.done(now, me)) this.wait = null;
    if (!this.stick || this.wait) return;
    if (!dir) {
      if (this.sent) net.order('stop', {});
      this.sent = null;
      return;
    }
    const a = Math.atan2(dir.y, dir.x);
    if (this.sent) {
      const turned = Math.abs(Math.atan2(Math.sin(a - this.sent.a), Math.cos(a - this.sent.a)));
      if (now - this.sent.t < (turned > TURNED ? SOONEST : EVERY)) return;
    }
    this.sent = { t: now, a };
    if (!this.hit) this.prey = null;
    net.order('move', { x: Math.round(me.px + dir.x * AHEAD), y: Math.round(me.py + dir.y * AHEAD) });
  }

  /** Is what the stick waits for over? */
  done(now, me) {
    const w = this.wait;
    if (me.has(F.CHANNEL)) w.channel = true; // walking would break it off: only a new push of the stick does
    else if (w.channel) return true;
    if (w.channel) return false;
    if (now > w.until) return true;
    if (w.slot) return this.stamp(w.slot) !== w.stamp;
    return !!this.blow && this.blow !== w.blow && this.g.state.rt > this.blow.t + this.blow.point;
  }

  /** Changes as soon as an ability or item goes off. */
  stamp({ k, s }) {
    const { me } = this.g.state;
    if (k === 'tp') return String(me.tp?.[1]);
    if (k === 'i') return String([me.inv?.[s]?.[1], me.inv?.[s]?.[2]]);
    return String([me.ab?.[s]?.[1], me.ab?.[s]?.[5]]);
  }

  /** The input is about to cast: the stick must not walk away from it. */
  casting(slot, info) {
    if (!info || instant(info)) return; // he goes on with his steps or blows
    this.sent = null;
    this.wait = { slot, stamp: this.stamp(slot), until: performance.now() + PATIENCE };
    if (this.hit?.once) this.hit = null; // he has something better to do now
  }

  // --- attacking ---------------------------------------------------------------------------------------------------

  strikeDown(find) {
    this.hit = { find, first: true };
    this.strike();
  }

  strikeUp(find) {
    if (this.hit?.find !== find) return;
    if (this.hit.first) this.hit.once = true; // he will do it as soon as he can
    else this.hit = null;
  }

  strike() {
    const { state, input, hud, sound } = this.g;
    if (!input.playing) return;
    const { hit } = this;
    const { first } = hit;
    if (!state.hero) {
      if (first) hud.error(tr`You are dead`);
      this.hit = null;
      return;
    }
    const now = performance.now();
    const target = hit.find(state, this.prey);
    if (this.casts || (target && this.walking && this.resting(target))) return; // not yet, see keepStriking
    hit.at = now;
    hit.first = false;
    if (hit.once) this.hit = null;
    if (!target) return; // the ring on the ground shows how far he reaches
    input.targeting = null;
    if (hit.id === target.id && !this.walking && now - hit.sent < REMIND) return; // the hero goes on by himself
    Object.assign(hit, { id: target.id, sent: now });
    this.order(target);
    if (!first) return;
    input.mark(target.px, target.py, '#ff5a42');
    sound.order('attack');
  }

  order(target) {
    this.sent = null;
    this.prey = target;
    this.wait = { blow: this.blow, until: performance.now() + PATIENCE };
    this.g.net.order('attack', { id: target.id, q: 0 });
  }

  /** As long as the button is held, or has something left to do: the next target, or steps until the next blow. */
  keepStriking(now) {
    const { hit } = this;
    if (hit && !this.wait && !this.press && (hit.first || now - hit.at > 250)) this.strike();
  }

  // --- abilities and items -------------------------------------------------------------------------------------------

  slotDown(n, e) {
    const { input, hud } = this.g;
    const info = input.playing ? input.info(n.ref) : null;
    const p = { n, info, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: performance.now(), moved: false };
    this.press = p;
    n.root.classList.add('down');
    input.preview = n.ref; // shows how far it reaches
    if (onMap(info)) return; // its second tap goes home
    input.targeting = null;
    if (!aimed(info)) return;
    // the finger can aim now. If something is in the way, there is a reason to tell when it is lifted
    p.problem = hud.muted(() => input.press(n.ref));
    this.aim();
  }

  slotMove(e) {
    const p = this.press;
    if (!p) return;
    p.dx = e.clientX - p.x;
    p.dy = e.clientY - p.y;
    p.moved ||= Math.hypot(p.dx, p.dy) > DRAG * this.rem;
    const aiming = p.moved && !!this.g.input.targeting?.slot && !onMap(p.info);
    this.cancel.hidden = !aiming;
    if (!aiming) return;
    const r = this.cancel.getBoundingClientRect();
    p.off = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width * 0.65;
    cls(this.cancel, 'on', p.off);
    this.aim();
  }

  /** f.told: the finger was only there to read. lost: the browser took it away */
  slotUp(f, lost) {
    const { press: p } = this;
    const { input, hud, state, net } = this.g;
    this.letGo();
    if (!p || !state) return;
    const at = input.aimAt;
    const t = input.targeting;
    if (aimed(p.info) && !onMap(p.info)) {
      input.targeting = null;
      if (!lost && !p.off && !f.told) {
        if (p.problem) hud.error(p.problem);
        else if (t && at) input.castAt(t.slot, t.info, at.x, at.y);
        else if (t) hud.error(t.info.on === 'ally' ? tr`No ally there` : tr`No target there`);
      }
      input.aimAt = null; // only now: a finger finds its target more easily than the mouse
      return;
    }
    if (lost || f.told || Math.hypot(p.dx, p.dy) > 3 * this.rem) return;
    if (p.n.ref.k === 'a' && p.info?.level < 1 && input.canLevel(p.n.ref.s)) net.order('level', { s: p.n.ref.s });
    else if (!p.info && p.n.ref.k === 'i') hud.shop.open(); // there is room for something
    else input.press(p.n.ref);
  }

  /** The finger is no longer on the ability. */
  letGo() {
    this.press?.n.root.classList.remove('down');
    this.press = null;
    this.cancel.hidden = true;
    cls(this.cancel, 'on', false);
    if (this.g.input) this.g.input.preview = null;
  }

  /** The hero may be walking, so this is worked out again for every picture. */
  aim() {
    const p = this.press;
    if (!p) return;
    const { input, state } = this.g;
    const info = input.targeting?.info;
    if (!info || !state.hero) input.aimAt = null;
    else input.aimAt = p.moved ? dragAim(state.hero, info, p.dx, p.dy, FULL * this.rem) : tapAim(state, info, (i, u) => input.valid(i, u), this.prey);
  }

  // --- the battlefield -------------------------------------------------------------------------------------------------

  /** One finger pulls it, two change the size. */
  fieldDown(e) {
    const p = (this.pull ??= { at: new Map(), slid: false, pinched: false });
    p.at.set(e.pointerId, { x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY });
    if (p.at.size < 2) return;
    p.pinched = true;
    p.span = this.span();
  }

  /** How far the two fingers are apart. */
  span() {
    const [a, b] = this.pull.at.values();
    return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
  }

  fieldMove(e) {
    const p = this.pull;
    const q = p?.at.get(e.pointerId);
    if (!q) return;
    const { input, renderer } = this.g;
    const [dx, dy] = [e.clientX - q.x, e.clientY - q.y];
    if (p.at.size > 1) {
      Object.assign(q, { x: e.clientX, y: e.clientY });
      const span = this.span();
      input.zoomBy(Math.log(span / p.span));
      p.span = span;
      return;
    }
    if (p.pinched) return; // the other finger of two is still there
    if (!p.slid && Math.hypot(e.clientX - q.fromX, e.clientY - q.fromY) < SLIDE * this.rem) return;
    p.slid = true;
    input.follow = -1;
    renderer.cam.x -= dx / renderer.scale;
    renderer.cam.y -= dy / renderer.scale / renderer.slant;
    Object.assign(q, { x: e.clientX, y: e.clientY });
  }

  fieldUp(e, lost) {
    const p = this.pull;
    if (!p) return;
    p.at.delete(e.pointerId);
    if (p.at.size) return;
    this.pull = null;
    if (p.pinched) this.g.setSetting('zoom', this.g.input.zoom);
    if (p.slid) this.lookUntil = performance.now() + BACK;
    else if (!lost && !p.pinched) this.tap(e.clientX, e.clientY);
  }

  /** The unit under a finger, which is thicker than the tip of a mouse. */
  under(x, y) {
    const { renderer, state } = this.g;
    for (const r of [0, 0.9, 1.7]) {
      for (let i = 0; i < (r ? 8 : 1); i++) {
        const u = renderer.pick(state, x + Math.cos(i * 0.785) * r * this.rem, y + Math.sin(i * 0.785) * r * this.rem, (q) => q !== state.hero);
        if (u) return u;
      }
    }
    return null;
  }

  /** Was the same place tapped just now? */
  again(x, y, where) {
    const now = performance.now();
    const { tapped } = this;
    const twice = tapped?.where === where && now - tapped.t < TWICE && Math.hypot(x - tapped.x, y - tapped.y) < 3 * this.rem;
    this.tapped = twice ? null : { x, y, where, t: now };
    return twice;
  }

  /** A tap attacks an enemy, uses what waits for a target, or shows who that is. Twice on the ground: walk there. */
  tap(x, y) {
    const { renderer, state, input } = this.g;
    if (!state) return;
    const at = renderer.toWorld(x, y);
    const unit = this.under(x, y);
    if (input.targeting) {
      input.leftClick(at.x, at.y, PLAIN, unit);
      return;
    }
    if (unit?.kind === K.RUNE && state.hero) {
      input.rightClick(unit.px, unit.py, PLAIN, null);
      return;
    }
    input.leftClick(at.x, at.y, PLAIN, unit);
    if (unit && unit.kind !== K.RUNE) {
      if (!state.hero || !input.playing || !state.isEnemy(unit) || unit.has(F.INVULN)) return;
      this.hit = { find: () => (unit.goneAt || unit.hp <= 0 ? null : unit), first: true, once: true };
      this.strike();
    } else if (this.again(x, y, 'ground')) this.goTo(at);
  }

  /** The hero finds the way there by himself. */
  goTo(at) {
    if (!this.g.input.playing || !this.g.state.hero) return;
    this.prey = null;
    this.wait = null;
    this.g.input.rightClick(at.x, at.y, PLAIN, null);
  }

  // --- the minimap ---------------------------------------------------------------------------------------------------------

  /** The camera shows what is under the finger, also while a portal or a ping waits for its place. */
  mapMove(e) {
    const { input, hud } = this.g;
    const at = hud.minimap.world(e);
    hud.minimap.held = true;
    input.minimapHeld = at;
    input.follow = -1;
    if (input.targeting?.slot) input.aimAt = at;
  }

  mapUp(e, lost) {
    const { input, hud } = this.g;
    const at = hud.minimap.world(e);
    const r = hud.minimap.cv.getBoundingClientRect();
    const out = Math.max(r.left - e.clientX, e.clientX - r.right, r.top - e.clientY, e.clientY - r.bottom) > 2 * this.rem; // slid away: changed one's mind
    hud.minimap.held = false;
    input.minimapHeld = null;
    input.lookAt(at.x, at.y);
    this.lookUntil = performance.now() + (input.targeting ? 500 : BACK);
    if (input.targeting) {
      if (!lost && !out) input.leftClick(at.x, at.y, PLAIN, null);
      input.targeting = null;
      input.aimAt = null;
    } else if (!lost && !out && this.again(e.clientX, e.clientY, 'map')) {
      this.lookUntil = 0;
      this.goTo(at);
    }
  }

  // --- per frame ---------------------------------------------------------------------------------------------------------

  update() {
    const now = performance.now();
    const { state, input, hud } = this.g;
    const { hero } = state;
    if (this.prey && (this.prey.goneAt || !state.ents.has(this.prey.id))) this.prey = null;
    if (hero?.atk) this.blow = hero.atk; // the picture forgets it much earlier
    else if (!hero || state.rt < this.blow?.t + this.blow?.point) this.blow = null; // broken off: the next one can come at once
    this.walk(now);
    this.keepStriking(now);
    this.aim();
    const t = input.targeting;
    const map = !!t?.command || onMap(t?.info);
    cls(hud.root, 'mapaim', map);
    if (map) text(hud.where, t.command ? tr`Tap what you want to point at, here or on the battlefield` : tr`Where to? Tap the map, or the scroll again to go home`);
  }

  /** Let go of everything. */
  release() {
    if (this.stick) this.stickUp(null, true);
    this.wait = this.hit = this.blow = this.pull = this.prey = this.tapped = null;
    this.lookUntil = 0;
    this.letGo();
    const { input } = this.g;
    if (!input) return;
    input.aimAt = null;
    input.minimapHeld = null;
    this.hud.minimap.held = false;
  }
}
