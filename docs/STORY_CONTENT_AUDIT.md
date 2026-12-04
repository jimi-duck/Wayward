# Story content audit

Backlog P0.3 · 2026-12-04 · code at `main` (save `VERSION` 29) · docs only.

Code is the truth. "Not verified" means read from the tables, not seen in a played run. Nothing here was invented to fill a gap.

## 1. The four channels (what is where)

| Channel | Surface | Where it lives | Paced by |
|---|---|---|---|
| Moment | A pausing card (Channel with a portrait, Decision without) | `content/cards.ts`, `content/story.ts`, `content/legs.ts`, scene cards in `content/situations.ts` | `sim/floor.ts`: 20 s between cards, 15 s quiet after one |
| Voice | A radio line, no pause | script rows with `radio`, `content/script/*.ts`; card answer lines (`radio_`) | floor: radio and notices are two channels, 6 s gap; answer lines are replies at any delay |
| Signal | A small notice (zone, scan, gate state, Wall clue) | script rows with `notice`, `notify()` in the world | same floor; notices skip the quiet when from a place/event |
| Ambient | HUD: objective, hint lines, Wanted bar, pursuit readout | `World.storyGoal`, `hud.hint` | none (always on) |

Caps are held by `tests/caps.test.ts` (card paragraph 50, radio 32, card 100, document 160 words).

## 2. Ada's eight memories

Listed with triggers in `STORY_ROUTE_AUDIT.md`. Findings:

- Seven are cards (`warden_note_1`–`7`), one is `NOTE_8` shown by `ui/ending.ts` before the final choice. All eight need the relay of that gate to wake, so a player who skips a relay cannot skip a memory; the gate holds until the handshake (see `IMPLEMENTATION_VS_DESIGN.md`).
- Memory 6 depends on the Tollgate card having been answered (`field_dropped`), the only one that hangs on a player answer, not a timer or the handshake. Not verified: what happens if the player never answers it (the card is pausing, so it should be unavoidable).
- Memories 1–5 and 7 are timed from the handshake, so a wreck in the 36 s uplink restarts the relay and the note (not verified in play; the pilot reports "dropped" only in wrecked runs).
- Memory 8 says "to Juno, or to whoever flies her" if ADA-1 was let rest: both variants exist in the code.

## 3. Essential facts and where the player first learns them

First delivery is read from the rows and cards; it is not a play-through.

| Fact | First delivered | Channel | Repeated |
|---|---|---|---|
| The player flies a stolen-by-debt hauler for Kellern, 800 CR invoice | Cerro opening: breach card, audit dock | Moment | Bay HUD, Draper cards |
| Why the gates went dark (Severance, the Continuance's story) | ADA-1 wake card (`story_wake`) | Moment | Ilse's order, Wall clues |
| The Krail never ran short ("94 per cent, no shortage") | First relay at Ringhold (`CORE_FIRST`) | Voice | Narrows `warden_note_1` |
| Gates are kept shut by eight relays and Ada's key | Memory 1 (Narrows), memory 3 (Scrapgate) | Moment | Truth broadcasts per gate |
| The player's job is to wake relays under fire | Ringhold relay, then every gate | Voice + HUD objective | Every stop's objective line |
| Calloway hunts the ship | Calloway offers and Narrows | Moment/Voice | Chases per leg (`LEG_CHASES`) |
| Draper is Director of asset recovery in the Offices | Davit Dock "Same man, other badge" (`story.ts`) | Moment | Hold radio at Hollowforge (`hv_key`), Dusk Mark, Wane Rest |
| Lucan Calloway signed the closing order | Tollgate (memory 6) | Moment | Ending lines |
| Cyrite is what the Thren leave | Seam (memory 7) | Moment | Thren cards |
| The six endings and what each "way" needs | Threshold choice card | Moment | Not signposted earlier except by flags/Wall |

Facts delivered once, in a card only: the invoice's origin, the Severance night, Ilse's order. A missed or skimmed card has no second carrier except the Wall (key W). Not verified: how a player who skips the Wall sees them again.

## 4. Missable messages

- **Optional jobs.** 15 standalone jobs are playable; refusing is free. Their radio replies (e.g. Hester's calls) are lost if the job is declined.
- **Free-timer radio** (`free(n)` rows) is dropped if said "within 6 s" of another line from a place or event (`floor.ts`), or stale (`STALE` 150 s for CPS broadcasts). So some lines can be dropped under pressure by design: `npm run pilot:lag` prints waits.
- **CPS broadcasts** are flavour, one per stop, 150 s stale. Skipping them loses no plot fact.
- **Wall clues** need the player to open the Wall; the notices fire once.
- **Dead branches** (never play on the road, see `STORY_FLAG_AUDIT.md`): the Draper revealed/recorded/stalled chain, the three Oren outcomes, Breaker/Scrapgate/Belt flags that would shape gates or chases.

## 5. References that are not introduced

- **Oren Lisle** is promised in the pause-card briefs of the Last Lanes stops; no Oren content plays on the road, so the name never appears for a player who does not read the briefs.
- **Foreman Draper** (Kellern, Bring the Wayward back, Time is up, Wall) and **Director Draper** (Davit Dock, Hollowforge, Wane Rest) are the same man at two ranks. The Davit card ("Same man, other badge") explains it. The ending lines use both ranks (`draper_director` → Director, `stalled` → Foreman), and `stalled` never sets, so that Foreman line is dead.
- **Sam Okoro** returns on the radio five times (opening, Lastlight chorus, Breaker are three; the other two were not re-listed); no one tells the player in between that he is the same Sam. Not verified: the order of those five.
- **Hester** calls at The Long Walk (`m_walk`) with the same text in two rows (`walk_hester` and `walk_hester_lost`, identical wording, different flag: `drift_walked` vs `drift_scattered`). Identical wording after different outcomes reads as a continuity slip.
- **The Thren**: Memory 4 is the first card that explains them in the notes table; an earlier mention was not searched for. Not verified.
- **Lane Warden / Last Lanes / Arcade** keep "lane" in names by decision; player-facing text otherwise says Jump Gate. German still says "Bahn" in places (from project notes, not re-checked).

## 6. Duplicates, contradictions, obsolete lines

| Item | Where | Note |
|---|---|---|
| Foreman vs Director Draper | `cards.ts`, `endings.ts`, `legs.ts` | One man, two ranks. Ending line for `stalled` can never fire |
| Identical Hester radio | `script/legs.ts` lines 73–74 | Same text, two flags |
| Classic chart cards | `content/cards.ts`, `story.ts` BEATS | Not played on the Story road, kept for `?classic` and old saves |
| Calloway `offer_*` cards | `content/calloway.ts` | May still deal on the road via `offerFor`. Not verified in play |
| Briefs promising cut scenes | `road.ts` stop briefs: Ninth Fold, Hushlight, Torchwall, Davit Dock, Duarte, Gilt Market, Palecairn, Gaunt Watch | Brief text promises more than rows play |
| Empty stops | Last Toll, Thin Gap, Dimrim, Lone Step, plus Duarte Harbour and Ashdeep | Notice and objective only |
| "Fluid" wording | classic chart UI | Fluid is out of play on the road; classic may still mention it |

## 7. Limits

No play-through was done. Counts and text come from `tools/story-audit.pilot.ts` and the source. Copy quality (voice, tone) is not judged here.
