// Tooltips. Any element with data-tip="kind:id[:level]" gets one on hover.
import { buffInfo } from '/shared/buffs.js';
import { TP_CHANNEL, TP_COOLDOWN } from '/shared/constants.js';
import { ABILITIES, ATTRIBUTE_BONUS, HEROES, requiredHeroLevel } from '/shared/heroes.js';
import { BUILDS_INTO, ITEMS, PROP_LABELS } from '/shared/items.js';
import { abilityPic, effectPic } from './abilitypic.js';
import { abilityOf, heroOf } from './looks.js';
import { iconSvg } from './draw.js';
import { itemTile, TOWN_PORTAL } from './itempic.js';
import { esc } from './dom.js';
import { keyFor } from './keys.js';
import { tr } from './lang.js';

let settings = {}; // of the player: some tips name keys
let reductions = () => ({ cdr: 0, ultCdr: 0 }); // of the player's hero, in percent

/** A cooldown (a number or one per level) as the hero has it, and the note that says by how much it is shorter. */
function reduced(v, ult = false) {
  const { cdr, ultCdr } = reductions();
  const k = (1 - cdr / 100) * (ult ? 1 - ultCdr / 100 : 1);
  if (!v || k === 1) return { v, note: '' };
  const less = (x) => Math.round(x * k * 10) / 10;
  return { v: Array.isArray(v) ? v.map(less) : less(v), note: ` <i>(−${Math.round((1 - k) * 100)}%)</i>` };
}

const TARGET = { none: tr`No target`, unit: tr`Unit target`, point: tr`Ground target`, dir: tr`Direction`, passive: tr`Passive`, toggle: tr`Toggle`, autocast: tr`Toggle, modifies attacks` };
const ON = { enemy: tr`enemies`, ally: tr`allies`, any: tr`allies and enemies`, enemyOrSelf: tr`enemies or yourself` };
const DMG = { physical: [tr`Physical`, '#e8907a'], magic: [tr`Magical`, '#7ac0f0'], pure: [tr`Pure`, '#f0c860'] };
export const ATTR = { str: [tr`Strength`, '#e0644a'], agi: [tr`Agility`, '#5fc06a'], int: [tr`Intelligence`, '#5f9ae8'] };

const badge = (d, big = '') => `<span class="tile ${big}" style="--c:${d.color}">${abilityPic(d)}</span>`;

/** "80 / 160 / 240" with the current level highlighted. */
function levels(v, level) {
  if (!Array.isArray(v)) return `<b>${v}</b>`;
  return v.map((x, i) => (i + 1 === level ? `<b>${x}</b>` : `<i>${x}</i>`)).join('<s>/</s>');
}

/** Fill {placeholders} of a description from the data object. */
export function describe(d, level) {
  const desc = esc(tr(d.desc ?? '')).replace(/ (?=(%|s|сек)(?!\p{L}))/gu, '&nbsp;'); // a number and its unit stay together
  return desc.replace(/\{(\w+)\}/g, (m, k) => {
    const v = d[k] ?? d.v?.[k] ?? d.active?.[k];
    return v === undefined ? m : levels(v, level);
  });
}

function abilityTip(id, level) {
  if (id === 'tp') {
    const key = keyFor(settings, 'tp');
    return `<header>${itemTile(TOWN_PORTAL)}<div><h4>Town Portal</h4><small>${TARGET.point}</small></div></header>
      <p>${tr`Channel for <b>${TP_CHANNEL}</b>s to teleport next to an allied building near the chosen spot. Click the minimap or the ground.`} ${key ? tr`Press <kbd>${esc(key)}</kbd> twice to go home.` : tr`Click this button twice to go home.`}</p>
      <dl><dt>${tr`Cooldown`}</dt><dd><b>${TP_COOLDOWN}</b>${tr`s`}</dd><dt>${tr`Mana`}</dt><dd><b>50</b></dd></dl>`;
  }
  if (id === 'attributes') {
    return `<header>${badge({ icon: 'upgrade', color: '#d8b36a' })}<div><h4>${tr`Attributes`}</h4><small>${tr`Level ${level} of 10`}</small></div></header><p>${tr`Each point adds <b>+${ATTRIBUTE_BONUS}</b> strength, agility and intelligence. Put a point here when your abilities cannot be improved.`}</p>`;
  }
  const d = abilityOf(id);
  const kind = [d.ult ? tr`Ultimate` : '', d.channel ? tr`Channelled` : '', TARGET[d.target], d.on ? ON[d.on] : ''].filter(Boolean).join(' · ');
  const row = (label, v, unit = '') => (v ? `<dt>${label}</dt><dd>${levels(v, level)}${unit}</dd>` : '');
  const dmg = d.dmg ? `<dt>${tr`Damage type`}</dt><dd style="color:${DMG[d.dmg][1]}">${DMG[d.dmg][0]}</dd>` : '';
  const max = d.ult ? 3 : 4;
  const at = requiredHeroLevel(id, level + 1);
  const cd = reduced(d.charges ? d.restore : d.cd, d.ult);
  const next = level < max ? `<footer>${level ? tr`Next level at hero level ${at}` : tr`Learn at hero level ${at}`}</footer>` : '';
  return `<header>${badge(d)}<div><h4>${esc(d.name)}</h4><small>${kind}</small></div><em>${level ? tr`Level ${level}` : tr`Not learned`}</em></header>
    <p>${describe(d, level)}</p>
    <dl>${dmg}${d.dmg && d.pierce ? `<dt>${tr`Spell immunity`}</dt><dd>${tr`Pierces`}</dd>` : ''}${row(tr`Range`, d.range)}${row(tr`Radius`, d.radius)}${d.charges ? `${row(tr`Charges`, d.charges)}${row(tr`New charge every`, cd.v, tr`s` + cd.note)}` : row(tr`Cooldown`, cd.v, tr`s` + cd.note)}${row(tr`Mana`, d.mana)}</dl>${next}`;
}

export function propLines(d) {
  return Object.entries(d.props ?? {}).filter(([k]) => PROP_LABELS[k]).map(([k, v]) => {
    const [name, unit] = PROP_LABELS[k];
    return `<li><b>${v > 0 ? '+' : ''}${v}${unit}</b> ${tr(name)}</li>`;
  }).join('');
}

export function itemBody(d) {
  const a = d.active;
  const cd = reduced(a?.cd);
  const meta = a ? `<dl>${a.cd > 1 ? `<dt>${tr`Cooldown`}</dt><dd><b>${cd.v}</b>${tr`s`}${cd.note}</dd>` : ''}${a.mana ? `<dt>${tr`Mana`}</dt><dd><b>${a.mana}</b></dd>` : ''}${a.range ? `<dt>${tr`Range`}</dt><dd><b>${a.range}</b></dd>` : ''}</dl>` : '';
  return `<ul class="props">${propLines(d)}</ul>${d.desc ? `<p>${describe(d, 1)}</p>` : ''}${meta}`;
}

function itemTip(id, extra) {
  const d = ITEMS[id];
  if (!d) return '';
  const into = BUILDS_INTO[id];
  const names = (list) => list.map((i) => ITEMS[i].name).join(', ');
  return `<header>${itemTile(d)}<div><h4>${esc(d.name)}</h4><small class="gold">${iconSvg('two-coins')} ${d.cost}</small></div></header>
    ${itemBody(d)}${d.from && !extra ? `<footer>${tr`Made of: ${names(d.from)}`}</footer>` : ''}${into && !extra ? `<footer>${tr`Builds into: ${names(into)}`}</footer>` : ''}${extra ? `<footer>${extra}</footer>` : ''}`;
}

function buffTip(id) {
  const d = abilityOf(id, buffInfo(id));
  return `<header><span class="tile" style="--c:${d.color}">${effectPic(d)}</span><div><h4>${esc(tr(d.name))}</h4></div></header>${d.desc ? `<p>${describe(d, 0)}</p>` : ''}`;
}

function heroTip(id) {
  const h = heroOf(id);
  return `<header><div><h4>${h.name}</h4><small>${tr(h.title)} · ${h.roles.map((r) => tr(r)).join(', ')}</small></div></header><p>${esc(tr(h.blurb))}</p>
    <ul class="props">${h.abilities.map((a) => `<li class="tab">${badge(abilityOf(a), 'small')}<span><b>${esc(abilityOf(a).name)}</b></span></li>`).join('')}</ul>`;
}

export function tipHtml(tip) {
  const [kind, id, ...rest] = tip.split(':');
  const arg = rest.join(':');
  if (kind === 'ability') return abilityTip(id, Number(arg ?? 0));
  if (kind === 'item') return itemTip(id, arg);
  if (kind === 'buff') return buffTip(id);
  if (kind === 'hero') return heroTip(id);
  return `<p>${esc(tip.slice(kind.length + 1))}</p>`;
}

/** Install the hover handler for the whole page. */
export function setupTooltips(s, stats) {
  settings = s;
  reductions = stats;
  const box = document.createElement('div');
  box.id = 'tip';
  document.body.append(box);
  let cur = null;
  let shown = '';
  const place = () => {
    const r = cur.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    let x = r.left + r.width / 2 - b.width / 2;
    let y = r.top - b.height - 10;
    if (cur.closest('[data-tipside=left]')) {
      x = r.left - b.width - 12;
      y = r.top + r.height / 2 - b.height / 2;
    } else if (y < 8) y = r.bottom + 10;
    box.style.left = `${Math.max(8, Math.min(innerWidth - b.width - 8, x))}px`;
    box.style.top = `${Math.max(8, Math.min(innerHeight - b.height - 8, y))}px`;
  };
  const refresh = () => {
    if (cur && (!cur.isConnected || !cur.dataset.tip)) cur = null;
    if (!cur) {
      box.classList.remove('on');
      shown = '';
      return;
    }
    const { cdr, ultCdr } = reductions();
    const now = `${cur.dataset.tip}|${cdr}|${ultCdr}`;
    if (now !== shown) {
      shown = now;
      box.innerHTML = tipHtml(cur.dataset.tip);
      box.classList.add('on');
      place();
    }
  };
  document.addEventListener('mouseover', (e) => {
    cur = e.target.closest?.('[data-tip]') ?? null;
    shown = '';
    refresh();
  });
  setInterval(refresh, 200); // content changes while hovering (level up, item sold...)
}
