# Living traffic

Space is busy even when nothing is chasing you. Code: `src/sim/traffic.ts`
(`trafficPlan`, `Traffic`). The first system past Cerro keeps its own hand-laid
level ([POSTJUMP.md](POSTJUMP.md)); every other system gets the same machinery
with a plan dealt from the course.

## What a system holds

- **Haulers on routes.** Unarmed wards (`sim/enemies.ts`, temper `meek`) fly
  lines laid from the course: two freight crossings, one far fast passage, and
  in a mining system the miners' circuit. A line that would pass through the
  Jump Gate or a dock is dropped. The target card reads them "Civilian · Not
  hostile"; the director never counts them.
- **Port traffic.** A port adds its own lines: ships coming in from two sides
  and ending at the ring's edge (docking), ships casting off, and a slow
  harbour loop round it.
- **How many** (`KIND_N`): port 7, crossing 4, gate 4, mining 3, contested 3,
  edge 1. Home (the opening) and stage scenes have none. Voice or Thren space
  has none and a raid halves it. Phones fly the same counts; the hulls are the
  same cheap wards as in the first system.
- **Shooting a hauler** works as in the first system: it runs, its neighbours
  scatter, a second hit within a minute or a kill calls the dock's guards. The
  "busy yard" escalation (Wanted to the top) stays with the first system only.

## How the trade flies

Traffic hulls fly in mode `lane` (`sim/enemies.ts`), steered every step by
`Traffic.fly`. They fly like ships, not cursors.

- **Under way.** A hull is moving at its cruise from the moment it appears,
  and flies along its nose. Each class handles differently
  (`content/traffic.ts` `HANDLING`): a liner is quick (22 u/s) and swings
  wide, a laden barge is slow (10 u/s) at everything, a hauler sits between.
- **Corners are arcs.** It turns onto the next leg once inside its turning
  circle, so it never brakes at a waypoint.
- **Convoys.** Freight crossings and the far passage run two or three hulls
  in line astern, 34 units apart and staggered, at the slowest one's pace.
  If the lead goes, the next takes the line on.
- **Berths.** A port has three berths, 40 units out on the far side of its
  hub from the way she comes in. One or two are taken when she arrives. A
  hull comes in from far off, brakes onto a free berth, ties up for 30-75 s,
  then casts off slowly along the berth's bearing and leaves the system.
  Nothing pops in or out next to the port.
- **Right of way.** Each hull looks six seconds along both courses. If she
  would pass closer than both hulls and 14 units, it eases off to under half
  speed and turns away along the miss (dead ahead, to its own right, as at
  sea) for 2.5 s, its running lights flashing in step.
- **Clearing out.** A committed hostile within 320 units sends it off away
  from the fight at 1.4 times its cruise.
- **Names and errands.** Every hull has a name painted on it, never two alike
  in one sky (`HULL_NAMES`), and an errand (`ERRAND`): inbound to the port,
  moored, leaving, working the seam, crossing the system, through traffic,
  clearing the area. The target card shows the errand in teal under
  "Civilian · Not hostile"; the quiet name tag beside the nearest hull shows it
  as a second line.

## Loose finds

Crystals, Cyrite, ore, parts, repairs and cells (`sim/pickups.ts`) drift on
the way they were thrown when the tractor isn't holding them: light drag in
open space, the old heavy drag only in the tractor's grip so nothing orbits
the ship. Drifting free they glance off rock instead of passing through it.

## Patrols that check you

A pair of Custody pickets (wards, temper `wary`) drops by 75-110 s after
arrival and every 150-220 s after, at most three a system. Never in a safe
system, at the edge or at the Last Toll (`quiet` in `content/hubs.ts`), and
never while a fight, a stage scene or a dock or gate is near.

1. They come in from beside and behind (never ahead: the flight path stays
   clear) and keep station 55 units off the beam.
2. One radio line: "Routine check. Hold your course." Pacing is the floor's
   (`sim/floor.ts`); nothing is said when they leave.
3. After six seconds: if Wanted is below 0.6 they peel away. At 0.6 or above
   the line is "Your hull is flagged. Stand down." and they turn on the ship
   as ordinary pickets, giving up after 70 s like the dock's guards.
4. Shooting a patrol turns it at once. A fight starting nearby sends it away.

The target card reads a patrol "Custody · Routine check".

## Balance

Patrols are the only part that can cost hull, and only for a ship already at
Wanted 0.6 or more, where a pursuit is due anyway. Not re-piloted at length;
`pilot:road` after the change: 36/36 journeys reached the Narrows, 0 stuck, 0.0-0.5 wrecks a journey ([BALANCE-ROAD.md](BALANCE-ROAD.md)). Not measured on a phone.

The ship-like flight, convoys and berths (2026-12-11) were checked against main
with the same pilots: in 24 stops flown on each (Cerro, Ringhold, Northfold, 4
seeds, run and fight) the pilot never hit a traffic hull on either, and the
time, Wanted and wrecks moved by no more than seed noise. `pilot:road` itself is
stuck at Halden's Reach on main too since the hubs came in (0/12 reach the
Narrows on both), so it can't speak for anything past Northfold.
