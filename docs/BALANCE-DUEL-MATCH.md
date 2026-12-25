# Duel balance: one against one

Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to
3 rounds) in every pairing of the 12 ships, each way round, 1 match a pairing a way; each keeps its
ship for the match. A Duel's hits do 1/2.2 of their damage. Bots are not people: this finds how long a round runs and
a ship that wins everything, not how a duel feels.

**Rounds**: 567. Length p10 54 s, median 112 s, p90 150 s; 31% between 30 and 90 s.
Ended by a kill 87%, on time 12%, drawn 1%. The fence closed in 89% of rounds. The two were within laser reach (110) 70% of the fighting time, and one was out of the other's sight 39% of it. Runs (a bot turning to run: shield low, behind): 1291, 2.3 a round; 46% broke contact (out of sight for 2 s within 10 s). Radar contacts 3.8 a round; supply drops 2.2 a round, 44% taken.
**Matches**: 144 finished, 0 not within 20 minutes; mean 438 s (picks and counts included).
**Ends**: the west end took 58% of the rounds won (the field is mirrored: near half is right).

**Maps** (each match moves on to the next map)

| Map | Rounds | Median length | On time | Gate trips a round | West end won |
|---|---|---|---|---|---|
| The Belt | 119 | 108 s | 11% | 0.8 | 55% |
| Twin Fields | 112 | 110 s | 16% | 1.4 | 62% |
| The Hollow | 116 | 125 s | 11% | 2.1 | 57% |
| Open Sky | 111 | 106 s | 6% | 0.9 | 59% |
| The Lanes | 109 | 111 s | 15% | 0.5 | 55% |

**Ships** (rounds won of rounds decided, against every ship but itself)

| Ship | Army | Rounds won | Best against | Worst against |
|---|---|---|---|---|
| Interceptor | The Gutter | 62% | Enforcer 75% | Hunter 25% |
| Hunter | The Gutter | 59% | Patrol fighter 86% | Enforcer 0% |
| Ambush fighter | The Office | 58% | Mote 100% | Spine lancer 38% |
| Spine lancer | The Thren | 56% | Plasma cruiser 100% | Interceptor 25% |
| Shade | The Office | 50% | Web layer 100% | Strike fighter 14% |
| Patrol fighter | Custody | 49% | Mote 100% | Hunter 14% |
| Strike fighter | The Gutter | 48% | Shade 86% | Spine lancer 14% |
| Enforcer | Custody | 45% | Hunter 100% | Ambush fighter 14% |
| Plasma cruiser | The Office | 44% | Shade 63% | Spine lancer 0% |
| Web layer | The Thren | 44% | Heavy cruiser 75% | Shade 0% |
| Heavy cruiser | Custody | 43% | Strike fighter 63% | Mote 0% |
| Mote | The Thren | 42% | Heavy cruiser 100% | Patrol fighter 0% |

79 s to fly.
