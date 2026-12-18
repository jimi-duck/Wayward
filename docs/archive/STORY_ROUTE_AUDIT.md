# Story route audit

Backlog P0.1 · 2026-12-04 · code at `main` (35013e7, save `VERSION` 29) · docs only, nothing in the game changed.

**Rule of this document:** the code is the truth. A row says what the live Story road does. Where a stop's brief or an
older doc promises something the code does not play, that is written as *absent*. Nothing has been filled in by guesswork.
The tables were first dumped from the live tables by `tools/story-audit.pilot.ts` (read-only; see "How this was made"), then
read against the code by hand.

## Summary

- The road has **59 systems**: Cerro (`home`, column 0: the training and the breach), then **50 stops** and **8 Jump Gates**
  (Narrows, Rift, Scrapgate, Slow Door, Breaker, Tollgate, Seam, Threshold). The 50 are the Reach (6, with Ringhold first) and the seven legs
  (6, 6, 7, 6, 6, 6, 7). Ringhold is the first system past Cerro: Kellern Audit Dock and the Frontier Supply Depot (Ned's yard).
- **Order** is fixed: `LEGS` in `src/content/road.ts`, one system per column, the next gate always at the end of a leg. There is no choice of route.
- **28 of the 30 jobs** are pinned to a stop (`RoadStop.job`). `no_return` and `follow_cyrite` are defined but pinned nowhere. So 15 standalone jobs are playable, not 17.
- **Relays:** every stop with a Warden relay wakes it herself (36 s, three stages), see `IMPLEMENTATION_VS_DESIGN.md`. Ten twists are in use; see the Relay column.
- **Stops by what actually plays** (counted from the rows, not from the briefs):

| What plays | Stops | Names |
|---|---|---|
| A story card or a story place (a person, a document) | 12 | Halden's Reach, Tallyhouse, Copperline, Kessel Hold, The Long Walk, Kessler's Wreck, Yard Nine, Saltquay (a Calloway offer, not a person), Mirren's Pier, Ninehaven, Hollowforge, Dusk Mark |
| A job and its radio replies, nothing else | 25 | Northfold, Miners' Gap, Wake, Tamsin Field, Gannet Reach, Sallow Port, Breakwater, Scrap Exchange, The Graveyard, Kiln, Tarik's Lamps, The Quiet Ferry, Lantern Mile, Ninth Fold, Stillwater, Kindmere, Cutton, Anvil Slip, Keelberth, Torchwall, Penny Cross, Gilt Market, Coldvault, Palecairn, Gaunt Watch |
| A scene only (a situation with a card; no job, no rows beyond notice and objective) | 4 | Longwater, Hushlight, Davit Dock, Ghostcinder |
| **Notice, objective and at most one broadcast line: nothing to play** | **7** | Ringhold (its opening is World code, not a stop), Duarte Harbour, Ashdeep, The Last Toll, **Thin Gap, Dimrim, Lone Step** |
| Relay only | 2 | Lastlight (a chorus relay, Sam, ADA-1), Wane Rest (the Threshold scene, see below) |

  The four **Last Lanes** stops after Lastlight (Last Toll, Thin Gap, Dimrim, Lone Step) are the empty stretch the outline found: three notices, four objectives, one broadcast, no card, no job, no scene.
  Their pause-card briefs (`road.ts`) still say Oren Lisle asks three questions there. No Oren content is on the road.

## How the road runs (what the code does)

**Trigger for the next stop.** A stop ends when the player flies into its Jump Gate ring (`World.step`, `dl < b.lane.r`
calls `jump()`), and the jump goes to the next column. The chart is built from `LEGS` by `newJourney(seed, false, 'road')`
(`sim/journey.ts`). There is no branching: `options()` offers exactly one lane on the road.

**Condition to leave.** `World.gateHeld()` / `holdOf()` (`sim/world.ts` ~1972–2025). A gate is open unless one of these holds:

1. **Ned's yard first** (Ringhold only): hull still the company's grey, or the old letter not yet read.
2. **Wake the relay** (Ringhold): the first relay is not yet woken.
3. **A relay handshake owed**: a `main` row triggered by `relay()` (a mast within 200 u) or by a story place (`on: place`) has not played. This holds for as long as it takes.
4. **The Narrows**: locked by Custody until Ada's key is in, then open at once (`GATE_OPEN`).

Everything else that is `main` (a card, a note) holds the gate for `GATE_HOLD` = 90 s from the moment she is within 900 u, then the gate
lets her go and the beat is carried to play first at the next stop (`Script.release`). Since 2026-11-28 (#663, #666) there is no spool, no call hold,
no jump-fluid condition and no Slow Door wait: `slow = false` in `holdOf`. After a relay wakes, `LIT_HOLD` (10 s) is the most a beat still owed may hold it.

A woken relay opens the gate; a stop with no relay and no place has an always-open gate. **Consequence:** at 35 of the 50 stops (every one without a relay or a story place) nothing
stops the player flying straight to the gate, and any non-`main` row that has not yet triggered is lost (see STORY_CONTENT_AUDIT).

**Row triggers** (`sim/script.ts`): `arrive`, `free` (first quiet moment), `settle`, `tank`, `near` (a site within N units), `after` (another row), `flag`, `pursuit`,
`leave` (near the gate), `place` (a story place done). One output per row: radio, notice, objective, card, wall (a Wall flag), pursuit or chase.
Rows are played one at a time by `sim/floor.ts` (two channels, 6 s gap).

**Character interactions, Ada's memories, revelations** are marked in the Story scene and Notes columns. The eight memories:

| # | Where | Card | Trigger | What it is |
|---|---|---|---|---|
| 1 | The Narrows (gate 1) | `warden_note_1` | the relay mast answers (200 u) | The Krail never ran out; eight relays keep her key |
| 2 | The Rift | `warden_note_2` | after the relay handshake | 23 ships turned away |
| 3 | The Scrapgate | `warden_note_3` | after the handshake | A recording: the eight keys, Ilse's "don't lose it" |
| 4 | The Slow Door | `warden_note_4` | after the handshake | The ring is a fence; the Thren press harder the more we dig |
| 5 | The Breaker | `warden_note_5` | 8 s after the handshake | 31 breakers; "the readings … were mine" |
| 6 | The Tollgate | `warden_note_6` | the Tollgate card has answered (`field_dropped`) | The room: Lucan Calloway, three who sank the rescue ships |
| 7 | The Seam | `warden_note_7` | 10 s after the Voice's card | Cyrite is what the Thren leave; the Voice's three keys |
| 8 | The Threshold | (`NOTE_8`, `content/legs.ts`) | `ui/ending.ts`, before the choice | To Juno, or to "whoever flies her" if ADA-1 was let rest |

## The road, stop by stop

Columns: **Rows r/n/o/c** = radio / notice / objective / card rows in the stop's script (`SCRIPT`, rows keyed to the stop; chase, Thren and truth rows included).
**Relay** = the twist (`REACH_RELAYS`, `LEG_RELAYS`, or `plain`). **Chase** = who hunts there (`LEG_CHASES`). **Job** = `RoadStop.job`. A `*` after a card id is a `main` beat (holds the gate).
Flags a stop sets are in `STORY_FLAG_AUDIT.md`: this table lists the cards, which carry them.
"Speakers" is the radio voices the stop's rows name, not everyone who speaks inside a card.


### The Reach

| # | Stop | Kind · role | Main objective (road.ts purpose) | Story scene (cards / places / scene) | Speakers (radio) | Job | Relay | Chase | Rows r/n/o/c | Status and notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Ringhold | port · start | the company’s audit dock | — | — | — | — | — | 0/0/1/0 | The first system past Cerro (col 1): Kellern Audit Dock and the Frontier Supply Depot (Ned’s yard). The script has one objective row; the opening (recovery autopilot, Sam’s code, Ned’s repaint, ADA-1’s wake, the first relay) is World code (sim/recovery.ts, postjump.ts, relaywake.ts) and cards in content/story.ts, not stop rows. |
| 2 | Northfold | transit · landfall | the quiet way to Halden’s Reach | — | Owen Pike, Sam Okoro, Continuance Public Service, ADA-1 · Warden core | `nothing_to_declare` | — | — | 7/3/2/0 | Quiet gate. Sam, Pike (Quiet Line job), ADA-1 lead to Ilse. Complete. |
| 3 | Halden’s Reach | port · hub | meet Ilse Marrow | `story_order*`, place `hr_skiff`, place `hr_paper` | Ilse Marrow, Sam Okoro, Continuance Public Service, ADA-1 · Warden core | — | plain | — | 7/2/2/1 | Ilse Marrow at a skiff, order on paper. Complete. |
| 4 | Tallyhouse | port · turn | meet Adam Brook, a clerk | `story_ledger*`, `ilse_recording*`, place `ml_shuttle`, place `ml_spike`, place `ml_buoy` | Adam Brook, Sam Okoro, Continuance Public Service, ADA-1 · Warden core | — | plain | — | 7/3/2/2 | Adam Brook’s shuttle + data spike; Ilse’s buoy if she was missed. Complete. |
| 5 | Miners’ Gap | contested · pressure | the Net closes behind | — | Hester, Sam Okoro, Continuance Public Service | `pirate_toll` | buried | enforcer+picket | 6/3/2/0 | Pirate toll job + buried relay + chase. Complete (Hester only by radio). |
| 6 | Copperline | port · reckoning | a clerk in trouble | `story_brook_road*`, `story_brook_declined*`, scene `brook_transport` | Sam Okoro, Continuance Public Service | — | guarded | — | 4/2/2/2 | Brook’s transport scene + guarded relay. Complete. |
| 7 | Gate: narrows | gate | an old relay, dark seventy years | `warden_note_1*` | Inspector Ashgrove, Sam Okoro, ADA-1 · Warden core | — | plain (handshake) | — | 5/4/2/1 | Locked gate, key, Ada’s memory 1, blockade, the Patience, Sam’s goodbye. Complete. REBOOT (90 s) is vestigial: the key opens the gate at once. |

### The Marches

| # | Stop | Kind · role | Main objective (road.ts purpose) | Story scene (cards / places / scene) | Speakers (radio) | Job | Relay | Chase | Rows r/n/o/c | Status and notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 8 | Wake | transit · landfall | a lifeboat, and raiders | — | Edge relay, Adam Brook, Anka Mor, Continuance Public Service, ADA-1 · Warden core | `lifeboat_wake` | — | — | 6/1/2/0 | Lifeboat job, edge-relay warning, Brook’s late copy. Complete. |
| 9 | Kessel Hold | port · hub | the moot wants your file | `story_moot*`, place `mk_moot` | Owen Pike, Councillor Oduya, Continuance Public Service | `keep_distance` | given | — | 5/2/2/1 | The moot (place + card), given relay. **Dead rows:** `mk_relay_given` and `mk_relay_own` wait on flag `story_moot`, which nothing sets. |
| 10 | Tamsin Field | contested · work | someone offers to settle your debt | — | Kellern Recovery · Accounts, Continuance Public Service | `wanted` | — | — | 2/1/2/0 | Only the Account’s “Wanted” job and a radio reply. No story scene. Brief promises “an offer to settle your debt”: the job is the offer. |
| 11 | The Long Walk | transit · turn | the Drift kept the names | `story_drift*`, place `mw_saffi`, scene `drift_walk` | Wren Saffi, Ma Saffi, Hester Vane | — | — | — | 8/2/2/1 | Ma Saffi card + the Drift walk scene. Complete. |
| 12 | Gannet Reach | mining · pressure | the rigs are boarded | — | Hester Vane | `missing_shift` | — | picket+picket+lancer | 3/2/2/0 | Hester’s missing-shift job, chase. Brief promises “whoever stood with you at Kessel Hold is counting on you”: that card (`story_oduya_rigs`) is not on the road. |
| 13 | Sallow Port | transit · reckoning | refit before the Rift | — | Kellern Recovery · Accounts, Hester Vane | `heavy_tanker` | — | — | 2/1/2/0 | Heavy-tanker job (Account / Hester collision). No story scene. |
| 14 | Gate: rift | gate | a broken relay, no beacons | `warden_note_2*` | Wren Saffi, Councillor Oduya, ADA-1 · Warden core, Ma Saffi | — | adrift | — | 7/3/2/1 | Adrift relay, Ashgrove checkpoint card, Ada’s memory 2, Wren’s beacons if `wren_trust`. `ri_oduya` can never play (flag `oduya_rigs` unreachable). |

### The Salvage Belt

| # | Stop | Kind · role | Main objective (road.ts purpose) | Story scene (cards / places / scene) | Speakers (radio) | Job | Relay | Chase | Rows r/n/o/c | Status and notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 15 | Breakwater | transit · landfall | listen to the wrecks | — | Settlement steward | `one_filter` | — | — | 3/2/2/0 | One-filter job; steward replies. No story scene. |
| 16 | Scrap Exchange | port · hub | everyone knows what you carry | — | Dust Traders dispatch, Continuance Public Service | `ransom_crew` | — | — | 4/1/2/0 | Ransom-crew job. Brief says Val “is the first to name a price”: Val’s broker card (`story_broker`) is not on the road. |
| 17 | The Graveyard | mining · work | a wreck that remembers | — | Survey Office · an analyst | `wreck_remembered` | — | — | 1/1/2/0 | Wreck-remembered job (Survey thread). No story scene. |
| 18 | Kessler’s Wreck | contested · turn | a recorder that still runs | `story_salvor*`, `story_ada`, place `bk_aster`, scene `thren_swarm` | Dov Kessler, ADA-1 · Warden core | — | plain | — | 3/5/3/2 | Dov Kessler, the Aster’s wreck, Ada’s black box, Thren swarm scene, plain relay. Complete. |
| 19 | Kiln | contested · pressure | someone is selling routes | — | Continuance Public Service | `the_witness` | — | picket+picket+lancer | 1/2/2/0 | The-witness job (Quiet Line), cordon chase. `vell_paid`/`vell_exposed`, which shake the chase, are never set. |
| 20 | Tarik’s Lamps | transit · reckoning | the charts they burned | — | Hauler Dunne, Hester Vane | `long_walk` | — | picket+picket+lancer | 2/2/2/0 | Long-walk job; chase. Brief says Tarik “draws the old routes”: no Tarik scene on the road (`story_charts` unreachable). |
| 21 | Gate: scrapgate | gate | a gate made of ships | `warden_note_3*` | Dov Kessler, Ilse Marrow, ADA-1 · Warden core | — | split | — | 4/3/2/1 | Split relay (three masts), pickets, Ada’s memory 3 (a recording). Complete. `scrapgate_pickets` always holds (chase can never be shaken). |

### The Drift Deep

| # | Stop | Kind · role | Main objective (road.ts purpose) | Story scene (cards / places / scene) | Speakers (radio) | Job | Relay | Chase | Rows r/n/o/c | Status and notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 22 | Longwater | transit · landfall | ask the Drift where the closures run | scene `lane_signal` | — | — | — | — | 0/1/2/0 | `lane_signal` scene only (a signal). Notice + objective otherwise. Thin. |
| 23 | The Quiet Ferry | transit · hub | a gate ahead, no questions | — | Continuance Public Service | `finders_keepers` | — | — | 1/1/2/0 | Finders-keepers job. Brief: “Ossie Raine runs a ferry”: Ossie’s card (`story_ferry`) is not on the road. |
| 24 | Lantern Mile | mining · work | a warm object, moving | — | Survey Office · an analyst, ADA-1 · Warden core | `something_dark` | jammed | — | 4/2/2/0 | Something-dark job (Survey), jammed relay, Survey “off the record”. Complete. |
| 25 | Ninth Fold | transit · turn | someone aboard is watching | — | Hester Vane | `missing_payroll` | — | — | 2/1/2/0 | Missing-payroll job only. Brief promises “someone aboard is watching” (the watcher): no scene. |
| 26 | Hushlight | transit · breather (quiet) | a quiet relay | scene `thren_shadow` | — | — | — | — | 0/1/2/0 | `thren_shadow` scene only. Brief says “the first time the Voice speaks”: no Voice line here. |
| 27 | Stillwater | mining · pressure | Hester’s own rig | — | Hester Vane, Continuance Public Service | `last_shift` | — | picket+lancer | 4/2/2/0 | Last-shift job, chase. Complete as a job. |
| 28 | Kindmere | port · reckoning | a gate only Tarik drew | — | — | `tarik_bend` | — | — | 0/2/2/0 | Tarik-bend job. Only two notices and an objective otherwise. |
| 29 | Gate: slowdoor | gate | three minutes to open | `warden_note_4*` | ADA-1 · Warden core, Hester Vane | — | plain (handshake) | — | 2/5/3/1 | Plain handshake, Ada’s memory 4, motes. The 180 s Slow Door hold is gone from code. |

### The Breaker Yards

| # | Stop | Kind · role | Main objective (road.ts purpose) | Story scene (cards / places / scene) | Speakers (radio) | Job | Relay | Chase | Rows r/n/o/c | Status and notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 30 | Cutton | transit · landfall | forty sealed in a cradle | — | Joss Peller | `cradle_crew` | — | — | 2/1/2/0 | Cradle-crew job; Joss replies. Complete as a job. |
| 31 | Yard Nine | port · hub | the first work order | `story_workorder*`, place `yn_order1`, place `yn_order2`, place `yn_order3`, place `yn_order4`, place `yn_anand` | Ben Anand, Continuance Public Service | `needle` | — | — | 3/4/2/1 | Ben Anand + the breaker line (four work orders), yard chase. Complete. |
| 32 | Anvil Slip | mining · work | a cargo train broke up here | — | Wren Saffi | `drift_cache` | — | — | 1/1/2/0 | Drift-cache job. No story scene. |
| 33 | Keelberth | contested · turn | Sam, through the relays | — | Sam Okoro, ADA-1 · Warden core | `voice_wire` | hungry | — | 3/4/2/0 | Sam through the relay (hungry), ADA-1 carries his voice. Brief promises “his brother Eben works there” and “scarred hulls”: that card (`story_tam_brother`) is not on the road; `eben_warned`, `tam_brother`, `hulls_seen` are never set. |
| 34 | Torchwall | contested · pressure | the crews may strike | — | — | `kill_zone` | — | whisper+whisper+picket | 0/2/2/0 | Kill-zone job + yard chase. Brief promises Marit Voss and the strike: `story_crew` is not on the road, so `crews_stood`/`strike_held` are never set. |
| 35 | Davit Dock | port · reckoning | who has been paying you | scene `yard_hulk` | — | — | — | — | 0/1/2/0 | `yard_hulk` scene only. Brief says “Director Draper … is about to show himself”: no Draper scene exists on the road. |
| 36 | Gate: breaker | gate | the machine itself | `warden_note_5*` | Sam Okoro, ADA-1 · Warden core, Ben Anand | — | plain (handshake) | — | 4/4/2/1 | Plain handshake, Ada’s memory 5, Sam. `breaker_lockdown` always holds (strike_held unreachable). |

### The Free Ports

| # | Stop | Kind · role | Main objective (road.ts purpose) | Story scene (cards / places / scene) | Speakers (radio) | Job | Relay | Chase | Rows r/n/o/c | Status and notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 37 | Saltquay | transit · landfall | the free ports kept the names | `offer_identity`, scene `voice_guide` | — | — | — | — | 0/1/2/1 | `voice_guide` scene + Calloway’s `offer_identity`. Thin otherwise. |
| 38 | Duarte Harbour | port · hub | a berth, no questions | — | Continuance Public Service | — | — | — | 1/1/2/0 | One broadcast, notice, objective. Brief: Ines Duarte offers a berth: `story_harbour` and `story_ines_offer` are not on the road. No job, no scene. |
| 39 | Penny Cross | mining · work | something answers a full tank | — | Survey Office · an analyst, Owen Pike | `dead_drop` | — | picket+picket+lancer | 3/3/2/0 | Dead-drop job (Quiet Line), Survey confirms Cyrite draws them. Complete. |
| 40 | Mirren’s Pier | transit · turn | forty names in a box | `story_witnesses*`, `story_mirren_relay*`, place `fm_mirren` | Guild gunship, ADA-1 · Warden core | `be_bait` | refused | — | 3/3/2/2 | Old Mirren, the Forty, refused relay. Complete. |
| 41 | Gilt Market | contested · pressure | everyone wants a copy | — | Continuance Public Service | `lose_prefect` | — | — | 1/1/2/0 | Lose-prefect job only. Brief promises “a hearing is held here”: Thane’s hearing is not on the road. |
| 42 | Ninehaven | port · reckoning | static on the approach | `story_voice*`, place `fn_relay`, scene `thren_exchange` | Static | — | — | — | 1/1/2/1 | Static + the singing relay + the Voice’s card. Complete. |
| 43 | Gate: tollgate | gate | Calloway’s field | `warden_note_6*` | Governor Idris Calloway, Adam Brook, ADA-1 · Warden core, Old Mirren | — | plain (handshake) | — | 5/2/2/1 | Calloway’s field, signed-order choice, Ada’s memory 6. Complete. |

### The Hollows

| # | Stop | Kind · role | Main objective (road.ts purpose) | Story scene (cards / places / scene) | Speakers (radio) | Job | Relay | Chase | Rows r/n/o/c | Status and notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 44 | Ashdeep | transit · landfall | where the gates began | — | Survey Office · an analyst | — | — | — | 1/2/2/0 | One Survey radio line. Notice + objective otherwise. |
| 45 | Hollowforge | mining · hub | a pattern on the scope | `story_thren*`, place `hf_pattern` | ADA-1 · Warden core, Continuance Public Service | — | loud | drone+probe | 2/4/2/1 | Thren pattern card, loud relay, Voice drones chase. Complete. |
| 46 | Coldvault | contested · work | a tug for your registry | — | Director Draper, Kellern Recovery · Accounts | `recovery_order` | — | — | 3/1/2/0 | Recovery-order job (Account’s last step), Draper replies by radio. |
| 47 | Palecairn | transit · turn | two voices want something | — | — | `sables_crossing` | — | — | 0/1/2/0 | Sable’s-crossing job only. Brief promises “two voices want something … a fragment of the Voice asking to be freed”: `story_echo_sable` not on the road; no Echo. |
| 48 | Ghostcinder | contested · pressure | the swarm gate | scene `foundry_both` | — | — | — | — | 0/1/3/0 | `foundry_both` scene only; no job, no radio. |
| 49 | Gaunt Watch | mining · reckoning | the Governor’s aide | — | — | `ring_centre` | — | — | 0/1/2/0 | Ring-centre job (Survey). Brief promises Noor Haddad calls ahead of the Seam: `story_aide` not on the road; no Noor scene. |
| 50 | Gate: seam | gate | the relay is awake | `seam_voice*`, `warden_note_7*`, `story_implant*` | ADA-1 · Warden core, Sam Okoro | — | plain (handshake) | — | 2/3/2/3 | The Voice asks for the key, Ada’s memory 7, ADA-1’s card (keep / rewrite / rest). Complete. |

### The Last Lanes

| # | Stop | Kind · role | Main objective (road.ts purpose) | Story scene (cards / places / scene) | Speakers (radio) | Job | Relay | Chase | Rows r/n/o/c | Status and notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 51 | Lastlight | transit · landfall | the last relay ahead | — | Sam Okoro, ADA-1 · Warden core | — | chorus | — | 2/2/2/0 | Chorus relay; Sam + ADA-1 lines. Complete. |
| 52 | The Last Toll | port · hub | every road ends here | — | Continuance Public Service | — | — | — | 1/1/2/0 | One broadcast, notice, objective. Brief: “Oren Lisle keeps the last toll … asks three questions”: no Oren card is on the road. |
| 53 | Thin Gap | transit · work | the first question | — | — | — | — | — | 0/1/2/0 | Notice “Oren’s first light” + objective. **Nothing else.** |
| 54 | Dimrim | mining · turn | the second question | — | — | — | — | — | 0/1/2/0 | Notice “Oren’s second light” + objective. **Nothing else.** |
| 55 | Lone Step | transit · breather (quiet) | the third question | — | — | — | — | — | 0/1/2/0 | Breather: “Rest here, or keep moving” + objective. Brief promises Oren’s third question: absent. |
| 56 | Dusk Mark | contested · pressure | instruments disagree | `offer_stop`, scene `unknown_pulse` | Inspector Ashgrove | — | — | picket+lancer+lancer | 2/2/2/1 | Ashgrove radio (two variants), Calloway’s `offer_stop`, `unknown_pulse` scene, chase. |
| 57 | Wane Rest | transit · reckoning | the Threshold is ahead | — | Director Draper, Sam Okoro, Continuance Public Service, Owen Pike, Hester Vane, The Long Walk, Survey Office · an analyst, ADA-1 · Warden core | — | threshold | — | 10/5/2/0 | The Threshold scene: Thane’s broadcast, gathering, allies, Draper, Sam, Calloway’s last card, last relay. |
| 58 | Gate: threshold | gate | the last relay | — | — | — | plain (handshake) | — | 0/0/0/0 | No rows of its own (the scene is keyed to Wane Rest). Ada’s memory 8 and the endings are UI-side (`ui/ending.ts`). |


## Before the road: Cerro and Ringhold (World code, not stop rows)

The opening is not a stop's script. It is cards in `content/story.ts` driven by `sim/world.ts` and `sim/recovery.ts`, `sim/postjump.ts`, `sim/relaywake.ts`:

| Beat | What the code does |
|---|---|
| Cerro training | 800 / 1,000 Cyrite loaded for Contract 08-441; the work bay shows the projected 2 CR margin (`sim/contract.ts`) and finances a launcher (`story_bay`) |
| Raiders | `story_raiders` (pay up = game over; refuse = fight), `story_seized` after the hold is lost; dying before the gate restarts the opening (`redo`) |
| Breach | `story_breach`: delivery not received, **800 CR outstanding** (500 penalty + 280 lease + 20 launcher; `owed()` in `contract.ts`); one answer, "Acknowledge", sets `recovery_flag` |
| Recovery | Autopilot to the audit dock at Ringhold (`sim/recovery.ts`, on rails); Sam's private channel `story_sam` opens 2 km out, his code sets `ship_stolen`, `paint_due` |
| Ned's yard | Frontier Supply Depot: repaint and reboot (`postjump.ts`), the old letter / partition, ADA-1's wake card `story_wake` (sets `archive_woke`, `core_met`) |
| First relay | `RelayWake` at the first gate: 36 s, 3 stages; stage 1 plays ADA-1's 94% line (`CORE_FIRST`, `clue_reserves`), stage 3 sets `relay_first` and Sam's line follows |

## The Threshold (gate 8 and Wane Rest)

`THRESHOLD_ROWS` are keyed to **Wane Rest** (`l_wane`), not to the gate named `threshold`: the gate has no rows of its own. In order: Thane's broadcast, the Thren gather,
one line from each ally the player built (Quiet Line `thread_line_2`, Hester `thread_crews_3`, the Long Walk, a Survey analyst `thread_survey_2`), "Nobody came" if none,
Calloway's last card (`calloway_last`, built from her file in `sim/calloway.ts`), the last relay woken under her guns (`threshold` twist), memory 8 and the six endings (`ui/ending.ts`, `sim/endings.ts`).

## Gates 2–8: arrival pattern

Each gate has the same five steps (`content/script/arrivals.ts`): approach, handshake at the mast, Ada's note, the player's answer, the way on.
The Narrows is its own scene (`narrows.ts`, `sim/narrows.ts`). The Tollgate has no handshake mast: Calloway's field card (`story_tollgate`) holds the gate and its answer drops the field.
The Seam's handshake is the Voice, not a relay (`se_hand`).

## How this was made

`tools/story-audit.pilot.ts` loads `LEGS`, `GATES`, `SCRIPT`, `STORY_PLACES`, `CARD_BY_ID`, `MISSIONS`, `SITUATION_BY_ID` and `ENDINGS` and writes JSON (route, rows, cards, flags, jobs, endings,
what the road can reach). It only reads. Run: `AUDIT_OUT=/tmp/story-audit npx vitest run --config tools/vitest.config.ts tools/story-audit.pilot.ts`. Counts come from the rows; the notes are by hand, from reading `content/script/*.ts`, `content/story.ts`, `content/legs.ts` and the world code.
Anything in the Notes column marked *verified* was run: Kessel Hold's `story_moot` flag was checked by flying that stop headless (`mk_relay_given` / `mk_relay_own` never played).

**Not verified by play:** none of the 50 stops was *played*; the headless pilot (`pilot:overhaul`) flew the whole road six times (see `STORY_TEST_PLAN.md`). A human pass is still needed for pacing and feel.
