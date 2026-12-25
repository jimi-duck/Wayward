# Race balance

Written by `npm run pilot:race`: six bots race whole races (3 laps) on every track, 24 races a track with the
skills spread as on the grid and ships drawn at random, then twice as many with every bot at one skill (0.85) for the
ship table. Bots are not people: this finds a race that drags, a ship that wins everything and items that never
matter, not whether it is fun. Targets from the plan in brackets.

| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |
|---|---|---|---|---|---|---|---|
| Kellern Ring | 24 of 24 | 110 s (107 to 112) | 8 | 4% | 1.2 s | 2% | 0.0 |
| Drift Belt | 24 of 24 | 106 s (104 to 107) | 8 | 4% | 0.9 s | 7% | 0.2 |
| Gate Loop | 24 of 24 | 87 s (86 to 89) | 7 | 8% | 0.8 s | 3% | 0.0 |
| Sentinel Run | 24 of 24 | 97 s (94 to 99) | 5 | 4% | 1.5 s | 1% | 0.0 |

**All tracks** (targets in brackets): winner home median 103 s (120 to 180); lead changes median 6 (3 or more);
won from 4th or lower at the last lap 5% (10 to 20%); off the lane 3% (under 5%);
the leader spun out on the last lap 0.14 times a race (under 1).

**Items**, a race on average: crates taken 34.3, shields that took a hit 0.3.

| Item | Used a race | Hits a race | Weight first / last |
|---|---|---|---|
| Boost cell | 5.9 | – | 25 / 20 |
| Mine | 4.4 | 3.3 | 28 / 6 |
| Shield | 3.1 | – | 22 / 4 |
| Seeker | 2.0 | 1.5 | 0 / 22 |
| Web | 2.2 | 2.0 | 10 / 12 |
| Smoke | 2.4 | – | 15 / 4 |
| Tow line | 1.5 | – | 0 / 16 |
| Lane skip | 1.3 | – | 0 / 16 |

**Ships** (every bot at one skill; a fair share of wins is 17%, target 12 to 22%)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Interceptor | The Gutter | 87 | 23% | 3.2 |
| Spine lancer | The Thren | 106 | 23% | 3.6 |
| Patrol fighter | Custody | 87 | 22% | 3.3 |
| Enforcer | Custody | 108 | 18% | 3.3 |
| Web layer | The Thren | 103 | 17% | 3.5 |
| Plasma cruiser | The Office | 93 | 16% | 3.7 |
| Strike fighter | The Gutter | 95 | 16% | 3.6 |
| Shade | The Office | 91 | 14% | 3.7 |
| Mote | The Thren | 101 | 14% | 3.4 |
| Heavy cruiser | Custody | 95 | 14% | 3.5 |
| Hunter | The Gutter | 97 | 12% | 3.6 |
| Ambush fighter | The Office | 89 | 11% | 3.6 |

68 s to fly.
