// The maps in miniature, for the lobby: land of both sides, river, trails, lanes, bases and towers.
import { BASE_RADIUS, layoutOf } from '/shared/map.js';

const LAND = [['M0 0V100H100z', '#33502c'], ['M0 0H100V100z', '#4f2e2c']];
const TRAIL = '#77704a';
const BASE = ['#8c8874', '#6b6172'];
const TEAM = ['#f6c94f', '#ff6f58'];

/** One of the maps as an SVG picture. */
export function mapPic(id) {
  const m = layoutOf(id);
  const k = 100 / m.size;
  const at = (v) => +(v * k).toFixed(1);
  const line = (points, width, color) => `<polyline points="${points.map((p) => p.map(at)).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot = (x, y, r, color) => `<circle cx="${at(x)}" cy="${at(y)}" r="${r}" fill="${color}"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${[
    ...LAND.map(([d, c]) => `<path d="${d}" fill="${c}"/>`),
    ...m.clearings.map(([x, y, r]) => dot(x, y, at(r), TRAIL)), ...[...m.paths, ...m.roads].map((p) => line(p, 2.6, TRAIL)),
    line(m.river, 7.5, '#3f8fa8'), ...Object.values(m.geo).map((g) => line(g.pts, 5, '#dcc48c')),
    ...m.bases.map(([x, y], t) => dot(x, y, at(BASE_RADIUS), BASE[t])), ...m.towers.map((b) => dot(b.x, b.y, 2.3, TEAM[b.team])), ...m.ancients.map((b, t) => dot(b.x, b.y, 4, TEAM[t])),
  ].join('')}</svg>`;
}
