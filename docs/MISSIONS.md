# Missions

Optional jobs in a system: the other way to earn besides mining Cyrite and
shooting ships. They make a system different from the last one. A job is
a situation ([SITUATIONS.md](SITUATIONS.md)) whose goal is one of six kinds,
played by `sim/mission.ts`; the rows are in `content/missions.ts`.

## On the road since 1 January 2027: favours

The owner wanted fewer calls, and jobs that fit what else is going on (the calmer story, [HUBS.md](HUBS.md)). Of the
road's 28 jobs, six became **favours**, eleven stay as **places** and eleven left the road.

**A favour** (`content/favours.ts`) is one per big system, asked by somebody she has met, and flown on her way to the
Sentinel. It is the way through, not an extra (the owner, the same evening: "maybe it shouldn't be optional here"): a
no only left the system empty, so nobody asks for one. It is one of the things the gate needs (`content/hubs.ts`,
`at: 'favour'`), so the Sentinel waits for it, and its scene starts by itself as soon as it is next
(`World.stepFavour`); the Kestrel's starts as she comes in sight of the wreck. How it goes is up to her. Won, it makes
a friend (`friend_*`), who turns up at the last gate, and the system's Sentinel says it saw (`content/board.ts` SEEN).
Lost, the story goes on without that friend. A wreck or a closed game leaves it still to do. The places off to the
side stay optional.

| Favour | System | Asked by | What she does | Friend |
|---|---|---|---|---|
| Nothing to Declare | Halden's Reach | Adam Brook, at the dock | slips the hospice's medicine past three searchlights; stop dead in one | `friend_ilse` |
| The Drift's walk | Kessel Hold | Ma Saffi's card | sees five ships and Anka's lifeboat to the gate | `friend_drift` |
| The Wreck That Remembered | Kessler's Wreck | Dov, at the dock | keeps Custody off while he cuts the recorder free | `friend_dov` |
| The Warm Thing | Lantern Mile | Ossie, at the dock | leads the warm thing away from the Sentinel | `friend_ossie` |
| Out of the Fire | Yard Nine | Ben Anand, at the dock | picks up four work orders on their way to the fire | `friend_anand` |
| Race for the Wreck | Hollowforge | the wreck itself | beats the scrappers to the Kestrel's people | `friend_kestrel` |

**Eleven stay as places** she can fly to. Their call rings only when she gets there, never on arrival in a system:
Break the Pirate Toll (Miners' Gap), The Missing Shift (Gannet Reach), Wanted: Alive (Tamsin Field), Get the Witness
Out (Kiln), Escort the Hauler (Tarik's Lamps), Hold the Last Shift (Stillwater), The Night Shift (Ninehaven), The
Cradle Crew (Torchwall), Recovery Order (Coldvault), Sable's Crossing (Palecairn) and The Middle of the Ring (Gaunt
Watch). The plan had Sable's crossing move to Ghostcinder; it stays at Palecairn, as Ghostcinder is a place to see and
deals no job.

**Eleven left the road**, and since 2 January 2027 they are notes on the boards at the docks (the next section):
Listen In, The Heavy Tanker, One Filter Left, The Ransom Crew, Tarik's Bend, Stolen Payroll, Run the Needle, Clear the
Crossing, Lose the Governor's Trail, The Dead Drop and The Drift Cache. Saves move to version 32 (`meta/save.ts`
`calmJobs`): the road's pins to them go, and so do random places on the road that would call her away
(`sim/situations.ts` `calmPlaces`).

The threads (`sim/threads.ts`) are shorter to match: the Quiet Line is the crate and the witness, Hester's crews the
toll, the missing shift and the last shift, the survey the recorder, the Night Shift and the middle of the ring,
and the account Wanted and the recovery order (the debt 800 CR, less 400 for each). Ilse needs one step now, Hester
two; the Line's answer at the Tollgate still needs both. The tables below are the chart's jobs and the road as it
was before.

## Job postings (2 January 2027)

The owner, offered a home in the Expanse for the eleven jobs that left the road: "sure do that, or add them into the
supply hubs under something like job postings". So both: a **Job postings** board at the dock of five big systems, and one
at every supply hub of the Expanse. She reads it docked, with the world stopped, and nobody ever rings about it.

| Dock | On its board, in the order the notes go up |
|---|---|
| Halden's Reach | Run the Needle (Quill's race), One Filter Left |
| Kessel Hold | The Heavy Tanker, Listen In |
| Kessler's Wreck | The Ransom Crew, The Lost Cases (the Drift cache) |
| Lantern Mile | Tarik's Bend, Stolen Wages (the payroll) |
| Yard Nine | Clear the Crossing, Lose the Governor's Trail, The Dead Drop |
| The Expanse, a sector | six of the eleven, two at each hub; all eleven within two sectors |

- **A note is a row** in `content/postings.ts`: who pinned it up, what it says, where the work is, and what it changes in
  the mission it is. No call, no other answer, and it pays as the mission does. In the Expanse the same jobs have people who
  live there, and raiders in place of Custody and Kellern.
- **The rules** are `sim/postings.ts` (`World.jobBoard`). Two notes are up at a time; a third goes up when one is done. One
  job at a time: another puts the first back up, and she can hand one back. Lost, it goes back on the board, and nothing is
  taken from her for having tried. It is hers through a wreck or a closed game, and lapses when she leaves the system. Two
  flags are all it keeps (`post_<where>_<job>`, `posted_<where>_<job>`), so it needed no save version.
- **The way there** is her course as she casts off (`sim/nav.ts`, `POST_COURSE`): 4 to 9 km from the dock. Its people are
  set up once she is within 700 units, and it starts when she gets there.
- **The story waits its turn.** While she is on her way to a job the system's favour does not start, unless she comes right
  to it or sets her course elsewhere. The objective stays the story's the whole time. In the Expanse no raid comes while a
  job is on, and two of the jobs keep the raiders away for a while after.
- **Its ground is its own.** On the road each has a spot clear of the dock, the gate, the places and the favour, and the sky's
  wild places are laid round it (`sim/sites.ts`); in the Expanse one is found (`inSector`).
- **The board** is a page of the dock screen (`ui/jobboard.ts`, `ui/port.ts`).

What the eleven needed to play well off a board, all of it in the rows' `Goal` options (`content/situations.ts`): a patrol
she listens to has no pull and no burn, only its sweep (`hush`); a target she has to stop cannot be blown up (`whole`); a
pick-up is done once she has got clear (`clear`); and a pilot she follows flies a bend (`bend`).

Flying them found four faults that older jobs had too, all fixed: ships sent in mid-job started past the range hulls
are kept in and were gone a step later, so the radio said two were coming and nobody came (`SENT_FROM` in `sim/stage.ts`); a
raider that ran for it had to be chased across the system (`CLEARED` in `sim/mission.ts`); whoever she flew with was lost
to one stray shot of hers, or to a few rocks (`Stage.company`); and a race's rocks, laid far off, turned up somewhere
else (`Field.due`). Numbers: [BALANCE-POSTINGS.md](BALANCE-POSTINGS.md), from `npm run pilot:postings`. Tests: `tests/postings.test.ts`.

## How a job begins

The chart's own jobs (and the road's until 1 January 2027) never come from a board. Something in the sky is wrong or on
offer: a toll beacon, a loaded tanker, a rig with its lamps on, a pilot at a start line, a patrol
sweeping a drop, a black hole on the scope. The player flies near, the call
rings, and the card says what is asked. Every card has a way out (a refusal that
costs nothing) and at least one other way to settle it:

| Job | Where | Goal | Another way |
|---|---|---|---|
| A pirate toll | Reach to Drift Deep | `destroy`: break the toll captain and the crew, or only the captain (70% pay); two more Gutter scouts if `gutter_cold` | a jammer slips past |
| A heavy tanker | Marches to Hollows | `strike` for Kellern Recovery: cripple, then hold close. Destroyed outright, the cargo burns (40%) | warn her (125) |
| Wanted alive | Marches to Hollows | `strike` for Kellern, through a Custody broker; she runs | warn her (100) |
| The last shift | Salvage Belt to Free Ports | `defend` a rig 105 s; held sets `rig_held` and cheapens supplies | tow the crew out (70, `rig_lost`) |
| Run the needle | Drift Deep onward | `race` six beacons against a rival | a Fake ID drops her out (300) |
| The point of no return | Drift Deep onward | `survey` three rings round a black hole | sell the contract (300) |
| Nothing to declare | Reach to Free Ports | `sneak` hospice medicine past three patrols | sell the drop (175, `gutter_cold`) |
| A kill zone | Belt onward | `destroy` six raiders, three if `crews_stood` | a jammer slips past |
| The missing shift | Marches to Free Ports | `reach` a wreck with nine aboard | tell the Custody (165) |
| Guard the prospector | Belt to Hollows | `follow` a prospector to a vein; scouts come | take her find (120) |
| The wreck that remembered | Belt onward | `watch`: pull a wreck's log slow and close | strip it for parts |
| Listen to the Loop | Marches to Hollows | `survey` two rings inside a patrol loop | sell the loop (235, `route_sold`) |
| Be the bait | Marches to Hollows | `destroy` three Custody pickets | warn the pickets (405) |
| The dead drop | Marches to Hollows | `reach` a package; the trap springs early if `route_sold` | tell the Custody (260) |
| The long walk | Marches to Hollows | `follow` a crippled hauler to the lane | a tractor takes her in |
| Finders keepers | Belt onward (on the road: Hollowforge, by radio) | `race` four marks against a rival crew at 0.75 of her top speed (0.9 until 26 December 2026, when the pilot won one in ten) | a Fake ID throws them off (300) |
| The Warm Object | Belt onward | `survey` two rings round an uncharted warm object; sets `saw_object`, `thren_curious` | sell the bearing (330) |
| The Sentinel that said no | Belt onward | `reach` a dark Sentinel, powered down for refusing the order, that says your ship's name | jam it |
| Missing payroll | Marches to Hollows | `strike` a courier with a month of wages | warn the barges |
| One filter left | Marches to Free Ports | `reach` on a ninety-second clock | sell them the parts |
| The witness | Belt onward | `defend` a freighter 80 s | hand her over (275, `witness_sold`) |
| Lose the Governor | Marches to Hollows | `sneak` to a relay; sets `relay_blind` | pay the broker |
| The Drift Cache | Marches to Hollows | `recover` four cases | winch them in (320) |

Seven more are pinned only on the authored road (weight 0, the chart never deals them):

| Job | Stop | Goal | Another way |
|---|---|---|---|
| The lifeboat | Wake | `defend` a lifeboat 60 s from scouts and a raptor; `lifeboat_saved` | hand them to the raiders (`lifeboat_ransomed`) |
| The ransom crew | Scrap Exchange | `strike` the ransom tug; `ransom_ended` | pay the ransom |
| Tarik's bend | Kindmere | `follow` a lane only Tarik drew; `bend_followed` | sell the chart (`bend_sold`) |
| The cradle crew | Cutton | `reach` forty sealed in a cradle; `cradle_freed` | sell them fuel (`cradle_fuel`) |
| The recovery order | Coldvault | `strike` Kellern's tug; `key_taken` | pay what is left of the debt (`account_paid`) |
| Sable's crossing | Palecairn | `follow` Sable home; needs `sable_trust`; `sable_home` | sell her route (`sable_sold`) |
| The ring's centre | Gaunt Watch | `survey` three rings round the relay; `ring_mapped` | sell the map (`ring_sold`) |

Cut in the rework: "Two captains, one wreck" (the recovery order took its stop) and
"Someone answered" (folded into The Warm Object).

## Spine and standalone (job rework v2, 6 November 2026)

Thirty jobs on the road: thirteen form four story threads (the spine), seventeen stand
alone. A spine job counts as a step when it is won and not settled by a dark answer
(`sell`, `tell`, `warn`, `strip`, `rob`; `sim/threads.ts`). Standalone jobs carry no
thread chip but still leave `job_<id>_<answer>` flags, so radio lines and later
stops can answer them.

| Thread | Jobs | What it opens |
|---|---|---|
| The Quiet Line | Nothing to declare, The witness, Lose the Governor | 1, 2, 3 steps: Line radio; 3 opens Broadcast and the Line answer at Tollgate |
| Hester's crews | Pirate toll, Missing shift, Last shift, Kill zone | 2, 3, 4 steps: 3+ for Unite and the strike |
| The survey | The wreck, The Sentinel that said no, The ring's centre (the First Sentinel) | 3 steps (or `ring_mapped`) for Seal |
| The account | Wanted, The heavy tanker, The recovery order | the debt: the breach bill, 800 CR, less 250 for Wanted, 250 for the tanker and 300 for the recovery order, each when won; stalled = Draper revealed and two steps |

The recovery order's pay answer costs what is left of the debt, flat (300 chits, two
thirds after one step, half after two). Refusing any job stays free. A dark answer
pays about half the stop's win pay.

Echoes: `lifeboat_saved` brings Ma Saffi into the long walk; `lifeboat_ransomed` brings
the boy into the ransom crew; `cradle_freed` or `cradle_fuel` change Marit's lines at
Torchwall. Saves from before this are version 23 and move to 24
(`meta/save.ts`, `reworkJobs`): retired pins ahead are re-pinned to the road's jobs, and
`job_two_captains_*` flags become `job_recovery_order_*`.

## Jobs in the Sentinels' story (11 December 2026)

A hub's Sentinel remembers what she did in its system's jobs and says so before its
first question; a job done well earns one second chance, a dark answer none
(`content/board.ts` SEEN, docs/SENTINELS.md). Every hub job's call names a local and
one link to the lockdown: no pass, a gate closed to them, Custody's warships.

## A yes always gets a fair start (25 December 2026)

The pacing pilot ([BALANCE-PACING.md](BALANCE-PACING.md)) lost jobs for reasons no player could see. The rules since then
(`sim/stage.ts`, `tests/missions.test.ts`):

- **A ship she is to follow waits for her.** She says yes from wherever she has got to, so the lead holds and the clock with it until
  she comes alongside, for up to 75 s (`JOIN_BY`). Only after that can falling 14 s behind lose it. Eighteen of forty-six flights
  used to lose Tarik in the first fourteen seconds, before they could reach him.
- **The job's people are there, and whole, as she says yes** (`Stage.muster`), whatever rock, raider or stray shot met them while the
  call waited its turn.
- **A taken job has the marker** (`World.yieldMarker`). A distress call or a nebula used to keep it until it ran out, so "deliver the
  parts before time runs out" had nowhere to fly to.
- **Only a job's own ships can lose it.** A shot at some other scene's guard no longer ends the job she is on, and the guards of a
  job that is over go their way.

## How often, and how you know

Jobs are dealt on a timetable as well as by the roll (`JOB_COLS`, `layJobs` in
`sim/situations.ts`): four columns of the first region (never its first two stops,
the escape and the first refit) and six of every other region (eight in the last)
carry a job in each of their systems, so about two stops in three offer one. Quiet
systems and story beats are left alone, and a column of heavy jobs never runs past
three. The roll adds more. The pilot's count is in
[BALANCE-JOBS.md](BALANCE-JOBS.md) (`npm run pilot:jobs`). A journey saved before
this keeps the jobs it was dealt, but they ring on arrival too.

The call rings on arrival, three seconds into the sortie, wherever the site is:
the desk waits only four seconds (`DESK.arriveCall`), eight since the last card closed
(`DESK.eager`) and three of clear sky after a hostile (`DESK.eagerSettle`), and never drops it
for waiting. A fight, mining or tight flying holds it back (it pauses like any call, and never
rings over the training). On the road the job rings first, as soon as the arrival's scan is done (owner, 7 November 2026): the
stop's story card waits while the job's call is waiting (`World.scriptFree`) and follows it. The road pilot
heard a job a median of 14 s after arrival, nine in ten within 27 s. Where the story is heaviest there is
no job: Halden's Reach (the Warden's record) gave its job to Northfold, and Kessler's Wreck
(Ada's black box) its job to Penny Cross. The job is pinned on the
HUD, the compass and the radar with its name and range, a quiet "On the scope"
line under the objective, and the same line on the pause card. Refusing it, or
taking another answer, clears the pin. If the desk drops the call unheard it
rings again.

## Twists and the quick bonus

A job can turn mid-run: `threat` on its row brings hostiles in so many seconds after the goal is taken, with its own radio line (`say`). The Cyrite vein draws Gutter scouts, the missing shift a raider, the voice on the wire and the wreck's log company, the tanker its escort's reinforcements. A job done inside half its time limit pays a quarter more and the notice says "quick bonus" (`QUICK` in `sim/stage.ts`).

## What each one changes

A job that ends leaves a mark on the chart (`after`) and often a flag:

- the pirate toll broken makes supplies cheaper on that lane for twelve days;
  left standing, dearer;
- a tanker taken makes the Offices ask questions (Calloway gains half a day);
- a rig held slows the Net round it; lost, Cyrite is dearer for ten days;
- a drop made under a patrol is remembered by the Gutter; a drop read hands the
  patrol the lane;
- the hole measured sets `saw_hole` and `saw_pulse` (the Archive).

## Pay

Since 2 November 2026 every row below is paid at 2.5 times (`JOB_PAY`, [ECONOMY.md](ECONOMY.md)); the Cyrite figures after this are the old ones. A job that ends in the sky shows a green "Job complete" notice with the pay, or a gold "Job failed". Holds, waves and limits were cut by about a quarter to a third so a job takes one to two minutes.

Written in the content rows in a small unit, converted at five to the Cyrite (`cy()`), and scaled by how
the job went (`scaleOut`): 70% when the crew scattered, 40% for a spoiled cargo,
the share of the rings reached, the share of the rig left. Between 20 and 45
Cyrite, one to two jumps' worth, against two or three minutes of flying. A
choice that settles the job another way pays far less, or nothing.

A goal pays only when it was taken on. A card answered some other way ends the
scene on that card's own outcome and never on the goal's.

## The six goals

| Kind | The Run does |
|---|---|
| `destroy` | spawns the foes when the call is taken; done when none is left, or the `scatter` ship is down |
| `strike` | a target ward at 2 to 2.6 times a hull; at 30% of its hull it stops; close in slow for four seconds |
| `defend` | a rig ward holds; foes within 95 units chew it; waves come out ahead on a timetable |
| `race` | beacons laid ahead; the rival flies the same course; three-second countdown |
| `survey` | a pull and navigation noise inside 330 units; a reading is 2.2 s inside a ring; the core scorches a plate every 1.6 s |
| `sneak` | patrols orbit the site; time inside a patrol's 62 units builds exposure, a Fake ID, Ghost echo or Baffles slow it; full and the patrols turn |
| `recover` | four cases drift round a wreck field; slow beside each to take it (a better ore rig reaches further and takes less time); a salvage crew comes after the first; time out with some aboard pays for those |

Mission hulls carry `Alien.job` so the sector does not cull them beyond 210
units, and the HUD shows `Stage.status` under the objective line.

## Adding a job

1. A row in `MISSIONS` (`content/missions.ts`): prop, actors (`foe` for hostile
   hulls, `target` for the ship the goal is about), goal, win, lose, ignore,
   `after`.
2. Its card in `MISSION_CARDS`: three answers at most, one that takes the job
   (listed in `accept`), others that settle it another way, a refusal.
3. German twins in `src/i18n/de/missions.ts`.
4. A test in `tests/missions.test.ts` that plays it through.

## Still to check on a device

The rival's pace, the sneak timing, the pay against the economy and how often a
system has a job (`SIT_CHANCE`). One more job, "A sealed crate" (`sc_smugglers`),
is a plain call in `content/situations.ts`.

The Hostile column of [BALANCE-SITUATIONS.md](BALANCE-SITUATIONS.md) includes the foes of missions, which fight from the moment the job is taken.
