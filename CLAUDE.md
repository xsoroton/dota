# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

LAN MOBA is a DOTA-like 5v5 browser game hosted on the LAN. Plain ES modules on Node 20 or newer, with no packages, no build step and no linter. Keep it that way: it has to start with nothing but `node`.

## Commands

```bash
node server/index.js [--port=8080] [--host=0.0.0.0]   # run the game
./play-lan.sh                                         # host for the LAN; under WSL2 this uses the Windows version of Node

node --test "test/*.test.js"                                             # all tests, a few seconds (needs Node 22 or newer)
node --test test/rules.test.js                                           # one file
node --test --test-name-pattern="Aegis revives" test/rules.test.js       # one test

node tools/simulate.js 1 --seed=1 --difficulty=hard --speed=quick        # one bot match in the terminal (about 20 s)
tools/batch.sh 192 hard [quick mid]                                      # many matches on all cores, win rates per hero; speed and map if not the default

node tools/build-models.js [name ...]                                    # after a change in tools/sculpt/: rewrites client/models.bin
node tools/build-items.js [name ...]                                     # after a change in tools/sculpt/items.js: rewrites these pictures in client/items/
node tools/build-sounds.js [effects places music/day voices/korgath ...] # after a change in tools/sound/ or client/sound/lines.js: rewrites client/sound/**/*.bank

go test ./...                                                            # the ready-to-run program that needs no Node
go run ./tools/package [windows-x64 ...]                                 # packs it for all systems, into dist/
```

- Under WSL, `npm` may be the Windows one. `npm test` then runs in the wrong folder, finds **0 tests and still looks successful**. Call `node --test` directly and check the number of tests.
- `client/icons.js`, `client/models.bin`, and in `client/sound/` all `.bank` files and `CREDITS.md` are generated (`tools/build-icons.js`, `tools/build-models.js`, `tools/build-sounds.js`), and so are the pictures in `client/items/` whose shapes are in `tools/sculpt/items.js`. Do not edit them by hand. A new icon name needs the icon collection, see the head of `tools/build-icons.js`.
- `tools/build-sounds.js` needs recordings and Python tools that are not in the repository, by default in `~/.cache/lancients-sound`. `tools/sound/README.md` tells how to get them.
- While the server runs, `http://localhost:8080/client/viewer.html` shows every 3D model with its animations, `http://localhost:8080/client/sounds.html` plays every sound, voice and piece of music, and `http://localhost:8080/client/speed.html` measures how fast the 3D picture is drawn. Read [docs/performance.md](docs/performance.md) before changing how it is drawn: *medium* has nothing to spare on a weak laptop.

## Architecture

[ARCHITECTURE.md](ARCHITECTURE.md) is the technical documentation, with diagrams: messages, the order of a step, simulation, bots, renderers, build tools, what a new hero needs, names in the code. Read the part you need before a larger change, and update it when you change how something works. What follows are the rules to keep in mind.

**The server decides everything, the browser only draws and sends orders.**

1. `server/lobby.js` handles seats and starts a `Session` (`server/session.js`), one match at a time. The session steps the world 30 times per second, turns client commands into orders, and lets a bot take over when a player drops out.
2. `server/sim/world.js` is the simulation and knows nothing about networking: `giveOrder()` in, `step()`, then read units and `world.events`. Tests and `tools/simulate.js` drive it the same way, without a server.
3. `server/view.js` compares what each team can see with what it was sent last and sends only changed fields. What is hidden by the fog of war must never leave the server; commands that name a unit are checked against vision too.
4. `client/state.js` rebuilds the match from these deltas and interpolates slightly in the past. The values from `unitState()` in `server/view.js` are matched by position with `UNIT_FIELDS` in `shared/constants.js`, so change both together.

**There are several maps** (`MAPS` in `shared/map.js`), and they differ in size, lanes, towers and waves. So nothing may assume a fixed size or three lanes:
the simulation asks `world.map`, the page `game.map`. What makes a map special belongs into its entry there, not into the rules.
[More about maps](ARCHITECTURE.md#maps).

`shared/` is pure data and rules used by both sides. The client imports it as `/shared/...` (a URL), the server with relative paths. `server/static.js` serves only `client/` and `shared/`.

**The same JavaScript also runs without Node.** The Go program in `cmd/lancients/` replaces `index.js`, `static.js` and `ws.js`, and runs everything from `lobby.js` on unchanged in a JavaScript engine. So nothing that `server/embedded.js` imports, directly or not, may use anything only Node has (a test checks it). After changes to the server also run `go test ./...`.

**The simulation is deterministic for a seed** (a test checks it). Use `world.rng()`, never `Math.random()`, and `world.time` / `world.after()` instead of the clock.

**Bots** (`server/sim/bots.js`) issue the same orders as players. A `TeamMind` chooses the goal of the team, a `BotBrain` plays one hero. When to use each ability or item is in `server/sim/botskills.js`, what players can tell them in `server/sim/commands.js`.

**Two complete renderers** show the same state and events: 3D (`view3d.js`, `magic.js`, on the WebGL2 layer in `client/gl/`) and the flat map (`renderer.js`, `fx.js`, `sprites.js`). Anything new that the server shows (`w.fx('name')`, a missile `sprite`, a zone `type`) needs a picture in both. The rules know three levels of ground (`map.levelAt`): river, land and base. Other hills and scenery in 3D are only decoration.

**Sound** comes as finished recordings in `client/sound/**/*.bank` (many MP3s in one file: one for the effects, one for the surroundings, one per piece of music and per voice). `client/sound/bank.js` loads them, `client/audio.js` decides what to play. They are made in `tools/sound/`:

- Effects (`effects.js`, `originals.js`) are layers of real recordings, the music (`music.js`) is written as notes for a sampled orchestra. Only the deep thump under heavy blows (`low` in `parts.js`) and a little hissing air (`hush`) are computed; do not add more of that, it is what made the game sound like a robot. New recordings must be free to reuse (CC0 or public domain; the choir is MIT) and be listed in `sources.json`.
- What heroes say is in `client/sound/lines.js`, how they say it, and all announcements, in `tools/sound/cast.js`. A new line has to be recorded with `tools/sound/voices.py` before its bank can be built. Voices get nothing but a little echo: lowering, doubling or distorting them makes them sound like robots.

**Keys** can be changed by the player. Texts on screen must take key names from `client/keys.js` and never contain a fixed letter.

**Phones and tablets** get their own controls, layout and popups from `client/mobile/` ([how it works](ARCHITECTURE.md#on-a-phone)). Computers never load that folder, and nothing done for phones may change anything there; a test checks the imports. Anything new in the HUD also needs a place in `client/mobile/style.css`, has to work there without hover and right-click, and must not speak of keys or the mouse.

**Languages**: every text on screen, also from data and from the server, goes through `tr` in `client/lang.js` and is translated in `client/lang/es.js` and `ru.js`, with the English text as the key. `test/lang.test.js` reports what is missing. Names from Dota and everything that is spoken stay English, and so do the texts in `shared/` and `server/`.

**Looks**: Axe, Sniper and Drow have two appearances (`shared/looks.js`), chosen in hero select, with the older figure as the default. The art of the older one goes by `<hero>_classic` (`artOf()` in `client/looks.js`), and its banks in `client/sound/` are kept by hand: `build-sounds.js` does not make them. [More about looks](ARCHITECTURE.md#looks).

### Heroes, abilities, items

Numbers and descriptions are in `shared/`, behaviour is in `server/sim/`, joined by id:

| | Data | Behaviour |
|---|---|---|
| First twelve heroes | `shared/heroes.js` | `server/sim/skills.js` |
| Last twelve heroes ("originals") | `shared/originals.js` | `server/sim/originals.js` |
| Items | `shared/items.js` | `server/sim/itemfx.js` |

Item pictures are 128x128 PNGs in `client/items/`, named by item id and listed in `PAINTED` in `client/itempic.js`: paintings, or made from the shapes in `tools/sculpt/items.js`. Every item needs one, in the same style: a single object in front of dark, glowing smoke. Items with several pictures (Power Treads, Bottle) add `_` and what `Item.look()` returns. The rim (category) and the golden frame (upgraded) come from `.ware` in `client/style.css`, not from the picture. Abilities can have pictures too: `client/abilities/`, listed in `PAINTED` in `client/abilitypic.js`. Only Drow Ranger's four have one so far; the others show their icon from `client/icons.js`.

The comments at the top of `shared/heroes.js` and `server/sim/skills.js` define the data format and the hooks (`cast`, `passive`, `toggle`, `periodic`). Client parts of the twelve originals are in `client/originals2d.js` and `client/originals3d.js`, their sounds in `tools/sound/originals.js`; the general modules merge these tables into their own.

Ids in the code differ from the names players see: `korgath` is Axe, `boltz` is Sniper, `DAWN` is the Radiant, `behemoth` is Roshan. The full list is in [ARCHITECTURE.md](ARCHITECTURE.md#names-in-the-code). To rename something, change its `name`, not its id.

A new hero needs data, its texts in `client/lang/`, behaviour, bot rules in `botskills.js`, pictures in both renderers, sounds, lines (`client/sound/lines.js`) and a voice (`tools/sound/cast.js`), and a body in `tools/sculpt/heroes/` that is listed in `tools/sculpt/index.js`. `test/client.test.js` and `test/originals.test.js` report what is missing.

### Tests

`test/helpers.js` has `arena(dawnHeroes, duskHeroes)`, a quiet world without creeps or runes and with all abilities learned, plus `run(w, seconds)`, `cast()` and `giveItem()`. Use these for tests of game rules.

### Balance

Check changes with `tools/batch.sh`. Win rates are noisy: with 480 matches the error is still about 3.5 points per hero, so do not chase smaller differences.
