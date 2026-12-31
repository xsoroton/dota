// The game on a phone or tablet: controls for two thumbs, a layout of its own, and what a phone needs besides. Computers never
// load this folder (see ../device.js). Whatever is the same on both stays outside of it; here is only what differs.
import { $ } from '../dom.js';
import { keyless } from '../keys.js';
import { tr } from '../lang.js';
import { Fingers } from './fingers.js';
import { TouchHud } from './hud.js';
import { TouchInput } from './input.js';
import { TouchLobby } from './lobby.js';
import { help, menu } from './popups.js';
import { Screen } from './screen.js';

/**
 * The dots of a phone are so small that edges look smooth without help, which would cost it more than anything else. More dots
 * bring more. See LEVELS in ../view3d.js.
 */
const HAND = { high: { dpr: 2, pixels: 2.6e6 }, medium: { dpr: 2, pixels: 1.9e6, samples: 0 }, low: { dpr: 1.25, pixels: 0.8e6 } };

/** @param Game the class for computers, see ../main.js */
export const phone = (Game) => class extends Game {
  constructor() {
    super();
    this.parts = { Input: TouchInput, Hud: TouchHud, Lobby: TouchLobby };
    this.hand = HAND;
    this.screen = new Screen(this);
    this.fingers = new Fingers({ where: '#hud, #view', scrolls: '.scroll', on: () => !!this.state, rem: () => 12 * this.screen.k, explain });
    this.losses = []; // when the picture went away
    keyless();
  }

  async start() {
    await this.screen.prepare();
    await super.start();
    const release = () => {
      this.fingers.release();
      this.hud.thumbs.release();
    };
    addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
  }

  async changeView(progress) {
    await super.changeView(progress);
    const r = this.renderer;
    r.finest = 2;
    this.screen.fit();
    if (!r.is3d) r.resize();
  }

  /**
   * Phones take the graphics away from a page that nobody looks at for a while. As soon as somebody does, it gets a new canvas
   * and builds the picture again. Only if that does not last, the flat map takes over as on a computer.
   */
  async lostView() {
    const now = performance.now();
    this.losses = [...this.losses.filter((t) => now - t < 60000), now];
    if (this.losses.length > 3) {
      await super.lostView();
      return;
    }
    await this.screen.seen();
    this.toast(tr`One moment, the picture is coming back`);
    const stage = $('#stage');
    stage.replaceWith(stage.cloneNode());
    this.views.solid = null;
    await this.chooseView();
  }

  slowView() { return super.slowView(tr`This phone is slow at 3D, so the game now shows the flat map. Menu > Picture brings 3D back.`); }

  // --- a match begins and ends -----------------------------------------------------------------------------

  enterMatch(m) {
    if (!this.state) this.screen.fresh = true;
    super.enterMatch(m);
    this.screen.stayOn();
  }

  hints(m) {
    if (m.you < 0) this.hud.chat.add({ sys: 1, text: tr`Pull the battlefield to look around, or tap a portrait at the top to follow a hero.` });
    else this.hud.teach();
  }

  leaveMatch() {
    super.leaveMatch();
    this.fingers.release();
    this.hud.thumbs.release();
    this.screen.turnFreely();
  }

  // --- per picture ----------------------------------------------------------------------------------------------

  due(t) { return this.screen.due(t); }

  play(dt, now, skipped) {
    this.hud.thumbs.update();
    super.play(dt, now, skipped);
  }

  // --- popups -----------------------------------------------------------------------------------------------------

  showMenu(on) { menu(this, on); }
  showHelp() { help(this); }
};

/** The tips for the mouse, for a finger that is held on something. */
function explain(node) {
  if (node && node.title && (!node.dataset.tip || node.dataset.tip.startsWith('text:'))) node.dataset.tip = `text:${node.title}`;
  const mouse = tr`Right-click to sell, drag to rearrange.`;
  if (node?.dataset.tip?.includes(mouse)) node.dataset.tip = node.dataset.tip.replace(mouse, tr`Sell it in the shop.`);
  (node ?? document.body).dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
}
