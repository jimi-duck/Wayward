# Duel balance: one against one

Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to
3 rounds) in every pairing of the 12 ships, each way round, 1 match a pairing a way; each keeps its
ship for the match. A Duel's hits do 1/2.2 of their damage. Bots are not people: this finds how long a round runs and
a ship that wins everything, not how a duel feels.

**Rounds**: 573. Length p10 48 s, median 103 s, p90 150 s; 40% between 30 and 90 s.
Ended by a kill 89%, on time 10%, drawn 0%. The fence closed in 86% of rounds. The two were within laser reach (110) 81% of the fighting time, and one was out of the other's sight 32% of it. Runs (a bot turning to run: shield low, behind): 1594, 2.8 a round; 62% broke contact (out of sight for 2 s within 10 s). Radar contacts 5.0 a round; supply drops 2.1 a round, 46% taken.
**Matches**: 144 finished, 0 not within 20 minutes; mean 413 s (picks and counts included).
**Ends**: the west end took 59% of the rounds won (the field is mirrored: near half is right).

**Ships** (rounds won of rounds decided, against every ship but itself)

| Ship | Army | Rounds won | Best against | Worst against |
|---|---|---|---|---|
| Mote | The Thren | 61% | Enforcer 100% | Ambush fighter 38% |
| Patrol fighter | Custody | 56% | Enforcer 75% | Strike fighter 14% |
| Ambush fighter | The Office | 55% | Spine lancer 86% | Web layer 25% |
| Web layer | The Thren | 53% | Hunter 86% | Mote 25% |
| Shade | The Office | 51% | Interceptor 75% | Web layer 33% |
| Heavy cruiser | Custody | 49% | Strike fighter 75% | Interceptor 14% |
| Plasma cruiser | The Office | 49% | Web layer 67% | Interceptor 25% |
| Hunter | The Gutter | 48% | Interceptor 86% | Web layer 14% |
| Enforcer | Custody | 46% | Web layer 67% | Mote 0% |
| Strike fighter | The Gutter | 44% | Patrol fighter 86% | Spine lancer 14% |
| Interceptor | The Gutter | 44% | Heavy cruiser 86% | Hunter 14% |
| Spine lancer | The Thren | 44% | Strike fighter 86% | Mote 0% |

83 s to fly.
