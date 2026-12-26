# Race balance

Written by `npm run pilot:race`: eight bots race whole races (3 laps) on every track. 24 races a track at Pilot
class with the seven rivals as the game lines them up and a stand-in for you at the back; half as many at Cadet and
at Ace; then twice as many with every bot at one skill (0.85) and ships drawn at random, for the ship table. Bots
are not people: this finds a race that drags, a ship that wins everything and items that never matter, not
whether it is fun. Targets from the plan in brackets.

| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |
|---|---|---|---|---|---|---|---|
| Kellern Ring | 24 of 24 | 108 s (107 to 109) | 11 | 17% | 0.3 s | 0% | 0.0 |
| Drift Belt | 24 of 24 | 100 s (99 to 101) | 8 | 8% | 0.9 s | 0% | 0.0 |
| Gate Loop | 24 of 24 | 85 s (83 to 86) | 7 | 33% | 0.5 s | 0% | 0.0 |
| Sentinel Run | 24 of 24 | 95 s (94 to 96) | 6 | 17% | 0.9 s | 0% | 0.0 |

**All tracks** (targets in brackets): winner home median 98 s (120 to 180); lead changes median 8 (3 or more);
won from 4th or lower at the last lap 19% (10 to 20%); off the lane 0% (under 5%);
the leader spun out on the last lap 0.34 times a race (under 1).

**Classes**, all tracks: winner home median Cadet 114 s (48 of 48 finished, lead changes 9), Ace 90 s (48 of 48 finished, lead changes 5); Pilot 98 s.

**Items**, a race on average: crates taken 82.0, hits stopped by a shield or a held mine 1.5; each racer used an item every 14.3 s while racing (12 to 15).

| Item | Used a race | Hits a race | Weight level / 3 s / 6 s back |
|---|---|---|---|
| Boost cell | 17.9 | – | 25 / 22 / 16 |
| Mine | 7.7 | 6.1 | 28 / 12 / 4 |
| Shield | 6.8 | – | 22 / 10 / 4 |
| Seeker | 3.9 | 2.6 | 0 / 16 / 18 |
| Web | 4.6 | 4.1 | 10 / 12 / 8 |
| Smoke | 4.7 | – | 15 / 6 / 2 |
| Tow line | 2.6 | – | 0 / 8 / 14 |
| Lane skip | 2.4 | – | 0 / 8 / 12 |
| Bolt | 3.6 | 2.4 | 4 / 18 / 6 |
| Overdrive | 1.2 | – | 0 / 4 / 20 |

**Ships** (every bot at one skill; a fair share of wins is 13%, target 9 to 16%: the plan's 12 to 22% was for six on the grid)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Mote | The Thren | 127 | 19% | 3.8 |
| Enforcer | Custody | 129 | 16% | 4.2 |
| Plasma cruiser | The secret police | 131 | 16% | 4.9 |
| Web layer | The Thren | 127 | 16% | 4.1 |
| Interceptor | The gangs | 124 | 15% | 4.5 |
| Strike fighter | The gangs | 120 | 13% | 4.4 |
| Shade | The secret police | 126 | 10% | 4.4 |
| Heavy cruiser | Custody | 128 | 9% | 5.3 |
| Hunter | The gangs | 131 | 9% | 4.7 |
| Spine lancer | The Thren | 132 | 9% | 4.9 |
| Patrol fighter | Custody | 122 | 9% | 4.5 |
| Ambush fighter | The secret police | 139 | 9% | 4.3 |

114 s to fly.
