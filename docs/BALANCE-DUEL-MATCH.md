# Duel balance: one against one

Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to
3 rounds) in every pairing of the 12 ships, each way round, 1 match a pairing a way; each keeps its
ship for the match. A Duel's hits do 1/2.2 of their damage. Bots are not people: this finds how long a round runs and
a ship that wins everything, not how a duel feels.

**Rounds**: 579. Length p10 42 s, median 86 s, p90 150 s; 52% between 30 and 90 s.
Ended by a kill 88%, on time 12%, drawn 0%. The fence closed in 61% of rounds. The two were within laser reach (110) 78% of the fighting time, and one was out of the other's sight 25% of it. Runs (a bot turning to run: shield low, behind): 1654, 2.9 a round; 38% broke contact (out of sight for 2 s within 10 s).
**Matches**: 144 finished, 0 not within 20 minutes; mean 389 s (picks and counts included).
**Ends**: the west end took 63% of the rounds won (the field is mirrored: near half is right).

**Ships** (rounds won of rounds decided, against every ship but itself)

| Ship | Army | Rounds won | Best against | Worst against |
|---|---|---|---|---|
| Ambush fighter | The Office | 59% | Shade 100% | Web layer 40% |
| Spine lancer | The Thren | 56% | Web layer 100% | Heavy cruiser 40% |
| Plasma cruiser | The Office | 56% | Mote 86% | Heavy cruiser 33% |
| Patrol fighter | Custody | 55% | Shade 86% | Plasma cruiser 25% |
| Strike fighter | The Gutter | 53% | Hunter 75% | Heavy cruiser 33% |
| Heavy cruiser | Custody | 52% | Strike fighter 67% | Ambush fighter 14% |
| Enforcer | Custody | 52% | Interceptor 67% | Hunter 33% |
| Interceptor | The Gutter | 48% | Mote 75% | Ambush fighter 25% |
| Shade | The Office | 45% | Hunter 75% | Ambush fighter 0% |
| Hunter | The Gutter | 45% | Enforcer 67% | Strike fighter 25% |
| Mote | The Thren | 40% | Web layer 86% | Patrol fighter 14% |
| Web layer | The Thren | 39% | Interceptor 67% | Spine lancer 0% |

105 s to fly.
