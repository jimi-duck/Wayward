# Race balance

Written by `npm run pilot:race`: eight bots race whole races (3 laps) on every track. 24 races a track at Pilot
class with the seven rivals as the game lines them up and a stand-in for you at the back; half as many at Cadet and
at Ace; then twice as many with every bot at one skill (0.85) and ships drawn at random, for the ship table. Bots
are not people: this finds a race that drags, a ship that wins everything and items that never matter, not
whether it is fun. Targets from the plan in brackets.

| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |
|---|---|---|---|---|---|---|---|
| Kellern Ring | 24 of 24 | 138 s (135 to 140) | 14 | 25% | 0.8 s | 0% | 0.0 |
| Drift Belt | 24 of 24 | 136 s (134 to 138) | 9 | 8% | 0.8 s | 1% | 0.1 |
| Gate Loop | 24 of 24 | 139 s (136 to 141) | 14 | 8% | 0.8 s | 0% | 0.0 |
| Sentinel Run | 24 of 24 | 95 s (94 to 96) | 6 | 17% | 0.9 s | 0% | 0.0 |

**All tracks** (targets in brackets): winner home median 136 s (120 to 180); lead changes median 10 (3 or more);
won from 4th or lower at the last lap 15% (10 to 20%); off the lane 0% (under 5%);
the leader spun out on the last lap 0.33 times a race (under 1).

**Classes**, all tracks: winner home median Cadet 160 s (48 of 48 finished, lead changes 15), Ace 120 s (48 of 48 finished, lead changes 8); Pilot 136 s.

**Items**, a race on average: crates taken 93.3, hits stopped by a shield or a held mine 1.4; each racer used an item every 17.5 s while racing (12 to 15).

| Item | Used a race | Hits a race | Weight level / 3 s / 6 s back |
|---|---|---|---|
| Boost cell | 19.5 | – | 25 / 22 / 16 |
| Mine | 7.7 | 5.8 | 28 / 12 / 4 |
| Shield | 6.9 | – | 22 / 10 / 4 |
| Seeker | 4.7 | 2.9 | 0 / 16 / 18 |
| Web | 5.0 | 4.5 | 10 / 12 / 8 |
| Smoke | 4.5 | – | 15 / 6 / 2 |
| Tow line | 3.0 | – | 0 / 8 / 14 |
| Lane skip | 3.1 | – | 0 / 8 / 12 |
| Bolt | 3.9 | 2.4 | 4 / 18 / 6 |
| Overdrive | 1.5 | – | 0 / 4 / 20 |

**Ships** (every bot at one skill; a fair share of wins is 13%, target 9 to 16%: the plan's 12 to 22% was for six on the grid)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Plasma cruiser | The secret police | 131 | 54% | 2.4 |
| Spine lancer | The Thren | 132 | 31% | 2.8 |
| Heavy cruiser | Custody | 128 | 21% | 3.4 |
| Mote | The Thren | 127 | 8% | 4.9 |
| Web layer | The Thren | 127 | 6% | 5.0 |
| Hunter | The gangs | 131 | 6% | 4.4 |
| Strike fighter | The gangs | 120 | 5% | 4.8 |
| Shade | The secret police | 126 | 5% | 5.0 |
| Enforcer | Custody | 129 | 4% | 4.8 |
| Ambush fighter | The secret police | 139 | 3% | 5.6 |
| Patrol fighter | Custody | 122 | 2% | 5.3 |
| Interceptor | The gangs | 124 | 2% | 5.8 |

161 s to fly.
