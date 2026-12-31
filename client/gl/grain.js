// The random numbers behind every pattern in the 3D view (see NOISE in shaders.js), worked out once when the game loads.
// A dot of a table holds the numbers at its four corners, so a shader gets all of them with one look.

/** On these units the tables stay for good. */
export const GRAIN = { uGrain: 10, uGrain3: 11 };
const FLAT = 512;
const DEEP = 64;
const fract = (v) => v - Math.floor(v);

function flat(x, y) {
  let n = Math.imul(Math.imul(x, 1597334673) ^ Math.imul(y, 3812015801), 1597334673);
  n ^= n >>> 15;
  return n >>> 24;
}

function deep(x, y, z) {
  const [a, b, c] = [fract(x * 0.1031), fract(y * 0.103), fract(z * 0.0973)];
  const d = a * (b + 33.33) + b * (a + 33.33) + c * (c + 33.33);
  return Math.floor(fract((a + b + 2 * d) * (c + d)) * 256);
}

export function makeGrain(glx) {
  // the tables repeat; the numbers around zero are in the middle of what is used most
  const a = new Uint8Array(FLAT * FLAT);
  for (let y = 0, i = 0; y < FLAT; y++) for (let x = 0; x < FLAT; x++) a[i++] = flat(x < 448 ? x : x - FLAT, y < 448 ? y : y - FLAT);
  const b = new Uint8Array(DEEP ** 3);
  const at = (v) => (v < DEEP / 2 ? v : v - DEEP);
  for (let z = 0, i = 0; z < DEEP; z++) for (let y = 0; y < DEEP; y++) for (let x = 0; x < DEEP; x++) b[i++] = deep(at(x), at(y), at(z));
  const corners = (from, n, layers) => {
    const out = new Uint8Array(from.length * 4);
    for (let z = 0, o = 0; z < layers; z++) {
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) out[o++] = from[(z * n + ((y + v) % n)) * n + ((x + u) % n)];
      }
    }
    return out;
  };
  const { gl } = glx;
  const tables = {
    uGrain: glx.texture(FLAT, FLAT, { data: corners(a, FLAT, 1), linear: false, repeat: true }),
    uGrain3: glx.texture(DEEP, DEEP, { data: corners(b, DEEP, DEEP), layers: DEEP, linear: false, repeat: true }),
  };
  for (const [name, t] of Object.entries(tables)) glx.bind(GRAIN[name], t);
  gl.activeTexture(gl.TEXTURE0); // whoever makes the next texture must not push out a table
}
