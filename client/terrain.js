// Paints the static world: ground, river, cliffs, bases and forests. Everything is derived from
// shared/map.js, so what you see is exactly what blocks movement and sight on the server.
import { TILE } from '/shared/constants.js';
import { BASE_RADIUS, T } from '/shared/map.js';
import { clamp, hash2, mulberry32, noise2, segDist } from '/shared/util.js';
import { TAU, circle, ellipse, glow, makeCanvas, poly, rgb } from './draw.js';
import { STAIRS } from './gl/frame.js';
import { EDGES, ramps, walled } from './ramps.js';

const CHUNK = 1000;
const RES = 0.64; // chunk pixels per world unit
const DOT = 10; // one dot of the colour map is so large

const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 1 on Dawn's half of the map, 0 on Dusk's, blending across the river. */
const sideOf = (x, y) => smooth(-420, 420, (y - x) * 0.7071 + (noise2(x / 300, y / 300, 21) - 0.5) * 500);

export class Terrain {
  constructor() {
    this.map = null;
    this.n = 0; // chunks along a side
    this.chunks = [];
    this.trees = { dawn: [], dusk: [] };
    for (let v = 0; v < 4; v++) {
      this.trees.dawn.push(makeTree(v, true));
      this.trees.dusk.push(makeTree(v, false));
    }
    this.grain = makeGrain();
    this.ripples = this.makeRipples();
  }

  /**
   * Paint a map (from mapOf() in shared/map.js) in small slices so the page stays responsive. It gets the canvases of the one
   * before, because there is no room for two of them on a phone.
   */
  async prepare(map, onProgress) {
    const pause = () => new Promise((r) => { setTimeout(r, 0); });
    this.map = map;
    const N = (this.n = map.size / CHUNK);
    const old = this.chunks;
    this.chunks = [];
    this.river = this.riverPath(330);
    this.treeGrid = Array.from({ length: N * N }, () => []);
    for (const t of map.trees) {
      const cx = Math.min(N - 1, Math.floor(t.x / CHUNK));
      const cy = Math.min(N - 1, Math.floor(t.y / CHUNK));
      this.treeGrid[cy * N + cx].push({ ...t, dawn: sideOf(t.x, t.y) > 0.5, r: 74 * t.s });
    }
    this.colors = this.paintColors();
    onProgress(0.2);
    await pause();
    for (let i = 0; i < N * N; i++) {
      this.chunks[i] = this.paintChunk(i % N, Math.floor(i / N), old.pop());
      if (i % 6 === 5) {
        onProgress(0.25 + (0.7 * i) / (N * N));
        await pause();
      }
    }
    this.minimap = this.paintMinimap(256);
    onProgress(1);
  }

  // --- colour map ----------------------------------------------------------------------------------

  paintColors() {
    const { size, side: across, tiles, camps, pits, paths, bases: [[ax, ay], [bx, by]], laneDist, bankDist } = this.map;
    const G = across + 1;
    const lane = new Float32Array(G * G);
    const river = new Float32Array(G * G);
    const forest = new Float32Array(G * G);
    const solid = (tx, ty) => (tx < 0 || ty < 0 || tx >= across || ty >= across ? 1 : tiles[ty * across + tx] === T.TREE ? 1 : 0);
    for (let j = 0; j < G; j++) {
      for (let i = 0; i < G; i++) {
        lane[j * G + i] = laneDist(i * TILE, j * TILE);
        river[j * G + i] = bankDist(i * TILE, j * TILE);
        forest[j * G + i] = (solid(i, j) + solid(i - 1, j) + solid(i, j - 1) + solid(i - 1, j - 1)) / 4;
      }
    }
    // paths are narrow and need a finer grid, but only near them
    const H = across * 2 + 1;
    const path = new Float32Array(H * H).fill(1e4);
    for (const p of paths) for (let n = 1; n < p.length; n++) {
      const [[ax, ay], [bx, by]] = [p[n - 1], p[n]];
      const [i0, i1, j0, j1] = [Math.min(ax, bx) - 250, Math.max(ax, bx) + 250, Math.min(ay, by) - 250, Math.max(ay, by) + 250].map((v) => Math.round(v / (TILE / 2)));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) path[j * H + i] = Math.min(path[j * H + i], segDist((i * TILE) / 2, (j * TILE) / 2, ax, ay, bx, by)[0]);
    }
    const sample = (f, x, y, W = G) => {
      const gx = (x / size) * (W - 1);
      const gy = (y / size) * (W - 1);
      const i = Math.min(W - 2, gx | 0);
      const j = Math.min(W - 2, gy | 0);
      const fx = gx - i;
      const fy = gy - j;
      const k = j * W + i;
      return (f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + W] * (1 - fx) + f[k + W + 1] * fx) * fy;
    };
    const dots = size / DOT;
    const cv = makeCanvas(dots);
    const c = cv.getContext('2d');
    const img = c.createImageData(dots, dots);
    const d = img.data;
    const col = [0, 0, 0];
    const mix = (r, g, b, t) => {
      if (t <= 0) return;
      col[0] += (r - col[0]) * t;
      col[1] += (g - col[1]) * t;
      col[2] += (b - col[2]) * t;
    };
    for (let py = 0; py < dots; py++) {
      for (let px = 0; px < dots; px++) {
        const x = (px + 0.5) * DOT;
        const y = (py + 0.5) * DOT;
        const n1 = noise2(x / 280, y / 280, 1);
        const n2 = noise2(x / 75, y / 75, 2);
        const n3 = noise2(x / 24, y / 24, 3);
        const side = sideOf(x, y);
        const g = (n2 - 0.5) * 16 + (n3 - 0.5) * 10;
        // grass: lush for Dawn, burnt for Dusk
        col[0] = (64 + 26 * n1) * side + (86 + 22 * n1) * (1 - side) + g;
        col[1] = (92 + 26 * n1) * side + (70 + 14 * n1) * (1 - side) + g;
        col[2] = (46 + 10 * n1) * side + (58 + 8 * n1) * (1 - side) + g * 0.7;
        const f = sample(forest, x, y);
        mix(28 + 16 * (1 - side), 40 - 12 * (1 - side), 26 + 4 * (1 - side), f * 0.72);

        const l = sample(lane, x, y);
        const road = 1 - smooth(165, 285, l + (n2 - 0.5) * 130 + (n3 - 0.5) * 30);
        const rut = Math.abs(l - 70) < 26 ? -9 : 0;
        mix(136 * side + 112 * (1 - side) + g + rut, 112 * side + 88 * (1 - side) + g + rut, 76 * side + 74 * (1 - side) + g + rut, road * 0.92);
        const way = sample(path, x, y, H);
        mix(122 * side + 128 * (1 - side) + g, 106 * side + 106 * (1 - side) + g, 70 * side + 94 * (1 - side) + g, (1 - smooth(30, 104, way + (n2 - 0.5) * 70)) * 0.7);

        for (const p of camps) {
          const dx = x - p.x;
          const dy = y - p.y;
          if (Math.abs(dx) < 330 && Math.abs(dy) < 330) mix(104 + g, 88 + g, 62 + g, (1 - smooth(130, 290, Math.hypot(dx, dy) + (n2 - 0.5) * 90)) * 0.75);
        }
        const bank = sample(river, x, y);
        const rv = bank + (n2 - 0.5) * 36;
        const inBase = Math.min(Math.hypot(x - ax, y - ay), Math.hypot(x - bx, y - by));
        mix(142 * side + 116 * (1 - side) + g, 128 * side + 104 * (1 - side) + g, 92 + g, (1 - smooth(385, 420, rv)) * 0.9);
        // the land is higher ground than the river: a bank of earth with a light rim, and sand wherever a way leads down
        if (bank > 300 && bank < 480 && !pits.some((p) => segDist(x, y, p.x, p.y, p.ex, p.ey)[0] < 210)) {
          const steps = 1 - smooth(120, 170, Math.min(l - 40, way) + (n3 - 0.5) * 30);
          const wall = smooth(338, 348, rv) * (1 - smooth(396, 404, rv)) * (1 - steps);
          const v = (0.45 + 0.5 * smooth(340, 400, rv)) * (0.8 + 0.4 * noise2((x + y) / 150, rv / 9, 8));
          mix((138 * side + 104 * (1 - side)) * v, (108 * side + 82 * (1 - side)) * v, (72 * side + 86 * (1 - side)) * v, wall);
          mix(196 * side + 168 * (1 - side) + g, 204 * side + 132 * (1 - side) + g, 130 * side + 138 * (1 - side) + g, smooth(398, 406, bank) * (1 - smooth(414, 432, rv)) * 0.75 * (1 - steps));
          mix((164 * side + 132 * (1 - side)) * (0.72 + 0.28 * smooth(335, 425, bank)), (140 * side + 112 * (1 - side)) * (0.72 + 0.28 * smooth(335, 425, bank)), 94 + 4 * (1 - side), steps * smooth(328, 338, bank) * (1 - smooth(415, 460, bank)) * 0.85);
        }
        const water = 1 - smooth(312, 340, rv);
        const deep = 1 - smooth(60, 330, rv);
        mix(46 - 14 * deep + g * 0.3, 112 - 30 * deep + g * 0.3, 122 - 22 * deep + g * 0.4, water * 0.96);

        for (const p of pits) {
          const dp = Math.hypot(x - p.x, y - p.y);
          if (dp < 720) mix(72 + g, 62 + g, 58 + g, (1 - smooth(300, 350, Math.min(dp, segDist(x, y, p.x, p.y, p.ex, p.ey)[0] + 130))) * smooth(300, 380, rv));
        }
        if (inBase < BASE_RADIUS + 260) {
          const edge = 1 - smooth(BASE_RADIUS + 170, BASE_RADIUS + 230, inBase);
          mix(84 + g, 80 + g, 74 + g, edge); // cliff rock
          const floor = 1 - smooth(BASE_RADIUS - 30, BASE_RADIUS + 10, inBase);
          mix(126 * side + 92 * (1 - side) + g, 120 * side + 78 * (1 - side) + g, 100 * side + 80 * (1 - side) + g, floor);
          // a base is the highest ground: dark at the foot of its cliffs
          mix(26, 24, 24, smooth(BASE_RADIUS + 120, BASE_RADIUS + 200, inBase) * (1 - smooth(BASE_RADIUS + 200, BASE_RADIUS + 255, inBase)) * smooth(230, 300, l) * 0.6);
          if (l < 300) mix(130 * side + 104 * (1 - side) + g, 110 * side + 84 * (1 - side) + g, 78 * side + 72 * (1 - side) + g, (1 - floor) * edge * (1 - smooth(230, 300, l)));
        }
        const border = Math.min(x, y, size - x, size - y);
        mix(24, 26, 24, 1 - smooth(120, 260, border + (n2 - 0.5) * 60));
        const k = (py * dots + px) * 4;
        d[k] = col[0];
        d[k + 1] = col[1];
        d[k + 2] = col[2];
        d[k + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    return cv;
  }

  // --- detailed ground --------------------------------------------------------------------------------

  tile(x, y) {
    const { side, tiles } = this.map;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    return tx < 0 || ty < 0 || tx >= side || ty >= side ? T.CLIFF : tiles[ty * side + tx];
  }

  /** cv: the canvas of a chunk that is painted over */
  paintChunk(cx, cy, cv) {
    const px = Math.round(CHUNK * RES);
    cv ??= makeCanvas(px);
    cv.width = px; // as if it was new
    const c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high';
    const s = CHUNK / DOT;
    c.drawImage(this.colors, cx * s, cy * s, s, s, 0, 0, px, px);
    c.scale(RES, RES);
    c.translate(-cx * CHUNK, -cy * CHUNK);
    const x0 = cx * CHUNK;
    const y0 = cy * CHUNK;
    const { side, tiles } = this.map;

    // tiles with structure: paving, ramps, rocks, tree shadows. One extra tile on each side for overlap.
    for (let ty = cy * 10 - 1; ty <= cy * 10 + 10; ty++) {
      for (let tx = cx * 10 - 1; tx <= cx * 10 + 10; tx++) {
        if (tx < 0 || ty < 0 || tx >= side || ty >= side) continue;
        const t = tiles[ty * side + tx];
        const x = tx * TILE;
        const y = ty * TILE;
        const h = hash2(tx, ty, 11);
        const dawn = y > x;
        if (t === T.BASE) {
          c.fillStyle = dawn ? rgb(255, 246, 214, 0.03 + h * 0.07) : rgb(20, 6, 22, 0.05 + h * 0.13);
          c.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
          c.strokeStyle = 'rgba(20,16,12,0.28)';
          c.lineWidth = 2.5;
          c.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
          if (h > 0.72) {
            c.beginPath();
            c.moveTo(x + 10, y + 30 * h);
            c.lineTo(x + 45, y + 40 + 20 * h);
            c.lineTo(x + 60 + 30 * h, y + 92);
            c.stroke();
          }
        } else if (t === T.CLIFF) {
          if (!walled(this.map, x + 50, y + 50)) rock(c, x + 50, y + 50, h, tx, ty);
        }
        if (t === T.TREE) {
          c.fillStyle = 'rgba(10,14,8,0.34)';
          ellipse(c, x + 62, y + 66, 74, 70);
          c.fill();
        }
      }
    }
    for (const [k, w] of ramps(this.map).entries()) {
      const reach = w.base ? 850 : w.half + 120;
      if (w.x > x0 - reach && w.x < x0 + CHUNK + reach && w.y > y0 - reach && w.y < y0 + CHUNK + reach) wayUp(c, w, k);
    }
    // scattered details
    for (let i = 0; i < 520; i++) {
      const x = x0 + hash2(i, cx * 31 + cy, 5) * CHUNK;
      const y = y0 + hash2(i, cx + cy * 57, 6) * CHUNK;
      const h = hash2(i, cx * 7 + cy * 13, 7);
      const t = this.tile(x, y);
      const dawn = y > x;
      if (t === T.GRASS || t === T.CAMP || t === T.TREE) {
        if (h < 0.08 && t === T.GRASS) {
          for (let k = 0; k < 4; k++) {
            c.fillStyle = dawn ? ['#f2e9b0', '#e8c25a', '#d9e8f5'][k % 3] : ['#c65a4a', '#a06ac0', '#d98a4a'][k % 3];
            circle(c, x + Math.cos(k * 1.7) * 11, y + Math.sin(k * 1.7) * 9, 2.8);
            c.fill();
          }
        } else {
          c.strokeStyle = dawn ? rgb(128 + h * 40, 158 + h * 30, 74, 0.42) : rgb(150 + h * 30, 104 + h * 26, 74, 0.36);
          c.lineWidth = 2;
          c.beginPath();
          for (let k = -2; k <= 2; k++) {
            c.moveTo(x + k * 3, y);
            c.lineTo(x + k * 6 + h * 5, y - 10 - h * 9);
          }
          c.stroke();
        }
      } else if (t === T.ROAD || t === T.RAMP || t === T.PIT) {
        const r = 2.5 + h * 6;
        c.fillStyle = 'rgba(30,22,16,0.3)';
        ellipse(c, x + 2, y + 2.5, r, r * 0.75);
        c.fill();
        c.fillStyle = rgb(150 + h * 40, 138 + h * 36, 118 + h * 30, 0.75);
        ellipse(c, x, y, r, r * 0.72);
        c.fill();
      } else if (t === T.WATER && h < 0.3) {
        c.fillStyle = rgb(30, 60, 62, 0.45);
        ellipse(c, x, y, 7 + h * 26, 5 + h * 18);
        c.fill();
        c.fillStyle = rgb(120, 150, 146, 0.3);
        ellipse(c, x - 2, y - 3, 5 + h * 18, 3 + h * 10);
        c.fill();
      }
    }
    this.landmarks(c, x0, y0);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'overlay';
    c.globalAlpha = 0.5;
    c.fillStyle = c.createPattern(this.grain, 'repeat');
    c.fillRect(0, 0, px, px);
    return cv;
  }

  landmarks(c, x0, y0) {
    const near = (x, y, r) => x > x0 - r && x < x0 + CHUNK + r && y > y0 - r && y < y0 + CHUNK + r;
    const { runes, camps, pits, ancients, fountains } = this.map;
    for (const [x, y] of [...runes.power, ...runes.bounty]) {
      if (!near(x, y, 90)) continue;
      c.fillStyle = 'rgba(40,42,44,0.55)';
      circle(c, x, y, 58);
      c.fill();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        c.fillStyle = i % 2 ? '#8d8a80' : '#74716a';
        ellipse(c, x + Math.cos(a) * 56, y + Math.sin(a) * 56, 15, 11, a);
        c.fill();
      }
    }
    for (const p of camps) {
      if (!near(p.x, p.y, 120)) continue;
      const a = p.x * 0.37;
      c.strokeStyle = 'rgba(226,216,190,0.7)';
      c.lineWidth = 6;
      c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const bx = p.x + Math.cos(a + i * 2.1) * 80;
        const by = p.y + Math.sin(a + i * 2.1) * 80;
        c.beginPath();
        c.moveTo(bx - 13, by - 5);
        c.lineTo(bx + 13, by + 5);
        c.stroke();
      }
    }
    for (const p of pits) {
      if (!near(p.x, p.y, 340)) continue;
      c.strokeStyle = 'rgba(210,90,50,0.35)';
      c.lineWidth = 7;
      circle(c, p.x, p.y, 235);
      c.stroke();
      circle(c, p.x, p.y, 200);
      c.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        c.beginPath();
        c.moveTo(p.x + Math.cos(a) * 200, p.y + Math.sin(a) * 200);
        c.lineTo(p.x + Math.cos(a + 1.1) * 235, p.y + Math.sin(a + 1.1) * 235);
        c.stroke();
      }
    }
    for (let t = 0; t < 2; t++) {
      const col = t === 0 ? '255,214,120' : '255,92,72';
      const a = ancients[t];
      if (near(a.x, a.y, 330)) {
        c.strokeStyle = `rgba(${col},0.4)`;
        c.lineWidth = 6;
        for (const r of [215, 290]) {
          circle(c, a.x, a.y, r);
          c.stroke();
        }
        for (let i = 0; i < 12; i++) {
          const q = (i / 12) * TAU;
          c.beginPath();
          c.moveTo(a.x + Math.cos(q) * 215, a.y + Math.sin(q) * 215);
          c.lineTo(a.x + Math.cos(q) * 290, a.y + Math.sin(q) * 290);
          c.stroke();
        }
      }
      const f = fountains[t];
      if (near(f.x, f.y, 400)) {
        c.strokeStyle = `rgba(${col},0.3)`;
        c.lineWidth = 5;
        circle(c, f.x, f.y, 330);
        c.stroke();
        c.fillStyle = `rgba(${col},0.07)`;
        circle(c, f.x, f.y, 330);
        c.fill();
      }
    }
  }

  // --- water ----------------------------------------------------------------------------------------------

  riverPath(half) {
    const { river } = this.map;
    const p = new Path2D();
    const L = [];
    const R = [];
    for (let i = 0; i < river.length; i++) {
      const a = river[Math.max(0, i - 1)];
      const b = river[Math.min(river.length - 1, i + 1)];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = (-(b[1] - a[1]) / d) * half;
      const ny = ((b[0] - a[0]) / d) * half;
      L.push([river[i][0] + nx, river[i][1] + ny]);
      R.push([river[i][0] - nx, river[i][1] - ny]);
    }
    L.concat(R.reverse()).forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    return p;
  }

  makeRipples() {
    const s = 256;
    const cv = makeCanvas(s);
    const c = cv.getContext('2d');
    c.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x = hash2(i, 1, 41) * s;
      const y = hash2(i, 2, 41) * s;
      const w = 10 + hash2(i, 3, 41) * 30;
      c.strokeStyle = `rgba(214,246,255,${0.12 + hash2(i, 4, 41) * 0.3})`;
      c.lineWidth = 1.5 + hash2(i, 5, 41) * 1.6;
      for (const ox of [-s, 0, s]) {
        for (const oy of [-s, 0, s]) {
          c.beginPath();
          c.moveTo(x + ox - w, y + oy);
          c.quadraticCurveTo(x + ox, y + oy - 6, x + ox + w, y + oy);
          c.stroke();
        }
      }
    }
    return cv;
  }

  // --- per frame --------------------------------------------------------------------------------------------

  /** ctx is already transformed to world coordinates; view = { x0, y0, x1, y1 } visible rectangle. */
  drawGround(c, view, time) {
    const { n: N } = this;
    const i0 = clamp(Math.floor(view.x0 / CHUNK), 0, N - 1);
    const i1 = clamp(Math.floor(view.x1 / CHUNK), 0, N - 1);
    const j0 = clamp(Math.floor(view.y0 / CHUNK), 0, N - 1);
    const j1 = clamp(Math.floor(view.y1 / CHUNK), 0, N - 1);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const ch = this.chunks[j * N + i];
        if (ch) c.drawImage(ch, i * CHUNK, j * CHUNK, CHUNK + 1, CHUNK + 1);
      }
    }
    // drifting ripples, only where the river is on screen
    if (Math.max(view.x0, view.y0) - Math.min(view.x1, view.y1) > 900) return;
    c.save();
    c.clip(this.river);
    this.pattern ??= c.createPattern(this.ripples, 'repeat');
    for (const [vx, vy, s, a] of [[16, 9, 2.1, 0.5], [-11, 13, 1.4, 0.32]]) {
      this.pattern.setTransform(new DOMMatrix().translate((time * vx) % (256 * s), (time * vy) % (256 * s)).scale(s));
      c.globalAlpha = a;
      c.fillStyle = this.pattern;
      c.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
    }
    c.restore();
  }

  /** @param see units that must stay visible: tree tops above them are drawn translucent */
  drawTrees(c, view, see = []) {
    const { n: N } = this;
    const pad = 110;
    const i0 = clamp(Math.floor((view.x0 - pad) / CHUNK), 0, N - 1);
    const i1 = clamp(Math.floor((view.x1 + pad) / CHUNK), 0, N - 1);
    const j0 = clamp(Math.floor((view.y0 - pad) / CHUNK), 0, N - 1);
    const j1 = clamp(Math.floor((view.y1 + pad) / CHUNK), 0, N - 1);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        for (const t of this.treeGrid[j * N + i]) {
          if (t.x < view.x0 - pad || t.x > view.x1 + pad || t.y < view.y0 - pad || t.y > view.y1 + pad) continue;
          const r = t.r * 1.28;
          const hides = see.some((u) => Math.abs(u.px - t.x) < r + 22 && Math.abs(u.py - t.y) < r + 22 && Math.hypot(u.px - t.x, u.py - t.y) < r + 22);
          if (hides) c.globalAlpha = 0.38;
          c.drawImage((t.dawn ? this.trees.dawn : this.trees.dusk)[t.v], t.x - r, t.y - r, r * 2, r * 2);
          if (hides) c.globalAlpha = 1;
        }
      }
    }
  }

  paintMinimap(size) {
    const cv = makeCanvas(size);
    const c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(this.colors, 0, 0, size, size);
    const { side, tiles } = this.map;
    const k = size / side;
    tiles.forEach((t, i) => {
      const x = i % side;
      const y = Math.floor(i / side);
      if (t === T.TREE) {
        c.fillStyle = y > x ? 'rgba(26,52,26,0.8)' : 'rgba(62,28,32,0.8)';
        c.fillRect(x * k, y * k, k + 0.4, k + 0.4);
      } else if (t === T.CLIFF) {
        c.fillStyle = 'rgba(30,30,32,0.85)';
        c.fillRect(x * k, y * k, k + 0.4, k + 0.4);
      }
    });
    return cv;
  }
}

function rock(c, x, y, h, tx, ty) {
  const pts = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + h;
    const r = 56 + hash2(tx * 9 + i, ty, 13) * 24;
    pts.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.save();
  c.translate(10, 14);
  c.fillStyle = 'rgba(8,8,10,0.4)';
  poly(c, pts);
  c.fill();
  c.restore();
  const v = 66 + h * 26;
  c.fillStyle = rgb(v, v - 3, v - 8);
  poly(c, pts);
  c.fill();
  c.strokeStyle = 'rgba(20,18,18,0.55)';
  c.lineWidth = 3;
  c.stroke();
  // lit upper-left facet
  c.fillStyle = rgb(v + 38, v + 34, v + 26, 0.85);
  poly(c, [x - 40, y - 8, x - 16, y - 42, x + 22 + h * 10, y - 36, x + 2, y - 4, x - 22, y + 14]);
  c.fill();
  c.fillStyle = rgb(v - 26, v - 28, v - 28, 0.7);
  poly(c, [x + 6, y + 6, x + 44, y - 12, x + 40, y + 34, x + 4, y + 44]);
  c.fill();
}

function makeGrain() {
  const s = 256;
  const cv = makeCanvas(s);
  const c = cv.getContext('2d');
  const img = c.createImageData(s, s);
  for (let i = 0; i < s * s; i++) {
    const v = 128 + (hash2(i % s, Math.floor(i / s), 77) - 0.5) * 70;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

function makeTree(v, dawn) {
  const s = 220;
  const cv = makeCanvas(s);
  const c = cv.getContext('2d');
  const m = s / 2;
  const H = (i) => hash2(i, v * 17 + (dawn ? 0 : 5), 91);
  // [dark, mid, light]
  const pal = dawn
    ? [[[24, 52, 28], [46, 92, 42], [104, 150, 66]], [[30, 58, 24], [64, 104, 40], [136, 164, 70]], [[20, 50, 36], [36, 88, 56], [86, 146, 88]], [[18, 44, 34], [32, 76, 52], [74, 124, 78]]][v]
    : [[[54, 22, 28], [112, 44, 42], [186, 92, 58]], [[58, 32, 22], [126, 66, 36], [206, 126, 62]], [[44, 26, 46], [84, 48, 82], [142, 88, 124]], [[40, 24, 32], [78, 42, 52], [128, 74, 74]]][v];
  const mixc = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
  if (v === 3) {
    // conifer seen from above: stacked stars
    for (let k = 0; k < 5; k++) {
      const r = 92 - k * 18;
      const pts = [];
      const n = 11;
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * TAU + k * 0.4;
        const q = r * (i % 2 ? 0.66 : 0.95 + H(i + k * 30) * 0.12);
        pts.push(m + Math.cos(a) * q - k * 1.5, m + Math.sin(a) * q - k * 2);
      }
      c.fillStyle = 'rgba(8,12,10,0.35)';
      c.save();
      c.translate(5, 7);
      poly(c, pts);
      c.fill();
      c.restore();
      c.fillStyle = rgb(...mixc(pal[0], pal[2], k / 5 + 0.05));
      poly(c, pts);
      c.fill();
    }
    return cv;
  }
  const blobs = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU + H(i) * 0.5;
    blobs.push([Math.cos(a) * (50 + H(i + 40) * 16), Math.sin(a) * (50 + H(i + 60) * 16), 30 + H(i + 80) * 12, 0.05]);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 1 + H(i + 100);
    blobs.push([Math.cos(a) * 30 - 4, Math.sin(a) * 30 - 6, 28 + H(i + 120) * 12, 0.42]);
  }
  for (let i = 0; i < 5; i++) blobs.push([(H(i + 140) - 0.5) * 34 - 12, (H(i + 160) - 0.5) * 34 - 14, 20 + H(i + 180) * 10, 0.85]);
  for (const [x, y, r, k] of blobs) {
    c.fillStyle = 'rgba(6,12,6,0.28)';
    circle(c, m + x + 5, m + y + 7, r);
    c.fill();
    const g = c.createRadialGradient(m + x - r * 0.35, m + y - r * 0.4, r * 0.1, m + x, m + y, r);
    const base = mixc(pal[0], pal[2], k);
    g.addColorStop(0, rgb(...mixc(base, pal[2], 0.45)));
    g.addColorStop(0.7, rgb(...mixc(base, pal[1], 0.4)));
    g.addColorStop(1, rgb(...mixc(base, pal[0], 0.7)));
    c.fillStyle = g;
    circle(c, m + x, m + y, r);
    c.fill();
  }
  for (let i = 0; i < 70; i++) {
    const a = H(i + 200) * TAU;
    const d = Math.sqrt(H(i + 300)) * 72;
    c.fillStyle = H(i + 400) > 0.5 ? rgb(...pal[2], 0.35) : rgb(...pal[0], 0.35);
    circle(c, m + Math.cos(a) * d, m + Math.sin(a) * d, 1.5 + H(i + 500) * 3);
    c.fill();
  }
  return cv;
}

export { glow };

/** A stone seen from above: dark below and to the right of it, lit from the upper left. All sizes from its middle. */
function stone(c, a, b, tone, k, bevel = 4, fall = 5) {
  const cut = Math.min(a, b) * 0.28;
  const shape = (x, y, q) => { c.beginPath(); [[-a + cut, -b], [a - cut, -b], [a, -b + cut], [a, b - cut], [a - cut, b], [-a + cut, b], [-a, b - cut], [-a, -b + cut]].forEach(([p, r], i) => c[i ? 'lineTo' : 'moveTo'](x + p * q, y + r * q)); c.closePath(); c.fill(); };
  const own = (f) => rgb(...tone.map((v) => Math.min(255, v * k * f)));
  c.fillStyle = 'rgba(14,12,12,0.5)';
  shape(fall * 0.5, fall, 1);
  c.fillStyle = own(0.62);
  shape(0, 0, 1);
  c.fillStyle = own(1);
  shape(-bevel * 0.2, -bevel * 0.45, 1 - bevel / Math.max(b, bevel * 2.2) / 2);
}

/** Stairs with walls, or a sandy ramp with long stones across it: the same as in 3D, see "ways up to high ground" in gl/furnish.js. */
function wayUp(c, w, seed) {
  const rng = mulberry32(900 + seed);
  const dawn = w.y > w.x;
  const tone = dawn ? [172, 164, 138] : [118, 108, 124];
  const put = (a, z, turn, f) => { c.save(); c.translate(a, z); c.rotate(turn); f(); c.restore(); };
  c.save();
  c.transform(-w.uy, w.ux, -w.ux, -w.uy, w.x, w.y); // now x leads across the way and y down
  if (!w.base) {
    const rows = Math.round(w.run / 34);
    for (let r = 0; r < rows; r++) {
      for (let a = -w.half + rng() * 40; a < w.half - 30;) {
        const half = (w.half > 150 ? 34 + rng() * 44 : 30 + rng() * 24);
        if (a + half * 2 < w.half + 25 && rng() > 0.12) put(a + half, ((r + 0.5) / rows - 0.5) * w.run + (rng() - 0.5) * 9, (rng() - 0.5) * 0.2, () => stone(c, half, 13, tone, 1.06 - r * 0.07 + rng() * 0.1));
        a += half * 2 + 3 + rng() ** 2 * 60;
      }
    }
    for (const side of [-1, 1]) for (const [z, s] of w.half > 150 ? [[-58, 33], [2, 30], [62, 22]] : [[-42, 26], [26, 21]]) put(side * (w.half + 26 + rng() * 9), z, (rng() - 0.5) * 0.5, () => stone(c, s, s * 0.88, tone, 1 + rng() * 0.14, 7, 13));
    c.restore();
    return;
  }
  const { half, run, steps } = STAIRS;
  const d = run / steps;
  c.fillStyle = 'rgba(24,20,16,0.85)';
  c.fillRect(-half, -run / 2 - 40, half * 2, run + 76);
  for (let i = steps; i >= -1; i--) { // the lowest first, and the higher the lighter
    const deep = i < 0 || i === steps ? 38 : d;
    const z = i < 0 ? -run / 2 - 20 : i === steps ? run / 2 + 19 : -run / 2 + (i + 0.5) * d;
    const parts = Array.from({ length: 4 + Math.floor(rng() * 2.6) }, () => 0.6 + rng());
    const sum = parts.reduce((s, v) => s + v, 0);
    let a = -half;
    for (const p of parts) {
      const l = (p / sum) * half;
      put(a + l, z, 0, () => stone(c, l - 1.5, deep / 2 - 0.5, tone, 1.1 - 0.05 * (i + 1) + (rng() - 0.5) * 0.12, 5, 4));
      a += l * 2;
    }
  }
  for (const side of [-1, 1]) for (const z of [0.37, 0.09]) put(side * (half + 24), z * run, 0, () => stone(c, 24, run * 0.066, tone, 1.04 - z * 0.5, 7, 9));
  for (const [kind, a, u, turn] of [...EDGES].sort((p, q) => (p[0] === 'pillar') - (q[0] === 'pillar'))) {
    put(a, -u, -turn, () => {
      if (kind === 'pillar') {
        stone(c, 44, 44, tone, 0.86, 8, 22);
        stone(c, 32, 32, tone, 1.1, 7, 10);
        c.fillStyle = dawn ? '#c9a04a' : '#ff7a3a';
        poly(c, [0, -17, 11, 0, 0, 17, -11, 0]);
        c.fill();
        return;
      }
      c.fillStyle = 'rgba(10,9,12,0.42)'; // the shadow on the low ground
      c.fillRect(-75, 10, 150, 58);
      if (kind === 'wall') for (const [x, l] of [[-39, 35], [36, 38]]) put(x, 0, 0, () => stone(c, l, 28, tone, 1 + rng() * 0.12, 8, 12));
      else for (const [x, l, z, t] of [[-46, 29, 0, 0.04], [14, 23, 3, -0.16], [59, 14, 8, 0.4]]) put(x, z, t, () => stone(c, l, 24, tone, 0.9 + rng() * 0.12, 7, 10));
    });
  }
  c.restore();
}
