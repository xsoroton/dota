<p align="center">
  <img src="docs/banner.jpg" width="100%" alt="Free to play: 5v5 battles in your browser. Five heroes of the Radiant and five of the Dire clash at the river.">
</p>

<h1 align="center">Free-to-play MOBA in the style of Dota</h1>

<p align="center">
  24 heroes, two maps, one goal: destroy the enemy Ancient.<br>
  Play in your browser, alone against bots or with friends on your network.<br>
  On a computer, and now <a href="#on-a-phone">on phones and tablets</a> too.<br>
  <b>No account, no ads, nothing to buy.</b>
</p>

<p align="center">
  <a href="#download-and-play"><img src="docs/download.png" width="380" alt="Download and play, for Windows, macOS and Linux"></a>
</p>

<p align="center">
  <a href="#heroes">Heroes</a> ·
  <a href="#play-over-lan">Play over LAN</a> ·
  <a href="#how-to-play">How to play</a> ·
  <a href="#on-a-phone">On a phone</a> ·
  <a href="#if-something-does-not-work">Help</a> ·
  <a href="#for-developers">For developers</a>
</p>

The game is called **LAN MOBA**. One computer hosts the match, everybody else joins with a browser. Bots fill the empty seats, so it works for one
player as well as for ten.

![A team fight at the river](docs/fight.jpg)

## What is in the game

- **24 heroes** with four abilities each, up to level 25
- **100 items** from Dota, 50 of them built from others, with a suggested plan for every hero
- **Two [maps](#maps):** one with three lanes and a jungle on both sides of the river, and *Mid only*, where all ten heroes meet in a single lane. Both have
  towers and barracks, neutral camps, runes and Roshan
- **3D in the browser:** two forests that look and sound different, sun and moon with shadows, and spells that light up their surroundings
- **High ground:** from the river nobody sees up onto the land, and from the land nobody sees into a base. Ranged attacks uphill miss 25% of the time
- **Fog of war,** wards, invisibility and detection. The server never sends you what your team cannot see
- **Everything that belongs to a match:** day and night, couriers, town portals, denying, buyback, super and mega creeps
- **Bots in four levels,** from *Easy* to *Brutal*. They last-hit, deny, fight, push, defend, hunt Roshan, shop and place wards. Those of your team
  [listen to you](#lead-your-bots). Only *Brutal* gets a bonus: 30% more gold and experience
- **Also on phones and tablets,** in the browser and with controls for two thumbs. Whoever hosts needs a computer
- **Music that follows the match,** over 240 sounds made from real recordings, and 25 voices with almost 500 lines

**Not in it:** draft modes and bans, talents, neutral items, replays and saved statistics. One program hosts one match at a time.

## Heroes

Names and abilities come from Dota. Every figure is modelled in code for this game, and moves, fights and talks in its own way.

Axe, Sniper and Drow Ranger have two appearances each. Pick the hero, then choose one under **Appearance** before the match. It changes the picture and the voice, never the rules.

![All 24 heroes, sorted by strength, agility and intelligence](docs/heroes.jpg)

<details>
<summary><b>All 24 heroes and what they can do</b></summary>

*Easy*, *medium* and *hard* say how much practice a hero needs. In the lobby they are one, two or three dots.

| Strength | How they fight | Abilities |
|---|---|---|
| **Axe**<br>melee,&nbsp;easy | Jumps into the enemy team, forces everyone to hit him and spins them to death. | Berserker's Call, Battle Hunger, Counter Helix, Culling Blade |
| **Pudge**<br>melee,&nbsp;medium | Drags unlucky heroes out of position with his hook and eats them alive. | Meat Hook, Rot, Flesh Heap, Dismember |
| **Sven**<br>melee,&nbsp;easy | A straightforward knight: stun the target, activate the ultimate, cleave everyone. | Storm Hammer, Great Cleave, Warcry, God's Strength |
| **Earthshaker**<br>melee,&nbsp;hard | Blocks escape routes with a wall of earth and punishes grouped enemies with Echo Slam. | Fissure, Enchant Totem, Aftershock, Echo Slam |
| **Omniknight**<br>melee,&nbsp;easy | Heals, shields and, at the right moment, makes the whole team immune to attacks. | Purification, Repel, Degen Aura, Guardian Angel |
| **Ogre Magi**<br>melee,&nbsp;easy | Stuns, burns and speeds up friends. With a little luck every spell goes off again and again. | Fireblast, Ignite, Bloodlust, Multicast |
| **Wraith King**<br>melee,&nbsp;easy | Stuns, strikes hard and gets up again after dying. | Wraithfire Blast, Vampiric Aura, Mortal Strike, Reincarnation |
| **Tidehunter**<br>melee,&nbsp;medium | Hard to hurt and hard to hold. Ravage stops a whole team at once. | Gush, Kraken Shell, Anchor Smash, Ravage |

| Agility | How they fight | Abilities |
|---|---|---|
| **Juggernaut**<br>melee,&nbsp;easy | Spins through fights untouchable by magic, then cuts everyone down with Omnislash. | Blade Fury, Healing Ward, Blade Dance, Omnislash |
| **Sniper**<br>ranged,&nbsp;easy | Rains shrapnel on whole lanes, outranges everyone and picks off fleeing enemies from a screen away. | Shrapnel, Headshot, Take Aim, Assassinate |
| **Phantom Assassin**<br>melee,&nbsp;easy | Blinks onto a victim and hopes for a gigantic critical strike. | Stifling Dagger, Phantom Strike, Blur, Coup de Grace |
| **Drow Ranger**<br>ranged,&nbsp;easy | Slows enemies with frost bullets and silences spellcasters. Keep enemies at a distance. | Frost Bullets, Gust, Multishot, Marksmanship |
| **Riki**<br>melee,&nbsp;medium | Invisible until he strikes, usually from behind. Casters are helpless in his smoke. | Smoke Screen, Blink Strike, Backstab, Cloak and Dagger |
| **Viper**<br>ranged,&nbsp;easy | Poison in every attack and on the ground. Hitting back only makes it worse. | Poison Attack, Nethertoxin, Corrosive Skin, Viper Strike |
| **Ursa**<br>melee,&nbsp;easy | Every blow on the same target hurts more than the last. Few survive the sixth. | Earthshock, Overpower, Fury Swipes, Enrage |
| **Luna**<br>ranged,&nbsp;easy | Glaives bounce through whole waves, moonlight does the rest. | Lucent Beam, Moon Glaives, Lunar Blessing, Eclipse |

| Intelligence | How they fight | Abilities |
|---|---|---|
| **Crystal Maiden**<br>ranged,&nbsp;easy | Freezes enemies in place, keeps the team's mana flowing and brings the blizzard. | Crystal Nova, Frostbite, Arcane Aura, Freezing Field |
| **Lina**<br>ranged,&nbsp;medium | Glass cannon. Stun with the pillar, follow with the wave, finish with the bolt. | Dragon Slave, Light Strike Array, Fiery Soul, Laguna Blade |
| **Lion**<br>ranged,&nbsp;medium | Two disables and a finger that deletes people. Everyone hates playing against him. | Earth Spike, Hex, Mana Drain, Finger of Death |
| **Techies**<br>ranged,&nbsp;hard | Covers the map with hidden mines. One careless step is all it takes. | Proximity Mines, Sticky Bomb, Blast Off!, Remote Mines |
| **Necrophos**<br>ranged,&nbsp;medium | Heals friends and hurts enemies with the same spell, then reaps whoever is wounded. | Death Pulse, Ghost Shroud, Heartstopper Aura, Reaper's Scythe |
| **Zeus**<br>ranged,&nbsp;easy | Lightning for one, lightning for many, and a last bolt for every enemy on the map. | Arc Lightning, Lightning Bolt, Static Field, Thundergod's Wrath |
| **Witch Doctor**<br>ranged,&nbsp;medium | Heals his friends, curses his enemies and holds them down while his ward does the rest. | Paralyzing Cask, Voodoo Restoration, Maledict, Death Ward |
| **Jakiro**<br>ranged,&nbsp;medium | Two heads, two tempers. One lays down ice to catch the enemy, the other one sets it all on fire. | Dual Breath, Ice Path, Liquid Fire, Macropyre |

</details>

## Download and play

The whole game is one ready-to-run program. There is nothing to install, and once you have it, you need no internet.

| Your computer | Download (46 MB) | How to start it |
|---|---|---|
| Windows 10 or 11 | [LanMOBA-v0.7.0-windows-x64.zip](https://github.com/xsoroton/dota/releases/download/v0.7.0/LanMOBA-v0.7.0-windows-x64.zip) | Double-click `LanMOBA.exe` |
| Windows on ARM | [LanMOBA-v0.7.0-windows-arm64.zip](https://github.com/xsoroton/dota/releases/download/v0.7.0/LanMOBA-v0.7.0-windows-arm64.zip) | Double-click `LanMOBA.exe` |
| Mac with an M chip | [LanMOBA-v0.7.0-macos-apple-silicon.zip](https://github.com/xsoroton/dota/releases/download/v0.7.0/LanMOBA-v0.7.0-macos-apple-silicon.zip) | Double-click `LanMOBA` |
| Mac with an Intel chip | [LanMOBA-v0.7.0-macos-intel.zip](https://github.com/xsoroton/dota/releases/download/v0.7.0/LanMOBA-v0.7.0-macos-intel.zip) | Double-click `LanMOBA` |
| Linux, any distribution | [LanMOBA-v0.7.0-linux-x64.zip](https://github.com/xsoroton/dota/releases/download/v0.7.0/LanMOBA-v0.7.0-linux-x64.zip) | Run `./lanmoba` in a terminal |
| Linux on ARM, such as a Raspberry Pi 5 | [LanMOBA-v0.7.0-linux-arm64.zip](https://github.com/xsoroton/dota/releases/download/v0.7.0/LanMOBA-v0.7.0-linux-arm64.zip) | Run `./lanmoba` in a terminal |

1. Download the file for your computer, unpack it and start the program.
2. The first time, Windows and macOS ask whether you trust it, because the program is not signed. On Windows, click *More info* and then
   *Run anyway*. On a Mac, open *System Settings > Privacy & Security* and click *Open Anyway*.
3. The game opens in your browser. If it does not, open <http://localhost:8080> yourself. Pick a hero and press **Play against bots**.

**New to this kind of game?** Tick *Buy items for me* and *Learn abilities for me* in the lobby, choose *Easy* bots, and start with a simple hero such as
Sven.

**Trying out a hero:** pick one and press **Demo** next to the title *Choose your hero*. You stand in front of an enemy that does not fight back and can give
yourself levels, gold and spells without cooldowns.

**Your language:** the interface comes in English, Spanish and Russian, and starts in the language of your browser. You can choose another one at the top
of the lobby and in the menu (<kbd>Esc</kbd>). Voices and the names from Dota are always English.

**What you need:** a mouse, a keyboard and a browser from mid-2023 or later. A Mac that hosts needs macOS 13 or newer. To join a match, a
[phone or tablet](#on-a-phone) is enough.

So far the program has been tried on Windows 11 and Linux with Intel processors. The files for Mac and ARM are made the same way, but nobody has
started them on a real device yet. If you do, please [open an issue](https://github.com/xsoroton/dota/issues) and tell how it went.

## Play over LAN

Only the computer that hosts needs the program. Everybody else on the same network just opens a web page.

1. Start the program. The first time, Windows asks whether LAN MOBA may be reached from the network: **allow it.** If your network is marked as
   "public" in Windows, allow public networks too.
2. The window and the lobby show the address for your friends, for example `http://192.168.1.20:8080`. They open it in a browser.
3. Everybody takes a seat and picks a hero. The first person in the lobby is the host, who fills the free seats with bots and starts the match. Anybody else can press **Take over as host**, for example when the host is away.

![The lobby with five players and five bots](docs/lobby.jpg)

People who join late can watch, or take over a bot. If your connection drops, just wait or reload the page: a bot plays your hero until you are back.

The game has no passwords and no encryption. Use it in networks you trust, and do not open the port to the internet.

## How to play

Each team has a base with an Ancient in it. Destroy the Ancient of the other team, and you win.

- **Creeps** march down the lanes every 30 seconds. Let yours go first, because towers shoot whoever comes close.
- **Gold** trickles in by itself. More comes from the last hit on a creep, from kills and from fallen towers. What a creep was worth rises where it
  fell. Spend the gold in the shop.
- **Experience** comes from being near when an enemy dies. Every level lets you learn or improve an ability.
- **Badly hurt?** Press <kbd>T</kbd> twice to teleport home, where the fountain heals you.
- **Towers** can only be destroyed from the outside in. Behind the last one of a lane stand the barracks. When they fall, your creeps in that lane
  become stronger.
- **High ground** helps you. Do not shoot up from the river or at a base from below: a quarter of ranged attacks miss, and you cannot see who is there.
- **Fortify** your buildings with <kbd>G</kbd> or the button next to your gold when a tower is about to fall. For 6 seconds nothing can hurt them, and
  your towers shoot at all enemies in their reach at once. If you lose a tower all the same, you can fortify again right away.
- **Roshan** waits in a pit at the river. Whoever kills him gets a second life, valid for five minutes.

### Lead your bots

Bots play by themselves, but they listen to you. Point at something with <kbd>Alt</kbd> + click, on the battlefield or on the minimap:

| You point at | What the bots do |
|---|---|
| An enemy tower or another building | Attack it together |
| An enemy hero | Go after him |
| A building of yours | Defend it |
| Any other place | Come there and wait |

The six buttons above the minimap do the same without pointing: *Attack tower*, *Attack hero*, *Defend*, *Retreat*, *Gather* and *Follow me*. Bots that
follow you also attack the tower, the monster or Roshan that you attack. Click the lit button again, and they do as they think best.

Your bots answer in the chat, and they stay careful. Whoever is badly hurt heals first. If too many enemies are waiting, or if the tower is fortified,
they keep away and tell you when it is possible.

![Four bots attack the tower that the player told them to attack](docs/bots.jpg)

### The minimap

Besides heroes, creeps and buildings, the map in the corner shows where there is something to get:

| Mark | What is there |
|---|---|
| Dot: green, yellow, orange, pink | A neutral camp: small, medium, large, ancient |
| Small dot: pale yellow, blue | Where bounty runes and other runes appear. A rune your team sees is drawn on it |
| Purple dot | Roshan, once somebody of your team has found him. The mark stays until he is killed |

A **faded** mark is empty, as far as your team knows: you saw a cleared camp or a rune that was gone. It lights up again when new neutrals or runes
appear. What happens where you cannot see does not change the map.

### Items

The colour around an item tells what it is good for, the same as the headings in the shop. **Upgraded** items, which are made of other ones, have a
golden frame. As soon as you own the parts, for example Sange and Yasha, the game offers to combine them next to your inventory. That works anywhere
on the map.

**Linken's Sphere** blocks a spell or item that an enemy aims at you, once every 14 seconds. Use it on an ally to hand them that protection.

### Keys

| Action | Standard | *DOTA keys* |
|---|---|---|
| Move the camera | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or arrow keys | Arrow keys |
| Abilities | <kbd>Q</kbd> <kbd>E</kbd> <kbd>F</kbd> <kbd>R</kbd> | <kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> <kbd>R</kbd> |
| Walk there and attack everything on the way | <kbd>X</kbd>, then click | <kbd>A</kbd>, then click |
| Stop | <kbd>Z</kbd> | <kbd>S</kbd> |

You can switch to *DOTA keys* in the menu (<kbd>Esc</kbd>). Everything else is the same in both:

| Key | What it does |
|---|---|
| Right-click | Move, or attack an enemy |
| Ability key, then click | Cast it at the target. Some abilities need no click. Press the key twice to cast on yourself |
| <kbd>Shift</kbd> + ability key | Learn or improve the ability (or click the **+**) |
| <kbd>O</kbd> | Improve your attributes instead of an ability |
| <kbd>1</kbd> to <kbd>6</kbd> | Use an item |
| <kbd>T</kbd> | Town Portal: teleport to an allied building. Press twice to go home |
| <kbd>B</kbd> | Shop. Right-click an item to buy it |
| <kbd>C</kbd> | Send the courier with the items from your stash. Usually it goes by itself |
| <kbd>G</kbd> | Fortify all buildings for 6 seconds. Your towers then shoot at everybody in reach |
| <kbd>V</kbd>, then <kbd>1</kbd> to <kbd>6</kbd> | Tell the bots what to do, in the order of the buttons above the minimap |
| <kbd>H</kbd> | Hold position |
| <kbd>Space</kbd> / <kbd>Y</kbd> | Back to your hero / let the camera follow your hero all the time |
| Mouse wheel | Zoom. Press it and drag to pull the map |
| <kbd>Shift</kbd> + click | Queue an order |
| <kbd>Alt</kbd> + click | Point at something, and your bots attack it, defend it or come there |
| <kbd>Tab</kbd> / <kbd>Enter</kbd> | Scoreboard / team chat (<kbd>Shift</kbd> + <kbd>Enter</kbd>: everyone) |
| <kbd>P</kbd> / <kbd>Esc</kbd> | Pause / menu |

The edges of the screen and the minimap move the camera, too. The menu has a slider for its speed.

**Your own keys:** click *Change keys and mouse buttons* in the menu, or *Show controls* in the lobby. Every action can have two keys. The middle mouse
button (`M3`), the side buttons (`M4`, `M5`) and the wheel (`Wh↑`, `Wh↓`) count as keys, too. For example, put an ability on a side button and switch on
*Quick cast*, then one press fires it at the cursor. The left and right mouse button, <kbd>Shift</kbd>, <kbd>Alt</kbd>, <kbd>Ctrl</kbd> and
<kbd>Esc</kbd> cannot be changed.

### On a phone

Open the address of the host in the browser of the phone, and hold it sideways. The game notices that it is on a phone or tablet and brings its own
controls and layout. They give the same orders as mouse and keys, so everybody can play in the same match. On a computer nothing of this appears.

![A match on a phone: the stick on the left, attack, abilities and items on the right](docs/phone.jpg)

| What you want | What you do |
|---|---|
| Walk | Put your left thumb down on the left and push. Or tap twice on the ground or the map, and your hero finds the way there |
| Attack | The large button takes enemy heroes first, then whatever is closest. Hold it to go on: between two blows your hero walks where you push. Or tap an enemy |
| Last hits | The hatchet takes the creep that dies from this blow, also one of your own to deny it |
| Cast, use an item | Tap it, and it aims by itself. Pull it to aim yourself, and let go on the red cross to change your mind |
| Learn an ability | Tap the golden **+** |
| Teleport | Tap the scroll, then the map. Tap the scroll twice to go home |
| Buy and sell | Tap your gold. Tap an item twice to buy it, or one of your own at the bottom to sell it |
| Look around | Pull the battlefield or tap the map. Two fingers make everything larger or smaller |
| Read what something is | Hold a finger on it. The number of your level opens a page about your hero |

- If you play alone against bots, the match waits while you answer a call or look at another app.
- *Menu > Save battery* draws fewer pictures per second, and the phone stays cooler.
- iPhones do not let a page hide the browser. *Share > Add to Home Screen* does.
- On Android, *Desktop site* in the menu of the browser brings the version for computers, for example for a tablet with mouse and keyboard.

### Maps

The host chooses the map in the lobby.

![Both maps from above: three lanes on the left, mid only on the right](docs/maps.jpg)

*Squares are towers, green dots neutral camps, small dots runes, and the orange rings the two homes of Roshan. The [minimap](#the-minimap) in a match
has its own marks.*

- **Three lanes:** every team holds three lanes and has a jungle with eight camps on its side of the river.
- **Mid only:** all ten heroes meet in one lane, so the first fight starts with the first creeps. Towers hold more and hit harder than on the other map, and
  more creeps come with every wave. Trails through the woods lead to runes and camps, and to the lane behind the outer towers, so you can attack from
  behind. Matches are shorter.

### How long a match takes

The host chooses the speed in the lobby. *Quick* is the default.

| Speed | Gold | Experience | Three lanes | Mid only |
|---|---|---|---|---|
| Classic | ×1 | ×1 | 42-49 minutes | 31-38 minutes |
| Quick | ×1.35 | ×1.45 | 38-50 minutes | 28-36 minutes |
| Turbo | ×2 | ×2.2 | 26-33 minutes | 20-25 minutes |

Half of all test matches between normal bots ended within these times. After minute 40 buildings crumble: they take more damage every minute, so no match
goes on forever. On *Mid only* this begins at minute 30, and with *Turbo* at minute 15 or 12.

## Picture and sound

Open the menu with <kbd>Esc</kbd>, or with *Menu* in the lobby.

| Picture | What it means |
|---|---|
| *Automatic* | Starts with what fits your graphics card, and goes down a step if the game stutters. This is the default |
| *3D, all details* / *medium* / *fast* | Less of everything from left to right: resolution, shadows, grass, leaves, glow. If a large fight is too much for your computer, *medium* and *fast* draw the scene a little softer for a moment, so that it stays smooth |
| *Flat map* / *Flat map, fast* | The view from straight above. Also takes over by itself where a browser or graphics card cannot do 3D |

Music, effects and voices each have a slider. If the heroes talk too much, switch off *Heroes talk*. *Spoken announcements* is the deep voice that tells
you about first blood, fallen towers and victory.

While the game runs, you can also listen to every sound at <http://localhost:8080/client/sounds.html>, look at every figure from all sides at
<http://localhost:8080/client/viewer.html>, and measure how fast your computer draws in 3D at <http://localhost:8080/client/speed.html>.

## If something does not work

**Friends cannot connect.** Windows remembers a "Cancel" in its first question as "block". Open *Windows Security > Firewall & network protection > Allow
an app through firewall > Change settings* and tick both boxes for *LAN MOBA* or *Node.js JavaScript Runtime*. Guest Wi-Fi networks often keep
computers apart on purpose; use the normal network.

**Windows shows no *Run anyway*.** Then *Smart App Control* is on, which blocks all programs that are not signed, and downloaded scripts as well.
[Host with Node.js](#host-with-nodejs) instead, with `node server/index.js` in a terminal.

**Another program uses port 8080.** The ready-to-run program then takes the next free port, and its window shows the address. With Node.js, choose a port
yourself, for example with `--port=9000`.

**The picture stutters.** Choose a simpler one in the menu, see [Picture and sound](#picture-and-sound).

If you start the program in a terminal, it has three options: `--port=9000` chooses the port, `--no-browser` leaves the browser closed, and
`--host=127.0.0.1` keeps other computers out.

## Host with Node.js

With [Node.js](https://nodejs.org) 20 or newer, the game also runs from its source code, without the ready-to-run program.
[Download the source code](https://github.com/xsoroton/dota/archive/refs/heads/main.zip), unpack it, and start the game in its folder:

| The host uses | How to start it |
|---|---|
| Windows | Double-click `play-lan.cmd`, or run `node server/index.js` in a terminal |
| Windows, from a WSL terminal | Run `./play-lan.sh` |
| Linux, macOS | Run `node server/index.js` in a terminal |

Then open <http://localhost:8080>. To use another port, add `--port=9000` to any of these commands.

**Why a script for WSL?** WSL2 usually sits behind its own virtual network. Your own computer can reach it, others cannot. So `play-lan.sh` starts the
Windows version of Node, which must be installed. To play alone, `node server/index.js` inside WSL is enough.

## For developers

The server simulates the whole match 30 times per second and sends each team only what it sees. Browsers send orders and draw. All of this is plain
JavaScript, without packages and without a build step.

```bash
node server/index.js           # play: needs Node.js 20 or newer
node --test "test/*.test.js"   # run the tests: needs Node.js 22 or newer
go run ./tools/package         # make the six downloads in dist/, on any system: needs Go 1.27 or newer
```

[ARCHITECTURE.md](ARCHITECTURE.md) explains how it all works, with diagrams: the folders, the two ways to host, all messages, the simulation, the bots,
the 3D view and the sounds. It also tells how to add a hero, and which name in the code belongs to which hero (`korgath` is Axe).

Found a bug, or missing something? [Open an issue](https://github.com/xsoroton/dota/issues).

## Licence and credits

The code, models and music are under the [MIT licence](LICENSE). It does not cover the following, which belong to others:

- The names of all heroes, abilities, items, teams and creatures, and the shapes of twelve heroes, follow Dota, which began as a free map for
  Warcraft III. They belong to their owners (Dota is a trademark of Valve), and the MIT licence gives you no rights to them. The other twelve heroes
  share only their names and abilities with Dota: the figures, voices and texts of Techies, Necrophos, Ogre Magi, Zeus, Wraith King, Tidehunter, Riki,
  Viper, Ursa, Luna, Witch Doctor and Jakiro are original to this project and under the MIT licence like the rest of it
- The recordings that sounds and music are made of come from many people who gave them away for any use (CC0 or public domain), and the singers of the choir from a SoundFont
  under the MIT licence. Everybody is named in [client/sound/CREDITS.md](client/sound/CREDITS.md). Anka's voice was generated with OpenAI Sound.
  The other voices were generated with [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) (Apache-2.0) from written descriptions. No real person was imitated
- The ready-to-run program contains the JavaScript engine [Ekuma](https://github.com/hajimehoshi/ekuma) by Hajime Hoshi (0BSD) and parts of
  [Go](https://go.dev) (BSD). `LICENSES.txt`, which comes with it, has all texts
- Icons by Lorc, Delapouite and contributors from [game-icons.net](https://game-icons.net), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- Fonts [Cinzel](https://github.com/NDISCOVER/Cinzel), [Barlow Condensed](https://github.com/jpt/barlow) and, for Russian letters,
  [Roboto Condensed](https://github.com/googlefonts/roboto-classic), [SIL Open Font License 1.1](https://openfontlicense.org), licence texts in `client/fonts/`

All models are made by the code in this folder, the music was written for this game. No files are copied from Dota or Warcraft III.

A free, independent hobby project, not affiliated with or endorsed by Valve.
