// The waiting room: seats, hero selection, bots, chat.
import { SPEEDS, TEAM_NAMES, TEAM_SIZE, VERSION } from '/shared/constants.js';
import { HEROES, HERO_IDS } from '/shared/heroes.js';
import { LOOKS, lookOf } from '/shared/looks.js';
import { MAPS } from '/shared/map.js';
import { abilityPic } from './abilitypic.js';
import { $, cls, copy, el, esc, text } from './dom.js';
import { iconSvg } from './draw.js';
import { keyFor } from './keys.js';
import { tr } from './lang.js';
import { abilityOf, artOf, heroOf, wear, wornBy } from './looks.js';
import { mapPic } from './mappic.js';
import { heroPortrait } from './sprites.js';
import { ATTR, describe } from './tooltip.js';

const DIFFS = [
  ['easy', tr`Easy`, tr`Slow reactions, poor aim`], ['normal', tr`Normal`, tr`Makes mistakes`], ['hard', tr`Hard`, tr`Quick and accurate`],
  ['brutal', tr`Brutal`, tr`As hard, and earns 30% more gold and experience`],
];
/** What is special about a map. */
const ABOUT = { three: tr`Three ways to the enemy, monsters in the woods`, mid: tr`All ten heroes in one lane, stronger towers` };
const MOTTO = [tr`Hold the river, take the castle`, tr`The night belongs to us`];

export class Lobby {
  constructor(g) {
    this.g = g;
    this.root = $('#lobby');
    this.data = null;
    this.id = 0;
    this.faceArt = []; // what the portraits show
    this.shown = null; // hero whose details are visible
    this.diff = g.settings.botLevel;
    this.build();
  }

  build() {
    const { g } = this;
    const { net } = g;
    this.name = el('input.name', { maxLength: 18, value: g.settings.name, ariaLabel: tr`Your name`, placeholder: tr`Your name`, spellcheck: false });
    const rename = () => {
      const v = this.name.value.trim();
      if (!v || v === g.settings.name) return;
      g.setSetting('name', v);
      net.send({ t: 'name', name: v });
    };
    this.name.onchange = rename;
    this.name.onkeydown = (e) => { if (e.key === 'Enter') this.name.blur(); };
    this.quick = el('button.main.huge', { onclick: () => this.quickPlay(), html: `${iconSvg('crossed-swords')}<span>${tr`Play against bots`}</span>` });
    this.level = this.choice(DIFFS.map(([v, l, tip]) => [v, l, '', tr`Bots: ${tip}`]), () => this.diff, (v) => {
      this.diff = v;
      g.setSetting('botLevel', v);
      if (this.isHost && this.data.seats.flat().some((s) => s?.bot)) for (const [t, team] of this.data.seats.entries()) team.forEach((s, i) => { if (s?.bot) net.send({ t: 'bot', team: t, slot: i, diff: v }); });
      this.render();
    });
    this.map = this.choice(Object.entries(MAPS).map(([v, m]) => [v, el('b', {}, tr(m.name)), ABOUT[v], `${tr(m.name)}: ${ABOUT[v]}`]), () => this.data?.map, (v) => net.send({ t: 'map', v }));
    this.map.classList.add('maps');
    Object.keys(MAPS).forEach((id, i) => this.map.children[i].insertAdjacentHTML('afterbegin', mapPic(id)));
    this.speed = this.choice(Object.entries(SPEEDS).map(([v, s]) => [v, tr(s.label), ' ']), () => this.data?.speed, (v) => net.send({ t: 'speed', v }));
    this.teams = [0, 1].map((t) => el(`section.team.t${t}`));
    this.startBtn = el('button.main', { onclick: () => net.send({ t: 'start' }) }, tr`Start match`);
    this.fillBtn = el('button', { onclick: () => net.send({ t: 'fill', diff: this.diff }), html: `${iconSvg('vintage-robot')}<span>${tr`Fill with bots`}</span>` });
    this.clearBtn = el('button', { onclick: () => net.send({ t: 'clear' }) }, tr`Remove bots`);
    this.claimBtn = el('button', { onclick: () => net.send({ t: 'claim' }) }, tr`Take over as host`);
    this.hint = el('p.hint');
    this.faces = HERO_IDS.map((id) => {
      const n = el('button.hero', { ariaLabel: HEROES[id].name, onclick: () => this.pick(id) }, el('img', { src: heroPortrait(id, 160), alt: '' }), el('span', {}, HEROES[id].name));
      n.dataset.id = id;
      n.onmouseenter = () => { if (!this.seat?.hero) this.show(id); }; // a picked hero stays on the card
      return n;
    });
    this.heroes = el('div.heroes', {}, ...Object.entries(ATTR).map(([attr, [label, color]]) => {
      const row = el('section', { ariaLabel: label }, el('h4', {}, label), ...this.faces.filter((n) => HEROES[n.dataset.id].attr === attr));
      row.style.setProperty('--c', color);
      return row;
    }));
    this.random = el('button', { onclick: () => net.send({ t: 'hero', id: null }), html: `${iconSvg('perspective-dice-six')}<span>${tr`Random hero`}</span>` });
    this.demo = el('button', { title: tr`Try out this hero on an enemy that stands still, with levels, gold and items at once`, onclick: () => {
      g.sound.unlock();
      const foe = HERO_IDS.find((id) => id !== this.demoHero); // the enemy the server would take
      net.send({ t: 'demo', hero: this.demoHero, look: wornBy(this.demoHero), foe, foeLook: this.preferred(foe) });
    } });
    this.info = el('div.heroinfo');
    this.stand = el('canvas.stand', { hidden: true });
    this.card = el('div.herocard', {}, this.info, this.stand);
    this.invite = el('div.invite');
    this.online = el('div.online');
    this.log = el('div.log');
    this.input = el('input', { maxLength: 200, placeholder: tr`Write to everyone`, ariaLabel: tr`Chat message` });
    const form = el('form', { onsubmit: (e) => {
      e.preventDefault();
      if (this.input.value.trim()) net.send({ t: 'chat', text: this.input.value });
      this.input.value = '';
    } }, this.input);
    const assist = (key, label) => {
      const box = el('input', { type: 'checkbox', checked: g.settings[key], onchange: () => g.setSetting(key, box.checked) });
      this.assistBoxes = { ...this.assistBoxes, [key]: box };
      return el('label', {}, box, label);
    };
    this.root.append(
      el('div.sheet', {},
        el('header', {},
          el('h1.logo', {}, 'LAN MOBA'),
          el('div.me', {}, el('label', {}, tr`Name`), this.name),
          el('div.go', {}, this.level, this.quick),
          g.languagePicker(),
          el('button.menubtn', { title: tr`Volume, music, picture and keys`, onclick: () => g.showMenu(true), html: `${iconSvg('cog')}<span>${tr`Menu`}</span>` })),
        el('main', {},
          el('div.left', {},
            el('div.versus', {}, this.teams[0], this.teams[1]),
            this.map,
            el('div.controls', {}, this.speed, this.fillBtn, this.clearBtn, this.claimBtn, this.startBtn),
            this.hint),
          el('div.right', {}, el('div.pickhead', {}, el('h2', {}, tr`Choose your hero`), el('div', {}, this.demo, this.random)), this.heroes, this.card,
            el('div.assist', {}, el('b', {}, tr`New to this kind of game?`), assist('autoBuy', tr`Buy items for me`), assist('autoSkill', tr`Learn abilities for me`),
              el('button.link', { onclick: () => g.showHelp() }, tr`Show controls`)))),
        el('footer', {}, this.invite, el('div.talk', {}, this.online, this.log, form))),
      el('small.version', {}, `v${VERSION}`),
    );
  }

  /** A row of mutually exclusive buttons. */
  choice(options, get, set) {
    const row = el('div.choice', {}, ...options.map(([v, label, small, title = '']) => el('button', { title, onclick: () => set(v) }, label, small ? el('small', {}, small) : null)));
    row.refresh = (enabled) => [...row.children].forEach((n, i) => {
      cls(n, 'on', get() === options[i][0]);
      n.disabled = !enabled;
    });
    return row;
  }

  get isHost() { return !!this.data && this.data.host === this.id; }
  get seat() {
    for (const [t, team] of (this.data?.seats ?? []).entries()) {
      const i = team.findIndex((s) => s && !s.bot && s.cid === this.id);
      if (i >= 0) return { ...team[i], team: t, slot: i };
    }
    return null;
  }

  /** The hero to try out: the picked one, otherwise the one on the card. */
  get demoHero() { return this.seat?.hero ?? this.shown; }

  // --- actions ----------------------------------------------------------------------------------------

  sitAnywhere() {
    if (!this.data || this.seat) return;
    const free = (t) => this.data.seats[t].filter((s) => !s || s.bot).length;
    const team = free(0) >= free(1) ? 0 : 1;
    const empty = this.data.seats[team].findIndex((s) => !s);
    const slot = empty >= 0 ? empty : this.data.seats[team].findIndex((s) => s.bot);
    if (slot >= 0) this.g.net.send({ t: 'sit', team, slot });
  }

  pick(id) {
    this.show(id);
    this.sitAnywhere();
    this.g.net.send({ t: 'hero', id: this.seat?.hero === id ? null : id, look: this.preferred(id) });
    this.g.sound.unlock();
    this.g.sound.play('click');
    this.g.sound.greet(id);
  }

  /** The look you chose for this hero, remembered for the next time. */
  preferred(id) { return lookOf(id, this.g.settings.looks?.[id]); }

  /** Choose how a hero appears. It is yours to choose while nobody else plays the hero. */
  choose(id, look) {
    this.g.setSetting('looks', { ...this.g.settings.looks, [id]: look });
    if (this.seat?.hero === id) this.g.net.send({ t: 'look', v: look });
    wear(id, look);
    this.refresh();
    this.g.sound.unlock();
    this.g.sound.play('click');
    this.g.sound.greet(id);
  }

  /** Who wears what: as taken in the seats, otherwise as you like it. Then portraits and the card follow. */
  dress() {
    for (const id of Object.keys(LOOKS)) wear(id, this.data.seats.flat().find((s) => s?.hero === id)?.look ?? this.preferred(id));
  }

  /** Draw again what shows a look. */
  refresh() {
    const art = this.faces.map((n) => artOf(n.dataset.id));
    if (art.every((a, i) => a === this.faceArt[i])) return;
    this.faceArt = art;
    for (const n of this.faces) n.firstChild.src = heroPortrait(n.dataset.id, 160);
    const id = this.shown;
    this.shown = null;
    if (id) this.show(id);
    this.render();
  }

  quickPlay() {
    this.g.sound.unlock();
    this.sitAnywhere();
    this.g.net.send({ t: 'fill', diff: this.diff });
    this.g.net.send({ t: 'start' });
  }

  // --- drawing --------------------------------------------------------------------------------------------

  open() {
    this.root.hidden = false;
    for (const [k, box] of Object.entries(this.assistBoxes)) box.checked = this.g.settings[k];
    this.render();
  }

  close() { this.root.hidden = true; }

  /** Called every frame while the lobby is open: the hero on the pedestal moves. */
  frame(now, dt) {
    const { renderer } = this.g;
    if (this.stand.hidden === !!renderer.is3d) {
      this.stand.hidden = !renderer.is3d;
      cls(this.card, 'live', renderer.is3d);
    }
    if (this.stand.hidden || !this.shown) return;
    const k = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(this.stand.clientWidth * k), Math.round(this.stand.clientHeight * k)];
    if (!w || !h) return;
    if (this.stand.width !== w || this.stand.height !== h) Object.assign(this.stand, { width: w, height: h });
    renderer.showcase(this.stand, heroOf(this.shown), now, dt);
  }

  update(data) {
    this.data = data;
    if (data.playing) return; // the match says who wears what
    this.dress();
    if (!this.root.hidden) {
      this.render();
      this.refresh();
    }
  }

  show(id) {
    if (this.shown === id) return;
    this.shown = id;
    const h = heroOf(id);
    text(this.demo, tr`Demo ${HEROES[this.demoHero].name}`);
    const key = (i) => { const k = keyFor(this.g.settings, `ability${i}`); return k ? `${esc(k)} · ` : ''; };
    this.info.replaceChildren(
      el('div.title', {}, el('h3', {}, h.name), el('span', {}, tr(h.title)), el('em', { style: { color: ATTR[h.attr][1] } }, `${ATTR[h.attr][0]} · ${h.melee ? tr`Melee` : tr`Ranged`} · ${h.roles.filter((r) => r !== 'Ranged').map((r) => tr(r)).join(', ')}`,
        el('span.stars', { title: tr`Difficulty` }, '●'.repeat(h.complexity) + '○'.repeat(3 - h.complexity)))),
      LOOKS[id] ? this.looksRow(id) : '',
      el('p', {}, tr(h.blurb)),
      el('ul', {}, ...h.abilities.map((a, i) => {
        const d = abilityOf(a);
        return el('li', { html: `<span class="tile" style="--c:${d.color}">${abilityPic(d)}</span><div><b>${key(i)}${esc(d.name)}</b><p>${describe(d, 0)}</p></div>` });
      })),
    );
  }

  /** The buttons for the appearances of a hero who has more than one. */
  looksRow(id) {
    const other = this.data?.seats.flat().some((s) => s && !s.bot && s.hero === id && s.cid !== this.id);
    return el('div.looks', {}, el('span', {}, tr`Appearance`), ...LOOKS[id].map((name, i) => {
      const b = el('button.small', { disabled: other, onclick: () => this.choose(id, i) }, tr(name));
      cls(b, 'on', wornBy(id) === i);
      return b;
    }));
  }

  /** There are new portraits. */
  setFaces() {
    this.faceArt = [];
    this.refresh();
    this.render();
  }

  /** The keys were changed: show the new ones. */
  setKeys() {
    const id = this.shown;
    this.shown = null;
    if (id) this.show(id);
  }

  render() {
    const { data, g } = this;
    if (!data) return;
    const host = this.isHost;
    const mine = this.seat;
    const taken = new Map();
    for (const s of data.seats.flat()) if (s?.hero) taken.set(s.hero, s);
    this.teams.forEach((box, t) => {
      box.replaceChildren(el('h2', {}, TEAM_NAMES[t], el('small', {}, MOTTO[t])), ...Array.from({ length: TEAM_SIZE }, (_, i) => this.seatRow(data.seats[t][i], t, i, host, mine)));
    });
    for (const n of this.faces) {
      const s = taken.get(n.dataset.id);
      const own = mine?.hero === n.dataset.id;
      cls(n, 'mine', own);
      cls(n, 'taken', !!s && !own && !s.bot);
      n.disabled = !!s && !own && !s.bot;
    }
    this.random.hidden = !mine?.hero;
    if (mine?.hero) this.show(mine.hero);
    else if (!this.shown) this.show(HERO_IDS[0]);
    text(this.demo, tr`Demo ${HEROES[this.demoHero].name}`);
    this.demo.hidden = !host;
    this.level.refresh(host);
    this.map.refresh(host);
    this.speed.refresh(host);
    Object.values(SPEEDS).forEach((s, i) => { // what they mean depends on the map
      const button = this.speed.children[i];
      text($('small', button), s.length[data.map].replace('min', tr`min`));
      button.title = tr`Gold ×${s.goldMul}, experience ×${s.xpMul}, buildings crumble from minute ${s.siegeAt[data.map] / 60}`;
    });
    const humans = data.seats.flat().filter((s) => s && !s.bot).length;
    const people = data.online.length;
    this.quick.disabled = !host;
    this.quick.hidden = !host || people > 1;
    this.level.hidden = !host;
    this.startBtn.disabled = !host || !data.seats.flat().some(Boolean);
    this.startBtn.hidden = !host;
    this.fillBtn.hidden = !host;
    this.claimBtn.hidden = host;
    this.clearBtn.hidden = !host || !data.seats.flat().some((s) => s?.bot);
    const hostName = data.online.find((o) => o.id === data.host)?.name ?? tr`the host`;
    const sides = data.seats.map((s) => s.filter(Boolean).length);
    text(this.hint, !host ? tr`${hostName} starts the match.`
      : !mine ? tr`Take a seat to play, or start without one to watch.`
        : sides[0] === 0 || sides[1] === 0 ? tr`One side is empty. Fill it with bots or wait for friends.`
          : humans > 1 && sides[0] !== sides[1] ? tr`The teams are uneven. Bots can fill the gaps.` : tr`Ready when you are.`);
    this.online.replaceChildren(el('b', {}, tr`Online (${people})`), ...data.online.map((o) => el(`span${o.id === this.id ? '.self' : ''}`, {}, o.name, o.id === data.host ? el('small', {}, tr`host`) : null)));
    const here = !/^(localhost|127\.|\[::1\])/.test(location.host);
    const urls = here ? [location.origin] : (data.urls ?? []);
    this.invite.replaceChildren(
      el('b', {}, tr`Play with friends`),
      urls.length ? el('p', {}, tr`Everyone on your network opens this address in a browser:`) : el('p', {}, tr`Other computers cannot reach this server yet. See "Play over LAN" in the README.`),
      ...urls.slice(0, 2).map((u) => el('code', { title: tr`Click to copy`, onclick: async (e) => {
        const node = e.currentTarget;
        if (await copy(u)) g.toast(tr`Address copied`);
        else getSelection().selectAllChildren(node); // ready for Ctrl+C
      } }, u)),
    );
  }

  seatRow(s, t, i, host, mine) {
    const { net } = this.g;
    const h = s?.hero ? HEROES[s.hero] : null;
    const self = s && !s.bot && s.cid === this.id;
    const row = el(`div.seat${self ? '.self' : ''}${s ? '' : '.free'}`);
    row.append(h ? el('img', { src: heroPortrait(h.id, 96), alt: '' }) : el('span.noface', { html: iconSvg(s ? (s.bot ? 'vintage-robot' : 'person') : 'help') }));
    if (!s) {
      row.append(el('button.sit', { onclick: () => net.send({ t: 'sit', team: t, slot: i }) }, mine ? tr`Move here` : tr`Sit here`));
      if (host) row.append(el('button.small', { onclick: () => net.send({ t: 'bot', team: t, slot: i, diff: this.diff }) }, tr`+ Bot`));
      return row;
    }
    row.append(el('div.who', {}, el('b', {}, s.name), el('small', {}, h ? h.name : s.bot ? tr`Random hero` : s.cid ? tr`Choosing a hero` : tr`Disconnected`)));
    if (s.bot) {
      if (host) {
        row.append(
          el('button.small', { title: tr`Change difficulty`, onclick: () => {
            const k = DIFFS.findIndex(([d]) => d === s.bot);
            net.send({ t: 'bot', team: t, slot: i, diff: DIFFS[(k + 1) % DIFFS.length][0] });
          } }, DIFFS.find(([d]) => d === s.bot)[1]),
          el('button.small', { title: tr`Remove bot`, onclick: () => net.send({ t: 'bot', team: t, slot: i, diff: null }) }, '×'),
        );
      } else row.append(el('small.tagline', {}, tr`${tr(s.bot)} bot`));
      if (!mine || mine.team !== t) row.append(el('button.small', { title: tr`Take this seat`, onclick: () => net.send({ t: 'sit', team: t, slot: i }) }, tr`Sit`));
    } else if (self) row.append(el('button.small', { onclick: () => net.send({ t: 'sit', team: -1 }) }, tr`Leave`));
    return row;
  }

  chat(m) {
    this.log.append(el(`p${m.sys ? '.sys' : ''}`, {}, m.sys ? null : el('b', {}, `${m.from}: `), m.sys ? tr(m.text) : m.text));
    while (this.log.children.length > 40) this.log.firstElementChild.remove();
    this.log.scrollTop = this.log.scrollHeight;
  }
}
