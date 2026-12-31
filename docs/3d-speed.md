# 3D: where the time goes, and what was done about it

Laptops without a graphics card of their own reached only 5 to 15 pictures per second with *3D, medium*. This is what held them back, what
was changed at the end of 2026, and what is left. The picture was not to get worse. Only the fifth round lowers the resolution, a little, for the 3D
scene alone, and only while a computer does not reach 60 pictures per second.

What follows from it for later changes, and how to measure, is in [Keeping it fast](performance.md).

## Try it yourself

`http://localhost:8080/client/speed.html` draws five places with ten heroes in all three settings as fast as it can and shows the milliseconds per
picture, together with the name of the graphics card. Below that, it draws *medium* without one part after the other. No match has to run. **Look at the name first:** if it says *SwiftShader*, *llvmpipe* or
*Basic Render Driver*, the browser draws with the processor, and no change in the game makes that fast. Then "graphics acceleration" has to be
switched on in the browser. If a laptop has two graphics chips and the name is the weak one, give the browser "high performance" in the graphics settings of Windows.

## What was slow

Measured per step of the picture, *3D, medium*, 1920 x 1080, on the graphics card. In Chrome the processor was not the problem; in Firefox it was, see the third round.

| Cause | Why it costs so much |
|---|---|
| Trees and plants: well over half of the time | They were drawn cell by cell, not from near to far, so the same pixel was coloured several times. Their shader could also throw pixels away (`discard`), and then a graphics card cannot skip what is hidden behind something else |
| Scenery out of sight | Only whole cells were left out. More than half of the triangles were outside the picture |
| Computed noise | Up to 16 random numbers per pixel were calculated |
| Light of spells and fog of war | 10 readings from textures for every pixel, mostly for nothing |
| One shader for every material | Every leaf went through the questions whether it is metal, skin or glass |
| Heroes three times | Shadow, silhouette behind trees and figure, each with 20,000 to 40,000 triangles |
| Colours with 8 bytes per pixel | With 4 samples each, that is a lot of memory traffic. A chip without memory of its own shares it with the processor |
| The portrait of the hero | A complete picture of its own, every time, even if the computer was already too slow |

## What was changed

| Change | Where |
|---|---|
| Every plant is checked by itself: in the picture, only its shadow in the picture, or neither. Rows are drawn from near to far | `gl/scatter.js` |
| Only trees in front of a hero, which become transparent, use the shader with `discard` | `gl/scatter.js`, `view3d.js` |
| Plants have a shader that knows only bark and leaves (`PLANT`) | `gl/shaders.js` |
| Random numbers come from two small tables | `gl/grain.js` |
| Light and fog are put together once in a small map; each pixel reads that | `gl/sparks.js` |
| Shadows and silhouettes of figures use a coarse mesh made while loading | `gl/coarse.js` |
| Colours with 4 bytes per pixel (R11F_G11F_B10F), where the browser can do it | `gl/core.js`, `gl/post.js` |
| Buildings outside the picture are drawn only for their shadow | `view3d.js` |
| The portrait is drawn every second picture, below 40 per second every third | `hud.js` |

## What it brought

GeForce RTX 4060, time of the graphics card per picture, average of five places:

| | Before | After |
|---|---|---|
| 3D, all details | 4.2 ms | 2.1 ms |
| 3D, medium | 3.5 ms | 1.8 ms |
| 3D, fast | 1.7 ms | 1.0 ms |
| 3D, medium, drawn by the processor (SwiftShader) | 2524 ms | 1261 ms |

*All details* is now faster than *medium* was.

## The first laptop, and the second round

A laptop with a small Intel chip (Firefox, 1920 x 920) then needed 36 ms per picture for *medium*, 39 for *all details* and 18 for *fast*: 28, 25 and 56
pictures per second on the test page, but only about 20 with *medium* in a match. *All details* has 40 % more leaves and plants and is hardly slower, while
*fast* has a third of the pixels and takes half the time. So on such a chip the work per pixel counts, not the number of leaves. Two more changes:

| Change | Where | Effect |
|---|---|---|
| *Medium* and *fast* calculate the light on trees and plants for every corner instead of every pixel. A pixel adds one noise and one look into the shadow map (`LEAN_FS`, `lean` in `LEVELS`) | `gl/shaders.js`, `view3d.js` | Trees and plants from 0.86 to 0.60 ms on the RTX 4060, and from about 780 to 240 ms when the processor draws. They lose their fine bumps, and shadows on them have a harder edge |
| The portrait is collected from the graphics card when it is ready, instead of being copied from the 3D canvas at once | `gl/copy.js` | In Firefox the copy cost 9 ms each time even with the RTX 4060, because the browser waits for the card and then fetches the whole canvas. Now nothing that can be measured |

The test page had no portrait, which probably explains part of the difference to a match.

## The third round: the processor

The same laptop then needed 28 ms for *medium* (35 per second, 42 when shown on the screen with bars and portrait) and 16 for *fast*. With 64 % of the
pixels *medium* only got from 26.4 to 22.6 ms, so more than half of the time had nothing to do with pixels. A recorded match in Firefox showed where it went:

| Cause | Change | Where |
|---|---|---|
| The minimap was painted anew for every picture, a quarter of all the time in a fight | 15 times per second | `hud.js` |
| The complete table of bones (1 MB) went to the graphics card, twice with the portrait, and mostly empty buffers for particles | Only what is used | `gl/crowd.js`, `gl/core.js` |
| 1300 commands per picture, many of which only repeated what was already set | Half as many: neighbours are drawn in one go, and what is set already is not sent again | `gl/core.js`, `gl/crowd.js`, `gl/scatter.js`, `gl/land.js` |
| The fog of war was sent again even if nothing had changed | Only after changes | `view3d.js` |
| The rings around the Ancients were calculated for the ground of the whole map | Only in the bases, 15 % less for the ground | `gl/soil.js` |
| Edges of *medium* were smoothed with 4 samples per pixel, which cost the laptop 1.8 ms more than 2 | 2 samples. Hard to see even when enlarged | `view3d.js` |

Recorded matches, complete pictures with everything on top, Firefox with the RTX 4060, 1920 x 920:

| | At first | Before this round | After |
|---|---|---|---|
| Fight at the river | 11.7 ms | 7.4 ms | 3.8 ms |
| Lane | 10.5 ms | 4.4 ms | 2.8 ms |

## The fourth round: measured on the laptop itself

After that the laptop needed 26 ms for *medium* on the test page. This time everything was measured on it directly: an i5-8250U with Intel UHD
Graphics 620, Fedora, Firefox (which calls the chip "HD Graphics 400, or similar"). Only 1.4 ms of a picture are the processor, the rest is the chip.

The most important lesson: **a fast graphics card hides what a shader costs.** Simpler trees saved 0.3 ms on the RTX 4060 and 13 ms on the laptop. What
does tell the truth is the number of instructions after compiling, and that led to these changes, all for *medium* and *fast* only unless noted:

| Cause | Change | Where |
|---|---|---|
| The ground took 832 instructions and 40 texture reads for every pixel, and its colours never change | It is painted once, square by square, into two textures around the camera; every picture only adds light. 157 instructions, 9 reads, 2.5 ms less | `gl/carpet.js`, `gl/soil.js` |
| Heroes have triangles of one pixel, but a graphics chip calculates at least four pixels for each, with 527 instructions | Their light is calculated for every corner; the pixels add grain, bumps and shadows (`UNIT_FS`). Details smaller than 2 units become one (`lean` in `gl/models.js`) | `gl/shaders.js` |
| 1.3 million triangles per picture | A shorter shader for the corners of plants, coarse shadows of buildings, 0.6 instead of 0.7 of the leaves, 0.3 instead of 0.45 in the shadows | `gl/shaders.js`, `view3d.js` |
| The shape that shines through trees was drawn for every hero | Only if something stands in front (all settings) | `findHidden` in `view3d.js` |
| Water calculated its waves three times to find their slope | The slope is calculated directly (all settings) | `gl/soil.js` |
| The first step of the glow worked at half the size of the screen | It starts at a quarter | `gl/post.js` |
| The list of plants in view was sent for every picture | Only when it changes (all settings) | `gl/scatter.js` |

On the laptop, 1920 x 920, complete pictures of a recorded match with everything on top:

| 3D, medium | First version | After this round |
|---|---|---|
| Fight at the river | 86 to 89 ms, 11 per second | 22 ms, 45 per second |
| Lane | 82 ms, 12 per second | 18 ms, 55 per second |

Painting new ground does not show: scrolling, even at 3000 units per second (the camera does 2600), takes as long as standing still, 19 to 21 ms, with no
picture above 24. Only the first picture after a jump to another place takes longer, 30 ms, at most 38.

The test page: *medium* 16.8 ms (59 per second), *fast* 10.8 (93), *all details* 35.9 (28). The same picture can take 16 or 19 ms, depending on where the
driver puts the textures in memory, so only compare numbers from one run, and changes in turns.

## The fifth round: close to 60 pictures per second

The recorded fight still took 22 ms on the laptop, and 60 pictures per second leave 16.7. Parts left out in turns showed what was worth changing:

| Cause | Change | Where |
|---|---|---|
| Bars, names and numbers were painted on a second canvas as large as the screen. Emptying it and laying it over the picture cost 2.7 ms, painting it 4 ms of the processor | They are rectangles drawn by the graphics chip at the end of the 3D picture. Letters are painted once on a sheet of 1024 x 1024 and then reused. The fight went from 22.6 to 18.9 ms | `gl/ink.js`, `slab` and `stamp` in `renderer.js` |
| The minimap painted land, fog and round faces anew every time | Land and fog only when the fog changes, every face once: 1.0 instead of 4.8 ms | `minimap.js` |
| An Intel chip reads about one attribute of a corner per clock, and figures and trees had up to eight | Two for each corner. What belongs to a whole plant or figure comes from a texture | `gl/places.js`, `gl/crowd.js`, `gl/shaders.js` |
| Sword trails and beams made thousands of small lists per second | The same few are used again | `gl/sparks.js` |
| In a large fight that is still too much work for the chip | While the computer stays below 56 pictures per second, the 3D scene is drawn with 93, 87 or at least 80 % of the width and height and enlarged again. When there is time, all dots come back. If it does not help, because something else is slow, it stays at 100 %. *Medium* and *fast* only | `gl/pace.js`, `gl/post.js` |

Bars, names, numbers and the interface always have all dots of the screen, which is what makes the last change hard to notice: edges of figures and
leaves get a little softer. *Fast* no longer needs the second canvas either.

This time the fight was also played as in a match: moving, in a visible Firefox window, waiting for the screen, 1920 x 920. Several runs of 5
seconds each:

| 3D, medium, pictures per second | First version | Before this round | Now |
|---|---|---|---|
| Fight at the river | 17 | 48 to 51 | 56 to 58, at 84 to 93 % of the width |
| Lane | 18 to 19 | 54 to 59 | 57 to 60, at 85 to 100 % |
| Slowest of 100 pictures, fight | 120 ms | 28 to 34 ms | 32 to 36 ms |

*Fast* now reaches 59 to 60 in both places, almost always with all its dots, and *all details* 26 to 30. The first four seconds after loading never shrink the
scene: they are bumpy on every computer.

A bug turned up on the way: the light of towers and Ancients lay in the wrong place, because its place was still calculated for the smaller number of
bones before version 0.5.0. It is back where it belongs.

## Is it still the same picture?

After the first round, the old and the new picture were compared pixel by pixel at the same places. Next to each other they look the same. What can be measured is the fine
grain on stone, bark and leaves: it is as strong as before, but falls differently, so 2 to 5 % of the pixels in a still place differ by more than 8 of
255 steps. Without the grain, each change alone stays around one step. On average the picture is half a step darker, because the smaller colour format
rounds down.

The fifth round changes nothing that can be seen at 100 %: at places without figures and bars, less than 0.1 % of the pixels differ by more than 8 of 255 steps.

## What was tried and dropped

- Sorting the leaves of a tree by height, and a shadow map with 16 instead of 32 bits: no gain.
- Simpler light for dry ground: no gain.
- A map of where grass, road and stone lie, made while loading: only 13 % less for the ground when the processor draws. Painting the finished ground (above) does far more.
- Finding and smoothing edges in the finished picture (FXAA) instead of 2 samples per pixel: 1 ms less on the laptop, but a softer picture.
- Drawing the ground before the trees: 0.9 ms slower. Sorting all trees by distance in *medium*: no difference.
- Waves calculated for the corners of a grid instead of every pixel: no gain on the laptop.
- Keeping the shadows of trees from one picture to the next: copying the map costs about as much as drawing them.

## If it is still too slow

- *3D, fast* takes a little more than half the time of *medium*.
- Fewer pixels help the most on weak chips, but the picture gets softer: 80 % of the width and height are 64 % of the pixels.
- In the fight at the river, trees and plants take 3.7 ms on the laptop, glow and colours 2.9, the ground 2.5, water 1.9, smoothing edges 1.3 and figures 1.1.
