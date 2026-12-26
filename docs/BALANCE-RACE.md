# Race balance

Written by `npm run pilot:race`: six bots race whole races (3 laps) on every track, 24 races a track with the
skills spread as on the grid and ships drawn at random, then twice as many with every bot at one skill (0.85) for the
ship table. Bots are not people: this finds a race that drags, a ship that wins everything and items that never
matter, not whether it is fun. Targets from the plan in brackets.

| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |
|---|---|---|---|---|---|---|---|
| Kellern Ring | 24 of 24 | 108 s (107 to 111) | 10 | 8% | 0.6 s | 0% | 0.0 |
| Drift Belt | 24 of 24 | 101 s (99 to 102) | 5 | 0% | 1.3 s | 0% | 0.0 |
| Gate Loop | 24 of 24 | 85 s (84 to 86) | 7 | 4% | 0.6 s | 0% | 0.0 |
| Sentinel Run | 24 of 24 | 95 s (93 to 96) | 5 | 0% | 0.9 s | 0% | 0.0 |

**All tracks** (targets in brackets): winner home median 98 s (120 to 180); lead changes median 7 (3 or more);
won from 4th or lower at the last lap 3% (10 to 20%); off the lane 0% (under 5%);
the leader spun out on the last lap 0.04 times a race (under 1).

**Items**, a race on average: crates taken 32.1, shields that took a hit 0.4.

| Item | Used a race | Hits a race | Weight first / last |
|---|---|---|---|
| Boost cell | 5.7 | – | 25 / 20 |
| Mine | 4.3 | 3.4 | 28 / 6 |
| Shield | 3.4 | – | 22 / 4 |
| Seeker | 1.6 | 1.2 | 0 / 22 |
| Web | 2.3 | 2.0 | 10 / 12 |
| Smoke | 2.4 | – | 15 / 4 |
| Tow line | 1.1 | – | 0 / 16 |
| Lane skip | 1.1 | – | 0 / 16 |

**Ships** (every bot at one skill; a fair share of wins is 17%, target 12 to 22%)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Heavy cruiser | Custody | 95 | 20% | 3.5 |
| Web layer | The Thren | 103 | 19% | 3.1 |
| Strike fighter | The gangs | 95 | 19% | 3.3 |
| Spine lancer | The Thren | 106 | 19% | 3.7 |
| Interceptor | The gangs | 87 | 18% | 3.2 |
| Mote | The Thren | 101 | 18% | 3.3 |
| Shade | The secret police | 91 | 18% | 3.7 |
| Hunter | The gangs | 97 | 14% | 3.6 |
| Enforcer | Custody | 108 | 14% | 3.7 |
| Patrol fighter | Custody | 87 | 14% | 3.4 |
| Ambush fighter | The secret police | 89 | 13% | 3.6 |
| Plasma cruiser | The secret police | 93 | 13% | 3.8 |

55 s to fly.
