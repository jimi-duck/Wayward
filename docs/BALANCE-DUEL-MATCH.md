# Duel balance: one against one

Written by `npm run pilot:duel-match`: two bots at the practice bot’s skill fly whole Duels (first to
3 rounds) in every pairing of the 12 ships, each way round, 1 match a pairing a way; each keeps its
ship for the match. A Duel's hits do 1/3 of their damage. Bots are not people: this finds how long a round runs and
a ship that wins everything, not how a duel feels.

**Rounds**: 541. Length p10 44 s, median 56 s, p90 74 s; 97% between 30 and 90 s.
Ended by a kill 100%, on time 0%, drawn 0%. The fence closed in 3% of rounds. The two were within laser reach (110) 82% of the fighting time.
**Matches**: 144 finished, 0 not within 20 minutes; mean 242 s (picks and counts included).
**Ends**: the west end took 53% of the rounds won (the field is mirrored: near half is right).

**Ships** (rounds won of rounds decided, against every ship but itself)

| Ship | Army | Rounds won | Best against | Worst against |
|---|---|---|---|---|
| Spine lancer | The Thren | 68% | Interceptor 100% | Heavy cruiser 0% |
| Shade | The Office | 56% | Mote 100% | Enforcer 0% |
| Enforcer | Custody | 54% | Shade 100% | Heavy cruiser 0% |
| Strike fighter | The Gutter | 50% | Heavy cruiser 100% | Interceptor 14% |
| Patrol fighter | Custody | 49% | Ambush fighter 75% | Shade 14% |
| Hunter | The Gutter | 49% | Interceptor 100% | Plasma cruiser 0% |
| Web layer | The Thren | 47% | Interceptor 86% | Enforcer 0% |
| Plasma cruiser | The Office | 47% | Hunter 100% | Heavy cruiser 0% |
| Heavy cruiser | Custody | 47% | Enforcer 100% | Interceptor 0% |
| Mote | The Thren | 47% | Heavy cruiser 86% | Shade 0% |
| Interceptor | The Gutter | 46% | Heavy cruiser 100% | Hunter 0% |
| Ambush fighter | The Office | 42% | Plasma cruiser 100% | Web layer 14% |

48 s to fly.
