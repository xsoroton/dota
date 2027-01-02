// Entry point: wires network, state, renderer and interface together and runs the frame loop.
import { wear } from './looks.js';
import { HEROES } from '/shared/heroes.js';
import { TEAM_NAMES } from '/shared/constants.js';
import { MAPS, mapOf } from '/shared/map.js';
import { fmtTime } from '/shared/util.js';
import { ITEMS } from '/shared/items.js';
import { Sound } from './audio.js';
import { Controls } from './controls.js';
import { isMobile } from './device.js';
import { $, el, text } from './dom.js';
import { iconSvg } from './draw.js';
import { itemTile, parseItem } from './itempic.js';
import { Hud, PLAYER_COLORS } from './hud.js';
import { Input } from './input.js';
import { LAYOUTS, cleanBinds, keyFor, keysOf, label, panKeys } from './keys.js';
import { LANG, LANGUAGES, setLang, tr } from './lang.js';
import { Lobby } from './lobby.js';
import { Net } from './net.js';
import { Renderer } from './renderer.js';
import { heroPortrait, usePortraits } from './sprites.js';
import { GameState } from './state.js';
import { setupTooltips } from './tooltip.js';

const DEFAULTS = {
  name: '', keys: 'wasd', binds: {}, quickCast: false, lockCamera: false, edgePan: true, panSpeed: 1, autoAttack: true, autoBuy: false, autoSkill: false, autoCourier: true,
  lastHit: true, rightDeny: true, shake: true, volume: 0.5, music: 0.6, effects: 0.7, voices: 0.7, announcer: true, talk: true, picture: 'auto', botLevel: 'normal',
  map: 'three', // the last one that was played, so that the right one is there when the page has loaded
};
const STORE = 'lancients.settings';
const VERSION = 2; // since 2 the camera is free; before that everybody had "follow my hero" saved without choosing it
const NAMES = ['Wanderer', 'Challenger', 'Farmer', 'Roamer', 'Ganker', 'Pathfinder', 'Watcher', 'Rookie'];
/** How the battlefield can be drawn. */
const PICTURES = { auto: tr`Automatic`, high: tr`3D, all details`, medium: tr`3D, medium`, low: tr`3D, fast`, flat: tr`Flat map`, quick: tr`Flat map, fast` };
/** Settings the server has to know about, and their names there. */
const SERVER_OPTIONS = { autoAttack: 'attack', autoBuy: 'buy', autoSkill: 'skill', autoCourier: 'courier' };

function loadSettings() {
  let saved = {};
  try {
    saved = { ...JSON.parse(localStorage.getItem(STORE) ?? '{}') };
    if ((saved.version ?? 1) < 2) delete saved.lockCamera;
  } catch {
    // start with defaults
  }
  const out = { ...DEFAULTS, ...saved, binds: cleanBinds(saved.binds), version: VERSION };
  if (!out.name) out.name = `${NAMES[Math.floor(Math.random() * NAMES.length)]} ${Math.floor(Math.random() * 90 + 10)}`;
  return out;
}

/** Every hero of a match appears as chosen for it. */
const dressAll = (players) => { for (const p of players) wear(p.hero, p.look); };

class Game {
  constructor() {
    this.settings = loadSettings();
    this.heroes = HEROES;
    this.state = null;
    this.markers = [];
    this.paused = false;
    this.fps = 0;
    this.map = mapOf(this.settings.map in MAPS ? this.settings.map : 'three'); // the one the lobby has chosen
    this.growing = false; // its land is not ready yet
    this.views = {}; // the flat and the 3D view, as soon as they are needed
    this.renderer = null;
    this.parts = { Input, Hud, Lobby }; // a phone has its own, and
    this.hand = null; // draws some things differently, see mobile/game.js
  }

  /** Prepare the picture, then everything that depends on it. */
  async start() {
    this.sound = new Sound(this); // loads its sounds while the map is being built
    await this.chooseView(loaded);
    await document.fonts.ready;
    this.net = new Net(() => this.settings.name, this.handlers());
    this.controls = new Controls(this);
    this.input = new this.parts.Input(this);
    this.hud = new this.parts.Hud(this);
    this.lobby = new this.parts.Lobby(this);
    // what the tooltips of the player's own abilities and items are reduced by
    setupTooltips(this.settings, () => ({ cdr: this.state?.me.st?.[16] ?? 0, ultCdr: this.state?.me.st?.[18] ?? 0 }));
    addEventListener('beforeunload', (e) => {
      if (this.state && !this.state.ended && !this.state.demo && this.state.you >= 0) e.preventDefault();
    });
    addEventListener('keydown', () => this.sound.unlock());
    addEventListener('pointerdown', () => this.sound.unlock());
    $('#loading').hidden = true;
    this.run();
  }

  /** Switch to the view the settings ask for, one change after the other. */
  chooseView(progress = () => {}) {
    this.changing = (this.changing ?? Promise.resolve()).then(() => this.changeView(progress));
    return this.changing;
  }

  /**
   * Another map. Its land begins to grow as soon as the lobby names it, so that it is there when the match starts. Should it
   * still be growing then, everybody waits behind the curtain.
   */
  chooseMap(id) {
    const map = mapOf(id);
    if (map === this.map) return;
    this.map = map;
    this.growing = true;
    this.setSetting('map', map.id);
    this.changing = this.changing.then(async () => {
      if (this.map !== map) return; // changed once more meanwhile
      try {
        await this.renderer.setMap(map, loaded);
      } catch (e) {
        console.error('No land:', e);
      }
      this.growing = this.map !== map;
      if (!this.growing && this.state) this.arrive();
      this.curtain();
    });
  }

  curtain() { $('#loading').hidden = !this.growing || !this.state; }

  /** Without a usable graphics card the flat map takes over. */
  async changeView(progress) {
    const { map } = this;
    const picture = this.tooSlow && this.settings.picture === 'auto' ? 'flat' : this.settings.picture;
    const old = this.renderer;
    let r = null;
    if (!(picture in PICTURES) || !/flat|quick/.test(picture)) {
      try {
        if (this.views.solid) this.views.solid.setLevel(picture);
        else {
          const { Renderer3D } = await import('./view3d.js');
          this.views.solid = await Renderer3D.create($('#stage'), $('#view'), { map, level: picture, hand: this.hand, progress });
          if (this.views.solid) {
            usePortraits(this.views.solid.portraits(HEROES));
            this.lobby?.setFaces();
            if (this.state) this.hud.setPlayers();
          }
        }
        r = this.views.solid;
      } catch (e) {
        console.error('No 3D view:', e);
        this.views.solid = null;
      }
      if (r?.lost) r = null;
    }
    if (!r) {
      r = this.views.flat ??= new Renderer($('#view'));
      r.quality = picture === 'quick' ? 0.5 : 1;
    }
    await r.setMap(map, progress); // the other view may have been away while the map changed
    if (old && old !== r) {
      Object.assign(r.cam, old.cam);
      if (r.map === old.map) r.fogNow.set(old.fogNow);
      r.night = old.night;
    }
    r.resize();
    r.onlost = () => this.lostView();
    r.onslow = () => this.slowView();
    this.renderer = r;
    $('#stage').hidden = !r.is3d;
    if (this.state && old !== r) this.fx = this.makeEffects();
  }

  /** The graphics card gave up: go on with the flat map. */
  async lostView() {
    this.settings.picture = 'flat';
    await this.chooseView();
    this.toast(tr`The 3D picture stopped working on this computer. The flat map takes over.`);
  }

  /** Even the simplest 3D picture stutters. */
  async slowView(news = tr`This computer is slow at 3D, so the game now shows the flat map. Menu > Picture brings 3D back.`) {
    this.tooSlow = true;
    await this.chooseView();
    this.toast(news);
  }

  makeEffects() {
    const g = this;
    return this.renderer.effects({
      get state() { return g.state; },
      get sound() { return g.sound; },
      shake: (a) => this.renderer.shake(a),
      drawCorpse: (c, q) => this.renderer.drawCorpse(c, q),
    });
  }

  // --- network ---------------------------------------------------------------------------------------------

  handlers() {
    return {
      open: () => { $('#offline').hidden = true; },
      close: () => { $('#offline').hidden = false; },
      welcome: (m) => {
        this.lobby.id = m.id;
        if (!this.state) this.lobby.open();
      },
      lobby: (m) => {
        this.chooseMap(m.map);
        this.lobby.update(m);
        this.hud?.demo.refresh();
        if (!m.playing && this.state && !this.state.ended) this.leaveMatch(); // the server was restarted
      },
      start: (m) => this.enterMatch(m),
      demo: ({ free, creeps }) => {
        if (!this.state?.demo) return;
        this.state.demo = { free, creeps };
        this.hud.demo.show();
      },
      s: (m) => this.state?.apply(m),
      players: (m) => {
        if (!this.state) return;
        this.state.players = m.players;
        dressAll(m.players);
        this.hud.setPlayers();
      },
      pause: (m) => {
        this.paused = m.on;
        this.pausedBy = m.by;
      },
      chat: (m) => {
        if (this.state) this.hud.chat.add(m);
        else this.lobby.chat(m);
      },
      end: (m) => this.showEnd(m),
      aborted: (m) => {
        this.leaveMatch();
        this.toast(tr(m.text));
      },
    };
  }

  enterMatch(m) {
    dressAll(m.players); // before anything of the match is drawn
    const again = this.state && !this.state.ended && this.state.team === m.team && this.state.you === m.you;
    this.state = new GameState(m);
    this.state.demo = m.demo ?? null;
    this.chooseMap(m.map);
    this.curtain();
    this.paused = m.paused;
    this.pausedBy = '';
    this.markers = [];
    this.fx = this.makeEffects();
    this.lobby.close();
    $('#end').hidden = true;
    $('#menu').hidden = true;
    this.controls.close();
    this.input.reset();
    this.hud.start();
    if (!again || m.demo) {
      this.hud.chat.clear();
      this.arrive();
      if (m.you >= 0 && !m.demo) {
        this.hud.announce(tr`Fight for the ${TEAM_NAMES[m.team]}`, tr`You are ${HEROES[m.players[m.you].hero].name}`, 'big');
        this.sound.play('horn', null, { bus: 'news' });
        this.sound.say('The battle begins', { drums: false, wait: 2300 });
        const { state } = this;
        setTimeout(() => { if (this.state === state) this.sound.talk(state.hero, 'start'); }, 4600);
      }
      this.hints(m);
    }
    if (m.you >= 0) for (const k of Object.keys(SERVER_OPTIONS)) this.sendOption(k);
  }

  /** The first look at the battlefield: at your hero, or at the middle, still in the fog. */
  arrive() {
    const { renderer: r, state: { hero: h, map: { size } } } = this;
    r.fogNow.fill(1);
    Object.assign(r.cam, h ? { x: h.x, y: h.y } : { x: size / 2, y: size / 2 });
  }

  /** What a player should know at the start of a match. */
  hints(m) {
    const pan = panKeys(this.settings).map((k) => k.join(' '));
    const [home, follow] = ['home', 'follow'].map((a) => keyFor(this.settings, a));
    const hero = [home && tr`${home} goes back to your hero.`, follow && tr`${follow} follows it.`].filter(Boolean).join(' ');
    const edges = pan.length ? tr`${pan.join(', ')} or the edges of the screen move the camera.` : tr`The edges of the screen move the camera.`;
    this.hud.chat.add({ sys: 1, text: `${edges} ${m.you >= 0 ? hero : tr`Click a portrait at the top to follow a hero.`}` });
    if (this.state.players.some((p) => p.bot && p.team === m.team)) this.hud.chat.add({ sys: 1, text: tr`Your bots listen to you: use the buttons above the map, or hold Alt and click an enemy tower.` });
  }

  leaveMatch() {
    this.state = null;
    this.curtain();
    this.fx = null;
    this.hud.stop();
    $('#end').hidden = true;
    $('#menu').hidden = true;
    this.controls.close();
    this.renderer.cv.style.cursor = '';
    this.input.cursor = '';
    this.lobby.open();
  }

  sendOption(k) { this.net.order('opt', { o: SERVER_OPTIONS[k], v: this.settings[k] ? 1 : 0 }); }

  setSetting(k, v) {
    this.settings[k] = v;
    try {
      localStorage.setItem(STORE, JSON.stringify(this.settings));
    } catch {
      // not persistent in private windows
    }
    if (/^(volume|music|effects|voices)$/.test(k)) this.sound.applyVolume();
    if (k === 'picture') {
      this.tooSlow = false;
      this.chooseView();
    }
    if (k === 'keys' || k === 'binds') {
      this.input.release();
      this.hud.setKeys();
      this.lobby.setKeys();
    }
    if (k in SERVER_OPTIONS && this.state?.you >= 0) this.sendOption(k);
  }

  toast(msg) {
    if (this.state) this.hud.toast(msg);
    else this.lobby.chat({ sys: 1, text: msg });
  }

  // --- frame loop ------------------------------------------------------------------------------------------------

  run() {
    let last = performance.now();
    let frames = 0;
    let since = last;
    const frame = (t) => {
      requestAnimationFrame(frame);
      if (!this.due(t)) return;
      const ms = t - last;
      const dt = Math.min(0.1, ms / 1000);
      last = t;
      frames++;
      if (t - since > 500) {
        this.fps = Math.round((frames * 1000) / (t - since));
        frames = 0;
        since = t;
      }
      if (this.state) this.play(dt, t / 1000, ms > 1500);
      else this.idle(dt, t / 1000);
    };
    requestAnimationFrame(frame);
  }

  /** Shall there be a new picture now? A phone leaves some out. */
  due() { return true; }

  play(dt, now, skipped) {
    const { state, fx, hud } = this;
    const due = state.advance();
    const instant = state.instant.splice(0);
    if (this.growing) return; // behind the curtain
    if (!skipped) { // otherwise the tab was in the background, and what happened meanwhile is old news
      for (const ev of due) {
        if (GLOBAL.has(ev[0])) hud.event(ev);
        else {
          this.sound.hear(ev);
          fx.handle(ev);
        }
      }
      for (const ev of instant) hud.privateEvent(ev);
    }
    this.input.update(dt);
    this.sound.update(dt, state.ended ? 'end' : 'match', skipped);
    fx.update(this.paused ? 0 : dt);
    hud.livePortrait(now);
    this.renderer.draw(this, dt);
    hud.update(now);
  }

  /** Slow flight over the map behind the lobby. */
  idle(dt, t) {
    const r = this.renderer;
    const { size } = r.map;
    r.cam.x = size * (0.5 + Math.sin(t * 0.045) * 0.26);
    r.cam.y = size * (0.5 + Math.sin(t * 0.031 + 1.7) * 0.23);
    r.cam.zoom = 0.9;
    this.lobby.frame(t, dt);
    r.updateScale();
    r.drawLandscape(t);
    this.sound.update(dt, 'lobby');
  }

  /** A player shows the team something on the map. */
  mark(pid, name, x, y) { this.markers.push({ kind: 'ping', x, y, color: PLAYER_COLORS[pid] ?? '#fff', name, t: performance.now() / 1000, dur: 2.6 }); }

  // --- popups --------------------------------------------------------------------------------------------------------

  /** Buttons to choose a keyboard layout. */
  layoutPicker(changed) {
    return el('div.choice', {}, ...Object.entries(LAYOUTS).map(([id, l]) => {
      const abilities = [0, 1, 2, 3].map((i) => keyFor({ ...this.settings, keys: id }, `ability${i}`, label) || '–');
      return el(`button${this.settings.keys === id ? '.on' : ''}`, {
        onclick: () => {
          this.setSetting('keys', id);
          changed();
        },
      }, l.name, el('small', {}, tr`Abilities ${abilities.join(' ')}`));
    }));
  }

  /** Every language under its own name, so that everybody finds theirs. */
  languagePicker() {
    const pick = (e) => {
      this.state = null; // or the browser asks whether to leave the match
      setLang(e.target.value);
    };
    return el('select', { ariaLabel: tr`Language`, title: tr`Language`, onchange: pick }, ...Object.entries(LANGUAGES).map(([id, name]) => el('option', { value: id, selected: id === LANG }, name)));
  }

  toggle(key, title, note) {
    const input = el('input', { type: 'checkbox', checked: this.settings[key], onchange: () => this.setSetting(key, input.checked) });
    return el('label.opt', {}, input, el('span', {}, title, note ? el('small', {}, note) : null));
  }

  picturePicker() {
    const picture = el('select', { onchange: () => this.setSetting('picture', picture.value) }, ...Object.entries(PICTURES).map(([v, l]) => el('option', { value: v, selected: this.settings.picture === v }, l)));
    return picture;
  }

  slider(key, title, min, max) {
    const input = el('input', { type: 'range', min, max, step: 0.05, value: this.settings[key], oninput: () => this.setSetting(key, Number(input.value)) });
    return el('label.opt', {}, el('span', {}, title), input);
  }

  /** Something was changed in the control settings, which lie on top of the other popups. */
  refreshPopups() {
    if (!$('#menu').hidden) this.showMenu(true);
    if (!$('#help').hidden) this.showHelp();
  }

  showMenu(on) {
    const box = $('#menu');
    box.hidden = !on;
    if (!on) return;
    const s = this.settings;
    const toggle = (...a) => this.toggle(...a);
    const slider = (...a) => this.slider(...a);
    const close = () => { box.hidden = true; };
    box.replaceChildren(el('div.box', {},
      el('div.helphead', {}, el('h2', {}, tr`Menu`), this.languagePicker()),
      el('div.opts', {},
        el('section', {}, el('h4', {}, tr`Camera and keys`),
          this.layoutPicker(() => this.showMenu(true)),
          el('button.wide', { onclick: () => this.controls.open() }, tr`Change keys and mouse buttons`),
          slider('panSpeed', tr`Camera speed`, 0.4, 2),
          toggle('edgePan', tr`Move the camera at the screen edges`),
          toggle('lockCamera', tr`Camera follows my hero`, keyFor(s, 'follow') ? tr`Key: ${keyFor(s, 'follow')}` : '')),
        el('section', {}, el('h4', {}, tr`Fighting`),
          toggle('quickCast', tr`Quick cast`, tr`Abilities fire at the cursor without a second click`),
          toggle('autoAttack', tr`Attack automatically when idle`),
          toggle('rightDeny', tr`Right-click denies weak allied creeps`)),
        el('section', {}, el('h4', {}, tr`Assistance`),
          toggle('autoBuy', tr`Buy recommended items for me`),
          toggle('autoSkill', tr`Learn abilities for me`),
          toggle('autoCourier', tr`Send the courier automatically`),
          toggle('lastHit', tr`Highlight creeps I can last-hit`)),
        el('section', {}, el('h4', {}, tr`Sound and picture`),
          slider('volume', tr`Volume`, 0, 1),
          slider('music', tr`Music`, 0, 1),
          slider('effects', tr`Effects`, 0, 1),
          slider('voices', tr`Voices`, 0, 1),
          toggle('announcer', tr`Spoken announcements`),
          toggle('talk', tr`Heroes talk`),
          toggle('shake', tr`Camera shake`),
          el('label.opt', {}, el('span', {}, tr`Picture`), this.picturePicker()))),
      el('div.buttons', {},
        el('button', { onclick: () => this.showHelp() }, tr`How to play`),
        this.state && this.lobby.isHost ? el('button.danger', { onclick: () => { if (confirm(tr`End the match for everyone?`)) this.net.send({ t: 'abort' }); } }, tr`End match`) : null,
        el('button.main', { onclick: close }, this.state ? tr`Continue` : tr`Close`))));
    box.onmousedown = (e) => { if (e.target === box) close(); };
  }

  showHelp() {
    const box = $('#help');
    const s = this.settings;
    const k = (action) => keyFor(s, action);
    // rows of [what to press, what it does]; without a key there is nothing to tell
    const keys = (...rows) => el('dl', {}, ...rows.filter(([press]) => press.every(Boolean)).flatMap(([press, does]) => [
      el('dt', {}, ...press.map((q) => (q === '+' ? ' + ' : q === 'to' ? ` ${tr`to`} ` : el('kbd', {}, q)))), el('dd', {}, does)]));
    const codes = keysOf(s).of;
    const wheel = codes.zoomIn.includes('WheelUp') && codes.zoomOut.includes('WheelDown');
    const items = [0, 1, 2, 3, 4, 5].map((i) => k(`item${i}`));
    const ab = [0, 1, 2, 3].map((i) => k(`ability${i}`));
    const close = () => { box.hidden = true; };
    box.replaceChildren(el('div.box.wide', {},
      el('div.helphead', {}, el('h2', {}, tr`How to play`), this.layoutPicker(() => this.showHelp())),
      el('p.goal', {}, tr`Destroy the enemy Ancient. Creeps walk down the lanes; towers shoot whoever comes close, so let your creeps go first. The last hit on a creep gives you gold, being near gives experience. Spend the gold in the shop, and learn an ability whenever you gain a level.`),
      el('div.cols', {},
        el('section', {}, el('h4', {}, tr`Moving and fighting`), keys(
          [[tr`Right-click`], tr`Move, or attack an enemy`], [[k('attack'), '+', tr`click`], tr`Walk there and attack everything on the way`], [[k('stop')], tr`Stop`], [[k('hold')], tr`Hold position`],
          [['Shift', '+', tr`click`], tr`Queue the order`], [['Alt', '+', tr`click`], tr`Point at something: bots attack the tower or hero there, defend your building or come to the place`])),
        el('section', {}, el('h4', {}, tr`Camera`), keys(
          ...panKeys(s).map((list, i) => [list, i ? tr`The same, use whichever you like` : tr`Move over the map (or screen edges, minimap)`]),
          [[k('home')], tr`Back to your hero. Hold to stay with it`], [[k('follow')], tr`Always follow your hero, or stop following`],
          [wheel ? [tr`Wheel`] : [k('zoomIn'), k('zoomOut')], tr`Zoom`], [[k('drag')], tr`Hold it and move the mouse to pull the map`])),
        el('section', {}, el('h4', {}, tr`Abilities and items`), keys(
          [ab.filter(Boolean), tr`Abilities, then click the target`], [['Shift', '+', ab[0]], tr`Learn or improve an ability (or click +)`], [[ab[0], ab[0]], tr`Twice: cast on yourself, if possible`],
          [items.join('') === '123456' ? ['1', 'to', '6'] : items.filter(Boolean), tr`Use the items in your slots`], [[k('tp')], tr`Town Portal: teleport to an allied building; twice = home`])),
        el('section', {}, el('h4', {}, tr`Shop and team`), keys(
          [[k('shop')], tr`Shop. Right-click an item to buy it`], [[k('courier')], tr`Send the courier with your stash`], [[k('glyph')], tr`Fortify all buildings: your towers shoot at everybody in reach. Ready again whenever you lose a tower`],
          [[k('command'), '1', 'to', '6'], tr`Tell the bots what to do, as with the buttons above the map`], [[k('scoreboard')], tr`Scoreboard`],
          [[k('chat')], tr`Team chat (Shift + ${k('chat')}: everyone)`], [[k('pause')], tr`Pause`], [['Esc'], tr`Cancel, menu`]))),
      el('div.buttons', {}, el('small.credits', {}, tr`Icons by Lorc, Delapouite and contributors, game-icons.net, CC BY 3.0`), el('button', { onclick: () => this.controls.open() }, tr`Change keys`), el('button.main', { onclick: close }, tr`Got it`))));
    box.hidden = false;
    box.onmousedown = (e) => { if (e.target === box) close(); };
  }

  showEnd(m) {
    if (!this.state) return;
    this.state.ended = true;
    this.hud.shop.close();
    const mine = this.state.team < 2 ? this.state.team === m.winner : null;
    const box = $('#end');
    const best = [...m.players].sort((a, b) => score(b) - score(a))[0];
    const table = (t) => el(`table.t${t}`, {},
      el('thead', {}, el('tr', {}, el('th.p', {}, `${TEAM_NAMES[t]} · ${m.score[t]}`), ...[tr`Lvl`, 'K', 'D', 'A', 'LH/DN', tr`Worth`, tr`Hero dmg`, tr`Building`, tr`Healing`, tr`Items`].map((h) => el('th', {}, h)))),
      el('tbody', {}, ...m.players.filter((p) => p.team === t).map((p) => el(`tr${p.id === this.state.you ? '.me' : ''}`, {},
        el('td.p', {}, el('img', { src: heroPortrait(p.hero, 48), alt: '' }), el('span', {}, el('b', {}, p.name, p === best ? el('span.mvp', { title: tr`Most valuable player`, html: iconSvg('laurels-trophy') }) : null), el('small', {}, HEROES[p.hero].name))),
        ...[p.level, p.kills, p.deaths, p.assists, `${p.lastHits}/${p.denies}`, short(p.net), short(p.heroDamage), short(p.buildingDamage), short(p.healing)].map((v) => el('td', {}, String(v))),
        el('td.items', {}, ...p.items.filter(Boolean).map((s) => {
          const { id, look } = parseItem(s);
          const n = el('span.mini-item', { html: itemTile(ITEMS[id], '', look) });
          n.dataset.tip = `item:${id}`;
          return n;
        }))))));
    setTimeout(() => {
      if (!this.state?.ended) return;
      box.replaceChildren(el(`div.box.wide.${mine === null ? '' : mine ? 'won' : 'lost'}`.replace(/\.$/, ''), {},
        el('h1', {}, mine === null ? tr`${TEAM_NAMES[m.winner]} victory` : mine ? tr`Victory` : tr`Defeat`),
        el('p', {}, tr`The ${TEAM_NAMES[m.winner]} destroyed the Ancient after ${fmtTime(m.time)}`),
        table(0), table(1),
        el('div.buttons', {}, el('button.main', { onclick: () => this.leaveMatch() }, tr`Back to the lobby`))));
      box.hidden = false;
    }, 2600);
  }
}

/** How much of the map is ready, 0 to 1. */
const loaded = (k) => { $('#loading .bar i').style.width = `${Math.round(k * 100)}%`; };
const GLOBAL = new Set(['kill', 'ann', 'bk', 'boss', 'bb', 'glyph', 'msg', 'siege', 'over', 'cmd', 'say']);
const score = (p) => p.kills * 2 + p.assists - p.deaths * 1.2 + p.heroDamage / 3000 + p.buildingDamage / 1500 + p.healing / 1800;
const short = (v) => (v >= 10000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));

const game = new (isMobile(navigator) ? (await import('./mobile/game.js')).phone(Game) : Game)();
globalThis.lancients = game; // handy in the browser console
document.documentElement.lang = LANG;
text($('#loading p'), tr`Growing forests`);
text($('#offline h2'), tr`Connection lost`);
text($('#offline p'), tr`Trying to reconnect. Your hero is kept for you.`);
game.start();
