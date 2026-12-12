# The jump chart

The screen between two systems, where the next jump is chosen. The panel is
`ui/chart.ts` (markup in `index.html`, look in `styles/chart.css`); the facts it
shows come from `sim/forks.ts`, which reads the journey and adds nothing of its
own to the rules.

## What it answers

1. Where am I? The header: the region and the day, then the system's name (a
   small Quiet tag when it is).
2. How far is the way out? The header, same row as the name: the gate's name, the jumps remaining
   (counted on the graph by `jumps()`, never from the screen) and a bar from the
   region's way in.
3. Which lanes can I take? The next-jump list: at most three of `options(j)`
   (`LANES_SHOWN`), picked to differ: the way straight on, the calmest, and
   whichever differs most from those. The chart is laid out so that nearly
   every system has two lanes on (`makeChart`: each system links to the two
   nearest in the next column, no sideways lanes) and `options` never goes back
   along the chart, so each jump is a real fork, not a list. New charts only:
   a saved journey keeps the lanes it was laid out with.
4. What does each cost? How hard its far end is on you (a chip: Quiet, Watched
   or Hostile, from `stance`), how the Custody's Wanted level goes there, shown only where it climbs and differs between the
   lanes shown (`heatAt`: it cools in a breather, is low, climbs, or climbs fast; from the
   kind's start and rate, the region's, a Net blockade and watched space),
   whether it goes straight to the gate
   or is `n` jumps longer, time (`route.days`) and jump fluid (`options.fuel`,
   the lane's base plus the weight surcharge; this is the number the drive
   burns). Supplies show only when the stores do not cover the crossing.
5. What does each offer and ask? One upside and one trade-off, only from what
   the chart knows (below).
6. Which one am I taking? The selected card (amber edge) and the strip at the
   foot: the warning, the one button, `Jump to …`, and its keys. On a phone the
   strip also names the lane, because the cards may be off screen.

## Rules of the screen

- A tap, a click, the arrows, `1`–`6` or the pad's d-pad only **select**. Enter,
  Space, the pad's A or the button jump. Hovering changes nothing.
- A shortage of jump fluid is said once: the stores cell turns caution gold (red
  when the tank is empty) and the strip says `Needs n more fluid`; the button
  reads `Plot course to …` instead of `Jump to …`. It is not disabled: the
  drive's jump happens at the Jump Gate of the next system once the tank
  holds the lane's cost (`world.ts`), and the fluid is mined and refined on
  the way there, so blocking the plot would leave a ship with an empty tank
  nowhere to go. The tank is never touched here.
- Escape (or the pad's B) closes Intel. There is no screen behind the chart (the
  last system is over), so there is no Back button; it would have nowhere to go.
- `I` (or the pad's X) opens Intel: what the last system changed, the story's
  questions, the file, Calloway's trail, the Net's size, each faction's notice,
  ship trouble (weight, hot guns) and the factions on the move. Nothing was
  removed from the game; it moved here.
- Each fact is said once. Supplies, fluid and hull show in the stores strip
  (gold low, red critical); the alerts beside the button are only threats, at
  most two, in a few words: the Net holding this system, Calloway here or one
  jump behind. The goal is in the header only, and the story line under it shows
  on the first chart of a region only.

## The map

The region ahead as it really is, drawn in screen pixels (the box is measured
on every draw, so a phone turning redraws it). Columns run left to right from
here to the gate, each system at the height the simulation gives it, and the
lanes between them are the real forward lanes, so the way on reads as a
connected net you cross. Only systems you can still reach are drawn, small and
unnamed. The lanes out of here are coloured by their danger (teal quiet, gold
watched, red hostile) with the lane's days under its name; the selected one is
solid and bright, and the systems and lanes you could reach by taking it are
drawn a little brighter than the rest. A red halo is the Net as last seen, a
red diamond Calloway's last sighting, a small square a port, a dotted ring a
breather.

## What to expect

Each card carries one sentence, chosen in `forks()` (`say`), first match wins,
only from known state: the gate; Calloway last seen there; held by the Net; a
contested system; hostile (raiders, Thren); a hazard in a place already sighted;
a heavy job already sighted; a breather (quiet, not netted); a port (and that a
watched one draws the Custody); a place already sighted; claimed ground; watched
space; rich or open rock; otherwise open space with no port. A sentence about
danger reads red. The map numbers its lanes with the same 1, 2, 3 as the cards
and the keys, and lights only those lanes; the heading names the goal ("Which
way to The Narrows?") and the header's goal block says it again with the jumps
left.

There is no score and no ranking. The list is sorted by the gate's distance
after arrival, then by jump fluid; on a phone on its side the cards keep the
sentence (days and jumps are on the map, fluid in the strip); the first row is selected, so Enter alone keeps
the journey moving.

## Tuning

`npm run pilot:forks` audits the forks of many seeds and writes
[BALANCE-FORKS.md](BALANCE-FORKS.md): how often the lanes of a fork differ in
something a player can weigh.

## Map look

The map sits on a dark backdrop with a fine grid, faint dust and the region's name as a watermark (12% opacity). Lanes bend (each one the same way every draw, from a hash of its ends). Lanes out of here are solid, 1.5px, coloured by danger; the selected one is amber, 2px, with a soft underlay and a pill with its jump fluid (gold when short); no other lane has a pill. The rest of the net is small (radius about 3), at 25% opacity, with lanes at 15%, and unnamed. Systems share one outline weight: the kind is the shape (port square, mining hexagon, transit ring, anomaly diamond in violet, gate double diamond in teal, here double ring), danger is the colour, and a hostile system also carries a red triangle. The same shapes are the icons on the cards, and the resource icons (fluid, Cyrite, supplies, hull) share one size and weight. The 1, 2, 3 badge sits at each node's top right and matches the card and the key.

Names are placed after the map is drawn and measured: on the side of the node that is free, inside the box with a 12px margin, clear of every node and every other name (`place()`). The days show under the selected lane's name only. The heights the simulation gives are stretched so the drawn network fills the box top to bottom.

## Layout

At 901px wide and wider the panel is one grid, header, body, the Intel and Wall row, strip, no taller than the screen (`100dvh - 32px`): the whole chart, with up to three lanes and the button, fits 1280×720 with no scroll. Only the card list may scroll, and only with four or more lanes; an open Intel lets the sheet scroll. Under 800px tall the story line, the keys line and the sentence on cards not selected are hidden. The header is two lines: region and day with the stores on the right, then the system name with the goal (name, a 160px bar, jumps left) beside it. A card is the key, the shape, the name (never cut: it wraps), a danger chip; one stats line (days · fluid · jumps to goal · Wanted); one sentence.

Colour: amber (`--pick`) is the player's pick and the action, the selected card, the selected lane and the button; teal is information (the goal bar, here, Quiet); dull gold is caution (low stores, a short tank, a Watched chip); red is a threat only. Upright and narrow (900px or less) the map sits over the list; on a phone on its side the map is left, the list right, and the sentences and the goal bar go.

The goal block ends with one line of quest, per region (`WHYS` in `content/situations.ts`, in the order of the region questions): why the player is going on. First chart of a region only.

## The Course map's look (2026-11-14)

**12 December 2026 (owner: too busy, make it about the objective):** the header's Goal and Jumps chips are gone and the
chapter's question sits under the name instead. The panel's Depot / Continuance / Job / Wall rows and the "Route to goal" list
are replaced by **Objective**: the hub's needs in order (or "Reactivate the Sentinel"), then "Jump to <next>", with the first
open step in amber and on the button. What else is there goes on one "Also here" line, and only when it is there. The map has
no J tags, the legend names only symbols on this map, and the road strip's heading counts the Sentinels reactivated.

The owner's mockup (14 November 2026), built in `ui/course.ts` and `styles/course.css`, with its data from
`sim/course.ts` (no rules of its own). Since 22 November 2026 it is the map in the jump (owner: "imagine it as being
opened during the jump; when I close it I land in the system I've just seen"). It comes up after the gate, while she
is in the lane, and is about the system she is jumping to; its button drops her out of the jump there. The lane on
from that system is plotted with it (there is only one on the road).

- **No Neon Glass frame.** The Course is a full screen, not a pop-up: a dark field with thin teal corner brackets.
  The exception is noted in `DESIGN-GUIDELINES.md`.
- **Header.** "◆ In the jump · region · Day n", the name of the system she is jumping to big, then chips: Goal (amber, the story's goal:
  Halden's Reach while it is ahead, then the leg's gate), the jumps to it (teal), and "▲ Net n system behind"
  (red) only when the Continuance Net holds stops behind her on this leg. Top right, hull (with a bar) and Cyrite.
- **Map** (left, about 70%). The stops on one Catmull-Rom wave over the nebula picture (`assets/course-nebula.webp`),
  vignetted towards the panel. Flown lanes thin grey, flown stops a grey dot ring with "Day n" (the day she arrived,
  from `Journey.legs`). The route to the goal amber: the next jump solid with a glow, later jumps dashed, each with a
  cut-corner J tag at its middle. Stops past the goal are a dotted known lane. The lane she is in: solid amber with a
  glow, and her ship (a teal arrow) on it, most of the way along. Where she is jumping to: an amber double ring with a
  glow and tick marks, its name larger, "Arriving · Port". The route on (J1 is the jump after): a small amber ring. A Jump Gate: an amber
  diamond. Each name is wide-tracked capitals with one sub-line ("Here · Transit", "J1 · Port", "J3 · Jump Gate"),
  placed clear of nodes and other names by `placeLabels` (`ui/chart.ts`). The Net: a faint red hatched zone over the
  stops it holds, a dashed red edge with chevrons and the caption, and a small red triangle on each netted stop. Red
  is the Net only. A faint "Leg n · name ▸" past the goal.
- **Jumping to panel** (right, about 30%): "Jumping to", the name in amber, its line, then Depot (yes or no,
  "Bonded +40%" in amber where `bonded()` applies), Continuance (red ▲ when the Net holds it), Wall (File n/8 ▸,
  opens the Wall under the map; W does the same), Job when one is pinned there, Debt once the Account has called. "Route to goal": the stop she is arriving at,
  then each jump on with its J number. The one button, amber, "Arrive at <name>" (the same name as the header and the
  panel), with "Refuel · Job · Wall · then <next stop>" under it, and the
  keys under it. No fluid gauge or fluid warning: the HUD's objective says when the tank is short.
- **Under the map**: the legend (Route, Flown, Known lane, Continuance Net, Jump Gate), then "The road · leg n of 8"
  and one bar for the whole game: Prologue ✓, legs done, this leg in amber with its progress (stops reached / stops).
- **Sizes.** Fits 1280×720 with no scroll. Upright and 900px or narrower: map above, panel below (the sheet scrolls).
  A phone on its side: map left, panel right; the legend, the road, the route list and the keys go, and the map names
  only where she is jumping to and the goal, with one J tag.

Look at it alone with `/tools/course.html?stop=6&net=4` on the dev server (`&de` for German).
