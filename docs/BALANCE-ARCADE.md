# Arcade balance

Written by `npm run pilot:arcade`: 12 seeded runs per strategy, each capped at 10:00.
Krail is from wrecks / from rock. The pilot flies the same seeds every time.

| Strategy | Mean time | Contacts | Krail wreck / rock | Wreck share | First refit | Refits | Score | Survived |
|---|---|---|---|---|---|---|---|---|
| random | 7:11 | 24.5 | 557 / 188 | 75% | 0:44 | 13.8 | 54,551 | 0/12 |
| laser+defence | 7:40 | 26.1 | 799 / 408 | 66% | 0:44 | 19.5 | 234,741 | 2/12 |
| torpedo+laser | 6:41 | 30.3 | 855 / 243 | 78% | 0:44 | 15.8 | 119,022 | 1/12 |
| mine+mobility | 7:24 | 25.8 | 712 / 178 | 80% | 0:44 | 15.8 | 63,735 | 1/12 |

**The bay and the hull.** *Earned*: the first refit's price aboard; *offered*: the bay first open; *wait*: mean seconds from a price
aboard to the bay open; *opens/min* and *picks/open*; *first spec*: the first specialisation; *mended*: plates the
self-repair put back; *hit→plate*: mean seconds from a plate lost to the hull whole again (never-mended plates left out);
*overlap*: seconds with a wave, a live event and a capital ship all at once. The pilot cannot measure seconds paused in the bay.

| Strategy | First refit earned | First bay | Wait | Opens/min | Picks/open | First spec | Mended | Hit→plate | Overlap |
|---|---|---|---|---|---|---|---|---|---|
| random | 0:39 | 0:44 | 15.9 s | 1.59 | 1.20 | 6:29 | 0.7 | 46 s | 0 s |
| laser+defence | 0:39 | 0:44 | 16.7 s | 1.66 | 1.44 | 4:48 | 0.1 | 75 s | 1 s |
| torpedo+laser | 0:39 | 0:44 | 11.7 s | 1.78 | 1.23 | 1:58 | 0.5 | 43 s | 0 s |
| mine+mobility | 0:39 | 0:44 | 14.7 s | 1.70 | 1.22 | 3:06 | 0.8 | 51 s | 0 s |

**Capital ships and builds.** The pilot always fights a capital ship it can reach, so *avoided* tells little.

| Strategy | First capital | First outcome | Builds (runs) |
|---|---|---|---|
| random | 3:27 | killed 12, avoided 0, escaped 0, none 0 | Interceptor / bulwark 2, Scanner prospector / minelayer 1, Cone gunship / torpedo boat 1, Gunship / brawler 1, Bulwark 1, Cone gunship 1, Torpedo boat / interceptor 1, Gunship 1, Gunship / prospector 1, Singularity torpedo boat 1, Torpedo boat / gunship 1 |
| laser+defence | 3:27 | killed 12, avoided 0, escaped 0, none 0 | Cone gunship 7, Chain-lance gunship 3, Heavy-lance gunship 1, Array gunship 1 |
| torpedo+laser | 3:27 | killed 9, avoided 0, escaped 0, none 1 | Singularity torpedo boat 3, Precision torpedo boat 3, Heavy torpedo boat / gunship 3, Heavy torpedo boat 3 |
| mine+mobility | 3:27 | killed 12, avoided 0, escaped 0, none 0 | Minefield minelayer 6, Chain-reaction minelayer 4, Minefield minelayer / interceptor 1, Chain-reaction minelayer / interceptor 1 |

## History

**24 December 2026: solid rock and hulls** (owner's device reports: "I shouldn't be able to fly through this"). Rock meets
the ship at its full radius (was 0.88 of it) and hulls are kept apart. Not a balance change, but runs are a little shorter.
Mean time, main / this change, same seeds: random 7:01 / 7:11, laser+defence 8:19 / 7:40, torpedo+laser 7:14 / 6:41,
mine+mobility 7:38 / 7:24. Survived: 5/48 / 4/48. No tuning followed.

**24 November 2026: balance parts never run out** (owner: "past a certain level the ship becomes very slow and
difficult to handle, as you can no longer upgrade certain elements or they show up very rarely"). Every part adds
power, heat or mass; the core, cooling and frame were the only way to raise the ratings, stopped at level 3, and were
dealt every other opening. A long run sat on the floors (speed 0.60, acceleration 0.55, guns cycling at half rate).
Now they have no top in the Arcade (`limitOf`), and a load a quarter past its rating (`SAG`) puts its fix in the
ship slot at every opening. 24 runs a strategy, capped at 25:00, before / after:

| Strategy | Mean time | Refits | Survived |
|---|---|---|---|
| random | 6:53 / 7:35 | 13.1 / 20.8 | 0 / 1 |
| laser+defence | 9:27 / 8:07 | 30.2 / 24.8 | 3 / 1 |
| torpedo+laser | 6:47 / 6:48 | 15.6 / 15.8 | 0 / 0 |
| mine+mobility | 8:24 / 8:14 | 18.8 / 18.3 | 0 / 0 |

The pilot's runs split early (a different card dealt), so a few long laser+defence runs fall either way; the
survivors are the point. Before, all three laser+defence survivors ended at the floors with loads of 74/17 power and
60/20 heat; after, the survivor ended at full speed and cooldown (fitted 50 cores, 51 coolant loops, 38 frames by
25:00, the only parts left). Real-device feel not measured.

**17 November 2026: a livelier opening** (owner: "too slow and easy at the start, the enemy ships feel dumb and
always miss"). Arcade only (`ARCADE_EDGE` in `sim/director.ts`, `World.approachAhead`): fans of fire lead the ship by
0.6 of the shot's flight (the hunter's lead from 0.55 to 0.75); the hulls commit from the start instead of looking
the ship over first (approaches 75 s ahead); and a sharper opening that fades out by 4:00 (bigger, quicker waves,
quicker and tighter fire). First three minutes, 16 random runs: kills in minute 1 from 6.2 to 8.6 a run, hits taken
in minute 2 from 0.19 to 0.38. Whole runs about 30 s shorter (tables above against the 14 November evening's 7:09,
8:19, 7:27, 7:15), 4 of 48 survive 10:00. First refit 0:40 (was 0:50). An earlier try that kept the sharper
opening all run left no run alive at 10:00.

**14 November 2026, evening: the bay opens by itself between waves whenever a refit is paid for** (owner's call), not
once per quiet spell. The tables above press B as well. With `PILOT_NO_B=1`: mean times 7:10, 7:58, 7:21, 7:01;
refits 11.8, 12.8, 15.8, 11.0; first bay 0:55; about one opening a minute, 30 s from a price aboard to the bay (the
wave has to clear). Most of the gap to the B tables is the focus pilots saving for a part they cannot fit yet: leaving
with Cyrite unspent, the bay waits one price further on, while the B pilot looks again every 4 s.

**14 November 2026, release 1 of the Arcade plan** (the bay once per quiet spell with Fit another, the
difficulty step, the roll lesson). The tables above are with the pilot pressing B in a quiet moment when a refit is
paid for, as a player who knows the key would. With `PILOT_NO_B=1` (the bay only opens by itself) the pilot takes
fewer refits (random 12.1, laser+defence 13.0, torpedo+laser 16.5, mine+mobility 11.6), waits about 30 s from a
price aboard to the bay, and opens it about once a minute; first refit 0:55. Mean times 6:59, 7:48, 7:34, 7:09.

**What made the Arcade harder after 7 November.** The 7 November table (below) was written before #483 and #485
were merged under #484. Flying the commits: d219cd7 (before #483) is the 7 November table; bc85100 (#483, livelier
upgrades: reactor wired in, deflectors, point defence, chain lances) cost laser+defence six refits and 0:43
(8:43 to 8:00); #485 (stations) changed nothing; 80bf343 (#484, the pack) took another 0:14 to 0:32 a strategy. Every
commit after it to bf3ed72 flies the same numbers.

| Commit | random | laser+defence | torpedo+laser | mine+mobility |
|---|---|---|---|---|
| d219cd7 (before #483) | 7:01, 2/12 | 8:43, 4/12 | 7:38, 1/12 | 8:06, 2/12 |
| bc85100 (#483) | 6:51, 0/12 | 8:00, 3/12 | 7:13, 2/12 | 7:56, 0/12 |
| 80bf343 (#484) to bf3ed72 | 6:44, 0/12 | 7:46, 1/12 | 6:41, 1/12 | 7:17, 2/12 |

**7 November 2026** (written with #484; flies like d219cd7):

| Strategy | Mean time | Contacts | Krail wreck / rock | Wreck share | First refit | Refits | Score | Survived |
|---|---|---|---|---|---|---|---|---|
| random | 7:10 | 23.2 | 597 / 224 | 73% | 0:53 | 14.8 | 67,428 | 1/12 |
| laser+defence | 8:33 | 31.2 | 1011 / 561 | 64% | 0:53 | 18.3 | 306,314 | 4/12 |
| torpedo+laser | 7:15 | 30.3 | 946 / 238 | 80% | 0:53 | 17.1 | 113,252 | 2/12 |
| mine+mobility | 6:37 | 24.3 | 581 / 182 | 76% | 0:53 | 12.5 | 56,962 | 1/12 |
