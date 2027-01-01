// Mouse and keyboard: turns clicks and key presses into orders, and drives the camera. Which key does what: keys.js
import { abilityOf } from './looks.js';
import { COMMANDS, F, K } from '/shared/constants.js';
import { ABILITIES, abilityMaxLevel, requiredHeroLevel } from '/shared/heroes.js';
import { ITEMS } from '/shared/items.js';
import { atLevel, clamp } from '/shared/util.js';
import { PAN, keyFor, keysOf } from './keys.js';
import { tr } from './lang.js';

const EDGE = 14; // pixels
const PAN_SPEED = 2600; // world units per second
const FAR = 1600; // the camera jumps over longer distances instead of flying
const HOMING = 600; // milliseconds the camera takes to settle on the hero
const AIM_ASSIST = 130; // unit-targeted spells snap to the closest valid target within this distance
const WHEEL_GAP = 250; // milliseconds: turning the wheel without a longer break counts as one key press

const cursor = (body, x, y, fallback) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">${body}</svg>`)}") ${x} ${y}, ${fallback}`;
const CURSORS = {
  normal: cursor('<path d="M3 2l19 9-8 3 6 9-4 3-6-9-6 6z" fill="#f2dda4" stroke="#1a1208" stroke-width="2" stroke-linejoin="round"/>', 3, 2, 'default'),
  attack: cursor('<path d="M3 3l5 1 14 15 4-3 2 2-4 4 5 5-2 2-5-5-4 4-2-2 3-4L4 8z" fill="#ff5a42" stroke="#1c0805" stroke-width="2" stroke-linejoin="round"/>', 3, 3, 'crosshair'),
  target: cursor('<g fill="none" stroke="#0c1418" stroke-width="5"><circle cx="16" cy="16" r="9"/><path d="M16 1v9M16 22v9M1 16h9M22 16h9"/></g><g fill="none" stroke="#8fe6ff" stroke-width="2.4"><circle cx="16" cy="16" r="9"/><path d="M16 1v9M16 22v9M1 16h9M22 16h9"/></g>', 16, 16, 'crosshair'),
  aim: cursor('<g fill="none" stroke="#1c0805" stroke-width="5"><circle cx="16" cy="16" r="9"/><path d="M16 1v9M16 22v9M1 16h9M22 16h9"/></g><g fill="none" stroke="#ff5a42" stroke-width="2.4"><circle cx="16" cy="16" r="9"/><path d="M16 1v9M16 22v9M1 16h9M22 16h9"/></g>', 16, 16, 'crosshair'),
};

/** Is this key press meant for a text field? */
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'checkbox' && e.target.type !== 'range';

export class Input {
  /** @param g the game: { state, net, renderer, hud, settings, sound, markers } */
  constructor(g) {
    this.g = g;
    this.mx = innerWidth / 2;
    this.my = innerHeight / 2;
    this.inside = false; // the mouse is over the battlefield, not over a panel
    this.keys = new Set(); // codes of the keys and buttons that are held down
    this.hover = null;
    this.targeting = null; // null | { attack: true } | { command: true } | { slot, info }
    this.preview = null; // ability hovered in the HUD
    this.rightHeld = 0;
    this.drag = null;
    this.follow = -1; // player followed by a spectator
    this.zoom = 1;
    this.panning = 0; // how far the camera has picked up speed, 0 to 1
    this.homeUntil = 0; // the camera is on its way to the hero until then
    this.heroAt = null; // where the hero was in the previous frame, null while dead
    const cv = g.renderer.cv;
    cv.addEventListener('mousedown', (e) => this.mouseDown(e));
    addEventListener('mouseup', (e) => this.mouseUp(e));
    addEventListener('mousemove', (e) => {
      this.mx = e.clientX;
      this.my = e.clientY;
      this.inside = e.target === cv;
      if (this.drag) {
        const { cam, scale, slant } = g.renderer;
        cam.x -= e.movementX / scale;
        cam.y -= e.movementY / scale / slant;
      }
    });
    document.addEventListener('mouseleave', () => { this.away = true; });
    document.addEventListener('mouseenter', () => { this.away = false; });
    addEventListener('contextmenu', (e) => { if (g.state) e.preventDefault(); });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel(e);
    }, { passive: false });
    // The other mouse buttons work like keys, wherever the mouse is. Without preventDefault the side buttons would
    // make the browser leave the page, and the middle one would start to scroll.
    for (const type of ['mousedown', 'mouseup', 'auxclick']) {
      addEventListener(type, (e) => {
        if (!g.state || e.button === 0 || e.button === 2) return;
        e.preventDefault();
        if (type === 'mousedown') {
          g.sound.unlock();
          this.down(`Mouse${e.button}`, e);
        } else if (type === 'mouseup') this.up(`Mouse${e.button}`);
      });
    }
    addEventListener('keydown', (e) => this.keyDown(e));
    addEventListener('keyup', (e) => {
      this.up(e.code);
      // Keys belong to the game: Space must not press the button that was clicked last
      if (g.state && !g.controls.isOpen && !typing(e) && (e.code === 'Space' || keysOf(g.settings).action[e.code])) e.preventDefault();
    });
    addEventListener('blur', () => this.release());
  }

  /** Let go of everything: the window lost the keyboard, or the keys have a new meaning. */
  release() {
    this.keys.clear();
    this.rightHeld = 0;
    this.drag = null;
    if (this.g.state) this.g.hud.scoreboard(false);
  }

  reset() {
    this.targeting = null;
    this.preview = null;
    this.hover = null;
    this.follow = -1;
    this.keys.clear();
    this.heroAt = null;
  }

  get playing() { return this.g.state && this.g.state.you >= 0; }

  mouseWorld() { return this.g.renderer.toWorld(this.mx, this.my); }

  // --- what a slot does ---------------------------------------------------------------------------------

  /**
   * Everything the client needs to know about an ability or item slot.
   * slot: { k: 'a', s: 0-3 } | { k: 'i', s: 0-5 } | { k: 'tp' }
   */
  info(slot) {
    const { me } = this.g.state;
    if (slot.k === 'tp') {
      return { id: 'tp', name: 'Town Portal', target: 'point', anywhere: true, range: 0, radius: 180, mana: 50, cdEnd: me.tp?.[1] ?? 0, level: 1, color: '#ffd76a' };
    }
    if (slot.k === 'i') {
      const it = me.inv?.[slot.s];
      if (!it) return null;
      const d = ITEMS[it[0]];
      const a = d.active;
      return {
        id: d.id, name: d.name, target: a?.target ?? 'passive', on: a?.on, other: !!a?.other, range: a?.range ?? 0, radius: a?.radius ?? 0, mana: a?.mana ?? 0,
        anywhere: !!a?.anywhere, cdEnd: it[2], level: 1, color: d.color, empty: (d.charges || d.stick || d.flask) && it[1] <= 0,
      };
    }
    const id = this.heroData()?.abilities[slot.s];
    const d = abilityOf(id);
    const ab = me.ab?.[slot.s];
    if (!d || !ab) return null;
    const L = Math.max(1, ab[0]);
    const val = (v) => (v === undefined ? 0 : atLevel(v, L));
    return {
      id, name: d.name, target: d.target, on: d.on, range: val(d.range) + (d.range ? me.st?.[15] ?? 0 : 0), radius: val(d.radius), width: val(d.width), widen: val(d.widen),
      cone: d.cone, anywhere: !!d.anywhere, empty: !!d.charges && ab[0] > 0 && ab[5] < 1, mana: val(d.mana), cdEnd: ab[1], level: ab[0], color: d.color, pierce: d.pierce, ability: true,
    };
  }

  heroData() {
    const { state } = this.g;
    const p = state.players[state.you];
    return p ? this.g.heroes[p.hero] : null;
  }

  valid(info, u) {
    const { state } = this.g;
    if (!u || u.isBuilding || u.kind === K.WARD || u.kind === K.SUMMON || u.kind === K.RUNE || u.kind === K.ZONE) return false;
    const ally = u.team === state.team;
    if (info.on === 'enemy' && ally) return false;
    if (info.on === 'ally' && !ally) return false;
    if (info.on === 'enemyOrSelf' && ally && u !== state.hero) return false;
    if (info.other && (u === state.hero || u.kind !== K.HERO)) return false; // only for another hero
    if (info.on === 'any' && u === state.hero && info.ability) return false;
    if (!ally && (u.has(F.INVULN) || (u.has(F.IMMUNE) && !info.pierce) || u.kind === K.COURIER)) return false;
    return true;
  }

  /** The unit an ability would hit at this position: under the cursor, or the closest valid one nearby. */
  aim(info, x, y) {
    if (this.inside) {
      const u = this.g.renderer.pick(this.g.state, this.mx, this.my, (e) => this.valid(info, e));
      if (u) return u;
    }
    let best = null;
    let score = Infinity;
    for (const e of this.g.state.ents.values()) {
      if (!this.valid(info, e)) continue;
      const d = Math.hypot(e.px - x, e.py - y) - e.radius;
      if (d > AIM_ASSIST) continue;
      const s = d + (e.isHero ? 0 : 60);
      if (s < score) {
        score = s;
        best = e;
      }
    }
    return best;
  }

  // --- abilities ------------------------------------------------------------------------------------------------

  press(slot, ev = {}) {
    const { g } = this;
    const { state, hud, net } = g;
    if (!this.playing) return;
    const info = this.info(slot);
    if (!info) return;
    if (slot.k === 'a' && ev.shiftKey && this.canLevel(slot.s)) {
      net.order('level', { s: slot.s });
      return;
    }
    const hero = state.hero;
    const fail = (text) => {
      hud.error(text);
      this.targeting = null;
    };
    if (!hero) return fail(tr`You are dead`);
    if (info.target === 'passive') return;
    if (info.level < 1) return fail(this.canLevel(slot.s) ? tr`Not learned yet: click the + to learn it` : tr`Not learned yet`);
    if (info.target === 'autocast') { // on or off, whether it could be used at the moment or not
      this.sendCast(slot, {});
      return;
    }
    if (info.empty) return fail(tr`No charges left`);
    if (info.cdEnd > state.T / 1000 + 0.35) return fail(tr`${info.name} is not ready yet`);
    if (hero.mana < info.mana) return fail(tr`Not enough mana`);
    if (info.ability && hero.has(F.SILENCE | F.HEX)) return fail(hero.has(F.HEX) ? tr`You are hexed` : tr`You are silenced`);
    if (info.target === 'none' || info.target === 'toggle') {
      this.sendCast(slot, {}, ev.shiftKey);
      return;
    }
    const again = this.targeting?.slot && this.targeting.slot.k === slot.k && this.targeting.slot.s === slot.s;
    if (again || ev.altKey) {
      // pressing the key twice: cast on yourself, or teleport home
      if (slot.k === 'tp') this.sendCast(slot, state.map.fountains[state.team], ev.shiftKey);
      else if (info.target === 'unit' && this.valid(info, hero)) this.sendCast(slot, { id: hero.id }, ev.shiftKey);
      this.targeting = null;
      return;
    }
    if (g.settings.quickCast && slot.k !== 'tp' && this.inside) {
      const p = this.mouseWorld();
      this.castAt(slot, info, p.x, p.y, ev.shiftKey);
      return;
    }
    this.targeting = { slot, info };
  }

  castAt(slot, info, x, y, queue) {
    if (info.target === 'unit') {
      const u = this.aim(info, x, y);
      if (!u) {
        this.g.hud.error(info.on === 'ally' ? tr`No ally there` : tr`No target there`);
        return;
      }
      this.sendCast(slot, { id: u.id }, queue);
    } else this.sendCast(slot, { x: Math.round(x), y: Math.round(y) }, queue);
  }

  sendCast(slot, at, queue) {
    const o = slot.k === 'tp' ? { s: 'tp' } : { s: slot.s };
    if (slot.k === 'i') o.i = 1;
    if (at.id !== undefined) o.id = at.id;
    else if (at.x !== undefined) {
      o.x = at.x;
      o.y = at.y;
    }
    if (queue) o.q = 1;
    this.g.net.order('cast', o);
  }

  canLevel(s) {
    const { me } = this.g.state;
    const data = this.heroData();
    const hero = this.g.state.global?.players[this.g.state.you];
    if (!data || !hero || !(me.pts > 0)) return false;
    if (s === 4) return me.attr < 10;
    const lv = me.ab[s][0];
    return lv < abilityMaxLevel(data.abilities[s]) && hero[0] >= requiredHeroLevel(data.abilities[s], lv + 1);
  }

  // --- mouse ----------------------------------------------------------------------------------------------------------

  mouseDown(e) {
    const { g } = this;
    if (!g.state) return;
    document.activeElement?.blur?.();
    g.sound.unlock();
    const p = this.mouseWorld();
    if (e.button === 0) {
      this.pick();
      this.leftClick(p.x, p.y, e, this.hover);
    } else if (e.button === 2) {
      if (this.targeting) {
        this.targeting = null;
        return;
      }
      this.pick();
      this.rightClick(p.x, p.y, e, this.hover);
      this.rightHeld = performance.now() + 220;
    }
  }

  mouseUp(e) {
    if (e.button === 2) this.rightHeld = 0;
  }

  /** Tell the bots of the team what to do, about what is closest to the hero. To choose something else, point at it: Alt + click. */
  command(kind) {
    this.targeting = null;
    this.g.net.order('cmd', { c: kind });
  }

  /** Left click on the battlefield or minimap. */
  leftClick(x, y, e, unit) {
    const { g } = this;
    const t = this.targeting;
    if (e.altKey || t?.command) {
      this.targeting = null;
      if (this.playing) g.net.order('ping', { x: Math.round(x), y: Math.round(y), id: unit?.id });
      return;
    }
    if (!t) {
      g.hud.inspect(unit && unit.kind !== K.RUNE ? unit : null);
      return;
    }
    if (t.attack) {
      if (unit && unit !== g.state.hero && !(unit.team === g.state.team && unit.isHero)) {
        g.net.order('attack', { id: unit.id, q: e.shiftKey ? 1 : 0 });
        this.mark(unit.px, unit.py, '#ff5a42');
      } else {
        g.net.order('amove', { x: Math.round(x), y: Math.round(y), q: e.shiftKey ? 1 : 0 });
        this.mark(x, y, '#ff8a42');
      }
    } else this.castAt(t.slot, t.info, x, y, e.shiftKey);
    if (!e.shiftKey) this.targeting = null;
  }

  rightClick(x, y, e, unit) {
    const { g } = this;
    if (!this.playing) return;
    if (!g.state.hero) return;
    const q = e.shiftKey ? 1 : 0;
    const enemy = unit && unit.team !== g.state.team && unit.kind !== K.RUNE;
    const deny = unit && unit.team === g.state.team && unit.kind === K.CREEP && unit.hp < unit.maxHp * 0.5 && g.settings.rightDeny;
    if (enemy || deny) {
      g.net.order('attack', { id: unit.id, q });
      this.mark(unit.px, unit.py, '#ff5a42');
      g.sound.order('attack');
    } else {
      g.sound.order('move');
      g.net.order('move', { x: Math.round(x), y: Math.round(y), q });
      this.mark(x, y, '#7dff8a');
    }
    this.lastMove = [x, y];
  }

  mark(x, y, color) { this.g.markers.push({ kind: 'click', x, y, color, t: performance.now() / 1000, dur: 0.42 }); }

  /** Find the unit under the cursor. */
  pick() {
    const { state, renderer } = this.g;
    this.hover = this.inside && state ? renderer.pick(state, this.mx, this.my) : null;
  }

  // --- keys, on the keyboard and on the mouse ------------------------------------------------------------------------------

  keyDown(e) {
    const { g } = this;
    if (!g.state || g.controls.isOpen) return;
    if (typing(e)) return;
    if (e.ctrlKey || e.metaKey) return; // leave browser shortcuts alone
    if (e.code === 'Escape') {
      if (this.targeting) this.targeting = null;
      else if (!g.hud.closeTop()) g.hud.menu(true);
      return;
    }
    // Tab and Space would move to a button and press it, even when they have no meaning in the game
    if (this.down(e.code, e) || e.code === 'Tab' || e.code === 'Space') e.preventDefault();
  }

  wheel(e) {
    const turn = e.deltaY || e.deltaX; // browsers turn it sideways while Shift is held
    if (!turn) return;
    const code = turn < 0 ? 'WheelUp' : 'WheelDown';
    const action = keysOf(this.g.settings).action[code];
    if (action === 'zoomIn' || action === 'zoomOut') {
      this.zoomBy(Math.abs(turn) * (action === 'zoomIn' ? 0.0011 : -0.0011));
      return;
    }
    // One turn has many events, but must cast only once. It counts as held down until it ends.
    const other = code === 'WheelUp' ? 'WheelDown' : 'WheelUp';
    if (this.wheelTimer) clearTimeout(this.wheelTimer);
    if (this.wheelCode === other) this.up(other);
    if (this.wheelCode !== code) this.down(code, e);
    this.wheelCode = code;
    this.wheelTimer = setTimeout(() => {
      this.wheelCode = null;
      this.up(code);
    }, WHEEL_GAP);
  }

  zoomBy(k) { this.zoom = clamp(this.zoom * Math.exp(k), 0.72, 1.7); }

  /** A key or button goes down. Returns true if it means something in the game. */
  down(code, e) {
    const { g } = this;
    const { hud, net } = g;
    if (this.targeting?.command && /^(Digit|Numpad)[1-6]$/.test(code)) {
      this.command(COMMANDS[code.at(-1) - 1]);
      return true;
    }
    const action = keysOf(g.settings).action[code];
    if (!action || !g.state || g.controls.isOpen) return false;
    // what a spectator can do as well, and what goes on while the key is held
    switch (action) {
      case 'scoreboard': this.keys.add(code); hud.scoreboard(true); return true;
      case 'zoomIn': this.zoomBy(0.12); return true;
      case 'zoomOut': this.zoomBy(-0.12); return true;
      case 'drag':
        this.keys.add(code);
        if (this.inside) this.drag = true;
        return true;
      case 'home':
        this.keys.add(code);
        if (!e.repeat) this.goToHero();
        return true;
      case 'chat': if (!e.repeat) hud.chat.open(!e.shiftKey); return true;
      default:
    }
    if (PAN[action]) {
      this.keys.add(code);
      return true;
    }
    if (e.repeat || !this.playing) return true;
    if (action.startsWith('ability')) this.press({ k: 'a', s: Number(action.at(-1)) }, e);
    else if (action.startsWith('item')) this.press({ k: 'i', s: Number(action.at(-1)) }, e);
    else {
      switch (action) {
        case 'tp':
          if (e.shiftKey && this.canLevel(4)) net.order('level', { s: 4 });
          else this.press({ k: 'tp' }, e);
          break;
        case 'attributes': if (this.canLevel(4)) net.order('level', { s: 4 }); break;
        case 'attack': if (g.state.hero) this.targeting = { attack: true }; break;
        case 'stop': this.targeting = null; net.order('stop', {}); break;
        case 'hold': this.targeting = null; net.order('hold', {}); break;
        case 'follow': this.toggleFollow(); break;
        case 'pause': net.send({ t: 'pause' }); break;
        case 'shop': hud.shop.toggle(); break;
        case 'courier': net.order('courier', {}); break;
        case 'glyph': net.order('glyph', {}); break;
        case 'command': this.targeting = this.targeting?.command ? null : { command: true }; break;
        default:
      }
    }
    return true;
  }

  up(code) {
    if (!this.keys.delete(code)) return;
    const action = keysOf(this.g.settings).action[code];
    if (this.holding(action)) return; // with its other key
    if (action === 'drag') this.drag = null;
    if (action === 'scoreboard' && this.g.state) this.g.hud.scoreboard(false);
  }

  /** Is a key for this action held down? */
  holding(action) { return !!keysOf(this.g.settings).of[action]?.some((code) => code && this.keys.has(code)); }

  // --- per frame ---------------------------------------------------------------------------------------------------------------

  /** Show the hero. Afterwards the camera is free again, unless it is set to follow. */
  goToHero() { this.homeUntil = performance.now() + HOMING; }

  lookAt(x, y) {
    this.homeUntil = 0;
    Object.assign(this.g.renderer.cam, { x, y });
  }

  toggleFollow() {
    const { g } = this;
    const on = !g.settings.lockCamera;
    g.setSetting('lockCamera', on);
    const key = keyFor(g.settings, on ? 'follow' : 'home');
    if (on) g.hud.toast(key ? tr`The camera follows your hero. Press ${key} to free it` : tr`The camera follows your hero`);
    else g.hud.toast(key ? tr`The camera is free. ${key} goes back to your hero` : tr`The camera is free`);
  }

  moveCamera(dt) {
    const { state, renderer, settings } = this.g;
    const { cam, view } = renderer;
    const { hero } = state;
    cam.zoom += (this.zoom - cam.zoom) * Math.min(1, dt * 12);

    // Back to life: show the hero. Through a portal: go along if the player was looking at the hero.
    if (hero) {
      const from = this.heroAt;
      const seen = from && from.x > view.x0 && from.x < view.x1 && from.y > view.y0 && from.y < view.y1;
      if (!from || (seen && Math.hypot(hero.px - from.x, hero.py - from.y) > FAR)) this.goToHero();
      this.heroAt = { x: hero.px, y: hero.py };
    } else this.heroAt = null;

    let dx = 0;
    let dy = 0;
    for (const [action, [x, y]] of Object.entries(PAN)) {
      if (!this.holding(action)) continue;
      dx += x;
      dy += y;
    }
    if (dx || dy || this.drag || this.minimapHeld) this.homeUntil = 0; // the player takes over

    const watched = state.you < 0 && this.follow >= 0 ? state.heroOf(this.follow) : null;
    const follow = settings.lockCamera || this.holding('home') || performance.now() < this.homeUntil;
    const target = watched ?? (follow ? hero : null);
    if (settings.edgePan && !this.away && !target && !this.drag && !this.minimapHeld) {
      const edge = this.inside ? EDGE : 2; // panels reach down to the edge: do not slide away while one is used
      if (this.mx <= edge) dx -= 1;
      else if (this.mx >= innerWidth - edge) dx += 1;
      if (this.my <= edge) dy -= 1;
      else if (this.my >= innerHeight - edge) dy += 1;
    }
    if (dx || dy) {
      if (watched) this.follow = -1;
      this.panning = Math.min(1, Math.max(0.4, this.panning) + dt * 3.5); // a short tap moves only a little
      const step = (PAN_SPEED * settings.panSpeed * this.panning * dt) / cam.zoom / Math.hypot(dx, dy);
      cam.x += dx * step;
      cam.y += dy * step;
    } else this.panning = 0;
    if (this.minimapHeld) {
      cam.x = this.minimapHeld.x;
      cam.y = this.minimapHeld.y;
    } else if (target && !this.drag && !dx && !dy) {
      const y = target.py + 62 / renderer.scale; // keep the hero clear of the bottom panel
      const k = Math.hypot(target.px - cam.x, y - cam.y) > FAR ? 1 : 1 - Math.exp(-dt * 14);
      cam.x += (target.px - cam.x) * k;
      cam.y += (y - cam.y) * k;
    }
    const room = renderer.limits();
    cam.x = clamp(cam.x, room.x0, room.x1);
    cam.y = clamp(cam.y, room.y0, room.y1);
    renderer.updateScale();
  }

  update(dt) {
    const { g } = this;
    const { state, renderer } = g;
    this.moveCamera(dt);
    this.pick();

    // holding the right button keeps steering the hero
    if (this.rightHeld && performance.now() > this.rightHeld && this.inside && state.hero) {
      const p = this.mouseWorld();
      if (!this.lastMove || Math.hypot(p.x - this.lastMove[0], p.y - this.lastMove[1]) > 25) {
        g.net.order('move', { x: Math.round(p.x), y: Math.round(p.y) });
        this.lastMove = [p.x, p.y];
      }
      this.rightHeld = performance.now() + 110;
    }

    // cursor
    let cur = 'normal';
    if (this.targeting) cur = this.targeting.attack || this.targeting.info?.on === 'enemy' ? 'aim' : 'target';
    else if (this.hover && state.you >= 0 && this.hover.team !== state.team && this.hover.kind !== K.RUNE && !this.hover.has(F.INVULN)) cur = 'attack';
    if (cur !== this.cursor) {
      this.cursor = cur;
      renderer.cv.style.cursor = CURSORS[cur];
    }
  }

  // --- aiming ----------------------------------------------------------------------------------------------------------------------

  /** What to show on the ground while the player aims. The renderers know how to draw it. */
  shapes() {
    const { state } = this.g;
    const h = state.hero;
    const t = this.targeting ?? (this.preview ? { info: this.info(this.preview), preview: true } : null);
    if (!h || !t) return [];
    const at = { x: h.px, y: h.py };
    const ring = (r, color) => ({ kind: 'ring', ...at, r, color });
    if (t.attack) return [ring((state.me.st?.[12] ?? 150) + h.radius, '#ff8a6a')];
    const { info } = t;
    if (!info) return [];
    const out = [];
    const reach = info.range + (info.target === 'unit' ? h.radius : 0);
    if (info.range && info.target !== 'dir') out.push(ring(reach, '#8fe6ff'));
    if (t.preview) {
      if (!info.range && info.radius) out.push(ring(info.radius, info.color));
      if (info.target === 'dir') out.push(ring(info.range, '#8fe6ff'));
      return out;
    }
    if (!this.inside) return out;
    const p = this.mouseWorld();
    const a = Math.atan2(p.y - h.py, p.x - h.px);
    if (info.target === 'unit') {
      const u = this.aim(info, p.x, p.y);
      if (!u) return out;
      const color = u.team === state.team ? '#7dff8a' : '#ff5a42';
      const far = Math.hypot(u.px - h.px, u.py - h.py) > reach + u.radius;
      out.push({ kind: 'line', ...at, x2: u.px, y2: u.py, color, opacity: far ? 0.35 : 0.8 }, { kind: 'lock', x: u.px, y: u.py, r: u.radius + 20, color });
      if (info.radius) out.push({ kind: 'area', x: u.px, y: u.py, r: info.radius, color: info.color });
    } else if (info.target === 'point') {
      const d = Math.hypot(p.x - h.px, p.y - h.py);
      if (info.anywhere && info.range && d > info.range) { // as far as it goes, in this direction
        p.x = h.px + ((p.x - h.px) / d) * info.range;
        p.y = h.py + ((p.y - h.py) / d) * info.range;
      }
      out.push({ kind: 'area', ...p, r: info.radius || 70, color: info.color });
      if (info.id === 'tp') out.push({ kind: 'portal', ...p, color: '#ffe9a0' });
      else if (info.range && Math.hypot(p.x - h.px, p.y - h.py) > info.range) out.push({ kind: 'line', ...at, x2: p.x, y2: p.y, color: '#ffffff', opacity: 0.35, dash: true });
    } else if (info.target === 'dir') {
      if (info.cone) out.push({ kind: 'cone', ...at, a, r: info.range, half: (info.cone / 360) * Math.PI, color: info.color });
      else out.push({ kind: 'arrow', ...at, a, r: info.range, w: info.width / 2, end: (info.widen || info.width) / 2, color: info.color });
    }
    return out;
  }
}
