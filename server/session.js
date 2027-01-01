// One running match: steps the world 30 times per second and streams it to the connected clients.
import { COMMANDS, SPEEDS, TICK_RATE, speedRules } from '../shared/constants.js';
import { HEROES } from '../shared/heroes.js';
import { ITEMS } from '../shared/items.js';
import { clamp } from '../shared/util.js';
import { publicItem } from './sim/ability.js';
import { addBot, autoShop, autoSkill } from './sim/bots.js';
import { canAttack } from './sim/combat.js';
import { command, meaning } from './sim/commands.js';
import { Demo } from './sim/demo.js';
import { buy, buyback, levelAbility, netWorth, sell, sendCourier, swapItems } from './sim/economy.js';
import { giveOrder } from './sim/orders.js';
import { World } from './sim/world.js';
import { PrivateView, SPECTATOR, View } from './view.js';

const STEP_MS = 1000 / TICK_RATE;
const ABANDON_MS = 12000; // a bot takes over this long after a player disconnects
const RELEASE_MS = 60000; // after this long somebody else may take the hero
const EMPTY_MS = 180000; // a match without any visitors ends after this long
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export class Session {
  /**
   * @param seats list of { team, hero, name, diff?, client?, idle? }; nobody plays an idle hero
   * @param map a key of MAPS in shared/map.js
   * @param demo what is switched on while somebody tries out a hero, see sim/demo.js
   */
  constructor({ seats, map, speed, seed, onEnd, demo = null }) {
    this.world = new World({
      seed, map,
      settings: speedRules(SPEEDS[speed] ?? SPEEDS.quick, map),
      players: seats.map((q, i) => ({ id: i, name: q.name, team: q.team, hero: q.hero })),
    });
    this.looks = seats.map((q) => q.look ?? 0); // only the pages care, the rules know nothing of them
    this.speed = speed;
    this.onEnd = onEnd;
    this.views = [null, null, null];
    this.clients = new Set();
    // a player counts as gone until join() is called: somebody may have left just before the start
    const gone = (q) => (q.client ? performance.now() : 0);
    this.slots = seats.map((q, i) => ({
      token: q.client?.token ?? null, bot: !q.client, diff: q.diff ?? 'normal', private: new PrivateView(this.world.players[i]), lostAt: gone(q), goneAt: gone(q),
    }));
    this.world.players.forEach((p, i) => {
      if (this.slots[i].bot && !seats[i].idle) addBot(this.world, p, this.slots[i].diff);
    });
    this.demo = demo && new Demo(this.world, demo);
    this.abandonMs = ABANDON_MS;
    this.emptyMs = EMPTY_MS;
    this.visitedAt = performance.now();
    this.paused = false;
    this.ended = false;
    this.next = performance.now() + STEP_MS;
    this.load = 0; // smoothed milliseconds per tick
    this.timer = null;
  }

  start() {
    const loop = () => {
      const now = performance.now();
      if (this.clients.size) this.visitedAt = now;
      else if (now - this.visitedAt > this.emptyMs) {
        this.onEnd(null);
        return;
      }
      let n = 0;
      while (this.next <= now && n < 6) {
        this.next += STEP_MS;
        n++;
        if (!this.paused) this.step();
      }
      if (this.next < now - 500) this.next = now; // fell far behind (laptop sleep etc.)
      if (!this.stopped) this.timer = setTimeout(loop, Math.max(0, this.next - performance.now()));
    };
    this.next = performance.now() + STEP_MS;
    loop();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  step() {
    const t0 = performance.now();
    const w = this.world;
    w.step();
    this.demo?.tick();
    if (w.tick % 45 === 0) this.assistants();
    for (const slot of this.slots) {
      if (slot.lostAt && performance.now() - slot.lostAt > this.abandonMs) {
        slot.lostAt = 0;
        const p = slot.private.p;
        if (this.demo) { // nobody takes over a demo: it ends with its player
          this.onEnd(null);
          return;
        }
        if (!p.brain) {
          addBot(w, p, slot.diff);
          this.sendPlayers();
          this.announce(`${p.name} left. A bot takes over ${HEROES[p.heroId].name}.`);
        }
      }
    }
    this.broadcast();
    this.load = this.load * 0.95 + (performance.now() - t0) * 0.05;
    if (w.over && !this.ended && w.time > w.over.time + 0.2) this.finish();
  }

  broadcast() {
    const w = this.world;
    const { events } = w;
    w.events = [];
    const shared = [null, null, null];
    for (const c of this.clients) {
      const v = c.team;
      shared[v] ??= this.views[v].delta(events);
      let msg = `{${shared[v]}`;
      if (c.pid >= 0) {
        const priv = this.slots[c.pid].private.delta(w);
        if (priv) msg += `,"m":${priv}`;
        const own = events.filter((e) => e.to === c.pid).map((e) => e.d);
        if (own.length) msg += `,"p":${JSON.stringify(own)}`;
      }
      c.send(`${msg}}`);
    }
  }

  // --- clients --------------------------------------------------------------------------------------

  playerList() {
    return this.world.players.map((p, i) => ({ id: i, name: p.name, team: p.team, hero: p.heroId, look: this.looks[i], bot: p.brain ? this.slots[i].diff : null }));
  }

  /** Connect a client: back to its own hero if it had one, otherwise as spectator. */
  join(c) {
    const pid = this.slots.findIndex((s) => s.token && s.token === c.token);
    c.pid = pid;
    c.team = pid >= 0 ? this.world.players[pid].team : SPECTATOR;
    if (pid >= 0) {
      this.slots[pid].lostAt = 0;
      this.slots[pid].goneAt = 0;
      const p = this.world.players[pid];
      if (p.brain) {
        p.brain.detach();
        this.announce(`${p.name} is back.`);
      }
    }
    this.clients.add(c);
    this.sendFull(c);
    this.sendPlayers();
  }

  sendFull(c) {
    const view = (this.views[c.team] ??= new View(this.world, c.team));
    if (!view.known.size) view.delta([]);
    const head = JSON.stringify({ t: 'start', you: c.pid, team: c.team, players: this.playerList(), map: this.world.map.id, speed: this.speed, paused: this.paused, demo: this.demo?.state });
    let msg = `${head.slice(0, -1)},${view.full()}`;
    if (c.pid >= 0) {
      this.slots[c.pid].private.reset();
      msg += `,"m":${this.slots[c.pid].private.delta(this.world)}`;
    }
    c.send(`${msg}}`);
  }

  leave(c) {
    this.clients.delete(c);
    if (c.pid >= 0 && !this.ended) this.slots[c.pid].lostAt = this.slots[c.pid].goneAt = performance.now();
  }

  /** A spectator takes over a bot-controlled hero. */
  take(c, pid) {
    const slot = this.slots[pid];
    const p = this.world.players[pid];
    if (!slot || c.pid >= 0 || !p.brain) return;
    // the hero of somebody who just dropped out stays reserved for a while
    if (slot.token && slot.token !== c.token && performance.now() - slot.goneAt < RELEASE_MS) {
      c.send(JSON.stringify({ t: 'chat', sys: 1, text: `${HEROES[p.heroId].name} is reserved for ${p.name} for another minute.` }));
      return;
    }
    p.brain.detach();
    slot.token = c.token;
    slot.lostAt = 0;
    slot.goneAt = 0;
    p.name = c.name;
    c.pid = pid;
    c.team = p.team;
    p.hero.order = null;
    this.sendFull(c);
    this.sendPlayers();
    this.announce(`${c.name} takes control of ${HEROES[p.heroId].name}.`);
  }

  sendPlayers() {
    const msg = JSON.stringify({ t: 'players', players: this.playerList() });
    for (const c of this.clients) c.send(msg);
  }

  announce(text) {
    const msg = JSON.stringify({ t: 'chat', sys: 1, text });
    for (const c of this.clients) c.send(msg);
  }

  chat(c, text, teamOnly) {
    const msg = JSON.stringify({ t: 'chat', from: c.name, pid: c.pid, team: teamOnly ? 1 : 0, text });
    for (const o of this.clients) if (!teamOnly || o.team === c.team) o.send(msg);
  }

  togglePause(c) {
    if (this.ended) return;
    this.paused = !this.paused;
    const msg = JSON.stringify({ t: 'pause', on: this.paused, by: c.name });
    for (const o of this.clients) o.send(msg);
  }

  /** Auto-buy and auto-skill for humans who asked for it. */
  assistants() {
    const w = this.world;
    for (const p of w.players) {
      if (p.brain) continue;
      if (p.autoSkill && p.hero.points > 0) autoSkill(w, p.hero);
      if (p.autoBuy) autoShop(w, p);
    }
  }

  finish() {
    this.ended = true;
    const w = this.world;
    const msg = JSON.stringify({
      t: 'end', winner: w.over.winner, time: Math.round(w.over.time), score: w.score,
      players: w.players.map((p) => ({
        ...p.stats, id: p.id, name: p.name, team: p.team, hero: p.heroId, level: p.hero.level, net: netWorth(p), items: p.items.map((i) => publicItem(i, p.hero)),
      })),
    });
    for (const c of this.clients) c.send(msg);
    this.stop();
    this.onEnd(w.over.winner);
  }

  // --- commands -----------------------------------------------------------------------------------------

  command(c, m) {
    const p = this.world.players[c.pid];
    if (!p || this.paused || this.world.over) return;
    const w = this.world;
    const h = p.hero;
    const tell = (text) => { if (text) w.evTo(p, ['err', text]); };
    const edge = w.map.size - 1;
    const x = num(m.x) === null ? null : clamp(m.x, 0, edge);
    const y = num(m.y) === null ? null : clamp(m.y, 0, edge);
    const queue = !!m.q;
    /** A unit the player is allowed to know about. */
    const unit = (id) => {
      const u = w.byId.get(id);
      return u && !u.dead && w.vision.canSee(p.team, u) ? u : null;
    };
    switch (m.k) {
      case 'move':
        if (x !== null && y !== null) giveOrder(w, h, { type: 'move', x, y }, queue);
        break;
      case 'amove':
        if (x !== null && y !== null) giveOrder(w, h, { type: 'amove', x, y }, queue);
        break;
      case 'attack': {
        const t = unit(m.id);
        if (!t) break;
        if (canAttack(w, h, t)) giveOrder(w, h, { type: 'attack', t }, queue);
        else if (t.team === h.team && t !== h && !t.isBuilding) giveOrder(w, h, { type: 'follow', t }, queue);
        else if (t !== h) {
          if (t.isBuilding && t.team !== h.team && t.locked) tell('Destroy the outer buildings first');
          giveOrder(w, h, { type: 'move', x: t.x, y: t.y }, queue);
        }
        break;
      }
      case 'stop': giveOrder(w, h, { type: 'stop' }); break;
      case 'hold': giveOrder(w, h, { type: 'hold' }); break;
      case 'cast': {
        const ab = m.s === 'tp' ? h.tp : m.i ? p.items[m.s] : h.abilities[m.s];
        if (!ab || h.dead) break;
        if (ab.target === 'passive' || !(ab.level > 0)) break;
        const o = { type: 'cast', ab };
        if (ab.target === 'unit') {
          o.t = unit(m.id);
          if (!o.t) break;
        } else if (ab.target === 'point' || ab.target === 'dir') {
          if (x === null || y === null) break;
          o.x = x;
          o.y = y;
        }
        giveOrder(w, h, o, queue);
        break;
      }
      case 'level': if (Number.isInteger(m.s) && m.s >= 0 && m.s <= 4) levelAbility(w, h, m.s); break;
      case 'buy': if (typeof m.id === 'string' && Object.hasOwn(ITEMS, m.id)) tell(buy(w, p, m.id)); break;
      case 'sell': if (Number.isInteger(m.s)) tell(sell(w, p, m.stash ? 'stash' : 'inv', m.s)); break;
      case 'swap': if (Number.isInteger(m.a) && Number.isInteger(m.b)) swapItems(p, m.a, m.b); break;
      case 'courier': if (!sendCourier(w, p)) tell(p.stash.length ? 'Courier is not available right now' : 'Nothing to deliver'); break;
      case 'glyph': if (!w.glyph(p.team)) tell('Fortification is on cooldown'); break;
      case 'buyback': if (!buyback(w, p)) tell('Cannot buy back right now'); break;
      case 'demo':
        if (this.demo?.command(m.a)) for (const o of this.clients) o.send(JSON.stringify({ t: 'demo', ...this.demo.state }));
        break;
      case 'opt':
        if (m.o === 'attack') h.autoAttack = !!m.v;
        else if (m.o === 'buy') p.autoBuy = !!m.v;
        else if (m.o === 'skill') p.autoSkill = !!m.v;
        else if (m.o === 'courier') p.autoCourier = !!m.v;
        break;
      case 'cmd': // to the bots, about what is closest
      case 'ping': { // the player points at something
        if (w.time < (p.pingAt ?? -99)) break;
        const at = x === null || y === null ? null : { x, y };
        const [kind, t] = m.k === 'cmd' ? [m.c] : at ? meaning(w, p, unit(m.id), at) : [];
        if (!COMMANDS.includes(kind) && kind !== 'free') break;
        p.pingAt = w.time + 0.4;
        tell(command(w, p, kind, t, at));
        break;
      }
      default:
    }
  }
}

