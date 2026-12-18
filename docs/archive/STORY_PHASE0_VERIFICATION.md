# Story repair, Phase 0: current-state verification

2026-12-04 · no code changed · checkout `main` 35013e7 plus the audit docs (PR #700); `origin/main` still at 35013e7, so nothing has moved since the audits. Save `VERSION` 29. Code was read, not played.

Status words: **Confirmed** (read in current source), **Uncertain** (needs a headless run or play), **Changed** (differs from the audit).

## Baseline values (section 2.4 of the brief)

| Claim | Status | Evidence |
|---|---|---|
| Invoice 800 CR; Account takes 250/250/300 | Confirmed | `sim/threads.ts` `ACCOUNT_DEBT`, `DEBT_TAKES` |
| Narrows key opens the gate at once; no reboot wait | Confirmed | `sim/world.ts` `stepNarrows` adds `GATE_OPEN` |
| Jump fluid out of play | Confirmed (audit note) | `World.fuel` 0; not re-traced |
| Relay 45 u, 36 s, 3 stages | Confirmed | `sim/uplink.ts` `UPLINK_R`, `UPLINK_TIME`, `UPLINK_STAGES` |
| Gate hold 90 s, `LIT_HOLD` 10 s; Slow Door hold gone | Confirmed | `sim/world.ts` `GATE_HOLD`, `LIT_HOLD`; `SLOW_DOOR` survives only as a HUD total |
| Save v29 | Confirmed | `sim/journey.ts:97` |

## Dead flag chains (setter, reader, trigger)

| Chain | Status | Evidence | Risk | Suggested disposition (for your decision) |
|---|---|---|---|---|
| `draper_revealed`, `draper_recorded` | Still broken | Set only by card `story_draper` (`content/story.ts:776`). Its only trigger is `needs: 'stalled'` in the classic `BEATS` list (`story.ts:124`); the road does not deal classic beats and no script row has `card: 'story_draper'` | Ending lines (`endings.ts:168,197`) and `calloway.ts:250` never fire | Restore at Davit Dock (its brief already says Draper shows himself) or retire |
| `stalled` | Still broken | Derived only if `draper_revealed` and `thread_account_2` (`sim/evidence.ts:49`); `draper_revealed` never sets. Readers: Trade way and epilogue (`endings.ts:192,212`), card `foreman_again` (`cards.ts:884`) | Trade loses one way; Foreman line dead | Follows the Draper decision |
| `draper_director` | Changed finding: **conflated, and live by accident** | Set by `story_draper` AND by the Wall output of road row `lk_ash_fleet` (`script/legs.ts:372`, `wall: 'draper_director'`; `world.ts:2377` adds the wall id as a flag). That row plays when Ashgrove's hull was shot at the Narrows (`ashgrove_crossed`, `world.ts:3834`). Readers: epilogue "Director Draper signs the pardon… He did say it twice" (`endings.ts:211`) and the finale's `fleet` (`calloway.ts:228`) | A player who shot Ashgrove at the Narrows, and never met Draper, can get "He did say it twice". The flag means two different things | Split it: a separate Ashgrove-fleet flag, and keep `draper_director` for the identity reveal. Needs your go |
| `oren_truth/mercy/freedom` | Still broken | Set only by card in `story.ts:819-821`; no road trigger, nothing on the road asks the questions | Epilogue and ending lines dead; Last Lanes briefs promise it | Restore (Phase 5) or retire |
| `crews_stood`, `strike_held` | Uncertain | `crews_stood` set by a card answer (`story.ts:651`); `strike_held` derived (`evidence.ts:47`) and read by `journey.ts:329` (Breaker lockdown). Audit said unreachable; I did not re-confirm that the card is not dealt on the road | Breaker lockdown always applies if the card is dead | Re-check in Phase 2 with the reachability dump |
| `vell_paid`, `vell_exposed` | Still broken (per audit) | Set by Val card (`story.ts:578-579`), read by chase `shaken` (`journey.ts:314`, `road.ts:239`) | Belt chases never ease | Phase 2 |
| `eben_warned`, `tam_brother`, `hulls_seen` | Still broken (per audit) | Set by card `story.ts:662-663`; read at `script/arrivals.ts:56-58` and `endings.ts:151` | Breaker Sam lines/Wall clue never fire | Phase 2 |
| `oduya_rigs` | Still broken (per audit) | Set by `story.ts:509-510`; read `endings.ts:149` | Epilogue line dead | Phase 2 |
| `story_moot` | **Uncertain** | The card exists (`story.ts:515`) and is dealt by place row `mk_moot` (`script/legs.ts:43`). Two radio rows, `mk_relay_given` and `mk_relay_own` (`legs.ts:47-48`), wait on `flag('story_moot')`. I found **no code that sets `story_moot` as a flag** (only `pact_holdfast`/`oduya_name` are set). Such a row can only come due through `Script.due` linking to the card row (`sim/script.ts:162-165`), which may be before the card is answered | The relay call could play before the answer and pick the wrong branch (`pact_holdfast` not yet set), or not at all | Needs a headless run of Kessel Hold before any fix |

## Memory 6 (Tollgate) trigger

Confirmed different from the others. Row `tg_note` (`script/arrivals.ts:67`) is a `main` row triggered by `flag('field_dropped')`, which the Tollgate field card sets on `sign`, `line`, `bargain`, `shoot` and `run` answers (`story.ts:695-702`). It is not the relay handshake. Not checked: whether the Tollgate has its own relay wake as well (the route audit lists one) and in which order they come.

## Message delivery (Phase 1 leads)

- `sim/floor.ts`: chatter waits at most `stale` 25 s; a notice `signalStale` 12 s; event-tied lines `live` 6 s; lines marked `keep` (story) never time out in the queue. Radio gap 6 s, quiet after a card 15 s, 20 s between cards, a story line waits up to 8 s for a fight. Confirmed.
- Script rows mark themselves seen when played (`sim/script.ts` `play`), pending rows are saved in `carry.pending` (`pending()`). The floor queue itself is not part of that. Uncertain: a `keep` line that was queued, then the game saved and loaded before it was said, may be lost for good.
- Uncertain: which essential rows are `live` (so dropped after 6 s) rather than `keep`.
- Unchanged from the audit: free-timer radio can be dropped by design; the pilot reported `bf_relay`, `ri_hand_lit`, `ri_note` dropped in wrecked runs only.

## Route and saves

`LEGS` unchanged since the audit; chart stops are in the save; migrations v25 to v29 are in `meta/save.ts`. No change to stops is proposed in Phase 0.

## Test baseline

Not re-run in this phase: nothing changed since `npm run check` (1475 tests) and `npm run build` passed at the same code. The audit tool was not re-run.

## Needs your decision before Phase 1

1. Draper: restore at Davit Dock, or retire the chain (affects Trade's `stalled` way and three ending lines).
2. Split `draper_director` into identity and Ashgrove-fleet flags.
3. `story_moot`: OK to run a headless Kessel Hold check first (read-only)?
