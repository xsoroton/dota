# Keeping it fast: a guide for later changes

Read this before you change how the 3D picture is drawn, or when somebody says that the game stutters. What was slow, what was changed and what it
brought are in [3D: where the time goes](3d-speed.md); how the renderer works is in [ARCHITECTURE.md](../ARCHITECTURE.md#the-browser).

## Where it stands

60 pictures per second leave **16.7 ms** for each. The measure is a weak laptop, not the computer you develop on: Intel UHD Graphics 620, Firefox,
1920 x 920, a fight of ten heroes at the river. For comparison, what `speed.html` shows for a GeForce RTX 4060 in Chrome.

| Pictures per second | Laptop, fight, January 2027 | RTX 4060, `speed.html`, December 2026 |
|---|---|---|
| *3D, all details* | 29 to 30 | 293 |
| *3D, medium* | 58, nearly always with all dots | 459 |
| *3D, fast* | 59 to 60, the most its screen can show | 620 |

So *medium* has nothing to spare there. Whatever is added to it has to be saved somewhere else, or it belongs to *all details* only.

**The size of the map does not matter for this, the number of trees in the picture does.** The camera always shows a piece of the same size, and what
lies outside is left out. In January 2027 the map grew from 10,000 to 12,000 units per side and lost 30 % of its trees, so that a picture shows 44 of them
on average instead of 84. Measured in turns on the laptop:

| | 10,000 per side, 3,094 trees | 12,000 per side, 2,166 trees |
|---|---|---|
| Fight, *all details* | 26.4 per second | 29.5 per second |
| Fight, *medium* | 57 per second, with 90 % of the width | 58 per second, with 99 % |
| `speed.html`, *medium*, average of five places | 18.5 ms | 16.6 ms |
| Loading: the land in 3D | 0.8 s | 1.1 s |
| Loading: the flat map | 1.5 s, 164 MB | 2.3 s, 236 MB |

*Mid only* still has closed woods, with 106 trees in a picture on average. Measured in turns on the laptop, with the same ten heroes fighting:

| Pictures per second | Three lanes | Mid only |
|---|---|---|
| Fight at the river, *medium* | 59 | 58 |
| Lane, and woods, *medium* | 59 to 60, mostly with 80 to 97 % of the width | the same |
| Fight at the river, and lane, *all details* | 30 | 30 |
| Woods, *all details* | 28 | 24 |

So a larger map only costs time and memory while loading, most of all for the flat map, which is painted in squares for the whole map.

## First question: the graphics chip or the processor?

1. Open `http://localhost:8080/client/speed.html` on the slow computer. If the name of the graphics card is *SwiftShader*, *llvmpipe* or *Basic Render
   Driver*, the browser is not using the chip at all, and nothing in the game helps until "graphics
   acceleration" is switched on in the browser. If a laptop has two graphics chips and the name is the weak one, give the browser "high performance" in
   the graphics settings of Windows. With `?map=mid` the page draws the other map.
2. Compare *as it is* with *80 % of the width and height*. Clearly faster: the **pixels** cost the time (shaders, water, glow, smoothing).
3. Compare with *tiny*. Still slow: it is the **corners** of the models, or the processor. *Tiny, nothing is drawn* is the processor alone.
4. The profiler of the browser shows which functions take the time of the processor. Firefox pays much more for every command to the chip than
   Chrome, so look there.

## How to measure so that it is true

Each of these has led to a wrong conclusion once:

- **Measure on the weak chip.** Simpler trees saved 0.3 ms on the RTX 4060 and 13 ms on the laptop. If there is no such computer at hand, count the
  instructions of the compiled shader, not the time on a fast card. Such a card also changes its clock all the time: the same version took between 1.7 and
  5 ms per picture on the RTX 4060.
- **Only compare in turns, within one run:** old, new, old, new. The same picture takes 16 or 19 ms, depending on the clock of the chip and on where
  the driver puts the textures.
- **Leave one part out** and look at what is saved. That is what `speed.html` does. A part that saves 0.3 ms is not worth a day of work.
- **Wait for the chip.** Commands return at once. Only reading back a pixel makes sure that everything has been drawn.
- **A picture alone is not a match.** Bars, minimap and portrait cost more than the figures once. Play a recorded or real fight, moving, in a visible
  window. In a hidden (headless) Firefox the same fight reached only half as many pictures.
- **The first seconds do not count.** Shaders are still being compiled, and the browser is still optimising the code.
- **Switch off what adapts itself.** *Medium* and *fast* draw fewer dots when it gets slow, which hides the difference. In the console of the browser, before
  comparing times or pictures:

  ```js
  lancients.renderer.auto = false; // keep the setting
  lancients.renderer.governor = { next: () => 1 }; // always all dots
  ```

- **Compare the pictures as well**, pixel by pixel at the same moment, in *medium* and in *all details*. A difference in many pixels has a reason. Find it.

A Linux computer whose screen is locked can still measure in a visible window, on a desktop of its own that nobody sees:

```bash
dbus-run-session kwin_wayland --virtual --no-lockscreen --width 1920 --height 1080 --socket speed-test
```

Firefox then runs in it with `WAYLAND_DISPLAY=speed-test MOZ_ENABLE_WAYLAND=1`. Give both a temporary `XDG_CONFIG_HOME` and Firefox a new profile, so that nothing
of the user changes.

## What things cost

On the laptop, *medium*, in the fight at the river, of about 19 ms in all, measured in December 2026 when there were more trees:

| Part | ms | Grows with |
|---|---|---|
| Trees and plants | 3.7 | Corners. Three quarters of them are leaves |
| Glow, colours, copying to the screen | 2.9 | Pixels. Most of it is copying, so shorter formulas hardly help |
| Ground | 2.5 | Pixels |
| Water | 1.9 | Pixels |
| Edges smoothed with 2 samples | 1.3 | Pixels. With 4 samples it is 1.4 more |
| Figures | 1.1 | Corners |
| Shadows of trees, of figures | 0.9, 0.5 | Corners |
| Rings and marks on the ground | 0.8 | Pixels they cover |
| Bars, names, numbers | 0.4 | How many there are |

Drawing 93, 87 or 80 % of the width and height saves 0.6, 1.4 and 2.6 ms.

## Rules

**Shaders**

- What changes slowly belongs to the corners, what never changes into a texture that is painted once (`gl/carpet.js`), random numbers into a table
  (`gl/grain.js`).
- Small triangles are expensive: a chip calculates at least four pixels for each, even if it covers one. For figures in the distance the light per corner is
  therefore much cheaper.
- The number of instructions of a shader tells what it costs, a fast graphics card does not.
- `discard` stops the chip from skipping what is hidden. Use it only where something really becomes transparent.
- Two attributes for each corner, no more (`LAYOUT` in `gl/models.js`). What belongs to a whole object comes from a texture (`gl/places.js`).
- No shader for everything. A few questions about the material for every pixel of every leaf are a lot of questions. Trees and plants have one of
  their own that knows only the materials in `PLANT` (`gl/shaders.js`). A new material on a tree must be added there; a test checks it.
- *Medium* and *fast* light differently from *all details* (`LEAN_FS`, `UNIT_FS`, `lean` in `LEVELS`). `GROUND_FS` paints the ground of both, but
  `CARPET_FS` lights it in *medium*, and `UNIT` in `MODEL_VS` repeats what `MODEL_FS` does.

**Code that runs for every picture**

- Do not paint on a canvas as large as the screen. Emptying it and laying it over the picture cost 2.7 ms, even if it was nearly empty.
  Use `slab` and `stamp`, which both renderers have.
- `stamp` paints a picture once for every *name*. The name has to contain everything the picture depends on, and nothing that changes all the time, such as
  a time with decimals or a coordinate.
- Send only what has changed, and only the part of a buffer that is used. `glx.set()` and `glx.cull()` take care of it. Do not go around them, and switch the culling
  with `glx.cull()` only, otherwise it no longer knows what is set.
- Draw neighbours in one go. The number of commands counts more than the number of triangles for the processor.
- Never read anything back from the chip at once (`readPixels`, `drawImage` of the 3D canvas). It waits for the whole picture. `gl/copy.js` collects it later.
- No new lists and objects in inner loops. Cleaning them up is what makes single pictures late.
- Not everything needs 60 per second: the minimap has 15, the portrait about 30.

**When you add something**

| New | Look at |
|---|---|
| Tree or plant | Only materials from `PLANT`; *Dire woods* in `speed.html`. Few large leaves (`canopy` in `tools/sculpt/nature.js`) cost as much as many small ones, because they overlap: measure after changing `n` or `size` |
| Hero | Its number of triangles compared with the others. The coarse mesh for its shadow and silhouette is made by itself; a test checks it |
| Spell | Large transparent areas on top of each other cost the most. Look at it with five heroes casting |
| Something above a figure | `slab` and `stamp`, see above |
| Look of the ground or a material | *Medium* and *all details* light it with different shaders: change and look at both |

## If it gets slow again

1. Find out whether it is the chip or the processor (above), and since when: `speed.html` runs without a match, so two versions can be compared quickly.
2. Leave out one part after the other in the fight, and begin with the largest.
3. Ask in this order: does it have to be drawn at all? Does it have to be new for every picture? For every pixel? With this many corners? Shorter formulas
   come last, and brought the least.
4. Write down what did not help. The list in [3d-speed.md](3d-speed.md#what-was-tried-and-dropped) saves doing it twice.

Not tried yet: coarser crowns for the shadows of trees (perhaps 0.3 ms), and leaving out leaves that are hidden inside a crown. Single late pictures
(1 of 100 takes 32 to 36 ms in the fight) have not been looked into; probably the processor, not the chip.
