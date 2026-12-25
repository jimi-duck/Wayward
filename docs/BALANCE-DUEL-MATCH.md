# Duel balance: one against one

Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to
3 rounds) in every pairing of the 12 ships, each way round, 1 match a pairing a way; each keeps its
ship for the match. A Duel's hits do 1/1 of their damage. Bots are not people: this finds how long a round runs and
a ship that wins everything, not how a duel feels.

**Rounds**: 579. Length p10 27 s, median 65 s, p90 112 s; 55% between 30 and 90 s.
Ended by a kill 99%, on time 1%, drawn 0%. The fence closed in 59% of rounds. The two were within laser reach (110) 55% of the fighting time, and one was out of the other's sight 56% of it. Runs (a bot turning to run: shield low, behind): 1131, 2.0 a round; 51% broke contact (out of sight for 2 s within 10 s). Radar contacts 3.4 a round; supply drops 1.5 a round, 52% taken.
**Matches**: 144 finished, 0 not within 20 minutes; mean 299 s (picks and counts included).
**Ends**: the west end took 57% of the rounds won (the field is mirrored: near half is right).

**Maps** (each match moves on to the next map)

| Map | Rounds | Median length | On time | Gate trips a round | West end won |
|---|---|---|---|---|---|
| The Belt | 116 | 67 s | 2% | 0.7 | 63% |
| Twin Fields | 115 | 62 s | 0% | 1.5 | 55% |
| The Hollow | 113 | 102 s | 1% | 1.4 | 58% |
| Open Sky | 121 | 53 s | 1% | 0.9 | 54% |
| The Lanes | 114 | 43 s | 1% | 0.3 | 56% |

**Ships** (rounds won of rounds decided, against every ship but itself)

| Ship | Army | Rounds won | Best against | Worst against |
|---|---|---|---|---|
| Mote | The Thren | 66% | Heavy cruiser 100% | Hunter 38% |
| Enforcer | Custody | 58% | Web layer 100% | Shade 44% |
| Hunter | The Gutter | 52% | Spine lancer 67% | Strike fighter 25% |
| Heavy cruiser | Custody | 51% | Strike fighter 86% | Interceptor 0% |
| Plasma cruiser | The Office | 51% | Spine lancer 86% | Heavy cruiser 14% |
| Spine lancer | The Thren | 49% | Ambush fighter 86% | Plasma cruiser 14% |
| Ambush fighter | The Office | 48% | Interceptor 86% | Heavy cruiser 14% |
| Shade | The Office | 48% | Patrol fighter 75% | Mote 25% |
| Strike fighter | The Gutter | 47% | Patrol fighter 75% | Heavy cruiser 14% |
| Interceptor | The Gutter | 45% | Heavy cruiser 100% | Ambush fighter 14% |
| Patrol fighter | Custody | 43% | Interceptor 67% | Enforcer 25% |
| Web layer | The Thren | 42% | Spine lancer 67% | Enforcer 0% |

53 s to fly.
