// What players tell the bots of their team: with the buttons at the minimap, or by pointing at something (Alt + click).
//
// A command is a task like those of the TeamMind (see bots.js), only that it comes from a player and lasts for some seconds:
//   { kind, type, p, x, y, at, until, state }, with b (and its lane) for a building, with t for an enemy hero
// The TeamMind weighs it again and again against what it knows about the enemy, and every bot minds its own health.
// What they make of it they say in the team chat: ['say', players, answer], the texts are in client/commands.js.
import { F, K, LONG_AGO } from '../../shared/constants.js';

/** kind -> [type of the task, seconds until the bots go back to their own plans, how many times stronger the enemy may be there] */
const KINDS = {
  tower: ['push', 75, 1.2], hero: ['hunt', 20, 1.2], defend: ['defend', 45, 1.7], retreat: ['retreat', 14, Infinity], gather: ['gather', 25, Infinity], follow: ['follow', 90, Infinity],
};
/** Bots do something else for the time being: too many enemies there, or the base is about to fall. */
const NOT_NOW = new Set(['few', 'base']);
const LONGEST = 240; // seconds that bots attack the same building because of one command
const POINTING = 420; // what is closer than this to a click on the minimap was meant

const near = (list, p) => list.reduce((m, q) => (!m || Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(m.x - p.x, m.y - p.y) ? q : m), null);
const within = (list, p, r) => list.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < r);
/** The enemy heroes that a team sees, and their illusions: no command may tell a player which is which. */
const inSight = (w, team) => w.units.filter((u) => u.heroic && u.team !== team && !u.dead && w.vision.canSee(team, u));

/** What a player means by pointing at a unit or a place: [kind, unit]. */
export function meaning(w, p, u, at) {
  const t = u?.heroic || u?.isBuilding ? u : near(within([...inSight(w, p.team), ...w.buildings.filter((b) => !b.dead && b.kind !== K.FOUNTAIN)], at, POINTING), at);
  if (t?.isBuilding) return [t.team === p.team ? 'defend' : 'tower', t];
  if (t?.heroic && t.team !== p.team) return ['hero', t];
  return [t === p.hero ? 'follow' : 'gather', null];
}

/** Which building is meant: this one, or what stands in front of it, or the closest one that can be attacked. */
function goal(w, team, b, from) {
  const open = w.buildings.filter((q) => !q.dead && !q.locked && q.team !== team && q.kind !== K.FOUNTAIN);
  if (open.includes(b)) return b;
  const lane = open.filter((q) => q.lane === b?.lane);
  return near(lane.length ? lane : open, b ?? from);
}

/** Which place is to be defended: the building that is meant or under attack, otherwise the closest one. */
function post(w, team, b, from) {
  const own = w.buildings.filter((q) => !q.dead && q.team === team && q.kind !== K.FOUNTAIN);
  if (own.includes(b)) return b;
  const hit = own.filter((q) => w.time - q.lastHit < 5);
  return near(hit.length ? hit : own.filter((q) => !q.locked), from);
}

/**
 * A player gives a command. t and at: the unit and the place he pointed at; without them it is about whatever is closest to him.
 * Returns why it cannot be done, or null.
 */
export function command(w, p, kind, t = null, at = null) {
  const mind = w.minds[p.team];
  if (kind === 'free') { // the player takes back what he said
    if (mind?.command) w.evTeam(p.team, ['cmd', p.id, kind, 0, 0]);
    if (mind) mind.command = null;
    return null;
  }
  const [type, seconds] = KINDS[kind];
  const c = { kind, type, p, x: at?.x ?? p.hero.x, y: at?.y ?? p.hero.y, at: w.time, until: w.time + seconds, state: 'go', told: null, toldAt: LONG_AGO, live: !at };
  if (kind === 'tower' || (kind === 'defend' && (t || !at))) {
    const b = (kind === 'tower' ? goal : post)(w, p.team, t, c);
    if (!b) return 'There is nothing to attack';
    // the last buildings belong to no lane: go where our creeps are furthest
    const { lanes } = w.map;
    const lane = lanes.includes(b.lane) || !mind ? b.lane : lanes.reduce((m, l) => (mind.lanes[l].ally > mind.lanes[m].ally ? l : m));
    Object.assign(c, { b, lane, x: b.x, y: b.y });
  } else if (kind === 'hero') {
    c.t = t ?? near(inSight(w, p.team), c);
    if (!c.t) return 'No enemy hero in sight';
    c.x = c.t.x;
    c.y = c.t.y;
  }
  w.evTeam(p.team, ['cmd', p.id, kind, Math.round(c.x), Math.round(c.y)]);
  if (mind) mind.command = c;
  return null;
}

/** The command that a bot with this TeamMind follows now, or null. */
export const inForce = (mind) => (mind.command && !NOT_NOW.has(mind.command.state) ? mind.command : null);

/** Is the command still good, and can it be done? The TeamMind asks this a few times per second. */
export function review(mind) {
  const c = mind.command;
  if (!c) return;
  const { w, team } = mind;
  const { hero } = c.p;
  const say = (who, what) => { if (who.length) w.evTeam(team, ['say', who.map((b) => b.p.id), what]); };
  const able = mind.brains.filter((b) => !b.h.dead && !b.recovering);
  if (c.t) {
    const last = mind.seen.get(c.t);
    if (last && !c.t.dead && w.time - last.t > 5) {
      say(able, 'lost');
      c.until = w.time;
    } else if (last) [c.x, c.y] = [last.x, last.y];
  } else if (c.live && !c.b && !hero.dead) [c.x, c.y] = [hero.x, hero.y];
  if (w.time >= c.until || c.b?.dead || c.t?.dead || c.p.brain || (c.kind === 'follow' && hero.dead)) {
    mind.command = null;
    return;
  }
  // a building that was started is not left before the next creeps come
  if (c.type === 'push' && (w.time - c.b.lastHit < 3 || c.b.states & F.GLYPH)) c.until = Math.max(c.until, Math.min(w.time + 35, c.at + LONGEST));

  const was = c.state;
  const ours = mind.power([...able.map((b) => b.h), ...within(w.heroes.filter((h) => h.team === team && !h.dead && !h.player.brain), c, 2500)]);
  const theirs = mind.power(mind.foesAt(c.x, c.y, 1700, 8));
  const attack = c.type === 'push' || c.type === 'hunt';
  if (attack && mind.alarm?.weight >= 4) c.state = 'base';
  else if (theirs > ours * KINDS[c.kind][2] * (was === 'few' ? 0.8 : 1)) c.state = 'few';
  else if (c.type === 'push' && c.b.states & F.GLYPH) c.state = 'fort';
  else if (c.type === 'push' && c.b.backdoor && within(able.map((b) => b.h), c, 1500).length > 1) c.state = 'creeps';
  else c.state = 'go';

  // What keeps them is told at once, that it is over only when it lasts. Waiting for creeps is a part of every siege: once is enough.
  const now = c.state === 'creeps' && c.hinted ? 'go' : c.state;
  if (now === c.told || w.time < c.toldAt + (now === 'go' ? 4 : 1)) return;
  if (!c.told) say(mind.brains.filter((b) => !b.h.dead && b.recovering), 'low');
  say(able, now !== 'go' ? now : c.told ? 'now' : c.kind);
  c.hinted ||= now === 'creeps';
  c.told = now;
  c.toldAt = w.time;
}
