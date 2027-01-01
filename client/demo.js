// The buttons for trying out a hero. What they do is in server/sim/demo.js.
import { HEROES, HERO_IDS } from '/shared/heroes.js';
import { $, cls, el } from './dom.js';
import { tr } from './lang.js';

export class DemoPanel {
  constructor(g) {
    this.g = g;
    this.root = $('#demo');
    const button = (title, onclick) => {
      const n = el('button', { onclick: () => {
        n.blur(); // or the space bar would press it again
        onclick();
      } }, title);
      return n;
    };
    const does = (a, title) => button(title, () => g.net.order('demo', { a }));
    const choose = (label) => {
      const list = el('select', { onchange: () => {
        list.blur();
        this.restart();
      } }, ...HERO_IDS.map((id) => el('option', { value: id }, HEROES[id].name)));
      return [el('label', {}, el('span', {}, label), list), list];
    };
    const [meRow, me] = choose(tr`Hero`);
    const [foeRow, foe] = choose(tr`Enemy`);
    this.me = me;
    this.foe = foe;
    this.switches = { free: does('free', tr`No cooldowns`), creeps: does('creeps', tr`Creeps`) };
    this.root.append(
      el('h4', {}, tr`Demo`), meRow, foeRow,
      el('div.grid', {},
        does('level', tr`Level up`), does('max', tr`Max level`), does('gold', tr`Free gold`), does('near', tr`Enemy to me`),
        this.switches.free, this.switches.creeps,
        button(tr`Start over`, () => this.restart()), button(tr`Leave`, () => g.net.send({ t: 'abort' }))),
    );
  }

  restart() {
    const { looks = {} } = this.g.settings;
    this.g.net.send({ t: 'demo', hero: this.me.value, foe: this.foe.value, look: looks[this.me.value], foeLook: looks[this.foe.value] });
  }

  /** Only the host has the buttons; the host can change during a demo. */
  refresh() {
    const { state, lobby } = this.g;
    this.root.hidden = !state?.demo || state.you < 0 || !lobby.isHost;
  }

  start() {
    const { state } = this.g;
    this.refresh();
    if (!state.demo) return;
    [this.me.value, this.foe.value] = state.players.map((p) => p.hero);
    this.show();
  }

  show() { for (const [k, n] of Object.entries(this.switches)) cls(n, 'on', !!this.g.state.demo[k]); }
}
