// Model viewer for developers: http://localhost:8080/client/viewer.html
// Drag to turn, wheel to zoom. Console: viewer.show({ list: ['ryuken'], anim: 'run', yaw: 0.6 })
import { GL } from './gl/core.js';
import { Crowd } from './gl/crowd.js';
import { AFTER, Figure } from './gl/figure.js';
import { DAY, Frame } from './gl/frame.js';
import { lookAt, mul, perspective } from './gl/mat.js';
import { Models } from './gl/models.js';
import { Post } from './gl/post.js';
import { DEPTH_FS, FRAME, LIGHT, MODEL_FS, MODEL_VS } from './gl/shaders.js';
import { GESTURE } from './gl/stances.js';
import { HEROES } from '/shared/heroes.js';

const canvas = document.querySelector('#c');
const glx = GL.create(canvas);
const { gl } = glx;
const models = await Models.load(glx);
const frame = new Frame(glx);
const post = new Post(glx);
const SHADOW = 2048;
const shadow = glx.target(null, glx.texture(SHADOW, SHADOW, { format: 'DEPTH', compare: true }));
const black = glx.texture(1, 1, { data: new Uint8Array(4) });
const crowd = new Crowd(glx, models);
const main = glx.program(MODEL_VS, MODEL_FS, { SOFT_SHADOW: true });
const depth = glx.program(MODEL_VS, DEPTH_FS, { DEPTH: true });
const floor = glx.program(`${FRAME}
out vec3 vP;
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 6000.0 - 3000.0; vP = vec3(p.x, 0.0, p.y); gl_Position = uVP * vec4(vP, 1.0); }`, `${FRAME}${LIGHT}
in vec3 vP; out vec4 o;
void main() { float g = mod(floor(vP.x / 50.0) + floor(vP.z / 50.0), 2.0); vec3 b = mix(vec3(0.075, 0.085, 0.06), vec3(0.09, 0.1, 0.07), g); o = vec4(light(b, vec3(0, 1, 0), vP, 0.9, 0.0, 1.0, shadowAt(vP, vec3(0, 1, 0))), 1.0); }`);

const ANIMS = {
  idle: (t) => ({ t }), run: (t) => ({ t, move: 1, walk: t * 12 }), bind: null,
  attack: (t) => ({ t, ...swing(t), blow: Math.floor(t / 1.4) }), cast: (t, id) => ({ t, cast: spell(t, id) }),
  hit: (t) => ({ t, hurt: { age: t % 1, k: 1, x: 0.3, z: -0.95 } }),
  stun: (t) => ({ t, stun: 1 }), death: (t) => ({ t, dead: Math.min(1, (t * 0.5) % 1.4) }),
};
const swing = (t) => {
  const k = (t % 1.4) / 1.4;
  return { atk: k < 0.3 ? ['wind', k / 0.3] : k < 0.67 ? ['swing', (k - 0.3) / 0.37] : null };
};
/** One spell of the hero after the other, or always view.ability. */
const spell = (now, id) => {
  const list = view.ability ? [view.ability] : (HEROES[id]?.abilities ?? []).filter((a) => GESTURE[a]);
  const t = now % 1.8;
  return list.length && t < 0.4 + AFTER ? { id: list[Math.floor(now / 1.8) % list.length], k: Math.min(1, t / 0.4), after: Math.max(0, t - 0.4) } : null;
};
const view = { list: [...models.map.keys()].slice(0, 1), anim: 'idle', ability: null, yaw: 0.5, pitch: 0.3, zoom: 1, t: null, cols: 0, look: null, night: 0, gap: 150, target: null, spin: 0, state: null };
const figures = new Map();

let last = 0;
function draw(now) {
  const w = canvas.width = Math.round(innerWidth * devicePixelRatio);
  const h = canvas.height = Math.round(innerHeight * devicePixelRatio);
  if (post.w !== w || post.h !== h) post.resize(w, h, { samples: 4 });
  const t = view.t ?? now / 1000;
  const n = view.list.length;
  const cols = view.cols || Math.ceil(Math.sqrt(n * 1.7));
  const rows = Math.ceil(n / cols);
  const mid = view.target ?? [0, n > 1 ? 60 : 72, 0];
  const dist = ((n > 1 ? Math.max(cols * view.gap * 0.62 * (h / w) * 1.8, rows * view.gap * 0.62) + 150 : 190) / Math.tan(0.3)) / view.zoom * 0.62;
  const yaw = view.yaw;
  const eye = [mid[0] + Math.sin(yaw) * Math.cos(view.pitch) * dist, mid[1] + Math.sin(view.pitch) * dist, mid[2] + Math.cos(yaw) * Math.cos(view.pitch) * dist];
  const vp = mul(perspective(0.6, w / h, 10, 8000), lookAt(eye, mid));
  const r = Math.max(cols, rows) * view.gap * 0.6 + 160;
  frame.set({ vp, eye, time: t, night: view.night, shadow: Frame.shadow(view.look?.sun ?? DAY.sun, mid, r, SHADOW), texel: 1 / SHADOW, scale: 1, look: view.look });

  crowd.begin();
  view.list.forEach((id, i) => {
    const m = models.get(id);
    if (!m) return;
    let f = figures.get(id + i);
    if (!f) figures.set(id + i, (f = new Figure(m)));
    const x = ((i % cols) - (Math.min(cols, n) - 1) / 2) * view.gap;
    const z = (Math.floor(i / cols) - (rows - 1) / 2) * view.gap * 1.1;
    const at = { x, y: m.info.float ?? 0, z, yaw: view.spin, scale: 1 };
    const s = view.state ?? ANIMS[view.anim]?.(t + (view.t === null ? i * 0.37 : 0), id);
    if (s) f.update(s, at, view.t === null ? Math.min(0.05, (now - last) / 1000) : 0);
    else {
      f.pose.clear();
      f.solver.solve(f.pose, at);
      f.sk.names.forEach((b, q) => { if (/^arm[LR]$/.test(b)) f.pose.a[q * 3 + 2] = (b.endsWith('L') ? 1 : -1) * 43; });
      f.solver.solve(f.pose, at);
    }
    crowd.add(f, { team: [0.9, 0.55, 0.12] });
  });
  crowd.end();

  gl.enable(gl.DEPTH_TEST);
  glx.cull(true);
  gl.disable(gl.BLEND);
  glx.to(shadow);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(1.5, 2);
  crowd.draw(depth, 1);
  gl.disable(gl.POLYGON_OFFSET_FILL);
  glx.to(post.scene);
  gl.clearColor(0.03, 0.036, 0.045, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  glx.bind(0, shadow.depth);
  glx.bind(1, black);
  glx.bind(2, black);
  glx.use(floor, { uShadow: 0, uSlant: 1, uLight: 2 });
  gl.bindVertexArray(glx.empty);
  glx.cull(false);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  glx.cull(true);
  crowd.draw(main, 1, { uShadow: 0, uSlant: 1, uLight: 2 });
  post.finish({ vignette: 0.3 });
  last = now;
}

const ui = document.querySelector('#ui');
const pick = (options, get, set) => {
  const s = document.createElement('select');
  for (const o of options) s.append(new Option(o, o, false, o === get()));
  s.onchange = () => set(s.value);
  ui.append(s);
};
pick(['(all)', ...models.map.keys()], () => view.list[0], (v) => { view.list = v === '(all)' ? [...models.map.keys()] : [v]; });
pick(Object.keys(ANIMS), () => view.anim, (v) => { view.anim = v; });
canvas.onpointermove = (e) => {
  if (!e.buttons) return;
  view.yaw -= e.movementX * 0.008;
  view.pitch = Math.max(-0.2, Math.min(1.5, view.pitch + e.movementY * 0.006));
};
canvas.onwheel = (e) => { view.zoom *= Math.exp(-e.deltaY * 0.001); };
globalThis.viewer = { view, models, show: (o) => { Object.assign(view, o); draw(performance.now()); gl.finish(); }, still: false, ready: true };
const loop = (now) => {
  if (!globalThis.viewer.still) draw(now);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
