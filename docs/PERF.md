# Performance

How the game is measured, what the numbers were, and what changed. Short and
plain; one section per pass.

## What can be measured where

The cloud container has no GPU, only a software renderer, so GPU frame times,
real FPS and real shader-compile times are **not** measurable here. What is:

- **The simulation's CPU cost.** `npm run pilot:perf` flies the scripted pilot
  and times every `World.step` (mean, 99th percentile, worst step, garbage).
  `PERF_MIN` sets the flight length in minutes.
- **Counts that predict stalls.** Draw calls, triangles, and above all how many
  shader programs are compiled and *when*. A program compiled after the player
  presses Start is a stall on a phone, whatever the machine here says.
- **JavaScript cost per frame**, with the GPU draw calls stubbed out, so the
  software renderer's fill time does not hide it.
- **Bundle and asset sizes**, and what loads before the title.

Numbers that still need a real device: frame rate and frame pacing, GPU
cost of bloom, SMAA and the sky, real shader-compile time, touch latency.

## Baseline (before the pass)

| What | Number |
|---|---|
| Sim step, Arcade 10 min | mean 0.11 ms, p99 0.41 ms, worst 7.5 ms |
| Sim step, Raider, 17 hulls, 154 rocks | mean 0.09 ms, p99 0.38 ms, worst 3.0 ms |
| Sim step, Story | mean 0.09 ms, p99 0.29 ms, worst 5.3 ms |
| JS per frame, cruising, 960x540 (this CPU) | about 6 ms (renderer 4.5, HUD 1.0) |
| JavaScript downloaded | 781 KB game + 592 KB three.js (288 + 149 KB gzipped) |
| Programs compiled behind the title, High | 48 |
| Programs compiled after Start, High | 36 |
| Programs compiled after Start, Medium | 1 to 3 |
| Shader links per new sky | 5 to 6 |

## Pass 1: shader warm-up

**Cause.** The warm-up compiled every material into the plain canvas. On
Medium and High the scene is drawn into the post chain's linear buffer, which is
a different program for every material, so the work behind the title was thrown
away and the real programs, plus bloom and SMAA, compiled in the first frames
after Start. A new sky also threw its programs away: the baking material was
disposed after every bake, and a disposed planet takes its program with it, so
each system's sky compiled the heaviest shader in the game again.

**Change.** The warm-up compiles against the post chain's buffer, with
`compileAsync` so the browser links in parallel, then draws one frame through
the chain behind the title. The sky baker keeps one material for the page's life,
a hidden planet with a ring and a moon holds the far-body programs, and a hidden
bulwark holds the plain-mesh rock program.

**After.** Programs compiled after Start: 0 on High and Medium (was 36 and
1 to 3). Shader links per new sky: 1 (was 5 to 6).

**Trade-off.** The same compile work now happens behind the title, so a very
fast tap on Start can still wait for the end of it. Real-device check: the first
two seconds after Start on a phone.

## Pass 2: what the title downloads

**Cause.** The title art (262 KB JPEG) was found only after the stylesheet had
been read, so it queued behind it, and the two main faces likewise.

**Change.** Both screens' art is WebP at quality 84 (PSNR about 39 dB against
the JPEG, no visible difference): 262 to 190 KB and 329 to 205 KB. The page
preloads the title art and the two faces the title uses.

**After (software browser, same machine).** The title art finishes at 61 ms
(was 307 ms), and the page downloads 1.84 MB on first load (was 1.90 MB, with
the menu art still to come in the bay: 124 KB lighter).

## Pass 3: no link check in shipped builds

**Cause.** three.js checks every program's link log the first time the program
is drawn with (`renderer.debug.checkShaderErrors`). Reading the log makes the
browser finish compiling that program on the spot, inside the frame. In a dev
profile the first frame with hulls on screen spent 270 of its 325 ms in those
two calls.

**Change.** The check runs on the dev server and with `?debug=1`, and not in
shipped builds. The shaders are ours and fixed, and the warm-up already links
them.

**After.** No frame over 60 ms in the same 400-frame late-game run (software
GL, dev profile; was one at 148 to 325 ms). Real device: the first fights of a
run.

**Trade-off.** A shader that fails on an unusual GPU now fails quietly (black or
missing object) instead of logging why; `?debug=1` brings the log back.

## Pass 4: the hit-stop on every rock

**Cause.** Every kill, hit and break holds the simulation still for a few steps
(`loop.freeze`) so it lands with weight, while the camera and effects carry on.
A rock break held for 20 to 40 ms, and the scripted pilot breaks about 65 rocks
a minute (against 9 hull kills), so about once a second the ship stopped for one
or two steps while the camera kept moving: a judder in flight, not a slow frame.

**Change.** Only the biggest rocks hold (30 ms). Smaller rocks keep their burst
and shake. Hull kills, bulwarks, hits and capital ships are unchanged.

**Real device:** whether mining now feels smoother, and whether the small
breaks still have enough weight. `if (e.size === 0)` in `Sector.react` is the
one place to put it back.

## Pass 5: nothing drawn behind the refit bay

**Cause.** The bay is opaque and covers the whole view, but the scene and the
post chain (bloom, SMAA) were still drawn behind it every frame. On a phone that
is a full GPU frame competing with the bay's own animation (the pick beat, the
fade).

**Change.** Once the bay has settled over the view, the frame is not drawn
(`Sector.covered`; the bay says when it is opaque and not yet fading out, so the
fade-out never shows a frozen picture). Everything else still updates, so the
bay's lines to the ship stay right. Drawing resumes the moment the bay starts to
leave.

**After.** 0 draw calls over 60 frames with the bay open (was a full frame each).
Real device: bay animation smoothness and battery.

## Pass 5b: the far works were 86 draws

**Cause.** Visual overhaul round two put a ring station, a fleet or a hulk on
every sky. Each was built from dozens of separate boxes, so a sky with two of
them was 83 more draw calls and 86 meshes every frame, for objects that never
move. The code's comment said they were merged; they were not.

**Change.** Each work is baked into one mesh per material (3 each, 6 a sky).
Same triangles (1,644), same look; the geometry is built once per sky.

**After (this machine, JS only).** Visible draw calls at cruise 83 fewer; the
renderer's CPU per frame 2.9 to 2.6 ms (about 11%), at 960x540 on the dev server.
That saving is several times larger on a phone, and the GPU's vertex and state
work drops with it.

## After round two of the visual overhaul (#151)

Programs compiled after Start: still 0 (70 programs behind the title on High,
67 on Medium, up from 60 and 57). Per-frame JS at cruise, medium tier: 3.4 ms
here after this pass.

## Pass 6: space effects on, and a check after #190 to #192

Space effects (the environment's features) went on by default on 2026-10-10, and
the rock and Krail rework had just landed, so this pass looked for new cost
before the owner's report of lag in parts. Measured here, 5 minutes of the
scripted pilot, then a browser profile of the dev server at 960x540.

**Simulation.** Mean step 0.05 to 0.09 ms in every run, p99 0.15 to 0.41 ms,
worst step 4.5 to 10.9 ms (a rock or hull break, as before). Space on is no
dearer than space off. The sim is not where lag comes from.

| Run (5 min) | Mean | p99 | Worst |
|---|---|---|---|
| Arcade | 0.093 ms | 0.35 ms | 5.2 ms |
| Arcade, space on | 0.065 ms | 0.22 ms | 6.2 ms |
| Arcade, Raider | 0.088 ms | 0.41 ms | 7.6 ms |
| Story | 0.084 ms | 0.35 ms | 10.9 ms |

**One frame, in the browser.** With draws stubbed so the software renderer's
fill does not hide it, our own per-frame code (rocks, hulls, effects, sky,
space) is about 0.5 ms a frame; the rest, 4 to 6 ms, is three.js walking the
scene and setting up about 100 draw calls and 100,000 triangles at cruise.
Space features add up to about 17 draw calls while one is near, and **no new
shader programs** (checked for all 14 features). The biggest single costs by
triangles: the sky's far works 21k, the three rock-field shapes 16k, the
Wayward's own hull 31k.

**Found and fixed.** Three places built something on first sight, which is a
dropped frame in flight:

| First sight of | Before | After |
|---|---|---|
| A Krail seam (stream textures painted) | 77 ms | under 1 ms |
| A graveyard (five dead hulls built) | 52 ms | 1 ms |
| Breakers (rock shapes built) | 34 ms | 1 ms |

`prepareSpace` now does that work behind the title with the rest of the
warm-up (about 170 ms in one go on this machine, once). Trade-off: the same as
pass 1, a very fast tap on Start can wait for it.

**Not measurable here.** The GPU: fill rate of the rock shader, bloom and the
sky on a phone, and frame pacing. The frame-time governor already steps a slow
device down a tier. In software GL the first frame after launch also took
several seconds with no new programs; whether any driver links lazily on its
first draw is a real-device question. Real device: flying through a graveyard,
a seam and a storm on a phone, and the first two seconds after Start.

## Graphics pass 1: rock silhouettes

Rocks get more cleaved faces (planes ×2.2, wider reach), stepped ledges in the outline, and baked ambient occlusion in vertex colours (dark in creases and crater floors). The surface relief is angular (chipped facets, sharp crests) rather than a soft swell. Triangle counts, draw calls and shader programs are unchanged (same subdivisions, same instancing; the material gains a vertex-colour read). Not measured: GPU time on a phone. Shots in `/mnt/project-files/graphics-research/task1-rocks/`.

## Graphics pass 2: the sun's shadow

One shadow map from the key light, covering only 76 units around the ship (it follows the ship, snapped to a quarter-unit grid so edges do not crawl). Medium 512 px, High 1024 px, Low none (`QualityTier.shadow`). Cast and received by the Wayward, rocks, bulwarks and instanced hulls; the backdrop, places and pooled effects do not take part. The key light was lowered from 55 to 34 high so rocks and hull parts throw longer shadows; the planet's light follows. Cost: one extra depth pass of the nearby rocks, ships and hulls each frame, and a shadow lookup per lit pixel on those materials. Not measured: GPU time on a phone. Honest note: on the flat flight plane a convex rock rarely shades its neighbour (a pixel diff of isolated rocks was near zero), so the visible gain is hull self-shadow and rocks passing over or beside the ship. Medium is the tier to watch on phones.

## Graphics pass 3: the hull's finish

The kit metal shader (every hull part) darkens grooves and seams (a cavity term from the height map), keeps raised edges a little brighter, and lays long grime streaks along the flight direction. The Wayward's spine modules get tie-down straps with steel buckles (about 24 more bevelled boxes in the one merged hull mesh; no extra draw calls). One cheap hash noise per pixel; no new textures. Not measured: GPU time on a phone. Shots in `/mnt/project-files/graphics-research/task3-hull/`. Enemy hulls share the shader and so the finish; their own geometry pass is not part of this change.

## Graphics pass 4: debris and haze

A layer of small stone chips (160 Low, 360 Medium, 560 High; `QualityTier.debris`) drifts and turns in a box that follows the ship. One instanced mesh, one draw call, a shared plain material, ~80 triangles a chip, positions rewritten on the CPU each frame (a few hundred matrix writes). Chips melt to nothing within 9 units of the ship so they never cover the hull or shots; the simulation never sees them. The distance fog also takes a faint wash of the sky's own colour. Not measured: GPU time on a phone and the CPU cost of the update on one (it is small next to the HUD's). Shots in `/mnt/project-files/graphics-research/task4-debris/`.

## Graphics pass 5: planets

The far-planet shader gains thin streaked cloud on rock and ice worlds, a warm twilight band at the terminator, a faint glow of the dark side, a crisper limb, and a few city lights on rock worlds. The atmosphere halo used the wrong sign for its light, so it ringed the dark side; it now hugs the lit limb. Same shaders and programs (more noise taps in the planet fragment: three extra fbm calls on rock and ice, a few extra on rock worlds); one planet per sky. Bench: `tools/planets.html` (`?sun=40,10,-30` for a crescent). Not measured: GPU time on a phone. Shots in `/mnt/project-files/graphics-research/task5-planets/`. (The "before" bench shots are from this branch with the old shader.)

## Graphics pass 6: light

The key light goes from 4.4 to 4.9 and the sky fill from 0.8 to 0.58, so the shadow side of rocks and hull is deeper and the contrast between lit and unlit faces is stronger. Bloom, vignette, grain and tone mapping are unchanged (bloom stays restrained by choice; only lamps, weapons, engines and gates exceed the threshold). Light shafts and lens glow were left out: they need a full-screen pass that costs more than it gives on a phone. No cost change (same lights). Shots in `/mnt/project-files/graphics-research/task6-light/`.

## Graphics pass 7: edges on Medium

Medium had no edge smoothing at all, so rock and hull edges stair-stepped (Low still has none). Medium now runs SMAA at its light preset in the post chain; High keeps the full preset. Cost: SMAA's three small passes at the buffer's size, light preset, on Medium only (Low has no post chain). The shader programs compile behind the title with the rest of the chain (`warmFrame`). Dynamic resolution was considered and left out: the tier governor already steps down on slow frames, and resizing the buffer mid-flight would cost a visible shimmer. Not measured: GPU time on a phone; this is the pass to check on a mid-range phone on Medium. Zoomed before/after in `/mnt/project-files/graphics-research/task7-sharper/`.

## Graphics pass 8: enemy hull shapes

The scouts, stalkers, strike fighters, warbirds and probes had flat extruded bodies. The kit gains `loft`: a fuselage through cross-sections (eight-sided, flat deck, chamfered shoulders), so noses taper, bellies slope and wings thin to an edge. Seven main bodies use it, with armour strakes along the shoulders of the two birds. About 120 triangles a body, merged into the same `hull` mesh as before: no new draws, programs or textures. Not measured: GPU time on a phone. Shots in `/mnt/project-files/graphics-research/task9-hulls/`.

## Graphics pass 9: sheared rocks

Each rock shape now carries one to three faults: the rock is cut along a plane and the far half slides sideways and lifts, so the outline gains real steps, shelves and overhangs that no noise on a sphere gives. Done once in `rockGeometry` when the shapes are built; the shape is then scaled so its farthest point stays at 1.2 (the hit radius the simulation uses is unchanged). Same triangle counts, instancing, draws and programs. A normal map on High was left out: the rock shader already paints its relief per pixel from procedural noise, and a texture would add memory for little. Not measured: GPU time on a phone. Shots in `/mnt/project-files/graphics-research/task10-sculpted-rocks/`.

## Graphics pass 10: occlusion baked into the hulls

`Kit.build(mats, cell)` can bake ambient occlusion: big faces are split to a fine grid (edges over 9 cells), a voxel map of every part is made, and each vertex looks out along its normal and a ring of eight for anything close. The result is a `kitOcc` vertex attribute that the kit metal shader uses to darken the foot of plates, the gap between module and deck and the roots of wings. Used for every designed enemy hull (cell 0.04) and the Wayward (cell 0.07); sites and the breakout still skip it. Costs nothing per frame. Cost at build: triangles grow about 40 to 60% on enemy hulls (scout 2.0k to 3.3k, heavy cruiser 4.0k to 5.5k) and 27% on the Wayward (45k to 57k); the bake takes roughly 20 to 160 ms per enemy hull and about 1 s more for the Wayward on the cloud container's CPU, all inside the existing warm-up behind the title (a phone will be slower: check the title's load time). Kit meshes get a `USE_KITOCC` define on the metal material, so other users of `metal()` are untouched. Not measured: GPU time and load time on a phone. Shots in `/mnt/project-files/graphics-research/task11-hull-occlusion/`.

## Graphics pass 11: cruiser and freighter shapes

The Custody heavy cruiser's keel and the freighter's bridge head are lofted like the fighters (the cruiser keeps a thin arrowhead deck over its keel). The Grinder drone stays a cube on purpose and the Thren hulls are already faceted crystal. All designed hulls already bake occlusion (pass 10), so the warm-up cost is unchanged apart from these two bodies (a few hundred triangles). Not measured: GPU time and load time on a phone. Shots in `/mnt/project-files/graphics-research/task12-more-hulls/`.

## The Wayward, reshaped to the artwork

The model was a wide, square brick with square pods far out on arms. It is now a long, slim hull (about 2.4 wide for 5.9 long) of octagonal armour stepping in to a rounded, sloping bow, with two round engine drums low on the flanks, banded in amber plate, each with a ringed drive housing and a small pale-blue ring round the throat (the flame colour is unchanged). The spine is lower, the name runs along both upper flanks and "03" is on the bow and stern. Play scale and hit size are unchanged; nozzles, running lights, the shield ellipsoid and the refit bay's part marks were moved to the new parts. With the occlusion bake the model is about 36k triangles (was about 57k): fewer, because the old pods and mounting carried much more detail than a round drum needs. Same draws and programs. Not measured: GPU time on a phone. Shots in `/mnt/project-files/graphics-research/wayward-ship/shots/`.

## Pass 7: hitches on a new system and when a panel opens

Found by profiling the dev server (software GL, so CPU time only) and the simulation in Node; write-up with scripts in `/mnt/project-files/perf-hitches/`.

| Cause | Change | After |
|---|---|---|
| `arrive` searched the chart once per system (`sightPlaces`, the Net's near list) | `within()`: one search out to N jumps | `arrive` 225 ms to under 2 ms; `newJourney` about 250 ms less |
| The far works baked hull occlusion (#255) and then dropped it | `farWorks` builds its hulls without the bake | about 300 ms less on every new sky, and fewer triangles in the far works |
| The sky's cube map outlived its sky (three frees it with the texture, not the target) | `Environment.setSky` disposes the old texture too | textures flat over five systems (was +1 each, 25 to 33 MB a cube) |
| The port drew the scene behind its opaque screen | `Sector.blind` while the port is open | no draw calls while docked |
| First dock fetched and decoded its pictures | `preloadPort` four seconds after Start | first dock shows at once |
| The tier governor stepped down on the slow first frames of a system or after a panel | `QualityGovernor.hold(120)` on a new system and when the world resumes | fewer needless post-chain rebuilds and full warm-ups |

Followed up: the sky's equirect-to-cube conversion linked a throwaway program for every sky (694 ms of a 1.1 s first frame here). The sky is now drawn on a dome with one material for the page's life (`Environment.dome`), the same texture, tone mapping and colour space, no cube map at all. Eight region skies compared before and after in software GL: same nebulae and orientation. Not measured: GPU time of the sky bake, real link and decode times on a phone.
## Graphics pass 12: haze, grade and theme

Matched to the reference shot: one cool steel-grey mood with teal and amber as the only accents.

- Fog is a dark steel haze (`#25323f`, density 0.0072, was near-black 0.0042), so far rock fades up out of the dark.
- The sky's floor is lifted to a dark blue-grey, and every palette is pulled 40% toward steel grey (the regions keep their hue).
- Rocks: cooler charcoal basalt, less warm cast; the far-off kind tint on basalt is halved.
- Post: saturation -14% and contrast +6% before tone mapping (Medium and High; Low has no composer). Faint star layer dimmed.
- Debris: 800 chips (was 560) on High, 480 on Medium (was 360), Low unchanged at 160; darker and cooler. Cost is one instanced draw, but phone frame rate is not measured here.
- Gate: a soft teal haze sprite behind the ring, and light materials (strips, lamps) are unfogged so the neon stays sharp at range.
- Wayward: paint moved from copper-orange toward ochre gold, with darker frames, as in the reference hauler.

## Graphics pass 13: light and rock surface

Close-up against the reference rock showed flat light and a smooth surface.

- The sun is lower (about 25 degrees, was 40), near neutral white, a touch stronger, and the sky fill is cut (0.58 to 0.36), so rocks get a lit face, a dark face and long relief shadows.
- Rock shader: scoured pits (dark inside, pale rims) and pale bare edges on sharp crests, in the existing noise (no new textures or geometry).
- Debris chips are lighter so their lit faces catch the sun; the star layers are finer and dimmer.
- Cost: a few more noise reads per rock pixel. Phone cost is not measured here.

## Graphics pass 14: engines, plume and shield ripple

- Nozzles (`wayward.ts`): each drum's throat is stepped inward by three dark rings at falling radii in front of the glow, ten armoured petals sit on the lip, with a few pale ticks. The glow disc is smaller and dimmer (it was a flat bright disc). A sloped stern fairing takes the hull's aft flank down onto each drum housing, with a small amber lamp. The model is now 39k triangles (was about 36k).
- Plume (`ships.ts`): the single cone is now a bell (a slight swell past the throat, a long taper) plus a second narrow hot core with shock diamonds. Streaks and wisps drift astern and build with distance; length and brightness follow the throttle as before, and each drive breathes on its own beat within a few percent. Same two meshes per drive and shared geometry; colours still come from the engine's core and bell. Plume starts at the exit lip, halo slightly smaller.
- Shield: there is still no standing bubble. The hit flare now ripples out from the side the blow came from (a bright spot and a ring over the lattice, bending it as it passes). The hit events carry an optional source position (`fx`, `fz`) for this; it changes no rule. A hit with no known source flares as before.
- Bench: `tools/ship.html?view=three&hit=30&age=0.2` freezes a flare from a bearing.
- Not measured: phone frame rate (the plume shader does a few more sine reads; geometry is small).

## Graphics pass 15: cargo, maintenance lights, lighter lattice

- Wayward: a layered container stack on each shoulder (three bays a side, a strapped lower tier and a shorter upper one), small orange maintenance lights in pairs by the hatches, stern and flanks (a dull orange under the bloom line, new `orange` material), and the stacks stay below the spine's tallest modules, so the silhouette and hit size are unchanged.
- Plume seen end-on: the bell and core keep a floor of brightness when viewed down the axis, so the flame stays readable from directly behind.
- Shield hit: thinner hex lines and lower weights; the field reads lighter.

## Graphics pass 16: background objects

The things that are drawn but never flown: the sky's far works, the situation props, the dead hulls in the space layer, and the capital ships.

- Far works (`farworks.ts`): the ring station is now 24 habitat blocks with lit window rows, docking arms, solar wings, two inner rings, a banded hub and a lit mast. Fleet hulls get their design lamps as real lit boxes. The hulk is torn open at the stern (ribs, spars, peeled plates, a few lumps), kept small beside the hull. The colours were too dark to read (the hull key was mapped to the darkest paint); they are lighter, with a faint cool lift on the shaded side, and plating grain is set per build (a station is built in plain units, a hull in hull units).
- The shapes and their occlusion bake are built once a session and re-skinned per sky. The earlier drop of the bake (about 300 ms per sky) is not undone: a new sky costs about 10 ms to re-skin and merge. First build (title warm-up) is about 40 ms for two works. Triangles: station 12k, fleet 12k, hulk 4k (it was 21k for the set).
- Site props (`site.ts`): all baked with occlusion (cell 0.4), windows on the settlement, foundry and rig, the wreck rebuilt as a real broken ship (lofted fore half, tear with frames, a stern adrift), the yard holds a lofted hull. Built when the stage changes: 30 to 110 ms on this machine, 1.3k to 5k triangles.
- Dead hulls (`space.ts`): plating cut three times finer (they are drawn 26 to 56 long on a one-unit model), baked occlusion (cell 0.09), a faint cool lift so a hull turned from the sun is not a hole. Five hulls built behind the title, about 40 to 110 ms each here.
- Capital ships (`enemies.ts`): their own metal at 2.6 times the fighter's plating grain and a little more wear, so the plates read as panels. Built the first time one arrives.
- Benches: `tools/farworks.html`, `tools/sites.html`. Shots in `/mnt/project-files/graphics-research/background-objects/`.
- Not measured: phone frame rate and memory (the added triangles are small; the plating shader is the one already in use).

## Graphics pass 17: the port

- `buildPort` (`breakout.ts`): pressure spheres in cradles and capsule tanks with bands and manifolds (were plain drums), a lit habitat ring with window decks, a control drum with a window band, docking arms with clamps, fenders, floodlight poles and hazard stripes, a cargo yard of corrugated containers, vent stacks. Windows use their own small, warm material (under the bloom line) so a lit deck reads as windows, not lamps. The beacon, damping ring and docking ring are unchanged.
- Baked occlusion (cell 0.6). Built once when the sector view is made: about 250 ms on this machine (about 40 ms of it geometry, the rest the bake), 13.4k triangles (was about 4k). A phone will take longer; not measured there.
- Bench: `tools/sites.html?prop=port`.

## Graphics pass 18: the singularity

- `singularity.ts`: the anomaly (hazard event) and the gravity well (space feature) share one black hole drawn as a single camera-facing quad and one shader: a hard premultiplied-black horizon that eats the stars behind it, a thin photon ring, a tilted accretion disc (hot white inside, violet outside, brighter on the approaching side, streaks that turn faster inward) and the far side of the disc bent over and under the hole. Violet and teal, never red.
- No scene read and no distortion pass, so the cost is one quad of fill and the look is the same on every tier, phones included. The starfield is not bent; the bent disc and the dark horizon carry the read.
- The anomaly's flat rings are gone; two faint flat rings (radius 14 and 19) stay on the gravity well as pull-radius cues. The old core, photon torus, halo and three rings of the lens feature are removed.
- Bench: `tools/sites.html?prop=singularity`.
- Not measured: phone frame rate (the quad covers a modest screen area; the fragment shader is about 4 noise lookups).

## Graphics pass 19: capital ships

- `capitalDesign` (`hulls.ts`): a boss is the fighter's design drawn about five times larger, so it gets a second pass of detail added to the same kit before the bake: the Custody cruiser carries hangar mouths with lit slits and hazard bars, two heavy spine turrets, point-defence mounts, hull numbers, cable runs, radiator fins and an antenna farm; the Gutter strike ship a boom crane, welded scabs with bolts, floodlights and a slung grab; the Office cruiser lit lines along its crescents, recessed gun housings, fins and one tall antenna; the Voice grinder frame ribs on every edge, chimney stacks and pipe runs.
- Built the first time a boss arrives, as before. Triangles per capital: lancer 8.1k, raptor 3.9k, warbird 3.4k, drone 6.3k (the plan's cap was 25k). The Thren web layer has no capital pass.
- Bench: `tools/enemies.html?view=capital&only=hulls&kind=lancer|raptor|warbird|drone&r=6` (logs the triangle count).
- Not measured: phone frame rate. The far fleet's hulls were not changed in this pass (they already carry real lit lamps from pass 16).

## Graphics pass 20: relic, curtain, veil and convoy

- Relic (`monuments.ts`): built from the kit and baked once: a stepped plinth, five twisted hex sections in worn cut stone with bevelled caps, grooves and cut bands down every face, a narrow cold channel with dashes on alternate faces, lit joints, a crown of prisms. Its lights are unfogged, so the seams keep their colour at range while the stone goes into the haze. The shard above it now has three smaller shards turning about it. About 4.6k triangles.
- Curtain: two layers of folds drawn with a new `curtainTexture` (a hard bright lower edge, rays thinning upward, soft sides), each fold shimmering slowly, instead of 22 vertical glow sprites. 44 sprites (was 22).
- Veil, static, storm, shroud: 12 fine drifting motes at different depths and speeds inside each bank (sprites only), so the cloud has volume.
- Convoy: nine real haulers (spine, cargo pods, bridge, lit window row, drive glow), 26 to 34 units long at 3.3 km, in the sky layer with the hull unfogged. About 350 triangles each, cloned from one build.
- Bench: `tools/sites.html?prop=relic` and `?prop=convoy`.
- Sprites per feature stay under the shared cap (220). Not measured: phone frame rate.

## Graphics pass 21: slipway, lanterns and derelict

- Slipway (`monuments.ts`): four lattice gantry towers on rails (legs, rings, cross-bracing in every bay on every face, decks, lamp masts), a travelling crane on the bridge, and an unfinished hull on the stocks (keel, 11 ribs, stringers, the stern end plated, cradle blocks, work lamps on poles, stacked plates). Lamps are unfogged. Built once, at the title warm-up with the other space models (`prepareSpace`): about 310 ms here, 20k triangles, almost all of it the occlusion bake. It is only shown when the ship is within 700 units. A phone will take longer to build; not measured.
- Lanterns: each of the nine buoys is now a small designed object (ballast, cage with rings, a lit lens, solar wings, mast with a beacon, a tether and weight), 1.2k triangles, cloned from one build. The glow sprite and the blink stay.
- Derelict (`enemies.ts`, `hazards.ts`): the hull is the Custody cruiser's capital design (hangars, turrets, antennas) in cold, worn metal, with a red beacon lamp that blinks and six drifting puffs of gas venting from a breach. Seven sprites, only while the event is live.
- Dead hulls in graveyards were already lifted in pass 16 and are unchanged.
- Bench: `tools/sites.html?prop=slipway|buoy|derelict`. Not measured: phone frame rate and phone build times.

## Graphics pass 22: bent stars, breached hulks, fleet detail and fog response

- Bent starfield (`singularity.ts`): a ring of stars is drawn in the same shader at the places the hole would put their images (a source position pulled in by the Einstein radius), stretched along the ring and brightest near it. It is a procedural field added over the real sky, which is not read, so there is no distortion pass and it costs one hash and a few multiplies a pixel on every tier, phones included. The real stars behind the hole are still eaten by the horizon.
- Breached hulks (`deadDesign` in `hulls.ts`): each dead hull is cut open on its top deck: a scorched recess, eight ribs with broken top bars, peeled plates, hanging cable and one cold lamp. Built into the kit before the bake, so the cost is the existing hulk build (a few hundred extra triangles each).
- Far fleet (`farworks.ts`): fleet hulls use the capital designs (hangars, turrets, antennas); the fleet work is 15k triangles (was 12k).
- Fog response (`thinFog` in `monuments.ts`): a material takes only a share of the scene fog. Relic stone 35%, slipway steel 50%, dead hulks 60%, lantern hulls 60%, so each keeps its dark shape and contrast at range instead of fading to one tint. Lights were already unfogged. The sky-layer works (fleet, station, convoy) stay fully unfogged.
- Not measured: phone frame rate.

## Pass 8: the first seconds of Arcade

Reported: the game feels slow for the first three or four seconds after Begin. Measured the CPU side only (draws stubbed so the software renderer's fill does not hide it; 568x320, dev server, Medium): `Begin` to the first frames.

| Cause | Change | After |
|---|---|---|
| Arcade makes a new sky every run and the title draws nothing, so the sky bake (planet, far works, cube dome) landed on the first frame of play | `Sector.stageSky`: the sky is painted behind the title when Arcade is picked (and after a difficulty change), and the world is restarted as Arcade then, not on Begin | first frame 116 ms to 46 ms of JS (the sky share, 46 ms plus the far works, is gone) |
| Two shader programs still linked after Begin: the sun's depth pass for the Wayward's hull parts (one with the alpha-tested plates). The warm frame never reached them: the sun sits at the origin until the first real frame, so its shadow camera culled everything | `warmFrame` places the sun first, shows the hidden pools and the throwaway hull gallery (casting), gives empty instanced pools one instance for that frame, and draws once through the chain; the hidden bulwark proxy casts too, so the depth program for the first bulwark (met when the first wave arrives, 3 s in) links early | programs compiled after Begin: 0 (was 2, on Low none). Buffers and textures of the hidden pools and the gallery are uploaded behind the title too |

**Not measured here:** the GPU. The sky bake and the first draw of every hull, plus real link time, are phone costs; the CPU numbers only show the work moved off the first frame. Trade-off as before: a very fast tap on Begin can wait for the end of the warm-up. Real device: the first four seconds of an Arcade run on a phone, and the title's own load.

## Pass 9: Chrome's first minute, and the road's flag sums

Reported: much worse in Chrome than Safari, worst in the first minute. Nothing in the 2026-10-30 merges touches the renderer (checked: sim steps 0.05 to 0.08 ms on the road, layout and style counts equal to before #385, heap equal after a forced collection), so this pass takes the two older, safe costs found:

- The HUD's glass blurred the live canvas under every box each frame (`backdrop-filter`, about 6 px). A phone already went without it; the desktop now does too, with the fill a little darker. Pop-ups keep their blur (the game is paused behind them).
- `derive()` (`sim/evidence.ts`), run every step on the road, copied the flag set dozens of times: 100 to 360 us a step, now 20 to 34 us (`sim/threads.ts` reads a set as it is).

**Not measured:** Chrome's GPU time. If it is still slow, try `?quality=low`, and `?nospace` in the address bar and a DevTools Performance recording of the first 60 s.

## Pass 10: the Story's first system (2026-11-06)

Reported: "the first system loading isn't working great" in Story mode. Measured by launching a new Story journey in headless Chromium (software GL, 568x320, Medium): the first frame took 580 to 770 ms and linked three shader programs. Causes, all in the first frame after Begin (Arcade was already staged, the Story was not):

| Cause | Change | After |
|---|---|---|
| The Story's sky (bake, cube map, far works) was painted on the first frame | `Sector.stageSortieSky`: while the difficulty is chosen after "New journey", and behind the title when a saved journey is the first row; not for the system after a jump (its sky turns with the ship's heading) | `setSky` is off the first frame (was 150 to 165 ms of JS) |
| The storm cell, rift and black hole shaders are made per sky and freed with it, so a sky with one linked it again, in play | `Phenomena` keeps one hidden copy of each for the page's life | 0 programs linked after Begin from these |
| `kit.ts` put the hull scale and bump strength in the program cache key, though they are uniforms: every hull size (the company's big ships and yard) was a new program, first linked when it came into view | scale and strength left the key | programs 97 to 82; 0 linked after Begin |

First frame 580 to 770 ms became about 150 ms; no program is linked after Begin.

**Not measured:** a real phone or GPU, and the Continue path on a saved journey (same code, not timed).

## Pass 11: arriving after the first jump (2026-11-06)

Reported: still "a little bad" after the first jump. Measured by flying the Story's first jump in headless Chromium (software GL, 568x320, Medium) and counting shader programs per frame:

| Cause | Change | After |
|---|---|---|
| Ned's yard made its four point lights when it was built, on arrival, and hid them while it was not due. A hidden light is not counted, so the scene's light count went 6 to 10 and **every lit material linked again** (about 30 programs: rocks, hulls, the Wayward's paint) a few seconds into the system | the four lights exist from page start and the group is always visible (intensity 0 does the work) | programs after arrival: 84 flat (was 84 to 114); no relink |
| The first frames of a new system (sky bake, station and hull builds, texture uploads) ran in view | `settle()` in `main.ts`: after a jump the world takes 12 idle steps unseen, the sector builds, every program is compiled and drawn once (rounds, until none is new), all behind the jump's veil with the world held; the veil then fades over 0.7 s | the first-frame cost happens under the veil, not in play |

**Not measured:** a real phone or GPU. In software GL the first frame still takes about 7 s, now under the veil; the real cost is far smaller but not known. The hold adds that time to the jump on a slow device.

**Since 24 December 2026** (`ui/veil.ts`): that hold was the "whiteout after the first jump". It was capped at 20 s, all of it a flat pale screen. Now the cap is 4 s (`SETTLE_MAX`), a hold past 0.35 s sinks to dark space (`#warp-dim`, a CSS transition, so it runs on the compositor while the page links shaders), and a veil left fully up for 1.5 s while the world flies comes down whatever held it. Measured in software GL at 1280x720, 568x320 touch and reduced motion: the veil clears every time; a single frame that compiles synchronously can still outlast the cap, and that time is now dark, not pale.

## Pass 12: the phone readout (`?perf`)

The cloud has no GPU, so the cost on a phone has to be measured on the phone. Add `?perf` to the address (a branch preview or the live game) and a small panel opens top left:

- **fps, frame, worst, slow:** the wall-clock interval between frames over two seconds; "slow" is the share of frames over 20 ms (below 50 fps).
- **cpu:** our own work per frame, render submission included, simulation excluded.
- **gpu:** the frame's GPU time from `EXT_disjoint_timer_query_webgl2`. Most Android Chrome has it; iOS Safari does not ("n/a"), so on an iPhone read fps and use the switches.
- **draws, tris:** every pass of the frame counted (shadow, scene and post), not only the last.
- **Low, Medium, High:** pin a tier (the governor stops judging).
- **Switches:** each takes one layer out of the frame until pressed again. Post (no bloom, grade or edge smoothing), Shadow (the sun's shadow map is not redrawn), Sky (the nebula dome), Stars (stars, far worlds, sun, the deep, dust), Rocks (drawn only: they still collide), Debris, HUD (hidden), ½ res (half the drawing size).

How to read it: fly a minute in a busy field, note fps, then press one switch at a time. The switch that moves fps most is where the phone's time goes. If ½ res moves it most, the phone is fill-bound (the post chain and the sky); if Rocks or Shadow does, it is geometry. The first second after Post or a tier switch hitches (shaders link again); the readout restarts its window on every press.

Counts at 844 x 390 (3x), Medium, Arcade at cruise, software GL: 122 draws and 206k triangles; Post off 105 draws, Shadow off 108 draws and 156k triangles, Stars off 89 draws, Rocks off 106 draws and 169k triangles.

## Pass 13: fewer full-screen passes, sky behind the solids

From the plan of 2026-11-14 (phone fill rate is the limit; a Medium frame was about 20 full-screen or part-screen passes).

| Change | Passes or pixels saved | What you see |
|---|---|---|
| Bloom blurs over 5 levels, not 8 (`post.ts`) | 6 small passes a frame, every tier with a post chain | Same glow: in an A/B of one frame on High, 10% of pixels moved, by at most 25 of 255 (the faint outer halo) |
| A phone (coarse pointer) on Medium smooths edges with FXAA after the tone map, not SMAA | 2 full passes (SMAA takes 3, FXAA 1) | Edges a little softer on phones; desktop keeps SMAA |
| The nebula dome draws last of the solid things (`renderOrder` 1000, was -1000) | The sky's shader no longer runs under rocks, hulls and planets | None: the same frame drawn both ways is identical to the pixel (with a black hole and with a rift) |

Not done, after a look: culling the far group (sun, planet, far works are 30k triangles; a phone's cost there is fill, and fill off screen is already free) and trimming the sun's glare and lens ghosts (the ghosts only show when facing the sun, and are small). A/B frames in `/mnt/project-files/perf-pass/`.

**Not measured:** the phone. With `?perf` (pass 12), Post on and off before and after this pass is the check.

## Pass 14: a Phone tier, and a governor that climbs

The owner chose not to run `?perf` on a phone (2026-11-16), so this pass is set from what can be measured here. **Not measured on a real device:** frame rate, GPU time, heat, battery, or whether the Phone tier's softer picture is noticed on a phone's screen.

**The ladder** is now Low, Phone, Medium, High (`render/quality.ts`). Phone is Medium's look (bloom, grade, colour mood, sun shadow 512, FXAA on touch screens) at one pixel per CSS pixel, without the sky's moving detail tile, with 320 debris chips. Before, a phone that struggled fell from Medium straight to Low and lost all glow and the grade at once.

| Tier, at 844 x 390 (a 3x phone) | Drawing size | Draws | Triangles | Software raster time a frame |
|---|---|---|---|---|
| Low | 844 x 390 | 96 | 116k | 187 ms |
| Phone | 844 x 390 | 138 | 188k | 265 ms |
| Medium | 1055 x 487 | 136 | 203k | 424 ms |
| High | 1266 x 585 | 137 | 241k | 800 ms |

Software raster time is SwiftShader's (the CPU drawing the GPU's work) through the readout's GPU timer, the median of six two-second windows in Arcade. It is not a phone's time, but it scales with pixels shaded, which is what limits a phone: Phone costs about 62% of Medium.

**Where a device starts:** a touch screen on Phone, a computer on High, or wherever this device settled last time (`wayward.tier` in local storage, kept 14 days).

**Climbing:** after 30 s of frames that keep up with the display (smoothed interval under about 18 ms, steady) the governor asks for the tier above. The page makes the change only while the world is held (a pop-up or the pause card, not the bay or a jump's settle), with the usual warm-up of new shaders. A tier it then has to leave becomes the device's ceiling and is not tried again, so the picture never flickers between two tiers; a steady 30 fps cap and a jittery frame never count as room. Down steps are as before (3 s under about 48 fps, at once). `?quality=` and Battery saver still pin a tier.

Trade-off: a phone that could run Medium spends its first half minute and first pop-up on Phone. A phone that can't spends at most 3 s too slow, once, on the step it tried.

Shots: `/mnt/project-files/perf-pass/tier-phone-phone.png` and `tier-phone-medium.png` (different skies; the run picks its own).

## Pass 15: lean meshes and a governor that breathes (2026-11-23)

Since pass 14 the far rocks, the backdrop and the field went to full detail (the space distance pass), and tiers never changed meshes, so a phone drew nearly three times the triangles: Phone 188k to 543k, Low 116k to 367k (Arcade, 844 x 390).

**Lean meshes** (`render/lean.ts`): decided once, before the sector is built. On a touch screen, or a device that starts at Phone or Low, rock meshes are built at about half the detail: field rocks 8 subdivisions (was 11), bulwarks 14 (22), the backdrop 2 (4), the sky's 150 far rocks 3 (7). A computer keeps full detail on every tier. A phone that climbs to Medium keeps the lean meshes.

**Breathing** (`QualityGovernor`, `breathe` on touch screens): when frames run slow, a phone first draws at 85%, then 75% of the tier's size, and only then drops a tier (which starts again at 100%). At Low with nothing left to give it holds an even 30 fps for the session (`thirty`), rather than juddering between 35 and 50. With room it gives the size back first, at the same quiet moments as a tier. A change of size only resizes the canvas: no shader work.

| Arcade at 844 x 390, touch | Draws | Triangles |
|---|---|---|
| Phone, before | 147 | 543k |
| Low, after | 104 | 220k |
| Phone, after | 133 | 289k |
| Medium, after (lean) | 132 | 311k |
| High, after (lean) | 163 | 354k |

The Story's first system on Phone, after: 190 draws, 400k triangles; the rest is the far works and stations, which the rendering thread owns.

`node tools/phone-bench.mjs` (with the preview on :4179) prints this table for Arcade and the Story; run it before and after any change to what a frame draws. Already true and checked: shaders for the starting tier compile behind the title (`Sector.warm`); scene textures are about 16 MB, so memory is not a phone risk.

**Not measured:** a real phone. Triangles and draws are what a phone pays for and what this cloud can count; frame times here are software rendering.

## Pass 16: blocky on phones (2026-11-24)

The user said the game looked blocky. Audit, in order of the brief:

- **Resize.** Fine. A ResizeObserver on the canvas refits the renderer, the camera's aspect and the composer
  (`main.ts` → `fitRenderer` → `sector.resize` → `post.setSize`, which sizes to the drawing buffer).
- **Drawing size.** The cause. Phones (coarse pointer) start on the Phone tier, whose `dprCap` was 1: on a 3x
  iPhone in landscape the scene drew at 750×342 and the browser stretched each pixel three times, with only FXAA
  to soften it. The breathing governor could take it to 0.75 of that. Desktop High draws at dpr 2 and was fine.
- **Post.** Fine. The composer's targets follow the drawing buffer; only the bloom runs at half size, which its
  mipmap blur hides.
- **Antialiasing.** Low had none at all (`msaa: false`, and Low skips the post chain).
- **Textures.** Fine: mipmapped, linear, anisotropy 4–8 on the plating; the sky bake is 4096. Nothing to gain.
- **Geometry.** Lean meshes on phones: the backdrop rocks at icosphere detail 2 (about 180 faces each) and the
  sky's far rocks at 3 showed facets on their outlines. Near rocks and hulls are dense enough.
- **Shadows.** The Phone tier's 512 map over a 76-unit window stepped visibly along the hull.

Fixes, kept small:

| Change | Before | After |
|---|---|---|
| Phone `dprCap` | 1 | 1.5 (3x iPhone: 750×342 → 1125×513) |
| `SCALES` (phones breathe down) | 1, 0.85, 0.75 | 1, 0.85, 0.75, 0.67 (1.5 × 0.67 ≈ 1, the old size, before a tier goes) |
| Phone shadow map | 512 | 1024 |
| Low canvas MSAA | off | on |
| Backdrop rocks, lean | detail 2 | 3 |
| Sky far rocks, lean | detail 3 | 4 |

A phone that can't keep up still ends where it was before (about one pixel per CSS pixel) by breathing, then
drops a tier as before. Measured in the cloud (software WebGL, iPhone 13 landscape emulation): buffer 1125×513
@1.50, 451k triangles. Not measured: the real GPU cost on a phone; 2.25x the pixels is the main cost and the
governor is what pays for it. Shots: `/mnt/project-files/vfx/blocky/`.

## Pass 17: the main thread, frame by frame (2026-11-27)

A frame bench, then the HUD's browser work, which was the biggest single cost.

**The bench** (`node tools/frame-bench.mjs`, starts its own dev server). The scripted pilot flies a busy Arcade
run and the Story's first system through the real renderer and HUD, one step a browser frame, with
`Math.random` seeded. It splits each frame into the sim step, events, scene updates, three.js's submission and
the HUD, and a trace adds the browser's style, layout and paint, garbage collection and the worst frames. GL draws
are stubbed by default (software WebGL would swamp the numbers); `--gpu --nostub` times the software raster
instead, and `--freeze --shots` takes identical frames to compare pixels. The sim is cheap (0.1–0.2 ms a step).

**Found** (CPU profile and invalidation trace, 1600 × 900 High):

- `html:has(#comms:not([hidden])) #pause` made every HUD text or class change restyle every `div` and `p` on the
  page: 3 ms a frame on average, spikes up to 125 ms. Now a sibling selector (`#comms:not([hidden]) ~ #pause`),
  same rule, same result.
- `Sector.project` (every marker, every frame) and the radar read the canvas's `clientWidth`, which forces a
  layout after each DOM write: 18% and 13% of the JS profile. Both keep the size from their resize now.
- Restarting a CSS animation read `offsetWidth` (a forced layout) on every hit flash and lock tick. `ui/replay.ts`
  takes the class off and puts it back on the next frame instead, so a flash starts one frame (16 ms) later.
- Threat markers rewrote `className` every frame; now only when it changes. Debris used `Math.hypot`, which
  allocates in V8 (17 MB in 30 s); now `Math.sqrt`.

**Measured** (45 s, paced at 60 fps, draws stubbed; mean | p99 in ms; before → after):

| Run | HUD | Style | Main thread total | Frames over 8 ms |
|---|---|---|---|---|
| Desktop Arcade | 3.32 \| 9.10 → 0.98 \| 2.90 | 3.11 \| 7.43 → 0.92 \| 1.94 | 8.07 \| 16.4 → 5.39 \| 10.9 | 1,150 → 113 |
| Phone Arcade (844 × 390 @3) | 2.20 → 0.98 | 2.16 → 0.72 | 5.98 \| 13.5 → 4.61 \| 10.1 | 395 → 52 |
| Phone Story | 1.39 → 0.60 | 1.23 → 0.33 | 5.19 → 4.11 | 116 → 29 |

Desktop Arcade frames over 16.7 ms: 22 → 2. Forced layouts a frame: 1.54 → 0.81. Garbage is about 17 MB/s from the
game itself (three.js's uniform setters, debris, radar colour strings): a later pass.

**Not measured:** a real device. These are main-thread times in a cloud browser; a phone's CPU is slower, so the
saving there should be larger in milliseconds, but nobody has timed it.

### Pass 17, part two: the GPU skips work that adds nothing

Software WebGL can't time a real GPU, but it does rasterise every pixel, so `--gpu --nostub` gives a relative
measure of fill cost, and `--freeze --shots` gives identical frames to compare pixels.

- **Dark point lights.** The scene keeps about ten point lights (the blast pool, yard lamps, the ship's lamps) at
  intensity 0 when unlit, so the light count never changes and no shader relinks (pass 11). Each still ran its
  whole lighting sum on every lit pixel. `render/lightskip.ts` wraps the loop body in a test on the light's colour,
  a uniform, so all pixels take the same branch and a dark light adds exactly what it did before: nothing. In a
  busy Arcade frame 8 of the 10 were dark.
- **Sun shafts** (Medium and High) are a full-screen pass of 22 reads a pixel. With the sun out of view it adds
  nothing (`uOn` 0), so the pass is switched off for that frame.
- **Idle effect pools.** Sparks (1,800 slots), debris and the flame and smoke puffs walked every slot, uploaded
  their buffers and drew zero-sized points on every frame, alive or not. Each pool now sleeps, hidden, when nothing
  in it is alive, and wakes on the next emit. The warm-up still draws them once behind the title.

| Software raster, one frame, 1600 × 900 High | Before | After |
|---|---|---|
| Arcade (two base runs) | 2,483 / 2,382 ms | 1,997 ms (about −18%) |
| Story's first system | 1,836 / 1,631 ms | 1,407 ms (about −14%) |

Pixels (frames 20 and 44, Arcade and Story): two base runs match exactly; before against after, 29 to 60 of 5.76
million channel values differ, by 1/255 at most (rounding in a different instruction order); the idle pools alone change none. Idle pools on the CPU
side: about 0.5 ms a frame less on the phone runs, within noise on desktop.

**Not measured:** a real GPU. The saving is in fragment work, which is what phones are short of, but its size on a
phone is a guess until someone plays the preview.

### Pass 17, part three: no program switches in a frame

`--switches` logs every draw where three.js changes a material's program. Before: about 7 a frame in Arcade and up
to 15 in the Story, each one rebuilding the material's parameters and cache key (the biggest garbage three.js made).

- **Glow drawn once** (`render/singlepass.ts`). three.js draws a transparent double-sided material twice, back faces
  then front, switching its side in between. For added light with depth writes off the order doesn't matter, so a
  material that is additive, writes no depth and never reads its normals or facing now draws in one pass. Checked on
  every draw, so a material that changes later (hulls fading) is never caught out.
- **Depth for instanced casters** (`render/casters.ts`). The sun's shadow pass shared one depth material between
  instanced pools and plain meshes, which need different programs. Rocks, shards and hulls bring their own copy.

After: no switches in either run. Pixels: identical to the bit in all four test frames (the shield's additive bubble
is in them). One catch for anyone comparing pixels: a new three.js material takes two values from `Math.random` for
its id, which moves the bench's seeded world, so the check held the sequence still around the two new materials.

| 45 s, paced, before → after | Garbage (with the pilot's) | GC runs | Main thread mean |
|---|---|---|---|
| Desktop Arcade | 20.1 → 17.6 MB/s | 41 → 36 | 5.53 → 5.41 ms |
| Desktop Story | 21.1 → 16.2 MB/s | 39 → 29 | 4.25 → 4.47 ms |
| Phone Arcade | 19.8 → 17.1 MB/s | 37 → 32 | 4.73 → 4.10 ms |
| Phone Story | 21.4 → 16.2 MB/s | 37 → 30 | 4.06 → 3.92 ms |

The frame times are within run-to-run noise here (the seeded worlds differ, as above); the garbage and GC counts
are the reliable part. Also a few fewer draws: a double-sided glow is one draw, not two.

**Shader links in play.** The bench now names any program linked mid-run (`linked in play:`). In 45 s of each of the
four runs, none: the warm-up behind the title covers everything these runs drew. The odd 20–40 ms frame left (about one
in 45 s) has no compile, GC or style work behind it in the trace; it may be the cloud machine, and only a real device
can say.

## Pass 18: a laptop at 19 fps on High (2026-11-27)

Reported on a laptop, Story, Ringhold: "sometimes slow to respond, juddery". The `?perf` readout: 19 fps, frame
51.8 ms, every frame slow, CPU 6.2 ms, tier High at 2878 × 1322 (a 1440 × 661 window at a pixel ratio of 2),
642k triangles, 371 draws. The CPU had time to spare; the GPU was drawing 3.8 million pixels a frame through the
post chain, so the game was fill-bound. At 19 fps two or three frames queue behind the GPU, which is the slow
response: the eye sees a turn 100–150 ms after the key.

**Why the governor kept High.** Three things, any of which can do it:

- Verdicts were counted in frames (180, plus 120 of grace after every pop-up): three seconds at 60 fps, but about
  16 s of uninterrupted flight at 19 fps. The Story's cards and calls often come sooner.
- A computer had no step between High at a pixel ratio of 2 and Medium at 1.5, then Phone, then Low (no bloom). Each
  step gave up part of the look and only a quarter of the pixels at most.
- A tier button in the `?perf` readout pins that tier for the session; the readout did not say so.

**Changes** (`render/quality.ts`, `render/post.ts`, `ui/perf.ts`):

- Verdicts and grace are in seconds: three seconds of frames, two of grace, at any frame rate.
- A computer draws smaller before it gives up a tier: `WIDE` scales (1, 0.85, 0.75, 0.67, 0.5) of the tier's
  pixel ratio, never below one pixel per CSS pixel, so a screen of ratio 1 drops tiers as before. Every effect stays;
  the 3D picture is softer at the bottom step (the HUD is HTML and stays sharp). A slow verdict goes straight to the
  size whose pixels would fit the frame if the frame were all pixels (the least it could need), not one step at a time.
  Past the bottom step it drops a tier at about the same pixel ratio. The size climbs back at a quiet moment after
  30 s with room, as tiers do; a size that proves slow after a climb is not tried again on that tier.
- Twenty stalls (frames over 100 ms) in a row count as measurements: one long frame is a tab switch, a run of them
  is a machine that slow (before, a GPU under 10 fps was never measured at all).
- Sun shafts skip their 22 reads on pixels they cannot touch (far from the sun on screen, or near): the same
  picture by construction (they added zero there).
- `?perf`: an Auto button, and the tier line says `auto` or `pinned` and the drawing size.

**Measured here** (software WebGL, Story, a 720 × 330 window at ratio 2, one frame, median of four; a CPU raster, so a
guide to fill, not a GPU's milliseconds): full High 924 ms; at ratio 1.5, 694 ms; at ratio 1, 376 ms. Taking one
layer out at ratio 2: post chain −24%, far stars −9%, rocks −6%, shadows −3%, sky and debris within noise. The
pixel count is the lever. A model of the reported laptop (6 ms fixed, the rest fill) settles at 60 fps on High within
seconds in `tests/quality.test.ts`.

**Not measured:** a real laptop GPU. The model assumes the 52 ms frame is almost all fill; if part of it is fixed GPU
work (the 4096 shadow map, triangles), the governor takes a further step, then Medium at about the same pixel ratio.

## Pass 19: still about 19 fps on Low (2026-11-27)

A screen recording after pass 18 (Arcade, same laptop, a MacBook Air going by its name): 14–20 fps in flight on every
tier, Low at one pixel per CSS pixel included, and 60 fps on the title (which draws no 3D and no HUD). The frame barely
changes with the tier, so the 3D picture's pixels are not what holds it back on this machine; something that costs the
same on every tier is.

**Found** (cloud, `?quality=low`, a 1440 × 661 window at ratio 2, GL draws stubbed, Chrome's layer tree and trace):
the HUD was one composited layer the size of the screen, and the marks, brackets and pointers that move every frame
were painted into it, so the layer repainted every frame (77 paints in 60 frames), corner pools and text with it, at
the screen's full density. `#world` (the moving marks) now has its own layer (`will-change: transform`): the HUD's
layer paints 0 times in 60 frames, `#world` alone repaints, and Chrome's raster work falls from 77 to 25 ms a second
in Arcade (16 to 7.6 in the Story's first system). Screenshots at desktop and phone sizes: the HUD's pixels are the same.

**`?perf` Test.** One button holds the tier and times the whole frame, then each layer off in turn and half size, about
three seconds each, and prints one line of frame rates; the readout also names the GPU the browser drew with. A layer
whose removal lifts the rate is the cost; nothing lifting it says the page or the machine.

**Not measured:** the laptop. Chrome's GPU raster of the HUD is a likely share of a cost that does not change with the
tier, but nobody has timed it on that machine; the Test line from it would say where the rest goes.

### Pass 19, part two: start at the size the device settled on

Reported after #640: better, but still slow, most of all at the start of an Arcade run. Since pass 18 a laptop mostly
moves its drawing size rather than its tier, and only the tier was kept between visits (`wayward.tier`), so every visit
began at full size: two seconds of grace and three of measuring at about 19 fps before the size came down. The kept
record now holds the pixels per CSS pixel the device last drew at too (`saveTier`, written on every move), and the
governor starts there (`startAt`). It still climbs back at a quiet moment when there is room. Not measured on the laptop.

## Pass 20: an Apple M1 at 9–15 fps on Low (2026-11-27)

A second recording, with pass 19's readout: Apple M1 (ANGLE over Metal, Chrome), Low pinned, 1439 × 661 at ratio 1,
about 100 draws and 250k triangles, our CPU work 5 ms, 9–15 fps, the GPU timer 100–150 ms. That GPU has room for
many times this; a frame that costs the same on every tier and leaves the CPU idle points at the GPU process waiting,
not drawing. Also reported: after the ship dies, the run report takes a long time to come.

**Slow motion below 20 fps.** The loop clamped a frame to 0.05 s (three steps), so under 20 fps the whole game ran slow:
at 12 fps, at 60% speed. That is part of "sluggish", and it stretched the 1.8 s death drift to about 3 s. The clamp is
now 0.1 s (six steps; a step costs about 0.2 ms), so the game keeps real time down to 10 fps; a stall longer than that
is still dropped. The death drift is 1.2 s (was 1.8).

**Buffers rewritten whole** (`render/orphan.ts`). Counting WebGL calls in an Arcade frame on Low: about 1,000 calls,
nothing unusual, except 58 `bufferSubData` a frame rewriting about 340 KB of vertex buffers in full (instance matrices
and colours, sparks, dust, streaks), most of them made with the static hint. Writing into storage the GPU may still be
reading makes a driver wait or copy; Metal through ANGLE is the likely place for that to stall. A rewrite of a whole
buffer now asks for new storage instead (`bufferData`, dynamic: "orphaning"), so nothing waits. Frames 20 and 44 of the
frame bench (`--freeze --nostub`, Arcade, Low): byte for byte identical with and without it.

**Not measured:** the M1. Orphaning is the standard cure for this stall, but whether it is this laptop's stall only the
laptop can say; the `?perf` Test line will show it.

## Pass 21: Safari 60 fps, Chrome 9–15, one M1 (2026-11-27)

The owner's `?perf` in Safari on the same MacBook Air: High, 1440 × 701 at ratio 1, 164 draws, 694k triangles, CPU 2.2 ms,
60 fps. Chrome and Brave (one engine) on the same laptop: Low, 9–15 fps. So the game is not too heavy for the laptop;
the gap is inside Chrome's GPU process. In the cloud's Chrome with every draw stubbed out, an Arcade frame costs about
3.7 ms of page work (script 2.4, style 0.3, layout 0.1) at 60 fps, HUD shown or hidden: the page is not the cost either.
Still not found: what Chrome on that Mac spends 70 ms a frame on.

**The helm and the picture out of step.** Reported as "the controls don't feel in sync with what's on screen". Every kill,
blast, shield hit, hull hit and rock hit held the simulation still for 30–60 ms (a hit-stop) while drawing went on. In
a fight that is several dead beats a second where keys do nothing, and at 10–15 fps each one ate half a frame of
movement. Now only the big moments hold (an elite or a cruiser going up, a broken bulwark, lost cargo, the death), and
nothing holds on a frame slower than 1/30 s. Shakes and slow motion for big kills are unchanged.

**Fewer page writes per frame.** Chrome (and any extension watching the page) does work for every attribute write,
changed or not. `classList.add`/`remove`, `hidden = true` and `setProperty` all write even when nothing changes. The
targeting layer and the HUD now write only on change (`toggle(name, on)`, `hide()`, `css()`): 19 writes a frame down to 7
in an Arcade fight on Low, the rest real movement of edge markers.

**Not measured:** Chrome on the M1. The `?perf` Test line run in Chrome would show whether any one layer holds the
cost, or none does (then it is Chrome's own compositing).

## Pass 22: the Test line from Chrome on the M1 (2026-11-27)

Two runs of the `?perf` Test in Chrome on the owner's MacBook Air (Arcade and Story, Low at 1439 × 661, MSAA on):

    all 19 · -Post 19 · -Shadow 20 · -Sky 17 · -Stars 19 · -Rocks 22 · -Debris 16 · -HUD 17 · -½ res 32 · bare 53 · empty 60
    all 17 · -Post 18 · -Shadow 18 · -Sky 18 · -Stars 21 · -Rocks 22 · -Debris 17 · -HUD 16 · -½ res 34 · bare 48 · empty 60

No one layer holds the time. Half size nearly doubles the rate; with no picture the page keeps 60. Fitting the first run
to "fixed + pixels" gives about 24 ms a frame that does not shrink with size and about 28 ms of pixels at full size:
both several times what an M1 needs (Safari draws High at this size at 60 fps). A GPU that is slow at everything
alike, in Chrome and Brave but not Safari. Not a translated (Intel) browser: the owner's Brave is the arm64 build
(Chromium 145 on macOS 27.0.1). A new macOS with Chromium's Metal path (ANGLE) is the likeliest place left; the
readout now also prints the browser's own architecture (`browser arm-64`, from client hints) so the next readout says.
Suggested to the owner: `chrome://flags/#use-angle` set to OpenGL, then the Test again.

**Low may draw a little smaller on a computer.** Low was held at one pixel per CSS pixel, so a computer that is still
slow there had nothing left. Low now steps down to two thirds of that (`LOW_FLOOR`, WIDE 0.85, 0.75, 0.67) before it
stops; other tiers keep the floor of one. From the fit above, about 27 fps instead of 17–19 on that laptop; a slightly
soft picture over a juddering one. Not measured there.

## Pass 23: Low to half size, then an even 30, on a computer (2026-11-27)

The owner can't run browser experiments, so the fix stays inside what their Test line measured: Chrome on the M1 drew
Low at 17–19 fps at full size and 32–34 at half. Low on a computer now steps down to half a pixel per CSS pixel
(`LOW_FLOOR` 0.49, WIDE down to 0.5), and once nothing is left, the governor holds an even 30 (`thirty`, as phones
already did) instead of a ragged rate. The kept record starts the next visit at the size it settled on. The HUD is page
text and stays sharp; the 3D picture is softer on that machine only. Safari on the same laptop stays on High.
Not measured on the laptop: the 30 is from the Test's half-size reading, not a run at this build.

## Pass 24: the rock shader on Chrome (2026-11-27)

The owner's Test in Chrome during a fight, Low at size 0.75: `all 19 · -Post 22 · -Shadow 24 · -Sky 25 · -Stars 22 ·
-Rocks 44 · -Debris 27 · -HUD 19 · -½ res 47 · bare 60 · empty 60`. Hiding the rocks more than doubles the rate: the stone
shader (`lavaRock`, every rock, bulwark, chunk and far rock) is the cost. It works out about 21 three-dimensional simplex
noises a pixel. Safari runs it at 60 on the same laptop; Chrome's Metal path runs this kind of arithmetic far slower.

**Same picture, less work.** A noise term faded to nothing (by `lod`, the stone one pixel covers, or by a uniform that
is zero for this kind of rock) is no longer worked out at all: the fine grain, speckle, crumble, the small craters and
pores on far stone, mineral inclusions on rocks that have none, and the geode's facets on any rock but a rich one.
Frames 20 and 44 of the frame bench (`--freeze --nostub`, Arcade, Low, laptop size): byte for byte identical.

**Low drops the finest grain** (`ROCK_FINE`, a shared uniform set by `Sector.setTier`). On Low the fine terms and the top
two octaves of the base noise are skipped: about 8 noises a rock pixel instead of 21. Low draws at a reduced size where
that grain is under a pixel anyway; in the bench frames about 2% of pixels change, by a shade. Other tiers unchanged.

**Not measured:** Chrome on the M1. The bench's scene has little rock on screen (the software timing moved 2%); the
owner's had a lot. From the Test line, rocks were about 30 ms of a 52 ms frame, so cutting their work by about 2.5×
should bring Low from 19 fps to somewhere in the thirties.

## Pass 25: start smooth, and a per-draw GPU profile (2026-11-27)

After pass 24 the owner's Chrome held an even 30 in a fight at Low, half size; the Test still put the stars and the rocks
at about a third of the frame each, and the first twenty seconds of a visit were worse. Those seconds were the governor
measuring again before it settled on 30: the kept record (`saveTier`) now holds `thirty` too, and a device that settled
there starts there.

**Profile** (`?perf`, `ui/profile.ts`): for 90 frames every draw is wrapped in a GPU timer query and the time is summed
by what was drawn (a shader's cache key, else the object and material kind, or a shader's first own uniform). One line
lists the eight dearest, ms a frame and draws a frame. Chrome and Firefox have the timer; Safari does not, and the line
says so. Queries split the GPU's work, so the sums run high; the order is what counts. Checked in the cloud with a
stubbed timer only (SwiftShader has none).

## Pass 26: a smaller size has to pay for itself (2026-11-27)

The owner's next Test showed the readout's own Test had been measuring the wrong thing: it pinned the tier, and a pin set
the drawing size back to full and dropped the even 30. Read that way, Low in Chrome on the M1 was 20 fps at full size and
24 at a quarter of the pixels: once the rock shader was cheap (pass 24), half size bought almost nothing and cost a
blurred picture. The owner said so too ("a large quality drop").

**A smaller size has to pay** (`quality.ts`, `PAYS`). On a computer, after a step down in size the governor compares
the new frame with the old once it has settled. If frames came less than 1.3× faster and still miss an even 30, the size
is put back and the tier is judged instead (on Low, that means the even 30 at the old size). A phone keeps its small
steps as before. Kept records from before this pass (`v` missing) keep their tier but are judged again for size.

**No climbing behind a panel.** The refit bay and the port hide the scene; those quick empty frames read as room, and
Chrome climbed to Medium in the bay, only to be judged slow again in flight. Frames with nothing drawn
(`Sector.drawing`) are no longer measured.

**Test measures what is in use.** It holds the governor still (`freeze`) at the size and tier in use, and lifts the
30 cap while it runs.

**Profile in shares.** Chrome on the M1 summed 769 ms a frame for a 17 ms frame: ANGLE times each query with its wait.
The line now gives each kind of draw's share. Its first reading: the hull shader (`kit-metal8`, 32 draws) first, then
plain unlit meshes, then rock. The hull reads its textures twelve times a pixel with anisotropic filtering at 8; Low now
filters at 2 (`kitAnisotropy`). Other tiers unchanged.

**Not measured:** any of it on the M1. The governor change is tested with modelled frame times (`tests/quality.test.ts`).

## Pass 27: a lower tier has to pay too; Low stops at three quarters (2026-11-27)

After pass 26 the owner's Chrome on the M1 ran well but looked blurry. Then the owner pinned High: 20 fps at full size
(2878 x 1322, every effect), the same as Low at one pixel per CSS pixel and close to Low at half (24). On that browser
the frame costs about the same whatever the tier: dropping tiers threw the look away for nothing.

**A lower tier has to pay** (`quality.ts`). On a computer a tier drop is judged like a size step (pass 26): if frames
came less than 1.3x faster and still miss an even 30, the governor goes back up a tier, restores the ceiling, and holds an
even 30 there. On the M1 that settles on High at full size, capped at 30. A device that really is short of pixels still
steps down as before. A phone is unchanged.

**Low stops at three quarters** (`LOW_FLOOR` 0.74, was half): where Low is reached, it is a little sharper.

**Kept records** are now `v: 3`; older ones are dropped, so each device is judged once more from the top. A kept even
30 now starts at any tier, not only Low.

**Not measured:** a whole visit on the M1 with this governor. Tested with modelled frame times (`tests/quality.test.ts`).

## Pass 28: a start-up screen while the quality is found (2026-11-27)

With passes 26 and 27 the owner's Chrome played well, but the first seconds of a visit still showed the governor at work:
a smaller size, a lower tier, then back. The owner asked for a loading screen in the game's theme instead.

**Start-up screen** (`main.ts` calibrate, `#calib`): on a device's first run, when nothing is kept (`keptTier`), an
"Initialising · Tuning ship systems to this device" screen in the reboot loader's style holds the world while the
governor judges on a shorter window (`quick`: 1 s verdicts, 0.3 s after a move). It lifts once a verdict comes with no
step waiting (`quiet`), at the least after 1.5 s and at most 9. A fast device sees it for about a second and a half; the
M1 in Chrome, which steps down and back twice, about six. Every later visit starts where the first settled, with no
screen. Not with `?quality`, the battery saver or `?dev`.

**Not measured:** how long the screen stays up on the M1; modelled in `tests/quality.test.ts`.

## Pass 29: a phone never draws under one pixel per CSS pixel (2026-11-27)

An iPhone screenshot from the owner (Arcade, landscape) looked very blocky. A phone's drawing scales (`SCALES`, 1 to
0.67) applied on every tier: on Phone (1.5 pixels per CSS pixel) the last step is 1, but on Low (1) it was 0.67, two
thirds of a pixel per CSS pixel, stretched three times over on a 3x screen. A phone's scales now stop at one pixel per
CSS pixel, so Low on a phone has no smaller size and holds an even 30 instead. Computers are unchanged.

**Not measured:** the iPhone's rate on Low at full size.

## Pass 30: the start-up screen on every launch (2026-11-27)

The owner: a game opened fresh played its first seconds badly ("low quality and buggy") and the start-up screen should
always show. It now comes up on every launch from the title (not with `?dev`) and waits for the game to be ready in two
stages, its line saying which:

1. **Bringing ship systems online**: the title's own warm-up (`sector.warm` and `warmFrame`, started behind the title),
   then warm rounds for what the launch made (`warmRounds`, shared with the jump's arrival). At most 6 s.
2. **Tuning ship systems to this device**: the governor judges real frames on its quick window. A device with nothing
   kept finds its tier and size; one with a kept setting confirms it in about a second.

It lifts once a verdict comes with no step waiting, at the least 1.5 s after launch and at most 8 s after the warm-up. A tap or key
meanwhile is ignored; the world is held throughout.

**Not measured:** how long it stays up on the owner's Mac or iPhone.

## Pass 31: only the start-up verdict is kept, and each launch tries one step better (2026-11-28)

The owner: Chrome often played worse once the game had been played before, even in the Arcade, and better in a private
window. A private window has no kept record, so it is judged fresh from High at full size. A returning visit started
from `wayward.tier`, which was written after every move in play, ceiling included. One heavy fight could drop a tier or
set the even 30, and that stuck for a fortnight: a lowered ceiling is never climbed past, and an even 30 never shows the
room to climb. Now:

- The record (`KEPT` 4, no ceiling) holds only the start-up screen's verdict. Moves made in play last the visit.
  Records of 3 are dropped, so the next launch is judged fresh, as a private window is.
- Each launch first goes back to that verdict (`restore`), whatever the last run's fights did, with every tier open.
- Behind the screen it then tries one step better (`probe`): off the even 30, else the size above, else the tier above
  (no higher than High on a computer, Phone on a phone). The first verdict keeps the step, or puts everything back. So a
  verdict from a bad moment heals by one step each launch, at the cost of one more verdict (about 1.3 s) behind the screen.

A private window also runs Chrome without extensions, which this cannot change.

**Not measured:** the owner's Chrome with and without a kept record.

## Pass 32: an iPad 10 (2026-12-11)

The owner tried the game on an iPad 10 and found it slow, and the steering twitchy; the look should stay. The iPad 10
has an iPhone 12's chip (A14) and about three times the pixels: on Phone it drew 1770 x 1230 (2.2 million), where an
iPhone 13 draws 1266 x 585. Every effect is paid per pixel, so the same look cost it about 3x.

- **Tablets** (`input/device.ts`): a touch screen at least 600 CSS pixels on its short side. An iPad counts even with a
  keyboard or trackpad (iPadOS says it is a Mac, and a trackpad makes the pointer fine), which would have started it on
  a computer's High at full size with full-detail rocks.
- **Pixel budget** (`render/quality.ts`, `TABLET_PIXELS` 1.3 million): a tablet's Phone and Medium draw at most that,
  never under one pixel per CSS pixel. iPad 10: 1.5 → 1.16 per CSS pixel, 1367 x 950, 40% fewer pixels, every effect kept.
- **Breathing floor 0.84** on those tiers (was 0.99): an iPad's CSS pixels are larger and it is held further off, so
  0.85 there is about as fine to the eye as a phone at one. Low keeps one.
- **An even 30 before Low:** a tablet at its smallest size whose uncapped frames would hold 30 (under 0.9 of a
  thirtieth) keeps the look at an even 30; if the capped frames then miss 30 by 15%, it drops to Low after all.
- **Play's verdict is kept on touch screens** (`main.ts` applyQuality): the next launch starts where play settled, and
  still tries one step better behind the start-up screen. Before, an iPad stepped down from the top every launch
  (about 3.5 s of stutter a step). Computers still keep only the start-up verdict (pass 31).
- **FXAA folded into the glow pass** on touch screens (`render/post.ts`): one full-screen half-float pass fewer, the
  costly kind on a tile GPU. It now smooths the HDR picture before the tone map, sub-pixel blend 0.5 so a spark stays
  whole; frozen-frame A/B at iPad size: mean difference 0.22/255, edges only.

| iPad 10 size, Story, Phone tier | Drawing size | Software frame (median) |
|---|---|---|
| Before | 1770 x 1230 | 1036 ms |
| After | 1367 x 950 | 705 ms |

`node tools/frame-bench.mjs --size ipad` benches the iPad view. Steering: a tablet's stick ring is 168 px (was 132, so
27% more thumb travel per turn), and a Steering setting (Gentle, Standard, Quick; `input/touch.ts` helmCurve) defaults to
Gentle on a tablet: half a push gives a fifth of the helm (Standard a third), a full push still turns hard.

**Not measured:** the iPad's real frame rate, heat and battery, and whether 1.16 pixels per CSS pixel looks softer on its screen.

## Pass 33: the Custody fleet rebuilt sleek (2026-12-15)

The Patrol fighter, Interdictor, Enforcer and Heavy cruiser are new designs (`hulls.ts`, THE SLEEK KIT): lofted bodies
with flush panels pressed onto their faces (`facetPlate`), blade wings, faired drives and fine cyan light lines, in
place of stacked boxes. One draw per material as before, no new textures or programs. Custody's coat wears less
(`HULL_LOOK.custody.worn` 0.45 to 0.16) and its dorsal fin row (`custodyMark`) is gone. The capital cruiser's extra
detail and the wreck's breach are refitted to the new hull.

| Hull | Before (tris) | After (tris) |
|---|---|---|
| Patrol fighter | 3,728 | 2,232 |
| Enforcer | 3,728 | 2,482 |
| Interdictor | 3,740 | 3,196 |
| Heavy cruiser | 6,410 | 2,979 |

Counts from the enemy bench lineup (`tools/enemies.html?view=lineup&faction=custody`). Close-ups at the chase camera's
angle: `?view=close&cam=-5.4,7.4,6.8&kind=scout&faction=custody`. Shots in `/mnt/project-files/enemy-look-plan/pr-custody/`.

**Not measured:** GPU time on a phone or a real GPU (software rendering here), and the capital's triangle count.

## Pass 34: the Gutter fleet rebuilt as hot rods (2026-12-15)

The Interceptor, Strike fighter and Hunter are new sleek designs (`hulls.ts`, THE SLEEK KIT), each lopsided and built
round one thing too big for it: the Interceptor's single oversized drive, the Strike fighter's twin hulls and ram
blade, the Hunter's harpoon lance. Rust and yellow panels, lighter wear (`HULL_LOOK.gutter.worn` 1 to 0.35). The
oversized crane that every Gutter hull carried as its mark now sits on the Mining barge only (`gutterCrane`). The
capital is the Strike fighter grown up (hangar under the bridge, raised bridge, turrets, radiators) and skips the
catwalks and deck clutter; the wreck's breach moved onto the big hull.

| Hull | Before (tris) | After (tris) |
|---|---|---|
| Interceptor | 3,980 | 1,182 |
| Strike fighter | 3,728 | 1,850 |
| Hunter | 4,026 | 1,626 |
| Capital (Strike fighter) | 5,412 | 2,612 |

Counts from the bench lineup and `?view=capital&kind=raptor&faction=gutter` (logs its triangles). The bench now also
hides its stray origin rock in the capital view. Shots in `/mnt/project-files/enemy-look-plan/pr-gutter/`.

**Not measured:** GPU time on a phone or a real GPU (software rendering here).

## Pass 35: independent traffic (2026-12-15)

Five new trader classes share the lanes with the haulers, barges and liners (sim `INDIE`: Courier, Tramp freighter,
Prospector, Gas tanker, Passenger liner), each its own clean hull (`hulls.ts` indieDesign), painted in one of five
owners' liveries picked by the hull's id (`look.ts` LIVERIES). Each class-and-livery pair is its own model, built the
first time one flies, so a busy port can hold up to 25 extra instanced batches; one draw per material each, as before.
The Ore hauler is rebuilt as a bulk carrier (flat deck, hatch covers, bridge tower aft) in place of the stacked pods.

| Hull | Tris |
|---|---|
| Ore hauler | 3,276 → 1,820 |
| Courier | 1,046 |
| Tramp freighter | 1,394 |
| Prospector | 1,422 |
| Gas tanker | 3,186 |
| Passenger liner | 1,996 |

Bench: `tools/enemies.html?view=lineup&indie=1` (every class in every livery), `?view=close&variant=tramp&id=3` (one
trader; the id picks the livery). Shots in `/mnt/project-files/enemy-look-plan/pr-traffic/`.

**Not measured:** GPU time on a phone or a real GPU, and the draw count of a full port on a phone.

## Pass 36: the Office fleet rebuilt as blades (2026-12-15)

The Ambush fighter is a flat kite of a blade and the Plasma cruiser a long spine with two crescent horns swept forward
round the plasma throat at its nose (`hulls.ts` THE SLEEK KIT: `officeKite`, `officeCrescent`). Both are near-black
with flat diamond sections, one sunken lens (`lens`), one cold hairline and drives as slots (`slot`). The crescent that
every Office hull carried as its mark is gone; the Freight liner keeps its monolith shape with flush panels and a cold
line down each chine. The capital adds hangar slits, chine lines, lenses and gun wells, no deck clutter. The Office's
paint is lifted a touch so the panels read against dark space (`HULL_LOOK.office`, wear 0.2 to 0.12).

| Hull | Before (tris) | After (tris) |
|---|---|---|
| Ambush fighter | 3,206 | 918 |
| Plasma cruiser | 4,634 | 2,876 |
| Freight liner | 2,072 | 1,285 |
| Capital (Plasma cruiser) | 5,018 | 4,152 |

Shots in `/mnt/project-files/enemy-look-plan/pr-office/`.

**Not measured:** GPU time on a phone or a real GPU (software rendering here).

## Pass 37: the Voice fleet rebuilt as clean machines (2026-12-15)

The Grinder is two toothed drums set on one faired axle with the beam emitter forward (`voiceMill`, `drum`), and the
Voice probe an eye in three gimbal rings trailing three sensor arms (`voiceGimbal`). The crusted foundry mass that
every Voice hull carried as its mark is gone: the machine is the mark. The capital adds a third drum, radiator vanes
and lit lines on the hub. Capital catwalks and deck clutter (`scale`) are now Custody's only.

| Hull | Before (tris) | After (tris) |
|---|---|---|
| Grinder | 5,488 | 3,672 |
| Voice probe | 3,674 | 1,948 |
| Capital (Grinder) | 8,132 | 5,454 |

The drums turn since pass 38.
Shots in `/mnt/project-files/enemy-look-plan/pr-voice/`.

**Not measured:** GPU time on a phone or a real GPU (software rendering here).

## Pass 38: turning parts, in the vertex shader (2026-12-15)

A kit part built inside `Kit.spin(rate, fn)` carries a `kitSpin` rate (rad/s about the model's +X axis). The kit metal
shader and the hull lamp material (`spinShader`, under `USE_KITSPIN`) turn those vertices and normals by
`kitSpin * SPIN_TIME`, so a moving part costs no draw, no upload and no extra mesh: the batched hulls stay one
InstancedMesh per material. `SPIN_TIME` is the enemy view's clock, wrapped at `SPIN_LOOP` (600 s), and rates round to
whole turns per loop so the wrap never shows. Every kit mesh of a material that can turn carries the attribute (zero on
still parts): 4 bytes a vertex. Hulks are built `still`.

Turning now: the Grinder's two drums (opposite ways, with the lit slits that were lamp sprites), the capital's third
drum, and the Voice probe's two inner gimbal rings. Shadows do not turn (the caster has its own depth material): the
drum is round, so the shadow is the same. Bench: `tools/enemies.html?view=close&kind=drone&faction=voice&spin=<s>`
holds the parts at that moment. Shots in `/mnt/project-files/enemy-look-plan/pr-spin/`.

**Not measured:** GPU time on a phone or a real GPU (software rendering here).

## Pass 39: the sleek hulls grown back to their old size on screen (2026-12-15)

The sleek hulls came out slimmer than the old ones at the same sim radius and read small in play. Each design is now
grown whole (`GROW` in hulls.ts, `Kit.scaleBy`) so its footprint from above matches the old hull's, with its length held
under 1.25 times the old; indie traders by 1.3. The scale is applied after the occlusion bake, so triangle counts are
unchanged. On top, each ship's size from who flies it (`SHIP_SIZE`, owner 2026-12-15, by docs/LORE.md): Gutter
and Office fighters stay small; Custody, the state's warships, a size up (Patrol fighter 1.18, Interdictor 1.31,
Enforcer and Heavy cruiser 1.38); the Grinder, a foundry mind's mill, 1.65; Shard cruiser 1.4, Plasma cruiser 1.25,
freighters 1.1. Hit radii are unchanged (on screen only). Shots in
`/mnt/project-files/enemy-look-plan/pr-size/`.

## Pass 40: where a frame's CPU goes, and the traders built in idle time (2026-12-18)

Frame bench (`node tools/frame-bench.mjs --secs 60`, GPU draws stubbed, the cloud's one CPU), mean ms a frame:

| Scene | Simulation (`world.step`) | Scene prep | three.js submit | HUD | Total JS |
|---|---|---|---|---|---|
| Desktop Arcade, High | 0.16 | 0.80 | 2.98 | 1.26 | 5.21 |
| Desktop Story first system, High | 0.18 | 0.75 | 3.42 | 1.13 | 5.49 |
| Phone Arcade, Phone tier | 0.17 | 0.74 | 3.12 | 1.46 | 5.50 |
| Phone Story, Phone tier | 0.18 | 0.66 | 3.42 | 1.23 | 5.50 |
| iPad Arcade, Phone tier | 0.16 | 0.73 | 2.98 | 1.42 | 5.31 |
| iPad Story, Phone tier | 0.19 | 0.68 | 3.41 | 1.31 | 5.59 |

The simulation is about 3% of the main thread's work, so the `?perf` CPU figure leaving `world.step` out hides
little. Every Story run has one frame of 20 to 29 ms of scene prep (with a 3 to 5 ms step) in the first system; it
was there before this pass and is not the traders. Not found yet.

**Traders.** Each independent trader's hull (five classes in five liveries, pass 35) was built the first time it
flew into view: 7 to 20 ms of main-thread work each (the gas tanker the most), measured in the dev build by timing
`EnemyView.indie`. They share the fleets' shader programs, so no compile waited, only the build.
`EnemyView.buildTradersWhenIdle` (started by `Sector.warm`) now builds them one per idle slot, about 290 ms of
idle work spread over the title screen. The Story bench is the same before and after within noise.

**Not measured:** GPU time and buffer upload of a new trader batch, and any of this on a real phone or tablet.

## Pass 41: the far world painted once, cheaper hull reads, SMAA in the last pass (2026-12-18)

Owner 2026-12-15: a friend said a 10x speed-up was in there. Measured here, it is not: the simulation is 0.2 ms, the main
thread idles half the frame, and about 88% of the GPU's (software) frame is shading pixels. Timing each draw on its own
(gl.finish plus a 1x1 read from an RGBA8 target between draws; a read from the half-float targets fails silently, so do
not sync on them; tool in `/mnt/project-files/perf-10x/drawcost.mjs`) gave the dearest: the big world in the sky about
17%, the hero's hull parts about 20%, the effect chain about 15%. The owner chose small, near-invisible trades:

- **The far world** (render/impostor.ts). It rides with the camera, so its picture depends only on the view and its slow
  clock. It is painted with its own shader (`PLANET_BAKE`: seen from the eye's slide, no depth write) into a half-float
  picture of its disc at about its size on screen, and the world on screen reads that picture. One strip of twelve is
  repainted a frame (all of it every 0.2 s); out of view, none, and all of it when it comes back. A world too big to paint
  at screen size (over 2048 px) is shaded live. The ring's shadow on it is now cast from the middle of the far worlds,
  not from wherever the camera is (it used to wander as the ship flew).
- **The hull** (kit.ts): height and roughness come from one read of the bump map a face (were two), and the plating is
  filtered at 4x, not 8x (Low stays 2x). The wear noise was tested and costs little; the filtered reads were the cost.
  A triplanar read that skipped faces under 2% weight was tried and dropped: no gain here, and `textureGrad` can be slow on
  phone GPUs.
- **SMAA** now rides first in the last effect pass, as touch screens' FXAA does (pass 32): one full-screen half-float
  pass fewer. The shafts now come before it, and the bloom gathers from the picture before smoothing.
- **Bench:** three.js names every object with `Math.random`; those calls now take their own stream in frame-bench, so a
  change that adds a material still flies the same world.

Same frozen frames (`frame-bench.mjs --freeze --nostub --gpu --mode arcade --secs 1.5`), software raster median:

| | Before | After |
|---|---|---|
| Desktop 1600x900, High | 1006.7 ms | 852.4 ms (-15%) |
| Phone 844x390 @3, Phone tier | 470.1 ms | 409.6 ms (-13%) |
| Hero hull draws alone (desktop) | ~200 ms | ~141 ms (-30%) |

Pixels: mean difference 0.2 to 0.7 of 255, the largest on the world's cloud edges and the hull's grazing plates. Shots
before and after side by side in `/mnt/project-files/perf-10x/shots/`.

**Not measured:** a real GPU. The painted world swaps thirty to fifty noise reads a pixel for one texture read, which a
real GPU should gain more from than the software renderer shows; filtering cost also differs by GPU.

## Reports from real devices (2026-12-18)

Every pass above was judged in the cloud's software renderer, which has no GPU. Since this pass the owner's own devices
can say what they see. **Settings → Performance reports** (title and pause card, off by default, kept per device)
turns on `ui/telemetry.ts`: every 30 s of flight it sends one record to the site's own Worker (`worker/index.ts`,
`/api/report/<key>`), kept in a Durable Object per key (SQLite, newest 4,000 rows).

- **A record:** frame intervals as a histogram (`BUCKETS`), the 50th, 95th and 99th percentile, hitches over 50 ms, our
  CPU time, GPU time from `EXT_disjoint_timer_query_webgl2` where the browser has it (desktop Chrome, most Android; not
  iOS Safari), draws and triangles across all passes, the five worst frames with what was on screen, the tier, drawing
  size and pixel ratio, and the device (GPU string, cores, memory, screen). Only flight frames count: not the title, a
  pause card, a panel or the start-up screen.
- **Start-up phases**, once per page: script running, shaders warm, launch, start-up screen done, first flight frame.
- **Feedback:** F9 in flight, or **Send feedback** on the pause card (shown while reports are on), takes a picture of
  the frame, then the card's feedback face takes a note; the save and the last minute of records go with it.
- **The reports page** is `/reports` on the same site: sessions by device with their windows, notes with picture and
  save, a link that carries the key to another device, a JSON download and a delete. A key is 32 random hex characters
  made on the device; nothing personal is sent, and nobody without the key can read or list reports.
- A preview deployment without the Durable Object binding answers 503 and the game plays on unchanged.
- **Race** (since 26 December 2026) sends the same records with `mode` `race` and the track as `where`, and has a
  governor, a `?perf` readout and a draw budget CI holds it to (`npm run bench:race`): docs/RACE.md "Performance".

Read the numbers by device and scene before the next performance change: the plan is in the review doc
"Wayward: fresh review and plan for the next weeks" (18 December 2026).

## Pass 42: the hulls build faster at start-up (2026-12-18)

A CPU profile of the built game's first four seconds (Chromium, software GL, the
cloud's CPU, source-mapped) put `render/kit.ts` at about 2.0 s of the start, more
than parsing the code. Two steps of the hull build did needless work:

- `splitLong` (fine triangles for the baked occlusion) made a small array per
  attribute per vertex and spread-pushed them. It now reads each vertex into one
  flat array and writes into one growing buffer: about 1 s down to about 0.15 s.
- `Kit.bakeOcclusion` went through `Vector3` calls per vertex and per ray. It now
  does the same sums in plain numbers, in the same order: about 0.4 s to 0.27 s.

Both give the same numbers to the bit: a scratch test compared positions, normals,
uv, wear and `kitOcc` against the old code on several shapes and cell sizes.
`kit.ts` in all: about 2.0 s to 0.9–1.3 s here (runs vary). The rest of the start is
the GPU's (program links, the sky bake), which software GL can't time. Not measured
on a real phone; the device reports (above) time the `script` and `warm` phases there.

## Pass 43: the title first (2026-12-18)

Measured on the built game in headless Chromium on the cloud machine (software GPU, no throttling):

- The title's art and words paint at about 0.2 s, before any of the game's script has run. The HUD's
  readouts used to show faintly over it until the script hid them; `index.html` now starts with
  `class="prelaunch"`, so the first paint is the title alone.
- The script is one 2.0 MB file (three.js 0.6 MB beside it). Reading and running it takes about 0.26 s;
  building the game behind the title (`new Sector`) about 2.0 s more, the sky's reflections (0.7 s of
  shader link on the software GPU), the rocks (0.36 s), the stations (0.5 s) and the ship (0.2 s)
  the most of it. A tap in that time is answered when it ends. `telemetry.mark('title')` now reports
  when the title answers on real devices ("title answers" on the reports page).
- The shader warm-up (`Sector.warm`): where the browser links shaders beside the page
  (`KHR_parallel_shader_compile`, Chrome and Safari) nothing changes. Where it does not (Firefox), the
  links used to land in one freeze at the first warm frame; they now link in slices of about 12 ms
  (`warmSliced`, one object per program key, then the post chain's passes), with a frame for the page
  between slices.
- Not measurable here: the long freezes the cloud machine shows after that (15 s, 7 s) are the software
  GPU drawing the sky bake and the warm frame (Chrome's trace: `Commit` waiting on `ReadPixels`), work a
  real GPU does in milliseconds. Real phones were not measured; the reports will say.

## Pass 44: what the device reports said (2026-12-24)

Read from the owner's reports (an iPhone, 390x844 at 3x, 180 records; an M1 MacBook in Chrome, 65 records, 6 notes):

- **The Mac stepped down while holding 60.** Records show Medium at a flat 16.7 ms (p95 18 ms), then Phone, then Low
  at 0.75 size, with no slow stretch between. The governor acted on the first frame its smoothed interval went past
  `SLOW`, and two hitches close together (a 150 ms frame and a 230 ms frame) lift it there for a moment. A tier it
  leaves is never tried again that visit, so the Mac played the rest on Low. Now a step down needs the smoothed interval
  slow for a whole verdict window on end (`slowFor`, 3 s; 1 s behind the start-up screen). A really slow device still
  steps at the same moment as before.
- **White boxes on the Mac (Medium).** Most likely one pixel that is not a number, or past half float, in the HDR
  picture: the bloom's blur spreads it into a square at every level. The bloom's first read now zeroes such texels and
  holds the rest under 64 (`saneBloom`). Not reproduced in the cloud's software renderer.
- **The iPhone sits at 30 on Low** in almost every record (p50 34 ms, CPU 5 to 6 ms), and once ran 55 fps on Low in
  Arcade. The reports could not say whether the game held 30 (its even 30), the battery saver did, or iOS Low Power Mode
  did. Each record's scene now carries `thirty` (`governor`, `saver` or none) and the tier `ceiling`, and the reports
  page shows it. Real iPhone GPU time is not available (no timer query on iOS).
- Not explained: a short freeze in Ringhold on the Mac (frames of 234 and 154 ms in flight), not reproduced here.

## Pass 45: a press on the title is never lost (2026-12-25)

Owner: clicking the game menu "doesn't always do something". The iPhone's reports say why: the title paints at once, but its
buttons answered only from 1.5 to 4.3 s after the page began (`title` mark), and a tap before the game's script had run had no
listener at all, so it was dropped. A saved journey also put Continue in at the top when the script arrived, moving every
row down under the thumb.

- `public/early.js` (a classic script, as the page runs no inline script) runs with the title's markup. It marks the page
  `st-boot`, shows Continue straight away when a journey is saved, and keeps a press: the row lights and breathes
  (`.st-wait`) and a quiet "Getting the game ready…" line shows under the list. Boot's end presses that row.
- Every row lights the moment it is touched (`:active`, with a touch listener so Safari shows it). A row that starts
  something heavy (a difficulty, Continue, Dev review) stays lit and the title takes no more presses; the work starts after
  that has been painted (`go` in main.ts). A launch still asks for full screen inside the press.
- The title's warm-up no longer draws its one everything-frame (`Sector.warmFrame`); the start-up screen's first warm round
  draws it anyway, with the gauge running. The sliced compile stays behind the title.
- Not measured: real phones. The `title` and `ready` marks on the reports page will show it.

## Pass 46: counting what each pixel costs (2026-12-26)

The first step of the visuals plan (better looks at no extra cost) is a way to tell before and after apart.

- **Overdraw.** `node tools/frame-bench.mjs --nostub --freeze --overdraw` counts how many fragments the run's last frame
  shades at each pixel: every material is swapped for one that adds one step to an 8-bit picture, and the result is read
  back as a histogram. `--overdraw-by` splits the see-through part by material. Frozen frames, before any change here:

  | Scene | All draws | See-through only |
  |---|---|---|
  | Desktop, Arcade | 2.75 a pixel | 1.64 |
  | Desktop, Story (first system) | 5.56 | 4.51 |
  | Phone, Arcade | 3.75 | 2.69 |
  | Phone, Story | 4.49 | |

  In the Story's first system the sky dome (about 1.1 a pixel) and the sprites (about 1.0) are the dearest see-through
  layers.
- **Same world before and after.** `--freeze` now stops the loop as soon as the page has started, and the run's random
  numbers start again from the same point at launch: the title's frames drew on them, and a busier machine drew fewer
  frames, so two runs of one build flew different worlds (134 against 152 draws). In Arcade the bench also pins one sky,
  as the arcade picks a new one each run. Two runs now draw the same frame; only the particles' sparks move.
- `--query` adds to the page's address (`--query hdr=half`).
- **Build tag.** Each device report now carries the build's commit (`__COMMIT__`, from Cloudflare's or GitHub's
  variables, else git), and the reports page shows it, so a report from before a change can be told from one after.

## Pass 47: the HDR picture in half the bytes, and a dither (2026-12-26)

- **Packed HDR.** The post chain's pictures (the scene and the bloom's five blur levels) were half float, eight bytes a
  pixel. They are now R11F_G11F_B10F where WebGL 2 offers `EXT_color_buffer_float` (render/hdrformat.ts): four bytes, the
  same range of light, no alpha (the chain never reads it). Every full-screen pass moves half the bytes; on a phone's or
  tablet's tile GPU, moving pictures to and from memory is a large part of what a full-screen pass costs. A browser that
  can't draw into it keeps half float, as does `?hdr=half`.
- **Dither.** The last pass ends with a still triangular dither of one 8-bit step (interleaved gradient noise), after the
  colour is encoded for the screen, so the dark sky's long gradients don't fall into steps. Still, so nothing shimmers.
- **Same picture.** Frozen desktop Arcade frame, before against after: mean difference 0.6 of 255, 4.3% of pixels more
  than 2 apart, 0.5% more than 8 (the sparks, which move between runs anyway). Side by side, no difference shows.
- **Software raster times** (median of 50 frames; the cloud's SwiftShader, not a real GPU):

  | Frame | Before | Packed + dither | Half float + dither |
  |---|---|---|---|
  | Desktop, Arcade | 892 ms | 875 ms | |
  | Phone, Arcade (three runs) | 319, 325, 318 ms | 380, 395, 364 ms | 337, 325, 320 ms |

  The dither costs nothing measurable. The packed format is about 15% slower in software on the phone frame: SwiftShader
  packs and unpacks each texel in code, where a GPU stores the format as it is (it is the usual HDR target on Mali, Adreno
  and Apple GPUs). Memory traffic, which is what the format saves, is not something software raster can show. Kept for
  that reason; the build tag on the device reports (pass 46) is how to see what it does on the owner's iPhone and Mac.

## Pass 48: a flat plate reads its plating once (2026-12-26)

The kit's metal (render/kit.ts) projected its plating three ways and blended them by the normal: three reads each of the
colour, the relief and roughness, the fine close-up relief and the wear's scratches, twelve in all for every hull pixel.

- **One read on a flat plate.** When a hull is built, each triangle whose vertex normals all lie along its face normal gets
  its best projection axis (`kitAx`, per triangle, so the whole 2x2 pixel block takes one branch). Those take one read
  of each texture, four in all; curved parts (bells, drums) and meshes not built by the kit keep the three-way blend. On
  the Wayward 56% of the kit's vertices are on flat plates. A tilted plate also loses the faint second image of its
  plating that the blend gave it.
- **Spent on looks:** the relief's own normals now widen the highlight where they turn faster than a pixel can show
  (specular anti-aliasing, as three.js does for the mesh's normals), so plating far off or at a grazing angle doesn't
  sparkle; and the sky's reflection stays out of seams and recesses (the baked occlusion and the plating's grooves), so
  they read as deep instead of glowing at a grazing angle. The sun's own light is unchanged.
- **Same frozen Arcade frame** (software raster, median of 50): desktop 849 to 766 ms (−10%), phone 320 to 303 ms (−5%).
  Pixels: 1.9% more than 2 of 255 apart, 0.6% more than 8 (mostly the sparks, which move between runs). The scout
  close-up (tools/enemies.html?view=close&kind=scout): 3.4% of pixels more than 8 apart, the plating a little crisper.
  SwiftShader runs both sides of a branch only where pixels disagree, which here they don't, so the saving is likely of
  the same order on a GPU; not measured on one.

## Pass 49: the sun's shafts at a quarter size, and High's shadow map at 2048 (2026-12-26)

- **Shafts, small.** The shafts marched 22 reads from every pixel of the frame (where the sun could reach it). Shafts have
  no sharp edges, so they are now worked out at a quarter of the picture's width and height: one pass gathers the bright
  parts (16 reads a small pixel, one for each pixel of the frame), one marches 40 steps toward the sun over that, with a
  still per-pixel offset that hides the steps, into a small half-float picture; the last pass reads it once, smoothed, and
  adds it where the depth says the scene is far. About a sixteenth of the reads. It joins the last pass (after the
  bloom), so its own full-screen pass is gone. With the sun out of view the two small passes are skipped, as before.
- **Shafts on Phone.** At that price they now run on every tier with the post chain (Phone and Medium too, as High did).
- **Shadow map 2048 on High** (was 4096). three.js's filter takes five turned samples, each a hardware 2x2 compare; the
  filter radius is now set in texels for the map's size (1.75 at 2048), so the edge keeps the same softness in the world.
  A quarter of the shadow map's pixels are drawn and cleared every frame.
- **Facing the sun** (frozen Arcade frame, ship turned to the sun, software raster, median of 16 frames): High 1,152 and
  1,178 ms before, 990 and 1,066 after (about −10 to −14%); pixels 0.3% more than 2 of 255 apart. Phone (which had no
  shafts) 423 and 434 ms before, 448 and 447 after: the shafts cost Phone about 4% while the sun is in view, nothing
  otherwise. Not measured on a real GPU.

## Pass 50: the rocks' fine grain from a baked noise volume (2026-12-26)

The rock shader (render/rocks.ts) worked out about 22 simplex noise calls a pixel, each some forty maths steps. Ten of them
are fine grain that only shows close in: the pores, granules and crumble, the small craters, the speckle, the geode's facet
break-up, the living mats' dots and grain, and the base noise's top two octaves.

- Those ten now read one small volume of gradient noise instead (render/noise3d.ts: 64 texels a side, one byte each, 256 KB,
  wrapping every 16 units, made once on the page in about 27 ms here). Its spread is scaled to the simplex noise's
  (standard deviation 0.373), so every threshold tuned on the simplex keeps its meaning. The broad forms (cracks, crests,
  strata, large craters, the base noise's first octaves) keep the simplex, as a texel of the volume is too coarse for them.
- **Look:** the same stone and the same layout; the close grain is a little smoother and the strata read slightly cleaner
  (rocks bench close-up and bulwark, about 11% of pixels more than 8 of 255 apart, all in the fine grain).
- **Software raster**, frozen Arcade frame: desktop 824 to 813 ms, phone 350 to 347 ms (about −1%: rocks fill a small part
  of that frame, and SwiftShader's trilinear 3D read is itself costly). On a GPU a texture read replaces about forty
  maths steps per call; not measured on one.
- **Low keeps its plain stone.** The plan was to turn the fine grain on for Low too, now that it is cheaper. It still cost
  Low about 2.5% (162, 163, 164 ms against 167, 169, 166), and the owner's iPhone plays on Low, so Low stays as it was.

## Pass 51: what the visuals plan left out, and why (2026-12-26)

Passes 46 to 50 built six of the plan's steps. These were looked at and dropped:

- **The grade in one colour cube.** The last pass's grade (mood, hue and saturation, contrast, tone map, film) is about 80
  maths steps a pixel, a tenth of a millisecond or so on a laptop or phone GPU; a 32-cube look-up would save part of that
  and add a texture and its rebuild on every sky change. The mood is already set per system. Not worth the change.
- **Contact-hardening shadows** (sharp near the caster, soft far off). They need the shadow map read as plain depth, a
  second sampler beside three.js's hardware compare one; not possible without replacing three.js's shadow code.
- **Lens-like bloom weights.** The bloom has been tight since pass 13 (five levels, threshold 0.82); nothing to gain.
- **High at a lower pixel ratio with a sharpen (CAS).** It would save about a third of High's pixels, but High's ratio of
  2 was the owner's choice for the look (2026-11-18), and the sharpen can't share the last pass with SMAA (the effect
  library takes one neighbour-reading effect a pass), so it would add a full-screen pass of its own.
- **Gas at half size.** The overdraw count (pass 46) puts the gas banks (render/gas.ts) first among see-through layers:
  in the Story's first system on desktop, 3.2 of the 3.9 see-through fragments a pixel. But each is cheap (one atlas read,
  a few dozen maths steps). Drawing them small means a depth-aware off-screen pass and an upscale: two more passes, a
  render-target switch mid-frame (costly on a tile GPU) and halos round rock edges. If the gas ever needs to cost less,
  trimming each billboard's empty corners (an eight-sided card in place of a square) is the cheaper first step.

Desktop overdraw, Story's first system: all draws 4.9 a pixel, see-through 3.9. Phone Arcade: 3.7 and 2.7, with one
sprite layer at 1.0 of that.
