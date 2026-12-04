# Implementation vs design

Backlog P0.4 · 2026-12-04 · code at `main` (35013e7). Code is the truth; docs were changed to match it, gameplay was not.

## Confirmed in code

| Question | Answer | Source |
|---|---|---|
| Route | Fixed: Cerro, Ringhold, 50 stops and 8 Jump Gates (59 systems), no branching | `content/road.ts` `LEGS`; `STORY_ROUTE_AUDIT.md` |
| Breach invoice | **800 CR** (opening bill and Account debt are tied by a test) | `sim/threads.ts` `ACCOUNT_DEBT`, `sim/contract.ts` |
| Debt payments | Three Account jobs take 250 / 250 / 300; refusing adds nothing | `DEBT_TAKES` |
| Narrows gate | The key opens the gate **at once** (`GATE_OPEN`). Field stays down and the blockade comes. No reboot wait | `sim/world.ts` `stepNarrows` |
| The Patience | Calloway's card 2.5 s after the key; nothing is bargained | `sim/narrows.ts` |
| Jump fluid | Out of play. `World.fuel` is always 0; jump burns none; kept only as an item (cards, trades); hungry relays drink Cyrite | project notes (#663, #666) and `World` |
| Gate holds | Only a relay handshake or a story place holds a gate for good. Other main beats hold `GATE_HOLD` 90 s (HUD countdown from 900 u), then are carried to the next stop. `LIT_HOLD` 10 s. Slow Door: no hold | `sim/world.ts` |
| Relay | Hold in a 45 u ring under fire, charge 36 s in 3 stages; leaving the ring pauses, never drains. Twists in use: buried, guarded, adrift, given, split, jammed, hungry, refused, loud, chorus, threshold | `sim/uplink.ts`, `content/road.ts` |
| Wave size | `WAVE_CROWD` 4 hostile hulls on her, hunters first | `content/waves.ts` |
| Enemy multipliers | There is no separate "Narrows" or "Threshold" multiplier. Hull points are named constants (after #697: Calloway 11, blockade 8, captain 6.5); waves use `waveTier(first, reach, gate)`; the Threshold uses `THRESHOLD_COVER` and Calloway's own guns. Not verified: whether any extra damage scaling hides in the wave tiers | `content/waves.ts`, `sim/calloway.ts` |
| Save | `VERSION` 29. Chart stops are in the save; stop changes needed migrations v25 to v29 (Reach cut, audit dock name, Marches, breathers, gate distance) | `sim/journey.ts`, `meta/save.ts` |
| Civic score | Removed; not present | #328 |

## Docs fixed in this pass

- `ROAD.md`: Narrows no longer says "reboots 90 s"; Patience timing; Slow Door hold removed.
- `JOBS-AND-STORY-BRIEF.md`: breach 800 CR (was 80); Account takes 250/250/300 (was 14 a step).
- `STORY_BIBLE.md`: note that v17 is old and Hollis/Vesta/Oren/Draper-reveal text is cut or unwired.

## Still stale (listed, not changed)

- `ROAD.md`, `STORY_BIBLE.md` bodies under their "cut" banners (Hollis, Vesta, Marlow, Branford, Low Harrow).
- `JOBS-AND-STORY-BRIEF.md` job tables name old stops (Hollis, Breakwater step counts) and 17 standalone jobs (15 are playable: `no_return` and `follow_cyrite` are pinned nowhere).
- `docs/BALANCE-ENDINGS.md` describes the classic chart.
- `WAYWARD-WALKTHROUGH.md` (in `/mnt/project-files/walkthrough/`) still shows Hollis/Vesta, a 90 s reboot, an 80 CR invoice and jump fluid.
- `PLAN.md` WR/SR rows carry history ("80 CR owed on breach (was 80)" reads confusingly) but are labelled with their dates.
- Stop briefs in `content/road.ts` promise scenes that no row plays (see `STORY_CONTENT_AUDIT.md`).

## Obsolete names

"Lane" survives in the names Last Lanes and Lane Warden and in the `lanes.ts` file; player text says Jump Gate. Hollis, Vesta, Marlow and Branford are old names for what are now Northfold, Tallyhouse and Miners' Gap.
