# Game design

How the game plays today. The story is the journey; the arcade run it grew
from stays as a mode. Where it is going is in [VISION.md](VISION.md), what is
built in [PLAN.md](PLAN.md).

**Currency.** Cyrite is what you find and the money: upgrades, supplies and
favours are paid in it. In the Story the ship's refinery cooks it into jump
fluid first, until the drive tank holds one jump; the rest stays Cyrite, and
a jump burns only fluid (see [ECONOMY.md](ECONOMY.md)). Content rows are
still written in the old unit, chits, and `cy()` in `src/sim/purse.ts`
converts them (5 to 1). Some code names (`krail`, `chits`) are old names for
the Cyrite purse.

## The Breakout

A sortie with a shape: get the stolen hauler out of the home system
(`sim/breakout.ts`, `World` with `mode: 'breakout'`).

- **The course.** The Jump Gate is 2,600 units ahead of the start (about a
  minute flat out); Frontier Supply, the port, is halfway and off the line.
  The HUD carries both as a name and a distance on the place itself, radar
  diamonds, the objective and its quiet lines (see [HUD.md](HUD.md)).
- **The damping field.** The gate and the depot each project a field of
  `SAFE_R` (40 units). Inside it every weapon is dead, theirs and yours:
  hostile hulls keep out and hold fire, and the lasers, torpedoes, mines and
  roll burst go cold (`World.safe`, `cold` in the step). A trigger pressed
  there gives one "Guns cold" line (every 2.5 s at most); the edge is a thin
  teal ring on the ground and the alert card reads "Safe here".
  The field is a wall too (`stepFieldWall`): fire from outside (lasers, torpedoes,
  hostile shots, webs) is absorbed at the ring, and rock is turned at the edge
  like a hull. The cue reads "Guns cold · Supply hub generating a jamming
  field" ("Jump Gate" at the gate).
- **The jump.** With the lane's jump fluid in the tank (`World.fuel`, 20 on
  the first lane) the drive charges for five seconds on the way in (from
  `APPROACH`, 230 units out, further when it needs longer); fly through the
  ring with it charged and the ship goes through: it burns the fluid and ends
  the run as an escape after `JUMP_T`, three seconds of fly-through
  ([JUMP.md](JUMP.md)). Arrive early and the drive finishes charging in the
  ring; leave the reach and it winds down.
- **Cyrite is what rock gives, and the tank comes first.** Veined (rich,
  violet) rock and the rare gold rock carry it, mined clean with the lasers
  (`rockYield`); ordinary rock and the wrecks of what you destroy give a
  little too (`ROCK_KRAIL`, `WRECK_KRAIL`), and a capital ship's wreck pays
  `CAPITAL_KRAIL`. The refinery sends what is picked up to the drive tank
  until it is full (`refine`, `sim/purse.ts`), the rest to the purse. The
  tank starts at 6 jump fluid, the purse at 0.
- **Mining is the lasers' job.** A rock the lasers destroy is mined clean:
  all its Cyrite falls out for the tractor and nothing is left to split
  (`World.mineRock`). A torpedo, mine or burn destroys part
  of it on the way: `TORP_YIELD` (0.5, `sim/breakout.ts`) of the
  Cyrite, and the rock is gone. A ram or lightning leaves `SCRAP` (0.3).
  `rockTake(weapon)` is the one place that says which; `World.torpYieldMult`
  is 1 / `TORP_YIELD` while the high-yield torpedo booster runs, so a torpedo
  takes the whole rock then. A volatile rock still
  goes off when it breaks. Each rock mined adds a little hunt pressure
  (`HEAT_MINE`, times the mode's `heat.mine`). In the arcade rock gives
  Cyrite by chance, and a torpedo halves that chance. The target card shows
  what the lasers take and what a torpedo leaves; the briefing says it once.
- **Supplies** (`SUPPLIES_MAX` 16) come from wrecks and crates and patch a
  plate once the ship has gone six seconds unhit. Random repair drops are
  off.
- **The port.** Slow inside its ring for a second and the clamps take you
  (`phase: 'dock'`): top up jump fluid (about two Cyrite a unit), buy supplies, or open the work bay, where every Story upgrade is fitted. The yard mends the hull free on docking (`World.mendAtDock`), so no plates are sold. The
  first dock takes 0.2 off the hunt pressure. The panel (`ui/port.ts`) reads top
  to bottom: the resource row (Cyrite to spend; jump fluid and supplies, each
  with its count, what a fill costs and one `Fill` button that buys as far as the
  purse reaches), the refit bay as a wide hero, the job postings where the dock has a
  board (a strip; the board itself is a page of the same panel), and the departure block (the lane,
  or the job she has just taken, and Cast off). The lane is plotted on the chart, not here.
  The arrows walk supplies, bay, jobs and Cast off; Space or a click uses one, Enter casts
  off. The dock, the transmission and the job offer share one set of parts
  in `styles/dock.css`. The supply screen runs header, the three stores, the refit bay as a
  wide hero (the painted Wayward from the title art, `supply/bay-hero.webp`),
  and the departure. Its icons
  and item art are in `assets/supply/` and load through `pic()` in `ui/port.ts`; the backdrop is
  `assets/wayward-supply-background.webp`.
  Between the phone block (460px high) and a tall desktop, three height steps
  in `dock.css` (860, 740, 660px) tighten the dock family, the opening card
  and the bay so a laptop window with a tab bar is never cut off.
- **Hunt pressure** (`heat`, 0 to 1) climbs with time, kills (Custody kills
  more) and mining noise. It decides how often pursuers come, how
  many at once and which: pickets, then cruisers, enforcers and, late,
  interdictors, all Custody, from behind (38s apart down to 10s, one to
  three at once); now and then
  a Gutter crew from ahead. It is also the clock the difficulty curve reads
  (heat 1 plays like seven minutes of the arcade).
- **The checkpoint.** Within 420 units of the Jump Gate a Custody capital
  ship holds the lane, three times the hull of an arcade run's first capital
  ship (`BLOCKADE_HP`), and her checkpoint is a comms card: "Your ID doesn't
  match the registry". Run it (make for the lane under her guns: she and her wing
  come after you, the hunt pressure goes to full, and her interdiction field
  more than doubles the charge, eleven seconds instead of five (the reach
  grows with it); survive it and you are gone, with no need to kill her), spoof it (with forged codes, likely; or
  rig the transponder from spare parts, a long shot when the heat is up) or talk
  your way through (easier before they know your face). Three ways, three
  kinds of risk (fly, hack, bluff), each shown as a risk line (`risk` on the
  choice) in place of the odds word; there is no fee and no fight button. A
  failed spoof or bluff turns into the usual three-phase duel, and her wreck pays a little
  Cyrite (`CAPITAL_CYRITE`, a top-up rather than a jump), supplies and more
  Cyrite for the bay, and opens her faction's tech in the bay.
- **Comms.** See below: everyone else who opens a channel.

Balance: [BALANCE-BREAKOUT.md](BALANCE-BREAKOUT.md), from
`npm run pilot:breakout`.

**The first minutes.** A new Story journey opens on the Breakout story card,
then the controls card, then a short lesson (`sim/tutor.ts`, see
[ONBOARDING.md](ONBOARDING.md)): mine a Cyrite rock, fly to the work bay and
fit torpedoes, shoot one ship with torpedoes. The Arcade plays the same three
steps once.

## The journey

The Breakout is the first sortie of a journey (`sim/journey.ts`), and the
journey is the layer above the world: everything that lasts longer than one
system. A Story journey runs from Cerro to the Threshold, the last lane the
old charts know: about 85 stops in eight regions (`content/regions.ts`), around
seven hours.

- **Two steps, over and over.** A sortie (one system, flown in real time by
  the world, as the Breakout is) and, on the far side of its lane, the chart
  (`ui/chart.ts`), where you plot the next jump from the lanes out of where
  you are. The journey hands the world a `SortieDef` and what the ship
  carries (`Carry`); the world hands back a `SortieResult`.
- **What carries over.** The build, the plates, the tank and the purse,
  supplies, flags, standing, jobs not yet paid, and the cards heard (a card
  comes once a journey unless it is marked `repeat`). Pursuers, rock and
  capital ships do not: each system is new.
- **The chart** (`sim/chart.ts`, `content/systems.ts`, `content/regions.ts`):
  each region is a few columns of two or three systems, laid out from the
  journey's seed and closed by a gate. Each system is a kind (port, mining,
  transit, contested), a holder (Kellern, Frontier Supply, the Dust Traders,
  the Gutter, nobody), a Cyrite richness and maybe a port with its own
  prices. Lanes run one column on, now and then sideways. Every lane costs
  jump fluid and takes one or two days. The chart shows one region at a time.
  The screen that plots the next jump is the jump chart ([CHART.md](CHART.md)):
  `sim/forks.ts` reads the lanes out of here (fluid, supplies, days, jumps to
  the gate, one known upside and trade-off) and `ui/chart.ts` shows them.
- **Chapters.** Each gate opens a chapter (`sim/chapters.ts`): a record, a
  snapshot to start the region again from, and a recap on the title.
- **Plotting.** The jump you plot sets the sortie's lane: the Jump Gate
  wants that lane's jump fluid. So the chart is where you decide how much
  mining the next system will ask of you.
- **What a system is like.** Its kind sets the lane's distance (transit is
  short), the rock (mining systems are dense and veined), who flies there
  besides the Custody (contested systems are half Gutter), how hard the
  Custody already looks, how often people call, and whether there is a
  port. A port's prices come from its holder.
- **A lane's style.** The lane list tags each lane quiet, watched or hostile
  (`stance` in `sim/lanes.ts`, from the system at its far end: crossings and
  rock are quiet, ports and gates watched, contested space, the Net, a raid,
  Thren and Calloway's last sighting hostile) beside its days, so two lanes
  read as a fork in style. It changes no rule; a new tag is a case there and
  a German line.
- **Days.** Every four minutes in a sortie is a day (`DAY`), and a lane
  takes its days. Juno flies alone and uses a unit of supplies a day; the
  drive wears two a jump. Out of supplies the ship flies worse and each
  jump costs a plate (see [ECONOMY.md](ECONOMY.md)). Supplies are sold at
  ports and by Drift traders.
- **The Net** spreads from Cerro along the lanes, once you have left it, a
  little every day, faster into systems with Cyrite to take and harder
  where two or three netted systems press on one (`spreadNet`). Its pace
  is set to catch a pilot who keeps moving now and then.
  A netted system has a blockade at its Jump Gate (the checkpoint card; not
  on the story's road, whose gates have scenes of their own),
  starts a quarter hotter, heats faster, scans you at its port, marks its
  prices up (by 40%) and gets fewer friendly
  calls. Some answers stall it in a system for days (help a holdout, break
  a survey relay, or pay Cyrite to have the Gutter break it). A survey relay
  left to finish brings the Net into that system at once, even ahead of
  the front (`pushNet`). The chart shows the Net as it was when the news
  last reached you (two jumps out, each arrival), or everywhere if you
  bought news. Plot the next lane on the chart, with that news in hand.
- **Calloway** (`sim/hunt.ts`) follows the trail, the systems you flew in
  order: she sets out when you leave Cerro, a day behind, crosses each lane
  as long as it took you, then spends a third of a day asking questions
  before she picks the trail up. So she gains only while you linger. When
  she reaches your system she opens a channel (`calloway_here`): run for the
  lane with her ship on your tail, dump the hold as a decoy, tell her the
  file is out (she has to check), go dark (with deep scanners or Office
  tech), or turn and fight (beaten, she loses four days to repairs). Lies,
  false flight plans (paid in Cyrite) and friendly Drift fleets hold her up; failed lies
  bring her closer. The chart shows where she was last seen: exactly when
  she is a jump away or the news is fresh, otherwise as of the day you last
  had it.
- **Wrecks** are not the end. The hull goes and you wake a day later in
  another system of the same region, adrift, with the hold gone and half the
  Cyrite and supplies. The mode's wreck limit per region is a total loss: the
  region starts again from its gate save. A wreck with Calloway in the
  system is a capture: she holds you aboard the Patience, asks her questions
  and lets you go ([HUBS.md](HUBS.md)). Only in hardcore does the first wreck
  end the journey. See [ADRIFT.md](ADRIFT.md).
- **Through.** Reach the Threshold and the journey ends in one of
  the four endings (`content/endings.ts`). The panel lists every system flown, how it ended, the Cyrite in
  and out, and where Calloway caught up.
- **The save** (`meta/save.ts`): versioned, in localStorage, written
  whenever the chart is open and when you cast off from a port. Continue on
  the start card starts the current system again with what the save
  carries, or opens the chart if that is where you left off.

Balance: [BALANCE-JOURNEY.md](BALANCE-JOURNEY.md), from
`npm run pilot:journey`.

## Comms cards

The Breakout's main interaction (`content/cards.ts`, `sim/comms.ts`,
`World.answer`, `ui/comms.ts`). Someone opens a channel; the world waits
(`phase: 'comms'`) while you read the card and answer. Cards come by
chance (never in the middle of a fight, none twice in a system, and the ones
that tell a story once a journey), on the port's approach (the dock wants an
implant scan), at the checkpoint on the Jump Gate, as follow-ups that only
come because of an earlier answer, and for the journey's road (Calloway, the
raiders' toll, the Net, Drift traders). When anything is heard is the comms
desk's call (`sim/desk.ts`, see [COMMS.md](COMMS.md)).

- **Kinds.** Trade, plea, job, warning, shakedown, checkpoint, distress,
  rumour.
- **The read.** Their strength against yours (their hulls against your
  plates and fitted guns), who is out there, their cargo, and an intent
  estimate. Many cards have a hidden truth rolled as they open (a distress
  call that is genuine or bait; a seller whose Cyrite is pure or cut); the
  estimate names the right one as often as your sensors are good (65%
  stock, more with deep scanners or Office tech), otherwise another.
- **Choices.** Two to six, each a kind of answer (fight, run, pay, bluff,
  trade, help, refuse). A choice can cost something whatever happens (the
  fee is gone either way), can lose to the truth (the read is the only
  guide), or can be a gamble on odds that move with heat, flags, standing
  and fitted systems (shown as a word: likely, good odds, even odds, long
  shot). Choices that need a system, a flag or a standing are shown greyed
  out with what they need: the torpedo bay opens a bluff on a shakedown,
  forged codes open a spoof at the checkpoint.
- **Outcomes.** Cyrite, jump fluid, supplies, plates, heat, score, flags,
  standing with the parties in `Standing` (the Custody, the Gutter, Frontier
  Supply, the Dust Traders, Kellern Mining, the miners), notice, hulls that turn up, hulls
  that break off, the blockade (fight, run, pass), a follow-up card, a job,
  a sold survey (veined rock all round for half a minute), days of delay
  for Calloway (`hunt`, negative brings her closer), days the system holds
  the Net out (`stall`), and Calloway's ship (`calloway`: fight or run).
- **Where.** A card can ask for a kind of system, a netted one or not,
  Calloway within so many jumps, or a galley running low. Cerro's own
  story (the foreman, the stowaways, the moon's port scan) asks for the
  home system; the rest travel. Besides chance, follow-up, the port's
  approach and the blockade, a card can come at an open Jump Gate
  (`toll`: raiders who run the lane) or with Calloway (`hunt`).
- **Jobs** are paid where they say: at the port on docking (with the goods
  in the hold) or at the lane on the jump. The HUD lists them under the
  objective.
- **Combining.** Lines are added to a card's text when their condition
  holds, and choices appear or not: the same shakedown wants the hold if it
  sits low, lets you pass if the Gutter owes you, and warns you when paying
  would leave you short of the jump. A rumour about the lane captain makes
  her fee cheaper and her more likely to take it; a bar rumour leads to a
  forger, whose codes may be good.
  The panel shows the call and as many of those lines as fit in 24 words
  (`SHOWN_WORDS`, `cardParts` in `sim/comms.ts`); the rest sit one tap behind
  an (i), or the I key.
- **Ambushes** do not wait: the world runs at a fifth of its speed under
  the card, and when the bar runs out the default (fight) is taken.
- The arcade's capital-ship hail is drawn by the same panel.

Everyone launches in the same ship: the Wayward, OB-7731-A, a stolen
Obedience-class ore hauler. Over a run she becomes
something else, depending on what you fit in the bay: a torpedo
boat, a minelayer, a brawler that rams and arcs, a fortress, an interceptor
that dives through fire. Nothing is a class you pick; it
is a ship you build. The run report names what you built.

The Arcade run is a slow burn. The first forty seconds are yours alone, a
thin field of slow rock to learn the ship on; the first hostile is a lone
scout. The sky fills in from there, and the first capital ship is sighted at
3:30, once the build has a shape.

## The loop

Fly, fight and break rock → collect Cyrite → fit modules in the bay
→ harder sky → a capital ship is sighted (stay clear until it jumps, or fight)
→ her salvage: her faction's tech opens in the bay → specialisations,
synergies → the hull goes → the run report → play again.

The world pauses itself at each decision (`World.phase`: `hail`, `comms`,
`dock`, `meet`, `bay`, `over`), and the app or the scripted pilot answers it
(`answerHail`, `answer`, the port's calls, `berthSeen`, `install` and
`closeBay`, `restart`). One decision does not pause, on purpose: the patrol at
the Scrapgate (`sim/standoff.ts`) is answered with the ship, by stopping, flying
on or shooting, and the pilot answers it the same way. The arcade's loop is the same without the journey. Everything else is the existing fixed-step
simulation. In a journey, `over` hands the sortie to the journey
(`World.result`, `endSortie`), and the chart's answer (`plot`) starts the
next one (`World.restart` with a `SortieDef` and the `Carry`).

## Where each system lives

| System | Data | Behaviour |
|---|---|---|
| Upgrades | `content/upgrades.ts` | `sim/build.ts` (stats, figures, the build's name), `sim/stats.ts` (the stat block and caps) |
| The refit bay | `content/web.ts` (the web, costs, ratings), `content/modules.ts` (the yard's modules) | `sim/bay.ts` (what can be fitted, suggestions), `sim/budgets.ts`, `World.openBay` / `install`, `ui/bay.ts` |
| Weapons | the stat block | `sim/weapons.ts` (lasers, torpedoes), `sim/arsenal.ts` (mines, plasma, hull arc) |
| Asteroids | `ROCK_KINDS` in `sim/field.ts` | `Field.topUp` (formations), `World.destroyRock` |
| Cyrite and pickups | `sim/pickups.ts`, `rockYield` in `sim/breakout.ts` | `World.collect` |
| Artwork (pictures made outside the game) | `content/art.ts` (slots, emblems, contacts), `src/art/` (the files) | `ui/art.ts` (the loader), `artOf` in `ui/comms.ts`, `ui/port.ts`, `ui/ending.ts`, `ui/panels.ts`; prompts by `tools/art/` (see [ART-SLOTS.md](ART-SLOTS.md)) |
| Enemies | `ALIEN_TYPES`, `FACTION_TRAITS`, `VARIANTS`, `SQUADS`, `ELITES` in `sim/enemies.ts` | the existing tactical AI, `World.spawn` |
| Pack plays | `PLAYS` in `sim/tactics.ts` (stations via `station`) | `Pack.step`, mode `muster` in `sim/enemies.ts`; see docs/ENEMY-FLIGHT.md |
| Capital ships | `FACTIONS` in `sim/bosses.ts` | `Command` (contacts, hail, phases, telegraphs, faction movement) |
| Calloway's file | `content/calloway.ts` (tricks, numbers, offers, her face) | `sim/calloway.ts` (the file, her read on your route, offers, the last meeting), `sim/hunt.ts` (the hunch), `World` (the offer, the Jump Gate) |
| Her ship, in sight, wherever she is met | `PATIENCE_STOPS` in `sim/patience.ts` (what brings it, what sends it away, its label); the Narrows' in `sim/narrows.ts` | `World.stepPatience` (it lives outside `aliens`, so nothing can target it; at the last gate the boss takes over from where it stands), drawn by `render/enemies.ts`; `tests/patience.test.ts` |
| The last gate: who comes, in which ships, and what they say | `content/friends.ts` (a row each, `SPEAKERS`), the scene's rows in `content/script/threshold.ts` | `sim/gathering.ts` (how they fly, the roll call), `World.lastGateClear`, `render/breakout.ts` (`rollLamps`); `tests/gathering.test.ts`; see [ROAD.md](ROAD.md) "The last gate" |
| The patrol at the Scrapgate: stop, run or shoot | the numbers and lines in `sim/standoff.ts` | `Standoff`, stepped by `World`; its title, line and bar in `ui/hud.ts`; `tests/standoff.test.ts` |
| The cast at a dock, and what they ask her | `content/berths.ts` (`lines`, `ask`, `boat`, `gift`) | `World.berthDue` / `berthSeen`, `ui/berth.ts`; `tests/berths.test.ts`, `tests/boats.test.ts` |
| Named captains | `CAPTAINS`, `PERSONALITIES` in `content/captains.ts`; who names whom in `content/factions.ts` | `sim/captains.ts` (how they come, the card, memory), `sim/notice.ts` (when, the roster), `World` (the meeting), `ui/face.ts` |
| The Warden's Road (`?road`) | `content/road.ts` (the stops), `content/script/` (a stop's lines), `content/story.ts`, `content/wall.ts` | `sim/script.ts` (the runner), `sim/ghost.ts`, `sim/breakout.ts` (the Narrows mast), `sim/stage.ts` (job threads), `ui/chart.ts` (the Course screen); see [ROAD.md](ROAD.md) |
| Survival modes | `content/survival.ts`: one row a mode (Drifter, Prospector, Raider) | `World.survival`, read by `sim/director.ts` (the sky), the pursuit and heat, `cutClean` / `destroyRock` (rock), `World.salvage` / `wreck` (wrecks), `pickEncounter` (events, the Raider's skirmish), `buildStats` (the hull), `sim/journey.ts` and `sim/chart.ts` (the voyage) |
| Difficulty | `sim/director.ts` | the sky's multipliers, now the `sky` group of a survival mode |
| Encounters (arcade) | `PACING`, `APPROACHES` in `sim/pacing.ts`; `groupSize`, `lull`, `enemyInterval`, `enemyCap` in `sim/director.ts` | `World.spawn` / `arrive` / `sendHostile`, the approach modes in `moveAlien` |
| Self-repair (arcade) | `SELF_REPAIR` in `sim/repair.ts`; `repair*` in `Stats` | `stepMend` from `World.tick`, the hull row and mode card in `ui/hud.ts` |
| Sector events | `ENCOUNTERS` in `sim/encounters.ts` | `startEncounter` / `stepEncounter` |
| Comms cards | `CARDS`, `FLAGS` in `content/cards.ts` | `sim/comms.ts` (picking, the read, earned choices, resolving), `World.stepComms` / `answer` / `applyOutcome`, `ui/comms.ts` |
| One voice at a time: messages take turns in one queue, quiet after a card; a limit on how many a system may show, and on how far off a goal of the story may be (20 km) | `FLOOR` in `sim/floor.ts`; `BUDGET` and `GOAL_FAR` in `tests/budget.ts` | `Floor`, `World.speak`; `tests/floor.test.ts`, `tests/budget-*.test.ts` (`tools/tour.ts` flies and counts) |
| The page between two systems: a hub's close, or one of Ada's memories | `content/chapters.ts`, `content/memories.ts` | `World.pagePending` / `pageSeen`, `main.ts` (shown as she jumps out), `ui/close.ts`; `tests/memories.test.ts` |
| Story communications: weights, pacing, calls, radio | `DESK` in `sim/desk.ts`, `CHATTER` in `content/chatter.ts`, `tier` on a card | `Desk`, `weightOf`, `World.stepComms` / `openCall`, `ui/radio.ts`; see [COMMS.md](COMMS.md) |
| Missions: optional jobs (destroy, strike, defend, race, survey, sneak) | `MISSIONS` and `MISSION_CARDS` in `content/missions.ts`, `Goal.kind` in `content/situations.ts` | `Run` in `sim/mission.ts`, played by `Stage` (`sim/stage.ts`), drawn in `render/site.ts`; see [MISSIONS.md](MISSIONS.md) |
| Job postings: the board at a dock, on the road and in the Expanse | `ROAD_POSTINGS`, `EXPANSE_POSTINGS` in `content/postings.ts` | `JobBoard` (`sim/postings.ts`, `World.jobBoard`), `ui/jobboard.ts` and `ui/port.ts`; `tests/postings.test.ts`; see [MISSIONS.md](MISSIONS.md) "Job postings" |
| Traffic in every other system: haulers, port lines, Custody patrols | `trafficPlan`, `KIND_N`, `lay`, `patrolStep` in `sim/traffic.ts` | `Traffic` (`sim/traffic.ts`); target card in `ui/targeting.ts`; see [TRAFFIC.md](TRAFFIC.md) |
| Story scenes: a still-world camera moment at a key beat (Sam's code, a gate arrival, a Sentinel waking, a held gate opening, the endings) | `RenameReveal` (`render/reveal.ts`), `arriveSweep` and `watchSentinel` in `render/sector.ts`, `WitnessShot` (`render/witness.ts`: turned to the mast, low, tilted up, up to 9 s; the same timing turns to the ring when a gate that held her opens, unless the Sentinel shot is playing), `SceneArc` (`render/scenes.ts`), the rig's `REVEAL_*` arc in `render/camera.ts` | Camera only; the ship never moves. Never in a fight; reduced motion keeps the camera behind her. `Sector.storyScene = 'ending'` holds the arc while the Threshold panel is open |
| The first system past Cerro: its places, ambient traffic, guards | `postJump()` in `sim/postjump.ts`, `ROUTES` in `sim/traffic.ts`, the three hulls in `VARIANTS` | `Traffic` (`sim/traffic.ts`), `guideTarget` (`sim/guide.ts`), drawn in `render/breakout.ts` (`buildAudit`) and `render/sky.ts` (`industrial`); see [POSTJUMP.md](POSTJUMP.md) |
| Adrift and total loss: the per-region wreck count, the tow, the restart | `Journey.lost`, `voyage.wrecks` in `content/survival.ts`, `driftTo` in `sim/journey.ts`, `regionLost` in `main.ts`, `ui/adrift.ts`; see [ADRIFT.md](ADRIFT.md) |
| The journey | `content/systems.ts` (system kinds, names, prices) | `sim/journey.ts` (the loop, `sortieDef`, `endSortie`), `sim/chart.ts` (the region, lanes, the Net), `sim/hunt.ts` (Calloway), `sim/forks.ts` (what each lane out asks and offers), `meta/save.ts`, `ui/chart.ts` (the jump chart, [CHART.md](CHART.md)) |
| The trade of a part (in its words; the figures behind Details) | the part's `text` in `content/parts.ts`, the figures in `sim/build.ts`, the loads in `sim/budgets.ts` | `sim/tradeoff.ts` (`tradeoff`: gains, handling, cooldown, ratings passed), shown in `ui/bay.ts` |
| Wanted and Calloway warnings | none (no meter) | `sim/pressure.ts` (`PressureWatch`: events on threshold crossings, debounced, on `World.events`), `Nemesis.was` and `expects` in `sim/calloway.ts`; words in `ui/pressure.ts`; Wanted's callout in `ui/hud.ts`, her line in `ui/radio.ts`, her chip in `ui/chart.ts` and `ui/course.ts` |
| Jump ready / lost | none | `sim/jumpready.ts` (`JumpWatch`), `World.stepBreakout`; the banner, pulses and gate ping in `ui/hud.ts`, `ui/radar.ts` |
| Score and the record | `sim/run.ts`, `sim/tuning.ts` | `World.addScore`, `World.finish` |
| Between runs | `content/unlocks.ts` | `meta/profile.ts` (localStorage), `ui/panels.ts` |
| The review world (`?dev`) | the exhibits, in `review/gallery.ts` | `World.review` / `stepReview`, `review/panel.ts`; see [REVIEW.md](REVIEW.md) |

### Adding things

- **An upgrade**: one entry in `UPGRADES`. Give it a branch, tags (what the
  cards read to lean toward a build), requirements, and an `apply` that
  changes the stat block. If it needs a new number, add it to `Stats` and
  `BASE`, cap it in `capStats` if it can run away, and add a row to
  `FIGURES` so its card shows it. A specialisation is `kind: 'spec'` with a
  `group` and `needs`. Each card taken adds one level, up to `max`.
- **An enemy**: a new faction pairing of an existing archetype is one row
  in `VARIANTS` (renderer and HUD pick it up). A new archetype is a row in
  `ALIEN_TYPES`, its tactic in `moveAlien`, and a model in
  `render/enemies.ts` `build()`.
- **A shot**: bolts, enemy slugs, plasma and torpedoes are all streaks
  (`render/streaks.ts`): one instanced ribbon, one draw call. A new look is a
  style in `STREAK` and a branch in its fragment shader, not a new mesh.
- **Judging a look or its cost**: the enemy bench, `tools/enemies.html` on the
  dev server (`?view=fleet|close|fire`, `?kind=`, `?n=`, `?quality=`,
  `?frames=N` fills `window.__bench` with draws and triangles). Rocks and the
  Krail stream have their own, `tools/rocks.html` (`?view=close|game`, `?r=`;
  `?view=break&kind=rich&src=torpedo&cam=near` plays a hit, split and break
  sequence through the real `Field` and `RockFx`). The sky's far works have
  `tools/farworks.html` (`?work=0|1|2`, `?dist=`, `?scale=`), and the situation
  props and dead hulls `tools/sites.html` (`?prop=wreck|yard|...`, `?hulk=0..4`).
- **What a rock does when hit or broken**: the sim decides (`Field.split`,
  `destroyRock`) and the events carry kind, weapon and centre; the look is
  `render/rockfx.ts` (chips, dust, glints per kind, a torpedo heavier than a
  laser) with the stone pieces in `render/rocks.ts` (`fracture`). A hit moves
  the rock for real: `Field.impulse` changes its drift and spin for good
  (mass goes with radius squared), with no spring or snap-back in the
  renderer. A new rock kind answers in one `switch` there.
- **An elite modifier**: one row in `ELITES`, plus the colour of its halo
  in `render/enemies.ts`.
- **A capital ship**: one row in `FACTIONS` (cycles per phase, station,
  wing). A new attack is a telegraph in `Command.telegraph` and an effect
  in `Command.open`.
- **A named captain**: one entry in `CAPTAINS` (a name, rank, ship, the
  faction whose capital ship they fly, a personality, a face, and every
  line: the hail, the ambush, the bargain, turning away, and coming back
  after each kind of meeting), and its id in that faction's `captains` in
  `content/factions.ts`. The tests check every line is there.
- **A trick Calloway learns**: `learn: '<trick>'` on the choice's odds,
  the `card:choice` in `TRICKS` in `content/calloway.ts`, and a `wise`
  line on the card if she should say so.
- **An offer of Calloway's**: one entry in `OFFERS` in
  `content/calloway.ts`, and a rule for when she makes it in `offerFor`.
- **An approach** (how an arcade hull closes in): a row in `APPROACHES`
  (`sim/pacing.ts`: when it opens, its weight by role, its bearings, how it
  fades late) and its goal in the `approach` case of `moveAlien`, or a mode
  of its own beside `patrol` and `watch`. Keep it from firing until it
  commits.
- **A sector event**: a row in `ENCOUNTERS` and a case in `startEncounter`,
  `stepEncounter` and `finish`.
- **A comms card**: one entry in `CARDS`. Give it a kind, a caller, a
  `when` (and `trigger: 'follow'` if only another card leads to it), text
  and conditional lines, `ships` for the read, `truths` if something is
  hidden, and choices with a tone, a hint, `needs` and `cost`, `loseIf` or
  `odds`, and `win` (and `lose`) outcomes. A flag a choice needs gets words
  in `FLAGS`. The tests check every reference, and `tests/reading.test.ts`
  holds each part to a word cap (text 24, hint 15, label 6, win and lose
  12); a few older lines sit over it with their own ceiling, listed there.
- **A consequence of a story flag**: a row in `CONSEQUENCES`
  (`content/consequences.ts`): the flag, the chips the choice shows (what it
  brings, then what it costs, a minus sign for the cost), and what changes
  in play: plate prices by holder, heat near a fleet, the pursuit from
  ahead, days Calloway is held up, and the log lines where it bites. The
  rules are in `sim/consequences.ts`; `sortieDef` and `endSortie` read them.
  A cost makes things dearer or harder, and never shuts a way.
- **A kind of system**: a row in `SYSTEMS` (`content/systems.ts`) and its
  place in `COL_KINDS` (`sim/chart.ts`); a word and a colour in
  `ui/chart.ts` and `ui/hud.ts`. Cards can ask for it with `kind`. Its
  `pace` row gives the pursuit room to breathe: seconds before the first
  pursuer, and the quiet after an answered card or a beaten pursuer. A
  quiet system (a breather) has no pursuit at all, whatever its pace.
- **An unlock**: a row in `UNLOCKS` that grants upgrade, event, modifier or
  cosmetic ids; mark the granted content `locked: true`.

## Story places (2026-11-21)

A story beat happens somewhere she can see (the "story in places" plan), and since 23 November 2026 **the story comes to her**: she
never stops, turns back or goes out of her way (owner: "fly to this ship, then that ship, wait, pick up the paper"). A place is a row
in `content/script/places.ts`: its stop, a name, a look (`render/places.ts`) and one act. A **hold** with a skiff or ferry look is a
hull that comes to her (`meets`): it flies out from ahead, pulls alongside off her port side and keeps pace (`stepMeet`); the ring
fills at any speed. Done, it stays alongside as `World.escort` while it hands anything across, then peels away (`stepLeave`). A
**pickup** that is not on a trail is handed across (`handed`): it flies from the hull to her. A **pass** is a fixed place (wreck,
buoy, light, set piece) on her line to the gate, about a third of the way and close enough to the line that flying at the gate
passes through its ring (`placeAt`, `ON_LINE`); one that comes up after she is past its spot stands ahead of her instead. Yard
Nine's work orders are a trail, taken as she flies near (`TRAIL_R`), laid out toward the place the story goes to next (`trailAt`). `sim/places.ts` has the rules; the world shows one
place at a time (`World.storyPlace`): on the scope, as an edge pointer, as the guide's course and as the HUD objective (its verb, the
range, then the seconds left as the ring fills). `show` and `after` hold a place back until a flag or a line that points to it;
`skip` retires it when the beat came another way.

A script row waits on a place with `{ on: 'place', place: id }`. A main beat that does holds the Jump Gate for as long as it takes, and
the gate names the place ("Jump Gate shut · Ilse's skiff first"; told as a notice only once she makes for the gate). Rock is kept
clear of a fixed place. A place whose beat has already played (a reload at the stop, or a beat the gate let go) is not shown again
(`Script.placeSpent`). To add one: a row in `STORY_PLACES`, a script row on it, German twins for its name, verb and lines.

On the road past the Narrows, each meeting that happens in person waits at its place: Ma Saffi's ship (the Long Walk), the Aster's
wreck (Kessler's Wreck), Kesh's runabout (Kiln, once Val has been met), Tarik's lamp, the Quiet Ferry (twice), Ben Anand's tender
(Yard Nine), Old Mirren's boat, the Palecairn hulk, and Oren's light at each of Thin Gap, Dimrim and Lone Step, one question at each.
Calls from afar stay calls: Draper, the Voice, the Thren, Val's betrayal, Noor, Brook from the transport, Thane's hearing, and the
stops whose meeting is the port itself (Kessel Hold, the Exchange, Duarte Harbour, the Last Toll).

## The Severance, where she can see it (2026-11-21)

The world tells its history without a card (`sim/scars.ts`, `render/scars.ts`; plan "A living world"). Every road system shows a
**dead gate**: a second Jump Gate under the flight plane, dark, three plates blown out, a breaker hulk clamped across its throat.
The first one she passes is named once in the journey ("Dead gate · shut on Severance night", flag `dead_gate_seen`). A Kellern-held
system has its **work lane**: six Bonded haulers queued by the live gate. By every live gate hangs a **billboard** with the
leg's Continuance slogan (`SLOGANS`); past the Narrows, once `relay_broadcast` is set, the Scatter has struck it out and written
its own line across it in ochre (`OVERS`). None of it is saved or solid.

### The gate signs (2026-11-28)

Beside each live gate stand three displays that cycle through a library of lines (`content/gatesigns.ts`: official, defaced
`[old|new]`, resistance, Krail, civilian, Warden, rare). `sim/signs.ts` picks (`pickSign`: a rare line 4% of changes, else a category
by weight, then a line; never the same twice); `render/signs.ts` draws each panel once per change and fades it (8 to 12 s hold).
The mix moves from the Continuance's voice to the truth as `wardenRelays` grow (`MIX_EARLY` to `MIX_LATE` over `MIX_SPAN`); the
panel (big board, altered display, old transmission), the holder and a lean per gate bend it. A line's own terms: `needs` a flag
(`clue_reserves`, the 94%), `relays` woken (ripening a relay later or sooner per gate), `legs`, `gate: dark|lit` (sealed Warden
lines show only while that gate's relay sleeps). To add a line, add a row and its German twin (`i18n/de/signs.ts`). Bench:
`tools/signs.html`. Nothing is saved.

A meeting's ring (a hull alongside) is a damping field like the gate's: nobody fires inside it, and hostiles circle outside
("A civilian beacon holds every gun cold"), so a hunted pilot can still talk.

## The refit bay

Both modes build the ship in the **refit bay** (`content/web.ts`, `sim/bay.ts`,
`ui/bay.ts`). The ship leaves with lasers, a shield charge and the torpedo
bay. Cyrite is the stock to spend there.

**When it opens.** The ship has an alert in three steps (`World.alert`):
clear (nothing hostile about; the HUD shows nothing), yellow alert (you are
being observed: a hull within 85 units, a watcher looking you over, a
capital ship on its way, none of them attacking) and red alert (you are
being directly targeted, `World.inDanger`: a committed hostile within 60
units, fire close by, a capital ship engaged). The bay opens in flight only
when clear (at a port the Refit bay card opens it, and closing it goes back to the dock), by B, a pad's Back, the upgrades badge or the pause card's
button, and the world waits on it.

- **Story.** Upgrades are fitted only docked at a port's work bay (every
  install needs one, `yardWork`; `World.bayClosed()` says 'away' in flight).
  Most systems have a bay; see [ECONOMY.md](ECONOMY.md).
- **Arcade.** The player need not open it: it opens by itself whenever a
  refit is paid for and it is safe (`World.bayDue`): between encounters
  (`Pace` quiet), the alert clear for two seconds (`BAY_QUIET`), no capital
  ship about (any `Command` state but idle), the price aboard (`ARCADE_PRICE`
  30) and something to fit. Never between the arrivals of one encounter. It
  deals three cards for one refit; after a pick it asks **Fit another (N
  more)** or **Return to flight** (`World.canFitAnother`, `World.redeal`).
  Left with Cyrite unspent, it opens by itself again one price further on
  (`bayFloor`). Only the Arcade's suggestions show: the Story's tabs are hidden.

On yellow or red alert it stays shut and the log says why in one line ("Bay
locked · yellow alert"). The badge is dim with nothing to fit, amber with a
count of the suggestions you can pay for, yellow or red when locked.

**Suggested first.** The bay opens on three suggestions (`quickPicks`):
parts that suit the build (by its tags), the Reactor when the load nears its
rating, cheaper favoured, from different tabs. Each is a card with one line,
the number that matters and the price on its button: one tap, or 1 2 3. A
player who never opens the bay still gets a coherent ship; one who wants to
plan opens a tab.

**Six systems, Marks and mods** (`content/parts.ts`, since 25 December 2026,
save v31). Guns, Ordnance, Drive, Defence, Hull and Rig each have one Mark
ladder (levels 1 to 5, and on past 5 in the Story) and two slots: slot A opens at
level 2, slot B at level 4, three or four mods to a slot (the Arcade adds repair
drones in Hull and quiet running in Rig), one mod a slot. At level 5
a mod gets its follow-up, and two systems at level 3 switch a pairing on by
themselves (`PAIRINGS`, applied in `computeStats` by `applyEarned`). A Mark and
a mod are built from the old part rows (`content/legacy-parts.ts`), so their
rules still live in `sim/`. Five mods are new with the rework and carry their
own row (`own` in `MODS`): Last ditch (Guns B), Blowout panels (Hull A),
Salvage frame (Hull B), Scrambler (Rig A) and Decoy drone (Rig B); their
numbers are `LAST_DITCH`, `BLOWOUT`, `KILL_MEND`, `JAM` and `DECOY` in
`sim/tuning.ts`, their rules in `World` (`tests/mods.test.ts`). A new mod
needs a figure row in `sim/build.ts` so its card shows what it does. Every mod also has a part on the
hull (`render/fitted.ts` `FITTED`, one place per slot, so two mods never
meet), and the first time it works in flight one Signal names it, once a
journey (`FIRST_USE` in `content/parts.ts`, the `mod_used:<id>` flag). Some parts
come from the world: a berth with a `gift` (`content/berths.ts`) fits one
Mark step free when it plays, said on a Signal (Oduya the Ore rig, Kessler
the Laser battery, Ossie the Main drive, Anand the Hull plating). Signals is the Story's seventh tab: the yard's
quiet kit and the people you know. Salvaged tech is never sold: a capital kill
fits it (`World`, on the salvage). The bay's web (`content/web.ts`) is a tab
per system, three columns: the Mark, slot A, slot B.

**Choices that matter** (`sim/choices.ts`, 26 December 2026; the owner wanted
choices to feel important, in the bay's first look). A slot is a fork: one mod
of three or four, the others closed for the journey. Over each mod column the
web says "Opens at level 2", "Level 2 · choose one" (teal, the mods breathe) or
"Level 2 · chosen"; a closed mod goes dark and struck through. "Choose one" lays
the fork out as cards, side by side: what each does, what it grows into at
level 5 (`GROWS` in `content/parts.ts`), the name the ship would go by (`becomes`,
from `identity` in `sim/build.ts`: "Swarm torpedo boat"). In the
Story a choice asks once more ("Confirm · closes the other 2", in dull gold);
a suggested mod's card says Compare all 3 and opens the fork. A Mark shows its
road (levels 1 to 5, the choices, pairing and growth named) and what the next one
leads to, and its suggestion says so when the next Mark opens a choice. The
profile on the left is the identity name and the mods chosen. The Arcade keeps
its quick pick, with a line saying what a mod closes.

**The words do the work** (owner, 26 December 2026). The player sees levels
("Laser battery", pips, "Level 3"), never Mk or numerals, and a card shows no
row of figures. A Mark's `text` is a function of the level being bought, so its
two lines say what that level adds ("Bigger blasts, quicker reloads and room
for one more torpedo"); a mod's says what it gives and, where it has one, what
it costs ("Huge blasts, but the rack holds one fewer and reloads slower"). The
one caution on a card is "Past the Load rating" (`overBudget` in
`sim/tradeoff.ts`). The figures, from and to, wait behind the inspector's
Details. A new Mark or mod writes its cost into its words.

**Ways: how each level is taken** (`WAYS` in `content/parts.ts`, 26 December
2026; the owner wanted more choice and a ship that feels built by hand). Every
level of a Mark is fitted one of two or three ways: Harder hits, Faster fire or
Longer reach for the lasers; Bigger blasts, Fuller rack or Sharper seekers for
torpedoes; More thrust, Tighter turns or Quicker rolls; Deeper or Quicker
shield; Extra plate, Bulkheads or Ram plating; Longer tractor, Richer pickups
or Finer drills. A way is a level of its Mark (`bump`): the Mark's level still
opens the slots, pairings and follow-ups, and sets the price and the Load. A
way is stored as its own count in `levels`; `freeLevels` are the Mark's levels
taken no way (an old save, a berth's gift), which keep the Mark's all-round
step, so no save changes. A way gives `max` steps in full, then fades like a
Mark past level 5 (`applyLevel`); one with a `key` figure (a rack, a charge, a
plate) is full once the caps stop that figure (`blockOf`). In the Story a
Mark's button says "Choose how" and lays its ways out as cards, like a fork,
but nothing closes; the inspector shows the ways taken so far. The Arcade deals
a way on the card in place of its Mark (`wayCard` in `sim/bay.ts`), turned by
the deal. The pilot spreads its levels (`wayFor`). Each way wears the glyph of
the old card it stands for (`ICON_ALIAS` in `ui/icons.ts`).

**Prices** (`STORY_PRICE`): a Mark by its level (30, 45, 65, 95, 135, then
1.4 times the one before), a slot A mod 70, a slot B mod 120, the Reactor 25
climbing 15% a level, the yard kit by column; every level already on the ship
adds 4% to every price. The opening's torpedo bay is 20. The Arcade charges one
price for everything (`ARCADE_PRICE`).

**One Load.** Every part draws on one Load (a Mark 1 a level, a mod 2), rated
24, against a stock draw of 7; the Reactor adds 5 a level. The player never
reads the number in flight; the bay shows what it does (`felt` in
`sim/build.ts`, `FEEL` in `sim/budgets.ts`): past three quarters of the rating
the ship is nudged a little slower off the mark, at the top, to turn and to
fire; past the rating the warning light (Overloaded) comes on in the bay, the
HUD line, the port and the chart, and the cost climbs faster, never below the
floors. Nothing comes out once fitted. The flight hull keeps acceleration and
top speed apart (`flightHull`). Weapon "heat" here is the guns' cooldown; the
HUD's Wanted bar is the alert and nothing to do with it.

**Endless ladders (the Story mode).** The Marks and the Reactor go on past
their written top (`endless`, `limitOf`): a level past the top gives half of a
written level, each one a tenth less than the one before (`overhaul`,
`applyLevel`), until the ship's own limits (`CAPS` in `sim/stats.ts`) leave a
further level nothing to change; then it reads "At its limit" (`gains`). The
Arcade's Marks stop at V; its Reactor has no top, and once the load runs a
quarter past its rating (`SAG` in `sim/bay.ts`) the Arcade's ship card offers
it at every opening, so a long run can always buy back its speed. The HUD's
"[B] Open bay" lights once a part can be fitted.

**The yard marks (the Story mode).** The Signals and Contacts modules
(`content/modules.ts`) are nodes of the same web, marked `story`. The Guns and
Rig modules retired with the Marks; cards and endings that ask for one are met
by the Mark that stands in for it (`RETIRED` in `sim/modules.ts`), and the
racks' hold and the shop's cheaper patch come with the Ore rig and Hull plating
level 3. The marks fitted in each system still name the ship and open endings.

**The ship's console** (`ui/ops.ts`, `ui/briefing.ts`). The bay and the
pause card show the HUD's alert as one word (`◆ Clear`, `◆ Yellow alert`,
`◆ Red alert`, and `◆ Critical` at one plate; the pause card shows only the
two alerts), the pause card wraps the
briefing in a rule, a line of the ship's voice and a line of readings. In the
bay the tabs carry marks (amber fitted, red over a rating through something
fitted there), Install names its price, the figures read as large
before → after blocks, and a fit lights the module and bumps the figures it
moved. The ship behind it is the protagonist: with the bay open the camera
comes in and the tab lights its part of the ship in amber (`ShipView.light`,
marks per tab in `render/ships.ts`); the pause card wakes a little of each
and the lights ease out on resume. Ratings read from 80% (a tick, then
`▲ Warning`, `▲ Over limit`, power `▲ Full`), and an install counts the
Cyrite down and runs a line from the module to the ship's lit part
(`BayPanel.installFx`). The ship's computer picks (`sim/advice.ts`: the
firmest three get a ◆ and a reason) and the build's profile (`sim/profile.ts`)
sit in the bay; the Story's cards carry the reason too. The ship speaks one line (`content/voice.ts`, picked in `sim/voice.ts`)
under the bay's title and on the pause card. The web's links are
conduits with forks and joins drawn as junctions (`BayPanel.web`).

**Used, not dirty.** History in small doses on top of the console. The bay
shows no origin stamps or registry line since 25 December 2026 (they were
noise; `ORIGIN` and `papersOf` stay in `content/papers.ts` and `sim/papers.ts`,
and nothing on screen reads them now). Each tab carries one mark for its
state (`sim/papers.ts` `tabMark`: ▲ overloaded, ! damaged, ◐ upgrade ready, ●
stable, — offline). A fit makes the changed ratings tick from their old figure
(`ui/tick.ts`), and the ship answers in its voice line. Pop-up kickers speak as
the ship (`Ship system`, `Warning`, `Continuance signal`).

The pause card (`#pause`, styled as `.pause-card.term`) is a terminal readout:
mono for the machine's words (id line, rules, keys, the foot), Space
Grotesk for what you do and the sentence. Sections
are `.term-s` with a `.th` rule; add a line to Orders, not a new box. No
icons on it. The state word comes from `ui/ops.ts` as everywhere else.


## The upgrades

What the bay's nodes do (`content/upgrades.ts`; their rules in
`sim/build.ts`). Each says what it fits (the branch and its icon), the name,
one sentence, its level as pips, and the numbers it changes, before → after.

Kinds:

- **Upgrade**: a step up a stat ladder (up to five levels).
- **System**: switches a weapon or device on (the torpedo bay, the mine
  layer, the plasma vent, the hull arc, deflector shields).
- **Specialisation**: one per branch per run, once the branch is deep
  enough; it decides what the ship is called.
- **Synergy**: needs both halves fitted.
- **Salvaged tech**: opens only once that faction's capital ship is
  destroyed this run (in the Story mode, this journey).

The branches:

- **Lasers**: damage, rate, bank, reach, pierce. Specialise into a
  **cone** (fans of three, then five or seven), the **heavy lance** (slow,
  piercing, huge) or the **targeting array** (lances that bend onto the
  hull nearest the nose).
- **Torpedoes** (button 2): magazine, yield, tracking. Specialise into a
  **heavy payload** (with cluster warheads), the **swarm** (three
  micro-torpedoes spread across targets; unlockable) or **precision
  guidance** (all-round locks, faster, harder on hulls; with a target
  painter that marks laser hits).
- **Mines** (laid in your wake, only on red alert): yield, racks, proximity seekers.
  Specialise into a **minefield**, **chain reaction** (blasts set off mines
  near them and leave a burning cloud) or **graviton mines** (pull targets
  in; unlockable).
- **Drive plasma** (a burning trail while you thrust): heat, flow.
  Specialise into **ignition** (targets keep burning), the **afterburner
  wake** (the roll dumps a ring of plasma) or the **plasma corona** (plasma
  wreathes the bow and flanks while you thrust).
- **Close quarters**: the **hull arc** (lightning to anything close), arc
  capacitors and reach, and the **ram prow** (a ram that destroys its
  target costs no hull). Specialise into the **arc storm** (each arc jumps
  on to one more hull), the **shock prow** (a ram discharges into the hulls
  near its target) or the **juggernaut** (unlockable).
- **Mobility**: main drive, thrusters, dampers, evasive jets (the roll comes
  round sooner and covers longer). Specialise into
  the **drift drive** (keep speed off the throttle; lances fired while
  drifting hit a third harder), the **evasive pattern** (a longer roll that
  comes round much sooner) or the **afterburner** (a much higher top speed).
- **Defence**: **deflector shields** (a charge that takes one hit, then
  recharges), regenerators, ablative armour (+1 plate), bulkheads (longer
  grace), damage control (one save). Specialise into the **fortress**,
  **reactive armour** (losing a plate or a shield blasts away nearby fire),
  or the **regenerative hull** (unlockable).
- **Utility**: tractor reach, the Cyrite matrix (pickups worth more), the tactical
  computer (every weapon hits harder). Specialise into the **prospector**
  (rock gives Cyrite half as often again), **salvage drones** (more hull
  repairs, longer boosters) or **deep scanners** (boosters twice as
  often, elites carry twice the Cyrite).
- **Reactor** (a bay tab, not an upgrade branch): the reactor core and the
  coolant loops raise the ship's power and cooling. There is no
  overcharge.
- **Synergies** (needing both halves): plasma warheads, laser detonators,
  the capacitor shield, arc warheads, and the ramjet
  (unlockable).

**Salvaged tech**, one per faction: Gutter **disruptors** (every fourth
laser shot a heavy bolt at triple damage), Custody **compressors**
(longer, piercing lances; wider torpedo blasts), the Office **cloak** (a
barrel roll hides you: hulls hold their fire for a moment), the Voice
**adaptive shield** (shields recharge faster; a ship with none gets one) and
Thren **snares** (torpedo and mine blasts slow the hulls they catch).

### Numbers and caps

Every upgrade changes one flat stat block, rebuilt from scratch whenever
the build changes; `capStats` clamps it after every multiplier has run, so
no stack of upgrades escapes a cap. The bay shows the figures a level
changes, computed by diffing the block before and after. A run touches a few
ship-wide numbers too: all weapon damage (the tactical computer, capped at +60%),
Cyrite from rock, repair drops, booster time, booster rate and elite
loot.

## Defence, damage and repair

The hull is plates: three to start, five at most. A hit takes a plate and
gives a moment of grace; a deflector charge takes the hit instead (with a
shorter grace, so one charge never eats a volley). Repairs are rare on
purpose: a small chance from a kill, never on a full hull, never more than
one every 35 seconds, one from each capital ship destroyed, and one for
answering a distress signal. Damage control saves the last plate once.

**Self-repair** (the arcade, `sim/repair.ts`): once the ship has gone
`repairDelay` seconds without damage, the next plate fills slowly (one in
`1 / repairRate` seconds), up to `repairMax` plates in one quiet spell. Danger
near (a hostile that has committed to a fight inside `SELF_REPAIR.danger`,
enemy fire close by, a capital ship engaged) holds it where it is; a hit
throws the plate in progress away. It is a reason to break off a fight and
look for quiet, not a substitute for pickups or the shield: at stock, about
one plate per lull. On screen the plate fills in teal and pulses, the mode
card says Self-repair, sparks fly off the plating, and the log says when a
plate is done. Repair drones (defence, three levels) make it start sooner,
work faster and mend a second plate a spell; the regenerative hull works
with hostiles close. The Story mode keeps its own repair: supplies patched into
a plate when you are left alone.

## Her shape

The Wayward is a hard-edged hauler that reads as one body. Her hull is a single
eight-sided loft (`HULL` in `render/wayward.ts`): straight through the hold,
then one long taper to a short blunt prow, with no steps. Armour plates
follow that taper (`facetPlate` in `render/smooth.ts`): each stands off its
face with a crisp chamfered rim, so the paint chips from the rims first. Ribs
mark the bays; the prow is one clean cowl of single plates; the stern bay
carries the ochre stripe. The two drives sit low on the flanks (`TIERS`):
a flared bell ringed in dashed cyan, a ribbed heat collar, then plated tiers
that narrow without a step to an ogive nose, so each swells astern and runs
fine forward. A swept pylon and a split saddle (`mounting`) join each to the
hull. The bridge is a raked deck at the head of the spine with warm visor
slits; the "03" stern is a rounded slab (`roundSlab`) over a radiator grille.
The nose ends a little ahead of the drives, so she reads short and driven in
the flight camera. The wear shader adds her own stains (`HERO_STAINS` in
`render/kit.ts`). Same mesh in both liveries. Bench: `tools/ship.html?view=three`,
`?view=side`, `?view=stern` and `?view=game` (the flight camera's own framing).

## The hull shows what she carries

The Wayward grows on screen. `FITTED` in `render/fitted.ts` is a table of
upgrade id to one small part per level (launch rails and spare rounds for the
torpedo bay, a lens pod per laser emitter, primer plates and bulkhead ribs for
armour, shield nodes, a mine rack, vent, arc spikes, tractor dish, thruster
blocks). `ShipView.setFit(levels, use)` merges only what is fitted into one
group and rebuilds it when a level changes, so a full ship costs a few draw
calls. To add a part, add a row; nothing else changes. Bench:
`tools/ship.html?fit=all` or `?fit=tp_bay,ph_emitters:3`.

Wear builds over a journey. `Carry.scars` sums hits taken (a plate lost is
one, a shield charge a quarter) and time flown (900 s a point); `World.use`
turns it into 0 to 1 (`1 - exp(-scars / 12)`, about half after a dozen
systems). At 0 the hull is as before. As it rises the paint chips back to
steel along the edges, grime and soot spread forward, and four scorch marks
burn in one after another (`setUse` in `render/wayward.ts`). Save v23 starts a
hull from before clean. Bench: `?use=0..1`.

## The kill chain

The **kill chain** is score only:
each hull kill inside a short window adds one; breaking rock keeps it alive.

## The sector

**Rock** comes in kinds and formations, mixed by the director: basalt;
iron (from about 3:00, three times the hull, splits into more iron); rich
(violet veins, a shower of Cyrite); volatile (from about 5:00, goes off
when broken, you included); singles, clusters, and a big rock in its own debris.

**Boosters** are short and loud. Two are a stock that stays aboard until
used, across systems too: **hardened plating** (a find gives 3, each turns one
hit, six at most) and **high-yield torpedoes** (a find gives 8, each launch
uses one, sixteen at most; twice the damage, half as wide again). The other
two run on a clock: **unlimited lasers** (8 s, the bank is not drawn, twice the
rate) and **overdrive** (8 s, lasers hit half as hard again). `STOCKED`,
`POWER_STOCK` and `POWER_STOCK_MAX` in `sim/pickups.ts` say which; the stock
rides in `Carry.stock` (a save without it starts empty). Each booster
is a chip under the ship panel with its name and seconds left and a draining bar, or ×count for a stock
(`#powers` in the HUD, filled in `hud.ts`; one self-contained block). A
rescued crew gives plating, a derelict's warheads give high-yield torpedoes
(unlimited lasers if there is no torpedo bay), an elite's wreck its fire
control, a capital ship's wreck its drive (`CELL` in `sim/pickups.ts`).
Ordinary hulls sometimes carry one too: `BOOST_CHANCE` per kill, never twice
within `BOOST_GAP`, `BOOST_FIRST` into the run (`sim/tuning.ts`). There is no
special rock any more. Pickup and note say what it does in a line
(`POWER_HINT`); a new booster is a row in each table.

**Enemies**: seven archetypes from the original, by behaviour (scouts
strafe past, raptors line up and ram, lancers broadside from cover,
warbirds snipe with plasma that can be shot down, stalkers sit on your tail
and lead, drones grind in and cut with beams, weavers lay webs), plus a
freighter for convoys. **Faction traits** apply to any hull: Gutter crews are
faster and fire more, Custody cutters reach further, Office ships cloak while they
reposition and decloak to attack, the Voice adapt, the Thren leave webs.
**Variants** cross them (the Office Whisper, the Custody Picket, the
Voice probe, the Thren shard cruiser). **Squads** arrive together because
together they are worse (a weaver with two raptors). **Elites** are
familiar hulls with a modifier: armoured, swift, volatile, gunner, cloaked,
regenerative, web-spinner.

**Bulwarks** (`sim/field.ts`, numbers in `sim/tuning.ts`) are the field's
big rocks. They stop fire from both sides, hurt to fly into and give heavy
hulls cover, but guns, blasts and plasma now wear them down: 100 hit
points at the smallest and 170 at the largest, the weight of 25 to 42 large
rocks. A broken one bursts into debris (one or two large rock, four or five
medium, five to seven small) and scores 400, and a new bulwark drifts in
from the fog 25 seconds after.

**The director** (`sim/director.ts`) is the one place difficulty is
decided, as smooth functions of run time. The opening is a slow burn: the
field starts at half its old density with slower rock (and five bulwarks,
not seven), and no hostile shows up for forty seconds. Density, speed and
toughness climb from there; variety opens over five minutes; from two and a
half minutes elites appear, from three squads, and from four the factions
mix, so the build-up starts before the first capital ship rather than with
it. A faction's first capital ship of a run is lighter (`INTRO_HP`), and the
Voice and the Thren, whose beams and webs read hardest, are not dealt until
6:40 and 5:40. Late, the
enemy ceiling levels off while elites, squads and hazardous rock keep
coming, so difficulty comes from combinations, not counts.

**Encounters** (`sim/pacing.ts`, the arcade): hostiles come in groups with
quiet between, not as a steady stream. A group is `groupSize` hulls (one at
first, growing with the clock, and a tenth of a hull more per refit taken),
arriving `enemyInterval` seconds apart (a pair of interceptors or a squad
counts as several). Once every one of them is destroyed, gone, or left
behind past the cull ring, the sector goes quiet for `lull` seconds (about
18 at the start, 9 from eight minutes; Quiet running stretches it). A group that
drags on 45 seconds past its last arrival breaks off. A capital ship's fight
is an encounter too, with a quiet spell after it. The log says when contacts
are inbound and when the sector is quiet again.

No hull arrives in front of the ship: each comes from a bearing at least
`noseClear` off the nose, 120 to 150 units out. How it closes is its
**approach**: *patrol* (flies its own beat across the space ahead, turns on
you only if you come within `notice` units or shoot it, leaves after a
while), *investigate* (holds beyond gun range, facing you, for a few
seconds, then commits, or, if never shot at, sometimes moves on), *circle*
(orbits at that distance, then commits), *flank* (comes round to your beam
or quarter first), *intercept* (heads for where you will be) and *direct*.
None fires before it commits. The opening minute is only patrols and
investigators; the committing approaches open over the next two minutes,
and the lookers thin out as the run goes on. The mode card reads "Being
watched" and "Patrol near", and the log names a hull that has seen you.

## Capital ships

From 3:30, a contact every 50 to 80 seconds. In the Arcade nothing pauses:
the capital ship is **sighted** 190 units off, a teal ring on the plane shows
how far out it sees (85 to 115 by faction, `DETECT_R`), and a small teal
card on top reads the faction, the range and "Leaves in Ns".

- **Stay clear**: it has not noticed you. Keep outside the ring and in about
  48 seconds it jumps out. That pays a quarter of its bounty in score and 8
  Cyrite (`JUMP_SCORE`, `JUMP_KRAIL`), counts as an evasion, and the next
  contact comes sooner (`EVADE_GAP`) with a ring 15% wider and a quicker
  eye (`WARY_R`, `WARY_T`).
- **Get noticed**: inside the ring a bar fills over about 3 seconds (twice as
  fast inside half the range) and fades outside. The alert turns Yellow as it
  fills and Red when it commits. Shooting it wakes it at once.
- **Fight**: regular traffic clears out; the capital ship drops in with
  its wing and fights in three phases (each adds its faction's signature
  attack, calls reinforcements and quickens the cycle). Every attack winds
  up behind a telegraph: lines where a charge or volley will go, rings
  where a nova bursts, circles where shells or webs will land. Destroy it
  for the bounty, Cyrite, a hull repair and a power-up, and her faction's
  tech opens in the bay.
- **Run**: you can still break away once seen, but a ship that has noticed
  you burns its fuse at 0.6 speed while you are beyond 3.5 times its station
  (`CHASE_BURN`), so a chase lasts about two thirds as long again; let the
  fuse run out and it leaves with nothing paid.

Office ships never sit sighted: they decloak and the fight starts. The first
contact of a run is always Gutter or Custody. The Story's hails (the
blockade, captains) are unchanged: a card with Engage or Evade.

Each faction moves its own way: Gutter crews sway across your bow and charge,
Custody cutters hold long range and wheel, Office ships vanish and reappear on your
quarter, the foundry grinds closer, the Thren circle.

### Named captains

On the journey, once a faction has noticed the Wayward enough (its notice at
the captain tier, `sim/notice.ts`), it names someone: one of the capital
ships above, under a captain with a name, a face and a memory. They find you
a minute or so into a system, once they have rested after the last meeting.
Beaten twice, or killed, and they are gone: the faction's next captain takes
up your file.

- **How they come** is their personality: a duelist or a zealot announces
  and fights; a broker would rather be paid; an ambusher comes out of the
  rock (the card slows the world, and doing nothing is a fight); a cautious
  captain may look at a ship that outguns theirs and turn away without a
  word. The card shows their face, and choices to fight, run for it (a
  gamble), pay them off (if they deal) or run out the guns (if they can be
  made to leave).
- **What they remember** changes them: a captain who wrecked you comes back
  bolder and dearer; one whose ship you broke and who got off it comes back
  with a grudge (an ambush, a heavier ship, no deals, a scar on the face);
  one who broke off comes back with a bigger wing; running works less each
  time; the price goes up every time you pay; and nobody turns away twice.
  A captain who goes down with the ship is gone, and someone else comes.

### Calloway's file

Calloway is the nemesis above the captains: she follows the trail
(`sim/hunt.ts`) for the whole journey, and keeps a file on you
(`sim/calloway.ts`, numbers and offers in `content/calloway.ts`). The chart
shows what is in it.

- **Tricks.** Every way you get away from her is counted, won or lost: a
  false heading, "the file is out", the ore pods, going dark, a false
  flight plan, a Drift fleet lying for you, running, fighting. Each one she
  has seen takes 15 points off its odds the next time (a choice's
  `odds.learn`), and her cards say so ("I know what ore pods look like
  now"). Running from her twice brings a bigger wing; every beating her
  ship takes, a heavier ship.
- **Your route.** After three systems she reads your habits: the kind of
  system you keep stopping in (half of them or more), and whether you go
  straight for the Threshold. Where you are predictable she skips the
  third of a day she spends asking questions, so she gains on you there.
- **What you care about.** Your answers to everyone else (help, trade,
  fight) say what matters to you. With what you have told her and who you
  know, that picks her offers: to meet (if you have told her the truth),
  a name in the Gutter for three days (if you have a friend there), a
  truce on Custody and Office kills (a fighter), a full tank for your
  heading (a trader), or a way home with a hearing, not a cell (anyone). One every four
  days at most, each once a journey, a minute into a sortie once you have
  flown two systems and she is two jumps behind or has caught you.
- **Trust.** The truth told her and offers taken, less lies and any word
  broken (kill her people after promising not to, and she says so).
- **The last meeting.** Plot the jump to the Threshold and she is waiting
  at the Jump Gate instead of following. The card is built from the file:
  what she says (never met, the lies she counted, the word you kept or
  broke, the route she read, the ship rebuilt for you), the ship she
  brings, and the ways past: fight, spool under her guns, show her the
  archive (if you ever told her the truth; the odds are her trust), remind
  her how the fights went (if her ship was beaten twice), and the bluff or
  the dark run if you used them on her before, at the odds she has learned.
  How it ended goes in the log and on the end panel. On the road, spooling
  under her guns means waking the gate's Sentinel under them: it is shut
  until then ([ROAD.md](ROAD.md) "The last gate").

## Sector events

When no capital ship is about, roughly once a minute: a mineral-rich field,
a distress signal (hold the beacon circle for a repair), an enemy convoy
(freighters heavy with Cyrite), an ion storm (lightning on the circles), a nebula (sensors down: short radar and locks), and, once unlocked, a derelict hulk (salvage, then an ambush) and
a spatial anomaly (a gravity well that crushes what reaches its core).

## The run report and progression

The report compares the run with your best (survival, refits, kills, chain,
Cyrite, capital ships, events), shows the ship as built,
what did the killing and what did the damage, the score curve against your
best run's, and any unlocks earned. Long-term progression opens options,
never power: locked specialisations, a synergy, two sector events and
engine colours. The survival mode (below) is always open. The logbook on the start screen shows the
hint for every unlock still locked.

## Survival modes

Chosen on the start screen under Start, before a run: Drifter, Prospector
(the default and the baseline) or Raider. A mode is not a difficulty. Each
changes what the game is about, and each is one row in `content/survival.ts`
that the systems read; nothing else asks which mode it is. To rebalance a
mode, change its row. A multiplier of 1 changes nothing and draws no random
numbers, so Prospector is the baseline. Its Arcade sky is set above 1 (about double the
hulls and toughness, 1.4 times the fire, twice the elites, and a quarter off
the Arcade's Cyrite income) to answer the 30-Cyrite bay; see the calibration
in BALANCE-SURVIVAL.md.

- **Drifter.** Calmer skies (fewer hulls, fewer elites, longer gaps between
  pursuers, slower heat), richer rock, cheaper lanes, a bigger start, a
  tougher hull, and four wrecks before you are adrift. Explore and follow the
  story.
- **Prospector.** Mine Cyrite, manage the tank, trade, run or fight.
- **Raider.** Rock is thin and loud (cutting adds more heat), wrecks are rich
  and last longer, and the sector sends a skirmish: two crews fight each
  other, ignore you until you come close or shoot, and leave their wrecks.
  A wreck in the Story holds supplies and Cyrite by the hull that died
  (a fighter little, a cruiser cells, a hauler its hold); Prospector's holds
  supplies only. Find a fight, outlast it, strip what it left, sell
  what you cannot use.

The mode is saved with the profile (the title remembers it) and with the
journey (a journey keeps its mode; the title cannot change it, and says so).
A run's mode is fixed when it starts. Old saves: Easy becomes Drifter, Hard
(and Hostile Skies) becomes Raider, anything else Prospector. Numbers and
their evidence: [BALANCE-SURVIVAL.md](BALANCE-SURVIVAL.md).

## Balance

Balanced with telemetry, not intuition. `npm run pilot` flies the scripted
pilot (`tools/pilot.ts`) through 120 seeded runs (12 per build strategy) and
writes [BALANCE.md](BALANCE.md): survival and refits per strategy, plates
lost against plates gained per minute, every source of damage (down to the
variant or the capital ship's attack), capital-ship fights, pacing and the
builds made. The pilot plays through the same API as the app: it reacts to
new fire a person's 0.2s late and keeps its goal safe with a 1.2s
look-ahead. Twelve runs a strategy leave about a minute of noise on the
long builds; settle a close call with more (`PILOT_RUNS=48`).

The pilot is a steady player, not a strong one; expect people to last
longer. Run the pilots before changing a number, and update the matching
`docs/BALANCE*.md`.

## Forgiving flight (2026-11-02)

Desktop is the main target. Keys are on or off, so `input/keyboard.ts` eases
the turn: a tap trims at half rate and a hold winds up to full over 0.35 s.
Pad sticks use a 1.5 curve after the deadzone. Single lasers bend 70% of the
way onto a hull within ~7 degrees of the nose (`assist` in `sim/weapons.ts`,
`BOLT_ASSIST_*` in `sim/tuning.ts`). Not felt on a real device.
