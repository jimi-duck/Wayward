# Duel balance: one against one

Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to
3 rounds) in every pairing of the 12 ships, each way round, 1 match a pairing a way; each keeps its
ship for the match. A Duel's hits do 1/3 of their damage. Bots are not people: this finds how long a round runs and
a ship that wins everything, not how a duel feels.

**Rounds**: 558. Length p10 43 s, median 54 s, p90 72 s; 97% between 30 and 90 s.
Ended by a kill 100%, on time 0%, drawn 0%. The fence closed in 3% of rounds. The two were within laser reach (110) 83% of the fighting time, and one was out of the other's sight 14% of it.
**Matches**: 144 finished, 0 not within 20 minutes; mean 242 s (picks and counts included).
**Ends**: the west end took 47% of the rounds won (the field is mirrored: near half is right).

**Ships** (rounds won of rounds decided, against every ship but itself)

| Ship | Army | Rounds won | Best against | Worst against |
|---|---|---|---|---|
| Enforcer | Custody | 60% | Shade 100% | Heavy cruiser 25% |
| Strike fighter | The Gutter | 57% | Heavy cruiser 100% | Interceptor 14% |
| Patrol fighter | Custody | 55% | Web layer 86% | Interceptor 25% |
| Spine lancer | The Thren | 51% | Shade 100% | Heavy cruiser 0% |
| Shade | The Office | 51% | Interceptor 100% | Enforcer 0% |
| Mote | The Thren | 48% | Heavy cruiser 100% | Patrol fighter 33% |
| Plasma cruiser | The Office | 48% | Web layer 100% | Heavy cruiser 0% |
| Ambush fighter | The Office | 48% | Heavy cruiser 100% | Shade 0% |
| Interceptor | The Gutter | 46% | Heavy cruiser 100% | Shade 0% |
| Web layer | The Thren | 46% | Ambush fighter 100% | Plasma cruiser 0% |
| Hunter | The Gutter | 46% | Interceptor 86% | Enforcer 14% |
| Heavy cruiser | Custody | 44% | Plasma cruiser 100% | Interceptor 0% |

36 s to fly.
