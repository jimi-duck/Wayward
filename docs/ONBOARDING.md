# The first minutes

The opening is one work contract that turns into a personal crisis (brief:
[WAYWARD_Act1_Onboarding_Redesign](archive/CLAUDE_STORY_REWRITE_BRIEF.md) and the owner's
opening update; canon in [STORY_BIBLE.md](archive/STORY_BIBLE.md)). Juno is a contractor on
**Contract 08-441**, flying a leased Continuance hauler (`OB-7731-A`). The contract
asks for 1,000 Cyrite. Each beat teaches one thing the game already does and tells one
new thing about the world.

## Four things, kept apart

| Thing | Unit | Where it lives |
|---|---|---|
| Cargo held | Cyrite ore | Tutor state (`onboard`); the HUD reads "Cargo 800 / 1,000". The Work Bay never takes it. |
| Credit | the purse (`w.cyrite`) | Almost nothing: 4 at the Work Bay. |
| Financing | credit | The torpedo launcher (20), put on the company's account against the payout. Not paid at the bay. |
| Debt | credit | Short-delivery penalty, the lease and the financed launcher, only when the contract breaches. |

Arithmetic (`sim/contract.ts`), after the owner's opening handover (2026-10-23, saved in the shared folder as
`story-rewrite/OPENING-HANDOVER-2026-10-23.md`): the Work Bay projects what 1,000 Cyrite would settle for, **100 CR
gross − 98 CR charges = 2 CR**, on delivery and not yet earned (the 98 is never itemised on screen). If the contract
breaches, the bill is **500 CR penalty + 280 CR lease + 20 CR financed launcher = 800 CR outstanding** (owner, 14 November 2026; was 80); the settlement is
withheld and never netted against it. Credit reads `CR` everywhere. The debt is worked out from these constants, not
stored, so nothing of the contract is saved and no migration was needed.

## The beats

| Beat | Where | Play | What it shows |
|---|---|---|---|
| 1 Mining | Cerro, outlying mine | No card first: the journey starts in flight (sheet A). The objective reads "Contract 08-441", the lesson, and "200 Cyrite remaining · Cerro". Sam talks it through in three beats (the contract and the 800 aboard; the violet rock is Cyrite, laser it and fly through the pieces; two rocks like that and you're full). Since 12 December 2026 each lesson rock adds 100 to the hold (800, 900, 1,000 when the raiders come), and a finished step waits up to 30 s for Sam's lines about it (owner: "I don't get what I'm collecting"). The HUD shows cargo and the quota. Objective: dock at the Work Bay | Ordinary admin; the cargo is aboard, not delivered |
| 2 Work Bay | Depot, a short hop off | Docking is the one pausing card of the lessons (`story_bay`, sheets B and B2): Sam Okoro, a friend on the radio and not Work Bay staff, beside the projected settlement, with an optional account summary. One action, "Install torpedo launcher · finance 20 CR" ("Company-financed. 20 CR of debt."): nothing paid now. The card shows Gross, Charges, Settlement only. Then a hint line under the objective, "Torpedo launcher online", with this device's torpedo control (no notice: one voice at a time, owner 2026-10-31), and Sam's "Launcher's ready" line. Sam's money line ("A thousand Cyrite out of Cerro…") comes as she heads for the bay. Torpedoes are unlimited (the rack reloads by itself) | The company's grip, in one place; a practical reason to take on debt |
| 3 Raiders | Past the depot's field | Second rock (the hold still 800), then two ships close in as white **UNKNOWN** markers. In range the world stops: `story_raiders`, the raider's transmission (source Unknown). **Surrender** ends in `story_seized` ("Game over · contract terminated") and the opening starts again. **Refuse** ("Then we do it the hard way." on the radio) turns both red, and the nearer one fires a missile at once, scripted to always hit (it cannot be shot down or dodged): the hit tears the pod away (`cargoLost`, a centre notice, and the hit ripple on the hull; no bubble) | A real choice; the cargo loss is seen, so the breach feels fair |
| 4 Escape | gate 8 km ahead | "Cargo pods hit · 0 / 1,000 Cyrite" and, after the second raider, "More ships inbound · you can’t win this" (red centre notices, sheet E), Sam on each ("The hold's gone, Juno…", then "More ships coming in…"), objective "Escape to the Jump Gate" (the HUD shows the live distance). Waves of Custody raiders, not meant to be fought | Danger, and a forced exit |
| 5 Breach | beyond the gate | `story_breach` (sheet F, red): delivery not received, recovery and impound ordered, 800 CR outstanding, and an optional breach invoice (500 + 280 + 20 = 800, "Vessel recovery initiated."). One action, "Acknowledge"; Lane Control's status is then the objective line: "Vessel flagged for recovery", "Controls locked · Recovery autopilot active" (no alert since 2026-10-31) | State and company kept apart; the debt outlives the ship |
| 5a Recovery (the breach notice comes at `OPENING_AT` = 9 s, after the arrival sweep and title card) | toward the audit dock | The forced recovery (`sim/recovery.ts`): the answer sets `recovery_flag`, the player's flight controls lock and an autopilot flies her toward the audit dock, holding 100 units (1 km) from the dock centre (`HOLD_R`; the owner, 2 November 2026: it waits only that close, and keeps flying while another voice holds Sam back), guns cold, no hails. She flies on rails (`recoveryStep`): a steady cruise, never more than about 50° off the straight line, so she cannot circle; she steers round bulwarks, loose rock in her lane drifts aside, every hull nearby breaks off and nothing hurts her until Sam's code (owner, 23 October 2026: "just working for the story"). No countdown. Sam on the radio in two beats: the first answers the acknowledgement 2.5 s on (a reply, `FLOOR.reply` in `sim/floor.ts`), the second after the quiet that follows the card (24 s). The autopilot cruises at 36% of the hull's top speed (`CRUISE`), so she is 2 km out about when his second line has been read; the lock-out runs about 22 s (was 33 s). Sam's card opens, once, when she is 2 km from the dock (`SAM_CALL_R`; the owner, 23 October 2026) and his last line has been read; should she be held off it, at 90 s of play at the latest. Lines still waiting are dropped | Control taken away, so getting it back means something |
| 6 The theft | same | `story_sam` (sheet G, ochre): "A way out", Sam's private channel, three short paragraphs: the code overrides the autopilot, and Ned Varga's yard, off the lane, will reprogram, repaint and rename her free if she holds in his ring. One action, "Input the code": the helm is hers (the flag `ship_stolen`), the notice "Autopilot overridden · Lane Control shut out", and Sam's "Don't dock. Ned's yard first. Go." She is still the company's grey hull. The objective turns to Ned's yard, a docking place of its own off the lane, and the Jump Gate holds until she has been (owner 2026-11-05). The recovery flag stays | Juno becomes a thief by one choice |
| 7 Repaint | same | At Ned's yard, a station built into an asteroid (owner 2026-11-05): she flies into his ring and the autopilot takes the helm, holds her on the pad while lightning zaps the hull and the HUD glitches, then reboots (HUD dark, new colours) and flies her out of the front. Ned Varga, Sam's friend, a radio voice only, does it for nothing. The rename reveal (`src/render/reveal.ts`): her lights go out and come back white, one amber band sweeps the hull grey to a worn industrial yellow bow to stern, the old registry is struck out and WAYWARD written, the camera swings slowly 105° round to her flank (not with a hostile gun in range, not with reduced motion). The moment (owner 2026-11-06): notices "Reprogrammed" and "Repainted", the camera's pan as the autopilot flies her out, and a WAYWARD title card as she goes. No card after it (owner 2026-11-21): Ned says on the radio that she is done, then that he found a sealed partition in her core, wired to the jump drive. The flags `hull_repainted` and `ship_renamed` are the livery and the call sign, so a save loads yellow with no replay | The new identity, not a legal one |
| 8 Archive | same | `story_wake` (sheet I): a written message left in a sealed partition of her core ("Sealed partition · stored message", "Unsent"): a mail head (to whoever flies her next, no name given, kept in the crew notes), five paragraphs in the writer's voice with 94% Krail reserves on the day the gate-closure order was signed, Halden's Reach next, and an unsigned sign-off. No headline figure and no record to open (the owner, 23 October 2026). One action, "Set course: Northfold" (the letter: through Northfold to Halden's Reach). Ned found the partition; the yard's reboot woke it, and it opens right after Ned's line, at a free moment, after the notice "Partition open · it woke on the reboot" (owner, 24 November 2026). Then "Registry: unregistered · Paint won't pass a scan" and one line from Sam. | One contradiction and a lead |
| 9 Out | toward the gate | (Jump fluid is out of play since 28 November 2026, so there is no tank to fill; the depot is an optional call.) Then an amber "Hull reported stolen · Kellern has called in Custody"; after Ned's yard the partition opens ("Partition open") and the archive's message follows, then the first Custody hull from behind. Nothing hunts her before the code, and no chance card comes in this system (owner, 30 October 2026) | The cost of the theft, cause before effect |

Save and load in the chain: every answer is banked at once (`bankAnswer`: the answered card, what was heard and done before it, and what it paid), and a load restarts
the system's sortie. A load during the recovery or on Sam's card flies her in again with the controls locked, and Sam's
card comes at the same 2 km (never past the code). A load after the code goes straight to the archive, with the helm free and the hull
already ochre (no reveal).

Halden's Reach is the archive's lead, but the chart has no fixed link from the post-jump system or the company port to a
system of that name: it is one of the names the chart deals (`content/systems.ts`). Unresolved; no motive was invented.

The first jump shows no chart: the lane out of Cerro is the only way, and it goes straight to the next system
(`autoCourse` in `sim/journey.ts`, used by `sortieOver`).

Dying before the Jump Gate (a wreck, or taking the raiders' offer) restarts the whole
opening from fresh: a new world, the training again, nothing kept (`restartOpening` in
`main.ts`; `Outcome.redo`). The wreck does not count against the region. Later systems
play as before.

Civic Score: removed from the game by the owner (2026-10-20), calculations included; save v20 drops the number from older saves. At the registry checkpoint, "Show your registry" now needs a registration that has already passed a scan (`codes_passed`).
archive entry; Lucan Calloway's signature (the minutes) is a different clue from Ada's
black box recording.

## How it is built

- `sim/contract.ts`: the ledgers (`bayLedger`, `breachLedger`, `seizedLedger`,
  `lockLedger`, `archiveLedger`) and the constants. A card shows one with
  `CardDef.ledger`; the panel draws it under the text. `CardDef.reply` is a second voice
  on the same card; `Outcome.fit` fits an upgrade; `Outcome.hostile` turns every ward in
  sight hostile; `Outcome.redo` asks the app to start the opening again.
- `sim/tutor.ts`: mine, bay, haul, shoot. `settleAtBay` runs when the player docks. The
  raiders are wards tagged `UNKNOWN` (`sim/enemies.ts`) until the offer is refused, and
  `parley` opens `story_raiders` when both are within 70 units. Radio lines are
  once-only pings. It ends in `World.startChase`.
- `content/story.ts`: `CERRO_BEATS` is the chain past the gate (breach, Sam, wake).
  `dueBeat` (`sim/story.ts`) deals it on the first sortie beyond Cerro and finishes it
  later if it was cut short; a journey whose `archive_woke` is set skips it.
- Cerro itself has no story card, so nothing interrupts the lessons except the account
  the player asked for by docking and the raiders' offer.

Nothing else locks. Every answer in the chain leads on (the raiders' offer is the one
failure state).

## The first dock (12 December 2026)

The owner: the first stop needs to teach buying supplies and upgrading the ship. The first dock after Sam's code
(Halden's Kellern Fuel Dock, or Ringhold's depot if she calls there first) is a guided visit, with no card of its own
(`sim/firstdock.ts`):

- The dock screen shows a strip of three steps, **Supplies · Refit · Cast off**, under the stock row, the step in hand
  in the player's steel blue. Where somebody at the dock has a word for her, which at Halden is Adam Brook, the last step is **Meet Adam
  Brook** and the way out says "Talk to Adam Brook" (1 January 2027: she patches up first, and they talk on her way out). The step itself is a **tooltip** that points at the control to press (`ui/coach.ts`): a
  headline of what to do, a line of why, and a ring round the control (the Fill button, Open refit bay, Cast off). The
  tooltip takes no taps. Nothing is locked: opening the bay skips the supplies step, and Cast off always works (owner,
  12 December 2026: "more obvious, maybe even using tooltips").
- The refit bay opens on Suggested with one part marked **Start here**: the first suggestion that defends the ship
  (a chase is coming), else the first, with a tooltip on its card. It is fixed as she docks. After she fits a part a tooltip on Back to the dock says
  "Fitted · back to the dock".
- **Sam's top-up**: as she docks, if her Cyrite will not cover a full fill of supplies and the Start here part, Sam
  sends the difference, at most `GIFT_MAX` (120). The Cyrite cell reads "+n from Sam" and the strip carries his line.
  Once a journey (`sam_topup`).
- Casting off ends the lesson (`stores_taught`), whatever she did. Halden's first step, now "Restock and meet
  Adam Brook at Kellern Fuel Dock", is met by leaving the dock (`restocked_halden`), which his scene does (berth `halden_dock`): he gives
  her a copy of the real books (`frag_ledger`), the hospice's crate, and sends her to Ilse. If she flies past the dock he comes out to her, and
  this lesson waits for the next dock she calls at.
- In flight, the first plate the supplies patch raises a green notice, "Plate patched · −3 supplies · they mend the
  hull in flight" (`patch_seen`), and every patch's corner line names the supplies it used. The HUD already shows the
  supplies count beside Cyrite.

On a phone on its side the strip sits under the refit bay, so Cast off keeps its place; Sam's line is left to the
Cyrite cell, and the tooltips flip above or below their control to stay on screen.

## The Arcade lesson

A player's first Arcade run (and any run while the lesson is unfinished) opens with three
steps in `sim/tutor.ts`, and no hull arrives until it ends:

1. **Barrel roll.** One slow, harmless shot (`tutor-roll`) curls in from ahead with its warning line:
   "Dodge the shot with a barrel roll"; the hint names the key for the device (Shift, the Roll button, B on a pad; the touch button glows). Rolled through,
   it passes; a hit only flashes the shield, and another comes 1.2 s later.
2. **Shoot.** "Shoot the raiders: lasers or torpedoes", with both controls in the hint (Space and 2,
   the fire control and Torpedo, A and X). A target hull; its wreck's Cyrite is the lesson that fights pay (64 to 80% of a
   run's Cyrite comes from wrecks). Mining is the quiet-time top-up, not a step.
3. **Refit.** Cyrite enough for one refit is dropped if the wreck left the purse short, then
   "Choose an upgrade".

The pause card shows every control on every device (the touch list names the second-finger
roll and the flick down or button for reverse as two lines).

## The chase

When the second raider falls the training stops and the run begins. The gate is set 8 km ahead, the objective reads "Reach the Jump Gate" with "Reinforcements inbound · break contact", and growing waves arrive from behind (`chaseCap`, `chaseGap`, `chaseHull`, `chaseLabel` in `sim/breakout.ts`). Arcade has no chase and no cargo.

## Pop-up gist

Story cards carry a `gist` of at most ten words (set in `content/story.ts`), shown above the text so a pop-up reads at a glance.

## Opening chapter sheets (2026-10-23)

The opening's pop-ups follow the owner's opening chapter mockups v10 and design guidelines v6, and look like the
registry update (sheet H): Neon Glass in the role colour, numbered actions, documents that open on request and close
back to their card. The rules and where they live are in [DESIGN-GUIDELINES.md](DESIGN-GUIDELINES.md); the cards'
fields (`glass`, `status`, `hero`, `quote`, `note`, `doc`, `side`) are in `CardDef`. They replace the v5 handover's
opening cards, Juno's lines, the attachments and the registry card.

The registry update shows the real previous hull ID, `OB-7731-A`, struck through. Its hero is the owner's clean ochre
ship (2026-10-22). The "Original livery" thumbnail is the earlier grey art, which already has WAYWARD painted on it, so
it is a finish reference only, not a verified picture of the hull before the rename.

## Tuning pass, 2026-11-05 (the first ten minutes)

Measured headless on the floor's own log (a flawless scripted pilot, so Cerro's flying times are lower bounds; the radio
and card times are exact). Not playtested on a device.

| Beat | Before | After |
|---|---|---|
| Raiders: "Then we do it the hard way" after Refuse | 15 s | at once (a reply) |
| Raiders: Sam on the lost hold (the hit lands at +1.6 s) | 25 s | about 10 s |
| Breach card to Sam's code card (controls locked) | 32.6 s | 22.6 s |
| Breach card to the archive | 68 s | 53 s |
| "Hull reported stolen" | 91 s after the breach | 65 s |

Also: the archive's herald ("Hidden archive unlocked") now goes to the floor in the same step as the card is offered, so the card
can never open before it. To undo the breach speed-up: `delay` 3.5, `gap` 12 on `story_breach`, `CRUISE` 0.25.
