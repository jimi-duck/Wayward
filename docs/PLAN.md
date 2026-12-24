# WAYWARD: status

What is built, against the game in [VISION.md](VISION.md). How it plays and
where each system lives: [DESIGN.md](DESIGN.md). The house rules are in
[CLAUDE.md](../CLAUDE.md). Every milestone ships to `main`, plays on a phone,
keeps `npm run check` green and has a pilot report that answers its question.

## Where the game stands

The Story is a journey of about 85 stops in eight regions (roughly seven
hours) from Cerro to the Threshold, with Calloway on the trail, the Net
spreading behind you and four endings (Seal and Sell cut 18 December 2026, docs/CANON.md). It opens on the Breakout story card,
the controls card and a short training run. The Arcade, the endless run the
game grew from, stays as a mode. Three survival modes (Drifter, Prospector,
Raider) change what the game is about. Cyrite is what you find and the money;
a jump burns nothing since 28 November 2026, and the Thren follow the Cyrite aboard
([ECONOMY.md](ECONOMY.md)). The journey save is at version 30 (v30, 18 December 2026: Cyrite left in the old tank goes back to the purse; `VERSION` in `sim/journey.ts`;
`tests/docs.test.ts` keeps this line in step). All game sound
is off.

## Milestones

| Milestone | State |
|---|---|
| M0 The rename | Done |
| M1 The Breakout | Done: playable, tested, pilot-balanced ([BALANCE-BREAKOUT.md](BALANCE-BREAKOUT.md)) |
| M2 The comms card | Done: cards, the read, earned choices, the checkpoint, policy pilot ([COMMS.md](COMMS.md)) |
| M3 The chart and the hunt | Done: seeded regions, lanes, the Net, Calloway on the trail, wrecks that cost rather than end, the journey save, the chart panel, a journey pilot ([BALANCE-JOURNEY.md](BALANCE-JOURNEY.md)) |
| M4 Notice and nemeses | Done: per-faction notice and standing, named captains with a memory, Calloway's file and the last meeting at the Threshold |
| M5 The ship | Done: four systems, their modules, resources and comms choices, the ghost echo, a ship pilot |
| M6 Crew | Dropped: the Wayward is a one-person ship |
| M7 The Scatter | Done: regions out through gates, the factions acting on their own, the Thren as swarms drawn to the Cyrite aboard (on the chart, since 18 December 2026), places |
| M8 The story | Done: three acts, story beats that piece the Severance file together, six endings with epilogues, the Archive ([BALANCE-ENDINGS.md](BALANCE-ENDINGS.md)) |
| R The refit bay | Done: the web as data and rules, the bay on screen, the budgets felt, the work bay in the Story, the console pass |
| WR Warden's Road · the whole road | The main Story game, and since 2026-11-27 the only way into a new Story (the generated chart's `?classic` and `?short` are gone; old saves on it still load): the narrative overhaul ([overhaul/](overhaul/)) as eight legs of fixed stops from Cerro to the Threshold, every stop and gate scripted (Ada's eight notes at eight relays, gate cards, the Tollgate's three proofs), main beats that hold the Jump Gate and are never dropped or replayed, four job threads with their payoffs and the Account's debt (job rework v2, 6 November 2026: thirty jobs, thirteen on the spine, seventeen standalone, a debt of 800 CR since 14 November 2026, save v24; [MISSIONS.md](MISSIONS.md)), Thren and Voice beats in order, six endings with road epilogues and Ada's last note, German for every line ([ROAD.md](ROAD.md)). A road save still in the Reach gets the authored legs on load. Since 22 November 2026 the Reach is five stops (Hollis and Vesta cut; Marlow is Tallyhouse, Branford is Miners' Gap; save v25 moves a save inside the old Reach onto the new one). Every road system has a fixed name, the audit dock's system included (Ringhold, save v26); story places stand 650 to 900 m from the arrival and are built like ships; a jump's title card carries a line of Juno's log. The Marches are six stops (Low Harrow cut, save v27), four Thren breathers fold into the stop before (save v28; 58 systems, was 64), and the road has no chance or port-approach cards. Road gates stand 5.5 to 6.5 km out (save v29, 22 November 2026). Pilots: [BALANCE-ROAD.md](BALANCE-ROAD.md), [BALANCE-OVERHAUL.md](BALANCE-OVERHAUL.md), and since 16 November 2026 a person-like pilot ([BALANCE-PERSON.md](BALANCE-PERSON.md): about 3 h 45 min with reading on 17 November, about 2 h 25 min on 25 November after the cuts and the spaceways relays, against a target of 4 to 5 hours), a chase on every leg, echoes of earlier choices and a Previously line on the menu (16 November 2026). The spaceways plan (24 and 25 November 2026, [ROAD.md](ROAD.md)): she wakes a Warden relay by holding in its ring under fire, at the first system, the Reach, each leg and last the Threshold, each with its own twist; a woken relay lights its lane. Since 29 November 2026 the road is about the gates: the side plots are cut, the echoes with them, and each of Ada's memories goes out down the relays ([ROAD.md](ROAD.md)). Not playtested |
| SD Story direction | Done. Built 14 November 2026 (#499 to #511); most of it cut on 29 November 2026 when the story became about the gates. 24 December 2026: the Charter is back as the gate pass (Chartered cross, the Bonded stay put): Sentinel and convoy lines, broadcasts, endings, [CANON.md](CANON.md) "The Charter". Not playtested |
| SM Survival modes | Done: Drifter, Prospector and Raider, one table in `content/survival.ts` ([BALANCE-SURVIVAL.md](BALANCE-SURVIVAL.md)) |
| AR Arcade opening | Done: first wave at 3 s, wrecks pay 2.5x ([BALANCE-ARCADE.md](BALANCE-ARCADE.md)). Release 1 of the Arcade plan (14 November 2026): every control on the pause card, a roll in the lesson, Arcade words, the bay opens itself whenever a refit is paid for and it is safe, with Fit another, Drifter/Prospector/Raider with bests per difficulty, capital-ship chips in the first runs. Not playtested |
| C Story communications | Done: one comms desk decides when anything is heard ([COMMS.md](COMMS.md), [BALANCE-COMMS.md](BALANCE-COMMS.md)) |
| S Scale-up | Built: the eight regions were the default for new Story journeys (before the road; `?short`, which played the old three, is gone), with breathers, the clocks, chapters at region gates and a longer story. A playtest of the long journey is still to do |
| E The environment | Built, on by default (`?nospace` turns it off): features, expanses and their effects on the ship ([ENVIRONMENT.md](ENVIRONMENT.md), [BALANCE-SPACE.md](BALANCE-SPACE.md)). Pace and polish are left |
| G Situations | Done: the situation layer for the Story ([SITUATIONS.md](SITUATIONS.md), [BALANCE-SITUATIONS.md](BALANCE-SITUATIONS.md)) |
| Dev The review world | Done: `?dev` ([REVIEW.md](REVIEW.md)) |
| V Visual overhaul | Done: one look table (`render/look.ts`), designed hulls with a faction layer, rock, Cyrite, gate and port. A device look is pending |
| Eco The Story economy | Done, first guesses: one purse, jump fluid, supplies, the work bay ([ECONOMY.md](ECONOMY.md)). A device look is pending |
| Up Story upgrades | Built, first guesses: endless ladders, balance parts that never run out, prices that climb with every part, hulls and jobs scaled by depth ([ECONOMY.md](ECONOMY.md), [BALANCE-UPGRADES.md](BALANCE-UPGRADES.md)). A playtest of the climb is still to do |
| Mis Missions | Done: seven goal kinds, 32 jobs, on a timetable so every region has them ([MISSIONS.md](MISSIONS.md)) |
| Onb Onboarding | Done: a short lesson on every new Story journey, once in the Arcade (roll, shoot, refit); the first Story dock teaches supplies and a first upgrade (12 December 2026) ([ONBOARDING.md](ONBOARDING.md)) |
| H The HUD | Done, pending a device look: a quieter, contextual HUD ([HUD.md](HUD.md)) |
| Sig Clearer signals | Built, pending a device look: the whole trade of a part as chips beside Fit (gains, handling, extra jump fluid, ratings passed; on Suggested cards too); two kinds of warning with no new meter, Wanted's callout at its bar and Calloway's lines on the radio plus a "Calloway may expect this" chip on the chart; a "Jump ready" banner, pulse and gate ping, and a quiet note when the fluid falls short again ([DESIGN.md](DESIGN.md)). Not playtested |
| J The jump chart | Done: header, map, a next-jump list of at most three lanes that differ (danger, straight on or longer, days, fluid, one upside and one trade-off) and a map of just here, those lanes and the gate; the rest sits behind Intel ([CHART.md](CHART.md), [BALANCE-FORKS.md](BALANCE-FORKS.md)). A device look is pending |
| Jmp The jump | Built: the drive charges on the way in, and jumping is flying through the gate: the ring blazes, the ship runs down its axis with streaking stars, a low wide camera, a pale teal tube and a light at the end, then the view goes pale teal into the chart ([JUMP.md](JUMP.md)). A device look and frame rate are pending |
| A Artwork slots | Built: nine slots with the current look as fallback; 64 generated pictures are installed and the rest wait on the set ([ART-SLOTS.md](ART-SLOTS.md)) |
| Var Variety | Built, first guesses: a seeded sky composer with column memory, one shared spot for each site, regional rules (claims, watch, lanterns), cover that works ([VARIETY.md](VARIETY.md), [BALANCE-VARIETY.md](BALANCE-VARIETY.md)). A playtest is still to do |
| SR Story rewrite | Built in a draft PR: the Cerro slice (archive wake, Sam, registry card, Krail reveal, the Wall, save v18), client and ally follow-ups in every region, Calloway's tollgate with the signature chain, Echo or Sable, the implant, and new epilogue lines. Oren's three questions and Draper's reveal are in. Calloway's Narrows (a gate beat) and the Threshold finale (Draper's fleet, a turned or hostile Calloway) are in. The opening is rebuilt as Contract 08-441 (see [ONBOARDING.md](ONBOARDING.md)): in flight with 800 of 1,000 Cyrite held, a Work Bay that takes no cargo and finances the launcher (credit 4, 2 left after charges, 800 CR owed on breach (was 80)), two UNKNOWN raiders who pause the world with a pay-or-refuse offer (paying restarts the opening), a missile on refusing that destroys the hold, a chase to a gate 8 km on, then the breach notice, Lane Control's forced recovery (controls locked, autopilot to the audit dock until Sam calls 2 km out), Sam's private offer of the override, the rename, and one archive contradiction; dying before the gate restarts the opening from fresh. The Civic Score is removed from the game (owner, 2026-10-20; save v20 drops it). Names follow the third naming pass (Sam, Governor, Councillor, Marlow). Story pop-ups carry a one-line gist; five ledgers (account, breach, seized, lock, archive). Still to do: a 3D repaint of the hull at the rename, a journey pilot that finishes. Region plans in [STORY_BIBLE.md](archive/STORY_BIBLE.md); brief in [CLAUDE_STORY_REWRITE_BRIEF.md](archive/CLAUDE_STORY_REWRITE_BRIEF.md). Not playtested. Save versions named in this table are the version at the time; the current one is in the opening paragraph |
| PJ Post-jump level | Built in a draft PR: the first system past Cerro is a worked-out industrial system with an audit dock, an optional supply depot on the way to the Jump Gate, three worlds in the sky and nine ships of friendly traffic that answer fire with a fair, local guard. The objective is the audit dock until Sam's code lifts the owner lock (`ship_stolen`), then the Jump Gate. "Lane entrance" is now "Jump Gate" in the player-facing text and docs. The whiteout report could not be reproduced: see [POSTJUMP.md](POSTJUMP.md). Not playtested on a device |
| ADA ADA-1, the ship that remembers | Built (#655 to #660), not playtested: the Wayward's Warden core speaks from Ringhold to the Threshold, gives back Ada's notes and the gate records, asks "What am I to you?" at the Seam and has a line in every road epilogue ([STORY_DIRECTION.md](archive/STORY_DIRECTION.md) "ADA-1") |
| EXP The Expanse | Built, not playtested: after the Threshold's epilogue the ship can fly on into endless wide sectors with three supply hubs each, natural features, raids that come and go (none at a hub) and a gate on to the next sector; a wreck tows her back, never ends it ([EXPANSE.md](EXPANSE.md), [BALANCE-EXPANSE.md](BALANCE-EXPANSE.md)). The pilot's fresh ship cannot hold sector 3 on, so deep-sector balance is a guess for a story-built ship |
| HUB Hub systems | The story since 5 December 2026 (every new Story journey; old saves take them up on load), not playtested: the Reach (Halden's Reach), the Marches (Kessel Hold) and the Salvage Belt (Kessler's Wreck) as hub systems with dark gates, the Board, berths, echoes and chapter closes ([HUBS.md](HUBS.md), [BALANCE-HUBS.md](BALANCE-HUBS.md)). Regions from the Drift Deep on still play their stops; the six-region merge and the region map are next |
| FR Fresh review (18 December 2026) | Plan: claude.ai/artifact/Y2wZXCem9L4XSGUwtmA7jc. Built so far: reports from the owner's own devices and a feedback key (#832, docs/PERF.md); the story canon (#832, [CANON.md](CANON.md): the Varo Cascade, the Severance twenty-five years ago, ADA-1 chose Juno, a one-minute cold open); four endings (#833); old story docs archived in [archive/](archive/README.md) with `tests/canon.test.ts`. Not playtested |
| DUEL Online Duel | Started 19 December 2026 (plan: claude.ai/artifact/NxoZrFvucecjos1HmWf3wX): the same maths on every engine (`core/dmath.ts`, `?fingerprint`); a duel simulation with a six-ship roster, no upgrades, respawns, cells and a bot ([BALANCE-DUEL.md](BALANCE-DUEL.md)); one open online arena for up to eight pilots (enter any time, even alone; full past eight), with rollback netcode, a Cloudflare Durable Object, drop-in, reconnect and practice against bots; a sentinel laser fence; a one-ship-at-a-time picker. Same-screen play dropped by the owner. 20 December: two armies (Custody, the Gutter, the Office), ladders of ships opened by points, a relay to hold, first side to 20, a bigger arena; then battles anyone creates (bots and points to win chosen), a list of open battles and share links; the Thren as a fourth army. 21 December: Gate War, each army defends a jump gate at the end of a long lane; 25 lives a side (a kill takes one, a run through the enemy gate five), pylons that seal the gate, turrets and blades; title entry hidden until the owner is happy ([DUEL.md](DUEL.md)) |

Real-device play is still to do for most of the later milestones: no pilot
can judge feel or frame rate ([PERF.md](PERF.md)).

## Next

- Playtest the long journey (the wording, the pacing) and play the later
  milestones on real devices.
- Fill the remaining artwork slots.
- The environment's last stage: pace and polish.
- The long tail: more cards, captains, factions, places, modules and
  endings. The systems should multiply each other; expand combinations
  before adding combat.
