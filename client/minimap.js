// The minimap: terrain, fog, units, pings and the camera frame. Clicks give orders or move the camera.
import { artOf } from './looks.js';
import { F, K } from '/shared/constants.js';
import { RUNES } from '/shared/buffs.js';
import { TAU, alpha, makeCanvas } from './draw.js';
import { REL_COLOR } from './renderer.js';
import { heroPortrait } from './sprites.js';

/** Lane creeps: your own are green circles. The server only sends enemy creeps that your team can see. */
export const CREEP_COLOR = { ally: '#5cf06a', enemy: '#ff5040' };

/** The dot of a neutral camp says how hard it is. */
export const CAMP_COLOR = { small: '#7be07b', medium: '#ffd23c', large: '#ff8a2a', ancient: '#ff4fd8' };
const RUNE_SPOT = { power: '#5ad8ff', bounty: '#fff0a0' };
const ROSHAN_COLOR = '#d08cff';
const FADED = 0.32; // of a camp or rune spot that the team knows to be empty

export class Minimap {
  constructor(g, canvas) {
    this.g = g;
    this.cv = canvas;
    this.c = canvas.getContext('2d');
    this.fog = null; // one dot for every tile
    this.fogVersion = -1;
    this.under = makeCanvas(canvas.width); // land and fog
    this.faces = new Map();
    this.held = false;
    canvas.addEventListener('mousedown', (e) => this.down(e));
    addEventListener('mousemove', (e) => {
      if (this.held) this.g.input.minimapHeld = this.world(e);
    });
    addEventListener('mouseup', (e) => {
      if (e.button !== 0 || !this.held) return;
      this.held = false;
      this.g.input.minimapHeld = null;
    });
  }

  world(e) {
    const r = this.cv.getBoundingClientRect();
    const { size } = this.g.map;
    const f = (v, a, s) => Math.max(0, Math.min(size - 1, ((v - a) / s) * size));
    return { x: f(e.clientX, r.left, r.width), y: f(e.clientY, r.top, r.height) };
  }

  down(e) {
    const { input } = this.g;
    if (!this.g.state) return;
    e.preventDefault();
    const p = this.world(e);
    if (e.button === 2) {
      if (input.targeting) input.targeting = null;
      else input.rightClick(p.x, p.y, e, null);
    } else if (e.button === 0) {
      if (input.targeting || e.altKey) input.leftClick(p.x, p.y, e, null);
      else {
        this.held = true;
        input.follow = -1;
        input.minimapHeld = p;
        input.lookAt(p.x, p.y); // at once: a quick tap is over before the next frame
      }
    }
  }

  /** The face of a hero in a coloured ring, cut out once. r: how large */
  face(id, r, color) {
    const key = `${artOf(id)} ${r} ${color}`;
    let cv = this.faces.get(key);
    if (!cv) {
      cv = makeCanvas(r * 2 + 4);
      this.faces.set(key, cv);
      const c = cv.getContext('2d');
      c.translate(r + 2, r + 2);
      const ring = () => {
        c.strokeStyle = color;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, 0, r, 0, TAU);
        c.stroke();
      };
      const im = new Image();
      im.onload = () => {
        c.save();
        c.beginPath();
        c.arc(0, 0, r, 0, TAU);
        c.clip();
        c.drawImage(im, -r, -r, r * 2, r * 2);
        c.restore();
        ring();
      };
      im.src = heroPortrait(id, 48);
      ring();
    }
    return cv;
  }

  draw(now) {
    const { c, g } = this;
    const { state, renderer } = g;
    const S = this.cv.width;
    const { side, size } = g.map;
    const k = S / size;
    if (this.fog?.width !== side) {
      this.fog = makeCanvas(side);
      this.fogImg = this.fog.getContext('2d').createImageData(side, side);
    }
    const land = renderer.terrain.minimap;
    if (state.fogVersion !== this.fogVersion || this.land !== land) {
      this.fogVersion = state.fogVersion;
      this.land = land;
      const d = this.fogImg.data;
      for (let i = 0; i < state.fogTarget.length; i++) d[i * 4 + 3] = state.fogTarget[i] ? 0 : 125;
      this.fog.getContext('2d').putImageData(this.fogImg, 0, 0);
      const u = this.under.getContext('2d');
      u.drawImage(land, 0, 0, S, S);
      u.drawImage(this.fog, 0, 0, S, S);
    }
    c.drawImage(this.under, 0, 0);

    this.spots(k);

    // creeps lie at the bottom, so they never cover a tower or the face of a hero
    const heroes = [];
    const rest = [];
    for (const e of state.ents.values()) {
      if (e.isHero) heroes.push(e);
      else if (e.kind === K.CREEP) this.dot(e.px * k, e.py * k, 4, CREEP_COLOR[state.relation(e)]);
      else rest.push(e);
    }
    for (const e of rest) {
      const x = e.px * k;
      const y = e.py * k;
      const col = REL_COLOR[state.relation(e)];
      if (e.kind === K.TOWER) this.box(x, y, 9, col, e.has(F.INVULN));
      else if (e.kind === K.BARRACKS) this.box(x, y, 7, col, e.has(F.INVULN));
      else if (e.kind === K.ANCIENT) this.box(x, y, 16, col, false, true);
      else if (e.kind === K.FOUNTAIN) this.dot(x, y, 7, col);
      // at home in its camp a neutral creep is marked by the dot of the camp
      else if (e.kind === K.NEUTRAL) { if (!g.map.camps.some((q) => Math.hypot(q.x - e.px, q.y - e.py) < 250)) this.dot(x, y, 2, '#c9a35a'); }
      else if (e.kind === K.BOSS) this.dot(x, y, 6, '#d08cff');
      else if (e.kind === K.RUNE) this.dot(x, y, 5, RUNES[e.type].color);
      else if (e.kind === K.WARD) this.dot(x, y, 4, e.type === 'sentry' ? '#4ab8ff' : '#ffe27a');
      else if (e.kind === K.COURIER) this.dot(x, y, 3, '#ffffff');
      else if (e.kind === K.ZONE && e.type === 'tp') {
        c.strokeStyle = e.team === 0 ? '#ffd76a' : '#ff7a5a';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y, 4 + ((now * 14) % 9), 0, TAU);
        c.stroke();
      }
    }
    heroes.sort((a, b) => (a.pid === state.you) - (b.pid === state.you));
    for (const e of heroes) {
      const r = e.pid === state.you ? 13 : 11;
      c.drawImage(this.face(e.type, r, REL_COLOR[state.relation(e)]), e.px * k - r - 2, e.py * k - r - 2);
    }

    for (const m of g.markers) {
      if (m.kind !== 'ping' && m.kind !== 'alarm') continue;
      const q = (Math.max(0, now - m.t) * 1.6) % 1; // after a slow frame a new ping can be ahead of the clock
      c.strokeStyle = alpha(m.color, 1 - q);
      c.lineWidth = 4;
      c.beginPath();
      c.arc(m.x * k, m.y * k, 5 + q * 24, 0, TAU);
      c.stroke();
    }
    const v = renderer.view;
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 2;
    const frame = renderer.corners ?? [[v.x0, v.y0], [v.x1, v.y0], [v.x1, v.y1], [v.x0, v.y1]];
    c.beginPath();
    for (const [x, y] of frame) c.lineTo(x * k, y * k);
    c.closePath();
    c.stroke();
  }

  /** Neutral camps and rune spots, as far as the team knows what is there, and Roshan once the team has found him. */
  spots(k) {
    const { c, g } = this;
    const { camps, runes, pits } = g.map;
    const known = g.state.global?.spots;
    const fade = (gone) => { c.globalAlpha = gone ? FADED : 1; };
    camps.forEach((q, i) => {
      fade(known?.camps[i] === '1');
      this.dot(q.x * k, q.y * k, q.type === 'ancient' ? 6 : 5, CAMP_COLOR[q.type]);
    });
    [...runes.power.map((p) => [p, 'power']), ...runes.bounty.map((p) => [p, 'bounty'])].forEach(([[x, y], kind], i) => {
      fade(known?.runes[i] === '1');
      this.dot(x * k, y * k, 3, RUNE_SPOT[kind]);
    });
    c.globalAlpha = 1;
    const lair = pits[known?.roshan ?? -1];
    if (lair) this.dot(lair.x * k, lair.y * k, 6, ROSHAN_COLOR);
  }

  dot(x, y, r, col) {
    const { c } = this;
    c.fillStyle = 'rgba(0,0,0,0.75)';
    c.beginPath();
    c.arc(x, y, r + 1.2, 0, TAU);
    c.fill();
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }

  box(x, y, s, col, locked, round) {
    const { c } = this;
    c.fillStyle = 'rgba(0,0,0,0.8)';
    c.fillRect(x - s / 2 - 1.5, y - s / 2 - 1.5, s + 3, s + 3);
    c.globalAlpha = locked ? 0.62 : 1;
    c.fillStyle = col;
    c.fillRect(x - s / 2, y - s / 2, s, s);
    c.globalAlpha = 1;
    if (round) {
      c.fillStyle = 'rgba(255,255,255,0.75)';
      c.beginPath();
      c.arc(x, y, s * 0.24, 0, TAU);
      c.fill();
    }
  }
}
