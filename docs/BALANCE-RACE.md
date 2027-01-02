# Race balance

Written by `npm run pilot:race`: eight bots race whole races (3 laps) on every track. 24 races a track at Pilot
class with the seven rivals as the game lines them up and a stand-in for you at the back; half as many at Cadet and
at Ace; then twice as many with every bot at one skill (0.85) and ships drawn at random, for the ship table. Bots
are not people: this finds a race that drags, a ship that wins everything and items that never matter, not
whether it is fun. Targets from the plan in brackets.

| Track | Races | Winner home (median, p10 to p90) | Lead changes (median) | Won from 4th or lower at the last lap | 1st to 2nd (median) | Off the lane | Tows a race |
|---|---|---|---|---|---|---|---|
| Kellern Ring | 24 of 24 | 139 s (137 to 141) | 23 | 13% | 0.4 s | 0% | 0.0 |
| Lantern Mile | 24 of 24 | 140 s (137 to 142) | 14 | 13% | 0.8 s | 0% | 0.0 |
| Drift Belt | 24 of 24 | 136 s (134 to 138) | 10 | 21% | 1.0 s | 1% | 0.1 |
| Gate Loop | 24 of 24 | 138 s (136 to 140) | 17 | 29% | 0.5 s | 0% | 0.0 |
| Sentinel Run | 24 of 24 | 139 s (138 to 142) | 17 | 8% | 1.0 s | 1% | 0.0 |
| Cyrite Quarry | 24 of 24 | 124 s (123 to 126) | 17 | 8% | 0.9 s | 1% | 0.0 |
| Ice Ring | 24 of 24 | 136 s (132 to 139) | 16 | 25% | 0.3 s | 0% | 0.0 |
| Wreck Field | 24 of 24 | 144 s (141 to 146) | 21 | 29% | 0.4 s | 0% | 0.0 |
| Hollow Moon | 24 of 24 | 138 s (135 to 140) | 17 | 21% | 0.8 s | 0% | 0.0 |
| Nebula Run | 24 of 24 | 133 s (130 to 134) | 18 | 17% | 0.3 s | 0% | 0.0 |
| Thren Reef | 24 of 24 | 142 s (139 to 145) | 13 | 8% | 1.0 s | 0% | 0.0 |
| Comet Tail | 24 of 24 | 132 s (129 to 134) | 13 | 8% | 1.7 s | 0% | 0.0 |
| Freeport Market | 24 of 24 | 123 s (121 to 126) | 10 | 17% | 1.0 s | 1% | 0.0 |
| Flare Sprint | 24 of 24 | 132 s (129 to 136) | 16 | 17% | 0.6 s | 0% | 0.0 |
| Gravity Well | 24 of 24 | 136 s (135 to 139) | 18 | 13% | 0.5 s | 0% | 0.1 |
| Threshold Crown | 24 of 24 | 122 s (120 to 125) | 20 | 13% | 0.1 s | 0% | 0.0 |

**All tracks** (targets in brackets): winner home median 136 s (120 to 180); lead changes median 15 (3 or more);
won from 4th or lower at the last lap 16% (10 to 20%); off the lane 0% (under 5%);
the leader spun out on the last lap 0.19 times a race (under 1).

**Classes**, all tracks: winner home median Cadet 161 s (192 of 192 finished, lead changes 19), Ace 119 s (192 of 192 finished, lead changes 16); Pilot 136 s.

**Items**, a race on average: crates taken 121.6, hits stopped by a shield or a held mine 1.4; each racer used an item every 15.2 s while racing (12 to 15).

| Item | Used a race | Hits a race | Weight level / 3 s / 6 s back |
|---|---|---|---|
| Boost cell | 23.5 | – | 25 / 22 / 16 |
| Mine | 9.4 | 7.0 | 28 / 12 / 4 |
| Shield | 8.0 | – | 22 / 10 / 4 |
| Seeker | 5.5 | 3.4 | 0 / 16 / 18 |
| Web | 6.3 | 5.6 | 10 / 12 / 8 |
| Smoke | 5.5 | – | 15 / 6 / 2 |
| Tow line | 3.9 | – | 0 / 8 / 14 |
| Lane skip | 3.6 | – | 0 / 8 / 12 |
| Bolt | 5.2 | 3.0 | 4 / 18 / 6 |
| Overdrive | 1.9 | – | 0 / 4 / 20 |

**Ships** (every bot at one skill; a fair share of wins is 13%, target 9 to 16%: the plan's 12 to 22% was for six on the grid)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Heavy cruiser | Custody | 511 | 15% | 4.5 |
| Hunter | The gangs | 518 | 15% | 4.3 |
| Mote | The Thren | 494 | 14% | 4.3 |
| Patrol fighter | Custody | 521 | 14% | 4.5 |
| Web layer | The Thren | 517 | 14% | 4.5 |
| Ambush fighter | The secret police | 523 | 13% | 4.3 |
| Enforcer | Custody | 507 | 11% | 4.5 |
| Shade | The secret police | 492 | 11% | 4.4 |
| Interceptor | The gangs | 507 | 11% | 4.4 |
| Plasma cruiser | The secret police | 535 | 11% | 4.8 |
| Strike fighter | The gangs | 508 | 11% | 4.7 |
| Spine lancer | The Thren | 511 | 9% | 4.9 |

506 s to fly.
