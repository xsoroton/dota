#!/usr/bin/env node
// LAN MOBA server.  node server/index.js [--port=8080] [--host=0.0.0.0]
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { DEFAULT_PORT } from '../shared/constants.js';
import { mapOf } from '../shared/map.js';
import { Lobby } from './lobby.js';
import { serveStatic } from './static.js';
import { attachWebSocket } from './ws.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const port = Number(args.port ?? process.env.PORT ?? DEFAULT_PORT);
const host = args.host ?? '0.0.0.0';

const isWsl = () => {
  try {
    return process.platform === 'linux' && /microsoft/i.test(readFileSync('/proc/version', 'utf8'));
  } catch {
    return false;
  }
};

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push({ name, address: a.address });
  }
  // addresses of virtual machines and containers go last (192.168.56.x is VirtualBox's own network)
  const virtual = (a) => /vEthernet|docker|virtual|vmware|vbox|wsl|br-/i.test(a.name) || a.address.startsWith('192.168.56.');
  return out.sort((a, b) => virtual(a) - virtual(b));
}

const lan = host === '0.0.0.0' && !isWsl() ? lanAddresses() : [];
mapOf(); // takes a moment, so better now than when the first match starts
const lobby = new Lobby({
  log: (s) => console.log(`[${new Date().toLocaleTimeString('en-GB')}] ${s}`),
  urls: lan.map((a) => `http://${a.address}:${port}`),
});
const server = createServer(serveStatic);
attachWebSocket(server, '/ws', (conn) => lobby.connect(conn));

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${port} is already in use. Try: node server/index.js --port=${port + 1}`);
  else console.error(e.message);
  process.exit(1);
});

server.listen(port, host, () => {
  console.log('\n  LAN MOBA is running\n');
  console.log(`    On this computer:   http://localhost:${port}`);
  if (isWsl()) {
    console.log('\n    You are inside WSL2, so other computers cannot reach this server directly.');
    console.log('    For LAN play stop it and run ./play-lan.sh instead (see README).\n');
  } else {
    for (const a of lan) console.log(`    On your network:    http://${a.address}:${port}   (${a.name})`);
    console.log(lan.length ? '\n    Friends on the same network open one of the addresses above in a browser.\n' : '\n    No network address is open, so only this computer can join.\n');
  }
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
