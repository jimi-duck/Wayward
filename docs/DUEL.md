# Duel

Online, everyone against everyone: one open arena for up to eight pilots, fenced by sentinels, no end until they leave. The plan is the
Claude Doc claude.ai/artifact/NxoZrFvucecjos1HmWf3wX. The owner's changes to it (19 December 2026): **no upgrades**
(each pilot picks a ship from the roster of hulls the game already has, and that is their build); **no same-screen
play** (an earlier misreading built a split view; it was dropped unmerged); then **up to six pilots a field**, a
**sentinel laser fence** to keep the arena a fixed size, and a **ship picker that shows one ship at a time**. That
evening, after trying it: **one default arena** anyone can enter at any time, even alone, up to **eight**, "full"
past that, a short explanation before going in, and no invite codes, quick match or lobby (they made it feel broken:
nothing started until two people were in the same room and both had pressed Ready).

| Step | What | State |
|---|---|---|
| 0 | The same maths on every engine | Done |
| 1 | The duel simulation, the roster, respawns, the bot pilot | Done |
| 2 | Online: rollback netcode, one Cloudflare arena | Done |
| 3 | Up to eight pilots, drop-in and leave any time, the fence, the picker | Done |
| 4 | Phone controls, reconnects, practice against bots | Done |
| – | Invite codes, quick match, a ready-up lobby | Built, then removed (one arena instead) |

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

`src/sim/duel/world.ts` is a small world of its own, not the story `World`: up to eight ships, their fire, a rock arena,
respawns and salvage cells. It borrows the player's flight model (`sim/ship.ts`), guns and torpedoes
(`sim/weapons.ts`) and mines (`sim/arsenal.ts`) and nothing else. The whole state is plain data (`DuelState`), so
`snapshot()` is one `structuredClone` and `checksum()` hashes its exact bits. Ids come from the state's own sequence
and random numbers from its own generator.

- **The roster** (`src/content/duel.ts`, no upgrades): the Wayward, Interceptor, Strike fighter, Heavy cruiser,
  Plasma cruiser and Hunter. Each is the stock stat block with changes, plus hull points, a shield and a second
  button (torpedo or mine). The picker's bars are shown, never used by the rules.
- **A life.** Shields soak hits first and come back after 4 s without one. At zero hull the ship is out for 4 s,
  then respawns at the spawn farthest from the others with 2 s of protection (no fire, no damage). A ship
  knocked out on rock gives the other player the kill.
- **Counterplay.** A barrel roll's i-frames let lances pass through and break torpedo locks (a rolling ship is not
  a target). Rock stops fire and torpedoes.
- **The fence.** 28 sentinels (the game's own, locked) stand round the arena at radius 222 with three amber beams
  between each pair. It is a wall: a ship that touches it is pushed back in, bounces, and takes a point of damage
  (`fenceHit`); shots and torpedoes stop at it. A knock-out on the fence or on rock goes to whoever hit that ship
  last in the 6 s before, or to nobody.
- **Bots in the arena.** After the eight seats come two places for bots (`BOT_SLOTS`). With `fill` set (online:
  `ARENA_FILL` 3) the step itself brings bots in and out so the arena holds three ships: alone you fight two, with
  one other pilot one, from three pilots none. Their controls come from `sim/duel/bot.ts` on the state as the step
  starts, so every device flies them alike and they cost nothing on the wire. Practice keeps its own two bots.
- **Seats.** `players` has eight pilots' places; `join(seat, ship)` and `leave(seat)` change who is in. Every other live,
  unrolled ship is a target; blasts hurt everyone but their owner. A newcomer spawns at the clear spawn (of eight)
  farthest from everyone.
- **Cells.** One drops near the middle at 45 s and every 75 s after: rapid fire, a shield refill, overdrive, a hull
  patch, in turn. It waits 30 s.
- **The bot** (`sim/duel/bot.ts`): leads its shots, keeps its ship's range, steers round rock, rolls out of torpedo
  locks, drops mines on a tail. It is the balance pilot (practice uses it, and `?bots` lets it fly your own ship too).

`npm run pilot:duel` flies every pairing on six seeds each way round and writes [BALANCE-DUEL.md](BALANCE-DUEL.md).
First tuning: every ship takes 45 to 57% of the kills across the roster, lives last 21 to 28 s.
`tests/duel.test.ts` checks that a seed replays to the same bits, that a snapshot rewinds and replays exactly, that
ships stay out of rock and inside the fence, that every ship can fight, and that six bots share out the kills.

## Step 2: online

Each device runs the whole fight and sends only its controls. `src/sim/duel/rollback.ts`:

- **Rollback.** Controls are packed to whole numbers (`packControls`) before any device uses them. A device steps
  on with a guess for the others (their last held controls, presses cleared); when the true controls arrive it
  rewinds to the last state everyone agrees on and steps again. Own input is delayed 2 steps (~33 ms), which hides
  most small rewinds. A device more than 12 steps ahead of what everyone agrees waits; the one ahead sits out a step
  now and then so the clocks meet.
- **Checks.** Every 60 agreed steps each device sends a hash of the state; a mismatch is a desync and is said out
  loud, never hidden.
- **Who is in** is part of the same ordered stream, so every device changes it on the same step. Leaving is a
  QUIT bit in a device's controls. A newcomer is named by the room at a step just past everything already passed on;
  a device in the fight hands it a confirmed state and every control since (`handover`), and it catches up.

The arena (`worker/duel.ts`, one Durable Object named "arena", `/api/duel/arena`) does no simulation. A plain GET
answers how many are in (the Duel card shows it); a WebSocket takes one of eight seats. The first pilot in starts a
fight at once, alone if need be; each later one drops into it; a ninth is told the arena is full. When the last pilot
leaves the fight ends, and the next one in starts a fresh one. It passes messages on in one order and sweeps once a
second: a seat in the fight silent for 5 s while others are in is quit for it (alone, 30 s; a device that has just
started or been handed in gets 10 s more to build its fight view) (at the step after its last controls, so every device
agrees) and that pilot gets "Back in". A lost socket keeps its seat that long, and the browser comes back with its
seat token (`sessionStorage`). Locally, `tools/duel-dev-rooms.ts` serves the same arena from `npm run dev`, so tabs
can fly together on one machine.

## Step 3: the app

`?duel` (the title's "Duel · online") opens `src/duel/app.ts`; it shares nothing with a run in progress.

- **The arena card.** One Neon Glass card: what the arena is (up to eight, everyone against everyone, in and out
  any time, kills count until you leave), how many are flying now (asked every 5 s), the ship picker, then Enter
  the arena, Practise against bots (two), Back. The ship turns on the right of the screen (`ShipShowcase` in
  `render/duel.ts`); arrows, ← → or a swipe change it. Full: the way in is shut and the line says so.
- **Fight.** The game's own controls, keyboard, pad and the phone's touch layer. Your score and place top left in
  steel blue, the table top right, other ships in red brackets (or red edge chevrons), notices low in the middle,
  below the ship. Online there is no pause (the menu says the fight goes on); practice pauses.
- **End.** Leaving shows the table: kills, deaths, minutes in the arena; Back in, Duel menu, Back to the title.

Dev: `?practice`, `?enter` (straight in), `?bots`, `?blind` (draws nothing, for many tabs in one software renderer), and
`window.__duel`.

Checked in the cloud: three Chromium browsers through the dev arena (the first flew alone at once, two more dropped
in and all three matched at step 4,693 with no desync, then one left and the other two went on), the arena and
rollback tests (`tests/duel-room.test.ts`, `tests/rollback.test.ts`), screenshots at 1280x720 and 844x390. Not
measured: real networks and phones, Safari and Firefox (`?fingerprint`), the Durable Object on Cloudflare itself,
and frame rate on a real GPU.
