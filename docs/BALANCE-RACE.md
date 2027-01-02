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
| Sentinel Run | 24 of 24 | 140 s (138 to 141) | 13 | 21% | 1.3 s | 0% | 0.0 |
| Cyrite Quarry | 24 of 24 | 125 s (123 to 127) | 11 | 17% | 0.7 s | 1% | 0.0 |
| Ice Ring | 24 of 24 | 136 s (133 to 137) | 14 | 8% | 1.2 s | 0% | 0.0 |
| Wreck Field | 24 of 24 | 143 s (141 to 145) | 17 | 8% | 1.0 s | 0% | 0.0 |
| Hollow Moon | 24 of 24 | 139 s (134 to 140) | 15 | 13% | 0.3 s | 0% | 0.0 |
| Nebula Run | 24 of 24 | 132 s (129 to 135) | 12 | 0% | 1.5 s | 0% | 0.0 |
| Thren Reef | 24 of 24 | 143 s (139 to 146) | 11 | 0% | 2.2 s | 0% | 0.0 |
| Comet Tail | 24 of 24 | 132 s (130 to 134) | 11 | 21% | 1.6 s | 0% | 0.0 |
| Freeport Market | 24 of 24 | 123 s (120 to 126) | 11 | 25% | 1.5 s | 1% | 0.0 |
| Flare Sprint | 24 of 24 | 133 s (130 to 135) | 12 | 4% | 2.1 s | 0% | 0.0 |
| Gravity Well | 24 of 24 | 136 s (134 to 139) | 13 | 8% | 2.0 s | 0% | 0.0 |
| Threshold Crown | 24 of 24 | 124 s (120 to 126) | 14 | 4% | 1.4 s | 0% | 0.0 |

**All tracks** (targets in brackets): winner home median 136 s (120 to 180); lead changes median 13 (3 or more);
won from 4th or lower at the last lap 11% (10 to 20%); off the lane 0% (under 5%);
the leader spun out on the last lap 0.17 times a race (under 1).

**Classes**, all tracks: winner home median Cadet 161 s (192 of 192 finished, lead changes 13), Ace 118 s (192 of 192 finished, lead changes 11); Pilot 136 s.

**Items**, a race on average: crates taken 96.1, hits stopped by a shield or a held mine 1.1; each racer used an item every 16.9 s while racing (12 to 15).

| Item | Used a race | Hits a race | Weight level / 3 s / 6 s back |
|---|---|---|---|
| Boost cell | 21.0 | – | 25 / 22 / 16 |
| Mine | 8.3 | 6.3 | 28 / 12 / 4 |
| Shield | 7.2 | – | 22 / 10 / 4 |
| Seeker | 5.4 | 3.2 | 0 / 16 / 18 |
| Web | 5.4 | 4.8 | 10 / 12 / 8 |
| Smoke | 4.7 | – | 15 / 6 / 2 |
| Tow line | 4.1 | – | 0 / 8 / 14 |
| Lane skip | 3.7 | – | 0 / 8 / 12 |
| Bolt | 4.3 | 2.4 | 4 / 18 / 6 |
| Overdrive | 2.0 | – | 0 / 4 / 20 |

**Ships** (every bot at one skill; a fair share of wins is 13%, target 9 to 16%: the plan's 12 to 22% was for six on the grid)

| Ship | Army | Races | Wins | Mean place |
|---|---|---|---|---|
| Plasma cruiser | The secret police | 528 | 48% | 2.5 |
| Spine lancer | The Thren | 518 | 35% | 2.8 |
| Heavy cruiser | Custody | 512 | 22% | 3.3 |
| Hunter | The gangs | 523 | 9% | 4.0 |
| Shade | The secret police | 497 | 6% | 4.9 |
| Enforcer | Custody | 507 | 6% | 4.6 |
| Strike fighter | The gangs | 498 | 5% | 4.7 |
| Web layer | The Thren | 513 | 5% | 4.8 |
| Mote | The Thren | 490 | 4% | 5.7 |
| Ambush fighter | The secret police | 524 | 3% | 5.5 |
| Patrol fighter | Custody | 525 | 3% | 5.1 |
| Interceptor | The gangs | 509 | 1% | 6.2 |

562 s to fly.
