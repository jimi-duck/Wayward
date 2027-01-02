# Copy

Rules for every line the player reads. The game is English only (German was
dropped on 4 December 2026): human, British and informal.

## Tone (owner, 26 December 2026)

The newest rules. Where anything further down differs, these win. The owner asked for informal, easy copy:
colloquial British with some slang, nothing confusing or overly sci-fi, and every part of the story properly
introduced. Story and game may change to make the words make sense.

- **Say it like a mate would.** Short sentences, contractions, everyday words. If a line only works as science
  fiction, find the plain way to say it: "a machine for shutting gates", not "a field projector".
- **Slang is light, and you can guess it.** Mate, love, duck, reckon, sorted, dodgy, nicked, leg it, knackered, ta,
  cheers, kip, cuppa. One bit to a line is plenty. No swearing. It never hides what to do next.
- **Everyone gets their own share.** Sam, the miners, the gangs and the Sentinels use the most. Governor Calloway,
  Commissioner Thane, official notices and the HUD use none: plain and a bit formal. The Voice talks in capitals and
  means every word exactly.
- **Introduce it where it's first met.** The first time a name or an idea turns up, that line (or the one before it)
  says what it is: "That's Custody: government police, with warships." It only counts if the player sees it, so in the
  short version of a radio line (`script/gists.ts`, `script/short.ts`), on the face of a card, or in a berth scene. Not
  in the log, and not behind the card's (i).
- **`tests/introduced.test.ts` holds the list:** every name, where it is explained, and nobody saying it sooner. A new
  name needs a row there.
- **A message says who's talking.** A few words sit beside the name ("Ossie Raine", "runs the ferry"). They come from the
  caller's own name after the middle dot, or from `ROLE_OF` in `content/faces.ts`.
- **One person, one face.** A card or a radio line shows the picture that goes with the name (`faceOf` in `content/faces.ts`), and the
  words match it: Ossie Raine is "she". `tests/faces.test.ts` holds this.
- **Names that share a place don't look alike.** No Dot beside Dov, no Vera near Varo. Check a new name against everyone in the same region
  before it goes in.
- **A goal says who somebody is:** "Meet Ossie Raine, who runs the ferry", never "See Ossie Raine's map" before they've
  spoken.
- **A card calls a ship part what the bay calls it:** Jammer, Fake ID, ore rig. Don't write "Needs a jammer" in a hint.
  A locked answer already says what it needs, under the hint (`choiceView` in `sim/comms.ts`), and an open one needs nothing.
- **Fewer things to learn.** If an idea has a plain name, use it and drop the special one:

| The player reads | Docs, code and older copy say |
|---|---|
| the government | the Continuance |
| the lockdown, or the night the gates shut | the Severance |
| the outer systems, or out here | the Scatter |
| the Promise | the Gate Covenant |
| the Night Shift (a pirate radio show; Doris hosts it) | the Lantern |
| the Sentinel, or its name ([SENTINELS.md](SENTINELS.md)) | gate mind, relay, mast |
| a gate pass, called a Charter | Chartered, Bonded, Merit Grant |
| Custody, or the Governor's people | the Net, the Offices of Peace |
| gangs, pirates, raiders | the Gutter, picaroons |
| the Dust Traders | the Guild |
| a mining town | Holdfast |
| a ship ("hull" is only the part that gets hit) | hull |
| papers, ID, ID signal | registry, transponder |
| Fake ID, ore rig (ship parts) | spoofer, tractor beam |
| a scrapper, a map-maker, a factory | salvor, chartwright, foundry |
| little Thren | motes |
| patrol ship, jump blocker | picket, cutter, interdictor |
| the file, evidence | the archive, the Wall |

"Lantern Mile" is still a place: a mining claim, all lit up. Ids and flags keep their old names (`lantern`,
`relay_halden`), so saves carry over.

## The rules

- **Clarity first.** In the HUD, chart, menus, tutorials and choice hints, say
  what is happening or what to do before adding atmosphere.
- **One main action per line.** Labels are short and scannable. Extra context
  goes in the hint.
- **Choices are actions.** The label names the action (`Jam the patrol`,
  `Decline`). The hint gives the key cost, requirement, risk or likely result.
  No `Go` or `Do it` where a clearer verb fits.
- **Be honest about consequences.** Name costs, time limits, required modules
  and real risks. Never promise a result that may not happen.
- **Concrete outcomes.** `The scan is logged and sent to Custody`, not `Bad
  result`.
- **Lean HUD.** Short labels and brief status messages. No repeats of what is
  already on screen. Full sentences for tutorials and story scenes.
- **Two voices.** Interface copy is direct and neutral. Dialogue can be terse,
  warm or strange but must read clearly the first time. Calloway is controlled
  and human, frontier characters plain and distinct, the Voice precise and
  literal, the Thren strange and not explained early.
- **People talk like people.** Down to earth, never like a machine. Everyone
  who speaks uses contractions (I'm, don't, you're); only the Voice, the Thren
  and a locked-down Sentinel sound mechanical. Friends say Juno's name and a word of
  feeling where it fits ("I'm sorry", "hang in there"); no report-speak ("I
  suggest fitting torpedoes"). Sam's code card, in the owner's own words, is
  the reference voice. Official notices stay formal but plain: whole
  sentences, no stacked nouns ("The vessel will be recovered and impounded").
- **Respect the player's time.** Short sentences, active voice, familiar words.
  No filler, repeated warnings or unexplained abbreviations.
- **Consistent terms.** Cyrite, supplies, work bay, Custody, the Voice, the Thren, Sentinel,
  Jump Gate (always these two words, capital G: never "lane entrance" or "lane mouth"; Lane Control and the shipping
  lanes keep their names). Cyrite is what is found and the money. Jump fluid is only the old chart's fuel
  ([ECONOMY.md](ECONOMY.md)): the Story never mentions it. There are no chits, and no Krail in anything the player reads.
- **Sentence case** for messages and descriptions. Title case only for proper
  names and named story content.
- **Punctuation by function.** Short labels and one-line status messages need
  no full stop. Dialogue and full sentences are punctuated normally. `·` only
  joins compact status pairs.
- **British English** (`favour`, `colour`, `authorise`).
- **Keep tokens exact:** `{name}`, `{n}`, `{times}`, `{#}`.
- **Easy to follow.** One idea per sentence. An everyday saying is fine when the line makes it plain ("It's put the wind
  up all of us"); a pun never carries the meaning.
- **Target.** A new player quickly knows what is happening, what they can do,
  what it costs, what might go wrong and what happens next. Mystery belongs in
  the world, not in the controls.

## The owner's voice (28 November 2026)

The owner wrote ADA-1's wake and the first relay's lines (`story_wake`, `CORE_FIRST`, `CORE_SHIPS`) as the
pattern for every card and radio line in the Story. What that copy does:

- **Says the why.** A line tells what is happening, why it matters and what it means for Juno, in whole sentences.
  It names who did what and when ("Their Sentinel saw the Thren coming and sent a warning.").
- **People talk to Juno.** By name, warmly or not; feeling shows.
- **The world is concrete.** The government, Custody, the outer systems, the Jump Gates: named, never hinted at.
- **Tension in the moment.** A line under fire says what is coming and what to do.
- **Jump Gates, never lanes.** Travel is by Jump Gate. The Last Lanes keep their name.

The caps were widened for it. Reading caps (`tests/reading.test.ts`): a paragraph of a card 50 words, hint 19,
label 8, win 16, lose 13, read 14. One voice at a time (`tests/caps.test.ts`): a radio line 32 words, a card's
text 100 (a written document 160), a notice's headline 3 words and its reason 6. One of Ada's memories is a page of 80
words at most, a paragraph 34 (`tests/memories.test.ts`); what does not fit is kept for the evidence file. The middle dot does
not count. Short is still fine where the moment is short.

## ADA-1's voice

Plain and dry, kind underneath. "I", sentence case, contractions; never capitals (those are the Voice's). "Juno",
never "pilot". 32 words a line, two a stop at most, never in a fight and never before the stop's own card; she never
names a button. Her habit changes over the road: "Ada used to say…", then "I used to think…", then "I don't think Ada
would agree with me." Ada is "grandmother", never
"Gran". `tests/core.test.ts` holds the rules.


## Copywriting guide (owner, 5 December 2026)

The owner's own guide, written with their edit of the Reach and Marches copy, kept as they wrote it. It wins over "The
rules" and "The owner's voice"; "Tone" at the top is newer and wins over this (light slang is wanted now, and some of the
"important terms" below have plain names).

Use this guide when writing or editing player-facing text. The aim is to
make the story easy to follow while keeping its atmosphere and
character.

### The voice

- Write in natural, everyday British English.
- Keep sentences short and direct. Use contractions where they sound natural: "you're", "we've", "don't".
- Prefer familiar words over technical or poetic ones. Say "ship" rather than "hull" unless the distinction matters; say "message" rather than "transmission" when that is all the player needs to know.
- Don't force slang, jokes or a strong regional accent. Characters should sound like people, not like a style exercise.
- Keep each character's personality. Sam should be clear and reassuring; Ilse should sound practical and quietly determined; Hester should be direct and grounded; ADA-1 can be precise and slightly dry; Calloway should sound calm and in control.

### Make the situation clear

- Tell the player what is happening, who is involved and why it matters.
- Put the useful information first. Add atmosphere after the player understands the point.
- When introducing a group, place or term, give enough context to understand it. Don't assume the player remembers a name from several systems ago.
- Avoid vague phrases such as "the Net is spreading", "the books can travel" or "the relay wants a reason" unless the surrounding line explains what they mean.
- Use concrete language for objectives. Prefer "Find the Drift fleet" to "Find the Drift"; prefer "Find out who signed the order" to "Find the hand".
- Don't make the player decode a metaphor to understand what to do next.

### Keep it concise

- One line should usually communicate one main idea.
- Remove repeated information, especially between a pause card, objective, radio line and notice.
- Short in-flight lines should make sense on their own. Don't rely on a previous line the player may have missed.
- Keep notices and objective labels brief. Use the sub-line to add the one detail the player needs next.
- Avoid long lists of names, numbers and organisations unless the detail matters to the choice or story.

### Keep the story and choices intact

- Don't change events, character relationships, motives, choices, consequences or the order in which information is revealed.
- Don't add explanations that the story has not established.
- Keep important terms such as Jump Gate, Warden key, Krail, Custody and the Promise consistent. Explain them in plain language when needed rather than replacing them with new terms.
- Keep names and technical details only where they help the player understand or recognise something.
- Preserve uncertainty where the story intends it. Don't turn a clue or suspicion into a confirmed fact.

### Code and implementation rules

- Never change code identifiers, card IDs, flag names, trigger conditions, timing notes or other implementation tags during a copy edit.
- Leave lines in italics unchanged. They describe when a line plays and are not shown to the player.
- Edit only the player-facing words and clearly player-facing labels.
- If a line is unclear because the underlying event or flag is unclear, flag it for design review rather than rewriting around it.
- After editing, compare the code-tag and trigger-note lists with the source to make sure they are identical.

### Final check

Before approving a line, ask:

1.  Would a player understand it the first time they hear or read it?
2.  Is it clear who or what the line is talking about?
3.  Does it explain what matters without giving unnecessary background?
4.  Does it sound like something this character would naturally say?
5.  Can any words be removed without losing meaning?

### Sentinel words (owner, 11–12 December 2026)

- What Juno does to a Sentinel is **reactivate** it ("Reactivate the Sentinel"), never "override" it. Forcing one against its will is still "Force the override".
- People may say "wake" ("You woke him up!"); the goal on screen always says "Reactivate the Sentinel".
- What the government did: it locked them down. The ones that said no were switched off (Doris is the one who kept
  talking), and so was Winnie at the Narrows, by Ada's own hand.
