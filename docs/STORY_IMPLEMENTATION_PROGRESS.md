# Story implementation progress

| Item | Status |
|---|---|
| P0 Audit and baseline | **Done** 2026-12-04 (`STORY_ROUTE_AUDIT.md`, `STORY_FLAG_AUDIT.md`, `STORY_CONTENT_AUDIT.md`, `IMPLEMENTATION_VS_DESIGN.md`, `STORY_TEST_PLAN.md`) |
| P1 to P10 | Not started; waiting for review of the P0 audit |

No gameplay or narrative was changed in P0. Docs were corrected where they disagreed with the code.

## Repair log (autonomous run, 2026-12-04)

- **A. Draper chain cut.** Draper is Kellern's foreman, one rank, everywhere on the road. Removed: card `story_draper`, the Wall clue `clue_draper`, the `draper_revealed` / `draper_recorded` / `draper_director` readers (endings, finale), and the road derivation of `stalled`. `stalled` survives only for old classic-chart saves. Davit Dock's brief now describes its real scene (the hulk on the cradle).
- **A. `draper_director` split.** Ashgrove's fleet line now sets `ashgrove_fleet`; the finale reads that, so Draper is no longer implied.
- **A. `story_moot` fixed.** Every answer to the Kessel moot card sets `moot_heard`; Oduya's two relay lines wait on it and play (test in `tests/script.test.ts`).
- **Phase 1 (delivery) verdict.** No code change. The floor never drops a story (`keep`) line, a line still queued at a jump is carried in `carry.pending`, and the drive waits up to `LISTEN` / `LISTEN_MAIN` for a talking gate. `tests/script.test.ts` and `tests/floor.test.ts` already cover mid-queue save and reload, jump carry, mid-fight holds and stale flavour. Not verified in play: a wreck then retry at a stop replays only the rows not yet heard, which is the intended rule.
- **C/F. Oren restored.** The Last Toll introduces him on the radio; Thin Gap, Dimrim and Lone Step each ask one of his three questions (the cards already existed). Their flags (`oren_pilot`, `oren_heir`, `oren_owned`, `oren_truth`, `oren_mercy`, `oren_freedom`, `oren_asked`) are set only by the answer, and the epilogue lines now have a setter. Stop briefs corrected (the Voice does not ask at Lone Step).
