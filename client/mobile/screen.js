// The phone itself: everything as large as its screen allows, full screen, a screen that stays on, a "back" that does not
// leave the match, and no more pictures per second than battery and temperature can bear.
import { $, el } from '../dom.js';

const SHORT = 390; // CSS pixels of the short side of a common phone. On such a one, 1rem in style.css has REM of them
const REM = 12;
const LONG = 700; // the long side has to have at least this many, or the match does not fit
const WIDE = 640; // from this short side on it is a tablet. The style sheet knows it, too
const GOAL = 1000 / 60; // milliseconds between two pictures; twice as many to save the battery, and in the lobby

/**
 * How large to draw everything, 1 on a common phone. All phones are about as wide as a hand, however many pixels they claim to
 * have, so the short side decides. With style.css in rem, nothing else has to know the size of the screen.
 */
export function sizeFor(w, h) {
  const [short, long] = [Math.min(w, h), Math.max(w, h)];
  if (short >= WIDE) return 1.2; // a tablet has room enough
  return Math.max(0.6, Math.min(1.5, short / SHORT, long / LONG));
}

/**
 * One of how many pictures is drawn. beat: milliseconds between two that the screen could show.
 * A few more than wished are fine (72 of 144 per second), or else fewer, but always evenly (45 of 90).
 */
export const everyNth = (beat, goal = GOAL) => Math.max(1, Math.ceil((goal * 0.78) / beat));

/** How fast the screen is, from the milliseconds between the last pictures. Some take longer, so the shorter ones count. */
export const beatOf = (gaps) => [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 4)] || GOAL;

/** What was touched last stays "hovered" until something else is touched, so buttons would look pressed for ever. */
function forgetHover(sheet) {
  for (let i = sheet.cssRules.length - 1; i >= 0; i--) {
    const rule = sheet.cssRules[i];
    if (!rule.selectorText?.includes(':hover')) continue;
    const rest = rule.selectorText.split(',').filter((s) => !s.includes(':hover'));
    if (rest.length) rule.selectorText = rest.join(',');
    else sheet.deleteRule(i);
  }
}

const writing = () => /^(text|search)$/.test(document.activeElement?.type ?? '');

export class Screen {
  /** @param g the game object, see game.js */
  constructor(g) {
    this.g = g;
    this.k = 1; // see sizeFor
    this.last = 0; // when the screen could show a picture last,
    this.shown = 0; // and when it got one
    this.gaps = [];
    this.beat = GOAL;
    this.fresh = false; // a match has begun, and nobody has touched the screen since
  }

  /** Before anything is shown. */
  async prepare() {
    $('meta[name=viewport]').content = 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, interactive-widget=overlays-content';
    // opened from the home screen, the game starts without the browser around it
    for (const name of ['mobile-web-app-capable', 'apple-mobile-web-app-capable']) document.head.append(el('meta', { name, content: 'yes' }));
    const sheet = el('link', { rel: 'stylesheet', href: '/client/mobile/style.css' });
    await new Promise((done) => {
      sheet.onload = sheet.onerror = done;
      document.head.append(sheet);
    });
    for (const s of document.styleSheets) forgetHover(s);
    this.fit();
    addEventListener('resize', () => this.fit());
    addEventListener('focusout', () => setTimeout(() => this.fit(), 300)); // the keyboard goes away again
    addEventListener('popstate', () => this.back());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.away() : this.returned()));
    addEventListener('touchend', () => this.touched(), { capture: true, passive: true });
  }

  /** Some things are allowed only right after a touch: sound, full screen, a step in the history. */
  touched() {
    this.listen();
    if (!this.g.state) return;
    this.guard();
    const upright = innerHeight > innerWidth && innerWidth < WIDE;
    if (this.fresh || upright) this.fill(); // later only to turn the picture: whoever has left full screen wants the browser
    this.fresh = false;
  }

  /** Everything follows the size of the screen, except while only the keyboard has come up. */
  fit() {
    if (writing()) return;
    this.k = sizeFor(innerWidth, innerHeight);
    document.documentElement.style.fontSize = `${REM * this.k}px`;
    const r = this.g.renderer;
    if (r) r.small = 0.7 * this.k; // the renderer hears of the new size right after this
  }

  // --- full screen, staying on ------------------------------------------------------------------------------------

  /** iPhones do not let a page do this. */
  get canFill() { return !!document.documentElement.requestFullscreen; }

  /** Hide the browser and turn the picture sideways. Works only right after a touch. */
  async fill() {
    if (!this.canFill) return;
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await globalThis.screen.orientation?.lock?.('landscape');
    } catch {
      // not allowed: it works without, too
    }
  }

  toggleFill() {
    if (document.fullscreenElement) document.exitFullscreen();
    else this.fill();
  }

  /** The lobby may be read upright again. */
  turnFreely() {
    try {
      globalThis.screen.orientation?.unlock?.();
    } catch {
      // it was never locked
    }
  }

  /** Nobody touches the screen while waiting to come back to life. It must not go dark then. */
  async stayOn() {
    try {
      if (navigator.wakeLock) {
        this.lock = await navigator.wakeLock.request('screen');
        return;
      }
    } catch {
      return; // the battery is nearly empty, or the page is hidden
    }
    // That exists only for pages over https. A film that plays keeps the screen on as well, if it is large enough to be watched:
    // this one lies behind the battlefield.
    if (this.film || !HTMLCanvasElement.prototype.captureStream) return;
    const cv = el('canvas', { width: 16, height: 16 });
    const c = cv.getContext('2d');
    let n = 0;
    const paint = () => {
      c.fillStyle = n++ % 2 ? '#000' : '#020202';
      c.fillRect(0, 0, 16, 16);
    };
    paint();
    this.film = el('video', { id: 'awake', muted: true, playsInline: true });
    this.film.srcObject = cv.captureStream(1);
    document.body.append(this.film);
    setInterval(paint, 1000);
    this.film.play().catch(() => {});
  }

  // --- leaving and coming back ---------------------------------------------------------------------------------------

  /** Puts a step into the history that "back" can take without leaving the page. */
  guard() {
    if (this.guarded) return;
    this.guarded = true;
    history.pushState({ match: true }, '');
  }

  /** The "back" of the phone closes what is open, or else opens the menu. */
  back() {
    this.guarded = false; // the next touch makes a new step
    const { state, hud } = this.g;
    if (!state) return;
    if (!hud.closeTop()) this.g.showMenu(true);
  }

  /** Resolves as soon as somebody looks at the page. */
  seen() {
    if (!document.hidden) return Promise.resolve();
    return new Promise((done) => {
      const look = () => {
        if (document.hidden) return;
        document.removeEventListener('visibilitychange', look);
        done();
      };
      document.addEventListener('visibilitychange', look);
    });
  }

  /** A call, or another app: against bots the match waits. The music never goes on from the pocket. */
  away() {
    const { state, net, sound, paused } = this.g;
    sound.ctx?.suspend();
    const alone = state?.players.filter((p) => !p.bot).length === 1;
    if (alone && state.you >= 0 && !state.ended && !paused) net.send({ t: 'pause' });
  }

  returned() {
    const { net, state } = this.g;
    this.listen();
    if (state) this.stayOn();
    if (!net?.connected) return;
    // the connection may have died meanwhile without a word: ask, and do not wait long for the answer
    net.check();
    setTimeout(() => {
      if (!net.connected || !net.waiting) return;
      net.ws.close();
      net.lost();
    }, 1500);
  }

  listen() {
    const { sound } = this.g;
    sound?.unlock();
    if (sound?.ctx && sound.ctx.state !== 'running') sound.ctx.resume(); // on an iPhone it is "interrupted" after a call
  }

  // --- pictures per second ----------------------------------------------------------------------------------------------

  /** Is this the time for a new picture? Screens with 90 or 120 per second would only make the phone hot. */
  due(t) {
    const gap = t - this.last;
    this.last = t;
    if (gap > 2 && gap < 60) this.gaps.push(gap);
    if (this.gaps.length >= 60) {
      this.beat = beatOf(this.gaps);
      this.gaps = [];
    }
    const { state, settings, renderer } = this.g;
    const wait = this.beat * everyNth(this.beat, state && !settings.saver ? GOAL : GOAL * 2);
    if (renderer) renderer.rate = Math.min(60, 1000 / wait);
    // the time counts, not the number of calls: a phone with a lot to do is called less often
    if (t - this.shown < wait - this.beat / 2) return false;
    this.shown = t;
    return true;
  }
}
