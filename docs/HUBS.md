# Hub systems (the core redesign's slice)

The owner, 4 December 2026, after the core redesign doc: six regions, each looking and feeling very
different; far fewer gates; explore a little more; and a gate that is down when Juno first finds it, so the
journey is about unlocking gates, not jumping from one stop to the next. The design doc is
"WAYWARD: from a road of jumps to a journey through places" (Claude Doc); this page is what is built.

## What is built: the Reach as a hub, behind `?hubs`

A new Story journey started with `?hubs` (or `?hubs=halden` to stand in Halden's Reach at once) plays the
Reach as two systems instead of six:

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

**The Jump Gate is dark** until she has the order (`frag_order` or `order_aboard`) and has woken Halden's
relay. No clock lets it go. The HUD says `Jump Gate dark · find the order first`, then `· wake the relay`.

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
only while it is current. The arrival's "Scanning for transmissions" notice is no longer shown in flight.

Without `?hubs` the road plays exactly as before. A journey keeps the `hubs` flag in its carry, so a saved hub
journey stays one.

## The Marches as a hub (`?hubs`, `?hubs=kessel`)

The same shape one region on (owner, 4 December 2026: carry on with the regions). Through the Narrows, a hub journey goes
straight to **Kessel Hold**, 4,200 units to the gate. Wake, Tamsin Field, the Long Walk, Gannet Reach and Sallow Port are folded
in: the Claim Hall is the system's dock and plays Sallow Port's script; Tamsin Field (Gutter raiders, the offer on her debt) and
Gannet Reach (Kellern boarding the Holdfast rigs) are hostile places; the Long Walk (Ma Saffi's fleet) is a signal. Wake has no
place, as Northfold has none. The question on top is "Who will stand with you?". **The Jump Gate is dark** until the moot has
heard her (`moot_heard`, whatever she answers) and Kessel's relay is awake (`relay_m_kessel`, its `given` twist: the Holdfast crews
wake it if the moot stood with her). Then the Rift, the region's gate system, as before.

The hub code is no longer the Reach's alone: `sim/journey.ts` lays the lane past the folded stops in any region with a hub
(`hubRegions`, from the gate behind), never offers a folded stop, and the Course leaves them out (`sim/course.ts`).

## Not built yet

- The regions past the Marches, the merge from eight regions to six, and dark gates there.
- A region map (the doc's H4).
- Northfold's job (Nothing to declare) and its ghost: Northfold has no place in the hub yet.
- Jobs given face to face (a contact at the place, not a call); for now the call rings as she arrives.
- A save version bump: nothing about the shape of a save changed.

## Measuring it

`npm run pilot:hubs` writes [BALANCE-HUBS.md](BALANCE-HUBS.md): the story-only pilot and the visit-everything
pilot through Halden's Reach. Nobody has played it by hand, and nothing was measured on a phone.

## Story at the hub (story delivery plan, 4 December 2026)

- **Berth** (`content/berths.ts`): docking at the port once its flags are met opens a paused scene with the people there; the radio's long lines are said there word for word. Halden: Ilse, once the order is aboard. The objective names who waits.
- **Board** (`content/board.ts`): coming into the gate relay's ring, ADA-1 asks the region's question as the relay's handshake, one card a blank. Right answers wake it clean; a wrong one still wakes it and raises Wanted. Halden: what shut the gates, and who signed it.
- **Chase clocks** (`HubDef.clocks`): Halden: Custody alerted (0.5), Calloway's cutter launches (0.75, she arrives within 40 s), Kellern shuts its fuel dock (1, until Wanted < 0.5).
- **Capture** (`content/capture.ts`): wrecked with Calloway there, she is held aboard the Patience and let go back into the same system (a day lost, not a wreck the region counts), then answers Calloway's card.
- **Echo** (`content/echoes.ts`): as the relay wakes, Halden's plays Ada's tender and Ilse's skiff running for the gate, and Custody turning them back, as ghost hulls round the relay. Once.
- **Cold open and close** (`content/chapters.ts`): the arrival title card carries the region's question. When the gate is awake and the sky is calm, the chapter close reads back her answers, who stood with her (Ilse, Brook, Hester's crews, by flag) and the next region's question.
- **The Marches** (Kessel Hold) carry all of it: the Board asks what happened to the ships the Marches lost that night (turned away on purpose) and on whose word (L. C.'s order); Oduya's berth at the Claim Hall once the moot has sat (one of two, by `pact_holdfast`), with her mother's ship, "lost in service"; the echo plays two Kessel ore hulls turned back by a Custody picket; the close names Oduya, Ma Saffi and Hester by flag and asks the Rift's question, "Where did the turned-away ships go?"; the Marches' people speak in flight in their short versions (`content/script/gists.ts`). Its clocks were already in.
