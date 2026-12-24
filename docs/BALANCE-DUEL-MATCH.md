# Duel balance: one against one

Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to
3 rounds) in every pairing of the 12 ships, each way round, 2 matches a pairing a way; each keeps its
ship for the match. A Duel's hits do 1/3 of their damage. Bots are not people: this finds how long a round runs and
a ship that wins everything, not how a duel feels.

**Rounds**: 1093. Length p10 35 s, median 48 s, p90 75 s; 92% between 30 and 90 s.
Ended by a kill 98%, on time 2%, drawn 0%. The fence closed in 23% of rounds.
**Matches**: 288 finished, 0 not within 20 minutes; mean 223 s (picks and counts included).
**Ends**: the west end took 49% of the rounds won (the field is mirrored: near half is right).

**Ships** (rounds won of rounds decided, against every ship but itself)

| Ship | Army | Rounds won | Best against | Worst against |
|---|---|---|---|---|
| Mote | The Thren | 57% | Heavy cruiser 80% | Enforcer 31% |
| Spine lancer | The Thren | 57% | Web layer 92% | Heavy cruiser 8% |
| Plasma cruiser | The Office | 56% | Web layer 92% | Heavy cruiser 0% |
| Ambush fighter | The Office | 53% | Heavy cruiser 92% | Hunter 33% |
| Strike fighter | The Gutter | 52% | Heavy cruiser 92% | Interceptor 0% |
| Interceptor | The Gutter | 51% | Strike fighter 100% | Web layer 0% |
| Heavy cruiser | Custody | 48% | Enforcer 100% | Interceptor 8% |
| Enforcer | Custody | 48% | Shade 86% | Heavy cruiser 0% |
| Hunter | The Gutter | 46% | Patrol fighter 79% | Spine lancer 14% |
| Web layer | The Thren | 46% | Interceptor 100% | Plasma cruiser 8% |
| Patrol fighter | Custody | 44% | Enforcer 69% | Interceptor 20% |
| Shade | The Office | 43% | Interceptor 92% | Enforcer 14% |

38 s to fly.
