// A coarser version of a figure, for its shadow and for the shape that shines through trees. Neither shows details,
// but they would cost as much as the figure itself: a hero has 20,000 to 40,000 triangles and is drawn three times.
// The coarse one uses the same corners, only fewer of them: those that lie close together become one.

/** Models with fewer triangles than this stay as they are. */
const ENOUGH = 2500;

/**
 * @param {DataView} view corners as in models.bin (see tools/build-models.js), `stride` bytes each
 * @param {Uint16Array | Uint32Array} tri
 * @param {number} cell how close, in units of the world
 * @returns {Uint16Array | Uint32Array | null} its triangles, or null if there is nothing to gain
 */
export function coarse(view, tri, { verts, size }, stride, cell = 4) {
  if (tri.length < ENOUGH * 3) return null;
  const first = new Map();
  const into = new Uint32Array(verts);
  const k = size / 32767 / cell;
  for (let i = 0; i < verts; i++) {
    const o = i * stride;
    let key = 0;
    for (let a = 0; a < 3; a++) key = key * 256 + ((Math.floor(view.getInt16(o + a * 2, true) * k) + 128) & 255);
    // the two sides of a blade and corners on different bones stay apart
    let bone = 0;
    for (let b = 1; b < 4; b++) if (view.getUint8(o + 24 + b) > view.getUint8(o + 24 + bone)) bone = b;
    key = (key * 64 + view.getUint8(o + 20 + bone)) * 8;
    for (let a = 0; a < 3; a++) if (view.getInt8(o + 8 + a) < 0) key += 1 << a;
    const have = first.get(key);
    if (have === undefined) first.set(key, i);
    into[i] = have ?? i;
  }
  const out = new tri.constructor(tri.length);
  const seen = new Set();
  let n = 0;
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [into[tri[i]], into[tri[i + 1]], into[tri[i + 2]]];
    if (a === b || b === c || a === c) continue;
    const key = (a < b && a < c ? a * verts + b : b < c ? b * verts + c : c * verts + a) * verts + (a < b && a < c ? c : b < c ? a : b);
    if (seen.has(key)) continue;
    seen.add(key);
    out[n] = a;
    out[n + 1] = b;
    out[n + 2] = c;
    n += 3;
  }
  return n < tri.length * 0.8 ? out.slice(0, n) : null;
}
