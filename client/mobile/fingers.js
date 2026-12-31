// Several fingers at the same time. Browsers make clicks out of single fingers only: while one thumb walks, the other could not
// press anything. So in a match every touch is handled here. Controls get their fingers directly (own), buttons are pressed when
// the finger is lifted, and holding a finger on something explains it. Nothing of that is repeated as a mouse event.

const SLIP = 0.8; // rem around a button in which lifting the finger still presses it
const NEAR = 0.8; // rem beside a control in which a finger is still meant for it
const HOLD = 450; // milliseconds until something is explained
const TWICE = 350; // milliseconds between two touches that belong together
const FIELDS = 'input, select, textarea, label'; // the browser does these better
const BUTTONS = 'button, .plus';

export class Fingers {
  /**
   * @param {object} o
   * @param {string} o.where parts of the page that belong to the match
   * @param {string} o.scrolls parts of them that can be pushed up and down
   * @param {() => boolean} o.on is there a match?
   * @param {() => number} o.rem how many pixels are 1rem?
   * @param {(node: Element | null) => void} o.explain show what something is, or nothing any more
   */
  constructor({ where, scrolls, on, rem, explain }) {
    Object.assign(this, { where, scrolls, on, rem, explain });
    this.controls = new Map(); // element -> { down, move, up, held, most, snap, fingers }
    this.held = new Map(); // finger -> what it is doing
    this.before = { node: null, t: 0 }; // the last button
    document.addEventListener('pointerdown', (e) => this.down(e));
    document.addEventListener('pointermove', (e) => this.move(e));
    document.addEventListener('pointerup', (e) => this.up(e, false));
    document.addEventListener('pointercancel', (e) => this.up(e, true));
    // no mouse events afterwards, no pulling down to load the page again, no magnifying glass
    const quiet = (e) => { if (e.cancelable && this.mine(e.target) && !e.target.closest(FIELDS)) e.preventDefault(); };
    document.addEventListener('touchstart', (e) => { if (!e.target.closest?.(this.scrolls)) quiet(e); }, { passive: false });
    document.addEventListener('touchend', quiet, { passive: false });
    // holding a finger somewhere counts as a right click, and that one sells and buys
    addEventListener('contextmenu', (e) => {
      if (!this.on() || e.pointerType === 'mouse') return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  }

  mine(node) { return this.on() && !!node?.closest?.(this.where); }

  /**
   * This element wants to know everything about its finger.
   * down(e, f), move(e, f), up(e, f, lost); held(f) after a while in the same place, otherwise it is explained then.
   * f: { x, y } where it began; f.told: it was only there to read. most: this many fingers at a time.
   * snap: a finger right beside it is meant for it, too.
   */
  own(node, control) { this.controls.set(node, { most: 1, fingers: 0, ...control }); }

  /** The control that a thumb has just missed. */
  near(e) {
    let best = null;
    let least = NEAR * this.rem();
    for (const [node, c] of this.controls) {
      if (!c.snap || !node.getClientRects().length) continue;
      const r = node.getBoundingClientRect();
      const d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) - r.width / 2;
      if (d < least) [best, least] = [node, d];
    }
    return best;
  }

  down(e) {
    if (e.pointerType === 'mouse' || !this.mine(e.target) || e.target.closest(FIELDS)) return;
    document.activeElement?.blur?.(); // the keyboard goes away
    let at = e.target;
    if (!at.closest(BUTTONS)) at = this.near(e) ?? at;
    let node = at;
    while (node && !this.controls.has(node) && !node.matches(BUTTONS)) node = node.parentElement;
    const control = this.controls.get(node);
    if (control && control.fingers >= control.most) return;
    const f = { id: e.pointerId, node, control, x: e.clientX, y: e.clientY, lastY: e.clientY, tip: at.closest('[data-tip], [title]'), scroll: e.target.closest(this.scrolls), told: false };
    this.held.set(e.pointerId, f);
    if (control) control.fingers++;
    else node?.classList.add('down');
    f.timer = setTimeout(() => {
      if (control?.held) control.held(f);
      else this.tell(f);
    }, HOLD);
    control?.down?.(e, f);
  }

  /** Explain what is under this finger. When it is lifted, nothing is pressed. */
  tell(f) {
    if (!f.tip) return;
    f.told = true;
    this.explain(f.tip);
  }

  move(e) {
    const f = this.held.get(e.pointerId);
    if (!f) return;
    const far = Math.hypot(e.clientX - f.x, e.clientY - f.y) > SLIP * this.rem();
    if (far) clearTimeout(f.timer);
    f.control?.move?.(e, f);
    // browsers scroll with one finger only: help out while the other thumb is busy
    if (f.scroll && this.held.size > 1 && (far || f.slid)) {
      f.slid = true;
      f.scroll.scrollTop -= e.clientY - f.lastY;
    }
    f.lastY = e.clientY;
  }

  /** lost: the browser has taken the finger away, to scroll for example */
  up(e, lost) {
    const f = this.held.get(e.pointerId);
    if (!f) return;
    this.held.delete(e.pointerId);
    clearTimeout(f.timer);
    if (f.told) this.explain(null);
    if (f.control) {
      f.control.fingers--;
      f.control.up?.(e, f, lost);
      return;
    }
    f.node?.classList.remove('down');
    if (!lost && !f.told && !f.slid) this.press(f, e);
  }

  press(f, e) {
    let { node } = f;
    // panels are drawn anew now and then, maybe just while the finger was on this button
    if (node && !node.isConnected) node = document.elementFromPoint(e.clientX, e.clientY)?.closest(BUTTONS);
    if (!node || node.disabled) return;
    const r = node.getBoundingClientRect();
    const slip = SLIP * this.rem();
    if (e.clientX < r.left - slip || e.clientX > r.right + slip || e.clientY < r.top - slip || e.clientY > r.bottom + slip) return;
    node.click();
    const twice = this.before.node === node && e.timeStamp - this.before.t < TWICE;
    if (twice) node.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    this.before = { node: twice ? null : node, t: e.timeStamp };
  }

  /** Let go of everything: the page was left, or the match is over. */
  release() {
    for (const f of this.held.values()) {
      clearTimeout(f.timer);
      f.node?.classList.remove('down');
      if (f.control) f.control.fingers = 0;
    }
    this.held.clear();
    this.explain(null);
  }
}
