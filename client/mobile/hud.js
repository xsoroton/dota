// The HUD for two thumbs: the same parts as on a computer, but where a thumb reaches them, and a few of its own. They only change
// their place here. What they show and do is in ../hud.js, how they look in style.css.
import { HEROES } from '/shared/heroes.js';
import { ITEMS } from '/shared/items.js';
import { $, cls, el } from '../dom.js';
import { iconSvg } from '../draw.js';
import { Hud } from '../hud.js';
import { itemTile } from '../itempic.js';
import { tr } from '../lang.js';
import { tipHtml } from '../tooltip.js';
import { Thumbs } from './thumbs.js';

export class TouchHud extends Hud {
  constructor(g) {
    super(g);
    this.thumbs = new Thumbs(g, this);
    this.arrange();
    this.arrangeShop();
    const { fingers } = g;
    const closes = (node, close) => fingers.own(node, { up: (e, f, lost) => { if (!lost && !f.told) close(); } });
    closes($('#board'), () => this.scoreboard(false));
    closes($('#inspect'), () => this.inspect(null));
    closes($('#demo h4'), () => $('#demo').classList.toggle('shut'));
    closes($('#chatto'), () => this.chat.setTeam(!this.chat.team));
    this.chat.input.enterKeyHint = 'send';
  }

  /** Only what is needed during a match. The rest is in the menu. */
  buildCorner() {
    const b = (icon, title, onclick) => el('button.round', { html: iconSvg(icon), title, onclick });
    this.perf = el('span#perf');
    this.pauseBtn = b('pause-button', '', () => this.g.net.send({ t: 'pause' }));
    this.boardBtn = b('trophy', '', () => this.scoreboard($('#board').hidden));
    $('#corner').append(this.pauseBtn, this.boardBtn, b('cog', tr`Menu`, () => this.menu(true)));
  }

  arrange() {
    const { g, root, thumbs } = this;
    const hint = (node, words) => { node.dataset.hint = words; };
    hint(thumbs.base, tr`Walk`);
    hint(thumbs.attack, tr`Attack`);
    hint(thumbs.farm, tr`Creeps`);
    hint(this.slots[3].wrap, tr`Tap, or pull to aim`);
    hint(this.goldBtn.parentNode, tr`Shop`);
    const box = (id, ...nodes) => el(`div#${id}`, {}, ...nodes);
    const wraps = (k) => this.slots.filter((n) => n.ref.k === k).map((n) => n.wrap);
    const say = (icon, title, onclick) => el('button.round', { html: iconSvg(icon), title, onclick });
    for (const n of this.slots) n.root.draggable = false;
    this.pingBtn = say('targeting', tr`Point at something: tap this, then the map or the battlefield. Bots attack the tower or hero there, defend your building or come to the place.`, () => {
      g.input.targeting = g.input.targeting?.command ? null : { command: true };
    });
    this.badge = el('button#badge', { title: tr`Your hero: what the abilities do, and all numbers`, onclick: () => this.sheet() }, this.lvl);
    this.page = el('div#sheet', { hidden: true });
    this.where = el('p#where');
    $('#mapbox').append(this.where);
    this.stats = { ...this.stats, box: $('.stats', root) };
    root.prepend(thumbs.zone);
    root.append(
      box('says', this.pingBtn, say('chat-bubble', tr`Chat`, () => this.chat.open(true))),
      box('aside', $('#demo'), $('#inspect'), $('#chat')),
      box('middle', $('#center'), $('#announce')),
      box('life', $('#buffs'), this.kda, this.badge, ...[this.hp, this.mp].map((n) => n.fill.parentNode), this.xp.parentNode),
      box('bag', $('#corner'), this.nextBox, this.goldBtn.parentNode, $('.inv', root)),
      this.offerBox,
      box('deck', thumbs.farm, thumbs.attack, ...wraps('a'), ...wraps('tp'), this.attrBtn, thumbs.cancel),
      this.perf, this.page,
      box('turn', el('p', {}, tr`Turn your phone sideways to play`)),
    );
  }

  start() {
    super.start();
    this.sheet(false);
    $('#demo').classList.add('shut');
  }

  /** What the controls are for is written beside them, for a while and only in the first matches on this phone. */
  teach() {
    const { settings } = this.g;
    const n = settings.taught ?? 0;
    if (n >= 3) return;
    this.g.setSetting('taught', n + 1);
    this.root.classList.add('new');
    clearTimeout(this.lesson);
    this.lesson = setTimeout(() => this.root.classList.remove('new'), 25000);
  }

  stop() {
    super.stop();
    this.sheet(false);
  }

  /** There is no room for it, and it would cost battery. */
  livePortrait() {}

  updateHero() {
    super.updateHero();
    if (this.shop.isOpen) this.drawOwn();
  }

  updateCenter() {
    const before = this.deadShown;
    super.updateCenter();
    const { g } = this;
    if (this.deadShown === before || this.deadShown !== 'pause') return;
    $('#center').replaceChildren(
      el('h2', {}, tr`Paused`), g.pausedBy ? el('p', {}, tr`by ${g.pausedBy}.`) : '',
      g.state.you < 0 ? '' : el('button.main', { onclick: () => g.net.send({ t: 'pause' }) }, tr`Continue`),
    );
  }

  /** Try something, and return what is wrong with it instead of telling the player. */
  muted(fn) {
    let problem = '';
    this.error = (msg) => { problem ||= msg; };
    fn();
    delete this.error;
    return problem;
  }

  // --- your own hero ---------------------------------------------------------------------------------------------

  /** What a computer explains when the mouse rests on something, on one page. */
  sheet(on = this.page.hidden) {
    const { state } = this.g;
    this.page.hidden = !on || !this.me;
    if (this.page.hidden) return;
    const h = HEROES[this.me.hero];
    this.page.replaceChildren(
      el('header', {}, el('h3', {}, h.name), this.stats.box, el('button.x', { onclick: () => this.sheet(false) }, '×')),
      el('div.cards.scroll', {}, ...h.abilities.map((a, i) => el('section', { html: tipHtml(`ability:${a}:${state.me.ab?.[i]?.[0] ?? 0}`) }))),
    );
  }

  closeTop() {
    if ($('#help').hidden && $('#menu').hidden) {
      if (!this.page.hidden) {
        this.sheet(false);
        return true;
      }
      if (!$('#board').hidden) {
        this.scoreboard(false);
        return true;
      }
    }
    return super.closeTop();
  }

  // --- shop --------------------------------------------------------------------------------------------------------

  /** Side by side: the chosen item and your own things, and everything there is. */
  arrangeShop() {
    const { shop } = this;
    this.own = el('div.own');
    shop.detail.classList.add('scroll');
    shop.root.append(el('div.side', {}, shop.detail, this.own), el('div.list.scroll', {}, shop.build, shop.grid));
  }

  /** What you carry and what waits in the stash. Without a right mouse button, this is the place to sell it. */
  drawOwn() {
    const { me } = this.g.state;
    const list = [...(me.inv ?? []).map((it, s) => ({ it, s, stash: 0 })), ...(me.stash ?? []).map((it, s) => ({ it, s, stash: 1 }))].filter((q) => q.it);
    const same = (q) => !!this.sale && q.s === this.sale.s && q.stash === this.sale.stash && q.it[0] === this.sale.id;
    const chosen = list.find(same);
    const key = list.map((q) => `${q.stash}${q.s}${q.it[0]}${q.it[1]}${q.it[5]}${q.it[6]}${q === chosen}`).join();
    if (key === this.ownKey) return;
    this.ownKey = key;
    const tile = (q) => {
      const n = el(`button.mini-item${q === chosen ? '.on' : ''}`, {
        html: itemTile(ITEMS[q.it[0]], '', q.it[6]),
        onclick: () => {
          this.sale = q === chosen ? null : { s: q.s, stash: q.stash, id: q.it[0] };
          this.shop.select(q.it[0]);
          this.drawOwn();
        },
      });
      n.dataset.tip = `item:${q.it[0]}`;
      return n;
    };
    const row = (title, stash) => {
      const here = list.filter((q) => q.stash === stash);
      return here.length ? el('div.row', {}, el('small', {}, title), ...here.map(tile)) : '';
    };
    this.own.replaceChildren(row(tr`Your items`, 0), row(tr`Stash`, 1));
    if (!list.length) return;
    if (!chosen) {
      this.own.append(el('small', {}, tr`Tap one of them to sell it`));
      return;
    }
    const [id, count, , , , fresh] = chosen.it;
    const d = ITEMS[id];
    const worth = Math.round(d.cost * (fresh ? 1 : 0.5) * (d.charges ? count / d.charges : 1));
    this.own.append(el('button.danger', {
      onclick: () => {
        this.g.net.order('sell', { s: chosen.s, stash: chosen.stash });
        this.sale = null;
      },
    }, tr`Sell ${d.name} for ${worth}`));
  }

  toast(msg, kind) {
    super.toast(msg, kind);
    cls($('#toasts'), 'over', this.shop.isOpen); // or the shop would hide what it says
  }
}
