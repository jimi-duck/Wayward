# Story flag audit

Backlog P0.2 · 2026-12-04 · code at `main` (35013e7, save `VERSION` 29) · docs only.

A flag is a plain string in `Journey.carry.flags` (a `Set` on the `World` during a sortie). Cards set them (`Outcome.flag`), script rows set Wall flags
(`Row.wall`), places set `done` flags, jobs leave `job_<id>_<result|answer>`, and the world derives some (`sim/evidence.ts derive()`).
Every claim below is from the code. **"On the road"** means a source a road run can actually reach: a card in a script row, a card of a job or scene pinned
to a stop, a card those follow into, the opening and gate cards the world code deals, and the world's own `flags.add`. Chance cards (the old Cerro and
free-chart cards), port cards and every card whose only reference is the classic chart's `BEATS` table are **not** on the road (`sim/world.ts` ~2463: "on the road a stop has one card at most … no port approach card and no chance card").

## Answers to the six flags the backlog names

| Flag | Set on the road? | Read | Verdict |
|---|---|---|---|
| `draper_revealed` | **No.** Only `story_draper` sets it, and no script row plays that card | Account reply rows (`mt_acc`, `ms_acc`, muted only if set), a Sell line, and it derives `stalled` | Dead: its player action no longer exists |
| `draper_recorded` | **No** (`story_draper/press`) | Trade road line, Calloway's file line | Dead |
| `stalled` | **No.** Set by the Cerro chance card `foreman` (off on the road) or derived from `draper_revealed` + `thread_account_2` | Trade way 0, Trade road line and epilogue, `sim/endings.ts` people list | Dead on the road (Trade still opens another way) |
| `oren_truth` | **No** (`story_oren_why`) | Broadcast epilogue (`OREN_LINES`) | Dead |
| `oren_mercy` | **No** | Trade epilogue | Dead |
| `oren_freedom` | **No** | Unite epilogue | Dead |

Not one of the three Oren cards (`story_oren_who`, `story_oren_cost`, `story_oren_why`) and not `story_toll` (Oren's window) has a script row, a job or a scene.
`story_oren_cost` and `story_oren_why` are named only in their own definitions and in the title and art tables. The four Last Lanes stops' pause-card briefs still describe the questions.

**The player-action question the backlog asks:** the actions that set these flags (a call from Draper that can be pressed, recorded or cut; Oren's three questions)
do not exist on the road any more. Setting the flags to true would make the endings claim things the player never did. The right fix is to restore or replace the scene
(P1.1, P1.2) or retire the readers; it is not to set the flag.

## Important flags

Flag | where set (on the road) | where read | expected effect | problem. Flags written `<…>` are built at run time.

| Flag | Where set (on the road) | Where read | Expected effect | Problem |
|---|---|---|---|---|
| `draper_revealed` | not on the road (card story_draper/press; card story_draper/hand (+1)) | Mutes the Account’s “{debt} outstanding” line (`mt_acc`, `ms_acc`); Sell line “file turns up in Draper’s hands”; with `thread_account_2` derives `stalled`. | Draper is the Offices’ director, shown on a call | **Never set on the road.** Only `story_draper` sets it, and that card is a classic-chart beat with no script row. So the Account line is never muted, the Sell line never shows and `stalled` is never derived. |
| `draper_recorded` | not on the road (card story_draper/press) | Trade road line “Draper is reassigned”; Calloway’s file line “You recorded him”. | The player made Draper say it on record (`story_draper/press`) | **Never set on the road** (same card). Both readers are dead. |
| `draper_director` | script lk_ash_fleet (wall) | Trade epilogue “Director Draper signs the pardon too … He did say it twice”; `sim/calloway.ts:228`. | Draper is the Offices’ director | **Two meanings.** `story_draper` (dead) sets it as “Draper revealed”. `lk_ash_fleet` (Dusk Mark) sets it as a Wall row when Ashgrove flies with Draper’s fleet, which only means the player shot one of Ashgrove’s hulls at the Narrows or lost the Rift checkpoint (`ashgrove_crossed`). The Trade line “he did say it twice” points at the dead recording scene. |
| `stalled` | src/sim/evidence.ts:49 | Trade way 0 (`calloway_told` + `stalled`); Trade road line and epilogue; `sim/endings.ts:141` (people list). | Draper agreed to wait (the old Foreman chance card), or Draper shown plus two Account jobs won | **Unreachable on the road.** The Foreman card (`foreman`) is a Cerro chance card, off on the road; the derived route needs `draper_revealed`. Trade way 0 and three lines are dead; Trade still opens by way 1 (Custody standing) or way 2 (`calloway_turned`). |
| `oren_asked / oren_heir / oren_pilot / oren_owned` | not on the road (card story_oren_why/truth; card story_oren_why/mercy (+2)) / not on the road (card story_oren_who/heir) / not on the road (card story_oren_who/pilot) / not on the road (card story_oren_cost/own) | Nothing reads them (tests/flags-named.test.ts lists them as “side plots the road no longer plays”). | Oren’s three questions were asked / answered | Set only by `story_toll`, `story_oren_who/cost/why`, which no script row plays. Dead data. |
| `oren_truth` | not on the road (card story_oren_why/truth) | Broadcast epilogue line “You said you wanted the truth heard”. | Third answer: “truth” | **Never set on the road.** The reader is a classic-epilogue line (`OREN_LINES`, `endings.ts:77`) that can never show. The brief texts of Last Toll, Thin Gap, Dimrim and Lone Step still promise Oren’s three questions on the pause card. |
| `oren_mercy` | not on the road (card story_oren_why/mercy) | Trade epilogue “The pardon names forty of them”. | Third answer: “mercy” | **Never set on the road.** |
| `oren_freedom` | not on the road (card story_oren_why/freedom) | Unite epilogue “The Scatter votes”. | Third answer: “freedom” | **Never set on the road.** |
| `story_moot` | nothing | `mk_relay_given`, `mk_relay_own` (Oduya’s relay line, both `main`). | Set by nothing: the row reads the card id | **Dead rows (verified by running the stop).** `on: flag story_moot` waits for a flag that is never added: card ids are not flags. After the moot, neither Oduya line plays. The relay itself still works (`pact_holdfast` is set by the card). Not a save problem. |
| `oduya_rigs` | not on the road (card story_oduya_rigs/defend; card story_oduya_rigs/stores) | `ri_oduya` (Rift), `ri_blind` guard, Unite epilogue. | The player defended Kessel’s rigs | **Never set on the road** (`story_oduya_rigs` has no row). The Rift always says “No guidance” unless `wren_trust`. |
| `eben_warned / tam_brother / hulls_seen` | not on the road (card story_tam_brother/warn) / not on the road (card story_tam_brother/look) | `br_sam` (“Eben got your warning”), `br_serial_sig`, Unite epilogue. | The player warned Sam’s brother Eben; the scarred hulls were seen | **Never set on the road** (`story_tam_brother`, Keelberth, is not played). `br_sam_b` always plays: “Eben’s fine. I think.” Eben is mentioned in the Keelberth brief and at the Breaker with no introduction. |
| `crews_stood / strike_held` | not on the road (card story_crew/stand; card story_crew/bargain) / src/sim/evidence.ts:47 | `strike_held` is derived from `crews_stood` + `thread_crews_3`; it skips the Breaker’s “Yard lockdown” notice and `breaker_lockdown` card (`gateCheck`). | The yard crews struck with the player (`story_crew`) | **`strike_held` can never be set on the road.** The lockdown card and its red notice always fire at the Breaker. Torchwall’s brief promises Marit Voss and a strike; the stop plays only the Kill-zone job. |
| `vell_paid / vell_exposed` | not on the road (card story_vell_betray/pay) / not on the road (card story_vell_betray/jam) | `chaseShaken` shakes the Belt chase and removes the Scrapgate pickets. | Val paid off / exposed | **Never set on the road** (Val’s cards not played). The Kiln and Tarik’s Lamps chases and the Scrapgate pickets can never be shaken. |
| `broker` | not on the road (card story_broker/take) | Sell way 2 and Sell epilogue lines. | Took Val’s advance | Never set on the road. Sell opens by its other ways. |
| `gutter_friend` | not on the road (card hungry_crew/give; card hungry_crew/shop (+2)) | Sell way 2; chance-card lines. | Gutter standing 2 via a Calloway offer (`offer_name`) | Only reachable via Calloway’s `offer_name` (nemesis offers). Unverified on the road. |
| `freqs` | not on the road (card office_watch/buy) | Broadcast ways 2 and 3. | Bought Office frequencies (`office_watch`, a chance card) | Chance cards are off on the road: these two ways are dead. Broadcast still opens by marks, module, 4 fragments, `voice_read` or `copy_warden`. |
| `ines_berth / ines_copy / ines_refused` | not on the road (card story_harbour/berth) / not on the road (card story_ines_offer/sell) / not on the road (card story_ines_offer/refuse) | Epilogue line; `story_ines_offer` `needs`. | Ines Duarte’s berth, copy sold, refusal | Never set on the road. Ines appears in the Duarte Harbour brief and the Sell epilogue only. |
| `kesh_trust / vell_betrayed / owes_runner` | not on the road (card story_kesh/pay; card story_kesh/trust) / not on the road (card story_vell_betray/no) / not on the road (card fuel_runner/favour; card runner_favour/parts win (clears) (+1)) | Sell epilogue lines. | Side plots (Kesh, Val’s betrayal, Tallow’s favour) | Never set on the road. |
| `noor_met / noor_truth` | not on the road (card story_aide/tell; card story_aide/lie (+1)) / not on the road (card story_aide/tell) | `sim/calloway.ts:248` (a line in Calloway’s file). | Noor Haddad’s ask at Gaunt Watch | Never set on the road (`story_aide` has no row). The Survey’s “ring_centre” job is the only Noor content. |
| `echo_trust / sable_trust` | not on the road (card story_echo_sable/echo) / not on the road (card story_echo_sable/sable) | Seal epilogue. | Echo asked to be freed / Sable trusted | Never set on the road (`story_echo_sable`). `sable_home` is set (job `sables_crossing`). |
| `tarik_charts` | not on the road (card story_charts/food; card story_charts/share) | Nothing reads it. | Tarik’s charts taken | Dead; the `tarik_bend` job stands alone. |
| `passengers / pod` | not on the road (card stowaways/take) / not on the road (card pod/take) | Unite, Trade, Vanish epilogue lines; `sim/endings.ts:145`. | Stowaways / escape pod (Cerro chance cards) | Chance cards are off on the road: these lines are dead. |
| `calloway_told` | card story_tollgate/bargain | Trade way 0, Broadcast ways, `calloway_here` odds, epilogue. | She was told something true (four cards) | Set by `calloway`, `calloway_word` (chance cards, off), `offer_home` (Calloway’s offer) and `story_tollgate/bargain`. On the road only the last two can fire. |
| `calloway_turned` | card story_tollgate/sign | Trade way 2 and epilogue. | The Tollgate: showed the signature (`story_tollgate/sign`) | Live. Needs the three proofs (`sig_paid`, `sig_built`, `sig_room`). |
| `lane_keys` | card story_voice/keys; card seam_voice/give | Seal way 4, Seal epilogue. | The Voice has her key: `story_voice/keys` (Ninehaven) or `seam_voice/give` (Seam) | Live and **cheap**: one answer at a stop the player cannot miss opens Seal. This is the “Seal too easy” finding. |
| `voice_read / copy_warden / frag_keys` | card story_voice/read / card story_order/take / card story_voice/keys; card story_voice/read | Broadcast ways 5 and 6 (+Signals 1), epilogue lines. | Read the Voice’s file; took Ilse’s paper copy | Live; each opens Broadcast with one answer. |
| `implant_kept / implant_rewritten / implant_burned` | card story_implant/keep / card story_implant/rewrite / card story_implant/burn | `th_core_all`, `th_core_own`, `ll_core_chorus` guard, five endings’ `core` lines. | ADA-1’s fate (`story_implant`, Seam) | Live, set once at the Seam. `implant_burned` silences ADA-1’s later lines (`RESTING`). Not previously introduced as a relationship: see STORY_CONTENT_AUDIT. |
| `relay_<script>, relays_<n>` | built at runtime | Many rows; `lw_sam` needs `relays_4`. | Relay woken; count of road gates lit | Live, derived (sim/evidence.ts). `relay_narrows` is set by a script row at 200 u, `relay_broadcast` by `nr_answer`. |
| `job_<id>_<result|answer>` | built at runtime | Reply rows in the next stop’s script; thread counts; Threshold allies. | Every road job | Live, built at runtime in `sim/stage.ts thread()`. Static tools cannot see them; this audit rebuilds them from the job cards’ answer ids. |
| `ashgrove_met / ashgrove_crossed / ashgrove_clean` | src/sim/world.ts:2292 / card rift_checkpoint/codes; card rift_checkpoint/talk; card rift_checkpoint/run (+1) / script lk_ash (wall) | `lk_ash`, `lk_ash_fleet`. | Ashgrove: met at the Narrows; one of his hulls was shot; he was spared | Live; `ashgrove_met` is added by `stepNarrows`. `ashgrove_clean` is only a Wall mark; nothing reads it. |
| `field_dropped / field_talked / field_line / sig_used` | card story_tollgate/sign; card story_tollgate/line; card story_tollgate/bargain (+3) / card story_tollgate/sign; card story_tollgate/bargain / card story_tollgate/line / card story_tollgate/sign | `tg_note` waits on `field_dropped`; `tg_cal`/`tg_brook_b` on `field_talked`. | Tollgate answers | Live. Every Tollgate answer sets `field_dropped`, so Ada’s memory 6 always follows. |
| `forty_held / forty_known` | card story_witnesses/swear / script tg_room (wall row) | `sig_room`. | Mirren’s list sworn / Ada’s room found at the Tollgate | Live; two routes to the same proof, intended. |
| `archive_woke / ship_stolen / core_met` | card story_wake/lead / card story_sam/code / card story_core_catchup/hear; card story_wake/lead | Many. | Opening flags | Live; set by the opening cards. `core_catchup_due` is set only by a save migration (`meta/save.ts:122`). |


## More rows that wait on flags the road never sets

From the data: every flag a script row, a reachable card or an ending reads that no road source sets (26 found; the ones above and):

`broker`, `codes_bad` (the registry spoof odds; the registry card is off the road), `crews_stood` (kill-zone line and actors), `eben_warned`, `freqs`, `gutter_friend`, `hulls_seen`,
`ines_copy`, `kesh_trust`, `noor_met`, `oduya_rigs`, `owes_runner`, `passengers`, `pod`, `sable_trust`, `story_moot`, `tam_brother`, `thren_aided` (needs the `thren_hurt` scene, which is not pinned),
`vell_betrayed`, `vell_exposed`, `vell_paid`.

Effects that matter to a player, because the reader is a *gate or a line that always takes its default*:

1. `crews_stood` never set: `strike_held` never derives, so the Breaker's lockdown card (`breaker_lockdown`) and the red "Yard lockdown" notice always fire (`gateCheck`, `br_lock`).
2. `vell_paid` / `vell_exposed` never set: the Belt chases at Kiln and Tarik's Lamps can never be shaken, and the Scrapgate pickets always hold the gate.
3. `eben_warned` never set: `br_sam_b` always plays ("Eben's fine. I think."), naming a person the road never introduces.
4. `oduya_rigs` never set: the Rift's "No guidance" notice always plays unless `wren_trust`.
5. `story_moot` is a card id read as a flag: the Kessel Hold relay rows `mk_relay_given` and `mk_relay_own` never play (verified by flying the stop).

## Flags set in more than one place with different meanings

| Flag | Places | Conflict |
|---|---|---|
| `draper_director` | `story_draper/press`, `story_draper/hand` (dead); `lk_ash_fleet` (Dusk Mark, a Wall row) | Revealed-as-director vs "Ashgrove flew with the fleet" (see above) |
| `calloway_told` | `calloway`, `calloway_word` (chance, off the road), `offer_home`, `story_tollgate/bargain` | Four different admissions share one flag; on the road only the offer and the Tollgate bargain can fire. `calloway_told` + the dead `stalled` makes Trade way 0 |
| `lane_keys` | `story_voice/keys` (Ninehaven) and `seam_voice/give` (Seam) | Same meaning ("the Voice holds her key"), two chances, so Seal's way 4 opens at either; it is the cheapest route to any ending but Vanish |
| `forty_held` / `forty_known` / `clue_sig_ports` | `story_witnesses/swear`, a Wall row at the Tollgate, the same card | Intended: two routes to one proof (`sig_room`) |
| `ashgrove_crossed` | `rift_checkpoint` lose/run, and any Ashgrove hull shot during the Narrows reboot (`world.ts:3834`) | Two different acts, one flag; `lk_ash_fleet` then says "with the Director's fleet" for both |
| `relay_<script>` and `relays_<n>` | script rows (`handshake`), `relaywake.ts` (`relayKey`), derived counts | `wardenRelays()` counts road gates, stop relays and `relay_first` separately; Ada's note 1 says "eight relays" |

## Flags set but never read

Counting by the same method as `tests/flags-named.test.ts` (named once in `src/`, ignoring the German tables): **84 flags are set and never read**
(63 more are set and named again in the Wall, the Archive or the theories table, which this audit does not follow as "reads"):

`ada_died agent_shielded agent_used anand_alongside ashgrove_clean bend_sold bounty_taken brook_alongside buoy_read cache_taken calloway_ada calloway_alone calloway_bargain calloway_known calloway_named calloway_seen_before calloway_silent charter_stripped chorus_heard claim_fought_frontier claim_fought_guild claim_paid_frontier claim_won cradle_fuel cut_hulk drop_made echo_trust freed_hulk gouged hauler_saved helped_settlement hull_repainted ines_refused lease_broken mirren_alongside missing_hauler moot_reached noor_truth object_cut oduya_name order_4 order_aboard orders_all oren_heir oren_owned oren_pilot owes_calloway partition_found pattern_seen payroll_taken prospector_robbed raced ransom_sold roll_secret saffi_alongside saw_cage saw_scored saw_serial saw_turn scanned seam_asked seam_key_kept signal_fed slow_motes spike_aboard strike_passes strike_seized supplied_cell tam_favour thren_read toll_broken vein_found vell_collected vell_settled voice_answered voice_asked_how voice_door voice_heard voice_led voice_paid voice_recorded voice_refused voice_thren zone_cleared`

Most are records (`*_alongside` and `order_n` mark a place done, which the engine reads by key; `saw_*` are Wall marks). Those that matter to the story:
`calloway_alone` (the Dusk Mark offer to meet alone: only her dossier remembers it, by card id), `seam_asked` / `seam_key_kept` (two of the Seam's three answers leave no flag the endings read), `ashgrove_clean` (a mark nobody reads).

## Ending conditions that depend on these flags

Ways to open each ending (`content/endings.ts`), and which can be met on the road. Standing, marks, modules and beaten-counts depend on play, not on flags, and were not checked.

| Ending | Ways | On the road |
|---|---|---|
| Broadcast | Signals 2; `md_array`; `freqs`+`calloway_told`; `freqs`+Signals 1; 4 fragments; `voice_read`; `copy_warden`+Signals 1 | `freqs` ways **dead** (chance card). `voice_read` (Ninehaven) and `copy_warden` (Halden's Reach) are one answer each |
| Unite | 2 friends; 1 friend + Contacts 2; `pact_holdfast`+`pact_drift`; 1 friend + both pacts | Both pacts are live (moot, Long Walk) |
| Sell | Guild 2; Gutter 2; `gutter_friend`+`broker`; `md_names` | The third way is **dead** (`broker`, `gutter_friend` off the road); `draper_revealed` line dead |
| Trade | `calloway_told`+`stalled`+calm Offices; Custody standing 1+calm Offices; `calloway_turned` | Way 0 **dead** (`stalled`). Way 2 is the Tollgate "sign" answer, which needs the three proofs. Way 1 depends on standing |
| Seal | Guns 3; Rig 3; Guns 2+Rig 2; Calloway beaten+Guns 1; `lane_keys`; `ring_mapped`+`thread_survey_3` | `lane_keys`: **one answer at Ninehaven or the Seam** |
| Vanish | always | — |

Epilogue and "road lines" that cannot show on the road: Broadcast `oren_truth`; Unite `oren_freedom`, `passengers`, `tam_brother`, `oduya_rigs`; Sell `broker`, `draper_revealed`, `ines_copy`, `kesh_trust`, `vell_betrayed`, `owes_runner`;
Trade `draper_recorded`, `stalled`, `oren_mercy`, `passengers`, `pod`; Seal `sable_trust`; Vanish `pod`.

No ending is unreachable: all six have at least one live way. **Not verified by play:** which ways a real run meets. `docs/BALANCE-ENDINGS.md` was made with the classic chart and is not evidence for the road.

## Can a save enter an invalid state if a scene or a flag changes?

- **Row ids are save data.** `carry.seen` and `carry.pending` hold script row ids (`sim/script.ts`). A row removed is simply never fired; a pending row whose id no longer exists is dropped (`this.queue.shift()` when `all.get(id)` is missing), so deleting rows is safe. A row **renamed** replays for a save that already saw the old id. A **new** row at a stop the save has already passed never plays; at the save's current stop it plays on load (the project's rule, "one-time pop-ups also fire for existing saves").
- **Flags are strings.** Removing a reader is safe; retiring a setter leaves the old flag in old saves, where it is inert. Adding a reader of a flag that old saves set classically (for example `draper_revealed` from a classic-chart save) would fire for those saves.
- **The chart is data.** The road's systems are fixed by `LEGS` and stored in the save (`j.chart`). Adding, removing or reordering stops changes column numbers and system ids and needs a migration (compare v25 `shortReach`, v27 `shortMarches`, v28 `shortBreathers`, v29 lane distances in `meta/save.ts`); P1.7 consolidation would be a save bump.
- **A migration refuses a newer save** (`j.version > VERSION` returns null) and runs upgrades in order from the save's version.
- **Dead-end risk found:** none that blocks progress. Every dead reader above falls back to a default (a line does not play, a gate holds), not to a state with no exit. The Breaker lockdown and the Scrapgate pickets always fire, which makes those gates harder than their briefs say, but both are card answers with a way through.

## Limits of this audit

- `tools/story-audit.pilot.ts` follows data flags (cards, rows, places, jobs, endings) and string literals in `src/` outside `content/`. It does not follow flags built with template strings other than `job_<id>_…`, `relay_…`, `relays_<n>`, `thread_…` (rebuilt by hand), nor Wall/Archive tables as "reads".
- "On the road" for Calloway's `offer_*` cards: `offerFor` is called for every sortie (`sim/journey.ts:230`), so her offers may deal on the road; this was not run. A pilot log showed her hunt card `calloway_here` playing at Tallyhouse. Treat `calloway_*` flags as possibly live.
- Nothing here changed a flag. Per the backlog's rule, this is a report for review; no flag was set, deleted or renamed.
