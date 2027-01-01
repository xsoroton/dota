# 3D: where the time goes, and what was done about it

Laptops without a graphics card of their own reached only 5 to 15 pictures per second with *3D, medium*. This is what held them back, what
was changed at the end of 2026, and what did not help. How to measure and what to follow in later changes is in [Keeping it fast](performance.md).

## What was slow, and what was changed

| Cause | Change | Where |
|---|---|---|
| Trees and plants, well over half of the time: not drawn from near to far, and their shader could throw pixels away (`discard`) | Every plant is checked by itself and drawn from near to far; only trees in front of a hero use `discard`; plants have a shader of their own | `gl/scatter.js`, `gl/shaders.js` |
| The ground: 832 instructions and 40 texture reads for every pixel, though its colours never change | Painted once into textures around the camera; every picture only adds light | `gl/carpet.js`, `gl/soil.js` |
| Light calculated for every pixel of leaves and of heroes, whose triangles are often one pixel | *Medium* and *fast* calculate it for every corner | `gl/shaders.js` |
| Up to 16 computed random numbers per pixel; 10 texture reads for spell light and fog | Tables; one small map made once per picture | `gl/grain.js`, `gl/sparks.js` |
| Heroes drawn three times with 20,000 to 40,000 triangles | A coarse mesh for shadow and silhouette, and a silhouette only if something is in front | `gl/coarse.js`, `view3d.js` |
| Colours with 8 bytes per pixel, 4 samples for the edges | 4 bytes, and 2 samples on *medium* | `gl/core.js`, `view3d.js` |
| Up to eight attributes per corner, but an Intel chip reads about one per clock | Two; the rest comes from a texture | `gl/places.js`, `gl/crowd.js` |
| Bars, names and numbers on a second canvas as large as the screen | Rectangles drawn by the graphics chip at the end of the 3D picture | `gl/ink.js`, `renderer.js` |
| The processor, above all in Firefox: the minimap painted for every picture, 1300 commands, whole tables sent again, the portrait copied from the canvas at once | Minimap 15 times per second, half the commands, only changes are sent, the portrait is collected when it is ready | `hud.js`, `minimap.js`, `gl/core.js`, `gl/copy.js` |
| A large fight is still too much for a weak chip | *Medium* and *fast* draw the 3D scene with fewer dots while it stays below 56 pictures per second | `gl/pace.js` |

## What it brought

An i5-8250U with Intel UHD Graphics 620, Firefox, 1920 x 920, *3D, medium*, pictures per second:

| | First version | After |
|---|---|---|
| Fight at the river | 17 | 56 to 58, at 84 to 93 % of the width |
| Lane | 18 to 19 | 57 to 60, at 85 to 100 % |

On a GeForce RTX 4060 the time of the graphics card per picture was halved with the first changes alone, from 3.5 to 1.8 ms.

The picture was meant to stay the same, and side by side it does. The grain on stone, bark and leaves falls differently, the smaller colour format
makes it half a step of 255 darker on average, and on *medium* and *fast* trees lost their fine bumps and have harder shadow edges.

## What was tried and dropped

- Sorting the leaves of a tree by height, and a shadow map with 16 instead of 32 bits: no gain.
- Simpler light for dry ground: no gain.
- A map of where grass, road and stone lie, made while loading: only 13 % less for the ground when the processor draws. Painting the finished ground does far more.
- Finding and smoothing edges in the finished picture (FXAA) instead of 2 samples per pixel: 1 ms less on the laptop, but a softer picture.
- Drawing the ground before the trees: 0.9 ms slower. Sorting all trees by distance in *medium*: no difference.
- Waves calculated for the corners of a grid instead of every pixel: no gain on the laptop.
- Keeping the shadows of trees from one picture to the next: copying the map costs about as much as drawing them.
