// Where the game starts inside the ready-to-run program (cmd/lancients). The lobby, the match and all rules are the same
// as with index.js; only the network is on the other side: Go accepts the connections and calls the functions below.
import { mapOf } from '../shared/map.js';
import { Lobby } from './lobby.js';

const { host } = globalThis; // from cmd/lancients/game.go: send(id, text), drop(id), silence(id), log(text), urls

/** To the lobby this looks like a WsConnection from ws.js. */
class Connection {
  constructor(id) {
    this.id = id;
    this.handlers = {};
  }

  on(name, fn) { this.handlers[name] = fn; }
  send(text) { host.send(this.id, text); }
  terminate() { host.drop(this.id); }
  get silence() { return host.silence(this.id); }
}

mapOf(); // takes a moment, so better now than when the first match starts
const lobby = new Lobby({ log: host.log, urls: host.urls });
const all = new Map(); // id -> Connection

export function opened(id) {
  const c = new Connection(id);
  all.set(id, c);
  lobby.connect(c);
}

export function received(id, text) { all.get(id)?.handlers.message(text); }

export function closed(id) {
  const c = all.get(id);
  all.delete(id);
  c?.handlers.close();
}
