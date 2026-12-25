# Race balance

Written by `npm run pilot:race`: six bots race whole races (3 laps) on every track, 24 races a track with the
skills spread as on the grid and ships drawn at random, then twice as many with every bot at one skill (0.85) for the
ship table. Bots are not people: this finds a race that drags, a ship that wins everything and items that never
matter, not whether it is fun. Targets from the plan in brackets.

| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |
|---|---|---|---|---|---|---|---|
| Kellern Ring | 24 of 24 | 110 s (108 to 111) | 9 | 0% | 0.6 s | 2% | 0.0 |

**All tracks** (targets in brackets): winner home median 110 s (120 to 180); lead changes median 9 (3 or more);
won from 4th or lower at the last lap 0% (10 to 20%); off the lane 2% (under 5%);
the leader spun out on the last lap 0.00 times a race (under 1).

**Items**, a race on average: crates taken 35.9, shields that took a hit 0.2.

| Item | Used a race | Hits a race | Weight first / last |
|---|---|---|---|
| Boost cell | 6.0 | – | 25 / 20 |
| Mine | 4.3 | 3.2 | 28 / 6 |
| Shield | 3.3 | – | 22 / 4 |
| Seeker | 2.0 | 1.5 | 0 / 22 |
| Web | 2.1 | 1.8 | 10 / 12 |
| Smoke | 2.4 | – | 15 / 4 |
| Tow line | 1.5 | – | 0 / 16 |
| Lane skip | 1.2 | – | 0 / 16 |

**Ships** (every bot at one skill; a fair share of wins is 17%, target 12 to 22%)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Plasma cruiser | The Office | 22 | 27% | 3.2 |
| Interceptor | The Gutter | 21 | 24% | 3.5 |
| Strike fighter | The Gutter | 21 | 24% | 3.8 |
| Web layer | The Thren | 23 | 22% | 3.1 |
| Shade | The Office | 24 | 21% | 3.6 |
| Heavy cruiser | Custody | 23 | 17% | 2.8 |
| Mote | The Thren | 27 | 15% | 3.6 |
| Spine lancer | The Thren | 27 | 15% | 3.4 |
| Patrol fighter | Custody | 23 | 13% | 4.0 |
| Hunter | The Gutter | 23 | 13% | 3.1 |
| Ambush fighter | The Office | 23 | 9% | 4.1 |
| Enforcer | Custody | 31 | 6% | 3.7 |

23 s to fly.
