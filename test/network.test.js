import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, get } from 'node:http';
import { connect } from 'node:net';
import { once } from 'node:events';
import { gunzipSync } from 'node:zlib';
import { Lobby } from '../server/lobby.js';
import { serveStatic } from '../server/static.js';
import { attachWebSocket } from '../server/ws.js';
import { K, UNIT_FIELDS } from '../shared/constants.js';
import { mapOf } from '../shared/map.js';

async function startServer() {
  const lobby = new Lobby();
  const server = createServer(serveStatic);
  attachWebSocket(server, '/ws', (c) => lobby.connect(c));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  return {
    lobby, port, url: `http://127.0.0.1:${port}`,
    close() {
      lobby.session?.stop();
      server.closeAllConnections();
      server.close();
    },
  };
}

/** Tiny client that mirrors what the browser does with snapshots. */
class TestClient {
  constructor(port, name, token, page) {
    this.msgs = [];
    this.ents = new Map();
    this.me = {};
    this.events = [];
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    this.ws.onopen = () => this.send({ t: 'hello', name, token, page });
    this.ws.onclose = () => { this.closed = true; };
    this.ws.onmessage = (e) => this.on(JSON.parse(e.data));
  }

  send(o) { this.ws.send(JSON.stringify(o)); }

  on(m) {
    if (m.t === 'welcome') this.token = m.token;
    if (m.t === 'lobby') this.lobby = m;
    if (m.t === 'players') this.players = m.players;
    if (m.t === 'start') {
      this.start = m;
      this.ents.clear();
      this.me = {};
    }
    if (m.t === 'start' || m.t === 's') {
      this.time = m.T;
      for (const [head, vals] of m.n ?? []) this.ents.set(head[0], { head, vals: vals.slice() });
      for (const u of m.u ?? []) {
        const e = this.ents.get(u[0]);
        assert.ok(e, 'delta for an unknown entity');
        let i = 2;
        for (let f = 0; f < UNIT_FIELDS.length; f++) if (u[1] & (1 << f)) e.vals[f] = u[i++];
      }
      for (const id of m.r ?? []) assert.ok(this.ents.delete(id), 'removal of an unknown entity');
      Object.assign(this.me, m.m ?? {});
      this.events.push(...(m.e ?? []), ...(m.p ?? []));
    } else this.msgs.push(m);
  }

  async until(fn, what, ms = 6000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await new Promise((r) => { setTimeout(r, 10); });
    }
    throw new Error(`timeout waiting for ${what}`);
  }

  hero() { return [...this.ents.values()].find((e) => e.head[1] === K.HERO && e.head[4] === this.start.you); }
  close() { this.ws.close(); }
}

test('static files: serves the client, refuses everything else', async () => {
  const s = await startServer();
  try {
    assert.equal((await fetch(`${s.url}/shared/heroes.js`)).status, 200);
    assert.match((await fetch(`${s.url}/shared/heroes.js`)).headers.get('content-type'), /javascript/);
    for (const p of ['/server/index.js', '/package.json', '/../package.json', '/client/..%2f..%2fpackage.json', '/client/%2e%2e/package.json', '/%00', '/client']) {
      assert.equal((await fetch(s.url + p)).status, 404, p);
    }
    // large files travel compressed, and unchanged ones not at all
    const ask = (headers) => new Promise((resolve, reject) => {
      get(`${s.url}/client/style.css`, { headers }, (res) => {
        const parts = [];
        res.on('data', (d) => parts.push(d));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
      }).on('error', reject);
    });
    const plain = await ask({});
    const small = await ask({ 'accept-encoding': 'gzip, br' });
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.equal(small.headers['content-encoding'], 'gzip');
    assert.ok(small.body.length < plain.body.length / 2);
    assert.deepEqual(gunzipSync(small.body), plain.body);
    assert.equal((await ask({ 'if-none-match': small.headers.etag })).status, 304);
  } finally {
    s.close();
  }
});

test('websocket: fragmented and oversized frames', async () => {
  const s = await startServer();
  try {
    const raw = connect(s.port, '127.0.0.1');
    await once(raw, 'connect');
    raw.write('GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n');
    const chunks = [];
    raw.on('data', (d) => chunks.push(d));
    const text = () => Buffer.concat(chunks).toString('latin1');
    const wait = async (fn) => { for (let i = 0; i < 200 && !fn(); i++) await new Promise((r) => { setTimeout(r, 10); }); assert.ok(fn()); };
    await wait(() => text().includes('s3pPLMBiTxaQ9kYGzzhZRbK+xOo=')); // accept key from the RFC
    const frame = (b0, str) => {
      const body = Buffer.from(str);
      const mask = Buffer.from([1, 2, 3, 4]);
      return Buffer.concat([Buffer.from([b0, 0x80 | body.length]), mask, body.map((v, i) => v ^ mask[i & 3])]);
    };
    const msg = JSON.stringify({ t: 'hello', name: 'Frag' });
    const bytes = Buffer.concat([frame(0x01, msg.slice(0, 7)), frame(0x89, 'hi'), frame(0x80, msg.slice(7))]);
    for (const b of bytes) raw.write(Buffer.from([b])); // one byte at a time
    await wait(() => text().includes('"welcome"') && text().includes('hi'));
    raw.write(Buffer.from([0x81, 0xff, 0, 0, 0, 0, 0x7f, 0, 0, 0, 0, 0, 0, 0]));
    await once(raw, 'close');
  } finally {
    s.close();
  }
});

test('lobby to match: two players, bots, orders, fog of war, reconnect', async () => {
  const s = await startServer();
  const a = new TestClient(s.port, 'Alice');
  try {
    await a.until(() => a.lobby, 'lobby');
    const b = new TestClient(s.port, 'Bob<script>');
    await b.until(() => b.lobby?.online.length === 2, 'both online');
    assert.equal(b.lobby.online[1].name, 'Bobscript');
    a.send({ t: 'sit', team: 0, slot: 0 });
    b.send({ t: 'sit', team: 1, slot: 2 });
    a.send({ t: 'hero', id: 'boltz' });
    await a.until(() => a.lobby.seats[0][0]?.hero === 'boltz', 'pick');
    b.send({ t: 'hero', id: 'boltz' }); // already taken
    b.send({ t: 'hero', id: 'elsyn' });
    b.send({ t: 'start' }); // only the host may start
    a.send({ t: 'fill', diff: 'easy' });
    a.send({ t: 'speed', v: 'turbo' });
    await a.until(() => a.lobby.seats.flat().every(Boolean) && a.lobby.speed === 'turbo' && a.lobby.seats[1][2]?.hero === 'elsyn', 'full lobby');
    assert.equal(a.lobby.playing, false);
    a.send({ t: 'start' });
    await a.until(() => a.start && a.me.gold && a.hero(), 'match start');
    await b.until(() => b.start && b.hero(), 'match start b');
    assert.equal(a.start.players.length, 10);
    assert.equal(a.start.team, 0);
    assert.equal(b.start.team, 1);

    // fog of war: at the start nobody can see enemy heroes, but own team mates are visible
    const heroes = (c) => [...c.ents.values()].filter((e) => e.head[1] === K.HERO);
    assert.equal(heroes(a).length, 5);
    assert.ok(heroes(a).every((e) => e.head[3] === 0));
    assert.ok(heroes(b).every((e) => e.head[3] === 1));

    // private state belongs to the right player
    a.send({ t: 'o', k: 'buy', id: 'boots' });
    await a.until(() => a.me.inv?.some((i) => i && i[0] === 'boots'), 'boots');
    assert.ok(!b.me.inv?.some((i) => i && i[0] === 'boots'));
    a.send({ t: 'o', k: 'level', s: 0 });
    await a.until(() => a.me.ab[0][0] === 1 && a.me.pts === 0, 'skill point');

    // movement
    const [x0, y0] = a.hero().vals;
    a.send({ t: 'o', k: 'move', x: 2600, y: 9400 });
    await a.until(() => Math.hypot(a.hero().vals[0] - x0, a.hero().vals[1] - y0) > 200, 'movement');

    // garbage must not hurt the server
    for (const junk of [{ t: 'o', k: 'move', x: 'a' }, { t: 'o', k: 'cast', s: 99 }, { t: 'o', k: 'cast', s: '__proto__' }, { t: 'o', k: 'buy', id: 'constructor' }, { t: 'o', k: 'attack', id: 1e9 },
      { t: 'o', k: 'sell', s: -1 }, { t: 'o', k: 'swap', a: 0, b: 77 }, { t: 'o' }, { t: 'take', pid: 3 }, { t: 'hero', id: 'korgath' }]) a.send(junk);
    a.ws.send('not json');
    a.ws.send('[1,2]');
    a.ws.send('null');

    // reconnect keeps the hero
    const t = a.token;
    a.close();
    await b.until(() => s.lobby.clients.size === 1, 'disconnect');
    const a2 = new TestClient(s.port, 'Alice', t);
    await a2.until(() => a2.start && a2.hero() && a2.me.inv, 'rejoin');
    assert.equal(a2.start.you, a.start.you);
    assert.ok(a2.me.inv.some((i) => i && i[0] === 'boots'));

    // late joiner spectates everything and can take over a bot
    const c = new TestClient(s.port, 'Carol');
    await c.until(() => c.start, 'spectate');
    assert.equal(c.start.you, -1);
    assert.equal([...c.ents.values()].filter((e) => e.head[1] === K.HERO).length, 10);
    const bot = c.start.players.find((p) => p.bot && p.team === 1);
    c.send({ t: 'take', pid: bot.id });
    await c.until(() => c.start.you === bot.id && c.me.gold !== undefined, 'take over');
    assert.equal(c.start.team, 1);
    a2.send({ t: 'chat', text: 'secret plan', team: 1 });
    a2.send({ t: 'chat', text: 'gl hf' });
    await c.until(() => c.msgs.some((m) => m.t === 'chat' && m.text === 'gl hf'), 'chat');
    assert.ok(!c.msgs.some((m) => m.text === 'secret plan'), 'team chat stays in the team');
    b.close();
    c.close();
    a2.close();
  } finally {
    a.close();
    s.close();
  }
});

test('the host chooses the map, everybody hears of it, and the match is played on it, up to its edge', async () => {
  const s = await startServer();
  const [ann, ben] = ['Ann', 'Ben'].map((name) => new TestClient(s.port, name));
  try {
    await ann.until(() => ann.lobby?.online.length === 2 && ben.lobby, 'lobby');
    const [host, guest] = ann.lobby.online[0].name === 'Ann' ? [ann, ben] : [ben, ann];
    assert.equal(host.lobby.map, 'three');
    guest.send({ t: 'map', v: 'mid' });
    for (const v of ['nonsense', 'constructor', null, 7]) host.send({ t: 'map', v });
    host.send({ t: 'speed', v: 'turbo' });
    await guest.until(() => guest.lobby.speed === 'turbo', 'speed');
    assert.equal(guest.lobby.map, 'three', 'not for guests, and only maps that there are');
    host.send({ t: 'map', v: 'mid' });
    await guest.until(() => guest.lobby.map === 'mid', 'map');
    host.send({ t: 'sit', team: 1, slot: 0 });
    host.send({ t: 'fill', diff: 'easy' });
    host.send({ t: 'start' });
    await host.until(() => host.start && host.hero(), 'match');
    await guest.until(() => guest.start, 'match for the guest');
    assert.deepEqual([host.start.map, guest.start.map], ['mid', 'mid']);
    const map = mapOf('mid');
    assert.equal(atob(host.start.v).length, Math.ceil(map.side ** 2 / 8), 'one bit for every tile of this map');
    // the base of the Dire lies where the smaller map has already ended
    const [x0] = host.hero().vals;
    assert.ok(x0 > 10000);
    host.send({ t: 'o', k: 'move', x: 10500, y: 900 });
    await host.until(() => host.hero().vals[0] > 10400, 'a walk beyond the edge of the smaller map');
  } finally {
    ann.close();
    ben.close();
    s.close();
  }
});

test('a dead connection: same page gets its hero back, a second tab is somebody else', async () => {
  const s = await startServer();
  const ann = new TestClient(s.port, 'Ann', '', 'page-1');
  try {
    await ann.until(() => ann.lobby, 'lobby');
    ann.send({ t: 'sit', team: 0, slot: 0 });
    ann.send({ t: 'fill', diff: 'easy' });
    ann.send({ t: 'start' });
    await ann.until(() => ann.start, 'match');
    const { you } = ann.start;

    // the old connection still looks alive to the server in both cases
    const tab = new TestClient(s.port, 'Tab', ann.token, 'page-2');
    await tab.until(() => tab.start, 'second tab');
    assert.notEqual(tab.token, ann.token);
    assert.equal(tab.start.you, -1);
    assert.ok(!ann.closed);

    const again = new TestClient(s.port, 'Ann', ann.token, 'page-1');
    await again.until(() => again.start, 'redial');
    assert.equal(again.token, ann.token);
    assert.equal(again.start.you, you);
    await ann.until(() => ann.closed, 'the dead connection to be dropped');
    assert.equal(s.lobby.host.token, ann.token, 'still the host');

    // a line that has been silent for too long also gives way to a new page (browser crashed, computer restarted)
    s.lobby.clients.get([...s.lobby.clients.values()].find((c) => c.token === ann.token).id).conn.lastSeen -= 8000;
    const reopened = new TestClient(s.port, 'Ann', ann.token, 'page-3');
    await reopened.until(() => reopened.start, 'reopened browser');
    assert.equal(reopened.start.you, you);
    tab.close();
    reopened.close();
  } finally {
    s.close();
  }
});

test('when somebody drops out, everybody learns that a bot takes over, and the hero stays reserved for a while', async () => {
  const s = await startServer();
  const a = new TestClient(s.port, 'Ann');
  try {
    await a.until(() => a.lobby, 'lobby');
    const b = new TestClient(s.port, 'Ben');
    await a.until(() => a.lobby.online.length === 2, 'both online');
    a.send({ t: 'sit', team: 0, slot: 0 });
    b.send({ t: 'sit', team: 1, slot: 0 });
    await a.until(() => a.lobby.seats[1][0], 'seats');
    a.send({ t: 'start' });
    await b.until(() => b.start, 'match');
    const { you } = b.start;
    const { session } = s.lobby;
    session.abandonMs = 200;
    b.close();
    await a.until(() => a.players?.[you].bot, 'notice that a bot plays');

    const c = new TestClient(s.port, 'Cleo');
    await c.until(() => c.start, 'spectating');
    c.send({ t: 'take', pid: you });
    await c.until(() => c.msgs.some((m) => m.t === 'chat' && /reserved for Ben/.test(m.text)), 'refusal');
    assert.equal(c.start.you, -1);
    session.slots[you].goneAt -= 61000;
    c.send({ t: 'take', pid: you });
    await c.until(() => c.start.you === you, 'take over');
    await a.until(() => a.players[you].bot === null && a.players[you].name === 'Cleo', 'new name');
    c.close();
  } finally {
    a.close();
    s.close();
  }
});

test('a player who is gone when the match starts is replaced by a bot', async () => {
  const s = await startServer();
  const a = new TestClient(s.port, 'Ann');
  try {
    await a.until(() => a.lobby, 'lobby');
    const b = new TestClient(s.port, 'Ben');
    await a.until(() => a.lobby.online.length === 2, 'both online');
    a.send({ t: 'sit', team: 0, slot: 0 });
    b.send({ t: 'sit', team: 1, slot: 0 });
    await a.until(() => a.lobby.seats[1][0], 'seats');
    b.close();
    await a.until(() => a.lobby.online.length === 1, 'Ben to leave');
    assert.equal(a.lobby.seats[1][0].name, 'Ben', 'the seat is kept for a moment, he may only be reloading');
    a.send({ t: 'start' });
    await a.until(() => a.start, 'match');
    const ben = a.start.players.find((p) => p.name === 'Ben');
    assert.equal(ben.bot, null);
    s.lobby.session.abandonMs = 200;
    await a.until(() => a.players?.[ben.id].bot, 'a bot to take over');
    assert.equal(a.players[a.start.you].bot, null, 'but not for Ann, who is here');
  } finally {
    a.close();
    s.close();
  }
});

test('a match that everybody has left ends, so the next visitors find a free lobby', async () => {
  const s = await startServer();
  const a = new TestClient(s.port, 'Ann');
  try {
    await a.until(() => a.lobby, 'lobby');
    a.send({ t: 'sit', team: 0, slot: 0 });
    a.send({ t: 'fill', diff: 'easy' });
    a.send({ t: 'start' });
    await a.until(() => a.start, 'match');
    s.lobby.session.emptyMs = 300;
    await new Promise((r) => { setTimeout(r, 600); });
    assert.ok(s.lobby.session, 'runs on while somebody is here');
    a.close();
    await a.until(() => !s.lobby.session, 'the match to end');
    const b = new TestClient(s.port, 'Ben');
    await b.until(() => b.lobby, 'lobby');
    assert.equal(b.lobby.playing, false);
    assert.equal(b.start, undefined);
    assert.equal(b.lobby.host, b.msgs.find((m) => m.t === 'welcome').id, 'and may start the next one');
    b.close();
  } finally {
    s.close();
  }
});

test('anybody can take over as host in the lobby, but not during a match', async () => {
  const s = await startServer();
  const ann = new TestClient(s.port, 'Ann');
  await ann.until(() => ann.lobby, 'lobby');
  const ben = new TestClient(s.port, 'Ben');
  await ben.until(() => ben.lobby?.online.length === 2, 'both online');
  const id = (c) => c.msgs.find((m) => m.t === 'welcome').id;
  assert.equal(ben.lobby.host, id(ann));

  ben.send({ t: 'claim' });
  await ann.until(() => ann.lobby.host === id(ben), 'the new host');
  ann.send({ t: 'map', v: 'mid' }); // no longer hers to choose
  ben.send({ t: 'speed', v: 'classic' });
  await ben.until(() => ben.lobby.speed === 'classic', 'the choice of the new host');
  assert.equal(ben.lobby.map, 'three');

  ben.send({ t: 'fill', diff: 'easy' });
  ben.send({ t: 'start' });
  await ann.until(() => ann.start, 'match');
  ann.send({ t: 'claim' });
  ann.send({ t: 'chat', text: 'done' }); // handled after the claim
  await ben.until(() => JSON.stringify(ben.msgs).includes('done') || ben.events.some((e) => JSON.stringify(e).includes('done')), 'chat');
  assert.equal(s.lobby.host.name, 'Ben');

  ann.ws.close();
  ben.ws.close();
  s.close();
});
