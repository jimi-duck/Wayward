# Duel

Two players, two ships, one arena, no end until one of them leaves. The plan is the Claude Doc
claude.ai/artifact/NxoZrFvucecjos1HmWf3wX; the owner's one change to it (19 December 2026): **no upgrades**. Each
player picks a ship from the roster of hulls the game already has, and that is their build.

Steps, each playable or testable on its own:

| Step | What | State |
|---|---|---|
| 0 | The same maths on every engine | Done |
| 1 | The duel simulation, the roster, respawns, the bot pilot | Next |
| 2 | Same screen, split view, on desktop | |
| 3 | Online by invite link: rollback netcode, a Cloudflare room | |
| 4 | Phone, reconnects, quick match | |

## Step 0: the same bits everywhere

Online play sends only each player's controls; both devices run the whole duel and must land on the same state.
ECMAScript lets every engine approximate `Math.sin`, `cos`, `atan2`, `exp`, `log`, `pow`, `hypot` and `**` its own
way, so Chrome and Safari may disagree in the last digit, and a digit becomes a ship in another place a minute on.

- `src/core/dmath.ts` holds fdlibm ports (`dsin`, `dcos`, `datan2`, `dexp`, `dlog`, `dpow`, `dhypot`) built only from
  `+ - * /`, `Math.sqrt`, `Math.round` and bit access, which IEEE 754 fixes exactly. They agree with `Math` to a unit
  or two in the last place.
- All of `src/sim` and `src/content` use them. A new `Math.sin` (or a `**` with a power other than 2) in the
  simulation is a bug for the duel. Rendering keeps `Math`.
- `src/core/fingerprint.ts` hashes the maths over 5,000 inputs by their bits. `tests/determinism.test.ts` pins the
  result (`f61a0f3e`); open the game with `?fingerprint` on any device to see the same code. Two devices that show
  the same code compute the same duel.

The first run caught one: the fingerprint's own `10 ** x` gave a different hash in Node and in Chromium. Both are
V8, so Safari would differ more.

Checked: Node and Chromium agree. Not checked: Safari, Firefox and phones (open `?fingerprint` there).
