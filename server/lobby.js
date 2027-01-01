// The waiting room: seats, hero picks, bots, chat. A server hosts one match at a time.
import { SPEEDS, TEAM_NAMES, TEAM_SIZE } from '../shared/constants.js';
import { HEROES, HERO_IDS } from '../shared/heroes.js';
import { lookOf } from '../shared/looks.js';
import { MAPS } from '../shared/map.js';
import { DIFFICULTY } from './sim/bots.js';
import { Session } from './session.js';

const BOT_NAMES = [
  'Sir Lagsalot', 'Kernel Panic', 'Packet Loss', 'Segfault Sam', 'Null Pointer', 'Lady Latency', 'Ping Floyd', 'Al Gorithm', 'Ada Loveslash',
  'Cache Money', 'Overflow Otto', 'Byte Marks', 'Stack Tracey', 'Rusty', 'Regex Rex', 'Captain Ctrl', 'Dr. Router', 'Mutex Max', 'Ruby Rails', 'Bit Shifter',
];
const SILENT_MS = 7000; // living connections answer a ping every 5 seconds
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 18);
const cleanText = (s) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);

export class Lobby {
  constructor({ log = () => {}, urls = [] } = {}) {
    this.log = log;
    this.urls = urls; // addresses other computers can open, shown in the lobby
    this.clients = new Map(); // id -> client
    this.nextId = 1;
    this.seats = [Array(TEAM_SIZE).fill(null), Array(TEAM_SIZE).fill(null)];
    this.map = 'three';
    this.speed = 'quick';
    this.session = null;
    this.hostToken = ''; // the first player stays host, also after reconnecting
  }

  // --- connections -----------------------------------------------------------------------------------

  connect(conn) {
    const c = {
      id: this.nextId++, conn, name: '', token: '', hello: false, pid: -1, team: 2,
      send: (s) => conn.send(s),
    };
    conn.on('message', (text) => {
      let m;
      try {
        m = JSON.parse(text);
      } catch {
        return;
      }
      if (m && typeof m === 'object') this.onMessage(c, m);
    });
    conn.on('close', () => this.disconnect(c));
  }

  hello(c, m) {
    if (c.hello) return;
    c.hello = true;
    c.name = cleanName(m.name) || `Player ${c.id}`;
    const token = typeof m.token === 'string' && /^[0-9a-f]{24}$/.test(m.token) ? m.token : '';
    c.page = typeof m.page === 'string' ? m.page.slice(0, 40) : '';
    // The same token twice is either a second tab (a different player) or somebody whose old connection
    // died without a goodbye: the same page dialling in again, or a line that has gone silent.
    const old = token ? [...this.clients.values()].find((o) => o.token === token) : null;
    const back = old && ((c.page && c.page === old.page) || old.conn.silence > SILENT_MS);
    if (back) {
      this.disconnect(old);
      old.conn.terminate();
    }
    c.token = token && (!old || back) ? token : newToken();
    this.hostToken ||= c.token;
    this.clients.set(c.id, c);
    // page reload in the lobby: give the seat back
    for (const s of this.seats.flat()) {
      if (s && s.token === c.token) {
        s.cid = c.id;
        s.name = c.name;
        clearTimeout(s.expire);
      }
    }
    c.send(JSON.stringify({ t: 'welcome', id: c.id, token: c.token, name: c.name }));
    this.log(`${c.name} connected (${this.clients.size} online)`);
    this.sendLobby();
    if (this.session) this.session.join(c);
  }

  disconnect(c) {
    if (!this.clients.delete(c.id)) return;
    this.log(`${c.name} disconnected (${this.clients.size} online)`);
    this.session?.leave(c);
    const pos = this.seatOf(c);
    if (pos) {
      const seat = this.seats[pos[0]][pos[1]];
      seat.cid = 0;
      if (this.session) {
        // keep the seat reserved while the match runs
      } else {
        seat.expire = setTimeout(() => {
          const now = this.findToken(seat.token);
          if (now && !now.cid) {
            this.seats[pos[0]][pos[1]] = null;
            this.sendLobby();
          }
        }, 6000);
        seat.expire.unref?.();
      }
    }
    this.sendLobby();
  }

  get host() {
    const all = [...this.clients.values()];
    return all.find((c) => c.token === this.hostToken) ?? all[0] ?? null; // otherwise whoever has been here the longest
  }

  findToken(token) { return this.seats.flat().find((s) => s && s.token === token) ?? null; }

  seatOf(c) {
    for (let t = 0; t < 2; t++) {
      const i = this.seats[t].findIndex((s) => s && s.token && s.token === c.token);
      if (i >= 0) return [t, i];
    }
    return null;
  }

  // --- messages ----------------------------------------------------------------------------------------------

  onMessage(c, m) {
    if (m.t === 'hello') {
      this.hello(c, m);
      return;
    }
    if (!c.hello) return;
    switch (m.t) {
      case 'o': this.session?.command(c, m); return;
      case 'rtt': c.send(JSON.stringify({ t: 'rtt', n: m.n, load: this.session ? Math.round(this.session.load * 10) / 10 : 0 })); return;
      case 'chat': {
        const text = cleanText(m.text);
        if (!text) return;
        if (this.session) this.session.chat(c, text, !!m.team);
        else this.broadcast({ t: 'chat', from: c.name, pid: -1, team: 0, text });
        return;
      }
      case 'pause': if (c.pid >= 0) this.session?.togglePause(c); return;
      case 'demo': this.startDemo(c, m); return;
      case 'take': if (Number.isInteger(m.pid)) this.session?.take(c, m.pid); return;
      default:
    }
    if (m.t === 'abort') {
      if (c === this.host && this.session) this.endSession(this.session.demo ? null : 'The host ended the match.');
      return;
    }
    if (this.session) return;
    this.lobbyMessage(c, m);
    this.sendLobby();
  }

  lobbyMessage(c, m) {
    const isHost = c === this.host;
    const okSeat = (m.team === 0 || m.team === 1) && Number.isInteger(m.slot) && m.slot >= 0 && m.slot < TEAM_SIZE;
    switch (m.t) {
      case 'name': {
        const name = cleanName(m.name);
        if (!name) return;
        c.name = name;
        const pos = this.seatOf(c);
        if (pos) this.seats[pos[0]][pos[1]].name = name;
        return;
      }
      case 'sit': {
        const pos = this.seatOf(c);
        if (m.team === -1) {
          if (pos) this.seats[pos[0]][pos[1]] = null;
          return;
        }
        if (!okSeat) return;
        const target = this.seats[m.team][m.slot];
        if (target && !target.bot) return;
        const seat = pos ? this.seats[pos[0]][pos[1]] : { token: c.token, cid: c.id, name: c.name, hero: null, look: 0 };
        if (pos) this.seats[pos[0]][pos[1]] = target; // swap places with a bot
        this.seats[m.team][m.slot] = seat;
        return;
      }
      case 'hero': {
        const pos = this.seatOf(c);
        if (!pos) return;
        const seat = this.seats[pos[0]][pos[1]];
        if (m.id === null) seat.hero = null;
        else if (typeof m.id === 'string' && Object.hasOwn(HEROES, m.id)) {
          const other = this.seats.flat().find((s) => s && s !== seat && s.hero === m.id);
          if (other?.bot) other.hero = null; // humans have priority
          else if (other) return;
          seat.hero = m.id;
          seat.look = lookOf(m.id, m.look);
        }
        return;
      }
      case 'look': { // another appearance for the hero that is already picked
        const pos = this.seatOf(c);
        const seat = pos && this.seats[pos[0]][pos[1]];
        if (seat?.hero) seat.look = lookOf(seat.hero, m.v);
        return;
      }
      case 'bot': {
        if (!isHost || !okSeat) return;
        const cur = this.seats[m.team][m.slot];
        if (cur && !cur.bot) return;
        if (m.diff === null) this.seats[m.team][m.slot] = null;
        else if (Object.hasOwn(DIFFICULTY, m.diff)) this.seats[m.team][m.slot] = cur ? { ...cur, diff: m.diff } : this.newBot(m.diff);
        return;
      }
      case 'fill': {
        if (!isHost || !Object.hasOwn(DIFFICULTY, m.diff)) return;
        for (const team of this.seats) {
          for (let i = 0; i < TEAM_SIZE; i++) {
            if (!team[i]) team[i] = this.newBot(m.diff);
            else if (team[i].bot) team[i].diff = m.diff;
          }
        }
        return;
      }
      case 'clear':
        if (isHost) for (const team of this.seats) team.forEach((s, i) => { if (s?.bot) team[i] = null; });
        return;
      case 'claim': // anybody may take over, for example from a host who is away
        if (isHost) return;
        this.hostToken = c.token;
        this.log(`${c.name} is the host now`);
        return;
      case 'map': if (isHost && Object.hasOwn(MAPS, m.v)) this.map = m.v; return;
      case 'speed': if (isHost && Object.hasOwn(SPEEDS, m.v)) this.speed = m.v; return;
      case 'start': if (isHost) this.start(); return;
      default:
    }
  }

  newBot(diff) {
    const used = new Set(this.seats.flat().map((s) => s?.name));
    const free = BOT_NAMES.filter((n) => !used.has(n));
    return { bot: true, diff, hero: null, name: free[Math.floor(Math.random() * free.length)] ?? 'Bot' };
  }

  // --- match -----------------------------------------------------------------------------------------------------

  start() {
    const taken = new Set(this.seats.flat().map((s) => s?.hero).filter(Boolean));
    const pool = HERO_IDS.filter((h) => !taken.has(h)).sort(() => Math.random() - 0.5);
    const list = [];
    this.seats.forEach((team, t) => {
      // random heroes, but avoid stacking the same attribute on one team
      const attrs = { str: 0, agi: 0, int: 0 };
      for (const s of team) if (s?.hero) attrs[HEROES[s.hero].attr]++;
      for (const s of team) {
        if (!s) continue;
        let { hero } = s;
        if (!hero) {
          pool.sort((a, b) => attrs[HEROES[a].attr] - attrs[HEROES[b].attr]);
          hero = pool.shift();
          attrs[HEROES[hero].attr]++;
        }
        list.push({ team: t, hero, look: s.hero ? lookOf(hero, s.look) : 0, name: s.name, diff: s.diff, client: s.bot ? null : s });
      }
    });
    if (!list.length) return;
    this.log(`match started: ${list.filter((s) => s.client).length} players, ${list.filter((s) => !s.client).length} bots`);
    this.session = new Session({
      seats: list, map: this.map, speed: this.speed,
      onEnd: (winner) => {
        this.log(winner === null ? 'match ended, everybody has left' : `match over, ${TEAM_NAMES[winner]} victory`);
        this.endSession();
      },
    });
    this.sendLobby();
    for (const c of this.clients.values()) this.session.join(c);
    this.session.start();
  }

  /** The host tries out a hero on an enemy that stands still. Again during a demo: with other heroes, or from the start. */
  startDemo(c, m) {
    if (c !== this.host || (this.session && !this.session.demo)) return;
    const known = (id) => typeof id === 'string' && Object.hasOwn(HEROES, id);
    const hero = known(m.hero) ? m.hero : HERO_IDS[0];
    const foe = known(m.foe) && m.foe !== hero ? m.foe : HERO_IDS.find((id) => id !== hero);
    const old = this.session;
    old?.stop();
    for (const o of this.clients.values()) {
      o.pid = -1;
      o.team = 2;
    }
    this.log(`demo of ${HEROES[hero].name}`);
    this.session = new Session({
      seats: [{ team: 0, hero, look: lookOf(hero, m.look), name: c.name, client: c }, { team: 1, hero: foe, look: lookOf(foe, m.foeLook), name: HEROES[foe].name, idle: true }],
      map: this.map, speed: this.speed, demo: old?.demo.state ?? {},
      onEnd: () => this.endSession(),
    });
    this.sendLobby();
    for (const o of this.clients.values()) this.session.join(o);
    this.session.start();
  }

  endSession(reason) {
    if (!this.session) return;
    this.session.stop();
    this.session = null;
    for (const c of this.clients.values()) {
      c.pid = -1;
      c.team = 2;
    }
    // free the seats of people who are gone, forget last game's picks
    for (const team of this.seats) {
      team.forEach((s, i) => {
        if (!s) return;
        if (!s.bot && !s.cid) team[i] = null;
        else if (s.bot) s.hero = null;
      });
    }
    if (reason) this.broadcast({ t: 'aborted', text: reason });
    this.sendLobby();
  }

  broadcast(o) {
    const s = JSON.stringify(o);
    for (const c of this.clients.values()) c.send(s);
  }

  sendLobby() {
    const seats = this.seats.map((team) => team.map((s) => (s ? { name: s.name, hero: s.hero, look: s.hero ? s.look ?? 0 : 0, bot: s.bot ? s.diff : null, cid: s.cid ?? 0 } : null)));
    const online = [...this.clients.values()].map((c) => ({ id: c.id, name: c.name }));
    this.broadcast({ t: 'lobby', seats, online, host: this.host?.id ?? 0, map: this.map, speed: this.speed, playing: !!this.session, urls: this.urls });
  }
}
