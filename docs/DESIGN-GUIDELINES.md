# Design guidelines: Neon Glass pop-ups

The rules every pop-up follows, from the owner's design guidelines v6 and
the opening chapter mockups v10 (October 2026). The master reference is the
registry update (opening sheet H). Read this before touching any panel,
card, document, toast or button inside one. The owner's source files are in
the project folder `design-guidelines/`.

## Hail cards (owner's brief and mockups, 14 December 2026)

Every card in `#comms` (the story's sheets, the Channel and Decision
templates, Ada's notes, the arcade's capital-ship hail) is one hail card. This
section wins over anything older below for those cards; the in-flight calls
(`#rd-call`) and the other screens keep Neon Glass for now.

- **Panel.** One chamfered panel (14px cuts), smoky glass (`rgba(9,15,23,.84)`
  over a 14px blur), exactly one fine line in muted teal (1.5px at `rgba(47,214,201,.55)`, brightened
  the same day so the outline reads,
  `--ngh-hail` from `tools/neon-frames.mjs`). No glow, no second outline, no
  scanlines, no moving light. 32 by 40 padding, left aligned. About 60% of a
  desktop screen wide (52% for a hostile card).
- **Header.** A mono kicker in teal (`INCOMING HAIL`, `PRIVATE HAIL`,
  `WARDEN CORE ONLINE`, or the card's status), and at its right a dull amber
  word when someone means harm (`HOSTILE`, `BREACH`), a lock on a private
  channel, otherwise a small teal pip. Under it the speaker (600) and their
  channel in slate grey (`Unregistered raider` / `Open channel`), then one rule.
  `ui/comms.ts` `hailHead()` picks the tone: `hostile`, `private`, `warden` or
  `neutral`.
- **Words.** A sentence-case title, then the words one paragraph to a line at
  1.6. Template cards show the speaker's face small beside their name; the
  story's own sheets go without, as the mockups do.
- **Faces.** Every portrait (captains and contacts, on cards, the radio line,
  berths and the close) is a call on a cheap screen: one shared look, `img.feed`
  in neon.css (colour pulled back, a touch soft, fine scan lines), set by
  `ui/art.ts`. Never style a face on its own (fresh review, 2026-12-18).
- **Answers.** Solid slate tiles (cut on the right corners): a key cap, the
  label (600) over one consequence line in slate, a chevron at the right. The
  selected one has a 4px teal bar on the left, a teal rim, a lifted fill and a
  play mark before its label; an answer that ends the run turns that bar and
  rim dull amber and is held 0.8 s. Template answers may carry up to two small
  mono chips under the line (teal what it brings, amber what it costs). The
  footer at the bottom right says `Enter to confirm` (`Hold Enter to confirm`
  on an answer that ends the run; on touch only the hold is said).
- **Colour.** Teal is the signal and the selection, dull amber (`#d9a24a`) is
  caution and threat. No red and no loud yellow on a hail card. No stats row:
  the raiders' toll is the demand and two answers.
- **Keys.** 1 to 6 answer, the arrows move, Enter confirms; the arcade hail
  keeps F and E. Escape does nothing: a hail is a decision and has no dismiss.

## One voice at a time

The owner's rule (31 October 2026, plan "WAYWARD: One Voice at a Time"): the
player is told one thing at a time, and the story is the spine. Every message
is one of four kinds.

| Kind | What it is | Pauses | Cap | Aim, first 15 minutes |
|---|---|---|---|---|
| Moment | a card: a turn in the story to read or decide | yes | 100 words (a written document 160) | 7 at most |
| Voice | a person on the radio | no | 32 words | 10 at most |
| Signal | a notice: what just changed | no | headline 3 words, reason 6 | 6 at most |
| Ambient | the objective, a hint line, the HUD | no | one line | always there |

**The radio never blocks (owner, 14 December 2026).** Radio tells the story
around what the player does; it never decides when they can do it. A beat (a
gate, a pickup, a card, a hull alongside, a Sentinel's question) moves on what
she does, never on a line being queued, said or finished. A card waits at most
for a fresh line on screen (`Floor.blocksCard`, 3 s); a story place waits at
most 3 s for its line (`World.rowHeard`). A line the story has moved past is
not said late: it goes to the log whole, marked Missed, with a dot on the log
button (`World.unheard`, `ui/heard.ts`). Nothing the player must know lives only
in radio: objectives, places, costs and facts a card or Sentinel asks about sit
on the HUD, cards, berths or the Wall. `tests/radiooff.test.ts` plays each hub
with the radio switched off and holds it to the same beats in the same time.

- **One queue (owner, 1 January 2027: "too many pop up and message and too
  much going on from one jump to the next").** In the Story past Cerro every
  message takes its turn in one queue, `src/sim/floor.ts`:
  - nothing at all for 10 s after a jump;
  - a line nobody prompted waits 20 s after the last message of any kind;
  - what answers her comes straight away, once what is on screen is read: a
    reply to a card, the line of the place she is at, the next turn of a
    conversation, what has just changed;
  - a big moment (`big`: Ada's recording, the ring, Doris's secret, Sam taken)
    has 20 s to itself, with only a fight's warnings over it;
  - talk waits for a fight to finish, however long it is;
  - a story line that has waited 40 s has missed its moment: it goes in the
    log, unsaid. A line about an event is dropped after 6 s (owner, 28 November
    2026: "voice messages are out of sync").

  None of this makes her wait, because nothing she needs is only on the radio.
  Cerro and the Arcade keep the radio and the notices on a channel each, 6 s
  between radio lines. `npm run pilot:lag` prints how long each line waited.
- **The budget.** Spacing messages out was tried six times and they crept back,
  so each system has a limit on how many it may show. A big system (a hub) has
  3 pop-ups, 1 scene at the dock, 7 radio lines, 2 notices and 1 page on the way
  out. A short one has 1 pop-up, no dock, 3 radio lines, 1 notice and 1 page.
  Warnings in a fight come on top. `tests/budget.ts` holds the table, and
  `tests/budget-first`, `-middle` and `-last.test.ts` fly the straight story and
  count. Adding a message to a full system means taking one out. The last gate
  has a limit of its own, and nothing else going on: 2 pop-ups, 9 lines, 2
  notices. `STILL` in the same file is for a change that comes in steps: lower
  it, never raise it. It has been empty since 2 January 2027.
- **Only ask when both answers lead somewhere (owner, 1 January 2027: "maybe
  it shouldn't be optional here").** A yes or no whose no means "nothing happens"
  is not a choice: it is an empty system. What a big system's person asks of her
  is simply what happens next, and the Sentinel waits for it
  (`content/favours.ts`, `HubNeed.at: 'favour'`). She can still do it badly, and
  the story goes on without that friend. Keep questions for what changes the
  story, as a Sentinel's two do, and keep "optional" for places off to the side.
- **She goes round in any order (2 January 2027).** In a big system she can see
  the places in any order, or skip them, so a line says only what has certainly
  happened. Somebody at a place asks when she is there and nowhere else, a person
  met twice says who they are once, and the page between systems thanks her only
  for what she did. Fly it the long way round (`PACING_WAYS=all`) and read the
  log before adding one.
- **What is never a message.** No line for what the screen already shows (Jump
  Gate locked, a place found, a thing taken aboard, a scan), none to say that
  another is coming, no thank-you from somebody she did not help, no remark on
  how she did something. A name with no words is not a message either.
- A conversation is one scene: a radio row `after` another radio row by 3 s
  or less (the vote at Torchwall) follows as soon as
  the line before it is read, without the gap (`scene_` lines).
- **The flight voice** (owner, 4 December 2026: radio lines were hard to read
  while playing). ADA-1 is the one voice aboard. Every radio line has a weight
  (`sim/floor.ts` weightOf), and `ui/radio.ts` draws it so:
  - `core`: ADA-1, in her ochre, with the core's lamps.
  - `story`: a person of the story leaves a message: their face (FACE_OF),
    their name, who they are in a few small words beside it ("Ossie Raine",
    "runs the ferry": `ROLE_OF` in `content/faces.ts`, or whatever follows the
    middle dot in the caller's name; owner, 26 December 2026; whole, under the
    name, where a phone has no room beside it) and, where it has
    one, the short version in their own words (`content/script/gists.ts`, 12
    words at most, `tests/gists.test.ts`). Larger type than the rest.
  - `minor`: a line said because something happened (a patrol, a mission's
    scope): small and plain, no face. What the scope shows is ADA-1's to say
    (`World.lookout`), in her ochre, once she is awake.
  - `chatter`: talk on the band: the call sign only, its words in the log.
- **Berths** (`content/berths.ts`, `ui/berth.ts`): on her way out of a hub's
  port, whoever is there has a word with her, paused, face to face: the shop
  first, then the talk, then out (owner's plan, 1 January 2027). Long talk
  belongs here, never in a run of calls and cards. If she flies past the dock
  they come out to her and it plays alongside. It
  goes on from what the radio said on the way in, never says it again and
  never sends her to do what she has done (`has`/`not` on a line). Each line
  is kept on the page under the last; Juno's are the button. A berth plays once;
  the objective names who waits at the port. Somebody can ask her something
  (`ask` on a line): her two or three answers are the buttons, side by side, in
  her own words, and there is no hint under them, because what they set is a
  promise and never a price. What she says goes on the page as hers and their
  reply follows it. A row of small lamps by the name says how many questions
  there are and how many she has answered (Oren, at the Last Toll).
- **The Board** (`content/board.ts`): a hub's dark gate has a relay, and
  the relay asks the Warden key for its reason before the charge: the
  region's question as two or three ADA-1 cards, one blank each, answered
  from what the Wall holds. Right, it wakes clean; wrong, it still wakes, but
  Wanted jumps (`BOARD_WRONG_HEAT`). Never a lock-out. Each card says so.
- **Echoes** (`content/echoes.ts`, `render/echo.ts`): as a hub's relay
  wakes it plays back the night the gates closed, once, for about 18 s: the
  recorded hulls on their paths round the relay, in one pale teal ghost light
  (additive, no lamps, never written to depth, drawn 1.8x so they read). They
  are not hulls of the fight: nothing hits them. ADA-1 says what it is at the
  first one, Halden's Reach (`aloud`); after that it plays without a word.
- **Named clocks** (`content/hubs.ts` `clocks`): in a hub, Wanted crossing
  a clock sets off what it names, with no notice: the bar shows it, and ADA-1
  names the next clock when asked while Wanted climbs (owner, 31 October 2026:
  no text by the bar; 1 January 2027: fewer notices). Only the port shutting is
  told, because she may be on her way there. The warship's clock brings
  one of Custody's captains within 40 s, never into the middle of a favour or
  along Oren's lights; the last shuts the port (no docking, no respite) until
  Wanted falls under half. Calloway never comes off a clock: she is met four
  times, and her ship is there to see (`sim/patience.ts`).
- **The stand-off** (`sim/standoff.ts`, the Scrapgate): the one decision she makes
  with the ship and not on a card. Three patrol ships tell her to cut her
  engines. The title says what she can do ("Stop, run or shoot"), the line under
  it what happens ("Cut your engines, or they'll come after you"), and a bar runs
  down while the engine is lit; once they are aboard it reads "Hold still" and
  counts the other way. Dull gold, never red, until somebody shoots. Nothing else
  is said while it lasts.
- **Capture** (`content/capture.ts`): a capture on the road is not the end. The
  wreck screen says she was held; the system starts again from its arrival
  with Calloway's questions first: give up the Cyrite and go quietly, or say
  nothing and fly back in with the cutter's clock already run.
- **Episodes** (`content/chapters.ts`): a hub's arrival title card holds a
  little longer and shows the region's question under the name, in place of
  Juno's line (the cold open). As she jumps out of the hub, a chapter close
  shows between the two systems: her own answers to the relay and how it took
  them, who stood with her, and what comes next with its question. One button,
  "Fly on". It shows once, and never over a flight (25 December 2026).
- **The page between two systems** (`ui/close.ts`, 2 January 2027): every system
  ends on one. A hub's is its chapter close; a short system's is one of Ada's
  memories (`content/memories.ts`): her picture fills the screen behind a
  shade, then what it is called, who kept it, 80 words at most in five
  paragraphs, and where the road goes next. It fits a 568x320 phone without
  scrolling, button and all (`tests/memories.test.ts` holds the lengths). It is
  the place for anything worth reading slowly: if a letter is opening over the
  flight, it belongs here.
- **Ask ADA**: Q in flight, or a tap on the objective on touch. ADA-1 answers
  at once with the objective and what the Wall still lacks (the region's
  question in a hub; `sim/ask.ts`). She only says what is already on screen.
- A radio line rises into place in its speaker's colour and fades only at the
  end of its own time: 3.5 s plus 0.4 s a word of what is shown
  (`lineSecs`); a notice 5 s, one at a time. Talk waits for 6 s of calm after
  a fight, so it is never read under fire; a line the fight itself makes goes.
- **The radio log**: the last twelve radio lines and story notices, newest
  first, on the pause card's log face (`ui/heard.ts`). L in flight opens it;
  touch has the log button on the card. Nothing lives only in a line that
  flashed by (owner, 22 November 2026: messages were "super quick").
- What lasts is Ambient: the pursuit in days, Wanted, the recovery's status.
  One-off explainers (Wanted, the launcher) are hint lines under the
  objective, never pop-ups.
- No filler (chatter, weather desk, traffic advisories) before the first
  chapter is over.
- `tests/floor.test.ts` and `tests/caps.test.ts` hold these.

A Moment is drawn in one of three templates (`ui/comms.ts`), all Neon Glass:

- **Document**: a written message. One quiet line on who wrote it and who kept
  it (no labels, so each part reads by itself: "A note from Ada Aster"), the
  writer's paragraphs and sign-off, one action. ADA-1's two cards (her wake
  and her question at the Last Toll) use it without that line. Ada's memories
  are pages, not cards (above).
- **Channel**: a person speaking. Their face, name and channel, a title, then
  their words. Any card from someone with a portrait.
- **Decision**: a situation. A title and its words, the read (strength,
  intent) as rows. Amber `HOSTILE` when someone means harm; an ambush drains a
  thin amber bar under the header.

All three are hail cards (see the top of this file).

Every answer on a Channel or Decision has one consequence line (its sentence,
then the odds or the risk) and at most two chips under it: what it takes,
then what it brings, trouble first. An answer the ship cannot give yet is
dimmed, with what it needs as its chip. A Signal is always the one alert
plate (`ui/notify.ts`). The opening's sheets (A to J) keep their own layout,
and a job offer keeps its approved card.

**In step with what is happening** (owner, 24 November 2026). A line is said
before the thing it talks about, never after. A hull keeps station ahead of
her until its hail is heard (`StoryPlaceDef.hail`), then comes alongside. A
line a place waits on is a cue (`sim/script.ts` `CUES`): it goes next, ahead
of the queue and a card's quiet. What it says is coming comes once the line
has been heard for 2 s (`World.rowHeard`). A notice raised by coming near
somewhere goes out of date like the ship's own. `tests/insync.test.ts`.

**An open gate waits for nobody** (owner, 28 November 2026), so a line meant
for the last seconds of a stop is mostly flown out on: eight of them had never
been heard in eighteen flights (25 December 2026). Say it on the way in. What
must be said as a card closes, or as she arrives, is a row with `cue: true`: it
goes next, as a place's line does. `cue: 'now'` goes out at once and runs over
the jump (Sam's last words at the Narrows). `tests/storyflow.test.ts`.

## The look in one line

Clean code edges on an Apple-glass body: a dark teal glass that blurs the
world behind it, a crisp neon rim with a tight glow, a hairline inside the
rim and faint static scanlines. Never a wide,
soft, hazy glow. If a screenshot shows a halo around a corner, it fails.

## The material (`src/styles/neon.css`)

Built once; screens pick a role and never restyle it. `neon.css` loads last
so it wins over each screen's older frame. Corners are chamfered, never
rounded (owner, 23 October 2026).

| Layer | Value |
|---|---|
| Backdrop | `blur(18px) saturate(160%)` (10px on phones) |
| Fill | `linear-gradient(180deg, rgba(12,28,38,.80), rgba(8,20,28,.76))` |
| Scanlines | 1px every 4px, 2% darker, static |
| Sheen | one top-left diagonal, white 3% to 0 over 45% |
| Inner light | `inset 0 0 26px` halo at .18, 1px top highlight |
| Rim | 2px, role colour, just outside the edge |
| Glow | 2px blur at .8 and 6px at .35 along the rim, nothing wider |
| Hairline | 1px, halo at 35%, 6px inside the rim |
| Brackets | none: just the box (owner, 23 October 2026) |
| Corners | 45° cuts: 14px panels, 10px cards, buttons, rows and thumbnails (7px on registry thumbnails) |
| Padding | 32px top and bottom, 40px sides on panels (20×24 on cards); 16px between blocks. Phones: 18×26, 14×18, 10px; on one screen at 568×320, so two-panel and stacked sheets go to 10–12×18–22 and the sheet keeps a 6px edge |
| Width | as wide as the content needs, up to the layout's limit; the pause menu has its own layout (below) |

How it is built: a chamfer cannot come from `clip-path` alone, because the
clip would cut the glow. So each panel has three layers:

- the element's **border image**: the rim and glow as a nine-slice
  SVG, drawn outside the box, so corners keep their size and edges stretch;
- `::before`: the **glass** (fill, scanlines, sheen, blur, inner light) clipped
  to the chamfer, with the hairline as its own border image;
- `::after`: the **edge light** (see Motion), masked to the edge band.

The SVG frames come from `tools/neon-frames.mjs`, which writes
`src/styles/neon-frames.css`; change a cut, colour or glow there and run
`node tools/neon-frames.mjs`. Never hand-edit the generated file.

A panel never scrolls itself (its glass layer would scroll away): when it is
taller than the screen, the sheet behind it scrolls instead. Nothing inside a
panel may set its own rectangular background; put it on `::before` or use
nested glass.

**Exception: the Course** (`#course`, the road's jump chart; owner's mockup 14 November 2026). It is a full screen the
player plans on, not a pop-up, so it has no Neon Glass frame or glass: a dark field with thin teal corner brackets, and
a plain dark panel for the next stop. Its colours still come from the tokens. See `docs/CHART.md`.

**Exception: the start-up screen** (`#calib`, `ui/calib.ts`; owner's brief 28 November 2026, mockups and polish brief
29 November). The canopy's optical calibration on every launch, not a pop-up: the ship's navigation preparing a jump. The
title's art, alive but restrained (a slow drift, station lights that flicker now and then, the engine breathing, a little
dust), under a soft dark pool; thin rounded corner brackets (no box round the screen), the name with its connector top left,
a Loading light top right. At the centre the aperture: a progress arc filling amber to cyan with a running highlight and a
lit leading edge, a cyan segment turning the other way, ticks pulsing on their own beats, a slow sweep, a breathing
flight-path marker that surges at each stage. Then the wordmark, the stage, the rounded gauge with a light running along it,
and what the ship is doing. Along the foot: the motto, the onboard computer's tip card (category, line, and the key, pad
button or touch mark for the player's controls; it turns every few seconds) and the busy bars. **The gauge is honest:** each
stage is a real step (shaders linked, warm rounds drawn, the governor's verdict window, the screen's least time) and nothing
climbs on a timer; before the first step reports, the gauge shows an idle shimmer. Rounded here, by the owner's mockup,
unlike the chamfered pop-ups. Up at full strength the moment the title goes, so the game never shows before it. Each moving
part keeps its own pace; only transform, opacity and a stroke's dash move, the turning parts on layers of their own, and
every animation runs only while the screen is up, since it runs while the game measures its frames. With reduced motion
nothing turns, drifts or pulses. No sound: the game has none.

Classes: `.ng` is a panel (every `.sheet > .panel` and the
job call get it automatically; the pause menu is styled in `pause.css`); add `.card` for a small one. `.ng-n` is
nested glass for buttons, choice rows and thumbnails: the same chamfer and
rim at 1.5px, a smaller glow, its fill in the frame, no blur of its own.
Hover and focus brighten the glow and tint the fill, pressed tints it more,
`dim` is the quiet row. Add `ochre` or `red` for the role.

## Roles

| Role | Rim | Halo | Use |
|---|---|---|---|
| Cyan (default) | `#B4E4EE` | `40,150,190` | Systems, radio, documents, Work Bay, archive |
| Ochre | `#FFDEA0` | `210,140,40` | WAYWARD identity, ADA-1 (the `core` caller: a ring-of-lamps core pulse where signal bars would be), Sam's private channel, Take the helm, a Lane Control status |
| Red | `#FFBEB9` | `210,60,60` | Breach, threat, Refuse, debt, a run that ends |

Add `ochre` or `red` to `.ng` or `.ng-n`. A sheet in the `alert` state is red.
On a hail card in `#comms` the role only picks the header's tone: the frame is
always the one teal hairline, and red reads as dull amber (14 December 2026).
Unknown callers keep a white status dot until combat makes them hostile.

## Colour tokens

Every colour comes from the `ui` list in `brand/system/tokens.json`. `npm run tokens`
writes it to `src/styles/tokens.css` as `--name` (hex) and `--name-rgb` (for
`rgba(var(--name-rgb), .4)`); `src/ui/palette.ts` reads the same list for canvas
and SVG. No stylesheet or `src/ui` file repeats a colour as a literal (a test
checks), so a new colour is a new token with a `usage` line, only when none fits.
Gold is caution, red is threat, blue is the player, teal is information.

## The world's colour and the HUD (owner, 2026-11-01)

The game no longer drains the world to keep colour for the signals. Each system
has a bold sky of two colours, a big planet with a glowing edge, a warm sun and
its own colour mood (docs/SKY.md). The HUD guards itself instead:

- **Dark pools.** `#hud::before` lays four soft dark corner pools under the
  HUD's corners (no blur, no edge). Text on the HUD sits on one of them or on glass.
- **Red is still only threat.** No sky, planet, haze or grade is red or red-led;
  a warm sky leans amber or rose, never alarm red.
- **Signals stay readable.** Blue, teal, gold and red on the HUD are checked on
  the brightest sky in the review world (`?dev`), at desktop and phone sizes.
- **Moments, not pop-ups.** A jump arrival's title card is a film title: no box,
  a feathered halo, low in the middle under the ship, gone in about eight seconds.
  It has a kicker, the name and one line under it at most (a hub's question, else
  Juno's line, else what she got away from, else the scan), and no picture behind it.
  While it is up the rest of the HUD steps back (`:root.arriving`) and the system is
  not named a second time in the log; a fight brings the HUD back at once. While it
  and the camera's sweep play, nothing else speaks: every other line, card and call
  waits (`FLOOR.arrival`, 9 s). The sweep opens low and round to the side, on the
  side the field leaves open (`Sector.openArc`), so it looks across at the new sky.

## Type and contrast

- Space Grotesk (one variable file, 300 to 700) for headings, labels, actions
  and sentences; Share Tech Mono for numbers and codes. No Barlow, no
  Rajdhani, no other faces. Space Grotesk is wider than the old condensed
  face, so check long lines and 568x320 phones for overflow.
- Uppercase for structure, sentence case for anything spoken.
- WCAG AA on the composited glass over dark space and bright scenes: text
  4.5:1, large text and rims 3:1. The dimmest text on glass is `#A9A89C`
  (`--ink-2`); never `#757A74`. Lighten text before brightening glass.
- Phones: 40px touch targets, 10px smallest text.

## Choices (v0.1, owner, 2026-11-02)

Hail cards in `#comms` follow "Hail cards" at the top instead (14 December 2026).
This still applies to the in-flight calls (`#rd-call`) and every other pop-up that asks the player something. Space Grotesk and Share Tech Mono, as above.

- **Only the panel glows.** A choice is a solid plate: 1px hairline, no glow, cut 10px on two corners (top-left and
  bottom-right), the edge a layer behind the fill (not an inset shadow). Key caps and tags use a 5px cut.
- **Types.** One primary per pop-up (blue fill, on-blue text), the rest secondary (glass-ink plate, hairline at about
  22%). Irreversible (ends the run, loses cargo or money for good) is a secondary plate with a red edge and a red
  outcome tag, and the key is held 0.8 s (a red fill sweeps across; letting go cancels). Never filled red at rest.
  Unavailable: dust text and a caution tag that says what is missing. A link to a document is text with an arrow
  under the facts, not a plate. A risky choice is not an irreversible one: Refuse and fight can be primary.
- **Anatomy.** Key cap (40px, mono 18px), label (600, 19px, sentence case, verb first), one consequence line (14.5px,
  ink-2), an optional outcome tag (11px caps, one or two words). At least 64px high, 10px apart.
- **Keys.** 1, 2, 3 in the order shown, Enter confirms the focused one, a hint row under the choices. Exception:
  calls that ride along in flight (job offers, hails) keep Y, U and N, because 1 and 2 fire the lasers and torpedoes.
- **Order.** Header (situation chip in the rim's colour, who is speaking), title (sentence case, 26-30px), body,
  facts row (2-4 numbers for this decision), choices (primary first, irreversible last), key hint row. 640-720px wide
  on a desktop, 32px each side. Two panels: the one waiting for an answer keeps the rim, the other fades to 60%.
- **Words.** Labels are verbs. Never a placeholder ("Nothing", "Not fixed", "Unknown"): hide the field or say what it
  means ("No deadline").
- In code: `ui/comms.ts` `plate()` and `hold()`, the hail card block at the end of `neon.css`, `ChoiceDef.end` and
  `.tag`. The raiders' facts row is gone (14 December 2026).
  In-flight calls (job offers, demands, plain hails) use the same plates through `#rd-call#rd-call .rd-c`. Not yet moved
  over: the registry card (no longer shown in the opening).

## Fallbacks

- No `backdrop-filter`, or reduced transparency: an opaque `rgba(8,13,14,.92)`
  body with the same rim and glow.
- Reduced motion: no animated glow, sheen or reveal; the same final state at once.
- One blurred backdrop per open stack. Calls that ride along while flying
  (the job offer, radio calls) skip the blur: a live blur over a moving scene
  hitched on phones.

## Patterns

- **Header:** a signal trace, the source in spaced capitals, a status dot and
  word on the right (or a boxed `Read only` on a document).
- **Choices:** a numbered row each (01, 02): label in capitals, the
  consequence under it. Numbers are choice indices, not key bindings; the
  number keys, arrows, Enter, a pad and a tap all reach them.
- **Documents:** opened on request from an `Open` row, shown in place of the
  card, never beside it, with one `Close` back. Ruled, aligned figures; no
  invented serials, dates or itemisation.
- **Money:** credit reads `20 CR`; a projection is never a balance and a debt
  is never netted against it.
- **Inside a panel:** thin rules; a speaker's lines run as one block of text
  with no left bar (the owner, 23 October 2026). No extra neon on every region. Glow only where it means something.
- **Job offer** (`#rd-call.job`, the owner's approved layout, 24 October 2026): one
  frame; the header across the top (`JOB OFFER` in capitals, the caller quieter,
  signal bars; no priority stamp); then the title, description, a terms strip
  (time limit or requirements, reward) and the answers on the left (about 62%),
  and the job's own picture on the right (about 34%), whole (`contain`), never
  cropped. No picture: the words take the full width. Title and answers are
  sentence case; every word on the card is white, colour stays on the rims.
  Answers keep their real keys (Y, U, N): a square key, the action, then one
  quiet line of what it means joined by a middle dot, never outlined chips; a
  fact the terms strip states for that same answer is not repeated. Only the
  answer Enter takes has the amber rim and fill. The HUD steps back while it is
  open. A phone on its side drops the picture and sets the answers beside the
  words. Other radio calls keep their own smaller card.
- **Job postings** (`#port-jobs`, 2 January 2027): a page of the dock's own panel, under the same picture of the place, in
  the dock's style (`dock.css`), never a pop-up over it. Two notes side by side at most. Each reads down in one order: the
  kind of work and how far it is, its name, who pinned it up, what they wrote, what it pays (and takes, in gold if she is
  short), one button. Taking one goes straight back to the dock with the way out lit; handing one back stays on the board.
- **Demand** (`#rd-call.demand`, the owner's mockup, 25 October 2026; a card with a
  `demand` line, today the patrol's Net sweep): who is asking, what they say in
  white, what they want in one amber line, then the answers side by side. Each
  answer is its label and one line: what it does (teal good, red bad) and what it
  costs (amber), e.g. `Patrol leaves · −3 Cyrite`. The world waits for it, the
  HUD steps back and the target labels go. A phone on its side puts the answers
  beside the words.
- **Hail card arrival** (`#comms`): it arrives with opacity and 6px of movement over 200ms and leaves
  with a 150ms fade (`CommsPanel.fade`, `.out`); with reduced motion there is neither. A fading card is
  already closed: it takes no input and the next card may open. Keyboard, pad and tap answers all keep the
  400ms guard and ignore held keys, so one press never answers two cards. The old story card panel
  (`.panel.comms`, the arcade hail's last user) was removed on 14 December 2026.
- **Centre notices** (`#notice`, `ui/notify.ts`): compact dark plates, up to 360px wide, an
  accent bar (red denied, gold warning, teal arrival, green done: a job finished and paid, six seconds) and a sentence-case line plus one
  quiet reason. One at a time; the rest wait in order (a denial goes first), and only
  a backlog of eight sends the oldest to the corner log. Five seconds each, no input.
  Low-centre like the zone notices before them; on a phone on its side they sit between the
  stick and the buttons. They do not touch the HUD or the alert corner.
- **HUD is not a pop-up:** instruments, objectives and the low-centre notices
  keep their thin lines and restrained glow (`docs/DESIGN.md`).

## Motion

From the owner's ambient motion and incoming-transmission rules (23 October 2026). Text and panel geometry never
move; only the glass and the edge light do. Motion never changes the reading area's brightness, so the contrast
above still holds.

| Effect | When | How |
|---|---|---|
| Signal bars | Every transmission (story cards, sheets, the registry, radio calls) | Four bars in the header fill one by one over about a second, then hold, full |
| Reflection | Once as a pop-up opens | One faint diagonal glint, masked to the 12px edge band outside the text (7px on phones) |
| Edge light | The one loop | A short highlight runs along part of the top edge for about 3.5s every 14s, starting 3s after opening |
| Ring | A message that replaces one still on screen | One thin ring from the bars (the antenna), once; the bars stay full |
| Bearing | Sam's private channel only | A dotted line draws once from the panel's corner toward his bearing (047°, `SAM_BEARING`), then fades; the header's `RX 047°` settles its digits |
| Press | Buttons and choice rows | A brief brighten inside the button, the glow no wider than on hover |

- Arrivals fire once per message: `src/ui/arrive.ts` marks the pop-up `data-rx` (fresh) or `data-ring` (it
  replaced an open one) for a moment. A redraw, such as opening a document, never replays them.
- Nothing from an arrival is brighter than the rim. Nothing moves under body text.
- Forbidden: hazy or blurry corner glows, falling code, bouncing, pulsing panels, continuous shimmer, anything
  behind the text. The old breaking scanline (`.wear::after`) is off on every pop-up for this reason.
- Reduced motion: nothing moves; the bars are simply full. A hidden page pauses everything where it is.
- A new card that speaks over the air takes the bars in its header (`bars()` in `arrive.ts`, or the
  `.rx-bars` markup). A private channel takes `rx` (its bearing) on its `CardDef`.
- Left out, though the rules allow them: the static settle (a speckle on open) and edge ticks.

## Where it lives

| What | Where |
|---|---|
| Material and the opening's sheets and registry layout | `src/styles/neon.css` |
| Chamfered frames (rim, glow, hairline) | `tools/neon-frames.mjs` writes `src/styles/neon-frames.css` |
| Sheet and registry drawing | `src/ui/comms.ts` (`sheetView`, `drawSheet`, `drawReg`) |
| The rename reveal (lock lifted, ochre sweep, camera arc) | `src/render/reveal.ts`; the sweep in `src/render/wayward.ts`, the arc in `src/render/camera.ts` |
| Arrivals (signal bars, ring, bearing line) | `src/ui/arrive.ts`; the motion CSS is the last part of `neon.css` |
| Card fields (`glass`, `status`, `hero`, `quote`, `note`, `letter`, `doc`, `side`) | `CardDef` in `src/sim/comms.ts` |
| The opening's copy | `src/content/story.ts` (Act I) and `src/sim/contract.ts` (ledgers) |

## Checks for every UI change

Screenshots at 1600x900 and 568x320, English, every changed pop-up next to
the mockup: rim, tight glow, see-through glass, role colour, no
clipping, every answer reachable on the phone. For motion, sample the animations at fixed times
(pause them and set `currentTime`; headless frames are too slow to catch them live) and check once with reduced motion.

## Never squished (13 November 2026)

- Answers keep their chips on their own line under the words (phones on their side keep them at the right), so a title never wraps in a narrow column.
- A card's picture shows only from 1100px wide and 640px high; below that it goes before the text column is squeezed (the text column is never under 520px beside a picture).
- On a short screen the card tightens (padding, answer height) so the last answer stays in view; phones on their side hide the title and show the hint only on the chosen answer.
- The chosen answer on a hail card is the teal bar and rim on a solid slate tile, never a pale fill (14 December 2026; it was the job offer's amber rim).
- An open card hides the pause card behind it, so nothing shows through the glass.
- A message someone hands over (the order) is one card: the speaker's line leads inside it, no second card below.

### A shut Jump Gate says why

The HUD's gate line (`world.gateWhy`) always names what the player does next: fly to the relay mast, wait for a named caller, clear the hostiles or hold still so that call can come (a card never opens over a fight, mining or tight flying), or wait for a countdown. It never says only that "a call is coming". `tests/gatecall.test.ts` plays every road stop in the chart to a shut gate that opens once its call is answered.

## The pause menu (29 November 2026)

Built in `src/styles/pause.css`, in the start-up screen's language: deep see-through navy, thin cyan lines, amber only for the way back into the game, almost no glow. The owner's mockup was inspiration, not a spec.

- The live game stays visible: a light left-to-right shade, no blur. The HUD steps away while the menu is up.
- Frame: four corner brackets, WAYWARD at the top left, a Paused pill at the top right with a slow amber dot, the start-up motto and bars at the foot.
- Left: the title (Paused, or Survive before an Arcade run), "Wayward // Campaign" or "Wayward // Survival", then Resume (amber; Begin before an Arcade run), Settings and Exit to menu (it saves the journey in the Story). Photo mode and the radio log are small links under them.
- Right: one glass plate with three faces, Objective, Settings and Radio log; Settings and the log swap into it with Back. The Objective face shows only real data (`ui/briefing.ts`): in the Story the goal, the stop's brief, Here, Next and Behind you, jobs and the ship's line; in the Arcade the goal, a line on what is happening, This run, Cyrite collected, Hostiles (a count, amber in a wave, red with a capital ship), Your best and Next refit. Under it, the controls for the player's device.
- Foot: one tip card from `content/tips.ts`, chosen for the mode and device (`ui/tipcard.ts`, shared with the start-up screen).
- Phones on their side (max-height 520): narrower nav, the plate fills the height and scrolls, settings go to one column, the motto and bars drop.
- Touch: the nav and the plate each scroll under a thumb (`touch-action: pan-y`; the page itself takes none), and the nav fades at its foot while more lies below. Only a still tap on the shade round them steps back a face or resumes; taps and drags on the menu, the plate, the tip or the Paused pill never do (19 December 2026).


## The wreck screen (29 November 2026)

After a wreck, once the drift scene ends (`ui/wreck.ts`, `src/styles/wreck.css`): the pause menu's frame, foot and buttons over the wreck's picture (`debrief/adrift`, `debrief/lost`), or the live world without one. No chart, since there is nothing to choose.

- Top right: the stores the tug left her (Cyrite, supplies, hull; no jump fluid), low in gold and critical in red.
- Left panel: a warning mark, the wreck count and region, the title (Adrift, or Total loss), what happened in the journey's own lines, the wrecks left as a rule, then Fly on (amber; Restart this region after a total loss) and Save & exit.
- Adrift is caution (dull gold mark and rule); a total loss is threat (red); the last wreck's warning is red too.
- Phones on their side drop the sub-line; it fits 568 x 320 without scrolling.

## The run complete screen (30 November 2026)

At the end of an Arcade or Survival run (`ui/panels.ts` SummaryPanel, `src/styles/runend.css`): the pause menu's frame, foot and buttons over the wrecked Wayward (`debrief/breach`; `debrief/castoff` after an escape). No run report, tiles or charts.

- Left panel: a red striped Hull breach mark (teal Escaped after a lane escape), the title, the cause, then the score as the one big number with the personal best beside it (gold with a New best pill when beaten).
- Under it one line of time survived, refits and kills, then the ship it became in teal, then any unlocks.
- Play again (amber, full width), then Settings and Exit to menu. Settings lends the pause menu's settings face to the panel; Back or Escape returns.
- The difficulty sits in the top-right pill; a tip runs along the foot.
- Phones on their side put the three buttons in one row and hide the unlocks; it fits 568 x 320 without scrolling.

## Story places answer her (17 December 2026)

Every story place runs Approach, Recognition, Interaction, Response, Result, Next step (owner brief, 17 December 2026; audit
https://claude.ai/artifact/Tn9WvvT898fXJii1ue74yw).

- **Recognition.** Flying within `FOUND_R` of a fixed place raises one teal notice: its name and its `found` line.
- **Nothing vanishes.** A fixed place (wreck, relay, lamp) stays in the sky once reached, spent (`World.spentPlaces`,
  rebuilt from flags on load). Only pickups come aboard, and ships leave by jumping (`hullJumped`), never by being deleted.
- **The response comes there.** A card earned at a place, or set off by the answer to the card before it, opens at once, not
  behind a fight or the 20 s card gap. If a fight holds it, the objective's sub-line says who will call (`World.callDue`).
- **Heard where it happens.** A card of this stop that is due opens at the Jump Gate before the jump; notices and radio about
  this system are not carried into the next (they go to the log as Missed).
- **Next step.** A job that is done says how to finish (a survey: fly clear of the pull); a follow job says how close she is.
- Kessler's Wreck: Dov asks at the dock, she keeps Custody off while he cuts, the recorder comes across (`bk_recorder`), Ada's
  recording plays there. The pilot `tools/interaction.pilot.ts` logs silence, removals and stalls per stop.
- **Flown back past** (18 December 2026): a spent place names itself close by with what came of it (`StoryPlaceDef.spent`, a
  site tag); so do a hub's sights (`Sight.tag`) and each dead gate, which also leaves one quiet line in the log (`World.logged`).
  A hull that works a place (`StoryPlaceDef.crew`: Dov's tug) stands by it and stays. ADA-1's first Thren card waits 8 s after
  another card is answered.
- **No main beat on a clock** (24 December 2026, story in places plan): a main beat's chain starts at a place, a flag she set or
  the arrival, never the first calm moment; inside a hub area the area is the place (`tests/beats-placed.test.ts`).
- **Show, then say.** Cerro shows a hauler the raiders emptied on her way to the Work Bay (a sight, `look: 'raided'`) before Sam
  says why she needs the launcher.
