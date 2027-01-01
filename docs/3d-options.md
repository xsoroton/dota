# 3D: the options, and the one that was built

The first version drew everything from straight above on a 2D canvas. These are the ways to give the game depth, as judged when the
game had 12 heroes, by what matters here: it must start with plain `node` and nothing else, run smoothly on a friend's laptop, and stay readable in a 5v5 fight.

| | Option | Looks | Cost and risk | Fits "no packages, no build step" |
|---|---|---|---|---|
| A | Keep the 2D canvas, paint better sprites | Flat. Light, shadow and height can only be painted on | Small | Yes |
| B | Turn 3D models into sprite sheets, draw those on the canvas | Good from one angle, like strategy games around 2000. 12 heroes x 16 directions x 5 movements x 8 pictures of 128 x 128 pixels need 500 MB of memory | Medium | Yes |
| C | Real 3D with three.js | As good as the models | Medium. Adds a large library that somebody has to keep up to date | Only if it is copied into the project |
| D | **Real 3D with our own small WebGL2 renderer** | As good as the models, and tuned to one camera and one map | Largest at the start, afterwards the easiest to change | Yes |
| E | Move to a game engine (Godot, Unity) and export for the web | Best tools | Rewrite of the whole client, a much larger download, editor needed for every change | No |

**Where do the models come from?** That question matters more than the renderer:

| | Source | Verdict |
|---|---|---|
| 1 | Models and sounds taken out of an existing game | No. They belong to somebody, and the game could never be shared |
| 2 | Free model packs (CC0) | Legal and quick, but they offer a handful of characters that look like every other game using them. No fit for 12 heroes with their own abilities |
| 3 | **Sculpted in code** | Chosen. Every hero is a short text file: shapes, colours, joints. A tool turns it into a mesh once, the game only loads the result |

## What was built: D3

- The browser draws real geometry: a tilted camera, sun and moon with shadows, water, height, light from spells, glow.
- `tools/sculpt/` describes the models, `node tools/build-models.js` turns them into `client/models.bin`. Playing needs neither.
- The match itself did not change with it: the server still thinks in two dimensions. High ground came later as rules of their own (sight and misses).
- The flat view stays in the game (*Menu > Picture*). It takes over by itself where a browser offers no WebGL2 or only draws it with the processor.

How fast it is, and how to measure a computer: [3D: where the time goes](3d-speed.md).
