// Loads client/models.bin (made by tools/build-models.js) and keeps the meshes on the graphics card.
import { coarse } from './coarse.js';

const VERTEX = 28;
const LAYOUT = [[0, 4, 'UNSIGNED_INT', 0, 'int'], [1, 3, 'UNSIGNED_INT', 16, 'int']]; // MODEL_VS in shaders.js takes them apart
const WHICH = 8; // the attribute that tells which one it is

export class Models {
  static async load(glx, url = '/client/models.bin') {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const buf = await res.arrayBuffer();
    const view = new DataView(buf);
    if (view.getUint32(0, false) !== 0x4c414d31) throw new Error('models.bin has an unknown format');
    const n = view.getUint32(4, true);
    const { models } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
    const out = new Models(glx);
    const triangles = (list) => glx.buffer(list, 'STATIC_DRAW', 'ELEMENT_ARRAY_BUFFER');
    for (const m of models) {
      const corners = new DataView(buf, 8 + n + m.vAt, m.verts * VERTEX);
      const vertices = glx.buffer(new Uint8Array(buf, 8 + n + m.vAt, m.verts * VERTEX));
      glx.gl.bindVertexArray(null);
      const tri = new (m.wide ? Uint32Array : Uint16Array)(buf.slice(8 + n + m.tAt, 8 + n + m.tAt + m.count * (m.wide ? 4 : 2)));
      const index = triangles(tri);
      const prop = m.info.rig === 'prop';
      const fewer = (cell) => {
        const few = m.info.leaves === undefined ? coarse(corners, tri, m, VERTEX, cell) : null; // leaves would vanish
        return few && { count: few.length, index: triangles(few) };
      };
      out.map.set(m.id, { ...m, box: prop ? boxOf(corners, m) : null, rough: fewer(m.size > 196 ? 9 : 4), lean: fewer(2), vertices, index, type: m.wide ? glx.gl.UNSIGNED_INT : glx.gl.UNSIGNED_SHORT });
    }
    return out;
  }

  constructor(glx) {
    this.glx = glx;
    this.map = new Map();
  }

  get(id) { return this.map.get(id); }

  /** Vertex array of a model. numbers: buffer that tells which ones to draw, as floats */
  vao(model, numbers) {
    return { v: this.glx.vao([{ buffer: model.vertices, stride: VERTEX, attrs: LAYOUT }, { buffer: numbers, stride: 4, divisor: 1, attrs: [[WHICH, 1, 'FLOAT', 0]] }], model.index), numbers, from: 0 };
  }

  /** Use a vertex array, starting with number `from` of its list. */
  bind(vao, from) {
    const { gl } = this.glx;
    gl.bindVertexArray(vao.v);
    if (vao.from === from) return;
    vao.from = from;
    gl.bindBuffer(gl.ARRAY_BUFFER, vao.numbers);
    gl.vertexAttribPointer(WHICH, 1, gl.FLOAT, false, 4, from * 4);
  }
}

/** How much room a model without joints takes: lowest and highest point, distance from its middle axis; and its materials, as bits. */
function boxOf(view, { verts, size }) {
  let [low, high, wide, mats] = [Infinity, -Infinity, 0, 0];
  for (let i = 0; i < verts; i++) {
    const [x, y, z] = [0, 2, 4].map((o) => (view.getInt16(i * VERTEX + o, true) / 32767) * size);
    low = Math.min(low, y);
    high = Math.max(high, y);
    wide = Math.max(wide, x * x + z * z);
    mats |= 1 << view.getUint8(i * VERTEX + 19);
  }
  return { low, high, wide: Math.sqrt(wide), mats };
}
