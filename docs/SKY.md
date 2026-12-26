# The sky and the deep

Back to front, all in `src/render/sky.ts`, `starfield.ts` and `environment.ts`. No new draw call
per frame beyond four star layers; nothing is created per frame.

| Layer | What | Moves against the ship's travel |
|---|---|---|
| Nebula | Baked once per system on the GPU (five clouds, band, dust lanes, bright wisps, a magenta accent). The dome lays a seamless detail tile over it at two scales and slides it, so the gas thins and folds without repeating. | slowly (a sine, ±4°) |
| Far worlds | A planet (rings, moon), now and then a second small world, far works. | slowly |
| Stars | Four Points layers: dust (9,500), mid (1,300), bright (110, halo, cross, twinkle), lamps (a dozen far lights, pulsing). Seeded by the sky and thicker along the band and in clumps. | each its own rate; the nearer, the more |
| Wisps and far rocks | Sprites under the plane, a few drifting dark rock clusters, tumbling hulks. | the most |

Every slide is a sine of the distance flown, so nothing runs off in a long run.

- `?quality=low`: half the stars, half the wisps and rocks, no detail tile (no extra shader work).
- Reduced motion: the twinkle, the pulse and the gas hold still.
- `?nospace` turns the sector's space features off, not the sky.
- The detail tile uses the bake's own program (`uMode`), so it adds no shader to compile.
- Not measured: GPU time. The cloud pass costs two texture reads per pixel; test on a phone.

## What happens in the deep (`phenomena.ts`)

Rare things at infinity, chosen per sky from the region's leaning (`PHENOM`, by palette):

| Kept for the system | Passing |
|---|---|
| A black hole and its disc (`singularity.ts`, star lensing included). Most likely in the Drift Deep and the Last Lanes. | Shooting stars, and now and then a shower of three to six from one radiant |
| An energy rift: a torn lens with a dim other sky inside, a colour split on its rim only, wisps and motes. Most likely in the Hollows and the Last Lanes. | A far flash, white-gold (never red): the Breaker Yards and the Salvage Belt |
| A storm cell in one of the nebulae: lightning every 7 to 23 s, sometimes a double | Far traffic: a few lights crossing the sky over minutes (the Free Ports) |
| A lit heart in a cloud (baked): young stars lighting the gas from within | |

At most one of a hole or a rift per sky. A nebula closing in hides them. Reduced motion keeps what is there and lets nothing pass.
`?phenom=hole|rift|storm|busy` puts that thing in every sky, at the camera's first bearing (a screenshot rig).

Planets now have phases: most are lit from the sun's side, some half, a few a thin crescent with the air lit round the dark limb.

## Landmarks (`farworks.ts`)

Seven far works: ring station, fleet at anchor, hulk, broken orbital ring, dead relay (one wing torn off), mining rig on a dead
rock, and the spire (something nobody built, cold light in its joints). Each region leans to its own (`LEAN`): the Reach has
stations and relays, the Breaker Yards wrecks, the Hollows the spire. The bench is `tools/farworks.html?work=0..6`.

## Colour, the big planet and the sun (2026-11-01)

The owner asked for a No Man's Sky kind of sky: colour in the sky itself, the HUD protected another way.

- **Two colours a sky.** The ten palettes are bold pairs (the Reach violet and teal, the Marches rose and gold, the Hollows
  green and magenta, the Salvage Belt amber and teal, the Free Ports gold and rose, and so on). The deep is washed with both,
  never empty black. No sky is red.
- **A big planet.** The main world is 22 to 36 degrees across, with a thicker glowing air edge. It is kept clear of the sun.
- **The sun.** Low on the horizon on the key light's bearing (`SUN_AZ`, `SUN_EL`): a hot core that blooms, a wide glare,
  slow rays and a faint spike. It replaces the old bright star.
- **Warm and cool.** The key light takes the sun's warmth; the rim behind takes the sky's second colour, cooled. Distant rock
  fades into the sky's colour, not into black.
- **Grade.** No colour drain any more, a softer vignette and less grain (`post.ts`).
- **The HUD.** Soft dark pools under the four corners (`#hud::before` in `hud.css`): no blur, one static layer.

## The rest of the list (2026-11-01)

- **Rocks.** Each mineral has its own tint and a faint glow on the rim and in the far cast: basalt warm brown, iron
  steel blue, rich violet (cyrite), volatile cyan (`rocks.ts`, cache key `stone-rock13`).
- **The ship.** Off-white plating with a bold worn ochre stripe (`LIVERY` in `wayward.ts`). Smaller on screen: the camera
  sits lower and further back (`camera.ts` ELEV 20°, PITCH 13.5°, VIEW 11 x 6.2). Since 2026-11-18 the closest zoom is cinematic
  (below).
- **Dust.** The motes take the sun's colour; past about half of top speed they stretch into faint speed streaks and brighten.
- **Jump arrivals.** A slow sweep: the shot opens wide, high and 120° round to the side, holds 1.5 s, then swings in behind
  the ship over 6.5 s (`Sector.arriveSweep`). A fight or a pop-up cuts it short; never with reduced motion. The HUD shows the
  system's name like a film title, low in the middle, for 8.5 s (`Hud.titleCard`); "Scanning for transmissions" is its last
  line. On the road nothing else is said and no card or call opens for the first 9 s (`FLOOR.arrival`, the floor's hush;
  owner 2026-11-01: "first the animation should finish, then stuff can come in").
- **A still world.** Paused or docked, the shot sways slowly round the ship. Photo mode (pause card) hides the HUD and the
  card and circles the ship, a little further off and lower; any key or tap brings the card back.
- **Colour mood.** A split tone in the grade (`MoodEffect` in `post.ts`): the sky's main colour in the shadows, its sun in the
  lights. Medium and High only (Low has no post chain).

## Calmer middle, lit far rocks, a softer planet (2026-11-01, owner's review)

- **The middle is the ship's.** The dome dims the cloud round the ship's place on screen (`uFocus`, `CENTRE_CALM` in
  `environment.ts`) to about a seventh, so colour sits toward the edges. The wisp layer is fainter; the vignette is back up a little.
- **No flat blue blobs.** The backdrop rocks deep in the fog were fading to a bright flat haze; the haze is darker now, and the
  far rock clusters are lit (flat-shaded Lambert) with a glow of the sky's haze in their shadows.
- **The sun lights the sky.** The cloud near it is warmed in the dome, a faint four-ghost lens flare shows when you face it
  (`FarBodies.face`), and the glare swells a little.
- **The planet.** A wide soft terminator, the nebula's light on the night side, a thin air rim all round, and the ring's shadow
  on the day side.
- **More far events.** Far flashes in the Reach and two Arcade skies; shooting stars in the Hollows and the Last Lanes.
- **Depth when turning.** About 420 dim near stars sit at a real distance far under the plane (`depth.ts`), in a box that
  follows the ship, so they slide against the stars at infinity when the camera swings. Every 22 to 55 s a dark rock
  tumbles past right by the lens at one edge of the picture (0.75 s, stretched along its path). Not with reduced motion.

## Cinematic flight (2026-11-18)

- **Camera** (`camera.ts` `FRAMES`, `COCKPIT`). Three views: the pause card's Camera row (Chase, Wide, Cockpit), the title's
  Settings, and Tab, Shift+Tab or C in flight; kept per device in `wayward.view`. Chase, the default, is the old view (20° up,
  13.5° down, a 52° lens, VIEW 11 x 6.2). Wide (`cinematic`) is close and wide (17°/7°, 72°). The Engine level view (11°/-3°) was
  dropped with the owner's pause card mockup (2026-11-18); a saved one opens as Wide. Cockpit is a flight
  sim's eye at the prow, level and looking 2° down, the hull hidden (`inCockpit`), banking up to 18° into a turn (72°). The lens stretches with speed in every view. Z zooms the
  chase views (`ZOOMS` 1, 1.45, 2.1). A jump, the reveal, an arrival, photo mode and the bay always use the chase rig:
  the cockpit eases out for them and back after (user 2026-11-18: the low view was too low to play by default).
- **Light** (`environment.ts`). The star's key is harder (`KEY` 6.2); the ambient bounce is the nebula's own colour at
  low strength (`HEMI` 0.24), so shadow sides stay deep. Bloom only takes high-luma pixels (threshold 0.82, smoothing
  0.14, `post.ts`); the bridge visor now sits just over that line.
- **Hull.** Paint at roughness 0.55 to 0.65 and metalness 0.22, so the key light glints on plate edges.
- **Rocks.** One far backdrop asteroid in nine is a colossal anchor (30 to 66 units across, `rocks.ts`).
- Bench: `tools/ship.html?view=game&cam=chase|cinematic|cockpit&zoom=0..2` is the flight camera itself. Not measured: real-GPU look and cost.

## Backdrop pass (2026-11-18)

A review against a "richer space" brief found most of it already here (nebula with dust lanes, four star layers, a
landmark planet and sun on the key's bearing, fog in the nebula's colour, sunlit dust, far works, ACES grade). What was added:

- **Star temperatures.** A few dim ember dwarfs (orange, never red) and amber stars join the warm whites and blue-whites (`starfield.ts`).
- **A landmark in every sky.** The one-in-seven "just the deep" sky is gone; every system has its world (`paint`). The draw is kept, so seeded skies are otherwise unchanged.
- **Far strobes** (`farworks.ts` `beacons`). Each far work has three nav lights (its top and two ends), white or amber, a long dim hold and a short flash on their own beats. One Points draw; reduced motion holds them at a dim glow. Not red: red stays the threat's.
- **Dust glints** (`environment.ts`). Facing the star, single motes flash on their own beats; looking away they stay dull. 300 colour writes a frame, no allocation.

Region mapping of the brief: Kethar Belt is the Salvage Belt (amber dust and teal), Black Reach is the Drift Deep and Last Lanes (indigo, violet, magenta accent), the Verge is the Breaker Yards (rust copper and steel teal). Not measured: GPU time.

## Distance pass (2026-11-18, owner: far things looked grey and cut out)

- **Aerial perspective** (`aerial.ts`, installed by `createRenderer`). Replaces three's fog chunks for every material. Toward
  the star the haze is brighter and warm (in-scatter); away from it, the sky's colour. The haze takes contrast first and never
  all of a thing (at most 84%, a lit face keeps 30% more), so far rock reads as lit stone in a coloured haze. The near
  bubble's exp2 curve is unchanged. `thinFog` (monuments) patches the new line (`fogTint, fogFactor )`).
- **Sky light on the limb** (`rocks.ts` `SKY_LIMB_*`). Every rock's edge takes a little of the nebula's colour (`WORLD_RIM`),
  more with distance, so far rock is outlined against the sky instead of standing as a flat shape.
- **Far rock detail.** The backdrop asteroids are full-detail shapes (icosphere 4, was 2), 150 of them (was 90); the far
  clusters and the debris under the field use the field's stone shader, not flat facets.
- **Sharper picture.** High: pixel ratio up to 2 (was 1.5), a 4096 sun shadow map (was 1024; 2048 at the same softness since PERF pass 49) with a wider filter; Medium:
  1.5 and 1024. Phone and Low are unchanged.

Not measured: real-GPU cost. The owner asked to put the look first; the governor still drops a tier on a slow machine.

## The great nebulae (2026-11-20, owner's Hubble references)

Every sky now carries one great shaped nebula, painted into the bake (`Hero` in `sky.ts`, `hero()` in the bake shader),
round the far side from the planet and clear of the sun. Four kinds, after the owner's pictures:

| Kind | After | What |
|---|---|---|
| `pillars` | Eagle, Carina, Horsehead | Dark columns of dust standing out of a ragged bank, lit gas behind combed along the light, the heads rimmed toward their star |
| `bipolar` | Butterfly, Hourglass | Two lobes blown out of a pinched waist, walls brighter at the edge, filaments, a dust lane across a hot core; now and then a ring round the eye |
| `bubble` | N44F, AG Carinae | A clumpy bright wall round a hot star, a cavity inside, the field's gas and dust lanes outside |
| `remnant` | Crab | An oval cage of tangled filaments, hot colours at the rim, a pale glow filling it |

Each region leans to its kinds (`HERO_LEAN`). Colours come from the palette, so no sky turns red: where the pictures are
red (hydrogen), the game uses the region's own pair. The bake is now 4096 wide (was 2048), once per system.
`?hero=pillars|bipolar|bubble|remnant` paints that kind just right of where the camera first looks; the bench is
`tools/sky.html?palette=0..9&hero=…`.

Also: more warm stars (amber and orange, as in the Hubble fields), the black hole about 1.7 times larger, the rift wider
and softer at the rim. Not measured: real-GPU bake time and memory (one 4096 x 2048 target).

## Dust in front of the stars, and closer worlds (2026-11-20, effects plan step 7)

- **Dust hides stars.** The sky bake's alpha says how much starlight gets through (dark lanes and the great nebula's dust
  stop most of it). The star layers read it (`starfield.ts` `setSkyMap`), so stars no longer shine through a lane.
- **Gas giants.** Belts slide past each other slowly (alternate belts run opposite ways), shear into eddies at their edges,
  and carry one oval storm with a pale rim.
- **Rock and ice.** Ridged highlands, frost at the poles, blue-tinged cracks in ice and a small sun glint on it. Cloud drifts
  (faster at the equator) and throws its shadow on the ground beside it. Moons have no air, so no cloud.
- **Air.** Toward the limb the ground fades into a sunlit haze of the air's colour and the disc darkens a little. The halo
  is a thin shell (1.1 radii, was 1.16), lit on the sun's side, and brightens into a ring when the sun is behind the world.
- **Rings** are lit on their sunlit face; from the dark face only the thin parts glow.
- Drift runs on `FarBodies.tick`, so reduced motion holds it. GPU cost not measured (one more cloud lookup per planet pixel).

## No washed-out greys (owner 2026-11-21)

The owner dislikes the pale grey and lilac wash that rocks, props and hulls took on under the hard key. Under the key (6.2) and the
neutral tone map, a mid-grey albedo lit face lands near the shoulder and reads as a flat, pale cut-out. So:

- rock: tinted per kind, darker (`* 0.62`), less desaturated; iron is a blue-grey, not a pale steel;
- the sky's reflection on hulls is weaker (`SKY_GAIN` 1.2, was 2.6);
- bare steel where paint is chipped (`kit.ts` wear) is a worked dark steel, not a pale grey;
- far works, hulks, monuments, the Breakout and site structures, the Kellern and Holdfast ports, the depot's bronze and the
  stock (pre-rename) hull are all dark worked metal with a breath of colour.

New props follow suit: keep structure albedo under about 0x50 per channel and put colour on the paint, not a light grey.

The pale beige far ship near the sun was the sky's rim light (kit.ts `WORLD_RIM`), not its paint: at full strength
it lit every face of a far work in the sky's colour, a flat wash that no darker paint could cover. Far works now take a
fifth of it (`metal({ rim })`).

## Gas you can fly into (space plan step 1, 2026-11-21)

Veils, shrouds, storm cells and static fields (`render/gas.ts`) are a few dozen lumps of lit gas through the bank's height,
above and below the ship's plane, one instanced draw per bank. A 4x4 atlas of cloud shapes is baked once on the GPU
(1024, 512 on Phone and Low) with density, a normal and a depth glow per pixel, so the sun lights one side of each lump and
the far side takes the sky's second colour (`setGasLight`, from `Environment.setSky`). Lumps sort far to near four times a
second and thin away close to the camera, so flying in, the gas parts round the ship. A storm cell throws a stroke every
1.5 to 7.5 s that lights the gas round it (`gasFlash`). Curtains are strip meshes with drifting rays and a bright hem.
Gas is held well under white and its tint pushed away from grey: a bank that blows out reads as the pale wash the owner
does not want. Phone and Low build 55% of the lumps. GPU cost not measured (cloud has software WebGL only).

## The middle distance (space plan step 2, 2026-11-21)

`render/midgas.ts`: nine banks of gas and dust (five on Phone and Low) a few hundred metres to two kilometres out, high
or low, never in the ship's plane. Two in three are gas lit in the sky's own colours, one in three a dark dust lane.
They sit on a 3.6 km repeating tile anchored in the world, so they slide past at their own pace as the ship travels, and
fade in past 320 m and out before 1.8 km, so none pops at the tile's edge or comes close. One gas draw each (gas.ts);
rebuilt per sky from its seed. GPU cost not measured.

## Light that travels (space plan step 3, 2026-11-21)

- Sun shafts (`render/post.ts` ShaftsEffect, every tier with the post chain since PERF pass 49): a march toward the sun's
  place on screen gathers what is bright on the way; dark things between (rock, hulls) break it, so a rock against the
  sun throws a shadow shaft. Added light in the sun's colour, at most 0.42, only on what is past a few hundred metres (by
  depth), and fading as the sun leaves the view. Worked out at a quarter of the picture each way (40 steps) and added in
  the last pass, after the bloom.
- Storm strokes light their own gas (step 1, `gasFlash`).
- Aerial haze held back (`aerial.ts`): a rock between the ship and the star took nearly all of a brightened haze and read
  as a flat pale lilac cut-out (the owner's washed-out complaint). The haze now takes at most 60% (lit faces 40%), and
  brightens only a little toward the star.

## Fuller belts (space plan step 4, 2026-11-21)

`render/belt.ts`, driven by how many rocks the system holds (none below 4, full at 30, eased in over a few seconds):

- rubble streams: three long rivers of rock (two on Phone and Low), 2.5 to 16 m stones, 60 to 220 m above or below the
  ship's plane, flowing slowly along their length and thinning at the ends, each with a thin band of dust (gas.ts sheets).
  A thin field shows fewer stones, never smaller ones. On a 3 km tile anchored in the world, so they slide past.
- ice glitter: 420 motes round the ship that catch the sun for an instant as they turn (additive, sun-tinted, small).
- the close chips (debris.ts) are darker, never a pale grey.

## Signs of life (space plan step 5, 2026-11-21)

`render/phenomena.ts`, leaning by region like the rest (PHENOM):

- traffic lanes: each far light now runs on a lane of twelve small warm marker lights strung along its path and a
  little past each end, with a slow bright beat running down the line like approach lights. One draw for every lane.
- far skirmishes: now and then, low in the sky, a few seconds of small white-gold sparks and short tracers round one
  point (never red: red is threat only). Mean gap per region (`skirmish`): often in the Breaker Yards and the Marches,
  never in the Hollows, the Drift Deep or the Last Lanes. `?phenom=busy` puts one where the camera looks.
- mining rigs and convoys were already there (farworks `mine`, the `convoy` feature).

## Each region its own look (space plan step 6, 2026-11-21)

`render/signature.ts` holds one row per palette, read by the belt, the middle distance and the lane lights (the far
works and the sky's events already lean by palette in `farworks.ts` LEAN and `phenomena.ts` PHENOM):

- the Reach: clean ice that glitters most, fewer loose streams, cool lane lights blinking in step;
- the Marches: more smoke among the banks, warm convoy lights chasing down their lanes;
- the Hollows: gas lit faintly from within, little ice, no lights;
- the Salvage Belt: warm metal flakes instead of ice, more rubble;
- the Drift Deep: thin dust, fewer banks and streams, little ice;
- the Breaker Yards: the most smoke, loose plate glinting;
- the Free Ports: thicker banks, lane lamps teal and amber in turn;
- the Last Lanes: rubble pulled one way in long, quick streams, faint inner glow.

Each of five regions also always shows its own far work (`farworks.ts` SIGNATURE), so it is known at a glance:

- the Marches: a holdfast, a farmed rock rowed with greenhouse tubes and domes lit warm from inside;
- the Hollows: a Voice foundry, rock grown through with dark crystal, its cracks lit from a heat inside (no strobes);
- the Salvage Belt: two small cutters on a hulk, torches spitting at the hull;
- the Breaker Yards: a breaker's yard, a gantry round a hull half cut to ribs, torches at the cut, two searchlights sweeping;
- the Last Lanes: a Thren cut, a long hairline of cold light torn across the sky with a soft glow round it (no strobes).

The far mine now works too: a cutting beam into the pit face and sparks where it bites. The moving parts (sparks,
beams, searchlights) stay out of the bake and run in their own shaders on the beacons' clock, so they cost no script a
frame and hold still under reduced motion.

## Lamps, soot and the holdfast port (2026-11-23)

- A lantern buoy lights its own patch of dust: a wide faint pool round each lamp, on the lamp's beat (`space.ts`).
- Enemy hulls blacken with soot as their armour goes, each its own (a colour per instance in the hull batch, `enemies.ts`).
- The holdfast port sits in real field stone (`rocks.ts` shape and material) instead of faceted plated lumps, and its
  greenhouses are dark glass in a geodesic cage with the plants a dim green behind it (they were a flat lit mint).
- Every port now follows Frontier Supply's standard (`shaded` livery): bare worked metal, its own dim windows, lamps and
  quiet teal edge lights under the bloom line, a painted name board. Kellern's white-blue window rows, the Gutter's and
  the holdfast's sodium, and the Dust Traders' lanterns were all well over the bloom line and read as arcade neon.

## NASA meets biotech, first pass (owner 2026-12-05)

The owner's target: photo-real space like the JWST, Hubble and Cassini pictures, with a living, glowing layer grown through
it. Concept art in the project files (`uploads`). This pass takes the biggest wins for the least work; the plan for the rest
is in the thread's plan doc.

- **The black hole** (`singularity.ts`). Every pixel of its quad now traces its ray past the hole (Schwarzschild bending,
  48 steps; 28 on Phone and Low via `HOLE_STEPS`), so the disc is what the renders show: the near half in front, the far
  half lifted over the shadow and folded under it, the approaching side brighter and whiter (Doppler beaming). The inner
  disc is white-gold whatever the region (hot gas is), the outer edge takes the region's tint. Rays that get away read the
  sky's own bake (`SKY_MAP`) at the bent place, so the nebula is pulled into an Einstein ring; the shadow is exact (a ray
  under the critical impact parameter falls in). Still one quad, no scene grab. Bench: `tools/sky.html?hole=1&size=220&tilt=0.28`.
- **Life on the rock** (`rocks.ts` `ROCK_BIO`, `signature.ts` `bio`, `life`). Dark lichen mats creep out of the crevices,
  threaded with coral veins (a trunk, twigs only where they fork off it, a soft halo) and dotted with polyps, lit from
  within in the region's one accent colour: teal-blue in the Reach, amber in the Marches and the Salvage Belt, green in the
  Hollows (less since the owner found it too much), blue in the Drift Deep, yellow-green in the Breaker Yards, teal in the Free Ports, blue-violet in the Last Lanes.
  Never red. Past chase distance the threads are under a pixel and the grown-over stone keeps a faint glow instead. Slow
  breathing pulse. Three to four more noise reads a pixel, only where the mat is.
- **The photographic curve** (`post.ts` `FilmEffect`, after the tone map). A filmic toe in a gamma 2.2 space sinks the
  shadows toward black and keeps the mid tones; the neutral tone map stays. Medium and High (Low has no post chain).
- **Nebulae** (`sky.ts` bake `nebula()`). Less swirl (the gas read as marbled oil): a billow octave set gives puffy,
  creased clumps; colour changes over large zones, not fine bands; dust lanes have crisp edges with finer dark threads off
  them; ionisation fronts light the face of a dense clump turned toward its cloud's heart. Bake time only.
- **Star spikes** (`starfield.ts`). A dozen of the brightest stars a sky (glow 2) carry the telescope's six thin
  diffraction spikes and a short fainter pair across them. Added last, so every other star stays where it was.

Not measured: real-GPU cost (the cloud has software WebGL only). The black hole march is the one new cost of note, and it
runs only in the rare skies that have one.

## Clear vacuum near the ship (owner 2026-12-05)

The flat lilac (or green) wash on rocks round the ship was the aerial haze, not the lights: with the haze off, the same
rocks were warm sunlit stone with dark sides. So the haze now starts past the field (`aerial.ts` `AERIAL_CLEAR`, 160
units; the exp2 curve shifted out) and takes at most 45% of a far thing (was 60%). Far rock and the backdrop still fade
into the sky's colour. On the shadow side of a rock, the back light (the second light, always behind the rock from the
camera) puts back a thin line on the silhouette (`rocks.ts` `ROCK_BACK`), so a rock front-lit by a sun behind the camera
still has an outline.

## Cyrite and the big rocks (owner 2026-12-05)

The owner found the Cyrite rocks and the big rocks let the field down. Cyrite (`rich`) is now dark stone like the rest, with
the violet kept to its crystals, which are larger and stand clear of the geode (SEATS 7, CLUSTER 4). The backdrop's
colossi have their own finer shapes (GIANT_DETAIL 16, lean 7) and sit clear of the flight plane; backdrop stone takes a
grain sized to each rock (`lavaRock` `grain`, scale^0.5) with its finest crumble faded early, so a mountain is not a pebble
stretched up. Bulwarks run a finer grain (4.4) with deeper relief (0.22). Bench: `tools/rocks.html?only=rich&v=0&orbit=40&d=11&stream=0`.
## Planets like the probe pictures (owner 2026-12-05)

- **Phase from the view.** The light is set by the phase angle at the world (camera to light), swung toward the sun's side:
  a fifth nearly full, half gibbous or half lit, three in ten a crescent. Before, most worlds were lit from behind the camera
  and read as flat discs.
- **A crisp terminator** (softer with air) and a Lambert fall-off across the day side, so a world is a ball. The air's rim
  glows on the lit side only, with a trace elsewhere (it read as an outline all round).
- **Giants' bands** run straight round with turbulence at their edges, each band its own shade.
- **Rings after Saturn's** (`RING_DENS`): faint C, dense B, the Cassini division, A with a thin gap, a lone F thread, and
  ringlets at three scales faded by pixel size. The planet's shadow on the ring has a hard edge; the ring's shadow on the
  planet uses the same density. Bench: `tools/sky.html?planet=1&ring=1&sky=7&palette=7&fov=34` (&kind=0|1|2).

## Painted nebula plates (owner 2026-12-05)

Each story region's great nebula is now a painting (brief: "Wayward art brief: painted nebula plates", a Claude Doc). Files
are `src/assets/nebulae/<id>.webp` (ids in `render/plates.ts` `PLATE_IDS`: reach, marches, hollows, belt, deep, yards,
freeports, lastlanes; arcade-peach and arcade-indigo are optional and not made yet). A plate loads on its region's first
visit and the sky is baked again once it is in (`environment.ts`). The bake (`sky.ts` `plate()`) paints it 3:2 where the
drawn hero sits (`PLATE_H` 1.7 hero sizes tall, `PLATE_K` 0.8 glow), tilted a third of the hero's tilt, feathered in an
ellipse so a painted frame never shows. It is added as light; where the plate is darker than its mip-blurred surroundings
(dust over bright gas) it hides the sky and stars behind, and the drawn clouds behind it step back to 55%. A palette
with no plate keeps the drawn great nebula. On 15 December 2026 marches, hollows, belt and lastlanes were replaced by the
complete art delivery's sky plates (2:1, fitted on black). Bench: `tools/sky.html?palette=0..9&fov=80` (`&noplate=1` for the drawn one).

## Stone by region (owner 2026-12-05)

Each region's rock is its own stone (`signature.ts` `stone`, read by every `lavaRock` material through `rocks.ts`
`ROCK_REGION`): its dark and light shades, how strongly it is bedded, rime on its open crests, a glassy or metal sheen,
and a stretch on each rock (long, flat, deep; held to 1.15 on the long axis so a rock never reaches far past what it
collides as). Reach grey basalt, blocky, a little rime; Marches warm sandstone in thick beds, slabs; Hollows black glassy
stone; Belt rust iron with a metal sheen; Deep blue-grey ice rock, rimed; Yards charcoal slag; Free Ports soot-brown;
Last Lanes near-black shards. The kind's tint (basalt, iron, rich, volatile) still sits on top. Bench:
`tools/rocks.html?palette=N` (`&only=basalt&v=0&orbit=40&d=11` for one rock).

## Fungus and coral on the rock (owner 2026-12-05)

Life now stands off the stone as well as lying on it (`render/growth.ts`): two shared instanced meshes, glowing-gilled
fungus colonies and branching tube coral, seated down in each shape's crevices (its baked occlusion) and leaning out.
How many field rocks carry it follows the region's `life`; which kind follows its `coral` share (`signature.ts`):
the Marches and the Belt are mostly fungus, the Reach and the Drift Deep mostly coral. Bulwarks carry the most, both
kinds. Rich rock keeps its crystals and grows nothing. The light is the region's one bio colour: fungus glows at its cap
rims and gills, coral at its mouths and toward its tips; the flesh is dark and coral's tubes pale like bone, lit by the
scene. Clamp every glow weight to 0..1: a stray NaN in `aGlow` blanked the bloom into white tiles.
Bench: `tools/rocks.html?view=bulwark&palette=1&life=0.7&coral=0.15` (`?life`, `?coral` override the region).
Not measured: real-GPU cost (at most 360 clusters, about 730 triangles a fungus colony and 680 a coral one; about 70 clusters in a hub field).

## The overgrown depot (owner 2026-12-05)

Frontier Supply has gone to seed (`stations.ts` `overgrown`): vines spiral up three of the arch's legs with fungus shelves
on them and sag along its chords, beaded with light every couple of metres; tendrils hang from the lower chords and the
keel with ribbed seed pods at their ends; creepers run along the habitat ring and up the hub; the ball tanks' cages are
wound round and coral sits on the tank tops. One mesh (`growth.ts` `vine`, `pod`, `overgrowth`), in the region's bio
colour, clear of the berth and the name board. Bench: `tools/sites.html?prop=port&style=frontier&dist=40&palette=6`.

## Every system its own place (owner 2026-12-10)

The owner: "after each jump the look and feel of the space should be different … like there is always something new to
explore". A region's systems used to share one palette, one painted nebula, one sun and one leaning of the near layers, so
six jumps in the Drift Deep looked like one place. Now each system is a kind of place, a **setting** (`content/skies.ts`),
laid over its region's colours, stone and life (`render/sky.ts` `withSetting`):

| Setting | What you see |
|---|---|
| `open` | Clear and starry, thin gas, the world the thing to look at |
| `nebula` | Lit gas all round, stars dimmed, more banks close in, storm cells likely |
| `dark` | Dust banks over most of the sky (`uDust` in the bake), an orange sun, smoke banks, thicker haze |
| `rings` | A ringed giant a third of the sky across, its ring almost in the ship's plane; ice glitter and rime on the rock |
| `cluster` | A great globular cluster (a sixth of the resolved stars and a core in the bake), a hot blue sun |
| `binary` | A second sun of another colour; the rim light takes its colour, so hulls carry two |
| `comet` | A great comet: nucleus, straight ion tail with streamers, curved dust tail away from the sun; rime on rock |
| `giant` | The sun is a swollen amber disc 8 to 12 degrees across (boiling face, spots, corona); amber light on everything |
| `world` | Close over a world 27 to 34 degrees across, mostly lit |
| `pulsar` | A remnant with a pulsar at its heart: a flaring point, two sweeping beams, a tilted wind ring and jets |
| `hole` | A black hole (only here now: the region's random holes and rifts are off in setting skies) |
| `rift` | Torn space: a rift ahead |

- **By name on the road.** Every road system has its setting in `SYSTEM_SETTINGS`, chosen to fit what happens there
  (Lantern Mile's "warm object, moving" is a comet, the Slow Door a black hole, Ninehaven's static a pulsar).
  `tests/skies.test.ts` holds that no two systems she flies in a row share one, with the hubs folded in or not, and that
  every setting is used. The Expanse steps through all twelve; the Arcade draws one that is not the last run's. Cerro is
  unchanged.
- **Its own colours.** Each system turns its region's two colours up to 22 degrees of hue and one in three swaps which
  leads; the world turns further. A hue turned into red is pushed back out (`turnHue`); the test checks every palette.
- **Its own sun.** Yellow, white, blue, orange or amber (`SUNS`), with size; the key light takes three quarters of its
  colour (was two fifths of the region's), so an orange star warms every hull and rock and a blue one cools them.
- **Ahead of you.** The world, the great nebula, a comet, a cluster, a twin sun, a hole or a rift are set either side of
  the way to the Jump Gate (`forward`, from the lane's bearing), so the arrival's sweep and the flight in show the place.
- **The painted nebula** shows in the region's hub (`PLATE_SYSTEMS`) and in open, nebula, binary and comet systems,
  mirrored in half of them (`uPlateFlip`); elsewhere the drawn great nebula, leaning to the setting (dark pillars in a dark
  cloud, the remnant round a pulsar).
- **The near layers** lean too (`signatureFor`): glitter, rubble streams, middle-distance banks (up to half as many again)
  and their dark share, and the haze's thickness.
- **Worlds stand behind.** Planets, their air and rings write a depth just in front of the dome (`FAR_DEPTH`), ordered by
  distance among themselves, so a big world never swallows a ship or a station nearer than 3 km.
- **Said on screen.** The sector readout and the arrival's kicker (until the stop's own line takes it) name the place:
  "Mining system · Twin suns".

Bench: `tools/systems.html?sys=<road name>&palette=N&h=<heading>&wide=1` (`&set=<setting>` forces one, `&set=none` the old
plain sky). Not measured: real-GPU cost of the comet, pulsar and giant shaders (one quad each, only in their systems).

## Living hulls (the Thren)

The Thren's ships are grown (`render/living.ts`): ships first, with the finish of a bug, not bugs (owner, 2026-12-11:
no legs, heads or waists). A hull is a long ringed body (`ribTube`) tapering to a pointed prow; the plates of its back
overlap and are ridged like a beetle's wing cases (`shell`, with real striae and a hinge to raise them as fins or
wings); its drives sit in ribbed pods; weapon prongs and sensor spines are ringed like feelers; the Web layer flies on
veined sails (`membrane`). The shell is `FleshMaterial`, a physical material with thin-film iridescence and clearcoat,
so it shifts green to violet to bronze as it turns; seams between plates glow faint magenta, brighter underneath, with
a slow beat (it shares `GROWTH_TIME` with the rock growth). Cyrite grows along their spines, because the Thren follow
the Cyrite: it is their mark at a distance. Bench: `tools/enemies.html?view=lineup&faction=thren`,
`?view=capital&kind=lancer&faction=thren`.


## Rock characters and geology by region

A field rock is one of eight characters (`rocks.ts ROCK_SHAPES`): blocky and broken, a long shard, rounded and
pitted, a flat slab, a contact binary (two bodies that met slowly and stuck, `lobes`), a rubble pile (boulders
packed loose, `rubble`), one great terraced basin with a rebound peak (`hero`), and a fresh spall split along clean
planes (`slices`). Clean fracture planes also cut the blocky, shard and slab rocks, so their outlines have hard edges.
Each region takes four (`signature.ts shapes`): the Reach rounded, cratered and binary; the Marches slabs, blocks,
spalls and rubble; the Hollows rubble piles and binaries; the Belt and the Yards spalls and shards; the Deep rounded
and cratered; the Last Lanes torn shards and spalls. The sim's `variant` 0..3 picks one of the region's four, so the
rocks keep their places and collisions. Bulwarks have a basin, clean splits or two lobes of their own. Bench:
`tools/rockshapes.html` (plain stone, `?one=N` one shape from eight sides, `?face=1` turns the basin to you),
`tools/rocks.html?shapes=1&set=4,5,6,7`.

## Darker, crisper space (owner 2026-12-15)

The owner found the sky blurry. Baking it at 8192 instead of 4096 looked the same, so the softness was in what was drawn:
a bright wash of smooth swirls over the whole sky. Now the deep wash is about half as bright, the five drawn clouds are
dimmer (`neb * uGlow * 0.55`, was 1.1) and gather into clumps with clear space between (`body` threshold 0.52), each
cloud carries hair-thin dust threads and bright filaments at the bake's own grain (`thread`, `fil` in `nebula()`), and
the dome's detail tile leads with its finer field and swings the cloud less (environment.ts). The Reach's plate is the
art delivery's teal-and-ice nebula in place of the violet bow-tie.

## Moons and drives (2026-12-18, fresh review)

- A moon takes its own light: a half to a fat crescent (`MOON_PHASE`, 1.45 to 2.05 rad), lit from the sun's side of the
  picture. With its planet's light it often sat full and flat, lit from behind the camera. No new draw from the sky's
  random stream, so every seeded sky is otherwise as it was.
- The Wayward's drive faces burn at about a third of what they did (ring cells, inner lip, core), the halo at 0.26 of the
  bell (was 0.42), the pale throat ring under the bloom line; the plume's hot core a little brighter. The sun is the
  brightest thing in the frame again.
