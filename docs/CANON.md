# Canon (owner, 18 December 2026)

The facts every line in the game must agree with. Where this page and any other
doc differ (LORE, SENTINELS, VISION, the archived briefs), **this page wins**
and the other doc is stale.

The story has three living docs: this page (the facts), [LORE.md](LORE.md) (the
world and how it feels) and [SENTINELS.md](SENTINELS.md) (the gate minds' rules).
Older briefs, bibles and audits are in [archive/](archive/README.md): history,
not instructions. `tests/canon.test.ts` keeps the older story's words out of
the game. Decided in the fresh review, "Plan the next weeks
from a fresh review" (claude.ai/artifact/Y2wZXCem9L4XSGUwtmA7jc).

**Words.** This page and the code use the older names (the Severance, the Continuance, the Scatter, the Gate Covenant, the
Lantern). Since 26 December 2026 the player never reads them: they read "the lockdown", "the government", "the outer
systems", "the Promise" and "the Night Shift". The full list, and the rule that everything is introduced where it is first
met, is in [COPY.md](COPY.md) "Tone".

## Time

- **The Severance was twenty-five years ago.** Broadcasts open with *Day 9,131
  of the Emergency*. Never "seventy years".
- Lucan Calloway signed the order "for five years". It has run twenty-five.
- Ada Aster died **five years ago**, in her Warden cutter at the Salvage Belt
  (Dov Kessler's wreck). Her recorder is five years old.
- So the cast who were there are in their fifties to seventies, not their
  nineties. Ilse kept the order "twenty-five years".

## The lie, and the truth: the Varo Cascade

- **What everyone was told:** twenty-five years ago the Sentinel at Varo failed
  and let a Thren swarm through. Forty thousand died. Gate minds can't be
  trusted, so every Jump Gate answers to the Continuance and people stay in their
  home system. Each lockdown is recorded as "a Varo safety measure".
- **What happened:** the Continuance routed a Cyrite convoy through Varo (the
  Thren hunt moving Cyrite), so the swarm followed it in. Varo's Sentinel saw the
  swarm coming and sent a warning. An order blocked that warning **in the same
  hour**. Varo's dead were the excuse the Continuance needed to take every gate.
- The proof is Varo's last broadcast, kept by the Sentinels: the warning and the
  block order with one timestamp (the archive's ledger: "Varo swarm warning:
  blocked", "Warning and block order: same hour"; Wall clue "Varo’s last
  warning", id `clue_reserves`, kept for saves).
- Krail is a real resource and the Border Wars were fought over it, but the
  gates were **never** shut because Krail ran out. There is no 94%.
- Kellern's real books (Adam Brook's ledger) show where the outer systems' Krail
  went: corruption under the Emergency, not the reason for it.

## The Sentinels

- The Gate Covenant: every gate is open to every peaceful ship; no warship
  crosses armed; no one may close a gate to a people.
- On the night, the Wardens loaded the Continuance's emergency protocol with
  their own keys (**overridden**, not destroyed). Sentinels that refused were
  **shut down**. The Lantern is the Sentinel That Said No, switched off but not
  wiped: she is **Doris**, who has hosted the Night Shift, a pirate radio show,
  for twenty-five years.
- A woken Sentinel first believes the protocol's story (Varo, a lawful
  lockdown) and must be convinced (the hub questions).
- **Each has a name** (owner, 26 December 2026), given by the people who used its
  gate and taken away by the lockdown: Maud, Arthur, Winnie, Frank, Peg, Betty,
  Patch, Walter, Olive, Ernest, Ivy, Norman, Hilda, Alf, Florence. The First Sentinel
  never had one. Who is where, and what each remembers: [SENTINELS.md](SENTINELS.md).
- **Winnie** at the Narrows was Ada's friend, and Ada switched her off by hand.

## Juno, the ship and ADA-1

- Juno flies alone. Sam Okoro is her friend on the radio. **Sam is not in on
  Ada's plan**; he helps because she is his friend. His radio reaches only as
  far as the Narrows; past it, the woken Sentinels carry what reaches her.
- The ship was Ada's Warden tender. When Ada died, Kellern took the hull as
  salvage (registry OB-7731-A) and locked ADA-1 out.
- **ADA-1 put the hull on Juno's contract.** For five years she could still read
  Kellern's fleet roster; when Ada's granddaughter came up for a hauling
  contract, ADA-1 put this hull on it. She needed Juno and couldn't ask.
- ADA-1 flew with Ada for twenty years, from the night the gates closed until
  Ada died.
- **Sam is taken** (owner, 19 December 2026): at the Seam, once Juno has read
  Ada's plan, he rings to say Custody is at his door. They arrest him for giving
  Juno the code. Calloway holds
  him aboard the Patience. If she stands aside at the Threshold, or the Patience
  is beaten there, he is let go; otherwise he is still held when the story ends.
  Flags `sam_taken`, `sam_freed`. Nobody hears him on the radio meanwhile. Calloway
  says she has him to Juno's face, on the way out of the Last Toll, with him aboard.
- **Calloway and Juno meet four times** (owner, 1 January 2027: "when the Governor
  appears, it should mean something"), and her ship is there to see each time: the
  Narrows, the Tollgate (her field holds the gate shut), the way out of the Last Toll
  with Sam aboard, and the last gate. She never turns up by chance
  (`sim/patience.ts`). Told about Varo at the Last Toll, she looks it up, and says so
  at the last gate: the twelve ships are in the log, every one.
- **The last gate, in order** (owner's plan, 1 January 2027): everyone Juno helped
  flies in and no more than four speak; Calloway; Sam is free; the First Sentinel's
  question and Winnie's answer; the roll call, and the gate opens; Ada's last memory;
  the choice ([ROAD.md](ROAD.md) "The last gate").
- **Ada's eighth memory is one letter**, to Juno by name. ADA-1 kept it till the last
  gate, or left it out if she was let rest (2 January 2027).
- **Calloway can be a battle** (fresh review plan, item 14): if she is not
  talked aside at the gate, Juno fights the Patience. Once her hull is down to
  40% she asks for terms: let her go (she leaves with her wing, Sam with her
  pods), let her hear Ada (if Juno ever told her the truth), or finish it. Flag
  `calloway_spared`; card `calloway_yield` (sim/calloway.ts `parleyCard`).

## The Charter (owner, 24 December 2026)

- **The gate pass is the Charter.** Since the Severance a Jump Gate lets
  through only ships that hold one: the government, Custody, Kellern's board and
  their families. Everyone else is **Bonded** (officially a *contract
  resident*), kept in the system they were born in. Juno is Bonded.
- Charters are hereditary and only move down. The *Merit Grant* is the public
  promise of a way up; none has gone to a Bonded worker since the Severance.
- The Varo emergency order made the Charter the only key a Sentinel would
  accept. The Bonded queue in the work lane by a Kellern gate.
- In play it is the gate pass and nothing else: the Sentinel checks for it, a
  Chartered convoy goes through in front of her, broadcasts speak to "Chartered
  citizens", and each ending says what happens to it. **It is yes or no, never a
  score, price or count** (`tests/charter.test.ts`). No forged Charters, no
  Bonded prices, no hearing: those stay cut (owner, 29 November 2026).

## The three twists (2 January 2027)

Each has one person to tell it, once. Nobody lets it slip before, on a card, the radio, the evidence file or "Story so far"
(`tests/introduced.test.ts`).

| The twist | Who tells it, and where | Until then |
|---|---|---|
| Ada helped shut the gates | Ada, on the page as Juno leaves the Narrows | A good Warden who never came back. ADA-1 says "the day she didn't come back" |
| L. C. is Lucan Calloway, the Governor's father | Norman, at the Tollgate, in sight of the Governor's ship | Two letters on an order |
| The Thren were led to Varo | Juno works it out at Hollowforge: the Voice remembers twelve ships filled with Cyrite and sent there for nobody to unload, and the Kestrel shows what comes for Cyrite. Hilda saw the convoy go by | They come for Cyrite: Wren's warning at Kessel Hold, and nobody asks what it meant at Varo |

## Yard Nine

- The Continuance ordered **thirty-one gate breakers** built there, before the
  night. The work order has a date, a budget and a seal.

## The Voice

- **The Voice is the factory at Hollowforge.** It made the Sentinels. Everybody went
  home the night of the lockdown and said they'd be back, and it has left the lights
  on for twenty-five years. It is lonely, not a threat, and it speaks in CAPITALS.
- It filled twelve ships with Cyrite the day before Varo, and asked who would unload
  them. They said nobody. It gives Juno the record.
- Juno meets it once, at the Factory Dock, and nowhere else (`content/berths.ts`
  forge_voice). Ada went past it that night and didn't stop.

## Kessel and the Narrows

- Twenty-three ships ran for the Narrows **on the night itself**; the gate
  turned them away. Kessel's rigs were burned when it stood up afterwards.

## The ending

- **Four endings:** Broadcast, Unite, Trade, Vanish. Seal and Sell are cut.

## Out of canon (never in player text)

The Civic Score, Draper, "the Net", "seventy years", the 94%, the Krail shortage
as the reason for the Severance.
