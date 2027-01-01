// How fast is this computer at 3D? http://localhost:8080/client/speed.html draws the same places with ten heroes in every
// setting as fast as it can. No server or match is involved, so two computers or two versions of the game can be compared.
// speed.html?map=mid does the same on another map.
import { HERO_IDS } from '/shared/heroes.js';
import { mapOf } from '/shared/map.js';
import { Copy } from './gl/copy.js';
import { Figure } from './gl/figure.js';
import { LEVELS as PICTURES, Renderer3D } from './view3d.js';

const PLACES = {
  three: { 'Radiant woods': [3880, 6750], 'Dire woods': [8880, 5000], River: [6190, 6130], Lane: [3000, 8880], Base: [1500, 10500] },
  mid: { 'Radiant woods': [2200, 5900], 'Dire woods': [8800, 5100], River: [5690, 5630], Lane: [3000, 7900], Base: [1500, 9500] },
};
const map = mapOf(new URLSearchParams(location.search).get('map') ?? 'three');
const places = PLACES[map.id];
const LEVELS = { medium: '3D, medium', high: '3D, all details', low: '3D, fast' };
const TIME = 800; // milliseconds for every place in every setting
const MOST = 200; // pictures

const box = document.querySelector('#ui');
const line = (tag, ...cells) => {
  const tr = document.createElement('tr');
  for (const c of cells) tr.append(Object.assign(document.createElement(tag), { textContent: c }));
  return tr;
};
const rest = () => new Promise((r) => { setTimeout(r, 30); });

const r = await Renderer3D.create(document.querySelector('#stage'), document.querySelector('#view'), { map, level: 'medium' });
if (!r) box.textContent = 'This browser cannot show the 3D picture (no WebGL2).';
else await measure();

async function measure() {
  const { gl } = r.glx;
  const heroes = HERO_IDS.slice(0, 10).map((id) => new Figure(r.models.get(id)));
  const pixel = new Uint8Array(4);
  /** Reading one pixel back is the only sure way to wait until everything has been drawn. */
  const wait = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  };
  let now = 100;
  let extra = () => {};
  const draw = ([x, y]) => {
    now += 0.016;
    Object.assign(r.cam, { x, y, zoom: 1 });
    r.level3 = r.land.at(x, y);
    r.drawLandscape(now, 0, () => heroes.forEach((f, i) => {
      const [hx, hy] = [x + ((i % 5) - 2) * 260, y + (i < 5 ? -120 : 160)];
      f.update({ t: now + i, move: 1, walk: now * 9 + i }, { x: hx, y: r.land.at(hx, hy), z: hy, yaw: i, scale: 1.2 }, 0.016);
      r.crowd.add(f, { group: 4, rim: [0.15, 0.55, 0.9, 0] });
    }));
    extra();
  };
  /** Milliseconds per picture at one place. */
  const time = async (place, long = TIME) => {
    for (let i = 0; i < 5; i++) draw(place);
    wait();
    await rest();
    const from = performance.now();
    let n = 0;
    while (n < MOST && performance.now() - from < long) {
      draw(place);
      if (++n % 4 === 0) wait();
    }
    wait();
    const ms = (performance.now() - from) / n;
    await rest();
    return ms;
  };
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

  const table = document.createElement('table');
  const card = document.createElement('p');
  card.textContent = `${r.glx.card} · ${/Firefox\/\d+|Edg\/\d+|Chrome\/\d+|Version\/\d+/.exec(navigator.userAgent)?.[0] ?? ''} · ${devicePixelRatio}`;
  box.replaceChildren(card, table);
  table.append(line('th', 'Milliseconds per picture', ...Object.keys(places), 'Average', 'Pictures per second'));
  for (const [level, name] of Object.entries(LEVELS)) {
    r.setLevel(level);
    await r.swapped;
    const times = [];
    for (const place of Object.values(places)) times.push(await time(place));
    table.append(line('td', `${name}, ${r.pw} x ${r.ph}`, ...[...times, mean(times)].map((t) => t.toFixed(1)), (1000 / mean(times)).toFixed(0)));
  }

  // what every part costs: medium again, each time with something changed
  const parts = document.createElement('table');
  parts.append(line('th', '3D, medium, but ...', 'Milliseconds', 'Difference'));
  box.append(parts);
  const { medium } = PICTURES;
  const use = async (o) => {
    r.setLevel('medium');
    r.o = { ...medium, ...o };
    r.targets();
    r.resize();
    r.swap();
    await r.swapped;
  };
  /** Leave out a method, or only some of its calls. */
  const without = (o, name, which = () => true) => {
    const own = o[name];
    o[name] = (...a) => { if (!which(...a)) own.apply(o, a); };
    return () => { delete o[name]; };
  };
  const both = (a, b) => () => { a(); b(); };
  const TINY = { dpr: 0.06, pixels: 1e4 };
  const { land, crowd } = r;
  const face = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const copy = new Copy(r.glx);
  const portrait = () => {
    let n = 0;
    extra = () => { if (++n % 2 && copy.fetch(face)) r.face(face, heroes[0], HERO_IDS[0], { now, copy }); };
    return () => { extra = () => {}; };
  };
  const changes = {
    'as it is': () => {},
    'trees and plants as in "all details"': () => use({ lean: false }),
    'without trees and plants': () => without(land.scatter, 'draw'),
    'without shadows of trees': () => without(land.scatter, 'drawShadows'),
    'without ground': () => without(land, 'drawGround'),
    'without heroes and buildings': () => without(crowd, 'draw'),
    'edges smoothed with 4 samples': () => use({ samples: 4 }),
    'edges not smoothed': () => use({ samples: 0 }),
    '80 % of the width and height': () => use({ dpr: 0.8, pixels: medium.pixels * 0.64 }),
    'with the portrait': () => portrait(),
    tiny: () => use(TINY),
    'tiny, without trees and plants': async () => { await use(TINY); return without(land.scatter, 'draw'); },
    'tiny, without any shadows': async () => { await use(TINY); return both(without(land.scatter, 'drawShadows'), without(crowd, 'draw', (prog) => prog === r.progs.figDepth)); },
    'tiny, without heroes and buildings': async () => { await use(TINY); return without(crowd, 'draw'); },
    'tiny, nothing is drawn: only the processor': async () => { await use(TINY); return without(r, 'render'); },
  };
  let first;
  for (const [name, change] of Object.entries(changes)) {
    await use({});
    const undo = await change();
    const ms = mean([await time(places['Radiant woods'], 700), await time(places.Lane, 700)]);
    undo?.();
    first ??= ms;
    parts.append(line('td', name, ms.toFixed(1), (ms - first).toFixed(1)));
  }

  // on the screen, with everything that a match has on top
  await use({});
  const undo = portrait();
  document.body.append(Object.assign(face, { style: 'left:0;top:auto;bottom:0' }));
  let n = 0;
  const from = performance.now();
  while (performance.now() - from < 4000) {
    await new Promise(requestAnimationFrame);
    draw(places.Lane);
    r.onTop(() => {
      for (let i = 0; i < 30; i++) {
        r.slab(200 + i * 40, 400 + (i % 7) * 40, 60, 6, '#ffffff');
        r.label('LAN MOBA', 230 + i * 40, 390 + (i % 7) * 40, 13, '#dff4ff');
      }
    });
    n++;
  }
  undo();
  parts.append(line('td', `on the screen, with bars and portrait: ${(n / 4).toFixed(0)} pictures per second`, (4000 / n).toFixed(1), ''));
  document.title = 'LAN MOBA speed: done';
}
