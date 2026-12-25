# Duel

Two modes, both online (`?duel`; the title reaches the Duel through Online, docs/ONLINE.md; Gate War has no title entry). **The Duel** (see "Step 11"): one against one, in
rounds, first to three, on a small mirrored field. **Gate War** (the rest of this page): battles of up to eight pilots, four a side, fenced by sentinels. Anyone creates a battle, picks
the bots (off, or two to four a side) and how strong the gates are (short, standard, long), and it shows on everyone's list and can be
shared as a link (see "Step 6"). Each army defends its own jump gate at one end of a long lane and has lives (see
"Step 9"): a kill takes one, a run through the enemy gate takes five, and a side out of lives loses; the next battle
starts after a short break. See "Step 5" for the battle; the steps before it built the free-for-all it
grew out of. The plan is the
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
| 5 | Two armies, ladders of ships opened by points, the relay, a bigger arena | Done |
| 6 | Create and share battles: bots and points chosen, a list of open battles, links | Done |
| 7 | The Thren as a fourth army; the title entry renamed Battle | Done |
| 8 | Gate War: each army defends a jump gate (the relay is gone) | Done, then reworked in 9 |
| 9 | A long lane, lives a side, pylons that seal the gate | Done |
| 10 | A defended approach: mines, a damping field, four turrets; a run a fifth; less HUD text | Done; title entry still hidden |
| 11 | The Duel: one against one in rounds, beside Gate War (step 1 of the player-versus-player plan) | Done; title entry still hidden |
| 12 | The Duel about flying (plan claude.ai/artifact/DtvUPs1DFxF1WWxyWAdFzE): 1 a big field | Done |
| 13 | Every ship flies and fights its own way: a special each, handling by army, no roll or quick turn in a Duel | Done |
| 14 | Cat and mouse: radar contacts, dust clouds, supply drops | Done |
| 15 | Five battle maps, a new one each match, linked by jump gates | Done |

## Step 17: calm barriers, a loading cover, phones lighter (25 December 2026)

The owner asked for a Duel that looks solid, with no fluorescent barriers ("blue if anything"), and found loading
glitchy. The fence's beams are a dim steel blue kept under the bloom (`FENCE`), thicker so they read as a barrier, and
the towers' amber scanners are blue too (`FENCE_EYE`). The jump gates' throat is a faint blue shimmer, not a bright
teal disc. On a touch screen the square focus ring round a card's first button is gone (the rim still shows it).

Loading: a field is built and its shaders compiled behind a cover ("Getting the field ready", `.du-loading`) before
anything is drawn; the cover is painted first, so where links block the page waits on it, not on a frozen frame.
`DuelView.warm` compiles hidden things too (drops, smoke, flares) for the post chain's buffer. Practice waits behind
the cover; under a Duel's pick card the field is built at once. A lost WebGL context (a phone taking the GPU back) no
longer leaves the canvas black: the menu opens and the field is built again on restore.

Phones: the Duel now builds lean meshes as the game does (`setLeanGeometry`), and the fence towers take their far
level there: 2.2M to about 1.2M triangles a frame. `duel/size.ts` draws smaller a step at a time (1 to 0.58 of the
tier's pixel ratio) when a round's frames average under 50 a second for 2 s, climbs back after 25 s steady but never
to a size it found slow, and keeps the step for the next visit. No real phone measured.

## Step 16: smoother frames, less health (25 December 2026)

The owner found bot matches laggy and fights too long. Timing a bot match showed the simulation and the bot cost under
0.1 ms a step; the drawing was the cost. The 64 fence towers were 600 of the 930 draw calls a frame: each tower is the
game's full Sentinel with its own meshes. The fence now builds one tower, bakes its plain detail level into one geometry
a material and draws every tower as instances of those (`Fence` in `render/duel.ts`): 255 draw calls, and the cloud's
software renderer went from 15 to 22 ms a frame to 4 to 5 ms (phone tier, no real phone measured). Gate War's fence
gets the same. Dust clouds use fewer, wider puffs sharing one material, which a phone's fill rate pays for.

Health: `MATCH.armour` 2.2 to 1, so a hit does what it does in Gate War. The pilot's median round went from 112 s to
65 s, ended on time 12% to 1%; `DUEL_TAKES` refitted twice (ships 42 to 66%).

## Step 15: battle maps and jump gates (25 December 2026)

The owner: every battle map a little different, jump gates linking two places, fun like a kart battle mode but with
real play. Maps are rows in `DUEL_MAPS` (`content/duel.ts`), laid out by `makeField(seed, map)`; everything is placed
with its twin through the middle.

| Map | What's special | Gates |
|---|---|---|
| The Belt | A rock belt across the middle with three ways through | One pair, corner to corner |
| Twin Fields | A wall splits it east and west, one narrow pass in the middle; the radar hears through rock | Two pairs across the wall |
| The Hollow | A ring of rock round a quiet middle where every drop lands, open north and south | Two pairs that drop you inside |
| Open Sky | Wide and nearly empty, more dust: speed and the radar decide it | Two pairs linking the far corners |
| The Lanes | Two long walls make three lanes | One pair between the outer lanes |

- **A new map each match**: the first from the seed, then the next (`DuelMatch.map`); `DuelWorld.arena` lays the map
  out again when it changes, and the app builds a new view (during the pick, so it's never seen). The pick card's kicker
  names the map; the count names it with its line on a later match's first round; the match card says the next one.
- **Jump gates** (`WARP`, `DuelWorld.warps`): the game's ring, small. Fly into a gate's face and you come out of its
  partner's face, turned as the gates are, at the same speed (into the back, out of the back); 2 s before the same ship
  can go again. Going through is loud (the radar hears it). Shots don't go through. Teal rings on the scope.
- **Walls** (`DuelWall`): a line of rock with gaps; one through the middle is its own twin and runs to the fence.
- **Drops**: each map's drop points; a new kind, "Special charged" (special ready, boost full).
- **Bot** (`viaGate`): takes a gate, or Twin Fields' pass, when it's the only way across or much shorter.
- Pilot ([BALANCE-DUEL-MATCH.md](BALANCE-DUEL-MATCH.md), now with a table per map): median round 112 s, 12% on
  time (Open Sky 6%, Twin Fields 16%), 1 to 2 gate trips a round, ships 42 to 62% after two `DUEL_TAKES` refits.

## Step 14: cat and mouse (25 December 2026)

The owner: a radar, and a field that plays as cat and mouse rather than a slog.

- **Radar** (`RADAR`, `DuelWorld.radar`): every 3 s a sweep. The other ship, out of sight but within 520, shows as a
  rough red contact (up to 30 off) for 2.8 s if it goes faster than 55% of its top speed, boosts or is loud. Its
  last-known spot moves there, so "Last seen" becomes "Contact" and the bot hunts it (`known`). Slow, in dust, in smoke
  or cloaked: nothing. Under your bars: "Out of sight · quiet", "Out of sight · loud" or "On their radar".
- **Dust** (`DUST`, `arena.clouds`): three mirrored pairs of clouds. Inside one you're seen only within 26 and never on
  radar. They don't block sight lines (smoke does). None near the middle: the closing fence would make them a stalemate.
- **Supply drops** (`DUEL_DROP`, the Gate War cells): one at a time on the middle line, 25 s in and 30 s after the last;
  a teal crate on a beam, a diamond on the scope. Taking one is loud.
- **Bot**: stalks under the radar when closing on a contact, hides in dust when losing, goes for a drop it's nearer to.
- **Fence** closes from 55 s to 100 s (was 70 to 115). Pilot: median round 103 s, 10% on time, 62% of runs break
  contact (was 38%), 5 contacts and 2 drops a round, ships 44 to 61%.

## Step 13: a special for every ship (25 December 2026)

The owner: every ship should play and fly differently; the roll and the quick turn can go; each ship gets its own special.

- **No roll, no quick turn in a Duel.** The roll key (Shift; the roll button on a phone) is the special; the brake does
  nothing. Gate War keeps both. Same packed controls, so nothing changes on the wire.
- **Handling by army** (`grip`, `drift` in each ship's stats, so Gate War feels it too): Custody grips the line (0.12),
  the Gutter a little less (0.07), the Office slides (0.05, drifts), the Thren skate (0.02, drift).
- **Specials** (`SPECIALS` in `content/duel.ts`, rules in `sim/duel/world.ts` `special()` and `fieldSpecials()`):

| Ship | Special | What it does | Cooldown |
|---|---|---|---|
| Patrol fighter | Rapid fire | Guns at the fast rate for 4 s | 14 s |
| Enforcer | Scan | The other ship shows wherever it is for 6 s | 16 s |
| Heavy cruiser | Shield wall | Shots and rams from the front do nothing for 4 s | 14 s |
| Interceptor | Dash | A jump forward, stopping short of rock | 7 s |
| Strike fighter | Full salvo | The whole torpedo rack at once | 16 s |
| Hunter | Minefield | Four mines in a ring round it | 18 s |
| Ambush fighter | Cloak | Unseen for 6 s or until it fires | 16 s |
| Shade | Smoke | A cloud (radius 24) nobody sees into or through, for 10 s | 16 s |
| Plasma cruiser | Plasma lance | One slow homing bolt, 2.5 lasers' worth | 12 s |
| Mote | Mend | A third of the hull back and the shield full | 22 s |
| Web layer | Web | A thrown net: crawl at a third of top speed and no boost, 4 s | 12 s |
| Spine lancer | Ram | Charges at twice top speed for 1.4 s; a hit knocks them away | 14 s |

- **The bot** uses each when it fits (`useSpecial` in `sim/duel/bot.ts`), gated by its skill.
- **Balance**: with no roll to dodge, torpedoes landed every time, so a Duel's torpedo does 0.6 of its damage and hits
  1/2.2 (was 1/1.5); `DUEL_TAKES` refitted. Ships win 39 to 59% of their rounds; median round 86 s
  ([BALANCE-DUEL-MATCH.md](BALANCE-DUEL-MATCH.md)).
- **On screen**: the special's name and key with a bar that fills under Boost; on a phone the roll button carries the
  special's name and fills as it comes ready, and the brake button is gone. The pick card names the special. Smoke is
  drawn as grey puffs, webs as Thren bolts; "Scanned" and "Webbed" notices.

## Step 12: the Duel about flying (25 December 2026)

The owner after trying step 11: still a "simple blast it out", flying isn't part of it, escaping next to impossible, the
field much too small, the screens poor next to the real game. Measured: a ship running flat out stayed within laser
reach 97% of the time, because the fence turned it back. The plan (Claude Doc claude.ai/artifact/DtvUPs1DFxF1WWxyWAdFzE)
goes in six steps: a big field, boost, losing them behind rock, the real game's HUD, a bot that flies, then tuning.

- **1 A big field** (`DUEL_FIELD`): 1,000 by 600 (was 400 by 250), still mirrored through the middle. A rock belt
  across the middle with three ways through, three mirrored clusters, seven big rocks to hide behind, small rock over
  the rest. Pilots start 840 apart, out of sight. The fence closes from 90 s to 20% by 135 s; time at 3 minutes.
- **2 Boost** (`BOOST`): hold E (phones: the Boost button above the stick) to push along the nose up to 1.6 times top
  speed. The tank lasts 3.5 s, refills in 7 s after a one-second wait, and the guns stay cold while it burns, so running
  costs firing. Boost travels in the controls (bit 64 of the bits byte) and is held, so a rollback guess repeats it.
- **3 Losing them** (`SIGHT`, world.ts `sight`): you see the other ship inside 300 with no rock across the line (a rock
  counts at 85% of its size, so you can peek past an edge), always inside 50, and as far as 700 for 2.5 s after it fires
  (step 5: not when it boosts). Unseen, it isn't drawn, can't be locked (torpedoes lose it) and the HUD shows a faint bracket where it was
  last seen; your own line reads "Seen" or "Out of sight", with "Lost them" and "Spotted" when it changes. Both devices
  hold the whole state, so hiding is in the drawing only, not secret from a cheat. Bots hunt the last place seen.
  Pilot: one out of the other's sight 14% of the fight; bots still never run (step 5).
- **4 The game's instruments** (`duel/scope.ts`, app.ts `instruments`): the game's sensor scope, ship-up, 420 across
  its radius: rock, the fence's oval in caution gold, the other ship as a red arrowhead (a dashed ring where it was last
  seen), compass ticks and a red arc toward it in laser reach. Bottom left on a desktop, top right under the rounds on
  a phone (the stick owns the bottom left). A steel-blue aim mark on the other ship's lead point while it is seen and
  near, and a red arc round your ship toward whoever just hit you. The phone Boost button wears the touch buttons' own
  glass and edge (main.css).
- **5 A bot that flies** (bot.ts `losing`, `cover`, `hunt`): out of sight it goes where the other ship was last seen,
  then sweeps big rock to big rock; seen, it fights in passes (closes, goes past firing, then runs straight out on its
  boost half the time and comes round again) instead of circling at point-blank range; losing (shield under 40%, less
  ship left), some bots run on their boost for the shadow of the nearest big rock, carry on down it once out of sight
  and lie low until the shield is back. Tuning on the way: boosting no longer gives you away (it made every run
  useless), sight 220 (close 40, a shot heard to 600), hits do half their damage (`MATCH.armour` 2: passes land fewer
  hits). Pilot: rounds median 103 s, 2.8 runs a round and 24% of them break contact, one out of sight 15% of the fight.
- **6 Tuning** (from the pilot): sight 200 (close 36); the fence closes from 70 s to 20% by 115 s, time at 150 s;
  hits do two thirds of their damage (`MATCH.armour` 1.5); bots run out to 80 apart on a pass; `DUEL_TAKES` refitted
  (flying made the fast ships win: the interceptor took 83% of its rounds, the enforcer 25%). Pilot: rounds p10 41 /
  median 102 / p90 150 s, 10% to time; 2.7 runs a round, 35% break contact (target a third); one out of the other's
  sight 21% of the fight; ships 42–59%. Not met: the two are within laser reach 81% of the time (target under half).
  Two bots that hunt well find each other fast; whether people do is for the owner's playtest.

## Step 11: the Duel (24 December 2026)

The owner: make it "more about battling it out against another player". The plan (Claude Doc
claude.ai/artifact/B7BV4meknCgAEQAHZKUkKz) measured Gate War with bots in the pilots' seats: the other pilot dealt only a
quarter of the damage a pilot took, bots and the gate the rest. Its step 1, chosen by the owner, is a new mode beside
Gate War:

- **One against one** on a small oval (`DUEL_FIELD`: 200 by 125, about a third of the lane), rock laid in pairs
  mirrored through the middle (`makeField`), so neither end has better cover. No gates, turrets, mines, cells or bots;
  a bot holds a corner only while nobody is in it, and practice is that bot.
- **Rounds** (`MATCH`): one life each; first to three rounds takes the match. A round is the pick, a three-second count
  with both ships still at their ends, the fight, then four seconds of result.
- **The pick**: all twelve ships, one on show at a time. The first round (and after a draw) both pick at once, unseen,
  in 15 seconds; after that the last round's winner picks first (9 s) and the loser second, seeing it (9 s). The ship
  on show when the clock runs out goes in. A pick travels in the pilot's controls (`pick` and `ready` bits beside the
  flight controls), so it is in step on both devices like everything else; a lock needs a ship on show, so one left
  over from the last screen doesn't count.
- **The fence closes** from 60 seconds in, down to 30% of its size by 90 seconds. At two minutes the one with more of
  their ship left (hull and shield, as a share of the whole) takes the round; level is a draw.
- **Hits do a third of their damage** (`MATCH.armour` 3): with one life, rounds at full damage were over in 12 to 15
  seconds, too quick to read anyone. Gate War's ladders make each army's third ship the strongest on purpose; anyone may
  pick any ship in a Duel, so `DUEL_TAKES` makes the strong take more of a hit and the light less, fitted so no ship
  wins most of its rounds against the bots. It is a first pass; the plan's step 4 balances the twelve with real games.
- **Rematch**: after the match both press Rematch, and the matches won carry over. Someone new in the other corner
  starts a fresh match from nothing.
- **Online**: a Duel's room takes two (`DUEL_PILOTS`); a third is told it is full. "Start a duel" on the list makes one
  to share as a link; until someone joins, you fly against the bot. A Duel shows on the list as "Duel", waiting or full.
- **On screen**: your ship, the round and the ship you're up against top left; you and them with a diamond for each
  round won, and the round's clock, top right; the count, "Fight", the fence closing and each round's result low in
  the middle.
- Balance: [BALANCE-DUEL-MATCH.md](BALANCE-DUEL-MATCH.md) (`npm run pilot:duel-match`, every pairing of the twelve
  ships, each way round).

## Step 10: a defended approach, less text (21 December 2026)

The owner: "less text in the UI; flying through should cause 1/5 damage, but it should be hard; gates well armed,
mined and protected from quick fly-through; clear gameplay, more tactics rather than just flying".

- **A run** costs a fifth of the lives the battle started with (`runLives(goal)`: 3, 5 or 8).
- **Four turrets** (`GATE.turrets`): two on the ring, two out on the approach either side.
- **Mines** (`GATE.mines`): eight in rows across the way in. An enemy within `mineTrigger` sets one off; a lance
  clears one safely; each is laid again after `mineRearm`. Drawn as mines are.
- **Damping field** (`inDamper`, `GATE.damp`): `dampX` out in front of the throat and `dampZ` either side, an enemy
  flies at no more than 45% of its top speed, so a run is slow under the turrets. Drawn as a faint sheet with lit edges.
- So a run takes a plan: break a pylon, shoot a lane through the mines, take out the turrets that cover it, then go.
  Bots now clear mines in their lane first. Runs fell from 4.4 to about 2 a battle (a quarter of the lives lost).
- **Less text**: no goal line or brief sentence; the HUD names your ship, kills, and "Next ship 3/5"; each side's row is
  its army, lives and pylons, saying "Open" only when it is; notices are a word or two. The pilot table shows only
  when dead, between battles or with Tab held.
- Balance: Shade hull 31 to 34, Plasma cruiser bolt 2.4 to 2.7; pairings 33-67%, battles about 3.3 minutes.

## Step 9: the long lane and lives (21 December 2026)

The owner, after trying step 8: "it should be a longer field, harder to fly through", and runs should cost the gate
rather than three of them ending it; then "each team get say 25 lives, a player through the gate takes 5 off and
doesn't cost anything, each enemy ship destroyed costs one".

- **The field** (`ARENA` in `content/duel.ts`) is an oval lane, `long` 540 by `wide` 250, the gates at x ±455 (910
  apart; they were 390). `fenceAt` is the one test for the fence, in the rules, the bots and the tests. Rock is
  scattered along it, kept clear round each gate, its pylons and the straight run in to the throat.
- **Lives** (`DuelGate.lives`, `BATTLE.goal`): each side starts with 25 (15/25/40 to choose, shown Short/Standard/Long).
  Every ship a side loses costs it one; every enemy run through its gate costs it `GATE.runLives` (5). Running costs
  the runner nothing. Out of lives, a side loses. The ring itself can't be hurt any more.
- **Pylons**: two shield pylons stand `pylonX` in front of each gate. While both stand the throat is **sealed**: a run
  bounces off as a blade does. Shoot one out to open it; they rebuild after `pylonRebuild`. Then the blades, the
  turrets and the shut after each run make it hard.
- **Points**: a kill 1, a turret 2, a pylon 2, a run 3. The ladder stays at `UNLOCK` 0/5/12.
- **Balance** (12 seeds a way): battles run about 2.5 minutes with three a side, half the lives lost to runs; pairings 33-67%.
  On the long lane the fast Gutter ran too well: Interceptor speed 1.36 to 1.3, Strike fighter reload 3.4 to 3.8 s;
  Custody Enforcer hull 32 to 35, Patrol lances 0.85 to 0.9; Thren Web layer hull 32 to 35, regrow 1.2 to 1.6.
- **Bots**: attackers break a pylon first (or the other one, or a turret, while the throat is shut after a run), then run.
- **Drawn**: each pylon is a mast with an emitter and a beam to the ring; shot out, it slumps dark and rises as it is
  rebuilt. A sealed or shut throat glows bright with the blades stood across it.
- **HUD**: top right, each side's lives as a number and a bar, the gate's state (Sealed, Shut, Open) and its two
  pylons as diamonds; notices for runs, pylons and sealed throats.

## Step 8: Gate War (21 December 2026)

The owner found the relay hollow ("defending the target doesn't make sense") and picked direction C of the ideas doc
(claude.ai/artifact/KJsUJcV7X3cBsC9mkq2TLe), changed: each army gets a jump gate to defend, reinforcements come
through it, its health is on screen, and you win by destroying the enemy gate or flying three ships through it. The
gate defends itself and is hard to fly through.

- **The gate** (`GATE` in `content/duel.ts`, rules in `sim/duel/world.ts`): side 0's stands at -x, side 1's at +x, both
  facing the middle; every spawn is in front of your own gate. In the flight plane it is a throat (open water
  `GATE.throat` either side of the axis) between two solid posts. Its hull is the creator's choice (`GOAL_CHOICES`
  350/600/900, shown Short/Standard/Long). Lances barely mark it (`laserMult`), torpedoes and mines bite (`blastMult`).
- **Breaches**: crossing the enemy throat from the front. Three blades turn in the ring (`bladeAngle`; only the middle
  fifth is always open): touching one bounces you back and costs `bladeDamage`. A breach scores, sends you home with
  protection, and shuts that throat for `shutFor` seconds. `BATTLE.breaches` (3) wins.
- **Turrets**: two on each ring fire leading bolts at enemies in reach; shot out, they come back after `turretRebuild`.
- **Points** (open the ladder): a kill 1, a turret 2, a breach 3, and 1 for every `gatePoint` of gate damage.
- **Bots** (`sim/duel/bot.ts`): one in four defends (`isDefender`); attackers wait for a friend, then either bomb (turret
  first, then the gate) or line up a breach run and time the blades.
- **Drawn** (`render/duel.ts` GateView): the game's own jump gate (`buildLane`, exported from `render/breakout.ts`) at
  `GATE.scale`, upright across the axis, a skin in the side's colour (yours steel blue, theirs red), the blades as dark
  wedges with lit edges in the same sweep the sim checks, turrets on the ring. A shut throat glows bright.
- **HUD**: top right, your gate then theirs, each with its hull bar and three breach diamonds; a marker for their gate,
  and for yours only while enemies are near it; notices for breaches, blades, turrets and "Your gate is under attack".

Balance from `DUEL_SEEDS=12 npm run pilot:duel` ([BALANCE-DUEL.md](BALANCE-DUEL.md)), every seat bot-flown. Not
measured: people playing it, real networks, phones.

## Step 7: the Thren, and the name Battle (20 December 2026)

The owner: "the option to play as other non human ships", and the menu entry should say Battle. The Thren join as a
fourth army (`content/duel.ts`): Mote (scout), Web layer (weaver, mines), Spine lancer (lancer, one heavy long spine),
drawn with the game's own grown Thren hulls. Their trait `regrow` is a rule in `sim/duel/world.ts`: once the shield is
full and nothing has hit it for `shieldDelay`, the hull heals at `DUEL.regrowRate`. Balance from `DUEL_SEEDS=24 npm run
pilot:duel` ([BALANCE-DUEL.md](BALANCE-DUEL.md)): 35-65% against each army, inside the spread the others already have.
The Voice (machine minds) have only two hull designs, so they wait for a third. The title reads "Battle · online" and
the cards "Battle mode"; code names stay `duel`. That evening the owner hid the title entry until the mode is rethought
(`hidden` on `#m-duel`); `?duel` still opens it. On 25 December the Duel came back on the title through Online (docs/ONLINE.md); Gate War stays off it.

## Step 6: create and share battles (20 December 2026)

The owner: let players choose the bots and the score a battle ends at; creating a battle lets you share it so anyone
can join; the first menu button shows the open battles, to join one or create a new one.

- **Settings** (`content/duel.ts`): `BattleSettings {fill, goal}`, `FILL_CHOICES` 0/2/3/4 a side, `GOAL_CHOICES`
  10/20/30, `cleanSettings` keeps whatever a client sends to those. `BOT_SLOTS` is 8 (four a side: places 8-11 for the
  first army, 12-15 for the second). The goal rides in `DuelState.goal` and the checksum, so every engine ends a battle
  on the same point.
- **Many battles** (`worker/duel.ts`): each battle is a `DuelRoom` named `b:<id>`; the first pilot into an empty one
  sets its settings. Every few seconds (and on any change) a battle reports its status to one more `DuelRoom`, named
  `list`, which keeps the open battles (`ListCore`, rows go after `LIST_TTL` 12 s without a report, or at once when
  empty). Routes: `GET /api/duel/battles`, `GET|WS /api/duel/battle/<id>`. No new migration: it is the same class. The
  old `/api/duel/arena` still works and is not listed. `tools/duel-dev-rooms.ts` does the same for `npm run dev`.
- **Menu** (`duel/app.ts`): "Battles" lists the open ones (armies, pilots, goal, bots; full ones say so), refreshed every
  4 s, with "Create a battle" (bots, points, then the army card) and "Practise offline". A link `?duel&b=<id>` puts its
  battle first, marked "Shared with you". In a battle the menu has "Share this battle" (the phone's share sheet, else a
  copied link), and the HUD shows the battle's own goal.
- **Tested**: three browsers on the dev server: A creates (first to 10, two bots a side), B joins from the list, C
  from a link; the bots made way, all three stayed in step for 4,690 frames with no desync. Shots
  `/mnt/project-files/duel-battles-2026-12-20/`. Not measured: Durable Objects on Cloudflare, real phones and networks.

## Step 5: two armies (20 December 2026)

The owner, after trying the free-for-all: more depth, a much bigger arena, a place in the middle worth holding, a
torpedo count, ships that feel different; then "almost Star Wars Battlefront": two armies of the game's factions,
more kills open more powerful ships of your faction, a bot or two on your team, a battle that ends at a set score,
respawns allowed. Arcade is untouched. The hold-point upgrade picks first sketched for "a place in the middle" were
dropped for the ship ladder (one kind of progress, not two).

- **Armies** (`content/duel.ts` `ARMIES`): Custody (armour, steady guns), the Gutter (fast, torpedoes), the Office
  (ghost rolls, mines, plasma). Each has a ladder of three ships (`DUEL_SHIPS`, `tier`) in its own colours (the
  enemy models of `render/enemies.ts`). The Wayward is not in the Duel: it belongs to no army.
- **Traits.** Every ship has one, shown on the picker: roll reload (a roll racks a torpedo), long lock, bulwark (rock
  and the fence can't hurt it, quicker shield), quick roll, paired torpedoes, minelayer, ghost roll (after a roll
  nothing can lock or mark it until it fires), seeking plasma.
- **A battle** (`sim/duel/world.ts`): two sides, `armies` taken from the first ships in (`armiesOf`: the first one's
  army, then the next that differs, else the next in order). A pilot joins its army's side unless that side has four
  pilots or the army isn't in this battle; then the side with fewer pilots, in that side's ships. No friendly fire:
  lances, torpedoes, blasts and mines pass a side's own ships. Bots (`BOT_SLOTS` 6, three places a side) keep each side
  at `ARENA_FILL` 3: alone you fly with two and against three.
- **Points.** A kill is a point for the side and for the pilot. **The relay** at the centre (`BATTLE.relayR` 20): one
  side alone in its reach turns it its way (6 s from open, quicker with more ships, twice as long from the enemy's);
  both sides there, it holds still. The side that holds it scores a point every 15 s; the pilots who take it get 2
  points of their own. First side to 20 wins; 9 s later the next battle starts with every pilot home in the first
  ship. A side 5 or more behind respawns in 2.5 s, not 4.
- **The ladder** (`UNLOCK` 0, 4, 9 points in the battle): past a step the next ship is yours at once, at the same share
  of hull (at least half). It resets with the battle.
- **The arena** is bigger: radius 340 (was 222), 96 rocks (was 46), 44 sentinels. Each side spawns on its own half of
  the ring (west and east), facing the middle; the relay's reach is clear of rock. Salvage cells drop out in the
  field, north or south of the middle, with a marker.
- **The bot** fights the nearest enemy it can see within 120; otherwise it goes for the relay (to take it, or one in
  three keeps watch on a held one). An enemy relay is pushed together: a lone bot waits short of the middle for a
  friend.
- **On screen.** The arena card shows one army at a time with its ladder (tap a ship to see it turn) and the trait of
  the ship on show; while a battle is on, only its two armies and the pilots a side. In the fight: your army and ship,
  kills and points, the next ship and its points, shield, hull and the second button's rack (torpedoes with the next
  one filling, or mines left); top right the two sides' points, the relay (yours steel blue, theirs red, open teal,
  contested gold) with how far it leans, and the table. Enemies are red brackets, friends small steel-blue marks, a
  ghosted enemy nothing; the relay and a cell get a ring, or a chevron at the screen's edge. The phone's torpedo
  button shows the rack too. A briefing names the battle ("A Gutter crew jumped a Custody relay…").
- **Online**: the arena (`worker/duel.ts`) takes an army with each join, sets the battle's armies at the start, keeps
  the sides (four at most) and reports them to the menu (`GET /api/duel/arena`: pilots, armies, sides).

`npm run pilot:duel` now fights whole bot battles for every pairing of armies each way round; see
[BALANCE-DUEL.md](BALANCE-DUEL.md). Tuned to: battles about three minutes, every pairing between 38% and 63%.
Not measured: how it feels to people, real networks, phones and GPUs.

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
