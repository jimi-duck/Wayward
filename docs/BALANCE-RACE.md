# Race balance

Written by `npm run pilot:race`: eight bots race whole races (3 laps) on every track. 24 races a track at Pilot
class with the seven rivals as the game lines them up and a stand-in for you at the back; half as many at Cadet and
at Ace; then twice as many with every bot at one skill (0.85) and ships drawn at random, for the ship table. Bots
are not people: this finds a race that drags, a ship that wins everything and items that never matter, not
whether it is fun. Targets from the plan in brackets.

| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |
|---|---|---|---|---|---|---|---|
| Kellern Ring | 24 of 24 | 139 s (137 to 142) | 20 | 17% | 0.8 s | 0% | 0.0 |
| Lantern Mile | 24 of 24 | 139 s (137 to 140) | 9 | 13% | 1.4 s | 0% | 0.0 |
| Drift Belt | 24 of 24 | 136 s (134 to 138) | 9 | 8% | 0.6 s | 1% | 0.0 |
| Gate Loop | 24 of 24 | 138 s (135 to 140) | 16 | 8% | 1.5 s | 0% | 0.0 |
| Sentinel Run | 24 of 24 | 95 s (93 to 96) | 7 | 0% | 1.0 s | 0% | 0.0 |

**All tracks** (targets in brackets): winner home median 138 s (120 to 180); lead changes median 11 (3 or more);
won from 4th or lower at the last lap 9% (10 to 20%); off the lane 0% (under 5%);
the leader spun out on the last lap 0.23 times a race (under 1).

**Classes**, all tracks: winner home median Cadet 161 s (60 of 60 finished, lead changes 13), Ace 121 s (60 of 60 finished, lead changes 13); Pilot 138 s.

**Items**, a race on average: crates taken 90.2, hits stopped by a shield or a held mine 1.1; each racer used an item every 17.4 s while racing (12 to 15).

| Item | Used a race | Hits a race | Weight level / 3 s / 6 s back |
|---|---|---|---|
| Boost cell | 19.2 | – | 25 / 22 / 16 |
| Mine | 8.2 | 6.2 | 28 / 12 / 4 |
| Shield | 7.2 | – | 22 / 10 / 4 |
| Seeker | 4.8 | 2.9 | 0 / 16 / 18 |
| Web | 5.0 | 4.6 | 10 / 12 / 8 |
| Smoke | 4.7 | – | 15 / 6 / 2 |
| Tow line | 3.4 | – | 0 / 8 / 14 |
| Lane skip | 3.3 | – | 0 / 8 / 12 |
| Bolt | 4.0 | 2.3 | 4 / 18 / 6 |
| Overdrive | 1.6 | – | 0 / 4 / 20 |

**Ships** (every bot at one skill; a fair share of wins is 13%, target 9 to 16%: the plan's 12 to 22% was for six on the grid)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Plasma cruiser | The secret police | 167 | 40% | 2.9 |
| Spine lancer | The Thren | 169 | 32% | 3.3 |
| Heavy cruiser | Custody | 153 | 18% | 3.7 |
| Hunter | The gangs | 168 | 12% | 4.1 |
| Shade | The secret police | 155 | 10% | 4.7 |
| Mote | The Thren | 157 | 8% | 5.4 |
| Strike fighter | The gangs | 152 | 8% | 4.7 |
| Web layer | The Thren | 162 | 6% | 4.8 |
| Enforcer | Custody | 160 | 5% | 4.5 |
| Ambush fighter | The secret police | 171 | 5% | 5.3 |
| Patrol fighter | Custody | 155 | 5% | 5.0 |
| Interceptor | The gangs | 151 | 0% | 5.7 |

198 s to fly.
