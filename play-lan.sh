#!/bin/sh
# Hosts LAN MOBA for everybody on your network.
#
# On Linux and macOS this simply starts the server. Inside WSL2 the server has to run with the
# Windows version of Node, because WSL sits behind its own virtual network that other computers
# cannot reach.  Usage: ./play-lan.sh [--port=8080]
cd "$(dirname "$0")" || exit 1

if ! grep -qi microsoft /proc/version 2>/dev/null; then
  exec node server/index.js "$@"
fi

NODE=$(command -v node.exe 2>/dev/null)
[ -n "$NODE" ] || for f in "/mnt/c/Program Files/nodejs/node.exe" /mnt/c/Users/*/AppData/Local/Programs/nodejs/node.exe; do
  [ -x "$f" ] && NODE=$f && break
done
if [ -z "$NODE" ]; then
  echo "Node for Windows was not found. Install it from https://nodejs.org (or run: winget install OpenJS.NodeJS.LTS)"
  echo "and start this script again, or use the ready-to-run program, which needs no Node (see README)."
  echo "To play alone, 'node server/index.js' inside WSL is enough."
  exit 1
fi

echo "Starting with Windows Node: $NODE"
echo "If Windows asks about the firewall, allow access (tick 'Public networks' too if your network is set to public)."
exec "$NODE" "$(wslpath -w "$PWD/server/index.js")" "$@"
