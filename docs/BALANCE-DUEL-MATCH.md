# Duel balance: one against one

Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to
3 rounds) in every pairing of the 12 ships, each way round, 1 match a pairing a way; each keeps its
ship for the match. A Duel's hits do 1/2 of their damage. Bots are not people: this finds how long a round runs and
a ship that wins everything, not how a duel feels.

**Rounds**: 508. Length p10 57 s, median 103 s, p90 180 s; 42% between 30 and 90 s.
Ended by a kill 86%, on time 14%, drawn 0%. The fence closed in 58% of rounds. The two were within laser reach (110) 87% of the fighting time, and one was out of the other's sight 15% of it. Runs (a bot turning to run: shield low, behind): 1409, 2.8 a round; 24% broke contact (out of sight for 2 s within 10 s).
**Matches**: 144 finished, 0 not within 20 minutes; mean 418 s (picks and counts included).
**Ends**: the west end took 54% of the rounds won (the field is mirrored: near half is right).

**Ships** (rounds won of rounds decided, against every ship but itself)

| Ship | Army | Rounds won | Best against | Worst against |
|---|---|---|---|---|
| Interceptor | The Gutter | 78% | Patrol fighter 100% | Shade 33% |
| Shade | The Office | 77% | Patrol fighter 100% | Hunter 14% |
| Hunter | The Gutter | 75% | Patrol fighter 100% | Ambush fighter 25% |
| Ambush fighter | The Office | 68% | Patrol fighter 100% | Web layer 14% |
| Web layer | The Thren | 68% | Patrol fighter 100% | Shade 25% |
| Mote | The Thren | 65% | Enforcer 100% | Interceptor 0% |
| Strike fighter | The Gutter | 46% | Enforcer 100% | Interceptor 0% |
| Patrol fighter | Custody | 35% | Enforcer 86% | Interceptor 0% |
| Enforcer | Custody | 26% | Plasma cruiser 75% | Interceptor 0% |
| Heavy cruiser | Custody | 24% | Spine lancer 56% | Interceptor 0% |
| Plasma cruiser | The Office | 22% | Heavy cruiser 57% | Interceptor 0% |
| Spine lancer | The Thren | 17% | Plasma cruiser 50% | Interceptor 0% |

91 s to fly.
