# Hub systems (the core redesign's slice)

The owner, 4 December 2026, after the core redesign doc: six regions, each looking and feeling very
different; far fewer gates; explore a little more; and a gate that is down when Juno first finds it, so the
journey is about unlocking gates, not jumping from one stop to the next. The design doc is
"WAYWARD: from a road of jumps to a journey through places" (Claude Doc); this page is what is built.

## The hubs are the story (owner, 5 December 2026)

"Rather than doing hubs can this all go directly into the main story/game, no weird alternative." Every new Story
journey plays the hubs (`main.ts` HUBS), and a saved road journey from before takes them up when it loads
(`sim/journey.ts` joinHubs, from `meta/save.ts` migrate): the stops a hub folds in are skipped from there on, and
where she is now stays as it is. Regions without a hub yet (from the Hollows on) play their stops as before.
`?hubs=halden`, `?hubs=kessel`, `?hubs=belt`, `?hubs=deep`, `?hubs=yards`, `?hubs=hollows` and `?hubs=last` stay as review jumps.

## What is built: the Reach as a hub

A Story journey plays the Reach as two systems instead of six (`?hubs=halden` stands in Halden's Reach at once):

- **Ringhold**, the audit dock's system, as before; its gate goes straight to Halden's Reach.
- **Halden's Reach**, a hub system (`content/hubs.ts`): 4,000 units to the gate instead of about 2,400.
  Northfold, Tallyhouse, Miners' Gap and Copperline are folded in. Three of them are places on ADA-1's scan,
  off the line to the gate: the Kellern fuel dock (Copperline's script), Brook's shuttle at Tallyhouse (`marlow`)
  and Hester's beacon at Miners' Gap (`branford`). A place shows a one-word mark (Shuttle, Beacon) until she has
  been there, then its name; each has a small teal edge arrow.
- **The Narrows**, as before.

Flying into a place hands the story to its old stop's script (`World.stepArea`): its arrival rows play as if
she had jumped in, its story places come out to her from the place, and rows still waiting are carried across,
as at a jump. Out in the system, Halden's own script plays: Ilse's skiff meets her on the way, as now.

**The Jump Gate is locked** (to her ship: the lockdown, docs/archive/STORY_BIBLE.md) until she has met Adam Brook at the dock, taken the hospice its
medicine and has the order (`frag_order` or `order_aboard`), and has woken Halden's Sentinel, in that order (`HubDef.needs`). No clock lets it go.
The HUD says what is next: meet, take, then the Sentinel.

**The line on top** is the region's question, "Who signed the order that shut the gates?", with how many places
on the scan are still unvisited under it. A story place's own line comes first while one waits for her.

**The chase grows with time in the system** (`HubDef.chase`: the first hull at 6 minutes, a heat rate of 0.2
of a normal system's) and nothing comes for her within 380 units of the port. **The open space is thinner**
(`HubDef.field`: 60% of the rock, at most two bulwarks), because the flights between places are long.

**A place's old job is met in person.** The first time she flies into a place, its old stop's job (the chart's
situation there, `SortieDef.areaJobs`) is set at the place and its call rings: Brook's transport at the dock, the
pirate toll at Miners' Gap. One job runs at a time: a job she has taken and not finished keeps the next place's job
waiting for her next visit; one she never took gives way, as if she had flown past it. Every job met goes back to
the journey (`SortieResult.situations`).

**A folded stop with no place keeps its job too** (fresh review, 18 December 2026: Northfold, the Wake and Breakwater's
jobs were never met; since 1 January 2027 none of them has one left, see below). If the hub's own stop has no situation, the first such job rings on arrival
(`SortieDef.arrivalJob`: Nothing to declare at Halden's Reach); the rest go to a place with no job, else come one at a
time once the job before has ended, outside the places (`SortieDef.laterJobs`, `World.stepLaterJobs`: the lifeboat at
Kessel Hold, One filter in the Belt; a sight with no call, like the Belt's swarm, gives way after two minutes). The
giver's reply plays on the hub's own script too (`content/script/index.ts` hubReplies, ids ending `_hub`).

**Navigation** (the owner's HUD & Navigation brief, 4 December 2026): she picks where she is going on the
Navigation screen, and the flight HUD only shows how to get to that one place. The places are `sim/nav.ts`
`navPlaces` (the Story's places, a hub's places off the line, a job on the scope), each with one of four symbols used
the same everywhere: story (amber filled diamond), dock (cyan outlined diamond), hostile (red outlined triangle, with
a soft red zone on the map), signal (white outlined circle). The screen (`ui/nav.ts`, `styles/nav.css`) is a face of
the pause menu: M in flight, the Navigation row under Resume, or Set course on the pause card's objective. Set course
writes `World.navCourse`; `guideTarget` then leads to it (compass tape, scope, edge marks, the in-world diamond
bracket, the objective's distance and dial) until she gets there, when it falls back to the story's objective
(`storyTarget`). The objective (top left) is a chapter label with pips (`sim/hubboard.ts`), one title, and the
distance in amber with the target's symbol and a small dial that points to it from the ship's nose; a tip or a danger
only while it is current.

Without `?hubs` the road plays exactly as before. A journey keeps the `hubs` flag in its carry, so a saved hub
journey stays one.

## The Marches as a hub (`?hubs`, `?hubs=kessel`)

The same shape one region on (owner, 4 December 2026: carry on with the regions). Through the Narrows, a hub journey goes
straight to **Kessel Hold**, 4,200 units to the gate. Wake, Tamsin Field, the Long Walk, Gannet Reach and Sallow Port are folded
in: the Claim Hall is the system's dock and plays Sallow Port's script; Tamsin Field (Gutter raiders, the offer on her debt) and
Gannet Reach (Kellern boarding the Holdfast rigs) are hostile places; the Long Walk (Ma Saffi's fleet) is a signal. Wake has no
place, as Northfold has none. The question on top is "Who will stand by you?". **The Jump Gate is dark** until she
has met Councillor Oduya at the Claim Hall (berth `kessel_oduya`, which brings the council in with her: `moot_heard`, `pact_holdfast`), has
the lost ships' names from Ma Saffi (`frag_manifests`), has walked the Drift to the gate (`drift_walk_over`) and Kessel's Sentinel is awake
(`relay_m_kessel`, its `given` twist: Kessel's crews wake it with her). The council's rigs are a sight she flies by (`mk_council`), not a stop. Then the Rift, the region's gate system, as before.

The hub code is no longer the Reach's alone: `sim/journey.ts` lays the lane past the folded stops in any region with a hub
(`hubRegions`, from the gate behind), never offers a folded stop, and the Course leaves them out (`sim/course.ts`).

## The Salvage Belt as a hub (`?hubs`, `?hubs=belt`)

One region further (owner, 5 December 2026). Through the Rift, a hub journey goes straight to **Kessler's Wreck**, 4,200 units to
the gate, where Ada's cutter lies. Breakwater, the Scrap Exchange, the Graveyard, Kiln and Tarik's Lamps are folded in: the Scrap
Exchange is the system's dock (Kessler's Wreck has no port of its own, so the hub takes the Exchange's prices and plays its script
there); the Graveyard (a wreck that kept its log) and Tarik's Lamps (Dunne's slow hauler) are signals; Kiln (Gutter ships and
pickets, someone selling routes) is hostile. Breakwater has no place. The question on top is "What happened to Ada?" (until 2 January
2027 it was "Who helped shut the gates?", which Ada has told her herself by then).
**The Jump Gate is dark** until Dov Kessler has cut Ada's recorder free with her (`frag_blackbox`, at the Aster's wreck on the
line) and the relay by the gate is awake (`relay_b_kessler`). Then the Scrapgate, the region's gate system, as before. The chase
is gentler than the Marches' (heat rate 0.15, rock 55%, one bulwark).

## The Drift Deep as a hub (`?hubs=deep`)

The second half to the owner's six-region map (19 December 2026): the Deep joins the Belt's region (the Drift Belt) as its second
system, so it shares the region's opener, relay card and dark gate pictures. Through the Scrapgate, a hub journey goes straight to
**Lantern Mile**, 1,800 units to the gate, where the warm thing in the rock jams the claim's Sentinel. Longwater, the Quiet Ferry,
Ninth Fold, Hushlight, Stillwater and Kindmere are folded in: Kindmere Stores are the system's dock; Hushlight (a quiet
Sentinel) is a signal and Stillwater (Hester's own rig) is hostile; Longwater, the Quiet Ferry and Ninth Fold have no place (Ninth
Fold's stolen payroll and Longwater's stray signal come by radio; the Quiet Ferry's race for a wreck went to Hollowforge on 26 December
2026, because five jobs with room between them were too many here). The question on top is "What shape do the closed gates make?". **The Jump Gate is dark** until
Ossie Raine, at the stores (berth `deep_ossie`), has shown her twenty-five years of marks on one chart (`ring_seen`: the closures make a
ring, a fence round the core), the warm thing that jams the claim's Sentinel is led off (`warm_over`), and it is awake
(`relay_d_lantern`). Then the Slow Door, as before. Pictures borrowed until it has its own: the Belt's berth backdrop,
and the Long Walk's Drift ship for Ossie's ferry.

## The Yards and Free Ports as one hub (`?hubs=yards`)

The owner's six-region map makes the Breaker Yards and the Free Ports one region, so one hub. Through the Slow Door a hub journey
goes to **Yard Nine**, where Ben Anand has the first work order and the rest spill down the yard's chute. Every other stop of the
Yards and of the Free Ports is folded in: Kellern's claim office is the dock; **Mirren's Pier** (Old Mirren's box: the Forty),
**Ninehaven** (the Night Shift, and a sight: what is left of Doris, `yn_doris`) and Torchwall (yard security, the strike) are places. The question on top is
"Who built the machines that shut the gates, and who ordered them?". **The Jump Gate is dark** until the first work order is aboard
(`frag_workorder`), the rest are out of the fire (`orders_over`), Mirren's list is read (`frag_witnesses`) and Yard Nine's own Sentinel
is awake (`relay_y_nine`). Then the
Breaker and the Tollgate, the region's two gates, one after the other: the Free Ports have no stop left between them
(`sim/journey.ts` foldedRegions lays that lane). The pier need names its place (`at: 'area'`, `area: 'f_mirren'`), so the board's
step and the course point at the pier until she is in it, where Old Mirren's boat leads. Ben Anand is at the claim office from the moment she arrives (berth `yards_anand`).

**A hub built after a save was made** lays its lanes when that save loads (`joinHubs` runs on every load and relinks, from where she
is even if that stop is now folded in).

## The Hollows as one hub (`?hubs=hollows`)

Through the Tollgate a hub journey goes to **Hollowforge**, the factory that made the Sentinels, still running, with the rest of the Hollows folded in.
Nothing human lives here, but its berth still works: the **Factory Dock** fits parts and sells stores, unmanned, so the long run from Yard Nine to the Last Toll has a work bay (upgrades rework, 24 December 2026). Palecairn (two voices: Echo and Sable), Coldvault (Kellern's recovery tug),
Ghostcinder (the swarm gate, a place to see: `sight: true` deals it no job, and the Thren drift through it as residents) and Gaunt
Watch (Noor Haddad's cutter) are places off to the side, and the gate waits on none of them. The question on top is "What really happened at Varo?",
and every step answers a piece of it. **The Jump Gate is dark** until she has met the Voice at the Factory Dock (`berth_forge_voice`: twelve ships of
Cyrite, sent to Varo for nobody to unload), got to the Kestrel's crew (`kestrel_over`: this is what comes for Cyrite) and woken Hilda, who saw the twelve
go by (`relay_h_forge`). Then the Seam. (Until 2 January 2027 it was a strange pattern to fly by, then Echo and Sable, and neither had anything to do with
Varo.) The ore train her Sentinels sent on alone lies between the dock
and the gate, broken up, one car still lit (`hf_kestrel`, a sight whose scene is the script's). Hollowforge was also its leg's chase stop: a hub stop no longer takes its leg's chase (`sim/journey.ts`), as the hub's
own chase grows with time. The echo is the Varo convoy leaving the foundry with its Cyrite, the swarm behind it (docs/CANON.md).

## The Last Lanes as one hub (`?hubs=last`)

Through the Seam a hub journey goes to **the Last Toll**, Oren Lisle's booth, with Lastlight and his three lights folded in. Dusk Mark (the Patience's
pickets, Ashgrove) is a place off to the side. The question on top is "What will you do with what you know?". **The Jump Gate is dark** until she has:

1. answered Oren's three questions at his booth (berth `last_oren`, `oren_asked`). Each answer lights a lamp on her line to the gate (`light_1` to
   `light_3`, the sights `lt_lamp1` to `3`), and all three go in his book, which every ending reads back (`content/endings.ts` OREN_BOOK);
2. followed the lamps (story places `lt_way1` to `3`, `lamp_1` to `lamp_3`; one gone by wide counts). This is the quiet before the end: there is no
   favour, nobody rings, and at the second lamp ADA-1 asks what she is to Juno (`se_implant`). It is set off by the place, not by a flag, so that it
   opens there: a card from the desk waits until the story place is done;
3. woken Florence (`relay_l_toll`, Lastlight's chorus twist: every Sentinel she has woken pushes too).

Then the gate is open, and the Patience comes for it with Sam aboard (`sim/patience.ts`, card `story_calloway_toll`). Nobody talks over that. Then
**Wane Rest**, still a stop of its own, and the Threshold. The echo is the night's last crossing: Ada's tender running out past the lights.
A hub's Thren now rules over its stop's (`sim/journey.ts`); the Last Lanes have none.

The second half of the road is now all hubs: Cerro, the Reach, then one hub a region to Wane Rest and the Threshold.

## What the hubs show (living-world plan, 24 December 2026)

The plan "A living world, not a delivery route" (21 November 2026) wanted a world she reads by looking: the history in the sky,
not in a card. Each hub has sights (`content/hubs.ts` `sights`, built in `render/places.ts`): scenery with nothing to do, a tag on
the scope when she is close and one line from ADA-1 the first time.

- **The Reach**: the Thren-cut barge; the *Annie Vell*, a passenger hull turned back at the gate on Severance night, dark, a lifeboat
  drifting off it; Drift ships holding a line near the gate (seen here first, met in the Marches).
- **The Marches**: the *Merrow Bell*, one of the twenty-three that ran for the Narrows; the Holdfast rigs Custody burned when Kessel
  stood up (docs/CANON.md).
- **The Belt**: a Kellern strip rig on a moonlet, lit like a city, nobody aboard.
- **The Deep**: a rig worked down to the last of its moon, with Thren motes feeding on the dust (a resident anchored to the sight).
- **The Hollows**: the ore train *Kestrel*, her cars torn off and strung out, after the Covenant sent her escort home.
- **The Yards** and **the Last Lanes**: Custody's net, buoys strung across a lane with a scan sweeping it; what is left of Doris at
  Ninehaven, a Sentinel's ring broken open with a light still running round it; Oren's three lamps, dark until she answers him; the Drift again at the
  Last Toll, past the last lamp, come to see what she does.

Big things hang below the flight plane (`SIGHT_Y`), so she flies over a rig's gantry, never into it. No red: these are history.

## Feats: things to do off the line (25 December 2026)

Two of the plan's stop kinds, built as optional set pieces (`content/feats.ts`, rules in `sim/feats.ts`, drawn in
`render/feats.ts`). Neither holds the gate; everything they know is in flags, so no save version.

- **Triangulate** (the Deep): three old Warden listening posts on the Navigation screen. Flying past one takes its bearing and
  draws a faint teal line; where three cross, a sealed Warden stash shows. It gives Cyrite and a repair cell.
- **Thread the ring** (the Reach): a debris ring round the dead gate, two bands turning opposite ways, each with three gaps. A
  chunk hits like rock (`World.strike`, damage word "Gate debris"). The breaker's plate at the core gives Cyrite and a repair
  cell, and ADA-1 reads the yard mark on it (the Yards' question).
- **Stand** was already in the game as defend jobs (Hold the Last Shift, Anka's Lifeboat), so it has no feat.

## The order things come in (25 December 2026)

The owner asked for a check that the story map is what really happens, and for better pacing. The pacing pilot
(`npm run pilot:pacing`, [BALANCE-PACING.md](BALANCE-PACING.md)) flies the whole road and writes down every card, line, notice and
job with its second. What it found is fixed; these are the rules that keep it so (`tests/storyflow.test.ts`,
`tests/hubjobs.test.ts`, `tests/reload.test.ts`):

- **Jobs take turns.** In a hub the next job rings 45 s after the last one ended (`LATER_GAP`), 25 s after any card
  (`LATER_CARD`), and 15 s after a story place. None rings as she comes up on a story place or on what the gate needs next, or on
  her way out of the open gate (`Desk.waitStory`, `Desk.waitGate`). The story's own cards still do. If a job is over with her answer, the
  45 s run from that. A place holds up the next job only while its own is still to come, and a job she can't have (Sable's crossing,
  with Echo aboard) holds up nothing. Every job of every hub rings in the end; the test flies round each one until they all have.
- **A place's job is offered at its place.** With another job on the line it waits for that one; a hub's own job that she flew past
  before it rang goes back in the queue. A yes always starts the job it answered.
- **Story jobs.** Brook's transport and the Drift's walk are scenes a story card starts (`hail: -1` in `areaJobs`). Her yes starts
  the scene wherever she is, after the job in hand (`World.storyJob`), along the lane to the gate. In the chase, crossing the open
  gate does not take her out of the system.
- **Halden's Reach** runs as one line: the fuel dock (and Pike's *Nothing to Declare*), Ilse, the order, the Sentinel's questions,
  the night played back, then Brook's rescue as the chase out through the open gate.
- **Yard Nine's work orders** lie on the way from Ben Anand to Mirren's Pier (`trailAt`), not on one spot.
- **The Last Toll**: Calloway says she has Sam, Oren asks who she is, ADA-1 asks what she is to her, then Oren's other two
  questions. Pike's last run rings between those two or after them, and the Drift's cases once the gate is open. Either can cost her
  someone at the Threshold, and the cards say so (`line_stands`, `drift_stands` in `sim/evidence.ts`).
- **The Slow Door** has the motes ADA-1 tells her to let pass (`GATE_RESIDENTS`). They leave a quiet ship alone, and the system sends no
  swarm of its own unless she fires on them.
- **Places stand clear of each other.** Dusk Mark lay inside Dimrim's ring, so she was still "at Dimrim" there and none of it ever
  played: not Ashgrove, not Calloway's last offer. It stands off on its own now, with three of the Patience's pickets that hold their
  fire (`residents`), and the Drift's convoy has moved to Oren's third light, where everyone passes. Flying from one place straight
  into another hands the story over at once (`World.stepArea`).
- **No warning without the thing it warns of.** A hub place that was a hunted stop on the old road is not hunted (`LEG_CHASES` skips
  hubs), so its red notice stays off too (`content/script/chase.ts`). Kiln has the two watching pickets its scan line promises.
- **A dock scene goes on from the radio.** She usually docks after the story has run (the pacing pilot had woken the Sentinel first in 33
  of 38 visits past Halden's Reach), and Dov, Ossie and Ben Anand said the radio's lines again and sent her to a Sentinel that was awake or
  a list she had read. Their scenes know what she has done now (`content/berths.ts`, `tests/berths.test.ts`).
- **A line and its answer stay together.** What answers a line on the radio goes next, ahead of news that was already waiting
  (`Row` after a row, `lead` in `sim/floor.ts`).
- **What she has heard is saved.** Each answer and each finished job is banked with the flags it set and what it paid
  (`sim/journey.ts` `bankAnswer`). A story card whose scene is still running comes back with the scene. Until this day a game closed
  after Ada's recorder at Kessler's Wreck could not be finished; such a save mends itself as it loads.

## The calmer story (1 January 2027)

The owner: "the storyline … feels a little too convoluted with too many pop up and message and too much going on from one jump to the
next, often the jobs come in at weird times". Plan: claude.ai/artifact/BxzypNxMWjyTRVNHGC7zd6, built in seven steps (status in
[PLAN.md](PLAN.md)). The pass before had put room between the messages and left about 407 of them in a trip, one every nine seconds.

- **Step 1, the noise.** One queue for everything, and a limit on what each system may show
  ([DESIGN-GUIDELINES.md](DESIGN-GUIDELINES.md) "One queue" and "The budget"). Gone: Ned's call at the depot, the scan line, "Jump Gate
  locked", places found, things taken aboard, the clocks' notices, chatter, thank-yous from strangers, ADA-1's remarks on how she flew, and
  the notices that said a pop-up was coming. ADA-1 says one thing on the way between two big systems.
- **No job rings once the gate is open** (`Desk.waitGate`, `World.hubOpen`, `tests/hubjobs.test.ts`): 32 of 47 calls used to come after the
  system's story was told. Somebody at a place she flies to can still ask.
- **Step 2, the jobs** (save v32). One favour in each big system, asked at the dock or on the card of somebody she has met, and
  flown on her way to the Sentinel; won, it makes a friend for the last gate ([MISSIONS.md](MISSIONS.md)). Eleven jobs stay as places
  whose call rings only when she gets there; eleven left the road, and are notes on the docks' boards since 2 January
  ([MISSIONS.md](MISSIONS.md) "Job postings"). No job rings on arrival any more, and no folded stop has one.
  The Drift's walk takes Anka's lifeboat along, last in the line.
- **The favours are the way through** (the same evening, the owner: "maybe it shouldn't be optional here"). Each is a step the gate needs
  (`HubNeed.at: 'favour'`), between the dock and the Sentinel: no yes or no, and nothing to miss. Lost, it still lets her on.
- **Step 3, the talking moves to the docks.** A big system is about one person, and she meets them at its dock, where she comes in: Adam
  Brook, Councillor Oduya, Dov Kessler, Ossie Raine, Ben Anand. She patches up first, and the port's way out says who has a word for her
  ("Talk to Adam Brook"); the scene is the way out (`World.berthSeen` casts off). Nobody calls or opens a card for it any more: Oduya
  used to ring, have a card at the council's rigs, ring again, and then have a scene.
  - **If she flies on past, they come out to her** (`BerthDef.boat`, `World.stepBoat`). More than `DOCK_MISSED` (200) past the dock and
    still going, or with the dock shut to her, and their boat sets out, catches her up at any speed and the same scene plays alongside
    (`phase: 'meet'`); never in a fight. So no line of a scene says where it is spoken. `tests/boats.test.ts` flies past all five.
  - **The objective goes with the step** (`World.courseStory`): while the next step is at the dock, no other place she can see takes the title.
    At Kessler's Wreck it read "Fly by Ada's old wreck" with the marker on the Scrap Exchange.
  - **A Sentinel asks both its questions on one panel** (`Outcome.follow.turn`, `CardDef.talk`): her answer and what it makes of it, then
    the next question, and one pop-up where there were two.
- **Inspector Ashgrove** first meets her at the Rift, with the whole story of why on his card: his voice in the Narrows' fight was a
  stranger's.
- **Step 4, what Ada says and when** (2 January 2027).
  - **Her memories are the page on the way out** of each short system (`content/memories.ts`), never a card over the flight: her
    picture, about seventy words (the letters ran to 120), and the next stop's question. The whole note is in the evidence file, and "Story
    so far" keeps the ones she has read. Each is in the flags it always was (`warden_note_<n>`), so a saved journey reads none twice.
  - **Each new thing has one person to tell it, once, and nobody lets it slip before** (`tests/introduced.test.ts` "keeps each twist for
    the one who tells it"; the facts are in [CANON.md](CANON.md) "The three twists"). Ada tells her herself that she helped shut the
    gates, on the way out of the Narrows: ADA-1's first letter used to give it away in the first ten minutes. L. C. is two initials until
    the Tollgate. Wren warns her at Kessel Hold that the Thren come for Cyrite, and nobody says what that meant at Varo until Hollowforge.
  - **The Narrows is one scene**: three people (Sam, the Governor, Winnie) where there were five, one card where there were two back to
    back. The Governor's clean name is her opening offer there; it was a card of its own at the Slow Door. Her name for it gets her past
    Inspector Ashgrove at the Rift ("Show him your new name") and is called in at the last gate.
  - **The Seam**: Ada's plan first, while it is quiet; the fight; then Sam, as she leaves.
  - **Shorter letters**: ADA-1's hello is half the length, and Ada's wreck says it on the recorder alone.
- **Step 5, Calloway, the Voice and the last stretch** (2 January 2027).
  - **Calloway is met four times, never by chance**: the Narrows, the Tollgate, out of the Last Toll with Sam aboard, and the last gate. Her
    ship is there to see each time (`sim/patience.ts` `PATIENCE_STOPS`). A full Wanted bar brings one of her captains instead.
  - **The Voice has one scene**, at its own dock at Hollowforge, and asks for nothing. It shows her where the Kestrel lies.
  - **The Last Toll is quiet**: Oren's three questions at his dock (`BerthLine.ask`), then his three lamps to follow, with ADA-1's question at
    the second. What she told him is read back in the ending.
  - **The Scrapgate's patrol has no menu**: she stops, runs or shoots (`sim/standoff.ts`).
- **Step 6, the last gate**: one scene in one order, with everyone she helped there ([ROAD.md](ROAD.md) "The last gate").
- **Step 7, flown again** ([BALANCE-PACING.md](BALANCE-PACING.md) has the counts against the ones before). Flying to every place first, in
  whatever order, showed lines that took one order for granted. The rules since:
  - **A place's own call is its opener.** Nobody there says it again on the radio from further off: Hester asked for help with the toll after it
    was broken, and with her rig after the shift was held (`tests/hubjobs.test.ts`).
  - **Somebody met at two places says who she is once.** Noor Haddad rang twice as a stranger.
  - **The page between systems claims only what happened** (`content/chapters.ts`): nobody is thanked for help they never gave.
  - **A boat coming alongside waits for a job to be over**, as for a fight (`World.stepBoat`, `tests/boats.test.ts`), and a job's end has 8 s
    before the next card (`JOB_AIR`).
  - **One goal line at a Sentinel** ("Waking … · stay close", then "… is listening"). It was eight, one after another.
  - **A call that never got through is not a job met** (`Stage.conclude`). Wrecked in the fight at Gannet Reach before the miners could ring,
    she came back to find them gone for good (`tests/hubjobs.test.ts`).
  - **Her own line on the title card is part of the order too** (`content/log.ts`): at the Tollgate it said whose dad L. C. was ten seconds
    before Norman did (`tests/introduced.test.ts`).

## Not built yet

- Balance of the Hollows' optional jobs in a hub (docs/BALANCE-HUBS-HOLLOWS.md: the visiting pilot wrecks on each).
- A region map (the doc's H4).
- Northfold's ghost: Northfold has no place in the hub.

## Measuring it

`npm run pilot:hubs` writes [BALANCE-HUBS.md](BALANCE-HUBS.md): the story-only pilot and the visit-everything
pilot through Halden's Reach; `HUB=kessel` and `HUB=belt` write [BALANCE-HUBS-MARCHES.md](BALANCE-HUBS-MARCHES.md) and
[BALANCE-HUBS-BELT.md](BALANCE-HUBS-BELT.md). Nobody has played it by hand, and nothing was measured on a phone.

## Story at the hub (story delivery plan, 4 December 2026)

- **Berth** (`content/berths.ts`): a paused scene with the people at the port, on her way out of it once its flags are met. Each of the five big systems with people in it opens with one (below, step 3); Halden has a second, Ilse, once the order is aboard (she says what comes after her radio lines, not those again). The objective names who waits.
- **Board** (`content/board.ts`): coming into the gate relay's ring, ADA-1 asks the region's question as the relay's handshake, one card a blank. Right answers wake it clean; a wrong one still wakes it and raises Wanted. Halden: what shut the gates, and who signed it.
- **Chase clocks** (`HubDef.clocks`): Halden: Custody alerted (0.5), Custody sends a warship (0.75, one of its captains within 40 s: `does: 'captain'`, `sim/notice.ts` captainDue), Kellern shuts its fuel dock (1, until Wanted < 0.5). Only the dock shutting is told (1 January 2027). It was Calloway herself until 2 January 2027: she is met four times, and never because a bar filled up. A captain waits out a favour and Oren's lights.
- **Capture** (`content/capture.ts`): wrecked with Calloway there, she is held aboard the Patience and let go back into the same system (a day lost, not a wreck the region counts), then answers Calloway's card. The same on the stops between the hubs since 25 December 2026, where it ended the journey; at the last gate a loss is an ordinary wreck.
- **Handshake on the hull** (`render/handshake.ts`, 24 December 2026): while ADA-1 talks to a Sentinel (the uplink's ring, or a hearing's link), the Wayward's lights stutter in a handshake's rhythm, two short dips and a long one every 1.6 s; with reduced motion they hold a steady 60%.
- **Echo** (`content/echoes.ts`): as the relay wakes, Halden's plays Ada's tender and Ilse's skiff running for the gate, and Custody turning them back, as ghost hulls round the relay. Once. ADA-1 says what it is at this one; the later ones play without a word.
- **Cold open and close** (`content/chapters.ts`): the arrival title card carries the region's question. As she jumps out of the hub, between the two systems, the chapter close reads back her answers, who stood with her (Ilse, Brook, Hester's crews, by flag) and the next region's question. (It held the world at the open gate until 25 December 2026, over whatever was being said.)
- **The Marches** (Kessel Hold) carry all of it: the Board asks what happened to the ships the Marches lost that night (turned away on purpose) and on whose word (L. C.'s order); Oduya's scene at the Claim Hall, with her mother's ship, "lost in service"; the echo plays two Kessel ore hulls turned back by a Custody picket; the close names Oduya, Ma Saffi and Hester by flag and asks the Belt's question; the Marches' people speak in flight in their short versions (`content/script/gists.ts`). Its clocks were already in.
- **The Belt** (Kessler's Wreck) too: the Board (Betty) asks what Ada was trying to tell her (that she was sorry) and whether she ran off in the end (she died trying to put it right), both off the recorder; Dov Kessler's scene at the Scrap Exchange, whose favour is to cut Ada's recorder free; the echo plays two turned-away ships meeting something in the dark and turning back, as the Graveyard's log says, without naming it; the close names Kessler, the Dust Traders and Hauler Dunne by flag and asks the Drift Deep's question, "What shape do the closed gates make?".

## Lines on the long flights (fresh review, 2026-12-18)

A hub's places sit kilometres apart, so the radio carries the system while she crosses it (`content/travel.ts`,
`World.stepTravel`). After 65 s, then 85 s, of quiet flying (at a third of top speed or more, not at a place, no fight,
card, call or line on the radio) the next unsaid line plays. Each once a journey (flag `tv_<id>`). Radio only: nothing to fly to.
Since 1 January 2027 there is one a hub at most, and it is ADA-1's: the broadcasts, the traffic and Sam's asides are gone.
Arriving in a hub no longer logs "Jump Gate locked" bottom right; the objective's top line already says it.
