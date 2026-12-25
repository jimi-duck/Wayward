# Race balance

Written by `npm run pilot:race`: six bots race whole races (3 laps) on every track, 16 races a track with the
skills spread as on the grid and ships drawn at random, then twice as many with every bot at one skill (0.85) for the
ship table. Bots are not people: this finds a race that drags, a ship that wins everything and items that never
matter, not whether it is fun. Targets from the plan in brackets.

| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |
|---|---|---|---|---|---|---|---|
| Kellern Ring | 16 of 16 | 110 s (108 to 111) | 7 | 6% | 0.9 s | 2% | 0.0 |
| Drift Belt | 16 of 16 | 105 s (102 to 107) | 7 | 0% | 1.5 s | 7% | 0.1 |
| Gate Loop | 16 of 16 | 86 s (85 to 88) | 5 | 0% | 1.0 s | 2% | 0.1 |
| Sentinel Run | 16 of 16 | 96 s (95 to 100) | 6 | 0% | 0.9 s | 1% | 0.0 |

**All tracks** (targets in brackets): winner home median 101 s (120 to 180); lead changes median 6 (3 or more);
won from 4th or lower at the last lap 2% (10 to 20%); off the lane 3% (under 5%);
the leader spun out on the last lap 0.11 times a race (under 1).

**Items**, a race on average: crates taken 33.2, shields that took a hit 0.4.

| Item | Used a race | Hits a race | Weight first / last |
|---|---|---|---|
| Boost cell | 5.6 | – | 25 / 20 |
| Mine | 4.1 | 3.0 | 28 / 6 |
| Shield | 3.8 | – | 22 / 4 |
| Seeker | 1.6 | 1.0 | 0 / 22 |
| Web | 2.6 | 2.3 | 10 / 12 |
| Smoke | 2.1 | – | 15 / 4 |
| Tow line | 1.2 | – | 0 / 16 |
| Lane skip | 1.4 | – | 0 / 16 |

**Ships** (every bot at one skill; a fair share of wins is 17%, target 12 to 22%)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Interceptor | The Gutter | 61 | 38% | 2.8 |
| Web layer | The Thren | 69 | 35% | 2.4 |
| Shade | The Office | 58 | 24% | 3.0 |
| Ambush fighter | The Office | 66 | 23% | 2.9 |
| Mote | The Thren | 69 | 20% | 3.1 |
| Hunter | The Gutter | 58 | 14% | 3.7 |
| Heavy cruiser | Custody | 56 | 11% | 4.1 |
| Enforcer | Custody | 75 | 11% | 3.8 |
| Patrol fighter | Custody | 64 | 9% | 3.5 |
| Spine lancer | The Thren | 73 | 5% | 4.2 |
| Plasma cruiser | The Office | 59 | 5% | 4.9 |
| Strike fighter | The Gutter | 60 | 5% | 3.6 |

49 s to fly.
