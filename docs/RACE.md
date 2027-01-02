# Race

A third Battle mode beside Gate War and the Duel: three laps round a marked lane in space, six ships on the grid,
nobody dies. Casual first: pick a track and a ship, wait for the lights, and fly. The plan is the Claude Doc
claude.ai/artifact/8fiwbJ4ygQnTmtAVYUvg12 (owner, 25 December 2026: "fun and casual", "almost like Mario Kart";
then "make it happen"). Since the owner's first look the same day it is on the title (Online, Race: Play now or
Invite a friend, docs/ONLINE.md), and `?race` still opens its own menu.

| Step | What | State |
|---|---|---|
| 1 | One track alone: the sim, laps, places, Kellern Ring, bots, the HUD | Done |
| 2 | Racing feel: drift and its mini boost, the boost tank, slipstream, strips, the dust, bumps | Done |
| 3 | Crates and the eight items | Done |
| 4 | Bots that race with items, the first pilot | Done |
| 5 | Three more tracks | Done |
| 6 | Online for two (the Duel's rollback and room) | Done |
| 7 | Looks and screens, the phone layout | Done |
| 8 | Tune from the pilot | Done (ship speeds) |
| 9 | On the title; a space race to look at (the owner, 25 December: "more engaging, visually and with the space theme") | Done |

**The standalone game** (owner, 26 December 2026: "a solid standalone game... think Mario Kart", computer play first;
plan claude.ai/artifact/NEt9TXH3XaXCkDEngmx2Tx, 20 steps in five phases, two play stops for the owner):

| Step | What | State |
|---|---|---|
| S1 | Auto quality, the `?perf` readout, device reports | Done |
| S2 | Fewer draw calls, shaders linked behind the lights, a budget CI holds | Done |
| S3 | Handling: rails, three-stage drift with a hop, the helm, builds, a full pad, steering help, the feel bench | Done |
| S4 | The race camera and HUD | Done |
| S5 | Rivals and classes: eight on the grid, the captains as rivals, Cadet, Pilot and Ace, a cup rival | Done |
| S6 | Items v2: odds by gap, Bolt and Overdrive, a held mine guards you, a seeker warning. Then the owner plays for 15 minutes | Done |
| S7 | The front door: `/race`, the Race title, settings with key rebinding, records, Race's own save | Done |
| S8 | Grand Prix: a cup of four races, points after each, standings, a podium and trophies | Done |
| S9 | Time trial: alone against the clock and a ghost, medals, your best kept as a ghost | Done |
| S10 | Unlocks and the garage: cups in order, ships by trophies, Ace and Mirror by golds, paints by medals | Done |
| S11 | Ribbon lanes: pieces climb, bank and twist; the race stays flat underneath; the camera rolls with the lane | Done |
| S12 | The track bench and the four cup kits: any track from above, surveyed by bots, flown at a click | Done |
| S17 | Pictures: the owner's 34 Lovable pictures on the title, the cards, loading, the results hall and the podium (brought forward: they came on 1 January 2027) | Done |
| S13a | The Dock Cup reworked: Kellern Ring, Drift Belt and Gate Loop longer (45 to 47 s a lap at Pilot), gentle climbs and banks, two shortcuts on each | Done |
| S13b | Lantern Mile joins the Dock Cup (crossing freighters), Sentinel Run moves out of it; the brake fixed at top speed in a turn | Done |
| S14a | Cyrite Quarry (blast charges on a timer) and Ice Ring (ice patches: less grip, a drift charges faster) | Done |
| S14b | Wreck Field (a hangar inside the wreck, bulkhead doors), Sentinel Run reshaped (47 s a lap, two shortcuts, climbs), the Frontier Cup opens | Done |
| S15a | Hollow Moon (a tunnel through a moon, crystal pillars in its hollow) and Nebula Run (gas banks where the lane fades and buoys lead) | Done |
| S15b | Thren Reef (tendrils sway across the lane) and Comet Tail (ice drifts across it, a long boost stream); the Deep Cup opens | Done |
| S16a | Freeport Market (cargo pods shuttled across tight streets on cranes, three short lines) and Flare Sprint (flares carry you across the lane: ride them to fill the tank) | Done |
| S16b | Gravity Well (a black hole at a bend: hug its open edge for a sling; over the edge it drags you in) and Threshold Crown (twists, two warps and a lap round the Threshold); the Crown Cup opens | Done |
| S18 | Sound: an engine that climbs with speed, drift notes, boosts, knocks, every item, the lights, and a race theme, all made in the browser | Done |
| S19 | Balance over all sixteen tracks: top speeds pulled together (the heavy ships won most races on the long tracks), crates back sooner so items come every 15 s | Done |
| S20 | The final pass: the draw budget on all sixteen tracks, every screen on desktop and phone, a whole cup to the podium. Then the owner plays a whole cup | Done |

## Where it lives

- `src/content/race.ts`: the numbers (`RACE`, `DRIFT`, `BOOST`, `BUMP`, `BOT`), the race stats of every ship
  (`RACE_SHIPS`) and the tracks (`TRACKS`), each a row of straights and arcs.
- `src/sim/race/`: `track.ts` lays a track out from its row, `drive.ts` flies one ship a step, `world.ts` runs the
  race (`RaceWorld`, the same shape as the Duel's world: plain data, fixed steps, `checksum()`), `bot.ts` the bots,
  `ribbon.ts` where a flat spot is drawn on a lane that climbs, banks or twists (only the drawing reads it).
  No Three.js, and only the `core/dmath.ts` maths, so a race steps the same on every engine (for step 6).
- `src/render/race.ts`: the ships, sparks and the moments (a lens kick on a boost, a shake on a knock, fireworks in
  the sky ahead at your finish). `src/render/racecam.ts`: the race camera (below). `src/render/racetrack.ts`: the track and the place round it (below).
  `src/render/raceitems.ts`: the pods and what the items put on the lane. `src/render/ribbon.ts`: lifts and stands
  things on the ribbon. `src/race/app.ts`: the pick card, the
  HUD, the finish card and the pause card. `src/race/map.ts`: the small map. `src/styles/race.css`.
- `src/sim/race/items.ts`: crates and the ten items. `src/race/icons.ts`: their marks.
- `src/sim/race/room.ts`: an online room for two (`RaceRoom`), race after race. `src/race/net.ts`: the link to it.
- `src/sim/race/assist.ts`: steering help. `src/race/pad.ts`: a pad in a race.
- `src/race/save.ts`: Race's own save. `src/race/keys.ts`: the keys and changing them.
- `src/race/sound.ts`: the sound (below). Its cues, engine numbers and theme are rows in `src/content/racesound.ts`.
- `src/sim/race/cup.ts`: a Grand Prix (points, standings, trophies). The cups are `CUPS` in `content/race.ts`.
- `src/sim/race/ghost.ts`: the time trial and its ghosts. The numbers are `TRIAL` in `content/race.ts`.
- `src/sim/race/survey.ts`: eight bots race a track and say how it went (the bench and `tests/race-tracks.test.ts`).
  `src/render/racekit.ts`: the cups' kits (below).
- Tests: `tests/race.test.ts`, `tests/race-feel.test.ts` (the handling numbers below), `tests/race-items.test.ts`,
  `tests/race-room.test.ts`, `tests/race-save.test.ts`, `tests/race-cup.test.ts`, `tests/race-ghost.test.ts`,
  `tests/race-tracks.test.ts` (every track raced). The pilot: `tools/race.pilot.ts`. The feel bench:
  `tools/racefeel.html`. The track bench: `tools/racetrack.html`.

## Front door

Race has its own address, **`/race`** (the worker sends `/race/` and anything under it back there), and a **Race** row on
the Wayward title. `?race` still works. The Race title (`drawTitle` in `race/app.ts`) stands on the left of the turning
ship: Grand Prix and Time trial (below), Quick race, Race a friend (only where Online shows: previews, local builds and `?online`; hidden on the live site
since 26 December 2026), Records, Settings and Back to Wayward. From the title's Online screen (`?race&online`) it opens
straight on the quick race card, and Back goes to Online.

- **Quick race**: the card as before (track, ship, class); Back goes to the Race title.
- **Settings**: Quality (Auto lets the governor pick; High, Medium, Lighter and Low pin a tier at once; `?quality=` still
  wins for a visit), Camera (close, normal, far: 0.86, 1 or 1.18 of its distance), Steering help, Hold to accelerate,
  Reduced motion (as the device, on or off: read as each race is built), HUD size (Large draws the corners a fifth
  bigger). On a keyboard, **Keys**: press an action, then its new key. Each action holds two keys; a key given to one
  action leaves the other; Esc and P always pause and can't be given away. Reset keys puts the plan's table back.
  A pad keeps its own fixed table (RB drift, LB boost, X item, Y look behind).
- **Records**: best race and best lap on every track at each class. Only races against the computer count.
- **Race's own save** (`race/save.ts`, localStorage `wayward.race`): settings, keys, records and the last track, ship
  and class, with a version (`RACE_SAVE_VERSION`) and `migrateRaceSave` to bring an older save up. The first load reads
  the loose keys from before (`wayward.race.ship`, `.track`, `.best`, `.assist`, `.hold`, `.class`). A track whose
  layout changes is listed in `RESHAPED` with the save version that changed it: an older save drops its best times and
  time trial ghost there (they can't be compared or replayed), and keeps what it opened. The quality
  governor's verdict stays the device's own (`wayward.race.tier`). `tests/race-save.test.ts` holds the save and the keys.
  Version 2 adds the cups' trophies (`cups`); a version 1 save comes up with none. Version 3 adds the time trials
  (`trials`: each track's best run with its laps, ship and ghost).

## Grand Prix

A cup is four races on four tracks in a set order, against the same seven (`CUPS` in `content/race.ts`: the Dock Cup, since step 14 the Frontier
Cup, since step 15 the Deep Cup and since step 16 the Crown Cup). The cup card picks the cup, the ship
and the class, and the cup keeps its rival and grid for all four races. After each race every place scores
(`CUP.points`: 15, 12, 10, 8, 6, 4, 2, 1). The field flies home behind the finish card first, so every racer has a time
and a place, then the card shows the points got. **Standings** after each race (ties go to the better place in the last
race, then the grid), **Next race**, and after the fourth **To the podium**: the top three on steps, and the top three
take a trophy (gold, silver, bronze). Beat your rival across the cup for a star on it. The best trophy and the star are
kept per cup and class in Race's save. Leaving a cup (from the finish card, the standings or the pause card) keeps
nothing. The sim is `sim/race/cup.ts` (`newCup`, `addRace`, `standings`, `trophyFor`, `beatRival`);
`tests/race-cup.test.ts` flies a whole Dock Cup with bots.

## Time trial

Alone on the lane, no pods, three laps at Pilot class, on a fixed seed (`TRIAL.seed`). The card picks the track (with
your best, its medal and the three medal times), the ship and the ghost: your best, the gold ghost, or none. With no
best yet, the gold ghost flies. The ghost is drawn see-through beside you (`RaceView.setGhost`, a hull with its own
materials at cloak 0.3) and goes a moment after its finish. At each line the note says how you stand on it
("0.4 ahead of your best"); the card has the time, each lap with its split, the medal and how far off the next one.

- **A ghost is only the presses.** A race steps the same on every machine, so the presses played back into a fresh
  trial world fly the same race again, to the step. In a trial your presses are rounded first (`trialControls`: steer
  in 1/32s, thrust in 1/16s, no item), in the run itself and on the tape, so what is kept is exactly what was flown.
  The tape is kept in runs of the same press, a byte a step at most, then base64 (`encodeGhost`): a whole race is
  5 to 7 KB even for the bot's always-moving steer, and a few bytes on a keyboard. The best run on each track is kept
  with its ghost in Race's save.
- **Medals.** Gold is the gold ghost's time, rounded up to the tenth (`TRIAL.gold`): the best bot alone in the trial's
  ship (`goldRun`, a tenth of a second to fly, once a visit). Silver is 5% slower, bronze 12%. Beat the gold ghost
  and it's gold. `tests/race-ghost.test.ts` flies the gold ghost on every track, plays its tape back and checks it ends
  on the same step, that it fits in 10 KB, and that `TRIAL.gold` is its time. When a track or the handling changes,
  that test gives the new times.

| Track | Gold | Silver | Bronze |
|---|---|---|---|
| Kellern Ring | 1:52.9 | 1:58.6 | 2:06.5 |
| Drift Belt | 1:45.2 | 1:50.5 | 1:57.9 |
| Gate Loop | 1:26.3 | 1:30.7 | 1:36.7 |
| Sentinel Run | 1:40.1 | 1:45.2 | 1:52.2 |

## Unlocks and garage

Trophies open everything, with no money and no grind (`sim/race/unlocks.ts`; the rows are `CUP_ORDER`, `START_SHIPS`,
`CUP_SHIPS` and `PAINTS` in `content/race.ts`):

| What | How |
|---|---|
| Dock Cup and its tracks, Cadet, Pilot, four ships (one a side: Enforcer, Strike fighter, Shade, Web layer) | From the start |
| The next cup, and that cup's two ships | Any trophy in a cup |
| A later cup's track, in Quick race and Time trial | Raced in its cup |
| Ace class (The Nine races) | Gold in every cup at Pilot |
| Mirror class (Ace, every track flipped left to right; The Nine races) | Gold in every cup at Ace |
| A paint: Night, Ember, Frost | 4, 8 and 12 time trial medals (bronze counts one, silver two, gold three) |

A cup not in the game yet locks nothing: its ships are open until it comes. Since step 16 all four cups are in, so the
Plasma cruiser and Spine lancer wait for a Crown trophy (a save that had them open keeps them). What is opened is kept in the save (`opened`, save v4), so
a cup added later never closes Ace again, and an older save opens what its trophies and medals earned when it first
loads. The podium and a time trial's card say what a result just opened.

Locked things stay on the pickers, dimmed, with a lock on the label and how they open in teal; the go button waits
until nothing picked is locked. The garage (a title row) shows all twelve ships in a hangar grid, the one on show as
a card with its bars, and its paint: own colours or any open paint, kept per ship (`paints` in the save). A paint is
each hull colour times the paint's tint (`HullView.paint`: the hull gets its own materials, lit parts keep theirs), on
the showcase and on your ship in a race.

Mirror flips a track's row (`mirrorDef` in `sim/race/track.ts`): left and right bends swap, warps turn the other way,
everything across the lane moves to the other side, stations stand reflected in z, and a fence switches at the same
moments on the other side (`flip`). Flipped twice it is the track again (`tests/race-unlocks.test.ts`, which also
walks a fresh save through every unlock and races the field round every flipped track).

## Pictures

The owner's 34 pictures from Lovable (brief: `/mnt/project-files/race-standalone/LOVABLE-PROMPT.md`), in
`src/art/race/` (slot `race` in `content/art.ts`, 2.1 MB in all; a screen only fetches its own). `tools/race-art.py
<zip or folder>` turns a delivery of `race__*.png` into them: backdrops 1920 × 1080, rows and track cards
1280 × 720, cup emblems and trophies 512 × 512 with the black round them cut out (a big hole inside, such as a ring's
middle, too; small shadows inside stay solid). A missing file leaves the plain look.

| Picture | Where |
|---|---|
| `title` | behind the Race title, Settings and Records (the menu sits on its dark left) |
| `mode-grandprix`, `mode-quick`, `mode-timetrial`, `mode-garage` | across the right of their rows on the title |
| `track-<id>` | across the right of the track card (Quick race, Time trial). Sixteen are in: the four tracks today and the twelve to come, so a new track's id is its picture's name: `lantern`, `quarry`, `ice`, `wreck`, `hollow`, `nebula`, `reef`, `comet`, `freeport`, `flare`, `well`, `crown` |
| `cup-<id>` | on the cup card; `cup-mirror` on the class card at Mirror |
| `load-<cup>` | the loading cover while a race is built: the track's cup's picture, the track, what it is (`launch()` shows it and builds the race two frames on) |
| `results` | behind the standings and the podium, the card on its dark left |
| `trophy-<gold,silver,bronze>` | on the podium when you win one |

While a full-screen picture is up nothing 3D is drawn behind it (the title, the loading cover, the standings and the
podium), which also spares the GPU.

## Tracks

A track is a row of pieces: `['s', length, width]` or `['l' | 'r', radius, degrees, width]`. `close` names two
straights whose lengths are solved so the loop ends where it began (the row's own lengths for them are ignored), and
`lineAt` puts the start line that far along, on a straight. `buildTrack` samples the line every unit or so, works out
how sharply each part bends and where the racing line sits (inside a bend, wide before it), and places the rings,
strips, rocks and the grid. The tests check every track turns a whole circle and closes with straights over 20 units.

Sixteen tracks, each one idea. The Dock Cup is Kellern Ring, Lantern Mile, Drift Belt and Gate Loop: longer since step
13, with gentle climbs and banks and two shortcuts each (below). The Frontier Cup is Sentinel Run, Cyrite Quarry, Ice
Ring and Wreck Field (step 14). The Deep Cup is Hollow Moon, Nebula Run, Thren Reef and Comet Tail (step 15); it opens
with a Frontier trophy, and its tracks with it. The Crown Cup is Freeport Market, Flare Sprint, Gravity Well and
Threshold Crown (step 16); it opens with a Deep trophy.

- **Kellern Ring**, round the Kellern Audit Dock (it stands in the infield): a long front straight into a fast
  sweeper, a tight left (shortcut), a climb, a tight hairpin round the dock's arm, a long drop and an S on the back
  straight, two lefts home (the first a shortcut). About 2,400 units, 46 s a lap at Pilot.
- **Lantern Mile**, through the hub's freighter lanes: three long lit straights that freighters cross on a beat
  (below), a tight left (shortcut), a climb, a hairpin round the hub, a drop and a last left (shortcut). Lanterns on
  posts line both edges. About 2,480 units, 47 s a lap.
- **Drift Belt**, through the Gutter's rock: narrow (22 to 26 wide) and twisting, with rock close on both sides and a
  switchback; drift or lose time. Shortcuts across the long left after the esses and the last left before the line.
  About 2,420 units, 45 s a lap.
- **Gate Loop**, a pair of old jump gates: a climb, a right (shortcut), a hairpin, then a warp (`['w', length,
  degrees]`): you fly into one gate heading west and out of the other heading north, round the corner. No lane between
  the gates; the warp's length counts as flown, so places stay right. Then an S and a left (shortcut). About 2,730
  units, 240 of them the warp, 46 s a lap.
- **Sentinel Run**, along the Sentinels' wall: long and fast, with three fences (`fences`) that block one half of the
  lane, then the other, every few seconds. The beams blink before they change; flying into the lit half spins you out
  (a shield takes it). Reshaped in step 14: a long straight into a fast left, a climb to a left (shortcut), a drop into
  a hairpin, a climb to the last left (shortcut) and a long home straight, the fences on the straights. About 2,510
  units, 47 s a lap (save 6 drops its old times).
- **Cyrite Quarry**, down a mining moon's open pit: a long climb out of the first bend, a tight right, a drop into a
  half-turn left, a twist along the pit floor and a climb out. Blast charges on the lane go off on a timer (below), one
  of them out in the rim shortcut's dust. About 2,260 units, 42 s a lap at Pilot.
- **Ice Ring**, riding a planet's ring: a long sweeping left onto the ice, a climb, an S, a long banked left into a
  right, a twist, and a wide last left. Four ice patches (below), one long one through the first sweeper. About
  2,500 units, 46 s a lap.
- **Wreck Field**, through a dead warship: past the broken hull, a climb to a right (shortcut), then into the wreck: a
  long hangar with two bulkhead doors and a left inside it, out through the breach in a drop, a left (shortcut), a roll
  past the bow and home. About 2,560 units, 48 s a lap.
- **Hollow Moon**, into a hollowed moon: a climb to a banked left (shortcut), into the moon through a portal ringed
  with boulders, down a tunnel that opens into the hollow, where four crystal pillars stand on the lane to weave
  round, out through the far portal in a climb, a left (shortcut), a drop, an S and a twist into the last left. About
  2,390 units, 46 s a lap at Pilot.
- **Nebula Run**, through a gas cloud: a long left, a climb and an S into the first bank of gas (below), where the
  lane's lights fade and lit buoys lead, a left (shortcut), a drop into the big banked sweeper and the second bank
  through a twist and a right, a left (shortcut) and home. About 2,400 units, 44 s a lap.
- **Thren Reef**, through a living reef: a long left, a climb where a pair of tendrils swing in and out across the
  lane (below), an S, one tendril swinging through the middle, a left (shortcut), a drop along the top past another
  pair, the big banked sweeper, a twist, an S and two tendrils staggered down the long straight, a left (shortcut)
  and home. About 2,420 units, 47 s a lap.
- **Comet Tail**, down a comet's tail: a right, a climb, a left (shortcut), a straight where ice drifts across both
  ways, a long left onto the tail's stream (a boost strip 400 units long down a 540-unit straight, with a lump of ice
  drifting over it), a left and a right, a twist, a left (shortcut), more ice and a long last left. About 2,430 units,
  44 s a lap.
- **Freeport Market**, through a free station's market: tight, 24 wide in the bends. A left (shortcut), an S, a right
  into the crane street (a cargo pod shuttled across it, below), a left (shortcut), a pod after it, a right into a
  hairpin, the long street down past three more pods, a right and the last hairpin (shortcut). Three short lines to
  learn. About 2,160 units, 41 s a lap at Pilot.
- **Flare Sprint**, close by a burning star: fast and open, 28 to 30 wide. A long climb where a flare blows to the
  right (below), a left (the one shortcut: the big sweepers are too long to cross in dust, and bots that tried were
  towed), a sweeping right onto a straight where one blows to the left, the big banked sweeper, a wide left and the
  long drop to the line, where one blows to the right again. About 2,460 units, 45 s a lap.
- **Gravity Well**, round a black hole: a left and a right up to it, then the long banked left round it, the hole at
  the bend's centre and the bend's inside open to it (below). Down the long straight away from it, a right (shortcut),
  a sweeping left and three lefts home (the second a shortcut). About 2,520 units, 46 s a lap.
- **Threshold Crown**, at the Threshold, the last gate: a left, a warp turning right, then through the Threshold's
  mouth into the half-circle round behind it and back out through it (below). A long straight that rolls right over,
  a right (shortcut), a climb, a warp turning left, a straight that rolls back, a left (shortcut), the drop and a last
  left onto the line. About 2,680 units, 460 of them the two warps, 45 s a lap.

The tests also check that rock stands clear of the lane everywhere, and that strips, crates and fences sit on gentle
lane and never in a warp; rings that would fall in a warp stand just past its exit gate.

### Shortcuts

`cuts: [{ piece: 3, lead: 35, tail: 40 }]`: the rail on the inside of bend 3 stands open from 35 units before it to 40
after, onto dust across the bend's inside. Out through the gap a ship is in thinner dust (`RACE.cutDust`, 62% of its
speed against 55% anywhere else), so a straight line across only pays on a boost (62% of a boosted top speed is 86%)
or a strip's push: taken flat it costs time. Back onto the lane anywhere: once out, nothing stops you coming in. The
tow still comes after 4 s out or 48 units off.

- **Seen**: no rail or pylons along the gap, the edge line in gold dashes, the pylons either end blinking gold, faint
  dust over the infield, and a dotted gold line across it on the small map.
- **The bots**: a sharp one (skill `BOT.cut`, 0.88 and up) with a third of its tank keeps it for the shortcut, lines up
  on the inside, then flies straight for the far end of the gap, boosting. The rest keep a couple of units in from an
  open edge.
- **Placing one**: a bend of about 90° with straights either side (the line across is a chord; a bend after a bend
  the other way makes a turn nobody can make). No rock in the infield (a test holds it). The bench draws the gap and
  the line across, and its survey says how much of the race the field spends out on one.
- **Mirror** flips it with its bend.

### Freighters

`crossers: [{ at: 0.14, period: 7, phase: 0 }]`: a freighter crosses the lane at that share of the lap, nose first, at
`FREIGHT.speed` (18 a second), waits past the far edge and comes back the other way, a pass every `period` seconds.
It is 14 long and 6.4 across (`len`, `beam`); flying into it spins a ship out (a shield takes it). The lane opens out
to 42 wide for 14 units either side of the crossing (`wide`, `flat`), easing back over 40 (`flare`): room to pass
behind one or ahead of it, or to ease off and let it by.

- **Seen**: the freighter comes down out of the traffic above, crosses and dives away under the far side, gold hazard
  lamps on it. Gold beacons either side of the lane blink from 1.2 s before one is on the lane (`warn`) until it is off
  it; dashed gold lines across the lane mark where it runs; teal lamps out along the freighter lane run in toward the
  lane from the side the next one comes from. A gold bar across the lane on the small map.
- **The bots** work out each freighter's passes exactly (`freighterOver`): if one will be over their place across the
  lane as they fly through, they steer for the nearest place that will be clear and that they can reach in time, and
  brake when there is none. A bot queued behind one braking for a freighter brakes too, rather than shove it into the
  freighter's path. A weaker one sees the freighter later. About one bot in a race is caught.
- **Placing one**: on a straight (a test holds 40 units either side with no bend), since the bots' timing reads the
  distance along the lane as distance flown. The period must be over a second longer than a pass.
- **Mirror** sends them the other way round.

### Blast charges

`blasts: [{ at: 0.21, off: -7, period: 4, phase: 0 }]`: a charge sits on the lane at that share of the lap and `off`
across it, and goes off every `period` seconds (`phase` staggers them). Anyone within `BLAST.r` (7) of it as it goes
spins out (a shield takes it). A charge may sit off the lane inside a shortcut, where taking the shortcut means timing
it.

- **Seen**: a squat canister with a gold lamp and a gold ring on the lane out to its reach. The lamp breathes slowly,
  then for the last 1.2 s (`BLAST.warn`) blinks faster and faster while the ring brightens. It goes in a gold-white
  flash, grit off the lane and a ring out to its reach. A small gold ring on the small map.
- **The bots**: a sharp one (skill over 0.75) works out where it will be when the charge goes and steers out of reach,
  as far as it can get by then, or eases off to let it go first. A weaker one sees only the lamp, late, and never
  brakes for it: it gets caught now and then (a test holds the numbers).
- **Mirror** puts each on the other side of the lane.

### Ice

`ice: [{ at: 0.075, len: 150 }]`: that stretch of lane is ice. On it a ship keeps only `ICE.grip` (30%) of its grip,
so it slides wide where it would carve; a drift on it charges `ICE.charge` (1.6) times as fast. Drift through an ice
bend and it pays; steer through it flat and you run wide.

- **Seen**: frost over the whole lane, crystal streaks, glints that catch the light, and the ring's ice drifting
  round the track below and either side of it. Pale frost over the lane on the small map.
- **The bots** fly it as they fly anything: their line already holds for the slide.

### Wreck Field

`hall: { from: 6, to: 7, lead: 10, tail: 45 }`: the lane runs inside the wreck from 10 units before path piece 6 to 45
past piece 7 (`Track.hall`, drawing only, `render/racewreck.ts`). A rib over the lane every 12 units in the hull's
cross-section (walls, shoulders sloping in to the roof, a deck under the lane), plating between them with panels gone
here and there and more toward the breach, warm lamps on the ribs (a few failing), a heavy frame going in and torn
plates bent out round the breach coming out. Three draws for all of it. A grey band on the small map.

Its fences are bulkhead doors (`door: true`): the same rule as a Sentinel fence (one half shut, then the other; flown
into, the shut half spins a ship out, a shield takes it), drawn as slabs that drop from the roof across the shut half
and rise back into it, gold and black hazard paint on their foot. The one about to shut comes down over the 0.8 s
warning, reaching the lane as it switches, with the gold lamps on its frame flashing; the one opening goes straight up.
A hit reads "A door shut on you".

**The bots and fences** (both kinds, since step 14): only the nearest ahead counts. A sharp bot works out which half
will be shut when it gets there; with the switch within 0.3 s of its arrival (`FENCE.guess`, which side is then
anyone's guess) it eases off and takes the side open after it. A weaker one reads the beams as they are, and once they
blink, the side they will leave open. Bots caught on Sentinel Run went from about nine a race to one or two; at
Wreck Field's two doors it is three or four.

### Hollow Moon

`bore: { from: 5, to: 7, hollow: [6, 6] }`: path pieces 5 to 7 run through the moon, piece 6 in its hollow
(`Track.hall` 2 in the tunnel, 3 in the hollow; drawing only). `sim/race/moon.ts` works out the rest for the drawing
and its test: the tunnel's width (`BORE.pad` past the lane, easing out to `BORE.hollow`, 60, in the hollow) and the
ball itself (`moonOf`: its middle off to one side of the line between the portals, as far as keeps the tunnel inside
it with rock over it and the rest of the lap clear outside it). `render/racedeep.ts` draws it:

- **The moon**: a cratered ball with holes where the lane goes in and out, boulders round each portal and the lane's
  teal spilling out of it. Its night side takes a little of the nebula's light from above and a warm rim round its
  edge, so it reads against the dark with the sun behind it, and it stays out of the race's haze (which would eat a
  ball this big).
- **The tunnel**: rock rings round the lane every two samples, pushed out by noise, with grain and bumps worked out on
  the screen. No sun reaches in: the racers' own lights (eight, one each) light it as they pass, and crystal veins in
  the hollow's walls glint where a light falls. Glints twinkle in the dark.
- **The pillars** (`pillars`, rows like rocks but on the lane): crystal columns from floor to roof, dark, each face a
  little different, streaks running up inside and their edges catching the light. They are solid (the rock rule). The
  bots take the wide side of each one (`PILLAR.clear` past it), start across sooner the sharper they are, ease off when
  they can't get across in time (`PILLAR.across`) and keep a ship's width off one alongside (`PILLAR.side`). Two races
  of eight at Pilot clip one 0 to 2 times a race; weaving costs the winner about 4 s over three laps.
- White dots for the pillars on the small map.

### Nebula Run

`gas: [{ at: 0.255, len: 310 }, ...]`: stretches of lane inside a gas cloud (`Track.gas`). The lane's line, glow,
chevrons and pulse fade out over 15 samples going in (`gasFade`), the rails stop, and lit buoys (`lampGain` 2.2) stand
where the pylons were: follow the buoys. Billboard banks of cloud (`GasMarks`, in the sky's nebula colours, never red)
sit along the stretch and thin out as the camera nears them; inside, the race's haze thickens and lightning flickers
now and then (none with reduced motion). A white band on the small map. The sim ignores the gas: it is a reading test,
not a grip one.

### Thren Reef

`movers: [{ at, kind: 'sway', r, period, phase, off, amp }]`: a tendril swinging through the lane, `off` ± `amp`
across it, there and back once a `period` (`moverAt` in `sim/race/track.ts`). Solid, the rock rule: flown into, it
pushes a ship off and takes its speed. A pair at one place with opposite `amp` swing in and out together: through
the middle while they're apart, round the outside while they meet. Mirror flips `off` and `amp`.

- **Seen** (`render/racereef.ts`): each tendril grows from the reef 30 units under the lane and leans out to where the
  race has it where it meets the lane, ribbed, violet glow bands over the lane and a lit tip curling the way it is
  swinging. Round the lane, clumps of bone and dusk spines with glowing tips, clear of the lane all round the lap.
  Two draws for all of it.
- **The bots** (both kinds of mover): a bot works out where each will be as it passes (a moment either side) and
  takes the nearest place within reach it won't be within `MOVER.clear` of; with none, the one it will be furthest
  from, easing off as it gets close. A weaker one sees it later, with less time to get across. Eight racers clip a
  tendril 7 to 15 times a race (about one pass in ten), ice one to three times.

### Comet Tail

`movers: [{ at, kind: 'drift', r, period, phase, off }]`: a lump of comet ice crossing from one edge to the other
once a `period`, starting and ending `MOVER.edge` (8) units past the lane's edge, to the right for a positive `off`.
Solid, like a tendril. The long boost strip is the tail's stream: on it, a ship is boosted all the way.

- **Seen**: pale faceted ice turning as it goes; the lumps before and after each one in its stream are drawn too, so
  ice comes in out of the dark and goes off into it rather than popping. Behind the stream's start, high up, the
  comet's head (a bright coma) and its two tails: a broad pale one of dust curving down and away, and a thin blue
  one of gas running straight. Each is a ribbon turned about its own line to face the camera, so it reads as a soft
  plume from any side (a cone drew as a searchlight). Dust slides down the stream (still with reduced motion).

### Freeport Market

Cargo pods are movers (`sway`, as a reef tendril) with `look: 'pod'`: a crane's gantry stands over the lane at each,
and the pod hangs from a trolley on its beam and is shuttled across between its bounds, the trolley a moment ahead
so the pod leans as it goes (render/racecrown.ts PodMarks). Solid, as rock. Bots read them as they read tendrils.

- **Seen**: dark steel legs with rungs, a brass beam with a gold band, amber lamps where the legs pass the lane; the
  pods ribbed containers in rust, olive, slate and umber with dull gold bands round both ends (they are a hazard).

### Flare Sprint

`flares: [{ at, len, period, phase, dir }]`: a stretch where the star's flares blow across the lane. Once a `period`
the lane warns for `FLARE.warn` (1.6 s), then a flare blows for `FLARE.blow` (2.4 s), to the right for `dir` 1. While
it blows it carries every ship across at `FLARE.drift` (10 units a second) on top of its own flying. A ship carried
(its nose not turned against it, and not yet pinned on the far rail) fills its boost tank at `FLARE.fill` (a quarter
of the tank a second). So ride it: be on the side it blows from when it warns, and let it take you across. Fight it
and you gain nothing; sit on the far rail and you gain nothing either. Mirror blows them the other way.

- **Bots**: a sharp one lines up on the side it blows from while the lane warns, then goes with it to just past the
  middle (short of the far rail); a weaker one only goes with it once it blows. Both ride for about a second each
  time through a stretch that blows.
- **Seen**: rows of dull gold arrows on the lane pointing the way it blows: faint while calm, blinking while it warns,
  running across while it blows. Over each stretch a flare arches up out of the star below the track and back down,
  brightening as it warns, light running up it; while it blows, thin streaks cross the lane with it. The star is a
  great warm glow far below (render/racecrown.ts FlareMarks). Gold and white, never red.

### Gravity Well

`well: { piece }`: a black hole at the centre of that bend (a left or a right). The bend's inside stands open (no
rail: it is marked on `open` as a shortcut's gap is, with gold dashes on the edge). In the inside part of the lane
(`WELL.band`, from a little inside the middle out to the edge) the hole's pull flings a ship on: its top speed up to
`WELL.sling` (12 %) and `WELL.kick` more thrust at the edge, less further out, with a `WELL.lean` in (3 units a second)
to hold against. Over the edge it is heavy dust (not a shortcut's lighter kind) and the pull drags the ship in at
`WELL.pull` (8 units a second) until it steers out or the marshal tows it. Racer `sling` is what it had this step.

- **Bots** fly the inside part, as close to the edge as they dare (`BOT.well`: the sharp ones closest), and aim
  further in by what they are sliding wide. At Pilot they take about half the sling on average and none goes over.
- **Seen**: at the bend's centre, a little under the lane, a black shadow in a flat disc of warm white light that reaches
  almost to the open edge, swirling faster toward the middle, the side turning toward you brighter. While the hole is
  well ahead of the camera the open game's traced black hole draws over it (render/singularity.ts: the disc bent over
  and under the shadow, the sky lensed round it); beside the camera its quad would fold up, so there the flat disc
  carries it. Inside the open edge a band of teal dashes runs with the race, faster toward the edge
  (render/racethreshold.ts WellMarks).

### Threshold Crown

`threshold: { piece }`: a half-circle bend with the Threshold across its ends. Only the drawing reads it: the ring
stands in the bend's ends' plane, centred on the bend, the portal out to `THRESHOLD.inner` of the bend's radius and the
stone out to `THRESHOLD.outer`, so the lane flies through its mouth into the bend, laps round behind it and back
through. A test holds the lane clear of the stone everywhere. Two warps and two twisted straights do the rest.

- **Seen**: forty blocks of dark weathered stone, each a little different, buttresses on the rim, a gold inlay and
  pale lamps round the mouth, spires on its shoulder and roots hanging under; inside it a slow blue and violet swirl
  that fades close to the camera, so flying through it is a shimmer, not a wall (render/racethreshold.ts
  ThresholdMarks).

### Ribbon lanes

Any piece can end with a lift: `['s', 170, 26, { twist: 1 }]`, `['l', 46, 180, 26, { bank: 30, rise: -10 }]`.

- `rise`: units climbed over the piece (below 0 goes down), eased in and out so the lane never kinks. The rises of a
  track add up to nothing; a test holds it.
- `bank`: degrees the lane leans. On a bend it always leans into the bend, whichever way the bend is written (so
  Mirror needs nothing); on a straight plus leans right. The bank eases from piece to piece over about 30 units.
- `twist`: a whole roll of the lane round its centre line over the piece (1 rolls right, -1 left).

Only the drawing reads the lift. `buildTrack` lays it into `Track.y` (height) and `Track.roll` (radians, plus leans
right) and `flat` says there is none. The race stays flat underneath: a racer is still somewhere along the lap and
somewhere across the lane, so the bots, the items, the ghosts and online play run the same to the bit with or without
it (a test races the Ribbon Test track both ways and compares every event). `sim/race/ribbon.ts` says where a flat spot
is drawn: the lane's centre lifted to its height, and "across" turned round the centre line by the roll, with the
lane's frame (forward, up, right) for anything standing on it. `render/ribbon.ts` does the same in Three's terms, and
everything placed by a flat spot goes through it: the lane, pylons, boards, hoops, strips, the gantry, gates, fences,
pods, items, ships, sparks, rocks and the HUD's marks. The dressing round the track (crowds, stations, panels) rises
with the lane's height but doesn't bank or twist. On a flat track every call is a no-op, so the cups' tracks draw as
they always did.

The camera is worked out flat round the ship, then carried by the lane's frame under her: it climbs, banks and rolls
right over with her, so she sits level in the picture and the world turns round her.

The one rule: **a track never crosses over itself** on the plane, or "where along the lap" would have two answers. A
test keeps every pair of far-apart lane edges at least 4 units apart. Keep rocks and dressing away from twists: they
don't roll with the lane.

**Ribbon Test** (`BENCH_TRACKS`, `?race&go&track=ribbon`): a banked left, a climb of 26 units to a banked right at the
top, a 170-unit straight that rolls right over, a banked hairpin down and the long way back to the floor. It is never in
a picker or a cup; the tests and the bench use it.

### Track bench

`tools/racetrack.html` (dev server; `?track=ribbon&kit=deep&cls=pilot`) shows any track from its rows, cups' and
bench's alike: the lane (lighter where it climbs), its edges and racing line, rings, strips, pods, rock, fences, warps,
the grid, the dressing, a tick on the low edge of every bank and a ring where the lane rolls over. Under the map, the
lane's height and roll along the lap; over it, eight bots flying a race now. **Survey** races whole races at a class
(`sim/race/survey.ts`, the field lined up the game's way) and gives the winner's race and lap, the best lap, time off
the lane and in dust, rail scrapes and pods per racer a lap, tows, and the six stretches (20 units each) where the
bots scrape most, ringed in gold on the map. It says when a Pilot lap is outside the 40 to 50 seconds a lap is built
for. **Fly it** opens the race with your ship on autopilot (`?race&go&bots&track=…&kit=…`).

Bots aren't people: the survey finds a bend nobody can take and a track that runs long or short, not whether it's fun.

### Adding a track

1. Its row in `TRACKS` (or `BENCH_TRACKS` while it's a sketch): the pieces, `close`, `lineAt`, width, strips, crate
   rows, rock, dressing, lifts. Its id matches its picture (`src/art/race/`, RACE.md "Pictures").
2. Open it on the bench. Fix what the map shows: rock on the lane, a strip in a bend, a crossing.
3. Survey it at Pilot: a lap of 40 to 50 seconds, nothing off the lane, no stretch scraped much above the rest.
4. Fly it, at both sizes, in its cup's kit.
5. Put it in its cup in `CUPS`. `npm run check`: the track tests race it, and the ghost test prints its `TRIAL` gold
   (`tests/race-ghost.test.ts`); copy that into `TRIAL`.
6. `node tools/race-bench.mjs --budget --tracks <id>`: inside the draw budget.

### Kits

Each cup has its own lane furniture (`render/racekit.ts`; `TrackDef.kit`, or the cup's by default, or `&kit=` in the
URL to try another). The same four pieces in each, so a kit costs the same draws as any other: pylons every 14 units
on both edges, a rail just outside each edge line, the checkpoint arches, and buoys on the calm straights, bobbing 6
units off the lane. The lamps on them stay teal and the bends' boards gold, whatever the kit.

- **Dock** (Dock Cup): clean dock steel; the slim pylon, the segmented hoop, a nav buoy.
- **Frontier** (Frontier Cup): scarred iron; a square post on a base plate, an octagon arch with heavy corner blocks, a
  drum buoy.
- **Deep** (Deep Cup): bone with a faint teal glow; a curved horn for a pylon, a ribcage arch, a seed-pod buoy.
- **Crown** (Crown Cup): gilded freeport brass; an obelisk, twin rings with spokes and ornaments, a lantern buoy.

## Looks

A lane in empty space has to read as a circuit, and the place round it as somewhere people came to watch.

- **The lane** (`racetrack.ts` TrackMarks): one shader over the whole loop. Bright teal edge lines with a soft glow
  either side, faint rumble chevrons just inside them leaning the way round, a thin cross line every 16 units for the
  sense of speed, and a pulse of light that runs round the edges at 64 units a second, faster than any ship, every
  220 units. The kit's pylons ("Kits" above) stand along both edges every 14 units; their lamps flare white as the pulse runs by.
- **The line**: a gantry of two lattice towers and a truss, a board under it with the track's name and the three
  start lights (gold as they come on, teal at the go, as the HUD has them), a chequer band on the lane. Its light bar
  flashes at the end of each of your laps; fireworks (teal, white and gold, never red) go up in the sky ahead of you at your finish.
- **Checkpoints**: the kit's arch round the lane, turning slowly, a teal light inside that flashes as you pass.
- **The place** (`dress` in each track's row, Scenery): crowds of parked ships in stepped rows with cabin lights and
  blinking nav lights (teal and steel blue), big haulers with running lights, the open game's sites and stations,
  and holo panels (the track's name; a gold one before the hard part: the hairpin, the switchback, the gate, the
  fences). None of it is solid; a test keeps it at least 25 units (panels), 40 (crowds) or 50 off the lane.
- **Pods** (`raceitems.ts`): a dark emitter on the lane throwing up a column of light, a holographic cube turning in
  it round a bright core. Taken, it breaks into light (shards, a flash, a ring); the emitter's rim charges round, and
  the cube builds itself again from the bottom up, flickering. The slot ticks through the items like a reel and the
  one you get lands with a small pop.
- **Items in the world**: spiked mines with a red blink and a faint red ring for their reach (a held one trails small
  and low under its ship, with a pinpoint light); seekers a small dark dart with a red light; a bolt a short white
  streak with a red glow, flashing where it glances off a rail; a shield a teal bubble lit at its rim; Overdrive a
  pale sheath stretched along the hull; a tow line a pulsing teal beam; webs gold, smoke grey.
- **Speed**: the open game's dust streams past as speed streaks; the lens opens on a start boost, a mini boost, a
  strip, a boost cell and a jump, and the view shakes a little on a knock (neither with reduced motion).

## The race

- **Lights**: 3.6 seconds of count. Thrust held as they go out (in the last 0.4 s) is a start boost; held before the
  last 1.4 s is a stall (0.7 s). Bots start well most of the time.
- **Flying**: the throttle is always open in a race; the stick steers, S or down brakes. Each ship has a top speed,
  pickup, turn, grip and weight (`RACE_SHIPS`); tops sit within an eighth of each other: the heavy ships are
  quickest on a straight, the light ones get going and turn. The picker shows the build (light, medium, heavy).
- **Drift** (Shift, RB, the Drift button on phones): hold into a bend; the ship hops into the slide, the turn
  tightens and a charge builds in three stages (teal, steel blue, white). Let go past one for a mini boost that grows
  with each. Let go too slow and the charge is lost.
- **Rails**: the lane has walls. A touch costs speed by its angle and turns the nose back along the lane; a drift
  pressed into a rail loses its charge.
- **Hit**: a mine, seeker or bump spins a ship for 0.7 s, then nothing lands on it for a second (a soft teal glow).
- **Boost tank** (E, the Boost button): fills from drifts and slipstream, burns at 1.38 times top speed.
- **Slipstream**: close behind another ship, in a narrow cone, fills the tank.
- **Strips**: teal chevrons on the lane; fly over for a push.
- **The dust**: off the lane the ship drags and slows. Too far off, or lost, and the marshal drone tows it back to the
  lane a little behind where it left.
- **Bumps**: ships push each other by weight; a hard hit spins the lighter one out for a moment.
- **Laps** count only with every ring flown in order; the ring search follows a racer a few samples a step, so nobody
  skips across the infield.
- **Places**: finished racers by time, then by how far round. The race closes 25 seconds after every pilot is home,
  or when everyone is. The clock runs on once it closes, so the field still out finishes on its own times.
- **Catch-up**: bots well ahead of the leading pilot lose a few per cent of speed, and those well behind gain it.

## Rivals and classes

Eight on the grid: you and seven rivals, all bots with names. The rivals are the game's own captains
(`content/race.ts` `RIVALS`, each a `captain` id from `content/captains.ts`), each in a ship of the race and with a
style of their own (`STYLES`, read by `sim/race/bot.ts`):

| Rival | Ship | Style |
| --- | --- | --- |
| Miles Vance | Enforcer | Clean: holds the racing line, wanders little |
| Hale Sorensen | Heavy cruiser | Blocks: takes the inside of the next bend when a ship is close behind |
| Brennan Kade | Strike fighter | Trigger: uses an item the moment it has one |
| Vera Hask | Interceptor | Dives: cuts the apex, brakes late, uses more of the lane |
| Ashgrove | Shade | Careful: keeps a shield for a seeker, stays inside, brakes early |
| Quiet Pell | Ambush fighter | Late: saves the tank, the boost cell and the lane skip for the last lap |
| The Loom | Web layer | Odd: takes the bends on the outside |
| The Nine | Plasma cruiser | Champion: clean and quick through the apex; only at Ace, and always there |

Each race draws a different field from the seed. Their skills spread over the class's range, weakest at the front
of the grid; the **cup rival** lines up last, beside you, and is the sharpest. Its name rides over its ship while it
is within 260 units and on screen, it is teal in the finish list, and its seekers lock on to you whenever you are
ahead of it (`RaceState.hunt`; the cups in step 8 make this the rival of a whole cup).

**Classes** (`CLASSES`, chosen on the card, kept in `wayward.race.class`): every ship's drive is scaled by the class,
and so are the rivals' skills.

| Class | Speed | Rivals' skill | Notes |
| --- | --- | --- | --- |
| Cadet | 85% | 0.45 to 0.7 | Steering help starts on |
| Pilot | 100% | 0.6 to 0.9 | The race as it was |
| Ace | 115% | 0.8 to 1 | The Nine in the field |

Best laps are kept per class (Pilot keeps the old key). `tests/race-rivals.test.ts` holds the grid, the class speeds,
that eight at every class on every track take every bend without a tow, the hunt and Pell's late items.

## Handling

The numbers live in `HELM`, `DRIFT`, `RAIL`, `TO_NINETY` and `ASSIST` (`src/content/race.ts`); `tests/race-feel.test.ts`
holds them, and `tools/racefeel.html` (dev server) flies one ship on a real track with them on sliders.

| What | Number |
| --- | --- |
| 0 to 90% of top speed | light 2.5 s, medium 3, heavy 3.5 |
| Steer | turns the next step; full helm in 0.12 s, back to the middle in 0.06 s, the other way at once |
| Drift stages | 0.7, 1.5 and 2.5 s of a neutral drift; boosts of 0.5, 0.9 and 1.4 s |
| Drift hop | 0.28 s, drawn as a lift; the hull leans into every turn, harder in a drift |
| Spin-out | 0.7 s, then a second untouchable |
| Rails | a graze costs 10% of the speed along the lane, a hit at 30 degrees or more 25%; once per scrape |
| Brake | speed dies away at `BRAKE` (2.4) a second from any speed, in a turn too: half a second takes over half of it |

- **Pads** (standard mapping, as the plan's controls table): the left stick steers (dead zone 0.12, a gentle curve),
  the d-pad too; RB drift, LB boost, X item, B or LT brake, A or RT on the lights (and to go with Hold to accelerate),
  Start pauses. Y is kept for looking behind. On the cards the d-pad or stick moves between
  buttons, A presses, B goes back, LB and RB change ship on the pick card. The controls card shows the pad's buttons
  once a pad is used.
- **Pause card settings**, kept on the device: *Steering help* (`wayward.race.assist`, off at first): with the stick
  left alone the ship follows the lane and keeps off the rails, and a push into a rail it is on is softened. It
  changes only what you send, so it is fair online. Hands off, it laps Kellern Ring touching a rail twice at most.
  *Hold to accelerate* (`wayward.race.hold`): the throttle opens only with W, A, RT or the stick pushed.

## Sound

Race is the only part of Wayward with sound (the open game, the Duel and the rest stay silent). All of it is made in the
browser with Web Audio from the rows in `content/racesound.ts`: no files, nothing to license. `race/sound.ts` plays it.

- **When it starts.** Browsers don't allow sound before a press or tap, so nothing is made until the first one on the Race
  page (any key, click or touch). A pad alone doesn't count; the first key or click does. If the sound only wakes after
  the go, the theme starts there and then. The sound holds while the page is out of sight.
- **The engine** follows your ship: a hum that climbs with speed (a bigger hull hums lower, `ENGINE.perR`), a whine, a
  roar on the throttle, a rush on a boost, a scrub in a drift and a note for each drift stage that trembles faster as it
  climbs, a rumble in dust and a hiss in a slipstream. The nearest rival within 30 units hums past, panned to its side
  and bent by how fast it closes.
- **Cues** (`CUES`): the three lights and the go, a start boost or a stall, each lap (a best lap adds a note, the last
  lap climbs to the octave), a place gained, a win fanfare, a shorter one for the podium, a soft fall for the rest; rails,
  rocks and bumps; strips and the three mini boosts; the crate, the reel ticking and the item landing; each of the ten
  items as it's used; caught, webbed, a hit that lands, a shield or mine taking one; a seeker's lock and its pip
  quickening as it closes; blasts; a warp. Only your own events sound at full strength. Knocks and blasts elsewhere are
  heard by distance (whole within 12 units, gone by 60) and panned. A knock waits 0.12 s after the last of its kind and a
  soft one isn't heard, so a pack grinding at the start is a few knocks, not a clatter; places traded back and forth
  chime once. No more than 24 cues at once; a compressor on the way out catches a pile-up.
- **The theme** (`THEME`): one loop in A minor at 126 beats a minute, eight bars a part: bass, a pad that breathes with the
  kick, drums, an arpeggio through an echo, and a lead in the fourth part. The last lap lifts it: the lead comes into
  every part and the hats double. It starts on the go and fades at your finish under the fanfare. Paused, it drops and
  dulls; the engine goes quiet.
- **Settings**: Sound and Music, each On, Quiet or Off (Settings), or On and Off on the pause card. A save from before
  sound has both on. The menus tick when a button is pressed.
- **Checked** in Chromium by recording a whole race from the page (a tap on the output): nothing clips (peak 0.7), the
  lights, laps, last lap and fanfare land where they should, and the pause ducks it to a fifth. Not heard on a real
  phone or laptop speaker yet.

## Camera and HUD

- **Camera** (`RaceCam`, numbers in `RACE_CAM`): lower and closer than the open game's chase camera, a bigger hull a
  little further off. The lens widens from 60 to 72 degrees with speed and to 78 in a boost; it leans 6 degrees into
  a drift (and a touch into any hard turn), falls back 14% for a moment when a boost kicks in, and shakes on a knock.
  **Q** (a pad's **Y**) looks behind while held. With reduced motion the lens holds at 64 and nothing leans, falls
  back or shakes. `tests/race-cam.test.ts` holds all of it.
- **HUD**: place, lap and time top left (the lap reads *Final lap* in gold on the last), the item under them (its key
  follows the device: Space or X), the map top right. A drift's three stages and the boost tank ride under your ship,
  where the eye already is. The final lap's call is bigger, between two gold hairlines. *Looking behind* shows low
  while Q is held; *Wrong way* and the mark for the ship ahead off screen are as before. Your cup rival's name rides
  over its ship (see Rivals and classes).

## Items

Four rows of five pods across the lane on every track. Fly through one with empty hands and, after a roll of 0.8 s,
an item is ready (Space or F; X on a pad; the item button over Drift on a phone). A taken pod is back in 1 s.
Hold back (S, a pad's B, or pull the stick back on a phone) as you use a mine, web or bolt to send it behind you.

On a phone the item button comes up over Drift as soon as a pod is taken, ticking through the items while dim, then
lights with the item's mark and its name beside it (with ×3 for cells). Like the game's own thumb buttons, Drift,
Boost and the item button take no events themselves: `race/app.ts` finds the button under a thumb (18 px of slack,
as `input/touch.ts`) ahead of the touch layer, so that finger never steers. A tap is kept until the next step reads
it, so a quick one is never lost. Until 1 January 2027 these buttons never got the finger on a phone, so items and
Drift did nothing there.

What you get leans on **how far behind the leader you are**, in seconds at about a ship's pace, not your place
(`ITEMS[...]` near, mid and far; `ITEM.odds`): level with the leader you get ways to defend, three seconds back ways
to fight, six or more back ways to catch up. The leader never gets a catch-up item, and Overdrive only comes to the
last two. A racer in the back half of the field gets boost cells three at a time (the slot shows ×3). Nothing kills:
a hit spins a ship out for 0.7 s, and a shield (or a held mine) takes one hit instead.

| Item | Does | Level / 3 s / 6 s back |
|---|---|---|
| Boost cell | A burst of speed; three of them in the back half | 25 / 22 / 16 |
| Mine | Held, it trails behind you and stops one seeker; used, it drops behind you and spins a ship out | 28 / 12 / 4 |
| Shield | 8 s; stops one hit | 22 / 10 / 4 |
| Seeker | Flies the lane after the ship one place ahead | 0 / 16 / 18 |
| Web | Thrown 30 units ahead, or dropped behind; a ship in it crawls for 1.3 s | 10 / 12 / 8 |
| Smoke | A cloud behind you; inside, a ship slides (a third of its grip) | 15 / 6 / 2 |
| Tow line | Hooks the ship ahead (within 90) and reels you up behind it, then a short boost | 0 / 8 / 14 |
| Lane skip | A jump 80 units along the lane; rings on the way count | 0 / 8 / 12 |
| Bolt | A straight shot along your nose (or behind you) at twice a ship's speed; glances off the rails twice | 4 / 18 / 6 |
| Overdrive | 5 s at 1.4 times top speed; nothing lands on you, a spin or a web is shaken off, ships in the way are shoved aside | 0 / 4 / 20 |

**A seeker coming for you** shows under your boost tank: two red chevrons and *Seeker*, pulsing (steady with reduced
motion), until it lands or is stopped. Hold a mine or a shield and it won't get you.

Bots use them too (`sim/race/bot.ts`), sooner the better they are: a boost on a straight, a mine kept while a seeker
comes, a mine, web or smoke with someone close behind, a bolt when a ship sits in line ahead (or behind), a seeker or
tow line at the ship ahead, Overdrive on a straight. With empty hands they steer for the nearest pod. Colours follow
the brand: pods and shields teal (information), webs gold (caution), mines, seekers and bolts red (a threat).

## Online

Race a friend: the card's "Race a friend" opens a room and its link (`?race&r=<id>`) brings a friend into it. A room
is the Duel's two-seat room at its own address (`/api/race/room/<id>`, the same Durable Object class, never on the
Duel's battle list), and the race runs on the Duel's rollback (`sim/duel/rollback.ts`, generic over its world since
this step): every device plays the room, only controls cross the wire, and a hash every second catches a desync.

- **The lobby**: each pilot shows a ship (it travels in their controls, like a Duel's pick) and readies up. The first
  pilot in (the host) picks the track and the bots (none, two or four). The race starts when both are ready, or 20 s
  after the first one is (`ROOM.wait`); alone, Race now starts at once.
- **A friend who comes in during a race** watches it (the camera on the other pilot) and races the next one.
- **A pilot who leaves** hands their ship to a bot (skill 0.85), so the race finishes as it was.
- **After the finish** the room shows it for 5 s, then the lobby: the order, races won between you, and the next
  track already picked.
- In a race the drift travels on the Duel's guns bit, the item on the torpedo; lobby controls always carry a ship and
  race controls never do, so the steps either side of a start can't be read as the other.
- Online there is no pause: the card is a way out, and the race goes on.
- A race room quits a silent pilot after 12 s (`RACE_SILENT_MS`; a Duel's is 5 s): the race view is built when the
  race starts, mid-room, so a phone compiling shaders then has no start-up grace. The friend sees "Waiting for your
  friend's connection" meanwhile. Not measured on a real phone.

## Balance

`npm run pilot:race` writes [BALANCE-RACE.md](BALANCE-RACE.md). The first run had the grippy Custody ships winning
most races and the slippery Office and Thren ships none: grip now spans 6.2 to 8.8 (it was 4.6 to 9.5) and the top
speeds were fitted so every ship wins near its share with all bots at one skill. With all four tracks the light,
nimble ships (Interceptor, Web layer) won too often and the heavy ones too seldom, so the tops were fitted again over
1,800 races on every track (each ship's mean place towards 3.5, four rounds): they spanned 40.2 to 45.3 (41.5 to 43.6 since step 19, below).

With the rails (step 3 of the standalone plan) grip counts for more, and the grippy Custody ships won up to 28%:
grip now spans 6.4 to 8.5, and every ship wins 13 to 20% of races. Nobody leaves the lane now; winners come home
in 98 s (was 103).

With eight on the grid (step 5) a fair share of wins is 12.5%: every ship wins 8 to 15% with all bots at one skill.
The race as it plays (the rivals at Pilot) changes lead 7 times and is won from fourth or lower at the last lap 10% of
the time; winners come home in 115 s at Cadet, 98 at Pilot and 91 at Ace. The Strike fighter sits lowest (8%), but a
nudge to its top speed sent it to 21%, so it stays.

With items v2 (step 6) a racer uses an item every 14 s (it was 27 s: a fourth row of pods, five across, back in
2.5 s, and bots that steer for them), and the race is won from fourth or lower at the last lap 19% of the time
(Gate Loop 33%), with 8 lead changes; the leader is spun on the last lap 0.34 times a race. Every ship wins 9 to 19%:
the Mote, at 19%, is a touch over the 16% target; the balance step looks at it with all sixteen tracks.

The balance step (step 19), with all sixteen tracks: the new tracks are longer, with long straights and gentle bends,
so top speed counted for more than turning and getting going, and the three heavy ships won most races (Plasma
cruiser 48%, Spine lancer 35%, Heavy cruiser 22%; the Interceptor 1%). The tops were pulled toward their mean, to 40%
of the old spread (a sweep of 0.6, 0.45, 0.4, 0.35 and 0.3 over 160 to 256 races each: at 0.45 the heavies still led,
at 0.3 they came last): they now span 41.5 to 43.6, heavy still fastest, and each ship's acceleration is again
`top * ln 10 / TO_NINETY`. The first pilot after it had every ship winning 8 to 17%; a tenth off the Plasma cruiser
and onto the Mote brought the pilot's table to 9 to 15%, round the 13% share. Items came every 17 s
(12 to 15 wanted): bots holding an item longer made no difference (they now use one after 2 to 3 s, `HOLD` in
`sim/race/bot.ts`), but the pack reaching a row the leaders had just emptied did: crates now come back in 1 s (was
2.5), and a racer uses an item every 15 s. With more items about, the race is won from fourth or lower at the last
lap 16% of the time (was 11%) with 15 lead changes (was 13). The time trial golds moved a few tenths with the speeds
(Thren Reef 2.2 s quicker, Freeport Market 2.1 s slower).

## Performance

Race has its own quality governor (`race/quality.ts`, on the game's `QualityGovernor`). Each race starts where the last
one settled on this device (`wayward.race.tier`; before the first race, the main game's `wayward.tier`) and tries one
drawing size better while the lights count down, which is a quick verdict window. In the race it draws smaller when
frames run slow and gives up a tier only when the sizes are spent; it climbs back only at a quiet moment (the pause
card, the results). A tier change builds a new post chain at once (`RaceView.setTier`). Where it settled is kept at the
finish. `?quality=` pins a tier and turns it off.

With **Performance reports** on (the main game's Settings), Race sends records to the same reports as the open game:
`mode` is `race`, `where` the track (`kellern online` in a room), only frames of a race in motion count (not the card,
a pause or the results), and each finish sends the race's last window at once. Start-up phases are `title` (the card),
`launch` and `ready` (the view built and drawn once).

`?perf` shows the readout (`ui/perf.ts`) with Race's own switches: Post, Shadow, Sky, Stars, Rocks, Track (lane,
hoops, gantry, fence, scenery, stations), Items (pods and items), Ships, Effects, HUD and half size.

**Budget.** `npm run bench:race` (`tools/race-bench.mjs`) races each track with bots from a fixed seed on High at
1600 x 900 and counts a frame at the start and every ten seconds of the first two laps, across every pass. CI runs it
with `--budget` and fails a track over **150 draw calls on average, 220 in its busiest frame, 500 k triangles in any
frame, or any shader program linked after the start**. `--by` shows what each readout layer costs in the same frame.
Cloud figures, 26 December 2026, eight on the grid with items v2 (software WebGL, draws stubbed, so counts and not
times):

| Track | Draws, mean | Busiest | Triangles, most |
| --- | --- | --- | --- |
| Kellern Ring | 123 | 149 | 239 k |
| Drift Belt | 134 | 165 | 382 k |
| Gate Loop | 131 | 167 | 355 k |
| Sentinel Run | 135 | 161 | 318 k |

1 January 2027, after the Dock Cup rework and Lantern Mile: Kellern Ring 129 / 153 / 286 k, Lantern Mile 135 / 166 /
281 k (its freighters are one hauler as instances, a draw a material for all of them), Drift Belt 135 / 158 / 378 k,
Gate Loop 128 / 167 / 384 k, Sentinel Run 132 / 165 / 349 k. Cyrite Quarry 127 / 158 / 265 k and Ice Ring 121 / 152 /
270 k (the charges are one canister as instances, their lamps and rings a draw each; the frost and glints a draw each).
Step 14b: Sentinel Run reshaped 137 / 161 / 338 k (its Sentinel Watch holdfast went: seen down the new long straights it
cost about 28 draws, 156 on average with it), Wreck Field 138 / 165 / 305 k.
Step 15a: Hollow Moon 127 / 159 / 345 k (moon, tunnel and pillars a draw each, the boulders one instanced draw, the
glints one), Nebula Run 121 / 159 / 293 k.
Step 15b: Thren Reef 115 / 149 / 325 k (the tendrils one instanced draw, the spines one), Comet Tail 128 / 160 / 300 k
(the ice one instanced draw, the head and tails four, the dust one).
Step 16a: Freeport Market 130 / 145 / 256 k (the cranes one merged draw, pods, trolleys and cables one instanced draw
each; the free station in the infield is the rest of the rise), Flare Sprint 114 / 144 / 241 k (arrows, streaks and
arches a draw each, the star two).
Step 16b: Gravity Well 125 / 147 / 275 k (the shadow, the flat disc, the traced hole and the sling band a draw each),
Threshold Crown 129 / 161 / 393 k (the ring one merged draw, its lamps one, the portal one).
Step 20, the final pass with sound and the balance in, all sixteen: Kellern Ring 131 / 161 / 299 k, Lantern Mile 127 /
166 / 282 k, Drift Belt 137 / 156 / 389 k, Gate Loop 132 / 167 / 381 k, Sentinel Run 137 / 161 / 340 k, Cyrite Quarry
126 / 158 / 275 k, Ice Ring 125 / 152 / 270 k, Wreck Field 133 / 165 / 299 k, Hollow Moon 129 / 159 / 345 k, Nebula Run
117 / 159 / 293 k, Thren Reef 119 / 149 / 325 k, Comet Tail 121 / 160 / 299 k, Freeport Market 128 / 147 / 261 k, Flare
Sprint 121 / 144 / 265 k, Gravity Well 128 / 155 / 269 k, Threshold Crown 126 / 161 / 358 k. No program links mid-race
on any. The sound costs no draws; its work runs on the browser's audio thread.

Two more ships put Drift Belt at 160 and Sentinel Run at 152; the tinted merges below brought them back. With six
and the race camera (step 4) they were 134 and 127. Items v2 moved the field, and one Sentinel Run frame caught both
towers of a fence near the camera: 218 draws, 83 of them the two towers as themselves. They now stay in the batch, at
their plain level, until within 19 units (they were themselves from 64).

Before these economies the same frames were 142 to 311 draws and up to 1.1 M triangles, and shaders linked mid-race
at 4, 10, 20 and 30 seconds. What does the saving:

- **Lean shapes** (`render/lean.ts`): Race always builds the lean rocks and hulls.
- **Warm-up** (`RaceView.warm`): every program links behind the lights, hidden pools and the hit flash included, then
  one frame is drawn off screen so the sun's depth programs link too.
- **Baked dressing** (`render/bake.ts`): the still parts of the scenery, stations and gantry are merged by material
  and by 480-unit cell; a station's turning ring is baked in itself.
- **Instancing**: the fence towers until they are close (one draw a material for all, at their plain level), the hoops (two
  draws), the start lights (one), the lane rocks (`RockView.batchBulwarks`, one draw a shape, each rock culled against
  the view with a margin for its shadow).
- **Hull economies** (`HullLod`): a hull behind the camera isn't drawn, only those within 30 units cast a shadow and
  then only their big parts, and past 60 units the small parts (patches, trim) go and the rest is two draws: the
  plating, and the lamps.
- **Tinted merges** (`render/tint.ts`): coats that differ only in colour (the same shader, maps and glow) become one
  mesh with each coat's colour on its vertices. Far hulls use it, and so do the dead hulks under the lane, the far
  landmarks, and the scenery bake (there also the same roughness and metalness to a tenth, since a station can pass
  close; a strobe, a neon or a flickering panel keeps its own mesh).
- **Rock economies** (`RockView.setLod`): fungus and coral only within 80 units, a coarse shape past 90.
- **Far sky**: half the far rock clusters, and nebula wisps out of view aren't drawn (every one kept).

## Dev

`/race` (or `?race`) opens the Race title. `&go` skips to a race, `&track=kellern`, `&ship=<id>`, `&seed=<n>`, `&kit=dock|frontier|deep|crown`. `&bots` lets a bot fly your ship
(for screenshots; online it is also always ready). `&perf` shows the readout, `&quality=high` pins a tier, `&lean=0` builds the full shapes. `&r=<id>` enters a room; `npm run dev` serves the rooms itself
(`tools/duel-dev-rooms.ts`), so two tabs can race. `window.__race` has `loop`, `quality`, `world()`, `rb()`, `view()`, `begin()`,
`enterRoom(id)`, `stepN(n)`, `give(item)`, `renderer`.
