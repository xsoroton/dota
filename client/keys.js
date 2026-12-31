// What every key and mouse button does. There are two layouts to start from, and the player can give any action
// other keys on top of them. Codes name physical keys, so they sit in the same place on every keyboard; the letters
// shown on screen are those of an English one. Mouse buttons and the wheel have codes of the same kind.
import { tr } from './lang.js';

/** Everything that can be put on a key, in the order of the settings. */
export const ACTIONS = [
  ['ability0', 'Abilities', 'Ability 1'], ['ability1', 'Abilities', 'Ability 2'], ['ability2', 'Abilities', 'Ability 3'], ['ability3', 'Abilities', 'Ultimate'],
  ['attributes', 'Abilities', 'Learn attributes'],
  ['item0', 'Items', 'Item 1'], ['item1', 'Items', 'Item 2'], ['item2', 'Items', 'Item 3'], ['item3', 'Items', 'Item 4'], ['item4', 'Items', 'Item 5'], ['item5', 'Items', 'Item 6'],
  ['tp', 'Items', 'Town Portal'],
  ['attack', 'Orders', 'Attack on the way'], ['stop', 'Orders', 'Stop'], ['hold', 'Orders', 'Hold position'],
  ['up', 'Camera', 'Up'], ['left', 'Camera', 'Left'], ['down', 'Camera', 'Down'], ['right', 'Camera', 'Right'],
  ['home', 'Camera', 'Back to the hero'], ['follow', 'Camera', 'Follow the hero'], ['drag', 'Camera', 'Hold to pull the map'],
  ['zoomIn', 'Camera', 'Zoom in'], ['zoomOut', 'Camera', 'Zoom out'],
  ['shop', 'Shop and team', 'Shop'], ['courier', 'Shop and team', 'Send the courier'], ['glyph', 'Shop and team', 'Fortify buildings'],
  ['command', 'Shop and team', 'Command the bots'],
  ['scoreboard', 'Shop and team', 'Scoreboard'], ['chat', 'Shop and team', 'Chat'], ['pause', 'Shop and team', 'Pause'],
].map(([id, group, name]) => ({ id, group, name: tr(name) }));

/** Where the camera goes. */
export const PAN = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };

/** Up to this many keys can do the same thing. */
export const KEYS_EACH = 2;

const COMMON = {
  attributes: ['KeyO'],
  item0: ['Digit1'], item1: ['Digit2'], item2: ['Digit3'], item3: ['Digit4'], item4: ['Digit5'], item5: ['Digit6'], tp: ['KeyT'],
  hold: ['KeyH'],
  up: ['ArrowUp'], left: ['ArrowLeft'], down: ['ArrowDown'], right: ['ArrowRight'],
  home: ['Space'], follow: ['KeyY'], drag: ['Mouse1'], zoomIn: ['WheelUp'], zoomOut: ['WheelDown'],
  shop: ['KeyB'], courier: ['KeyC'], glyph: ['KeyG'], command: ['KeyV'], scoreboard: ['Tab'], chat: ['Enter', 'NumpadEnter'], pause: ['KeyP', 'F9'],
};

export const LAYOUTS = {
  /** The left hand rests on W A S D and moves the camera (the arrow keys do too); everything else is within its reach. */
  wasd: {
    name: tr`W A S D camera`,
    keys: {
      ...COMMON,
      ability0: ['KeyQ'], ability1: ['KeyE'], ability2: ['KeyF'], ability3: ['KeyR'], attack: ['KeyX'], stop: ['KeyZ'],
      up: ['KeyW', 'ArrowUp'], left: ['KeyA', 'ArrowLeft'], down: ['KeyS', 'ArrowDown'], right: ['KeyD', 'ArrowRight'],
    },
  },
  /** For people whose fingers know DOTA. */
  classic: {
    name: tr`DOTA keys`,
    keys: { ...COMMON, ability0: ['KeyQ'], ability1: ['KeyW'], ability2: ['KeyE'], ability3: ['KeyR'], attack: ['KeyA'], stop: ['KeyS'] },
  },
};

// --- the keys of a player ---------------------------------------------------------------------------------

const known = new Set(ACTIONS.map((a) => a.id));
const layoutId = (settings) => (Object.hasOwn(LAYOUTS, settings.keys) ? settings.keys : 'wasd');
const slots = (list) => Array.from({ length: KEYS_EACH }, (_, i) => list?.[i] ?? null);

// Escape always leads to the menu, so nobody can lock themselves out. Shift queues and learns, Alt casts on yourself,
// and Ctrl and the last three belong to the browser.
const RESERVED = /^(Escape|Shift.*|Alt.*|Control.*|Meta.*|OS.*|F5|F11|F12|Mouse0|Mouse2|Unidentified|)$/;
/** Can this key be given to an action? The left and the right mouse button always select and move. */
export const allowed = (code) => typeof code === 'string' && !RESERVED.test(code);

/** The player's own keys as they were saved, without anything that makes no sense: { layout: { action: [code, code] } } */
export function cleanBinds(saved) {
  const out = {};
  for (const id of Object.keys(LAYOUTS)) {
    const used = new Set();
    out[id] = {};
    for (const [action, list] of Object.entries(saved?.[id] ?? {})) {
      if (!known.has(action) || !Array.isArray(list)) continue;
      out[id][action] = slots(list).map((code) => {
        if (!allowed(code) || used.has(code)) return null;
        used.add(code);
        return code;
      });
    }
  }
  return out;
}

let last = {};
/**
 * The keys in use: { of: { action: [code or null, ...] }, action: { code: action } }.
 * A key the player has chosen is taken away from the action that has it in the layout.
 */
export function keysOf(settings) {
  const layout = layoutId(settings);
  const own = settings.binds?.[layout];
  if (last.layout === layout && last.own === own) return last.keys; // asked for in every frame
  const chosen = new Set(Object.values(own ?? {}).flat());
  const keys = { of: {}, action: Object.create(null) };
  for (const { id } of ACTIONS) {
    keys.of[id] = own?.[id] ?? slots(LAYOUTS[layout].keys[id]).map((code) => (chosen.has(code) ? null : code));
    for (const code of keys.of[id]) if (code) keys.action[code] = id;
  }
  last = { layout, own, keys };
  return keys;
}

/**
 * Give an action another key, or none (code null). Whatever had the key before loses it.
 * Returns the new settings.binds and the name of the action that lost its key, if there was one.
 */
export function rebind(settings, action, slot, code) {
  const layout = layoutId(settings);
  const { of, action: owner } = keysOf(settings);
  const own = { ...settings.binds?.[layout] };
  const from = code && owner[code] !== action ? owner[code] : null;
  // an action with the keys of the layout needs no entry: it gets this one back as soon as it is free again
  if (from && own[from]) own[from] = own[from].map((c) => (c === code ? null : c));
  own[action] = of[action].map((c, i) => (i === slot ? code : c === code ? null : c));
  if (String(own[action]) === String(slots(LAYOUTS[layout].keys[action]))) delete own[action];
  return { binds: { ...settings.binds, [layout]: own }, lost: from ? ACTIONS.find((a) => a.id === from).name : null };
}

/** Back to the keys of the layout. */
export const resetBinds = (settings) => ({ ...settings.binds, [layoutId(settings)]: {} });
export const isChanged = (settings) => Object.keys(settings.binds?.[layoutId(settings)] ?? {}).length > 0;

// --- names ------------------------------------------------------------------------------------------------

const SHORT = {
  ArrowUp: '↑', ArrowLeft: '←', ArrowDown: '↓', ArrowRight: '→', Mouse1: 'M3', Mouse3: 'M4', Mouse4: 'M5', WheelUp: 'Wh↑', WheelDown: 'Wh↓',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', IntlBackslash: '<',
  Comma: ',', Period: '.', Slash: '/', Backspace: 'Bksp', Delete: 'Del', Insert: 'Ins', PageUp: 'PgUp', PageDown: 'PgDn', CapsLock: 'Caps',
  NumpadAdd: 'Num+', NumpadSubtract: 'Num-', NumpadMultiply: 'Num*', NumpadDivide: 'Num/', NumpadDecimal: 'Num.',
};
const LONG = { Space: tr`Space`, Mouse1: tr`Middle button`, Mouse3: tr`Mouse 4 (back)`, Mouse4: tr`Mouse 5 (fwd)`, WheelUp: tr`Wheel up`, WheelDown: tr`Wheel down`, CapsLock: 'Caps Lock' };

/** A name that fits on an ability button. */
export const label = (code) => SHORT[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num').replace(/^Mouse(\d+)$/, (_, n) => `M${Number(n) + 1}`);
export const longLabel = (code) => LONG[code] ?? label(code);

let hidden = false;
/** A phone has no keys, so no text may name one. */
export function keyless() { hidden = true; }

/** What to press for an action, '' if it has no key. */
export function keyFor(settings, action, name = longLabel) {
  if (hidden) return '';
  const code = keysOf(settings).of[action].find(Boolean);
  return code ? name(code) : '';
}
/** ' (B)' to go behind the name of a button, or nothing. */
export function inBrackets(settings, action, before = '') {
  const key = keyFor(settings, action);
  return key ? ` (${before}${key})` : '';
}
/** The keys that move the camera, in groups: [['W', 'A', 'S', 'D'], ['↑', '←', '↓', '→']] */
export function panKeys(settings) {
  const { of } = keysOf(settings);
  return slots([]).map((_, i) => Object.keys(PAN).map((a) => of[a][i]).filter(Boolean).map(longLabel)).filter((g) => g.length);
}
