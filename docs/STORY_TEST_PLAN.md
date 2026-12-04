# Story baseline test plan

Backlog P0.5 · 2026-12-04 · code at `main` (35013e7).

## Automated baseline

| Check | Result |
|---|---|
| `npm run check` (tsc + vitest) | clean; 130 test files, 1475 tests pass |
| `npm run build` | passes |
| Whole-road pilot (`npm run pilot:overhaul`, six runs) | 3 of 6 reached the Threshold in 71 to 82 min; 3 were wrecked repeatedly. A pilot, not a playtest |
| Audit dump (`AUDIT_OUT=<dir> npx vitest run --config tools/vitest.config.ts tools/story-audit.pilot.ts`) | writes route, flag, card, ending and reachability JSON; read-only |

Re-running `pilot:overhaul` overwrites `docs/BALANCE-OVERHAUL.md`; revert it with `git checkout` if the run is only a check.

## Manual checklist (fresh Story save; each item notes what to look for)

1. **New Story save.** Home menu, Story, new game. Starts in flight, 800 of 1,000 Cyrite shown.
2. **Cerro opening.** Work Bay, raiders, refuse, fight, flee to the gate; breach card says 800 CR; autopilot to the audit dock; dying before the gate restarts the opening.
3. **Ned's yard (Ringhold).** Sam's code card 2 km from the dock; the hull repaints; the archive message arrives about 20 s after; Frontier Supply Depot call.
4. **ADA-1 init.** The wake card, then the first relay: "There was no shortage" lines (`CORE_FIRST`, `CORE_SHIPS`).
5. **First relay.** Hold in the 45 u ring, 36 s, three stages, a wave on stage two; the gate then opens.
6. **Narrows.** Key opens the gate at once; field down; Kind Regard and two pickets; Calloway's card. No countdown.
7. **A mid leg.** One stop with a job (take and refuse), one with a story card. Memory card at each gate (2 to 7).
8. **Late game.** Tollgate card (memory 6), Seam (memory 7), Last Lanes stops (expect empty ones: Last Toll, Thin Gap, Dimrim, Lone Step).
9. **Finale.** Wane Rest, the Threshold scene, memory 8, the six endings (`tests/endings` covers which ways open; play at least two).
10. **Save and load** mid-leg and mid-relay; confirm the objective line and the held gate come back.

Record for each: first time the player is told the goal, any dead air over 60 s, any line that mentions something not yet introduced.

## Existing failures and known gaps (from the audit)

- Dead chains: Draper reveal/recorded/stalled, three Oren outcomes (`STORY_FLAG_AUDIT.md`).
- Four empty stops after Lastlight; seven stops with nothing to play.
- Pilot: three of six runs wrecked repeatedly; the `bf_relay`, `ri_hand_lit` and `ri_note` rows were reported "dropped" only in wrecked runs.
- Not verified: whether Calloway `offer_*` cards deal on the road.
- Not measured: anything on a real device; no human playtest.
