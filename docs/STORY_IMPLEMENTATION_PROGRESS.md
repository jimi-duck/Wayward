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
- **E. Middle-road scenes and briefs.** Restored two small scenes, each one existing card: Echo and Sable at Palecairn (gives `echo_trust` / `sable_trust` and makes Sable's Crossing playable, it needs `sable_trust`) and Noor Haddad at Gaunt Watch (only if she worked one Survey job, `thread_survey_1`). These two reverse part of the 29 November side-plot cut and can be pulled again by deleting rows `hc_echo` and `hw_noor`. Briefs corrected for Ninth Fold, Hushlight, Torchwall, Duarte Harbour, Gilt Market and Gaunt Watch so they say what plays. Retired for good, left dormant for the classic chart: Marit and the strike (`crews_stood`, `strike_held`), Val (`vell_*`), Eben and Tam (`eben_warned`, `tam_brother`, `hulls_seen`), Oduya's rigs (`oduya_rigs`), Ines Duarte, Thane's hearing. Their ending lines stay in the data and do not fire on the road.
- **F. Finale copy.** Ending "Needs" lines for Broadcast, Sell and Trade no longer name routes that cannot happen on the road (Office frequencies, a Gutter friend with Val, Draper given time). The ways themselves are unchanged, so no ending got easier. Draper's call at Wane Rest introduces him (Kellern Recovery, the invoices) for players who never took an Account job.
- **Not done / needs a human.** Comprehension of the opening and first relay (Phase 3) is checked from source only: the objective strings are "Reach the relay mast" and "Wake the relay". Calloway's finale and Patience tuning, the endings on a real history, mobile landscape and a fresh-save playthrough (Phase 6) were not played. Whole-road pilot not re-run after these changes.
