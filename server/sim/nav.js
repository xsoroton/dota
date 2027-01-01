// Navigation: a grid of what can be walked on, with A* and line-of-walk path smoothing.
import { CELL } from '../../shared/constants.js';

const SQ2 = Math.SQRT2;
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
const HEURISTIC_WEIGHT = 1.25; // slightly greedy: far fewer expansions, paths get smoothed anyway

export class Nav {
  /** @param map from mapOf() in shared/map.js */
  constructor(map) {
    this.base = map.nav;
    this.size = map.size;
    this.cells = map.cells;
    const N = this.base.length;
    this.dyn = new Uint8Array(N); // reference-counted blockers: buildings, fissures
    this.version = 0; // bumped whenever walkability changes, so units know to re-plan
    this.g = new Float32Array(N);
    this.from = new Int32Array(N);
    this.seen = new Uint32Array(N);
    this.done = new Uint32Array(N);
    this.search = 0;
    this.heap = new Int32Array(N * 2);
    this.prio = new Float32Array(N);
    this.stats = { paths: 0, expanded: 0 };
  }

  block(cells) {
    for (const c of cells) this.dyn[c]++;
    this.version++;
  }

  unblock(cells) {
    for (const c of cells) if (this.dyn[c] > 0) this.dyn[c]--;
    this.version++;
  }

  cellAt(x, y) {
    const { cells } = this;
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    return cx < 0 || cy < 0 || cx >= cells || cy >= cells ? -1 : cy * cells + cx;
  }

  blockedAt(x, y) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return true;
    const c = ((y / CELL) | 0) * this.cells + ((x / CELL) | 0);
    return this.base[c] !== 0 || this.dyn[c] !== 0;
  }

  /** Can a body of half-width r walk straight from a to b? */
  lineClear(x0, y0, x1, y1, r = 16) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d = Math.hypot(dx, dy);
    if (d < 1) return true;
    const steps = Math.ceil(d / 20);
    const ox = (-dy / d) * r;
    const oy = (dx / d) * r;
    const sx = dx / steps;
    const sy = dy / steps;
    let x = x0;
    let y = y0;
    for (let i = 1; i <= steps; i++) {
      x += sx;
      y += sy;
      if (this.blockedAt(x + ox, y + oy) || this.blockedAt(x - ox, y - oy)) return false;
    }
    return true;
  }

  /** Closest walkable point to (x, y); returns the input when it is already free. */
  nearestFree(x, y, maxCells = 60) {
    x = Math.min(this.size - 1, Math.max(0, x));
    y = Math.min(this.size - 1, Math.max(0, y));
    if (!this.blockedAt(x, y)) return [x, y];
    const cx = (x / CELL) | 0;
    const cy = (y / CELL) | 0;
    for (let r = 1; r <= maxCells; r++) {
      let best = Infinity;
      let bx = 0;
      let by = 0;
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const px = (cx + i + 0.5) * CELL;
          const py = (cy + j + 0.5) * CELL;
          if (this.blockedAt(px, py)) continue;
          const d = (px - x) * (px - x) + (py - y) * (py - y);
          if (d < best) {
            best = d;
            bx = px;
            by = py;
          }
        }
      }
      if (best < Infinity) return [bx, by];
    }
    return [x, y];
  }

  /** @returns {number[][]} list of waypoints from start (exclusive) to goal (inclusive), possibly partial */
  findPath(x0, y0, x1, y1) {
    this.stats.paths++;
    const side = this.cells;
    const [gx, gy] = this.nearestFree(x1, y1);
    const [ax, ay] = this.nearestFree(x0, y0);
    if (this.lineClear(ax, ay, gx, gy)) return [[gx, gy]];
    const start = this.cellAt(ax, ay);
    const goal = this.cellAt(gx, gy);
    const gcx = goal % side;
    const gcy = (goal / side) | 0;
    const { g, from, seen, done, heap, prio, base, dyn } = this;
    const id = ++this.search;
    let size = 0;

    const h = (c) => {
      const ddx = Math.abs((c % side) - gcx);
      const ddy = Math.abs(((c / side) | 0) - gcy);
      return ddx > ddy ? ddx + (SQ2 - 1) * ddy : ddy + (SQ2 - 1) * ddx;
    };
    const push = (c) => {
      let i = size++;
      const p = prio[c];
      while (i > 0) {
        const par = (i - 1) >> 1;
        if (prio[heap[par]] <= p) break;
        heap[i] = heap[par];
        i = par;
      }
      heap[i] = c;
    };
    const pop = () => {
      const top = heap[0];
      const last = heap[--size];
      const p = prio[last];
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= size) break;
        if (k + 1 < size && prio[heap[k + 1]] < prio[heap[k]]) k++;
        if (prio[heap[k]] >= p) break;
        heap[i] = heap[k];
        i = k;
      }
      heap[i] = last;
      return top;
    };

    g[start] = 0;
    from[start] = -1;
    seen[start] = id;
    prio[start] = h(start);
    push(start);
    let found = -1;
    let closest = start;
    let closestH = h(start);
    while (size > 0) {
      const c = pop();
      if (done[c] === id) continue;
      done[c] = id;
      this.stats.expanded++;
      if (c === goal) {
        found = c;
        break;
      }
      const cx = c % side;
      const cy = (c / side) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX[k];
        const ny = cy + DY[k];
        if (nx < 0 || ny < 0 || nx >= side || ny >= side) continue;
        const n = ny * side + nx;
        if (done[n] === id || base[n] || dyn[n]) continue;
        if (k >= 4) {
          // no corner cutting
          const a = cy * side + nx;
          const b = ny * side + cx;
          if (base[a] || dyn[a] || base[b] || dyn[b]) continue;
        }
        const ng = g[c] + (k >= 4 ? SQ2 : 1);
        if (seen[n] === id && ng >= g[n]) continue;
        seen[n] = id;
        g[n] = ng;
        from[n] = c;
        const hh = h(n);
        if (hh < closestH) {
          closestH = hh;
          closest = n;
        }
        prio[n] = ng + hh * HEURISTIC_WEIGHT;
        if (size < heap.length) push(n);
      }
    }
    const end = found >= 0 ? found : closest; // unreachable: walk as close as possible
    const cells = [];
    for (let c = end; c !== -1; c = from[c]) cells.push(c);
    cells.reverse();

    const pt = (c) => [((c % side) + 0.5) * CELL, (((c / side) | 0) + 0.5) * CELL];
    const out = [];
    let px = ax;
    let py = ay;
    let i = 0;
    const lastI = cells.length - 1;
    while (i < lastI) {
      // furthest node we can walk to in a straight line
      let j = i + 1;
      let step = 8;
      while (step > 0) {
        while (j + step <= lastI) {
          const [qx, qy] = pt(cells[j + step]);
          if (!this.lineClear(px, py, qx, qy)) break;
          j += step;
        }
        step >>= 1;
      }
      const p = pt(cells[j]);
      out.push(p);
      [px, py] = p;
      i = j;
    }
    if (found >= 0 && (out.length === 0 || this.lineClear(px, py, gx, gy))) {
      if (out.length > 1 && this.lineClear(out[out.length - 2][0], out[out.length - 2][1], gx, gy)) out.pop();
      out.push([gx, gy]);
    }
    return out;
  }
}
