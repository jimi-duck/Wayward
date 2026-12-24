# The first system past Cerro

The level the first jump lands in. It is not Cerro (see [ONBOARDING.md](ONBOARDING.md))
and not a later system: it is `sortieDef(j)` with `j.trail.length === 2`, laid over by
`postJump()` in `src/sim/postjump.ts`. The chart keeps its row (name, holder, lane
onward, and whatever it deals of a place, a situation, a blockade or a hunt). The level
adds its own shape.

## What is there

- **A worked-out industrial system.** A scrap expanse with a gantry works, a breaker
  field, a graveyard of hulls, a thin Cyrite seam and a far passage
  (`POSTJUMP_SKY`). Rock density 0.6 of the chart's, veined rock 0.1, heat rate 0.7, the
  first pursuit no sooner than 150 s (`WORKED`) and never before Sam's code (below). The
  Jump Gate is a straight 1,000 units (`POSTJUMP_LANE`, about 25 s flat out).
- **Worlds in the sky.** A near ringed giant with a moon, a small rock world and a cold ice
  world at three sizes and distances (`industrial()` in `render/sky.ts`; the sphere
  radii are 1,500, 2,300 and 2,700). They stand either side of the course.
- **Kellern Audit Dock** (0.3 of the way, 300 units to starboard): the company's yard
  where the ship is to be returned. A scanning arch, an office block, a mast. A mark to
  fly to, never a berth (`AUDIT_R`).
- **Frontier Supply Depot** (0.8 of the way, 190 units to port): the optional stop on the
  way to the gate. The existing port: top-up, supplies, plating, the refit bay, the same
  prices and damping field. It is off the line and the gate never depends on it.
- **Traffic** (`src/sim/traffic.ts`): nine hulls on seven routes: freight across the
  course, a shuttle between dock and depot, in and out of the gate, a circuit round the
  seam, far fast liners. Ore haulers, mining barges, freight liners, and independent
  traders (couriers, tramp freighters, prospectors, gas tankers, passenger liners) in
  five owners' liveries (`render/look.ts` LIVERIES). Different speeds
  (pace 0.8 to 2.8 of a hauler's cruise) and distances. They are wards, `meek`, never
  armed, outside the director's count; none starts within 140 units of the ship or
  inside a ring, and routes miss the start, the gate and both docks.
- **No anomalies** (owner, 23 October 2026; `calm` on the sortie). No ion storm, nebula
  or gravity well, as a chance event or as the system's place (`calmWeights`), and the
  sky's features keep their rock and their look but do nothing to sensors, locks or
  flight, so no "anomaly" report. Other events (a distress call, a derelict) still come.

## The objective follows one flag

`ship_stolen` is set by Sam's code (the `story_sam` card). Until it is, the course is
the audit dock; after it, Ned's yard (below); once she is
repainted, the Jump Gate. Nothing else holds state: `guideTarget`,
`goal.ts`, the HUD's objective, the edge pointers and the arrival note all read
`lockLifted(world.flags)`. The flag is banked with the card, so a save, reload or
restart of the sortie lands on the right objective. The story timing is untouched: the chain starts two seconds in and Sam's code comes after the breach
notice, as before. The audit dock stays on the scope as a place after the code (nothing
leads to it), and the depot stays on the strip throughout.

## Ned's yard (owner, 5 November 2026)

Sam's code overrides the recovery autopilot and nothing more: the helm is hers, but she is still the company's grey hull. It also
banks `paint_due`, and Sam's message says what to do: fly into Ned Varga's ring and let go; he takes the helm, reprograms, repaints and
renames her, free. The yard is a site of its own (`yard` in `sim/breakout.ts`, `FIRST_YARD`), 0.58 of the way to the Jump Gate and 170
units off the line, opposite the depot. It is a docking place like the depot, with no fly-by and no building to enter. Its own scope
mark, edge pointer and objective ("Reach Ned's yard", "Make her yours · free") show only while the hull waits for it, and the Jump
Gate holds ("Jump Gate holding · Ned's yard first") until she has been, and then on the Warden relay (below). The depot is untouched: fuel, plating and stores.

1. She comes within 150 units: Ned's radio line ("ease her into the ring, I'll take the helm").
2. She flies into the teal ring (`YARD_R`, no fight on) and the autopilot takes the helm (owner 2026-11-06: the whole yard is on autopilot, no
   paint animation). `World.yardPhase`: 1, it flies her to the pad (`recoveryStep`); 2, it holds her there for `YARD_ZAP` (3.6 s) while
   lightning arcs from the arches to the hull (render/yard.ts, jagged lines new every 50 ms, sparks, a white flare) and the HUD tears
   and flickers (`World.yardGlitch`, ui/hud.ts `glitch`; steady half-fade with reduced motion).
3. The shutdown (phase 3, owner 2026-11-07): after the zaps the ship is fully shut down for `YARD_REBOOT` (2.8 s). The HUD is hidden, the view
   outside stays but is dimmed, and a rebooting loader (`#reboot`: "Rebooting", a bar that fills, "Ship systems restoring") sits low in
   the middle (ui/hud.ts `reboot`, `World.yardReboot`; German "Neustart").
4. The reboot (phase 4): `hull_repainted` and `ship_renamed` are set, the loader fades, the HUD flickers back (`YARD_DARK` 0.3 s,
   `YARD_BOOT` 1.2 s), and the rename reveal plays (render/reveal.ts): her lights go out and come back white, one amber band takes the
   hull from grey to yellow, the registry is struck out and WAYWARD written, the camera pans round her. From `YARD_OUT_AT` (1.4 s) the
   autopilot flies her out of the front (toward the dock) and hands the helm back at `YARD_AUTO_END` (5.6 s).
5. The special moment, seconds after the reboot: a teal notice "Reprogrammed" at once; "Repainted" at 2.8 s; at 4.2 s the arrival-style title
   card shows WAYWARD, "Ned's yard · work done", "Reprogrammed · Repainted · Renamed". No card says it again (owner 2026-11-21): at
   `NED_DONE_AT` (8 s) Ned says on the radio that she is done, and the paint won't pass a close scan.
   The first system stays quiet from the breach (the recovery autopilot) to the jump (owner 2026-11-06): no situation (a distress call and its raider, a patrol, a toll), no distress signal, skirmish or
   other chance event, as well as no pursuit, swarm or jam.
6. The partition: at `NED_PARTITION_AT` (17 s) Ned says he found a sealed partition in her core, woken by the reboot
   (flag `partition_found`). At the next free moment after Ned's line, not docked, the herald "Partition open · it woke
   on the reboot" shows (owner, 24 November 2026: straight after the yard, not after the tank) and the stored message (`story_wake`) follows it; the card waits for its herald to be out.

The yard (`render/yard.ts`) is a deck and a few works set into a large asteroid: the game's own cratered basalt (`rockGeometry`,
`lavaRock`), a pad ringed in yellow, post lamps and a hazard edge, the three arches and two spray masts, a shack, silo and conveyor,
crates, fuel tanks, a portal cut into the rock with a lit hangar, a truss gantry with cable runs, and a lattice beacon mast with an
orange lamp that pulses while the hull waits. It faces the company's dock. It is built a piece a frame from the moment the first
system is entered (never at Sam's code, which froze), and its four lights exist from then at no intensity, so the scene's light count
never changes while it plays (a change recompiles every lit material).

`painted(flags)` is `hull_repainted`, or the lock lifted with no `paint_due` (a save from before the paint bay is painted already, so
no save version bump). From the code to the paint nothing hunts her: no pursuit, no Thren swarm, no jam, and the system is `calm`
anyway. Every line takes its turn on the floor.

## The Warden relay (owner, 24 November 2026)

From the paint on, the Jump Gate holds ("wake the relay") until she wakes the Warden relay that stands beside it
(`relayOf`, the same mast and spot as a road gate's; flag `relay_first`, `relayKey` in `sim/breakout.ts`). ADA-1 says why
(her first card, `story_wake`, then her radio line): she flew this ship with Ada, her core still holds Ada's keys, and she
has watched that relay's signal for years without being able to answer it. When it wakes she gives back her first
memory, the 94% (`CORE_FIRST`, `clue_reserves`). It is the uplink
of every road relay (`sim/uplink.ts`, docs/ROAD.md): 36 s inside its 45-unit ring in three stages, each of the first two
sending two Custody patrol fighters (`uplinkWave(stage, -1)`), the first fight after Cerro's raiders. This lifts the quiet
rule below for this fight only. The third stage is told here (there is no stop script): "Warden key accepted · Jump Gate
open", then Sam (`SAM_RELAY`). The relay comes before the tank on the HUD (`refuelAt` waits for it); the relay's mark shows
only once she is painted. Awake, the relay opens the lane: the beam, hulls through the gate and a hauler's line (docs/ROAD.md).

## After the paint

One thing at a time, in seconds of play after the paint is on (`STOLEN`):

1. The rename reveal, then Ned on the radio (the work, then the partition).
2. **+20 s:** Sam names the short tank: the depot if she can pay, the veined rock if not
   (`STOLEN_SAM`, `STOLEN_SAM_POOR`). Only when the tank is short.
3. **+38 s:** an amber notice, "Hull reported stolen · Kellern has called in Custody".
   ADA-1's card ("Systems returning. I can feel the ship again…", answer "Let’s do it. How?") opens right after Ned's
   line about the partition, at a free moment. Since 28 November 2026 it tells the why: seventy years ago, in one night,
   the outer Jump Gates went dark; the Continuance blamed a Krail shortage and neglect, and the emergency never ended
   (`content/story.ts` story_wake). The first relay's 94% (`CORE_FIRST`) is the first crack in that story.
4. **+70 s:** the first Custody hull, from behind.

The depot's call is a radio line, not a card: flying into its ring docks. No lane toll is dealt at this
system's gate. Every line and notice here takes its turn on the floor (`sim/floor.ts`).

Until the paint is on nothing hunts her and no hull comes for her (the recovery runs no
waves), no chance card is dealt in this system at all, and the "Custody pursuit · N days
behind" notices wait for the next stop. While the tank is short, she can pay and has not
docked, the objective is "Fill the tank" (n/16) with one line under it, "Buy fluid at
Frontier Supply Depot · range · or mine Cyrite" (`refuelAt`; owner, 30 October 2026:
mine or buy); then "Head for the Jump Gate".

## When you fire on the traffic

1. A first hit: the hull and up to two neighbours within 170 units turn their guns on
   the ship (`gun`, sim/enemies.ts `arm`): they close to a standoff, circle and fire a
   slow bolt every ~1.5 s for 45 s. The rest of the lane scatters. Wanted jumps by
   0.5 (to the top in the first yard, or on a kill) and the chase comes sooner.
   "Dock control" warns over the radio (once in 12 s).
2. A second hit inside 60 s, or a kill: "Dock security" calls, and 3.5 s later two
   Patrol fighters (three after a second kill) come out of the nearer dock's side of
   the sky. Never nearer than 130 units, never beyond 180 (the sky's cull). They use the
   existing AI and combat, and give up after 70 s.
3. One dispatch every 45 s, at most four guards alive, nothing system-wide.

The target card reads working traffic as "Civilian · Not hostile" with no bounty.

## Tests

`tests/postjump.test.ts`: the level's shape, the objective on the real chain and after a
reload, traffic placement and lifetime, the escalation and its limits.

## The whiteout at the Jump Gate

Reported on 24 October with two screenshots, one in Cerro and one in the next
system. Both show the whole canvas as one flat grey, the same value
(229, 229, 229) at every pixel I sampled, with the HUD intact on top of it and the
ship, rocks and sky gone. It began as the drive charged ("Jump drive
charging · fly through the gate", a gate 1.6 to 1.8 km off), stayed through a
pause, and went when the ship flew through the gate.

**Cause (from the evidence, not seen to happen here).** The gate's skin, the
disc that fills in across the ring while the drive charges, is a shader that took
`pow(1.0 - x, 2.6)` with `x` up to 2.7 outside the ring. In GLSL `pow` of a negative
number is undefined, and a real GPU gives NaN. The disc is drawn additively
in the HDR buffer, so one NaN pixel is smeared by the bloom's blur over the whole
frame, and tone mapping turns it into a flat colour. It fits every sign: it
needs the skin to show (the drive charging with fluid aboard), it needs the
gate in view, it stays while paused (nothing changes the frame) and it ends when
the skin is hidden after the crossing. The software renderer used here does not
produce NaN for that expression, so I could not reproduce the grey, and I have
not seen it on a device.

**Fix.** The base is clamped (`max(1.0 - x, 0.0)`), and the same flaw is gone from seven
other shaders: the ripple on the skin, the shield's hit ring and ready band,
the drives' plume, and the anomaly's bent disc and photon ring (`exp(-pow(d, 2.0))`
is now `exp(-d * d)`). `tests/shaders.test.ts` reads every GLSL `pow(` in
`src/render` and fails when its base can go negative without a clamp, so it
cannot come back.

**To confirm on a device.** Fly at a Jump Gate with the tank full, in Cerro and in the next
system, in the desktop browser and on a phone: no grey screen once the drive starts
to charge, with the gate in view and out of it, and with the game paused.

### Update, 24 December 2026

Reproduced in software GL on desktop, phone size and reduced motion: after the jump the
page's pale veil (`#warp`) stayed fully up while the next system loaded behind it
(`settle()` in `main.ts`), up to its 20 s cap. That is the whiteout. The hold is now capped
at 4 s, a long hold turns dark rather than staying pale, and a veil stuck up while the world
flies is taken down (`ui/veil.ts`, `tests/veil.test.ts`). Not seen on a real device.

### What was measured before this report

An earlier reading, from my own runs, was a different thing: the page's
teal veil (`#warp`) staying up for the first frame of a level that follows a jump
with no chart between. It is real but short (it clears on the first draw) and does
not match these screenshots, whose grey is neutral and not teal. It stays
documented below.

### The veil on arrival (measured in my own runs)

The report: in the first level the screen goes almost entirely white. Nothing in this
change claims to fix it. What was done, in headless Chromium on SwiftShader (software
WebGL, so no GPU path and no real frame times), with this change in, at 1280x720,
960x540 and 568x320. "White" is the share of pixels above 0.85 luma, "mean" the mean
luma of the frame.

**Flown for real** (real-time loop, keyboard thrust, every frame screenshotted, from 160
units out of Cerro's gate through the jump and 45 frames into the next system):

| Frames | Mean luma / white | What it is |
|---|---|---|
| Approach | 0.10 to 0.35 / 0.6 to 1.7 % | the gate's light as the ring fills the view |
| Crossing the ring | 0.77 / 32 %, one frame | the ring blazes (`fx.flash`, 0.5 s); by design |
| Through the tube | 0.08 to 0.25 / under 2 % | |
| End of the jump | 0.70 / 6 %, then the veil | the pale teal screen (`#warp`) rises to 1; by design |
| **First frame of the next system** | **0.86 / 53 %** | **the veil, still at full opacity, until the new level has drawn once** |
| Every later frame, through Sam's code, the rename and the archive card | 0.10 to 0.12 / 0.6 % | normal |

The one near-white frame outside the jump is the last: with no chart after the first
jump (the app goes straight to the next system), the veil is not lifted off a chart, it
stays up until the new level's first frame replaces it. At 60 fps that is one frame. On
a phone the first draw of a new system is the longest hitch in the game (the world is
built, the sky is baked, shaders and meshes are first drawn), and the page would sit
pale teal for as long as that takes. That fits "the screen goes almost entirely white",
but it is a reading of the trace, not something seen on a device, and it is not changed
here: a fix would either dim the veil or cover the load with something else, and both
are design calls for the hitch work ("Entering system" in `docs/PERF.md`).

Also run, no whiteout: the level at four headings before and after the yellow repaint
(`ship_stolen`): mean 0.08 to 0.15, white at most 2 %; the audit dock, depot and gate:
mean 0.06 to 0.08; three cruisers destroyed 8 to 14 units from the camera: 0.46 mean /
19 % white for about 0.3 s, the explosion as drawn.

Read in code and ruled out: `setLivery` (tints once per change, never accumulates), the
hit vignette (red), the story and registry cards (no flash), and a new sortie
inheriting jump state (`tests/postjump.test.ts` pins that `run.escaped` and `bk.jumpT`
are clear after a jump, so the veil cannot be held by the next level).

**To check on a device**: fly out of Cerro and, from the end of the jump, time how long
the pale teal screen holds before the next system draws, and whether the HUD is covered
(a veil covers it; a bloom fault would be white with the HUD intact). Then take the
audit dock, the depot and the Jump Gate in turn and idle ten seconds at each, and
repeat once after the registry card (the yellow hull). Note the device, the quality tier
(the `?debug=1` overlay shows it) and the time. Not checked, for lack of a GPU: bloom on
real half-float targets (a NaN or Inf in an HDR buffer would turn a frame white on some
mobile GPUs) and the quality governor's lower tiers. `?dev` and the review world's
"Places & fire" stop look at the gate and the port without a journey.
