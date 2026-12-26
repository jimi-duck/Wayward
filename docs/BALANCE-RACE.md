# Race balance

Written by `npm run pilot:race`: eight bots race whole races (3 laps) on every track. 24 races a track at Pilot
class with the seven rivals as the game lines them up and a stand-in for you at the back; half as many at Cadet and
at Ace; then twice as many with every bot at one skill (0.85) and ships drawn at random, for the ship table. Bots
are not people: this finds a race that drags, a ship that wins everything and items that never matter, not
whether it is fun. Targets from the plan in brackets.

| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |
|---|---|---|---|---|---|---|---|
| Kellern Ring | 24 of 24 | 108 s (107 to 109) | 11 | 13% | 0.6 s | 0% | 0.0 |
| Drift Belt | 24 of 24 | 101 s (99 to 102) | 5 | 4% | 1.6 s | 0% | 0.0 |
| Gate Loop | 24 of 24 | 85 s (84 to 86) | 8 | 17% | 0.5 s | 0% | 0.0 |
| Sentinel Run | 24 of 24 | 95 s (92 to 97) | 6 | 8% | 1.2 s | 0% | 0.0 |

**All tracks** (targets in brackets): winner home median 98 s (120 to 180); lead changes median 7 (3 or more);
won from 4th or lower at the last lap 10% (10 to 20%); off the lane 0% (under 5%);
the leader spun out on the last lap 0.15 times a race (under 1).

**Classes**, all tracks: winner home median Cadet 115 s (48 of 48 finished, lead changes 8), Ace 91 s (48 of 48 finished, lead changes 7); Pilot 98 s.

**Items**, a race on average: crates taken 37.7, shields that took a hit 0.4.

| Item | Used a race | Hits a race | Weight first / last |
|---|---|---|---|
| Boost cell | 6.7 | – | 25 / 20 |
| Mine | 4.9 | 4.0 | 28 / 6 |
| Shield | 3.5 | – | 22 / 4 |
| Seeker | 2.0 | 1.5 | 0 / 22 |
| Web | 2.9 | 2.7 | 10 / 12 |
| Smoke | 2.6 | – | 15 / 4 |
| Tow line | 1.8 | – | 0 / 16 |
| Lane skip | 1.2 | – | 0 / 16 |

**Ships** (every bot at one skill; a fair share of wins is 13%, target 9 to 16%: the plan's 12 to 22% was for six on the grid)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Plasma cruiser | The secret police | 131 | 15% | 4.8 |
| Ambush fighter | The secret police | 139 | 15% | 4.0 |
| Web layer | The Thren | 127 | 15% | 4.1 |
| Mote | The Thren | 127 | 14% | 3.9 |
| Spine lancer | The Thren | 132 | 13% | 4.9 |
| Hunter | The gangs | 131 | 12% | 4.6 |
| Shade | The secret police | 126 | 12% | 4.6 |
| Patrol fighter | Custody | 122 | 11% | 4.5 |
| Interceptor | The gangs | 124 | 11% | 4.6 |
| Heavy cruiser | Custody | 128 | 11% | 4.9 |
| Enforcer | Custody | 129 | 11% | 4.8 |
| Strike fighter | The gangs | 120 | 8% | 4.3 |

102 s to fly.
