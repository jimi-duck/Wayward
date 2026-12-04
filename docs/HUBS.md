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

**The system map** sits on the pause card's Objective face in a hub (`sim/hubmap.ts`, drawn by `ui/hubmap.ts`): from
above, turned so she came in on the left and the Jump Gate is on the right. Her track and ship in steel blue, the
places in teal (hollow until she has been there, each named as the scan names it), the port, the relay while it
sleeps, a story place or a taken job's site in gold, and the gate dim while it is dark. A plan, not a chart: the long
axis fills the width and the short one the height.

Without `?hubs` the road plays exactly as before. A journey keeps the `hubs` flag in its carry, so a saved hub
journey stays one.

## Not built yet

- The other five regions, the merge from eight regions to six, and dark gates past the Reach.
- The region map (the doc's H4, its second half); the system map is built.
- Northfold's job (Nothing to declare) and its ghost: Northfold has no place in the hub yet.
- Jobs given face to face (a contact at the place, not a call); for now the call rings as she arrives.
- A save version bump: nothing about the shape of a save changed.

## Measuring it

`npm run pilot:hubs` writes [BALANCE-HUBS.md](BALANCE-HUBS.md): the story-only pilot and the visit-everything
pilot through Halden's Reach. Nobody has played it by hand, and nothing was measured on a phone.
