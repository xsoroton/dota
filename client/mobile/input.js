// What the rest of the game asks Input for, on a phone: a finger aims at a place in the world (aimAt), and the camera stays with
// the hero. The fingers themselves are in thumbs.js. Whoever connects a mouse and a keyboard to a tablet can use them as well.
import { clamp } from '/shared/util.js';
import { Input } from '../input.js';

const SNAP = 320; // fingers are less precise than a mouse: targets this far from where they aim are taken
const FAR = 1600; // the camera jumps over longer distances instead of flying
const AWAY = 650; // aiming further than this, the camera goes along
const PAN = 2600; // world units per second: how fast the stick moves the camera while the hero is dead

export class TouchInput extends Input {
  constructor(g) {
    super(g);
    this.zoom = g.settings.zoom ?? 1; // chosen with two fingers, once and for all
  }

  get thumbs() { return this.g.hud.thumbs; }

  /** Is something being pointed at? The mouse says so itself; it is never seen unless there is one. */
  get inside() { return !!this.aimAt || !!this.mouse; }
  set inside(v) { this.mouse = v; }

  mouseWorld() { return this.aimAt ? { ...this.aimAt } : super.mouseWorld(); }

  pick() {
    if (this.mouse) super.pick();
    else this.hover = this.thumbs.prey; // the light that shows what the mouse is on
  }

  aim(info, x, y) {
    if (!this.aimAt) return super.aim(info, x, y);
    let best = null;
    let score = SNAP;
    for (const e of this.g.state.ents.values()) {
      if (e.goneAt || !this.valid(info, e)) continue;
      const s = Math.hypot(e.px - x, e.py - y) - e.radius + (e.isHero ? 0 : 90);
      if (s < score) {
        score = s;
        best = e;
      }
    }
    return best;
  }

  /** Two spells right after each other: the second one must not break off the first. */
  sendCast(slot, at, queue) {
    const after = this.thumbs.casts;
    this.thumbs.casting(slot, this.info(slot));
    super.sendCast(slot, at, queue || after);
  }

  reset() {
    super.reset();
    this.aimAt = null;
    this.thumbs.release();
  }

  /** Where the camera wants to be: with the hero, or a little ahead of him while a finger aims far away. */
  goal() {
    const { state } = this.g;
    const { hero } = state;
    if (state.you < 0) {
      const e = this.follow >= 0 ? state.heroOf(this.follow) : null;
      return e && { x: e.px, y: e.py };
    }
    if (!hero || this.thumbs.looking) return null;
    const at = { x: hero.px, y: hero.py };
    const { press } = this.thumbs;
    if (press && this.aimAt && (press.moved || performance.now() - press.t > 250)) {
      const [dx, dy] = [this.aimAt.x - at.x, this.aimAt.y - at.y];
      const d = Math.hypot(dx, dy);
      if (d > AWAY) return { x: at.x + dx * (1 - AWAY / d), y: at.y + dy * (1 - AWAY / d) };
    }
    return at;
  }

  moveCamera(dt) {
    const { state, renderer } = this.g;
    const { cam } = renderer;
    cam.zoom += (this.zoom - cam.zoom) * Math.min(1, dt * 12);
    const to = this.minimapHeld ?? this.goal();
    const dir = !state.hero && this.thumbs.stick?.dir;
    if (to) {
      const k = this.minimapHeld || Math.hypot(to.x - cam.x, to.y - cam.y) > FAR ? 1 : 1 - Math.exp(-dt * 14);
      cam.x += (to.x - cam.x) * k;
      cam.y += (to.y - cam.y) * k;
    } else if (dir) { // nobody to steer: look around with the stick
      cam.x += dir.x * PAN * dt;
      cam.y += dir.y * PAN * dt;
    }
    const room = renderer.limits();
    cam.x = clamp(cam.x, room.x0, room.x1);
    cam.y = clamp(cam.y, room.y0, room.y1);
    renderer.updateScale();
  }

  shapes() {
    const { state } = this.g;
    const { hit, prey } = this.thumbs;
    if (!hit || !state.hero || this.targeting) return super.shapes();
    const { px: x, py: y, radius } = state.hero;
    const out = [{ kind: 'ring', x, y, r: (state.me.st?.[12] ?? 150) + radius, color: '#ff8a6a' }]; // how far he reaches
    if (prey) out.push({ kind: 'lock', x: prey.px, y: prey.py, r: prey.radius + 20, color: '#ff5a42' });
    return out;
  }
}
