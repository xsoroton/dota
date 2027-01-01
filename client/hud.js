// The in-game interface: hero panel, top bar, kill feed, announcements, scoreboard, chat.
import { BUYBACK_COOLDOWN, F, GLYPH_DURATION, K, MAX_LEVEL, TEAM_NAMES, XP_TABLE } from '/shared/constants.js';
import { buffInfo, RUNES } from '/shared/buffs.js';
import { HEROES, abilityMaxLevel } from '/shared/heroes.js';
import { ITEMS } from '/shared/items.js';
import { clamp, fmtTime } from '/shared/util.js';
import { abilityPic, effectPic } from './abilitypic.js';
import { abilityOf, heroOf } from './looks.js';
import { commandBar } from './commands.js';
import { DemoPanel } from './demo.js';
import { $, cls, css, el, html, text } from './dom.js';
import { iconSvg } from './draw.js';
import { itemBox, itemPic, itemTile, parseItem, setOwnHero, TOWN_PORTAL } from './itempic.js';
import { inBrackets, keyFor, label, panKeys } from './keys.js';
import { tr } from './lang.js';
import { Minimap } from './minimap.js';
import { Shop } from './shop.js';
import { heroPortrait } from './sprites.js';
import { ATTR } from './tooltip.js';

export const PLAYER_COLORS = ['#5aa9ff', '#6af0c0', '#d86aff', '#f5e04a', '#ff9a3a', '#ff8ad0', '#b8cf5a', '#6ad4f0', '#3ac06a', '#c08050'];
const STREAK = { 3: 'is on a killing spree', 4: 'is dominating', 5: 'has a mega kill streak', 6: 'is unstoppable', 7: 'is wicked sick', 8: 'is monstrous', 9: 'is godlike' };
const MULTI = { 2: 'Double kill', 3: 'Triple kill', 4: 'Ultra kill', 5: 'Rampage' };
const BUILDING = { tower: 'tower', barracks: 'barracks' };

export class Hud {
  /** @param g the game object, see main.js */
  constructor(g) {
    this.g = g;
    this.root = $('#hud');
    this.minimap = new Minimap(g, $('#minimap'));
    this.commands = commandBar(g);
    this.shop = new Shop(g, $('#shop'));
    this.chat = new Chat(g);
    this.demo = new DemoPanel(g);
    this.nextSlow = 0;
    this.nextMap = 0;
    this.buildCorner();
    this.buildPanel();
    this.buildPurse();
    this.setKeys();
    $('#shop').hidden = true;
  }

  // --- construction ---------------------------------------------------------------------------------------

  buildCorner() {
    const b = (icon, title, onclick) => el('button.round', { html: iconSvg(icon), title, onclick });
    this.perf = el('span#perf');
    this.pauseBtn = b('pause-button', '', () => this.g.net.send({ t: 'pause' }));
    this.boardBtn = b('trophy', '', () => this.scoreboard($('#board').hidden));
    $('#corner').append(
      this.perf,
      this.pauseBtn,
      this.boardBtn,
      b('help', tr`Controls`, () => this.g.showHelp()),
      b('expand', tr`Full screen`, () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}))),
      b('cog', tr`Menu (Esc)`, () => this.menu(true)),
    );
  }

  buildPanel() {
    const p = $('#panel');
    // hero
    this.face = el('img', { alt: '' });
    this.live = el('canvas', { width: 256, height: 256, hidden: true });
    this.lvl = el('b.lvl');
    this.xp = el('i');
    this.heroName = el('div.heroname');
    this.faceBox = el('div.face', {}, this.face, this.live, this.lvl, el('div.xp', {}, this.xp));
    this.stats = {};
    const stat = (key, icon, title) => {
      this.stats[key] = el('b');
      return el('span', { title, html: iconSvg(icon) }, this.stats[key]);
    };
    const attr = (key, color) => {
      this.stats[key] = el('b');
      return el(`span.attr.${key}`, { title: ATTR[key][0], vars: { '--c': color } }, el('i'), this.stats[key]);
    };
    const statBox = el(
      'div.stats', {},
      stat('dmg', 'crossed-swords', tr`Attack damage`), stat('armor', 'checked-shield', tr`Armor (magic resistance)`), stat('ms', 'walking-boot', tr`Movement speed`),
      attr('str', ATTR.str[1]), attr('agi', ATTR.agi[1]), attr('int', ATTR.int[1]),
    );
    // abilities
    this.slots = [];
    const abRow = el('div.abilities');
    for (let i = 0; i < 4; i++) abRow.append(this.slot({ k: 'a', s: i }, 'ab'));
    this.attrBtn = el('button.attrs', { onclick: () => this.g.net.order('level', { s: 4 }), html: `${iconSvg('upgrade')}<b></b>` });
    this.attrBtn.dataset.tip = 'ability:attributes:0';
    abRow.append(this.attrBtn, this.slot({ k: 'tp' }, 'tp'));
    // bars
    const bar = (kind) => {
      const n = { fill: el('i'), now: el('b'), regen: el('small') };
      this[kind] = n;
      return el(`div.vital.${kind}`, {}, n.fill, n.now, n.regen);
    };
    // items
    const inv = el('div.inv');
    for (let i = 0; i < 6; i++) inv.append(this.slot({ k: 'i', s: i }, 'it'));
    this.offerBox = el('div.offers');
    p.append(
      el('div.who', {}, this.faceBox, el('div', {}, this.heroName, statBox)),
      el('div.acts', {}, abRow, bar('hp'), bar('mp')),
      inv, this.offerBox,
    );
  }

  /** One ability or item button. */
  slot(ref, kind) {
    const { g } = this;
    const n = {
      ref, kind, box: [], icon: el('span.icon'), cd: el('span.cd'), cdt: el('span.cdt'), mana: el('span.mana'), count: el('span.count'), charge: el('span.charge'), pips: el('span.pips'),
      plus: el('span.plus', { html: '+' }), key: el('span.key'),
    };
    n.root = el(`button.slot.${kind}`, {}, n.icon, n.cd, n.cdt, n.key, n.mana, n.count, n.charge, n.pips);
    n.wrap = el('div.slotwrap', {}, n.root);
    if (ref.k === 'a') {
      n.wrap.prepend(n.plus);
      n.plus.onclick = () => g.net.order('level', { s: ref.s });
    }
    n.root.onclick = (e) => {
      n.root.blur();
      if (ref.k === 'a' && e.ctrlKey) g.net.order('level', { s: ref.s });
      else g.input.press(ref, { shiftKey: false, altKey: e.altKey });
    };
    n.root.onmouseenter = () => { g.input.preview = ref; };
    n.root.onmouseleave = () => { if (g.input.preview === ref) g.input.preview = null; };
    if (ref.k === 'i') {
      n.root.draggable = true;
      n.root.ondragstart = (e) => {
        if (!g.state.me.inv?.[ref.s]) e.preventDefault();
        else e.dataTransfer.setData('text/plain', String(ref.s));
      };
      n.root.ondragover = (e) => e.preventDefault();
      n.root.ondrop = (e) => {
        e.preventDefault();
        const a = Number(e.dataTransfer.getData('text/plain'));
        if (a !== ref.s) g.net.order('swap', { a, b: ref.s });
      };
      n.root.oncontextmenu = (e) => {
        e.preventDefault();
        this.itemMenu(ref.s, n.root);
      };
    }
    this.slots.push(n);
    return n.wrap;
  }

  itemMenu(s, anchor) {
    $('#itemmenu')?.remove();
    const it = this.g.state.me.inv?.[s];
    if (!it) return;
    const d = ITEMS[it[0]];
    const worth = Math.round(d.cost * (it[5] ? 1 : 0.5) * (d.charges ? it[1] / d.charges : 1));
    const box = el('div#itemmenu', {}, el('button', {
      onclick: () => {
        this.g.net.order('sell', { s });
        box.remove();
      },
    }, tr`Sell ${d.name} for ${worth}`));
    const r = anchor.getBoundingClientRect();
    box.style.left = `${r.left}px`;
    box.style.top = `${r.top - 42}px`;
    document.body.append(box);
    setTimeout(() => addEventListener('mousedown', (e) => { if (!box.contains(e.target)) box.remove(); }, { once: true }), 0);
  }

  buildPurse() {
    const { g } = this;
    this.goldBtn = el('button.gold', { onclick: () => this.shop.toggle(), html: `${iconSvg('two-coins')}<b>0</b><span class="key"></span>` });
    this.goldText = $('b', this.goldBtn);
    this.nextBox = el('button.next', { onclick: () => this.shop.buyNext() });
    this.courierBtn = el('button.tool', { onclick: () => g.net.order('courier', {}), html: `${iconSvg('raven')}<span class="cdt"></span><span class="key"></span>` });
    this.glyphBtn = el('button.tool', { onclick: () => g.net.order('glyph', {}), html: `${iconSvg('shield-echoes')}<span class="cdt"></span><span class="key"></span>` });
    this.kda = el('div.kda');
    this.stashBox = el('div.stash');
    this.followBtn = el('button#follow.tool', { onclick: () => g.input.toggleFollow() }, el('span.icon'), el('span.key'));
    $('#bottom').append(this.followBtn);
    $('#purse').append(this.kda, this.stashBox, this.nextBox, el('div.row', {}, this.courierBtn, this.glyphBtn, this.goldBtn));
  }

  /** Write the player's keys on all buttons. */
  setKeys() {
    const s = this.g.settings;
    const action = { a: (n) => `ability${n}`, i: (n) => `item${n}`, tp: () => 'tp' };
    for (const n of this.slots) text(n.key, keyFor(s, action[n.ref.k](n.ref.s), label));
    for (const [btn, id, title] of [
      [this.goldBtn, 'shop', tr`Shop`], [this.courierBtn, 'courier', tr`Send the courier with your stash`],
      [this.glyphBtn, 'glyph', tr`Fortify: for ${GLYPH_DURATION} seconds nothing can hurt your buildings, and your towers shoot at all enemies in their reach at once. Ready again as soon as you lose a tower`],
    ]) {
      text($('.key', btn), keyFor(s, id, label));
      btn.title = title + inBrackets(s, id);
    }
    text($('.key', this.followBtn), keyFor(s, 'follow', label));
    this.pauseBtn.title = tr`Pause` + inBrackets(s, 'pause');
    this.boardBtn.title = tr`Scoreboard` + inBrackets(s, 'scoreboard', `${tr`hold`} `);
    this.shop.setKeys();
    this.commands.setKeys();
    this.followShown = null; // the text on this button and
    this.deadShown = null; // the box in the middle name keys, too
  }

  // --- start of a match -------------------------------------------------------------------------------------------

  start() {
    const { state } = this.g;
    this.root.hidden = false;
    $('#center').replaceChildren();
    $('#feed').replaceChildren();
    $('#announce').replaceChildren();
    this.inspected = null;
    this.lastItems = [];
    this.minimap.fogVersion = -1;
    this.demo.start();
    this.setPlayers();
    this.me = state.players[state.you];
    cls(this.root, 'spectator', state.you < 0);
    if (this.me) {
      const h = heroOf(this.me.hero);
      setOwnHero(h.id);
      this.face.src = heroPortrait(h.id, 160);
      text(this.heroName, h.name);
      this.slots.forEach((n) => {
        if (n.ref.k !== 'a') return;
        const d = abilityOf(h.abilities[n.ref.s]);
        n.def = d;
        n.id = d.id;
        html(n.icon, abilityPic(d));
        css(n.root, '--c', d.color);
        cls(n.root, 'passive', d.target === 'passive');
        const max = abilityMaxLevel(d.id);
        n.pips.replaceChildren(...Array.from({ length: max }, () => el('i')));
      });
      const tp = this.slots.find((n) => n.ref.k === 'tp');
      html(tp.icon, itemPic(TOWN_PORTAL));
      css(tp.root, '--c', TOWN_PORTAL.color);
      tp.root.dataset.tip = 'ability:tp:1';
      this.shop.start(h.id);
    }
    this.nextSlow = 0;
    this.nextMap = 0;
    this.deadShown = null;
  }

  stop() {
    this.root.hidden = true;
    this.shop.close();
    this.scoreboard(false);
    this.minimap.held = false;
    this.g.input.minimapHeld = null;
  }

  /** Top bar portraits; called again when somebody joins or leaves. */
  setPlayers() {
    const { state } = this.g;
    this.faces = state.players.map((p) => {
      const n = { p, dead: el('span.dead'), hp: el('i'), mp: el('i'), ult: el('span.ult') };
      const h = HEROES[p.hero];
      n.root = el('button.mini', {
        onclick: () => {
          const { input } = this.g;
          if (state.you < 0) input.follow = input.follow === p.id ? -1 : p.id;
          const e = state.heroOf(p.id);
          if (e) this.inspect(e);
        },
      }, el('img', { src: heroPortrait(p.hero, 96), alt: h.name }), n.dead, n.ult, el('div.bars', {}, n.hp, n.mp));
      n.root.style.setProperty('--pc', PLAYER_COLORS[p.id]);
      n.root.dataset.tip = `hero:${p.hero}`;
      cls(n.root, 'me', p.id === state.you);
      return n;
    });
    for (const t of [0, 1]) $(`#faces${t}`).replaceChildren(...this.faces.filter((n) => n.p.team === t).map((n) => n.root));
    this.me = state.players[state.you];
  }

  // --- updates --------------------------------------------------------------------------------------------------------

  update(now) {
    const { state } = this.g;
    if (now >= this.nextMap || this.minimap.held) { // nobody sees more pictures than this on so small a map, and painting it takes long
      this.nextMap = now + 1 / 15;
      this.minimap.draw(now);
    }
    this.updateSlots();
    if (now < this.nextSlow) return;
    this.nextSlow = now + 0.08;
    this.updateTop();
    this.updateHero();
    this.updateFollow();
    this.commands.update();
    this.updateBuffs();
    this.updateInspect();
    this.updateCenter();
    this.shop.update();
    if (!$('#board').hidden) this.drawBoard();
    for (const e of state.ents.values()) if (e.isHero && e.items) this.lastItems[e.pid] = e.items;
    text(this.perf, `${this.g.fps} fps · ${this.g.net.rtt} ms`);
    this.chat.update(now);
  }

  /** In the 3D view the portrait in the panel shows what the hero is doing: every second frame, every third where the computer has enough to do. */
  livePortrait(now) {
    const { renderer, state, fps } = this.g;
    const on = !!renderer.is3d && renderer.levelName !== 'low' && !!state.hero?.fig;
    if (this.live.hidden === on) this.live.hidden = !on;
    this.skip = ((this.skip ?? 0) + 1) % (fps > 40 ? 2 : 3);
    if (on && !this.skip) renderer.livePortrait(this.live, state.hero, now);
  }

  /** The button next to the minimap: does the camera follow the hero? */
  updateFollow() {
    const on = this.g.settings.lockCamera;
    if (on === this.followShown) return;
    this.followShown = on;
    cls(this.followBtn, 'on', on);
    html(this.followBtn.firstChild, iconSvg(on ? 'padlock' : 'padlock-open'));
    this.followBtn.title = on ? tr`The camera follows your hero. Click to free it` : tr`The camera is free. Click to make it follow your hero`;
    this.followBtn.title += inBrackets(this.g.settings, 'follow');
  }

  updateTop() {
    const { state } = this.g;
    const { global } = state;
    if (!global) return;
    const time = state.T / 1000;
    text($('#time'), fmtTime(time));
    text($('#score0'), global.score[0]);
    text($('#score1'), global.score[1]);
    html($('#daynight'), iconSvg(global.day ? 'sun' : 'moon'));
    cls($('#clock'), 'night', !global.day);
    this.faces.forEach((n, i) => {
      const [, , , , , , respawn, , hp, mp, ult] = global.players[i];
      const dead = respawn > 0;
      cls(n.root, 'isdead', dead);
      text(n.dead, dead ? Math.max(0, Math.ceil(respawn - time)) : '');
      css(n.hp, 'width', `${hp >= 0 ? hp : 0}%`);
      css(n.mp, 'width', `${mp >= 0 ? mp : 0}%`);
      cls(n.root, 'ally', hp >= 0);
      cls(n.ult, 'ready', ult !== null && ult <= time);
    });
  }

  updateHero() {
    const { state } = this.g;
    const { me, global } = state;
    if (state.you < 0 || !me.st || !global) return;
    const h = state.hero;
    const [level, k, d, a, lh, dn] = global.players[state.you];
    this.level = level;
    text(this.lvl, level);
    const from = XP_TABLE[level - 1];
    const to = XP_TABLE[level] ?? from;
    css(this.xp, 'width', `${level >= MAX_LEVEL ? 100 : clamp(((me.xp - from) / (to - from)) * 100, 0, 100).toFixed(1)}%`);
    this.faceBox.title = level >= MAX_LEVEL ? tr`Maximum level` : tr`Experience ${me.xp - from} / ${to - from}`;
    const [str, agi, int, dmin, dmax, bonus, armor, mr, , ms, hpR, mpR] = me.st;
    html(this.stats.dmg, `${Math.round((dmin + dmax) / 2)}${bonus ? `<em>+${bonus}</em>` : ''}`);
    html(this.stats.armor, `${armor}<em class="mr">${mr}%</em>`);
    text(this.stats.ms, ms);
    text(this.stats.str, str);
    text(this.stats.agi, agi);
    text(this.stats.int, int);
    for (const q of ['str', 'agi', 'int']) cls(this.stats[q].parentNode, 'primary', HEROES[this.me.hero].attr === q);
    const vit = (n, v, max, regen) => {
      css(n.fill, 'width', `${max ? (v / max) * 100 : 0}%`);
      text(n.now, `${v} / ${max}`);
      text(n.regen, `+${regen}`);
    };
    if (h) {
      vit(this.hp, h.hp, h.maxHp, hpR);
      vit(this.mp, h.mana, h.maxMana, mpR);
    } else {
      css(this.hp.fill, 'width', '0%');
      text(this.hp.now, tr`Dead`);
      text(this.hp.regen, '');
      css(this.mp.fill, 'width', '0%');
      text(this.mp.now, '');
      text(this.mp.regen, '');
    }
    cls($('#panel'), 'dead', !h);
    // attributes button
    const canAttr = this.g.input.canLevel(4);
    text($('b', this.attrBtn), me.attr || '');
    cls(this.attrBtn, 'can', canAttr);
    this.attrBtn.disabled = !canAttr;
    this.attrBtn.dataset.tip = `ability:attributes:${me.attr}`;
    // purse
    if (this.gold !== me.gold) {
      this.gold = me.gold;
      text(this.goldText, me.gold);
    }
    html(this.kda, `<div><b>${k}</b> / <b>${d}</b> / <b>${a}</b></div><span>${tr`${lh} last hits · ${dn} denies`}</span>`);
    const time = state.T / 1000;
    const cour = me.cour < 0 ? Math.ceil(-me.cour - time) : 0;
    text($('.cdt', this.courierBtn), cour > 0 ? cour : '');
    cls(this.courierBtn, 'busy', me.cour === 1);
    cls(this.courierBtn, 'ready', !!me.stash?.length && me.cour === 0);
    cls(this.courierBtn, 'off', cour > 0);
    const gl = Math.ceil(global.glyph - time);
    text($('.cdt', this.glyphBtn), gl > 0 ? gl : '');
    cls(this.glyphBtn, 'off', gl > 0);
    cls(this.glyphBtn, 'ready', gl <= 0 && performance.now() / 1000 < (this.alarmUntil ?? 0)); // it would help right now
    // stash
    const stash = (me.stash ?? []).map((it) => it[0] + (it[6] || '')).join();
    if (stash !== this.stashKey) {
      this.stashKey = stash;
      this.stashBox.replaceChildren(...(stash ? [el('small', {}, tr`Stash`), ...me.stash.map((it, i) => {
        const n = el('button.mini-item', {
          html: itemTile(ITEMS[it[0]], '', it[6]), oncontextmenu: (e) => {
            e.preventDefault();
            this.g.net.order('sell', { s: i, stash: 1 });
          },
        });
        n.dataset.tip = `item:${it[0]}:${tr`In your stash. Fetch it at the base or send the courier. Right-click to sell.`}`;
        return n;
      })] : []));
    }
    this.shop.updateNext(this.nextBox);
    this.shop.updateOffers(this.offerBox);
  }

  /** Cooldowns, mana, charges: every frame, because the sweep should be smooth. */
  updateSlots() {
    const { state, input } = this.g;
    const { me } = state;
    if (state.you < 0 || !me.ab) return;
    const time = Math.min(performance.now() + state.offset, state.T + 40) / 1000;
    const h = state.hero;
    const silenced = h?.has(F.SILENCE | F.HEX | F.STUN);
    for (const n of this.slots) {
      const { ref } = n;
      let cdEnd = 0;
      let cdTotal = 1;
      let mana = 0;
      let usable = true;
      if (ref.k === 'i') {
        const it = me.inv?.[ref.s];
        const id = it ? it[0] : '';
        const look = it?.[6] || null;
        if (n.id !== id || n.look !== look) {
          n.id = id;
          n.look = look;
          html(n.icon, id ? itemPic(ITEMS[id], look) : '');
          css(n.root, '--c', id ? ITEMS[id].color : 'transparent');
          n.root.classList.remove(...n.box);
          n.box = id ? itemBox(ITEMS[id]).split(' ') : [];
          n.root.classList.add(...n.box);
          cls(n.root, 'empty', !id);
          cls(n.root, 'passive', !!id && !ITEMS[id].active);
          const state = ATTR[look]?.[0] ?? (RUNES[look] && tr(RUNES[look].name));
          if (id) n.root.dataset.tip = `item:${id}:${state ? `${tr`Now: ${state}`}. ` : ''}${tr`Right-click to sell, drag to rearrange.`}`;
          else delete n.root.dataset.tip;
        }
        if (!it) {
          text(n.count, '');
          text(n.cdt, '');
          text(n.mana, '');
          cls(n.root, 'cooling', false);
          continue;
        }
        const d = ITEMS[id];
        text(n.count, d.charges || d.stick || d.flask ? it[1] : '');
        cls(n.root, 'reserved', it[4]);
        [, , cdEnd, cdTotal] = it;
        mana = d.active?.mana ?? 0;
        usable = !(d.charges || d.stick || d.flask) || it[1] > 0;
      } else if (ref.k === 'tp') {
        [, cdEnd, cdTotal] = me.tp;
        mana = 50;
      } else {
        const ab = me.ab[ref.s];
        const info = input.info(ref);
        [, cdEnd, cdTotal] = ab;
        mana = ab[0] ? info.mana : 0;
        usable = ab[0] > 0 && !(silenced && n.def.target !== 'passive');
        cls(n.root, 'locked', ab[0] === 0);
        cls(n.root, 'on', ab[3] === 1);
        text(n.count, ab[4] || '');
        const stored = n.def?.charges && ab[0] > 0;
        text(n.charge, stored ? ab[5] : '');
        if (stored) { // the ring around the number fills up until the next charge is there
          const wait = ab[6] - time;
          css(n.charge, '--q', `${wait > 0 ? (360 - clamp((wait / (ab[7] || 1)) * 360, 0, 360)).toFixed(0) : 360}deg`);
          cls(n.charge, 'none', ab[5] < 1);
        }
        const can = input.canLevel(ref.s);
        cls(n.wrap, 'can', can);
        [...n.pips.children].forEach((p, i) => cls(p, 'on', i < ab[0]));
        const tip = `ability:${n.id}:${ab[0]}`;
        if (n.root.dataset.tip !== tip) n.root.dataset.tip = tip;
      }
      const left = cdEnd - time;
      const cooling = left > 0.05;
      cls(n.root, 'cooling', cooling);
      if (cooling) {
        css(n.cd, '--k', `${clamp((left / (cdTotal || 1)) * 360, 0, 360).toFixed(1)}deg`);
        text(n.cdt, left < 1 ? left.toFixed(1) : Math.ceil(left));
      } else {
        if (n.wasCooling && ref.k === 'a' && h && cdTotal > 1.5) {
          n.root.classList.remove('flash');
          void n.root.offsetWidth; // restart the animation
          n.root.classList.add('flash');
        }
        text(n.cdt, '');
      }
      n.wasCooling = cooling;
      text(n.mana, mana || '');
      cls(n.root, 'oom', !!h && mana > h.mana);
      cls(n.root, 'off', !usable || !h);
      const t = input.targeting;
      cls(n.root, 'aiming', !!t?.slot && t.slot.k === ref.k && t.slot.s === ref.s);
    }
  }

  updateBuffs() {
    const { state } = this.g;
    const h = state.you >= 0 ? state.hero : null;
    const list = (h?.buffList ?? []).filter((b) => !b.id.endsWith(':armor'));
    const key = list.map((b) => `${b.id}${b.stacks}${b.debuff}`).join();
    if (key !== this.buffKey) {
      this.buffKey = key;
      this.buffNodes = list.map((b) => {
        const d = abilityOf(b.id.split(':')[0], buffInfo(b.id));
        const n = el(`div.buff${b.debuff ? '.bad' : ''}`, { html: effectPic(d), vars: { '--c': d.color } });
        n.dataset.tip = `buff:${b.id.split(':')[0]}`;
        const t = el('span');
        n.append(t);
        if (b.stacks > 1) n.append(el('b', {}, b.stacks));
        return { root: n, t, id: b.id };
      });
      $('#buffs').replaceChildren(...this.buffNodes.map((n) => n.root));
    }
    const time = state.T / 1000;
    list.forEach((b, i) => text(this.buffNodes[i].t, b.end ? Math.max(0, Math.ceil(b.end - time)) : ''));
  }

  // --- selected unit ---------------------------------------------------------------------------------------------------------

  inspect(e) {
    this.inspected = e;
    this.inspectKey = '';
    this.updateInspect();
  }

  updateInspect() {
    const { state } = this.g;
    const box = $('#inspect');
    let e = this.inspected;
    if (e && state.ents.get(e.id) !== e) e = e.isHero ? state.heroOf(e.pid) : null; // came back from the fog
    if (e) this.inspected = e;
    box.hidden = !e;
    if (!e) return;
    const p = state.players[e.pid];
    const buffs = e.buffList.filter((b) => !b.id.endsWith(':armor'));
    const key = `${e.id}|${e.items}|${buffs.map((b) => b.id + b.stacks).join()}|${e.level}`;
    if (key !== this.inspectKey) {
      this.inspectKey = key;
      const name = e.isHero ? `${HEROES[e.type].name}` : tr(e.name);
      const rel = state.relation(e);
      const nodes = [
        e.isHero ? el('img', { src: heroPortrait(e.type, 96), alt: '' }) : null,
        el('div', {}, el('b.name', {}, name), el('small', {}, p ? tr`${p.name} · level ${e.level}` : tr(TEAM_NAMES[e.team])),
          el('div.vital.hp', {}, el('i'), el('b')), e.maxMana ? el('div.vital.mp', {}, el('i'), el('b')) : null),
      ];
      const items = e.items ? e.items.split(',').filter(Boolean) : [];
      const tiles = items.map((s) => {
        const { id, look } = parseItem(s);
        const n = el('span.mini-item', { html: itemTile(ITEMS[id], '', look) });
        n.dataset.tip = `item:${id}`;
        return n;
      });
      const bs = buffs.map((b) => {
        const d = abilityOf(b.id.split(':')[0], buffInfo(b.id));
        const n = el(`div.buff${b.debuff ? '.bad' : ''}`, { html: effectPic(d), vars: { '--c': d.color } });
        n.dataset.tip = `buff:${b.id.split(':')[0]}`;
        return n;
      });
      box.className = rel;
      box.replaceChildren(el('div.head', {}, ...nodes.filter(Boolean)), tiles.length ? el('div.items', {}, ...tiles) : '', bs.length ? el('div.buffrow', {}, ...bs) : '');
      this.inspHp = $('.hp', box);
      this.inspMp = $('.mp', box);
    }
    css($('i', this.inspHp), 'width', `${(e.hp / e.maxHp) * 100}%`);
    text($('b', this.inspHp), e.kind === K.FOUNTAIN ? tr`Invulnerable` : `${e.hp} / ${e.maxHp}`);
    if (this.inspMp) {
      css($('i', this.inspMp), 'width', `${(e.mana / e.maxMana) * 100}%`);
      text($('b', this.inspMp), `${e.mana} / ${e.maxMana}`);
    }
  }

  // --- centre of the screen: death, pause, spectating ------------------------------------------------------------------------------

  updateCenter() {
    const { g } = this;
    const { state } = g;
    const time = state.T / 1000;
    let mode = '';
    if (g.paused) mode = 'pause';
    else if (state.you < 0) mode = `spec${state.players.map((p) => (p.bot ? 1 : 0)).join('')}`;
    else if (state.me.dead) mode = 'dead';
    else if (time < 0) mode = 'pre';
    const box = $('#center');
    if (mode !== this.deadShown) {
      this.deadShown = mode;
      box.className = mode.slice(0, 4);
      box.replaceChildren();
      if (mode === 'pause') {
        const key = keyFor(g.settings, 'pause');
        box.append(el('h2', {}, tr`Paused`), el('p', {}, g.pausedBy ? tr`by ${g.pausedBy}.` : '', ' ', key ? tr`Press ${key} to continue.` : tr`Click the pause button to continue.`));
      } else if (mode === 'dead') {
        this.respawnText = el('h2');
        this.bbBtn = el('button.main', { onclick: () => g.net.order('buyback', {}) });
        box.append(this.respawnText, el('p', {}, tr`Use the time: open the shop${inBrackets(g.settings, 'shop')} and buy items.`), this.bbBtn);
      } else if (mode === 'pre') {
        this.respawnText = el('h2');
        const caps = (list) => el('span', {}, ...list.map((q) => el('kbd', {}, q)));
        const key = (action, what) => (keyFor(g.settings, action) ? el('span.does', {}, caps([keyFor(g.settings, action)]), what) : null);
        const pan = panKeys(g.settings);
        box.append(
          this.respawnText, el('p', {}, tr`Buy starting items${inBrackets(g.settings, 'shop')}, learn an ability (+) and walk to your lane.`),
          pan.length ? el('p.keys', {}, el('span.does', {}, ...pan.flatMap((k, i) => [i ? tr`or` : '', caps(k)]), tr`move the camera`)) : '',
          el('p.keys', {}, key('home', tr`back to your hero`), key('follow', tr`follow your hero`)),
        );
      } else if (mode.startsWith('spec')) {
        const bots = state.players.filter((p) => p.bot);
        box.append(el('p', {}, bots.length ? tr`You are watching. Take over a bot to play:` : tr`You are watching. Click a portrait to follow a hero.`));
        box.append(el('div.takeover', {}, ...bots.map((p) => {
          const n = el(`button.mini.t${p.team}`, { onclick: () => g.net.send({ t: 'take', pid: p.id }) }, el('img', { src: heroPortrait(p.hero, 96), alt: HEROES[p.hero].name }));
          n.dataset.tip = `hero:${p.hero}`;
          return n;
        })));
      }
    }
    if (mode === 'dead') {
      text(this.respawnText, tr`Respawn in ${Math.max(0, Math.ceil(state.me.dead - time))}`);
      const [cost, at] = state.me.bb;
      const wait = Math.ceil(at - time);
      text(this.bbBtn, wait > 0 ? tr`Buyback ready in ${wait}` : tr`Buy back for ${cost} gold`);
      this.bbBtn.disabled = wait > 0 || state.me.gold < cost;
      this.bbBtn.title = tr`Return to life immediately. ${BUYBACK_COOLDOWN / 60} minutes cooldown.`;
    } else if (mode === 'pre') text(this.respawnText, tr`Creeps spawn in ${Math.ceil(-time)}`);
  }

  // --- messages --------------------------------------------------------------------------------------------------------------------------

  error(msg) {
    this.toast(msg, 'bad');
    this.g.sound.play('error');
  }

  toast(msg, kind = '') {
    const box = $('#toasts');
    const last = box.lastElementChild;
    if (last && last.textContent === msg) last.remove();
    const n = el(`div.toast${kind ? `.${kind}` : ''}`, {}, msg);
    box.append(n);
    while (box.children.length > 3) box.firstElementChild.remove();
    setTimeout(() => n.remove(), 2600);
  }

  announce(big, small = '', kind = '') {
    const n = el(`div.ann${kind ? `.${kind}` : ''}`, {}, el('b', {}, big), small ? el('span', {}, small) : null);
    const box = $('#announce');
    box.append(n);
    while (box.children.length > 2) box.firstElementChild.remove();
    setTimeout(() => n.remove(), 3800);
  }

  feed(...nodes) {
    const n = el('div.entry', {}, ...nodes);
    const box = $('#feed');
    box.append(n);
    while (box.children.length > 6) box.firstElementChild.remove();
    setTimeout(() => n.remove(), 9000);
  }

  tag(pid) {
    const p = this.g.state.players[pid];
    return el(`span.tag.t${p.team}`, {}, el('img', { src: heroPortrait(p.hero, 48), alt: '' }), p.name);
  }

  /** Called when enemy heroes attack one of your buildings. */
  underAttack(b) {
    this.alarmUntil = performance.now() / 1000 + 6;
    const what = `${b.lane ? `${b.lane} ` : ''}${b.kind === K.TOWER ? 'tower' : b.kind === K.ANCIENT ? 'Ancient' : 'barracks'}`;
    this.toast(tr`Your ${tr(what)} is under attack`, 'bad');
    this.g.markers.push({ kind: 'alarm', x: b.px, y: b.py, color: '#ff4a3a', name: '', t: performance.now() / 1000, dur: 4 });
    this.g.sound.say(`Your ${what} is under attack`, { drums: false, wait: 500 });
  }

  /** Global and team events. */
  event(ev) {
    const { g } = this;
    const { state, sound } = g;
    const name = (pid) => state.players[pid]?.name ?? '?';
    const hero = (pid) => HEROES[state.players[pid]?.hero]?.name ?? '?';
    const ico = (i) => el('span.vs', { html: iconSvg(i) });
    const myTeam = state.team;
    switch (ev[0]) {
      case 'kill': {
        const [, killer, victim, assists, gold, src] = ev;
        if (killer >= 0) {
          this.feed(this.tag(killer), ico('crossed-swords'), this.tag(victim), el('small', {}, `+${gold}`));
          if (killer === state.you) {
            this.announce(tr`You killed ${hero(victim)}`, tr`+${gold} gold`, 'good');
            sound.play('kill', null, { bus: 'news' });
          } else if (assists.includes(state.you)) sound.play('gold');
          sound.play(state.players[victim].team === myTeam ? 'allydeath' : 'enemydeath', null, { bus: 'news', gain: killer === state.you ? 0.3 : 1 });
          setTimeout(() => sound.talk(state.heroOf(killer), 'kill', { chance: killer === state.you ? 0.9 : 0.4 }), 650);
        } else {
          this.feed(ico(src === K.TOWER ? 'stone-tower' : 'skull-crossed-bones'), this.tag(victim));
          sound.play(state.players[victim].team === myTeam ? 'allydeath' : 'enemydeath', null, { bus: 'news' });
        }
        break;
      }
      case 'ann': {
        const [, what, pid, n] = ev;
        const mine = pid === state.you;
        if (what === 'first') {
          this.announce(tr`First blood`, tr`${name(pid)} strikes first`, mine ? 'good' : '');
          sound.play('first', null, { bus: 'news' });
          sound.say('First blood', { drums: false, wait: 700 });
        } else if (what === 'multi') {
          this.announce(tr(MULTI[Math.min(5, n)]), `${name(pid)} (${hero(pid)})`, mine ? 'good' : '');
          sound.say(MULTI[Math.min(5, n)]);
        } else if (what === 'streak') {
          this.announce(`${hero(pid)} ${tr(STREAK[Math.min(9, n)] ?? '')}`, tr`${n} kills without dying`, mine ? 'good' : '');
          if (n >= 5) sound.say(STREAK[Math.min(9, n)].replace(/^(is|has)( a)?( on a)? /, ''));
        }
        break;
      }
      case 'bk': {
        const [, team, kind, type, lane, pid, denied] = ev;
        if (kind === K.ANCIENT) break;
        const what = kind === K.BARRACKS ? `${type} ${BUILDING.barracks}` : BUILDING.tower;
        const where = lane ? `${lane} ` : '';
        const shown = tr(where + what);
        this.feed(pid >= 0 ? this.tag(pid) : el(`span.tag.t${1 - team}`, {}, TEAM_NAMES[1 - team]), ico(kind === K.TOWER ? 'stone-tower' : 'barracks'), el(`span.tag.t${team}`, {}, tr`${TEAM_NAMES[team]} ${shown}`, denied ? ` (${tr`denied`})` : ''));
        sound.play(team === myTeam ? 'towerlost' : 'tower', null, { bus: 'news' });
        if (myTeam < 2) sound.say(`${team === myTeam ? 'Your' : 'Enemy'} ${where}${what} has fallen`, { drums: false, wait: 900 });
        const again = team === myTeam && kind === K.TOWER ? tr`You can fortify your buildings again${inBrackets(g.settings, 'glyph')}` : '';
        if (myTeam < 2) this.announce(team === myTeam ? tr`Your ${shown} has fallen` : tr`${shown} destroyed`.replace(/^./, (c) => c.toUpperCase()), again, team === myTeam ? 'bad' : 'good');
        break;
      }
      case 'boss':
        this.feed(this.tag(ev[2]), ico('minotaur'), tr`Roshan slain`);
        this.announce(tr`Roshan has fallen`, tr`The ${TEAM_NAMES[ev[1]]} took the Aegis`, ev[1] === myTeam ? 'good' : 'bad');
        sound.play('horn', null, { bus: 'news' });
        sound.say('Roshan has fallen', { drums: false, wait: 1500 });
        break;
      case 'bb': this.feed(this.tag(ev[1]), ico('two-coins'), tr`bought back`); break;
      case 'glyph':
        this.feed(el(`span.tag.t${ev[1]}`, {}, TEAM_NAMES[ev[1]]), ico('shield-echoes'), tr`fortified their buildings`);
        sound.play('shield');
        break;
      case 'cmd': this.commands.given(ev); break;
      case 'say': this.commands.answer(ev); break;
      case 'msg':
        if (ev[2] === undefined || ev[2] === state.you) this.toast(tr(ev[1]));
        break;
      case 'siege':
        this.announce(tr`The walls are crumbling`, tr`From now on buildings fall faster and heroes stay dead longer`, 'bad');
        sound.play('horn', null, { bus: 'news' });
        sound.say('The walls are crumbling', { drums: false, wait: 1500 });
        break;
      case 'over':
        sound.finish(myTeam > 1 || ev[1] === myTeam);
        sound.say(`${TEAM_NAMES[ev[1]]} victory`, { drums: false, wait: 1400 });
        this.announce(tr`${TEAM_NAMES[ev[1]]} victory`, '', 'big');
        break;
      default:
    }
  }

  /** Events only this player gets. */
  privateEvent(ev) {
    const { g } = this;
    switch (ev[0]) {
      case 'g':
        g.fx.gold(ev[1], ev[2], ev.length > 4 ? { x: ev[4], y: ev[5] } : null);
        g.sound.play('gold');
        break;
      case 'buy':
        g.sound.play('buy');
        if (ev[3]) this.toast(ev[2] ? tr`Combined into ${ITEMS[ev[1]].name}` : tr`Combined into ${ITEMS[ev[1]].name}, waiting in your stash`, 'good');
        else this.toast(ev[2] ? tr`${ITEMS[ev[1]].name} bought` : tr`${ITEMS[ev[1]].name} bought, waiting in your stash`, 'good');
        break;
      case 'sell':
        g.sound.play('sell');
        this.toast(tr`${ITEMS[ev[1]].name} sold for ${ev[2]}`);
        break;
      case 'dl': g.sound.play('buy'); break;
      case 'err': this.error(tr(ev[1])); break;
      default:
    }
  }

  // --- scoreboard ----------------------------------------------------------------------------------------------------------------------------------

  scoreboard(on) {
    $('#board').hidden = !on;
    if (on) this.drawBoard();
  }

  drawBoard() {
    const { state } = this.g;
    const { global } = state;
    if (!global) return;
    const key = JSON.stringify(global.players.map((p) => p.slice(0, 8))) + this.lastItems.join('/') + state.players.map((p) => p.name + p.bot).join();
    if (key === this.boardKey) return;
    this.boardKey = key;
    const team = (t) => {
      const rows = state.players.filter((p) => p.team === t).map((p) => {
        const [level, k, d, a, lh, dn, , net] = global.players[p.id];
        const items = (this.lastItems[p.id] ?? '').split(',').filter(Boolean);
        return el(
          `tr${p.id === state.you ? '.me' : ''}`, {},
          el('td.p', {}, el('img', { src: heroPortrait(p.hero, 48), alt: '' }), el('span', {}, el('b', {}, p.name), el('small', {}, `${HEROES[p.hero].name}${p.bot ? ` · ${tr`bot (${tr(p.bot)})`}` : ''}`))),
          ...[level, k, d, a, `${lh}/${dn}`, net >= 0 ? net : '?'].map((v) => el('td', {}, String(v))),
          el('td.items', {}, ...items.map((s) => {
            const { id, look } = parseItem(s);
            const n = el('span.mini-item', { html: itemTile(ITEMS[id], '', look) });
            n.dataset.tip = `item:${id}`;
            return n;
          })),
        );
      });
      return el(`table.t${t}`, {}, el('thead', {}, el('tr', {}, el('th.p', {}, `${TEAM_NAMES[t]} · ${global.score[t]}`), ...[tr`Lvl`, 'K', 'D', 'A', 'LH/DN', tr`Worth`, tr`Items`].map((h) => el('th', {}, h)))), el('tbody', {}, ...rows));
    };
    $('#board').replaceChildren(team(0), team(1));
  }

  // --- popups ---------------------------------------------------------------------------------------------------------------------------------------------

  /** Close the topmost popup. Returns false if there was none. */
  closeTop() {
    for (const id of ['#help', '#menu']) {
      if (!$(id).hidden) {
        $(id).hidden = true;
        return true;
      }
    }
    if (this.shop.isOpen) {
      this.shop.close();
      return true;
    }
    if (this.inspected) {
      this.inspect(null);
      return true;
    }
    return false;
  }

  menu(on) { this.g.showMenu(on); }
}

class Chat {
  constructor(g) {
    this.g = g;
    this.team = true;
    this.form = $('#chatform');
    this.input = $('#chatinput');
    this.log = $('#chatlog');
    this.input.ariaLabel = tr`Chat message`;
    this.form.onsubmit = (e) => {
      e.preventDefault();
      const msg = this.input.value.trim();
      if (msg) g.net.send({ t: 'chat', text: msg, team: this.team && g.state.you >= 0 ? 1 : 0 });
      this.close();
    };
    this.input.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') this.close();
      if (e.key === 'Tab') {
        e.preventDefault();
        this.setTeam(!this.team);
      }
    };
    this.input.onblur = () => this.close();
  }

  setTeam(on) {
    this.team = on && this.g.state.you >= 0;
    text($('#chatto'), this.team ? tr`Team` : tr`All`);
  }

  open(team) {
    this.setTeam(team);
    this.form.hidden = false;
    this.input.value = '';
    this.input.focus();
    this.log.classList.add('open');
  }

  close() {
    this.form.hidden = true;
    this.log.classList.remove('open');
    if (document.activeElement === this.input) this.input.blur();
  }

  add(m) {
    const { state } = this.g;
    const p = state?.players[m.pid];
    const n = el(`p${m.sys ? '.sys' : ''}`, {}, m.sys ? null : el('b', { style: { color: p ? PLAYER_COLORS[p.id] : '#ccc' } }, `${m.team ? `[${tr`Team`}] ` : ''}${m.from}: `), m.sys ? tr(m.text) : m.text);
    n.born = performance.now() / 1000;
    this.log.append(n);
    while (this.log.children.length > 60) this.log.firstElementChild.remove();
    this.log.scrollTop = this.log.scrollHeight;
    if (!m.sys && !m.quiet) this.g.sound.play('chat');
  }

  clear() { this.log.replaceChildren(); }

  update(now) {
    for (const n of this.log.children) cls(n, 'old', now - n.born > 9);
  }
}
