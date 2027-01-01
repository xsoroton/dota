// The waiting room on a phone: one thing at a time instead of everything side by side. The parts are those of ../lobby.js.
import { $, cls, el } from '../dom.js';
import { iconSvg } from '../draw.js';
import { Lobby } from '../lobby.js';
import { tr } from '../lang.js';

export class TouchLobby extends Lobby {
  build() {
    super.build();
    const part = (q) => $(q, this.root);
    this.pages = {};
    const tab = (id, icon, title) => (this.pages[id] = el('button', { onclick: () => this.turn(id), html: `${iconSvg(icon)}<span>${title}</span>` }));
    const page = (id, ...nodes) => el(`div.page.on-${id}`, {}, ...nodes);
    this.quick.classList.add('quick');
    this.startBtn.classList.add('start');
    for (const n of [this.info, this.log]) n.classList.add('scroll');
    const start = this.startBtn.onclick;
    this.startBtn.onclick = () => {
      this.g.screen.fill();
      start();
    };
    part('.sheet').replaceChildren(
      el('header', {}, part('.logo'), el('nav', {}, tab('heroes', 'crossed-swords', tr`Heroes`), tab('teams', 'meeple-group', tr`Teams`), tab('talk', 'chat-bubble', tr`Chat`)),
        part('.me'), part('header > select'), part('.menubtn')),
      page('heroes', this.heroes, el('div.about', {}, this.card, el('div.last', {}, part('.assist'), this.random, this.demo))),
      page('teams', part('.versus')),
      page('talk', this.invite, part('.talk')),
      el('footer', {}, this.level, this.map, this.speed, this.fillBtn, this.clearBtn, this.hint, this.claimBtn, this.startBtn, this.quick),
    );
    this.fillBtn.classList.add('bots');
    this.clearBtn.classList.add('bots');
    part('.version').remove(); // it is in the menu
    this.turn('heroes');
  }

  /** Show another page. */
  turn(id) {
    this.root.dataset.page = id;
    for (const [k, n] of Object.entries(this.pages)) cls(n, 'on', k === id);
    if (id === 'talk') cls(this.pages.talk, 'news', false);
  }

  quickPlay() {
    this.g.screen.fill();
    super.quickPlay();
  }

  render() {
    super.render();
    cls(this.root, 'alone', !this.quick.hidden); // nobody to wait for: one button is enough
    cls(this.root, 'guest', !!this.data && !this.isHost);
  }

  chat(m) {
    super.chat(m);
    if (!m.sys && this.root.dataset.page !== 'talk') cls(this.pages.talk, 'news', true);
  }
}
