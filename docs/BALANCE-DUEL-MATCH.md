# Duel balance: one against one

Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to
3 rounds) in every pairing of the 12 ships, each way round, 1 match a pairing a way; each keeps its
ship for the match. A Duel's hits do 1/1.5 of their damage. Bots are not people: this finds how long a round runs and
a ship that wins everything, not how a duel feels.

**Rounds**: 563. Length p10 41 s, median 102 s, p90 150 s; 40% between 30 and 90 s.
Ended by a kill 90%, on time 10%, drawn 1%. The fence closed in 68% of rounds. The two were within laser reach (110) 81% of the fighting time, and one was out of the other's sight 21% of it. Runs (a bot turning to run: shield low, behind): 1492, 2.7 a round; 35% broke contact (out of sight for 2 s within 10 s).
**Matches**: 143 finished, 1 not within 20 minutes; mean 393 s (picks and counts included).
**Ends**: the west end took 65% of the rounds won (the field is mirrored: near half is right).

**Ships** (rounds won of rounds decided, against every ship but itself)

| Ship | Army | Rounds won | Best against | Worst against |
|---|---|---|---|---|
| Spine lancer | The Thren | 59% | Hunter 86% | Strike fighter 38% |
| Interceptor | The Gutter | 58% | Strike fighter 100% | Hunter 14% |
| Hunter | The Gutter | 55% | Interceptor 86% | Heavy cruiser 0% |
| Ambush fighter | The Office | 54% | Plasma cruiser 100% | Interceptor 14% |
| Strike fighter | The Gutter | 53% | Patrol fighter 100% | Interceptor 0% |
| Enforcer | Custody | 49% | Heavy cruiser 86% | Patrol fighter 14% |
| Shade | The Office | 49% | Interceptor 86% | Web layer 0% |
| Patrol fighter | Custody | 48% | Enforcer 86% | Strike fighter 0% |
| Plasma cruiser | The Office | 47% | Heavy cruiser 100% | Ambush fighter 0% |
| Web layer | The Thren | 43% | Shade 100% | Heavy cruiser 0% |
| Heavy cruiser | Custody | 43% | Hunter 100% | Plasma cruiser 0% |
| Mote | The Thren | 42% | Shade 57% | Hunter 14% |

61 s to fly.
