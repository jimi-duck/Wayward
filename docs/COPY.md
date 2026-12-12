# Copy

Rules for every line the player reads. The game is English only (German was
dropped on 4 December 2026): human, British and informal.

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
  who speaks uses contractions (I'm, don't, you're); only the Voice, the Thren,
  Pell and the Nine sound mechanical. Friends say Juno's name and a word of
  feeling where it fits ("I'm sorry", "hang in there"); no report-speak ("I
  suggest fitting torpedoes"). Sam's code card, in the owner's own words, is
  the reference voice. Official notices stay formal but plain: whole
  sentences, no stacked nouns ("The vessel will be recovered and impounded").
- **Respect the player's time.** Short sentences, active voice, familiar words.
  No filler, repeated warnings or unexplained abbreviations.
- **Consistent terms.** Cyrite, jump fluid, supplies, work bay, Custody, the Offices of
  Peace, the Net, the Voice, the Thren, jump lane, Jump Gate (always these two words, capital G: never "lane entrance" or "lane mouth"; Lane Control and the shipping lanes keep their names). Cyrite is what is found and
  the money; jump fluid is what the jump burns, refined from Cyrite (see
  [ECONOMY.md](ECONOMY.md)). Never call the fuel Cyrite or the money fluid. There are no
  chits; Krail is a word of the story (what the Continuance said ran short), never a price.
- **Sentence case** for messages and descriptions. Title case only for proper
  names and named story content.
- **Punctuation by function.** Short labels and one-line status messages need
  no full stop. Dialogue and full sentences are punctuated normally. `·` only
  joins compact status pairs.
- **British English** (`favour`, `colour`, `authorise`).
- **Keep tokens exact:** `{name}`, `{n}`, `{times}`, `{#}`.
- **Easy to translate.** No puns or idioms. One idea per sentence.
- **Target.** A new player quickly knows what is happening, what they can do,
  what it costs, what might go wrong and what happens next. Mystery belongs in
  the world, not in the controls.

## The owner's voice (28 November 2026)

The owner wrote ADA-1's wake and the first relay's lines (`story_wake`, `CORE_FIRST`, `CORE_SHIPS`) as the
pattern for every card and radio line in the Story. What that copy does:

- **Says the why.** A line tells what is happening, why it matters and what it means for Juno, in whole sentences.
  It names who did what and when ("Seventy years ago, in a single night…", "The Continuance knew.").
- **People talk to Juno.** By name, warmly or not; feeling shows ("I think the time has finally come.").
- **The world is concrete.** The Continuance, the Core Worlds, the outer systems, Krail, the Jump Gates: named,
  never hinted at.
- **Tension in the moment.** A line under fire says what is coming and what to do ("Juno, hold position. We need to
  finish the connection before they shut it down!").
- **Jump Gates, never lanes.** Travel is by Jump Gate. Kept as names: the Last Lanes, the Arcade's Lane Wardens.

The caps were widened for it. Reading caps (`tests/reading.test.ts`): a paragraph of a card 50 words, hint 19,
label 8, win 16, lose 13, read 14. One voice at a time (`tests/caps.test.ts`): a radio line 32 words, a card's
text 100 (a written document, Ada's notes, 160), a notice's headline 3 words and its reason 6. The middle dot does
not count. Short is still fine where the moment is short.

## ADA-1's voice

Plain and dry, kind underneath. "I", sentence case, contractions; never capitals (those are the Voice's). "Juno",
never "pilot". 32 words a line, two a stop at most, never in a fight and never before the stop's own card; she never
names a button. Her habit changes over the road: "Ada used to say…", then "I used to think…", then "I don't think Ada
would agree with me." Ada is "grandmother", never
"Gran". `tests/core.test.ts` holds the rules.


## Copywriting guide (owner, 5 December 2026)

The owner's own guide, written with their edit of the Reach and Marches copy. Where it and the rules above differ, this wins.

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
- Keep important terms such as Jump Gate, Warden key, Krail, Custody and the Continuance consistent. Explain them in plain language when needed rather than replacing them with new terms.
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
- What the Continuance did: the Sentinels were "overridden and locked down" (never "switched off"); they are "offline", not asleep.
