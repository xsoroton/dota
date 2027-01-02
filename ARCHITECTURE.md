# Architecture

How LAN MOBA is built, for everybody who wants to change it. [README.md](README.md) explains how to play and to host it.

- [The big picture](#the-big-picture) · [Folders](#folders) · [Two ways to host, one game](#two-ways-to-host-one-game)
- [From the lobby to the end of a match](#from-the-lobby-to-the-end-of-a-match) · [Messages](#messages)
- [One step of the match](#one-step-of-the-match) · [The simulation](#the-simulation) · [Fog of war](#fog-of-war) · [Bots](#bots)
- [The browser](#the-browser) · [Models, sounds and icons](#models-sounds-and-icons)
- [Maps](#maps) · [Adding heroes and items](#adding-heroes-and-items) · [Names in the code](#names-in-the-code) · [Tests and tools](#tests-and-tools)

## The big picture

One computer simulates the whole match. The browsers of the players only send orders and show what they are told.

```mermaid
flowchart TB
  subgraph browser["The browser of every player"]
    direction LR
    input["Keys and mouse"]
    state["What the server<br/>has told so far"]
    show["Picture, sound,<br/>interface"]
    state --> show
  end
  subgraph host["The computer that hosts"]
    direction LR
    files["Game files<br/>client/, shared/"]
    lobby["Lobby<br/>seats, heroes"]
    match["Match<br/>30 steps/second"]
    lobby -->|starts| match
  end
  browser -->|"orders"| host
  host -->|"what this team can see"| browser
```

The browser loads the game as ordinary files over HTTP. After that everything goes through one WebSocket.

Five rules hold everywhere:

- **The server decides everything.** Hits, gold, cooldowns and positions are only computed there.
- **Hidden things never leave the server.** A unit in the fog of war is not sent at all, and an order that names a unit is checked against the fog
  too.
- **No packages, no build step.** Everything is plain JavaScript modules and starts with nothing but `node`. Models and sounds lie finished in the
  repository; the tools that make them are only needed to change them.
- **Same seed, same match.** The simulation uses `world.rng()`, never `Math.random()`, and `world.time`, never the clock. A test checks this.
- **One copy of the numbers.** `shared/` holds all data of heroes, items and the map. The server plays by it, the browser explains it to the player.

## Folders

| Folder | Content |
|---|---|
| `shared/` | Numbers and rules both sides need: heroes, abilities, items, map. Start here to change the balance |
| `server/` | Web server, WebSocket, lobby, running match |
| `server/sim/` | The simulation and the bots. Knows nothing about networks or files |
| `cmd/lancients/` | The ready-to-run program in Go |
| `client/` | Interface, input, sound, and the match drawn in 3D or as a flat map |
| `client/mobile/` | What is different on phones and tablets: controls, layout, popups. Computers never load it |
| `client/gl/` | The small WebGL2 renderer under the 3D view |
| `client/sound/` | Finished sounds, voices and music (`.bank`), and what the heroes say (`lines.js`) |
| `client/lang/` | The interface in Spanish and Russian |
| `tools/` | Bot matches in the terminal, and everything that makes models, sounds, icons and packages |
| `test/` | Tests of the rules, the network, the bots and the client |
| `docs/` | Why things are the way they are: [3D](docs/3d-options.md), [keeping it fast](docs/performance.md), [what made 3D faster](docs/3d-speed.md), [hosting without Node](docs/run-without-node.md) |

## Two ways to host, one game

The game runs with Node or as one ready-to-run program written in Go. Only the outer layer differs. Lobby, match and rules are the same files.

```mermaid
flowchart TB
  node["Node<br/>server/index.js"]
  go["Go program<br/>cmd/lancients/"]
  subgraph same["The same JavaScript in both"]
    lobby["lobby.js<br/>waiting room"]
    session["session.js<br/>the match"]
    view["view.js<br/>who sees what"]
    sim["sim/, shared/<br/>the rules"]
    lobby --> session
    session --> view
    session --> sim
  end
  node --> same
  go -->|"embedded.js"| same
```

| | Node, in `server/` | Go, in `cmd/lancients/` |
|---|---|---|
| Start, port, addresses | `index.js` | `main.go`, `lan.go` |
| Files for the browser | `static.js`, from the disk | `static.go`, from inside the program |
| WebSocket | `ws.js` | `ws.go` |
| Runs the JavaScript | Node itself | `game.go`, with the engine Ekuma ([why this one](docs/run-without-node.md#which-javascript-engine)) |

What `server/embedded.js` imports, directly or not, must therefore not use anything that only Node has. `test/embedded.test.js` checks this.

JavaScript can only do one thing at a time. In the Go program, one goroutine owns the engine, and everybody else hands work to it:

```mermaid
flowchart TB
  reader["Reader<br/>ws.go, read"]
  timers["Timers<br/>setTimeout"]
  loop["game.run<br/>owns the<br/>JavaScript"]
  writer["Writer<br/>ws.go, write"]
  reader -->|"opened, received, closed"| loop
  timers --> loop
  loop -->|"queue, never waits"| writer
```

Every connection has a reader and a writer of its own. Sending never holds up the match: messages wait in a queue, and a browser with more than 4 MB
waiting is disconnected. Both hosts accept at most 64 KB per message and only serve files from `client/` and `shared/`.

## From the lobby to the end of a match

A server hosts one match at a time. Whoever came first is the host of the lobby. While no match is running, anybody else can take over.

```mermaid
stateDiagram-v2
  [*] --> Lobby
  Lobby --> Match : the host starts
  Match --> Paused : a player pauses
  Paused --> Match : a player goes on
  Match --> Lobby : it is over
```

A match is over when an Ancient falls, when the host ends it, or when nobody has been there for three minutes.

The server gives every browser a token, which the browser keeps. It brings a player back to the same seat and hero after a reload or a lost
connection.

| After | What happens | Where |
|---|---|---|
| 4 seconds without an answer | The browser gives up on the connection and dials again | `client/net.js` |
| 6 seconds | In the lobby, the seat of somebody who left is free again | `server/lobby.js` |
| 11 seconds without a sign of life | The server closes the connection | `server/ws.js`, `cmd/lancients/ws.go` |
| 12 seconds | A bot plays the hero of somebody who dropped out | `server/session.js` |
| 60 seconds | Somebody else may take over that hero | `server/session.js` |
| 3 minutes | A match without any visitors ends | `server/session.js` |

## Messages

All messages are JSON over one WebSocket (`/ws`). `t` tells the kind.

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  B->>S: hello (name, token, page)
  S->>B: welcome (id, token, name)
  S->>B: lobby (seats, who is online, addresses)
  B->>S: sit, hero, fill, map, speed
  S->>B: lobby, to everybody after every change
  B->>S: start (host only)
  S->>B: start (the whole match, as this player sees it)
  loop 30 times per second
    S->>B: s (only what has changed)
  end
  B->>S: o (an order, whenever the player gives one)
  B->>S: rtt (once per second)
  S->>B: rtt (answered at once, with the load of the server)
  S->>B: end (result and statistics)
  S->>B: lobby
```

**From the browser**

| `t` | Fields | Meaning |
|---|---|---|
| `hello` | `name`, `token`, `page` | The first message. `page` tells a reconnect from a second tab |
| `name` | `name` | Change the name |
| `sit` | `team`, `slot` | Take a seat. `team: -1` leaves it |
| `hero` | `id` | Pick a hero. `null` is a random one |
| `chat` | `text`, `team` | Say something. `team: 1` is only for the own team |
| `pause` | | Pause the match, or go on |
| `take` | `pid` | A spectator takes over the hero of a bot |
| `rtt` | `n` | Measures the delay |
| `o` | `k` and more | An order for the own hero, see below |
| `bot` | `team`, `slot`, `diff` | Host only: a bot for this seat. `diff: null` removes it |
| `fill`, `clear` | `diff` for `fill` | Host only: bots for all free seats, or no bots |
| `map` | `v` | Host only: one of `MAPS` in `shared/map.js`, `three` or `mid` |
| `speed` | `v` | Host only: `classic`, `quick` or `turbo` |
| `claim` | | Become the host, while no match is running |
| `start`, `abort` | | Host only: begin or end the match |
| `demo` | `hero`, `foe` | Host only: try out a hero on an enemy that stands still. Again during a demo: with these heroes from the start |

| Order `k` | Fields | Meaning |
|---|---|---|
| `move`, `amove` | `x`, `y`, `q` | Walk there, or attack on the way. `q: 1` puts the order into the queue |
| `attack` | `id`, `q` | Attack a unit. An ally is followed instead |
| `cast` | `s`, `i`, `id` or `x`, `y`, `q` | Slot `s` is an ability, with `i: 1` an item, and `'tp'` the Town Portal |
| `stop`, `hold` | | Stop, or hold the position |
| `level` | `s` | Learn the ability in this slot. 4 is for attributes |
| `buy` | `id` | Buy an item |
| `sell` | `s`, `stash` | Sell what is in this slot of the inventory or the stash |
| `swap` | `a`, `b` | Swap two slots |
| `courier`, `glyph`, `buyback` | | Send the courier, fortify the buildings, return at once for gold |
| `opt` | `o`, `v` | Switch help on or off: `attack`, `buy`, `skill`, `courier` |
| `cmd` | `c` | Tell the bots of the own team what to do: `tower`, `hero`, `defend`, `retreat`, `gather` or `follow`. `free` takes it back |
| `ping` | `x`, `y`, `id` | Point at a place, a building or a hero. For the bots this is one of the commands above, see [Bots](#commands-of-players) |
| `demo` | `a` | Only in a demo: `level`, `max`, `gold`, `near`, or switch `free` (no cooldowns) or `creeps` |

**From the server**

| `t` | Fields | Meaning |
|---|---|---|
| `welcome` | `id`, `token`, `name` | Answer to `hello` |
| `lobby` | `seats`, `online`, `host`, `map`, `speed`, `playing`, `urls` | The waiting room, and the addresses for other computers |
| `players` | `players` | Who plays which hero now |
| `chat` | `from`, `text` and more | Somebody said something. `sys: 1` comes from the server |
| `pause` | `on`, `by` | The match stands still, or goes on |
| `demo` | `free`, `creeps` | What is switched on in the demo now |
| `rtt` | `n`, `load` | Answer to `rtt`, with the milliseconds a step takes |
| `aborted` | `text` | The match has ended without a winner |
| `start` | `you`, `team`, `players`, `map`, `speed`, `paused`, `demo` if it is one, and all fields of `s` | The complete match, also after a reconnect |
| `s` | see below | One step |
| `end` | `winner`, `time`, `score`, `players` | Statistics for the last screen |

A step (`s`) holds only what has changed since the last one for this team:

| Field | Content |
|---|---|
| `T` | Time of the match in milliseconds. It starts at -20000 |
| `n` | New units: `[[id, kind, type, team, player, radius, name, …], [values]]` |
| `u` | Changed units: `[id, mask, values…]`. Every bit of the mask is one of `UNIT_FIELDS` in `shared/constants.js` |
| `r` | Ids that died or went out of sight |
| `e` | Events: things that happen and need a picture or a sound |
| `v` | The visible tiles, one bit each, as Base64. At most five times per second |
| `g` | Scoreboard, day or night, the command that the bots follow, and `spots`: which camps and rune spots the team knows to be empty, and where it has found Roshan. At most three times per second |
| `m`, `p` | Only for this player: gold, cooldowns, items and stats, and private events |

A shortened example: unit 41 has walked to `y` = 3348 (mask 2), unit 55 has 411 health left (mask 8), because hero 44 dealt 80 magic damage to it.

```json
{"t":"s","T":14367,"u":[[41,2,3348],[55,8,411]],"e":[["d",55,80,1,0,44]]}
```

Half of these messages are shorter than about 400 characters. Over a whole match a player needs about 20 kB per second.

| Events | Meaning |
|---|---|
| `a` `c` `k` | A unit begins to strike, begins to cast, has cast |
| `p` `l` `pe` | A missile that follows its target, one that flies straight, the end of a missile |
| `d` `h` `m` `x` `dn` | Damage, healing, miss, death, denied creep |
| `lv` `iu` `rune` | New level, item used, rune picked up |
| `fx` | A spell effect by name, with its own details |
| `kill` `ann` `bk` `boss` `bb` `glyph` `siege` `over` | News for everybody: kills, streaks, buildings, Roshan, buybacks, fortification, crumbling buildings, the end |
| `cmd` `say` `msg` | Only for the own team: a player tells the bots what to do or points at something, what bots answer, other news |
| `g` `buy` `sell` `dl` `err` | Only for one player: gold, bought or combined, sold, delivered, not possible |

## One step of the match

30 times per second, `session.js` calls `world.step()`. Then `view.js` works out what is new for each team, and every player gets one message. Orders of
the players arrive in between and count from the next step on.

This is what `world.step()` does, in this order:

1. Time passes: delayed effects, new waves, camps, Roshan, runes, income.
2. Bots think and give orders.
3. Dead heroes return, effects end, health and mana grow, stats are added up.
4. Everybody acts: walk, turn, strike, cast.
5. Units that overlap move apart.
6. Missiles and zones go on and hit.
7. Fog of war: what does each team see now?
8. The dead are taken away.

A server that falls behind catches up with up to six steps at once. After more than half a second, for example when a laptop slept, it lets the lost
time go.

| Every | What |
|---|---|
| Step (33 ms) | Movement, attacks, spells, missiles, messages |
| 4 steps | Runes are picked up |
| 6 steps (0.2 s) | Fog of war |
| 8 steps | `periodic` of abilities and items |
| 10 steps (0.33 s) | Scoreboard |
| 15 steps (0.5 s) | Auras |
| 30 steps (1 s) | Income, courier |
| 45 steps (1.5 s) | Shopping and learning for players who asked for it |
| 30 / 60 / 120 / 180 s | Waves of creeps / camps / power runes (water at 2:00 and 4:00) / bounty runes |

A step has 33 ms. On average it needs 0.4 ms with Node and 1.7 ms in the Go program ([measured on a PC](docs/run-without-node.md#what-it-costs)).

## The simulation

`world.js` holds everything there is and calls the other modules. It is driven the same way by the server, the tests and `tools/simulate.js`: orders
in with `giveOrder()`, then `step()`, then read `world.units` and `world.events`.

```mermaid
flowchart TB
  outside["session.js,<br/>the tests or<br/>simulate.js"] -->|"step, giveOrder"| world
  world["world.js<br/>step, all units"]
  bots["bots.js,<br/>botskills.js,<br/>commands.js<br/>the bots"]
  creeps["creeps.js<br/>lanes, towers,<br/>camps"]
  other["economy.js,<br/>vision.js<br/>gold, shop, fog"]
  orders["orders.js<br/>walk, attack,<br/>cast"]
  nav["nav.js, avoid.js<br/>finding the way"]
  skills["skills.js,<br/>originals.js,<br/>itemfx.js<br/>abilities, items"]
  combat["combat.js<br/>damage,<br/>missiles"]
  buffs["buffs.js, unit.js<br/>effects, stats"]
  world --> bots
  world --> creeps
  world --> other
  bots --> orders
  creeps --> orders
  orders --> nav
  orders --> skills
  orders --> combat
  skills --> combat
  combat --> buffs
```

**Maps.** `MAPS` in `shared/map.js` describes them: `three` is the map with three lanes, `mid` the one with a single lane. Server and browser build a map
from there (`mapOf(id)`), so only its name is sent. A `World` has its map in `world.map`, the page in `game.map`. There is no fixed size: `map.size` is the
length of a side in units, `map.side` in tiles for terrain and sight (100 units), and `map.cells` in cells for walking (50 units). One half is the other one
turned around, which makes every map fair. The ground has three levels: the river and the boss pits (0), lanes, jungle and base ramps (1), and the
bases (2). Smaller hills in the 3D view are decoration. [More about maps](#maps)

On `three` about 2,170 trees stand in groups with open ground between them (`wooded` in `shared/map.js`; in `woods`, `much` sets how many and `seed` which
ones). Without `woods`, as on `mid`, everything beside the paths is closed woods. Nobody can cut trees down, so every open place has to be reachable:
`fillPockets` closes the others, and a test checks it on every map. To change the size of a map, change its `size` and move its lanes, camps, paths, buildings
and `wards` in the same entry, and its places in `client/speed.js`. Everything else follows from them. The bases keep their size, because the pictures of
their walls and stairs are made for it (`BASE_RADIUS`).

**Demo.** `demo.js` sets up a world for trying out a hero: two heroes in the middle, the enemy without a player or bot, no creeps at first. `Session` calls its
`tick()` after every step. Only this class may skip rules such as levels and cooldowns, a normal match never has it.

**Illusions.** `illusions.js` makes the copies of the Illusion rune. On the server they are summoned units (`K.SUMMON` with `illusion: true`), so no rule
mistakes them for a hero. `View.head()` sends them as heroes, and only their own team learns that they are not real.
Nothing else that is sent may give them away: they keep showing the items the hero had when they appeared, and their blows carry their own id.
Rules that should treat them like the hero ask for `u.heroic`, those that skip summoned things for `u.summoned`.

**Camps** sleep until somebody attacks them (`provokeCamp` in `world.js`, `wakeCamp` in `creeps.js`). Heroes who walk past, or stand next to a camp that
fights somebody else, are left alone, and a hero without orders does not start a fight with a sleeping camp. Roshan still attacks whoever comes close.

**Walking.** `nav.js` finds the way around trees, cliffs and buildings (A* on the cells). `avoid.js` then plans a short detour around units that
stand in the way.

**Units.** Everything with health is a `Unit`: heroes, creeps, towers, wards. Its stats come from its base values, `mods` (abilities and items,
permanent) and `buffs` (effects with an end). All three use the same `props`, listed at the top of `unit.js`. States such as stunned or invisible
are the flags `F` in `shared/constants.js`.

**Casting.** Items work the same way as abilities. An order goes through these stages:

```mermaid
stateDiagram-v2
  [*] --> Walk : giveOrder
  Walk --> Turn : in range
  Turn --> CastPoint : faces the target
  CastPoint --> Effect : nothing came between
  Effect --> Channel : if cast() returns one
  Effect --> [*] : otherwise
  Channel --> [*] : finished or interrupted
```

A stun, a silence or a new order during the cast point stops the spell, and nothing is paid. Mana and cooldown are only taken when it goes off.

The browser hears of it twice: `c` when the cast point begins, `k` when the spell goes off (`iu` for an item). An attack works alike: `a`, then a
moment to swing (`atkPoint`), then the hit or a missile.

What is only switched on and off (`toggle`, `autocast`) goes through none of these stages and never disturbs what the hero is doing. An `autocast`
can also be switched while it cools down.

A spell or item aimed at an enemy hero can be stopped by Linken's Sphere (`spellBlocked()` in `itemfx.js`): it is paid for, and `cast` is not
called. What an ability does beside that, such as its `onCast` hooks, still happens.

**Damage** goes through `dealDamage()` in this order: invulnerable or immune, spell amplification, armour or magic resistance, damage taken,
buildings, block, shields, health, lifesteal and reflection. Then the hooks run, and the unit may die.

## Fog of war

```mermaid
flowchart TB
  world["World<br/>units, events"]
  radiant["View of the<br/>Radiant"]
  dire["View of<br/>the Dire"]
  all["View of the<br/>spectators"]
  p1["Players<br/>+ their own gold,<br/>cooldowns, items"]
  p2["Players<br/>+ their own gold,<br/>cooldowns, items"]
  p3["Spectators"]
  world -->|"visible tiles"| radiant
  world -->|"visible tiles"| dire
  world -->|"everything"| all
  radiant --> p1
  dire --> p2
  all --> p3
```

`view.js` compares each view with what was sent last, and sends the difference. That is worked out once per team, not once per player.

Trees and cliffs block sight, and nobody looks up: not from the river onto the land, and not from the land into a base. Ranged attacks at a target on
higher ground miss with a chance of `UPHILL_MISS`; attacks that never miss, towers and melee units are not affected. Bots count this when they judge a
fight, and climb between two shots. `vision.js` remembers what can be seen from a tile, because a map never changes. An
event belongs to a place and only reaches teams that see it. `ev` in `world.js` does that; `evAll`, `evTeam` and `evTo` are for news that everybody,
one team or one player gets. A place in such a private event is checked too: the gold for a creep (`g`) only says where it lay if the team can see
that spot.

The minimap marks camps and rune spots all the time, because a map is no secret. What is *in* them is: `Spots` in `view.js` remembers per team what
it has seen (`camps` and `runes` in `spots`) and forgets it when neutrals or runes appear again. `roshan` is the pit the team has seen him in, -1
until then and again after his death.

## Bots

Bots give the same orders as players. A `BotBrain` plays one hero and only fights enemy heroes its team can see. The `TeamMind` plans for the team
and knows a little more than players do: where the creeps of both sides are, and how strong all living enemies are.

```mermaid
flowchart TB
  mind["TeamMind<br/>every 0.4 s"] --> task["Team task<br/>lane, push,<br/>defend, Roshan"]
  subgraph brain["BotBrain, every 0.17 to 0.45 s"]
    see["What do I see?"] --> dodge["Get out of<br/>dangerous areas"]
    dodge --> decide{"Fight, run<br/>or work?"}
    decide --> fight["fight"]
    decide --> away["retreat,<br/>backoff,<br/>recover"]
    decide --> work["objective"]
  end
  task --> work
  fight --> order["giveOrder,<br/>as for a player"]
  away --> order
  work --> order
```

The difficulty changes how often a bot thinks, how well it aims and how brave it is (`DIFFICULTY` in `bots.js`). Only `brutal` also earns more. When
to use each ability and item is in `botskills.js`. What stays on until it is switched off again is looked after all the time, not only in a fight
(`switches()`). Spells that hit a moment later announce the place with `world.hazard()`, a circle or a line, and bots try to get out of it.
Harmful areas that stay, such as Shrapnel: a bot that is caught in one walks out and keeps to that walk whatever else it was doing (`dodge()`), and on
the way somewhere else it goes round them (`go()`).

A bot takes over when a player drops out, and hands the hero back when the player returns.

**Sticking to it.** A bot decides anew several times per second, and close decisions would flip back and forth. So whatever it is doing now has an
advantage: it is harder to start a fight than to go on with it, whoever runs keeps running until it is safe, and what was given up a moment ago is not
taken up again at once. The same holds for the team. When a building is attacked, only as many as needed go and defend it (`guards`), the others go on
with what they were doing. `test/bots.test.js` counts how often bots change their minds.

**Weighing a fight.** `power()` puts health, damage and level of a hero into one number. A bot compares both sides around it. Enemies that have just
disappeared still count, and so does a tower. Before it goes to the front of a lane, it looks how many enemies are there and waits further back for its
team if they are too many (`careful()`).

**A single lane.** On a map with one lane both teams are there together all the time (`single()` in `bots.js`). So bots stand further apart, turn a fight that
was won into an attack at once instead of finishing their plan first, and one of them at a time fetches the runes, which lie far off the lane.

### Commands of players

Players command the bots of their team with the buttons above the minimap, or by pointing at something: an enemy building or hero means attack, an own
building means defend, any other place means come here. Everything about it is in `server/sim/commands.js`:

```mermaid
flowchart TB
  button["Button or key<br/>cmd"] --> command
  point["Alt + click<br/>ping"] --> meaning["meaning()<br/>what is there, as far<br/>as the player sees it?"]
  meaning --> command["command()<br/>which building,<br/>which hero?"]
  command --> review{"review(), every 0.4 s<br/>can it be done?"}
  review -->|"go"| bots["All bots of the team<br/>that are not badly hurt"]
  review -->|"few, base"| own["Their own plans,<br/>until it can be done"]
  review -->|"say"| chat["Answer in<br/>the team chat"]
```

A command is a task like those of the `TeamMind`, only that it comes from a player and ends after some time. It holds until it is done, until the time
is up, or until the player gives another one or takes it back. Every bot still looks after itself: who is badly hurt heals first, who is outnumbered
steps back.

| State | What the bots do |
|---|---|
| `go` | What the player said |
| `few` | Too many enemies there: they wait for a better moment |
| `fort` | The tower is fortified: they stay out of its reach until that is over |
| `creeps` | Without creeps the building takes little damage: they wait for the next ones |
| `base` | The own base is about to fall: that comes first |

## The browser

`main.js` connects everything and runs once per picture.

```mermaid
flowchart TB
  net["net.js<br/>connection"] --> state["state.js<br/>what the server<br/>has told"]
  state --> view["view3d.js or<br/>renderer.js<br/>3D or flat map"]
  state --> hud["hud.js, shop.js,<br/>commands.js,<br/>minimap.js<br/>interface"]
  state -->|"events that are due"| fx["magic.js, fx.js<br/>spells, missiles"]
  state -->|"events that are due"| audio["audio.js<br/>sounds, voices,<br/>music"]
  fx --> view
  input["input.js, keys.js<br/>keys and mouse"] -->|orders| net
  lobby["lobby.js<br/>waiting room"] --> net
```

**From a click to the picture**

```mermaid
sequenceDiagram
  actor P as Player
  participant I as input.js
  participant S as Server
  participant C as state.js
  participant R as view3d.js
  P->>I: right-click
  I->>S: o, move, x, y
  Note over S: next step, up to 33 ms later
  S->>C: s, only the changes
  Note over C: waits 45 to 150 ms
  C->>R: where it is now
  R->>P: the hero walks
```

`state.js` shows the match a little late on purpose, so that movement stays smooth between two messages. The delay grows when messages come late and
shrinks again afterwards. Events wait until the picture has caught up with them.

**Two pictures.** The 3D view and the flat map show the same state and the same events. The flat map takes over where WebGL2 is missing or 3D is too
slow. So everything new that the server shows (`w.fx('name')`, the `sprite` of a missile, the `type` of a zone) needs a picture in both. A test
checks this.

| | 3D | Flat |
|---|---|---|
| Battlefield | `view3d.js` | `renderer.js` |
| Missiles and spells | `magic.js`, `originals3d.js` | `fx.js`, `originals2d.js` |
| Figures | `gl/figure.js`, `gl/stances.js`, `models.bin` | `sprites.js`, `originals2d.js` |
| Ground | `gl/land.js`, `gl/soil.js`, `gl/furnish.js`, `ramps.js` | `terrain.js`, `ramps.js` |

**Another map.** As soon as the lobby names a map, the page grows its land in the background (`chooseMap` in `main.js`, `setMap` of both renderers), and it
becomes the picture behind the lobby. Should the match start before that is finished, the loading screen comes back until then. Only one land is kept at a
time. The page remembers the last map, so that it is ready after loading the page again.

**High and low ground.** Both renderers have to show the three levels that the rules know. In 3D `heights()` in `gl/land.js` puts the river at `WATER`
(`gl/frame.js`), lanes and jungle at about 0 and the bases at `BASE_HEIGHT`; a test checks for every map that every tile lies as high as its level. `bankDist()` of a
map is the uneven bank of its river. `ramps.js` finds where a lane or path changes its level and says where walls stand: the 3D view builds
stairs, pillars, walls and stones there (`gl/furnish.js`, models in `tools/sculpt/nature.js`), the flat map paints the same (`wayUp` in `terrain.js`).
The model of the stairs fits the measures in `STAIRS` (`gl/frame.js`), so rebuild it when they change. The ground below it is drawn a little lower
(`low` in `gl/land.js`), but `land.at()` stays at the height on which figures walk.

**One 3D picture** is drawn in this order: shadows, a small map with the light of spells and the fog of war (`gl/sparks.js`), buildings and trees, the
ground, silhouettes of hidden figures, figures, water, marks and particles. Then come glow and colours (`gl/post.js`), and at last bars, names and
numbers (`gl/ink.js`). Both renderers draw these with the same code in `renderer.js`: `slab` is a rectangle, `stamp` a small picture with a name that says
everything it depends on. The 3D view keeps that picture and does not paint it again.

What keeps it fast, in short. The rules for changes are in [Keeping it fast](docs/performance.md), the measurements in [3D: where the time goes](docs/3d-speed.md).

- `gl/scatter.js` draws only the plants that are in the picture or throw a shadow into it, from near to far.
- With *medium* and *fast* (`lean` in `LEVELS`) light is calculated for every corner of plants, figures and buildings instead of every pixel, and the
  ground is a finished picture around the camera that is only added to where the camera newly looks (`gl/carpet.js`).
- While the computer stays below 56 pictures per second, *medium* and *fast* draw the scene with up to a fifth fewer dots in width and height (`gl/pace.js`,
  `steady` in `LEVELS`). What `gl/ink.js` draws keeps all of them.
- Shadows and silhouettes of figures use a coarse mesh that is made while loading (`gl/coarse.js`).

If the computer is too slow, the view draws less by itself (`LEVELS` and `adapt` in `view3d.js`).

**Keys** can be changed by the player. Texts on screen take their names from `keys.js` and never contain a fixed letter.

**Tooltips** of abilities and items show cooldowns as the player's hero has them (`cdr` and `ultCdr` at the end of `st` in `view.js`).

**Languages.** A text stands in English where it is shown, marked with `tr` from `lang.js`: `` tr`Respawn in ${n}` ``, or `tr(text)` if it comes from
data or from the server. The English text is also the key in the tables in `client/lang/`. The server speaks only English; its messages with names
in them are recognised by the list `FORMS`. What is spoken and the names from Dota stay English. Another language needs a table that `lang.js` knows.
The page is built in one language, so choosing another one loads it again. A test finds all texts and reports missing ones. It reads the source like
a text, so keep backticks and `}` out of the `${…}`.

**Sound.** `audio.js` decides what to play for which event. A `.bank` is one file with many MP3s and a list in front (`client/sound/bank.js`).
Browsers allow sound only after the first click or key.

### On a phone

Phones and tablets run the same client with some of its parts replaced. `isMobile` in `device.js` decides, once, when the page starts; only then does
`main.js` load `mobile/`. **A computer must not notice any of it,** not even one with a touch screen: nothing outside of this folder may import it, and
what the other files offer to it does nothing unless it is used. A test checks the first part. For the second, compare the pictures and orders of both
versions after a change in the shared files.

| File | What it does |
|---|---|
| `game.js` | `phone(Game)`: the `Game` of `main.js` with other parts (`parts`), other popups, and another way to draw (`hand`, `due`) |
| `screen.js` | Size of everything, full screen, a screen that stays on, "back", leaving and coming back, pictures per second |
| `fingers.js` | Several fingers at once: buttons, controls with a finger of their own, holding to read |
| `thumbs.js` | The controls: stick, attack buttons, aiming with abilities, battlefield, minimap |
| `input.js` | `Input` for a finger: aims at a place in the world instead of the cursor, and the camera stays with the hero |
| `hud.js`, `lobby.js` | `Hud` and `Lobby` with the same elements in other places, and a few of their own |
| `popups.js` | Menu and help |
| `style.css` | The layout, on top of `../style.css` |

- **Size.** Everything is in `rem`, and `sizeFor` makes that grow with the screen, so all phones show the same layout: 32.5 rem high and at least 58 wide.
- **Fingers.** Browsers make clicks out of a single finger only: while one thumb walks, the other could not press anything. So during a match
  `fingers.js` handles every touch itself and calls `click()` when a finger is lifted from a button. Text fields and the lobby are left to the browser.
- **Walking.** The stick sends `move` to a place just ahead of the hero, about seven times a second, and `stop` when it is let go, but only if the last
  order was a step. After a spell or a blow it is silent until that has gone off (`wait`), otherwise the next step would break it off. Only a new push
  of the stick ends a spell that has to be held.
- **Attacking.** `attackTarget` and `creepTarget` choose the target. While the button is held and the stick is pushed, the hero walks until the order for
  the next blow has to leave (`resting`).
- **Aiming.** A finger on an ability sets `input.aimAt`, which takes the part of the cursor: `tapAim` chooses it, or `dragAim` once the finger moves away.
  Whatever is pressed while a spell is on its way comes after it: another spell is queued, a blow waits.
- **Pictures per second.** `Screen.due` leaves pictures out on fast screens, so that the phone does not get hot: 60 in a match, 30 in the lobby and to
  save battery. `renderer.rate` tells the 3D view what to expect, or it would take that for a slow phone and draw less.
- **Lost graphics.** Phones take the graphics away from a page in the background. `lostView` then builds the 3D view again on a new canvas, while a computer
  goes on with the flat map.
- **Words.** Texts about keys and mouse do not fit a phone. `keyless` makes `keyFor` return nothing, and `explain` in `game.js` replaces the rest.
- Most tests of the thumbs need no browser: `test/mobile.test.js` plays with the real server and the real `GameState`.

## Models, sounds and icons

These files are made by tools. Do not edit them by hand.

```mermaid
flowchart LR
  sculpt["tools/sculpt/<br/>shapes, joints"] -->|"build-models.js"| models["client/models.bin"]
  sculpt -->|"build-items.js"| pictures["client/items/<br/>most pictures of items"]
  recipes["tools/sound/<br/>recipes, notes"] -->|"build-sounds.js"| banks["client/sound/<br/>.bank files"]
  rec["Recordings, voices<br/>(not in git)"] -->|"build-sounds.js"| banks
  collection["game-icons.net<br/>(not in git)"] -->|"build-icons.js"| icons["client/icons.js"]
  models --> package["tools/package/<br/>six zip files"]
  pictures --> package
  banks --> package
  icons --> package
  code["The rest of<br/>client/, server/,<br/>shared/"] --> package
```

| Command | When |
|---|---|
| `node tools/build-models.js [name …]` | After a change in `tools/sculpt/`. All models take about 15 seconds on 16 cores |
| `node tools/build-items.js [name …]` | After a change in `tools/sculpt/items.js`. All pictures take about 20 seconds on 16 cores |
| `node tools/build-sounds.js [effects places music/day voices/korgath …]` | After a change in `tools/sound/` or `client/sound/lines.js`. Needs recordings and a speech model: [how to](tools/sound/README.md) |
| `node tools/build-icons.js <icons.json>` | After using a new icon name. The head of the file tells where to get the collection |
| `go run ./tools/package [windows-x64 …]` | For the ready-to-run program, into `dist/`. [How to publish a new version](docs/run-without-node.md#what-changes-for-work-on-the-game) |

While the server runs, <http://localhost:8080/client/viewer.html> shows every model with its movements,
<http://localhost:8080/client/sounds.html> plays every sound, voice and piece of music, and <http://localhost:8080/client/speed.html> measures how fast
this computer draws in 3D, with `?map=mid` on the other map.

The pictures of the other items are paintings that have no source here. A painting can also replace a picture made by the tool: put it into
`client/items/` under the same name and remove the shape from `tools/sculpt/items.js`.

Sounds are layers of real recordings, and voices only get a little echo. Computed sounds and changed voices made the game sound like a robot, so do
not go back to them.

## Maps

A map is an entry in `MAPS` in `shared/map.js`. The comment above it explains every field. Only the half of the Radiant is written down, the other one
follows from it. What all maps share: two bases with the same shape in two corners, and a river from corner to corner between them. Everything else follows
from the entry: walking and sight, both pictures, the minimap, the small picture in the lobby, and what bots know.

| What | Where |
|---|---|
| Shape, buildings, camps, runes, and how towers and waves differ from the other maps | `MAPS` in `shared/map.js`. `size` has to be a multiple of 1000, because the flat map is painted in squares of this size |
| What is special about it, for the lobby | `ABOUT` in `client/lobby.js` |
| Texts in the other languages | `client/lang/` |
| Where `speed.html` measures | `PLACES` in `client/speed.js` |
| From when buildings crumble, and how long a match takes | `SPEEDS` in `shared/constants.js`, measured with `tools/batch.sh 192 normal quick <map>` |

Lanes are called `top`, `mid` and `bot` everywhere, also in the recorded announcements, so a map can only have some of these. `test/map.test.js` checks for
every map that it is the same for both sides, that heroes get to everything, that creeps have room in the lanes, and that nothing from this table is missing.

`mid` is made for ten heroes in one lane. It has a wide field at the river and is narrow at the towers. Trails through the woods lead from the side gates of
the bases to the river, with ways to the lane behind both outer towers, so that one can attack from behind. Beyond the homes of Roshan rocks close
the river (`wade`), and behind them nobody can walk (`T.DEEP`).

What came out of many bot matches on `mid`, for the next change of its numbers:

- Towers have to hold more and hit harder, because five heroes attack them together. But the last two stand side by side next to the fountain: with the
  same bonus as the others, every fourth match got stuck there. So theirs is smaller, and buildings crumble from minute 30 instead of 40.
- Between the towers of a side there has to be ground that none of them reaches, or nobody can attack from the trails.
- Creeps need not be worth more, although ten heroes share one lane: there are twice as many kills, and levels and gold keep up with the other map.
- Whoever is richer after ten minutes wins about two of three matches, on `three` a little more than every second. That is normal with one lane, because
  there is no other one to recover in.

## Adding heroes and items

Numbers and texts are in `shared/`, behaviour is in `server/sim/`. The id joins them.

| | Data | Behaviour |
|---|---|---|
| First twelve heroes | `shared/heroes.js` | `server/sim/skills.js` |
| Last twelve heroes ("originals") | `shared/originals.js` | `server/sim/originals.js` |
| Items | `shared/items.js` | `server/sim/itemfx.js` |

The comments at the top of `shared/heroes.js` and `server/sim/skills.js` define the format. An ability can have `cast`, `passive`, `toggle` and
`periodic`. What `passive` returns, and every buff, can also carry the hooks `onAttack`, `onAttacked`, `onHit`, `onDamage`, `onCast`, `onKill` and
`onHeroKill`. Small helpers are in `skillkit.js`.

A new hero needs all of this. The tests say what is still missing.

| What | Where |
|---|---|
| Data, texts, order in which bots learn and buy | `shared/originals.js` |
| Icons of the abilities | 128×128 PNGs in `client/abilities/` listed in `client/abilitypic.js`. The fallback icons use names from [game-icons.net](https://game-icons.net) in the data, then `tools/build-icons.js` |
| What the abilities do | `server/sim/originals.js` |
| When bots use them, and which lane they take | `server/sim/botskills.js`, `server/sim/bots.js` |
| Body | `tools/sculpt/heroes/<id>.js`, listed in `tools/sculpt/index.js`, then `node tools/build-models.js <id>` |
| How the hero stands, strikes and casts | `client/gl/stances.js`. The body names its stance, `GESTURE` has the abilities. Who is not built like a human needs a rig in `client/gl/figure.js`, such as `serpent` or `drake`. A rider stays a human: the body sets `mount`, the bones of the animal under her begin with `m`, and `prowl()` moves them (Luna). A model has at most `MAX_BONES` bones (`client/gl/rig.js`). What one does while standing around can be a `fidget` of the stance (`FIDGETS` in `figure.js`). A stance with `sit` sits down after a moment of doing nothing (Riki cracking seeds) |
| Spells and missiles in 3D | `client/originals3d.js` |
| Figure, weapon, spells and missiles on the flat map | `look` in the data, `client/originals2d.js` |
| Colour of the magic, sounds of weapon and missile | `client/magic.js` (`HERO_COLOR`), `client/audio.js` (`HERO`, `IMPACT`) |
| Sounds of the abilities | `tools/sound/originals.js`, then `node tools/build-sounds.js effects` |
| What the hero says, and in which voice | `client/sound/lines.js`, `tools/sound/cast.js` |
| Texts in the other languages | `client/lang/` |

Some things have been solved before:

- Charges instead of a cooldown: `charges` and `restore` in *Shrapnel*.
- A wave that gets wider on its way: `widen` in *Dual Breath*. Its pictures are in `ORIGINAL_LINES` and `ORIGINAL_LINES3`.
- A channel that takes orders without ending: `onOrder` in *Death Ward*.
- A hero with two heads: `mouths` in the body of Jakiro says where missiles and breath come from, and `heads` in `tools/sound/cast.js` gives them
  two voices.

A new item needs its data, its text in `client/lang/` and a picture of 128 x 128 points in `client/items/`, listed in `PAINTED` in
`client/itempic.js`: a painting, or a shape in `tools/sculpt/items.js` from which `tools/build-items.js` makes one. If it can be used, it also needs
behaviour in `itemfx.js` and a rule for bots (`ITEM_AI` in `botskills.js`). It gets the general sound of items, unless `tools/sound/effects.js` has one
of its own (`item:<id>`). Its category decides the colour of the rim, and `from` gives it the golden frame of an upgraded item.

After a change of numbers, let bots play: `tools/batch.sh 192 hard` prints how often each hero wins. With 480 matches the result is still off by
about 3.5 points per hero, so do not chase smaller differences.

### Looks

A hero can have more than one appearance (Axe, Sniper, Drow Ranger). It is a matter of picture and sound only: the simulation, the bots and the rules
know nothing about it. `shared/looks.js` names them, and a look is its number in that list. 0 is the default, the figure the hero had first.

- The lobby keeps `look` on the seat (`hero` with `look`, or `look` with `v`), and the start of a match sends it with the players. Bots and
  heroes picked at random wear 0. A demo takes `look` and `foeLook`.
- The page keeps one table, hero to look (`client/looks.js`), as a hero is only once in a match. `artOf(id)` gives the name the art goes by:
  the id for the later figure, `<id>_classic` for the first one. Models, stances, gestures (`GESTURE_OF`), colours, voices and portraits use that name.
- What else differs is in `client/looks.js` too: `heroOf` (the figure on the flat map, title, description) and `abilityOf` (name, icon, text).
  Effects that differ are the `FIRST` tables in `client/fx.js` and `client/magic.js`.
- The sounds and voices of the first figures were recorded before the later ones replaced them. They are kept as they are, in `classic.bank`,
  `voices/<id>_classic.bank` and `classic-lines.js`. `tools/build-sounds.js` does not make them.

A new look needs a name in `shared/looks.js` and `client/lang/`, and art under a name of its own. With more than two looks, `artOf` has to learn
more than the `_classic` name.

If the fields of a unit change, change `unitState()` in `server/view.js` and `UNIT_FIELDS` in `shared/constants.js` together. They are matched by
position.

## Names in the code

Ids in the code differ from what players see. To rename something, change its `name`, not its id.

| In the code | Players see | In the code | Players see |
|---|---|---|---|
| `korgath` | Axe | `thalia` | Omniknight |
| `morg` | Pudge | `kettle` | Techies |
| `aldric` | Sven | `mycel` | Necrophos |
| `terrok` | Earthshaker | `hulda` | Ogre Magi |
| `ryuken` | Juggernaut | `straw` | Zeus |
| `boltz` | Sniper | `tallow` | Wraith King |
| `vesper` | Phantom Assassin | `barnacle` | Tidehunter |
| `sylara` | Drow Ranger | `zilk` | Riki |
| `elsyn` | Crystal Maiden | `bryony` | Viper |
| `ignia` | Lina | `grimbrok` | Ursa |
| `maleth` | Lion | `hopscotch` | Luna |

`witch_doctor` and `jakiro` are called what they are.

`DAWN` is the Radiant, `DUSK` the Dire (`shared/constants.js`), `behemoth` is Roshan (`server/sim/creeps.js`).

## Tests and tools

```bash
node --test "test/*.test.js"                                          # all tests, a few seconds
node --test --test-name-pattern="Aegis revives" test/rules.test.js    # one test
go test ./...                                                         # the ready-to-run program
node tools/simulate.js 1 --seed=1 --difficulty=hard --speed=quick     # one bot match in the terminal
tools/batch.sh 192 hard                                               # many on all cores, how often each hero wins
tools/batch.sh 192 hard quick mid                                     # the same on the map with a single lane
```

| Tests | What they check |
|---|---|
| `rules` | Walking, orders, gold, buildings, fog, runes, bots, same seed gives the same match |
| `runes` | The runes and illusions, and where bots put wards |
| `demo` | Trying out a hero |
| `version` | The lobby and the ready-to-run program show the same version number |
| `map` | Every map is fair and everything on it can be reached; what is special about the one with a single lane |
| `abilities`, `originals`, `items` | Every ability and item, all hero builds |
| `network` | Files, WebSocket, lobby, a match over the network, reconnecting, dropping out |
| `client` | Models, movements, sounds; a picture and a sound for everything the server shows |
| `controls` | Keys, mouse buttons and the wheel |
| `mobile` | Who gets the version for phones, and that computers load nothing of it; fingers, stick and buttons; every ability and item with one tap |
| `lang` | Every text of the interface is there in every language |
| `embedded`, `cmd/lancients` | The ready-to-run program. The Go tests also compare whole fights with Node, message by message |

`test/helpers.js` has `arena()`, a quiet world without creeps or runes and with all abilities learned, and `run()`, `cast()` and `giveItem()` for
tests of the rules.
