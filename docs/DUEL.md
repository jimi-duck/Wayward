# Duel

Two players, two ships, one arena, no end until one of them leaves. The plan is the Claude Doc
claude.ai/artifact/NxoZrFvucecjos1HmWf3wX; the owner's one change to it (19 December 2026): **no upgrades**. Each
player picks a ship from the roster of hulls the game already has, and that is their build. Their second change
(the same day): **same screen only**. Two people at one computer; no online play and no solo match against the bot.

Steps, each playable or testable on its own:

| Step | What | State |
|---|---|---|
| 0 | The same maths on every engine | Done |
| 1 | The duel simulation, the roster, respawns, the bot pilot | Done |
| 2 | Same screen, split view, on desktop | Done |
| 3 | Online by invite link: rollback netcode, a Cloudflare room | Dropped (same screen only) |
| 4 | Phone, reconnects, quick match | Dropped |

Step 0 stays: it costs nothing at run time, and a replay or an online match later would need it.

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

## Step 1: the duel simulation

`src/sim/duel/world.ts` is a small world of its own, not the story `World`: two ships, their fire, a rock arena,
respawns and salvage cells. It borrows the player's flight model (`sim/ship.ts`), guns and torpedoes
(`sim/weapons.ts`) and mines (`sim/arsenal.ts`) and nothing else. The whole state is plain data (`DuelState`), so
`snapshot()` is one `structuredClone` and `checksum()` hashes its exact bits. Ids come from the state's own sequence
and random numbers from its own generator.

- **The roster** (`src/content/duel.ts`, no upgrades): the Wayward, Interceptor, Strike fighter, Heavy cruiser,
  Plasma cruiser and Hunter. Each is the stock stat block with changes, plus hull points, a shield and a second
  button (torpedo or mine). The picker's bars are shown, never used by the rules.
- **A life.** Shields soak hits first and come back after 4 s without one. At zero hull the ship is out for 4 s,
  then respawns at the spawn farthest from the other ship with 2 s of protection (no fire, no damage). A ship
  knocked out on rock gives the other player the kill.
- **Counterplay.** A barrel roll's i-frames let lances pass through and break torpedo locks (a rolling ship is not
  a target). Rock stops fire and torpedoes. The arena edge pushes back.
- **Cells.** One drops near the middle at 45 s and every 75 s after: rapid fire, a shield refill, overdrive, a hull
  patch, in turn. It waits 30 s.
- **The bot** (`sim/duel/bot.ts`): leads its shots, keeps its ship's range, steers round rock, rolls out of torpedo
  locks, drops mines on a tail. It is the balance pilot (and `?bots` lets it fly both ships on screen).

`npm run pilot:duel` flies every pairing on six seeds each way round and writes [BALANCE-DUEL.md](BALANCE-DUEL.md).
First tuning: every ship takes 45 to 57% of the kills across the roster, lives last 21 to 28 s.
`tests/duel.test.ts` checks that a seed replays to the same bits, that a snapshot rewinds and replays exactly, that
ships stay out of rock and inside the arena, and that every ship can fight.

## Step 2: one screen, two players

`?duel` (the title's "Duel · two players", hidden on touch screens) opens `src/duel/app.ts`: pick, fight, pause,
result. It loads on its own and shares nothing with a run in progress.

- **Picker.** Two columns of Neon Glass rows, the chosen ship in ochre. Each player locks in on their own keys; the
  fight starts when both have. `?duel=wayward,lancer` skips it.
- **Controls** (`src/input/duel.ts`). Player 1: W A D fly, S break and turn, Space fire, F second weapon, Q or E or
  left Shift roll. Player 2: arrows fly, Down break and turn, Enter (or numpad 0) fire, / (or .) second weapon,
  right Shift or right Ctrl roll. Esc or P pauses for both. With one pad, the pad is player 2; with two, one each.
- **The view** (`src/render/duel.ts`). One scene, the game's own views (rocks, sky, ships, shots, mines, effects),
  drawn twice a frame into the left and right halves, each through its own chase camera and post chain. A
  cruiser's camera stands back by its size (`CameraRig.reach`). The sky is one of the Arcade's.
- **HUD.** Each half: the player's own score first, shield and hull, the other ship in a red bracket (or a red
  chevron at the edge pointing its way), notices low in the middle.
- **Pause and end.** Esc pauses both; "Leave the duel" ends it on the result card (Rematch, Change ships, Back to
  the title). Losing the window's focus pauses.
- Paused, the last frame is held, not drawn again: a frame with no time passing washed the glare out white.

Cost: two post chains and two passes of the scene, so it runs at Medium by default (`?quality=` overrides).
Checked: screenshots at 1280x720 and 844x390 in the cloud's software renderer. Not measured: frame rate on a real
GPU, two pads, and two people on one keyboard (some keyboards drop keys when many are held).
